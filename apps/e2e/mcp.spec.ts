import { Client, StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { expect, test } from '@playwright/test';
import { DashboardResultSchema, UpcomingWorkResultSchema, type TaskWriteResult } from '@cwm/contracts';
import { PROTOTYPE_HOST, api as requestApi, connectMcp, seed, setClock } from './seed';

/**
 * §69 calls this one of the most important tests in the prototype: an agent writes through
 * the real MCP server, and the open page moves without a reload (§62). So it uses a **real**
 * `@modelcontextprotocol/client` over the real Streamable HTTP transport, not a `fetch`
 * shaped like one.
 *
 * `project-work-manager` is named rather than assumed — it is the only project in the
 * `agent-heavy` seed carrying a `recent-activity` section, which is what the attribution
 * half of this test reads.
 *
 * The token is inlined with this comment rather than imported: `packages/prototype-data` is
 * source-only (`exports` points at `src/index.ts`), and Playwright does not transpile
 * dependencies reached through `node_modules`. `agent-tokens.ts` says the string is meant
 * to be pasted.
 */
const TOKEN = 'prototype-user-a-readwrite';
const PROJECT = 'project-work-manager';
const PINNED_NOW = '2026-09-15T12:00:00.000Z';

test('workspace.read alone returns canonical task origins over HTTP MCP', async () => {
  await seed('nested-projects');
  await setClock(PINNED_NOW);
  const create = async (title: string, dueAt: string) =>
    (await requestApi.post<TaskWriteResult>('/api/tasks', { projectId: 'project-kitchen', title, dueAt })).task;
  await create('Origin overdue', '2026-09-14T12:00:00.000Z');
  const today = await create('Origin today', '2026-09-15T14:00:00.000Z');
  await requestApi.patch(`/api/tasks/${today.id}`, { status: 'in_progress' });
  await requestApi.post('/api/tasks', { projectId: 'project-kitchen', title: 'Origin in progress', status: 'in_progress' });
  await create('Origin upcoming', '2026-09-18T12:00:00.000Z');
  const done = await create('Origin completed', '2026-09-15T14:00:00.000Z');
  await requestApi.post(`/api/tasks/${done.id}/complete`, {});
  const connections = await requestApi.get<Array<{ id: string; permissions: string[] }>>('/api/agent-connections');
  const original = connections.find(connection => connection.id === 'agent-cursor')!.permissions;
  await requestApi.patch('/api/agent-connections/agent-cursor', { permissions: ['workspace.read'] });
  const client = await connectMcp('prototype-user-a-readonly', 'cwm-objects-origins-e2e');
  try {
    const dashboardAnswer = await client.callTool({ name: 'get_dashboard_context', arguments: {} });
    const upcomingAnswer = await client.callTool({ name: 'get_upcoming_work', arguments: {} });
    expect(dashboardAnswer.isError).not.toBe(true);
    expect(upcomingAnswer.isError).not.toBe(true);
    const dashboard = DashboardResultSchema.parse(dashboardAnswer.structuredContent);
    const upcoming = UpcomingWorkResultSchema.parse(upcomingAnswer.structuredContent);
    const buckets = [dashboard.today.overdue, dashboard.today.dueToday, dashboard.today.inProgress,
      dashboard.upcoming.tasks, dashboard.recentProgress.tasks, upcoming.overdue, upcoming.upcoming];
    for (const bucket of buckets) {
      expect(bucket.length).toBeGreaterThan(0);
      for (const task of bucket) {
        expect(task.origin.projectId).toBe(task.projectId);
        expect(task.origin.sectionId).toBeTruthy();
        expect(task.origin.pageId).toBeTruthy();
        expect(['home', 'work']).toContain(task.origin.pageKind);
        expect(task.origin.breadcrumb.length).toBeGreaterThan(0);
      }
    }
  } finally {
    await client.close();
    await requestApi.patch('/api/agent-connections/agent-cursor', { permissions: original });
  }
});

test('the real AI provider’s failure reaches HTTP MCP as a null digest with every other field and no provider text (§24, §44)', async () => {
  await seed('agent-heavy');
  await setClock(PINNED_NOW);
  await requestApi.post('/prototype/ai-provider', { provider: 'real' });
  const client = await connectMcp(TOKEN, 'cwm-digest-failure-e2e');
  try {
    const answer = await client.callTool({ name: 'get_dashboard_context', arguments: {} });
    expect(answer.isError).not.toBe(true);
    const dashboard = DashboardResultSchema.parse(answer.structuredContent);
    expect(dashboard.dailyDigest).toBeNull();
    for (const field of Object.keys(DashboardResultSchema.shape)) expect(dashboard).toHaveProperty(field);
    expect(dashboard.activeProjects.length).toBeGreaterThan(0);
    expect(JSON.stringify(answer)).not.toMatch(/RealAIProvider|not implemented|PROTOTYPE_AI_PROVIDER/);
  } finally {
    await client.close();
    await requestApi.post('/prototype/ai-provider', { provider: 'mock' });
  }
});

test('an agent’s task appears in the open page without a reload, attributed to Claude', async ({ page }) => {
  await seed('agent-heavy');
  await setClock(PINNED_NOW);

  // Registered *before* `goto`: `page.goto` resolving does not mean the SSE handshake
  // completed, and without this wait the test is flaky rather than wrong.
  const streamOpen = page.waitForResponse(
    (response) => response.url().includes('/prototype/events') && response.status() === 200,
  );
  await page.goto(`/projects/${PROJECT}`);
  await expect(page.locator('[data-project-name]')).toBeVisible();
  await streamOpen;

  const client = new Client(
    { name: 'cwm-e2e', version: '0.0.0' },
    { versionNegotiation: { mode: { pin: '2026-07-28' } } },
  );
  await client.connect(
    new StreamableHTTPClientTransport(new URL(`${PROTOTYPE_HOST}/mcp`), {
      authProvider: { token: async () => TOKEN },
    }),
  );

  try {
    const result = await client.callTool({
      name: 'create_task',
      arguments: { projectId: PROJECT, title: 'Written by an agent, mid-session' },
    });
    expect(result.isError).not.toBe(true);
  } finally {
    await client.close();
  }

  // No reload anywhere in this test — Slice 16's stream is what moves the page.
  await expect(page.locator('[data-task-title]', { hasText: 'Written by an agent, mid-session' })).toBeVisible({
    timeout: 15_000,
  });

  const entry = page.locator('[data-activity-entry]').first();
  await expect(entry).toContainText('Written by an agent, mid-session');
  await expect(entry.locator('[data-activity-actor]')).toContainText('Claude');
});

// Slice 88: the agent writes the digest through the tool, and Home swaps the built-in summary
// for it without a reload, saying who wrote it.
test('an agent writes the daily digest and Home shows it live, with who wrote it', async ({ page }) => {
  await seed('agent-heavy');
  await setClock(PINNED_NOW);
  const connections = await requestApi.get<Array<{ id: string; permissions: string[] }>>('/api/agent-connections');
  const original = connections.find((connection) => connection.id === 'agent-claude')!.permissions;

  const streamOpen = page.waitForResponse((response) => response.url().includes('/prototype/events') && response.status() === 200);
  await page.goto('/app');
  const digest = page.locator('[data-dashboard-tile][data-widget-type="daily_digest"]');
  await expect(digest.locator('[data-widget-digest-hint]')).toHaveText('Ask your agent to write today’s digest.');
  await streamOpen;

  const client = await connectMcp(TOKEN);
  try {
    const refused = await client.callTool({ name: 'write_daily_digest', arguments: { lines: ['Not yet.'] } });
    expect(refused.isError).toBe(true);
    expect(contentText(refused)).toContain('digest.write');

    await requestApi.patch('/api/agent-connections/agent-claude', { permissions: [...original, 'digest.write'] });
    const written = await client.callTool({ name: 'write_daily_digest', arguments: { lines: ['Ship the launch post first.', 'Two reviews are waiting on you.'] } });
    expect(written.isError).not.toBe(true);
  } finally {
    await client.close();
    await requestApi.patch('/api/agent-connections/agent-claude', { permissions: original });
  }

  await expect(digest.locator('[data-widget-digest-line]')).toHaveText(['Ship the launch post first.', 'Two reviews are waiting on you.'], { timeout: 15_000 });
  await expect(digest.locator('[data-widget-digest-source]')).toHaveText('Written by Claude');
  await expect(digest.locator('[data-widget-digest-updated]')).toHaveText('Updated 15 Sep 2026, 12:00');
  await expect(digest.locator('[data-widget-digest-hint]')).toHaveCount(0);
});

const SHOWCASE_ROOT = 'project-renovation';
const SHOWCASE_HOME = 'page-project-renovation';
const SHOWCASE_REFLECTIONS = 'page-project-renovation-reflections';
const SHOWCASE_KITCHEN = 'project-kitchen';
const READ_GRANTS = ['projects.read', 'tasks.read', 'reflections.read'] as const;

const contentText = (result: { content?: Array<{ type: string; text?: string }> }): string =>
  (result.content ?? [])
    .filter((part) => part.type === 'text')
    .map((part) => part.text ?? '')
    .join(' ');

test('MCP mutates the nested showcase and the open browser follows every aggregate without reload', async ({ page }) => {
  await seed('nested-projects');
  await setClock(PINNED_NOW);

  const streamOpen = page.waitForResponse(
    (response) => response.url().includes('/prototype/events') && response.status() === 200,
  );
  await page.goto(`/projects/${SHOWCASE_ROOT}`);
  await expect(page.locator('[data-project-name]')).toHaveText('Home renovation');
  await expect(page.locator('[data-shortcut-frame]')).toHaveCount(4);
  await streamOpen;

  const client = await connectMcp(TOKEN, 'cwm-mcp-integrated-e2e');
  let createdTaskId: string | undefined;
  try {
    const created = await client.callTool({
      name: 'create_task',
      arguments: { projectId: SHOWCASE_KITCHEN, title: 'MCP nested task', dueAt: '2026-09-19T12:00:00.000Z' },
    });
    expect(created.isError).not.toBe(true);
    createdTaskId = (created.structuredContent as { task: { id: string } }).task.id;
    expect((await requestApi.get<{ title: string }>(`/api/tasks/${createdTaskId}`)).title).toBe('MCP nested task');

    const nestedShortcut = page.locator('[data-shortcut-frame]', { hasText: 'MCP nested task' });
    await expect(nestedShortcut).toBeVisible({ timeout: 15_000 });

    const updated = await client.callTool({
      name: 'update_task',
      arguments: { taskId: createdTaskId, dueAt: '2026-09-20T12:00:00.000Z' },
    });
    expect(updated.isError).not.toBe(true);
    expect((await requestApi.get<{ dueAt?: string }>(`/api/tasks/${createdTaskId}`)).dueAt).toBe('2026-09-20T12:00:00.000Z');

    const addedShortcut = await client.callTool({
      name: 'add_section_shortcut',
      arguments: {
        projectId: SHOWCASE_ROOT,
        pageId: SHOWCASE_HOME,
        sourceSectionId: 'section-project-kitchen-recent-activity',
      },
    });
    expect(addedShortcut.isError).not.toBe(true);
    const shortcutId = (addedShortcut.structuredContent as { shortcut: { id: string } }).shortcut.id;
    await expect(page.locator('[data-shortcut-frame]')).toHaveCount(5, { timeout: 15_000 });
    expect((await requestApi.get<unknown[]>(`/api/projects/${SHOWCASE_ROOT}/shortcuts?pageId=${SHOWCASE_HOME}`)).length).toBe(5);

    const removedShortcut = await client.callTool({
      name: 'remove_section_shortcut',
      arguments: { shortcutId },
    });
    expect(removedShortcut.isError).not.toBe(true);
    await expect(page.locator('[data-shortcut-frame]')).toHaveCount(4, { timeout: 15_000 });

    const completed = await client.callTool({ name: 'complete_task', arguments: { taskId: createdTaskId } });
    expect(completed.isError).not.toBe(true);
    expect((await requestApi.get<{ status: string }>(`/api/tasks/${createdTaskId}`)).status).toBe('done');
    await expect(nestedShortcut.locator('[data-task-row]').filter({ hasText: 'MCP nested task' })).toHaveClass(/task-row--completed/, { timeout: 15_000 });

    await page.goto(`/projects/${SHOWCASE_ROOT}/pages/reflections`);
    await expect(page.locator('[data-reflections-page]')).toBeVisible();
    const reflection = await client.callTool({
      name: 'add_reflection',
      arguments: {
        projectId: SHOWCASE_ROOT,
        pageId: SHOWCASE_REFLECTIONS,
        subject: { kind: 'task', id: createdTaskId },
        title: 'MCP task checkpoint',
        body: 'The nested task is complete.',
      },
    });
    expect(reflection.isError).not.toBe(true);
    const reflectionId = (reflection.structuredContent as { reflection: { id: string } }).reflection.id;
    await expect(page.locator(`[data-reflections-entry][data-reflection-id="${reflectionId}"]`)).toContainText('MCP task checkpoint');
    expect((await requestApi.get<{ items: Array<{ reflection: { id: string } }> }>(`/api/projects/${SHOWCASE_ROOT}/journal`)).items.map(({ reflection: item }) => item.id)).toContain(reflectionId);

    await page.goto(`/projects/${SHOWCASE_ROOT}/pages/archive`);
    const recovery = page.locator('dialog[open][data-project-archive-dialog]');
    await expect(page).toHaveURL(`/projects/${SHOWCASE_ROOT}/pages/home`);
    await expect(recovery.locator('[data-archive-page]')).toBeVisible();
    const archived = await client.callTool({ name: 'archive_task', arguments: { taskId: createdTaskId } });
    expect(archived.isError).not.toBe(true);
    await expect(page.locator(`[data-archived-item][data-archived-id="${createdTaskId}"]`)).toBeVisible({ timeout: 15_000 });
    const archiveProjection = await client.callTool({ name: 'get_project_archive', arguments: { projectId: SHOWCASE_ROOT } });
    expect((archiveProjection.structuredContent as { items: unknown[] }).items).toEqual(
      expect.arrayContaining([expect.objectContaining({ kind: 'task', task: expect.objectContaining({ id: createdTaskId }) })]),
    );

    const restored = await client.callTool({ name: 'restore_task', arguments: { taskId: createdTaskId } });
    expect(restored.isError).not.toBe(true);
    await expect(page.locator(`[data-archived-item][data-archived-id="${createdTaskId}"]`)).toHaveCount(0, { timeout: 15_000 });
    expect((await requestApi.get<{ archivedAt?: string }>(`/api/tasks/${createdTaskId}`)).archivedAt).toBeUndefined();

    const disabled = await client.callTool({
      name: 'set_project_page_enabled',
      arguments: { projectId: SHOWCASE_ROOT, kind: 'archive', enabled: false },
    });
    expect(disabled.isError).not.toBe(true);
    // Archive is recovery-only (Slice 101): the legacy enabled bit still exists for clients,
    // but changing it must neither close the dialog nor create a navigation page.
    await expect.poll(async () => (await requestApi.get<Array<{ kind: string; enabled: boolean }>>(`/api/projects/${SHOWCASE_ROOT}/pages`)).find(({ kind }) => kind === 'archive')?.enabled).toBe(false);
    await expect(page).toHaveURL(`/projects/${SHOWCASE_ROOT}/pages/home`);
    await expect(page.locator('h1[data-page-heading]')).toHaveText('Home renovation');
    await expect(recovery).toBeVisible();
    await expect(page.locator('app-sidebar [data-nav-page="archive"]')).toHaveCount(0);
    const enabled = await client.callTool({
      name: 'set_project_page_enabled',
      arguments: { projectId: SHOWCASE_ROOT, kind: 'archive', enabled: true },
    });
    expect(enabled.isError).not.toBe(true);
    await expect(page.locator('app-sidebar [data-nav-page="archive"]')).toHaveCount(0);
    expect((await requestApi.get<Array<{ kind: string; enabled: boolean }>>(`/api/projects/${SHOWCASE_ROOT}/pages`)).find(({ kind }) => kind === 'archive')?.enabled).toBe(true);
    await expect(recovery).toBeVisible();
    await recovery.locator('[data-archive-close]').click();
    await expect(recovery).toHaveCount(0);
    await expect(page).toHaveURL(`/projects/${SHOWCASE_ROOT}/pages/home`);
  } finally {
    await client.close();
  }

  await page.goto(`/projects/${SHOWCASE_KITCHEN}`);
  const activity = page.locator('[data-activity-entry][data-actor="agent"]', { hasText: 'MCP nested task' });
  await expect(activity.first()).toBeVisible({ timeout: 15_000 });
  await expect(activity.first().locator('[data-activity-actor]')).toHaveText('Claude');
});

test('MCP inserts a section and shortcut at their combined canvas positions and preserves them on reload', async ({ page }) => {
  await seed('nested-projects');
  await setClock(PINNED_NOW);

  const streamOpen = page.waitForResponse(
    (response) => response.url().includes('/prototype/events') && response.status() === 200,
  );
  await page.goto(`/projects/${SHOWCASE_ROOT}`);
  await expect(page.locator('[data-project-name]')).toHaveText('Home renovation');
  await streamOpen;

  const client = await connectMcp(TOKEN, 'cwm-mcp-positioned-canvas-e2e');
  let createdSectionId: string | undefined;
  let createdShortcutId: string | undefined;
  try {
    const section = await client.callTool({
      name: 'create_section',
      arguments: {
        projectId: SHOWCASE_ROOT,
        pageId: SHOWCASE_HOME,
        type: 'markdown',
        title: 'MCP positioned note',
        columnSpan: 4,
        position: 1,
      },
    });
    expect(section.isError).not.toBe(true);
    createdSectionId = (section.structuredContent as { section: { id: string } }).section.id;
    await expect(page.locator('#section-' + createdSectionId)).toBeVisible({ timeout: 15_000 });

    const shortcut = await client.callTool({
      name: 'add_section_shortcut',
      arguments: {
        projectId: SHOWCASE_ROOT,
        pageId: SHOWCASE_HOME,
        sourceSectionId: 'section-project-kitchen-brief',
        columnSpan: 4,
        position: 2,
      },
    });
    expect(shortcut.isError).not.toBe(true);
    createdShortcutId = (shortcut.structuredContent as { shortcut: { id: string } }).shortcut.id;
    await expect(page.locator(`[data-shortcut-id="${createdShortcutId}"]`)).toBeVisible({ timeout: 15_000 });

    const readCombinedOrder = async (): Promise<string[]> => {
      const [sections, shortcuts] = await Promise.all([
        requestApi.get<Array<{ id: string; position: number }>>(`/api/projects/${SHOWCASE_ROOT}/sections?pageId=${SHOWCASE_HOME}`),
        requestApi.get<Array<{ id: string; position: number }>>(`/api/projects/${SHOWCASE_ROOT}/shortcuts?pageId=${SHOWCASE_HOME}`),
      ]);
      return [...sections, ...shortcuts].sort((left, right) => left.position - right.position).map(({ id }) => id);
    };

    const expectedOrder = await readCombinedOrder();
    expect(expectedOrder[1]).toBe(createdSectionId);
    expect(expectedOrder[2]).toBe(createdShortcutId);
    await expect
      .poll(() => page.locator('[data-section-item], [data-shortcut-item]').evaluateAll((items) => items.map((item) =>
        item.getAttribute('data-section-id') ?? item.getAttribute('data-shortcut-id'),
      )))
      .toEqual(expectedOrder);

    await page.reload();
    await expect(page.locator('#section-' + createdSectionId)).toBeVisible();
    await expect(page.locator(`[data-shortcut-id="${createdShortcutId}"]`)).toBeVisible();
    await expect(page.locator('[data-section-item], [data-shortcut-item]').evaluateAll((items) => items.map((item) =>
      item.getAttribute('data-section-id') ?? item.getAttribute('data-shortcut-id'),
    ))).resolves.toEqual(expectedOrder);
  } finally {
    await client.close();
  }
});

test('MCP derived reads require every grant, hide foreign roots, and the read-only token cannot write', async () => {
  await seed('nested-projects');
  await setClock(PINNED_NOW);

  const connections = await requestApi.get<Array<{ id: string; permissions: string[] }>>('/api/agent-connections');
  const cursor = connections.find(({ id }) => id === 'agent-cursor');
  expect(cursor).toBeDefined();
  const originalPermissions = cursor!.permissions;
  const client = await connectMcp('prototype-user-a-readonly', 'cwm-mcp-grant-matrix-e2e');
  const cases = [
    { tool: 'get_project_todos', grants: ['projects.read', 'tasks.read'] },
    { tool: 'get_project_archive', grants: ['projects.read', 'tasks.read', 'reflections.read'] },
    { tool: 'get_project_journal', grants: ['projects.read', 'tasks.read', 'reflections.read'] },
  ] as const;

  try {
    for (const testCase of cases) {
      for (const missing of testCase.grants) {
        const permissions = testCase.grants.filter((permission) => permission !== missing);
        await requestApi.patch('/api/agent-connections/agent-cursor', { permissions });
        const activityBefore = await requestApi.get<unknown[]>('/api/activity?projectId=project-renovation');
        const denied = await client.callTool({ name: testCase.tool, arguments: { projectId: SHOWCASE_ROOT } });
        expect(denied.isError).toBe(true);
        expect(denied.structuredContent).toBeUndefined();
        expect(contentText(denied)).toContain(missing);
        expect(await requestApi.get<unknown[]>('/api/activity?projectId=project-renovation')).toEqual(activityBefore);
      }
    }

    await requestApi.patch('/api/agent-connections/agent-cursor', { permissions: [...READ_GRANTS] });
    const foreign = await client.callTool({ name: 'get_project_todos', arguments: { projectId: 'project-alex-private' } });
    const missing = await client.callTool({ name: 'get_project_todos', arguments: { projectId: 'project-does-not-exist' } });
    expect(foreign.isError).toBe(true);
    expect(missing.isError).toBe(true);
    expect(foreign.structuredContent).toBeUndefined();
    expect(missing.structuredContent).toBeUndefined();
    expect(contentText(foreign).replace('project-alex-private', 'PROJECT')).toBe(
      contentText(missing).replace('project-does-not-exist', 'PROJECT'),
    );

    const taskCount = (await requestApi.get<unknown[]>('/api/tasks?projectId=project-renovation')).length;
    const readOnlyWrite = await client.callTool({
      name: 'create_task',
      arguments: { projectId: SHOWCASE_ROOT, title: 'Must not be created' },
    });
    expect(readOnlyWrite.isError).toBe(true);
    expect(readOnlyWrite.structuredContent).toBeUndefined();
    expect((await requestApi.get<unknown[]>('/api/tasks?projectId=project-renovation')).length).toBe(taskCount);

    const permitted = await client.callTool({ name: 'get_project_todos', arguments: { projectId: SHOWCASE_ROOT } });
    expect(permitted.isError).not.toBe(true);
  } finally {
    await requestApi.patch('/api/agent-connections/agent-cursor', { permissions: originalPermissions });
    await client.close();
  }
});

// Slice 82.3 J9 (R3.8; C82-CL-12, C82-CL-13): domain refusals say "live" and name both projects.
test('J9: archive and restore refusals say live work items and name both projects', async () => {
  await seed('nested-projects');
  const client = await connectMcp(TOKEN, 'cwm-comb-fixes-3-e2e');
  try {
    const archive = await client.callTool({ name: 'archive_project', arguments: { projectId: 'project-renovation' } });
    expect(archive.isError).toBe(true);
    expect(contentText(archive)).toContain('still has live work items');
    expect(contentText(archive)).toContain('Garden');

    await requestApi.patch('/api/projects/project-renovation', {
      status: 'archived', archiveWorkstreamIds: ['project-kitchen', 'project-cabinets', 'project-garden'],
    });
    const restore = await client.callTool({ name: 'restore_project', arguments: { projectId: 'project-cabinets', status: 'active' } });
    expect(restore.isError).toBe(true);
    expect(contentText(restore)).toContain('"Cabinets" [project-cabinets]');
    expect(contentText(restore)).toContain('"Home renovation" [project-renovation]');
  } finally {
    await client.close();
  }
});
