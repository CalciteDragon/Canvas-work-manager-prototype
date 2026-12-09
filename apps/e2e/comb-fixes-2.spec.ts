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
  const count = group.getByRole('button', { name: 'Tasks done', exact: true });
  const weighted = group.getByRole('button', { name: 'Estimate points', exact: true });
  // Slice 85.2 R15: the formula is a setting behind Change; Tasks done is Renovation's own.
  await progress.locator('[data-progress-change]').click();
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
    // Slice 85.1 R8 (changed with intent): on touch the tool row is one "Section" button whose menu
    // names each tool in words before it acts.
    for (const frame of await page.locator('[data-section-frame]').all()) {
      const open = frame.locator('[data-section-menu-open]');
      await open.scrollIntoViewIfNeeded();
      await expect(open).toHaveText(/Section/);
      expect(await paintedOpacity(open)).toBeCloseTo(1, 4);
      expect(await hitsItself(open)).toBe(true);
      await open.tap();
      const items = page.locator('[data-section-menu]:popover-open [data-section-menu-item] .menu__label');
      const words = (await items.allTextContents()).map((word) => word.trim());
      expect(words).toEqual(expect.arrayContaining(['Rename', 'Move up', 'Move down', 'Remove']));
      expect(words.some((word) => word === 'Collapse' || word === 'Expand')).toBe(true);
      await page.keyboard.press('Escape');
      await expect(page.locator('[data-section-menu]:popover-open')).toHaveCount(0);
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
    // Slice 85.1 R8 (changed with intent): Collapse keeps its word inside the Section menu, alone.
    await page.locator('[data-section-menu-open]').first().tap();
    const items = page.locator('[data-section-menu]:popover-open [data-section-menu-item]');
    await expect(items).toHaveCount(1);
    await expect(items.first()).toHaveAttribute('data-section-menu-item', 'collapse');
    await expect(items.first().locator('.menu__label')).toHaveText(/^(Collapse|Expand)$/);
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
      const entries = page.locator('[data-activity-entry]');
      const entriesBefore = await entries.count();
      await page.mouse.move(at.x, at.y);
      await page.mouse.click(at.x, at.y);
      await expect.poll(() => sent.length).toBe(1);
      await expect(page.locator('app-project-canvas[data-removal-settling]')).toHaveCount(1);
      // Every remaining control of the kind ignores the pointer while settling, and none is hit here.
      const under = page.locator(`[data-removal-settling] ${selector}`);
      await expect(under.first()).toBeAttached();
      expect(new Set(await under.evaluateAll((elements) => elements.map((element) => getComputedStyle(element).pointerEvents)))).toEqual(new Set(['none']));
      const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('button')?.matches('[data-section-remove], [data-shortcut-remove]') ?? false, at);
      expect(hit).toBe(false);
      await page.mouse.click(at.x, at.y);
      await page.waitForTimeout(150);
      expect(sent).toHaveLength(1);
      // Since PR #14 the removal's feed row is taller than the empty sentence it replaces, so on Home renovation
      // the shortcuts move down and "Add section before …" slides under the pointer: the second click opens Add a
      // section, which removes nothing (only removal controls settle). Close it so the next click reaches the canvas.
      const opened = page.locator('[data-section-create-dialog]');
      if (await opened.count()) {
        await page.keyboard.press('Escape');
        await expect(opened).toHaveCount(0);
      }

      // A real move (20 px and back) frees the controls, and a click on one then removes.
      await page.mouse.move(at.x + 20, at.y);
      await page.mouse.move(at.x, at.y);
      await expect(page.locator('app-project-canvas[data-removal-settling]')).toHaveCount(0);
      // The removal's feed row lands above the controls (a stacked row is taller than the empty sentence, since
      // PR #14), so measure the next control only once it has: otherwise the click can land where it was.
      await expect(entries).toHaveCount(entriesBefore + 1);
      const next = page.locator(selector).first();
      await next.scrollIntoViewIfNeeded();
      const nextBox = (await next.boundingBox())!;
      await page.mouse.click(nextBox.x + nextBox.width / 2, nextBox.y + nextBox.height / 2);
      await expect.poll(() => sent.length).toBe(2);
    });
  }

  for (const [kind, url, selector] of [
    ['section', KITCHEN, '[data-section-remove]'],
    ['shortcut', RENOVATION, '[data-shortcut-remove]'],
  ] as const) {
    test(`1440 mouse, ${kind}: after 700 ms without moving, a click removes`, async ({ page }) => {
      await seed('nested-projects');
      await page.setViewportSize({ width: 1440, height: 900 });
      await page.goto(url);
      const first = page.locator(selector).first();
      await first.scrollIntoViewIfNeeded();
      const box = (await first.boundingBox())!;
      const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      const sent = removals(page);
      const entries = page.locator('[data-activity-entry]');
      const entriesBefore = await entries.count();
      await page.mouse.move(at.x, at.y);
      await page.mouse.click(at.x, at.y);
      await expect.poll(() => sent.length).toBe(1);
      await expect(page.locator('app-project-canvas[data-removal-settling]')).toHaveCount(0, { timeout: 2000 });
      // As above: the removal's feed row may move the controls, so read what is under the pointer after it lands.
      await expect(entries).toHaveCount(entriesBefore + 1);
      // No move: once settling ends, a click removes again. When the next control of the kind slid under the
      // pointer, the click lands there; otherwise (the seed's layout put something else there) it goes to that control.
      const slidUnder = await page.evaluate(({ x, y, selector }) => document.elementFromPoint(x, y)?.closest('button')?.matches(selector) ?? false, { ...at, selector });
      if (slidUnder) await page.mouse.click(at.x, at.y);
      else await page.locator(selector).first().click();
      await expect.poll(() => sent.length).toBe(2);
    });
  }
});

