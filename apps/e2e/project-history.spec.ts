/**
 * Slice 41's acceptance: the project header's Undo and Redo, driven by the server summary, on every
 * project page (docs/decisions/2026-09-project-header-history-controls.md).
 */
import type { OperationHistorySummary, ProjectPage, ProjectSection, Task } from '@cwm/contracts';
import { expect, test, type Page } from '@playwright/test';
import { historyControl, historyFeedback, redoFromHeader, toastDetails, stepFromHeader, undoFromHeader } from './history-controls';
import { addPage, treePage, treeWork } from './project-tree';
import { api, connectMcp, seed, setClock, setPageEnabled } from './seed';

const NOW = '2026-09-15T12:00:00.000Z';
const ROOT = 'project-renovation';
const HOME = 'page-project-renovation';

const summaryOf = (projectId: string) => api.get<OperationHistorySummary>(`/api/projects/${projectId}/history`);
const sectionsOf = (projectId: string, pageId: string) => api.get<ProjectSection[]>(`/api/projects/${projectId}/sections?pageId=${pageId}`);

/** Both controls exist, name the empty history, and are unavailable without leaving the tab order. */
const expectEmptyControls = async (page: Page, where: string) => {
  const undo = historyControl(page, 'undo');
  const redo = historyControl(page, 'redo');
  await expect(undo, where).toHaveAttribute('aria-label', 'Nothing to undo');
  await expect(redo, where).toHaveAttribute('aria-label', 'Nothing to redo');
  await expect(undo, where).toHaveAttribute('aria-disabled', 'true');
  await expect(redo, where).toHaveAttribute('aria-disabled', 'true');
};

test.beforeEach(async () => {
  await seed('nested-projects');
  await setClock(NOW);
});

// Seeding does not reset the host clock, and Slice 45 · 3 moves it a day ahead; later specs
// must not inherit a pinned or advanced clock.
test.afterEach(async () => {
  await setClock(null);
});

test('1. both controls render on every project page, are reachable, and fit a phone width', async ({ page }) => {
  for (const url of [
    `/projects/${ROOT}`,
    `/projects/${ROOT}/pages/todos`,
    `/projects/${ROOT}/pages/archive`,
    `/projects/${ROOT}/pages/reflections`,
    '/projects/project-kitchen',
    '/projects/project-legacy',
    '/projects/project-legacy-child',
    // A sub-project has no Todos page: the shell falls back to its work canvas with an explanation.
    '/projects/project-kitchen/pages/todos',
  ]) {
    await page.goto(url);
    if (url.endsWith('/pages/archive')) {
      await expect(page.locator('dialog[open][data-project-archive-dialog]')).toBeVisible();
      await page.locator('[data-archive-close]').click();
    }
    await expectEmptyControls(page, url);
    // 8. No surface but the header offers Undo.
    await expect(page.locator('[data-undo-action]'), url).toHaveCount(0);
  }

  // A root made through the sidebar starts with its own creation Undo.
  await page.goto('/app');
  await expect(page.locator('[data-identity-name]')).toHaveText('Demo User');
  await page.locator('[data-new-project]').click();
  await page.locator('[data-create-project-name]').fill('Fresh root');
  await page.locator('[data-create-project-submit]').click();
  await expect(page.locator('[data-project-name]')).toHaveText('Fresh root');
  await expect(historyControl(page, 'undo'), 'sidebar-created root')
    .toHaveAttribute('aria-label', 'Undo: Created "Fresh root"');
  await expect(historyControl(page, 'undo'), 'sidebar-created root').not.toHaveAttribute('aria-disabled', 'true');
  await expect(historyControl(page, 'redo'), 'sidebar-created root').toHaveAttribute('aria-label', 'Nothing to redo');

  // The action group keeps Undo and Redo adjacent before the layout selector.
  await historyControl(page, 'undo').focus();
  expect(await historyControl(page, 'undo').evaluate((element) => (element as HTMLElement).tabIndex)).toBe(0);
  await page.keyboard.press('Tab');
  await expect(historyControl(page, 'redo')).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Flow layout' })).toBeFocused();

  // Each box meets the hit target (--size-hit-target, 2.75rem), at a desktop and a phone width.
  for (const width of [1280, 375]) {
    await page.setViewportSize({ width, height: 812 });
    await page.goto(`/projects/${ROOT}`);
    await expectEmptyControls(page, `${width} px`);
    for (const direction of ['undo', 'redo'] as const) {
      const box = await historyControl(page, direction).boundingBox();
      expect(box!.width, `${direction} at ${width} px`).toBeGreaterThanOrEqual(44);
      expect(box!.height, `${direction} at ${width} px`).toBeGreaterThanOrEqual(44);
    }
  }
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
});

