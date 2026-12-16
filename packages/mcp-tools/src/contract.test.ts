import { DashboardResultSchema, TodoTaskOriginSchema, AgentPermissionSchema, OperationHistorySummarySchema, SectionAddResultSchema, TaskWriteResultSchema, type AgentPermission } from '@cwm/contracts';
import { PermissionDeniedError } from '@cwm/domain';
import { requiredPermissions, toolPermission } from './tool';
import { beforeEach, describe, expect, it } from 'vitest';
import {
  agent,
  buildHarness,
  OPEN_TASK,
  OPS_PROJECT,
  PROJECT,
  SEEDED_SHORTCUT,
  SHORTCUT_DESTINATION_PAGE,
  SHORTCUT_SOURCE_PAGE,
  SHORTCUT_SOURCE_PROJECT,
  SHORTCUT_SOURCE_SECTION,
  TASK_CONTAINER,
  user,
  VIEW_SECTION,
} from '../test/harness';

const ALL_PERMISSIONS = AgentPermissionSchema.options;
const CONTENT_SECTION = 'section-project-work-manager-brief';
const MARKDOWN_SOURCE = '# Agent notes\n\n- Preserve source\n- Keep **formatting**\n\n<script>opaque source</script>\n';

/**
 * One case per tool. `mutates` says which half of the store assertion applies; `verify` is
 * given the tool's result and the harness, and is where "it actually did the thing" lives.
 *
 * The suite iterates `registry.list()` and fails on any tool with no case, so a new
 * tool cannot arrive without a contract.
 */
interface ToolCase {
  input: unknown;
  mutates?: boolean;
  prepare?: (harness: ReturnType<typeof buildHarness>) => Promise<void>;
  verify: (result: any, harness: ReturnType<typeof buildHarness>) => Promise<void> | void;
  /**
   * The grants **this case** needs, when that is narrower than everything the tool declares.
   *
   * Only `undo_operation` and `redo_operation` set it. Their grant comes from the stored action's
   * family, so what they *declare* is all three family grants while what any one call needs is one
   * of them — here, `projects.write`, because both cases prepare a section removal. Enumerating
   * each family under its own minimal grant is a separate suite below, which is where the honest
   * per-family necessity assertion lives.
   */
  grants?: readonly AgentPermission[];
}

