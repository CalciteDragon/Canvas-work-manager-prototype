import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { expect, test } from '@playwright/test';
import type { WorkspaceId } from '@cwm/contracts';
import { PROTOTYPE_HOST, createProject, seed, setClock } from './seed';
import { undoFromHeader, redoFromHeader } from './history-controls';

/**
 * Slice 25.5's acceptance, as one real journey: *a deliberately scrambled seed produces the
 * specified order through UI, HTTP and MCP; links open the correct owning canvas/container;
 * totals and canonical row counts are unchanged.*
 *
 * The scenario is created **through the API** on top of `agent-heavy` rather than added to a
 * distributed seed: the integrated showcase seed belongs to Slice 25.8, and a journey that
 * builds its own fixture states what it depends on instead of inheriting it.
 *
 * Permission combinations, rollback and read/write races are covered in the faster suites. What
 * only this test can cover is the real boundary: three clients agreeing on one order, links that
 * land on a real container in a real canvas, and §62's stream moving an open chronology.
 */
const TOKEN = 'prototype-user-a-readwrite';
const PINNED_NOW = '2026-09-15T12:00:00.000Z';

const PERSONA = { 'content-type': 'application/json', 'x-prototype-user': 'user-demo' };

const api = async <T>(method: string, path: string, body?: unknown): Promise<T> => {
  const response = await fetch(`${PROTOTYPE_HOST}${path}`, {
    method,
    headers: PERSONA,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  if (!response.ok) throw new Error(`${method} ${path} answered ${response.status}: ${await response.text()}`);
  return response.status === 204 ? (undefined as T) : ((await response.json()) as T);
};

const addTask = async (body: Record<string, unknown>): Promise<{ id: string }> =>
  (await api<{ task: { id: string } }>('POST', '/api/tasks', body)).task;

interface Row {
  kind: 'task' | 'subproject';
  task?: { id: string; title: string; status: string; dueAt?: string };
  project?: { id: string; name: string; status: string };
  origin: { projectId: string; pageKind: string; sectionId?: string; sectionName?: string };
}

const namesOf = (items: Row[]): string[] =>
  items.map((item) => `${item.kind}:${item.kind === 'task' ? item.task!.title : item.project!.name}`);

/** The chronology this scenario is built to produce, written out once. */
const EXPECTED = [
  'task:Earliest',
  'subproject:Kitchen',
  'task:Nested at end of day',
  'task:Later',
  'subproject:Cabinets',
  'task:Undated',
];

test('root projections lead to descendant history without merging actor or project cursors', async ({ page, browser }) => {
  await seed('nested-projects');
  await setClock(PINNED_NOW);
  const root = 'project-renovation';
  const child = 'project-kitchen';
  await api('PATCH', `/api/projects/${root}/pages/todos`, { enabled: true });
  await api('PATCH', `/api/projects/${root}/pages/archive`, { enabled: true });
  await api('PATCH', `/api/projects/${root}`, { description: 'Root action for history isolation' });
  await addTask({ projectId: child, title: 'History route task', dueAt: '2026-09-18T12:00:00.000Z' });
  const saved = await api<{ section: { id: string } }>('POST', `/api/projects/${child}/sections`, {
    type: 'markdown', title: 'History route notes', config: { markdown: 'Saved for Archive' },
  });
  await api('DELETE', `/api/sections/${saved.section.id}`);
  const rootBefore = await api<{ revision: number; undo: { label: string } }>('GET', `/api/projects/${root}/history`);
  const childBefore = await api<{ historyId: string; revision: number; undo: { actionId: string; label: string } }>('GET', `/api/projects/${child}/history`);
  expect(childBefore.undo.label).toContain('History route notes');

  await page.goto(`/projects/${root}/pages/todos`);
  const task = page.locator('[data-todo-row]', { hasText: 'History route task' });
  await expect(task.locator('[data-todo-history-link]')).toHaveAttribute('href', `/projects/${child}#history-controls`);
  await task.locator('[data-todo-history-link]').click();
  await expect(page).toHaveURL(new RegExp(`/projects/${child}#history-controls$`));
  const group = page.locator('#history-controls');
  await expect(group).toBeInViewport();
  await expect(group).toBeFocused();
  await expect(page.locator('[data-history-undo]')).toHaveAttribute('aria-label', `Undo: ${childBefore.undo.label}`);
  await page.reload();
  await expect(group).toBeFocused();
  await expect(page.locator('[data-history-undo]')).toHaveAttribute('aria-label', `Undo: ${childBefore.undo.label}`);

  await page.goto(`/projects/${root}/pages/archive`);
  await expect(page).toHaveURL(new RegExp(`/projects/${root}/pages/home$`));
  await expect(page.locator('[data-project-archive-dialog][open]')).toBeVisible();
  const archived = page.locator(`[data-project-archive-dialog] [data-archived-item][data-archived-id="${saved.section.id}"]`);
  await expect(archived.locator('[data-archived-history-link]')).toHaveAttribute('href', `/projects/${child}#history-controls`);
  await expect(archived.locator('[data-archived-origin] a').last()).toHaveAttribute('href', `/projects/${child}`);
  // Slice 82.3 R1.1: an archived section is the item itself, so its origin opens the page with no fragment.
  await expect(archived.locator('[data-archived-restore]')).toBeVisible();
  await archived.locator('[data-archived-history-link]').focus();
  await page.keyboard.press('Enter');
  await expect(page).toHaveURL(new RegExp(`/projects/${child}#history-controls$`));
  await expect(page.locator('[data-project-archive-dialog]')).toHaveCount(0);
  await expect(group).toBeFocused();
  await undoFromHeader(page, childBefore.undo.label);
  await redoFromHeader(page, childBefore.undo.label);
  const rootAfter = await api<{ revision: number; undo: { label: string } }>('GET', `/api/projects/${root}/history`);
  expect(rootAfter.revision).toBe(rootBefore.revision);
  expect(rootAfter.undo.label).toBe(rootBefore.undo.label);

  const outsiderContext = await browser.newContext();
  try {
    await outsiderContext.addInitScript(() => localStorage.setItem('cwm.prototype.persona', 'user-alex'));
    const outsider = await outsiderContext.newPage();
    await outsider.goto(`/projects/${child}#history-controls`);
    await expect(outsider.getByRole('heading', { name: 'This project isn’t available' })).toBeVisible();
    await expect(outsider.locator('#history-controls')).toHaveCount(0);
  } finally {
    await outsiderContext.close();
  }

  const agent = new Client({ name: 'cwm-descendant-history-e2e', version: '0.0.0' },
    { versionNegotiation: { mode: { pin: '2026-07-28' } } });
  await agent.connect(new StreamableHTTPClientTransport(new URL(`${PROTOTYPE_HOST}/mcp`),
    { authProvider: { token: async () => TOKEN } }));
  try {
    const own = await agent.callTool({ name: 'get_operation_history', arguments: { projectId: child } });
    expect(own.isError).not.toBe(true);
    const agentSummary = own.structuredContent as {
      historyId: string | null;
      undo: { actionId: string } | null;
      redo: { actionId: string } | null;
    };
    expect(agentSummary).toMatchObject({ historyId: null, undo: null, redo: null });
    expect(agentSummary.historyId).not.toBe(childBefore.historyId);
    expect(agentSummary.undo?.actionId).not.toBe(childBefore.undo.actionId);
    expect(agentSummary.redo?.actionId).not.toBe(childBefore.undo.actionId);
  } finally {
    await agent.close();
  }
});

test('a scrambled tree reads the same through the page, HTTP and MCP — and its links land where the work lives', async ({
  page,
}) => {
  await seed('agent-heavy');
  await setClock(PINNED_NOW);

  // ─── the scenario, deliberately out of chronological order ───────────────────────────────
  const workspaceId = (await api<{ workspace: { id: WorkspaceId } }>('GET', '/api/me')).workspace.id;
  const root = await createProject({
    workspaceId,
    kind: 'root',
    name: 'Todos journey',
  });
  const containerAResult = await api<{ section: { id: string } }>('POST', `/api/projects/${root.id}/sections`, { type: 'task-list' });
  const containerA = containerAResult.section;
  const containerBResult = await api<{ section: { id: string } }>('POST', `/api/projects/${root.id}/sections`, { type: 'task-list' });
  const containerB = containerBResult.section;
  const kitchen = await createProject({
    workspaceId,
    kind: 'subproject',
    parentProjectId: root.id,
    name: 'Kitchen',
    targetDate: '2026-09-18',
  });
  const cabinets = await createProject({
    workspaceId,
    kind: 'subproject',
    parentProjectId: kitchen.id,
    name: 'Cabinets',
    targetDate: '2026-09-25',
  });

  await addTask({ projectId: root.id, sectionId: containerA.id, title: 'Later', dueAt: '2026-09-20T09:00:00.000Z' });
  const undated = await addTask({ projectId: root.id, sectionId: containerB.id, title: 'Undated' });
  await addTask({ projectId: root.id, sectionId: containerA.id, title: 'Earliest', dueAt: '2026-09-16T09:00:00.000Z' });
  // The same instant as Kitchen's date-only due date, so the kind tie-break is exercised.
  await addTask({ projectId: kitchen.id, title: 'Nested at end of day', dueAt: '2026-09-18T23:59:59.999Z' });
  const kitchenSection = (await api<{ id: string }[]>('GET', `/api/projects/${kitchen.id}/sections`))[0]!;

  // Collapsed on purpose: a link has to be able to open the container it points at.
  await api('PATCH', `/api/sections/${containerA.id}`, { collapsed: true });
  await api('PATCH', `/api/projects/${root.id}/pages/todos`, { enabled: true });

  const taskCountBefore = (await api<unknown[]>('GET', `/api/tasks?projectId=${root.id}`)).length;
  const sectionCountBefore = (await api<unknown[]>('GET', `/api/projects/${root.id}/sections`)).length;
  // Home plus the Todos page the first enable created — and nothing may add to it after that.
  const pagesBefore = (await api<{ kind: string }[]>('GET', `/api/projects/${root.id}/pages`)).map(({ kind }) => kind);
  expect(pagesBefore).toEqual(['home', 'todos']);

  // ─── HTTP ────────────────────────────────────────────────────────────────────────────────
  const overHttp = await api<{ projectId: string; items: Row[] }>('GET', `/api/projects/${root.id}/todos`);
  expect(namesOf(overHttp.items)).toEqual(EXPECTED);

  // ─── MCP ─────────────────────────────────────────────────────────────────────────────────
  const client = new Client({ name: 'cwm-e2e-todos', version: '0.0.0' }, { versionNegotiation: { mode: { pin: '2026-07-28' } } });
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${PROTOTYPE_HOST}/mcp`), { authProvider: { token: async () => TOKEN } }),
  );

  try {
    const overMcp = await client.callTool({ name: 'get_project_todos', arguments: { projectId: root.id } });
    expect(overMcp.isError).not.toBe(true);
    expect(namesOf((overMcp.structuredContent as { items: Row[] }).items)).toEqual(EXPECTED);

    // ─── the page ──────────────────────────────────────────────────────────────────────────
    const streamOpen = page.waitForResponse(
      (response) => response.url().includes('/prototype/events') && response.status() === 200,
    );
    await page.goto(`/projects/${root.id}/pages/todos`);
    await expect(page.locator('[data-todo-row]')).toHaveCount(6);
    expect(
      await page.locator('[data-todo-row]').evaluateAll((rows) =>
        rows.map((row) => `${row.getAttribute('data-todo-kind')}:${row.querySelector('[data-todo-link]')?.textContent?.trim()}`),
      ),
    ).toEqual(EXPECTED);
    await streamOpen;

    // ─── links land on the canvas that owns the row, and open a collapsed container ────────
    await page.locator('[data-todo-link]', { hasText: 'Earliest' }).click();
    await expect(page).toHaveURL(new RegExp(`/projects/${root.id}/pages/home\\?task=[^#]+#section-${containerA.id}$`));
    const arrived = page.locator(`[data-section-item][data-section-id="${containerA.id}"]`);
    await expect(arrived.locator('[data-section-content]')).toBeVisible();
    await expect(arrived.locator('[data-section-collapse]')).toHaveAttribute('aria-expanded', 'true');
    // Slice 82.1: the link names the task, so its row is marked, focused and in view, rather than
    // the heading. Asserted here rather than in jsdom, which has no layout to scroll.
    await expect.poll(() => page.evaluate((sectionId) => {
        const wrapper = document.querySelector(`[data-section-item][data-section-id="${sectionId}"]`);
        const row = wrapper?.querySelector('[data-task-arrived]');
        const box = row?.getBoundingClientRect();
        return {
          focused: document.activeElement === row?.querySelector('[data-task-title]'),
          inView: box !== undefined && box.top >= 0 && box.bottom <= window.innerHeight,
        };
      }, containerA.id)).toEqual({ focused: true, inView: true });
    // Arrival wrote nothing: the container is still collapsed for everyone else.
    expect(
      (await api<{ id: string; collapsed: boolean }[]>('GET', `/api/projects/${root.id}/sections`)).find(
        ({ id }) => id === containerA.id,
      )?.collapsed,
    ).toBe(true);

    await page.goBack();
    await expect(page.locator('[data-todo-row]')).toHaveCount(6);

    await page.locator('[data-todo-link]', { hasText: 'Nested at end of day' }).click();
    await expect(page).toHaveURL(new RegExp(`/projects/${kitchen.id}\\?task=[^#]+#section-${kitchenSection.id}$`));
    await expect(page.locator('[data-project-name]')).toHaveText('Kitchen');

    await page.goBack();
    await page.locator('[data-todo-link]', { hasText: 'Cabinets' }).click();
    await expect(page).toHaveURL(new RegExp(`/projects/${cabinets.id}$`));
    await page.goBack();

    const taskRow = page.locator('[data-todo-row]', { has: page.getByRole('link', { name: 'Later', exact: true }) });
    await taskRow.locator('[data-todo-toggle]').click();
    await expect(taskRow.locator('[data-todo-status]')).toHaveText('Done');
    const workItemRow = page.locator('[data-todo-row]', { has: page.getByRole('link', { name: 'Cabinets', exact: true }) });
    await expect(workItemRow.locator('button, input[type="checkbox"]')).toHaveCount(0);

    const laterTask = (await api<{ title: string; status: string; completedAt?: string }[]>('GET', `/api/tasks?projectId=${root.id}`))
      .find(({ title }) => title === 'Later');
    expect(laterTask?.status).toBe('done');
    expect(laterTask?.completedAt).toBeTruthy();
    expect((await api<{ status: string }>('GET', `/api/projects/${cabinets.id}`)).status).not.toBe('completed');
    expect((await api<{ status: string }>('GET', `/api/projects/${kitchen.id}`)).status).not.toBe('completed');

    // ─── an agent moves a descendant, and the open chronology follows (§62) ────────────────
    const moved = await client.callTool({
      name: 'update_task',
      arguments: { taskId: undated.id, dueAt: '2026-09-15T08:00:00.000Z' },
    });
    expect(moved.isError).not.toBe(true);

    // No reload: the stream is what re-reads this page.
    await expect(page.locator('[data-todo-row]').first().locator('[data-todo-link]')).toHaveText('Undated', {
      timeout: 15_000,
    });
  } finally {
    await client.close();
  }

  // ─── the tab is navigation, not the content ────────────────────────────────────────────
  await api('PATCH', `/api/projects/${root.id}/pages/todos`, { enabled: false });
  await page.goto(`/projects/${root.id}/pages/todos`);
  await expect(page).toHaveURL(new RegExp(`/projects/${root.id}/pages/home$`));
  await expect(page.locator('[data-page-notice]')).toContainText('switched off');

  await api('PATCH', `/api/projects/${root.id}/pages/todos`, { enabled: true });
  await page.goto(`/projects/${root.id}/pages/todos`);
  await expect(page.locator('[data-todo-row]')).toHaveCount(6);

  // A sub-project has no pages: its `/pages/todos` URL is its own canvas.
  await page.goto(`/projects/${kitchen.id}/pages/todos`);
  await expect(page).toHaveURL(new RegExp(`/projects/${kitchen.id}$`));
  await expect(page.locator('[data-section-canvas]')).toBeVisible();

  // ─── nothing was created, moved or duplicated by reading and toggling ──────────────────
  expect((await api<unknown[]>('GET', `/api/tasks?projectId=${root.id}`)).length).toBe(taskCountBefore);
  expect((await api<unknown[]>('GET', `/api/projects/${root.id}/sections`)).length).toBe(sectionCountBefore);
  // Toggling updated the existing record rather than creating a second one; reading created none.
  expect((await api<{ kind: string }[]>('GET', `/api/projects/${root.id}/pages`)).map(({ kind }) => kind)).toEqual(
    pagesBefore,
  );
  const finalRows = await api<{ items: Row[] }>('GET', `/api/projects/${root.id}/todos`);
  expect(finalRows.items.filter(({ kind }) => kind === 'task').every(({ origin }) => origin.sectionId !== undefined)).toBe(true);
  expect(new Set(namesOf(finalRows.items)).size).toBe(finalRows.items.length);
});

/**
 * Slice 39: a cross-root reparent publishes **one** frame, naming the sub-project's new root. The
 * Todos page open on the root it left must still drop the row — and bring it back on Undo — which
 * is what the project-record refresh rule is for. The history action lives in the sub-project's
 * own history, and the page never offers Undo itself; the receipt comes back from PATCH.
 */
test('a cross-root reparent, its Undo and its Redo move a unit of work out of and back into the open chronology it left', async ({ page }) => {
  await seed('agent-heavy');
  await setClock(PINNED_NOW);
  const { workspace } = await api<{ workspace: { id: WorkspaceId } }>('GET', '/api/me');
  const left = await createProject({ workspaceId: workspace.id, kind: 'root', name: 'Left root' });
  const right = await createProject({ workspaceId: workspace.id, kind: 'root', name: 'Right root' });
  for (const root of [left, right]) await api('PATCH', `/api/projects/${root.id}/pages/todos`, { enabled: true });
  const traveller = await createProject({
    workspaceId: workspace.id, kind: 'subproject', parentProjectId: left.id, name: 'Traveller',
  });
  const todoNames = async (rootId: string) => namesOf((await api<{ items: Row[] }>('GET', `/api/projects/${rootId}/todos`)).items);
  const row = page.locator('[data-todo-row]', { has: page.locator('[data-todo-link]', { hasText: 'Traveller' }) });

  await page.goto(`/projects/${left.id}/pages/todos`);
  await expect(row).toHaveCount(1);

  const moved = await api<{ project: { parentProjectId: string }; operation: { historyId: string; actionId: string; revision: number; operation: string } }>(
    'PATCH', `/api/projects/${traveller.id}`, { parentProjectId: right.id },
  );
  expect(moved.project.parentProjectId).toBe(right.id);
  expect(moved.operation.operation).toBe('project.update');
  // No reload: the one committed frame names the right root, and the left page still re-reads.
  await expect(row).toHaveCount(0, { timeout: 15_000 });
  expect(await todoNames(right.id)).toContain('subproject:Traveller');

  const step = (direction: 'undo' | 'redo', expectedRevision: number) =>
    api('POST', `/api/history/${moved.operation.historyId}/transition`, { actionId: moved.operation.actionId, direction, expectedRevision });
  await step('undo', moved.operation.revision);
  await expect(row).toHaveCount(1, { timeout: 15_000 });
  expect(await todoNames(right.id)).not.toContain('subproject:Traveller');

  await step('redo', moved.operation.revision + 1);
  await expect(row).toHaveCount(0, { timeout: 15_000 });
  await page.reload();
  await expect(row).toHaveCount(0);
  expect(await todoNames(right.id)).toContain('subproject:Traveller');
});

test.describe('coarse pointer task Delete', () => {
  test.use({ viewport: { width: 1024, height: 1366 }, hasTouch: true, isMobile: true });

  test('Todos keeps Delete available on a finished task and accepts a touch tap', async ({ page }) => {
    await seed('empty');
    await setClock(PINNED_NOW);
    const { workspace } = await api<{ workspace: { id: WorkspaceId } }>('GET', '/api/me');
    const root = await createProject({ workspaceId: workspace.id, kind: 'root', name: 'Touch Todos Delete' });
    const section = (await api<{ section: { id: string } }>('POST', `/api/projects/${root.id}/sections`, { type: 'task-list' })).section;
    const task = await addTask({ projectId: root.id, sectionId: section.id, title: 'Finished then deleted' });
    await api('PATCH', `/api/projects/${root.id}/pages/todos`, { enabled: true });

    await page.goto(`/projects/${root.id}/pages/todos`);
    const row = page.locator(`[data-todo-row][data-todo-id="${task.id}"]`);
    const complete = row.locator('[data-todo-toggle]');
    await expect(complete).toBeVisible();
    await complete.tap();
    const deleteButton = row.locator('[data-todo-delete]');
    await expect(deleteButton).toHaveAttribute('aria-label', 'Remove task Finished then deleted');
    await deleteButton.tap();
    await expect(row).toHaveCount(0);
    const recovery = page.locator('[data-toast]:popover-open');
    await expect(recovery).toHaveAttribute('popover', 'manual');
    await expect(page.getByRole('status').filter({ hasText: 'Removed “Finished then deleted”.' })).toHaveText('Removed “Finished then deleted”.');
    await expect(recovery).toContainText('Finished then deleted');
        // Slice 84 R6.1 (b): the toast says Removed; Open archive says where it went.
    await expect(recovery).toContainText('Open archive');
    await expect(recovery).toContainText('Undo');
    await page.setViewportSize({ width: 375, height: 812 });
    for (const theme of ['dark', 'light'] as const) {
      await page.emulateMedia({ colorScheme: theme });
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await expect(recovery.locator('[data-toast-open-archive]')).toBeVisible();
      expect(await recovery.evaluate((element) => element.scrollWidth <= element.clientWidth + 1)).toBe(true);
    }
    expect(await api<{ archivedAt?: string }>('GET', `/api/tasks/${task.id}`)).toMatchObject({ archivedAt: expect.any(String) });
  });
});

test('Todos task Delete works by pointer, Enter and Space, and moves focus with the rows', async ({ page }) => {
  await seed('empty');
  await setClock(PINNED_NOW);
  const { workspace } = await api<{ workspace: { id: WorkspaceId } }>('GET', '/api/me');
  const root = await createProject({ workspaceId: workspace.id, kind: 'root', name: 'Keyboard Todos Delete' });
  const section = (await api<{ section: { id: string } }>('POST', `/api/projects/${root.id}/sections`, { type: 'task-list' })).section;
  const tasks = await Promise.all(['2026-09-16', '2026-09-17', '2026-09-18'].map((day, index) =>
    addTask({ projectId: root.id, sectionId: section.id, title: `Delete ${index + 1}`, dueAt: `${day}T09:00:00.000Z` }),
  ));
  await api('PATCH', `/api/projects/${root.id}/pages/todos`, { enabled: true });
  await page.goto(`/projects/${root.id}/pages/todos`);

  const deleteButton = (id: string) => page.locator(`[data-todo-row][data-todo-id="${id}"] [data-todo-delete]`);
  await expect(deleteButton(tasks[0]!.id)).toBeVisible();
  await deleteButton(tasks[0]!.id).click();
  await expect(page.locator(`[data-todo-id="${tasks[0]!.id}"]`)).toHaveCount(0);
  await expect(page.locator('[data-toast]:popover-open')).toContainText('Delete 1');
  await expect(page.locator('[data-toast]:popover-open [data-toast-undo]')).toBeFocused();

  await deleteButton(tasks[1]!.id).focus();
  await deleteButton(tasks[1]!.id).press('Enter');
  await expect(page.locator(`[data-todo-id="${tasks[1]!.id}"]`)).toHaveCount(0);
  await expect(page.locator('[data-toast]:popover-open')).toContainText('Delete 2');
  await expect(page.locator('[data-toast]:popover-open [data-toast-undo]')).toBeFocused();

  await deleteButton(tasks[2]!.id).focus();
  await deleteButton(tasks[2]!.id).press('Space');
  await expect(page.locator(`[data-todo-id="${tasks[2]!.id}"]`)).toHaveCount(0);
  await expect(page.locator('[data-toast]:popover-open [data-toast-undo]')).toBeFocused();
  await expect(page.locator('[data-toast]:popover-open')).toContainText('Delete 3');
  await expect(page.locator('[data-toast]:popover-open')).toBeVisible();
  const archived = await Promise.all(tasks.map(({ id }) => api<{ archivedAt?: string }>('GET', `/api/tasks/${id}`)));
  expect(archived.every(({ archivedAt }) => archivedAt !== undefined)).toBe(true);
});

test('Todos Delete points to the true owner, and existing Undo and Archive recover the task', async ({ page }) => {
  await seed('nested-projects');
  await setClock(PINNED_NOW);
  const root = 'project-renovation';
  const child = 'project-kitchen';
  await api('PATCH', `/api/projects/${root}/pages/todos`, { enabled: true });
  await api('PATCH', `/api/projects/${root}/pages/archive`, { enabled: true });
  const rootTask = await addTask({ projectId: root, title: 'Root recovery task' });
  const childTask = await addTask({ projectId: child, title: 'Kitchen recovery task' });
  const row = (id: string) => page.locator(`[data-todo-row][data-todo-id="${id}"]`);
  const recovery = page.locator('[data-toast]:popover-open');
  await page.goto(`/projects/${root}/pages/todos`);

  await row(rootTask.id).locator('[data-todo-delete]').click();
  await expect(row(rootTask.id)).toHaveCount(0);
  await expect(recovery).toContainText('Root recovery task');
  await expect(recovery.locator('[data-toast-undo]')).toBeVisible();
  await expect(recovery.locator('[data-toast-open-owner]')).toHaveCount(0);
  const rootUndo = await api<{ undo: { label: string } }>('GET', `/api/projects/${root}/history`);
  // Slice 84 R6.1: the header says the stored `Archived "X"` of a task's removal as Removed.
  expect(rootUndo.undo.label).toBe('Archived "Root recovery task"');
  await undoFromHeader(page, 'Removed "Root recovery task"');
  await expect(row(rootTask.id)).toHaveCount(1);
  await expect(recovery).toContainText('“Root recovery task” is back.');

  await row(childTask.id).locator('[data-todo-delete]').click();
  await expect(row(childTask.id)).toHaveCount(0);
  await expect(recovery).toContainText('Kitchen recovery task');
  await expect(recovery.locator('[data-toast-undo]')).toBeVisible();
  await expect(recovery.locator('[data-toast-open-archive]')).toBeVisible();
  const childUndo = await api<{ undo: { label: string } }>('GET', `/api/projects/${child}/history`);
  await recovery.locator('[data-toast-undo]').click();
  await expect(row(childTask.id)).toHaveCount(1);
  expect(childUndo.undo.label).toBe('Archived "Kitchen recovery task"');
  await expect(recovery).toContainText('“Kitchen recovery task” is back.');
  await expect(page).toHaveURL(new RegExp(`/projects/${root}/pages/todos$`));

  await row(childTask.id).locator('[data-todo-delete]').click();
  await expect(recovery).toContainText('Kitchen recovery task');
  await recovery.locator('[data-toast-open-archive]').click();
  await expect(page).toHaveURL(new RegExp(`/projects/${root}/pages/todos$`));
  await expect(page.locator('[data-project-archive-dialog][open]')).toBeVisible();
  const archived = page.locator(`[data-project-archive-dialog] [data-archived-item][data-archived-id="${childTask.id}"]`);
  await expect(archived).toBeVisible();
  await archived.locator('[data-archived-restore]').click();
  await expect(archived).toHaveCount(0);
  await page.locator('[data-archive-close]').click();
  await expect(page.locator('[data-project-archive-dialog]')).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(`/projects/${root}/pages/todos$`));
  await expect(row(childTask.id)).toHaveCount(1);
  await page.reload();
  await expect(row(childTask.id)).toHaveCount(1);
  await expect(recovery).toHaveCount(0);
});

test('Todos Delete with a refused or broken write restores its row without success feedback', async ({ page }) => {
  await seed('nested-projects');
  await setClock(PINNED_NOW);
  const root = 'project-renovation';
  await api('PATCH', `/api/projects/${root}/pages/todos`, { enabled: true });
  const task = await addTask({ projectId: root, title: 'Refused recovery task' });
  const row = page.locator(`[data-todo-row][data-todo-id="${task.id}"]`);
  const path = `**/api/tasks/${task.id}/archive`;
  await page.goto(`/projects/${root}/pages/todos`);

  for (const failure of ['permission', 'transport'] as const) {
    let release!: () => void;
    const held = new Promise<void>((resolve) => { release = resolve; });
    await page.route(path, async (route) => {
      await held;
      if (failure === 'permission') {
        await route.fulfill({ status: 403, contentType: 'application/json', body: '{"error":"forbidden"}' });
      } else {
        await route.abort('failed');
      }
    });
    await row.locator('[data-todo-delete]').click();
    await expect(row).toHaveCount(0);
    await expect(page.locator('[data-toast]:popover-open')).toHaveCount(0);
    await page.locator('[data-top-settings]').focus();
    release();
    await expect(row).toHaveCount(1);
    await expect(page.locator('[data-top-settings]')).toBeFocused();
    await expect(page.locator('[data-todo-write-error]')).toBeVisible();
    await expect(page.locator('[data-toast]:popover-open')).toHaveCount(0);
    await page.unroute(path);
  }
  expect((await api<{ archivedAt?: string }>('GET', `/api/tasks/${task.id}`)).archivedAt).toBeUndefined();
});

test('Todos recovery opens hidden Archive without writes, preserving Delete as the latest Undo', async ({ page }) => {
  await seed('nested-projects');
  await setClock(PINNED_NOW);
  const root = 'project-renovation';
  await api('PATCH', `/api/projects/${root}/pages/todos`, { enabled: true });
  await api('PATCH', `/api/projects/${root}/pages/archive`, { enabled: false });
  const task = await addTask({ projectId: root, title: 'Disabled Archive recovery' });
  await page.goto(`/projects/${root}/pages/todos`);
  await page.locator(`[data-todo-row][data-todo-id="${task.id}"] [data-todo-delete]`).click();
  const recovery = page.locator('[data-toast]:popover-open');
  await expect(recovery).toContainText('Disabled Archive recovery');
  const afterDelete = await api<{ revision: number; undo: { label: string } }>('GET', `/api/projects/${root}/history`);
  const enablePath = `**/api/projects/${root}/pages/archive`;
  let attemptedWrites = 0;
  await page.route(enablePath, async (route) => {
    if (route.request().method() === 'PATCH') {
      attemptedWrites += 1;
      await route.fulfill({ status: 503, contentType: 'application/json', body: '{"error":"unavailable"}' });
    } else await route.continue();
  });
  await recovery.locator('[data-toast-open-archive]').click();
  await expect(page).toHaveURL(new RegExp(`/projects/${root}/pages/todos$`));
  await expect(page.locator('[data-project-archive-dialog][open]')).toBeVisible();
  await expect(page.locator('[data-archive-close]')).toBeFocused();
  expect(attemptedWrites).toBe(0);
  const afterOpen = await api<{ revision: number; undo: { label: string } }>('GET', `/api/projects/${root}/history`);
  expect(afterOpen).toMatchObject(afterDelete);
  const archived = page.locator(`[data-archived-item][data-archived-id="${task.id}"]`);
  await expect(archived).toBeVisible();
  expect(afterDelete.undo.label).toBe('Archived "Disabled Archive recovery"');
  await page.locator('[data-archive-close]').click();
  await expect(page.locator('[data-project-archive-dialog]')).toHaveCount(0);
  await undoFromHeader(page, 'Removed "Disabled Archive recovery"');
  await page.locator('[data-project-more]').click();
  await page.locator('[data-project-open-archive]').click();
  await expect(page.locator('[data-project-archive-dialog][open]')).toBeVisible();
  await expect(page.locator('[data-project-archive-dialog] app-archived-region')).toHaveCount(1);
  await expect(archived).toHaveCount(0);
  await page.locator('[data-archive-close]').click();
  await expect(page).toHaveURL(new RegExp(`/projects/${root}/pages/todos$`));
  await expect(page.locator(`[data-todo-row][data-todo-id="${task.id}"]`)).toBeVisible();
  await page.unroute(enablePath);
});
