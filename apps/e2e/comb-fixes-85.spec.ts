import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { seed, setClock } from './seed';
import { collectWordBreaks } from './text-breaks';

/**
 * Slice 85.1: the second comb's fixes for the canvas, overlays and layout. Each journey reseeds first.
 * J-numbers follow the plan (`docs/roadmap/active/85.1-comb-fixes-2.md`).
 */

const KITCHEN = '/projects/project-kitchen';
const SEED_NOW = '2026-08-24T16:00:00.000Z';
const TOUCH = { hasTouch: true, isMobile: true } as const;
const nameOf = (page: Page) => page.evaluate(() => {
  const e = document.activeElement as HTMLElement | null;
  return e && e !== document.body ? (e.getAttribute('aria-label') || (e.textContent ?? '').replace(/\s+/g, ' ').trim()) : null;
});
const box = async (locator: Locator) => (await locator.boundingBox())!;

test.use({ viewport: { width: 1440, height: 900 } });
test.beforeEach(async () => { await setClock(SEED_NOW); });

test('J1: Tab reaches every source in the shortcut list, and the placed frame clears the top bar (W3-006, W3-007)', async ({ page }) => {
  await seed('nested-projects');
  await page.goto(KITCHEN);
  await page.locator('[data-section-frame]').first().waitFor();
  await page.getByRole('button', { name: 'Add section', exact: true }).first().focus();
  await page.keyboard.press('Enter');
  const dialog = page.locator('[data-section-create-dialog]');
  await expect(dialog).toBeVisible();
  for (let i = 0; i < 8 && (await nameOf(page)) !== 'Shortcut'; i++) await page.keyboard.press('Tab');
  expect(await nameOf(page)).toBe('Shortcut');
  await page.keyboard.press('Enter');
  await dialog.locator('[data-shortcut-add]').first().waitFor();

  const options = dialog.locator('[data-shortcut-source-option]');
  expect(await options.count(), 'Kitchen lists at least four sources').toBeGreaterThanOrEqual(4);
  const expected: string[] = [];
  for (let i = 0; i < await options.count(); i++) {
    const add = options.nth(i).locator('[data-shortcut-add]');
    if (await add.isEnabled()) expected.push((await add.getAttribute('aria-label'))!);
    expected.push((await options.nth(i).locator('summary').getAttribute('aria-label'))!);
  }
  expected.push('Back', 'Cancel');

  // Forward, from Shortcut: every Add and Preview in order, then Back and Cancel, then round to Section.
  const forward: (string | null)[] = [];
  for (const _ of expected) { await page.keyboard.press('Tab'); forward.push(await nameOf(page)); }
  expect(forward).toEqual(expected);
  await page.keyboard.press('Tab');
  expect(await nameOf(page)).toBe('Section');

  // Shift+Tab from Section wraps to Cancel without activating it, then walks back one stop at a time.
  await page.keyboard.press('Shift+Tab');
  expect(await nameOf(page)).toBe('Cancel');
  await expect(dialog).toBeVisible();
  const back: (string | null)[] = [await nameOf(page)];
  for (let i = 1; i < expected.length; i++) { await page.keyboard.press('Shift+Tab'); back.push(await nameOf(page)); }
  expect(back).toEqual([...expected].reverse());

  // Enter on the fourth source's Add places it, scrolled to its top below the top bar.
  const fourth = dialog.locator('[data-shortcut-add]:not([disabled])').nth(3);
  await fourth.focus();
  await page.keyboard.press('Enter');
  await expect(dialog).toBeHidden();
  const placed = page.locator('[data-shortcut-id]').filter({ has: page.locator(':focus') });
  await expect(placed).toHaveCount(1);
  await page.waitForTimeout(300);
  const scroller = await box(page.locator('main.workspace'));
  const frame = await box(placed);
  const gap = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.blockSize = 'var(--space-4)';
    document.body.append(probe);
    const size = probe.getBoundingClientRect().height;
    probe.remove();
    return size;
  });
  expect(frame.y - scroller.y, 'the frame sits at least --space-4 below the scroller top').toBeGreaterThanOrEqual(gap - 1);
});

const more = (page: Page) => page.getByRole('button', { name: /^More (project|workstream) actions$/ });

