/**
 * Slice 85.5's journeys (docs/roadmap/completed/85.5-container-layout-pass.md, Test plan). Step 3 holds J1 to J3, the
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

  test('the keyboard tip: keyboard focus shows it inside the canvas; the first step closes it; Escape cancels the draft and focus stays', async ({ page }) => {
    const sections = await kitchenGrid();
    await page.goto(`/projects/${KITCHEN}`);
    // The third card ends on the canvas's end edge (6 + 6 on the second row).
    const card = item(page, sections[2]!.id);
    await expect(card).toHaveClass(/section-canvas__item--at-end/);
    const handle = handleOf(card);
    await handle.focus();
    const tip = card.locator('[data-resize-tip]');
    await expect(tip).toHaveText('Arrow keys change the width. Enter or leaving saves, Escape cancels.');
    const tipBox = (await tip.boundingBox())!;
    const canvasBox = (await canvas(page).boundingBox())!;
    // Design review round 3, item 7: at the canvas's end the tip ends at the card's edge, inside the canvas.
    expect(tipBox.x + tipBox.width, 'the tip never reaches past the canvas').toBeLessThanOrEqual(canvasBox.x + canvasBox.width + 0.5);
    // Hoverable: the pointer on the tip keeps it.
    await page.mouse.move(centre(tipBox).x, centre(tipBox).y);
    await expect(tip).toBeVisible();
    // The first step closes it: the badge and the guide carry the draft.
    await page.keyboard.press('ArrowLeft');
    await expect(card).toHaveClass(/section-canvas__item--span-4/);
    await expect(card.locator('[data-span-badge]')).toHaveText('4 of 12');
    await expect(tip).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(card).toHaveClass(/section-canvas__item--span-6/);
    await expect(tip).toHaveCount(0);
    await expect(handle).toBeFocused();
    await expect(handle).toHaveAccessibleDescription('Arrow keys change the width. Enter or leaving saves, Escape cancels.');
  });

  test.describe('at 1024 touch', () => {
    test.use({ viewport: { width: 1024, height: 900 }, ...TOUCH });

    test('the handle is a 44 px target clear of the content, and the page does not scroll sideways', async ({ page }) => {
      const [first] = await kitchenGrid();
      await page.goto(`/projects/${KITCHEN}`);
      const card = item(page, first!.id);
      const host = (await card.locator('app-section-resize-handle').boundingBox())!;
      expect(host.width).toBeGreaterThanOrEqual(44);
      // On the canvas's end edge too (design review round 3b, nit 2): the editable canvas's own end margin keeps its
      // 44 px inside the workspace's gutter, and the picker's end stays on the cards'.
      const atEnd = page.locator('[data-section-canvas] > .section-canvas__item--at-end app-section-resize-handle').first();
      const endBox = (await atEnd.boundingBox())!;
      expect(endBox.width).toBeGreaterThanOrEqual(44);
      expect(endBox.x + endBox.width).toBeLessThanOrEqual(await page.evaluate(() => document.querySelector('main')!.getBoundingClientRect().right));
      const plateEnd = (await page.locator('[data-section-canvas] > .section-canvas__item--at-end > .section-canvas__plate').first().boundingBox())!;
      const pickerBox = (await picker(page).boundingBox())!;
      expect(Math.abs(plateEnd.x + plateEnd.width - (pickerBox.x + pickerBox.width)), 'the picker ends where the cards do').toBeLessThan(1);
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
  type Seen = { pseudo: string; target: string; duration: number; properties: string[]; plate: boolean; placeholder: boolean; edge: boolean; from: Record<string, unknown> };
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
    seen.push({ pseudo, target: owner?.getAttribute('data-section-id') ?? owner?.tagName ?? '', duration: Number(effect?.getTiming().duration ?? 0), properties, plate, placeholder: owner?.classList.contains('cdk-drag-placeholder') === true, edge, from: { ...(effect?.getKeyframes()[0] ?? {}) } });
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
  const w = window as unknown as { __motionSeen: { pseudo: string; target: string; duration: number; properties: string[]; plate: boolean; placeholder: boolean; edge: boolean; from: Record<string, unknown> }[]; __motionWatching: boolean };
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
    // CDK asks the scrolled element whether it contains the drag's boundary on every scroll of a drag: a boundary that
    // was not a node threw there each frame, and the lifted card drifted from the pointer.
    const errors: string[] = [];
    page.on('pageerror', (error) => errors.push(error.message));
    page.on('console', (message) => message.type() === 'error' && errors.push(message.text()));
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
    expect(errors).toEqual([]);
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
    // Design review round 3, item 4: it sits under the toolbar with its end on the toolbar's, inside the card and the
    // canvas, on a card at the canvas's end too.
    const box = (await hint.boundingBox())!;
    const cardBox = (await item(page, sections[1]!.id).boundingBox())!;
    expect(box.x).toBeGreaterThanOrEqual(cardBox.x);
    expect(box.x + box.width).toBeLessThanOrEqual(cardBox.x + cardBox.width);
    await page.keyboard.press('Escape');
    await expect(hint).toBeHidden();
    await expect(grip).toBeFocused();
    const endGrip = gripOf(page, sections[2]!.id);
    await item(page, sections[2]!.id).locator('[data-section-collapse]').focus();
    await page.keyboard.press('ArrowRight');
    await expect(endGrip).toBeFocused();
    const endHint = (await item(page, sections[2]!.id).locator('app-move-hint').boundingBox())!;
    const canvasBox = (await canvas(page).boundingBox())!;
    const endCard = (await item(page, sections[2]!.id).boundingBox())!;
    expect(endHint.x + endHint.width, 'inside the canvas').toBeLessThanOrEqual(canvasBox.x + canvasBox.width);
    expect(endHint.x).toBeGreaterThanOrEqual(endCard.x);
    // In flow there is no visible hint; the grip still says what its keys do (accessibility item 6).
    await segment(page, 'flow').click();
    await settleCanvas(page);
    await expect(item(page, sections[1]!.id).locator('app-move-hint')).toHaveCount(0);
    await expect(gripOf(page, sections[1]!.id)).toHaveAccessibleDescription('Up and Down move it one place.');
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
  // Design review round 3, item 2b: a card that changes rows fades in at its new place.
  fades: seen.filter(({ plate, properties }) => plate && properties.includes('opacity')),
  reveals: seen.filter(({ plate, properties }) => plate && properties.includes('maskSize')),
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
        await expect(card.locator('[data-span-badge]')).toHaveText(span === 12 ? 'Full width' : `${span} of 12`);
        await settleCanvas(page);
        const snaps = snapsOf(await motionSeen(page));
        expect(snaps.plates.length + snaps.fades.length, `run ${index + 1}: the plates moved`).toBeGreaterThan(0);
        expect(new Set([...snaps.plates, ...snaps.fades].map(({ duration }) => duration)), 'on --duration-fast').toEqual(new Set([fast]));
        // No card slides across another: what slides moves along its row or straight down its column, never both.
        const diagonal = snaps.plates.filter(({ target, from }) => {
          if (target === resized.id) return false;
          const [x, y] = (/translate\((-?[\d.]+)px, (-?[\d.]+)px\)/.exec(String(from['transform'])) ?? []).slice(1).map(Number);
          return Math.abs(x ?? 0) >= 0.5 && Math.abs(y ?? 0) >= 0.5;
        });
        expect(diagonal, 'no plate slides between rows and columns').toEqual([]);
        if (span === 12) {
          // Growth: the edge's chrome follows the edge, and the reveal is a soft-edged mask, so no row's meta shows cut
          // mid-word (design review round 3, item 2a).
          expect(snaps.edges.filter(({ target }) => target === resized.id).length, 'the handle and badge follow the edge').toBeGreaterThan(0);
          const reveals = snaps.reveals.filter(({ target }) => target === resized.id);
          expect(reveals.length, 'growth is revealed').toBeGreaterThan(0);
          for (const reveal of reveals) {
            expect(String(reveal.from['maskImage']), 'a soft edge').toMatch(/transparent/);
            expect(reveal.from['clipPath'], 'no hard clip').toBeUndefined();
          }
          // 6 → 8 at 1440 wraps the card after it to the next row: it fades in there and never slides between rows.
          const wrapped = sections[2]!.id;
          if (!touch) {
            expect(snaps.fades.filter(({ target }) => target === wrapped).length, 'the wrapped card fades in').toBeGreaterThan(0);
            expect(snaps.plates.filter(({ target }) => target === wrapped), 'it never slides between rows').toEqual([]);
          }
        } else {
          // A narrower card's edge is already where it lands: its chrome jumps with it.
          expect(snaps.edges.filter(({ target, properties }) => target === resized.id && properties.includes('transform')), 'a shrink moves no edge chrome').toEqual([]);
        }
        expect(snaps.wrappers, 'never a wrapper').toEqual([]);
        expect(snaps.transitions, 'no View Transition mid-gesture').toEqual([]);
        // The release shows what the last snap showed: one write, no motion.
        await watchMotion(page);
        await resize.release();
        await expect(liveRegion(page)).toContainText(span === 12 ? 'set to full width.' : `set to ${span} of 12 columns.`);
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
    // Design review round 3, item 1: the rollback drops the drag's bar at once (the button is still held), and the
    // card stays raised while what follows comes back, so nothing passes over it.
    const drop = await card.evaluate((element) => ({
      dragging: element.querySelector('[data-resize-handle]')!.classList.contains('is-dragging'),
      raised: element.classList.contains('section-canvas__item--raised'),
      resizing: element.classList.contains('section-canvas__item--resizing'),
    }));
    expect(drop).toEqual({ dragging: false, raised: true, resizing: false });
    await expect(card).toHaveClass(/section-canvas__item--span-6/);
    await expect(liveRegion(page)).toHaveText('Resize cancelled.');
    await settleCanvas(page);
    await expect(card).not.toHaveClass(/section-canvas__item--raised/);
    const rollback = snapsOf(await motionSeen(page));
    // The card after it comes back up a row: it fades in at its place, never sliding under the others' glass.
    expect(rollback.fades.filter(({ target }) => target === sections[2]!.id).length, 'the card after it fades back').toBeGreaterThan(0);
    expect(rollback.plates.filter(({ target }) => target === sections[2]!.id)).toEqual([]);
    expect(new Set(rollback.fades.map(({ duration }) => duration))).toEqual(new Set([await tokenDurationMs(page, '--duration-fast')]));
    const base = await tokenDurationMs(page, '--duration-base');
    expect(rollback.plates.filter(({ duration }) => duration !== base), 'what slides, slides on --duration-base').toEqual([]);
    // The card that shrank shows its width at once, and its bar jumps with its edge.
    expect(rollback.plates.filter(({ target }) => target === sections[1]!.id)).toEqual([]);
    expect(rollback.edges.filter(({ target }) => target === sections[1]!.id)).toEqual([]);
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
    expect(seen.filter(({ pseudo, properties }) => pseudo !== '' || properties.includes('transform') || properties.includes('maskSize'))).toEqual([]);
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

// ── Step 7: design review round 3's fixes. The grid's handles stay on their cards; the light quiet bar reaches 3:1; move
// keys pressed during a move are queued; the grip's hint hides while a key move animates; a switch's cards are solid
// and a card rising into a row passes beneath; the picker fades during a resize; a pointer switch is said; at 1024
// touch a 4-column card's Section button is its icon and Redo's reason is whole; object rows stay readable at One third
// and 4 columns in both layouts. ──

test.describe('Design review round 3 — the canvas at 1440', () => {
  test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'no-preference' } });

  test('a grid item is as tall as its card: each handle stays on its card’s edge, collapsed or short', async ({ page }) => {
    const sections = await kitchenGrid();
    // The third card collapsed beside the taller second: its row is the second's height, its card 64 px.
    await api.patch(`/api/sections/${sections[2]!.id}`, { collapsed: true });
    await opened(page);
    for (const card of await placements(page).all()) {
      const plate = (await card.locator('.section-canvas__plate').boundingBox())!;
      const handle = (await card.locator('app-section-resize-handle').boundingBox())!;
      const label = (await card.getAttribute('data-section-id')) ?? '';
      expect(handle.y, label).toBeGreaterThanOrEqual(plate.y - 0.5);
      expect(handle.y + handle.height, label).toBeLessThanOrEqual(plate.y + plate.height + 0.5);
    }
  });

  test('light: the quiet bar at rest is at least 3:1 on the canvas ground and on the backdrop’s lavender', async ({ page }) => {
    await kitchenGrid();
    await page.emulateMedia({ colorScheme: 'light' });
    await page.goto(`/projects/${KITCHEN}`);
    await page.evaluate(() => document.documentElement.setAttribute('data-theme', 'light'));
    await page.mouse.move(2, 2);
    const ratios = await page.locator('app-section-resize-handle .mark').first().evaluate((mark) => {
      const ink = getComputedStyle(mark).backgroundColor;
      const ground = getComputedStyle(document.documentElement).getPropertyValue('--color-background').trim();
      const paint = (under: string) => {
        const context = document.createElement('canvas').getContext('2d')!;
        context.fillStyle = under;
        context.fillRect(0, 0, 1, 1);
        context.fillStyle = ink;
        context.fillRect(0, 0, 1, 1);
        const top = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
        context.fillStyle = under;
        context.fillRect(0, 0, 1, 1);
        const base = [...context.getImageData(0, 0, 1, 1).data].slice(0, 3);
        const luminance = (rgb: number[]) => rgb.map((value) => value / 255)
          .map((value) => (value <= 0.04045 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4))
          .reduce((sum, value, index) => sum + value * [0.2126, 0.7152, 0.0722][index]!, 0);
        const [a, b] = [luminance(top), luminance(base)].sort((x, y) => y - x);
        return (a! + 0.05) / (b! + 0.05);
      };
      // The ground, and the lavender of the backdrop's art where the picker sits (design review round 3).
      return { ground: paint(ground), lavender: paint('rgb(191, 189, 236)') };
    });
    console.log('light rest bar contrast', JSON.stringify(ratios));
    expect(ratios.ground).toBeGreaterThanOrEqual(3);
    expect(ratios.lavender).toBeGreaterThanOrEqual(3);
  });

  for (const mode of ['flow', 'grid'] as const) {
    test(`in ${mode}: three ArrowDowns 20 ms apart move the card three places, and focus stays on its grip`, async ({ page }) => {
      const sections = mode === 'grid' ? await kitchenGrid() : await kitchenSections();
      await quietActivity();
      await opened(page);
      await expect(canvas(page)).toHaveClass(new RegExp(`section-canvas--${mode}`));
      const first = sections[0]!;
      await gripOf(page, first.id).focus();
      for (let press = 0; press < 3; press += 1) {
        await page.keyboard.press('ArrowDown');
        await page.waitForTimeout(20);
      }
      await expect(placements(page).nth(3)).toHaveAttribute('data-section-id', first.id);
      await settleCanvas(page);
      await expect.poll(async () => (await kitchenSections()).map(({ id }) => id).indexOf(first.id)).toBe(3);
      await expect(gripOf(page, first.id)).toBeFocused();
      await expect(liveRegion(page)).toContainText(/to position 4 of \d+\./);
    });
  }

  test('the grip’s hint hides while a key move animates, and shows again after', async ({ page }) => {
    const sections = await kitchenGrid();
    await quietActivity();
    await opened(page);
    await item(page, sections[1]!.id).locator('[data-section-collapse]').focus();
    await page.keyboard.press('ArrowRight');
    const hint = item(page, sections[1]!.id).locator('app-move-hint');
    await expect(hint).toBeVisible();
    await page.evaluate(() => {
      const w = window as unknown as { __hintSeen: string[] };
      w.__hintSeen = [];
      const watch = () => {
        if (document.documentElement.hasAttribute('data-canvas-motion')) {
          for (const hint of document.querySelectorAll('app-move-hint')) {
            const style = getComputedStyle(hint);
            if (style.display !== 'none') w.__hintSeen.push(style.visibility);
          }
        }
        if (w.__hintSeen.length < 200) requestAnimationFrame(watch);
      };
      requestAnimationFrame(watch);
    });
    await page.keyboard.press('ArrowDown');
    await expect(placements(page).nth(2)).toHaveAttribute('data-section-id', sections[1]!.id);
    await settleCanvas(page);
    const seen = await page.evaluate(() => (window as unknown as { __hintSeen: string[] }).__hintSeen);
    expect(seen.length, 'the transition ran with the grip focused').toBeGreaterThan(0);
    expect(new Set(seen)).toEqual(new Set(['hidden']));
    await expect(gripOf(page, sections[1]!.id)).toBeFocused();
    await expect(item(page, sections[1]!.id).locator('app-move-hint')).toBeVisible();
  });

  test('a switch: the cards are solid while it runs, a card rising into a row passes beneath, and a pointer switch is said', async ({ page }) => {
    await kitchenWithHalves();
    await quietActivity();
    await opened(page);
    await page.evaluate(() => {
      const w = window as unknown as { __switchSeen: { filters: string[]; rising: number }[]; __start?: Document['startViewTransition'] };
      w.__switchSeen = [];
      w.__start ??= document.startViewTransition.bind(document);
      const start = w.__start;
      document.startViewTransition = ((update: () => void) => {
        const transition = start(update);
        transition.ready.then(() => w.__switchSeen.push({
          filters: [...document.querySelectorAll('[data-section-canvas] > * > .section-canvas__plate > .section-frame')].map((frame) => {
            const style = getComputedStyle(frame);
            const colour = style.backgroundColor;
            const alpha = (/\/\s*([\d.]+)\)$/.exec(colour) ?? /rgba\([^)]*,\s*([\d.]+)\)$/.exec(colour))?.[1] ?? '1';
            return `${style.backdropFilter} ${Number(alpha) === 1 ? 'solid' : 'glass'}`;
          }),
          rising: document.querySelectorAll('[data-section-canvas] > [data-motion-rising]').length,
        }), () => undefined);
        return transition;
      }) as Document['startViewTransition'];
    });
    await segment(page, 'grid').click();
    await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
    await settleCanvas(page);
    const [seen] = await page.evaluate(() => (window as unknown as { __switchSeen: { filters: string[]; rising: number }[] }).__switchSeen);
    expect(seen, 'the switch ran in a View Transition').toBeDefined();
    expect(new Set(seen!.filters), 'solid, with no backdrop blur, while it runs').toEqual(new Set(['none solid']));
    expect(seen!.rising, 'the second half rises into the first row, beneath').toBeGreaterThan(0);
    await expect(page.locator('[data-section-canvas] > [data-motion-rising]')).toHaveCount(0);
    await expect(canvas(page)).not.toHaveClass(/section-canvas--switching/);
    // The glass comes back over the fast token (design review round 3b, nit 8).
    await expect.poll(() => page.locator('[data-section-canvas] > * > .section-canvas__plate > .section-frame').first()
      .evaluate((frame) => getComputedStyle(frame).backgroundColor), 'the glass is back').toMatch(/(\/|,)\s*0?\.\d+\)$/);
    await expect(liveRegion(page)).toHaveText('Layout set to grid.');
  });

  test('the picker fades with the header tools while a resize runs, and comes back', async ({ page }) => {
    const sections = await kitchenGrid();
    await opened(page);
    const box = (await handleOf(item(page, sections[0]!.id)).boundingBox())!;
    await page.mouse.move(centre(box).x, centre(box).y);
    await page.mouse.down();
    await expect.poll(() => opacityOf(page.locator('[data-canvas-bar]'))).toBe('0');
    await page.keyboard.press('Escape');
    await page.mouse.up();
    await expect.poll(() => opacityOf(page.locator('[data-canvas-bar]'))).toBe('1');
  });
});

test.describe('Design review round 3 — 1024 touch', () => {
  test.use({ viewport: { width: 1024, height: 900 }, ...TOUCH });

  test('a 4-column card’s Section button is its icon, named as before, and its header is one line; Redo’s reason is whole', async ({ page }) => {
    const sections = await kitchenSections();
    for (const [index, columnSpan] of [[0, 4], [1, 4], [2, 4]] as const) await api.patch(`/api/sections/${sections[index]!.id}`, { columnSpan });
    await api.patch(`/api/projects/${KITCHEN}`, { projectLayoutMode: 'grid' });
    await opened(page);
    for (const section of sections.slice(0, 3)) {
      const card = item(page, section.id);
      const button = card.locator('[data-section-menu-open]');
      await expect(button).toHaveAccessibleName(/^Section tools for /);
      await expect(button.locator('.section-tools__word')).toBeHidden();
      const buttonBox = (await button.boundingBox())!;
      expect(buttonBox.width).toBeGreaterThanOrEqual(44);
      const title = (await card.locator('[data-section-title]').boundingBox())!;
      expect(Math.abs(centre(title).y - centre(buttonBox).y), 'the button sits beside the title').toBeLessThan(12);
    }
    // A wider card keeps the word.
    await expect(item(page, sections[3]!.id).locator('[data-section-menu-open] .section-tools__word')).toBeVisible();
    const redo = page.locator('[data-history-redo] .history-control__label');
    await expect(redo).toHaveText('Nothing to redo');
    expect(await redo.evaluate((label) => label.scrollWidth <= label.clientWidth), 'Redo’s reason is not cut').toBe(true);
  });
});

for (const device of ['1440', '1024 touch'] as const) {
  test.describe(`Design review round 3 — object rows at One third and 4 columns, ${device}`, () => {
    test.use(device === '1440' ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 1024, height: 900 }, ...TOUCH });

    for (const mode of ['flow', 'grid'] as const) {
      // Step 6b's narrow Task List, swept over every section built from object rows (Task List, Timeline, Recent
      // activity): no title one letter per line.
      test(`in ${mode} every Task List, Timeline and Recent activity row keeps its title readable`, async ({ page }) => {
        const sections = await kitchenSections();
        for (const section of sections) await api.patch(`/api/sections/${section.id}`, { columnSpan: 4 });
        await api.patch(`/api/projects/${KITCHEN}`, { projectLayoutMode: mode });
        await opened(page);
        await expect(canvas(page)).toHaveClass(new RegExp(`section-canvas--${mode}`));
        const kinds = [
          { rows: '[data-task-row]', title: '[data-task-title]', lines: 3 },
          { rows: '[data-timeline-row]', title: '.object-row__title', lines: 3 },
          { rows: '[data-activity-entry]', title: '.activity__body', lines: 0 },
        ];
        for (const kind of kinds) {
          const rows = page.locator(`[data-section-canvas] ${kind.rows}`);
          await expect(rows.first(), kind.rows).toBeVisible();
          const measured = await rows.evaluateAll((elements, selector) => elements.map((row) => {
            const title = row.querySelector(selector)!;
            const box = title.getBoundingClientRect();
            const lineHeight = Number.parseFloat(getComputedStyle(title).lineHeight) || 20;
            return { row: row.getBoundingClientRect().width, title: box.width, lines: Math.round(box.height / lineHeight), text: title.textContent?.trim().slice(0, 40) };
          }), kind.title);
          for (const row of measured) {
            expect(row.title, `${kind.rows} ${JSON.stringify(row)}`).toBeGreaterThan(row.row * 0.6);
            if (kind.lines > 0) expect(row.lines, `${kind.rows} ${JSON.stringify(row)}`).toBeLessThanOrEqual(kind.lines);
          }
        }
      });
    }
  });
}

// ── Design review round 3b: the switch ends where its last frame showed; a snap's row change slides what only moves
// down; every canvas View Transition and every snap's moving card is solid; the header tools and the grip hint stay
// inside a narrow card on a fine pointer. ──

/** Every frame, the state of each card whose plate is animating: solid or glass, marked fading, its wrapper's z-index. */
const watchPlates = (page: Page) => page.evaluate(() => {
  type Frame = { id: string; solid: boolean; fading: boolean; z: string; properties: string[] };
  const w = window as unknown as { __plates: Frame[]; __platesWatching: boolean };
  w.__plates = [];
  w.__platesWatching = true;
  const watch = () => {
    if (!w.__platesWatching) return;
    for (const item of document.querySelectorAll<HTMLElement>('[data-section-canvas] > [data-section-item]')) {
      const plate = item.querySelector<HTMLElement>(':scope > .section-canvas__plate');
      const running = plate?.getAnimations().filter((animation) => animation.playState === 'running') ?? [];
      if (plate === null || running.length === 0) continue;
      const frame = plate.querySelector<HTMLElement>(':scope > .section-frame, :scope > .shortcut-frame') ?? plate;
      const style = getComputedStyle(frame);
      const alpha = (/\/\s*([\d.]+)\)$/.exec(style.backgroundColor) ?? /rgba\([^)]*,\s*([\d.]+)\)$/.exec(style.backgroundColor))?.[1] ?? '1';
      w.__plates.push({
        id: item.getAttribute('data-section-id') ?? '',
        solid: Number(alpha) === 1 && style.backdropFilter === 'none',
        fading: item.hasAttribute('data-motion-fading'),
        z: getComputedStyle(item).zIndex,
        properties: [...new Set(running.flatMap((animation) => (animation.effect as KeyframeEffect).getKeyframes().flatMap((key) => Object.keys(key))))],
      });
    }
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
});
const platesSeen = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { __plates: { id: string; solid: boolean; fading: boolean; z: string; properties: string[] }[]; __platesWatching: boolean };
  w.__platesWatching = false;
  return w.__plates;
});