test.describe('J2 at 375 touch', () => {
  test.use({ viewport: { width: 375, height: 812 }, ...TOUCH });

  test('a second tap at once does nothing; a tap after 700 ms removes', async ({ page }) => {
    await seed('nested-projects');
    await page.goto(KITCHEN);
    // Slice 85.1 R8 (changed with intent): Remove sits in the Section menu; a second tap where it was
    // still lands on nothing destructive.
    const removeFrom = async (index: number) => {
      const open = page.locator('[data-section-menu-open]').nth(index);
      await open.scrollIntoViewIfNeeded();
      await open.tap();
      return page.locator('[data-section-menu]:popover-open [data-section-menu-item="remove"]');
    };
    const remove = await removeFrom(0);
    const box = (await remove.boundingBox())!;
    const at = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
    const sent: string[] = [];
    page.on('request', (request) => { if (request.method() === 'DELETE' && request.url().includes('/api/sections/')) sent.push(request.url()); });
    await page.touchscreen.tap(at.x, at.y);
    await expect.poll(() => sent.length).toBe(1);
    await page.touchscreen.tap(at.x, at.y);
    await page.waitForTimeout(150);
    expect(sent).toHaveLength(1);
    await expect(page.locator('app-project-canvas[data-removal-settling]')).toHaveCount(0, { timeout: 2000 });
    // The second tap may land on what moved up under it, such as a row's title, which opens its drawer:
    // nothing destructive, which is the rule. Close it before the next removal.
    if (await page.locator('dialog[data-task-drawer][open]').count()) await page.keyboard.press('Escape');
    await expect(page.locator('dialog[data-task-drawer][open]')).toHaveCount(0);
    await (await removeFrom(0)).tap();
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
    // Real use: the Close sits on the drawer's painted plane, not over the page behind it.
    const plane = page.locator('#shell-navigation');
    const planeBox = (await plane.boundingBox())!;
    expect(box.y + box.height).toBeLessThanOrEqual(planeBox.y + planeBox.height + 0.5);
    expect(alpha(await style(plane, 'background-color'))).toBeGreaterThan(0);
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

test('J5 read-only (1440 keyboard): an archived workstream’s tree offers Back to the root too', async ({ page }) => {
  await seed('nested-projects');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/projects/project-legacy');
  await expect(page.locator('h1[data-page-heading]')).toBeVisible();
  await page.locator('[data-nav-up]').focus();
  await page.keyboard.press('Enter');
  const back = page.locator('[data-nav-back]');
  await expect(back).toHaveText('Back to Home renovation');
  await back.focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(/\/projects\/project-legacy$/);
  await expect(page.locator('[data-nav-root-level] a[aria-current="page"]')).toBeFocused();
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
    // Slice 85.1 R17 changes this with intent: an unavailable control shows its reason, on every device.
    await expect(undo.locator('.history-control__label')).toHaveText('Nothing to undo');

    await page.locator('[data-quick-task-title]').first().fill('Order hinge samples');
    await page.locator('[data-quick-task-title]').first().press('Enter');
    await expect(undo).toHaveAttribute('aria-label', /^Undo: /);
    await expect.poll(async () => alpha(await style(undo, 'border-top-color'))).toBeGreaterThan(0);
    expect(Number(await style(undo, 'opacity'))).toBe(1);
    // Slice 85.1 R17: the step shows at both widths.
    await expect(undo.locator('.history-control__label')).toBeVisible();
    await expect(undo.locator('.history-control__label')).toHaveText(/^Undo: /);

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

const taskRow = (page: Page, title: string) => page.locator('[data-task-row]', { has: page.locator(`[data-task-title]:text-is("${title}")`) });
const openDrawer = async (page: Page, title: string) => {
  await taskRow(page, title).locator('[data-task-title]').click();
  await expect(page.locator('[data-task-drawer]')).toBeVisible();
};

test('J8 (1440 keyboard): saving a priority is spoken while pending and after', async ({ page }) => {
  await seed('nested-projects');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(RENOVATION);
  await openDrawer(page, 'Call the salvage yard');
  let release!: () => void;
  const gate = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/api/tasks/*', async (route) => {
    if (route.request().method() === 'PATCH') await gate;
    await route.fallback();
  });
  const priority = page.locator('[data-task-priority]');
  await priority.focus();
  // ArrowDown changes a focused select on Linux and Windows but opens the menu on macOS, so the
  // change is made directly; focus stays on the select either way.
  const next = await priority.evaluate((select: HTMLSelectElement) => select.options[(select.selectedIndex + 1) % select.options.length]!.value);
  await priority.selectOption(next);
  const region = page.locator('[data-task-save-announcement]');
  await expect(region).toHaveText('Saving priority…');
  release();
  await expect(region).toHaveText('Priority saved.');
  await expect(priority).toBeFocused();
  await expect(priority).toHaveAccessibleName('Priority');
});

test('J9 (quick-add by mouse, as Alex): the field keeps the cursor after each Add task', async ({ page, context }) => {
  await seed('nested-projects');
  await api.post('/api/projects/project-alex-private/sections', { type: 'task-list' }, 'user-alex');
  await context.addInitScript((key: string) => localStorage.setItem(key, 'user-alex'), 'cwm.prototype.persona');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/projects/project-alex-private');
  const field = page.locator('[data-quick-task-title]');
  const add = page.locator('[data-quick-create] button[type="submit"]');
  await field.fill('Book ferry');
  await add.click();
  await expect(taskRow(page, 'Book ferry')).toBeVisible();
  await expect(field).toBeFocused();
  await expect(field).toHaveValue('');
  await field.fill('Pack bags');
  await add.click();
  await expect(taskRow(page, 'Pack bags')).toBeVisible();
  await expect(taskRow(page, 'Book ferry')).toBeVisible();
  await expect(page.getByText('Enter a task title.')).toHaveCount(0);
});

test('J10: a connection failure is not invalid input; an empty title is', async ({ page }) => {
  await seed('nested-projects');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(KITCHEN);
  await page.route('**/api/tasks', (route) => route.request().method() === 'POST' ? route.abort() : route.fallback());
  const field = page.locator('[data-quick-task-title]');
  await field.fill('Measure the pantry');
  await field.press('Enter');
  const sentence = page.locator('[data-quick-create-error] [data-failure-sentence]');
  await expect(sentence).toBeVisible();
  await expect(field).toHaveValue('Measure the pantry');
  await expect(field).not.toHaveAttribute('aria-invalid', /.*/);
  const describedBy = await field.getAttribute('aria-describedby');
  expect(describedBy).toBeTruthy();
  expect(await sentence.getAttribute('id')).toBe(describedBy);

  await openDrawer(page, (await page.locator('[data-task-row] [data-task-title]').first().textContent())!.trim());
  await page.route('**/api/tasks/*', (route) => route.request().method() === 'PATCH' ? route.abort() : route.fallback());
  const priority = page.locator('[data-task-priority]');
  await priority.selectOption('low');
  await expect(page.locator('[data-field-status="priority"]')).toHaveClass(/field-status--failed/);
  await expect(priority).not.toHaveAttribute('aria-invalid', /.*/);
  await page.keyboard.press('Escape');

  await page.unroute('**/api/tasks');
  await field.fill('');
  await field.press('Enter');
  await expect(page.locator('[data-quick-create-error]')).toContainText('Enter a task title.');
  await expect(field).toHaveAttribute('aria-invalid', 'true');
});

test('J11 (row retry, busy-week): Try again repeats the failed write and places focus', async ({ page }) => {
  await seed('busy-week');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/projects/project-launch');
  const qa = taskRow(page, 'Run launch QA');
  let failNext = 1;
  const calls: string[] = [];
  await page.route('**/api/tasks/task-launch-qa**', async (route) => {
    const request = route.request();
    if (request.method() !== 'GET') calls.push(`${request.method()} ${new URL(request.url()).pathname}`);
    if (request.method() !== 'GET' && failNext > 0) {
      failNext -= 1;
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'injected' }) });
      return;
    }
    await route.fallback();
  });
  await qa.locator('[data-task-complete]').click();
  await expect(qa.locator('[data-task-error] [data-failure-sentence]')).toHaveText('Couldn’t complete “Run launch QA”.');
  const retry = qa.locator('[data-task-error] button', { hasText: 'Try again' });
  await retry.focus();
  await page.keyboard.press('Enter');
  await expect(qa.locator('[data-task-complete]')).toBeChecked();
  await expect(qa.locator('[data-task-complete]')).toBeFocused();
  expect(calls.filter((call) => call.endsWith('/complete'))).toHaveLength(2);

  failNext = 1;
  await qa.locator('[data-task-complete]').click();
  await expect(qa.locator('[data-task-error] [data-failure-sentence]')).toHaveText('Couldn’t reopen “Run launch QA”.');
  await qa.locator('[data-task-error] button').focus();
  await page.keyboard.press('Enter');
  await expect(qa.locator('[data-task-complete]')).not.toBeChecked();
  await expect(qa.locator('[data-task-complete]')).toBeFocused();

  // A repeat that fails again leaves focus on the new Try again.
  failNext = 2;
  await qa.locator('[data-task-delete]').click();
  await expect(qa.locator('[data-task-error] [data-failure-sentence]')).toHaveText('Couldn’t remove “Run launch QA”.');
  await qa.locator('[data-task-error] button').focus();
  await page.keyboard.press('Enter');
  const archives = () => calls.filter((call) => call.endsWith('/archive')).length;
  await expect.poll(archives).toBe(2);
  await expect(qa.locator('[data-task-error] [data-failure-sentence]')).toHaveText('Couldn’t remove “Run launch QA”.');
  await expect(qa).not.toHaveAttribute('aria-busy', 'true');
  await expect(qa.locator('[data-task-error] button')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(archives).toBe(3);
  await expect(qa).toHaveCount(0);
  await expect.poll(() => page.evaluate(() => document.activeElement?.matches('[data-recovery-focus]') ?? false)).toBe(true);
});

test('J12 (partial list): new rows are saved, and the banner says the rest didn’t load', async ({ page }) => {
  await seed('nested-projects');
  await page.setViewportSize({ width: 1440, height: 900 });
  let failing = true;
  await page.route('**/api/tasks?**', async (route) => {
    if (failing && route.request().method() === 'GET' && route.request().url().includes('section-project-kitchen-tasks')) {
      await route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'injected read failure' }) });
      return;
    }
    await route.fallback();
  });
  await page.goto(KITCHEN);
  const list = frame(page, 'section-project-kitchen-tasks');
  await expect(list.locator('[data-tasks-error]')).toBeVisible();
  await list.locator('[data-quick-task-title]').fill('Quote deadline');
  await list.locator('[data-quick-task-title]').press('Enter');
  await expect(taskRow(page, 'Quote deadline')).toBeVisible();
  await expect(list.locator('[data-tasks-error] [data-failure-sentence]')).toHaveText('Your new tasks are saved. The rest of this list didn’t load.');
  failing = false;
  await list.locator('[data-tasks-error] button', { hasText: 'Try again' }).click();
  await expect(list.locator('[data-tasks-error]')).toHaveCount(0);
  expect(await list.locator('[data-task-row]').count()).toBeGreaterThan(1);
});