const CASES: Record<string, ToolCase> = {
  list_projects: {
    input: {},
    verify: (result) => {
      expect(result.map((project: { id: string }) => project.id)).toContain(PROJECT);
    },
  },
  list_archived_projects: {
    input: {},
    prepare: async (harness) => {
      await harness.services.projects.archive(agent(['projects.write']), SHORTCUT_SOURCE_PROJECT);
    },
    verify: (result) => {
      expect(result.items.map(({ project }: { project: { id: string } }) => project.id)).toContain(SHORTCUT_SOURCE_PROJECT);
      expect(result.items.every(({ project }: { project: { status: string } }) => project.status === 'archived')).toBe(true);
    },
  },
  get_project: {
    input: { projectId: PROJECT },
    verify: (result) => expect(result.name).toBe('Work Manager'),
  },
  create_project: {
    input: { kind: 'root', name: 'Agent-made project' },
    mutates: true,
    verify: async (result, harness) => {
      expect(result.project.name).toBe('Agent-made project');
      expect(result.operation).toMatchObject({ operation: 'project.add', label: 'Created "Agent-made project"', revision: 1 });
      // The workspace is injected from the actor, never accepted from the caller.
      expect(result.project.workspaceId).toBe(agent().workspaceId);
      expect((await harness.services.projects.get(agent(['projects.read']), result.project.id)).name).toBe('Agent-made project');
    },
  },
  update_project: {
    input: { projectId: PROJECT, description: 'Rewritten by an agent.' },
    mutates: true,
    verify: async (result, harness) => {
      expect(result.project.description).toBe('Rewritten by an agent.');
      expect((await harness.services.projects.get(agent(['projects.read']), PROJECT)).description).toBe(
        'Rewritten by an agent.',
      );
      // One project.update receipt, and nothing of the captured footprint rides along with it.
      expect(result.operation).toMatchObject({ operation: 'project.update', label: 'Edited the description of "Work Manager"' });
      expect(Object.keys(result.operation).sort()).toEqual(['actionId', 'createdAt', 'expiresAt', 'historyId', 'label', 'operation', 'revision']);
    },
  },
  archive_project: {
    input: { projectId: SHORTCUT_SOURCE_PROJECT },
    mutates: true,
    verify: async (result, harness) => {
      expect((await harness.services.projects.get(agent(['projects.read']), SHORTCUT_SOURCE_PROJECT)).status).toBe('archived');
      expect(result.project).toMatchObject({ id: SHORTCUT_SOURCE_PROJECT, status: 'archived' });
      expect(result.operation).toMatchObject({ operation: 'project.archive' });
      expect(Object.keys(result.operation).sort()).toEqual(['actionId', 'createdAt', 'expiresAt', 'historyId', 'label', 'operation', 'revision']);
    },
  },
  restore_project: {
    input: { projectId: SHORTCUT_SOURCE_PROJECT, status: 'active' },
    mutates: true,
    prepare: async (harness) => {
      await harness.services.projects.archive(agent(['projects.write']), SHORTCUT_SOURCE_PROJECT);
    },
    verify: async (result, harness) => {
      expect(result.project.status).toBe('active');
      expect((await harness.services.projects.get(agent(['projects.read']), SHORTCUT_SOURCE_PROJECT)).status).toBe('active');
      expect(result.operation).toMatchObject({ operation: 'project.reactivate' });
    },
  },
  list_project_pages: {
    input: { projectId: PROJECT },
    verify: (result) => {
      // A root that has never configured a page has exactly Home, and Home is always on.
      expect(result.map((page: { kind: string }) => page.kind)).toEqual(['home']);
      expect(result[0].enabled).toBe(true);
    },
  },
  set_project_page_enabled: {
    input: { projectId: PROJECT, kind: 'reflections', enabled: true },
    mutates: true,
    verify: async (result, harness) => {
      expect(result.page).toMatchObject({ projectId: PROJECT, kind: 'reflections', enabled: true });
      const listed = await harness.services.pages.list(agent(['projects.read']), PROJECT);
      expect(listed.map(({ id }) => id)).toContain(result.page.id);
      // The first enable created the record, so it answers a `page.add` receipt — and the receipt
      // carries no payload: no page snapshot, no actor, nothing of the captured footprint.
      expect(result.operation).toMatchObject({ operation: 'page.add', label: 'Enabled the Reflections page' });
      expect(Object.keys(result.operation).sort()).toEqual([
        'actionId',
        'createdAt',
        'expiresAt',
        'historyId',
        'label',
        'operation',
        'revision',
      ]);
    },
  },
  get_project_archive: {
    input: { projectId: PROJECT },
    // Nonempty on purpose: a removed view (absent), removed prose (config) and a cascaded
    // container (owned content) prove the domain's projection reaches the agent unchanged.
    prepare: async (harness) => {
      const writer = agent(['projects.write', 'tasks.write']);
      await harness.services.sections.remove(writer, VIEW_SECTION);
      const notes = await harness.services.sections.add(writer, PROJECT, { type: 'markdown', config: { markdown: 'Keep me' } });
      await harness.services.sections.remove(writer, notes.section.id);
      const markdown = await harness.services.sections.add(writer, PROJECT, { type: 'markdown', config: { markdown: MARKDOWN_SOURCE } });
      await harness.services.sections.remove(writer, markdown.section.id);
      await harness.services.sections.remove(writer, TASK_CONTAINER);
    },
    verify: (result) => {
      expect(result.projectId).toBe(PROJECT);
      expect(result.root.id).toBe(PROJECT);
      const sections = result.items.filter((item: { kind: string }) => item.kind === 'section');
      expect(sections.map((item: { section: { id: string } }) => item.section.id)).not.toContain(VIEW_SECTION);
      expect(sections).toContainEqual(expect.objectContaining({ section: expect.objectContaining({ type: 'markdown', config: { markdown: 'Keep me' } }), recovery: { kind: 'config' } }));
      expect(sections).toContainEqual(expect.objectContaining({
        section: expect.objectContaining({ type: 'markdown', config: { markdown: MARKDOWN_SOURCE } }),
        recovery: { kind: 'config' },
      }));
      expect(sections).toContainEqual(
        expect.objectContaining({
          section: expect.objectContaining({ id: TASK_CONTAINER }),
          cascadeCount: expect.any(Number),
          recovery: expect.objectContaining({ kind: 'owned-content', ownedData: 'tasks' }),
        }),
      );
    },
  },
  get_project_journal: {
    input: { projectId: PROJECT },
    verify: (result) => {
      expect(result.projectId).toBe(PROJECT);
      expect(result.items).toEqual([]);
    },
  },
  list_tasks: {
    input: { projectId: PROJECT },
    verify: (result) => expect(result.length).toBeGreaterThan(0),
  },
  get_task: {
    input: { taskId: OPEN_TASK },
    verify: (result) => expect(result.title).toBe('Document the tool input schemas'),
  },
  create_task: {
    input: { projectId: PROJECT, title: 'Wire the MCP transport' },
    mutates: true,
    verify: async (result, harness) => {
      expect(result.task.title).toBe('Wire the MCP transport');
      expect((await harness.services.tasks.get(agent(['tasks.read']), result.task.id)).status).toBe('todo');
    },
  },
  update_task: {
    // A value the fixture does not already hold: `task-agent-schema` is `todo`/`medium`.
    input: { taskId: OPEN_TASK, priority: 'high' },
    mutates: true,
    verify: async (result, harness) => {
      expect(result.task.priority).toBe('high');
      expect((await harness.services.tasks.get(agent(['tasks.read']), OPEN_TASK)).priority).toBe('high');
    },
  },
  complete_task: {
    // Not `task-agent-deployment`: completing an already-done task is idempotent and
    // records nothing, so a case pointed at it would pass having done nothing at all.
    input: { taskId: OPEN_TASK },
    mutates: true,
    verify: async (result, harness) => {
      expect(result.task.status).toBe('done');
      expect(result.task.completedAt).toBeDefined();
      expect((await harness.services.tasks.get(agent(['tasks.read']), OPEN_TASK)).status).toBe('done');
    },
  },
  archive_task: {
    input: { taskId: OPEN_TASK },
    mutates: true,
    verify: async (result, harness) => {
      expect(result.task.archivedAt).toBeDefined();
      expect((await harness.services.tasks.get(agent(['tasks.read']), OPEN_TASK)).archivedAt).toBeDefined();
    },
  },
  restore_task: {
    input: { taskId: OPEN_TASK },
    mutates: true,
    prepare: async (harness) => {
      await harness.services.tasks.archive(agent(['tasks.write']), OPEN_TASK);
    },
    verify: async (result, harness) => {
      expect(result.task.archivedAt).toBeUndefined();
      expect((await harness.services.tasks.get(agent(['tasks.read']), OPEN_TASK)).archivedAt).toBeUndefined();
    },
  },
  list_reflections: {
    input: { projectId: OPS_PROJECT },
    verify: (result) => expect(result[0].title).toBe('Grants drift'),
  },
  add_reflection: {
    input: { projectId: PROJECT, body: 'The tool registry is easier to test than the transport.' },
    mutates: true,
    verify: async (result, harness) => {
      const listed = await harness.services.reflections.list(agent(['reflections.read']), PROJECT);
      expect(listed.map(({ id }) => id)).toContain(result.reflection.id);
    },
  },
  archive_reflection: {
    input: { reflectionId: 'reflection-agent-scope' },
    mutates: true,
    verify: async (result, harness) => {
      expect(result.reflection.archivedAt).toBeDefined();
      const reader = agent(['reflections.read']);
      const archived = await harness.services.reflections.list(reader, OPS_PROJECT, { includeArchived: true });
      expect(archived.find(({ id }) => id === result.reflection.id)?.archivedAt).toBeDefined();
      expect((await harness.services.reflections.list(reader, OPS_PROJECT)).map(({ id }) => id)).not.toContain(result.reflection.id);
    },
  },
  restore_reflection: {
    input: { reflectionId: 'reflection-agent-scope' },
    mutates: true,
    prepare: async (harness) => {
      await harness.services.reflections.archive(agent(['reflections.write']), 'reflection-agent-scope' as never);
    },
    verify: async (result, harness) => {
      expect(result.reflection.archivedAt).toBeUndefined();
      expect((await harness.services.reflections.list(agent(['reflections.read']), OPS_PROJECT))[0]?.archivedAt).toBeUndefined();
    },
  },
  list_sections: {
    input: { projectId: PROJECT },
    verify: async (result, harness) => {
      expect(result.map((section: { type: string }) => section.type)).toEqual([
        'markdown',
        'task-list',
        'recent-activity',
      ]);
      // An archived section has left the canvas, so it must leave the agent's view of the
      // canvas too — otherwise the agent and the person are looking at different projects.
      await harness.services.sections.remove(agent(['projects.write']), VIEW_SECTION);
      const after = await harness.registry.call('list_sections', { projectId: PROJECT }, agent(['projects.read']));
      expect((after as { id: string }[]).map(({ id }) => id)).not.toContain(VIEW_SECTION);
    },
  },
  create_section: {
    input: { projectId: PROJECT, type: 'markdown', config: { markdown: MARKDOWN_SOURCE }, position: 1 },
    mutates: true,
    verify: async (result, harness) => {
      expect(result).toMatchObject({ section: { projectId: PROJECT, type: 'markdown', position: 1, config: { markdown: MARKDOWN_SOURCE } }, operation: { operation: 'section.add' } });
      const listed = await harness.services.sections.list(agent(['projects.read']), PROJECT);
      expect(listed.find(({ id }) => id === result.section.id)?.position).toBe(1);
      expect(listed.find(({ id }) => id === result.section.id)?.config).toEqual({ markdown: MARKDOWN_SOURCE });
      expect(await harness.services.shortcuts.list(agent(['projects.read']), PROJECT, { pageId: SHORTCUT_DESTINATION_PAGE })).toMatchObject([
        { id: SEEDED_SHORTCUT, position: 4 },
      ]);
    },
  },
  move_section: {
    input: { sectionId: VIEW_SECTION, position: 0 },
    mutates: true,
    verify: async (result, harness) => {
      expect(result).toMatchObject({ section: { id: VIEW_SECTION, position: 0 }, operation: { operation: 'section.move' } });
      expect((await harness.services.sections.get(agent(['projects.read']), VIEW_SECTION)).position).toBe(0);
    },
  },
  update_section: {
    input: { sectionId: 'section-1', title: 'This week', config: { markdown: MARKDOWN_SOURCE } },
    mutates: true,
    prepare: async (harness) => {
      await harness.services.sections.add(agent(['projects.write']), PROJECT, {
        type: 'markdown', config: { markdown: 'Old source' },
      });
    },
    verify: async (result, harness) => {
      expect(result.section.title).toBe('This week');
      expect(result.section.config).toEqual({ markdown: MARKDOWN_SOURCE });
      const stored = await harness.services.sections.get(agent(['projects.read']), result.section.id);
      expect(stored.title).toBe('This week');
      expect(stored.config).toEqual({ markdown: MARKDOWN_SOURCE });
    },
  },
  remove_section: {
    // A view owns no rows; the ID-only container cascade and the rows it settles are asserted
    // in the domain, where the rule lives.
    input: { sectionId: VIEW_SECTION },
    mutates: true,
    verify: async (result, harness) => {
      // The archived section itself, not a bare id: the agent can see `archivedAt` and know
      // the operation is undoable. It arrives from `projects.write` alone, so the tool has
      // not acquired a hidden `projects.read` requirement by reading the record back.
      expect(result.section).toMatchObject({ id: VIEW_SECTION });
      expect(result.section.archivedAt).toBeDefined();
      // And a receipt with no inverse data in it: the history and action, its revision, what it undoes, and its window.
      expect(Object.keys(result.operation).sort()).toEqual(['actionId', 'createdAt', 'expiresAt', 'historyId', 'label', 'operation', 'revision']);
      const listed = await harness.services.sections.list(agent(['projects.read']), PROJECT);
      expect(listed.map(({ id }) => id)).not.toContain(VIEW_SECTION);
    },
  },
  restore_section: {
    input: { sectionId: CONTENT_SECTION },
    mutates: true,
    prepare: async (harness) => {
      await harness.services.sections.remove(agent(['projects.write']), CONTENT_SECTION as never);
    },
    verify: async (result, harness) => {
      expect(result.archivedAt).toBeUndefined();
      expect((await harness.services.sections.get(agent(['projects.read']), CONTENT_SECTION as never)).archivedAt).toBeUndefined();
    },
  },
  get_operation_history: {
    // The harness's ids are deterministic, so the removal below creates `history-1` and
    // `operation-1` — made by the same connection the success case reads with.
    input: { projectId: PROJECT },
    prepare: async (harness) => {
      await harness.services.sections.remove(agent(['projects.write']), VIEW_SECTION);
    },
    verify: (result) => {
      expect(result).toEqual({
        projectId: PROJECT, historyId: 'history-1', revision: 1,
        undo: { actionId: 'operation-1', operation: 'section.remove', label: expect.stringMatching(/^Removed the /), expiresAt: expect.any(String), blockedBy: null },
        redo: null, blockedBy: null,
      });
    },
  },
  undo_operation: {
    input: { historyId: 'history-1', actionId: 'operation-1', expectedRevision: 1 },
    mutates: true,
    grants: ['projects.write'],
    prepare: async (harness) => {
      await harness.services.sections.remove(agent(['projects.write']), VIEW_SECTION);
    },
    verify: async (result, harness) => {
      expect(result).toMatchObject({
        direction: 'undo', actionId: 'operation-1',
        result: { operation: 'section.remove', outcome: 'restored', section: { id: VIEW_SECTION } },
        summary: { revision: 2, undo: null, redo: { actionId: 'operation-1' } },
      });
      expect((await harness.services.sections.get(agent(['projects.read']), VIEW_SECTION)).archivedAt).toBeUndefined();
    },
  },
  redo_operation: {
    input: { historyId: 'history-1', actionId: 'operation-1', expectedRevision: 2 },
    mutates: true,
    grants: ['projects.write'],
    prepare: async (harness) => {
      const writer = agent(['projects.write']);
      await harness.services.sections.remove(writer, VIEW_SECTION);
      await harness.services.history.transition(writer, 'history-1' as never, { actionId: 'operation-1' as never, direction: 'undo', expectedRevision: 1 });
    },
    verify: async (result, harness) => {
      expect(result).toMatchObject({
        direction: 'redo', actionId: 'operation-1',
        result: { operation: 'section.remove', outcome: 'removed' },
        summary: { revision: 3, undo: { actionId: 'operation-1' }, redo: null },
      });
      const listed = await harness.services.sections.list(agent(['projects.read']), PROJECT);
      expect(listed.map(({ id }) => id)).not.toContain(VIEW_SECTION);
    },
  },
  list_section_shortcuts: {
    input: { projectId: PROJECT, pageId: SHORTCUT_DESTINATION_PAGE },
    verify: (result) => {
      expect(result).toEqual([
        expect.objectContaining({ id: SEEDED_SHORTCUT, sourceSectionId: SHORTCUT_SOURCE_SECTION }),
      ]);
      expect(result[0]).not.toHaveProperty('tasks');
    },
  },
  add_section_shortcut: {
    input: {
      projectId: PROJECT,
      pageId: SHORTCUT_DESTINATION_PAGE,
      sourceSectionId: SHORTCUT_SOURCE_SECTION,
      position: 1,
    },
    mutates: true,
    verify: async (result, harness) => {
      expect(result.shortcut).toMatchObject({ sourceSectionId: SHORTCUT_SOURCE_SECTION, sourcePageKind: 'work', position: 1 });
      expect(result.operation).toMatchObject({ operation: 'shortcut.add' });
      const shortcuts = await harness.services.shortcuts.list(agent(['projects.read']), PROJECT, {
        pageId: SHORTCUT_DESTINATION_PAGE,
      });
      expect(
        [...shortcuts].sort((a, b) => a.position - b.position).map(({ id, position }) => [id, position]),
      ).toEqual([
        [result.shortcut.id, 1],
        [SEEDED_SHORTCUT, 4],
      ]);
    },
  },
  remove_section_shortcut: {
    input: { shortcutId: SEEDED_SHORTCUT },
    mutates: true,
    verify: async (result, harness) => {
      // No placement to return, so the result names what it deleted and the receipt that undoes it.
      expect(result).toMatchObject({ shortcutId: SEEDED_SHORTCUT, projectId: PROJECT });
      expect(result.operation).toMatchObject({ operation: 'shortcut.remove' });
      expect(await harness.services.shortcuts.list(agent(['projects.read']), PROJECT)).toEqual([]);
      expect(await harness.services.sections.get(agent(['projects.read']), SHORTCUT_SOURCE_SECTION)).toBeDefined();
    },
  },
  search_workspace: {
    input: { query: 'deployment' },
    verify: (result) => {
      expect(result.query).toBe('deployment');
      expect(result.hits.map((hit: { id: string }) => hit.id)).toContain('task-agent-deployment');
    },
  },
  get_upcoming_work: {
    input: {},
    verify: (result) => {
      expect(result.days).toBe(7);
      for (const task of [...result.overdue, ...result.upcoming]) expect(TodoTaskOriginSchema.safeParse(task.origin).success).toBe(true);
      // `task-agent-triage` is due 2026-08-23, the day before the seed's simulated Monday.
      expect(result.overdue.map((task: { id: string }) => task.id)).toContain('task-agent-triage');
    },
  },
  get_project_todos: {
    input: { projectId: PROJECT },
    verify: (result) => {
      expect(result.projectId).toBe(PROJECT);
      // The seeded root's own work, plus the unit of work the harness hangs beneath it.
      const ids = result.items.map((item: any) => (item.kind === 'task' ? item.task.id : item.project.id));
      expect(ids).toContain(OPEN_TASK);
      expect(ids).toContain(SHORTCUT_SOURCE_PROJECT);
      // A projection, not a second owner: every row appears once, however many shortcut
      // placements point at the container holding it.
      expect(new Set(ids).size).toBe(ids.length);
    },
  },
  get_dashboard_context: {
    input: {},
    verify: (result) => {
      expect(result.today.date).toBe('2026-08-24');
      for (const task of [...result.today.overdue, ...result.today.dueToday, ...result.today.inProgress, ...result.upcoming.tasks, ...result.recentProgress.tasks]) expect(TodoTaskOriginSchema.safeParse(task.origin).success).toBe(true);
      expect(result.dailyDigest?.source).toBe('prototype');
      expect(result.dailyDigest?.lines.length).toBeGreaterThan(0);
    },
  },
  write_daily_digest: {
    input: { lines: ['Two tasks are overdue; start with the release notes.'] },
    mutates: true,
    verify: async (result, harness) => {
      expect(result).toMatchObject({ lines: ['Two tasks are overdue; start with the release notes.'], writtenAt: harness.clock.now().toISOString() });
      const dashboard = DashboardResultSchema.parse(await harness.registry.call('get_dashboard_context', {}, agent(['workspace.read'])));
      expect(dashboard.dailyDigest).toMatchObject({ source: 'agent', lines: ['Two tasks are overdue; start with the release notes.'] });
    },
  },
};