test('2–3, 8. every family is undone and redone from the header, survives reload, and the acting toast also offers Undo', async ({ page }) => {
  test.setTimeout(240_000);
  await page.goto(`/projects/${ROOT}`);
  await expectEmptyControls(page, 'seeded Home');
  const undoLabel = historyControl(page, 'undo');

  // Tasks: add, rename, complete, archive.
  const list = page.locator(`[data-section-item][data-section-id="section-project-renovation-tasks"]`);
  await list.locator('[data-quick-task-title]').fill('Order grout');
  await list.locator('[data-quick-create] button[type="submit"]').click();
  await expect(undoLabel).toHaveAttribute('aria-label', 'Undo: Created "Order grout"');
  await list.locator('[data-task-row]', { hasText: 'Order grout' }).locator('button[data-task-title]').click();
  // Selection opens the drawer, where the title is committed once.
  await list.locator('[data-task-drawer-title]').fill('Order tile grout');
  await list.locator('[data-task-drawer-title]').press('Enter');
  await expect(undoLabel).toHaveAttribute('aria-label', 'Undo: Updated "Order tile grout"');
  const renamedRow = list.locator('[data-task-row]', { hasText: 'Order tile grout' });
  await renamedRow.locator('[data-task-complete]').click();
  await expect(undoLabel).toHaveAttribute('aria-label', 'Undo: Completed "Order tile grout"');
  await renamedRow.locator('[data-task-delete]').click();
  // Slice 84 R6.1 (Open question 2 (b)): the header says a task's removal as Removed; the stored label stays Archived.
  await expect(undoLabel).toHaveAttribute('aria-label', 'Undo: Removed "Order tile grout"');

  // Section resize is available in Grid only; the layout switch is also undoable.
  await page.getByRole('button', { name: 'Grid layout' }).click();
  await expect(undoLabel).toHaveAttribute('aria-label', 'Undo: Changed the layout of "Home renovation"');
  // Sections: resize, move, and remove a Markdown section with prose.
  const progress = page.locator('[data-section-item][data-section-id="section-project-renovation-progress"]');
  const resize = progress.locator('app-section-resize-handle[data-edge="end"] [data-resize-handle]');
  await resize.focus();
  await resize.press('ArrowLeft');
  await resize.press('Enter');
  await expect(undoLabel).toHaveAttribute('aria-label', 'Undo: Resized the Progress section to 8 columns');
  await progress.locator('[data-section-drag-handle]').press('ArrowUp');
  await expect(undoLabel).toHaveAttribute('aria-label', 'Undo: Moved the Progress section');
  const brief = page.locator('[data-section-item][data-section-id="section-project-renovation-brief"]');
  await brief.locator('[data-section-remove]').click();
  await expect(brief).toHaveCount(0);
  await expect(undoLabel).toHaveAttribute('aria-label', 'Undo: Removed the Markdown section');
  // 8. One acting toast carries the confirmation, Undo and durable Archive recovery.
  await expect(page.locator('[data-toast]:popover-open .toast__message')).toHaveText('Removed the Markdown section.');
  await expect(page.locator('[data-toast]:popover-open [data-open-archive]')).toBeVisible();
  await expect(page.locator('[data-toast]:popover-open [data-toast-undo]')).toBeVisible();
  await page.locator('[data-toast]:popover-open [data-toast-dismiss]').click();

  // A Home shortcut: add through the contextual dialog, collapse, remove.
  await page.locator('app-insertion-point[data-insertion-point="end"] [data-insertion-point-button]').click();
  await page.locator('[data-create-shortcut-mode]').click();
  // The seed already places Kitchen's Task List on Home; Kitchen's Progress view is still free.
  const group = page.locator('[data-shortcut-source-group]').filter({ has: page.locator('[data-shortcut-location]', { hasText: 'Kitchen' }) });
  const option = group.locator('[data-shortcut-source-option]').filter({ hasText: 'Progress' }).first();
  const created = page.waitForResponse((response) => response.request().method() === 'POST' && response.url().endsWith(`/api/projects/${ROOT}/shortcuts`));
  await option.locator('[data-shortcut-add]').click();
  const shortcutId = ((await (await created).json()) as { shortcut: { id: string } }).shortcut.id;
  await expect(page.locator('[data-section-create-dialog]')).toHaveCount(0);
  await expect(undoLabel).toHaveAttribute('aria-label', 'Undo: Added the Progress (Kitchen) shortcut');
  const shortcut = page.locator(`[data-shortcut-item][data-shortcut-id="${shortcutId}"]`);
  await shortcut.locator('[data-shortcut-collapse]').click();
  await expect(undoLabel).toHaveAttribute('aria-label', 'Undo: Collapsed the Progress (Kitchen) shortcut');
  await shortcut.locator('[data-shortcut-remove]').click();
  await expect(undoLabel).toHaveAttribute('aria-label', 'Undo: Removed the Progress (Kitchen) shortcut');
  // A shortcut removal leaves nothing for Archive, so there is no notice at all.
  await expect(page.locator('[data-toast]:popover-open')).toHaveCount(0);

  // The project itself, through the header's More menu.
  await page.locator('[data-project-more]').click();
  await page.locator('[data-project-edit-details]').click();
  await page.locator('[data-project-rename-input]').fill('House renovation');
  await page.locator('[data-project-details-save]').click();
  await expect(page.locator('[data-project-name]')).toHaveText('House renovation');
  await expect(undoLabel).toHaveAttribute('aria-label', 'Undo: Renamed "Home renovation" to "House renovation"');
  await expect(page.locator('[data-undo-action]')).toHaveCount(0);

  const progressSpan = async () => (await sectionsOf(ROOT, HOME)).find(({ id }) => id === 'section-project-renovation-progress')?.columnSpan;
  const progressIndex = async () => (await sectionsOf(ROOT, HOME)).sort((a, b) => a.position - b.position).findIndex(({ id }) => id === 'section-project-renovation-progress');
  const originalIndex = 2;
  /** Where the page itself draws Progress among the canvas's sections. */
  const renderedProgressIndex = () => page.locator('[data-section-canvas] > [data-section-item]')
    .evaluateAll((items) => items.map((item) => item.getAttribute('data-section-id')).indexOf('section-project-renovation-progress'));
  const steps: Array<{ label: string; undone: () => Promise<void>; redone: () => Promise<void> }> = [
    { label: 'Renamed "Home renovation" to "House renovation"',
      undone: () => expect(page.locator('[data-project-name]')).toHaveText('Home renovation'),
      redone: () => expect(page.locator('[data-project-name]')).toHaveText('House renovation') },
    { label: 'Removed the Progress (Kitchen) shortcut',
      undone: () => expect(shortcut).toBeVisible(),
      redone: () => expect(shortcut).toHaveCount(0) },
    { label: 'Collapsed the Progress (Kitchen) shortcut',
      undone: () => expect(shortcut.locator('[data-shortcut-collapse]')).toHaveAttribute('aria-expanded', 'true'),
      redone: () => expect(shortcut.locator('[data-shortcut-collapse]')).toHaveAttribute('aria-expanded', 'false') },
    { label: 'Added the Progress (Kitchen) shortcut',
      undone: () => expect(shortcut).toHaveCount(0),
      redone: () => expect(shortcut).toBeVisible() },
    { label: 'Removed the Markdown section',
      undone: () => expect(brief).toBeVisible(),
      redone: () => expect(brief).toHaveCount(0) },
    { label: 'Moved the Progress section',
      undone: async () => {
        await expect.poll(renderedProgressIndex).toBe(originalIndex);
        expect(await progressIndex()).toBe(originalIndex);
      },
      redone: async () => {
        await expect.poll(renderedProgressIndex).toBe(originalIndex - 1);
        expect(await progressIndex()).toBe(originalIndex - 1);
      } },
    { label: 'Resized the Progress section to 8 columns',
      undone: async () => {
        await expect(progress).toHaveClass(/section-canvas__item--span-12/);
        expect(await progressSpan()).toBe(12);
      },
      redone: async () => {
        await expect(progress).toHaveClass(/section-canvas__item--span-8/);
        expect(await progressSpan()).toBe(8);
      } },
    { label: 'Changed the layout of "Home renovation"',
      undone: () => expect(page.locator('[data-section-canvas]')).toHaveClass(/section-canvas--flow/),
      redone: () => expect(page.locator('[data-section-canvas]')).toHaveClass(/section-canvas--grid/) },
    { label: 'Removed "Order tile grout"',
      undone: () => expect(list.locator('[data-task-row]', { hasText: 'Order tile grout' })).toBeVisible(),
      redone: () => expect(list.locator('[data-task-row]', { hasText: 'Order tile grout' })).toHaveCount(0) },
    { label: 'Completed "Order tile grout"',
      undone: () => expect(list.locator('[data-task-row]', { hasText: 'Order tile grout' }).locator('[data-task-complete]')).not.toBeChecked(),
      redone: () => expect(list.locator('[data-task-row]', { hasText: 'Order tile grout' }).locator('[data-task-complete]')).toBeChecked() },
    { label: 'Updated "Order tile grout"',
      undone: () => expect(list.locator('[data-task-row]', { hasText: 'Order grout' })).toBeVisible(),
      redone: () => expect(list.locator('[data-task-row]', { hasText: 'Order tile grout' })).toBeVisible() },
    { label: 'Created "Order grout"',
      undone: () => expect(list.locator('[data-task-row]', { hasText: 'grout' })).toHaveCount(0),
      redone: () => expect(list.locator('[data-task-row]', { hasText: 'Order grout' })).toBeVisible() },
  ];

  let revision = (await summaryOf(ROOT)).revision;
  for (const [index, step] of steps.entries()) {
    const { body } = await undoFromHeader(page, step.label);
    expect(body.summary.revision, step.label).toBe(revision + 1);
    revision = body.summary.revision;
    await step.undone();

    if (index === 2) {
      // 3. Reload and navigation show the same history, read while the header says it is loading.
      const expected = { undo: await historyControl(page, 'undo').getAttribute('aria-label'), redo: await historyControl(page, 'redo').getAttribute('aria-label') };
      let release!: () => void;
      const held = new Promise<void>((resolve) => { release = resolve; });
      await page.route(`**/api/projects/${ROOT}/history`, async (route) => {
        await held;
        await route.continue().catch(() => undefined);
      });
      await page.reload();
      await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', 'Loading history…');
      release();
      await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', expected.undo!);
      await page.unrouteAll({ behavior: 'ignoreErrors' });
      for (const where of [`/projects/${ROOT}/pages/todos`, `/projects/${ROOT}`]) {
        await page.goto(where);
        await expect(historyControl(page, 'undo'), where).toHaveAttribute('aria-label', expected.undo!);
        await expect(historyControl(page, 'redo'), where).toHaveAttribute('aria-label', expected.redo!);
      }
    }
  }
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', 'Nothing to undo');

  for (const step of [...steps].reverse()) {
    const { body } = await redoFromHeader(page, step.label);
    expect(body.summary.revision, step.label).toBe(revision + 1);
    revision = body.summary.revision;
    await step.redone();
  }
  await expect(historyControl(page, 'redo')).toHaveAttribute('aria-label', 'Nothing to redo');
});