test('J16 (cancelled task): finished and completable in its Task List and in Todos', async ({ page }) => {
  await seed('nested-projects');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(RENOVATION);
  const name = 'Complete Compare a cancelled quote';
  const inList = taskRow(page, 'Compare a cancelled quote');
  await expect(inList).toHaveClass(/object-row--finished/);
  await expect(inList.getByRole('checkbox', { name })).toBeVisible();
  await page.goto('/projects/project-renovation/pages/todos');
  const todo = page.locator('[data-todo-id="task-renovation-cancelled"]');
  await expect(todo).toHaveClass(/todos__row--finished/);
  const box = todo.getByRole('checkbox', { name });
  await box.click();
  await expect.poll(async () => (await api.get<{ status: string }>('/api/tasks/task-renovation-cancelled')).status).toBe('done');
});

/** Routes every `method` request whose path matches to a 500 while `when()` holds. */
const failWhile = (page: Page, pattern: RegExp, method: string, when: () => boolean) =>
  page.route((url) => pattern.test(url.pathname), (route) => route.request().method() === method && when()
    ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'internal_error', message: 'injected read failure' } }) })
    : route.fallback());

test('J13 (recovery reaches other regions): Home’s Try again restores the sidebar too', async ({ page }) => {
  await seed('nested-projects');
  await page.setViewportSize({ width: 1440, height: 900 });
  let failing = true;
  await failWhile(page, /^\/api\/dashboard$/, 'GET', () => failing);
  await failWhile(page, /^\/api\/projects$/, 'GET', () => failing);
  await page.goto('/app');
  const home = page.locator('[data-dashboard-error]');
  const sidebar = page.locator('app-sidebar [data-projects-error]');
  await expect(home.locator('[data-failure-sentence]')).toBeVisible();
  await expect(sidebar.locator('[data-failure-sentence]')).toBeVisible();

  failing = false;
  await home.getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.locator('[data-dashboard-tile]').first()).toBeVisible();
  await expect(page.locator('app-sidebar [data-project]').first()).toBeVisible();
  await expect(sidebar).toHaveCount(0);
});