/** Opens Pages from More and returns the first frame's top before and after, and the popover. */
async function openPages(page: Page) {
  const firstFrame = page.locator('[data-section-frame]').first();
  await firstFrame.waitFor();
  const before = (await box(firstFrame)).y;
  await more(page).click();
  await page.getByRole('menuitem', { name: /^Pages of / }).click();
  const popover = page.getByRole('dialog', { name: 'Pages' });
  await expect(popover).toBeVisible();
  return { before, after: (await box(firstFrame)).y, popover };
}

/** The centre of the first control matching `name` that is on screen and outside `cover`. */
async function outside(page: Page, name: RegExp | Locator, cover: Locator) {
  const covered = await cover.boundingBox();
  const controls = name instanceof RegExp ? page.locator('main').getByRole('button', { name }) : name;
  for (let i = 0; i < await controls.count(); i++) {
    const b = await controls.nth(i).boundingBox();
    // Its centre on screen: that is where the tap lands.
    if (!b || b.y + b.height / 2 < 0 || b.y + b.height / 2 > page.viewportSize()!.height) continue;
    const c = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
    if (covered && c.x >= covered.x && c.x <= covered.x + covered.width && c.y >= covered.y && c.y <= covered.y + covered.height) continue;
    return { control: controls.nth(i), ...c };
  }
  throw new Error(`no ${name} outside the lift`);
}

for (const [label, viewport, touch] of [['1440 mouse', { width: 1440, height: 900 }, false], ['375 touch', { width: 375, height: 812 }, true]] as const) {
  test.describe(`J2 at ${label}`, () => {
    test.use({ viewport, ...(touch ? TOUCH : {}) });

    test('J2: opening Pages moves nothing, and the tap that closes a popover acts on nothing beneath (W1-014, W2-007)', async ({ page }) => {
      await seed('nested-projects');
      await page.goto(KITCHEN);
      const { before, after, popover } = await openPages(page);
      expect(after).toBe(before);
      await expect(popover.getByRole('button', { name: 'Done', exact: true })).toBeVisible();

      const tap = async (x: number, y: number) => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
      // On touch the frame's tools are its Section menu (R8), a lift opener, which F1 lets through (it is
      // aimed at, not beneath), and the insertion lines on screen sit under Pages, so the target there is a
      // task's checkbox: the closing tap must not complete it.
      const checkbox = page.locator('main [data-task-complete]');
      const checked = await page.locator('main [data-task-complete]:checked').count();
      const target = await outside(page, touch ? checkbox : /^(Add section|Collapse )/, popover);
      const label = touch ? 'checkbox' : await target.control.getAttribute('aria-label') ?? await target.control.textContent();
      await tap(target.x, target.y);
      await expect(popover).toBeHidden();
      await expect(page.locator('[data-section-create-dialog]')).toHaveCount(0);
      await expect(page.locator('main').getByRole('button', { name: /^Expand / })).toHaveCount(0);
      await expect(page.locator('[data-section-menu]:popover-open')).toHaveCount(0);
      if (touch) await expect(page.locator('main [data-task-complete]:checked')).toHaveCount(checked);
      await page.waitForTimeout(750);
      await tap(target.x, target.y);
      if (touch) await expect(page.locator('main [data-task-complete]:checked')).toHaveCount(checked + 1);
      else if (/^Collapse /.test(label ?? '')) await expect(page.locator('main').getByRole('button', { name: /^Expand / })).toHaveCount(1);
      else await expect(page.locator('[data-section-create-dialog]')).toBeVisible();
    });

    test('J2: the tap that closes More acts on nothing beneath it', async ({ page }) => {
      await seed('nested-projects');
      await page.goto(KITCHEN);
      await page.locator('[data-section-frame]').first().waitFor();
      await more(page).click();
      const menu = page.getByRole('menu').first();
      await expect(menu).toBeVisible();
      // On touch Collapse is inside the Section menu (R8), whose opener F1 lets through, so the target
      // there is a task's checkbox: the closing tap must not complete it.
      const checked = await page.locator('main [data-task-complete]:checked').count();
      const target = await outside(page, touch ? page.locator('main [data-task-complete]') : /^Collapse /, menu);
      const tap = async (x: number, y: number) => touch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y);
      await tap(target.x, target.y);
      await expect(menu).toBeHidden();
      await expect(page.locator('main').getByRole('button', { name: /^Expand / })).toHaveCount(0);
      await expect(page.locator('[data-section-menu]:popover-open')).toHaveCount(0);
      if (touch) await expect(page.locator('main [data-task-complete]:checked')).toHaveCount(checked);
      await page.waitForTimeout(750);
      await tap(target.x, target.y);
      if (touch) await expect(page.locator('main [data-task-complete]:checked')).toHaveCount(checked + 1);
      else await expect(page.locator('main').getByRole('button', { name: /^Expand / })).toHaveCount(1);
    });
  });
}

