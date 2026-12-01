import { expect, test, type Locator, type Page } from '@playwright/test';
import { api, createProject, seed, setLayout } from './seed';

/**
 * Slice 82.2: the comb fixes on the canvas, the shell and the Task List. Each journey reseeds first.
 * J-numbers follow the plan (`docs/roadmap/active/82.2-comb-fixes-continued.md`).
 */

const RENOVATION = '/projects/project-renovation';
const KITCHEN = '/projects/project-kitchen';
const TOUCH = { hasTouch: true, isMobile: true } as const;
const frame = (page: Page, sectionId: string) => page.locator(`[data-section-item][data-section-id="${sectionId}"]`);
const row = (page: Page, taskId: string) => page.locator(`[data-task-row][data-task-id="${taskId}"]`);

/** The alpha of a computed colour: `rgb()` is 1, `rgba()` and `color()` carry it after a slash or comma. */
const alpha = (colour: string): number => {
  const slash = /\/\s*([\d.]+)\s*\)$/.exec(colour);
  if (slash) return Number(slash[1]);
  const rgba = /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)$/.exec(colour);
  if (rgba) return Number(rgba[1]);
  return colour === 'transparent' ? 0 : 1;
};
const style = (locator: Locator, property: string) =>
  locator.evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);

for (const width of [1440, 375] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`J3 (${width}, ${theme}): the focused skip link is solid and moves into main`, async ({ page }) => {
      await seed('nested-projects');
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: theme });
      await page.goto('/projects/project-kitchen');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await page.keyboard.press('Tab');
      const skip = page.getByRole('link', { name: 'Skip to content' });
      await expect(skip).toBeFocused();
      // Polled: the control's background transitions in.
      await expect.poll(async () => alpha(await style(skip, 'background-color'))).toBe(1);
      expect(await style(skip, 'outline-style')).not.toBe('none');
      await page.keyboard.press('Enter');
      await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('main'))).toBe(true);
    });
  }
}

test('J7: selected reads apart from focus, and forced colours keep every state', async ({ page }) => {
  await seed('nested-projects');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(RENOVATION);
  const progress = frame(page, 'section-project-renovation-progress');
  const group = progress.getByRole('group', { name: 'Progress formula' });
  const count = group.getByRole('button', { name: 'Count', exact: true });
  const weighted = group.getByRole('button', { name: 'Weighted', exact: true });
  await count.click();
  await expect(count).toHaveAttribute('aria-pressed', 'true');

  // Focus elsewhere (the section heading): Count shows its selected edge and no outline.
  await progress.locator('[data-section-title]').first().evaluate((element: HTMLElement) => element.focus());
  expect(await style(count, 'outline-style')).toBe('none');
  const countShadow = await style(count, 'box-shadow');
  expect(countShadow).not.toBe('none');

  // Tab onto Weighted: only Weighted carries the (accent) ring, and it is a different colour.
  await count.focus();
  await page.keyboard.press('Tab');
  await expect(weighted).toBeFocused();
  expect(await style(weighted, 'outline-style')).not.toBe('none');
  expect(await style(count, 'outline-style')).toBe('none');
  const ring = await style(weighted, 'outline-color');
  expect(countShadow).not.toContain(ring);

  // Select a row so the forced-colours outline has something to show.
  const budget = row(page, 'task-renovation-budget');
  await row(page, 'task-renovation-undated').getByRole('button', { name: /open details$/ }).click();
  await expect(row(page, 'task-renovation-undated')).toHaveClass(/task-row--selected/);

  await page.emulateMedia({ forcedColors: 'active' });
  const unpressed = await style(weighted, 'background-color');
  expect(await style(count, 'background-color')).not.toBe(unpressed);
  const bar = progress.locator('[role="progressbar"]');
  expect(await style(bar, 'border-top-style')).toBe('solid');
  expect(parseFloat(await style(bar, 'border-top-width'))).toBeGreaterThan(0);
  await expect(budget).toHaveClass(/object-row--overdue/);
  expect(await style(budget, 'border-left-style')).toBe('double');
  expect(parseFloat(await style(budget, 'border-left-width'))).toBeGreaterThanOrEqual(3);
  expect(await style(row(page, 'task-renovation-undated'), 'outline-style')).not.toBe('none');
  const current = page.locator('.tree-link[aria-current]').first();
  expect(await style(current, 'border-left-style')).not.toBe('none');
  expect(parseFloat(await style(current, 'border-left-width'))).toBeGreaterThan(0);
});

/** The product of opacities from an element up through its ancestors. */
const paintedOpacity = (locator: Locator) => locator.evaluate((element) => {
  let opacity = 1;
  for (let e: Element | null = element; e; e = e.parentElement) opacity *= Number(getComputedStyle(e).opacity);
  return opacity;
});
const hitsItself = (locator: Locator) => locator.evaluate((element) => {
  const r = element.getBoundingClientRect();
  return element.contains(document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2));
});
const overlaps = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;