test('J13 (recovery reaches other regions): the header history re-reads when the canvas recovers', async ({ page }) => {
  await seed('nested-projects');
  await page.setViewportSize({ width: 1440, height: 900 });
  let failing = true;
  await failWhile(page, /^\/api\/projects\/project-kitchen\/history$/, 'GET', () => failing);
  await failWhile(page, /^\/api\/projects\/project-kitchen\/sections$/, 'GET', () => failing);
  await page.goto(KITCHEN);
  const undo = page.locator('[data-history-undo]');
  const retryHistory = page.locator('[data-history-retry]');
  await expect(page.locator('[data-canvas-error]')).toBeVisible();
  await expect(undo).toHaveAttribute('aria-label', 'History unavailable');
  await expect(retryHistory).toHaveAccessibleName('Retry history');

  failing = false;
  await page.locator('[data-canvas-error]').getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(page.locator('[data-section-canvas]')).toBeVisible();
  // No write and no press of Retry history: the header re-reads by itself.
  await expect(undo).not.toHaveAttribute('aria-label', 'History unavailable');
  await expect(retryHistory).toHaveCount(0);
});

test('J14 (reflections, 375): the subject is part of the composer, and a reflection about it saves', async ({ page }) => {
  await seed('nested-projects');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/projects/project-renovation/pages/reflections');
  const form = page.locator('[data-reflection-create]');
  const subject = form.getByRole('combobox', { name: 'Subject', exact: true });
  await expect(subject).toBeVisible();
  const submit = form.getByRole('button', { name: 'Add reflection', exact: true });
  const [subjectBox, submitBox] = [(await subject.boundingBox())!, (await submit.boundingBox())!];
  expect(subjectBox.y + subjectBox.height).toBeLessThanOrEqual(submitBox.y);
  await expect(page.getByRole('heading', { name: 'About completed work' })).toHaveCount(0);

  await subject.selectOption({ index: 1 });
  await form.locator('[data-reflection-body]').fill('Worth the wait.');
  await submit.click();
  const entry = page.locator('[data-reflections-entry]', { hasText: 'Worth the wait.' });
  await expect(entry.locator('[data-reflections-subject]')).toBeVisible();
});

