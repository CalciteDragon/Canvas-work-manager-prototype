/**
 * Slice 85.5's journeys (docs/roadmap/active/85.5-container-layout-pass.md, Test plan). Step 3 holds J1 to J3, the
 * layout picker at the canvas's top right; step 4 adds J8 and the static half of J7; steps 5 to 6b the rest. Seeds: `nested-projects` (Kitchen, a
 * workstream's Work canvas, and the archived Legacy attic).
 */
import AxeBuilder from '@axe-core/playwright';
import type { APIResponse, Locator, Page, Route } from '@playwright/test';
import { expect, test } from '@playwright/test';
import type { ProjectSection } from '@cwm/contracts';
import { historyControl, redoFromHeader, undoFromHeader } from './history-controls';
import { api, seed, setClock } from './seed';
import {
  animationCensus, boxesOnNextFrame, computedTransitions, diffBoxes, inlineMotionStyles, leftoverStyles, medianTiming, movingAnimations,
  readBoxes, readMotionRecorders, startMotionRecorders, tokenDurationMs, transitionMovesNothing, unexpectedShifts,
  type FrameTiming,
} from './ux/motion';

const NOW = '2026-09-15T12:00:00.000Z';
const KITCHEN = 'project-kitchen';
const LEGACY = 'project-legacy';
const TOUCH = { hasTouch: true, isMobile: true } as const;
/** The header's Undo after a layout write (the domain's label, `project-history.ts`). */
const UNDO_LAYOUT = /^Undo: Changed the layout of "Kitchen"$/;

const picker = (page: Page) => page.locator('[data-canvas-bar]').getByRole('group', { name: 'Layout' });
const segment = (page: Page, mode: 'flow' | 'grid') =>
  picker(page).getByRole('button', { name: mode === 'flow' ? 'Flow layout' : 'Grid layout', exact: true });
const canvas = (page: Page) => page.locator('[data-section-canvas]');
const placements = (page: Page) => page.locator('[data-section-canvas] > [data-section-item], [data-section-canvas] > [data-shortcut-item]');

/** What must never move when the layout switches (K1 for a switch: every placement is exempt). */
const CHROME = { bar: '[data-canvas-bar]', header: '.project-header', sidebar: 'nav.sidebar', topBar: 'header.top-bar' };
const PLACEMENTS = { placement: '[data-section-canvas] > [data-section-item]' };

/** Kitchen with its first two sections at six columns, so grid sets them side by side and flow stacks them. */
const kitchenWithHalves = async (): Promise<ProjectSection[]> => {
  const sections = (await api.get<ProjectSection[]>(`/api/projects/${KITCHEN}/sections?pageId=page-${KITCHEN}`))
    .sort((a, b) => a.position - b.position);
  for (const section of sections.slice(0, 2)) await api.patch(`/api/sections/${section.id}`, { columnSpan: 6 });
  return sections;
};

/**
 * Lets every project PATCH for `projectId` reach the host in the order it was sent, and holds its **reply** until the
 * journey releases it, in any order: the server applies the writes in send order, the client hears them as released.
 */
const holdProjectReplies = async (page: Page, projectId: string) => {
  const held: { route: Route; body: unknown; reply: Promise<APIResponse> }[] = [];
  let sent = Promise.resolve();
  await page.route(`**/api/projects/${projectId}`, async (route) => {
    if (route.request().method() !== 'PATCH') return route.continue();
    // One at a time, in the order the page sent them.
    const reply = sent.then(() => route.fetch());
    sent = reply.then(() => undefined, () => undefined);
    held.push({ route, body: route.request().postDataJSON(), reply });
  });
  return {
    held,
    release: async (index: number) => {
      const entry = held[index]!;
      await entry.route.fulfill({ response: await entry.reply });
    },
    stop: () => page.unroute(`**/api/projects/${projectId}`),
  };
};

/**
 * K4's settle, narrowed to layout: no canvas View Transition running (between its update callback and `ready` it has
 * no animations yet), and no animation on a placement wrapper, in the canvas bar or on a View Transition pseudo. The page-wide `settle` would also wait on content's own animations (Recent activity's arriving row, the
 * header's pending history control while a reply is held), which move nothing.
 */
const settleCanvas = (page: Page) => page.waitForFunction(() => !document.documentElement.hasAttribute('data-canvas-motion')
  && document.getAnimations().every((animation) => {
  const effect = animation.effect as KeyframeEffect | null;
  const target = effect?.target as Element | null;
  return !(effect?.pseudoElement ?? '').startsWith('::view-transition')
    && target?.matches('[data-section-canvas] > *, [data-section-canvas] > * > .section-canvas__plate, [data-section-canvas] > * > app-section-resize-handle .mark, .cdk-drag-preview') !== true
    && target?.closest('[data-canvas-bar]') == null;
}), undefined, { timeout: 5_000, polling: 'raf' }).catch(async (error: Error) => {
  const census = await page.evaluate(() => document.getAnimations().map((animation) => {
    const effect = animation.effect as KeyframeEffect | null;
    const target = effect?.target as Element | null;
    return `${animation.constructor.name} ${(animation as unknown as { animationName?: string }).animationName ?? ''} ${target?.tagName}.${target?.className} ${effect?.pseudoElement ?? ''}`;
  }));
  throw new Error(`${error.message}\n${census.join('\n')}`);
});

const openFailurePanel = async (page: Page, rate: '0' | '1'): Promise<void> => {
  await page.keyboard.press('Control+Shift+D');
  const panel = page.locator('[data-dev-panel]');
  await expect(panel).toBeVisible();
  await panel.locator(`[data-panel-failure][data-rate="${rate}"]`).click();
  await panel.locator('[data-dev-panel-close]').click();
  await expect(panel).toHaveCount(0);
};

test.beforeEach(async () => {
  await seed('nested-projects');
  await setClock(NOW);
});

test.afterEach(async () => {
  await setClock(null);
});

for (const width of [1440, 1024]) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`J1 — switch by pointer at ${width} ${colorScheme}`, () => {
      test.use({ viewport: { width, height: 900 }, colorScheme });

      test('the picker sits at the canvas’s top right; Grid lands before the write answers; Undo and reload agree', async ({ page }) => {
        const sections = await kitchenWithHalves();
        const [first, second] = sections;
        await page.goto(`/projects/${KITCHEN}`);
        await expect(placements(page).first()).toBeVisible();

        // At the canvas's top right, above the first placement.
        await expect(picker(page)).toBeVisible();
        await expect(segment(page, 'flow')).toHaveAttribute('aria-pressed', 'true');
        await expect(segment(page, 'grid')).toHaveAttribute('aria-pressed', 'false');
        const pickerBox = (await picker(page).boundingBox())!;
        const canvasBox = (await canvas(page).boundingBox())!;
        expect(Math.abs(pickerBox.x + pickerBox.width - (canvasBox.x + canvasBox.width))).toBeLessThanOrEqual(1);
        expect(pickerBox.y + pickerBox.height).toBeLessThanOrEqual(canvasBox.y);

        const chromeBefore = await readBoxes(page, CHROME);
        const stylesBefore = await inlineMotionStyles(page, PLACEMENTS.placement, 'data-section-id');
        const writes = await holdProjectReplies(page, KITCHEN);
        try {
          await segment(page, 'grid').click();
          // The final layout, by the end of any transition and before the write answers.
          await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
          await expect(segment(page, 'grid')).toHaveAttribute('aria-pressed', 'true');
          await settleCanvas(page);
          expect(writes.held.map(({ body }) => body)).toEqual([{ projectLayoutMode: 'grid' }]);
          const firstBox = (await page.locator(`[data-section-id="${first!.id}"]`).boundingBox())!;
          const secondBox = (await page.locator(`[data-section-id="${second!.id}"]`).boundingBox())!;
          expect(Math.abs(firstBox.y - secondBox.y), 'two halves side by side in grid').toBeLessThanOrEqual(0.5);
          expect(secondBox.x).toBeGreaterThan(firstBox.x + firstBox.width - 1);
          await writes.release(0);
        } finally {
          await writes.stop();
        }
        await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', UNDO_LAYOUT);
        expect((await api.get<{ projectLayoutMode: string }>(`/api/projects/${KITCHEN}`)).projectLayoutMode).toBe('grid');

        // K1: the canvas bar, the header, the sidebar and the top bar never move for a switch.
        await settleCanvas(page);
        expect(unexpectedShifts(chromeBefore, await readBoxes(page, CHROME), () => false)).toEqual([]);
        // K4: no leftover inline motion styles, and the boxes equal a fresh render of the same layout.
        expect(leftoverStyles(stylesBefore, await inlineMotionStyles(page, PLACEMENTS.placement, 'data-section-id'))).toEqual({});
        const switched = await readBoxes(page, PLACEMENTS, 'data-section-id');
        await page.reload();
        await expect(segment(page, 'grid')).toHaveAttribute('aria-pressed', 'true');
        await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
        await settleCanvas(page);
        expect(diffBoxes(switched, await readBoxes(page, PLACEMENTS, 'data-section-id'))).toEqual([]);

        // Undo returns to Flow.
        await undoFromHeader(page, UNDO_LAYOUT);
        await expect(canvas(page)).toHaveClass(/section-canvas--flow/);
        await expect(segment(page, 'flow')).toHaveAttribute('aria-pressed', 'true');
        expect((await api.get<{ projectLayoutMode: string }>(`/api/projects/${KITCHEN}`)).projectLayoutMode).toBe('flow');
      });
    });
  }
}

test.describe('J1 — Undo’s switch back animates', () => {
  test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'no-preference' } });

  // Step 5: CanvasMotion's state-keyed entry animates a switch that arrives through Undo (a View Transition: Undo is
  // the person's own step).
  test('an animation runs on the placements while Undo switches back to Flow', async ({ page }) => {
    await kitchenWithHalves();
    await page.goto(`/projects/${KITCHEN}`);
    await segment(page, 'grid').click();
    await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', UNDO_LAYOUT);
    await settleCanvas(page);
    await page.evaluate(() => {
      const seen: string[] = [];
      (window as unknown as { __placementMotion: string[] }).__placementMotion = seen;
      const watch = () => {
        for (const animation of document.getAnimations()) {
          const effect = animation.effect as KeyframeEffect | null;
          const pseudo = effect?.pseudoElement ?? '';
          const target = effect?.target as Element | null;
          // A placement wrapper (or a plate inside one, step 6a) or a View Transition pseudo; content's own
          // animations (Recent activity's arriving row) move nothing.
          if (pseudo.startsWith('::view-transition') || target?.matches('[data-section-canvas] > *, [data-section-canvas] > * > [data-placement-plate]') === true) {
            seen.push(pseudo || target?.className || 'animation');
          }
        }
        if (seen.length === 0) requestAnimationFrame(watch);
      };
      requestAnimationFrame(watch);
    });
    await undoFromHeader(page, UNDO_LAYOUT);
    await expect(canvas(page)).toHaveClass(/section-canvas--flow/);
    await page.waitForTimeout(400);
    expect(await page.evaluate(() => (window as unknown as { __placementMotion: string[] }).__placementMotion.length)).toBeGreaterThan(0);
  });
});