test.describe('Design review round 3b — the canvas at 1440', () => {
  test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'no-preference' } });

  test('flow → grid: the switch’s last frame is the settled layout (no jump when the height hold lets go)', async ({ page }) => {
    await kitchenWithHalves();
    await quietActivity();
    await opened(page);
    // The new state the transition shows (its new images are the live DOM, captured once it is ready, with the
    // canvas's height still held) must already be where the cards rest.
    await page.evaluate(() => {
      const w = window as unknown as { __shown?: { held: string; boxes: Record<string, number[]> }; __start?: Document['startViewTransition'] };
      w.__start ??= document.startViewTransition.bind(document);
      const start = w.__start;
      document.startViewTransition = ((update: () => void) => {
        const transition = start(update);
        transition.ready.then(() => {
          const canvas = document.querySelector<HTMLElement>('[data-section-canvas]')!;
          w.__shown = {
            held: canvas.style.minHeight,
            boxes: Object.fromEntries([...canvas.querySelectorAll<HTMLElement>(':scope > [data-section-item]')].map((element) => {
              const box = element.getBoundingClientRect();
              return [element.getAttribute('data-section-id')!, [box.left, box.top, box.width, box.height].map(Math.round)];
            })),
          };
        }, () => undefined);
        return transition;
      }) as Document['startViewTransition'];
    });
    await segment(page, 'grid').click();
    await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
    await settleCanvas(page);
    const shown = await page.evaluate(() => (window as unknown as { __shown?: { held: string; boxes: Record<string, number[]> } }).__shown);
    expect(shown, 'the switch ran in a View Transition').toBeDefined();
    expect(shown!.held, 'the height was held while it ran').not.toBe('');
    const settled = await page.evaluate(() => Object.fromEntries([...document.querySelectorAll<HTMLElement>('[data-section-canvas] > [data-section-item]')].map((element) => {
      const box = element.getBoundingClientRect();
      return [element.getAttribute('data-section-id')!, [box.left, box.top, box.width, box.height].map(Math.round)];
    })));
    expect(shown!.boxes).toEqual(settled);
  });

  test('a snap that wraps a card: what only moves down a row slides, the wrapped card fades above it, and every moving card is solid', async ({ page }) => {
    const sections = await kitchenGrid();
    await quietActivity();
    await opened(page);
    const resized = sections[1]!;
    const wrapped = sections[2]!.id;
    const below = sections.slice(3).map(({ id }) => id);
    const card = item(page, resized.id);
    await card.evaluate((element) => element.scrollIntoView({ block: 'start' }));
    const step = await gridStep(page);
    await watchPlates(page);
    const resize = await pressResize(page, card);
    await resize.move(2 * step);
    await expect(card.locator('[data-span-badge]')).toHaveText('8 of 12');
    await settleCanvas(page);
    const seen = await platesSeen(page);
    const of = (id: string) => seen.filter((frame) => frame.id === id);
    expect(of(wrapped).length, 'the wrapped card animated').toBeGreaterThan(0);
    expect(of(wrapped).every(({ properties, fading }) => properties.includes('opacity') && fading), 'it fades in, marked').toBe(true);
    const sliding = below.filter((id) => of(id).length > 0);
    expect(sliding.length, 'the cards under it moved down').toBeGreaterThan(0);
    for (const id of sliding) {
      expect(of(id).every(({ properties }) => properties.includes('transform') && !properties.includes('opacity')), `${id} slides, no blink`).toBe(true);
      expect(Number(of(id)[0]!.z) || 0, `${id} is beneath the fading card`).toBeLessThan(Number(of(wrapped)[0]!.z));
    }
    expect(seen.filter(({ solid }) => !solid), 'every moving card is solid').toEqual([]);
    // Escape rolls back the same way.
    await watchPlates(page);
    await page.keyboard.press('Escape');
    await resize.release();
    await settleCanvas(page);
    const back = await platesSeen(page);
    expect(back.filter(({ id }) => (below as string[]).includes(id)).every(({ properties }) => !properties.includes('opacity')), 'the rollback slides them back').toBe(true);
    expect(back.filter(({ solid }) => !solid), 'solid while rolling back').toEqual([]);
    // The glass is back once it has finished.
    await expect(page.locator('[data-section-canvas] > [data-motion-solid], [data-section-canvas] > [data-motion-fading]')).toHaveCount(0);
  });

  test('a keyboard move is a View Transition of solid cards', async ({ page }) => {
    const sections = await kitchenGrid();
    await quietActivity();
    await opened(page);
    await page.evaluate(() => {
      const w = window as unknown as { __moveSeen: string[]; __start?: Document['startViewTransition'] };
      w.__moveSeen = [];
      w.__start ??= document.startViewTransition.bind(document);
      const start = w.__start;
      document.startViewTransition = ((update: () => void) => {
        const transition = start(update);
        transition.ready.then(() => {
          for (const frame of document.querySelectorAll('[data-section-canvas] > * > .section-canvas__plate > :is(.section-frame, .shortcut-frame)')) {
            const style = getComputedStyle(frame);
            const alpha = (/\/\s*([\d.]+)\)$/.exec(style.backgroundColor) ?? /rgba\([^)]*,\s*([\d.]+)\)$/.exec(style.backgroundColor))?.[1] ?? '1';
            w.__moveSeen.push(`${style.backdropFilter} ${Number(alpha) === 1 ? 'solid' : 'glass'}`);
          }
        }, () => undefined);
        return transition;
      }) as Document['startViewTransition'];
    });
    await gripOf(page, sections[1]!.id).focus();
    await page.keyboard.press('ArrowDown');
    await expect(placements(page).nth(2)).toHaveAttribute('data-section-id', sections[1]!.id);
    await settleCanvas(page);
    const seen = await page.evaluate(() => (window as unknown as { __moveSeen: string[] }).__moveSeen);
    expect(seen.length, 'the move ran in a View Transition').toBeGreaterThan(0);
    expect(new Set(seen)).toEqual(new Set(['none solid']));
    await expect.poll(() => page.locator('[data-section-canvas] > * > .section-canvas__plate > .section-frame').first()
      .evaluate((frame) => getComputedStyle(frame).backgroundColor), 'the glass is back').toMatch(/(\/|,)\s*0?\.\d+\)$/);
  });
});