test('J3: the desktop drawer draws no scrim and leaves the page live; the phone sheet keeps it (L5-001)', async ({ page, browser }) => {
  await seed('nested-projects');
  await page.goto(KITCHEN);
  const markdown = page.locator('[data-section-frame]').first();
  await markdown.waitFor();
  await page.mouse.move(2, 2);
  // One pixel 6 px inside the frame's top-left corner (its surface, not its text): a scrim would tint it;
  // the drawer reserves its width, so the frame reflows.
  const sample = async () => { const b = await box(markdown); return (await page.screenshot({ clip: { x: b.x + 6, y: b.y + 6, width: 1, height: 1 } })).toString('base64'); };
  const closed = await sample();
  await page.getByRole('button', { name: 'Choose appliance finishes, open details' }).click();
  const drawer = page.locator('dialog.task-drawer, dialog[data-task-drawer]').first();
  await expect(drawer).toBeVisible();
  const backdrop = await drawer.evaluate(d => { const s = getComputedStyle(d, '::backdrop'); return { display: s.display, opacity: s.opacity, background: s.backgroundColor }; });
  expect(backdrop.display === 'none' || backdrop.opacity === '0' || backdrop.background === 'rgba(0, 0, 0, 0)', JSON.stringify(backdrop)).toBe(true);
  await page.mouse.move(2, 2);
  expect(await sample(), 'the Markdown frame paints as it does with the drawer closed').toBe(closed);
  // As decided (Slice 73): Tab from Close reaches the canvas.
  await drawer.getByRole('button', { name: /^Close/ }).first().focus();
  let left = false;
  for (let i = 0; i < 40 && !left; i++) { await page.keyboard.press('Tab'); left = await page.evaluate(() => !document.activeElement?.closest('dialog')); }
  expect(left, 'Tab leaves the non-modal drawer').toBe(true);

  const phone = await browser.newContext({ viewport: { width: 375, height: 812 }, ...TOUCH });
  const sheet = await phone.newPage();
  await sheet.goto(KITCHEN);
  await sheet.getByRole('button', { name: 'Choose appliance finishes, open details' }).click();
  const modal = sheet.locator('dialog:modal');
  await expect(modal).toBeVisible();
  const scrim = await modal.evaluate(d => { const s = getComputedStyle(d, '::backdrop'); return { display: s.display, opacity: s.opacity }; });
  expect(scrim.display).not.toBe('none');
  expect(Number(scrim.opacity)).toBeGreaterThan(0);
  await phone.close();
});

test.describe('JN at 320 touch', () => {
  test.use({ viewport: { width: 320, height: 640 }, ...TOUCH });

  /** Each item's box, read after scrolling it into view inside its menu. */
  const inView = async (page: Page, menu: Locator) => {
    const viewport = page.viewportSize()!;
    const menuBox = await box(menu);
    expect(menuBox.x).toBeGreaterThanOrEqual(0);
    expect(menuBox.y).toBeGreaterThanOrEqual(0);
    expect(menuBox.x + menuBox.width).toBeLessThanOrEqual(viewport.width);
    expect(menuBox.y + menuBox.height).toBeLessThanOrEqual(viewport.height);
    const all = menu.locator('[role^="menuitem"]');
    for (let i = 0; i < await all.count(); i++) {
      const item = all.nth(i);
      await item.evaluate(e => e.scrollIntoView({ block: 'nearest' }));
      const b = await box(item);
      expect(b.x, await item.textContent() ?? '').toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(viewport.width);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height).toBeLessThanOrEqual(viewport.height);
      expect(await item.evaluate(e => e.scrollWidth <= e.clientWidth)).toBe(true);
    }
  };

  // Slice 85.2 R16: the drawer's pencil menu is gone; its 320 check moves to Choose pages…'s popover.
  test('JN: every item of More and of the drawer\'s Choose pages… popover is on the screen (note-2026-12-06-001)', async ({ page }, info) => {
    await seed('nested-projects');
    await page.goto(KITCHEN);
    await more(page).click();
    const menu = page.locator('[data-project-more-menu]');
    await expect(menu).toBeVisible();
    await inView(page, menu);
    await page.waitForTimeout(500);
    await inView(page, menu);
    await page.screenshot({ path: info.outputPath('more-320.png') });
    await page.keyboard.press('Escape');

    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await page.locator('app-sidebar').getByRole('button', { name: 'Choose pages…', exact: true }).click();
    const pages = page.locator('[data-project-page-manager]');
    await expect(pages).toBeVisible();
    await inView(page, pages);
    await page.waitForTimeout(500);
    await inView(page, pages);
    const viewport = page.viewportSize()!;
    const toggles = pages.locator('[data-page-toggle-kind]');
    expect(await toggles.count()).toBeGreaterThan(0);
    for (let i = 0; i < await toggles.count(); i++) {
      const toggle = toggles.nth(i);
      await toggle.evaluate(e => e.scrollIntoView({ block: 'nearest' }));
      const b = await box(toggle);
      expect(b.x).toBeGreaterThanOrEqual(0);
      expect(b.x + b.width).toBeLessThanOrEqual(viewport.width);
      expect(b.y).toBeGreaterThanOrEqual(0);
      expect(b.y + b.height).toBeLessThanOrEqual(viewport.height);
    }
    await page.screenshot({ path: info.outputPath('pages-320.png') });
  });
});

