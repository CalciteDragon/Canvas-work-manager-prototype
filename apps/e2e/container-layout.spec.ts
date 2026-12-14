/**
 * Slice 85.5's journeys (docs/roadmap/active/85.5-container-layout-pass.md, Test plan). Step 3 holds J1 to J3, the
 * layout picker at the canvas's top right; step 4 adds J8 and the static half of J7; steps 5 to 6b the rest. Seeds: `nested-projects` (Kitchen, a
 * workstream's Work canvas, and the archived Legacy attic).
 */
import AxeBuilder from '@axe-core/playwright';
import type { APIResponse, Locator, Page, Route } from '@playwright/test';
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
