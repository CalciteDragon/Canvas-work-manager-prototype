import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import {
  ProjectPageSchema,
  ProjectSchema,
  ProjectStatusSchema,
  type OperationActionId,
  type OperationHistoryId,
  type OperationKind,
  type OperationReceipt,
  type Project,
  type ProjectWriteResult,
  type ProjectId,
  type ProjectPage,
  type ProjectPageWriteResult,
  type ProjectQuery,
} from '@cwm/contracts';
import { describe, expect, it } from 'vitest';
import { GatewayError } from '../../core/gateway/gateway-error';
import { WORK_MANAGER_GATEWAY } from '../../core/gateway/work-manager-gateway';
import { FakeWorkManagerGateway, type FakeGatewayOptions } from '../../core/gateway/testing/fake-gateway';
import { LIVE_UPDATES } from '../../core/live/live-updates';
import { FakeLiveUpdates } from '../../core/live/testing/fake-live-updates';
import { ProjectWorkspaceStore } from './project-workspace-store';
import { liveDescendantIds, liveDescendantsOf } from './live-descendants';
import { OPERATION_HISTORY_REPORTER, type OperationWriteReport } from '../../core/history/operation-history-reporter';
import { provideRecordingReporter } from '../../core/history/testing/recording-reporter';

const AT = '2026-08-27T16:00:00.000Z';

const root = (id: string, name: string, overrides: Record<string, unknown> = {}): Project =>
  ProjectSchema.parse({
    id,
    workspaceId: 'workspace-demo',
    kind: 'root',
    name,
    status: 'active',
    projectLayoutMode: 'flow',
    createdAt: AT,
    updatedAt: AT,
    ...overrides,
  });

const child = (
  id: string,
  name: string,
  parentProjectId: string,
  overrides: Record<string, unknown> = {},
): Project =>
  ProjectSchema.parse({
    id,
    workspaceId: 'workspace-demo',
    kind: 'subproject',
    name,
    parentProjectId,
    status: 'active',
    projectLayoutMode: 'flow',
    createdAt: AT,
    updatedAt: AT,
    ...overrides,
  });

const page = (id: string, projectId: string, kind: ProjectPage['kind'], enabled = true): ProjectPage =>
  ProjectPageSchema.parse({ id, projectId, kind, enabled, createdAt: AT, updatedAt: AT });

/** The `nested-projects` shape: renovation → kitchen → cabinets, plus a sibling garden. */
const renovation = () => [
  root('project-renovation', 'Home renovation'),
  child('project-kitchen', 'Kitchen', 'project-renovation'),
  child('project-cabinets', 'Cabinets', 'project-kitchen'),
  child('project-garden', 'Garden', 'project-renovation'),
];

const storeWith = (options: FakeGatewayOptions = {}, live = new FakeLiveUpdates()) => {
  TestBed.configureTestingModule({
    providers: [
      ProjectWorkspaceStore,
      { provide: WORK_MANAGER_GATEWAY, useValue: new FakeWorkManagerGateway(options) },
      { provide: LIVE_UPDATES, useValue: live },
    ],
  });
  return {
    store: TestBed.inject(ProjectWorkspaceStore),
    gateway: TestBed.inject(WORK_MANAGER_GATEWAY) as FakeWorkManagerGateway,
    live,
  };
};

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((yes) => {
    resolve = yes;
  });
  return { promise, resolve };
};