test.describe('J1 at 375 touch', () => {
  test.use({ viewport: { width: 375, height: 812 }, ...TOUCH });

  test('insertion says "Add section", tools say their word at full opacity, and each tool hits itself', async ({ page }) => {
    await seed('nested-projects');
    await page.goto(KITCHEN);
    const marks = page.locator('app-insertion-point[data-insertion-point="before"] [data-insertion-point-button]');
    await expect(marks.first()).toBeVisible();
    for (const mark of await marks.all()) {
      await mark.scrollIntoViewIfNeeded();
      await expect(mark).toHaveAccessibleName(/^Add section before /);
      const word = mark.locator('[data-insertion-word]');
      await expect(word).toBeVisible();
      await expect(word).toHaveText('Add section');
      const box = (await word.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(375);
      expect(await paintedOpacity(mark)).toBeCloseTo(1, 4);
    }
    for (const frame of await page.locator('[data-section-frame]').all()) {
      const tools = frame.getByRole('toolbar').locator('button');
      const words: string[] = [];
      for (const tool of await tools.all()) {
        await tool.scrollIntoViewIfNeeded();
        const word = tool.locator('.tool__word');
        await expect(word).toBeVisible();
        words.push((await word.textContent())!.trim());
        expect(await paintedOpacity(tool)).toBeCloseTo(1, 4);
        expect(await hitsItself(tool)).toBe(true);
      }
      expect(words).toEqual(expect.arrayContaining(['Rename', 'Move', 'Remove']));
      expect(words.some((word) => word === 'Collapse' || word === 'Expand')).toBe(true);
    }
  });

  test('an archived page shows no insertion or editing tools; Collapse keeps its word', async ({ page }) => {
    await seed('nested-projects');
    // A leaf workstream: a root with active workstreams refuses archiving.
    await api.patch('/api/projects/project-garden', { status: 'archived' });
    await page.goto('/projects/project-garden');
    await expect(page.locator('[data-section-frame]').first()).toBeVisible();
    await expect(page.locator('[data-insertion-point-button]')).toHaveCount(0);
    for (const tool of ['[data-section-title-edit]', '[data-section-drag-handle]', '[data-section-config]', '[data-section-remove]']) {
      await expect(page.locator(tool)).toHaveCount(0);
    }
    const collapse = page.locator('[data-section-collapse]').first();
    await expect(collapse.locator('.tool__word')).toBeVisible();
    await expect(collapse.locator('.tool__word')).toHaveText(/^(Collapse|Expand)$/);
  });
});

test.describe('J1 at 1024 touch, grid', () => {
  test.use({ viewport: { width: 1024, height: 1366 }, ...TOUCH });

  test('gap controls say "Add section", are named after their host, and overlap nothing', async ({ page }) => {
    await seed('nested-projects');
    await setLayout('project-renovation', 'grid');
    await page.goto(RENOVATION);
    await expect(page.locator('[data-section-frame]').first()).toBeVisible();
    const gaps = page.locator('app-insertion-point[data-insertion-point="gap"] [data-insertion-point-button]');
    expect(await gaps.count()).toBeGreaterThan(0);
    const frames = await page.locator('[data-section-frame], [data-shortcut-frame]').all();
    const others = await page.locator('[data-insertion-point-button], .tool, [data-resize-handle]').all();
    for (const gap of await gaps.all()) {
      await gap.scrollIntoViewIfNeeded();
      await expect(gap).toHaveAccessibleName(/^Add section after /);
      await expect(gap.locator('[data-insertion-word]')).toBeVisible();
      const box = (await gap.boundingBox())!;
      for (const frame of frames) {
        const other = await frame.boundingBox();
        if (other) expect(overlaps(box, other)).toBe(false);
      }
      for (const control of others) {
        if (await control.evaluate((element, target) => element === target, await gap.elementHandle())) continue;
        const other = await control.boundingBox();
        if (other && other.width > 0) expect(overlaps(box, other)).toBe(false);
      }
    }
  });
});

test('J1 at 1440 mouse: no insertion text and no tool word shows', async ({ page }) => {
  await seed('nested-projects');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(KITCHEN);
  await expect(page.locator('[data-section-frame]').first()).toBeVisible();
  for (const word of await page.locator('[data-insertion-word], .tool__word').all()) await expect(word).toBeHidden();
});

test.describe('J2: nothing destructive lands under the pointer', () => {
  const removals = (page: Page) => {
    const sent: string[] = [];
    page.on('request', (request) => {
      if (request.method() === 'DELETE' && /\/api\/(sections|shortcuts)\//.test(request.url())) sent.push(request.url());
    });
    return sent;
  };

  for (const [kind, url, selector] of [
    ['section', KITCHEN, '[data-section-remove]'],
    ['shortcut', RENOVATION, '[data-shortcut-remove]'],
  ] as const) {
    test(`1440 mouse, ${kind}: an immediate second click removes nothing; a move or 700 ms frees it`, async ({ page }) => {
      await seed('nested-projects');
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(url);
      const first = page.locator(selector).first();
      await first.scrollIntoViewIfNeeded();
      const box = (await first.boundingBox())!;
      const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      const sent = removals(page);
      await page.mouse.move(at.x, at.y);
      await page.mouse.click(at.x, at.y);
      await expect.poll(() => sent.length).toBe(1);
      await expect(page.locator('app-project-canvas[data-removal-settling]')).toHaveCount(1);
      const under = page.locator(`[data-removal-settling] ${selector}`);
      if (await under.count()) {
        const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.matches('[data-section-remove], [data-shortcut-remove]') ?? false, at);
        expect(hit).toBe(false);
        expect(await under.first().evaluate((element) => getComputedStyle(element).pointerEvents)).toBe('none');
      }
      await page.mouse.click(at.x, at.y);
      await page.waitForTimeout(150);
      expect(sent).toHaveLength(1);

      // A real move (20 px and back) frees the control.
      await page.mouse.move(at.x + 20, at.y);
      await page.mouse.move(at.x, at.y);
      await expect(page.locator('app-project-canvas[data-removal-settling]')).toHaveCount(0);
    });
  }

  test('1440 mouse: after 700 ms without moving, a click removes', async ({ page }) => {
    await seed('nested-projects');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(KITCHEN);
    const first = page.locator('[data-section-remove]').first();
    const box = (await first.boundingBox())!;
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const sent = removals(page);
    await page.mouse.move(at.x, at.y);
    await page.mouse.click(at.x, at.y);
    await expect.poll(() => sent.length).toBe(1);
    await expect(page.locator('app-project-canvas[data-removal-settling]')).toHaveCount(0, { timeout: 2000 });
    await page.mouse.click(at.x, at.y);
    await expect.poll(() => sent.length).toBe(2);
  });
});

test.describe('J2 at 375 touch', () => {
  test.use({ viewport: { width: 375, height: 812 }, ...TOUCH });

  test('a second tap at once does nothing; a tap after 700 ms removes', async ({ page }) => {
    await seed('nested-projects');
    await page.goto(KITCHEN);
    const first = page.locator('[data-section-remove]').first();
    await first.scrollIntoViewIfNeeded();
    const box = (await first.boundingBox())!;
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const sent: string[] = [];
    page.on('request', (request) => { if (request.method() === 'DELETE' && request.url().includes('/api/sections/')) sent.push(request.url()); });
    await page.touchscreen.tap(at.x, at.y);
    await expect.poll(() => sent.length).toBe(1);
    await page.touchscreen.tap(at.x, at.y);
    await page.waitForTimeout(150);
    expect(sent).toHaveLength(1);
    await expect(page.locator('app-project-canvas[data-removal-settling]')).toHaveCount(0, { timeout: 2000 });
    await page.touchscreen.tap(at.x, at.y);
    await expect.poll(() => sent.length).toBe(2);
  });
});

const menu = (page: Page) => page.locator('[data-shell-menu]');
const drawerOpen = (page: Page) => page.locator('#shell-navigation[role="dialog"]');

test.describe('J4 at 375 touch', () => {
  test.use({ viewport: { width: 375, height: 812 }, ...TOUCH });

  test('the drawer shows one Close navigation; it and the backdrop close it, focus back on Menu', async ({ page }) => {
    await seed('nested-projects');
    await page.goto(KITCHEN);
    await menu(page).tap();
    await expect(drawerOpen(page)).toHaveCount(1);
    const close = page.getByRole('button', { name: 'Close navigation' });
    await expect(close).toHaveCount(1);
    await expect(close).toBeVisible();
    await expect(close).not.toBeFocused();
    const box = (await close.boundingBox())!;
    expect(box.height).toBeGreaterThanOrEqual(44);
    await close.tap();
    await expect(drawerOpen(page)).toHaveCount(0);
    await expect(menu(page)).toBeFocused();
    await menu(page).tap();
    await expect(drawerOpen(page)).toHaveCount(1);
    await page.touchscreen.tap(370, 400);
    await expect(drawerOpen(page)).toHaveCount(0);
  });
});

test('J4 at 375 fine pointer: Close navigation is hidden until focused', async ({ page }) => {
  await seed('nested-projects');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(KITCHEN);
  await menu(page).click();
  await expect(drawerOpen(page)).toHaveCount(1);
  const close = page.locator('[data-shell-drawer-dismiss]');
  const hidden = await close.evaluate((element) => getComputedStyle(element).clipPath);
  expect(hidden).toContain('inset');
  await close.focus();
  expect(await close.evaluate((element) => getComputedStyle(element).clipPath)).toBe('none');
});

test('J5 (1440 keyboard): focus follows the tree into a root, and Back to the root returns without navigating', async ({ page }) => {
  await seed('nested-projects');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/app');
  const root = page.locator('[data-project-id="project-renovation"] a');
  await root.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/projects\/project-renovation$/);
  const current = page.locator('[data-nav-root]');
  await expect(current).toBeFocused();
  await expect(current).toHaveAttribute('aria-current', 'page');
  // After the page has changed: its heading and the root's pages are drawn.
  await expect(page.locator('h1[data-page-heading]')).toHaveText('Home renovation');
  await expect(page.locator('[data-nav-page="todos"]')).toBeVisible();
  await expect(current).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.locator('[data-nav-page="todos"]')).toBeFocused();

  await page.goto(KITCHEN);
  await page.locator('[data-nav-up]').focus();
  await page.keyboard.press('Enter');
  const back = page.locator('[data-nav-back]');
  await expect(back).toHaveText('Back to Home renovation');
  const first = await page.locator('nav[aria-label="Workspace"]').evaluate((nav) => nav.querySelector('a[href], button')?.hasAttribute('data-nav-back'));
  expect(first).toBe(true);
  await back.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/projects\/project-kitchen$/);
  const kitchen = page.locator('[data-nav-root-level] a[aria-current="page"]');
  await expect(kitchen).toBeFocused();
  await expect(kitchen).toContainText('Kitchen');
});