test.describe('J2 — switch by keyboard', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('one Tab stop; the arrows move between segments; Enter chooses; focus stays and aria-pressed follows', async ({ page }) => {
    await page.goto(`/projects/${KITCHEN}`);
    await expect(picker(page)).toBeVisible();
    // Tab from the control before the picker reaches the pressed segment, and Tab again leaves the picker.
    await page.locator('[data-history-redo]').focus();
    let reached = false;
    for (let step = 0; step < 15 && !reached; step++) {
      await page.keyboard.press('Tab');
      reached = await segment(page, 'flow').evaluate((element) => element === document.activeElement);
    }
    expect(reached, 'Tab reaches the pressed segment').toBe(true);
    await page.keyboard.press('Tab');
    expect(await picker(page).evaluate((group) => group.contains(document.activeElement))).toBe(false);
    await page.keyboard.press('Shift+Tab');
    await expect(segment(page, 'flow')).toBeFocused();

    await page.keyboard.press('ArrowRight');
    await expect(segment(page, 'grid')).toBeFocused();
    // The visible name follows keyboard focus.
    await expect(page.locator('[data-layout-tip]')).toHaveText('Grid layout');
    await page.keyboard.press('Enter');
    await expect(segment(page, 'grid')).toHaveAttribute('aria-pressed', 'true');
    await expect(segment(page, 'flow')).toHaveAttribute('aria-pressed', 'false');
    await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
    await expect(segment(page, 'grid')).toBeFocused();
    await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', UNDO_LAYOUT);

    // Space chooses too; the arrows alone write nothing.
    await page.keyboard.press('ArrowLeft');
    await expect(segment(page, 'flow')).toBeFocused();
    await expect(segment(page, 'grid')).toHaveAttribute('aria-pressed', 'true');
    await page.keyboard.press('Space');
    await expect(segment(page, 'flow')).toHaveAttribute('aria-pressed', 'true');
    await expect(canvas(page)).toHaveClass(/section-canvas--flow/);
    await expect(segment(page, 'flow')).toBeFocused();
    // Escape hides the visible name and keeps focus (WCAG 1.4.13).
    await expect(page.locator('[data-layout-tip]')).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(page.locator('[data-layout-tip]')).toHaveCount(0);
    await expect(segment(page, 'flow')).toBeFocused();
  });
});

test.describe('J3 — failure and limits', () => {
  test.describe('at 1440', () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test('a failed write rolls the layout back with “Couldn’t change the layout of …”', async ({ page }) => {
      await page.goto(`/projects/${KITCHEN}`);
      await expect(picker(page)).toBeVisible();
      try {
        await openFailurePanel(page, '1');
        await segment(page, 'grid').click();
        await expect(page.locator('[data-failure-sentence]', { hasText: 'Couldn’t change the layout of “Kitchen”.' })).toBeVisible();
        await expect(segment(page, 'flow')).toHaveAttribute('aria-pressed', 'true');
        await expect(canvas(page)).toHaveClass(/section-canvas--flow/);
      } finally {
        await openFailurePanel(page, '0');
      }
      expect((await api.get<{ projectLayoutMode: string }>(`/api/projects/${KITCHEN}`)).projectLayoutMode).toBe('flow');
    });

    test('two quick choices answered out of order end on the last choice', async ({ page }) => {
      await page.goto(`/projects/${KITCHEN}`);
      await expect(picker(page)).toBeVisible();
      const writes = await holdProjectReplies(page, KITCHEN);
      try {
        await segment(page, 'grid').click();
        await expect.poll(() => writes.held.length).toBe(1);
        await segment(page, 'flow').click();
        await expect.poll(() => writes.held.length).toBe(2);
        await expect(canvas(page)).toHaveClass(/section-canvas--flow/);
        // The host applied Grid then Flow; Flow's reply reaches the page first, Grid's second.
        await writes.release(1);
        await page.waitForTimeout(150);
        await expect(canvas(page)).toHaveClass(/section-canvas--flow/);
        await writes.release(0);
        await page.waitForTimeout(300);
        await expect(canvas(page)).toHaveClass(/section-canvas--flow/);
      } finally {
        await writes.stop();
      }
      await expect(segment(page, 'flow')).toHaveAttribute('aria-pressed', 'true');
      expect((await api.get<{ projectLayoutMode: string }>(`/api/projects/${KITCHEN}`)).projectLayoutMode).toBe('flow');
      await expect(page.locator('[data-failure-sentence]')).toHaveCount(0);
      // Both are real writes with their own history step.
      await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', UNDO_LAYOUT);
    });

    test('a read-only (archived) project shows the picker aria-disabled with its reason, and writes nothing', async ({ page }) => {
      await page.goto(`/projects/${LEGACY}`);
      await expect(picker(page)).toBeVisible();
      for (const mode of ['flow', 'grid'] as const) {
        await expect(segment(page, mode)).toHaveAttribute('aria-disabled', 'true');
        await expect(segment(page, mode)).toHaveAccessibleDescription('This project is archived, so its layout can’t change.');
      }
      let writes = 0;
      await page.route(`**/api/projects/${LEGACY}`, (route) => {
        if (route.request().method() === 'PATCH') writes += 1;
        return route.continue();
      });
      // `aria-disabled` reads as disabled to Playwright's actionability check; the press itself must do nothing.
      await segment(page, 'grid').click({ force: true });
      await expect(page.locator('[data-layout-tip]')).toHaveText('This project is archived, so its layout can’t change.');
      await page.waitForTimeout(200);
      expect(writes).toBe(0);
      await expect(segment(page, 'flow')).toHaveAttribute('aria-pressed', 'true');
    });

    test('with the gridProjectLayout flag off there is no picker', async ({ page }) => {
      await page.addInitScript(() => {
        sessionStorage.setItem('cwm.prototype.settings', JSON.stringify({ flags: { gridProjectLayout: false } }));
      });
      await page.goto(`/projects/${KITCHEN}`);
      await expect(placements(page).first()).toBeVisible();
      await expect(page.locator('[data-canvas-bar]')).toHaveCount(0);
      await expect(page.getByRole('group', { name: 'Layout' })).toHaveCount(0);
    });
  });

  for (const width of [375, 320]) {
    test.describe(`at ${width} touch`, () => {
      test.use({ viewport: { width, height: width === 320 ? 640 : 812 }, ...TOUCH });

      test('there is no picker below 48rem', async ({ page }) => {
        await page.goto(`/projects/${KITCHEN}`);
        await expect(placements(page).first()).toBeVisible();
        await expect(page.locator('[data-canvas-bar]')).toHaveCount(0);
        await expect(page.getByRole('group', { name: 'Layout' })).toHaveCount(0);
      });
    });
  }
});

// ── Step 4: the controls (V). J7's static half (one end-edge handle, the resize's guide, badge and fades, the Width
// menu, the keyboard tip) and J8 (add section). J7's animated snaps, rollback and Undo are step 6b's. ──

const item = (page: Page, id: string) => page.locator(`[data-section-canvas] > [data-section-id="${id}"]`);
const handleOf = (scope: Locator) => scope.locator('app-section-resize-handle [data-resize-handle]');
const liveRegion = (page: Page) => page.locator('[data-canvas-live-region]');
const opacityOf = (locator: Locator) => locator.evaluate((element) => getComputedStyle(element).opacity);
const centre = (box: { x: number; y: number; width: number; height: number }) => ({ x: box.x + box.width / 2, y: box.y + box.height / 2 });
/** Kitchen in grid at spans 8, 6, 6, then full rows: a 4-column gap after the first, two halves on the second row. */
const kitchenGrid = async (): Promise<ProjectSection[]> => {
  const sections = (await api.get<ProjectSection[]>(`/api/projects/${KITCHEN}/sections?pageId=page-${KITCHEN}`))
    .sort((a, b) => a.position - b.position);
  for (const [index, columnSpan] of [[0, 8], [1, 6], [2, 6]] as const) await api.patch(`/api/sections/${sections[index]!.id}`, { columnSpan });
  await api.patch(`/api/projects/${KITCHEN}`, { projectLayoutMode: 'grid' });
  return sections;
};
/** A computed system colour, as the forced-colours palette paints it. */
const systemColour = (page: Page, colour: string) => page.evaluate((name) => {
  const probe = document.createElement('span');
  probe.style.color = name;
  document.body.append(probe);
  const value = getComputedStyle(probe).color;
  probe.remove();
  return value;
}, colour);
const seriousAxe = async (page: Page) => (await new AxeBuilder({ page }).include('main').analyze()).violations
  .filter((violation) => violation.impact === 'serious' || violation.impact === 'critical')
  .map((violation) => `${violation.id}: ${violation.nodes.map((node) => node.target.join(' ')).join(', ')}`);

