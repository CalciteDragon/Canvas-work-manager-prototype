import type { AgentConnectionSetup } from '@cwm/contracts';
import { AgentConnectionSetupSchema, ArchivedProjectsResultSchema, DashboardResultSchema, IdentitySchema, ProgressResultSchema, ProjectArchiveResultSchema, ProjectCompletedWorkResultSchema, ProjectJournalResultSchema, ProjectPageWriteResultSchema, ProjectWriteResultSchema, ProjectTodosResultSchema, ProjectSectionSchema, PrototypeDocumentSchema, ReflectionSchema, ReflectionWriteResultSchema, ResolvedSectionShortcutSchema, SCHEMA_VERSION, ProjectSchema, SectionAddResultSchema, SectionAlreadyRemovedDetailsSchema, SectionRemovalResultSchema, SectionShortcutAddResultSchema, SectionShortcutRemovalResultSchema, SectionShortcutWriteResultSchema, SectionWriteResultSchema, ShortcutSourceSchema, TaskSchema, TaskWriteResultSchema, TimelineResultSchema, OperationHistoryRefusalDetailsSchema, OperationHistorySummarySchema, OperationHistoryTransitionResultSchema } from '@cwm/contracts';
import { ActivityService, AgentConnectionService, ArchivedProjectsService, DashboardService, OperationHistoryService, ProgressService, ProjectArchiveService, ProjectJournalService, ProjectTodosService, PrototypeAIProvider, PrototypeClock, PrototypeIdGenerator, ProjectPageService, ProjectService, ReflectionService, RepositoryOperationRecorder, SectionService, SectionShortcutService, TaskService, TimelineService } from '@cwm/domain';
import {
  InMemoryDataStore,
  JsonActivityRepository,
  JsonAgentConnectionRepository,
  JsonMilestoneRepository,
  JsonDailyDigestRepository,
  JsonOperationActionRepository,
  JsonOperationHistoryRepository,
  JsonProjectPageRepository,
  JsonProjectRepository,
  JsonReflectionRepository,
  JsonSectionRepository,
  JsonSectionShortcutRepository,
  JsonTaskRepository,
  JsonUserRepository,
  unitOfWorkFor,
} from '@cwm/repositories';
import { PERSONAS, buildSeed } from '@cwm/prototype-data';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import { resolveRoute, type RouteTable } from '../router.ts';
import { createApiRoutes } from './routes.ts';
import { PrototypeAgentAuthenticator } from '../auth/prototype-agent-authenticator.ts';
import { JsonDataStore, type DataStore } from '@cwm/repositories';

const at = '2026-08-01T16:00:00.000Z';

const project = (id: string, workspaceId: unknown) =>
  PrototypeDocumentSchema.shape.projects.element.parse({
    id,
    workspaceId,
    kind: 'root',
    name: `Project ${id}`,
    status: 'active',
    projectLayoutMode: 'flow',
    createdAt: at,
    updatedAt: at,
  });

const homePage = (projectId: string) =>
  PrototypeDocumentSchema.shape.projectPages.element.parse({
    id: `page-${projectId}`,
    projectId,
    kind: 'home',
    enabled: true,
    createdAt: at,
    updatedAt: at,
  });

const workPage = (projectId: string) =>
  PrototypeDocumentSchema.shape.projectPages.element.parse({
    id: `page-${projectId}`,
    projectId,
    kind: 'work',
    enabled: true,
    createdAt: at,
    updatedAt: at,
  });

const subproject = (id: string, parentProjectId: string, status: string) =>
  PrototypeDocumentSchema.shape.projects.element.parse({
    id,
    workspaceId: PERSONAS[0]!.workspace.id,
    kind: 'subproject',
    parentProjectId,
    name: `Project ${id}`,
    status,
    projectLayoutMode: 'flow',
    createdAt: at,
    updatedAt: at,
  });

const document = (withProjects = true) => {
  const projects = withProjects
    ? [project('project-mine', PERSONAS[0]!.workspace.id), project('project-theirs', PERSONAS[1]!.workspace.id)]
    : [];
  return PrototypeDocumentSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    users: PERSONAS.slice(0, 2).map((persona) => persona.user),
    workspaces: PERSONAS.slice(0, 2).map((persona) => persona.workspace),
    projects,
    // Every project has one (§26), so it is derived rather than listed twice.
    projectPages: projects.map((candidate) => homePage(candidate.id)),
    sectionShortcuts: [],
    sections: [],
    tasks: [],
    milestones: [],
    reflections: [],
    activityEvents: [],
    agentConnections: [],
  });
};

/**
 * Completed work under an archived ancestor. A load repairs that state away (Slice 82.3), so the
 * document arrives with the middle live and `storeWithCompletedWorkUnderArchivedAncestor` archives
 * it alone through the repository, as an older document would hold it.
 */
const completedWorkUnderArchivedAncestor = () => {
  const base = document();
  const middle = subproject('project-archived-middle', 'project-mine', 'active');
  const leaf = subproject('project-completed-leaf', middle.id, 'completed');
  const section = ProjectSectionSchema.parse({
    id: 'section-journal-archived-tree',
    projectId: 'project-mine',
    pageId: 'page-project-mine',
    type: 'reflections',
    position: 0,
    columnSpan: 12,
    collapsed: false,
    config: {},
    createdAt: at,
    updatedAt: at,
  });
  const reflection = ReflectionSchema.parse({
    id: 'reflection-archived-tree',
    projectId: 'project-mine',
    sectionId: section.id,
    subject: { kind: 'subproject', id: leaf.id },
    body: 'A retained reflection',
    createdAt: at,
    updatedAt: at,
  });
  return PrototypeDocumentSchema.parse({
    ...base,
    projects: [...base.projects, middle, leaf],
    projectPages: [...base.projectPages, workPage(middle.id), workPage(leaf.id)],
    sections: [section],
    reflections: [reflection],
  });
};

/**
 * The phase archived over its live, completed work, as an older document holds it: the store's load
 * repairs it (Slice 82.3), archiving the work with the phase, marked to come back completed.
 */
const storeWithCompletedWorkUnderArchivedAncestor = async (): Promise<InMemoryDataStore> => {
  const document = completedWorkUnderArchivedAncestor();
  return new InMemoryDataStore({
    ...document,
    projects: document.projects.map((project) => (project.id === 'project-archived-middle' ? { ...project, status: 'archived' as const } : project)),
  });
};

const buildRoutes = (withProjects = true, seeded?: ReturnType<typeof document>): RouteTable =>
  routesFor(new InMemoryDataStore(seeded ?? document(withProjects)));

/**
 * The wiring, over whatever store it is handed. Split out from `buildRoutes` so the
 * persistence case below can point two successive stores at one file — a restart, without a
 * process to restart.
 */
const routesFor = (store: DataStore, clock = new PrototypeClock(new Date('2026-08-24T16:00:00.000Z'))): RouteTable => {
  const ids = new PrototypeIdGenerator();
  const projects = new JsonProjectRepository(store);
  const pages = new JsonProjectPageRepository(store);
  const sections = new JsonSectionRepository(store);
  const shortcuts = new JsonSectionShortcutRepository(store);
  const tasks = new JsonTaskRepository(store);
  const activities = new JsonActivityRepository(store);
  const milestones = new JsonMilestoneRepository(store);
  const reflections = new JsonReflectionRepository(store);
  const agents = new JsonAgentConnectionRepository(store);
  const users = new JsonUserRepository(store);
  const operationHistories = new JsonOperationHistoryRepository(store);
  const operationActions = new JsonOperationActionRepository(store);
  const activity = new ActivityService({ activities, projects, agents, users, tasks, milestones, reflections, clock, ids });
  const unitOfWork = unitOfWorkFor(store);
  const connections = new AgentConnectionService({ agents, activity, clock, ids, unitOfWork });
  const history = new RepositoryOperationRecorder({ histories: operationHistories, actions: operationActions, clock, ids });
  const sectionService = new SectionService({ sections, shortcuts, pages, projects, tasks, reflections, activity, history, clock, ids, unitOfWork });
  const sectionShortcutService = new SectionShortcutService({ shortcuts, sections, pages, projects, activity, history, clock, ids, unitOfWork });

  return createApiRoutes({
    store,
    activity,
    projects: new ProjectService({ projects, pages, sections, shortcuts, activity, history, clock, ids, unitOfWork }),
    pages: new ProjectPageService({ pages, projects, activity, history, clock, ids, unitOfWork }),
    tasks: new TaskService({ tasks, projects, sections: sectionService, activity, history, clock, ids, unitOfWork }),
    sections: sectionService,
    shortcuts: sectionShortcutService,
    progress: new ProgressService({ projects, tasks }),
    timeline: new TimelineService({ projects, tasks, sections, pages, milestones }),
    todos: new ProjectTodosService({ projects, tasks, sections, pages }),
    archive: new ProjectArchiveService({ projects, pages, sections, tasks, reflections }),
    archivedProjects: new ArchivedProjectsService({ projects }),
    journal: new ProjectJournalService({ projects, pages, sections, tasks, reflections }),
    reflections: new ReflectionService({ reflections, projects, tasks, sections: sectionService, activity, history, clock, ids, unitOfWork }),
    dashboard: new DashboardService({ projects, tasks, sections, pages, activity, clock, ai: new PrototypeAIProvider(), digests: new JsonDailyDigestRepository(store), agents }),
    agents: connections,
    history: new OperationHistoryService({ histories: operationHistories, actions: operationActions, sections, shortcuts, pages, projects, tasks, milestones, reflections, activity, clock, unitOfWork }),
    authenticator: new PrototypeAgentAuthenticator({ agents, users, connections }),
    mcpUrl: () => TEST_MCP_URL,
  });
};

/** What the host's `main.ts` passes as its own `/mcp`; here a fixed stand-in for the bound port. */
const TEST_MCP_URL = 'http://127.0.0.1:4999/mcp';

const call = (
  routes: RouteTable,
  method: string,
  path: string,
  options: { body?: unknown; user?: string; token?: string } = {},
) => {
  const [pathname, search] = path.split('?');
  return resolveRoute(routes, method, pathname ?? path, {
    query: new URLSearchParams(search ?? ''),
    headers: {
      ...(options.user === undefined ? {} : { 'x-prototype-user': options.user }),
      ...(options.token === undefined ? {} : { authorization: `Bearer ${options.token}` }),
    },
    body: options.body,
  });
};

const MINE = 'project-mine';
const THEIRS = 'project-theirs';
const ALEX = PERSONAS[1]!.user.id as unknown as string;
const taskFrom = (body: unknown) => TaskWriteResultSchema.parse(body).task;
const reflectionFrom = (body: unknown) => ReflectionWriteResultSchema.parse(body).reflection;
const projectFromCreate = (body: unknown) => ProjectWriteResultSchema.parse(body).project;

const newTask = async (routes: RouteTable, overrides = {}) => {
  const result = await call(routes, 'POST', '/api/tasks', {
    body: { projectId: MINE, title: 'Configure deployment', ...overrides },
  });
  return taskFrom(result.body);
};


/** Slice 87: a local setup's bearer token (`auth.kind === 'bearer'`). */
const tokenOf = (setup: AgentConnectionSetup): string => (setup.auth.kind === 'bearer' ? setup.auth.token : '');