/** The bar's box, whether it is stuck and painted solid, and each row's checkbox and title box. */
const barState = (page: Page) => page.evaluate(() => {
  const bar = document.querySelector('[data-quick-create]')!;
  const plate = bar.querySelector('.quick-create__plate')!;
  const b = bar.getBoundingClientRect();
  return { top: b.top, bottom: b.bottom, stuck: bar.hasAttribute('data-stuck'), plate: getComputedStyle(plate).backgroundColor };
});
const under = async (page: Page, row: Locator) => {
  const bar = await barState(page);
  const check = await box(row.locator('[data-task-complete]'));
  const title = await box(row.locator('[data-task-title]'));
  return Math.min(check.y, title.y) < bar.bottom - 0.5;
};

test.describe('J4 at 375 touch', () => {
  test.use({ viewport: { width: 375, height: 812 }, ...TOUCH });

  test('J4: a row arrived at or scrolled to lands below the stuck add bar, which is opaque (W2-004)', async ({ page }) => {
    await seed('overdue-chaos');
    await page.clock.install({ time: new Date(SEED_NOW) });
    await page.goto('/app');
    await page.getByRole('link', { name: /Review rejected rows/ }).first().click();
    const arrived = page.locator('[data-task-row]', { hasText: 'Review rejected rows' });
    await expect(arrived).toBeVisible();
    await page.waitForTimeout(400);
    expect(await under(page, arrived)).toBe(false);
    // The first row, scrolled to as an arrival scrolls, sits below the bar, not under it.
    const first = page.locator('[data-task-row]').first();
    await first.evaluate(row => row.scrollIntoView({ block: 'start' }));
    await page.waitForTimeout(300);
    const bar = await barState(page);
    expect(bar.stuck).toBe(true);
    expect(bar.plate).not.toBe('rgba(0, 0, 0, 0)');
    expect(await under(page, first)).toBe(false);
  });
});

test('J4: at 1440 the stuck bar is opaque and marked stuck (L1-021)', async ({ page }) => {
  await seed('agent-heavy');
  await page.goto('/projects/project-work-manager');
  await page.locator('[data-quick-create]').waitFor();
  await page.locator('main.workspace').evaluate(scroller => {
    const b = document.querySelector('[data-quick-create]')!.getBoundingClientRect();
    scroller.scrollTop += b.top - scroller.getBoundingClientRect().top + 24;
  });
  await page.waitForTimeout(300);
  const bar = await barState(page);
  expect(bar.stuck).toBe(true);
  expect(bar.plate).not.toBe('rgba(0, 0, 0, 0)');
});

