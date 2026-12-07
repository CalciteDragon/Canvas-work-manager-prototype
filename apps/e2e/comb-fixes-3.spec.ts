import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { toastDetails, undoFromHeader } from './history-controls';
import { api, seed, setClock, setPageEnabled } from './seed';

/**
 * Slice 82.3: the comb fixes for links, archive and restore wording, names and visual weight. Each
 * journey reseeds first. J-numbers follow the plan (`docs/roadmap/completed/82.3-comb-fixes-links-and-names.md`);
 * J9 is in `mcp.spec.ts`.
 */

const ROOT = 'project-renovation';
const RENOVATION = `/projects/${ROOT}`;
const KITCHEN = '/projects/project-kitchen';
const archivedRow = (page: Page, text: string) => page.locator('[data-archived-item]', { hasText: text });
const notice = (page: Page) => page.locator('[data-page-notice]');
const heading = (page: Page) => page.locator('h1[data-page-heading]');
const banner = (page: Page) => page.locator('app-archived-banner');
const cascadeRoot = () => api.patch(`/api/projects/${ROOT}`, { status: 'archived', archiveWorkstreamIds: ['project-kitchen', 'project-cabinets', 'project-garden'] });
const SEED_NOW = '2026-08-24T16:00:00.000Z';
const TOUCH = { hasTouch: true, isMobile: true } as const;
const style = (locator: Locator, property: string) =>
  locator.evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);
const pencil = (page: Page) => page.locator('app-sidebar').getByRole('button', { name: 'Pages and workstreams', exact: true });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
});