describe('project routes', () => {
  it('creates a project with 201 and a contract-valid body', async () => {
    const routes = buildRoutes();

    const result = await call(routes, 'POST', '/api/projects', {
      body: { workspaceId: PERSONAS[0]!.workspace.id, kind: 'root', name: 'Work Manager' },
    });

    expect(result.status).toBe(201);
    const created = ProjectWriteResultSchema.parse(result.body);
    expect(created.project).toMatchObject({ kind: 'root', name: 'Work Manager' });
    expect(created.operation).toMatchObject({ operation: 'project.add', revision: 1, label: 'Created "Work Manager"' });
  });

  it('keeps the creator’s history readable at the project id after creation Undo', async () => {
    const routes = buildRoutes();
    const created = ProjectWriteResultSchema.parse((await call(routes, 'POST', '/api/projects', {
      body: { workspaceId: PERSONAS[0]!.workspace.id, kind: 'root', name: 'Recover me' },
    })).body);
    const receipt = created.operation!;
    const undone = await call(routes, 'POST', `/api/history/${receipt.historyId}/transition`, {
      body: { actionId: receipt.actionId, direction: 'undo', expectedRevision: receipt.revision },
    });

    expect(undone.status).toBe(200);
    expect((await call(routes, 'GET', `/api/projects/${created.project.id}`)).status).toBe(404);
    expect((await call(routes, 'GET', `/api/projects/${created.project.id}/history`)).body).toMatchObject({
      projectId: created.project.id,
      redo: { operation: 'project.add', actionId: receipt.actionId },
    });
    expect((await call(routes, 'GET', `/api/projects/${created.project.id}/history`, { user: ALEX })).status).toBe(404);
  });

  it('rejects a schema-invalid body with 400 and issues', async () => {
    const routes = buildRoutes();

    const result = await call(routes, 'POST', '/api/projects', { body: { name: '' } });

    expect(result.status).toBe(400);
    expect(result.body).toMatchObject({ error: 'invalid_request' });
    expect((result.body as { issues: unknown[] }).issues.length).toBeGreaterThan(0);
  });

  it('applies query filters from the query string', async () => {
    const routes = buildRoutes();
    await call(routes, 'POST', '/api/projects', {
      body: { workspaceId: PERSONAS[0]!.workspace.id, kind: 'root', name: 'Planned', status: 'planning' },
    });

    const active = await call(routes, 'GET', '/api/projects?status=active');
    const both = await call(routes, 'GET', '/api/projects?status=active,planning');

    expect(active.body).toHaveLength(1);
    expect(both.body).toHaveLength(2);
  });

  it('returns 404 for an unknown id and for another workspace’s id', async () => {
    const routes = buildRoutes();

    expect((await call(routes, 'GET', '/api/projects/project-nope')).status).toBe(404);
    expect((await call(routes, 'GET', `/api/projects/${THEIRS}`)).status).toBe(404);
    expect((await call(routes, 'GET', `/api/projects/${THEIRS}`, { user: ALEX })).status).toBe(200);
  });

  it('updates through PATCH', async () => {
    const routes = buildRoutes();

    const result = await call(routes, 'PATCH', `/api/projects/${MINE}`, { body: { name: 'Renamed' } });

    expect(result.status).toBe(200);
    const body = ProjectWriteResultSchema.parse(result.body);
    expect(body.project).toMatchObject({ id: MINE, name: 'Renamed' });
    expect(body.operation).toMatchObject({ operation: 'project.update', label: 'Renamed "Project project-mine" to "Renamed"' });

    // A PATCH that sets what is already there changes nothing and answers a null receipt.
    const again = await call(routes, 'PATCH', `/api/projects/${MINE}`, { body: { name: 'Renamed' } });
    expect(ProjectWriteResultSchema.parse(again.body).operation).toBeNull();

    // The receipt reverses through the ordinary history route, and create returns the same write envelope.
    const undone = await call(routes, 'POST', `/api/history/${body.operation!.historyId}/transition`, {
      body: { actionId: body.operation!.actionId, direction: 'undo', expectedRevision: body.operation!.revision },
    });
    expect(undone.status).toBe(200);
    expect(undone.body).toMatchObject({ result: { operation: 'project.update', outcome: 'restored', project: { id: MINE } } });
    const workspaceId = ProjectSchema.parse((await call(routes, 'GET', `/api/projects/${MINE}`)).body).workspaceId;
    const created = await call(routes, 'POST', '/api/projects', { body: { workspaceId, kind: 'root', name: 'Fresh' } });
    expect(created.status).toBe(201);
    expect(ProjectWriteResultSchema.parse(created.body).operation).toMatchObject({ operation: 'project.add' });
  });

  it('archives and reactivates through PATCH with typed receipts, and refuses a live-child archive without writing', async () => {
    const routes = buildRoutes();
    const workspaceId = ProjectSchema.parse((await call(routes, 'GET', `/api/projects/${MINE}`)).body).workspaceId;
    const child = projectFromCreate((await call(routes, 'POST', '/api/projects', {
      body: { workspaceId, kind: 'subproject', parentProjectId: MINE, name: 'Child' },
    })).body);

    const refused = await call(routes, 'PATCH', `/api/projects/${MINE}`, { body: { status: 'archived' } });
    expect(refused.status).toBe(409);
    expect((await call(routes, 'GET', `/api/projects/${MINE}/history`)).body).toMatchObject({ historyId: null });

    const archived = ProjectWriteResultSchema.parse((await call(routes, 'PATCH', `/api/projects/${child.id}`, { body: { status: 'archived' } })).body);
    expect(archived.operation).toMatchObject({ operation: 'project.archive' });
    const reactivated = ProjectWriteResultSchema.parse((await call(routes, 'PATCH', `/api/projects/${child.id}`, { body: { status: 'active' } })).body);
    expect(reactivated.operation).toMatchObject({ operation: 'project.reactivate', historyId: archived.operation!.historyId });
  });
});

describe('Slice 10 derived and reflection routes', () => {
  it('serves canonical progress and a derived timeline with actor scoping', async () => {
    const routes = buildRoutes();
    await newTask(routes, { status: 'done', estimate: 3, startAt: '2026-08-20T09:00:00.000Z', dueAt: '2026-08-22T17:00:00.000Z' });
    await call(routes, 'PATCH', `/api/projects/${MINE}`, { body: { targetDate: '2026-08-30', progressFormula: 'weighted' } });

    expect(ProgressResultSchema.parse((await call(routes, 'GET', `/api/projects/${MINE}/progress`)).body)).toMatchObject({ formula: 'weighted', percentage: 100 });
    expect(TimelineResultSchema.parse((await call(routes, 'GET', `/api/projects/${MINE}/timeline`)).body).items.map(({ kind }) => kind)).toEqual(expect.arrayContaining(['project', 'task']));
    const timeline = TimelineResultSchema.parse((await call(routes, 'GET', `/api/projects/${MINE}/timeline`)).body);
    expect(timeline.items.find(({ kind }) => kind === 'task')?.link).toMatchObject({ projectId: MINE, pageKind: 'home' });
    expect((await call(routes, 'GET', `/api/projects/${THEIRS}/progress`)).status).toBe(404);
  });

  it('lists, creates, and edits reflections with schema validation', async () => {
    const routes = buildRoutes();
    const created = await call(routes, 'POST', '/api/reflections', { body: { projectId: MINE, body: 'First', prompt: 'What changed?' } });
    expect(created.status).toBe(201);
    const reflection = reflectionFrom(created.body);
    expect(ReflectionSchema.array().parse((await call(routes, 'GET', `/api/reflections?projectId=${MINE}`)).body)).toHaveLength(1);
    expect(reflectionFrom((await call(routes, 'PATCH', `/api/reflections/${reflection.id}`, { body: { title: 'Checkpoint' } })).body).title).toBe('Checkpoint');
    expect((await call(routes, 'POST', '/api/reflections', { body: { projectId: MINE, body: '' } })).status).toBe(400);
    expect((await call(routes, 'GET', `/api/reflections?projectId=${THEIRS}`)).status).toBe(404);
  });
});

describe('task routes', () => {
  it('PATCH status todo reopens a done task, clears completedAt and returns its receipt; a foreign id writes nothing', async () => {
    const store = new InMemoryDataStore(document());
    const routes = routesFor(store);
    const task = await newTask(routes);
    const completed = taskFrom((await call(routes, 'POST', `/api/tasks/${task.id}/complete`)).body);
    expect(completed.completedAt).toBeDefined();

    const result = await call(routes, 'PATCH', `/api/tasks/${task.id}`, { body: { status: 'todo' } });

    expect(result.status).toBe(200);
    const reopened = TaskWriteResultSchema.parse(result.body);
    expect(reopened.task).toMatchObject({ id: task.id, status: 'todo' });
    expect(reopened.task).not.toHaveProperty('completedAt');
    expect(reopened.operation).toMatchObject({ operation: 'task.update', label: `Updated "${task.title}"` });
    expect(TaskSchema.parse((await call(routes, 'GET', `/api/tasks/${task.id}`)).body)).toEqual(reopened.task);
    expect(store.snapshot().activityEvents.at(-1)).toMatchObject({ action: 'task.updated', entityId: task.id });

    const foreign = taskFrom((await call(routes, 'POST', '/api/tasks', {
      user: ALEX, body: { projectId: THEIRS, title: 'Their finished task' },
    })).body);
    await call(routes, 'POST', `/api/tasks/${foreign.id}/complete`, { user: ALEX });
    const before = store.snapshot();
    expect((await call(routes, 'PATCH', `/api/tasks/${foreign.id}`, { body: { status: 'todo' } })).status).toBe(404);
    expect(store.snapshot()).toEqual(before);
  });

  it('creates, reads, updates, completes and archives a task', async () => {
    const routes = buildRoutes();
    const task = await newTask(routes);

    expect((await call(routes, 'GET', `/api/tasks/${task.id}`)).body).toMatchObject({ id: task.id });

    const patched = await call(routes, 'PATCH', `/api/tasks/${task.id}`, { body: { priority: 'high' } });
    expect(taskFrom(patched.body)).toMatchObject({ priority: 'high' });

    const completed = await call(routes, 'POST', `/api/tasks/${task.id}/complete`);
    expect(completed.status).toBe(200);
    expect(taskFrom(completed.body)).toMatchObject({ status: 'done' });
    expect(taskFrom(completed.body).completedAt).toBeDefined();

    const archived = await call(routes, 'POST', `/api/tasks/${task.id}/archive`);
    expect(taskFrom(archived.body).archivedAt).toBeDefined();
  });

  it('returns 404 on every :id route for an unknown id', async () => {
    const routes = buildRoutes();

    expect((await call(routes, 'GET', '/api/tasks/task-nope')).status).toBe(404);
    expect((await call(routes, 'PATCH', '/api/tasks/task-nope', { body: { title: 'x' } })).status).toBe(404);
    expect((await call(routes, 'POST', '/api/tasks/task-nope/complete')).status).toBe(404);
    expect((await call(routes, 'POST', '/api/tasks/task-nope/archive')).status).toBe(404);
  });

  it('answers 409 rule_violation when completing an archived task', async () => {
    const routes = buildRoutes();
    const task = await newTask(routes);
    await call(routes, 'POST', `/api/tasks/${task.id}/archive`);

    const result = await call(routes, 'POST', `/api/tasks/${task.id}/complete`);

    expect(result.status).toBe(409);
    expect(result.body).toMatchObject({ error: 'rule_violation' });
  });

  it('parses repeated and comma-separated status filters, and the includeArchived flag', async () => {
    const routes = buildRoutes();
    const done = await newTask(routes, { title: 'Done one' });
    await call(routes, 'POST', `/api/tasks/${done.id}/complete`);
    const filed = await newTask(routes, { title: 'Filed' });
    await call(routes, 'POST', `/api/tasks/${filed.id}/archive`);
    await newTask(routes, { title: 'Open' });

    expect(await call(routes, 'GET', '/api/tasks?status=todo&status=done')).toMatchObject({ status: 200 });
    expect((await call(routes, 'GET', '/api/tasks?status=todo,done')).body).toHaveLength(2);
    expect((await call(routes, 'GET', '/api/tasks?includeArchived=true')).body).toHaveLength(3);
  });

  it('keeps a comma inside a search term instead of truncating it', async () => {
    const routes = buildRoutes();
    await newTask(routes, { title: 'Design, copy, and QA' });
    await newTask(routes, { title: 'Design only' });

    // Splitting every value on commas would search for "Design" and match both.
    expect((await call(routes, 'GET', '/api/tasks?search=Design,%20copy')).body).toHaveLength(1);
  });

  it('rejects a malformed query string with 400', async () => {
    const routes = buildRoutes();

    const result = await call(routes, 'GET', '/api/tasks?status=nonsense');

    expect(result.status).toBe(400);
    expect(result.body).toMatchObject({ error: 'invalid_request' });
  });

  it('creates a task into a named container, moves it with PATCH, and lists by section', async () => {
    const routes = buildRoutes();
    const first = taskFrom((await call(routes, 'POST', '/api/tasks', { body: { projectId: MINE, title: 'One' } })).body);
    const second = SectionAddResultSchema.parse(
      (await call(routes, 'POST', `/api/projects/${MINE}/sections`, { body: { type: 'task-list' } })).body,
    ).section;

    const named = await call(routes, 'POST', '/api/tasks', {
      body: { projectId: MINE, title: 'Two', sectionId: second.id },
    });
    expect(taskFrom(named.body).sectionId).toBe(second.id);

    const moved = await call(routes, 'PATCH', `/api/tasks/${first.id}`, { body: { sectionId: second.id } });
    expect(taskFrom(moved.body).sectionId).toBe(second.id);

    const scoped = await call(routes, 'GET', `/api/tasks?sectionId=${second.id}`);
    expect(TaskSchema.array().parse(scoped.body).map(({ title }) => title).sort()).toEqual(['One', 'Two']);
    expect(TaskSchema.array().parse((await call(routes, 'GET', `/api/tasks?sectionId=${first.sectionId}`)).body)).toEqual([]);
  });

  it('answers 409 when asked to move a task between projects', async () => {
    const routes = buildRoutes();
    const destination = await call(routes, 'POST', '/api/projects', {
      body: { workspaceId: PERSONAS[0]!.workspace.id, kind: 'root', name: 'Destination' },
    });
    const task = await newTask(routes);

    const result = await call(routes, 'PATCH', `/api/tasks/${task.id}`, {
      body: { projectId: projectFromCreate(destination.body).id },
    });

    expect(result.status).toBe(409);
  });
});