const historyButton = (page: Page, direction: 'undo' | 'redo') => page.locator(`header [data-history-${direction}]`).first();

for (const width of [1440, 375] as const) {
  test(`J6 (${width}): Undo and Redo look available, busy and unavailable`, async ({ page }) => {
    await seed('nested-projects');
    await page.setViewportSize({ width, height: 900 });
    await page.goto(KITCHEN);
    const undo = historyButton(page, 'undo');
    await expect(undo).toHaveAttribute('aria-label', 'Nothing to undo');
    expect(await style(undo, 'border-top-color')).toBe('rgba(0, 0, 0, 0)');
    expect(Number(await style(undo, 'opacity'))).toBe(0.5);
    await expect(undo.locator('.history-control__word')).toHaveCount(0);

    await page.locator('[data-quick-task-title]').first().fill('Order hinge samples');
    await page.locator('[data-quick-task-title]').first().press('Enter');
    await expect(undo).toHaveAttribute('aria-label', /^Undo: /);
    await expect.poll(async () => alpha(await style(undo, 'border-top-color'))).toBeGreaterThan(0);
    expect(Number(await style(undo, 'opacity'))).toBe(1);
    if (width === 1440) await expect(undo.locator('.history-control__word')).toBeVisible();
    else await expect(undo.locator('.history-control__word')).toBeHidden();

    let release!: () => void;
    const gate = new Promise<void>((resolve) => { release = resolve; });
    await page.route('**/api/history/*/transition', async (route) => { await gate; await route.fallback(); });
    await undo.click();
    await expect(undo).toHaveAttribute('aria-busy', 'true');
    // Emulated encapsulation scopes the keyframes' name.
    expect(await style(undo, 'animation-name')).toMatch(/history-pending$/);
    await page.emulateMedia({ reducedMotion: 'reduce' });
    expect(await style(undo, 'animation-name')).toBe('none');
    await expect(undo).toHaveAttribute('aria-busy', 'true');
    release();
    await expect(undo).not.toHaveAttribute('aria-busy', 'true');
  });
}

test('J6: Undo and Redo of a workstream creation by keyboard keep focus off the document', async ({ page }) => {
  await seed('nested-projects');
  await page.setViewportSize({ width: 1440, height: 900 });
  const { workspace } = await api.get<{ workspace: { id: string } }>('/api/me');
  const created = await createProject({ workspaceId: workspace.id, kind: 'subproject', parentProjectId: 'project-cabinets', name: 'Hinge samples' } as never);
  await page.goto(`/projects/${created.id}`);
  const undo = page.locator('[data-history-undo]').first();
  await expect(undo).toHaveAttribute('aria-label', /^Undo: Created .Hinge samples.$/);
  await undo.focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-project-creation-recovery]')).toContainText('Creation undone');
  const focusIsHome = () => page.evaluate(() => {
    const active = document.activeElement;
    return active !== null && active !== document.body && active.matches('[data-history-undo], [data-history-redo], #project-creation-recovery-heading');
  });
  await expect.poll(focusIsHome).toBe(true);
  await page.locator('[data-history-redo]').first().focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-project-creation-recovery]')).toHaveCount(0);
  await expect.poll(focusIsHome).toBe(true);
});