describe('get_dashboard_context under a failing AI provider (§24, §44)', () => {
  it('answers a null digest with every other field present and no provider text', async () => {
    const { registry } = buildHarness({
      ai: {
        generateDailyDigest: () => Promise.reject(new Error('provider endpoint https://ai.example refused key sk-secret')),
        generateProjectSummary: () => Promise.reject(new Error('unused')),
      },
    });

    const result = DashboardResultSchema.parse(await registry.call('get_dashboard_context', {}, agent(['workspace.read'])));

    expect(result.dailyDigest).toBeNull();
    expect(result.today.date).toBe('2026-08-24');
    expect(result.activeProjects.length).toBeGreaterThan(0);
    expect(result.funFact.length).toBeGreaterThan(0);
    expect(JSON.stringify(result)).not.toMatch(/sk-secret|ai\.example|provider endpoint/);
  });

  it('tells the agent when the digest is null, and that an agent-written one may be its own (Slice 88)', () => {
    const { registry } = buildHarness();
    const description = registry.list().find(({ name }) => name === 'get_dashboard_context')?.description;
    expect(description).toContain('null only when the built-in summary failed');
    expect(description).toContain('possibly you, with write_daily_digest');
  });
});

describe('an archived root’s derived reads over MCP (Slice 79, Q7)', () => {
  it('answers no rows, only the hiddenItemCount a restore would show, on get_project_todos and get_project_journal', async () => {
    const { registry, services } = buildHarness();
    const reader = agent(['projects.read', 'tasks.read', 'reflections.read']);
    const todos = (await registry.call('get_project_todos', { projectId: OPS_PROJECT }, reader)) as { items: unknown[] };
    const journal = (await registry.call('get_project_journal', { projectId: OPS_PROJECT }, reader)) as { items: unknown[] };
    expect(todos).not.toHaveProperty('hiddenItemCount');
    expect(journal).not.toHaveProperty('hiddenItemCount');
    expect(todos.items.length).toBeGreaterThan(0);
    expect(journal.items.length).toBeGreaterThan(0);

    await services.projects.archive(user(), OPS_PROJECT);

    expect(await registry.call('get_project_todos', { projectId: OPS_PROJECT }, reader)).toEqual({
      projectId: OPS_PROJECT,
      items: [],
      hiddenItemCount: todos.items.length,
    });
    expect(await registry.call('get_project_journal', { projectId: OPS_PROJECT }, reader)).toEqual({
      projectId: OPS_PROJECT,
      items: [],
      hiddenItemCount: journal.items.length,
    });
  });

  it('says so in both descriptions', () => {
    const { registry } = buildHarness();
    for (const name of ['get_project_todos', 'get_project_journal']) {
      expect(registry.list().find((tool) => tool.name === name)?.description).toContain('hiddenItemCount');
    }
  });
});