describe('activity route', () => {
  it('returns the events newest-first, scoped to the caller', async () => {
    const routes = buildRoutes();
    const task = await newTask(routes);
    await call(routes, 'POST', `/api/tasks/${task.id}/complete`);

    const result = await call(routes, 'GET', '/api/activity');
    const actions = (result.body as Array<{ action: string; actor: string }>).map((event) => event.action);

    expect(actions[0]).toBe('task.completed');
    expect(actions).toContain('task.created');
    expect((result.body as Array<{ actor: string }>).every((event) => event.actor === 'user')).toBe(true);
    expect((await call(routes, 'GET', '/api/activity?limit=1')).body).toHaveLength(1);
    expect((await call(routes, 'GET', '/api/activity', { user: ALEX })).body).toEqual([]);
  });

  it('rejects a limit past the cap with 400', async () => {
    expect((await call(buildRoutes(), 'GET', '/api/activity?limit=5000')).status).toBe(400);
  });
});

describe('persona resolution', () => {
  it('answers 404 for an unknown persona rather than 500', async () => {
    const routes = buildRoutes();

    // A mistyped header is a caller mistake; a 500 here is how a typo costs an hour.
    const result = await call(routes, 'GET', '/api/projects', { user: 'user-nobody' });

    expect(result.status).toBe(404);
    expect(result.body).toMatchObject({ error: 'not_found' });
  });

  it('defaults to the first persona in the document', async () => {
    const routes = buildRoutes();

    expect((await call(routes, 'GET', '/api/projects')).body).toEqual([expect.objectContaining({ id: MINE })]);
  });
});

describe('empty workspace', () => {
  it('answers [] rather than failing — the first thing Slice 6’s UI will see', async () => {
    const routes = buildRoutes(false);

    expect((await call(routes, 'GET', '/api/projects')).body).toEqual([]);
    expect((await call(routes, 'GET', '/api/tasks')).body).toEqual([]);
    expect((await call(routes, 'GET', '/api/activity')).body).toEqual([]);
  });
});

describe('identity route', () => {
  it('serves the default persona and their workspace (§18)', async () => {
    const result = await call(buildRoutes(), 'GET', '/api/me');

    expect(result.status).toBe(200);
    expect(IdentitySchema.parse(result.body).user.id).toBe(PERSONAS[0]!.user.id);
    expect(IdentitySchema.parse(result.body).workspace.id).toBe(PERSONAS[0]!.workspace.id);
  });

  it('takes the workspace from the resolved user, never from the request', async () => {
    const result = await call(buildRoutes(), 'GET', '/api/me', { user: String(PERSONAS[1]!.user.id) });

    expect(IdentitySchema.parse(result.body).workspace.id).toBe(PERSONAS[1]!.workspace.id);
  });

  it('answers 404 for a persona that no longer exists', async () => {
    const result = await call(buildRoutes(), 'GET', '/api/me', { user: 'user-nobody' });

    expect(result.status).toBe(404);
  });
});

describe('section routes', () => {
  const newSection = async (routes: RouteTable, body: unknown = { type: 'markdown' }, projectId = MINE) =>
    SectionAddResultSchema.parse((await call(routes, 'POST', `/api/projects/${projectId}/sections`, { body })).body).section;

  it('a markdown section round-trips its source over HTTP', async () => {
    const routes = buildRoutes();
    const original = '# Kickoff\n\nKeep **Markdown** as source.\n';
    const source = '# Plan\n\n- One\n- Two\n\n[docs](https://example.com)\n\n```ts\nconst answer = 42;\n```\n\n<script>window.__x=1</script>\n';
    const created = await call(routes, 'POST', `/api/projects/${MINE}/sections`, {
      body: { type: 'markdown', config: { markdown: original } },
    });
    expect(created.status).toBe(201);
    const section = SectionAddResultSchema.parse(created.body).section;
    expect(section.type).toBe('markdown');
    expect(section.config).toEqual({ markdown: original });

    const updated = await call(routes, 'PATCH', `/api/sections/${section.id}`, {
      body: { config: { markdown: source } },
    });
    expect(updated.status).toBe(200);
    expect(SectionWriteResultSchema.parse(updated.body).section.config).toEqual({ markdown: source });
    const read = await call(routes, 'GET', `/api/projects/${MINE}/sections`);
    expect(read.status).toBe(200);
    expect(ProjectSectionSchema.array().parse(read.body).find(({ id }) => id === section.id)?.config)
      .toEqual({ markdown: source });
  });

  it('refuses a Markdown config with a key Markdown does not take, on POST and PATCH, writing nothing (Slice 64)', async () => {
    const routes = buildRoutes();
    const refusal = { error: 'rule_violation', message: expect.stringMatching(/does not take "extra"/) };

    const created = await call(routes, 'POST', `/api/projects/${MINE}/sections`, { body: { type: 'markdown', config: { markdown: 'x', extra: 1 } } });
    expect(created).toMatchObject({ status: 409, body: refusal });
    expect((await call(routes, 'GET', `/api/projects/${MINE}/sections`)).body).toEqual([]);

    const section = await newSection(routes, { type: 'markdown', config: { markdown: 'Kept' } });
    const patched = await call(routes, 'PATCH', `/api/sections/${section.id}`, { body: { config: { markdown: 'x', extra: 1 } } });
    expect(patched).toMatchObject({ status: 409, body: refusal });
    expect(ProjectSectionSchema.array().parse((await call(routes, 'GET', `/api/projects/${MINE}/sections`)).body)[0]?.config)
      .toEqual({ markdown: 'Kept' });
  });

  it('refuses a new Rich Text section with the rule envelope, writing nothing (Slice 63)', async () => {
    const routes = buildRoutes();

    for (const projectId of [MINE, THEIRS]) {
      const refused = await call(routes, 'POST', `/api/projects/${projectId}/sections`, {
        body: { type: 'rich-text', config: { text: 'Old habits' } },
      });
      // Input validation before any lookup, so a foreign project is not confirmed either way.
      expect(refused.status).toBe(409);
      expect(refused.body).toMatchObject({ error: 'rule_violation', message: expect.stringMatching(/retired.*Markdown/) });
    }
    expect((await call(routes, 'GET', `/api/projects/${MINE}/sections`)).body).toEqual([]);
    expect((await call(routes, 'POST', `/api/projects/${MINE}/sections`, { body: { type: 'markdown', config: { markdown: 'New' } } })).status).toBe(201);
  });

  it('POST sections refuses sub-projects with the workstream route (Slice 66)', async () => {
    const routes = buildRoutes();
    for (const projectId of [MINE, THEIRS]) {
      const refused = await call(routes, 'POST', `/api/projects/${projectId}/sections`, { body: { type: 'sub-projects' } });
      expect(refused).toMatchObject({ status: 409, body: { error: 'rule_violation', message: expect.stringMatching(/Sub-Projects.*retired.*workstream/) } });
    }
    expect((await call(routes, 'GET', `/api/projects/${MINE}/sections`)).body).toEqual([]);
  });

  it('lists, creates, updates, moves, duplicates and removes a section', async () => {
    const routes = buildRoutes();

    const empty = await call(routes, 'GET', `/api/projects/${MINE}/sections`);
    expect(empty).toMatchObject({ status: 200, body: [] });

    const created = await call(routes, 'POST', `/api/projects/${MINE}/sections`, {
      body: { type: 'markdown', config: { markdown: 'Kickoff' } },
    });
    expect(created.status).toBe(201);
    const section = SectionAddResultSchema.parse(created.body).section;
    expect(section).toMatchObject({ projectId: MINE, type: 'markdown', position: 0, config: { markdown: 'Kickoff' } });

    const collapsed = await call(routes, 'PATCH', `/api/sections/${section.id}`, { body: { collapsed: true } });
    expect(SectionWriteResultSchema.parse(collapsed.body).section.collapsed).toBe(true);

    const sibling = await newSection(routes, { type: 'task-list' });
    const moved = await call(routes, 'POST', `/api/sections/${section.id}/move`, { body: { position: 1 } });
    expect(SectionWriteResultSchema.parse(moved.body).section.position).toBe(1);

    const duplicated = await call(routes, 'POST', `/api/sections/${section.id}/duplicate`, {});
    expect(duplicated.status).toBe(201);
    const copy = SectionAddResultSchema.parse(duplicated.body);
    // Duplication is an add, so it answers the same envelope with the same kind of receipt, and
    // the copy sits directly below its original with a detached config and no rows.
    expect(copy.section).toMatchObject({ type: 'markdown', position: 2, config: { markdown: 'Kickoff' } });
    expect(copy.section.id).not.toBe(section.id);
    expect(copy.operation.operation).toBe('section.add');

    const removed = await call(routes, 'DELETE', `/api/sections/${sibling.id}`);
    expect(removed.status).toBe(200);
    const remaining = await call(routes, 'GET', `/api/projects/${MINE}/sections`);
    expect(ProjectSectionSchema.array().parse(remaining.body).map((item) => item.position)).toEqual([0, 1]);
  });

  it('answers the project’s sections in position order', async () => {
    const routes = buildRoutes();
    const first = await newSection(routes, { type: 'markdown' });
    await newSection(routes, { type: 'task-list' });
    await call(routes, 'POST', `/api/sections/${first.id}/move`, { body: { position: 1 } });

    const result = await call(routes, 'GET', `/api/projects/${MINE}/sections`);

    expect(ProjectSectionSchema.array().parse(result.body).map((item) => item.type)).toEqual([
      'task-list',
      'markdown',
    ]);
  });

  it('cascades from an ID-only request and rejects retired policy query fields without writing', async () => {
    const routes = buildRoutes();
    const task = taskFrom((await call(routes, 'POST', '/api/tasks', { body: { projectId: MINE, title: 'Ship it' } })).body);

    const cascadeField = await call(routes, 'DELETE', `/api/sections/${task.sectionId}?policy=cascade`);
    expect(cascadeField.status).toBe(400);
    expect(TaskSchema.parse((await call(routes, 'GET', `/api/tasks/${task.id}`)).body).archivedAt).toBeUndefined();

    const reassignField = await call(routes, 'DELETE', `/api/sections/${task.sectionId}?policy=reassign&reassignToSectionId=section-target`);
    expect(reassignField.status).toBe(400);
    expect(ProjectSectionSchema.array().parse((await call(routes, 'GET', `/api/projects/${MINE}/sections`)).body).map(({ id }) => id)).toContain(task.sectionId);

    const removed = await call(routes, 'DELETE', `/api/sections/${task.sectionId}`);
    expect(removed.status).toBe(200);
    // Archived, not deleted — the removal is undoable, and the section comes down too, so
    // the row's container still exists to come back to.
    const archived = await call(routes, 'GET', `/api/tasks/${task.id}`);
    expect(TaskSchema.parse(archived.body).archivedAt).toBeDefined();
    expect(TaskSchema.parse(archived.body).archivedWithSectionId).toBe(task.sectionId);
    const canvas = await call(routes, 'GET', `/api/projects/${MINE}/sections`);
    expect(ProjectSectionSchema.array().parse(canvas.body).map((item) => item.id)).not.toContain(task.sectionId);
  });

  it('answers 404 for the sections of a project in another workspace', async () => {
    const routes = buildRoutes();

    expect((await call(routes, 'GET', `/api/projects/${THEIRS}/sections`)).status).toBe(404);
    expect(
      (await call(routes, 'POST', `/api/projects/${THEIRS}/sections`, { body: { type: 'markdown' } })).status,
    ).toBe(404);
  });

  it.each([
    ['PATCH', (id: string) => `/api/sections/${id}`, { collapsed: true }],
    ['DELETE', (id: string) => `/api/sections/${id}`, undefined],
    ['POST', (id: string) => `/api/sections/${id}/move`, { position: 0 }],
    ['POST', (id: string) => `/api/sections/${id}/duplicate`, undefined],
  ])('answers 404 when %s names a section the caller cannot see', async (method, path, body) => {
    const routes = buildRoutes();
    const section = await newSection(routes);

    // Not-found rather than forbidden: a 409 would confirm the section exists.
    expect((await call(routes, method, path(section.id), { body, user: ALEX })).status).toBe(404);
    expect((await call(routes, method, path('section-nope'), { body })).status).toBe(404);
  });

  it('returns the exact actor’s receipt when a retained section is removed again', async () => {
    const routes = buildRoutes();
    const section = await newSection(routes);

    const first = await call(routes, 'DELETE', `/api/sections/${section.id}`);
    expect(first.status).toBe(200);
    const result = SectionRemovalResultSchema.parse(first.body);
    const again = await call(routes, 'DELETE', `/api/sections/${section.id}`);
    expect(again).toMatchObject({ status: 409, body: { error: 'rule_violation' } });
    expect(SectionAlreadyRemovedDetailsSchema.parse((again.body as { details: unknown }).details)).toEqual({
      reason: 'section_already_removed',
      sectionId: section.id,
      operation: result.operation,
    });
  });

  it('restores an archived section and the rows it took down, and retries idempotently', async () => {
    const routes = buildRoutes();
    const task = taskFrom((await call(routes, 'POST', '/api/tasks', { body: { projectId: MINE, title: 'Ship it' } })).body);
    await call(routes, 'DELETE', `/api/sections/${task.sectionId}`);

    const restored = await call(routes, 'POST', `/api/sections/${task.sectionId}/restore`);

    expect(restored.status).toBe(200);
    const result = SectionWriteResultSchema.parse(restored.body);
    expect(result.section.archivedAt).toBeUndefined();
    expect(result.operation?.operation).toBe('section.restore');
    expect(TaskSchema.parse((await call(routes, 'GET', `/api/tasks/${task.id}`)).body).archivedAt).toBeUndefined();
    // A retry must not reorder the canvas or invent history, so it answers a null receipt.
    const retry = await call(routes, 'POST', `/api/sections/${task.sectionId}/restore`);
    expect(retry.status).toBe(200);
    expect(SectionWriteResultSchema.parse(retry.body).operation).toBeNull();
    expect((await call(routes, 'POST', '/api/sections/section-nope/restore')).status).toBe(404);
  });

  it('answers archived sections only when the query string asks, parsing the boolean', async () => {
    const routes = buildRoutes();
    const section = await newSection(routes, { type: 'markdown', config: { markdown: 'Keep this in Archive' } });
    await call(routes, 'DELETE', `/api/sections/${section.id}`);

    const live = await call(routes, 'GET', `/api/projects/${MINE}/sections`);
    expect(ProjectSectionSchema.array().parse(live.body)).toEqual([]);
    // `"false"` is a truthy string, so the boolean has to be parsed rather than passed on.
    const explicitlyFalse = await call(routes, 'GET', `/api/projects/${MINE}/sections?includeArchived=false`);
    expect(ProjectSectionSchema.array().parse(explicitlyFalse.body)).toEqual([]);

    const all = await call(routes, 'GET', `/api/projects/${MINE}/sections?includeArchived=true`);
    expect(ProjectSectionSchema.array().parse(all.body).map((item) => item.id)).toEqual([section.id]);
  });

  it('keeps the path project scope when the query string names another', async () => {
    const routes = buildRoutes();
    await newSection(routes);

    // `SectionQuery.projectId` is ignored: a query parameter must not broaden or redirect
    // the scope the route already fixed.
    const result = await call(routes, 'GET', `/api/projects/${MINE}/sections?projectId=${THEIRS}`);
    expect(result.status).toBe(200);
    expect(ProjectSectionSchema.array().parse(result.body).every((item) => item.projectId === MINE)).toBe(true);
  });

  it('answers 400 for a column span outside the §27 presets and for a config that is not an object', async () => {
    const routes = buildRoutes();
    const section = await newSection(routes);

    expect(
      (await call(routes, 'POST', `/api/projects/${MINE}/sections`, { body: { type: 'markdown', columnSpan: 7 } }))
        .status,
    ).toBe(400);
    expect((await call(routes, 'PATCH', `/api/sections/${section.id}`, { body: { config: null } })).status).toBe(400);
    expect((await call(routes, 'POST', `/api/sections/${section.id}/move`, { body: { position: -1 } })).status).toBe(
      400,
    );
  });
});

