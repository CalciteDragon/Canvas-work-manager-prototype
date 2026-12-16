import { expect, test, type Locator, type Page } from '@playwright/test';
import { historyControl, historyFeedback } from './history-controls';
import { api, createProject, seed, setClock } from './seed';

/**
 * Slice 85.2: the second comb's routed records for navigation, words and states. Each journey reseeds
 * first. J-numbers follow the plan (`docs/roadmap/completed/85.2-comb-fixes-navigation-words-states.md`).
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
  await page.getByRole('button', { name: 'Add section', exact: true }).first().click();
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

const widths = { 1440: { width: 1440, height: 900 }, 375: { width: 375, height: 812 }, 320: { width: 320, height: 640 } } as const;
const contextAt = (browser: import('@playwright/test').Browser, width: keyof typeof widths) =>
  browser.newContext(width === 1440 ? { viewport: widths[width] } : { viewport: widths[width], hasTouch: true, isMobile: true });

for (const width of [1440, 375, 320] as const) {
  test(`J10 (${width}): each archived item is one unit, a heading with its restore control before its facts (L1-013, L2-026)`, async ({ browser }) => {
    await seed('nested-projects');
    const context = await contextAt(browser, width);
    const page = await context.newPage();
    await page.goto('/projects/project-renovation/pages/archive');
    const items = page.locator('[data-archived-item]');
    await expect(items.first()).toBeVisible();
    const count = await items.count();
    // One heading per item in the accessibility tree, each naming its article.
    await expect(page.locator('[data-archive-page]').getByRole('heading', { level: 2 })).toHaveCount(count);
    await expect(page.getByRole('article')).toHaveCount(count);
    for (let index = 0; index < count; index += 1) {
      const item = items.nth(index);
      const name = (await item.locator('[data-archived-name]').textContent())!.trim();
      await expect(item).toHaveAccessibleName(name);
      const control = item.locator('[data-archived-restore], app-restore-status-choice').first();
      const [box, controlBox, facts] = [(await item.boundingBox())!, (await control.boundingBox())!, (await item.locator('.archived-region__identity').boundingBox())!];
      if (width === 1440) expect(controlBox.y - box.y, `${name}: Restore in the item's first row`).toBeLessThanOrEqual(48);
      expect(controlBox.y, `${name}: Restore above the facts`).toBeLessThan(facts.y);
      const restore = item.locator('[data-archived-restore]');
      if (await restore.count()) await expect(restore).not.toHaveClass(/button--sm/);
    }
    await context.close();
  });
}

test('J14: Website launch reads one figure on Home and in its header, by estimate points (L2-001, L6-004)', async ({ page }) => {
  await seed('busy-week');
  await page.goto('/app');
  const row = page.locator('[data-widget-project]', { hasText: 'Website launch' }).filter({ hasNot: page.locator('.object-row__context') });
  await expect(row.locator('.object-row__meta')).toHaveText(/^20% · by estimate points · \d+ open · /);

  await row.getByRole('link', { name: /Website launch/ }).click();
  await expect(page.locator('[data-project-progress]').first()).toContainText('20% complete');
});

test('J13: Reflections tells the first page’s section from the Reflections page, and the empty section points there (L7-003, L6-021)', async ({ page }) => {
  await seed('nested-projects');
  await page.goto('/projects/project-renovation');
  const section = page.locator('app-reflections-section').first();
  const empty = section.locator('[data-reflections-empty]');
  await expect(empty).toHaveText('No reflections here yet. 3 more on the Reflections page.');
  await expect(empty.getByRole('link', { name: '3 more on the Reflections page' })).toHaveAttribute('href', '/projects/project-renovation/pages/reflections');

  await section.locator('[data-reflection-body]').fill('Written on the first page.');
  await section.getByRole('button', { name: 'Add reflection', exact: true }).click();
  await expect(section.locator('[data-reflection-entry]')).toHaveCount(1);

  await page.locator('app-sidebar [data-nav-page="reflections"]').click();
  const reflections = page.locator('[data-reflections-page]');
  await expect(reflections.locator('[data-reflections-count]')).toHaveText('4 reflections');
  await expect(reflections.locator('.reflections-page__eyebrow')).toHaveText('Reflections');
  const entry = (text: string) => reflections.locator('[data-reflections-entry]', { hasText: text }).locator('[data-reflections-owner-link]');
  await expect(entry('Written on the first page.')).toHaveText('Home renovation · Reflections');
  await expect(entry('A clear decision')).toHaveText('Reflections page');
  await expect(entry('Written on the first page.')).toHaveAttribute('href', /\/pages\/home#section-/);
  await expect(entry('A clear decision')).toHaveAttribute('href', /\/pages\/reflections#section-/);
  await expect(reflections.getByRole('heading', { name: 'Write a reflection on this page', exact: true })).toBeVisible();
});

for (const width of [1440, 375, 320] as const) {
  test(`JCL (${width}): Todos, Archive and Reflections share one column from the header card’s edge (C85-CL-01, L1-012, L2-019)`, async ({ browser }) => {
    await seed('nested-projects');
    const context = await contextAt(browser, width);
    const page = await context.newPage();
    const columns: { x: number; width: number }[] = [];
    for (const [kind, root] of [['todos', '[data-todos-page]'], ['archive', '[data-archive-page]'], ['reflections', '[data-reflections-page]']] as const) {
      await page.goto(`/projects/project-renovation/pages/${kind}`);
      const block = page.locator(`${root} > :first-child`);
      await expect(block).toBeVisible();
      const header = (await page.locator('header.project-header').boundingBox())!;
      const box = (await block.boundingBox())!;
      expect(Math.abs(box.x - header.x), `${kind}: starts at the header card's edge`).toBeLessThanOrEqual(1);
      columns.push({ x: box.x, width: (await page.locator(root).boundingBox())!.width });
    }
    for (const column of columns) expect(Math.abs(column.width - columns[0]!.width), 'one column width').toBeLessThanOrEqual(1);
    await context.close();
  });
}

test('JCL: AI & Agents’ Connect agent ends at the cards’ end edge', async ({ page }) => {
  await seed('agent-heavy');
  await page.goto('/settings/agents');
  const card = (await page.locator('[data-agent-connection]').first().boundingBox())!;
  const action = (await page.locator('[data-agent-connect]').boundingBox())!;
  expect(Math.abs(action.x + action.width - (card.x + card.width))).toBeLessThanOrEqual(1);
});

const taskRow = (page: Page, title: string) => page.locator('[data-task-row]', { hasText: title });
const openTaskDrawer = async (page: Page, title: string) => {
  await page.getByRole('button', { name: `${title}, open details`, exact: true }).click();
  await expect(page.locator('[data-task-drawer]')).toBeVisible();
};

test('J19: Status is a field: In progress from the drawer shows on the row and Undo reverses it; Done moves Progress (L3-011, L6-006, L1-025)', async ({ page }) => {
  await seed('nested-projects');
  await page.goto(KITCHEN);
  const row = taskRow(page, 'Choose appliance finishes');
  const figure = progressOf(page).locator('.progress-section__summary strong');
  await expect(figure).toHaveText('50%');
  await openTaskDrawer(page, 'Choose appliance finishes');
  const drawer = page.locator('[data-task-drawer]');
  const status = drawer.getByRole('combobox', { name: 'Status', exact: true });
  await expect(status).toHaveValue('todo');
  // Description sits under Status, and its empty state is the field's placeholder.
  await expect(drawer.getByRole('textbox', { name: 'Description', exact: true })).toHaveAttribute('placeholder', 'Add a description');

  await status.selectOption('in_progress');
  await expect(row.locator('.object-row__meta')).toContainText('In progress');
  await expect(drawer.locator('[data-field-status="status"]')).toHaveText('Saved');
  await historyControl(page, 'undo').click();
  await expect(row.locator('.object-row__meta')).not.toContainText('In progress');
  await expect(status).toHaveValue('todo');

  // Done through the select is a completion: the row's checkbox and Progress follow.
  await status.selectOption('done');
  await expect(row.getByRole('checkbox', { name: 'Reopen task Choose appliance finishes' })).toBeChecked();
  await expect(figure).toHaveText('100%');
  await status.selectOption('todo');
  await expect(row.getByRole('checkbox', { name: 'Complete Choose appliance finishes' })).not.toBeChecked();
  await expect(figure).toHaveText('50%');
});

test('J22: a date field reads day first; a typed date saves once on Enter (L6-005)', async ({ page }) => {
  await seed('nested-projects');
  const writes: string[] = [];
  page.on('request', request => { if (request.method() === 'PATCH' && /\/api\/tasks\/[^/]+$/.test(new URL(request.url()).pathname)) writes.push(request.url()); });
  await page.goto(KITCHEN);
  const row = taskRow(page, 'Choose appliance finishes');
  await expect(row).toContainText('Due 18 Sep 2026');
  await openTaskDrawer(page, 'Choose appliance finishes');
  const due = page.getByRole('textbox', { name: 'Due date', exact: true });
  await expect(due).toHaveValue('18 Sep 2026');
  await expect(page.getByRole('button', { name: 'Choose due date', exact: true })).toBeVisible();

  await due.fill('25/9/2026');
  expect(writes).toHaveLength(0);
  await due.press('Enter');
  await expect(row).toContainText('Due 25 Sep 2026');
  await expect(due).toHaveValue('25 Sep 2026');
  await expect(due).toBeFocused();
  await page.keyboard.press('Tab');
  await page.waitForLoadState('networkidle');
  expect(writes).toHaveLength(1);
  await page.keyboard.press('Escape');

  // Project details' date reads the same way.
  await page.getByRole('button', { name: /^More (project|workstream) actions$/ }).click();
  await page.locator('[data-project-edit-details]').click();
  await expect(page.locator('[data-project-target-date-input]')).toHaveValue('4 Sep 2026');
});

const REFUSED_ADD = 'Couldn’t add the Markdown section. The project’s rules don’t allow it, so trying again won’t change it.';

/** Opens Add a section on Kitchen, answers its create as `answer` says, and returns the dialog's alert. */
const refuseAdd = async (page: Page, answer: { status: number; error: string; message: string }) => {
  await page.route('**/api/projects/*/sections', route => route.request().method() === 'POST'
    ? route.fulfill({ status: answer.status, contentType: 'application/json', body: JSON.stringify({ error: answer.error, message: answer.message }) })
    : route.fallback());
  await page.getByRole('button', { name: 'Add section', exact: true }).first().click();
  const dialog = page.locator('[data-section-create-dialog]');
  await dialog.getByRole('button', { name: 'Create', exact: true }).click();
  return dialog.getByRole('alert');
};