describe('a group archive over MCP (Slice 80, R11)', () => {
  const tree = async ({ services }: ReturnType<typeof buildHarness>) => {
    const base = { workspaceId: user().workspaceId };
    const root = (await services.projects.create(user(), { ...base, kind: 'root', name: 'Group root' })).project;
    const kitchen = (await services.projects.create(user(), { ...base, kind: 'subproject', parentProjectId: root.id, name: 'Kitchen', status: 'active' })).project;
    const cabinets = (await services.projects.create(user(), { ...base, kind: 'subproject', parentProjectId: kitchen.id, name: 'Cabinets', status: 'on_hold' })).project;
    return { root, kitchen, cabinets };
  };
  const writer = () => agent(['projects.read', 'projects.write']);

  it('archive_project without ids refuses and names the workstreams; with them it answers cascaded', async () => {
    const harness = buildHarness();
    const { root, kitchen, cabinets } = await tree(harness);

    await expect(harness.registry.call('archive_project', { projectId: root.id }, writer())).rejects.toThrow(`"Kitchen" [${kitchen.id}], "Cabinets" [${cabinets.id}]`);

    const result = (await harness.registry.call('archive_project', { projectId: root.id, archiveWorkstreamIds: [kitchen.id, cabinets.id] }, writer())) as { operation: { label: string }; cascaded: { id: string }[] };
    expect(result.cascaded.map(({ id }) => id)).toEqual([kitchen.id, cabinets.id]);
    expect(result.operation.label).toBe('Archived "Group root" and 2 workstreams');
  });

  it('a plain archive_project still answers no cascaded, and update_project carries the input through its shared schema', async () => {
    const harness = buildHarness();
    const { root, kitchen, cabinets } = await tree(harness);

    expect(await harness.registry.call('archive_project', { projectId: cabinets.id }, writer())).not.toHaveProperty('cascaded');
    const updated = (await harness.registry.call('update_project', { projectId: root.id, status: 'archived', archiveWorkstreamIds: [kitchen.id] }, writer())) as { cascaded: { id: string }[] };
    expect(updated.cascaded.map(({ id }) => id)).toEqual([kitchen.id]);
  });

  it('restore_project brings the group back at its recorded statuses, and lists count it first', async () => {
    const harness = buildHarness();
    const { root, kitchen, cabinets } = await tree(harness);
    await harness.registry.call('archive_project', { projectId: root.id, archiveWorkstreamIds: [kitchen.id, cabinets.id] }, writer());

    const listed = (await harness.registry.call('list_archived_projects', {}, writer())) as { items: { project: { id: string }; cascadeCount?: number }[] };
    expect(listed.items.find(({ project }) => project.id === root.id)?.cascadeCount).toBe(2);
    expect(listed.items.map(({ project }) => project.id)).not.toContain(kitchen.id);

    const restored = (await harness.registry.call('restore_project', { projectId: root.id, status: 'planning' }, writer())) as { project: { status: string }; cascaded: { id: string; status: string }[] };
    expect(restored.project.status).toBe('planning');
    expect(restored.cascaded.map(({ status }) => status)).toEqual(['active', 'on_hold']);
  });

  it('says so in the descriptions it changed', () => {
    const { registry } = buildHarness();
    const describes = (name: string) => registry.list().find((tool) => tool.name === name)?.description;
    expect(describes('archive_project')).toContain('archiveWorkstreamIds');
    expect(describes('update_project')).toContain('archiveWorkstreamIds');
    expect(describes('restore_project')).toContain('at the status it recorded');
    expect(describes('list_archived_projects')).toContain('cascadeCount');
    expect(describes('get_project_archive')).toContain('cascadeCount');
    expect(describes('undo_operation')).toContain('recorded group');
  });
});