describe('shortcut routes (§27, §68)', () => {
  const nestedRoutes = () => buildRoutes(true, buildSeed('nested-projects'));
  const root = 'project-renovation';
  const home = 'page-project-renovation';
  const source = 'section-project-kitchen-tasks';

  it('gets shortcuts and sources with the path project scope and pageId only', async () => {
    const routes = nestedRoutes();

    const placements = await call(
      routes,
      'GET',
      `/api/projects/${root}/shortcuts?pageId=${home}&projectId=project-kitchen`,
    );
    const candidates = await call(
      routes,
      'GET',
      `/api/projects/${root}/shortcut-sources?pageId=${home}&projectId=project-kitchen`,
    );

    const existingPlacements = ResolvedSectionShortcutSchema.array().parse(placements.body);
    expect(placements.status).toBe(200);
    expect(existingPlacements).toHaveLength(4);
    expect(existingPlacements.every(({ pageId }) => pageId === home)).toBe(true);
    expect(ShortcutSourceSchema.array().parse(candidates.body).map(({ sourceSectionId }) => sourceSectionId)).toContain(source);
  });

  it('round-trips POST, PATCH, move and DELETE for one placement', async () => {
    const routes = nestedRoutes();
    const before = TaskSchema.array().parse((await call(routes, 'GET', `/api/tasks?sectionId=${source}`)).body);
    const shortcutsBefore = ResolvedSectionShortcutSchema.array().parse(
      (await call(routes, 'GET', `/api/projects/${root}/shortcuts?pageId=${home}`)).body,
    );

    const created = await call(routes, 'POST', `/api/projects/${root}/shortcuts`, {
      body: { pageId: home, sourceSectionId: source },
    });
    expect(created.status).toBe(201);
    const addResult = SectionShortcutAddResultSchema.parse(created.body);
    const shortcut = addResult.shortcut;
    expect(shortcut).toMatchObject({ sourceSectionId: source, sourceProjectId: 'project-kitchen' });
    expect(addResult.operation.operation).toBe('shortcut.add');

    const patched = await call(routes, 'PATCH', `/api/shortcuts/${shortcut.id}`, {
      body: { collapsed: true },
    });
    expect(patched.status).toBe(200);
    const patchResult = SectionShortcutWriteResultSchema.parse(patched.body);
    expect(patchResult.shortcut.collapsed).toBe(true);
    expect(patchResult.operation?.operation).toBe('shortcut.update');
    // The same value again is a no-op: it answers the placement and a null receipt.
    const unchanged = await call(routes, 'PATCH', `/api/shortcuts/${shortcut.id}`, { body: { collapsed: true } });
    expect(SectionShortcutWriteResultSchema.parse(unchanged.body).operation).toBeNull();

    const moved = await call(routes, 'POST', `/api/shortcuts/${shortcut.id}/move`, {
      body: { position: 0 },
    });
    expect(moved.status).toBe(200);
    const moveResult = SectionShortcutWriteResultSchema.parse(moved.body);
    expect(moveResult.shortcut.position).toBe(0);
    expect(moveResult.operation?.operation).toBe('shortcut.move');
    // Asking for the position it already holds writes nothing.
    const stayed = await call(routes, 'POST', `/api/shortcuts/${shortcut.id}/move`, { body: { position: 0 } });
    expect(SectionShortcutWriteResultSchema.parse(stayed.body).operation).toBeNull();

    // 200 rather than 204: the delete now carries the receipt that puts the placement back.
    const removed = await call(routes, 'DELETE', `/api/shortcuts/${shortcut.id}`);
    expect(removed.status).toBe(200);
    expect(SectionShortcutRemovalResultSchema.parse(removed.body)).toMatchObject({
      shortcutId: shortcut.id,
      projectId: root,
      pageId: home,
      operation: { operation: 'shortcut.remove' },
    });
    const shortcutsAfter = ResolvedSectionShortcutSchema.array().parse(
      (await call(routes, 'GET', `/api/projects/${root}/shortcuts?pageId=${home}`)).body,
    );
    const identity = (items: typeof shortcutsBefore) =>
      items.map(({ id, pageId, position, sourceSectionId }) => ({ id, pageId, position, sourceSectionId }));
    expect(identity(shortcutsAfter)).toEqual(identity(shortcutsBefore));
    expect(TaskSchema.array().parse((await call(routes, 'GET', `/api/tasks?sectionId=${source}`)).body)).toEqual(before);
  });

  it('answers 409 and leaves the document unchanged when the source is on the destination page', async () => {
    const routes = nestedRoutes();
    const before = await call(routes, 'GET', `/api/projects/${root}/shortcuts?pageId=${home}`);

    const refused = await call(routes, 'POST', `/api/projects/${root}/shortcuts`, {
      body: { pageId: home, sourceSectionId: 'section-project-renovation-brief' },
    });

    expect(refused).toMatchObject({ status: 409, body: { error: 'rule_violation' } });
    expect(await call(routes, 'GET', `/api/projects/${root}/shortcuts?pageId=${home}`)).toEqual(before);
  });

  // Once answered 500: the move reached commit-time integrity as a crossed placement (§§26, 27, 61).
  it('answers 409 and changes nothing when a reparent would carry a Home shortcut across roots', async () => {
    const routes = nestedRoutes();
    const renovation = ProjectSchema.parse((await call(routes, 'GET', `/api/projects/${root}`)).body);
    const other = projectFromCreate(
      (await call(routes, 'POST', '/api/projects', { body: { workspaceId: renovation.workspaceId, kind: 'root', name: 'Other root' } })).body,
    );
    const kitchenBefore = await call(routes, 'GET', '/api/projects/project-kitchen');
    const placementsBefore = await call(routes, 'GET', `/api/projects/${root}/shortcuts?pageId=${home}`);

    const refused = await call(routes, 'PATCH', '/api/projects/project-kitchen', { body: { parentProjectId: other.id } });

    expect(refused).toMatchObject({ status: 409, body: { error: 'rule_violation' } });
    // Both seeded Kitchen placements: its task list and its reflections.
    expect(JSON.stringify(refused.body)).toContain('shortcut-renovation-kitchen-tasks');
    expect(JSON.stringify(refused.body)).toContain('shortcut-renovation-kitchen-reflections');
    // Slice 68: the message says where each placement sits and what it places.
    const { message } = refused.body as { message: string };
    expect(message).toContain('on the Home page of "Home renovation"');
    expect(message).toContain('from "Kitchen"');
    expect(await call(routes, 'GET', '/api/projects/project-kitchen')).toEqual(kitchenBefore);
    expect(await call(routes, 'GET', `/api/projects/${root}/shortcuts?pageId=${home}`)).toEqual(placementsBefore);
  });
});

describe('shortcut routes on a workstream Work canvas (Slice 65; §27, §61)', () => {
  const nestedRoutes = () => buildRoutes(true, buildSeed('nested-projects'));
  const kitchenWork = 'page-project-kitchen';
  const gardenBrief = 'section-project-garden-brief';
  const createOtherRoot = async (routes: ReturnType<typeof nestedRoutes>) => {
    const renovation = ProjectSchema.parse((await call(routes, 'GET', '/api/projects/project-renovation')).body);
    return projectFromCreate(
      (await call(routes, 'POST', '/api/projects', { body: { workspaceId: renovation.workspaceId, kind: 'root', name: 'Other root' } })).body,
    );
  };

  it('creates on Kitchen Work in Kitchen history, and lists it with no pageId', async () => {
    const routes = nestedRoutes();

    const created = await call(routes, 'POST', '/api/projects/project-kitchen/shortcuts', {
      body: { pageId: kitchenWork, sourceSectionId: gardenBrief },
    });

    expect(created.status).toBe(201);
    const { shortcut, operation } = SectionShortcutAddResultSchema.parse(created.body);
    expect(shortcut).toMatchObject({ pageId: kitchenWork, sourceProjectId: 'project-garden' });
    expect((await call(routes, 'GET', '/api/projects/project-kitchen/history')).body).toMatchObject({
      historyId: operation.historyId,
      undo: { actionId: operation.actionId },
    });
    const listed = ResolvedSectionShortcutSchema.array().parse((await call(routes, 'GET', '/api/projects/project-kitchen/shortcuts')).body);
    expect(listed.map(({ id }) => id)).toEqual([shortcut.id]);
  });

  it('answers 404 for a cross-root source and 409 for an optional page', async () => {
    const routes = nestedRoutes();
    const other = await createOtherRoot(routes);
    const otherSection = (await call(routes, 'POST', `/api/projects/${other.id}/sections`, { body: { type: 'markdown' } })).body as {
      section: { id: string };
    };

    expect(
      (await call(routes, 'POST', '/api/projects/project-kitchen/shortcuts', {
        body: { pageId: kitchenWork, sourceSectionId: otherSection.section.id },
      })).status,
    ).toBe(404);
    expect(
      await call(routes, 'POST', '/api/projects/project-renovation/shortcuts', {
        body: { pageId: 'page-project-renovation-reflections', sourceSectionId: gardenBrief },
      }),
    ).toMatchObject({ status: 409, body: { error: 'rule_violation' } });
  });

  it('answers 409 naming the Work placement when its workstream would leave the root', async () => {
    const routes = nestedRoutes();
    const other = await createOtherRoot(routes);
    const created = SectionShortcutAddResultSchema.parse(
      (await call(routes, 'POST', '/api/projects/project-cabinets/shortcuts', {
        body: { pageId: 'page-project-cabinets', sourceSectionId: gardenBrief },
      })).body,
    );
    const before = await call(routes, 'GET', '/api/projects/project-cabinets');

    const refused = await call(routes, 'PATCH', '/api/projects/project-cabinets', { body: { parentProjectId: other.id } });

    expect(refused).toMatchObject({ status: 409, body: { error: 'rule_violation' } });
    expect(JSON.stringify(refused.body)).toContain(created.shortcut.id);
    expect((refused.body as { message: string }).message).toContain('on the Work page of "Cabinets", placing "Markdown" from "Garden"');
    expect(await call(routes, 'GET', '/api/projects/project-cabinets')).toEqual(before);
  });
});