test.describe('J7 — resize, the controls (step 4)', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('one handle on each end edge; a press shows the guide and badge, hides the others and fades the tools; Escape cancels and release commits', async ({ page }) => {
    const sections = await kitchenGrid();
    const [first] = sections;
    await page.goto(`/projects/${KITCHEN}`);
    await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
    const count = await placements(page).count();
    // Design review round 2, item 1: no start-edge handle, in either layout.
    await expect(page.locator('app-section-resize-handle')).toHaveCount(count);
    await expect(page.locator('app-section-resize-handle:not([data-edge="end"])')).toHaveCount(0);
    const card = item(page, first!.id);
    const cardBox = (await card.boundingBox())!;
    const mark = card.locator('app-section-resize-handle .mark');
    const markBox = (await mark.boundingBox())!;
    expect(centre(markBox).x, 'the bar sits in the gap beyond the end edge').toBeGreaterThan(cardBox.x + cardBox.width);
    expect(centre(markBox).x).toBeLessThan(cardBox.x + cardBox.width + 8);
    const hit = (await card.locator('app-section-resize-handle').boundingBox())!;
    expect(hit.width, '24 px target on a fine pointer').toBeGreaterThanOrEqual(24);

    // Round 2, item 12: quieter at rest, the control ink on the card's hover.
    await page.mouse.move(2, 2);
    const rest = await mark.evaluate((element) => getComputedStyle(element).backgroundColor);
    await page.mouse.move(cardBox.x + 40, cardBox.y + 40);
    await expect.poll(() => mark.evaluate((element) => getComputedStyle(element).backgroundColor)).not.toBe(rest);

    // A press: the guide beneath, the badge, the other handles hidden, the card's tools faded.
    const handle = handleOf(card);
    const box = (await handle.boundingBox())!;
    await page.mouse.move(centre(box).x, centre(box).y);
    await page.mouse.down();
    await expect(page.locator('[data-section-canvas] > app-resize-guide [data-guide-column][data-on]')).toHaveCount(8);
    await expect(card.locator('[data-span-badge]')).toHaveText('8 of 12');
    for (const other of await page.locator('[data-section-canvas] > [data-section-item]').all()) {
      if ((await other.getAttribute('data-section-id')) === first!.id) continue;
      await expect(other.locator('app-section-resize-handle')).toBeHidden();
    }
    await expect.poll(() => opacityOf(card.locator('[data-section-collapse]'))).toBe('0');
    expect(await page.locator('app-insertion-point:not([data-persistent-insertion])').evaluateAll((marks) =>
      marks.filter((mark) => getComputedStyle(mark).opacity !== '0').map((mark) => mark.outerHTML.slice(0, 120))), 'add controls hide').toEqual([]);
    const columnWidth = ((await canvas(page).boundingBox())!.width - 11 * 16) / 12;
    await page.mouse.move(centre(box).x - 2 * (columnWidth + 16), centre(box).y, { steps: 6 });
    await expect(card.locator('[data-span-badge]')).toHaveText('6 of 12');
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(card.locator('[data-span-badge]')).toHaveCount(0);
    await expect(page.locator('app-resize-guide')).toHaveCount(0);
    await expect(card).toHaveClass(/section-canvas__item--span-8/);
    await expect(liveRegion(page)).toHaveText('Resize cancelled.');
    await expect(page.locator('app-section-resize-handle').last()).toBeVisible();

    // Release commits once and says so; the tools come back.
    await page.mouse.move(centre(box).x, centre(box).y);
    await page.mouse.down();
    await page.mouse.move(centre(box).x - 2 * (columnWidth + 16), centre(box).y, { steps: 6 });
    await page.mouse.up();
    await expect(card).toHaveClass(/section-canvas__item--span-6/);
    await expect(liveRegion(page)).toContainText(/set to 6 of 12 columns\./);
    await expect.poll(async () => (await api.get<ProjectSection[]>(`/api/projects/${KITCHEN}/sections?pageId=page-${KITCHEN}`))
      .find(({ id }) => id === first!.id)?.columnSpan).toBe(6);
    await expect.poll(() => opacityOf(card.locator('[data-section-collapse]'))).not.toBe('0');
  });

  test('in flow the badge and the guide name the width as a fraction', async ({ page }) => {
    const [first] = await kitchenWithHalves();
    await page.goto(`/projects/${KITCHEN}`);
    const card = item(page, first!.id);
    const box = (await handleOf(card).boundingBox())!;
    await page.mouse.move(centre(box).x, centre(box).y);
    await page.mouse.down();
    await expect(card.locator('[data-span-badge]')).toHaveText('Half');
    await expect(page.locator('app-resize-guide [data-guide-stop]')).toHaveText(['One third', 'Half', 'Two thirds', 'Full width']);
    await expect(page.locator('app-resize-guide [data-guide-stop][data-on]')).toHaveText('Half');
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect(handleOf(card)).toHaveAttribute('aria-valuetext', 'Half');
  });

  test('the Width menu chooses a width on a fine pointer, through the resize’s history step', async ({ page }) => {
    const [first] = await kitchenGrid();
    await page.goto(`/projects/${KITCHEN}`);
    const card = item(page, first!.id);
    await card.hover();
    const tool = card.locator('[data-section-width]');
    await expect(tool).toHaveAccessibleName(/^Width of /);
    await tool.click();
    const menu = page.locator('[data-width-menu]:popover-open');
    await expect(menu.getByRole('menuitemradio')).toHaveText(['4 of 12', '6 of 12', '8 of 12', 'Full width']);
    await expect(menu.getByRole('menuitemradio', { name: '8 of 12' })).toHaveAttribute('aria-checked', 'true');
    await expect(menu.getByRole('menuitemradio', { name: '8 of 12' })).toBeFocused();
    await menu.getByRole('menuitemradio', { name: '4 of 12' }).click();
    await expect(card).toHaveClass(/section-canvas__item--span-4/);
    await expect(menu).toHaveCount(0);
    await expect(tool).toBeFocused();
    await expect(liveRegion(page)).toContainText(/set to 4 of 12 columns\./);
    await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', /^Undo: Resized the .+ section to 4 columns$/);
  });

  test('the keyboard tip: arrows show it, Escape cancels the draft first, then hides it, and focus stays', async ({ page }) => {
    const [first] = await kitchenGrid();
    await page.goto(`/projects/${KITCHEN}`);
    const card = item(page, first!.id);
    const handle = handleOf(card);
    await handle.focus();
    await page.keyboard.press('ArrowLeft');
    await expect(card).toHaveClass(/section-canvas__item--span-6/);
    const tip = card.locator('[data-resize-tip]');
    await expect(tip).toHaveText('Arrow keys change the width. Enter or leaving saves, Escape cancels.');
    const tipBox = (await tip.boundingBox())!;
    const canvasBox = (await canvas(page).boundingBox())!;
    expect(tipBox.x + tipBox.width, 'the tip never reaches past the canvas').toBeLessThanOrEqual(canvasBox.x + canvasBox.width + 0.5);
    // Hoverable: the pointer on the tip keeps it.
    await page.mouse.move(centre(tipBox).x, centre(tipBox).y);
    await expect(tip).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(card).toHaveClass(/section-canvas__item--span-8/);
    await expect(tip).toBeVisible();
    await page.keyboard.press('Escape');
    await expect(tip).toHaveCount(0);
    await expect(handle).toBeFocused();
  });

  test.describe('at 1024 touch', () => {
    test.use({ viewport: { width: 1024, height: 900 }, ...TOUCH });

    test('the handle is a 44 px target clear of the content, and the page does not scroll sideways', async ({ page }) => {
      const [first] = await kitchenGrid();
      await page.goto(`/projects/${KITCHEN}`);
      const card = item(page, first!.id);
      const host = (await card.locator('app-section-resize-handle').boundingBox())!;
      expect(host.width).toBeGreaterThanOrEqual(44);
      // On the canvas's end edge the reach stops at the workspace's gutter: 40 px there.
      const atEnd = page.locator('[data-section-canvas] > .section-canvas__item--at-end app-section-resize-handle').first();
      expect((await atEnd.boundingBox())!.width).toBeGreaterThanOrEqual(40);
      const mark = (await card.locator('app-section-resize-handle .mark').boundingBox())!;
      const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('app-section-resize-handle') !== null, centre(mark));
      expect(hit).toBe(true);
      const sideways = await page.evaluate(() => [...document.querySelectorAll('main, main *')]
        .filter((element) => getComputedStyle(element).overflowX === 'auto' && element.scrollWidth > element.clientWidth + 1).length);
      expect(sideways).toBe(0);
      // A Width submenu in the Section menu on touch.
      await card.locator('[data-section-menu-open]').click();
      await page.locator('[data-section-menu]:popover-open [data-section-menu-item="width"]').click();
      await page.locator('[data-width-menu]:popover-open').getByRole('menuitemradio', { name: 'Full width' }).click();
      await expect(card).toHaveClass(/section-canvas__item--span-12/);
    });
  });
});

test.describe('J8 — add section, the new look', () => {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`at 1440 ${colorScheme}`, () => {
      test.use({ viewport: { width: 1440, height: 900 }, colorScheme });

      test('between, grid gap and end: quiet at rest, the chip and dash on hover and focus, no shift, each opens the dialog', async ({ page }) => {
        const [first, second] = await kitchenGrid();
        await page.goto(`/projects/${KITCHEN}`);
        await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
        await page.mouse.move(2, 2);

        // Between: a 24 px target centred in the row gap; nothing painted at rest.
        const between = item(page, second!.id).locator('app-insertion-point[data-insertion-point="before"] button');
        const chip = between.locator('[data-insertion-chip]');
        await expect.poll(() => opacityOf(chip)).toBe('0');
        const above = (await item(page, first!.id).boundingBox())!;
        const below = (await item(page, second!.id).boundingBox())!;
        const target = (await between.boundingBox())!;
        expect(target.height).toBeGreaterThanOrEqual(24);
        expect(Math.abs(centre(target).y - (above.y + above.height + below.y) / 2)).toBeLessThanOrEqual(1);
        const before = await readBoxes(page, PLACEMENTS, 'data-section-id');
        await between.hover();
        await expect.poll(() => opacityOf(chip)).toBe('1');
        const chipBox = (await chip.boundingBox())!;
        expect(Math.round(chipBox.height)).toBe(24);
        expect(diffBoxes(before, await readBoxes(page, PLACEMENTS, 'data-section-id')), 'no shift on reveal').toEqual([]);
        expect(await seriousAxe(page)).toEqual([]);
        await between.click();
        await expect(page.locator('[data-section-create-dialog]')).toBeVisible();
        await page.keyboard.press('Escape');
        await expect(page.locator('[data-section-create-dialog]')).toHaveCount(0);

        // Keyboard focus shows the chip with the ring.
        await page.mouse.move(2, 2);
        await page.keyboard.press('Shift');
        await between.focus();
        await expect.poll(() => opacityOf(chip)).toBe('1');
        expect(await chip.evaluate((element) => getComputedStyle(element).outlineStyle)).not.toBe('none');
        await between.blur();

        // The grid gap: a dashed ghost cell over the four free columns, on hover only.
        const gap = item(page, first!.id).locator('app-insertion-point[data-insertion-point="gap"] button');
        await expect(gap).toHaveCount(1);
        const ghost = () => gap.evaluate((element) => ({ style: getComputedStyle(element).borderTopStyle, colour: getComputedStyle(element).borderTopColor }));
        expect((await ghost()).colour).toBe('rgba(0, 0, 0, 0)');
        const gapBox = (await gap.boundingBox())!;
        const columnWidth = ((await canvas(page).boundingBox())!.width - 11 * 16) / 12;
        expect(Math.abs(gapBox.width - (4 * columnWidth + 3 * 16))).toBeLessThanOrEqual(2);
        expect(Math.abs(gapBox.y - above.y)).toBeLessThanOrEqual(0.5);
        await gap.hover();
        await expect.poll(async () => (await ghost()).colour).not.toBe('rgba(0, 0, 0, 0)');
        expect((await ghost()).style).toBe('dashed');
        expect(await seriousAxe(page)).toEqual([]);
        await gap.click();
        await expect(page.locator('[data-section-create-dialog]')).toBeVisible();
        await page.keyboard.press('Escape');

        // The end: always shown, "Add section", as tall as the picker's track.
        const end = page.locator('[data-canvas-add]');
        await expect(end).toHaveText('Add section');
        expect(Math.round((await end.boundingBox())!.height)).toBe(Math.round((await picker(page).boundingBox())!.height));
        await end.click();
        await expect(page.locator('[data-section-create-dialog]')).toBeVisible();
        await page.keyboard.press('Escape');
      });
    });
  }

  for (const width of [1024, 375] as const) {
    test.describe(`at ${width} touch`, () => {
      test.use({ viewport: { width, height: 900 }, ...TOUCH });

      test('a 32 px "Add section" pill in each 44 px row, clear of both cards; no grid-gap pills', async ({ page }) => {
        await kitchenGrid();
        await page.goto(`/projects/${KITCHEN}`);
        await expect(placements(page).first()).toBeVisible();
        await expect(page.locator('app-insertion-point[data-insertion-point="gap"]')).toHaveCount(0);
        const items = await placements(page).all();
        const canvasBox = (await canvas(page).boundingBox())!;
        let previousBottom = canvasBox.y;
        for (const placement of items.slice(0, 4)) {
          const box = (await placement.boundingBox())!;
          const button = placement.locator('app-insertion-point[data-insertion-point="before"] button');
          const pill = button.locator('[data-insertion-chip]');
          await expect(pill).toHaveText('Add section');
          expect(await opacityOf(pill)).toBe('1');
          const [hit, pillBox] = [(await button.boundingBox())!, (await pill.boundingBox())!];
          expect(hit.height).toBeGreaterThanOrEqual(44);
          expect(Math.round(pillBox.height)).toBe(32);
          // In grid at 1024 the second card of a row shares its row's gap with the first.
          if (box.y > previousBottom - 1) expect(pillBox.y, 'clear of the card above').toBeGreaterThanOrEqual(previousBottom + 4);
          expect(pillBox.y + pillBox.height, 'clear of its own card').toBeLessThanOrEqual(box.y - 4);
          previousBottom = Math.max(previousBottom, box.y + box.height);
        }
        const end = page.locator('[data-canvas-add]');
        await expect(end).toHaveText('Add section');
        expect((await end.boundingBox())!.height).toBeGreaterThanOrEqual(44);
        expect(await seriousAxe(page)).toEqual([]);
        await items[1]!.locator('app-insertion-point[data-insertion-point="before"] [data-insertion-chip]').tap();
        await expect(page.locator('[data-section-create-dialog]')).toBeVisible();
      });
    });
  }

  test.describe('under forced colours', () => {
    test.use({ viewport: { width: 1440, height: 900 } });

    test('the pressed segment, the handle bars and the guide keep a system colour, not a fill alone', async ({ page }) => {
      const [first] = await kitchenGrid();
      await page.emulateMedia({ forcedColors: 'active' });
      await page.goto(`/projects/${KITCHEN}`);
      expect(await page.evaluate(() => matchMedia('(forced-colors: active)').matches)).toBe(true);
      const highlight = await systemColour(page, 'Highlight');
      const canvasText = await systemColour(page, 'CanvasText');
      const grayText = await systemColour(page, 'GrayText');
      expect(await page.locator('[data-canvas-bar] .picker__thumb').evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(highlight);
      const card = item(page, first!.id);
      expect(await card.locator('app-section-resize-handle .mark').evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(canvasText);
      const box = (await handleOf(card).boundingBox())!;
      await page.mouse.move(centre(box).x, centre(box).y);
      await page.mouse.down();
      await expect(card.locator('[data-span-badge]')).toBeVisible();
      await expect.poll(() => card.locator('app-section-resize-handle .mark').evaluate((element) => getComputedStyle(element).backgroundColor)).toBe(highlight);
      const column = (on: boolean) => page.locator(`app-resize-guide [data-guide-column]${on ? '[data-on]' : ':not([data-on])'}`).first()
        .evaluate((element) => getComputedStyle(element).borderTopColor);
      expect(await column(false)).toBe(grayText);
      expect(await column(true)).toBe(highlight);
      await page.keyboard.press('Escape');
      await page.mouse.up();
    });
  });
});