describe('agent-facing workstream vocabulary (§26, §54)', () => {
  it('defines workstream with the unchanged subproject kind and avoids retired prose', () => {
    const { registry } = buildHarness();
    for (const name of ['create_project', 'get_project']) {
      expect(registry.list().find((tool) => tool.name === name)?.description).toContain('kind "subproject" is a workstream');
    }
    for (const tool of registry.list()) {
      const prose = tool.description;
      expect(prose).not.toMatch(/sub-project|units? of work/i);
    }
  });
});

describe('shortcuts on a workstream Work canvas over MCP (Slice 65)', () => {
  const WORK_PAGE = SHORTCUT_SOURCE_PAGE;
  const minimal = () => agent(['projects.read', 'projects.write']);

  it('adds, lists, removes and undoes on a workstream with only projects.read and projects.write', async () => {
    const { registry } = buildHarness();
    const added = (await registry.call(
      'add_section_shortcut',
      { projectId: SHORTCUT_SOURCE_PROJECT, pageId: WORK_PAGE, sourceSectionId: CONTENT_SECTION },
      minimal(),
    )) as { shortcut: { id: string; pageId: string }; operation: { historyId: string; actionId: string; revision: number } };
    expect(added.shortcut.pageId).toBe(WORK_PAGE);

    const listed = (await registry.call('list_section_shortcuts', { projectId: SHORTCUT_SOURCE_PROJECT }, minimal())) as { id: string }[];
    expect(listed.map(({ id }) => id)).toEqual([added.shortcut.id]);

    const undone = (await registry.call(
      'undo_operation',
      { historyId: added.operation.historyId, actionId: added.operation.actionId, expectedRevision: added.operation.revision },
      minimal(),
    )) as { result: { operation: string; outcome: string } };
    expect(undone.result).toMatchObject({ operation: 'shortcut.add', outcome: 'removed' });

    const again = (await registry.call(
      'add_section_shortcut',
      { projectId: SHORTCUT_SOURCE_PROJECT, pageId: WORK_PAGE, sourceSectionId: CONTENT_SECTION },
      minimal(),
    )) as { shortcut: { id: string } };
    await expect(registry.call('remove_section_shortcut', { shortcutId: again.shortcut.id }, minimal())).resolves.toMatchObject({
      projectId: SHORTCUT_SOURCE_PROJECT,
      pageId: WORK_PAGE,
    });
    expect(await registry.call('list_section_shortcuts', { projectId: SHORTCUT_SOURCE_PROJECT }, minimal())).toEqual([]);
  });

  it('refuses add_section_shortcut on a workstream with projects.read alone, writing nothing', async () => {
    const { registry, store } = buildHarness();
    const before = store.snapshot();

    await expect(
      registry.call('add_section_shortcut', { projectId: SHORTCUT_SOURCE_PROJECT, pageId: WORK_PAGE, sourceSectionId: CONTENT_SECTION }, agent(['projects.read'])),
    ).rejects.toBeInstanceOf(PermissionDeniedError);
    expect(store.snapshot()).toEqual(before);
  });

  it('no longer describes shortcuts as Home-only', () => {
    const { registry } = buildHarness();
    for (const name of ['list_section_shortcuts', 'add_section_shortcut', 'remove_section_shortcut', 'undo_operation']) {
      const description = registry.list().find((tool) => tool.name === name)!.description;
      expect(description).not.toMatch(/root project’s Home page|destination Home page|Home shortcut/);
    }
    expect(registry.list().find((tool) => tool.name === 'add_section_shortcut')!.description).toContain('Work canvas');
  });
});