test('promoting a populated page keeps its canvas through Undo, Redo and reload', async ({ page }) => {
  await page.goto(`/projects/${ROOT}`);
  const id = await addPage(page, 'Planning notes');
  const url = page.url();
  const pages = () => api.get<ProjectPage[]>(`/api/projects/${id}/pages`);
  const original = await pages();
  await page.locator('[data-empty-canvas-add]').click();
  await page.locator('[data-create-section-type]').selectOption('task-list');
  await page.locator('[data-create-section-submit]').click();
  const list = page.locator('[data-section-type="task-list"][data-section-frame]');
  await expect(list).toBeVisible();
  const content = await sectionsOf(id, original[0]!.id);
  await expect(page.locator('[data-project-status]')).toHaveCount(0);
  await page.locator('[data-project-more]').click();
  await page.locator('[data-make-workstream]').click();
  const label = 'Made "Planning notes" a work item';
  await expect(page.locator('[data-project-status]')).toBeVisible();
  await expect(treeWork(page, id).locator('a[data-nav-work]')).toBeVisible();
  await undoFromHeader(page, label);
  await expect(treePage(page, id)).toBeVisible();
  await expect(page.locator('[data-project-status]')).toHaveCount(0);
  await expect(list).toBeVisible();
  await redoFromHeader(page, label);
  await page.reload();
  await expect(page).toHaveURL(url);
  await expect(page.locator('[data-project-status]')).toBeVisible();
  await expect(list).toBeVisible();
  expect(await pages()).toEqual(original);
  expect(await sectionsOf(id, original[0]!.id)).toEqual(content);
});