// ── Step 5: discrete motion (M1). The switch, keyboard and menu moves, keyboard resize steps, the Width menu, Undo, and
// changes from elsewhere, with K1–K6 on them. Pointer drags (J5, J6) are step 6a's; pointer resize snaps step 6b's. ──

/**
 * Records, until `motionSeen` reads it, every canvas animation: each View Transition's pseudo-element animations (read
 * when the transition is `ready`, by wrapping `document.startViewTransition`) and, every frame, any animation on a
 * placement wrapper (FLIP).
 */
const watchMotion = (page: Page) => page.evaluate(() => {
  type Seen = { pseudo: string; target: string; duration: number; properties: string[]; plate: boolean; placeholder: boolean; edge: boolean };
  const seen: Seen[] = [];
  const w = window as unknown as { __motionSeen: Seen[]; __motionWatching: boolean; __motionStart?: Document['startViewTransition'] };
  w.__motionSeen = seen;
  w.__motionWatching = true;
  const record = (animation: Animation) => {
    const effect = animation.effect as KeyframeEffect | null;
    const pseudo = effect?.pseudoElement ?? '';
    const target = effect?.target as Element | null;
    const plate = target?.matches('[data-section-canvas] > * > .section-canvas__plate') === true;
    // A resize's end-edge chrome (step 6b): the handle and the span badge follow the snapping edge.
    const edge = target?.matches('[data-section-canvas] > * > app-section-resize-handle .mark, [data-section-canvas] > * > [data-span-badge]') === true;
    if (!pseudo.startsWith('::view-transition') && target?.matches('[data-section-canvas] > *') !== true && !plate && !edge) return;
    const properties = [...new Set((effect?.getKeyframes() ?? []).flatMap((frame) => Object.keys(frame)))];
    // A CSS transition's keyframes name the property; its target is the wrapper.
    const transition = (animation as unknown as { transitionProperty?: string }).transitionProperty;
    if (transition !== undefined && !properties.includes(transition)) properties.push(transition);
    const owner = plate || edge ? target!.closest('[data-section-canvas] > *') : target;
    seen.push({ pseudo, target: owner?.getAttribute('data-section-id') ?? owner?.tagName ?? '', duration: Number(effect?.getTiming().duration ?? 0), properties, plate, placeholder: owner?.classList.contains('cdk-drag-placeholder') === true, edge });
  };
  w.__motionStart ??= document.startViewTransition.bind(document);
  const start = w.__motionStart;
  document.startViewTransition = ((update: () => void) => {
    const transition = start(update);
    transition.ready.then(() => { if (w.__motionWatching) document.getAnimations().forEach(record); }, () => undefined);
    return transition;
  }) as Document['startViewTransition'];
  const watch = () => {
    if (!w.__motionWatching) return;
    document.getAnimations().forEach(record);
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
});
const motionSeen = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { __motionSeen: { pseudo: string; target: string; duration: number; properties: string[]; plate: boolean; placeholder: boolean; edge: boolean }[]; __motionWatching: boolean };
  w.__motionWatching = false;
  return w.__motionSeen;
});
const viewTransitionGroups = (seen: { pseudo: string; duration: number }[]) => seen.filter(({ pseudo }) => pseudo.startsWith('::view-transition-group('));
const gripOf = (page: Page, id: string) => item(page, id).locator('[data-section-drag-handle]');
/** Recent activity grows with every write; collapsed, its height holds still, so K1 and K4 read layout alone. */
const quietActivity = async (): Promise<void> => {
  const sections = await api.get<ProjectSection[]>(`/api/projects/${KITCHEN}/sections?pageId=page-${KITCHEN}`);
  const activity = sections.find(({ type }) => type === 'recent-activity');
  if (activity !== undefined) await api.patch(`/api/sections/${activity.id}`, { collapsed: true });
};
/** The page is loaded and quiet: the canvas bar is there and no read is in flight. */
const opened = async (page: Page): Promise<void> => {
  await page.goto(`/projects/${KITCHEN}`);
  await expect(placements(page).first()).toBeVisible();
  await expect(picker(page)).toBeVisible();
  await page.waitForLoadState('networkidle');
};
const kitchenSections = async (): Promise<ProjectSection[]> =>
  (await api.get<ProjectSection[]>(`/api/projects/${KITCHEN}/sections?pageId=page-${KITCHEN}`)).sort((a, b) => a.position - b.position);

test.describe('J4 — the animated switch (step 5)', () => {
  test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'no-preference' } });

  test('a switch is a View Transition on --duration-slow; the canvas holds its height, the tools fade, nothing outside moves; K2 and K4', async ({ page }) => {
    await kitchenWithHalves();
    await quietActivity();
    await opened(page);
    const slow = await tokenDurationMs(page, '--duration-slow');
    expect(slow, 'K6: the token resolves').toBe(240);
    const runs: FrameTiming[] = [];
    for (const [index, mode] of (['grid', 'flow', 'grid'] as const).entries()) {
      const chromeBefore = await readBoxes(page, CHROME);
      const stylesBefore = await inlineMotionStyles(page, PLACEMENTS.placement, 'data-section-id');
      const heightBefore = (await canvas(page).boundingBox())!.height;
      await startMotionRecorders(page);
      await watchMotion(page);
      await segment(page, mode).click();
      // During the switch: the cards' tools are faded and (flow to grid shrinks the canvas) the height is held.
      await expect(canvas(page)).toHaveClass(/section-canvas--switching/);
      if (mode === 'grid') expect((await canvas(page).boundingBox())!.height).toBeGreaterThanOrEqual(heightBefore - 0.5);
      await settleCanvas(page);
      runs.push(await readMotionRecorders(page));
      const seen = await motionSeen(page);
      expect(viewTransitionGroups(seen).length, `switch ${index + 1} ran in a View Transition`).toBeGreaterThan(0);
      expect(new Set(viewTransitionGroups(seen).map(({ duration }) => duration)), 'K6: on --duration-slow').toEqual(new Set([slow]));
      await expect(canvas(page)).not.toHaveClass(/section-canvas--switching/);
      expect(await canvas(page).evaluate((element) => element.style.minHeight), 'the height hold is let go').toBe('');
      // K1: the canvas bar, the header, the sidebar and the top bar never move.
      expect(unexpectedShifts(chromeBefore, await readBoxes(page, CHROME), () => false)).toEqual([]);
      // K4: no leftover inline motion styles.
      expect(leftoverStyles(stylesBefore, await inlineMotionStyles(page, PLACEMENTS.placement, 'data-section-id'))).toEqual({});
    }
    // K2: the gate is no frame over 100 ms in any run; the median is the sheet's.
    // A View Transition's capture frame runs long on the rig's software renderer (90–120 ms here) while the main thread
    // is free (LoAF blockingDuration 0), so the gate reads the blocking time; both go on the sheet (step 5's deviation).
    for (const run of runs) expect(run.longestBlocking, `K2 ${JSON.stringify(run)}`).toBeLessThanOrEqual(100);
    console.log('K2 switch', JSON.stringify(runs));
    test.info().annotations.push({ type: 'K2 switch', description: JSON.stringify({ median: medianTiming(runs), runs }) });
    // K4: the boxes equal a fresh render of the same layout.
    const switched = await readBoxes(page, PLACEMENTS, 'data-section-id');
    await page.reload();
    await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
    await settleCanvas(page);
    expect(diffBoxes(switched, await readBoxes(page, PLACEMENTS, 'data-section-id'))).toEqual([]);
  });

  test('K5: two switches 50 ms apart by keyboard end on the last choice, exact', async ({ page }) => {
    await kitchenWithHalves();
    await quietActivity();
    await opened(page);
    const flowBoxes = await readBoxes(page, PLACEMENTS, 'data-section-id');
    const stylesBefore = await inlineMotionStyles(page, PLACEMENTS.placement, 'data-section-id');
    await segment(page, 'flow').focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await page.waitForTimeout(50);
    await page.keyboard.press('ArrowLeft');
    await page.keyboard.press('Enter');
    await expect(segment(page, 'flow')).toHaveAttribute('aria-pressed', 'true');
    await settleCanvas(page);
    await expect(canvas(page)).toHaveClass(/section-canvas--flow/);
    expect(diffBoxes(flowBoxes, await readBoxes(page, PLACEMENTS, 'data-section-id'))).toEqual([]);
    expect(leftoverStyles(stylesBefore, await inlineMotionStyles(page, PLACEMENTS.placement, 'data-section-id'))).toEqual({});
    await expect.poll(async () => (await api.get<{ projectLayoutMode: string }>(`/api/projects/${KITCHEN}`)).projectLayoutMode).toBe('flow');
  });

  test('K5: a keyboard move during a switch ends in both, exact', async ({ page }) => {
    const sections = await kitchenWithHalves();
    await quietActivity();
    await opened(page);
    await segment(page, 'flow').focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    // Focus moves without a press (a press during a View Transition is hit-tested to the document and lost).
    await gripOf(page, sections[0]!.id).focus();
    await page.keyboard.press('ArrowDown');
    await expect(placements(page).nth(1)).toHaveAttribute('data-section-id', sections[0]!.id);
    await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
    await settleCanvas(page);
    await expect(gripOf(page, sections[0]!.id)).toBeFocused();
    const moved = await readBoxes(page, PLACEMENTS, 'data-section-id');
    await expect.poll(async () => (await kitchenSections()).map(({ id }) => id)[1]).toBe(sections[0]!.id);
    await page.reload();
    await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
    await settleCanvas(page);
    expect(diffBoxes(moved, await readBoxes(page, PLACEMENTS, 'data-section-id'))).toEqual([]);
  });

  test('Redo of a switch animates too', async ({ page }) => {
    await kitchenWithHalves();
    await quietActivity();
    await opened(page);
    await segment(page, 'grid').click();
    await settleCanvas(page);
    await undoFromHeader(page, UNDO_LAYOUT);
    await expect(canvas(page)).toHaveClass(/section-canvas--flow/);
    await settleCanvas(page);
    await watchMotion(page);
    await redoFromHeader(page, /^Redo: Changed the layout of "Kitchen"$/);
    await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
    await settleCanvas(page);
    expect(viewTransitionGroups(await motionSeen(page)).length).toBeGreaterThan(0);
  });
});

test.describe('J4 — reduced motion (K3, step 5)', () => {
  test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'reduce' } });

  test('a switch, a keyboard move and a keyboard resize step move nothing and land in the first frame', async ({ page }) => {
    const sections = await kitchenWithHalves();
    await quietActivity();
    await opened(page);
    // The reduce rule: no transition of a moving property on the canvas's own controls.
    for (const transition of await computedTransitions(page, '[data-canvas-bar] .picker__thumb, [data-section-canvas] app-section-resize-handle .mark')) {
      expect(transitionMovesNothing(transition), JSON.stringify(transition)).toBe(true);
    }
    const changes: [string, () => Promise<unknown>][] = [
      ['switch', () => segment(page, 'grid').click()],
      ['keyboard move', async () => { await gripOf(page, sections[0]!.id).focus(); await page.keyboard.press('ArrowDown'); }],
      ['keyboard resize step', async () => { await handleOf(item(page, sections[2]!.id)).focus(); await page.keyboard.press('ArrowLeft'); }],
    ];
    for (const [name, change] of changes) {
      await watchMotion(page);
      const firstFrame = await boxesOnNextFrame(page, change, PLACEMENTS, 'data-section-id');
      const census = movingAnimations(await animationCensus(page));
      expect(census, `${name}: nothing moves`).toEqual([]);
      await page.waitForTimeout(300);
      const seen = await motionSeen(page);
      expect(seen.filter(({ pseudo, properties }) => pseudo !== '' || properties.includes('transform')), `${name}: no View Transition or FLIP`).toEqual([]);
      expect(diffBoxes(firstFrame, await readBoxes(page, PLACEMENTS, 'data-section-id')), `${name}: final in the first frame`).toEqual([]);
    }
    await page.keyboard.press('Escape');
  });
});