describe('ProjectWorkspaceStore — the project context (§23, §26)', () => {
  it('saves all changed project details in one optimistic PATCH and reports one receipt', async () => {
    const reporter = provideRecordingReporter();
    const { store, gateway } = storeWith({ projects: renovation() });
    await store.load('project-renovation' as ProjectId);
    const pending = store.saveDetails({ name: 'Refit', description: 'Rooms', targetDate: '2026-10-20' });
    expect(store.project()).toMatchObject({ name: 'Refit', description: 'Rooms', targetDate: '2026-10-20' });
    expect(await pending).toBe(true);
    expect(gateway.calls.filter(({ method }) => method === 'projects.update')).toHaveLength(1);
    expect(gateway.argumentTo('projects.update')).toEqual({ id: 'project-renovation', input: { name: 'Refit', description: 'Rooms', targetDate: '2026-10-20' } });
    expect(store.project()).toMatchObject({ name: 'Refit', description: 'Rooms', targetDate: '2026-10-20' });
    expect(reporter.reports()).toHaveLength(1);
  });

  it('reverts all optimistic details on failure and clears the dismissed dialog error', async () => {
    const { store, gateway } = storeWith({ projects: renovation() });
    await store.load('project-renovation' as ProjectId);
    gateway.projects.update = async () => { throw new Error('Details refused'); };
    expect(await store.saveDetails({ name: 'Refit', description: 'Rooms', targetDate: null })).toBe(false);
    expect(store.project()?.name).toBe('Home renovation');
    expect(store.project()?.description).toBeUndefined();
    expect(store.writeError()).toEqual({ sentence: 'Couldn’t save the details of “Home renovation”. Try again.', reason: 'Details refused' });
    store.clearWriteError();
    expect(store.writeError()).toBeNull();
  });

  it('creates a workstream under the chosen parent and reports the child receipt, then refreshes without live frames', async () => {
    const reporter = provideRecordingReporter();
    const { store, gateway } = storeWith({ projects: renovation() });
    await store.load('project-renovation' as ProjectId);
    const create = gateway.projects.create;
    gateway.projects.create = async (input) => {
      const result = await create(input);
      const written = { ...result, operation: result.operation === null ? null : { ...result.operation, projectId: result.project.id } };
      const list = gateway.projects.list;
      gateway.projects.list = async (query) => [...await list(query), written.project];
      return written;
    };
    // Slice 81 (W2-007): the create returns its report, which names the new workstream, so the
    // shell can open it; `feedback: 'own'` keeps the parent's history from wording it cross-owner (Q13 (b)).
    const result = await store.createWorkstream('project-kitchen' as ProjectId, '  Paint samples  ');
    expect(gateway.argumentTo('projects.create')).toEqual({ workspaceId: 'workspace-demo', kind: 'subproject', parentProjectId: 'project-kitchen', name: 'Paint samples' });
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
    const created = (await gateway.projects.list({})).find((item) => item.name === 'Paint samples')!;
    const report = { projectId: created.id, projectName: created.name, receipt: expect.objectContaining({ projectId: created.id }), feedback: 'own' };
    expect(result).toEqual(report);
    expect(reporter.reports()).toEqual([report]);
    expect(store.subprojectTree()[0]?.children.map((node) => node.project.name)).toContain('Paint samples');
  });

  it('refuses empty names, unloaded context and unknown parents without requests', async () => {
    const { store, gateway } = storeWith({ projects: renovation() });
    expect(await store.createWorkstream('project-renovation' as ProjectId, 'Draft')).toBeTruthy();
    await store.load('project-renovation' as ProjectId);
    expect(await store.createWorkstream('project-renovation' as ProjectId, '  ')).toEqual({ sentence: 'A workstream name is required.', reason: null });
    expect(await store.createWorkstream('project-unknown' as ProjectId, 'Draft')).toBeTruthy();
    expect(gateway.calls.filter((call) => call.method === 'projects.create')).toHaveLength(0);
  });

  it('guards a same-generation pending create but a new load releases it and a late answer starts no read', async () => {
    const { store, gateway } = storeWith({ projects: renovation() });
    await store.load('project-renovation' as ProjectId);
    const original = gateway.projects.create;
    const held = deferred<ProjectWriteResult>();
    gateway.projects.create = () => held.promise;
    const first = store.createWorkstream('project-renovation' as ProjectId, 'First');
    expect(await store.createWorkstream('project-renovation' as ProjectId, 'Duplicate')).toBeTruthy();
    await store.load('project-kitchen' as ProjectId);
    gateway.projects.create = original;
    expect(await store.createWorkstream('project-kitchen' as ProjectId, 'Second')).toMatchObject({ projectName: 'Second' });
    for (let turn = 0; turn < 20; turn += 1) await Promise.resolve();
    const reads = gateway.calls.filter(({ method }) => method === 'projects.get' || method === 'pages.list').length;
    held.resolve(await original({ workspaceId: 'workspace-demo' as Project['workspaceId'], kind: 'subproject', parentProjectId: 'project-renovation' as ProjectId, name: 'First' }));
    expect(await first).toMatchObject({ projectName: 'First' });
    expect(gateway.calls.filter(({ method }) => method === 'projects.get' || method === 'pages.list')).toHaveLength(reads);
  });

  it('returns a refused create as a sentence with its reason apart and leaves the tree unchanged', async () => {
    const { store, gateway } = storeWith({ projects: renovation(), failOn: { 'projects.create': new GatewayError('conflict', 409, 'The parent is archived.') } });
    await store.load('project-renovation' as ProjectId);
    const before = store.subprojectTree();
    // Slice 78: the product sentence; the host's reason only for Details.
    expect(await store.createWorkstream('project-kitchen' as ProjectId, 'Draft')).toEqual({ sentence: 'Couldn’t add “Draft”. Try again.', reason: 'The parent is archived.' });
    expect(store.subprojectTree()).toBe(before);
    expect(gateway.calls.filter(({ method }) => method === 'projects.create')).toHaveLength(1);
  });
  describe('a refused create says why from the store’s own re-read (Slice 85.2 R21)', () => {
    const refused = { failOn: { 'projects.create': new GatewayError('rule_violation', 409, 'project "project-kitchen" is archived and cannot take new work') } };

    it('names the parent when the re-read finds it archived', async () => {
      const projects = renovation();
      const { store } = persisting(projects, refused);
      await store.load('project-renovation' as ProjectId);
      set(projects, 'project-kitchen', { status: 'archived' });
      expect(await store.createWorkstream('project-kitchen' as ProjectId, 'Draft')).toEqual({
        sentence: 'Couldn’t add “Draft”. “Kitchen” is archived, so nothing can be added to it.',
        reason: 'project "project-kitchen" is archived and cannot take new work',
        refused: true,
      });
    });

    it('names an archived owner above the parent', async () => {
      const projects = renovation();
      const { store } = persisting(projects, refused);
      await store.load('project-renovation' as ProjectId);
      set(projects, 'project-renovation', { status: 'archived' });
      expect(await store.createWorkstream('project-cabinets' as ProjectId, 'Draft')).toMatchObject({
        sentence: 'Couldn’t add “Draft”. “Home renovation” is archived, so nothing can be added to it.',
        refused: true,
      });
    });

    it('keeps the generic clause when the re-read finds nothing archived', async () => {
      const { store } = persisting(renovation(), refused);
      await store.load('project-renovation' as ProjectId);
      expect(await store.createWorkstream('project-kitchen' as ProjectId, 'Draft')).toMatchObject({
        sentence: 'Couldn’t add “Draft”. The project’s rules don’t allow it, so trying again won’t change it.',
        refused: true,
      });
    });
  });

  it('loads a root, its pages and the work hierarchy beneath it', async () => {
    const { store } = storeWith({ projects: renovation() });

    await store.load('project-renovation' as ProjectId);

    expect(store.project()?.name).toBe('Home renovation');
    expect(store.root()?.id).toBe('project-renovation');
    expect(store.breadcrumbs()).toEqual([]);
    expect(store.pages().map((page) => page.kind)).toEqual(['home']);
    expect(store.subprojectTree().map((node) => node.project.name)).toEqual(['Kitchen', 'Garden']);
    expect(store.subprojectTree()[0]?.children.map((node) => node.project.name)).toEqual(['Cabinets']);
    expect(store.loading()).toBe(false);
    expect(store.error()).toBeNull();
  });

  // §23: "Opening a subproject keeps its root's column and adds breadcrumbs back through its
  // parents." Three levels counting the root is the deepest the seed goes.
  it('keeps a depth-three sub-project in its root context, with breadcrumbs through its parents', async () => {
    const { store } = storeWith({ projects: renovation() });

    await store.load('project-cabinets' as ProjectId);

    expect(store.project()?.name).toBe('Cabinets');
    expect(store.root()?.name).toBe('Home renovation');
    expect(store.breadcrumbs().map((project) => project.name)).toEqual(['Home renovation', 'Kitchen']);
    expect(store.subprojectTree().map((node) => node.project.name)).toEqual(['Kitchen', 'Garden']);
  });

  // The root's pages drive navigation; the sub-project's own `work` page is the canvas's
  // identity, and `pages.list(rootId)` never returns it.
  it('reads a sub-project’s own pages as well as its root’s', async () => {
    const { store, gateway } = storeWith({ projects: renovation() });

    await store.load('project-cabinets' as ProjectId);

    expect(store.pages().map((page) => page.kind)).toEqual(['home']);
    expect(store.ownPages().map((page) => page.kind)).toEqual(['work']);
    expect(gateway.calls.filter(({ method }) => method === 'pages.list')).toHaveLength(2);
  });

  it('asks for one page list only when the project is its own root', async () => {
    const { store, gateway } = storeWith({ projects: renovation() });

    await store.load('project-renovation' as ProjectId);

    expect(gateway.calls.filter(({ method }) => method === 'pages.list')).toHaveLength(1);
  });

  // §31: archived work does not appear in ordinary views, and the column is navigation.
  // Asserted on the argument because the fake answers `projects.list` regardless of query.
  it('asks for every project status except archived', async () => {
    const { store, gateway } = storeWith({ projects: renovation() });

    await store.load('project-renovation' as ProjectId);

    const query = gateway.argumentTo('projects.list') as ProjectQuery;
    expect(query.status).toEqual(['planning', 'active', 'on_hold', 'completed']);
    expect(query.status).toHaveLength(ProjectStatusSchema.options.length - 1);
  });

  // §31: "a read that names a project always answers, because an archived project's own page
  // keeps rendering." The filtered list cannot supply its ancestors, so the chain is walked.
  it('builds breadcrumbs for a project the navigation filter excludes', async () => {
    const projects = renovation();
    const { store } = storeWith({
      projects: [...projects, child('project-attic', 'Attic', 'project-kitchen', { status: 'archived' })],
    });

    await store.load('project-attic' as ProjectId);

    expect(store.breadcrumbs().map((project) => project.name)).toEqual(['Home renovation', 'Kitchen']);
    expect(store.project()?.name).toBe('Attic');
    expect(store.error()).toBeNull();
  });

  it('settles into one visible message when the project cannot be read', async () => {
    const { store } = storeWith({
      projects: renovation(),
      failOn: { 'projects.get': new GatewayError('not_found', 404, 'no such project "ghost"') },
    });

    await store.load('project-renovation' as ProjectId);

    expect(store.error()).toEqual({ sentence: 'This project isn’t available.', reason: 'no such project "ghost"' });
    expect(store.project()).toBeNull();
    expect(store.loading()).toBe(false);
  });

  it('says a failed project read in product words, the reason kept apart (Slice 78, §24)', async () => {
    const { store } = storeWith({ projects: renovation(), failOn: { 'projects.get': new GatewayError('internal_error', 500, 'disk on fire') } });

    await store.load('project-renovation' as ProjectId);

    expect(store.missing()).toBe(false);
    expect(store.error()).toEqual({ sentence: 'Its sections and tasks didn’t load.', reason: 'disk on fire' });
  });

  it('keeps the failure on screen while Try again re-reads the same project, then clears it', async () => {
    const { store, gateway } = storeWith({ projects: renovation(), failOn: { 'projects.get': new GatewayError('internal_error', 500, 'disk on fire') } });
    await store.load('project-renovation' as ProjectId);
    gateway.options.failOn = undefined;

    const retry = store.retry();
    expect(store.loading()).toBe(true);
    expect(store.error()?.sentence).toBe('Its sections and tasks didn’t load.');
    await retry;

    expect(store.error()).toBeNull();
    expect(store.project()?.id).toBe('project-renovation');
  });

  it('a retry that fails again keeps the failure and ends loading', async () => {
    const { store } = storeWith({ projects: renovation(), failOn: { 'projects.get': new GatewayError('unreachable', 0, 'host stopped') } });
    await store.load('project-renovation' as ProjectId);

    await store.retry();

    expect(store.loading()).toBe(false);
    expect(store.error()?.sentence).toBe('Couldn’t reach your workspace.');
  });

  it('does not carry one project’s failure onto the next project’s load', async () => {
    const { store, gateway } = storeWith({ projects: renovation(), failOn: { 'projects.get': new GatewayError('internal_error', 500, 'disk on fire') } });
    await store.load('project-renovation' as ProjectId);
    gateway.options.failOn = undefined;

    const next = store.load('project-kitchen' as ProjectId);
    expect(store.error()).toBeNull();
    await next;
    expect(store.project()?.id).toBe('project-kitchen');
  });

  it('marks not-found loads as missing and clears that state after a successful read', async () => {
    const { store, gateway } = storeWith({ projects: renovation() });
    const get = gateway.projects.get.bind(gateway.projects);
    gateway.projects.get = () => Promise.reject(new GatewayError('not_found', 404, 'no such project'));

    await store.load('project-renovation' as ProjectId);

    expect(store.missing()).toBe(true);
    expect(store.project()).toBeNull();
    expect(store.error()).toEqual({ sentence: 'This project isn’t available.', reason: 'no such project' });
    gateway.projects.get = get;
    await store.load('project-renovation' as ProjectId);
    expect(store.missing()).toBe(false);
    expect(store.project()?.id).toBe('project-renovation');
  });

  it('discards a late response from the project the user has already left', async () => {
    const projects = renovation();
    const slow = deferred<Project>();
    const gateway = new FakeWorkManagerGateway({ projects });
    const original = gateway.projects.get.bind(gateway.projects);
    gateway.projects.get = (id: ProjectId) =>
      id === 'project-kitchen' ? slow.promise : original(id);
    TestBed.configureTestingModule({
      providers: [
        ProjectWorkspaceStore,
        { provide: WORK_MANAGER_GATEWAY, useValue: gateway },
        { provide: LIVE_UPDATES, useValue: new FakeLiveUpdates() },
      ],
    });
    const store = TestBed.inject(ProjectWorkspaceStore);

    const first = store.load('project-kitchen' as ProjectId);
    await store.load('project-garden' as ProjectId);
    slow.resolve(projects[1]!);
    await first;

    expect(store.project()?.name).toBe('Garden');
  });
});

/**
 * §39's header fact names its state (Slice 78, L4-017): pending while the first read is out,
 * empty when there is nothing to count, failed only before any value was read, never "Not available".
 */
describe('ProjectWorkspaceStore — the progress fact (§26, §39)', () => {
  const measured = (projectId: string, percentage: number | null) => ({
    projectId: projectId as ProjectId, formula: 'count' as const, percentage, completed: 0, total: percentage === null ? 0 : 4,
    explanation: percentage === null ? 'No tasks to measure' : 'some tasks complete',
  });

  it('is pending while the first read is out, without holding the page, then a percentage', async () => {
    const { store, gateway } = storeWith({ projects: renovation() });
    const read = deferred<ReturnType<typeof measured>>();
    gateway.progress.get = () => read.promise as never;
    const loading = store.load('project-renovation' as ProjectId);
    expect(store.progress()).toBe('pending');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(store.progress()).toBe('pending');
    // The page does not wait on the measurement: the header renders, saying "Measuring…".
    expect(store.project()?.id).toBe('project-renovation');
    expect(store.loading()).toBe(false);
    read.resolve(measured('project-renovation', 0));
    await loading;
    expect(store.progress()).toBe(0);
  });

  it('is empty when the read counts nothing, archived too (the domain’s answer for a root whose tasks sit in workstreams: progress-service.test.ts)', async () => {
    const { store } = storeWith({ projects: [...renovation(), root('project-attic', 'Legacy attic', { status: 'archived' })] });
    await store.load('project-renovation' as ProjectId);
    expect(store.progress()).toBe('empty');
    await store.load('project-attic' as ProjectId);
    expect(store.progress()).toBe('empty');
  });

  it('is failed when no value has been read for this project, and a later success replaces it', async () => {
    const { store, gateway } = storeWith({ projects: renovation() });
    const get = gateway.progress.get;
    gateway.progress.get = () => Promise.reject(new GatewayError('internal_error', 500, 'progress exploded'));
    await store.load('project-renovation' as ProjectId);
    expect(store.progress()).toBe('failed');
    gateway.progress.get = get;
    await store.refreshProgress();
    expect(store.progress()).toBe('empty');
  });

  it('lets only the newest read speak: an older answer arriving last does not overwrite it', async () => {
    const { store, gateway } = storeWith({ projects: renovation() });
    const first = deferred<ReturnType<typeof measured>>();
    const second = deferred<ReturnType<typeof measured>>();
    const reads = [first, second];
    gateway.progress.get = () => reads.shift()!.promise as never;
    const loading = store.load('project-renovation' as ProjectId);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const refreshing = store.refreshProgress();
    second.resolve(measured('project-renovation', 50));
    await refreshing;
    expect(store.progress()).toBe(50);
    first.resolve(measured('project-renovation', 25));
    await loading;
    expect(store.progress()).toBe(50);
  });

  it('keeps the last value when a re-read fails, and starts pending again on another project', async () => {
    const { store, gateway } = storeWith({ projects: renovation(), progress: measured('project-renovation', 40) });
    await store.load('project-renovation' as ProjectId);
    expect(store.progress()).toBe(40);
    gateway.progress.get = () => Promise.reject(new GatewayError('unreachable', 503, 'host starting'));
    await store.refreshProgress();
    expect(store.progress()).toBe(40);
    void store.load('project-kitchen' as ProjectId);
    expect(store.progress()).toBe('pending');
  });
});