test('4. a write recorded in another project’s history says so, and its link leads to the step', async ({ page }) => {
  await page.goto(`/projects/${ROOT}/pages/todos`);
  await expectEmptyControls(page, 'Todos');
  const row = page.locator('[data-todo-row][data-todo-id="task-kitchen-appliances"]');
  await row.locator('[data-todo-toggle]').click();
  await expect(historyFeedback(page)).toHaveText('Completed “Choose appliance finishes”.');
  await expectEmptyControls(page, 'Todos after a cross-owner write');

  await page.locator('[data-toast]:popover-open [data-toast-open]').click();
  await expect(page).toHaveURL(/\/projects\/project-kitchen$/);
  await undoFromHeader(page, 'Completed "Choose appliance finishes"');
  await expect.poll(async () => (await api.get<Task>('/api/tasks/task-kitchen-appliances')).status).toBe('todo');
});

test('5. archiving from the header stays on the project with its Undo, and an archived ancestor blocks', async ({ page }) => {
  await page.goto('/projects/project-garden');
  await page.locator('[data-project-more]').click();
  await page.locator('[data-project-archive]').click();
  await page.locator('[data-project-archive-confirm-yes]').click();
  await expect(page).toHaveURL(/\/projects\/project-garden$/);
  await expect(page.locator('[data-project-status]')).toHaveText(/archived/i);
  await expect(historyFeedback(page)).toHaveText('Archived Garden.');
  await page.locator('[data-project-more]').click();
  await expect(page.locator('[data-project-archive]')).toHaveCount(0);
  await page.locator('[data-project-more]').click();
  // Enabled even though the summary's project-level blocker names Garden itself.
  expect((await summaryOf('project-garden')).blockedBy?.projectId).toBe('project-garden');
  await undoFromHeader(page, 'Archived "Garden"');
  await expect(page.locator('[data-project-status]')).toHaveText(/completed/i);
  expect(await api.get<{ status: string; completedAt?: string }>('/api/projects/project-garden')).toMatchObject({
    status: 'completed', completedAt: '2026-08-22T17:00:00.000Z',
  });

  // A rename stays allowed on a marked workstream, so it records under the archived Legacy attic — and is blocked by it.
  await api.patch('/api/projects/project-legacy-child', { name: 'Legacy shelving, renamed' });
  await page.goto('/projects/project-legacy-child');
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', 'Undo unavailable while Legacy attic is archived');
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-disabled', 'true');
  await expect(historyControl(page, 'redo')).toHaveAttribute('aria-label', 'Nothing to redo');
});