test('J21: a refused add says it was refused and why, with no Try again; a conflict still says Try again (L4-003)', async ({ page }) => {
  await seed('nested-projects');
  await page.goto(KITCHEN);

  // L4-003's repro, with a real refusal's code: the sentence says why, and the host's text stays under Details.
  const alert = await refuseAdd(page, { status: 409, error: 'rule_violation', message: 'Audit refusal: this page is not accepting new sections.' });
  await expect(alert).toHaveText(REFUSED_ADD);
  await expect(page.locator('[data-section-create-dialog] details')).toContainText('Audit refusal');
  await page.locator('[data-create-section-cancel]').click();
  await page.unrouteAll();

  // The comb's own fixture, a `conflict` 409: a retry mints a new id, so it is transient (Open question 3 (b)).
  const transient = await refuseAdd(page, { status: 409, error: 'conflict', message: 'Reload and retry.' });
  await expect(transient).toHaveText('Couldn’t add the Markdown section. Try again.');
});

test('J21: under a project archived meanwhile, a refused add names it, from a re-read and not the host’s text (L4-003)', async ({ page }) => {
  await seed('nested-projects');
  // Kept off the live stream, so the archive does not turn the page read-only before Create.
  await page.route((url) => url.pathname === '/prototype/events', (route) => route.abort());
  await page.goto(KITCHEN);
  await page.getByRole('button', { name: 'Add section', exact: true }).first().click();
  const dialog = page.locator('[data-section-create-dialog]');
  // Its workstream first: a project with live workstreams is not archived alone.
  await api.patch('/api/projects/project-cabinets', { status: 'archived' });
  await api.patch('/api/projects/project-kitchen', { status: 'archived' });
  await dialog.getByRole('button', { name: 'Create', exact: true }).click();
  await expect(dialog.getByRole('alert')).toHaveText('Couldn’t add the Markdown section. “Kitchen” is archived, so nothing can be added to it.');
  await expect(dialog.locator('details')).toContainText('archived');
});