describe('ProjectWorkspaceStore and live updates (§62)', () => {
  it('treats not-found context refreshes as missing, clears them on recovery, and keeps other refresh failures quiet', async () => {
    const live = new FakeLiveUpdates();
    const { store, gateway } = storeWith({ projects: renovation() }, live);
    await store.load('project-renovation' as ProjectId);
    const get = gateway.projects.get.bind(gateway.projects);
    gateway.projects.get = () => Promise.reject(new GatewayError('not_found', 404, 'project was removed'));

    live.emit({ type: 'project.creation_undone', entityType: 'project', entityId: 'project-renovation', projectId: 'project-renovation' } as never);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(store.missing()).toBe(true);
    expect(store.project()).toBeNull();

    gateway.projects.get = get;
    live.emit({ type: 'project.creation_redone', entityType: 'project', entityId: 'project-renovation', projectId: 'project-renovation' } as never);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(store.missing()).toBe(false);
    expect(store.project()?.id).toBe('project-renovation');

    gateway.projects.get = () => Promise.reject(new GatewayError('unreachable', 503, 'host starting'));
    live.emit({ type: 'project.updated', entityType: 'project', entityId: 'project-renovation', projectId: 'project-renovation' } as never);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(store.missing()).toBe(false);
    expect(store.project()?.id).toBe('project-renovation');
    expect(store.error()).toBeNull();
  });

  it('refreshes header progress on a task event for this project', async () => {
    const live = new FakeLiveUpdates();
    const { store, gateway } = storeWith({ projects: renovation() }, live);
    await store.load('project-renovation' as ProjectId);
    const before = gateway.calls.filter(({ method }) => method === 'progress.get').length;

    live.emit({
      type: 'task.completed',
      entityType: 'task',
      entityId: 'task-1',
      projectId: 'project-renovation',
      rootProjectId: 'project-renovation',
      actor: { kind: 'agent', id: 'agent-1', name: 'Claude' },
      at: AT,
    } as never);
    await Promise.resolve();
    await Promise.resolve();

    expect(gateway.calls.filter(({ method }) => method === 'progress.get').length).toBe(before + 1);
    expect(gateway.calls.filter(({ method }) => method === 'projects.get').length).toBe(1);
  });

  /**
   * A page Undo or Redo publishes a project-scoped frame (Slice 38), so the context — and with it
   * the page list the router resolves a tab against — is re-read without the store knowing
   * anything about the new verbs.
   */
  it('re-reads the page context when someone reverses a page toggle', async () => {
    const live = new FakeLiveUpdates();
    const { store, gateway } = storeWith(
      { projects: renovation(), pages: [page('page-project-renovation-home', 'project-renovation', 'home')] },
      live,
    );
    await store.load('project-renovation' as ProjectId);
    const reads = () => gateway.calls.filter(({ method }) => method === 'pages.list').length;

    for (const type of ['project.page_addition_undone', 'project.page_addition_redone', 'project.page_update_undone', 'project.page_update_redone']) {
      const before = reads();
      live.emit({
        type,
        entityType: 'project',
        entityId: 'project-renovation',
        projectId: 'project-renovation',
        rootProjectId: 'project-renovation',
        actor: { kind: 'user', id: 'user-1', name: 'Sam' },
        at: AT,
      } as never);
      await new Promise((resolve) => setTimeout(resolve, 0));
      // A macrotask, so this frame's whole context read finishes before the next frame arrives —
      // otherwise the refresh coalescing would fold them together. Each verb is then proved on
      // its own, so one refreshing frame cannot cover for another that does not.
      expect(reads(), type).toBeGreaterThan(before);
    }
  });

  // `rootProjectId` is right for the tree and wrong for the record: a sibling three levels
  // away must not put a `projects.get` behind every frame it produces.
  it('leaves this project’s record alone when a sibling sub-project is written', async () => {
    const live = new FakeLiveUpdates();
    const { store, gateway } = storeWith({ projects: renovation() }, live);
    await store.load('project-kitchen' as ProjectId);
    const before = gateway.calls.filter(({ method }) => method === 'projects.get').length;

    live.emit({
      type: 'task.created',
      entityType: 'task',
      entityId: 'task-2',
      projectId: 'project-garden',
      rootProjectId: 'project-renovation',
      actor: { kind: 'agent', id: 'agent-1', name: 'Claude' },
      at: AT,
    } as never);
    await Promise.resolve();
    await Promise.resolve();

    expect(gateway.calls.filter(({ method }) => method === 'projects.get').length).toBe(before);
  });

  /**
   * Slice 39: a cross-root reparent — forward, Undo or Redo — publishes one frame naming the
   * sub-project's **current** root. The root it left still has to drop it from its tree, so the
   * work hierarchy re-reads on a project-record frame from anywhere in the workspace.
   */
  it('re-reads the work hierarchy when a sub-project moves to or from another root', async () => {
    const live = new FakeLiveUpdates();
    const { store, gateway } = storeWith({ projects: renovation() }, live);
    await store.load('project-renovation' as ProjectId);
    const lists = () => gateway.calls.filter(({ method }) => method === 'projects.list').length;

    for (const type of ['project.updated', 'project.update_undone', 'project.update_redone']) {
      const before = lists();
      live.emit({
        type,
        entityType: 'project',
        entityId: 'project-kitchen',
        projectId: 'project-kitchen',
        rootProjectId: 'project-elsewhere',
        actor: { kind: 'user', id: 'user-1', name: 'Sam' },
        at: AT,
      } as never);
      await new Promise((resolve) => setTimeout(resolve, 0));
      expect(lists(), type).toBeGreaterThan(before);
    }

    const before = lists();
    live.emit({
      type: 'project.section_added',
      entityType: 'project',
      entityId: 'project-elsewhere',
      projectId: 'project-elsewhere',
      rootProjectId: 'project-elsewhere',
      actor: { kind: 'user', id: 'user-1', name: 'Sam' },
      at: AT,
    } as never);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(lists()).toBe(before);
  });

  it('re-reads the work hierarchy when a project is created anywhere in this root', async () => {
    const live = new FakeLiveUpdates();
    const { store, gateway } = storeWith({ projects: renovation() }, live);
    await store.load('project-renovation' as ProjectId);
    const before = gateway.calls.filter(({ method }) => method === 'projects.list').length;

    live.emit({
      type: 'project.created',
      entityType: 'project',
      entityId: 'project-new',
      projectId: 'project-new',
      rootProjectId: 'project-renovation',
      actor: { kind: 'agent', id: 'agent-1', name: 'Claude' },
      at: AT,
    } as never);
    await Promise.resolve();
    await Promise.resolve();

    expect(gateway.calls.filter(({ method }) => method === 'projects.list').length).toBe(before + 1);
  });

  // A context read is four or five sequential round trips, so a burst of frames would otherwise
  // start overlapping reads whose guards are identical — and whichever finished last would win,
  // which is how a stale name gets painted over a fresh one.
  it('coalesces a burst of frames into one read and one trailing re-read', async () => {
    const live = new FakeLiveUpdates();
    const projects = renovation();
    const gate = deferred<Project>();
    const gateway = new FakeWorkManagerGateway({ projects });
    const original = gateway.projects.get.bind(gateway.projects);
    let firstRefresh = true;
    let loaded = false;
    gateway.projects.get = (id: ProjectId) => {
      if (loaded && firstRefresh && id === 'project-renovation') {
        firstRefresh = false;
        return gate.promise;
      }
      return original(id);
    };
    TestBed.configureTestingModule({
      providers: [
        ProjectWorkspaceStore,
        { provide: WORK_MANAGER_GATEWAY, useValue: gateway },
        { provide: LIVE_UPDATES, useValue: live },
      ],
    });
    const store = TestBed.inject(ProjectWorkspaceStore);
    await store.load('project-renovation' as ProjectId);
    loaded = true;
    const before = gateway.calls.filter(({ method }) => method === 'projects.list').length;

    const frame = {
      type: 'project.updated',
      entityType: 'project',
      entityId: 'project-renovation',
      projectId: 'project-renovation',
      rootProjectId: 'project-renovation',
      actor: { kind: 'agent', id: 'agent-1', name: 'Claude' },
      at: AT,
    };
    live.emit(frame as never);
    live.emit(frame as never);
    live.emit(frame as never);
    await Promise.resolve();
    // All three frames are behind one in-flight read, not three racing ones.
    expect(gateway.calls.filter(({ method }) => method === 'projects.list').length).toBe(before);

    gate.resolve(projects[0]!);
    for (let pass = 0; pass < 8; pass += 1) await Promise.resolve();

    // One trailing re-read for everything that arrived while the first was in flight.
    expect(gateway.calls.filter(({ method }) => method === 'projects.list').length).toBe(before + 2);
  });

  it('does not let a pre-toggle context read overwrite the reconciled Archive page', async () => {
    const live = new FakeLiveUpdates();
    const projects = renovation();
    const gateway = new FakeWorkManagerGateway({ projects });
    const originalGet = gateway.projects.get.bind(gateway.projects);
    const originalPagesList = gateway.pages.list.bind(gateway.pages);
    const stalePages = await originalPagesList('project-renovation' as ProjectId);
    const gate = deferred<Project>();
    let blockRefresh = false;
    let oldRefreshInFlight = false;
    let openingRead = false;

    gateway.projects.get = (id: ProjectId) => {
      if (blockRefresh && id === 'project-renovation') {
        blockRefresh = false;
        oldRefreshInFlight = true;
        return gate.promise;
      }
      return originalGet(id);
    };
    gateway.pages.list = (projectId: ProjectId) => {
      if (openingRead) {
        openingRead = false;
        return originalPagesList(projectId);
      }
      if (oldRefreshInFlight) {
        oldRefreshInFlight = false;
        return Promise.resolve(stalePages);
      }
      return originalPagesList(projectId);
    };
    TestBed.configureTestingModule({
      providers: [
        ProjectWorkspaceStore,
        { provide: WORK_MANAGER_GATEWAY, useValue: gateway },
        { provide: LIVE_UPDATES, useValue: live },
      ],
    });
    const store = TestBed.inject(ProjectWorkspaceStore);
    await store.load('project-renovation' as ProjectId);
    blockRefresh = true;

    live.emit({
      type: 'project.updated',
      entityType: 'project',
      entityId: 'project-renovation',
      projectId: 'project-renovation',
      rootProjectId: 'project-renovation',
      actor: { kind: 'agent', id: 'agent-1', name: 'Claude' },
      at: AT,
    } as never);
    await Promise.resolve();

    openingRead = true;
    expect(await store.setPageEnabled('archive', true)).toBe(true);
    expect(store.pages().find(({ kind }) => kind === 'archive')?.enabled).toBe(true);

    gate.resolve(projects[0]!);
    for (let pass = 0; pass < 8; pass += 1) await Promise.resolve();

    expect(store.pages().find(({ kind }) => kind === 'archive')?.enabled).toBe(true);
  });

  it('stops listening once the store is destroyed', async () => {
    const live = new FakeLiveUpdates();
    const { store } = storeWith({ projects: renovation() }, live);
    await store.load('project-renovation' as ProjectId);
    expect(live.listenerCount).toBe(1);

    TestBed.resetTestingModule();

    expect(live.listenerCount).toBe(0);
  });
});