test('J1: Archive origins lead to a live place', async ({ page }) => {
  await seed('nested-projects');
  // A reflection archived on the Reflections page, through the host API.
  await api.post('/api/reflections/reflection-renovation-general/archive', {});
  await page.goto(`${RENOVATION}/pages/archive`);

  // An archived section (the Markdown "Old attic notes") is the item itself, so its origin has no fragment and opens a clean page.
  const notes = page.locator('[data-archived-item][data-archived-id="section-project-renovation-archived-notes"] [data-archived-origin]');
  await expect(notes).toBeVisible();
  for (const href of await notes.locator('a').evaluateAll((links) => links.map((link) => link.getAttribute('href')))) {
    expect(href).not.toContain('#section-');
  }

  // A task in a live section keeps its fragment.
  const permit = archivedRow(page, 'Old permit copy').locator('[data-archived-origin] a').last();
  await expect(permit).toHaveAttribute('href', /#section-/);

  // The Reflections origin says "Reflections" and links its page.
  const reflection = archivedRow(page, 'Sequence matters').locator('[data-archived-origin]');
  await expect(reflection).toContainText('Home renovation › Reflections');
  await expect(reflection).not.toContainText('not rendered yet');
  await expect(reflection.getByRole('link', { name: 'Reflections', exact: true })).toHaveAttribute('href', `${RENOVATION}/pages/reflections`);

  await notes.locator('a').last().click();
  await expect(page).toHaveURL(new RegExp(`${RENOVATION}(/pages/home)?$`));
  await expect(page.locator('[data-section-canvas]')).toBeVisible();
  await expect(page.locator('[data-section-target-missing]')).toHaveCount(0);

  await page.goBack();
  await permit.click();
  await expect(page).toHaveURL(/#section-/);
  const target = decodeURIComponent(new URL(page.url()).hash.slice('#section-'.length));
  await expect(page.locator(`[data-section-id="${target}"]`).first()).toBeInViewport();
  await expect(page.locator('[data-section-target-missing]')).toHaveCount(0);
});

test('J2: a switched-off source says so, and every fallback notices', async ({ page }) => {
  await seed('nested-projects');
  await setPageEnabled(ROOT, 'reflections', false);
  await page.goto(`${RENOVATION}/pages/home`);
  const frame = page.locator('[data-shortcut-frame]').filter({ has: page.locator('[data-shortcut-source]', { hasText: 'Home renovation · Reflections' }) });
  const status = frame.locator('[role="status"]', { hasText: /^The Reflections page is switched off/ });
  await expect(status).toBeVisible();
  await expect(frame.locator('[data-shortcut-open-source]')).toHaveCount(0);
  await expect(frame).not.toContainText('Open the source to change it.');
  await expect(frame.locator('[data-shortcut-content]')).toBeVisible();

  // Switched on through the host API: the live frame brings Open source back.
  await setPageEnabled(ROOT, 'reflections', true);
  await expect(frame.locator('[data-shortcut-open-source]')).toBeVisible();
  await expect(status).toHaveCount(0);

  // An in-app navigation that falls back onto the page already shown still says why, every time.
  await setPageEnabled(ROOT, 'reflections', false);
  await expect(status).toBeVisible();
  const popTo = (path: string) => page.evaluate((url) => { history.pushState(null, '', url); dispatchEvent(new PopStateEvent('popstate', { state: null })); }, path);
  const sentence = 'The Reflections page is switched off for this project. Showing Home renovation instead.';
  await popTo(`${RENOVATION}/pages/reflections`);
  await expect(page).toHaveURL(`${RENOVATION}/pages/home`);
  await expect(notice(page)).toContainText(sentence);
  await notice(page).locator('[data-page-notice-dismiss]').click();
  await expect(notice(page)).toHaveCount(0);
  await popTo(`${RENOVATION}/pages/reflections`);
  await expect(page).toHaveURL(`${RENOVATION}/pages/home`);
  await expect(notice(page)).toContainText(sentence);

  // A typed workstream Archive URL says where Archive is.
  await page.goto('/projects/project-garden/pages/archive');
  await expect(page).toHaveURL('/projects/project-garden');
  await expect(notice(page)).toContainText('Archive is Home renovation’s');
});

test('J3: the root’s first page has one name in page settings and shortcut sources', async ({ page }) => {
  await seed('nested-projects');
  await page.goto(KITCHEN);
  await pencil(page).click();
  await page.getByRole('menuitem', { name: 'Pages of Home renovation…', exact: true }).click();
  const settings = page.locator('[data-project-page-manager]');
  const required = settings.locator('[data-page-toggle-kind="home"]');
  await expect(required.locator('span')).toHaveText('Home renovation');
  await expect(required).toContainText('Required');
  await expect(settings.getByRole('checkbox', { name: 'Home renovation is required', exact: true })).toBeVisible();
  for (const text of await settings.locator('[data-page-toggle-kind] > span').allTextContents()) expect(text.trim()).not.toBe('Home');
  await expect(settings.getByRole('checkbox', { name: 'Show Archive in navigation', exact: true })).toBeVisible();
  await expect(settings.getByText('Archive stays open from More › Open archive.')).toBeVisible();
  await expect(settings.getByRole('checkbox', { name: 'Show Reflections page', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Add a section', exact: true }).first().click();
  await page.getByRole('button', { name: /^(Add shortcut|Shortcut)$/ }).click();
  const picker = page.locator('[data-shortcut-source-group]').first();
  await expect(picker).toBeVisible();
  await expect(page.locator('[data-shortcut-location]', { hasText: /^\s*Home renovation\s*$/ })).toHaveCount(1);
  for (const text of await page.locator('[data-shortcut-location]').allTextContents()) expect(text).not.toContain('· Home');
  for (const name of await page.locator('[data-shortcut-add]').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label') ?? ''))) {
    expect(name).not.toContain('· Home');
  }
});

test('J4: an Undo refusal quotes once, names no ids and says the real repair', async ({ page }) => {
  await seed('nested-projects');
  await page.goto(`${RENOVATION}/pages/archive`);
  await page.locator('[data-archived-item][data-archived-id="project-legacy"] [data-restore-action]').click();
  await expect(page.locator('[data-archived-item][data-archived-id="project-legacy"]')).toHaveCount(0);
  // Legacy shelving came back with the attic (Slice 82.3, R4.2); a workstream added since blocks Undo.
  await api.post('/api/projects', { workspaceId: 'workspace-demo', kind: 'subproject', parentProjectId: 'project-legacy', name: 'Old boxes' });
  await page.goto('/projects/project-legacy');
  await expect(heading(page)).toHaveText('Legacy attic');
  await expect(page.locator('[data-history-undo]')).toHaveAttribute('aria-label', 'Undo: Restored "Legacy attic" and 1 workstream');

  const { response } = await undoFromHeader(page, 'Restored "Legacy attic" and 1 workstream');
  expect(response.ok()).toBe(false);
  const details = await toastDetails(page);
  await expect(details).toContainText('Restored “Legacy attic” and 1 workstream. It can’t be undone: something it changed has changed since.');
  await expect(details.locator('li')).toHaveText(['Old boxes is live inside it, so it can’t go back to archived. Archive or move Old boxes, then try Undo again.']);
  await expect(details).not.toContainText(/\[project-/);
});

test('J5: every restore toast says Restored X as S., Go to it and Undo', async ({ page }) => {
  await seed('nested-projects');
  await api.patch('/api/projects/project-garden', { status: 'archived' });
  await page.goto('/settings/archived-projects');
  const garden = page.locator('[data-archived-project][data-project-id="project-garden"]');
  await expect(garden.locator('select[data-restore-status]')).toHaveValue('active');
  const restore = garden.locator('[data-restore-action]');
  await expect(restore).toBeEnabled();
  await restore.focus();
  await restore.press('Enter');
  const toast = page.locator('[data-toast]:popover-open');
  await expect(toast.locator('.toast__message')).toHaveText('Restored Garden as Active.');
  const go = toast.getByRole('link', { name: 'Go to it', exact: true });
  await expect(go).toBeFocused();
  await expect(go).toHaveAttribute('href', '/projects/project-garden');
  const undo = toast.locator('[data-restore-undo]');
  await expect(undo).toHaveAttribute('aria-label', 'Undo');
  await expect(undo).not.toHaveAttribute('aria-disabled', 'true');
  await undo.click();
  await expect(toast.locator('.toast__message')).toContainText('Undone');
  await expect.poll(async () => (await api.get<{ status: string }>('/api/projects/project-garden')).status).toBe('archived');
  await expect(garden).toBeVisible();

  await api.patch('/api/projects/project-kitchen', { status: 'archived', archiveWorkstreamIds: ['project-cabinets'] });
  await page.goto(`${RENOVATION}/pages/archive`);
  await page.locator('[data-archived-item][data-archived-id="project-kitchen"] [data-restore-action]').click();
  await expect(toast.locator('.toast__message')).toHaveText('Restored Kitchen as Active.');
  await expect(await toastDetails(page)).toContainText('1 workstream came back as it was.');
});

test('J6: one casing per status, and the restore says Restored', async ({ page }) => {
  await seed('nested-projects');
  await cascadeRoot();
  await page.goto('/projects/project-cabinets');
  const ownerRestore = banner(page).locator('[data-restore-action]');
  await expect(ownerRestore).toHaveText('Restore Home renovation');
  await expect(ownerRestore).toHaveAttribute('aria-label', 'Restore Home renovation');
  await page.goto(RENOVATION);
  await expect(banner(page)).toBeVisible();
  await expect(banner(page).locator('[data-restore-action]')).toHaveText('Restore');
  await banner(page).locator('select[data-restore-status]').selectOption('on_hold');
  await banner(page).locator('[data-restore-action]').click();
  await expect(banner(page)).toHaveCount(0);
  // At 1440 the facts are always shown; the Details toggle is a narrow-width control.
  await expect(page.locator('[data-project-status]')).toHaveText('On hold');
  await page.getByRole('button', { name: /^More (project|workstream) actions$/ }).click();
  await expect(page.locator('[data-project-status-option]')).toHaveText(['Planning', 'Active', 'On hold', 'Completed']);
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-history-undo]')).toHaveAttribute('aria-label', 'Undo: Restored "Home renovation" and 3 workstreams');
});

test('J7: an archived root’s Todos shows the hidden count alone, and one archived item is "1 item"', async ({ page }) => {
  await seed('nested-projects');
  const live = await api.get<{ items: unknown[] }>(`/api/projects/${ROOT}/todos`);
  await cascadeRoot();
  await page.goto(`${RENOVATION}/pages/todos`);
  const todos = page.locator('app-todos-page');
  await expect(todos).toContainText(`Restore to view ${live.items.length} hidden todos.`);
  await expect(todos).not.toContainText('Open a row');

  await seed('busy-week');
  await api.delete('/api/sections/section-project-course-tasks');
  await page.goto('/projects/project-course/pages/archive');
  await expect(page.locator('[data-archive-count]')).toHaveText('1 item');
});

test('J8: a late archive refusal says nothing was archived and why', async ({ page }) => {
  await seed('nested-projects');
  await page.route((url) => url.pathname === '/prototype/events', (live) => live.abort());
  await page.goto(KITCHEN);
  await expect(heading(page)).toHaveText('Kitchen');
  await page.waitForLoadState('networkidle');
  await page.getByRole('button', { name: /^More (project|workstream) actions$/ }).click();
  await page.getByRole('menuitem', { name: /^Archive (project|workstream)…$/ }).click();
  await expect(page.locator('[data-project-archive-confirm]')).toBeVisible();
  await api.post('/api/projects', { workspaceId: 'workspace-demo', kind: 'subproject', parentProjectId: 'project-kitchen', name: 'Late drawers' });
  await page.locator('[data-project-archive-confirm-yes]').click();
  await expect(page.locator('[data-project-write-error]')).toContainText(
    'Nothing was archived: the workstreams under “Kitchen” changed since the list was shown. Choose Archive again to see the current list.',
  );
});

test('J10: the current item shows its own workstreams, and Legacy shelving comes back with its attic', async ({ page }) => {
  await seed('nested-projects');
  const tree = page.locator('app-sidebar');
  await page.goto(KITCHEN);
  await expect(heading(page)).toHaveText('Kitchen');
  await expect(tree.getByRole('button', { name: 'Hide Kitchen’s workstreams', exact: true })).toHaveAttribute('aria-expanded', 'true');
  await expect(tree.getByRole('link', { name: 'Cabinets', exact: true })).toBeVisible();

  await api.post('/api/projects', { workspaceId: 'workspace-demo', kind: 'subproject', parentProjectId: 'project-kitchen', name: 'Pantry shelves' });
  await expect(tree.getByRole('link', { name: 'Pantry shelves', exact: true })).toBeVisible();

  await tree.getByRole('button', { name: 'Hide Kitchen’s workstreams', exact: true }).click();
  await expect(tree.getByRole('button', { name: 'Show Kitchen’s workstreams', exact: true })).toHaveAttribute('aria-expanded', 'false');
  await api.post('/api/projects', { workspaceId: 'workspace-demo', kind: 'subproject', parentProjectId: 'project-kitchen', name: 'Spice rack' });
  // The live frame has no visible mark while Kitchen is closed: give it the time Pantry shelves took.
  await page.waitForTimeout(1_500);
  await expect(tree.getByRole('button', { name: 'Show Kitchen’s workstreams', exact: true })).toHaveAttribute('aria-expanded', 'false');
  await expect(tree.getByRole('link', { name: 'Spice rack', exact: true })).toHaveCount(0);
  await tree.getByRole('button', { name: 'Show Kitchen’s workstreams', exact: true }).click();
  await expect(tree.getByRole('link', { name: 'Spice rack', exact: true })).toBeVisible();

  // Open question 1's answer: Legacy shelving is archived with Legacy attic, so Archive lists the
  // attic with its one workstream, and the attic's restore brings Legacy shelving back, live.
  await page.goto(`${RENOVATION}/pages/archive`);
  const attic = page.locator('[data-archived-item][data-archived-id="project-legacy"]');
  await expect(attic).toContainText('Comes back with 1 workstream');
  await expect(page.locator('[data-archived-item][data-archived-id="project-legacy-child"]')).toHaveCount(0);
  await attic.locator('[data-restore-action]').click();
  await expect(attic).toHaveCount(0);
  await page.goto('/projects/project-legacy');
  await expect(heading(page)).toHaveText('Legacy attic');
  const shelving = tree.locator('li[data-nav-work-id="project-legacy"] li[data-nav-work-id="project-legacy-child"] > .tree-row > a');
  await expect(shelving).toHaveAccessibleName('Legacy shelving');
  await expect(shelving).not.toHaveClass(/tree-link--archived/);
  await shelving.click();
  await expect(heading(page)).toHaveText('Legacy shelving');
  await expect(banner(page)).toHaveCount(0);
});

test('J11: Archive and Settings › Archived projects point at each other', async ({ page }) => {
  await seed('nested-projects');
  await page.goto(`${RENOVATION}/pages/archive`);
  const link = page.getByRole('link', { name: 'Settings › Archived projects', exact: true });
  await expect(link).toHaveAttribute('href', '/settings/archived-projects');
  await link.click();
  await expect(page).toHaveURL(/\/settings\/archived-projects$/);
  const intro = page.locator('.archived-projects__header p');
  await expect(intro).toContainText('their project’s Archive');
  await expect(intro).toContainText('More › Open archive');
});

test('J12: a finished row recedes in both colour modes, and the drawer and Timeline stay fixed', async ({ page }) => {
  await seed('busy-week');
  await setClock(SEED_NOW);
  await page.goto('/projects/project-launch');
  const done = page.locator('[data-task-row][data-task-id="task-launch-copy"]');
  await expect(done).toHaveClass(/object-row--finished/);
  // Slice 85.1 R7: priority no longer draws an accent edge; only overdue does.
  await expect(done).not.toHaveClass(/object-row--high-priority/);
  for (const forcedColors of ['none', 'active'] as const) {
    await page.emulateMedia({ forcedColors });
    expect(await style(done, 'border-left-color'), forcedColors).toBe(await style(done, 'border-top-color'));
    expect(await style(done, 'border-left-style'), forcedColors).not.toBe('double');
  }
  await page.emulateMedia({ forcedColors: 'none' });

  await seed('nested-projects');
  await page.goto(KITCHEN);
  await page.locator('[data-task-row][data-task-id="task-kitchen-appliances"] [data-task-title]').click();
  const drawer = page.locator('[data-task-drawer]');
  await expect(drawer).toBeVisible();
  expect(await drawer.evaluate((element) => element.matches(':popover-open'))).toBe(true);
  const box = (await drawer.boundingBox())!;
  expect(box.y).toBeLessThanOrEqual(64);
  // In the top layer at the viewport's edge, not drawn inside the Task List section's box.
  const section = (await page.locator('[data-section-id="section-project-kitchen-tasks"]').first().boundingBox())!;
  const inside = box.x >= section.x && box.y >= section.y && box.x + box.width <= section.x + section.width && box.y + box.height <= section.y + section.height;
  expect(inside).toBe(false);
  await expect(drawer.locator('h2#task-drawer-title')).toHaveText('Choose appliance finishes');
  await page.keyboard.press('Escape');
  for (const theme of ['light', 'dark'] as const) {
    if (await page.locator('html').getAttribute('data-theme') !== theme) await page.locator('[data-theme-toggle]').click();
    await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
    const results = await new AxeBuilder({ page }).include('.timeline').withRules(['color-contrast']).analyze();
    expect(results.violations, theme).toEqual([]);
  }
});

for (const width of [1440, 1024] as const) {
  test(`J13 (${width}): Home's rows start their title on the row's padding edge`, async ({ page }) => {
    await seed('busy-week');
    await setClock(SEED_NOW);
    await page.setViewportSize({ width, height: 900 });
    await page.goto('/');
    for (const widget of ['app-today-widget', 'app-upcoming-widget']) {
      const rows = page.locator(`${widget} .object-row`);
      await expect(rows.first(), widget).toBeVisible();
      for (const row of await rows.all()) {
        const gap = await row.evaluate((element) => {
          const title = element.querySelector('.object-row__title')!;
          const css = getComputedStyle(element);
          return title.getBoundingClientRect().left - element.getBoundingClientRect().left
            - parseFloat(css.borderLeftWidth) - parseFloat(css.paddingLeft);
        });
        expect(Math.abs(gap), widget).toBeLessThan(0.5);
      }
    }
  });
}

test.describe('J14 at 375 touch', () => {
  test.use({ viewport: { width: 375, height: 812 }, ...TOUCH });
  const headerHeight = async (page: Page, url: string) => {
    await page.goto(url);
    await expect(heading(page)).toBeVisible();
    return (await page.locator('header.project-header').boundingBox())!.height;
  };

  test('the phone header gives back the Details row where there is a path', async ({ page }) => {
    // The file's beforeEach sets 1440; this journey is the phone's.
    await page.setViewportSize({ width: 375, height: 812 });
    await seed('nested-projects');
    // The plan asked for 40 px; with Details beside it the three-step path wraps once more, so the
    // header gives back the toggle's row less that wrap (about 24 px). Reported for Gate 2.
    // Slice 81.1 (Gate 2) gives the name its own 27 px row under the actions, so each header is that much
    // taller; Home renovation's name, two lines beside the actions before (54 px), is one line now (+17).
    const NAME_ROW = 27;
    expect(await headerHeight(page, '/projects/project-cabinets')).toBeLessThanOrEqual(202 - 20 + NAME_ROW);
    expect(await headerHeight(page, KITCHEN)).toBeLessThanOrEqual(178 - 20 + NAME_ROW);
    expect(Math.abs(await headerHeight(page, RENOVATION) - 153)).toBeLessThanOrEqual(2);

    await page.goto(KITCHEN);
    const header = page.locator('header.project-header');
    const toggle = header.locator('[data-project-details-toggle]');
    const path = header.locator('nav[aria-label="Breadcrumb"]');
    const toggleBox = (await toggle.boundingBox())!;
    const pathBox = (await path.boundingBox())!;
    expect(toggleBox.y + toggleBox.height).toBeGreaterThan(pathBox.y);
    expect(toggleBox.y).toBeLessThan(pathBox.y + pathBox.height);
    await toggle.click();
    await expect(header.locator('[data-project-status]')).toBeVisible();
    await toggle.click();

    await path.locator('a').last().focus();
    await page.keyboard.press('Tab');
    await expect(toggle).toBeFocused();
    await page.keyboard.press('Tab');
    await expect(page.locator('[data-history-undo]')).toBeFocused();
    await heading(page).focus();
    await page.keyboard.press('Shift+Tab');
    await expect(toggle).toBeFocused();
  });
});

test('J15: Add a section offers Section or Shortcut as a visible choice', async ({ page }) => {
  await seed('nested-projects');
  await page.goto(KITCHEN);
  await page.getByRole('button', { name: 'Add a section', exact: true }).first().click();
  const choice = page.getByRole('group', { name: 'What to add', exact: true });
  const section = choice.getByRole('button', { name: 'Section', exact: true });
  const shortcut = choice.getByRole('button', { name: 'Shortcut', exact: true });
  await expect(section).toHaveAttribute('aria-pressed', 'true');
  await expect(shortcut).toHaveAttribute('aria-pressed', 'false');
  await expect(page.getByText('A shortcut shows a section from elsewhere in Home renovation here, without copying it.')).toBeVisible();
  const dialog = page.locator('[data-section-create-dialog]');
  await expect(dialog.getByRole('button', { name: 'Add shortcut', exact: true })).toHaveCount(0);

  await shortcut.click();
  await expect(shortcut).toBeFocused();
  await expect(shortcut).toHaveAttribute('aria-pressed', 'true');
  await expect(dialog.getByRole('heading', { name: 'Add a shortcut', exact: true })).toBeVisible();
  await expect(page.locator('[data-shortcut-source-group]').first()).toBeVisible();
  await expect(dialog.getByRole('button', { name: 'Add a section', exact: true })).toHaveCount(0);
  // Real use: with a source list taller than the dialog, the list scrolls and the help line keeps its
  // height above it (the picker's row used to go to the help line, which shrank to nothing).
  const helpFits = async () => {
    const help = dialog.locator('[data-create-shortcut-help]');
    const [helpBox, pickerBox] = [await help.boundingBox(), await dialog.locator('app-shortcut-picker').boundingBox()];
    const clipped = await help.evaluate((element) => element.scrollHeight - element.clientHeight);
    return { clipped, overlap: Math.max(0, helpBox!.y + helpBox!.height - pickerBox!.y) };
  };
  await expect.poll(helpFits).toEqual({ clipped: 0, overlap: 0 });
  await page.setViewportSize({ width: 375, height: 812 });
  await expect.poll(helpFits).toEqual({ clipped: 0, overlap: 0 });
  await expect(dialog.locator('[data-create-dialog-close]')).toBeInViewport();
  await page.setViewportSize({ width: 1440, height: 900 });

  await section.click();
  await expect(section).toBeFocused();
  await expect(section).toHaveAttribute('aria-pressed', 'true');
  await expect(page.locator('[data-shortcut-source-group]')).toHaveCount(0);

  await page.keyboard.press('Escape');
  await cascadeRoot();
  await page.goto(KITCHEN);
  await expect(banner(page)).toBeVisible();
  await expect(page.getByRole('button', { name: 'Add a section', exact: true })).toHaveCount(0);
});