for (const width of [800, 1024]) {
  test.describe(`Design review round 3b — narrow grid cards on a fine pointer at ${width}`, () => {
    test.use({ viewport: { width, height: 900 } });

    test('every header control and the grip’s hint stay inside their card', async ({ page }) => {
      const sections = await kitchenSections();
      // Two halves, then three thirds: the 4-column cards are the narrowest a fine pointer gets.
      for (const [index, columnSpan] of [[0, 6], [1, 6], [2, 4], [3, 4], [4, 4]] as const) {
        if (sections[index] !== undefined) await api.patch(`/api/sections/${sections[index]!.id}`, { columnSpan });
      }
      await api.patch(`/api/projects/${KITCHEN}`, { projectLayoutMode: 'grid' });
      await opened(page);
      await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
      const outside = await page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-section-canvas] > .section-canvas__item')].flatMap((item) => {
        const card = item.querySelector<HTMLElement>(':scope > .section-canvas__plate')!.getBoundingClientRect();
        return [...item.querySelectorAll<HTMLElement>('header button, header [role="toolbar"]')].flatMap((control) => {
          const box = control.getBoundingClientRect();
          if (box.width === 0) return [];
          const inside = box.left >= card.left - 0.5 && box.right <= card.right + 0.5 && box.top >= card.top - 0.5 && box.bottom <= card.bottom + 0.5;
          return inside ? [] : [`${item.getAttribute('data-section-id')} ${control.getAttribute('aria-label') ?? control.className}: ${Math.round(box.left)}–${Math.round(box.right)} in ${Math.round(card.left)}–${Math.round(card.right)}`];
        });
      }));
      expect(outside).toEqual([]);
      // The grip's hint, on keyboard focus, stays inside each card.
      for (const section of sections.slice(0, 5)) {
        const card = item(page, section.id);
        // A card that has folded its tools into the Section button (round 3c) keeps the grip alone in its toolbar.
        const collapse = card.locator('[data-section-collapse]');
        if (await collapse.isVisible()) {
          await collapse.focus();
          await page.keyboard.press('ArrowRight');
        } else {
          await gripOf(page, section.id).focus();
        }
        await expect(gripOf(page, section.id)).toBeFocused();
        const hint = card.locator('app-move-hint');
        await expect(hint).toBeVisible();
        const hintBox = (await hint.boundingBox())!;
        const plate = (await card.locator('.section-canvas__plate').boundingBox())!;
        expect(hintBox.x, `${section.id}: the hint starts inside its card`).toBeGreaterThanOrEqual(plate.x - 0.5);
        expect(hintBox.x + hintBox.width, `${section.id}: the hint ends inside its card`).toBeLessThanOrEqual(plate.x + plate.width + 0.5);
      }
    });
  });
}