/**
 * The write envelope §31 gives a committed toggle. The store deliberately ignores the receipt —
 * persistent Undo controls are a later phase — so these specs assert the page reconciliation and
 * carry the receipt only because parsing it is part of the contract.
 */
const pageWrite = (record: ProjectPage, operation: OperationKind | null = 'page.add'): ProjectPageWriteResult => ({
  page: record,
  operation: operation === null
    ? null
    : {
        historyId: 'history-1' as OperationHistoryId,
        actionId: 'operation-1' as OperationActionId,
        operation,
        revision: 1,
        label: `${record.enabled ? 'Enabled' : 'Disabled'} the ${record.kind} page`,
        createdAt: '2026-09-21T10:00:00.000Z',
        expiresAt: '2026-09-22T10:00:00.000Z',
      },
});

describe('ProjectWorkspaceStore — optional page management (§26, §31, §63)', () => {
  it('keeps the confirmed page state until the write and fresh context both finish', async () => {
    const pages = [page('page-project-renovation-home', 'project-renovation', 'home')];
    const gateway = new FakeWorkManagerGateway({ projects: renovation(), pages });
    const write = deferred<ProjectPageWriteResult>();
    const read = deferred<ProjectPage[]>();
    gateway.pages.setEnabled = () => write.promise;
    gateway.pages.list = () => read.promise;
    TestBed.configureTestingModule({
      providers: [
        ProjectWorkspaceStore,
        { provide: WORK_MANAGER_GATEWAY, useValue: gateway },
        { provide: LIVE_UPDATES, useValue: new FakeLiveUpdates() },
      ],
    });
    const store = TestBed.inject(ProjectWorkspaceStore);
    // The first load needs a completed page read; only later reads are held.
    gateway.pages.list = async () => pages;
    await store.load('project-renovation' as ProjectId);
    gateway.pages.list = () => read.promise;

    const toggling = store.setPageEnabled('todos', true);
    expect(store.pages().map(({ kind }) => kind)).toEqual(['home']);
    expect(store.pageWritePending()).toBe(true);

    write.resolve(pageWrite(page('page-project-renovation-todos', 'project-renovation', 'todos')));
    await Promise.resolve();
    expect(store.pages().map(({ kind }) => kind)).toEqual(['home']);

    read.resolve([
      pages[0]!,
      page('page-project-renovation-todos', 'project-renovation', 'todos'),
    ]);
    expect(await toggling).toBe(true);
    expect(store.pages().map(({ kind }) => kind)).toEqual(['home', 'todos']);
    expect(store.pageWritePending()).toBe(false);
  });

  it('keeps confirmed state and reports a failed page write', async () => {
    const { store } = storeWith({
      projects: renovation(),
      pages: [page('page-project-renovation-home', 'project-renovation', 'home')],
      failOn: { 'pages.setEnabled': new GatewayError('conflict', 409, 'page settings changed') },
    });
    await store.load('project-renovation' as ProjectId);

    expect(await store.setPageEnabled('todos', true)).toBe(false);
    expect(store.pages().map(({ kind }) => kind)).toEqual(['home']);
    expect(store.pageWriteError()).toEqual({ sentence: 'Couldn’t turn on the Todos page. Try again.', reason: 'page settings changed' });
    expect(store.pageWriteRetryKind()).toBeNull();
  });

  it('offers a read-only retry after a committed toggle cannot refresh context', async () => {
    const pages = [page('page-project-renovation-home', 'project-renovation', 'home')];
    const gateway = new FakeWorkManagerGateway({ projects: renovation(), pages });
    let pageReads = 0;
    const originalList = gateway.pages.list.bind(gateway.pages);
    gateway.pages.list = (projectId) => {
      pageReads += 1;
      if (pageReads === 2) return Promise.reject(new GatewayError('unreachable', 503, 'pages read failed'));
      return originalList(projectId);
    };
    TestBed.configureTestingModule({
      providers: [
        ProjectWorkspaceStore,
        { provide: WORK_MANAGER_GATEWAY, useValue: gateway },
        { provide: LIVE_UPDATES, useValue: new FakeLiveUpdates() },
      ],
    });
    const store = TestBed.inject(ProjectWorkspaceStore);
    await store.load('project-renovation' as ProjectId);

    expect(await store.setPageEnabled('todos', true)).toBe(false);
    expect(store.pages().map(({ kind }) => kind)).toEqual(['home']);
    expect(store.pageWriteError()).toEqual({ sentence: 'Turned on the Todos page, but navigation couldn’t refresh.', reason: 'pages read failed' });
    expect(store.pageWriteRetryKind()).toBe('todos');

    expect(await store.retryPageContext()).toBe(true);
    expect(store.pages().map(({ kind }) => kind)).toEqual(['home', 'todos']);
    expect(store.pageWriteError()).toBeNull();
  });

  it('does not apply a late toggle after the route changes', async () => {
    const projects = renovation();
    const pages = [page('page-project-renovation-home', 'project-renovation', 'home')];
    const gateway = new FakeWorkManagerGateway({ projects, pages });
    const write = deferred<ProjectPageWriteResult>();
    gateway.pages.setEnabled = () => write.promise;
    TestBed.configureTestingModule({
      providers: [
        ProjectWorkspaceStore,
        { provide: WORK_MANAGER_GATEWAY, useValue: gateway },
        { provide: LIVE_UPDATES, useValue: new FakeLiveUpdates() },
      ],
    });
    const store = TestBed.inject(ProjectWorkspaceStore);
    await store.load('project-renovation' as ProjectId);

    const toggling = store.setPageEnabled('todos', true);
    await store.load('project-garden' as ProjectId);
    write.resolve(pageWrite(page('page-project-renovation-todos', 'project-renovation', 'todos')));

    expect(await toggling).toBe(false);
    expect(store.project()?.id).toBe('project-garden');
    expect(store.pages().map(({ kind }) => kind)).toEqual(['home']);
  });

  it('does not apply a late toggle after the store is destroyed', async () => {
    const pages = [page('page-project-renovation-home', 'project-renovation', 'home')];
    const gateway = new FakeWorkManagerGateway({ projects: renovation(), pages });
    const write = deferred<ProjectPageWriteResult>();
    gateway.pages.setEnabled = () => write.promise;
    TestBed.configureTestingModule({
      providers: [
        ProjectWorkspaceStore,
        { provide: WORK_MANAGER_GATEWAY, useValue: gateway },
        { provide: LIVE_UPDATES, useValue: new FakeLiveUpdates() },
      ],
    });
    const store = TestBed.inject(ProjectWorkspaceStore);
    await store.load('project-renovation' as ProjectId);
    const toggling = store.setPageEnabled('todos', true);

    TestBed.resetTestingModule();
    write.resolve(pageWrite(page('page-project-renovation-todos', 'project-renovation', 'todos')));

    await expect(toggling).resolves.toBe(false);
  });

  it('keeps the Archive navigation setting writable for an archived root', async () => {
    const archivedRoot = root('project-renovation', 'Home renovation', { status: 'archived' });
    const { store } = storeWith({
      projects: [archivedRoot],
      pages: [page('page-project-renovation-home', 'project-renovation', 'home')],
    });
    await store.load('project-renovation' as ProjectId);

    expect(await store.setPageEnabled('archive', true)).toBe(true);
    expect(store.pages().find(({ kind }) => kind === 'archive')?.enabled).toBe(true);
  });

  it('does not offer work or canonical-page toggles', async () => {
    const { store } = storeWith({ projects: renovation() });
    await store.load('project-renovation' as ProjectId);

    expect(await store.setPageEnabled('home', false)).toBe(false);
    expect(await store.setPageEnabled('work', true)).toBe(false);
    expect(store.pages().map(({ kind }) => kind)).toEqual(['home']);
  });
});