test('6. controls are pending through a write and its re-read, and a stale tab is refused and reconciles', async ({ page }) => {
  await page.goto(`/projects/${ROOT}`);
  await expectEmptyControls(page, 'Home');
  const progress = page.locator('[data-section-item][data-section-id="section-project-renovation-progress"]');

  // Hold the section write: both controls stay unavailable until the summary read after it lands.
  let release!: () => void;
  const held = new Promise<void>((resolve) => { release = resolve; });
  await page.route('**/api/sections/section-project-renovation-progress', async (route) => {
    if (route.request().method() === 'PATCH') await held;
    await route.continue();
  });
  // …and hold the summary read that follows, so the window after the write's response is visible.
  let releaseRead!: () => void;
  const readHeld = new Promise<void>((resolve) => { releaseRead = resolve; });
  await page.route(`**/api/projects/${ROOT}/history`, async (route) => {
    await readHeld;
    await route.continue().catch(() => undefined);
  });
  const writeAnswered = page.waitForResponse((response) =>
    response.request().method() === 'PATCH' && response.url().endsWith('/api/sections/section-project-renovation-progress'));
  await progress.locator('[data-section-collapse]').click();
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-disabled', 'true');
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', 'Undo: saving a change…'); // Slice 85.1 R17: the pending name begins with its verb.
  await expect(historyControl(page, 'redo')).toHaveAttribute('aria-disabled', 'true');
  release();
  await writeAnswered;
  // The write has answered; its re-read has not. The controls must not offer the pre-write state.
  await expect(progress.locator('[data-section-collapse]')).toHaveAttribute('aria-expanded', 'false');
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', 'Undo: saving a change…'); // Slice 85.1 R17: the pending name begins with its verb.
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-disabled', 'true');
  releaseRead();
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', 'Undo: Collapsed the Progress section');
  await page.unrouteAll({ behavior: 'ignoreErrors' });

  // Two tabs on one history.
  const tabB = await page.context().newPage();
  try {
    await tabB.goto(`/projects/${ROOT}`);
    await expect(historyControl(tabB, 'undo')).toHaveAttribute('aria-label', 'Undo: Collapsed the Progress section');
    let open!: () => void;
    const gate = new Promise<void>((resolve) => { open = resolve; });
    // Holds tab B's summary reads at the pre-Undo revision until released; a read released after
    // the tab moved on may find its route already settled, which is not this journey's concern.
    await tabB.route(`**/api/projects/${ROOT}/history`, async (route) => {
      await gate;
      await route.continue().catch(() => undefined);
    });

    await undoFromHeader(page, 'Collapsed the Progress section');
    const refused = await stepFromHeader(tabB, 'undo', 'Collapsed the Progress section');
    expect(refused.response.status()).toBe(409);
    expect((refused.body as unknown as { details: { reason: string } }).details.reason).toBe('history_revision_stale');
    await expect(historyFeedback(tabB)).toContainText('Someone changed this project since');
    open();
    for (const direction of ['undo', 'redo'] as const) {
      await expect(historyControl(tabB, direction)).toHaveAttribute('aria-label', (await historyControl(page, direction).getAttribute('aria-label'))!);
    }
    await tabB.unrouteAll({ behavior: 'ignoreErrors' });
  } finally {
    await tabB.close();
  }

  // An agent's write lands in the agent's own history: the person's labels do not change.
  const before = { undo: await historyControl(page, 'undo').getAttribute('aria-label'), redo: await historyControl(page, 'redo').getAttribute('aria-label') };
  const client = await connectMcp('prototype-user-a-readwrite', 'cwm-slice-41-agent');
  try {
    const written = await client.callTool({ name: 'update_section', arguments: { sectionId: 'section-project-renovation-brief', config: { markdown: 'An agent’s plan.' } } });
    expect(written.isError).not.toBe(true);
  } finally {
    await client.close();
  }
  await expect(page.locator('[data-section-item][data-section-id="section-project-renovation-brief"] app-markdown-renderer')).toHaveText('An agent’s plan.');
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', before.undo!);
  await expect(historyControl(page, 'redo')).toHaveAttribute('aria-label', before.redo!);
});

test('7. a conflicting later edit refuses with its subject and next step, and expiry empties the history', async ({ page }) => {
  await page.goto(`/projects/${ROOT}`);
  const list = page.locator('[data-section-item][data-section-id="section-project-renovation-tasks"]');
  await list.locator('[data-task-row]', { hasText: 'Call the salvage yard' }).locator('button[data-task-title]').click();
  await list.locator('[data-task-drawer-title]').fill('Call the reclamation yard');
  await list.locator('[data-task-drawer-title]').press('Enter');
  const label = 'Updated "Call the reclamation yard"';
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', `Undo: ${label}`);

  // Another actor renames the same task after them. The plan named a second persona, but every seed
  // gives each persona its own workspace, so the person's agent connection is the other actor here.
  const client = await connectMcp('prototype-user-a-readwrite', 'cwm-slice-41-conflict');
  try {
    const renamed = await client.callTool({ name: 'update_task', arguments: { taskId: 'task-renovation-undated', title: 'Call the yard (agent)' } });
    expect(renamed.isError).not.toBe(true);
  } finally {
    await client.close();
  }
  await expect(list.locator('[data-task-row]', { hasText: 'Call the yard (agent)' })).toBeVisible();

  await undoFromHeader(page, label);
  const details = await toastDetails(page);
  await expect(details.locator('li')).toHaveCount(1);
  await expect(details.locator('li')).toContainText('Call the yard (agent)');
  await expect(details.locator('li')).toContainText('Make the change again by hand.');
  await details.getByRole('button', { name: 'Close' }).click();

  // Twenty-five hours on: the clock change reloads the host, and nothing is offered any more.
  await setClock('2026-09-16T13:00:00.000Z');
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', 'Nothing to undo');
  await expect(historyControl(page, 'redo')).toHaveAttribute('aria-label', 'Nothing to redo');
});