describe('dashboard route', () => {
  it('answers the derived §24 dashboard for the calling persona', async () => {
    const routes = buildRoutes();
    await newTask(routes, { title: 'Late', dueAt: '2026-08-21T17:00:00.000Z' });

    const result = await call(routes, 'GET', '/api/dashboard');
    const dashboard = DashboardResultSchema.parse(result.body);

    expect(result.status).toBe(200);
    expect(dashboard.today.overdue.map(({ title }) => title)).toEqual(['Late']);
    expect(dashboard.dailyDigest?.source).toBe('prototype');
    expect(DashboardResultSchema.parse((await call(routes, 'GET', '/api/dashboard', { user: ALEX })).body).today.overdue).toEqual([]);
  });

  it('passes the configurable ranges through as numbers, not strings', async () => {
    const routes = buildRoutes();
    await newTask(routes, { title: 'Fortnight out', dueAt: '2026-09-04T17:00:00.000Z' });

    expect(DashboardResultSchema.parse((await call(routes, 'GET', '/api/dashboard')).body).upcoming.tasks).toEqual([]);
    const wide = DashboardResultSchema.parse((await call(routes, 'GET', '/api/dashboard?upcomingDays=14')).body);
    expect(wide.upcoming).toMatchObject({ days: 14, throughDate: '2026-09-07' });
    expect(wide.upcoming.tasks.map(({ title }) => title)).toEqual(['Fortnight out']);
  });

  it('rejects a range outside the contract with 400', async () => {
    expect((await call(buildRoutes(), 'GET', '/api/dashboard?upcomingDays=500')).status).toBe(400);
    expect((await call(buildRoutes(), 'GET', '/api/dashboard?recentDays=nope')).status).toBe(400);
  });
});

/** The one seed that has connections, activity, and a project the agents can write to. */
const buildAgentRoutes = (): RouteTable => buildRoutes(true, PrototypeDocumentSchema.parse(buildSeed('agent-heavy')));

describe('agent connections, permissions and activity (§§51, 52, 53, 57)', () => {
  const READWRITE = 'prototype-user-a-readwrite';
  const READONLY = 'prototype-user-a-readonly';

  it('lists only the acting person’s connections, without their tokens', async () => {
    const routes = buildAgentRoutes();

    const response = await call(routes, 'GET', '/api/agent-connections', { user: 'user-demo' });

    expect(response.status).toBe(200);
    const connections = response.body as Array<Record<string, unknown>>;
    expect(connections.map(({ id }) => id)).toEqual(['agent-claude', 'agent-cursor', 'agent-old']);
    // §51's tokens belong to the rig, not the product-shaped API — they ride on
    // /prototype/state instead.
    expect(connections.every((connection) => !('token' in connection))).toBe(true);
  });

  it('carries out §53’s acceptance path: revoke tasks.write, next write fails naming it', async () => {
    const routes = buildAgentRoutes();
    const created = await call(routes, 'POST', '/api/tasks', {
      token: READWRITE,
      body: { projectId: 'project-work-manager', title: 'Configure deployment' },
    });
    expect(created.status).toBe(201);

    const patched = await call(routes, 'PATCH', '/api/agent-connections/agent-claude', {
      user: 'user-demo',
      body: { permissions: ['projects.read', 'tasks.read', 'workspace.read'] },
    });
    expect(patched.status).toBe(200);

    const denied = await call(routes, 'POST', '/api/tasks', {
      token: READWRITE,
      body: { projectId: 'project-work-manager', title: 'Should not exist' },
    });

    expect(denied.status).toBe(403);
    expect(denied.body).toEqual({
      error: 'permission_denied',
      message: 'connection "agent-claude" is missing permission "tasks.write"',
    });
  });

  it('answers 401 once the connection is revoked, with no restart', async () => {
    const routes = buildAgentRoutes();
    expect((await call(routes, 'GET', '/api/tasks', { token: READWRITE })).status).toBe(200);

    await call(routes, 'POST', '/api/agent-connections/agent-claude/revoke', { user: 'user-demo' });

    const after = await call(routes, 'GET', '/api/tasks', { token: READWRITE });
    expect(after.status).toBe(401);
    expect(after.body).toMatchObject({ error: 'unauthorized' });

    const malformedRemoval = await call(routes, 'DELETE', '/api/sections/section-nope?policy=reassign', { token: READWRITE });
    expect(malformedRemoval.status).toBe(401);
    expect(malformedRemoval.body).toMatchObject({ error: 'unauthorized' });
  });

  it('lists archived projects across the workspace and restores a chosen status through PATCH', async () => {
    const routes = buildRoutes();
    await call(routes, 'PATCH', `/api/projects/${MINE}`, { body: { status: 'archived' } });
    const own = ArchivedProjectsResultSchema.parse((await call(routes, 'GET', '/api/archived-projects')).body);
    expect(own.items.map(({ project }) => project.id)).toEqual([MINE]);
    expect(ArchivedProjectsResultSchema.parse((await call(routes, 'GET', '/api/archived-projects', { user: ALEX })).body).items).toEqual([]);
    const restored = await call(routes, 'PATCH', `/api/projects/${MINE}`, { body: { status: 'planning' } });
    expect(ProjectWriteResultSchema.parse(restored.body).project.status).toBe('planning');
    expect(ArchivedProjectsResultSchema.parse((await call(routes, 'GET', '/api/archived-projects')).body).items).toEqual([]);
  });

  it('answers 401 for a token nothing issued, and 401 for a scheme it does not implement', async () => {
    const routes = buildAgentRoutes();

    expect((await call(routes, 'GET', '/api/tasks', { token: 'made-up' })).status).toBe(401);
    expect(
      (
        await resolveRoute(routes, 'GET', '/api/tasks', {
          query: new URLSearchParams(),
          headers: { authorization: 'Basic abc' },
          body: undefined,
        })
      ).status,
    ).toBe(401);
  });

  /**
   * The escalation both plan reviewers found. A connection able to edit connections could
   * hand itself back the permission it was just denied.
   */
  it('refuses a bearer token that tries to widen or revoke a connection', async () => {
    const routes = buildAgentRoutes();

    const widened = await call(routes, 'PATCH', '/api/agent-connections/agent-cursor', {
      token: READWRITE,
      body: { permissions: ['tasks.write'] },
    });
    const revoked = await call(routes, 'POST', '/api/agent-connections/agent-cursor/revoke', { token: READWRITE });
    const listed = await call(routes, 'GET', '/api/agent-connections', { token: READWRITE });

    expect([widened.status, revoked.status, listed.status]).toEqual([403, 403, 403]);
  });

  it('treats a request carrying both a token and a persona header as the agent', async () => {
    const routes = buildAgentRoutes();

    const denied = await call(routes, 'POST', '/api/tasks', {
      token: READONLY,
      user: 'user-demo',
      body: { projectId: 'project-work-manager', title: 'Not allowed' },
    });

    // The persona header would have sailed through; the token is the stronger claim.
    expect(denied.status).toBe(403);
  });

  it('leaves persona requests entirely unaffected', async () => {
    const routes = buildAgentRoutes();

    const created = await call(routes, 'POST', '/api/tasks', {
      user: 'user-demo',
      body: { projectId: 'project-work-manager', title: 'By a person' },
    });

    expect(created.status).toBe(201);
  });

  it('answers §18’s identity as the connection’s owner for a token-only request', async () => {
    const routes = buildAgentRoutes();

    const me = await call(routes, 'GET', '/api/me', { token: READWRITE });

    expect(me.body).toMatchObject({ user: { id: 'user-demo' } });
  });

  it('answers §57’s feed with the names it renders, not just ids', async () => {
    const routes = buildAgentRoutes();

    const feed = await call(routes, 'GET', '/api/activity?limit=3', { user: 'user-demo' });

    expect(feed.status).toBe(200);
    const entries = feed.body as Array<Record<string, unknown>>;
    expect(entries.every((entry) => typeof entry['actorName'] === 'string')).toBe(true);
    expect(entries.map(({ actor }) => actor)).toContain('user');
  });
});