for (const via of ['tree', 'reload'] as const) {
  test(`J20 (${via}): a failed Kitchen names itself and keeps its place, with Workspace alone in the action row (L4-001)`, async ({ page }) => {
    await seed('nested-projects');
    const failRead = (route: import('@playwright/test').Route) => route.request().method() === 'GET'
      ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'internal_error', message: 'J20: project read failed' }) })
      : route.fallback();
    if (via === 'tree') {
      await page.goto('/projects/project-renovation');
      const link = page.locator('app-sidebar [data-nav-work-id="project-kitchen"] > .tree-row a');
      await link.waitFor();
      await page.route('**/api/projects/project-kitchen', failRead);
      await link.click();
    } else {
      await page.route('**/api/projects/project-kitchen', failRead);
      await page.goto(KITCHEN);
    }

    await expect(page.locator('main h1')).toHaveText('Couldn’t load Kitchen');
    await expect(page.locator('[data-project-failure-within]')).toHaveText('In Home renovation');
    await expect(page.locator('[data-project-error] [data-failure-sentence]')).toHaveText('Its sections and tasks didn’t load.');
    const sidebar = page.locator('app-sidebar');
    await expect(sidebar.locator('[data-nav-root]')).toContainText('Home renovation');
    await expect(sidebar.locator('[data-nav-work-id="project-kitchen"] > .tree-row a')).toHaveAttribute('aria-current', 'page');
    await expect(sidebar.locator('[data-nav-actions] button')).toHaveText(['Workspace']);
  });
}