// ── Design review round 3c: a wrapping snap's fading card waits for what slides out of its box; the toast rides above a
// canvas transition; a narrow card's tools fold into the Section menu on any pointer and nothing crosses a card's edge;
// the header's Undo and Redo are icons when their labels would be cut. ──

/** Every frame, each card whose plate animates: its plate's box, its opacity, and whether it is the snap's fading one. */
const watchSnapFrames = (page: Page) => page.evaluate(() => {
  type Card = { id: string; fading: boolean; opacity: number; delay: number; box: [number, number, number, number] };
  const w = window as unknown as { __snapFrames: Card[][]; __snapWatching: boolean };
  w.__snapFrames = [];
  w.__snapWatching = true;
  const watch = () => {
    if (!w.__snapWatching) return;
    const frame: Card[] = [];
    for (const item of document.querySelectorAll<HTMLElement>('[data-section-canvas] > [data-section-item]')) {
      const plate = item.querySelector<HTMLElement>(':scope > .section-canvas__plate');
      if (plate === null || plate.getAnimations().length === 0) continue;
      const box = plate.getBoundingClientRect();
      frame.push({
        id: item.getAttribute('data-section-id') ?? '',
        fading: item.hasAttribute('data-motion-fading'),
        opacity: Number(getComputedStyle(plate).opacity),
        delay: Math.max(0, ...plate.getAnimations().map((animation) => Number(animation.effect?.getTiming().delay ?? 0))),
        box: [box.left, box.top, box.right, box.bottom],
      });
    }
    if (frame.length > 0) w.__snapFrames.push(frame);
    requestAnimationFrame(watch);
  };
  requestAnimationFrame(watch);
});
const snapFramesSeen = (page: Page) => page.evaluate(() => {
  const w = window as unknown as { __snapFrames: { id: string; fading: boolean; opacity: number; delay: number; box: [number, number, number, number] }[][]; __snapWatching: boolean };
  w.__snapWatching = false;
  return w.__snapFrames;
});
/** The frames where a card half faded in (5–95 %) has a sliding card's box over it, by more than a pixel. */
const ghostFrames = (frames: Awaited<ReturnType<typeof snapFramesSeen>>) => frames.flatMap((frame, index) => frame
  .filter(({ fading, opacity }) => fading && opacity > 0.05 && opacity < 0.95)
  .flatMap((fader) => frame.filter((card) => !card.fading && card.id !== fader.id
    && Math.min(card.box[2], fader.box[2]) - Math.max(card.box[0], fader.box[0]) > 1
    && Math.min(card.box[3], fader.box[3]) - Math.max(card.box[1], fader.box[1]) > 1)
    .map((card) => `frame ${index}: ${card.id} over ${fader.id} at ${fader.opacity.toFixed(2)}`)));