for (const size of [{ width: 1440, height: 900 }, { width: 1024, height: 768 }]) {
  test.describe(`J5 at ${size.width}`, () => {
    test.use({ viewport: size });

    test('J5: every dashboard row meets the grid\'s right edge (L1-001)', async ({ page }) => {
      await seed('busy-week');
      await page.goto('/app');
      const tiles = page.locator('[data-dashboard-tile]');
      await expect(tiles.first()).toBeVisible();
      const grid = await box(page.locator('.dashboard__grid'));
      const boxes = await tiles.evaluateAll((nodes) => nodes.map((node) => node.getBoundingClientRect()).map(({ top, right }) => ({ top, right })));
      const rows = new Map<number, number>();
      for (const { top, right } of boxes) rows.set(Math.round(top), Math.max(rows.get(Math.round(top)) ?? 0, right));
      expect(rows.size, 'more than one row').toBeGreaterThan(1);
      for (const [top, right] of rows) expect(Math.abs(right - (grid.x + grid.width)), `row at ${top}`).toBeLessThanOrEqual(1);
      // L1-002: the fun fact comes last.
      await expect(tiles.last()).toHaveAttribute('data-widget-type', 'fun_fact');
    });
  });
}

for (const [label, use] of [['1440', { viewport: { width: 1440, height: 900 } }], ['375 touch', { viewport: { width: 375, height: 812 }, ...TOUCH }]] as const) {
  test.describe(`J6 at ${label}`, () => {
    test.use(use);

    test('J6: an empty workspace shows only the start block; the first project brings the widgets (L1-004, L4-013)', async ({ page }) => {
      await seed('empty');
      await page.goto('/app');
      const block = page.locator('app-dashboard-page [data-first-run]');
      await expect(block).toBeVisible();
      await expect(block.getByRole('heading', { name: 'Start your first project' })).toBeVisible();
      await expect(block.getByRole('link', { name: 'or connect an agent' })).toHaveAttribute('href', '/settings/agents');
      await expect(page.locator('[data-dashboard-tile]')).toHaveCount(0);
      // Below the header, the block is all there is.
      const children = await page.locator('section.dashboard').evaluate((section) =>
        [...section.children].filter((child) => !child.matches('.dashboard__header') && (child as HTMLElement).getBoundingClientRect().height > 0).length);
      expect(children).toBe(1);

      await block.locator('[data-first-run-create]').click();
      const name = page.locator('[data-create-project-name]');
      await expect(name).toBeFocused();
      await name.fill('First journey');
      await name.press('Enter');
      // Creating opens the new project; back to Home in the app, with no reload.
      await expect(page.locator('h1')).toHaveText('First journey');
      await page.goBack();
      await expect(page).toHaveURL(/\/app$/);
      await expect(page.locator('[data-dashboard-tile]').first()).toBeVisible();
      await expect(page.locator('app-dashboard-page [data-first-run]')).toHaveCount(0);
    });
  });
}

test('J7: only the overdue row has a coloured edge; high priority is its word (L1-005)', async ({ page }) => {
  await seed('busy-week');
  await page.clock.install({ time: new Date(SEED_NOW) });
  await page.goto('/projects/project-launch');
  const row = (title: string) => page.locator('[data-task-row]', { hasText: title }).first();
  await expect(row('Run launch QA')).toBeVisible();
  const edge = (l: Locator) => l.evaluate(e => getComputedStyle(e).borderInlineStartColor);
  const plain = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.color = 'var(--color-border)';
    document.body.append(probe);
    const c = getComputedStyle(probe).color; probe.remove(); return c;
  });
  const danger = await page.evaluate(() => {
    const probe = document.createElement('div');
    probe.style.color = 'var(--color-danger)';
    document.body.append(probe);
    const c = getComputedStyle(probe).color; probe.remove(); return c;
  });
  expect(await edge(row('Run launch QA'))).toBe(plain);
  await expect(row('Run launch QA')).toContainText('High priority');
  expect(await edge(row('Verify analytics events'))).toBe(danger);
  expect(await row('Verify analytics events').locator('.object-row__overdue').evaluate(e => getComputedStyle(e).color)).toBe(danger);
});

test.describe('J18 at 375 touch', () => {
  test.use({ viewport: { width: 375, height: 812 }, ...TOUCH });

  test('J18: a task title is underlined at rest and still opens details (L3-010)', async ({ page }) => {
    await seed('nested-projects');
    await page.goto(KITCHEN);
    const title = page.getByRole('button', { name: 'Choose appliance finishes, open details' });
    await expect(title).toBeVisible();
    expect(await title.evaluate(e => getComputedStyle(e).textDecorationLine)).toContain('underline');
    await title.tap();
    await expect(page.locator('dialog[data-task-drawer]')).toBeVisible();
  });
});