describe('connecting an agent (Slice 83 R1.3, R1.4; §51, §53, §61)', () => {
  const READWRITE = 'prototype-user-a-readwrite';

  it('answers 201 with the setup, and the connection is listed without a token', async () => {
    const routes = buildAgentRoutes();

    const response = await call(routes, 'POST', '/api/agent-connections', {
      user: 'user-demo',
      body: { name: ' Zed ', permissions: ['projects.read', 'tasks.read'] },
    });

    expect(response.status).toBe(201);
    const setup = AgentConnectionSetupSchema.parse(response.body);
    expect(setup.connection).toMatchObject({ name: 'Zed', userId: 'user-demo', permissions: ['projects.read', 'tasks.read'], revoked: false });
    expect(setup.connection.lastUsedAt).toBeUndefined();
    expect(tokenOf(setup)).toBe(`prototype-${setup.connection.id}`);
    expect(tokenOf(setup)).toMatch(/^prototype-agent-[0-9a-f]{8}$/);
    // The host's own endpoint, passed in from `main.ts` with the port it bound.
    expect(setup.mcpUrl).toBe(TEST_MCP_URL);

    const listed = (await call(routes, 'GET', '/api/agent-connections', { user: 'user-demo' })).body as Array<Record<string, unknown>>;
    expect(listed.map(({ id }) => id)).toContain(setup.connection.id);
    expect(listed.every((connection) => !('token' in connection))).toBe(true);
  });

  it('refuses a blank name with 400 and a live duplicate with 409, naming the field', async () => {
    const routes = buildAgentRoutes();

    const blank = await call(routes, 'POST', '/api/agent-connections', { user: 'user-demo', body: { name: '   ', permissions: [] } });
    const duplicate = await call(routes, 'POST', '/api/agent-connections', { user: 'user-demo', body: { name: 'claude', permissions: [] } });

    expect(blank.status).toBe(400);
    expect(blank.body).toMatchObject({ error: 'invalid_request' });
    expect(duplicate.status).toBe(409);
    expect(duplicate.body).toMatchObject({ error: 'rule_violation', details: { field: 'name', existingName: 'Claude' } });
  });

  it('refuses an agent bearer, fixture or derived, with 403', async () => {
    const routes = buildAgentRoutes();
    const zed = AgentConnectionSetupSchema.parse(
      (await call(routes, 'POST', '/api/agent-connections', { user: 'user-demo', body: { name: 'Zed', permissions: ['projects.read'] } })).body,
    );

    for (const token of [READWRITE, tokenOf(zed)]) {
      const refused = await call(routes, 'POST', '/api/agent-connections', { token, body: { name: 'Sneaky', permissions: [] } });
      expect(refused.status).toBe(403);
      // Refused as an agent before the body is read: a malformed body learns nothing more than a valid one.
      for (const body of [{ name: '', permissions: [] }, { name: 'Sneaky', permissions: ['agents.write'] }, undefined]) {
        expect((await call(routes, 'POST', '/api/agent-connections', { token, body })).status).toBe(403);
      }
      // The persona header does not downgrade an agent bearer into a person.
      expect((await call(routes, 'POST', '/api/agent-connections', { token, user: 'user-demo', body: { name: 'Sneaky', permissions: [] } })).status).toBe(403);
    }
    expect((await call(routes, 'GET', '/api/agent-connections', { user: 'user-demo' })).body).not.toContainEqual(expect.objectContaining({ name: 'Sneaky' }));
  });

  it('answers 401 to a revoked bearer on both new routes, and to an unknown one', async () => {
    const routes = buildAgentRoutes();
    const zed = AgentConnectionSetupSchema.parse(
      (await call(routes, 'POST', '/api/agent-connections', { user: 'user-demo', body: { name: 'Zed', permissions: ['projects.read'] } })).body,
    );
    await call(routes, 'POST', `/api/agent-connections/${zed.connection.id}/revoke`, { user: 'user-demo' });

    for (const token of ['prototype-user-a-revoked', tokenOf(zed), 'prototype-agent-missing']) {
      expect((await call(routes, 'POST', '/api/agent-connections', { token, user: 'user-demo', body: { name: 'Sneaky', permissions: [] } })).status).toBe(401);
      expect((await call(routes, 'GET', '/api/agent-connections/agent-claude/setup', { token, user: 'user-demo' })).status).toBe(401);
    }
  });

  it('answers the setup for a live connection of the person’s own, 404 for another person’s and 409 for a revoked one (R2.2)', async () => {
    const routes = buildAgentRoutes();

    const claude = await call(routes, 'GET', '/api/agent-connections/agent-claude/setup', { user: 'user-demo' });
    expect(claude.status).toBe(200);
    expect(AgentConnectionSetupSchema.parse(claude.body)).toMatchObject({ connection: { id: 'agent-claude' }, auth: { kind: 'bearer', token: READWRITE }, mcpUrl: TEST_MCP_URL });

    expect((await call(routes, 'GET', '/api/agent-connections/agent-claude/setup', { user: ALEX })).status).toBe(404);
    const revoked = await call(routes, 'GET', '/api/agent-connections/agent-old/setup', { user: 'user-demo' });
    expect(revoked.status).toBe(409);
    expect(revoked.body).toMatchObject({ error: 'rule_violation' });
  });

  it('refuses an agent bearer, fixture or derived, on the setup route with 403', async () => {
    const routes = buildAgentRoutes();
    const zed = AgentConnectionSetupSchema.parse(
      (await call(routes, 'POST', '/api/agent-connections', { user: 'user-demo', body: { name: 'Zed', permissions: ['projects.read'] } })).body,
    );

    for (const token of [READWRITE, tokenOf(zed)]) {
      expect((await call(routes, 'GET', `/api/agent-connections/${zed.connection.id}/setup`, { token })).status).toBe(403);
    }
  });

  it('lets a created connection’s derived token act as that agent, and answers 401 after it is revoked', async () => {
    const routes = buildAgentRoutes();
    const zed = AgentConnectionSetupSchema.parse(
      (await call(routes, 'POST', '/api/agent-connections', { user: 'user-demo', body: { name: 'Zed', permissions: ['projects.read'] } })).body,
    );

    const read = await call(routes, 'GET', '/api/projects', { token: tokenOf(zed) });
    expect(read.status).toBe(200);
    const denied = await call(routes, 'POST', '/api/tasks', { token: tokenOf(zed), body: { projectId: 'project-work-manager', title: 'Not granted' } });
    expect(denied.status).toBe(403);

    await call(routes, 'POST', `/api/agent-connections/${zed.connection.id}/revoke`, { user: 'user-demo' });

    expect((await call(routes, 'GET', '/api/projects', { token: tokenOf(zed) })).status).toBe(401);
  });
});

/**
 * §26-27, end to end over HTTP: a root, a nested unit of work, an optional page turned on, and
 * a task and a reflection that each land on the page they were meant to.
 *
 * The slice's acceptance check, written as a route test rather than a curl script so it runs
 * inside `pnpm test` with no server and no port.
 */
describe('page-aware ownership over HTTP (26, 27, 30)', () => {
  const temporaryDirectories: string[] = [];

  afterEach(async () => {
    await Promise.all(
      temporaryDirectories.splice(0).map((directory) => rm(directory, { recursive: true, force: true })),
    );
  });

  const workspaceId = PERSONAS[0]!.workspace.id;

  const journey = async (routes: RouteTable) => {
    const root = projectFromCreate(
      (await call(routes, 'POST', '/api/projects', { body: { workspaceId, kind: 'root', name: 'Renovation' } })).body,
    );
    const unit = projectFromCreate(
      (
        await call(routes, 'POST', '/api/projects', {
          body: { workspaceId, kind: 'subproject', parentProjectId: root.id, name: 'Kitchen' },
        })
      ).body,
    );

    const pagesBefore = await call(routes, 'GET', `/api/projects/${root.id}/pages`);
    const enabled = await call(routes, 'PATCH', `/api/projects/${root.id}/pages/reflections`, {
      body: { enabled: true },
    });
    // Since Slice 38 the PATCH answers the write envelope, so the page is unwrapped here and the
    // receipt is asserted where the journey's claims are made.
    const enabledResult = ProjectPageWriteResultSchema.parse(enabled.body);
    const reflectionsPage = enabledResult.page;

    // No page named, so the canonical canvas takes it: the root's Home.
    const task = taskFrom(
      (await call(routes, 'POST', '/api/tasks', { body: { projectId: root.id, title: 'Choose the tiles' } })).body,
    );
    const unitTask = taskFrom(
      (await call(routes, 'POST', '/api/tasks', { body: { projectId: unit.id, title: 'Measure the wall' } })).body,
    );
    const reflection = reflectionFrom(
      (
        await call(routes, 'POST', '/api/reflections', {
          body: { projectId: root.id, pageId: reflectionsPage.id, body: 'The first week went well.' },
        })
      ).body,
    );

    return { root, unit, pagesBefore, enabledResult, reflectionsPage, task, unitTask, reflection };
  };

  /**
   * Which of a project's pages holds a section, read back the way a client would — by asking
   * each page for its own canvas, because a canvas *is* a page (§27) and a section list answers
   * one rather than the whole project.
   */
  const pageOfSection = async (routes: RouteTable, projectId: string, sectionId: string) => {
    for (const page of await pagesOf(routes, projectId)) {
      const listed = await call(routes, 'GET', `/api/projects/${projectId}/sections?pageId=${encodeURIComponent(page.id)}`);
      if ((listed.body as Array<{ id: string }>).some(({ id }) => id === sectionId)) return page.id;
    }
    return undefined;
  };

  const pagesOf = async (routes: RouteTable, projectId: string) =>
    (await call(routes, 'GET', `/api/projects/${projectId}/pages`)).body as Array<{ id: string; kind: string }>;

  it('creates a root, a nested unit of work and page-owned rows, and lists the same ownership', async () => {
    const routes = buildRoutes(false);

    const { root, unit, pagesBefore, enabledResult, reflectionsPage, task, unitTask, reflection } = await journey(routes);

    expect((pagesBefore.body as Array<{ kind: string }>).map(({ kind }) => kind)).toEqual(['home']);
    expect(reflectionsPage).toMatchObject({ kind: 'reflections', enabled: true });
    // The first enable is the write that created the record, so it carries a `page.add` receipt.
    expect(enabledResult.operation).toMatchObject({ operation: 'page.add', label: 'Enabled the Reflections page' });

    const homeId = (await pagesOf(routes, root.id)).find(({ kind }) => kind === 'home')!.id;
    expect(await pageOfSection(routes, root.id, task.sectionId)).toBe(homeId);
    expect(await pageOfSection(routes, root.id, reflection.sectionId)).toBe(reflectionsPage.id);

    // The unit of work's own canvas is neither of the root's pages.
    const unitPages = await pagesOf(routes, unit.id);
    expect(unitPages.map(({ kind }) => kind)).toEqual(['work']);
    expect(await pageOfSection(routes, unit.id, unitTask.sectionId)).toBe(unitPages[0]!.id);

    // And a section list narrows to one page rather than answering with the whole project.
    const onReflections = await call(
      routes,
      'GET',
      `/api/projects/${root.id}/sections?pageId=${encodeURIComponent(reflectionsPage.id)}`,
    );
    expect((onReflections.body as Array<{ id: string }>).map(({ id }) => id)).toEqual([reflection.sectionId]);
  });

  it('keeps that ownership across a restart, read back from the file it was written to', async () => {
    const directory = await mkdtemp(join(tmpdir(), 'cwm-page-ownership-'));
    temporaryDirectories.push(directory);
    const path = join(directory, 'data.json');
    await writeFile(path, `${JSON.stringify(document(false), null, 2)}\n`, 'utf8');

    const written = await journey(routesFor(await JsonDataStore.load(path)));

    // A second store over the same file, which is what a restart amounts to here.
    const after = routesFor(await JsonDataStore.load(path));
    const pages = await pagesOf(after, written.root.id);

    expect(pages.map(({ kind }) => kind)).toEqual(['home', 'reflections']);
    expect(await pageOfSection(after, written.root.id, written.reflection.sectionId)).toBe(
      written.reflectionsPage.id,
    );
    expect(await pageOfSection(after, written.root.id, written.task.sectionId)).toBe(
      pages.find(({ kind }) => kind === 'home')!.id,
    );
  });

  it('refuses the denied half, with the status each refusal earns', async () => {
    // With the fixture projects, so there is a real foreign workspace to fail against.
    const routes = buildRoutes(true);
    const { root, unit, reflectionsPage } = await journey(routes);

    // A task list is not something a Reflections page holds: a rule error, so 409.
    expect(
      (
        await call(routes, 'POST', `/api/projects/${root.id}/sections`, {
          body: { type: 'task-list', pageId: reflectionsPage.id },
        })
      ).status,
    ).toBe(409);

    // A sub-project has no pages to configure, and Home cannot be disabled.
    expect(
      (await call(routes, 'PATCH', `/api/projects/${unit.id}/pages/todos`, { body: { enabled: true } })).status,
    ).toBe(409);
    expect(
      (await call(routes, 'PATCH', `/api/projects/${root.id}/pages/home`, { body: { enabled: false } })).status,
    ).toBe(409);

    // A page from another workspace is **not found**, not a conflict, on the write and on the
    // read alike: a 409 would confirm the id exists.
    expect((await call(routes, 'GET', `/api/projects/${THEIRS}/pages`)).status).toBe(404);
    const foreignPageId = (
      (await call(routes, 'GET', `/api/projects/${THEIRS}/pages`, { user: ALEX })).body as Array<{ id: string }>
    )[0]!.id;
    expect(
      (
        await call(routes, 'POST', `/api/projects/${root.id}/sections`, {
          body: { type: 'reflections', pageId: foreignPageId },
        })
      ).status,
    ).toBe(404);
    expect(
      (await call(routes, 'GET', `/api/projects/${root.id}/sections?pageId=${encodeURIComponent(foreignPageId)}`))
        .status,
    ).toBe(404);
  });
});

/**
 * §34 over HTTP. The order and the exclusions are the domain's, and asserted there against a
 * far larger fixture; what this covers is the route — its scope, its shared body, and §54's
 * requirement that a derived page hold both grants and deny rather than answer partially.
 */