for (const device of ['1440', '1024 touch'] as const) {
  test.describe(`Design review round 3c — a wrapping snap at ${device}`, () => {
    const touch = device !== '1440';
    test.use(touch
      ? { viewport: { width: 1024, height: 900 }, ...TOUCH, contextOptions: { reducedMotion: 'no-preference' } }
      : { viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'no-preference' } });

    test('no frame shows a sliding card over a card half faded in: the fade waits for its box to clear', async ({ page }) => {
      const sections = await kitchenGrid();
      await quietActivity();
      await opened(page);
      const card = item(page, sections[1]!.id);
      await card.evaluate((element) => element.scrollIntoView({ block: 'start' }));
      const step = await gridStep(page);
      const fast = await tokenDurationMs(page, '--duration-fast');
      const seen: Awaited<ReturnType<typeof snapFramesSeen>> = [];
      for (const [dx, badge] of [[2, '8 of 12'], [4, 'Full width'], [-4, '8 of 12'], [-2, '6 of 12']] as const) {
        await watchSnapFrames(page);
        const resize = await pressResize(page, card, { touch });
        await resize.move(dx * step);
        await expect(card.locator('[data-span-badge]')).toHaveText(badge);
        await settleCanvas(page);
        seen.push(...await snapFramesSeen(page));
        await resize.release();
        await settleCanvas(page);
      }
      const faders = seen.flat().filter(({ fading }) => fading);
      if (!touch) {
        expect(faders.length, 'a card faded in at a new row').toBeGreaterThan(0);
        expect(faders.some(({ delay }) => delay > 0), 'one waited for the card sliding out of its box').toBe(true);
      }
      expect(ghostFrames(seen)).toEqual([]);
      // The wait is at most the fast token.
      for (const { delay } of faders) expect(delay).toBeLessThanOrEqual(fast);
    });
  });
}

test.describe('Design review round 3c — the growth reveal at 1440', () => {
  test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'no-preference' } });

  test('the reveal’s feather ends at the card’s moving edge: no faded text past the sliding bar (nit 5)', async ({ page }) => {
    const sections = await kitchenGrid();
    await quietActivity();
    await opened(page);
    const card = item(page, sections[1]!.id);
    await card.evaluate((element) => element.scrollIntoView({ block: 'start' }));
    const step = await gridStep(page);
    await page.evaluate((id) => {
      const w = window as unknown as { __reveal: string[]; __revealWatching: boolean };
      w.__reveal = [];
      w.__revealWatching = true;
      const watch = () => {
        if (!w.__revealWatching) return;
        const item = document.querySelector<HTMLElement>(`[data-section-canvas] > [data-section-id="${id}"]`)!;
        const plate = item.querySelector<HTMLElement>(':scope > .section-canvas__plate')!;
        const bar = item.querySelector<HTMLElement>(':scope > app-section-resize-handle .mark')!;
        const size = getComputedStyle(plate).maskSize;
        const end = /^calc\(100% ([+-]) ([\d.]+)px\)/.exec(size);
        if (end !== null) {
          const box = plate.getBoundingClientRect();
          // The end layer starts 64 px before the plate (its outset) and its feather ramps to transparent at its end.
          const rampEnd = box.left - 64 + box.width + (end[1] === '-' ? -1 : 1) * Number(end[2]);
          const barStart = bar.getBoundingClientRect().left;
          w.__reveal.push(`${(rampEnd - barStart).toFixed(1)}`);
        }
        requestAnimationFrame(watch);
      };
      requestAnimationFrame(watch);
    }, sections[1]!.id);
    const resize = await pressResize(page, card);
    await resize.move(6 * step);
    await expect(card.locator('[data-span-badge]')).toHaveText('Full width');
    await settleCanvas(page);
    const past = await page.evaluate(() => {
      const w = window as unknown as { __reveal: string[]; __revealWatching: boolean };
      w.__revealWatching = false;
      return w.__reveal.map(Number);
    });
    await resize.release();
    expect(past.length, 'the growth was revealed').toBeGreaterThan(0);
    expect(past.filter((beyond) => beyond > 0.5), 'px of feather past the bar’s near side').toEqual([]);
  });
});