for (const width of [375, 320] as const) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`JX at ${width} ${colorScheme}`, () => {
      test.use({ viewport: { width, height: width === 320 ? 640 : 812 }, colorScheme, ...TOUCH });

      test('JX: the Design Lab has no serious or critical axe result (L5-002)', async ({ page }) => {
        await seed('nested-projects');
        await page.goto('/prototype/design');
        await page.locator('h1').first().waitFor();
        await page.waitForLoadState('networkidle');
        const results = await new AxeBuilder({ page }).analyze();
        const serious = results.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`);
        expect(serious).toEqual([]);
      });
    });
  }
}

for (const width of [1440, 375] as const) {
  test.describe(`J17 at ${width}`, () => {
    // 2026-12-09 (Slice 85.1 step 7 review): 375 runs on touch, as acceptance item 4 asks.
    test.use(width === 375 ? { viewport: { width, height: 900 }, ...TOUCH } : { viewport: { width, height: 900 } });

    test('J17: Undo shows the step it reverses (L3-001, L3-002)', async ({ page }) => {
      await seed('nested-projects');
      await page.goto(KITCHEN);
      const undo = page.locator('header [data-history-undo]').first();
      await expect(undo.locator('.history-control__label')).toHaveText('Nothing to undo');
      await expect(undo.locator('.history-control__label')).toBeVisible();
      await removeSection(page, 'section-project-kitchen-brief');
      await expect(undo).toHaveAttribute('aria-label', /^Undo: Removed the .+ section$/);
      const label = undo.locator('.history-control__label');
      await expect(label).toBeVisible();
      await expect(label).toHaveText((await undo.getAttribute('aria-label'))!);
      if (width === 1440) {
        // One line: shown whole or cut with an ellipsis, never wrapped.
        expect(await label.evaluate((e) => getComputedStyle(e).whiteSpace)).toBe('nowrap');
        expect(await label.evaluate((e) => getComputedStyle(e).textOverflow)).toBe('ellipsis');
      } else {
        // Slice 85.4 RU (C85-L3-001, changed with intent): on the phone the step is whole, wrapped between words.
        expect(await label.evaluate((e) => getComputedStyle(e).textOverflow)).not.toBe('ellipsis');
        const fit = await label.evaluate((e) => ({ scroll: e.scrollWidth, client: e.clientWidth }));
        expect(fit.scroll).toBeLessThanOrEqual(fit.client);
      }
      const box = (await label.boundingBox())!;
      expect(box.x + box.width).toBeLessThanOrEqual(width);
    });
  });
}

for (const width of [375, 320] as const) {
  test.describe(`J9 at ${width} touch`, () => {
    test.use({ viewport: { width, height: width === 320 ? 640 : 812 }, ...TOUCH });

    test('J9: the phone header leads with the page\'s name, at the same place on every page (L1-007, L6-030)', async ({ page }) => {
      await seed('nested-projects');
      const tops: number[] = [];
      for (const route of [KITCHEN, '/projects/project-renovation/pages/todos', '/projects/project-renovation/pages/reflections']) {
        await page.goto(route);
        const header = page.locator('app-project-header .project-header');
        const h1 = header.locator('[data-page-heading]');
        await expect(h1).toBeVisible();
        const [headerBox, h1Box] = [await box(header), await box(h1)];
        expect(h1Box.y - headerBox.y, `${route}: the h1 is in the header's first 72 px`).toBeLessThanOrEqual(72);
        tops.push(Math.round(h1Box.y));
        // The facts line shows the status; the history row comes after it.
        const summary = header.locator('[data-project-summary]');
        await expect(summary.locator('[data-project-summary-status]')).toBeVisible();
        expect((await box(header.locator('.project-header__history'))).y).toBeGreaterThan((await box(summary)).y);
        await expect(page.locator('[data-history-undo] .history-control__label')).toBeVisible();
        expect(await page.evaluate(collectWordBreaks), `${route}: no word breaks inside itself`).toEqual([]);
      }
      expect(new Set(tops).size, 'the h1 has one y on all three pages').toBe(1);

      await page.goto('/projects/project-legacy');
      const status = page.locator('[data-project-summary-status]');
      await expect(status).toBeVisible();
      await expect(status).toHaveText('Archived');
      await expect(page.locator('[data-project-details-toggle]')).toHaveAttribute('aria-expanded', 'false');

      const product = page.locator('[data-product-name]');
      if (width === 320) {
        await expect(product.locator('.product__short')).toBeVisible();
        await expect(product.locator('.product__full')).toBeHidden();
      } else {
        await expect(product.locator('.product__full')).toBeVisible();
      }
      await expect(page.getByRole('banner')).toContainText('Canvas Work Manager');
    });
  });
}