test('JC2: a task link’s arrived row says it was opened from the link (W1-016, W2-010)', async ({ page }) => {
  await seed('overdue-chaos');
  await page.goto('/app');
  const link = page.locator('app-dashboard-widget-frame', { has: page.locator('[data-widget-title]:text-is("Today")') })
    .getByRole('link', { name: 'Notify stakeholders', exact: true }).first();
  await link.click();
  await expect(page).toHaveURL(/#section-/);
  const arrived = page.locator('[data-task-arrived]');
  await expect(arrived.locator('[data-task-linked]')).toHaveText('Opened from link');
  await expect(arrived.locator('[data-task-title]')).toHaveAccessibleDescription('Opened from link');
});

test('JC3: agent setup speaks to the person; a revoked card says Revoked once; Modify tasks alone is explained (C3)', async ({ page }) => {
  await seed('agent-heavy');
  await api.patch('/api/agent-connections/agent-cursor', { permissions: ['projects.read', 'tasks.write'] });
  await page.goto('/settings/agents');
  const cursor = page.locator('[data-agent-connection]').filter({ hasText: 'Cursor' }).first();
  await expect(cursor.locator('[data-agent-tasks-without-read]'))
    .toHaveText('Without Read tasks it can add tasks and change one whose id it has, but it can’t list or look up tasks.');
  await expect(cursor.getByRole('checkbox', { name: 'Modify reflections', exact: true })).toHaveCount(1);
  // Slice 88: the Daily digest group has a note of its own, after the overview's.
  await expect(cursor.locator('.permission-groups__note')).toHaveText(['Lets the agent read summaries of every project and task, not just counts.', 'Lets the agent replace the digest on Home.']);

  await cursor.locator('[data-agent-setup-open]').click();
  const dialog = page.getByRole('dialog');
  await expect(dialog.locator('.agent-connect__note')).toHaveText('Stdio clients start the app themselves. Stop the running app first, or use the HTTP settings above.');
  await expect(dialog).not.toContainText(/checkout|stdio call/);
  await dialog.locator('[data-agent-setup-done]').click();

  await cursor.locator('[data-agent-revoke]').click();
  await page.locator('[data-agent-revoke-confirm-yes]').click();
  await expect(cursor.locator('[data-agent-revoked]')).toHaveText('Revoked');
  await expect(cursor).toContainText('It can’t make calls, and none of its permissions apply.');
  expect((await cursor.textContent())!.match(/Revoked/g)).toHaveLength(1);
});

test('JC5: Undo of a removal says the section is back; Redo keeps “Redone:” (W1-011, W4-003)', async ({ page }) => {
  await seed('nested-projects');
  await page.goto(KITCHEN);
  await page.getByRole('button', { name: /^Remove section / }).first().click();
  const toast = page.locator('[data-toast][data-toast-open]');
  const removed = (await toast.locator('.toast__message').textContent())!.trim();
  const name = /^Removed the (.+) section\.$/.exec(removed)![1];
  await toast.getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(toast.locator('.toast__message')).toHaveText(`The ${name} section is back.`);
  // Redo keeps its word; another step's Undo says "Undid:" (navigation-tree, work-navigation, section-edit-undo).
  await historyControl(page, 'redo').click();
  await expect(historyFeedback(page)).toHaveText(`Redone: Removed the ${name} section.`);
});