test.describe('Design review round 3c — the toast during a canvas transition', () => {
  test.use({ viewport: { width: 1440, height: 900 }, contextOptions: { reducedMotion: 'no-preference' } });

  test('Undo of a switch: the toast is its own group above the cards, not part of the page beneath them', async ({ page }) => {
    await kitchenWithHalves();
    await quietActivity();
    await opened(page);
    await segment(page, 'grid').click();
    await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', UNDO_LAYOUT);
    await settleCanvas(page);
    await page.evaluate(() => {
      const w = window as unknown as { __toastSeen: string[]; __start?: Document['startViewTransition'] };
      w.__toastSeen = [];
      w.__start ??= document.startViewTransition.bind(document);
      const start = w.__start;
      document.startViewTransition = ((update: () => void) => {
        const transition = start(update);
        transition.ready.then(() => {
          const toast = document.querySelector<HTMLElement>('[data-toast]:popover-open');
          if (toast === null) {
            w.__toastSeen.push('no toast');
            return;
          }
          const group = getComputedStyle(document.documentElement, '::view-transition-group(canvas-toast)');
          const card = getComputedStyle(document.documentElement).getPropertyValue('--z-canvas-motion-card').trim();
          const rising = getComputedStyle(document.documentElement).getPropertyValue('--z-canvas-motion-rising').trim();
          const above = Number(group.zIndex) > Math.max(Number(card), Number(rising));
          w.__toastSeen.push(`${getComputedStyle(toast).viewTransitionName} ${above ? 'above' : `z ${group.zIndex}`} ${group.animationName}`);
        }, () => undefined);
        return transition;
      }) as Document['startViewTransition'];
    });
    await undoFromHeader(page, UNDO_LAYOUT);
    await expect(canvas(page)).toHaveClass(/section-canvas--flow/);
    await expect(page.locator('[data-toast]:popover-open')).toBeVisible();
    await settleCanvas(page);
    const seen = await page.evaluate(() => (window as unknown as { __toastSeen: string[] }).__toastSeen);
    expect(seen.length, 'Undo ran in a View Transition').toBeGreaterThan(0);
    expect(seen.filter((entry) => entry !== 'no toast'), 'the toast showed during it').not.toEqual([]);
    for (const entry of seen.filter((value) => value !== 'no toast')) expect(entry).toBe('canvas-toast above none');
    // Named only while the transition runs.
    expect(await page.locator('[data-toast]:popover-open').evaluate((toast) => getComputedStyle(toast).viewTransitionName)).toBe('none');
  });
});

/** Each piece of text inside a card's plate that shows past the plate's edge (after any clipping ancestor inside it). */
const textOutsideCards = (page: Page) => page.evaluate(() => [...document.querySelectorAll<HTMLElement>('[data-section-canvas] > * > .section-canvas__plate')].flatMap((plate) => {
  const card = plate.getBoundingClientRect();
  const out: string[] = [];
  const walker = document.createTreeWalker(plate, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node !== null; node = walker.nextNode()) {
    if ((node.textContent ?? '').trim() === '') continue;
    const range = document.createRange();
    range.selectNodeContents(node);
    for (const rect of range.getClientRects()) {
      let [left, top, right, bottom] = [rect.left, rect.top, rect.right, rect.bottom];
      for (let element = node.parentElement; element !== null && element !== plate; element = element.parentElement) {
        const style = getComputedStyle(element);
        if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
        const clip = element.getBoundingClientRect();
        [left, top, right, bottom] = [Math.max(left, clip.left), Math.max(top, clip.top), Math.min(right, clip.right), Math.min(bottom, clip.bottom)];
      }
      if (right - left <= 0.5 || bottom - top <= 0.5) continue;
      if (left < card.left - 0.5 || right > card.right + 0.5 || top < card.top - 0.5 || bottom > card.bottom + 0.5) {
        out.push(`${plate.parentElement?.getAttribute('data-section-id')}: “${(node.textContent ?? '').trim().slice(0, 30)}” ${Math.round(left)}–${Math.round(right)} in ${Math.round(card.left)}–${Math.round(card.right)}`);
      }
    }
  }
  return out;
}));

test.describe('Design review round 3c — 4-column cards at 800 with a mouse', () => {
  test.use({ viewport: { width: 800, height: 900 } });

  test('every section type: the grip and one icon Section button hold every tool, and no content crosses the card’s edge', async ({ page }) => {
    const sections = await kitchenSections();
    // Kitchen holds every section type: Markdown, Task List, Progress, Reflections, Timeline and Recent activity.
    expect(new Set(sections.map(({ type }) => type))).toEqual(new Set(['markdown', 'task-list', 'progress', 'reflections', 'timeline', 'recent-activity']));
    for (const section of sections) await api.patch(`/api/sections/${section.id}`, { columnSpan: 4 });
    // Kitchen's Reflections is empty: two reflections, one titled as the review's Website launch one, whose date ran
    // past a 160 px card's edge.
    const reflections = sections.find(({ type }) => type === 'reflections')!;
    for (const title of ['Launch risk check', undefined]) {
      await api.post('/api/reflections', { projectId: KITCHEN, sectionId: reflections.id, body: 'The supplier confirmed the worktop date; the tiler is booked.', ...(title ? { title } : {}) });
    }
    await api.patch(`/api/projects/${KITCHEN}`, { projectLayoutMode: 'grid' });
    await opened(page);
    await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
    await expect(item(page, reflections.id).locator('[data-reflection-entry]')).toHaveCount(2);
    for (const section of sections) {
      const card = item(page, section.id);
      const plate = (await card.locator('.section-canvas__plate').boundingBox())!;
      expect(plate.width, `${section.type} is a narrow card`).toBeLessThan(200);
      // The grip stays, the drag target; the separate tools fold into one icon-only Section button.
      await expect(gripOf(page, section.id), section.type).toBeVisible();
      for (const tool of ['[data-section-collapse]', '[data-section-width]', '[data-section-title-edit]', '[data-section-config]', '[data-section-remove]']) {
        await expect(card.locator(tool), `${section.type} ${tool}`).toBeHidden();
      }
      const button = card.locator('[data-section-menu-open]');
      await expect(button).toBeVisible();
      await expect(button).toHaveAccessibleName(/^Section tools for /);
      await expect(button.locator('.section-tools__word')).toBeHidden();
      // One line of two icons under the title.
      const grip = (await gripOf(page, section.id).boundingBox())!;
      const opener = (await button.boundingBox())!;
      expect(Math.abs(centre(grip).y - centre(opener).y), `${section.type}: grip and button share a line`).toBeLessThan(2);
      for (const box of [grip, opener]) {
        expect(box.x, `${section.type}: inside the card`).toBeGreaterThanOrEqual(plate.x - 0.5);
        expect(box.x + box.width, `${section.type}: inside the card`).toBeLessThanOrEqual(plate.x + plate.width + 0.5);
      }
    }
    // The menu reaches every tool: Collapse, Move, Width, Rename, Settings where there are some, Remove.
    for (const section of sections) {
      const card = item(page, section.id);
      await card.locator('[data-section-menu-open]').click();
      const menu = card.locator('[data-section-menu]');
      await expect(menu).toBeVisible();
      const keys = await menu.locator('[data-section-menu-item]').evaluateAll((items) => items.map((entry) => entry.getAttribute('data-section-menu-item')));
      expect(keys, section.type).toEqual(expect.arrayContaining(['collapse', 'move-up', 'move-down', 'width', 'rename', 'remove']));
      await page.keyboard.press('Escape');
      await expect(menu).toBeHidden();
    }
    // Width from the menu changes the width, as the tool did.
    const first = item(page, sections[0]!.id);
    await first.locator('[data-section-menu-open]').click();
    await first.locator('[data-section-menu-item="width"]').click();
    await page.getByRole('menuitemradio', { name: /^6 of 12/ }).click();
    await expect(first).toHaveClass(/section-canvas__item--span-6/);
    await api.patch(`/api/sections/${sections[0]!.id}`, { columnSpan: 4 });
    await page.reload();
    await expect(first).toHaveClass(/section-canvas__item--span-4/);
    await page.waitForLoadState('networkidle');
    expect(await textOutsideCards(page)).toEqual([]);
  });

  test('a wider card keeps its separate tools and no Section button', async ({ page }) => {
    const sections = await kitchenSections();
    await api.patch(`/api/projects/${KITCHEN}`, { projectLayoutMode: 'grid' });
    await opened(page);
    const card = item(page, sections[0]!.id);
    await expect(card.locator('[data-section-collapse]')).toBeVisible();
    await expect(card.locator('[data-section-remove]')).toBeVisible();
    await expect(card.locator('[data-section-menu-open]')).toBeHidden();
  });

  test('the header’s Undo and Redo are icons, named in full', async ({ page }) => {
    await kitchenWithHalves();
    await opened(page);
    await segment(page, 'grid').click();
    const undo = historyControl(page, 'undo');
    await expect(undo).toHaveAttribute('aria-label', UNDO_LAYOUT);
    await expect(undo).toHaveAttribute('title', UNDO_LAYOUT);
    for (const control of [undo, historyControl(page, 'redo')]) {
      await expect(control.locator('.history-control__label')).toBeHidden();
      await expect(control.locator('app-icon')).toBeVisible();
      const box = (await control.boundingBox())!;
      expect(Math.round(box.width)).toBe(44);
    }
    await expect(historyControl(page, 'redo')).toHaveAttribute('title', 'Nothing to redo');
  });
});