/** Cancel sits before the commit, at least `--space-3` apart, in the shared footer. */
const expectFooter = async (dialog: Locator, cancel: Locator, commit: Locator) => {
  const [c, k] = [(await cancel.boundingBox())!, (await commit.boundingBox())!];
  // `--space-3` in pixels, measured where the dialog resolves its tokens.
  const gap = await dialog.evaluate((element) => {
    const probe = element.appendChild(document.createElement('div'));
    probe.style.inlineSize = 'var(--space-3)';
    const width = probe.getBoundingClientRect().width;
    probe.remove();
    return width;
  });
  expect(gap).toBeGreaterThan(0);
  // One row when the two boxes overlap vertically (macOS fonts can set their tops a pixel or two apart).
  if (c.y < k.y + k.height && k.y < c.y + c.height) {
    expect(c.x + c.width).toBeLessThanOrEqual(k.x - gap + 0.5);
  } else {
    // Wrapped at 375: Cancel still comes first in reading order, and the rows do not touch.
    expect(c.y + c.height).toBeLessThanOrEqual(k.y - gap + 0.5);
  }
  expect(await cancel.evaluate((element, other) => !!(element.compareDocumentPosition(other) & Node.DOCUMENT_POSITION_FOLLOWING), await commit.elementHandle())).toBe(true);
};