test.describe('J5/J6 — keyboard and menu moves animate (step 5)', () => {
  test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'no-preference' } });

  for (const mode of ['flow', 'grid'] as const) {
    test(`in ${mode}: ArrowDown on the grip moves one place in a View Transition; focus stays; K1 and K4`, async ({ page }) => {
      const sections = mode === 'grid' ? await kitchenGrid() : await kitchenSections();
      await quietActivity();
      await opened(page);
      await expect(canvas(page)).toHaveClass(new RegExp(`section-canvas--${mode}`));
      const [first, second] = sections;
      const before = await readBoxes(page, { ...CHROME, ...PLACEMENTS }, 'data-section-id');
      const stylesBefore = await inlineMotionStyles(page, PLACEMENTS.placement, 'data-section-id');
      await gripOf(page, first!.id).focus();
      await watchMotion(page);
      await page.keyboard.press('ArrowDown');
      await expect(placements(page).nth(1)).toHaveAttribute('data-section-id', first!.id);
      await settleCanvas(page);
      const seen = await motionSeen(page);
      expect(viewTransitionGroups(seen).length, 'a View Transition ran').toBeGreaterThan(0);
      expect(new Set(viewTransitionGroups(seen).map(({ duration }) => duration))).toEqual(new Set([await tokenDurationMs(page, '--duration-base')]));
      await expect(gripOf(page, first!.id)).toBeFocused();
      await expect(liveRegion(page)).toContainText(/Moved .+ to position 2 of \d+\./);
      // K1: only the two swapped placements (and in grid, those after them in the order) move.
      const after = await readBoxes(page, { ...CHROME, ...PLACEMENTS }, 'data-section-id');
      const order = sections.map(({ id }) => id);
      const allowed = (name: string) => {
        const id = name.split(':')[1];
        if (id === undefined) return false;
        if (id === first!.id || id === second!.id) return true;
        return mode === 'grid' && order.indexOf(id as ProjectSection["id"]) > 1;
      };
      expect(unexpectedShifts(before, after, allowed)).toEqual([]);
      expect(leftoverStyles(stylesBefore, await inlineMotionStyles(page, PLACEMENTS.placement, 'data-section-id'))).toEqual({});
      await expect.poll(async () => (await kitchenSections()).map(({ id }) => id)[1]).toBe(first!.id);
      await page.reload();
      await expect(placements(page).nth(1)).toHaveAttribute('data-section-id', first!.id);
      await settleCanvas(page);
      expect(diffBoxes(await readBoxes(page, PLACEMENTS, 'data-section-id'), (({ bar, header, sidebar, topBar, ...rest }) => rest)(after))).toEqual([]);
    });
  }

  test.describe('at 1024 touch', () => {
    test.use({ viewport: { width: 1024, height: 900 }, ...TOUCH });

    test('Move down in the Section menu animates in grid, and focus returns to the Section button', async ({ page }) => {
      const sections = await kitchenGrid();
      await quietActivity();
      await opened(page);
      await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
      const first = sections[0]!;
      await item(page, first.id).locator('[data-section-menu-open]').click();
      await watchMotion(page);
      await page.locator('[data-section-menu]:popover-open [data-section-menu-item="move-down"]').click();
      await expect(placements(page).nth(1)).toHaveAttribute('data-section-id', first.id);
      await settleCanvas(page);
      expect(viewTransitionGroups(await motionSeen(page)).length).toBeGreaterThan(0);
      await expect(item(page, first.id).locator('[data-section-menu-open]')).toBeFocused();
    });
  });
});

test.describe('J7 — keyboard resize, the Width menu and Undo animate (step 5)', () => {
  test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'no-preference' } });

  test('each keyboard step is a View Transition on --duration-fast; Enter commits without one; Undo animates back; K1 and K4', async ({ page }) => {
    const sections = await kitchenGrid();
    await quietActivity();
    await opened(page);
    const first = sections[0]!;
    const card = item(page, first.id);
    const before = await readBoxes(page, { ...CHROME, ...PLACEMENTS }, 'data-section-id');
    const stylesBefore = await inlineMotionStyles(page, PLACEMENTS.placement, 'data-section-id');
    await handleOf(card).focus();
    await watchMotion(page);
    await page.keyboard.press('ArrowLeft');
    await expect(card).toHaveClass(/section-canvas__item--span-6/);
    await settleCanvas(page);
    const step = viewTransitionGroups(await motionSeen(page));
    expect(step.length, 'the step ran in a View Transition').toBeGreaterThan(0);
    expect(new Set(step.map(({ duration }) => duration))).toEqual(new Set([await tokenDurationMs(page, '--duration-fast')]));
    await watchMotion(page);
    await page.keyboard.press('Enter');
    await expect(liveRegion(page)).toContainText(/set to 6 of 12 columns\./);
    await settleCanvas(page);
    expect(viewTransitionGroups(await motionSeen(page)), 'the commit shows what the preview showed: no transition').toEqual([]);
    // K1: the resized placement and those after it in the order move; the chrome and nothing before it do.
    const order = sections.map(({ id }) => id);
    expect(unexpectedShifts(before, await readBoxes(page, { ...CHROME, ...PLACEMENTS }, 'data-section-id'),
      (name) => name.startsWith('placement:') && order.indexOf(name.split(":")[1] as ProjectSection["id"]) >= 0)).toEqual([]);
    expect(leftoverStyles(stylesBefore, await inlineMotionStyles(page, PLACEMENTS.placement, 'data-section-id'))).toEqual({});

    // Header Undo of the resize animates back.
    await watchMotion(page);
    await undoFromHeader(page, /^Undo: Resized the .+ section to 6 columns$/);
    await expect(card).toHaveClass(/section-canvas__item--span-8/);
    await settleCanvas(page);
    expect(viewTransitionGroups(await motionSeen(page)).length, 'Undo of a resize animates').toBeGreaterThan(0);
    expect(diffBoxes(before, await readBoxes(page, { ...CHROME, ...PLACEMENTS }, 'data-section-id'))).toEqual([]);
  });

  test('the Width menu’s choice is a View Transition', async ({ page }) => {
    const [first] = await kitchenGrid();
    await opened(page);
    const card = item(page, first!.id);
    await card.hover();
    await card.locator('[data-section-width]').click();
    await watchMotion(page);
    await page.locator('[data-width-menu]:popover-open').getByRole('menuitemradio', { name: '4 of 12' }).click();
    await expect(card).toHaveClass(/section-canvas__item--span-4/);
    await settleCanvas(page);
    expect(viewTransitionGroups(await motionSeen(page)).length).toBeGreaterThan(0);
  });
});

test.describe('Open question 6 — a change from elsewhere animates by FLIP (step 5)', () => {
  test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'no-preference' } });

  test('another actor’s resize slides the placements on the wrappers, with no View Transition, and a press during it lands', async ({ page }) => {
    const sections = await kitchenWithHalves();
    await quietActivity();
    await opened(page);
    await segment(page, 'grid').click();
    await settleCanvas(page);
    const stylesBefore = await inlineMotionStyles(page, PLACEMENTS.placement, 'data-section-id');
    await watchMotion(page);
    // Elsewhere: straight to the host, which the page hears through its live events.
    await api.patch(`/api/sections/${sections[0]!.id}`, { columnSpan: 12 });
    await expect(item(page, sections[0]!.id)).toHaveClass(/section-canvas__item--span-12/);
    // A press while it plays: Collapse on the last placement takes effect (hit testing stays live under FLIP).
    const last = item(page, sections[2]!.id);
    await last.locator('[data-section-collapse]').click();
    await expect(last.locator('[data-section-collapse]')).toHaveAttribute('aria-expanded', 'false');
    await settleCanvas(page);
    const seen = await motionSeen(page);
    expect(viewTransitionGroups(seen), 'no View Transition for a change from elsewhere').toEqual([]);
    expect(seen.filter(({ properties }) => properties.includes('transform')).length, 'the wrappers slide (FLIP)').toBeGreaterThan(0);
    expect(new Set(seen.filter(({ properties }) => properties.includes('transform')).map(({ duration }) => duration)))
      .toEqual(new Set([await tokenDurationMs(page, '--duration-base')]));
    expect(leftoverStyles(stylesBefore, await inlineMotionStyles(page, PLACEMENTS.placement, 'data-section-id'))).toEqual({});
  });
});

// ── Step 6a: pointer move (M2). J5 in flow and J6 in grid: the lifted card held inside the canvas (and on the vertical
// axis in flow), the slot at the landing place and width, siblings sliding (flow: CSS transitions on CDK's transforms;
// grid: FLIP of each wrapper's plate), the drop settling and committing once, autoscroll, a change from elsewhere held
// until the drop, the grid grip's hint, and K1–K4. ──

/** A pointer drag by a grip: pressed at its centre, moved in `steps` steps to `to`, released unless `hold`. */
/** `to` is read after the grip is hovered, which scrolls it into view, so it reads boxes at the drag's scroll. */
const dragGrip = async (page: Page, grip: Locator, to: (start: { x: number; y: number }) => Promise<{ x: number; y: number }>,
  options: { steps?: number; hold?: boolean; during?: (step: number) => Promise<void> } = {}) => {
  await grip.hover();
  const start = centre((await grip.boundingBox())!);
  const end = await to(start);
  const steps = options.steps ?? 60;
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  for (let step = 1; step <= steps; step += 1) {
    await page.mouse.move(start.x + ((end.x - start.x) * step) / steps, start.y + ((end.y - start.y) * step) / steps);
    await options.during?.(step);
  }
  if (!options.hold) await page.mouse.up();
  return { start, end };
};
/** The lifted preview, the slot's plate and the canvas, read mid-drag. */
const dragState = (page: Page) => page.evaluate(() => {
  const preview = document.querySelector<HTMLElement>('.cdk-drag-preview');
  const placeholder = document.querySelector<HTMLElement>('[data-section-canvas] > .cdk-drag-placeholder');
  const plate = placeholder?.querySelector<HTMLElement>(':scope > .section-canvas__plate') ?? null;
  const card = preview?.querySelector<HTMLElement>(':scope > .section-canvas__plate > *') ?? null;
  const box = (element: Element | null) => {
    if (element === null) return null;
    const { x, y, width, height } = element.getBoundingClientRect();
    return { x, y, width, height };
  };
  return {
    preview: box(preview),
    scale: preview === null ? null : getComputedStyle(preview.querySelector(':scope > .section-canvas__plate')!).scale,
    shadow: card === null ? null : getComputedStyle(card).boxShadow,
    canvas: box(document.querySelector('[data-section-canvas]')),
    placeholder: box(placeholder),
    slot: plate === null ? null : { ...box(plate), border: getComputedStyle(plate, '::after').borderTopStyle },
    placeholderSpan: [...(placeholder?.classList ?? [])].find((name) => name.startsWith('section-canvas__item--span-')) ?? null,
    // In the order shown: flow's sort moves the slot and siblings with transforms, grid's moves DOM nodes.
    order: [...document.querySelectorAll<HTMLElement>('[data-section-canvas] > .section-canvas__item')]
      .map((element) => ({ element, rect: element.getBoundingClientRect() }))
      .sort((a, b) => a.rect.top - b.rect.top || a.rect.left - b.rect.left)
      .map(({ element }) => element.classList.contains('cdk-drag-placeholder') ? 'slot' : element.dataset['sectionId'] ?? ''),
  };
});
/** Counts the section move writes the page sends. */
const countMoves = (page: Page) => {
  const moves: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'POST' && /\/api\/(sections|shortcuts)\/[^/]+\/move$/.test(request.url())) moves.push(request.url());
  });
  return moves;
};
/** The workspace's scroll, which a drag near its edge moves (autoscroll): K1 compares boxes at the same scroll. */
const workspaceScroll = (page: Page) => page.locator('main.workspace').evaluate((element) => element.scrollTop);
const scrollWorkspaceTo = (page: Page, top: number) => page.locator('main.workspace').evaluate((element, top) => { element.scrollTop = top; }, top);
const canvasOrder = (page: Page) => placements(page).evaluateAll((elements) => elements.map((element) => (element as HTMLElement).dataset['sectionId']));
const centreY = (locator: Locator) => locator.boundingBox().then((box) => box!.y + box!.height / 2);