describe('ProjectWorkspaceStore — the project’s own writes (§26, §63, §81)', () => {
  it('renames optimistically and keeps the new name when the write lands', async () => {
    const { store } = storeWith({ projects: renovation() });
    await store.load('project-renovation' as ProjectId);

    const renamed = await store.rename('Renovation');

    expect(renamed).toBe(true);
    expect(store.project()?.name).toBe('Renovation');
    expect(store.writeError()).toBeNull();
  });

  it('rolls a failed rename back to the persisted name and says why', async () => {
    const { store } = storeWith({
      projects: renovation(),
      failOn: { 'projects.update': new GatewayError('conflict', 409, 'someone else renamed it') },
    });
    await store.load('project-renovation' as ProjectId);

    const renamed = await store.rename('Renovation');

    expect(renamed).toBe(false);
    expect(store.project()?.name).toBe('Home renovation');
    expect(store.writeError()).toEqual({ sentence: 'Couldn’t rename “Home renovation”. Try again.', reason: expect.stringContaining('someone else renamed it') });
  });

  it('stores a description on a work unit', async () => {
    const { store } = storeWith({ projects: renovation() });
    await store.load('project-kitchen' as ProjectId);

    await store.setDescription('Appliances first');

    expect(store.project()?.description).toBe('Appliances first');
  });

  it('stores a due date on a work unit, and clears it back to nothing', async () => {
    const { store } = storeWith({ projects: renovation() });
    await store.load('project-kitchen' as ProjectId);

    await store.setTargetDate('2026-10-15');
    expect(store.project()?.targetDate).toBe('2026-10-15');

    await store.setTargetDate(null);
    expect(store.project()?.targetDate).toBeUndefined();
  });

  // The Restore controls need the guard up *before* the optimistic paint, or there is a frame
  // in which the page says `active` while the domain would still refuse a restore.
  it('holds the write guard from before the optimistic paint until the response lands', async () => {
    const gateway = new FakeWorkManagerGateway({ projects: renovation() });
    const slow = deferred<ProjectWriteResult>();
    gateway.projects.update = () => slow.promise;
    TestBed.configureTestingModule({
      providers: [
        ProjectWorkspaceStore,
        { provide: WORK_MANAGER_GATEWAY, useValue: gateway },
        { provide: LIVE_UPDATES, useValue: new FakeLiveUpdates() },
      ],
    });
    const store = TestBed.inject(ProjectWorkspaceStore);
    await store.load('project-renovation' as ProjectId);

    const writing = store.setStatus('active');
    expect(store.projectWritePending()).toBe(true);

    slow.resolve({ project: { ...renovation()[0]!, status: 'active' }, operation: null });
    await writing;

    expect(store.projectWritePending()).toBe(false);
  });

  it('archives through the same status write, and reports a refusal without leaving the page', async () => {
    const { store } = storeWith({
      projects: renovation(),
      failOn: {
        'projects.update': new GatewayError('conflict', 409, 'archive its live sub-projects first'),
      },
    });
    await store.load('project-renovation' as ProjectId);

    const archived = await store.archive();

    expect(archived).toBe(false);
    expect(store.project()?.status).toBe('active');
    expect(store.writeError()).toEqual({ sentence: 'Couldn’t archive “Home renovation”. Try again.', reason: expect.stringContaining('archive its live sub-projects first') });
  });
});

describe('ProjectWorkspaceStore reports to the header’s history (Slice 41)', () => {
  it('applies the returned archived project, so the header reads archived without a frame', async () => {
    const reporter = provideRecordingReporter();
    const { store } = storeWith({ projects: renovation() });
    await store.load('project-garden' as ProjectId);

    expect(await store.archive()).toBe(true);

    expect(store.project()?.status).toBe('archived');
    expect(reporter.events).toEqual([
      'begin',
      // Slice 74: the archive renders its own toast, so the reporter must not raise a second one.
      { projectId: 'project-garden', projectName: 'Garden', receipt: expect.objectContaining({ operation: 'project.archive' }), feedback: 'own' },
      'end',
    ]);
  });

  it('reports a page toggle with the root’s id, even from a sub-project', async () => {
    const reporter = provideRecordingReporter();
    const { store } = storeWith({ projects: renovation(), pages: [page('page-renovation-home', 'project-renovation', 'home')] });
    await store.load('project-kitchen' as ProjectId);

    expect(await store.setPageEnabled('reflections', true)).toBe(true);

    expect(reporter.events).toEqual([
      'begin',
      { projectId: 'project-renovation', projectName: 'Home renovation', receipt: expect.objectContaining({ operation: 'page.add' }) },
      'end',
    ]);
  });

  it('reports a rename with the updated project’s own name', async () => {
    const reporter = provideRecordingReporter();
    const { store } = storeWith({ projects: renovation() });
    await store.load('project-kitchen' as ProjectId);

    expect(await store.rename('Galley')).toBe(true);

    expect(reporter.reports()).toEqual([
      { projectId: 'project-kitchen', projectName: 'Galley', receipt: expect.objectContaining({ operation: 'project.update' }) },
    ]);
  });
});

/**
 * The rig's archived shapes: Legacy attic archived under a live Home renovation, Legacy shelving
 * archived with it as Active, as the `nested-projects` seed has them (a live project under an
 * archived one is an integrity failure since Slice 82.4).
 */
const legacy = (rootOverrides: Record<string, unknown> = {}) => [
  root('project-renovation', 'Home renovation', rootOverrides),
  child('project-kitchen', 'Kitchen', 'project-renovation'),
  child('project-attic', 'Legacy attic', 'project-renovation', { status: 'archived' }),
  child('project-shelving', 'Legacy shelving', 'project-attic', { status: 'archived', archivedWithProject: { projectId: 'project-attic', status: 'active' } }),
];

/** A host that keeps what it was told: `projects.update` writes the record back, so a re-read sees it. */
const persisting = (projects: Project[], options: FakeGatewayOptions = {}, live = new FakeLiveUpdates()) => {
  const harness = storeWith({ projects, ...options }, live);
  const update = harness.gateway.projects.update;
  harness.gateway.projects.update = async (id, input) => {
    const result = await update(id, input);
    projects.splice(projects.findIndex((project) => project.id === id), 1, result.project);
    // A restore brings back what was archived with it, at its recorded status, as the domain's does.
    const cascaded: Project[] = [];
    if (input.status !== undefined && input.status !== 'archived') {
      for (const [index, project] of projects.entries()) {
        if (project.archivedWithProject?.projectId !== id) continue;
        const { archivedWithProject: marker, ...rest } = project;
        projects[index] = { ...rest, status: marker.status } as Project;
        cascaded.push(projects[index]!);
      }
    }
    return cascaded.length === 0 ? result : { ...result, cascaded };
  };
  return harness;
};

const set = (projects: Project[], id: string, overrides: Partial<Project>) =>
  projects.splice(projects.findIndex((project) => project.id === id), 1, { ...projects.find((project) => project.id === id)!, ...overrides } as Project);

const flush = async () => {
  for (let turn = 0; turn < 30; turn += 1) await Promise.resolve();
};

const projectFrame = (type: string, entityId: string) => ({
  type, entityType: 'project', entityId, projectId: entityId, rootProjectId: 'project-renovation',
  actor: { kind: 'agent', id: 'agent-1', name: 'Claude' }, at: AT,
}) as never;

describe('ProjectWorkspaceStore — the archived owner (Slice 79, §31, L4-007)', () => {
  it('is the project itself when it is archived, and the page is read-only', async () => {
    const { store } = storeWith({ projects: legacy() });
    await store.load('project-attic' as ProjectId);
    expect(store.archivedOwner()?.id).toBe('project-attic');
    expect(store.readOnly()).toBe(true);
  });

  it('is an archived root over its live child', async () => {
    const { store } = storeWith({ projects: renovation().map((project) => project.id === 'project-renovation' ? { ...project, status: 'archived' as const } : project) });
    await store.load('project-cabinets' as ProjectId);
    expect(store.archivedOwner()?.id).toBe('project-renovation');
    expect(store.readOnly()).toBe(true);
  });

  it('is the outermost of two archived levels, and the live ancestor above them never counts', async () => {
    const projects = legacy();
    set(projects, 'project-shelving', { status: 'archived' });
    const { store } = storeWith({ projects });
    await store.load('project-shelving' as ProjectId);
    expect(store.archivedOwner()?.id).toBe('project-attic');
  });

  it('is null on live work, and the page is not read-only', async () => {
    const { store } = storeWith({ projects: legacy() });
    await store.load('project-kitchen' as ProjectId);
    expect(store.archivedOwner()).toBeNull();
    expect(store.readOnly()).toBe(false);
  });
});