/** Removes a section by its own control, or through its Section menu on touch (R8). */
const removeSection = async (page: Page, id: string) => {
  const frame = page.locator(`[data-section-id="${id}"]`).first();
  // The Section button that shows: touch's, or a narrow card's (Slice 85.5 round 3c; a wide card on a fine pointer
  // renders it hidden).
  const menu = frame.locator('[data-section-menu-open]:visible');
  if (await menu.count()) {
    await menu.click();
    await page.locator('[data-section-menu]:popover-open [data-section-menu-item="remove"]').click();
  } else {
    await frame.locator('[data-section-remove]').first().click();
  }
};

for (const [label, use] of [['1440', { viewport: { width: 1440, height: 900 } }], ['320 touch', { viewport: { width: 320, height: 640 }, ...TOUCH }]] as const) {
  test.describe(`JC4 at ${label}`, () => {
    test.use(use);

    test('JC4: the toast stays out of the way (L1-026, L3-020, L4-011)', async ({ page }) => {
      await seed('nested-projects');
      await page.goto(KITCHEN);
      await page.locator('[data-section-frame]').first().waitFor();
      await removeSection(page, 'section-project-kitchen-progress');
      const toast = page.locator('[data-toast]:popover-open');
      await expect(toast).toBeVisible();
      await expect(toast.locator('[data-toast-undo]')).toBeVisible();
      const toastBox = await box(toast);
      if (label === '1440') {
        const controls = page.locator('[data-section-id="section-project-kitchen-tasks"] .section-frame__header button, [data-section-id="section-project-kitchen-tasks"] [data-quick-create] :is(input, button)');
        for (const control of await controls.all()) {
          if (!(await control.isVisible())) continue;
          const c = await box(control);
          const overlaps = c.x < toastBox.x + toastBox.width && c.x + c.width > toastBox.x && c.y < toastBox.y + toastBox.height && c.y + c.height > toastBox.y;
          expect(overlaps, await control.evaluate((e) => e.outerHTML.slice(0, 80))).toBe(false);
        }
        // At the track's bottom-end corner.
        const track = await box(page.locator('.project-workspace__main'));
        expect(track.x + track.width - (toastBox.x + toastBox.width)).toBeLessThan(40);
      } else {
        expect(toastBox.height).toBeLessThanOrEqual(72);
        await expect(toast.getByRole('button', { name: 'Dismiss', exact: true })).toBeVisible();
      }
    });
  });
}

test.describe('J4 at 320 touch', () => {
  test.use({ viewport: { width: 320, height: 640 }, ...TOUCH });

  // Step 5 real use: on Kitchen at 320 the bar rendered after the list's read, and the watcher, set up
  // once at the first render, never saw it, so the stuck bar stayed transparent over the rows.
  test('J4: a bar that renders after the read still turns solid when it sticks (W2-004)', async ({ page }) => {
    await seed('nested-projects');
    await page.goto(KITCHEN);
    const bar = page.locator('[data-quick-create]').first();
    await bar.waitFor();
    await page.evaluate(() => {
      const scroller = document.querySelector('main.workspace')!;
      const sentinel = document.querySelector('[data-quick-create-sentinel]')!;
      scroller.scrollBy(0, sentinel.getBoundingClientRect().top - scroller.getBoundingClientRect().top + 40);
    });
    await expect(bar).toHaveAttribute('data-stuck', '');
    expect(await bar.locator('.quick-create__plate').evaluate((e) => getComputedStyle(e).backgroundColor)).not.toBe('rgba(0, 0, 0, 0)');
  });
});

const LAUNCH = '/projects/project-launch';
const order = (page: Page) => page.locator('[data-section-item], [data-shortcut-item]').evaluateAll((items) =>
  items.map((item) => (item as HTMLElement).dataset['sectionId'] ?? (item as HTMLElement).dataset['shortcutId']));
const sectionMenu = async (page: Page, index: number, item: string) => {
  await page.locator('[data-section-item], [data-shortcut-item]').nth(index).locator('[data-section-menu-open]').click();
  const menu = page.locator('[data-section-menu]:popover-open');
  await expect(menu).toBeVisible();
  return menu.locator(`[data-section-menu-item="${item}"]`);
};