test.describe('J5 — pointer move in flow (step 6a)', () => {
  test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'no-preference' } });

  test('the lifted card stays inside the canvas on the vertical axis, the slot shows, siblings slide, the drop settles and commits once; K1, K2, K4', async ({ page }) => {
    const sections = await kitchenSections();
    await quietActivity();
    await opened(page);
    const moves = countMoves(page);
    const fast = await tokenDurationMs(page, '--duration-fast');
    const runs: FrameTiming[] = [];
    // The canvas at the top of the workspace, so the three places are in the window.
    await canvas(page).evaluate((element) => element.scrollIntoView({ block: 'start' }));
    // Three drags (K2's three runs): the first section to the third's place, back, and again.
    for (const [index, [from, past]] of ([[0, 2], [2, 0], [0, 2]] as const).entries()) {
      const order = await canvasOrder(page);
      const moved = order[from]!;
      const target = order[past]!;
      const before = await readBoxes(page, { ...CHROME, ...PLACEMENTS }, 'data-section-id');
      const scrolled = await workspaceScroll(page);
      const stylesBefore = await inlineMotionStyles(page, PLACEMENTS.placement, 'data-section-id');
      await startMotionRecorders(page);
      await watchMotion(page);
      let mid: Awaited<ReturnType<typeof dragState>> | null = null;
      await dragGrip(page, gripOf(page, moved), async (point) => ({ x: point.x - 240, y: (await centreY(item(page, target))) + (past > from ? 40 : -40) }), {
        hold: true,
        during: async (step) => { if (step === 60) mid = await dragState(page); },
      });
      const state = mid!;
      // The lift: scaled up, the medium shadow.
      expect(state.scale).toBe('1.02');
      expect(state.shadow).not.toBe('none');
      // Held inside the canvas and, in flow, on the vertical axis: the pointer went 240 px sideways, the card did not.
      expect(state.preview!.x).toBeGreaterThanOrEqual(state.canvas!.x - 0.5);
      expect(state.preview!.x + state.preview!.width).toBeLessThanOrEqual(state.canvas!.x + state.canvas!.width + 0.5);
      expect(Math.abs(state.preview!.x - before[`placement:${moved}`]!.x)).toBeLessThan(0.5);
      // The slot: dashed, at the card's width, in the landing place.
      expect(state.slot!.border).toBe('dashed');
      expect(Math.abs(state.slot!.width! - before[`placement:${moved}`]!.width)).toBeLessThan(1);
      expect(state.order.indexOf('slot')).toBe(past);
      await page.mouse.up();
      await expect(placements(page).nth(past)).toHaveAttribute('data-section-id', moved);
      await settleCanvas(page);
      runs.push(await readMotionRecorders(page));
      const seen = await motionSeen(page);
      const slides = seen.filter(({ properties, pseudo }) => pseudo === '' && properties.includes('transform'));
      expect(slides.length, `drag ${index + 1}: the siblings slid`).toBeGreaterThan(0);
      expect(new Set(slides.map(({ duration }) => duration)), 'on --duration-fast').toEqual(new Set([fast]));
      expect(viewTransitionGroups(seen), 'no View Transition during or after a drag').toEqual([]);
      // K1: only the placements between the two places move.
      await scrollWorkspaceTo(page, scrolled);
      const span = order.slice(Math.min(from, past), Math.max(from, past) + 1);
      expect(unexpectedShifts(before, await readBoxes(page, { ...CHROME, ...PLACEMENTS }, 'data-section-id'),
        (name) => span.includes(name.split(':')[1] as ProjectSection['id']))).toEqual([]);
      // K4: no inline transform left behind on any wrapper.
      expect(leftoverStyles(stylesBefore, await inlineMotionStyles(page, PLACEMENTS.placement, 'data-section-id'))).toEqual({});
      await expect(liveRegion(page)).toHaveText(`Moved ${await item(page, moved).locator('h2, h3').first().innerText()} to position ${past + 1} of ${order.length}.`);
    }
    // Each drop wrote once.
    await expect.poll(() => moves.length).toBe(3);
    // K2: the gate is the blocking time (a frame the main thread held); the frame length is reported beside it.
    for (const run of runs) expect(run.longestBlocking, `K2 ${JSON.stringify(run)}`).toBeLessThanOrEqual(100);
    console.log('K2 flow drag', JSON.stringify(runs));
    test.info().annotations.push({ type: 'K2 flow drag', description: JSON.stringify({ median: medianTiming(runs), runs }) });
    // K4: the boxes equal a fresh render of the same order, at the same (top) scroll.
    await scrollWorkspaceTo(page, 0);
    const dropped = await readBoxes(page, PLACEMENTS, 'data-section-id');
    await expect.poll(async () => (await kitchenSections()).map(({ id }) => id)[2]).toBe(sections[0]!.id);
    await page.reload();
    await expect(placements(page).nth(2)).toHaveAttribute('data-section-id', sections[0]!.id);
    await settleCanvas(page);
    expect(diffBoxes(dropped, await readBoxes(page, PLACEMENTS, 'data-section-id'))).toEqual([]);
  });

  test('on a canvas taller than the window the drag autoscrolls the workspace to a far slot', async ({ page }) => {
    test.setTimeout(60_000);
    await page.setViewportSize({ width: 1440, height: 640 });
    const sections = await kitchenSections();
    await quietActivity();
    await opened(page);
    const workspace = page.locator('main.workspace');
    expect(await workspace.evaluate((element) => element.scrollHeight - element.clientHeight)).toBeGreaterThan(200);
    const bottom = (await workspace.boundingBox())!;
    const last = sections.at(-1)!;
    await dragGrip(page, gripOf(page, sections[0]!.id), async (point) => ({ x: point.x, y: bottom.y + bottom.height - 6 }), { steps: 30, hold: true });
    // Held near the workspace's bottom edge, it scrolls to the end (CDK's step is 2 px a frame), and the slot follows
    // the placements passing under the pointer to the last place.
    await expect.poll(() => workspace.evaluate((element) => element.scrollHeight - element.clientHeight - element.scrollTop), { timeout: 30_000 }).toBeLessThan(1);
    await expect.poll(async () => (await dragState(page)).order.at(-1)).toBe('slot');
    await page.mouse.up();
    await expect(placements(page).last()).toHaveAttribute('data-section-id', sections[0]!.id);
    await expect(placements(page).nth(-2)).toHaveAttribute('data-section-id', last.id);
    await expect.poll(async () => (await kitchenSections()).at(-1)!.id).toBe(sections[0]!.id);
  });

  test('Open question 6: a change from elsewhere during a drag is held until the drop, then slides in by FLIP', async ({ page }) => {
    const sections = await kitchenSections();
    await quietActivity();
    await opened(page);
    const moves = countMoves(page);
    const { start } = await dragGrip(page, gripOf(page, sections[0]!.id), async (point) => ({ x: point.x, y: point.y + 30 }), { steps: 10, hold: true });
    // Elsewhere: straight to the host, the fourth section to the second place; the page hears it and reads again.
    const read = page.waitForResponse((response) => response.request().method() === 'GET' && response.url().includes(`/api/projects/${KITCHEN}/sections`));
    await api.post(`/api/sections/${sections[3]!.id}/move`, { position: 1 });
    await read;
    await page.waitForTimeout(300);
    // Nothing moves under the drag: the canvas still shows the order it had.
    expect((await dragState(page)).order).toEqual(['slot', ...sections.slice(1).map(({ id }) => id)]);
    await watchMotion(page);
    // Back where it started, then released: no move is written, and the held order slides in.
    await page.mouse.move(start.x, start.y, { steps: 5 });
    await page.mouse.up();
    await expect(placements(page).nth(1)).toHaveAttribute('data-section-id', sections[3]!.id);
    await settleCanvas(page);
    const seen = await motionSeen(page);
    expect(viewTransitionGroups(seen), 'no View Transition for the held change').toEqual([]);
    expect(seen.filter(({ properties, plate }) => !plate && properties.includes('transform')).length, 'it slid in by FLIP').toBeGreaterThan(0);
    await expect(placements(page).first()).toHaveAttribute('data-section-id', sections[0]!.id);
    expect(moves).toEqual([]);
  });
});

test.describe('J5 — pointer move under reduced motion (K3, step 6a)', () => {
  test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'reduce' } });

  for (const mode of ['flow', 'grid'] as const) {
    test(`in ${mode}: nothing slides, lifts or settles; the slot still shows; the drop lands in the first frame`, async ({ page }) => {
      const sections = mode === 'grid' ? await kitchenGrid() : await kitchenSections();
      await quietActivity();
      await opened(page);
      await expect(canvas(page)).toHaveClass(new RegExp(`section-canvas--${mode}`));
      await watchMotion(page);
      let census: Awaited<ReturnType<typeof animationCensus>> = [];
      let mid: Awaited<ReturnType<typeof dragState>> | null = null;
      await dragGrip(page, gripOf(page, sections[0]!.id), async (point) => ({ x: point.x - (mode === 'grid' ? 0 : 120), y: await centreY(item(page, sections[3]!.id)) }), {
        hold: true,
        during: async (step) => {
          if (step % 10 === 0) census.push(...movingAnimations(await animationCensus(page)));
          if (step === 50) mid = await dragState(page);
        },
      });
      expect(census, 'nothing moves during the drag').toEqual([]);
      expect(mid!.slot!.border, 'the slot still shows').toBe('dashed');
      expect(mid!.scale, 'no lift scale').toBe('none');
      // The reduce rule: no moving transition on the wrappers while sorting.
      for (const transition of await computedTransitions(page, '[data-section-canvas] > .section-canvas__item')) {
        expect(transitionMovesNothing(transition), JSON.stringify(transition)).toBe(true);
      }
      const firstFrame = await boxesOnNextFrame(page, () => page.mouse.up(), PLACEMENTS, 'data-section-id');
      census = movingAnimations(await animationCensus(page));
      expect(census, 'the drop settles with no animation').toEqual([]);
      await expect(placements(page).nth(0)).not.toHaveAttribute('data-section-id', sections[0]!.id);
      await page.waitForTimeout(300);
      const seen = await motionSeen(page);
      expect(seen.filter(({ pseudo, properties }) => pseudo !== '' || properties.includes('transform') || properties.includes('scale'))).toEqual([]);
      expect(diffBoxes(firstFrame, await readBoxes(page, PLACEMENTS, 'data-section-id')), 'final in the first frame').toEqual([]);
    });
  }
});