for (const [label, options] of [['1440', { viewport: { width: 1440, height: 900 } }], ['375 touch', { viewport: { width: 375, height: 812 }, ...TOUCH }]] as const) {
  test.describe(`J15 (dialog footers, ${label})`, () => {
    test.use(options);

    test('Project details, Add workstream, Add a section and the archive confirmation: Cancel, then the commit', async ({ page }) => {
      await seed('nested-projects');
      await page.goto(KITCHEN);
      await expect(page.locator('[data-section-canvas]')).toBeVisible();

      await page.locator('[data-project-more]').click();
      await page.locator('[data-project-edit-details]').click();
      const details = page.locator('[data-project-details-dialog]');
      await expect(details).toBeVisible();
      await expectFooter(details, details.locator('[data-project-details-cancel]'), details.locator('[data-project-details-save]'));
      await details.locator('[data-project-details-cancel]').click();
      await expect(details).toBeHidden();

      await page.locator('[data-project-more]').click();
      await page.locator('[data-project-add-workstream]').click();
      const work = page.getByRole('dialog');
      await expect(work).toBeVisible();
      await expectFooter(work, work.locator('[data-create-work-cancel]'), work.locator('[data-create-work-submit]'));
      await work.locator('[data-create-work-cancel]').click();
      await expect(work).toHaveCount(0);

      const add = page.locator('app-insertion-point button').first();
      await add.focus();
      await page.keyboard.press('Enter');
      const section = page.locator('[data-section-create-dialog]');
      await expect(section).toBeVisible();
      await expectFooter(section, section.locator('[data-create-section-cancel]'), section.locator('[data-create-section-submit]'));
      await section.locator('[data-create-section-cancel]').click();
      await expect(section).toHaveCount(0);

      await page.locator('[data-project-more]').click();
      await page.getByRole('menuitem', { name: /^Archive (project|workstream)…$/ }).click();
      const confirm = page.locator('[data-project-archive-confirm]');
      await expect(confirm).toBeVisible();
      await expect(confirm.locator('[data-project-archive-cancel]')).toBeFocused();
      await expectFooter(confirm, confirm.locator('[data-project-archive-cancel]'), confirm.locator('[data-project-archive-confirm-yes]'));
    });
  });
}