describe('ProjectWorkspaceStore — restoring the archived owner (Slice 79, §26, §31, L4-007)', () => {
  it('restores an ancestor without painting, takes the page’s project from the group that came back, then re-reads the tree and reports the receipt for the shell\'s own toast', async () => {
    const reporter = provideRecordingReporter();
    const { store, gateway } = persisting(legacy());
    await store.load('project-shelving' as ProjectId);
    const shelving = store.project();
    const lists = () => gateway.calls.filter(({ method }) => method === 'projects.list').length;
    const before = lists();

    const restoring = store.restoreOwner('project-attic' as ProjectId, 'on_hold');
    expect(store.project()).toBe(shelving);
    expect(await restoring).not.toBeNull();

    expect(gateway.argumentTo('projects.update')).toEqual({ id: 'project-attic', input: { status: 'on_hold' } });
    // Archived with the attic, so it came back with it, at its recorded status.
    expect(store.project()).toMatchObject({ id: 'project-shelving', status: 'active' });
    expect(store.project()).not.toHaveProperty('archivedWithProject');
    expect(store.breadcrumbs().map(({ id, status }) => [id, status])).toEqual([['project-renovation', 'active'], ['project-attic', 'on_hold']]);
    expect(lists()).toBe(before + 1);
    expect(store.subprojectTree().find(({ project }) => project.id === 'project-attic')?.project.status).toBe('on_hold');
    expect(store.archivedOwner()).toBeNull();
    expect(store.readOnly()).toBe(false);
    expect(store.writeError()).toBeNull();
    expect(reporter.reports()).toEqual([
      { projectId: 'project-attic', projectName: 'Legacy attic', receipt: expect.objectContaining({ operation: 'project.update' }), feedback: 'own' },
    ]);
  });

  it('restores the page’s own project into its record', async () => {
    const reporter = provideRecordingReporter();
    const { store } = persisting(legacy());
    await store.load('project-attic' as ProjectId);

    expect(await store.restoreOwner('project-attic' as ProjectId, 'active')).not.toBeNull();

    expect(store.project()?.status).toBe('active');
    expect(store.readOnly()).toBe(false);
    expect(reporter.reports()).toEqual([
      { projectId: 'project-attic', projectName: 'Legacy attic', receipt: expect.objectContaining({ operation: 'project.update' }) },
    ]);
  });

  it('refuses a stale owner, and any restore while a header write runs, without a request', async () => {
    const { store, gateway } = persisting(legacy());
    await store.load('project-attic' as ProjectId);
    expect(await store.restoreOwner('project-renovation' as ProjectId, 'active')).toBeNull();
    const slow = deferred<void>();
    const update = gateway.projects.update;
    gateway.projects.update = (id, input) => slow.promise.then(() => update(id, input));
    const renaming = store.rename('Attic');
    expect(await store.restoreOwner('project-attic' as ProjectId, 'active')).toBeNull();
    slow.resolve();
    await renaming;
    expect(gateway.calls.filter(({ method }) => method === 'projects.update')).toHaveLength(1);
  });

  it('says an unreachable restore in the banner, naming the owner with Try again, never in the header', async () => {
    const { store } = persisting(legacy(), { failOn: { 'projects.update': new GatewayError('unreachable', 0, 'host down') } });
    await store.load('project-shelving' as ProjectId);

    expect(await store.restoreOwner('project-attic' as ProjectId, 'active')).toBeNull();

    expect(store.restoreFailure()).toEqual({ ownerId: 'project-attic', sentence: 'Couldn’t restore “Legacy attic”. Try again.', reason: 'host down', retryable: true });
    expect(store.writeError()).toBeNull();
    expect(store.project()?.name).toBe('Legacy shelving');
    expect(store.archivedOwner()?.id).toBe('project-attic');
  });

  it('says a rule violation with its reason and queues a context refresh that moves the banner', async () => {
    const projects = legacy();
    const { store, gateway } = persisting(projects, { failOn: { 'projects.update': new GatewayError('rule_violation', 422, 'parent is archived') } });
    await store.load('project-shelving' as ProjectId);
    // Meanwhile, someone archived the root.
    set(projects, 'project-renovation', { status: 'archived' });

    expect(await store.restoreOwner('project-attic' as ProjectId, 'active')).toBeNull();
    await flush();

    expect(store.restoreFailure()).toEqual({
      ownerId: 'project-attic', sentence: 'Couldn’t restore “Legacy attic”. Something above it may have been archived.', reason: 'parent is archived', refused: true, retryable: false,
    });
    expect(gateway.calls.filter(({ method }) => method === 'projects.get').length).toBeGreaterThan(3);
    expect(store.archivedOwner()?.id).toBe('project-renovation');
  });

  it('says any other refused restore was refused, with no Try again (Slice 85.2 R21)', async () => {
    const { store } = persisting(legacy(), { failOn: { 'projects.update': new GatewayError('permission_denied', 403, 'no grant') } });
    await store.load('project-shelving' as ProjectId);
    expect(await store.restoreOwner('project-attic' as ProjectId, 'active')).toBeNull();
    expect(store.restoreFailure()).toEqual({
      ownerId: 'project-attic',
      sentence: 'Couldn’t restore “Legacy attic”. You don’t have permission for this, so trying again won’t change it.',
      reason: 'no grant',
      refused: true,
      retryable: false,
    });
  });

  it('says a not-found restore with no Try again and queues the same refresh', async () => {
    const projects = legacy();
    const { store } = persisting(projects, { failOn: { 'projects.update': new GatewayError('not_found', 404, 'project was removed') } });
    await store.load('project-shelving' as ProjectId);
    // Meanwhile, the archive was undone elsewhere, bringing Legacy shelving back with it.
    set(projects, 'project-attic', { status: 'active' });
    set(projects, 'project-shelving', { status: 'active', archivedWithProject: undefined });

    expect(await store.restoreOwner('project-attic' as ProjectId, 'active')).toBeNull();
    await flush();

    expect(store.restoreFailure()).toEqual({
      ownerId: 'project-attic', sentence: 'Couldn’t restore “Legacy attic”. It may have changed elsewhere.', reason: 'project was removed', refused: true, retryable: false,
    });
    expect(store.archivedOwner()).toBeNull();
  });

  it('holds the write count, so restoreBlocked and the header hold still, and refuses a second restore while pending', async () => {
    const { store, gateway } = persisting(legacy());
    await store.load('project-shelving' as ProjectId);
    const slow = deferred<ProjectWriteResult>();
    const update = gateway.projects.update;
    let sent = 0;
    gateway.projects.update = (id, input) => {
      sent += 1;
      return slow.promise.then(() => update(id, input));
    };

    const restoring = store.restoreOwner('project-attic' as ProjectId, 'active');
    expect(store.projectWritePending()).toBe(true);
    expect(store.restorePending()).toBe(true);
    expect(await store.restoreOwner('project-attic' as ProjectId, 'active')).toBeNull();
    expect(sent).toBe(1);

    slow.resolve(null as never);
    expect(await restoring).not.toBeNull();
    expect(store.projectWritePending()).toBe(false);
    expect(store.restorePending()).toBe(false);
  });

  it('clears a restore failure when a later restore succeeds or another project loads', async () => {
    const { store, gateway } = persisting(legacy());
    await store.load('project-shelving' as ProjectId);
    const update = gateway.projects.update;
    gateway.projects.update = () => Promise.reject(new GatewayError('unreachable', 0, 'host down'));
    await store.restoreOwner('project-attic' as ProjectId, 'active');
    expect(store.restoreFailure()).not.toBeNull();
    await store.load('project-attic' as ProjectId);
    expect(store.restoreFailure()).toBeNull();

    await store.restoreOwner('project-attic' as ProjectId, 'active');
    expect(store.restoreFailure()).not.toBeNull();
    gateway.projects.update = update;
    expect(await store.restoreOwner('project-attic' as ProjectId, 'active')).not.toBeNull();
    expect(store.restoreFailure()).toBeNull();
  });
});

describe('ProjectWorkspaceStore — the archived owner, live and degraded (Slice 79, §62)', () => {
  it('runs the restore inside whileWriting: a frame during it defers the context refresh until it lands', async () => {
    const live = new FakeLiveUpdates();
    const { store, gateway } = persisting(legacy(), {}, live);
    await store.load('project-shelving' as ProjectId);
    const slow = deferred<void>();
    const update = gateway.projects.update;
    gateway.projects.update = (id, input) => slow.promise.then(() => update(id, input));
    const gets = () => gateway.calls.filter(({ method }) => method === 'projects.get').length;
    const before = gets();

    const restoring = store.restoreOwner('project-attic' as ProjectId, 'active');
    live.emit(projectFrame('project.updated', 'project-attic'));
    await flush();
    expect(gets()).toBe(before);

    slow.resolve();
    await restoring;
    await flush();
    expect(gets()).toBeGreaterThan(before);
    expect(store.archivedOwner()).toBeNull();
  });

  it('bumps the context epoch on success, so a read in flight from before cannot repaint the ancestor as archived', async () => {
    const live = new FakeLiveUpdates();
    const projects = legacy();
    const { store, gateway } = persisting(projects, {}, live);
    await store.load('project-shelving' as ProjectId);
    const get = gateway.projects.get;
    const gate = deferred<void>();
    let hold = true;
    gateway.projects.get = (id) => {
      if (hold && id === 'project-attic') {
        hold = false;
        // The stale answer: read before the restore committed.
        const stale = projects.find((project) => project.id === id)!;
        return gate.promise.then(() => stale);
      }
      return get(id);
    };
    live.emit(projectFrame('project.updated', 'project-kitchen'));
    await flush();

    expect(await store.restoreOwner('project-attic' as ProjectId, 'active')).not.toBeNull();
    gate.resolve();
    await flush();

    expect(store.breadcrumbs().find(({ id }) => id === 'project-attic')?.status).toBe('active');
    expect(store.archivedOwner()).toBeNull();
  });

  it('becomes read-only when a live frame archives an ancestor, and a live restore clears it', async () => {
    const live = new FakeLiveUpdates();
    const projects = legacy();
    const { store } = persisting(projects, {}, live);
    await store.load('project-kitchen' as ProjectId);
    expect(store.readOnly()).toBe(false);

    set(projects, 'project-renovation', { status: 'archived' });
    live.emit(projectFrame('project.archived', 'project-renovation'));
    await flush();
    expect(store.archivedOwner()?.id).toBe('project-renovation');

    set(projects, 'project-renovation', { status: 'active' });
    live.emit(projectFrame('project.updated', 'project-renovation'));
    await flush();
    expect(store.archivedOwner()).toBeNull();
  });

  it('becomes read-only when a live frame archives the project itself', async () => {
    const live = new FakeLiveUpdates();
    const projects = legacy();
    const { store } = persisting(projects, {}, live);
    await store.load('project-kitchen' as ProjectId);

    set(projects, 'project-kitchen', { status: 'archived' });
    live.emit(projectFrame('project.archived', 'project-kitchen'));
    await flush();
    expect(store.archivedOwner()?.id).toBe('project-kitchen');
  });

  it('keeps the last archived owner when a quiet refresh fails', async () => {
    const live = new FakeLiveUpdates();
    const projects = legacy();
    const { store, gateway } = persisting(projects, {}, live);
    await store.load('project-shelving' as ProjectId);

    set(projects, 'project-attic', { status: 'active' });
    gateway.projects.list = () => Promise.reject(new GatewayError('unreachable', 0, 'host down'));
    live.emit(projectFrame('project.updated', 'project-attic'));
    await flush();

    expect(store.archivedOwner()?.id).toBe('project-attic');
    expect(store.error()).toBeNull();
  });

  it('archived twice: offers the outer owner first, then the project itself once that is restored', async () => {
    const projects = renovation();
    set(projects, 'project-renovation', { status: 'archived' });
    set(projects, 'project-kitchen', { status: 'archived' });
    const { store } = persisting(projects);
    await store.load('project-kitchen' as ProjectId);
    expect(store.archivedOwner()?.id).toBe('project-renovation');

    expect(await store.restoreOwner('project-renovation' as ProjectId, 'active')).not.toBeNull();
    expect(store.archivedOwner()?.id).toBe('project-kitchen');
    expect(store.readOnly()).toBe(true);

    expect(await store.restoreOwner('project-kitchen' as ProjectId, 'active')).not.toBeNull();
    expect(store.readOnly()).toBe(false);
  });
});