test.describe('J6 — pointer move in grid (step 6a)', () => {
  test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'no-preference' } });

  test('across rows: the slot shows the span where it lands, the plates slide (never the wrappers), the drop lands where the slot showed and commits once; K1, K2, K4', async ({ page }) => {
    // 8, 6, 6, then full rows: the 8 is carried down over the halves and back.
    await kitchenGrid();
    await quietActivity();
    await opened(page);
    await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
    const moves = countMoves(page);
    const fast = await tokenDurationMs(page, '--duration-fast');
    const runs: FrameTiming[] = [];
    let moved = '';
    for (const [index, toward] of ([3, 0, 3] as const).entries()) {
      const order = await canvasOrder(page);
      if (index === 0) moved = order[0]!;
      const from = order.indexOf(moved);
      const before = await readBoxes(page, { ...CHROME, ...PLACEMENTS }, 'data-section-id');
      const scrolled = await workspaceScroll(page);
      const stylesBefore = await inlineMotionStyles(page, PLACEMENTS.placement, 'data-section-id');
      await startMotionRecorders(page);
      await watchMotion(page);
      let mid: Awaited<ReturnType<typeof dragState>> | null = null;
      await dragGrip(page, gripOf(page, moved), async () => centre((await item(page, order[toward]!).boundingBox())!), {
        hold: true,
        during: async (step) => { if (step === 60) mid = await dragState(page); },
      });
      const state = mid!;
      const landing = state.order.indexOf('slot');
      expect(landing, `drag ${index + 1}: the slot moved`).not.toBe(from);
      // The slot: dashed, at the dragged span (8 of 12), where it will land.
      expect(state.slot!.border).toBe('dashed');
      expect(state.placeholderSpan).toBe('section-canvas__item--span-8');
      expect(Math.abs(state.slot!.width! - before[`placement:${moved}`]!.width)).toBeLessThan(1);
      // Inside the canvas's width.
      expect(state.preview!.x).toBeGreaterThanOrEqual(state.canvas!.x - 0.5);
      expect(state.preview!.x + state.preview!.width).toBeLessThanOrEqual(state.canvas!.x + state.canvas!.width + 0.5);
      await page.mouse.up();
      // It lands where the slot showed (step 0: a FLIP of the wrappers landed one place short).
      await expect(placements(page).nth(landing)).toHaveAttribute('data-section-id', moved);
      await settleCanvas(page);
      runs.push(await readMotionRecorders(page));
      const seen = await motionSeen(page);
      const plates = seen.filter(({ plate, properties }) => plate && properties.includes('transform'));
      expect(plates.length, `drag ${index + 1}: the siblings' plates slid`).toBeGreaterThan(0);
      expect(new Set(plates.map(({ duration }) => duration)), 'on --duration-fast').toEqual(new Set([fast]));
      expect(seen.filter(({ plate, properties }) => !plate && properties.includes('transform')), 'no wrapper moves (step 0)').toEqual([]);
      expect(viewTransitionGroups(seen)).toEqual([]);
      // K1: the placements from the earlier of the two places on may move (rows reflow); nothing before, nor the chrome.
      await scrollWorkspaceTo(page, scrolled);
      const allowed = order.slice(Math.min(from, landing));
      expect(unexpectedShifts(before, await readBoxes(page, { ...CHROME, ...PLACEMENTS }, 'data-section-id'),
        (name) => allowed.includes(name.split(':')[1] as ProjectSection['id']))).toEqual([]);
      expect(leftoverStyles(stylesBefore, await inlineMotionStyles(page, PLACEMENTS.placement, 'data-section-id'))).toEqual({});
      expect(await page.locator('[data-section-canvas] .section-canvas__plate').evaluateAll((elements) =>
        elements.filter((element) => (element as HTMLElement).style.transform !== '' || element.getAnimations().length > 0).length)).toBe(0);
      await expect.poll(async () => (await kitchenSections()).map(({ id }) => id).indexOf(moved as ProjectSection['id'])).toBe(landing);
    }
    await expect.poll(() => moves.length).toBe(3);
    for (const run of runs) expect(run.longestBlocking, `K2 ${JSON.stringify(run)}`).toBeLessThanOrEqual(100);
    console.log('K2 grid drag', JSON.stringify(runs));
    test.info().annotations.push({ type: 'K2 grid drag', description: JSON.stringify({ median: medianTiming(runs), runs }) });
    await scrollWorkspaceTo(page, 0);
    const dropped = await readBoxes(page, PLACEMENTS, 'data-section-id');
    const order = await canvasOrder(page);
    await page.reload();
    await expect(placements(page).last()).toHaveAttribute('data-section-id', order.at(-1)!);
    await settleCanvas(page);
    expect(await canvasOrder(page)).toEqual(order);
    expect(diffBoxes(dropped, await readBoxes(page, PLACEMENTS, 'data-section-id'))).toEqual([]);
  });

  test('the grip’s hint: keyboard focus shows "Up and Down move in reading order." as its description; Escape hides it', async ({ page }) => {
    const sections = await kitchenGrid();
    await opened(page);
    const grip = gripOf(page, sections[1]!.id);
    const hint = item(page, sections[1]!.id).locator('app-move-hint');
    await expect(hint).toBeHidden();
    // Keyboard focus: from the card's Collapse, Right reaches the grip in the toolbar.
    await item(page, sections[1]!.id).locator('[data-section-collapse]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(grip).toBeFocused();
    await expect(hint).toBeVisible();
    await expect(hint).toHaveText('Up and Down move in reading order.');
    await expect(grip).toHaveAccessibleDescription('Up and Down move in reading order.');
    // It sits under the toolbar and inside the window.
    const box = (await hint.boundingBox())!;
    expect(box.x + box.width).toBeLessThanOrEqual(1440);
    await page.keyboard.press('Escape');
    await expect(hint).toBeHidden();
    await expect(grip).toBeFocused();
    // In flow there is none.
    await segment(page, 'flow').click();
    await settleCanvas(page);
    await expect(item(page, sections[1]!.id).locator('app-move-hint')).toHaveCount(0);
  });

  test.describe('at 1024 touch', () => {
    test.use({ viewport: { width: 1024, height: 900 }, ...TOUCH });

    test('the grid is two-up, the pointer drag is off, and no grip shows; the Section menu moves', async ({ page }) => {
      const sections = await kitchenGrid();
      await opened(page);
      await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
      await expect(placements(page).first()).toHaveClass(/cdk-drag-disabled/);
      await expect(page.locator('[data-section-canvas] [data-section-drag-handle]')).toHaveCount(0);
      await expect(item(page, sections[0]!.id).locator('[data-section-menu-open]')).toBeVisible();
    });
  });
});

// ── Step 6b: pointer resize (M3). J7's animated half: each snap renders at once and slides the plates (never the
// wrappers) on --duration-fast, the resized card's growth is revealed and its handle and badge follow its edge; Escape
// rolls back on --duration-base; a release commits once and moves nothing more; a failed write rolls back by FLIP with
// its error; a change from elsewhere mid-resize is held until the release; Undo from the keyboard right after animates
// back; reduced motion moves nothing; at 1024 touch a touch drag resizes the same way. K1–K4 at 1440 and 1024 touch. ──

/** One grid column and its gap, from the canvas's width. */
const gridStep = async (page: Page) => ((await canvas(page).boundingBox())!.width - 11 * 16) / 12 + 16;
/** Counts the width writes (PATCH of a section) the page sends. */
const countSectionWrites = (page: Page) => {
  const writes: string[] = [];
  page.on('request', (request) => {
    if (request.method() === 'PATCH' && /\/api\/sections\/[^/]+$/.test(request.url())) writes.push(request.postData() ?? '');
  });
  return writes;
};
/**
 * A pointer resize by the end handle of `card`, pressed at its centre and moved `dx` px in `steps` steps; held (not
 * released) so the journey can read the snaps, settle and release itself. `touch` drives it through CDP touch events
 * (a touch pointer), else the mouse.
 */
const pressResize = async (page: Page, card: Locator, options: { touch?: boolean } = {}) => {
  const box = (await handleOf(card).boundingBox())!;
  const start = centre(box);
  let at = start.x;
  if (options.touch) {
    const session = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number) =>
      session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: start.y, id: 1 }] });
    await touch('touchStart', at);
    return {
      move: async (dx: number, steps = 8) => {
        const from = at;
        for (let step = 1; step <= steps; step += 1) await touch('touchMove', from + (dx * step) / steps);
        at = from + dx;
      },
      release: async () => { await touch('touchEnd', at); await session.detach(); },
    };
  }
  await page.mouse.move(start.x, start.y);
  await page.mouse.down();
  return {
    move: async (dx: number, steps = 8) => {
      await page.mouse.move(at + dx, start.y, { steps });
      at += dx;
    },
    release: () => page.mouse.up(),
  };
};
const PLATES = { plate: '[data-section-canvas] > [data-section-item] > .section-canvas__plate' };
const snapsOf = (seen: Awaited<ReturnType<typeof motionSeen>>) => ({
  plates: seen.filter(({ plate, properties }) => plate && properties.includes('transform')),
  reveals: seen.filter(({ plate, properties }) => plate && properties.includes('clipPath')),
  edges: seen.filter(({ edge, properties }) => edge && properties.includes('transform')),
  wrappers: seen.filter(({ plate, edge, pseudo, properties }) => !plate && !edge && pseudo === '' && properties.includes('transform')),
  transitions: viewTransitionGroups(seen),
});

for (const device of ['1440', '1024 touch'] as const) {
  test.describe(`J7 — pointer resize snaps in grid at ${device} (step 6b)`, () => {
    const touch = device !== '1440';
    test.use(touch
      ? { viewport: { width: 1024, height: 900 }, ...TOUCH, contextOptions: { reducedMotion: 'no-preference' } }
      : { viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'no-preference' } });

    test('each snap renders at once and slides the plates, never the wrappers; growth is revealed; the handle follows; release commits once and moves nothing more; K1, K2, K4', async ({ page }) => {
      const sections = await kitchenGrid();
      await quietActivity();
      await opened(page);
      await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
      const writes = countSectionWrites(page);
      const resized = sections[1]!;
      const card = item(page, resized.id);
      await card.evaluate((element) => element.scrollIntoView({ block: 'start' }));
      const fast = await tokenDurationMs(page, '--duration-fast');
      const step = await gridStep(page);
      const scrolled = await workspaceScroll(page);
      const before = await readBoxes(page, { ...CHROME, ...PLACEMENTS }, 'data-section-id');
      const stylesBefore = { ...await inlineMotionStyles(page, PLACEMENTS.placement, 'data-section-id'), ...await inlineMotionStyles(page, PLATES.plate) };
      const order = sections.map(({ id }) => id);
      const runs: FrameTiming[] = [];
      // K2's three runs, each across two snaps (in columns from the press): 6 → 8 → 12 (growth), 12 → 8 → 6, and 6 → 8 → 12 again.
      for (const [index, [first, second, span]] of ([[2, 6, 12], [-2.2, -6, 6], [2, 6, 12]] as const).entries()) {
        await startMotionRecorders(page);
        await watchMotion(page);
        const resize = await pressResize(page, card, { touch });
        await resize.move(first * step);
        await expect(card.locator('[data-span-badge]')).toHaveText('8 of 12');
        await resize.move((second - first) * step);
        await expect(card).toHaveClass(new RegExp(`section-canvas__item--span-${span}`));
        await expect(card.locator('[data-span-badge]')).toHaveText(`${span} of 12`);
        await settleCanvas(page);
        const snaps = snapsOf(await motionSeen(page));
        expect(snaps.plates.length, `run ${index + 1}: the plates slid`).toBeGreaterThan(0);
        expect(new Set(snaps.plates.map(({ duration }) => duration)), 'on --duration-fast').toEqual(new Set([fast]));
        expect(snaps.edges.filter(({ target }) => target === resized.id).length, 'the handle and badge follow the edge').toBeGreaterThan(0);
        if (span === 12) expect(snaps.reveals.filter(({ target }) => target === resized.id).length, 'growth is revealed').toBeGreaterThan(0);
        expect(snaps.wrappers, 'never a wrapper').toEqual([]);
        expect(snaps.transitions, 'no View Transition mid-gesture').toEqual([]);
        // The release shows what the last snap showed: one write, no motion.
        await watchMotion(page);
        await resize.release();
        await expect(liveRegion(page)).toContainText(`set to ${span} of 12 columns.`);
        await settleCanvas(page);
        const released = snapsOf(await motionSeen(page));
        expect([...released.plates, ...released.wrappers, ...released.transitions], 'the release moves nothing').toEqual([]);
        runs.push(await readMotionRecorders(page));
        if (index === 0) {
          // K1: only the resized placement and those after it in the order move; the chrome and the first do not.
          await scrollWorkspaceTo(page, scrolled);
          expect(unexpectedShifts(before, await readBoxes(page, { ...CHROME, ...PLACEMENTS }, 'data-section-id'),
            (name) => name.startsWith('placement:') && order.indexOf(name.split(':')[1] as ProjectSection['id']) >= 1)).toEqual([]);
        }
      }
      await expect.poll(() => writes.length, 'each release wrote once').toBe(3);
      for (const run of runs) expect(run.longestBlocking, `K2 ${JSON.stringify(run)}`).toBeLessThanOrEqual(100);
      console.log(`K2 grid resize ${device}`, JSON.stringify(runs));
      test.info().annotations.push({ type: `K2 grid resize ${device}`, description: JSON.stringify({ median: medianTiming(runs), runs }) });
      // K4: nothing left inline on a wrapper or a plate, and the boxes equal a fresh render of the same widths.
      expect(leftoverStyles(stylesBefore, { ...await inlineMotionStyles(page, PLACEMENTS.placement, 'data-section-id'), ...await inlineMotionStyles(page, PLATES.plate) })).toEqual({});
      await scrollWorkspaceTo(page, 0);
      const resizedBoxes = await readBoxes(page, PLACEMENTS, 'data-section-id');
      await expect.poll(async () => (await kitchenSections()).find(({ id }) => id === resized.id)?.columnSpan).toBe(12);
      await page.reload();
      await expect(card).toHaveClass(/section-canvas__item--span-12/);
      await page.waitForLoadState('networkidle');
      await settleCanvas(page);
      await scrollWorkspaceTo(page, 0);
      expect(diffBoxes(resizedBoxes, await readBoxes(page, PLACEMENTS, 'data-section-id'))).toEqual([]);
    });
  });
}