describe('Todos projection route (§34, §54)', () => {
  const scenario = async (routes: RouteTable) => {
    const unit = projectFromCreate(
      (await call(routes, 'POST', '/api/projects', { body: { workspaceId: PERSONAS[0]!.workspace.id, kind: 'subproject', parentProjectId: MINE, name: 'Kitchen', targetDate: '2026-09-01' } })).body,
    );
    // Deliberately out of chronological order, so the answer cannot be insertion order.
    await newTask(routes, { title: 'Later', dueAt: '2026-09-05T12:00:00.000Z' });
    await newTask(routes, { title: 'Earlier', dueAt: '2026-09-01T09:00:00.000Z' });
    await newTask(routes, { title: 'Undated' });
    await call(routes, 'POST', '/api/tasks', { body: { projectId: unit.id, title: 'Nested', dueAt: '2026-09-01T23:59:59.999Z' } });
    return unit;
  };

  it('answers the shared result in §34’s order', async () => {
    const routes = buildRoutes();
    const unit = await scenario(routes);

    const response = await call(routes, 'GET', `/api/projects/${MINE}/todos`);

    expect(response.status).toBe(200);
    const result = ProjectTodosResultSchema.parse(response.body);
    expect(result.projectId).toBe(MINE);
    expect(result.items.map((item) => [item.kind, item.kind === 'task' ? item.task.title : item.project.name])).toEqual([
      ['task', 'Earlier'],
      ['subproject', 'Kitchen'],
      ['task', 'Nested'],
      ['task', 'Later'],
      ['task', 'Undated'],
    ]);
    // The origin carries the canonical owner, not the page the reader happens to be on.
    const nested = result.items.find((item) => item.kind === 'task' && item.task.title === 'Nested');
    expect(nested?.kind === 'task' && nested.origin.projectId).toBe(unit.id);
    expect(nested?.kind === 'task' && nested.origin.pageKind).toBe('work');
  });

  it('cannot be pointed at another root from the query string', async () => {
    const routes = buildRoutes();
    await scenario(routes);

    const widened = await call(routes, 'GET', `/api/projects/${MINE}/todos?projectId=${THEIRS}`);

    expect(widened.status).toBe(200);
    expect(ProjectTodosResultSchema.parse(widened.body).projectId).toBe(MINE);
  });

  it('is not found for another workspace’s root, and a conflict for a unit of work', async () => {
    const routes = buildRoutes();
    const unit = await scenario(routes);

    expect((await call(routes, 'GET', `/api/projects/${THEIRS}/todos`)).status).toBe(404);
    expect((await call(routes, 'GET', '/api/projects/project-nowhere/todos')).status).toBe(404);
    expect((await call(routes, 'GET', `/api/projects/${unit.id}/todos`)).status).toBe(409);
  });

  it('denies a connection missing either grant, naming the one it lacks', async () => {
    const routes = buildAgentRoutes();
    const READONLY = 'prototype-user-a-readonly';
    expect((await call(routes, 'GET', '/api/projects/project-work-manager/todos', { token: READONLY })).status).toBe(200);

    await call(routes, 'PATCH', '/api/agent-connections/agent-cursor', { user: 'user-demo', body: { permissions: ['projects.read'] } });
    const withoutTasks = await call(routes, 'GET', '/api/projects/project-work-manager/todos', { token: READONLY });

    await call(routes, 'PATCH', '/api/agent-connections/agent-cursor', { user: 'user-demo', body: { permissions: ['tasks.read'] } });
    const withoutProjects = await call(routes, 'GET', '/api/projects/project-work-manager/todos', { token: READONLY });

    expect(withoutTasks.status).toBe(403);
    expect(withoutTasks.body).toMatchObject({ message: expect.stringContaining('tasks.read') });
    expect(withoutProjects.status).toBe(403);
    expect(withoutProjects.body).toMatchObject({ message: expect.stringContaining('projects.read') });
  });

  it('denies the journal once per missing read grant before touching its projection', async () => {
    const routes = buildAgentRoutes();
    const READONLY = 'prototype-user-a-readonly';

    await call(routes, 'PATCH', '/api/agent-connections/agent-cursor', {
      user: 'user-demo',
      body: { permissions: ['projects.read', 'tasks.read'] },
    });
    const withoutReflections = await call(routes, 'GET', '/api/projects/project-work-manager/journal', { token: READONLY });

    await call(routes, 'PATCH', '/api/agent-connections/agent-cursor', {
      user: 'user-demo',
      body: { permissions: ['projects.read', 'reflections.read'] },
    });
    const withoutTasks = await call(routes, 'GET', '/api/projects/project-work-manager/journal', { token: READONLY });

    await call(routes, 'PATCH', '/api/agent-connections/agent-cursor', {
      user: 'user-demo',
      body: { permissions: ['tasks.read', 'reflections.read'] },
    });
    const withoutProjects = await call(routes, 'GET', '/api/projects/project-work-manager/journal', { token: READONLY });

    expect(withoutReflections.status).toBe(403);
    expect(withoutReflections.body).toMatchObject({ message: expect.stringContaining('reflections.read') });
    expect(withoutTasks.status).toBe(403);
    expect(withoutTasks.body).toMatchObject({ message: expect.stringContaining('tasks.read') });
    expect(withoutProjects.status).toBe(403);
    expect(withoutProjects.body).toMatchObject({ message: expect.stringContaining('projects.read') });
  });
});

describe('Archive projection route (§31, §32, §54)', () => {
  it('is queryable while the optional Archive page is absent, and returns archived rows', async () => {
    const routes = buildRoutes();
    const task = await newTask(routes, { title: 'Recover me' });
    await call(routes, 'POST', `/api/tasks/${task.id}/archive`);

    const response = await call(routes, 'GET', `/api/projects/${MINE}/archive`);

    expect(response.status).toBe(200);
    const result = ProjectArchiveResultSchema.parse(response.body);
    expect(result.projectId).toBe(MINE);
    expect(result.items).toContainEqual(expect.objectContaining({ kind: 'task', task: expect.objectContaining({ id: task.id }) }));
  });

  it('forwards the content projection and its recovery metadata without filtering of its own', async () => {
    const routes = buildRoutes();
    const add = async (body: unknown) =>
      SectionAddResultSchema.parse((await call(routes, 'POST', `/api/projects/${MINE}/sections`, { body })).body).section;
    const progress = await add({ type: 'progress' });
    const notes = await add({ type: 'markdown', config: { markdown: 'Measure twice' } });
    const blank = await add({ type: 'markdown', config: { markdown: '   ' } });
    for (const { id } of [progress, notes, blank]) {
      expect((await call(routes, 'DELETE', `/api/sections/${id}`)).status).toBe(200);
    }
    const eventsBefore = ((await call(routes, 'GET', '/api/activity')).body as unknown[]).length;

    const result = ProjectArchiveResultSchema.parse((await call(routes, 'GET', `/api/projects/${MINE}/archive`)).body);

    const sections = result.items.filter((item) => item.kind === 'section');
    expect(sections.map((item) => item.section.id)).toEqual([notes.id]);
    expect(sections[0]).toMatchObject({ recovery: { kind: 'config' }, section: { config: { markdown: 'Measure twice' } } });
    // A read: no projection writes and no activity.
    expect(((await call(routes, 'GET', '/api/activity')).body as unknown[]).length).toBe(eventsBefore);
  });

  it('requires all three read grants and refuses a unit of work', async () => {
    const routes = buildRoutes();
    expect((await call(routes, 'GET', `/api/projects/${THEIRS}/archive`)).status).toBe(404);
    const unit = projectFromCreate(
      (await call(routes, 'POST', '/api/projects', { body: { workspaceId: PERSONAS[0]!.workspace.id, kind: 'subproject', parentProjectId: MINE, name: 'Unit' } })).body,
    );
    expect((await call(routes, 'GET', `/api/projects/${unit.id}/archive`)).status).toBe(409);
  });
});

describe('Journal projection routes (§36, §54)', () => {
  it('returns the root journal and completed-work picker through HTTP', async () => {
    const routes = buildRoutes();
    const task = await newTask(routes, { title: 'Ship it', status: 'done' });
    const created = await call(routes, 'POST', '/api/reflections', {
      body: {
        projectId: MINE,
        body: 'The release is out.',
        subject: { kind: 'task', id: task.id },
      },
    });

    expect(created.status).toBe(201);
    const journal = await call(routes, 'GET', `/api/projects/${MINE}/journal`);
    expect(journal.status).toBe(200);
    expect(ProjectJournalResultSchema.parse(journal.body).items).toContainEqual(
      expect.objectContaining({ reflection: expect.objectContaining({ id: reflectionFrom(created.body).id }) }),
    );

    const picker = await call(routes, 'GET', `/api/projects/${MINE}/completed-work`);
    expect(picker.status).toBe(200);
    expect(ProjectCompletedWorkResultSchema.parse(picker.body).candidates).toContainEqual(
      expect.objectContaining({ kind: 'task', id: task.id, status: 'done' }),
    );
  });

  it('allows a write-only connection to attach a subject, while collapsing its refusals', async () => {
    const routes = buildAgentRoutes();
    const token = 'prototype-user-a-readwrite';
    await call(routes, 'PATCH', '/api/agent-connections/agent-claude', {
      user: 'user-demo',
      body: { permissions: ['reflections.write'] },
    });

    const created = await call(routes, 'POST', '/api/reflections', {
      token,
      body: {
        projectId: 'project-work-manager',
        body: 'A write-only subject note',
        subject: { kind: 'task', id: 'task-agent-deployment' },
      },
    });
    expect(created.status).toBe(201);
    expect(reflectionFrom(created.body)).toMatchObject({ subject: { kind: 'task', id: 'task-agent-deployment' } });
    expect(reflectionFrom(created.body)).not.toHaveProperty('subject.name');

    const missing = await call(routes, 'POST', '/api/reflections', {
      token,
      body: {
        projectId: 'project-work-manager',
        body: 'Missing subject',
        subject: { kind: 'task', id: 'task-does-not-exist' },
      },
    });
    const incomplete = await call(routes, 'POST', '/api/reflections', {
      token,
      body: {
        projectId: 'project-work-manager',
        body: 'Incomplete subject',
        subject: { kind: 'task', id: 'task-agent-schema' },
      },
    });
    expect(missing.status).toBe(409);
    expect(incomplete.status).toBe(409);
    expect(missing.body).toEqual(incomplete.body);
  });

  it('keeps the derived reads all-or-nothing and rejects foreign or non-root ids', async () => {
    const routes = buildRoutes();
    expect((await call(routes, 'GET', `/api/projects/${THEIRS}/journal`)).status).toBe(404);
    expect((await call(routes, 'GET', '/api/projects/project-nowhere/completed-work')).status).toBe(404);
  });

  it('keeps a retained journal subject visible while excluding it from the picker once archived with its ancestor', async () => {
    const routes = routesFor(await storeWithCompletedWorkUnderArchivedAncestor());

    const journal = await call(routes, 'GET', '/api/projects/project-mine/journal');
    expect(journal.status).toBe(200);
    expect(ProjectJournalResultSchema.parse(journal.body).items[0]?.subject).toMatchObject({
      kind: 'subproject',
      id: 'project-completed-leaf',
      status: 'archived',
      archived: true,
      hiddenByArchivedAncestor: true,
    });

    const picker = await call(routes, 'GET', '/api/projects/project-mine/completed-work');
    expect(picker.status).toBe(200);
    expect(ProjectCompletedWorkResultSchema.parse(picker.body).candidates).toEqual([]);
  });
});

