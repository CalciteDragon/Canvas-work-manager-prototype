import { expect, test, type Page } from '@playwright/test';
import {
  animationCensus, boxesOnNextFrame, computedTransitions, diffBoxes, inlineMotionStyles, leftoverStyles, literalDurations,
  medianTiming, movingAnimations, readBoxes, readMotionRecorders, settle, startMotionRecorders, tokenDurationMs,
  transitionMovesNothing, unexpectedShifts,
} from './motion';

/**
 * Proves each of `motion.ts`'s K1–K6 helpers detects what it should, on a page of its own: each case makes the thing
 * the helper exists to catch and checks the helper catches it, and makes the harmless twin and checks it stays quiet.
 */
const PAGE = `<!doctype html><html><head><style>
  :root { --duration-base-base: 180ms; --motion-duration-cap: 9999ms;
    --duration-base: min(var(--motion-duration-cap), calc(var(--duration-base-base) * 1)); }
  @media (prefers-reduced-motion: reduce) { :root { --motion-duration-cap: 80ms; } .item { transition: none !important; } }
  body { margin: 0; font: 16px sans-serif; }
  .bar { height: 40px; background: #ddd; }
  .item { height: 60px; margin: 8px; background: #9cf; transition: transform var(--duration-base) ease-out; }
</style></head><body>
  <div class="bar" data-bar></div>
  <div class="item" data-id="a"></div><div class="item" data-id="b"></div><div class="item" data-id="c"></div>
</body></html>`;

const TARGETS = { bar: '[data-bar]', item: '.item' };

async function open(page: Page) {
  await page.setContent(PAGE);
}

test.describe('K1 — box diff', () => {
  test('catches a deliberate shift outside the allowed set, and ignores sub-tolerance movement', async ({ page }) => {
    await open(page);
    const before = await readBoxes(page, TARGETS, 'data-id');
    expect(Object.keys(before).sort()).toEqual(['bar', 'item:a', 'item:b', 'item:c']);

    // b grows by 20 px: b changes size and c moves down; a and the bar do not move.
    await page.locator('[data-id=b]').evaluate(e => { (e as HTMLElement).style.height = '80px'; });
    const after = await readBoxes(page, TARGETS, 'data-id');
    expect(diffBoxes(before, after).map(s => s.name).sort()).toEqual(['item:b', 'item:c']);
    expect(unexpectedShifts(before, after, name => name === 'item:b' || name === 'item:c')).toEqual([]);
    // The same change judged as "only b may change" flags c.
    expect(unexpectedShifts(before, after, name => name === 'item:b').map(s => s.name)).toEqual(['item:c']);

    // A 0.3 px nudge stays under the 0.5 px tolerance; a 2 px one does not.
    await page.locator('[data-bar]').evaluate(e => { (e as HTMLElement).style.marginLeft = '0.3px'; });
    expect(diffBoxes(after, await readBoxes(page, TARGETS, 'data-id'))).toEqual([]);
    await page.locator('[data-bar]').evaluate(e => { (e as HTMLElement).style.marginLeft = '2px'; });
    expect(diffBoxes(after, await readBoxes(page, TARGETS, 'data-id')).map(s => s.name)).toContain('bar');

    // An element that disappears counts as moved.
    await page.locator('[data-id=a]').evaluate(e => e.remove());
    expect(diffBoxes(after, await readBoxes(page, TARGETS, 'data-id')).find(s => s.name === 'item:a')?.delta).toBe(Infinity);
  });

  test('records layout shifts as advisory', async ({ page }) => {
    await open(page);
    await startMotionRecorders(page);
    await page.waitForTimeout(600);
    await page.locator('[data-bar]').evaluate(e => { (e as HTMLElement).style.height = '200px'; });
    await page.waitForTimeout(100);
    const reading = await readMotionRecorders(page);
    expect(reading.layoutShift).toBeGreaterThan(0);
  });
});

test.describe('K2 — frame timing', () => {
  test('sees a long frame, and a quiet page has none', async ({ page }) => {
    await open(page);
    await startMotionRecorders(page);
    await page.waitForTimeout(300);
    const quiet = await readMotionRecorders(page);
    expect(quiet.source).toBe('long-animation-frame');
    expect(quiet.longest).toBeLessThan(100);
    expect(quiet.frames).toBeGreaterThan(5);

    await startMotionRecorders(page);
    await page.evaluate(() => new Promise<void>(resolve => requestAnimationFrame(() => {
      const end = performance.now() + 150;
      while (performance.now() < end) { /* hold the main thread for one frame */ }
      resolve();
    })));
    await page.waitForTimeout(100);
    const busy = await readMotionRecorders(page);
    expect(busy.longest).toBeGreaterThanOrEqual(140);
    // A main thread held for the frame is blocking time too (Slice 85.5 step 5's K2 gate reads it).
    expect(busy.longestBlocking).toBeGreaterThanOrEqual(50);
    expect(busy.over50).toBeGreaterThanOrEqual(1);

    expect(medianTiming([quiet, busy, busy])).toEqual({ over50: busy.over50, longest: busy.longest, longestBlocking: busy.longestBlocking });
  });
});