describe('every §54 tool, on its success and permission-denied paths', () => {
  let harness: ReturnType<typeof buildHarness>;

  // A fresh store per case: `persistCalls` is a running counter, and the write cases leave
  // entities behind that a later read case would otherwise see.
  beforeEach(() => {
    harness = buildHarness();
  });

  it('has a contract case for every registered tool, and no case for a tool that is gone', () => {
    const registered = buildHarness()
      .registry.list()
      .map(({ name }) => name);

    expect(registered.filter((name) => !(name in CASES))).toEqual([]);
    // The other direction too: a renamed or deleted tool would otherwise leave its case
    // sitting here unused and unnoticed.
    expect(Object.keys(CASES).filter((name) => !registered.includes(name))).toEqual([]);
  });

  for (const tool of buildHarness().registry.list()) {
    const testCase = CASES[tool.name]!;

    describe(tool.name, () => {
      /**
       * The minimal grant, deliberately. A "sufficient" grant would pair with the denial
       * case to prove the declared permission *necessary* and never *sufficient* — a tool
       * whose service happened to assert a second permission would pass both halves. This
       * is the assertion that would have caught `search_workspace` needing three grants.
       */
      const required = testCase.grants ?? requiredPermissions(tool);

      it(`succeeds with ${required.join(' + ')} alone`, async () => {
        await testCase.prepare?.(harness);
        const result = await harness.registry.call(tool.name, testCase.input, agent([...required]));

        await testCase.verify(result, harness);
      });

      it(testCase.mutates === true ? 'persists its change' : 'writes nothing', async () => {
        await testCase.prepare?.(harness);
        const before = harness.store.persistCalls;

        await harness.registry.call(tool.name, testCase.input, agent([...required]));

        expect(harness.store.persistCalls > before).toBe(testCase.mutates === true);
      });

      /**
       * **Each** declared grant, one at a time. A tool that needs two of them — §54's derived
       * pages — has to be refused for either missing one, and refused *outright*: the store
       * assertion below is what says it did not answer with the half it was allowed to read.
       */
      for (const permission of tool.permissionsByFamily === true ? [] : required) {
        it(`is denied without ${permission}, however much else the connection holds`, async () => {
          const grant = ALL_PERMISSIONS.filter((candidate) => candidate !== permission) as AgentPermission[];

          await expect(harness.registry.call(tool.name, testCase.input, agent(grant))).rejects.toThrow(
            expect.objectContaining({
              name: 'PermissionDeniedError',
              permission,
              connectionId: 'agent-claude',
            }),
          );
          expect(harness.store.persistCalls).toBe(0);
        });
      }
    });
  }

  it('denies a connection holding nothing at all', async () => {
    await expect(harness.registry.call('list_tasks', {}, agent())).rejects.toThrow(PermissionDeniedError);
  });

  it('rejects retired removal policy fields before touching the section', async () => {
    const harness = buildHarness();
    const before = harness.store.snapshot();

    // The strict schema, not a permission or rule error, is what refuses the retired field.
    await expect(
      harness.registry.call('remove_section', { sectionId: VIEW_SECTION, policy: 'cascade' }, agent(['projects.write'])),
    ).rejects.toThrow(expect.objectContaining({
      name: 'ZodError',
      issues: [expect.objectContaining({ code: 'unrecognized_keys', keys: ['policy'] })],
    }));

    expect(harness.store.snapshot()).toEqual(before);
  });

  it('refuses a retired Rich Text create through the domain, writing nothing (Slice 63)', async () => {
    const harness = buildHarness();
    const before = harness.store.snapshot();

    await expect(
      harness.registry.call('create_section', { projectId: PROJECT, type: 'rich-text', config: { text: 'Old' } }, agent(['projects.write'])),
    ).rejects.toThrow(expect.objectContaining({ name: 'DomainRuleError', message: expect.stringMatching(/retired.*Markdown/) }));
    // The grant is still checked first: a reader is refused for permission, not for the type.
    await expect(
      harness.registry.call('create_section', { projectId: PROJECT, type: 'rich-text' }, agent(['projects.read'])),
    ).rejects.toThrow(PermissionDeniedError);

    expect(harness.store.snapshot()).toEqual(before);
  });

  it('create_section refuses sub-projects through the domain, writing nothing (Slice 66)', async () => {
    const harness = buildHarness();
    const before = harness.store.snapshot();
    await expect(harness.registry.call('create_section', { projectId: PROJECT, type: 'sub-projects' }, agent(['projects.write'])))
      .rejects.toThrow(expect.objectContaining({ name: 'DomainRuleError', message: expect.stringMatching(/retired.*workstream/) }));
    await expect(harness.registry.call('create_section', { projectId: PROJECT, type: 'sub-projects' }, agent(['projects.read'])))
      .rejects.toThrow(PermissionDeniedError);
    expect(harness.store.snapshot()).toEqual(before);
  });

  it('refuses a Markdown config with a key Markdown does not take, on create and update, writing nothing (Slice 64)', async () => {
    const harness = buildHarness();
    const writer = agent(['projects.write']);
    const { section } = SectionAddResultSchema.parse(await harness.registry.call('create_section', { projectId: PROJECT, type: 'markdown', config: { markdown: '# Notes' } }, writer));
    const before = harness.store.snapshot();
    const refusal = expect.objectContaining({ name: 'DomainRuleError', message: expect.stringMatching(/does not take "summary"/) });

    await expect(
      harness.registry.call('create_section', { projectId: PROJECT, type: 'markdown', config: { markdown: 'x', summary: 'y' } }, writer),
    ).rejects.toThrow(refusal);
    await expect(
      harness.registry.call('update_section', { sectionId: section.id, config: { markdown: 'x', summary: 'y' } }, writer),
    ).rejects.toThrow(refusal);

    expect(harness.store.snapshot()).toEqual(before);
  });
});

/**
 * MCP carries a refusal's message and nothing else, so an agent tells history refusals apart by
 * the reason token each message starts with (docs/decisions/2026-09-operation-history-scope.md).
 */
describe('task reopening over MCP', () => {
  it('update_task reopens a done task with tasks.write and records it in the owner’s history', async () => {
    const harness = buildHarness();
    const tasker = agent(['tasks.write']);
    const completed = TaskWriteResultSchema.parse(await harness.registry.call('complete_task', { taskId: OPEN_TASK }, tasker));
    expect(completed.task.completedAt).toBeDefined();
    const before = harness.store.persistCalls;

    const reopened = TaskWriteResultSchema.parse(await harness.registry.call('update_task', { taskId: OPEN_TASK, status: 'todo' }, tasker));

    expect(reopened.task).toMatchObject({ id: OPEN_TASK, projectId: PROJECT, status: 'todo' });
    expect(reopened.task).not.toHaveProperty('completedAt');
    expect(reopened.operation).toMatchObject({ operation: 'task.update', label: `Updated "${completed.task.title}"` });
    expect(harness.store.persistCalls).toBe(before + 1);
    expect(harness.store.snapshot().tasks.find(({ id }) => id === OPEN_TASK)).toEqual(reopened.task);
    expect(harness.store.snapshot().activityEvents.at(-1)).toMatchObject({ action: 'task.updated', entityId: OPEN_TASK, actor: 'agent' });
    const history = OperationHistorySummarySchema.parse(await harness.registry.call('get_operation_history', { projectId: PROJECT }, agent(['projects.read'])));
    expect(history.undo).toMatchObject({ actionId: reopened.operation!.actionId, operation: 'task.update' });
    expect(history.historyId).toBe(reopened.operation!.historyId);
    // The generic update_task grant loop above already proves missing tasks.write refuses without persistence.
  });
});