test.describe('Design review round 3c — the header at 1440', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('Undo shows its label where it fits', async ({ page }) => {
    await kitchenWithHalves();
    await opened(page);
    await segment(page, 'grid').click();
    await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', UNDO_LAYOUT);
    await expect(historyControl(page, 'undo').locator('.history-control__label')).toBeVisible();
  });
});

/** The focused element, named, when it is inside `card` and shows; otherwise where focus went instead. */
const focusInCard = (card: Locator) => card.evaluate((element) => {
  const active = document.activeElement as HTMLElement | null;
  const name = active?.getAttribute('aria-label') ?? `${active?.tagName} ${active?.outerHTML.slice(0, 160)}`;
  if (active === null || !element.contains(active)) return `outside the card: ${name}`;
  return active.checkVisibility() ? name : `hidden: ${name}`;
});
/** Opens a card's Section menu by keyboard and chooses `item`. */
const menuChoose = async (page: Page, card: Locator, item: string): Promise<void> => {
  await card.locator('[data-section-menu-open]').focus();
  await page.keyboard.press('Enter');
  // The menu has opened and put focus on its first item, as a person would see before moving on.
  await expect(card.locator('[data-section-menu] [role="menuitem"]').first()).toBeFocused();
  const entry = card.locator(`[data-section-menu-item="${item}"]`);
  await entry.focus();
  await page.keyboard.press('Enter');
};