/**
 * Slice 45 — Stage E closure. The journeys above prove the controls and each family; these close
 * the gaps its evidence ledger found: controls with Archive disabled, populated beyond Home, by
 * touch at 375 px in both themes and beside another persona; the exact business fields of the
 * task chain as the Clock moves; and the saved-layout, progress and shortcut-move families plus
 * Archive recovery after history expiry.
 */
const PERSONA_STORAGE_KEY = 'cwm.prototype.persona';
const at = (minutes: number): string => new Date(Date.parse(NOW) + minutes * 60_000).toISOString();
/**
 * The simulated clock keeps running from the instant it is set, so a stamp written after
 * `setClock(at(n))` lies within that minute rather than exactly on it.
 */
const inMinute = (stamp: string | null | undefined, minutes: number): boolean =>
  stamp != null && stamp >= at(minutes) && stamp < at(minutes + 1);

/** The task through HTTP, or `null` once creation Undo removed it. */
const taskOrNull = async (id: string): Promise<Task | null> => {
  try {
    return await api.get<Task>(`/api/tasks/${id}`);
  } catch (error) {
    if (String(error).includes('answered 404')) return null;
    throw error;
  }
};
const businessOf = (task: Task | null) => task === null ? null : {
  id: task.id, createdAt: task.createdAt, title: task.title, status: task.status,
  completedAt: task.completedAt ?? null, archivedAt: task.archivedAt ?? null,
};
const archiveTaskIds = async (): Promise<string[]> =>
  (await api.get<{ items: Array<{ kind: string; task?: { id: string } }> }>(`/api/projects/${ROOT}/archive`)).items
    .filter(({ kind }) => kind === 'task').map(({ task }) => task!.id);