describe('undo_operation and redo_operation refusals, as an agent sees them', () => {
  const writer = () => agent(['projects.read', 'projects.write']);
  const removed = async (harness: ReturnType<typeof buildHarness>) =>
    ((await harness.registry.call('remove_section', { sectionId: VIEW_SECTION }, writer())) as {
      operation: { historyId: string; actionId: string; revision: number };
    }).operation;

  it('a replayed Undo refuses as history_revision_stale and executes nothing a second time', async () => {
    const harness = buildHarness();
    const { historyId, actionId, revision } = await removed(harness);
    await harness.registry.call('undo_operation', { historyId, actionId, expectedRevision: revision }, writer());
    const before = harness.store.snapshot();

    await expect(harness.registry.call('undo_operation', { historyId, actionId, expectedRevision: revision }, writer())).rejects.toThrow(
      /^history_revision_stale: /,
    );
    expect(harness.store.snapshot()).toEqual(before);
  });

  it('an older action refuses as history_not_next, and the chain undoes and redoes in order', async () => {
    const harness = buildHarness();
    const added = (await harness.registry.call('create_section', { projectId: PROJECT, type: 'progress' }, writer())) as {
      section: { id: string }; operation: { historyId: string; actionId: string };
    };
    const updated = ((await harness.registry.call('update_section', { sectionId: added.section.id, title: 'Renamed' }, writer())) as {
      operation: { actionId: string; revision: number };
    }).operation;

    await expect(harness.registry.call('undo_operation', {
      historyId: added.operation.historyId, actionId: added.operation.actionId, expectedRevision: updated.revision,
    }, writer())).rejects.toThrow(/^history_not_next: /);

    const read = async () => (await harness.registry.call('get_operation_history', { projectId: PROJECT }, writer())) as {
      historyId: string; revision: number; undo: { actionId: string } | null; redo: { actionId: string } | null;
    };
    for (const direction of ['undo', 'undo', 'redo', 'redo'] as const) {
      const summary = await read();
      await harness.registry.call(direction === 'undo' ? 'undo_operation' : 'redo_operation', {
        historyId: summary.historyId, actionId: summary[direction]!.actionId, expectedRevision: summary.revision,
      }, writer());
    }
    expect(await read()).toMatchObject({ undo: { actionId: updated.actionId }, redo: null });
  });

  it('answers not-found for a history another connection of the same person owns', async () => {
    const harness = buildHarness();
    const { historyId, actionId, revision } = await removed(harness);
    const otherConnection = { ...writer(), agentConnectionId: 'agent-other' } as ReturnType<typeof agent>;

    await expect(harness.registry.call('undo_operation', { historyId, actionId, expectedRevision: revision }, otherConnection)).rejects.toThrow(
      expect.objectContaining({ name: 'EntityNotFoundError' }),
    );
    expect(await harness.registry.call('get_operation_history', { projectId: PROJECT }, otherConnection)).toMatchObject({ historyId: null });
  });

  it('a task edit under an archived section refuses as history_conflict naming it, and succeeds after restore_section', async () => {
    const harness = buildHarness();
    const tasker = agent(['projects.read', 'tasks.write']);
    const edited = (await harness.registry.call('update_task', { taskId: OPEN_TASK, title: 'Renamed by the agent' }, tasker)) as {
      operation: { historyId: string; actionId: string };
    };
    const undo = async () => {
      const summary = (await harness.registry.call('get_operation_history', { projectId: PROJECT }, tasker)) as { revision: number };
      return harness.registry.call('undo_operation', {
        historyId: edited.operation.historyId, actionId: edited.operation.actionId, expectedRevision: summary.revision,
      }, tasker);
    };
    await harness.registry.call('remove_section', { sectionId: TASK_CONTAINER }, user());
    const before = harness.store.snapshot();

    const refusal = undo();
    await expect(refusal).rejects.toThrow(/^history_conflict: /);
    await expect(refusal).rejects.toThrow(new RegExp(`archived-subject: section .*\\[${TASK_CONTAINER}\\]`));
    await expect(refusal).rejects.toThrow('restore its previous state, then retry');
    expect(harness.store.snapshot()).toEqual(before);

    await harness.registry.call('restore_section', { sectionId: TASK_CONTAINER }, user());
    await undo();
    expect(harness.store.snapshot().tasks.find((task) => task.id === OPEN_TASK)).toMatchObject({ title: 'Document the tool input schemas' });
  });

  it('a completed task archived by another actor gives text repair guidance before Redo', async () => {
    const harness = buildHarness();
    const tasker = agent(['projects.read', 'tasks.write']);
    const completed = (await harness.registry.call('complete_task', { taskId: OPEN_TASK }, tasker)) as {
      operation: { historyId: string; actionId: string; revision: number };
    };
    const { historyId, actionId, revision } = completed.operation;
    await harness.registry.call('undo_operation', { historyId, actionId, expectedRevision: revision }, tasker);
    await harness.registry.call('archive_task', { taskId: OPEN_TASK }, user());
    const before = harness.store.snapshot();
    const summary = (await harness.registry.call('get_operation_history', { projectId: PROJECT }, tasker)) as { revision: number };
    const redo = () => harness.registry.call('redo_operation', { historyId, actionId, expectedRevision: summary.revision }, tasker);
    await expect(redo()).rejects.toThrow(/^history_conflict: /);
    await expect(redo()).rejects.toThrow('restore its previous state, then retry');
    expect(harness.store.snapshot()).toEqual(before);
    await harness.registry.call('restore_task', { taskId: OPEN_TASK }, user());
    await redo();
    expect(harness.store.snapshot().tasks.find((task) => task.id === OPEN_TASK)).toMatchObject({ status: 'done', completedAt: expect.any(String) });
  });

  it('rejects the retired undoId input and any unknown field', async () => {
    const harness = buildHarness();
    const { historyId, actionId, revision } = await removed(harness);

    await expect(harness.registry.call('undo_operation', { undoId: 'undo-1' }, writer())).rejects.toThrow();
    await expect(harness.registry.call('redo_operation', { historyId, actionId, expectedRevision: revision, direction: 'undo' }, writer())).rejects.toThrow();
  });

  it('undo/redo/summary tools declare their own grants', () => {
    const tools = buildHarness().registry.list();
    const declared = (name: string) => toolPermission(tools.find((tool) => tool.name === name)!);

    // The read is an ordinary static tool.
    expect(declared('get_operation_history')).toEqual({ kind: 'static', permission: 'projects.read', permissions: ['projects.read'] });

    // The two transitions publish the namespaced family map **instead of** the singular and
    // conjunctive keys, because their grant comes from the stored action's family: a singular key
    // would name one of five and a plural one would claim all of them are needed.
    for (const name of ['undo_operation', 'redo_operation']) {
      const declaration = declared(name);
      expect(declaration).toEqual({
        kind: 'family',
        families: {
          section: 'projects.write',
          task: 'tasks.write',
          reflection: 'reflections.write',
          // A placement is part of the destination canvas, so it shares the canvas grant while
          // staying its own family name. A page is a property of that canvas's root, so it does
          // too — reversing a toggle, or the enable that created the tab, needs no row grant.
          shortcut: 'projects.write',
          page: 'projects.write',
          // An existing project's update, archive and reactivation reverse on the grant that wrote them.
          project: 'projects.write',
        },
      });
      expect(declaration).not.toHaveProperty('permission');
      expect(declaration).not.toHaveProperty('permissions');
    }
  });
});

