/**
 * Slice 85.5's journeys (docs/roadmap/active/85.5-container-layout-pass.md, Test plan). Step 3 holds J1 to J3, the
 * layout picker at the canvas's top right; steps 4 to 6b add J4 to J8. Seeds: `nested-projects` (Kitchen, a
 * workstream's Work canvas, and the archived Legacy attic).
 */
import type { APIResponse, Page, Route } from '@playwright/test';
import { expect, test } from '@playwright/test';
import type { ProjectSection } from '@cwm/contracts';
import { historyControl, undoFromHeader } from './history-controls';
import { api, seed, setClock } from './seed';
import { diffBoxes, inlineMotionStyles, leftoverStyles, readBoxes, unexpectedShifts } from './ux/motion';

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
 * K4's settle, narrowed to layout: no animation on a placement wrapper, in the canvas bar or on a View Transition
 * pseudo. The page-wide `settle` would also wait on content's own animations (Recent activity's arriving row, the
 * header's pending history control while a reply is held), which move nothing.
 */
const settleCanvas = (page: Page) => page.waitForFunction(() => document.getAnimations().every((animation) => {
  const effect = animation.effect as KeyframeEffect | null;
  const target = effect?.target as Element | null;
  return !(effect?.pseudoElement ?? '').startsWith('::view-transition')
    && target?.matches('[data-section-canvas] > *') !== true && target?.closest('[data-canvas-bar]') == null;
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

  // Step 5 (CanvasMotion's state-keyed entry) animates a switch that arrives through Undo; until then this is
  // expected to fail, and step 5 removes the marker.
  test.fail(true, 'the animated switch is step 5');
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