describe('ProjectWorkspaceStore — a group archive and its restore (Slice 80, R10)', () => {
  const withAttic = () => [
    ...renovation().map((project) => (project.id === 'project-garden' ? { ...project, status: 'completed' as const } : project)),
    child('project-attic', 'Legacy attic', 'project-renovation', { status: 'archived' }),
  ];
  const updates = (gateway: { calls: { method: string; args?: unknown }[] }) => gateway.calls.filter(({ method }) => method === 'projects.update');

  it('the walk over a real store: the whole live subtree, with what is archived left out', async () => {
    const { store } = storeWith({ projects: withAttic() });
    await store.load('project-renovation' as ProjectId);

    expect(liveDescendantIds(liveDescendantsOf(store))).toEqual(['project-kitchen', 'project-cabinets', 'project-garden']);
  });

  it('archive(ids) sends them only when non-empty, and no-argument callers stay valid', async () => {
    const { store, gateway } = storeWith({ projects: renovation() });
    await store.load('project-garden' as ProjectId);
    await store.archive();
    expect(JSON.stringify(updates(gateway).at(-1))).not.toContain('archiveWorkstreamIds');

    TestBed.resetTestingModule();
    const named = storeWith({ projects: renovation() });
    await named.store.load('project-kitchen' as ProjectId);
    await named.store.archive(['project-cabinets' as ProjectId]);
    expect(JSON.stringify(updates(named.gateway).at(-1))).toContain('"archiveWorkstreamIds":["project-cabinets"]');
  });

  it('the count comes from the response, never the press: an operation: null retry leaves it 0', async () => {
    const { store, gateway } = storeWith({ projects: renovation() });
    await store.load('project-kitchen' as ProjectId);
    const kitchen = store.project()!;
    const cabinets = child('project-cabinets', 'Cabinets', 'project-kitchen', { status: 'archived' });
    const answer = { project: { ...kitchen, status: 'archived' as const }, operation: null };
    gateway.projects.update = async () => ({ ...answer, cascaded: [cabinets] });
    await store.archive(['project-cabinets' as ProjectId]);
    expect(store.archiveCascadeCount()).toBe(1);

    gateway.projects.update = async () => answer;
    await store.archive(['project-cabinets' as ProjectId]);
    expect(store.archiveCascadeCount()).toBe(0);
  });

  it('under an archived owner a late refusal says Restore first, because its list cannot change', async () => {
    const projects = [root('project-attic', 'Legacy attic', { status: 'archived' }), child('project-shelving', 'Legacy shelving', 'project-attic')];
    const { store } = storeWith({ projects, failOn: { 'projects.update': new GatewayError('rule_violation', 409, 'project "project-shelving" still has live workstreams') } });
    await store.load('project-shelving' as ProjectId);

    expect(await store.archive()).toBe(false);

    expect(store.writeError()?.sentence).toBe('Restore “Legacy attic” first.');
  });

  it('a permission refusal keeps its wording, and nothing is painted', async () => {
    const { store } = storeWith({ projects: renovation(), failOn: { 'projects.update': new GatewayError('permission_denied', 403, 'no grant') } });
    await store.load('project-kitchen' as ProjectId);

    expect(await store.archive(['project-cabinets' as ProjectId])).toBe(false);

    // Slice 85.2 R21: a permission refusal says it was refused, not Try again.
    expect(store.writeError()?.sentence).toBe('Couldn’t archive “Kitchen”. You don’t have permission for this, so trying again won’t change it.');
    expect(store.project()?.status).not.toBe('archived');
  });

  it('restoreOwner applies cascaded, so a marked project’s page has no archived owner at once', async () => {
    const marker = { projectId: 'project-kitchen', status: 'active' };
    const kitchen = child('project-kitchen', 'Kitchen', 'project-renovation', { status: 'archived' });
    const cabinets = child('project-cabinets', 'Cabinets', 'project-kitchen', { status: 'archived', archivedWithProject: marker } as never);
    const { store, gateway } = storeWith({ projects: [root('project-renovation', 'Home renovation'), kitchen, cabinets] });
    await store.load('project-cabinets' as ProjectId);
    expect(store.archivedOwner()?.id).toBe('project-kitchen');
    const { archivedWithProject: _marker, ...revived } = cabinets as typeof cabinets & { archivedWithProject?: unknown };
    gateway.projects.update = async () => ({ project: { ...kitchen, status: 'active' as const }, operation: null, cascaded: [{ ...revived, status: 'active' as const } as typeof cabinets] });

    gateway.options.projects = [root('project-renovation', 'Home renovation'), { ...kitchen, status: 'active' }, { ...revived, status: 'active' } as typeof cabinets];

    expect(await store.restoreOwner('project-kitchen' as ProjectId, 'active')).not.toBeNull();

    expect(store.archivedOwner()).toBeNull();
    expect(store.project()?.status).toBe('active');
  });

  // Slice 82.3 R3.4: the shell words another owner's restore itself, so the write carries `feedback: 'own'`.
  it('restoreOwner returns the write\'s report and how many workstreams came back', async () => {
    const marker = { projectId: 'project-kitchen', status: 'active' };
    const kitchen = child('project-kitchen', 'Kitchen', 'project-renovation', { status: 'archived' });
    const cabinets = child('project-cabinets', 'Cabinets', 'project-kitchen', { status: 'archived', archivedWithProject: marker } as never);
    const reports: OperationWriteReport[] = [];
    TestBed.configureTestingModule({ providers: [{ provide: OPERATION_HISTORY_REPORTER, useValue: { begin: () => ({ committed: (report: OperationWriteReport) => reports.push(report), end: () => undefined }) } }] });
    const { store, gateway } = storeWith({ projects: [root('project-renovation', 'Home renovation'), kitchen, cabinets] });
    await store.load('project-cabinets' as ProjectId);
    const { archivedWithProject: _marker, ...revived } = cabinets as typeof cabinets & { archivedWithProject?: unknown };
    const operation = { historyId: 'history-kitchen', actionId: 'action-1', operation: 'project.reactivate', revision: 4, label: 'Restored "Kitchen" and 1 workstream',
      createdAt: '2026-09-02T00:00:00.000Z', expiresAt: '2026-09-09T00:00:00.000Z' } as OperationReceipt;
    gateway.projects.update = async () => ({ project: { ...kitchen, status: 'active' as const }, operation, cascaded: [{ ...revived, status: 'active' as const } as typeof cabinets] });

    const restored = await store.restoreOwner('project-kitchen' as ProjectId, 'active');

    const report = { projectId: 'project-kitchen', projectName: 'Kitchen', receipt: operation, feedback: 'own' };
    expect(restored).toEqual({ report, cascaded: 1 });
    expect(reports).toEqual([report]);
  });

  it('a restore answered as a no-op re-reads, so a marked page does not keep a stale record', async () => {
    const marker = { projectId: 'project-kitchen', status: 'active' };
    const kitchen = child('project-kitchen', 'Kitchen', 'project-renovation', { status: 'archived' });
    const cabinets = child('project-cabinets', 'Cabinets', 'project-kitchen', { status: 'archived', archivedWithProject: marker } as never);
    const { store, gateway } = storeWith({ projects: [root('project-renovation', 'Home renovation'), kitchen, cabinets] });
    await store.load('project-cabinets' as ProjectId);
    const live = { ...kitchen, status: 'active' as const };
    const { archivedWithProject: _marker, ...revived } = cabinets as typeof cabinets & { archivedWithProject?: unknown };
    gateway.options.projects = [root('project-renovation', 'Home renovation'), live, { ...revived, status: 'active' } as typeof cabinets];
    gateway.projects.update = async () => ({ project: live, operation: null });

    await store.restoreOwner('project-kitchen' as ProjectId, 'active');
    await TestBed.inject(ApplicationRef).whenStable();

    expect(store.archivedOwner()).toBeNull();
    expect(store.project()?.status).toBe('active');
  });

  it('words a late rule_violation as what to do, with the reason under Details, and re-reads the tree', async () => {
    const { store, gateway } = storeWith({
      projects: renovation(),
      failOn: { 'projects.update': new GatewayError('rule_violation', 409, 'project "project-cabinets" still has live workstreams') },
    });
    await store.load('project-cabinets' as ProjectId);
    const listsBefore = gateway.calls.filter(({ method }) => method === 'projects.list').length;

    expect(await store.archive()).toBe(false);
    await TestBed.inject(ApplicationRef).whenStable();

    expect(store.writeError()).toEqual({
      sentence: 'Nothing was archived: the workstreams under “Cabinets” changed since the list was shown. Choose Archive again to see the current list.',
      reason: expect.stringContaining('still has live workstreams'),
      refused: true,
    });
    expect(gateway.calls.filter(({ method }) => method === 'projects.list').length).toBeGreaterThan(listsBefore);
  });

  it('re-reads the tree after a late refusal, so the next confirmation knows the new workstream', async () => {
    const { store, gateway } = storeWith({ projects: renovation() });
    await store.load('project-cabinets' as ProjectId);
    expect(liveDescendantsOf(store)).toEqual([]);
    // An agent added a workstream since the last read; the domain refuses the archive.
    gateway.projects.update = async () => {
      Object.assign(gateway.options, { projects: [...renovation(), child('project-hinges', 'Hinges', 'project-cabinets')] });
      throw new GatewayError('rule_violation', 409, 'project "project-cabinets" still has live workstreams');
    };

    expect(await store.archive()).toBe(false);
    await TestBed.inject(ApplicationRef).whenStable();

    expect(liveDescendantIds(liveDescendantsOf(store))).toEqual(['project-hinges']);
  });

  it('keeps “Try again” for an archive that retrying can fix', async () => {
    const { store, gateway } = storeWith({
      projects: renovation(),
      failOn: { 'projects.update': new GatewayError('unreachable', 0, 'offline') },
    });
    await store.load('project-cabinets' as ProjectId);
    const listsBefore = gateway.calls.filter(({ method }) => method === 'projects.list').length;

    expect(await store.archive()).toBe(false);
    await TestBed.inject(ApplicationRef).whenStable();

    expect(store.writeError()?.sentence).toBe('Couldn’t archive “Cabinets”. Try again.');
    expect(gateway.calls.filter(({ method }) => method === 'projects.list').length).toBe(listsBefore);
  });
});