describe('section receipts and operation history routes (Slices 30, 35)', () => {
  const READWRITE = 'prototype-user-a-readwrite';
  const AGENT_PROJECT = 'project-work-manager';

  const withStore = (seeded = document(true), clock?: PrototypeClock) => {
    const store = new InMemoryDataStore(seeded);
    return { store, routes: routesFor(store, clock) };
  };

  const removeNotes = async (routes: RouteTable) => {
    const created = await call(routes, 'POST', `/api/projects/${MINE}/sections`, { body: { type: 'markdown', config: { markdown: 'Kept' } } });
    const section = SectionAddResultSchema.parse(created.body).section;
    const removed = await call(routes, 'DELETE', `/api/sections/${section.id}`);
    return { section, removed, result: SectionRemovalResultSchema.parse(removed.body) };
  };

  const summaryOf = async (routes: RouteTable, options: Parameters<typeof call>[3] = {}, projectId = MINE) => {
    const response = await call(routes, 'GET', `/api/projects/${projectId}/history`, options);
    expect(response.status).toBe(200);
    return OperationHistorySummarySchema.parse(response.body);
  };

  const transition = (
    routes: RouteTable,
    receipt: { historyId: string; actionId: string },
    direction: 'undo' | 'redo',
    expectedRevision: number,
    options: Parameters<typeof call>[3] = {},
  ) =>
    call(routes, 'POST', `/api/history/${receipt.historyId}/transition`, {
      ...options,
      body: { actionId: receipt.actionId, direction, expectedRevision },
    });

  const detailsOf = (response: { body: unknown }) => OperationHistoryRefusalDetailsSchema.parse((response.body as { details: unknown }).details);

  it('answers a removal with 200, the archived section and a receipt carrying no inverse data', async () => {
    const { routes } = withStore();

    const { section, removed, result } = await removeNotes(routes);

    expect(removed.status).toBe(200);
    expect(result.section).toMatchObject({ id: section.id, archivedAt: '2026-08-24T16:00:00.000Z' });
    expect(Object.keys(result.operation).sort()).toEqual(['actionId', 'createdAt', 'expiresAt', 'historyId', 'label', 'operation', 'revision']);
  });

  it('issues no receipt and records no action when a retired removal query is rejected', async () => {
    const { store, routes } = withStore();
    const task = taskFrom((await call(routes, 'POST', '/api/tasks', { body: { projectId: MINE, title: 'Live' } })).body);
    const before = store.snapshot().operationActions;

    const refused = await call(routes, 'DELETE', `/api/sections/${task.sectionId}?policy=cascade`);

    expect(refused.status).toBe(400);
    expect(refused.body).not.toHaveProperty('operation');
    expect(store.snapshot().operationActions).toEqual(before);
    expect(TaskSchema.parse((await call(routes, 'GET', `/api/tasks/${task.id}`)).body).archivedAt).toBeUndefined();
  });

  it('recovers a hard-deleted section receipt only for its exact actor, then executes it', async () => {
    const { store, routes } = withStore();
    const created = await call(routes, 'POST', `/api/projects/${MINE}/sections`, { body: { type: 'progress' } });
    const section = SectionAddResultSchema.parse(created.body).section;
    const removed = await call(routes, 'DELETE', `/api/sections/${section.id}`);
    const result = SectionRemovalResultSchema.parse(removed.body);
    const afterRemoval = store.snapshot();
    expect(afterRemoval.sections.some(({ id }) => id === section.id)).toBe(false);

    const repeated = await call(routes, 'DELETE', `/api/sections/${section.id}`);

    expect(repeated.status).toBe(409);
    expect(SectionAlreadyRemovedDetailsSchema.parse((repeated.body as { details: unknown }).details)).toEqual({
      reason: 'section_already_removed',
      sectionId: section.id,
      operation: result.operation,
    });
    expect(store.snapshot()).toEqual(afterRemoval);
    expect((await call(routes, 'DELETE', `/api/sections/${section.id}`, { user: ALEX })).status).toBe(404);

    const undone = await transition(routes, result.operation, 'undo', result.operation.revision);
    expect(undone.status).toBe(200);
    const restored = store.snapshot().sections.find(({ id }) => id === section.id);
    expect(restored).toBeDefined();
    expect(restored).not.toHaveProperty('archivedAt');
  });

  it('the sequential A → B → Undo → Undo → Redo → Redo chain, observed through the summary route', async () => {
    const { routes } = withStore();
    const created = SectionAddResultSchema.parse((await call(routes, 'POST', `/api/projects/${MINE}/sections`, { body: { type: 'markdown', title: 'Start' } })).body);
    const write = async (title: string) =>
      SectionWriteResultSchema.parse((await call(routes, 'PATCH', `/api/sections/${created.section.id}`, { body: { title } })).body).operation!;
    const a = await write('A');
    const b = await write('B');
    const title = async () =>
      ProjectSectionSchema.array().parse((await call(routes, 'GET', `/api/projects/${MINE}/sections`)).body).find(({ id }) => id === created.section.id)?.title;

    expect(await summaryOf(routes)).toMatchObject({ historyId: b.historyId, revision: b.revision, undo: { actionId: b.actionId }, redo: null });
    const steps: Array<[typeof a, 'undo' | 'redo', string, string | null, string | null]> = [
      [b, 'undo', 'A', a.actionId, b.actionId],
      [a, 'undo', 'Start', created.operation.actionId, a.actionId],
      [a, 'redo', 'A', a.actionId, b.actionId],
      [b, 'redo', 'B', b.actionId, null],
    ];
    for (const [receipt, direction, expectedTitle, undo, redo] of steps) {
      const before = await summaryOf(routes);
      const response = await transition(routes, receipt, direction, before.revision);
      expect(response.status).toBe(200);
      expect(OperationHistoryTransitionResultSchema.parse(response.body)).toMatchObject({ direction, actionId: receipt.actionId, summary: { revision: before.revision + 1 } });
      expect(await title()).toBe(expectedTitle);
      const after = await summaryOf(routes);
      expect(after.undo?.actionId ?? null).toBe(undo);
      expect(after.redo?.actionId ?? null).toBe(redo);
    }
  });

  it('branch invalidation over the wire: a new write discards redo; a no-op and a refusal leave it', async () => {
    const { routes } = withStore();
    const created = SectionAddResultSchema.parse((await call(routes, 'POST', `/api/projects/${MINE}/sections`, { body: { type: 'markdown', title: 'Start' } })).body);
    const patch = (body: object) => call(routes, 'PATCH', `/api/sections/${created.section.id}`, { body });
    const a = SectionWriteResultSchema.parse((await patch({ title: 'A' })).body).operation!;
    await transition(routes, a, 'undo', a.revision);

    expect(SectionWriteResultSchema.parse((await patch({ title: 'Start' })).body).operation).toBeNull();
    expect((await transition(routes, a, 'redo', 0)).status).toBe(409);
    expect((await summaryOf(routes)).redo?.actionId).toBe(a.actionId);

    const c = SectionWriteResultSchema.parse((await patch({ collapsed: true })).body).operation!;
    const summary = await summaryOf(routes);
    expect(summary).toMatchObject({ redo: null, undo: { actionId: c.actionId } });
    expect((await transition(routes, c, 'undo', summary.revision)).status).toBe(200);
    expect((await summaryOf(routes)).undo?.actionId).toBe(created.operation.actionId);
  });

  it('a replayed transition answers 409 history_revision_stale with the summary that shows it landed', async () => {
    const { routes } = withStore();
    const { section, result } = await removeNotes(routes);

    const undone = await transition(routes, result.operation, 'undo', result.operation.revision);
    expect(undone.status).toBe(200);
    expect(OperationHistoryTransitionResultSchema.parse(undone.body)).toMatchObject({ result: { outcome: 'restored', section: { id: section.id } } });

    const again = await transition(routes, result.operation, 'undo', result.operation.revision);
    expect(again).toMatchObject({ status: 409, body: { error: 'rule_violation' } });
    expect(detailsOf(again)).toMatchObject({
      reason: 'history_revision_stale', historyId: result.operation.historyId,
      summary: { revision: result.operation.revision + 1, redo: { actionId: result.operation.actionId } },
    });
    expect((again.body as { message: string }).message).toMatch(/^history_revision_stale: /);
  });

  it('answers 409 history_expired and — once pruned — history_not_next, with typed details', async () => {
    const clock = new PrototypeClock(new Date('2026-08-24T16:00:00.000Z'));
    const { routes } = withStore(document(true), clock);
    const expiring = (await removeNotes(routes)).result;
    clock.setNow(new Date(expiring.operation.expiresAt));
    const summary = await summaryOf(routes);
    // An expired action is not offered, and refuses while it is still stored.
    expect(summary.undo).toBeNull();
    const expired = await transition(routes, expiring.operation, 'undo', summary.revision);
    expect(expired.status).toBe(409);
    expect(detailsOf(expired)).toMatchObject({ reason: 'history_expired', expiresAt: expiring.operation.expiresAt });

    // A later write prunes it; naming it now answers that it is not the next step.
    const fresh = SectionAddResultSchema.parse((await call(routes, 'POST', `/api/projects/${MINE}/sections`, { body: { type: 'progress' } })).body);
    const pruned = await transition(routes, expiring.operation, 'undo', fresh.operation.revision);
    expect(pruned.status).toBe(409);
    expect(detailsOf(pruned)).toMatchObject({ reason: 'history_not_next', summary: { undo: { actionId: fresh.operation.actionId } } });
  });

  it('answers 404 for another persona’s history, an unknown history and a foreign project’s summary', async () => {
    const { routes } = withStore();
    const { result } = await removeNotes(routes);

    expect((await transition(routes, result.operation, 'undo', result.operation.revision, { user: ALEX })).status).toBe(404);
    expect((await transition(routes, { historyId: 'history-nope', actionId: result.operation.actionId }, 'undo', 1)).status).toBe(404);
    expect((await call(routes, 'GET', `/api/projects/${MINE}/history`, { user: ALEX })).status).toBe(404);
    expect((await call(routes, 'GET', '/api/projects/project-nope/history')).status).toBe(404);
  });

  it('transition rejects unknown fields and a missing revision with 400', async () => {
    const { routes } = withStore();
    const { result } = await removeNotes(routes);
    const post = (body: unknown) => call(routes, 'POST', `/api/history/${result.operation.historyId}/transition`, { body });

    expect((await post({ actionId: result.operation.actionId, direction: 'undo', expectedRevision: result.operation.revision, force: true })).status).toBe(400);
    expect((await post({ actionId: result.operation.actionId, direction: 'undo' })).status).toBe(400);
    expect((await post({ undoId: 'undo-1' })).status).toBe(400);
    expect((await call(routes, 'POST', `/api/undo/${result.operation.actionId}`)).status).toBe(404);
  });

  describe('an agent whose access changes after the receipt was issued', () => {
    /** agent-heavy's read/write connection, granted `projects.write` so it can remove and undo. */
    const agentReceipt = async () => {
      const { store, routes } = withStore(PrototypeDocumentSchema.parse(buildSeed('agent-heavy')));
      await call(routes, 'PATCH', '/api/agent-connections/agent-claude', {
        user: 'user-demo',
        body: { permissions: ['projects.read', 'projects.write', 'tasks.read', 'tasks.write'] },
      });
      const created = await call(routes, 'POST', `/api/projects/${AGENT_PROJECT}/sections`, { token: READWRITE, body: { type: 'progress' } });
      const removed = await call(routes, 'DELETE', `/api/sections/${SectionAddResultSchema.parse(created.body).section.id}`, { token: READWRITE });
      expect(removed.status).toBe(200);
      const { operation } = SectionRemovalResultSchema.parse(removed.body);
      const applied = () => store.snapshot().operationActions.find(({ id }) => id === operation.actionId)?.state === 'applied';
      return { routes, operation, applied };
    };

    it('answers 401 once the connection is revoked, leaving the action applied', async () => {
      const { routes, operation, applied } = await agentReceipt();
      await call(routes, 'POST', '/api/agent-connections/agent-claude/revoke', { user: 'user-demo' });

      expect((await transition(routes, operation, 'undo', operation.revision, { token: READWRITE })).status).toBe(401);
      expect(applied()).toBe(true);
    });

    it('a projects.read-only connection reads the summary and is refused a transition with 403 naming projects.write', async () => {
      const { routes, operation, applied } = await agentReceipt();
      await call(routes, 'PATCH', '/api/agent-connections/agent-claude', {
        user: 'user-demo',
        body: { permissions: ['projects.read', 'tasks.read', 'tasks.write'] },
      });

      expect(await summaryOf(routes, { token: READWRITE }, AGENT_PROJECT)).toMatchObject({ historyId: operation.historyId, undo: { actionId: operation.actionId } });
      const denied = await transition(routes, operation, 'undo', operation.revision, { token: READWRITE });
      expect(denied).toMatchObject({ status: 403, body: { error: 'permission_denied' } });
      expect(JSON.stringify(denied.body)).toContain('projects.write');
      expect(applied()).toBe(true);
    });

    it('undoes for the same connection while it still holds projects.write, and hides it from the person', async () => {
      const { routes, operation } = await agentReceipt();

      expect((await transition(routes, operation, 'undo', operation.revision, { user: 'user-demo' })).status).toBe(404);
      expect(await summaryOf(routes, { user: 'user-demo' }, AGENT_PROJECT)).toMatchObject({ historyId: null });
      expect((await transition(routes, operation, 'undo', operation.revision, { token: READWRITE })).status).toBe(200);
    });

    /**
     * Recording Restore did not switch off the retirement rule: it only moved the case. A Restore
     * the *same* actor made sits above their removal, so undoing it first is the ordinary route.
     * A Restore by **someone else** never enters that stack, so the removal Undo is still next and
     * still faces a live section — which it can never re-remove at the captured generation.
     */
    it('retires a removal Undo once another actor restored the section out of band', async () => {
      const { store, routes } = withStore(PrototypeDocumentSchema.parse(buildSeed('agent-heavy')));
      await call(routes, 'PATCH', '/api/agent-connections/agent-claude', {
        user: 'user-demo',
        body: { permissions: ['projects.read', 'projects.write', 'tasks.read', 'tasks.write'] },
      });
      // Prose with content, so the removal retains a tombstone there is something to restore.
      const created = await call(routes, 'POST', `/api/projects/${AGENT_PROJECT}/sections`, {
        token: READWRITE,
        body: { type: 'markdown', config: { markdown: 'Kept' } },
      });
      const section = SectionAddResultSchema.parse(created.body).section;
      const { operation } = SectionRemovalResultSchema.parse(
        (await call(routes, 'DELETE', `/api/sections/${section.id}`, { token: READWRITE })).body,
      );

      const restored = await call(routes, 'POST', `/api/sections/${section.id}/restore`, { user: 'user-demo' });
      expect(SectionWriteResultSchema.parse(restored.body).operation?.operation).toBe('section.restore');

      const retired = await transition(routes, operation, 'undo', operation.revision, { token: READWRITE });
      expect(retired.status).toBe(409);
      expect(detailsOf(retired)).toMatchObject({
        reason: 'history_retired',
        conflicts: [{ entityType: 'section', id: section.id, problem: 'not-archived', nextStep: 'nothing-to-undo' }],
        summary: { revision: operation.revision + 1 },
      });
      expect(store.snapshot().operationActions.find(({ id }) => id === operation.actionId)?.state).toBe('retired');
    });
  });
});