test('J17 (confirmation under a live frame): a changed list says so, and Archive all sends the ids shown', async ({ page }) => {
  await seed('nested-projects');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(KITCHEN);
  await expect(page.locator('[data-section-canvas]')).toBeVisible();
  await page.waitForLoadState('networkidle');
  await page.locator('[data-project-more]').click();
  await page.getByRole('menuitem', { name: /^Archive (project|workstream)…$/ }).click();
  const confirm = page.locator('[data-project-archive-confirm]');
  await expect(confirm.locator('h2')).toHaveText('Archive “Kitchen” and its 1 workstream?');
  await expect(confirm.locator('[data-project-archive-changed]')).toHaveText('');

  const { workspace } = await api.get<{ workspace: { id: string } }>('/api/me');
  const added = await createProject({ workspaceId: workspace.id, kind: 'subproject', parentProjectId: 'project-kitchen', name: 'Lighting' } as Parameters<typeof createProject>[0]);
  await expect(confirm.locator('h2')).toHaveText('Archive “Kitchen” and its 2 workstreams?');
  await expect(confirm.locator('[data-project-archive-changed]')).toHaveText('This list changed while it was open. It now has 2 workstreams.');
  await expect(confirm.locator('[data-project-archive-changed]')).toHaveAttribute('role', 'status');

  await confirm.locator('[data-project-archive-confirm-yes]').click();
  await expect(confirm).toHaveCount(0);
  // The new workstream was on screen, so it went down with the group.
  await expect.poll(async () => (await api.get<{ status: string }>(`/api/projects/${added.id}`)).status).toBe('archived');
});

// Slice 85.2 R16: the pencil and its menu are gone; + Workstream says what it adds, and where.
test('J18 (the tree’s add): "+ Workstream", named Add workstream and described by its root', async ({ page }) => {
  await seed('nested-projects');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(RENOVATION);
  const add = page.locator('app-sidebar [data-nav-add-workstream]');
  await expect(add).toHaveText('Workstream');
  await expect(add).toHaveAccessibleName('Add workstream');
  await expect(add).toHaveAccessibleDescription('in Home renovation');
  await expect(page.locator('app-sidebar [data-edit-project]')).toHaveCount(0);
  await add.click();
  await expect(page.getByRole('dialog', { name: 'Add workstream' })).toBeVisible();
});