test.describe('Design review round 3d — focus on a folded card at 800 with a mouse', () => {
  test.use({ viewport: { width: 800, height: 900 }, contextOptions: { reducedMotion: 'no-preference' } });

  /** Kitchen in grid: Markdown and Task List at 6 columns (their own tools), Progress and Reflections at 4 (folded). */
  const folded = async (page: Page) => {
    const sections = await kitchenSections();
    for (const [index, section] of sections.entries()) await api.patch(`/api/sections/${section.id}`, { columnSpan: index < 2 ? 6 : 4 });
    await quietActivity();
    await api.patch(`/api/projects/${KITCHEN}`, { projectLayoutMode: 'grid' });
    await opened(page);
    await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
    // Shift: focus-visible from the keyboard, as a keyboard user's.
    await page.keyboard.press('Shift');
    return sections;
  };
  const sectionButton = (card: Locator) => card.locator('[data-section-menu-open]');

  test('Rename, Escape: focus comes back to the folded card’s Section button', async ({ page }) => {
    const sections = await folded(page);
    const card = item(page, sections[2]!.id);
    await expect(card.locator('[data-section-title-edit]')).toBeHidden();
    const name = (await sectionButton(card).getAttribute('aria-label'))!;
    await menuChoose(page, card, 'rename');
    await expect(card.locator('[data-section-name]')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(card.locator('[data-section-name]')).toHaveCount(0);
    await expect.poll(() => focusInCard(card)).toBe(name);
  });

  test('Rename, Enter: focus comes back to the folded card’s Section button', async ({ page }) => {
    const sections = await folded(page);
    const card = item(page, sections[2]!.id);
    await menuChoose(page, card, 'rename');
    await expect(card.locator('[data-section-name]')).toBeFocused();
    await page.keyboard.press('End');
    await page.keyboard.type(' plan');
    await page.keyboard.press('Enter');
    await expect(card.locator('[data-section-name]')).toHaveCount(0);
    await expect.poll(() => focusInCard(card)).toMatch(/^Section tools for .* plan$/);
  });

  test('Width 6 → 4 from the card’s Width tool folds the card: focus goes to its Section button', async ({ page }) => {
    const sections = await folded(page);
    const card = item(page, sections[0]!.id);
    const tool = card.locator('[data-section-width]');
    await expect(tool).toBeVisible();
    await tool.focus();
    await page.keyboard.press('Enter');
    const four = page.getByRole('menuitemradio', { name: /^4 of 12/ });
    await expect(four).toBeVisible();
    await four.focus();
    await page.keyboard.press('Enter');
    await expect(card).toHaveClass(/section-canvas__item--span-4/);
    await settleCanvas(page);
    await expect(tool).toBeHidden();
    await expect.poll(() => focusInCard(card)).toMatch(/^Section tools for /);
  });

  test('Width 4 → 6 from the Section menu unfolds the card: focus goes to its Width tool', async ({ page }) => {
    const sections = await folded(page);
    const card = item(page, sections[2]!.id);
    await menuChoose(page, card, 'width');
    const six = page.getByRole('menuitemradio', { name: /^6 of 12/ });
    await expect(six).toBeVisible();
    await six.focus();
    await page.keyboard.press('Enter');
    await expect(card).toHaveClass(/section-canvas__item--span-6/);
    await settleCanvas(page);
    await expect(sectionButton(card)).toBeHidden();
    await expect.poll(() => focusInCard(card)).toMatch(/^Width of /);
  });

  test('Collapse from the Section menu, and a keyboard resize that unfolds the card: focus stays on a control that shows', async ({ page }) => {
    const sections = await folded(page);
    const card = item(page, sections[2]!.id);
    const name = (await sectionButton(card).getAttribute('aria-label'))!;
    await menuChoose(page, card, 'collapse');
    await expect(card.locator('[data-section-frame]')).toHaveClass(/section-frame--collapsed/);
    await expect.poll(() => focusInCard(card)).toBe(name);
    await menuChoose(page, card, 'collapse');
    await expect(card.locator('[data-section-frame]')).not.toHaveClass(/section-frame--collapsed/);
    await expect.poll(() => focusInCard(card)).toBe(name);
    // The resize handle is its own stop and shows at every width: a commit that unfolds the card keeps it.
    await handleOf(card).focus();
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('Enter');
    await expect(card).toHaveClass(/section-canvas__item--span-6/);
    await settleCanvas(page);
    await expect(sectionButton(card)).toBeHidden();
    await expect.poll(() => focusInCard(card)).toMatch(/^Resize /);
  });

  test('nit 3: the folded Section button is a 32 px toolbar tool beside the grip, with no line at rest', async ({ page }) => {
    const sections = await folded(page);
    const card = item(page, sections[2]!.id);
    const button = (await sectionButton(card).boundingBox())!;
    const grip = (await gripOf(page, sections[2]!.id).boundingBox())!;
    expect([Math.round(button.width), Math.round(button.height)]).toEqual([32, 32]);
    expect(Math.round(button.height)).toBe(Math.round(grip.height));
    expect(await sectionButton(card).evaluate((element) => getComputedStyle(element).borderTopColor))
      .toBe(await gripOf(page, sections[2]!.id).evaluate((element) => getComputedStyle(element).borderTopColor));
  });

  test('Move down from the Section menu: focus comes back to the Section button, and the grip stays out of the tab order', async ({ page }) => {
    const sections = await folded(page);
    const card = item(page, sections[2]!.id);
    const name = (await sectionButton(card).getAttribute('aria-label'))!;
    await menuChoose(page, card, 'move-down');
    await expect(liveRegion(page)).toContainText('to position 4 of');
    await settleCanvas(page);
    await expect.poll(() => focusInCard(card)).toBe(name);
    await expect(gripOf(page, sections[2]!.id)).toHaveAttribute('tabindex', '-1');
    // A grip's own move keeps the grip.
    await gripOf(page, sections[2]!.id).focus();
    await page.keyboard.press('ArrowUp');
    await expect(liveRegion(page)).toContainText('to position 3 of');
    await settleCanvas(page);
    await expect.poll(() => focusInCard(card)).toMatch(/^Move /);
  });
});

// ── Post-Gate-2 (Tyler, 2026-12-15: "force flow layout only on mobile. having two items side by side on a vertical
// screen makes them too thin."): at or below 48rem, or on a coarse primary pointer held in portrait, the canvas shows
// flow with every card at full width and no picker; a display rule that writes nothing. ──

/** Each placement's box against the canvas's content box. */
const placementBoxes = (page: Page) => page.evaluate(() => {
  const canvasBox = document.querySelector('[data-section-canvas]')!.getBoundingClientRect();
  return {
    canvas: { left: canvasBox.left, width: canvasBox.width },
    items: [...document.querySelectorAll('[data-section-canvas] > .section-canvas__item')].map((element) => {
      const box = element.getBoundingClientRect();
      return { top: Math.round(box.top), left: box.left, width: box.width };
    }),
  };
});
/** The project as the host stores it. */
const storedKitchen = async () => ({
  mode: (await api.get<{ projectLayoutMode: string }>(`/api/projects/${KITCHEN}`)).projectLayoutMode,
  spans: (await api.get<ProjectSection[]>(`/api/projects/${KITCHEN}/sections?pageId=page-${KITCHEN}`))
    .sort((a, b) => a.position - b.position).map(({ columnSpan }) => columnSpan),
});
/** Every request that could write: none may leave the page while the display alone changes. */
const watchWrites = (page: Page) => {
  const sent: string[] = [];
  page.on('request', (request) => {
    if (request.method() !== 'GET' && request.url().includes('/api/')) sent.push(`${request.method()} ${request.url()}`);
  });
  return sent;
};

for (const [label, viewport] of [
  ['390 touch portrait', { width: 390, height: 844 }],
  ['820×1180 touch portrait', { width: 820, height: 1180 }],
  // The coordinator's follow-up: a phone held sideways is still mobile (thirds were 173 px here).
  ['844×390 touch landscape (a phone sideways)', { width: 844, height: 390 }],
] as const) {
  test.describe(`Flow only on mobile — a grid project at ${label}`, () => {
    test.use({ viewport, ...TOUCH });

    test('shows flow, every card at full width, with no picker and no resize handle; the stored grid is untouched', async ({ page }) => {
      await kitchenGrid();
      const before = await storedKitchen();
      const writes = watchWrites(page);
      await page.goto(`/projects/${KITCHEN}`);
      await expect(placements(page).first()).toBeVisible();
      await expect(canvas(page)).toHaveClass(/section-canvas--flow\b/);
      await expect(canvas(page)).not.toHaveClass(/section-canvas--grid/);
      await expect(page.locator('[data-canvas-bar]')).toHaveCount(0);
      await expect(page.getByRole('group', { name: 'Layout' })).toHaveCount(0);
      for (const handle of await page.locator('app-section-resize-handle').all()) await expect(handle).toBeHidden();
      const { canvas: track, items } = await placementBoxes(page);
      expect(items.length).toBeGreaterThan(2);
      for (const box of items) {
        expect(Math.abs(box.left - track.left)).toBeLessThanOrEqual(1);
        expect(Math.abs(box.width - track.width)).toBeLessThanOrEqual(1);
      }
      // One card a row: no two share a top.
      expect(new Set(items.map(({ top }) => top)).size).toBe(items.length);
      expect(await storedKitchen()).toEqual(before);
      expect(before.mode).toBe('grid');
      expect(writes).toEqual([]);
    });
  });
}

for (const [label, use] of [
  ['1180×820 touch landscape', { viewport: { width: 1180, height: 820 }, ...TOUCH }],
  ['1440 mouse', { viewport: { width: 1440, height: 900 } }],
] as const) {
  test.describe(`Flow only on mobile — the same project at ${label}`, () => {
    test.use(use);

    test('shows grid, with the picker, and the two halves side by side', async ({ page }) => {
      await kitchenGrid();
      await page.goto(`/projects/${KITCHEN}`);
      await expect(placements(page).first()).toBeVisible();
      await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
      await expect(canvas(page)).not.toHaveClass(/section-canvas--flow-only/);
      await expect(segment(page, 'grid')).toHaveAttribute('aria-pressed', 'true');
      const { canvas: track, items } = await placementBoxes(page);
      // Kitchen at 8, 6, 6: the second and third cards share a row, each about half the track.
      expect(items[1]!.top).toBe(items[2]!.top);
      expect(items[1]!.width).toBeLessThan(track.width / 2);
      expect(items[2]!.left).toBeGreaterThan(items[1]!.left);
    });
  });
}

test.describe('Flow only on mobile — rotating a tablet', () => {
  test.use({ viewport: { width: 1180, height: 820 }, ...TOUCH });

  test('switches the display live, at once, keeping focus where it shows, and writes nothing', async ({ page }) => {
    await kitchenGrid();
    const before = await storedKitchen();
    await page.goto(`/projects/${KITCHEN}`);
    await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
    const undoName = () => historyControl(page, 'undo').evaluate((element) => `${element.getAttribute('aria-label') ?? ''}|${element.textContent?.trim() ?? ''}`);
    const undoBefore = await undoName();
    const writes = watchWrites(page);
    // Any View Transition or canvas animation during the rotation would set this attribute or start an animation on a
    // placement.
    await page.evaluate(() => {
      const seen = { motion: false, animations: 0 };
      (window as unknown as { rotationSeen: typeof seen }).rotationSeen = seen;
      new MutationObserver(() => { if (document.documentElement.hasAttribute('data-canvas-motion')) seen.motion = true; })
        .observe(document.documentElement, { attributes: true, attributeFilter: ['data-canvas-motion'] });
      const sample = () => {
        seen.animations += document.getAnimations().filter((animation) =>
          ((animation.effect as KeyframeEffect | null)?.target as Element | null)?.matches('[data-section-canvas] > *, [data-section-canvas] > * > *') === true).length;
        requestAnimationFrame(sample);
      };
      requestAnimationFrame(sample);
    });

    // A Section button shows in both layouts: it keeps focus through the rotation.
    const sectionButton = placements(page).nth(2).locator('[data-section-menu-open]:visible');
    await sectionButton.focus();
    await page.setViewportSize({ width: 820, height: 1180 });
    await expect(canvas(page)).toHaveClass(/section-canvas--flow-only/);
    await expect(canvas(page)).toHaveClass(/section-canvas--flow\b/);
    await expect(page.locator('[data-canvas-bar]')).toHaveCount(0);
    await expect(sectionButton).toBeFocused();
    const portrait = await placementBoxes(page);
    for (const box of portrait.items) expect(Math.abs(box.width - portrait.canvas.width)).toBeLessThanOrEqual(1);

    await page.setViewportSize({ width: 1180, height: 820 });
    await expect(canvas(page)).toHaveClass(/section-canvas--grid/);
    await expect(segment(page, 'grid')).toHaveAttribute('aria-pressed', 'true');
    await expect(sectionButton).toBeFocused();

    // The picker had focus: it goes away with the rotation, and focus goes to the first card's first tool.
    await segment(page, 'grid').focus();
    await page.setViewportSize({ width: 820, height: 1180 });
    await expect(page.locator('[data-canvas-bar]')).toHaveCount(0);
    await expect(placements(page).first().locator('[data-section-menu-open]:visible')).toBeFocused();

    const seen = await page.evaluate(() => (window as unknown as { rotationSeen: { motion: boolean; animations: number } }).rotationSeen);
    expect(seen).toEqual({ motion: false, animations: 0 });
    expect(writes).toEqual([]);
    expect(await storedKitchen()).toEqual(before);
    expect(await undoName()).toBe(undoBefore);
  });
});