describe('project creation history over MCP', () => {
  it('answers a creation receipt, supports the absent-project Redo summary, and checks the stored family grant first', async () => {
    const harness = buildHarness();
    const creator = agent(['projects.read', 'projects.write']);
    const created = (await harness.registry.call(
      'create_project',
      { kind: 'root', name: 'Undoable root' },
      creator,
    )) as { project: { id: string; name: string }; operation: { operation: string; historyId: string; actionId: string; revision: number } };

    expect(created.project).toMatchObject({ name: 'Undoable root' });
    expect(created.operation).toMatchObject({ operation: 'project.add', revision: 1 });
    const undone = (await harness.registry.call('undo_operation', {
      historyId: created.operation.historyId,
      actionId: created.operation.actionId,
      expectedRevision: created.operation.revision,
    }, creator)) as { summary: { historyId: string; revision: number; redo: { actionId: string; operation: string } | null } };
    expect(undone.summary.redo).toMatchObject({ actionId: created.operation.actionId, operation: 'project.add' });
    await expect(harness.registry.call('get_project', { projectId: created.project.id }, creator)).rejects.toMatchObject({ name: 'EntityNotFoundError' });

    const otherConnection = { ...creator, agentConnectionId: 'agent-other' } as ReturnType<typeof agent>;
    await expect(harness.registry.call('get_operation_history', { projectId: created.project.id }, otherConnection)).rejects.toMatchObject({ name: 'EntityNotFoundError' });

    const redone = (await harness.registry.call('redo_operation', {
      historyId: undone.summary.historyId,
      actionId: undone.summary.redo!.actionId,
      expectedRevision: undone.summary.revision,
    }, creator)) as { result: { operation: string; outcome: string; project: { id: string } } };
    expect(redone.result).toMatchObject({
      operation: 'project.add',
      outcome: 'reapplied',
      project: { id: created.project.id },
    });
    expect(await harness.services.projects.get(creator, created.project.id as never)).toMatchObject({ id: created.project.id });

    const readOnly = agent(['projects.read']);
    const refusal = await harness.registry.call('undo_operation', {
      historyId: created.operation.historyId,
      actionId: created.operation.actionId,
      expectedRevision: undone.summary.revision + 1,
    }, readOnly).then(() => null, (error: unknown) => error);
    expect(refusal).toMatchObject({ name: 'PermissionDeniedError', permission: 'projects.write' });
    expect(refusal).not.toHaveProperty('details');
  });
});

/**
 * **Each family, each direction, under its own minimal grant** (Slice 36;
 * docs/decisions/2026-09-operation-family-permissions.md).
 *
 * The generic suite above cannot express this: it pairs one declared grant list with one denial, and
 * these two tools have three. Here each family's action is recorded, then run in both directions
 * with exactly that family's grant, and refused outright with each of the other two — which is the
 * assertion that a caller's input cannot choose the grant, because the input is identical in both
 * halves and only the connection differs.
 */
describe('undo_operation and redo_operation — one grant per operation family', () => {
  const FAMILIES: readonly { family: string; grant: AgentPermission; record: (harness: ReturnType<typeof buildHarness>) => Promise<{ historyId: string; actionId: string; revision: number }> }[] = [
    {
      family: 'section',
      grant: 'projects.write',
      record: async (harness) => {
        const { operation } = await harness.services.sections.remove(agent(['projects.write']), VIEW_SECTION);
        return operation;
      },
    },
    {
      family: 'task',
      grant: 'tasks.write',
      record: async (harness) => {
        const { operation } = await harness.services.tasks.create(agent(['tasks.write']), {
          projectId: PROJECT as never,
          title: 'A task with a receipt',
        });
        return operation;
      },
    },
    {
      family: 'reflection',
      grant: 'reflections.write',
      record: async (harness) => {
        const { operation } = await harness.services.reflections.create(agent(['reflections.write']), {
          projectId: PROJECT as never,
          body: 'A reflection with a receipt',
        });
        return operation;
      },
    },
  ];

  const OTHER_GRANTS: readonly AgentPermission[] = ['projects.write', 'tasks.write', 'reflections.write'];

  for (const { family, grant, record } of FAMILIES) {
    it(`runs a ${family} action in both directions with ${grant} alone`, async () => {
      const harness = buildHarness();
      const { historyId, actionId, revision } = await record(harness);
      const only = agent([grant]);

      const undone = (await harness.registry.call('undo_operation', { historyId, actionId, expectedRevision: revision }, only)) as {
        direction: string;
        summary: { revision: number };
      };
      expect(undone.direction).toBe('undo');
      // The summary every transition returns is what a write-only connection chains from: it never
      // calls `get_operation_history`, which would need `projects.read` it does not hold.
      const redone = (await harness.registry.call(
        'redo_operation',
        { historyId, actionId, expectedRevision: undone.summary.revision },
        only,
      )) as { direction: string };
      expect(redone.direction).toBe('redo');
    });

    for (const wrong of OTHER_GRANTS.filter((candidate) => candidate !== grant)) {
      it(`refuses a ${family} action for a connection holding only ${wrong}`, async () => {
        const harness = buildHarness();
        const { historyId, actionId, revision } = await record(harness);
        const before = harness.store.snapshot();

        const refusal = await harness.registry
          .call('undo_operation', { historyId, actionId, expectedRevision: revision }, agent([wrong, 'projects.read']))
          .then(() => null, (error: unknown) => error);

        expect(refusal).toBeInstanceOf(PermissionDeniedError);
        // Nothing read back to the caller, and nothing written: a forbidden transition discloses
        // neither the revision nor the label of what it would have run.
        expect(refusal).not.toHaveProperty('details');
        expect(harness.store.snapshot()).toEqual(before);
      });
    }
  }
});

describe('remove_section lost-receipt recovery over the registry', () => {
  it('returns the exact outstanding receipt in refusal text and discloses none to another connection', async () => {
    const harness = buildHarness();
    const actor = agent(['projects.write']);
    const removed = (await harness.registry.call('remove_section', { sectionId: VIEW_SECTION }, actor)) as {
      operation: { historyId: string; actionId: string; expiresAt: string };
    };
    const beforeRepeat = harness.store.snapshot();
    let refusal: unknown;
    try {
      await harness.registry.call('remove_section', { sectionId: VIEW_SECTION }, actor);
    } catch (error) {
      refusal = error;
    }

    expect(refusal).toBeInstanceOf(Error);
    expect((refusal as Error).message).toMatch(/^section_already_removed:/);
    expect((refusal as Error).message).toContain(removed.operation.historyId);
    expect((refusal as Error).message).toContain(removed.operation.actionId);
    expect((refusal as Error).message).toContain(removed.operation.expiresAt);
    expect(harness.store.snapshot()).toEqual(beforeRepeat);

    const otherConnection = { ...actor, agentConnectionId: 'agent-other' } as typeof actor;
    await expect(
      harness.registry.call('remove_section', { sectionId: VIEW_SECTION }, otherConnection),
    ).rejects.toThrow(expect.objectContaining({ name: 'EntityNotFoundError' }));
  });

  it('documents when a section may be deleted and how the same connection recovers a lost receipt', () => {
    const harness = buildHarness();
    const remove = harness.registry.list().find(({ name }) => name === 'remove_section');

    expect(remove?.description).toContain('Disposable views');
    expect(remove?.description).toContain('same connection');
    expect(remove?.description).toContain('expiresAt');
  });
});