test('Slice 45 · 1. the controls work with Archive disabled, populated off Home, by touch at 375 px in both themes, and beside another persona', async ({ browser }) => {
  test.setTimeout(180_000);
  await setPageEnabled(ROOT, 'archive', false);
  const rootTask = (await api.post<{ task: Task }>('/api/tasks', { projectId: ROOT, title: 'Populated root' })).task;
  await api.post('/api/tasks', { projectId: 'project-kitchen', title: 'Populated kitchen' });
  const colours: string[] = [];

  for (const colorScheme of ['dark', 'light'] as const) {
    const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true, colorScheme });
    const page = await context.newPage();
    await page.addInitScript((theme) => localStorage.setItem('cwm.theme', theme), colorScheme);
    const visit = async (url: string) => {
      await page.goto(url);
      await expect(page.locator('html')).toHaveAttribute('data-theme', colorScheme);
    };

    // A hidden Archive remains visitable; no page, populated or not, loses the controls.
    for (const url of [`/projects/${ROOT}`, `/projects/${ROOT}/pages/todos`, `/projects/${ROOT}/pages/reflections`, `/projects/${ROOT}/pages/archive`]) {
      await visit(url);
      if (url.endsWith('/pages/archive')) {
        await expect(page.locator('dialog[open][data-project-archive-dialog]')).toBeVisible();
        await page.locator('[data-archive-close]').tap();
      }
      await expect(historyControl(page, 'undo'), `${colorScheme} ${url}`).toHaveAttribute('aria-label', 'Undo: Created "Populated root"');
      await expect(historyControl(page, 'undo'), `${colorScheme} ${url}`).not.toHaveAttribute('aria-disabled', 'true');
      await expect(historyControl(page, 'redo'), `${colorScheme} ${url}`).toHaveAttribute('aria-label', 'Nothing to redo');
    }
    await expect(treePage(page, 'archive')).toHaveCount(0);
    await visit(`/projects/${ROOT}`);
    await expect(treePage(page, 'archive')).toHaveCount(0);
    await visit('/projects/project-kitchen');
    await expect(historyControl(page, 'undo'), `${colorScheme} sub-project`).toHaveAttribute('aria-label', 'Undo: Created "Populated kitchen"');

    // Touch: tap Undo, then Redo, on the phone-width Home.
    await visit(`/projects/${ROOT}`);
    for (const direction of ['undo', 'redo'] as const) {
      const box = await historyControl(page, direction).boundingBox();
      expect(box!.width, `${colorScheme} ${direction}`).toBeGreaterThanOrEqual(44);
      expect(box!.height, `${colorScheme} ${direction}`).toBeGreaterThanOrEqual(44);
    }
    // D1: both controls lie inside the header's own box and the viewport. A box can meet the hit
    // size and still be drawn beneath the unshrinking sidebar, which is what Slice 41's check missed.
    const header = (await page.locator('.project-header').boundingBox())!;
    for (const direction of ['undo', 'redo'] as const) {
      const box = (await historyControl(page, direction).boundingBox())!;
      expect(box.x, `${colorScheme} ${direction} left edge`).toBeGreaterThanOrEqual(header.x);
      expect(box.x + box.width, `${colorScheme} ${direction} right edge`).toBeLessThanOrEqual(Math.min(header.x + header.width, 375));
    }
    colours.push(await historyControl(page, 'undo').evaluate((element) => getComputedStyle(element).color));
    const undone = page.waitForResponse((response) => /\/api\/history\/[^/]+\/transition$/.test(response.url()));
    await historyControl(page, 'undo').tap();
    expect((await undone).status()).toBe(200);
    expect(await taskOrNull(rootTask.id)).toBeNull();
    await expect(historyControl(page, 'redo')).toHaveAttribute('aria-label', 'Redo: Created "Populated root"');
    const redone = page.waitForResponse((response) => /\/api\/history\/[^/]+\/transition$/.test(response.url()));
    await historyControl(page, 'redo').tap();
    expect((await redone).status()).toBe(200);
    expect(businessOf(await taskOrNull(rootTask.id))).toEqual(businessOf(rootTask));
    await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', 'Undo: Created "Populated root"');
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await context.close();
  }
  // The controls are drawn from theme tokens, so the two themes paint them differently.
  expect(colours[0]).not.toBe(colours[1]);

  // Another persona in a second browser: Demo's project answers not-found, and Alex's own header
  // runs on Alex's own history. (Histories are keyed by exact actor, so Demo's summary staying equal
  // is corroboration; the isolation itself is proven in the domain and route suites.)
  const before = await summaryOf(ROOT);
  const outsiderContext = await browser.newContext();
  await outsiderContext.addInitScript((key: string) => localStorage.setItem(key, 'user-alex'), PERSONA_STORAGE_KEY);
  const outsider = await outsiderContext.newPage();
  await outsider.goto(`/projects/${ROOT}`);
  await expect(outsider.locator('[data-identity-name]')).toHaveText('Alex');
  await expect(outsider.locator('[data-project-unavailable] h1')).toHaveText('This project isn’t available');
  await outsider.goto('/app');
  await outsider.locator('[data-new-project]').click();
  await outsider.locator('[data-create-project-name]').fill('Alex root');
  await outsider.locator('[data-create-project-submit]').click();
  await expect(historyControl(outsider, 'undo')).toHaveAttribute('aria-label', 'Undo: Created "Alex root"');
  await outsiderContext.close();
  expect(await summaryOf(ROOT)).toEqual(before);
});

test('Slice 45 · 2. add → complete → rename → Delete undo and redo with the same id, createdAt and captured fields, the Clock stamping updatedAt', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto(`/projects/${ROOT}`);
  const list = page.locator('[data-section-item][data-section-id="section-project-renovation-tasks"]');
  const created = page.waitForResponse((response) => response.request().method() === 'POST' && response.url().endsWith('/api/tasks'));
  await list.locator('[data-quick-task-title]').fill('Seal the tub');
  await list.locator('[data-quick-create] button[type="submit"]').click();
  const id = ((await (await created).json()) as { task: Task }).task.id;
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', 'Undo: Created "Seal the tub"');
  const states = [null, businessOf(await taskOrNull(id))];

  await setClock(at(1));
  await list.locator('[data-task-row]', { hasText: 'Seal the tub' }).locator('[data-task-complete]').click();
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', 'Undo: Completed "Seal the tub"');
  states.push(businessOf(await taskOrNull(id)));
  expect(states[2]!.status).toBe('done');
  expect(inMinute(states[2]!.completedAt, 1), 'completedAt comes from the Clock').toBe(true);
  await setClock(at(2));
  await list.locator('[data-task-row]', { hasText: 'Seal the tub' }).locator('button[data-task-title]').click();
  await list.locator('[data-task-drawer-title]').fill('Seal the bathtub');
  await list.locator('[data-task-drawer-title]').press('Enter');
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', 'Undo: Updated "Seal the bathtub"');
  states.push(businessOf(await taskOrNull(id)));
  await setClock(at(3));
  await list.locator('[data-task-row]', { hasText: 'Seal the bathtub' }).locator('[data-task-delete]').click();
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', 'Undo: Removed "Seal the bathtub"');
  states.push(businessOf(await taskOrNull(id)));
  expect(await archiveTaskIds()).toContain(id);

  const labels = ['Created "Seal the tub"', 'Completed "Seal the tub"', 'Updated "Seal the bathtub"', 'Removed "Seal the bathtub"'];
  let minute = 10;
  for (let index = 3; index >= 0; index--) {
    await setClock(at(++minute));
    await undoFromHeader(page, labels[index]!);
    const task = await taskOrNull(id);
    expect(businessOf(task), `Undo ${labels[index]}`).toEqual(states[index]);
    if (task !== null) expect(inMinute(task.updatedAt, minute), `Undo ${labels[index]} stamps the Clock`).toBe(true);
  }
  // Undo Add is not a Delete: the task is in neither the normal views nor Archive.
  expect(await archiveTaskIds()).not.toContain(id);
  await expect(list.locator('[data-task-row]', { hasText: 'Seal the' })).toHaveCount(0);

  for (let index = 0; index <= 3; index++) {
    await setClock(at(++minute));
    await redoFromHeader(page, labels[index]!);
    const task = await taskOrNull(id);
    expect(businessOf(task), `Redo ${labels[index]}`).toEqual(states[index + 1]);
    expect(inMinute(task!.updatedAt, minute), `Redo ${labels[index]} stamps the Clock`).toBe(true);
  }
  expect(await archiveTaskIds()).toContain(id);
});