/**
 * Slice 85.5 step 3: the canvas's layout picker writes `projectLayoutMode` through its own path, last write wins by
 * a per-field sequence (as `ProjectPageStore.writePlacementField` does for a span): replies may land in any order,
 * only the latest choice speaks on screen, and a stale success still advances the last confirmed mode.
 */
describe('ProjectWorkspaceStore — setLayoutMode (Slice 85.5, §27, §28)', () => {
  const held = (projects = renovation()) => {
    const gateway = new FakeWorkManagerGateway({ projects });
    const calls: { input: unknown; reply: ReturnType<typeof deferred<ProjectWriteResult>>; fail: (error: unknown) => void }[] = [];
    gateway.projects.update = (_id, input) => {
      let fail!: (error: unknown) => void;
      const reply = deferred<ProjectWriteResult>();
      const promise = new Promise<ProjectWriteResult>((resolve, reject) => { void reply.promise.then(resolve); fail = reject; });
      calls.push({ input, reply, fail });
      return promise;
    };
    TestBed.configureTestingModule({
      providers: [
        ProjectWorkspaceStore,
        { provide: WORK_MANAGER_GATEWAY, useValue: gateway },
        { provide: LIVE_UPDATES, useValue: new FakeLiveUpdates() },
      ],
    });
    return { store: TestBed.inject(ProjectWorkspaceStore), calls };
  };
  const written = (mode: 'flow' | 'grid', overrides: Record<string, unknown> = {}): ProjectWriteResult =>
    ({ project: root('project-renovation', 'Home renovation', { projectLayoutMode: mode, ...overrides }), operation: null });

  it('paints at once, writes only projectLayoutMode once, and keeps it when the write lands', async () => {
    const { store, calls } = held();
    await store.load('project-renovation' as ProjectId);

    const writing = store.setLayoutMode('grid');
    expect(store.project()?.projectLayoutMode).toBe('grid');
    expect(store.projectWritePending()).toBe(true);
    expect(calls.map(({ input }) => input)).toEqual([{ projectLayoutMode: 'grid' }]);

    calls[0]!.reply.resolve(written('grid'));
    expect(await writing).toBe(true);
    expect(store.project()?.projectLayoutMode).toBe('grid');
    expect(store.projectWritePending()).toBe(false);
    expect(store.writeError()).toBeNull();
  });

  it('writes nothing for the mode already shown', async () => {
    const { store, calls } = held();
    await store.load('project-renovation' as ProjectId);

    expect(await store.setLayoutMode('flow')).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it('writes nothing on a read-only (archived) project', async () => {
    const { store, calls } = held([root('project-renovation', 'Home renovation', { status: 'archived' })]);
    await store.load('project-renovation' as ProjectId);
    expect(store.readOnly()).toBe(true);

    expect(await store.setLayoutMode('grid')).toBe(false);
    expect(calls).toHaveLength(0);
  });

  it('rolls a failed write back to the confirmed mode and says “Couldn’t change the layout of”', async () => {
    const { store, calls } = held();
    await store.load('project-renovation' as ProjectId);

    const writing = store.setLayoutMode('grid');
    calls[0]!.fail(new GatewayError('unreachable', 0, 'host down'));

    expect(await writing).toBe(false);
    expect(store.project()?.projectLayoutMode).toBe('flow');
    expect(store.writeError()?.sentence).toMatch(/^Couldn’t change the layout of “Home renovation”\./);
    expect(store.writeError()?.sentence).not.toContain('the date of');
  });

  it('keeps the latest choice when replies land out of order, repainting no other field', async () => {
    const { store, calls } = held();
    await store.load('project-renovation' as ProjectId);

    const grid = store.setLayoutMode('grid');
    const flow = store.setLayoutMode('flow');
    expect(store.project()?.projectLayoutMode).toBe('flow');
    expect(calls.map(({ input }) => input)).toEqual([{ projectLayoutMode: 'grid' }, { projectLayoutMode: 'flow' }]);

    // Flow's reply first, then Grid's: the server's record carries a name the screen must not take from it.
    calls[1]!.reply.resolve(written('flow', { name: 'Renamed elsewhere' }));
    await flow;
    calls[0]!.reply.resolve(written('grid', { name: 'Renamed elsewhere' }));
    await grid;

    expect(store.project()?.projectLayoutMode).toBe('flow');
    expect(store.project()?.name).toBe('Home renovation');
    expect(store.writeError()).toBeNull();
  });

  it('changes nothing and sets no error when an older choice fails after the latest succeeded', async () => {
    const { store, calls } = held();
    await store.load('project-renovation' as ProjectId);

    const grid = store.setLayoutMode('grid');
    const flow = store.setLayoutMode('flow');
    calls[1]!.reply.resolve(written('flow'));
    await flow;
    calls[0]!.fail(new GatewayError('unreachable', 0, 'host down'));
    await grid;

    expect(store.project()?.projectLayoutMode).toBe('flow');
    expect(store.writeError()).toBeNull();
  });

  it('restores the last confirmed mode when the latest fails, a stale success having advanced it', async () => {
    const { store, calls } = held();
    await store.load('project-renovation' as ProjectId);

    const grid = store.setLayoutMode('grid');
    const flow = store.setLayoutMode('flow');
    // Grid (older) lands: the confirmed mode is grid, though the screen stays on the latest choice, flow.
    calls[0]!.reply.resolve(written('grid'));
    await grid;
    expect(store.project()?.projectLayoutMode).toBe('flow');
    calls[1]!.fail(new GatewayError('unreachable', 0, 'host down'));
    await flow;

    expect(store.project()?.projectLayoutMode).toBe('grid');
    expect(store.writeError()?.sentence).toMatch(/^Couldn’t change the layout of “Home renovation”\./);
  });

  it('repaints the confirmed mode when a stale success lands after the latest failed', async () => {
    const { store, calls } = held();
    await store.load('project-renovation' as ProjectId);

    const grid = store.setLayoutMode('grid');
    const flow = store.setLayoutMode('flow');
    calls[1]!.fail(new GatewayError('unreachable', 0, 'host down'));
    await flow;
    // The latest failed with nothing confirmed yet: back to the first mode, flow.
    expect(store.project()?.projectLayoutMode).toBe('flow');
    calls[0]!.reply.resolve(written('grid'));
    await grid;

    // The server now holds grid, and nothing newer is in flight, so the screen follows it.
    expect(store.project()?.projectLayoutMode).toBe('grid');
  });

  // Step 9 review: the confirmed mode belongs to one load. A choice still in flight on the project left behind must not
  // lend its confirmed mode to the next project's failed choice.
  it('rolls a failed choice back to this project’s mode while another project’s choice is still in flight', async () => {
    const { store, calls } = held([
      root('project-renovation', 'Home renovation'),
      child('project-kitchen', 'Kitchen', 'project-renovation', { projectLayoutMode: 'grid' }),
    ]);
    await store.load('project-renovation' as ProjectId);
    const left = store.setLayoutMode('grid');

    await store.load('project-kitchen' as ProjectId);
    expect(store.project()?.projectLayoutMode).toBe('grid');
    const writing = store.setLayoutMode('flow');
    calls[1]!.fail(new GatewayError('unreachable', 0, 'host down'));
    expect(await writing).toBe(false);

    expect(store.project()?.projectLayoutMode).toBe('grid');
    calls[0]!.reply.resolve(written('grid'));
    await left;
    expect(store.project()?.projectLayoutMode).toBe('grid');
  });

  // Step 9 review: a header write (a rename) sends no layout, so neither its reply nor its rollback may repaint one.
  it('keeps a layout chosen while a rename is in flight, whether the rename lands or fails', async () => {
    for (const outcome of ['lands', 'fails'] as const) {
      TestBed.resetTestingModule();
      const { store, calls } = held();
      await store.load('project-renovation' as ProjectId);

      const renaming = store.rename('Kitchen and bath');
      const choosing = store.setLayoutMode('grid');
      calls[1]!.reply.resolve(written('grid'));
      await choosing;
      // The rename's record was read before the layout write: it still says flow.
      if (outcome === 'lands') calls[0]!.reply.resolve(written('flow', { name: 'Kitchen and bath' }));
      else calls[0]!.fail(new GatewayError('unreachable', 0, 'host down'));
      await renaming;

      expect(store.project()?.projectLayoutMode, outcome).toBe('grid');
      expect(store.project()?.name, outcome).toBe(outcome === 'lands' ? 'Kitchen and bath' : 'Home renovation');
    }
  });

  it('reports each landed choice to the header’s history', async () => {
    const reporter = provideRecordingReporter();
    const { store, calls } = held();
    await store.load('project-renovation' as ProjectId);

    const writing = store.setLayoutMode('grid');
    calls[0]!.reply.resolve(written('grid'));
    await writing;

    expect(reporter.reports().map(({ projectId }) => projectId)).toEqual(['project-renovation']);
  });
});