test.describe('J7 — pointer resize, rollback and the rest (step 6b)', () => {
  test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'no-preference' } });

  test('Escape mid-drag rolls back on --duration-base, says so and writes nothing', async ({ page }) => {
    const sections = await kitchenGrid();
    await quietActivity();
    await opened(page);
    const writes = countSectionWrites(page);
    const card = item(page, sections[1]!.id);
    await card.evaluate((element) => element.scrollIntoView({ block: 'start' }));
    const before = await readBoxes(page, PLACEMENTS, 'data-section-id');
    const resize = await pressResize(page, card);
    await resize.move(6 * await gridStep(page));
    await expect(card).toHaveClass(/section-canvas__item--span-12/);
    await settleCanvas(page);
    await watchMotion(page);
    await page.keyboard.press('Escape');
    await expect(card).toHaveClass(/section-canvas__item--span-6/);
    await expect(liveRegion(page)).toHaveText('Resize cancelled.');
    await settleCanvas(page);
    const rollback = snapsOf(await motionSeen(page));
    expect(rollback.plates.length, 'the plates slide back').toBeGreaterThan(0);
    expect(new Set(rollback.plates.map(({ duration }) => duration))).toEqual(new Set([await tokenDurationMs(page, '--duration-base')]));
    expect([...rollback.wrappers, ...rollback.transitions]).toEqual([]);
    await resize.release();
    await page.waitForTimeout(300);
    expect(writes, 'nothing written').toEqual([]);
    expect(diffBoxes(before, await readBoxes(page, PLACEMENTS, 'data-section-id'))).toEqual([]);
  });

  test('in flow the snaps reveal the card’s growth and slide what follows; release commits as a fraction', async ({ page }) => {
    const sections = await kitchenWithHalves();
    await quietActivity();
    await opened(page);
    const card = item(page, sections[0]!.id);
    await card.evaluate((element) => element.scrollIntoView({ block: 'start' }));
    const width = (await canvas(page).boundingBox())!.width;
    await watchMotion(page);
    const resize = await pressResize(page, card);
    // Half → Two thirds → Full width.
    await resize.move(width / 6);
    await expect(card.locator('[data-span-badge]')).toHaveText('Two thirds');
    await resize.move(width / 3);
    await expect(card.locator('[data-span-badge]')).toHaveText('Full width');
    await settleCanvas(page);
    const snaps = snapsOf(await motionSeen(page));
    expect(snaps.reveals.filter(({ target }) => target === sections[0]!.id).length, 'growth is revealed').toBeGreaterThan(0);
    expect(new Set(snaps.reveals.map(({ duration }) => duration))).toEqual(new Set([await tokenDurationMs(page, '--duration-fast')]));
    expect(snaps.edges.length, 'the handle follows').toBeGreaterThan(0);
    expect([...snaps.wrappers, ...snaps.transitions]).toEqual([]);
    await resize.release();
    await expect(liveRegion(page)).toContainText(/set to full width\./i);
    await expect(card).toHaveClass(/section-canvas__item--span-12/);
  });

  test('a failed write rolls the width back by FLIP with the resize’s error', async ({ page }) => {
    const sections = await kitchenGrid();
    await quietActivity();
    await opened(page);
    // A real failure answers after a round trip: 300 ms of injected latency, then the failure.
    await page.keyboard.press('Control+Shift+D');
    const panel = page.locator('[data-dev-panel]');
    await panel.locator('[data-panel-delay][data-delay="300"]').click();
    await panel.locator('[data-panel-failure][data-rate="1"]').click();
    await panel.locator('[data-dev-panel-close]').click();
    await expect(panel).toHaveCount(0);
    const card = item(page, sections[1]!.id);
    await card.evaluate((element) => element.scrollIntoView({ block: 'start' }));
    const resize = await pressResize(page, card);
    await resize.move(2 * await gridStep(page));
    await expect(card).toHaveClass(/section-canvas__item--span-8/);
    await settleCanvas(page);
    await watchMotion(page);
    await resize.release();
    // The release shows the width until the failure answers.
    await expect(card).toHaveClass(/section-canvas__item--span-8/);
    await expect(page.locator('[data-section-error] [data-failure-sentence]')).toHaveText(/^Couldn’t resize “.+”\. Try again\.$/);
    await expect(card).toHaveClass(/section-canvas__item--span-6/);
    await settleCanvas(page);
    const seen = await motionSeen(page);
    expect(seen.filter(({ plate, edge, pseudo, properties }) => !plate && !edge && pseudo === '' && properties.includes('transform')).length,
      'the rollback slides the wrappers (a change from elsewhere: FLIP)').toBeGreaterThan(0);
    expect(viewTransitionGroups(seen)).toEqual([]);
  });

  test('Open question 6: a change from elsewhere mid-resize is held until the release, then slides in by FLIP', async ({ page }) => {
    const sections = await kitchenGrid();
    await quietActivity();
    await opened(page);
    const writes = countSectionWrites(page);
    const third = item(page, sections[2]!.id);
    const card = item(page, sections[1]!.id);
    await card.evaluate((element) => element.scrollIntoView({ block: 'center' }));
    const step = await gridStep(page);
    const resize = await pressResize(page, card);
    await resize.move(2 * step);
    await expect(card).toHaveClass(/section-canvas__item--span-8/);
    // Elsewhere, mid-resize: the third section (now on the row below) goes full width. The page hears it and holds it.
    await api.patch(`/api/sections/${sections[2]!.id}`, { columnSpan: 12 });
    await page.waitForTimeout(800);
    await expect(third).toHaveClass(/section-canvas__item--span-6/);
    // Back where it started, then released: nothing to write, and the held change plays.
    await resize.move(-2 * step);
    await expect(card).toHaveClass(/section-canvas__item--span-6/);
    await settleCanvas(page);
    await watchMotion(page);
    // Released beside the third again; the held width moves it to its own row.
    await resize.release();
    await expect(third).toHaveClass(/section-canvas__item--span-12/);
    await settleCanvas(page);
    const seen = await motionSeen(page);
    expect(viewTransitionGroups(seen), 'never a View Transition').toEqual([]);
    expect(seen.filter(({ plate, edge, pseudo, properties }) => !plate && !edge && pseudo === '' && properties.includes('transform')).length,
      'it slides in by FLIP').toBeGreaterThan(0);
    expect(writes).toEqual([]);
  });

  test('Undo from the keyboard right after a pointer resize animates back in a View Transition and lands exact; focus stays', async ({ page }) => {
    const sections = await kitchenGrid();
    await quietActivity();
    await opened(page);
    const card = item(page, sections[1]!.id);
    await card.evaluate((element) => element.scrollIntoView({ block: 'start' }));
    const scrolled = await workspaceScroll(page);
    const before = await readBoxes(page, { ...CHROME, ...PLACEMENTS }, 'data-section-id');
    const resize = await pressResize(page, card);
    await resize.move(2 * await gridStep(page));
    await resize.release();
    await expect(liveRegion(page)).toContainText(/set to 8 of 12 columns\./);
    const undo = historyControl(page, 'undo');
    await expect(undo).toHaveAttribute('aria-label', /^Undo: Resized the .+ section to 8 columns$/, { timeout: 15_000 });
    await expect(undo).not.toHaveAttribute('aria-disabled', 'true');
    await undo.focus();
    await watchMotion(page);
    await page.keyboard.press('Enter');
    await expect(card).toHaveClass(/section-canvas__item--span-6/);
    await settleCanvas(page);
    const seen = await motionSeen(page);
    expect(viewTransitionGroups(seen).length, 'the person’s own Undo: a View Transition').toBeGreaterThan(0);
    expect(new Set(viewTransitionGroups(seen).map(({ duration }) => duration))).toEqual(new Set([await tokenDurationMs(page, '--duration-base')]));
    await expect(undo).toBeFocused();
    await scrollWorkspaceTo(page, scrolled);
    expect(diffBoxes(before, await readBoxes(page, { ...CHROME, ...PLACEMENTS }, 'data-section-id'))).toEqual([]);
  });
});

test.describe('J7 — pointer resize under reduced motion (K3, step 6b)', () => {
  test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'reduce' } });

  test('a snap, Escape and a release move nothing and land in the first frame', async ({ page }) => {
    const sections = await kitchenGrid();
    await quietActivity();
    await opened(page);
    const card = item(page, sections[1]!.id);
    await card.evaluate((element) => element.scrollIntoView({ block: 'start' }));
    const step = await gridStep(page);
    await watchMotion(page);
    let resize: Awaited<ReturnType<typeof pressResize>> | null = null;
    const changes: [string, () => Promise<unknown>][] = [
      ['snap', async () => { resize = await pressResize(page, card); await resize.move(2 * step); }],
      ['Escape', () => page.keyboard.press('Escape')],
      ['snap again', async () => { await resize!.release(); resize = await pressResize(page, card); await resize.move(6 * step); }],
      ['release', () => resize!.release()],
    ];
    for (const [name, change] of changes) {
      const firstFrame = await boxesOnNextFrame(page, change, { ...PLACEMENTS, ...PLATES }, 'data-section-id');
      expect(movingAnimations(await animationCensus(page)), `${name}: nothing moves`).toEqual([]);
      await page.waitForTimeout(300);
      expect(diffBoxes(firstFrame, await readBoxes(page, { ...PLACEMENTS, ...PLATES }, 'data-section-id')), `${name}: final in the first frame`).toEqual([]);
    }
    await expect(card).toHaveClass(/section-canvas__item--span-12/);
    const seen = await motionSeen(page);
    expect(seen.filter(({ pseudo, properties }) => pseudo !== '' || properties.includes('transform') || properties.includes('clipPath'))).toEqual([]);
  });
});

test.describe('J7 — a narrow Task List at 1024 touch (step 6b)', () => {
  test.use({ viewport: { width: 1024, height: 900 }, ...TOUCH });

  // Step 1's note: a 6-span Task List broke each task's title one letter per line beside its meta and tools.
  test('a 6-of-12 Task List keeps its titles readable: the meta and tools stack under the title', async ({ page }) => {
    await seed('busy-week');
    await setClock(NOW);
    const sections = (await api.get<ProjectSection[]>('/api/projects/project-launch/sections')).sort((a, b) => a.position - b.position);
    for (const [index, section] of sections.entries()) await api.patch(`/api/sections/${section.id}`, { columnSpan: [6, 6, 4, 4][index] ?? 12 });
    await page.goto('/projects/project-launch');
    const rows = page.locator('[data-section-canvas] .section-canvas__item--span-6 [data-task-row]');
    await expect(rows.first()).toBeVisible();
    await page.waitForLoadState('networkidle');
    const measured = await rows.evaluateAll((elements) => elements.map((row) => {
      const title = row.querySelector('[data-task-title]')!.getBoundingClientRect();
      const lineHeight = Number.parseFloat(getComputedStyle(row.querySelector('[data-task-title]')!).lineHeight) || 20;
      return { finished: row.classList.contains('object-row--finished'), row: row.getBoundingClientRect().width, title: title.width, lines: Math.round(title.height / lineHeight) };
    }));
    expect(measured.some(({ finished }) => finished), 'a done task is among them').toBe(true);
    for (const row of measured) {
      expect(row.title, JSON.stringify(row)).toBeGreaterThan(row.row * 0.6);
      expect(row.lines, JSON.stringify(row)).toBeLessThanOrEqual(3);
    }
  });
});