test.describe('K3 — reduced motion', () => {
  test('a moving animation is found, and the reduce rule turns the transition off', async ({ browser }) => {
    for (const reducedMotion of ['no-preference', 'reduce'] as const) {
      const context = await browser.newContext({ reducedMotion });
      const page = await context.newPage();
      await open(page);
      const transitions = await computedTransitions(page, '.item');
      expect(transitions.every(transitionMovesNothing)).toBe(reducedMotion === 'reduce');

      // A CSS transition on transform shows up in the census as moving, unless the reduce rule removed it.
      await page.locator('[data-id=a]').evaluate(e => { (e as HTMLElement).style.transform = 'translateY(40px)'; });
      const census = await animationCensus(page);
      expect(movingAnimations(census).length > 0).toBe(reducedMotion === 'no-preference');

      // A script animation of opacity is not movement; one of transform is, whatever the preference.
      await page.locator('[data-id=c]').evaluate(e => e.animate([{ opacity: 0 }, { opacity: 1 }], 1000));
      const fades = await animationCensus(page);
      expect(fades.some(a => a.properties.includes('opacity'))).toBe(true);
      expect(movingAnimations(fades).length > 0).toBe(reducedMotion === 'no-preference');
      await page.locator('[data-id=c]').evaluate(e => e.animate([{ transform: 'none' }, { transform: 'translateX(10px)' }], 1000));
      expect(movingAnimations(await animationCensus(page)).length).toBeGreaterThan(0);
      await context.close();
    }
  });

  test('a View Transition is seen by its pseudo-element', async ({ page }) => {
    await open(page);
    await page.locator('[data-id=b]').evaluate(e => { (e as HTMLElement).style.viewTransitionName = 'item-b'; });
    await page.evaluate(() => { (window as unknown as { vt: unknown }).vt = document.startViewTransition(() => {
      (document.querySelector('[data-id=b]') as HTMLElement).style.height = '120px';
    }); });
    await page.evaluate(() => (window as unknown as { vt: { ready: Promise<void> } }).vt.ready);
    const census = await animationCensus(page);
    expect(census.some(a => a.pseudo === '::view-transition-group(item-b)')).toBe(true);
    expect(movingAnimations(census).length).toBeGreaterThan(0);
    await settle(page);
    expect(await animationCensus(page)).toEqual([]);
  });

  test('the first frame after an instant change already has the final geometry', async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: 'reduce' });
    const page = await context.newPage();
    await open(page);
    const first = await boxesOnNextFrame(page, () => page.locator('[data-id=a]').evaluate(e => { (e as HTMLElement).style.transform = 'translateY(40px)'; }), TARGETS, 'data-id');
    await settle(page);
    expect(diffBoxes(first, await readBoxes(page, TARGETS, 'data-id'))).toEqual([]);
    await context.close();
  });
});

test.describe('K4 — exact end state', () => {
  test('mid-animation boxes differ from the settled ones, settled ones match, and a leftover inline style is found', async ({ page }) => {
    await open(page);
    const before = await inlineMotionStyles(page, '.item', 'data-id');
    expect(before).toEqual({});
    const mid = await boxesOnNextFrame(page, () => page.locator('[data-id=a]').evaluate(e => { (e as HTMLElement).style.transform = 'translateY(40px)'; }), TARGETS, 'data-id');
    await settle(page);
    const settled = await readBoxes(page, TARGETS, 'data-id');
    expect(diffBoxes(mid, settled).map(s => s.name)).toEqual(['item:a']);
    expect(leftoverStyles(before, await inlineMotionStyles(page, '.item', 'data-id'))).toEqual({ a: 'transform: translateY(40px)' });
  });
});

test.describe('K5 — interruption', () => {
  test('settle waits out an interrupted animation and the last value wins', async ({ page }) => {
    await open(page);
    const item = page.locator('[data-id=a]');
    await item.evaluate(e => { (e as HTMLElement).style.transform = 'translateY(40px)'; });
    await page.waitForTimeout(50);
    await item.evaluate(e => { (e as HTMLElement).style.transform = 'translateY(10px)'; });
    expect((await animationCensus(page)).length).toBeGreaterThan(0);
    await settle(page);
    expect(await item.evaluate(e => new DOMMatrix(getComputedStyle(e).transform).m42)).toBe(10);
  });
});

test.describe('K6 — durations are tokens', () => {
  test('reads the resolved token, capped under reduced motion', async ({ browser }) => {
    for (const [reducedMotion, expected] of [['no-preference', 180], ['reduce', 80]] as const) {
      const context = await browser.newContext({ reducedMotion });
      const page = await context.newPage();
      await open(page);
      expect(await tokenDurationMs(page)).toBe(expected);
      await context.close();
    }
  });

  test('finds literal durations and ignores tokens and comments', () => {
    expect(literalDurations('.a { transition: transform 120ms ease; animation-delay: .2s; }')).toEqual(['120ms', '.2s']);
    expect(literalDurations('.a { transition: transform var(--duration-base) var(--ease-out); } /* 180ms */\n// 40ms')).toEqual([]);
    expect(literalDurations('.a { transition-duration: 0s; }')).toEqual([]);
    expect(literalDurations(':root {\n  --duration-base-base: 180ms;\n}', true)).toEqual([]);
    expect(literalDurations(':root {\n  --duration-base-base: 180ms;\n}')).toEqual(['180ms']);
    expect(literalDurations('.icon-10s { width: var(--space-2s); }')).toEqual([]);
  });
});