test.describe('J8 at 375 touch', () => {
  test.use({ viewport: { width: 375, height: 812 }, ...TOUCH });

  test('J8: one Section button per section; its menu moves, renames and removes (L1-006, W2-011, W2-012)', async ({ page }) => {
    await seed('busy-week');
    await page.goto(LAUNCH);
    const items = page.locator('[data-section-item], [data-shortcut-item]');
    await expect(items.first()).toBeVisible();
    // One Section button per frame, and no tool row.
    expect(await page.locator('[data-section-menu-open]').count()).toBe(await items.count());
    await expect(page.locator('.section-frame__controls, .shortcut-frame__controls')).toHaveCount(0);
    // Slice 85.5 (add section A): each row between sections is the canvas's 44 px gap, its button the 44 px target,
    // holding a 32 px "Add section" pill.
    for (const point of await page.locator('app-insertion-point[data-insertion-point="before"]').all()) {
      expect(Math.round((await box(point)).height)).toBe(44);
      expect((await box(point.locator('button'))).height).toBeGreaterThanOrEqual(44);
      expect(Math.round((await box(point.locator('[data-insertion-chip]'))).height)).toBe(32);
    }
    // The first screen shows the first task row: its checkbox and its title.
    const row = page.locator('[data-task-row]').first();
    for (const part of [row.locator('[data-task-complete]'), row.locator('[data-task-title]')]) {
      const partBox = await box(part);
      expect(partBox.y + partBox.height).toBeLessThanOrEqual(812);
    }

    const before = await order(page);
    await (await sectionMenu(page, 0, 'move-down')).click();
    await expect.poll(() => order(page)).toEqual([before[1], before[0], ...before.slice(2)]);
    await page.locator('header [data-history-undo]').first().click();
    await expect.poll(() => order(page)).toEqual(before);

    await (await sectionMenu(page, 0, 'rename')).click();
    await expect(page.locator('[data-section-name]')).toBeFocused();
    await page.keyboard.press('Escape');

    const count = await items.count();
    const remove = await sectionMenu(page, count - 1, 'remove');
    // Two presses of Remove in one task, before the menu can close (82.2's removal settling).
    await remove.evaluate((e: HTMLElement) => { e.click(); e.click(); });
    await expect(items).toHaveCount(count - 1);
    await page.waitForTimeout(800);
    await expect(items).toHaveCount(count - 1);
  });
});

test.describe('J8 at 1024 touch', () => {
  test.use({ viewport: { width: 1024, height: 768 }, ...TOUCH });

  test('J8: on the grid, one Section button per frame and quiet add pills that overlap nothing', async ({ page }) => {
    await seed('busy-week');
    await page.goto(LAUNCH);
    const items = page.locator('[data-section-item], [data-shortcut-item]');
    await expect(items.first()).toBeVisible();
    expect(await page.locator('[data-section-menu-open]').count()).toBe(await items.count());
    const opens = await page.locator('[data-section-menu-open]').all();
    for (const button of opens) {
      const b = await box(button);
      expect(b.height).toBeGreaterThanOrEqual(44);
      // Nothing else is drawn at the button's centre.
      const hit = await page.evaluate(({ x, y }) => document.elementFromPoint(x, y)?.closest('[data-section-menu-open]') !== null, { x: b.x + b.width / 2, y: b.y + b.height / 2 });
      expect(hit).toBe(true);
    }
    // 2026-12-09 (Slice 85.1 step 7 review): the accent resolved through a probe, so the colours compare.
    const accent = await page.evaluate(() => {
      const probe = document.createElement('div');
      probe.style.color = 'var(--color-accent)';
      document.body.append(probe);
      const c = getComputedStyle(probe).color; probe.remove(); return c;
    });
    const frames = await Promise.all((await items.all()).map((item) => box(item)));
    const overlaps = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
      a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
    // Slice 85.5 (design review round 2, item 9): no grid-gap controls on touch; the pills between sections are the
    // quiet control ink, not the accent, and overlap no frame.
    await expect(page.locator('app-insertion-point[data-insertion-point="gap"]')).toHaveCount(0);
    let pills = 0;
    for (const pill of await page.locator('app-insertion-point [data-insertion-chip]').all()) {
      if (!(await pill.isVisible())) continue;
      pills += 1;
      expect(await pill.evaluate((e) => getComputedStyle(e).color)).not.toBe(accent);
      const b = await box(pill);
      for (const frame of frames) expect(overlaps(b, frame)).toBe(false);
    }
    expect(pills).toBeGreaterThan(0);
  });
});