test('Slice 45 · 3. layout, progress and shortcut moves undo and redo from the header, and Archive recovers content after history expires', async ({ page }) => {
  test.setTimeout(180_000);
  await page.goto(`/projects/${ROOT}`);
  const projectOf = () => api.get<{ projectLayoutMode: string; progressFormula: string }>(`/api/projects/${ROOT}`);
  const initial = await projectOf();

  // Saved layout, through the canvas's layout picker (Slice 85.5), the real project write.
  const target = initial.projectLayoutMode === 'grid' ? 'flow' : 'grid';
  await page.locator('[data-canvas-bar]').getByRole('group', { name: 'Layout' })
    .getByRole('button', { name: target === 'grid' ? 'Grid layout' : 'Flow layout', exact: true }).click();
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', /^Undo: Changed the layout of /);
  expect((await projectOf()).projectLayoutMode).toBe(target);

  // Progress formula, from the Progress section.
  const progress = page.locator('[data-section-item][data-section-id="section-project-renovation-progress"]');
  const formula = initial.progressFormula === 'weighted' ? 'Tasks done' : 'Estimate points';
  await progress.locator('[data-progress-change]').click();
  await progress.getByRole('button', { name: formula }).click();
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', /^Undo: Changed progress for /);
  const changedFormula = (await projectOf()).progressFormula;
  expect(changedFormula).not.toBe(initial.progressFormula);

  // A Home shortcut, moved by keyboard.
  /** Combined section and shortcut order, as the canvas draws it. */
  const order = () => page.locator('[data-section-canvas] [data-section-item], [data-section-canvas] [data-shortcut-item]')
    .evaluateAll((items) => items.map((item) => item.getAttribute('data-section-id') ?? item.getAttribute('data-shortcut-id')));
  const shortcut = page.locator('[data-shortcut-item]').first();
  await expect(shortcut).toBeVisible();
  const beforeMove = await order();
  await shortcut.locator('[data-shortcut-drag-handle]').press('ArrowUp');
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', /^Undo: Moved the .* shortcut$/);
  await expect.poll(order).not.toEqual(beforeMove);
  const afterMove = await order();

  // Undo the three, newest first, then Redo them.
  await undoFromHeader(page, /^Undo: Moved the .* shortcut$/);
  await expect.poll(order).toEqual(beforeMove);
  await undoFromHeader(page, /^Undo: Changed progress for /);
  expect((await projectOf()).progressFormula).toBe(initial.progressFormula);
  await undoFromHeader(page, /^Undo: Changed the layout of /);
  expect((await projectOf()).projectLayoutMode).toBe(initial.projectLayoutMode);
  // Each family's Redo survives a reload and a round trip through another page.
  await page.reload();
  await page.goto(`/projects/${ROOT}/pages/todos`);
  await expect(historyControl(page, 'redo')).toHaveAttribute('aria-label', /^Redo: Changed the layout of /);
  await page.goto(`/projects/${ROOT}`);
  await redoFromHeader(page, /^Redo: Changed the layout of /);
  expect((await projectOf()).projectLayoutMode).toBe(target);
  await redoFromHeader(page, /^Redo: Changed progress for /);
  expect((await projectOf()).progressFormula).toBe(changedFormula);
  await redoFromHeader(page, /^Redo: Moved the .* shortcut$/);
  await expect.poll(order).toEqual(afterMove);

  // Remove retained prose, let its history expire, then recover it through Archive.
  const brief = page.locator('[data-section-item][data-section-id="section-project-renovation-brief"]');
  await brief.locator('[data-section-remove]').click();
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', 'Undo: Removed the Markdown section');
  await setClock(at(25 * 60 + 5));
  await page.reload();
  await expect(historyControl(page, 'undo')).not.toHaveAttribute('aria-label', 'Undo: Removed the Markdown section');
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-disabled', 'true');
  await page.goto(`/projects/${ROOT}/pages/archive`);
  const entry = page.locator('[data-archived-item][data-archived-id="section-project-renovation-brief"]');
  await entry.locator('[data-archived-restore]').click();
  await expect(entry).toHaveCount(0);
  await page.locator('[data-archive-close]').click();
  expect((await sectionsOf(ROOT, HOME)).some(({ id }) => id === 'section-project-renovation-brief')).toBe(true);
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', 'Undo: Restored the Markdown section');
});
