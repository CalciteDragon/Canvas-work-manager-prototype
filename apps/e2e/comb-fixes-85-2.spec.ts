import { expect, test, type Locator, type Page } from '@playwright/test';
import { historyControl } from './history-controls';
import { api, createProject, seed, setClock } from './seed';

/**
 * Slice 85.2: the second comb's routed records for navigation, words and states. Each journey reseeds
 * first. J-numbers follow the plan (`docs/roadmap/active/85.2-comb-fixes-navigation-words-states.md`).
 */

const KITCHEN = '/projects/project-kitchen';
const SEED_NOW = '2026-08-24T16:00:00.000Z';

test.use({ viewport: { width: 1440, height: 900 } });
test.beforeEach(async () => { await setClock(SEED_NOW); });

const progressOf = (page: Page) => page.locator('app-progress-section').first();

test('J15: Progress shows one number at rest; the formula changes behind Change and Undo reverses it (L3-013)', async ({ page }) => {
  await seed('nested-projects');
  await page.goto(KITCHEN);
  const progress = progressOf(page);
  const measure = progress.locator('[data-progress-measure]');
  const change = progress.getByRole('button', { name: 'Change', exact: true });
  await expect(measure).toHaveText('Measured by tasks done · Change');

  // At rest: one figure, no field, no formula buttons.
  await expect(progress.locator('.progress-section__summary strong')).toHaveText(/^\d+%$/);
  await expect(progress.getByRole('spinbutton')).toHaveCount(0);
  await expect(progress.locator('[aria-pressed]')).toHaveCount(0);
  await expect(change).toHaveAttribute('aria-expanded', 'false');

  // Change shows the choice group with the current formula pressed; Escape closes it onto Change.
  await change.click();
  const group = progress.getByRole('group', { name: 'Progress formula' });
  await expect(group.getByRole('button', { name: 'Tasks done', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(group).toHaveCount(0);
  await expect(change).toBeFocused();

  // Switch to Estimate points and back; each writes at once and closes.
  await change.click();
  await group.getByRole('button', { name: 'Estimate points', exact: true }).click();
  await expect(measure).toHaveText('Measured by estimate points · Change');
  await expect(group).toHaveCount(0);
  await expect(change).toBeFocused();
  await change.click();
  await group.getByRole('button', { name: 'Tasks done', exact: true }).click();
  await expect(measure).toHaveText('Measured by tasks done · Change');

  // Undo reverses each.
  await historyControl(page, 'undo').click();
  await expect(measure).toHaveText('Measured by estimate points · Change');
  await historyControl(page, 'undo').click();
  await expect(measure).toHaveText('Measured by tasks done · Change');
});

test('JC1: the section dialog’s help line follows the choice, an F2 group (C1)', async ({ page }) => {
  await seed('nested-projects');
  await page.goto(KITCHEN);
  await page.getByRole('button', { name: 'Add a section', exact: true }).first().click();
  const dialog = page.locator('[data-section-create-dialog]');
  const group = dialog.getByRole('group', { name: 'What to add' });
  await expect(group).toHaveClass(/choice-group/);
  const help = dialog.locator('[data-create-shortcut-help]');
  await expect(help).toHaveText('A section adds new content to this page.');
  await group.getByRole('button', { name: 'Shortcut', exact: true }).click();
  await expect(help).toHaveText('A shortcut shows a section from elsewhere in Home renovation here, without copying it.');
  // The pressed segment is drawn as chosen: the selected fill, unlike its neighbour.
  const fill = (name: string) => group.getByRole('button', { name, exact: true }).evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(await fill('Shortcut')).not.toBe(await fill('Section'));
});

/** Where each sidebar row's text starts, and its marks' right edges, read in the browser. */
const treeGeometry = (page: Page) => page.locator('app-sidebar').first().evaluate((sidebar) => {
  const textX = (link: Element) => {
    const walker = document.createTreeWalker(link, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent ?? '').trim() && !n.parentElement?.closest('[aria-hidden="true"]') ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
    const node = walker.nextNode();
    if (!node) return null;
    const range = document.createRange(); range.selectNodeContents(node);
    return range.getBoundingClientRect().x;
  };
  const rows = [...sidebar.querySelectorAll('[data-nav-root], [data-nav-page], [data-nav-work]')].filter((link) => link.getBoundingClientRect().width > 0);
  return Object.fromEntries(rows.map((link) => {
    const row = link.closest('.tree-row') ?? link;
    const done = link.querySelector('[aria-label="Completed"]');
    const disclosure = row.querySelector('[data-nav-disclosure]');
    const name = (link.querySelector('.name')?.firstChild?.textContent ?? link.textContent ?? '').trim();
    return [name, { x: textX(link), done: done?.getBoundingClientRect().right ?? null, disclosure: disclosure?.getBoundingClientRect().right ?? null }];
  }));
});

for (const device of ['desktop', 'phone'] as const) {
  test(`J11 (${device}): every level of the tree steps right; pages and workstreams share a text column, marks a trailing one (L1-014, L7-001, L1-015)`, async ({ browser }) => {
    await seed('nested-projects');
    const context = await browser.newContext(device === 'phone' ? { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const { workspace } = await api.get<{ workspace: { id: string } }>('/api/me');
    let parent = 'project-cabinets';
    for (const level of [1, 2, 3, 4, 5]) parent = (await createProject({ workspaceId: workspace.id, kind: 'subproject', parentProjectId: parent, name: `Level ${level}` } as never)).id;
    await page.goto(`/projects/${parent}`);
    if (device === 'phone') {
      await page.getByRole('button', { name: 'Menu', exact: true }).tap();
      await page.locator('.side').evaluate((side) => Promise.all(side.getAnimations().map((animation) => animation.finished)));
    }
    await expect(page.locator('app-sidebar').getByRole('link', { name: 'Level 5', exact: true })).toHaveAttribute('aria-current', 'page');
    const rows = await treeGeometry(page);
    const chain = ['Kitchen', 'Cabinets', 'Level 1', 'Level 2', 'Level 3', 'Level 4', 'Level 5'];
    for (let index = 1; index < chain.length; index += 1) {
      expect(rows[chain[index]!]!.x, `${chain[index]} right of ${chain[index - 1]}`).toBeGreaterThan(rows[chain[index - 1]!]!.x! + 1);
    }
    // Sibling pages and workstreams (the root's children) share one text x.
    expect(Math.abs(rows['Todos']!.x! - rows['Kitchen']!.x!)).toBeLessThanOrEqual(1);
    // Garden's done mark and Kitchen's disclosure share the trailing edge.
    expect(Math.abs(rows['Garden']!.done! - rows['Kitchen']!.disclosure!)).toBeLessThanOrEqual(1);
    await context.close();
  });
}

test('J12: from Kitchen, one press on Workspace shows Home and Settings (L7-002)', async ({ page }) => {
  await seed('nested-projects');
  await page.goto(KITCHEN);
  const sidebar = page.locator('app-sidebar');
  const workspace = sidebar.getByRole('button', { name: 'Workspace: Home, projects and Settings', exact: true });
  await expect(workspace).toHaveText('Workspace');
  await workspace.click();
  await expect(sidebar.getByRole('link', { name: 'Home', exact: true })).toBeVisible();
  await expect(sidebar.getByRole('link', { name: 'Settings', exact: true })).toBeVisible();
  await expect(page).toHaveURL(/\/projects\/project-kitchen$/);
});

for (const device of ['desktop', 'phone'] as const) {
  test(`J16 (${device}): + Workstream adds under Kitchen in two clicks; Choose pages… hides and re-enables Reflections in three (L2-008, W1-005)`, async ({ browser }) => {
    await seed('nested-projects');
    const context = await browser.newContext(device === 'phone' ? { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } });
    const page = await context.newPage();
    const sidebar = page.locator('app-sidebar');
    const heading = page.locator('[data-project-name]');
    let clicks = 0;
    const press = async (target: Locator) => { clicks += 1; await (device === 'phone' ? target.tap() : target.click()); };
    // At 375 the tree is in the drawer, behind Menu; opening it is not one of the counted presses.
    const showTree = async () => {
      if (device !== 'phone') return;
      await page.getByRole('button', { name: 'Menu', exact: true }).tap();
      await page.locator('.side').evaluate((side) => Promise.all(side.getAnimations().map((animation) => animation.finished)));
    };

    await page.goto(KITCHEN);
    await expect(heading).toHaveText('Kitchen');
    await showTree();
    // One icon, one action: the tree has no pencil and no menu.
    await expect(sidebar.locator('[data-edit-project], [role="menu"]')).toHaveCount(0);
    const add = sidebar.getByRole('button', { name: 'Add workstream', exact: true });
    await expect(add).toHaveText('Workstream');
    await press(add);
    const dialog = page.getByRole('dialog', { name: 'Add workstream' });
    await expect(dialog.locator('[data-create-work-parent]')).toHaveValue('project-kitchen');
    await dialog.locator('[data-create-work-name]').fill('Pantry');
    await press(dialog.locator('[data-create-work-submit]'));
    await expect(heading).toHaveText('Pantry');
    await expect(sidebar.locator('li[data-nav-work-id="project-kitchen"] li[data-nav-work-id] > .tree-row > a').filter({ hasText: 'Pantry' })).toHaveCount(1);
    expect(clicks, 'Add a workstream under Kitchen').toBe(2);

    clicks = 0;
    await page.goto(KITCHEN);
    await expect(heading).toHaveText('Kitchen');
    await showTree();
    const choose = sidebar.getByRole('button', { name: 'Choose pages…', exact: true });
    // The page list's quiet last row.
    await expect(sidebar.locator('[data-nav-page]').last().locator('xpath=ancestor::ul[1]/li[last()]')).toContainText('Choose pages…');
    const opener = (await choose.boundingBox())!;
    await press(choose);
    const panel = page.locator('[data-project-page-manager]');
    await expect(panel).toBeVisible();
    if (device === 'desktop') {
      // Anchored under its row.
      const box = (await panel.boundingBox())!;
      expect(box.y - (opener.y + opener.height)).toBeGreaterThanOrEqual(0);
      expect(box.y - (opener.y + opener.height)).toBeLessThanOrEqual(16);
    }
    const reflections = panel.locator('[data-page-toggle-kind="reflections"] input');
    await expect(reflections).toBeChecked();
    await press(reflections);
    await expect(reflections).not.toBeChecked();
    await expect(sidebar.locator('[data-nav-page="reflections"]')).toHaveCount(0);
    await press(reflections);
    await expect(reflections).toBeChecked();
    await expect(sidebar.locator('[data-nav-page="reflections"]')).toHaveCount(1);
    expect(clicks, 'Hide and re-enable Reflections').toBe(3);
    await context.close();
  });
}
