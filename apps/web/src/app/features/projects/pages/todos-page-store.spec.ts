import { TestBed } from '@angular/core/testing';
import {
  ProjectSchema,
  OperationReceiptSchema,
  TaskSchema,
  type LiveEvent,
  type ProjectId,
  type ProjectPageId,
  type ProjectTodoItem,
  type SectionId,
  type Task,
  type TaskId,
  type TaskWriteResult,
  type OperationReceipt,
} from '@cwm/contracts';
import { describe, expect, it, vi } from 'vitest';
import { GatewayError } from '../../../core/gateway/gateway-error';
import { WORK_MANAGER_GATEWAY, type WorkManagerGateway } from '../../../core/gateway/work-manager-gateway';
import { LIVE_UPDATES } from '../../../core/live/live-updates';
import { provideRecordingReporter } from '../../../core/history/testing/recording-reporter';
import { FakeLiveUpdates } from '../../../core/live/testing/fake-live-updates';
import { TodosPageStore } from './todos-page-store';

const AT = '2026-08-27T16:00:00.000Z';
const ROOT = 'project-root' as ProjectId;
const OTHER_ROOT = 'project-other' as ProjectId;

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};

const task = (id: string, overrides: Record<string, unknown> = {}): Task =>
  TaskSchema.parse({
    id,
    projectId: ROOT,
    sectionId: 'section-a',
    title: `Task ${id}`,
    status: 'todo',
    priority: 'medium',
    createdAt: AT,
    updatedAt: AT,
    ...overrides,
  });

const taskWrite = (value: Task): TaskWriteResult => ({ task: value, operation: null });
const receipt = (): OperationReceipt => OperationReceiptSchema.parse({
  historyId: 'history-kitchen',
  actionId: 'operation-delete-parent',
  operation: 'task.archive',
  revision: 1,
  label: 'Archived "Task task-parent"',
  createdAt: AT,
  expiresAt: '2026-08-28T16:00:00.000Z',
});

const taskItem = (id: string, overrides: Record<string, unknown> = {}): ProjectTodoItem => ({
  kind: 'task',
  task: task(id, overrides),
  origin: {
    projectId: ROOT,
    pageId: 'page-project-root' as ProjectPageId,
    pageKind: 'home',
    breadcrumb: [{ projectId: ROOT, name: 'Renovation' }],
    sectionId: 'section-a' as SectionId,
    sectionName: 'This week',
  },
});

const subprojectItem = (id: string, overrides: Record<string, unknown> = {}): ProjectTodoItem => ({
  kind: 'subproject',
  project: ProjectSchema.parse({
    id,
    workspaceId: 'workspace-demo',
    kind: 'subproject',
    parentProjectId: ROOT,
    name: `Unit ${id}`,
    status: 'active',
    projectLayoutMode: 'flow',
    createdAt: AT,
    updatedAt: AT,
    ...overrides,
  }) as Extract<ProjectTodoItem, { kind: 'subproject' }>['project'],
  origin: {
    projectId: id as ProjectId,
    pageId: `page-${id}` as ProjectPageId,
    pageKind: 'work',
    breadcrumb: [
      { projectId: ROOT, name: 'Renovation' },
      { projectId: id as ProjectId, name: `Unit ${id}` },
    ],
  },
});

interface SetupOptions {
  items?: ProjectTodoItem[];
  todosGet?: (projectId: ProjectId) => Promise<{ projectId: ProjectId; items: ProjectTodoItem[] }>;
  completeTask?: (id: TaskId) => Promise<TaskWriteResult>;
  updateTask?: WorkManagerGateway['tasks']['update'];
  archiveTask?: (id: TaskId) => Promise<TaskWriteResult>;
  updateProject?: (id: ProjectId, input: Record<string, unknown>) => Promise<unknown>;
}

const setup = (options: SetupOptions = {}) => {
  const items = options.items ?? [taskItem('task-1'), subprojectItem('project-kitchen')];
  const todosGet = vi.fn(options.todosGet ?? (async (projectId: ProjectId) => ({ projectId, items })));
  const completeTask = vi.fn(
    options.completeTask ??
      (async (id: TaskId) => taskWrite(task(id, { status: 'done', completedAt: '2026-08-28T09:00:00.000Z' }))),
  );
  const archiveTask = vi.fn(
    options.archiveTask ?? (async (id: TaskId) => taskWrite(task(id, { archivedAt: AT }))),
  );
  const updateTask = vi.fn(options.updateTask ?? (async (id: TaskId) => taskWrite(task(id))));
  const updateProject = vi.fn(
    options.updateProject ??
      // The Slice 39 write envelope: the store reconciles from `project` and ignores the receipt.
      (async (id: ProjectId, input: Record<string, unknown>) => ({
        project: {
          ...(subprojectItem(id) as Extract<ProjectTodoItem, { kind: 'subproject' }>).project,
          ...input,
          completedAt: '2026-08-28T09:00:00.000Z',
        },
        operation: null,
      })),
  );
  const gateway = {
    todos: { get: todosGet },
    tasks: { complete: completeTask, archive: archiveTask, update: updateTask },
    projects: { update: updateProject },
  } as unknown as WorkManagerGateway;
  const live = new FakeLiveUpdates();

  TestBed.configureTestingModule({
    providers: [
      TodosPageStore,
      { provide: WORK_MANAGER_GATEWAY, useValue: gateway },
      { provide: LIVE_UPDATES, useValue: live },
    ],
  });

  return { store: TestBed.inject(TodosPageStore), live, todosGet, completeTask, archiveTask, updateProject, updateTask };
};

/** The store's own microtask chain, drained the way every other live-refresh spec drains it. */
const settleLive = async () => {
  for (let index = 0; index < 12; index += 1) await Promise.resolve();
};

const statusOf = (store: TodosPageStore, id: string): string | undefined => {
  const item = store.items().find((candidate) => (candidate.kind === 'task' ? candidate.task.id : candidate.project.id) === id);
  return item === undefined ? undefined : item.kind === 'task' ? item.task.status : item.project.status;
};

describe('TodosPageStore — reading (§34, §62)', () => {
  it('loads a chronology, an empty root, and an unreadable one it can retry', async () => {
    const { store } = setup({ items: [] });

    await store.load(ROOT);

    expect(store.items()).toEqual([]);
    expect(store.loading()).toBe(false);
    expect(store.error()).toBeNull();
  });

  // Slice 85.2 R20 (L4-002): the failure names whose todos did not load, when the page knows the root's name.
  it('names the root’s todos in a failed read when given its name', async () => {
    const { store } = setup({ todosGet: async () => { throw new GatewayError('internal_error', 500, 'boom'); } });

    await store.load(ROOT, 'Home renovation');
    expect(store.error()?.sentence).toBe('Couldn’t load Home renovation’s todos.');
  });

  it('reports a failed read and recovers on retry', async () => {
    let reads = 0;
    const { store } = setup({
      todosGet: async (projectId) => {
        reads += 1;
        if (reads === 1) throw new GatewayError('unreachable', 0, 'the host is not answering');
        return { projectId, items: [taskItem('task-1')] };
      },
    });

    await store.load(ROOT);
    expect(store.error()).toEqual({ sentence: 'Couldn’t reach your workspace, so this list didn’t load.', reason: 'the host is not answering' });
    expect(store.items()).toEqual([]);

    // Slice 78: Try again keeps the failure on screen, busy, until the read answers.
    const retrying = store.retry();
    expect(store.loading()).toBe(true);
    expect(store.error()?.reason).toBe('the host is not answering');
    await retrying;

    expect(store.error()).toBeNull();
    expect(store.items()).toHaveLength(1);
  });

  // Slice 79, Q7: an archived root answers no rows and how many a restore would bring back.
  it('follows the result’s hiddenItemCount, 0 when absent, and never keeps a count over a failure', async () => {
    let answer: () => Promise<{ projectId: ProjectId; items: ProjectTodoItem[]; hiddenItemCount?: number }> =
      async () => ({ projectId: ROOT, items: [], hiddenItemCount: 6 });
    const { store } = setup({ todosGet: () => answer() });

    expect(store.hiddenCount()).toBe(0);
    await store.load(ROOT);
    expect(store.hiddenCount()).toBe(6);

    // After a restore the live answer carries rows and no count.
    answer = async () => ({ projectId: ROOT, items: [taskItem('task-1')] });
    await store.retry();
    expect(store.hiddenCount()).toBe(0);
    expect(store.items()).toHaveLength(1);

    answer = async () => ({ projectId: ROOT, items: [], hiddenItemCount: 3 });
    await store.retry();
    expect(store.hiddenCount()).toBe(3);
    answer = async () => {
      throw new GatewayError('unreachable', 0, 'the host is not answering');
    };
    await store.retry();
    expect(store.error()).not.toBeNull();
    expect(store.hiddenCount()).toBe(0);
  });

  it('keeps terminal rows exactly as the chronology answers them', async () => {
    const { store } = setup({
      items: [taskItem('task-done', { status: 'done' }), taskItem('task-cancelled', { status: 'cancelled' })],
    });

    await store.load(ROOT);

    expect(store.items().map((item) => (item.kind === 'task' ? item.task.status : null))).toEqual(['done', 'cancelled']);
  });
});

describe('TodosPageStore — completing (§34, §63)', () => {
  it('completes each kind through its own canonical operation', async () => {
    const { store, completeTask, updateProject } = setup();
    await store.load(ROOT);

    expect(await store.complete(store.items()[0]!)).toBe(true);
    expect(await store.complete(store.items()[1]!)).toBe(true);

    expect(completeTask).toHaveBeenCalledWith('task-1');
    expect(updateProject).toHaveBeenCalledWith('project-kitchen', { status: 'completed' });
    expect(statusOf(store, 'task-1')).toBe('done');
    expect(statusOf(store, 'project-kitchen')).toBe('completed');
  });

  it('takes the canonical record back, including its completion timestamp', async () => {
    const { store } = setup();
    await store.load(ROOT);

    await store.complete(store.items()[0]!);

    const row = store.items().find((item) => item.kind === 'task' && item.task.id === 'task-1');
    expect(row?.kind === 'task' && row.task.completedAt).toBe('2026-08-28T09:00:00.000Z');
  });

  it('paints the pending status immediately and rolls back exactly on rejection', async () => {
    const gate = deferred<TaskWriteResult>();
    const { store } = setup({ items: [taskItem('task-1', { status: 'in_progress' })], completeTask: () => gate.promise });
    await store.load(ROOT);

    const write = store.complete(store.items()[0]!);
    expect(statusOf(store, 'task-1')).toBe('done');
    expect(store.completing()).toBe('task-1');

    gate.reject(new GatewayError('conflict', 409, 'the task is archived'));

    expect(await write).toBe(false);
    // The *precise* prior status, not a guess at `todo`.
    expect(statusOf(store, 'task-1')).toBe('in_progress');
    // Slice 75: a completion failure belongs to its row, not the page.
    expect(store.writeError()).toBeNull();
    expect(store.rowErrors().get('task-1')).toEqual({ sentence: expect.stringMatching(/^Couldn’t complete “.+”. Try again.$/), reason: 'the task is archived' });
    expect(store.completing()).toBeNull();
  });

  it('keeps one row error per row, cleared by that row’s next attempt and by a load (Slice 75)', async () => {
    const complete = vi.fn()
      .mockRejectedValueOnce(new GatewayError('unreachable', 0, 'offline'))
      .mockRejectedValueOnce(new GatewayError('unreachable', 0, 'offline'))
      .mockImplementation(() => new Promise<TaskWriteResult>(() => undefined));
    const { store } = setup({ items: [taskItem('task-1'), taskItem('task-2')], completeTask: complete });
    await store.load(ROOT);

    await store.complete(store.items()[0]!);
    await store.complete(store.items()[1]!);
    expect([...store.rowErrors().keys()]).toEqual(['task-1', 'task-2']);

    void store.complete(store.items()[0]!);
    expect([...store.rowErrors().keys()]).toEqual(['task-2']);

    await store.load(ROOT);
    expect(store.rowErrors().size).toBe(0);
  });

  it('gates a second click on the same row and a click on another while one is in flight', async () => {
    const gate = deferred<TaskWriteResult>();
    const { store, completeTask } = setup({ completeTask: () => gate.promise });
    await store.load(ROOT);

    const first = store.complete(store.items()[0]!);
    const again = store.complete(store.items()[0]!);
    const other = store.complete(store.items()[1]!);

    expect(await again).toBe(false);
    expect(await other).toBe(false);
    gate.resolve(taskWrite(task('task-1', { status: 'done' })));
    expect(await first).toBe(true);
    expect(completeTask).toHaveBeenCalledTimes(1);
  });

  it('refuses to complete a row that is already finished', async () => {
    const { store, completeTask } = setup({ items: [taskItem('task-done', { status: 'done' })] });
    await store.load(ROOT);

    expect(await store.complete(store.items()[0]!)).toBe(false);
    expect(completeTask).not.toHaveBeenCalled();
  });
});

describe('TodosPageStore — deleting tasks (§34)', () => {
  it('soft archives a descendant subtree, serializes against Complete, and reports its owning-project receipt', async () => {
    const reporter = provideRecordingReporter();
    const write = deferred<TaskWriteResult>();
    const parent = taskItem('task-parent', { projectId: 'project-kitchen' as ProjectId });
    const child = taskItem('task-child', { projectId: 'project-kitchen' as ProjectId, parentTaskId: 'task-parent' });
    const grandchild = taskItem('task-grandchild', { projectId: 'project-kitchen' as ProjectId, parentTaskId: 'task-child' });
    const unrelated = taskItem('task-unrelated');
    const project = subprojectItem('project-kitchen');
    const { store, archiveTask, completeTask } = setup({
      items: [parent, child, grandchild, unrelated, project],
      archiveTask: () => write.promise,
    });
    await store.load(ROOT);

    const deleting = store.delete(parent);
    expect(store.deleting()).toBe('task-parent');
    expect(store.items().map((item) => item.kind === 'task' ? item.task.id : item.project.id)).toEqual([
      'task-unrelated',
      'project-kitchen',
    ]);
    expect(await store.complete(unrelated)).toBe(false);
    expect(completeTask).not.toHaveBeenCalled();
    expect(archiveTask).toHaveBeenCalledWith('task-parent');

    const action = receipt();
    write.resolve({ task: task('task-parent', { projectId: 'project-kitchen', archivedAt: AT }), operation: action });
    expect(await deleting).toBe(true);
    expect(store.deleting()).toBeNull();
    expect(reporter.events).toEqual(['begin', { projectId: 'project-kitchen', receipt: action, feedback: 'own' }, 'end']);
    expect(store.lastFeedbackReport()).toEqual({ projectId: 'project-kitchen', receipt: action, feedback: 'own' });
  });

  it('rejects Delete while Complete is pending', async () => {
    const completion = deferred<TaskWriteResult>();
    const completeHarness = setup({ completeTask: () => completion.promise });
    await completeHarness.store.load(ROOT);
    const completeWrite = completeHarness.store.complete(completeHarness.store.items()[0]!);
    expect(await completeHarness.store.delete(completeHarness.store.items()[1]!)).toBe(false);
    expect(completeHarness.archiveTask).not.toHaveBeenCalled();
    completion.resolve(taskWrite(task('task-1', { status: 'done', completedAt: AT })));
    await completeWrite;
  });

  it('restores the exact subtree after an archive failure', async () => {
    const parent = taskItem('task-parent');
    const child = taskItem('task-child', { parentTaskId: 'task-parent' });
    const original = [parent, child];
    const failed = setup({
      items: original,
      archiveTask: async () => { throw new GatewayError('conflict', 409, 'the task cannot be archived'); },
    });
    await failed.store.load(ROOT);

    expect(await failed.store.delete(parent)).toBe(false);
    expect(failed.store.items()).toEqual(original);
    expect(failed.store.deleting()).toBeNull();
    expect(failed.store.writeError()).toEqual({ sentence: expect.stringMatching(/^Couldn’t remove “.+”. Try again.$/), reason: 'the task cannot be archived' });
  });
});

describe('TodosPageStore — reopening tasks (§34, §62, §63)', () => {
  it('paints todo without completedAt, then adopts the server record and reports its owner', async () => {
    const reporter = provideRecordingReporter();
    const gate = deferred<TaskWriteResult>();
    const item = taskItem('task-done', { projectId: 'project-kitchen', status: 'done', completedAt: AT });
    const { store, updateTask } = setup({ items: [item], updateTask: () => gate.promise });
    await store.load(ROOT);

    const reopening = store.reopen(item);
    const optimistic = store.items()[0]!;
    expect(optimistic.kind === 'task' && optimistic.task.status).toBe('todo');
    expect(optimistic.kind === 'task' && optimistic.task).not.toHaveProperty('completedAt');
    expect(store.completing()).toBe('task-done');
    expect(updateTask).toHaveBeenCalledWith('task-done', { status: 'todo' });
    expect(reporter.events).toEqual(['begin']);

    const canonical = task('task-done', { projectId: 'project-kitchen', title: 'Server title', updatedAt: '2026-08-27T18:00:00.000Z' });
    const operation = OperationReceiptSchema.parse({ ...receipt(), operation: 'task.update', label: 'Updated "Server title"' });
    gate.resolve({ task: canonical, operation });
    expect(await reopening).toBe(true);
    expect(store.items()).toEqual([{ ...item, task: canonical }]);
    expect(store.completing()).toBeNull();
    expect(reporter.events).toEqual(['begin', { projectId: 'project-kitchen', receipt: operation }, 'end']);
  });

  it('restores the exact item and completion timestamp with a visible write error after rejection', async () => {
    const before = taskItem('task-done', { status: 'done', completedAt: AT, priority: 'high' });
    const gate = deferred<TaskWriteResult>();
    const { store } = setup({ items: [before], updateTask: () => gate.promise });
    await store.load(ROOT);

    const reopening = store.reopen(before);
    gate.reject(new GatewayError('conflict', 409, 'the task is archived'));
    expect(await reopening).toBe(false);
    expect(store.items()).toEqual([before]);
    expect(store.writeError()).toBeNull();
    expect(store.rowErrors().get('task-done')).toEqual({ sentence: expect.stringMatching(/^Couldn’t reopen “.+”. Try again.$/), reason: 'the task is archived' });
    expect(store.completing()).toBeNull();
  });

  it.each(['success', 'failure'] as const)('drops a late reopen %s after another root is loaded', async (outcome) => {
    const gate = deferred<TaskWriteResult>();
    const before = taskItem('task-done', { status: 'done', completedAt: AT });
    const current = taskItem('task-current', { projectId: OTHER_ROOT });
    const { store, updateTask } = setup({
      todosGet: async (projectId) => ({ projectId, items: projectId === ROOT ? [before] : [current] }),
      updateTask: () => gate.promise,
    });
    await store.load(ROOT);
    const reopening = store.reopen(before);
    expect(updateTask).toHaveBeenCalledOnce();
    await store.load(OTHER_ROOT);
    if (outcome === 'success') gate.resolve(taskWrite(task('task-done')));
    else gate.reject(new GatewayError('unreachable', 0, 'old root failed'));
    expect(await reopening).toBe(false);
    expect(store.items()).toEqual([current]);
    expect(store.writeError()).toBeNull();
    expect(store.rowErrors().size).toBe(0);
    expect(store.completing()).toBeNull();
  });

  it('discards a read already running when reopen starts, and coalesces frames behind the write', async () => {
    const staleRead = deferred<{ projectId: ProjectId; items: ProjectTodoItem[] }>();
    const write = deferred<TaskWriteResult>();
    const before = taskItem('task-done', { status: 'done', completedAt: AT });
    const after = taskItem('task-done');
    let reads = 0;
    const { store, live, todosGet } = setup({
      updateTask: () => write.promise,
      todosGet: async (projectId) => {
        reads += 1;
        if (reads === 1) return { projectId, items: [before] };
        if (reads === 2) return staleRead.promise;
        return { projectId, items: [after] };
      },
    });
    await store.load(ROOT);
    const frame: LiveEvent = { type: 'task.updated', entityId: 'task-done', projectId: ROOT, rootProjectId: ROOT };
    live.emit(frame);
    await settleLive();
    const reopening = store.reopen(before);
    live.emit(frame);
    live.emit(frame);
    staleRead.resolve({ projectId: ROOT, items: [before] });
    await settleLive();
    expect(store.items()).toEqual([after]);
    expect(todosGet).toHaveBeenCalledTimes(2);

    write.resolve(taskWrite(task('task-done')));
    expect(await reopening).toBe(true);
    await settleLive();
    expect(todosGet).toHaveBeenCalledTimes(3);
    expect(store.items()).toEqual([after]);
  });

  it('refuses reopen before load, for non-done tasks and for workstreams', async () => {
    const done = taskItem('task-done', { status: 'done', completedAt: AT });
    const { store, updateTask } = setup({ items: [done] });
    expect(await store.reopen(done)).toBe(false);
    await store.load(ROOT);
    for (const status of ['todo', 'in_progress', 'blocked', 'cancelled']) {
      expect(await store.reopen(taskItem('task-open', { status }))).toBe(false);
    }
    expect(await store.reopen(subprojectItem('project-done', { status: 'completed' }))).toBe(false);
    expect(updateTask).not.toHaveBeenCalled();
    expect(await store.reopen(done)).toBe(true);
  });

  it('discards a pre-reopen read even when it answers after the write settled', async () => {
    const staleRead = deferred<{ projectId: ProjectId; items: ProjectTodoItem[] }>();
    const write = deferred<TaskWriteResult>();
    const before = taskItem('task-done', { status: 'done', completedAt: AT });
    const after = taskItem('task-done');
    let reads = 0;
    const { store, live, todosGet } = setup({
      updateTask: () => write.promise,
      todosGet: async (projectId) => {
        reads += 1;
        if (reads === 1) return { projectId, items: [before] };
        if (reads === 2) return staleRead.promise;
        return { projectId, items: [after] };
      },
    });
    await store.load(ROOT);
    live.emit({ type: 'task.updated', entityId: 'task-done', projectId: ROOT, rootProjectId: ROOT });
    await settleLive();
    const reopening = store.reopen(before);
    expect(todosGet).toHaveBeenCalledTimes(2);
    write.resolve(taskWrite(task('task-done')));
    expect(await reopening).toBe(true);
    staleRead.resolve({ projectId: ROOT, items: [before] });
    await settleLive();
    expect(store.items()).toEqual([after]);
    expect(todosGet).toHaveBeenCalledTimes(3);
  });

  it.each(['complete', 'delete'] as const)('refuses reopen while a %s holds the write slot', async (action) => {
    const gate = deferred<TaskWriteResult>();
    const open = taskItem('task-open');
    const done = taskItem('task-done', { status: 'done', completedAt: AT });
    const { store, updateTask } = setup({ items: [open, done], completeTask: () => gate.promise, archiveTask: () => gate.promise });
    await store.load(ROOT);
    const writing = store[action](open);
    expect(await store.reopen(done)).toBe(false);
    expect(updateTask).not.toHaveBeenCalled();
    gate.resolve(taskWrite(task('task-open', { status: 'done', completedAt: AT })));
    await writing;
    expect(await store.reopen(done)).toBe(true);
  });

  it('holds the same write slot against another reopen, completion and Delete', async () => {
    const gate = deferred<TaskWriteResult>();
    const done = taskItem('task-done', { status: 'done', completedAt: AT });
    const open = taskItem('task-open');
    const { store, updateTask, completeTask, archiveTask } = setup({ items: [done, open], updateTask: () => gate.promise });
    await store.load(ROOT);
    const reopening = store.reopen(done);
    expect(await store.reopen(done)).toBe(false);
    expect(await store.complete(open)).toBe(false);
    expect(await store.delete(open)).toBe(false);
    expect(updateTask).toHaveBeenCalledTimes(1);
    expect(completeTask).not.toHaveBeenCalled();
    expect(archiveTask).not.toHaveBeenCalled();
    gate.resolve(taskWrite(task('task-done')));
    await reopening;
  });

  it('suppresses an outstanding reopen after the page is destroyed', async () => {
    const gate = deferred<TaskWriteResult>();
    const before = taskItem('task-done', { status: 'done', completedAt: AT });
    const { store, updateTask } = setup({ items: [before], updateTask: () => gate.promise });
    await store.load(ROOT);
    const reopening = store.reopen(before);
    expect(updateTask).toHaveBeenCalledOnce();
    const snapshot = store.items();
    TestBed.resetTestingModule();
    gate.resolve(taskWrite(task('task-done', { title: 'Late title' })));
    expect(await reopening).toBe(false);
    expect(store.items()).toEqual(snapshot);
    expect(store.writeError()).toBeNull();
  });
});

describe('TodosPageStore — races and lifetime (§62, §63)', () => {
  it('does not let a stale write release the current root write slot', async () => {
    const staleCompletion = deferred<TaskWriteResult>();
    const currentDeletion = deferred<TaskWriteResult>();
    const staleDeletion = deferred<TaskWriteResult>();
    const currentCompletion = deferred<TaskWriteResult>();
    const { store, live, todosGet } = setup({
      todosGet: async (projectId) => ({
        projectId,
        items: [taskItem(projectId === ROOT ? 'task-root' : 'task-other-root', { projectId })],
      }),
      completeTask: (id) => id === 'task-root' ? staleCompletion.promise : currentCompletion.promise,
      archiveTask: (id) => id === 'task-root' ? staleDeletion.promise : currentDeletion.promise,
    });

    await store.load(ROOT);
    const oldCompletion = store.complete(store.items()[0]!);
    await store.load(OTHER_ROOT);
    const currentDelete = store.delete(store.items()[0]!);
    staleCompletion.resolve(taskWrite(task('task-root', { status: 'done', completedAt: AT })));
    await oldCompletion;

    live.emit({ type: 'task.updated', entityId: 'task-other-root', projectId: OTHER_ROOT, rootProjectId: OTHER_ROOT });
    await settleLive();
    expect(todosGet).toHaveBeenCalledTimes(2);
    currentDeletion.resolve(taskWrite(task('task-other-root', { projectId: OTHER_ROOT, archivedAt: AT })));
    await currentDelete;
    await settleLive();
    expect(todosGet).toHaveBeenCalledTimes(3);

    await store.load(ROOT);
    const oldDeletion = store.delete(store.items()[0]!);
    await store.load(OTHER_ROOT);
    const currentComplete = store.complete(store.items()[0]!);
    staleDeletion.resolve(taskWrite(task('task-root', { archivedAt: AT })));
    await oldDeletion;

    live.emit({ type: 'task.updated', entityId: 'task-other-root', projectId: OTHER_ROOT, rootProjectId: OTHER_ROOT });
    await settleLive();
    expect(todosGet).toHaveBeenCalledTimes(5);
    currentCompletion.resolve(taskWrite(task('task-other-root', { projectId: OTHER_ROOT, status: 'done', completedAt: AT })));
    await currentComplete;
    await settleLive();
    expect(todosGet).toHaveBeenCalledTimes(6);
  });

  it('lets a pending write finish before applying a queued read, so nothing clobbers optimism', async () => {
    const write = deferred<TaskWriteResult>();
    let reads = 0;
    const { store, live } = setup({
      completeTask: () => write.promise,
      // Every read after the first is the host answering *after* the write committed.
      todosGet: async (projectId) => {
        reads += 1;
        return { projectId, items: [reads === 1 ? taskItem('task-1') : taskItem('task-1', { status: 'done', completedAt: AT })] };
      },
    });
    await store.load(ROOT);

    const completion = store.complete(store.items()[0]!);
    // The host flushes its §62 frame at commit, so this is the mutation's own echo arriving
    // before its response — carrying the pre-write row.
    live.emit({ type: 'task.updated', entityId: 'task-1', projectId: ROOT, rootProjectId: ROOT });
    await settleLive();
    expect(statusOf(store, 'task-1')).toBe('done');

    write.resolve(taskWrite(task('task-1', { status: 'done', completedAt: AT })));
    await completion;
    await settleLive();

    expect(statusOf(store, 'task-1')).toBe('done');
  });

  /**
   * The other half of the same hazard: a read that was **already running** when the completion
   * started. Deferring only the reads that have not begun leaves this one free to land its
   * pre-write snapshot on top of the settled row.
   */
  it('discards a read that started before the completion and re-reads instead', async () => {
    const inFlight = deferred<{ projectId: ProjectId; items: ProjectTodoItem[] }>();
    const write = deferred<TaskWriteResult>();
    let reads = 0;
    const { store, live, todosGet } = setup({
      completeTask: () => write.promise,
      todosGet: async (projectId) => {
        reads += 1;
        if (reads === 1) return { projectId, items: [taskItem('task-1')] };
        // The read already in flight answers from before the write.
        if (reads === 2) return inFlight.promise;
        return { projectId, items: [taskItem('task-1', { status: 'done', completedAt: AT })] };
      },
    });
    await store.load(ROOT);

    live.emit({ type: 'task.updated', entityId: 'task-1', projectId: ROOT, rootProjectId: ROOT });
    await settleLive();
    const completion = store.complete(store.items()[0]!);
    write.resolve(taskWrite(task('task-1', { status: 'done', completedAt: AT })));
    await completion;
    inFlight.resolve({ projectId: ROOT, items: [taskItem('task-1')] });
    await settleLive();

    expect(statusOf(store, 'task-1')).toBe('done');
    // Not merely ignored — the stale answer is replaced by a fresh read.
    expect(todosGet).toHaveBeenCalledTimes(3);
  });

  it('does not undo a persisted completion when the following read fails', async () => {
    let reads = 0;
    const { store, live } = setup({
      todosGet: async (projectId) => {
        reads += 1;
        if (reads > 1) throw new GatewayError('unreachable', 0, 'the host is not answering');
        return { projectId, items: [taskItem('task-1')] };
      },
    });
    await store.load(ROOT);

    await store.complete(store.items()[0]!);
    live.emit({ type: 'task.updated', entityId: 'task-1', projectId: ROOT, rootProjectId: ROOT });
    await settleLive();

    expect(statusOf(store, 'task-1')).toBe('done');
    expect(store.error()).toBeNull();
    expect(store.refreshError()).toEqual({ sentence: 'This list may be out of date.', reason: 'the host is not answering' });
  });

  it('runs a quiet read for the stale notice’s Try again: failing again it stays stale and keeps the list (Slice 78)', async () => {
    let reads = 0;
    let failing = true;
    const { store, live } = setup({
      todosGet: async (projectId) => {
        reads += 1;
        if (reads > 1 && failing) throw new GatewayError('unreachable', 0, 'the host is not answering');
        return { projectId, items: [taskItem('task-1'), taskItem('task-2')] };
      },
    });
    await store.load(ROOT);
    live.emit({ type: 'task.updated', entityId: 'task-1', projectId: ROOT, rootProjectId: ROOT });
    await settleLive();
    expect(store.refreshError()?.sentence).toBe('This list may be out of date.');

    const retrying = store.retryRefresh();
    expect(store.refreshPending()).toBe(true);
    expect(store.loading()).toBe(false);
    await retrying;
    expect(store.refreshPending()).toBe(false);
    expect(store.refreshError()?.sentence).toBe('This list may be out of date.');
    expect(store.error()).toBeNull();
    expect(store.items()).toHaveLength(2);

    failing = false;
    await store.retryRefresh();
    expect(store.refreshError()).toBeNull();
  });

  it('refreshes on a descendant’s event and ignores an unrelated root', async () => {
    const { store, live, todosGet } = setup();
    await store.load(ROOT);
    expect(todosGet).toHaveBeenCalledTimes(1);

    live.emit({ type: 'task.updated', entityId: 'task-9', projectId: 'project-kitchen' as ProjectId, rootProjectId: ROOT });
    await settleLive();
    expect(todosGet).toHaveBeenCalledTimes(2);

    live.emit({ type: 'task.updated', entityId: 'task-9', projectId: OTHER_ROOT, rootProjectId: OTHER_ROOT });
    await settleLive();
    expect(todosGet).toHaveBeenCalledTimes(2);
  });

  /**
   * Slice 39: a cross-root reparent publishes one frame naming the **new** root, yet it removes a
   * sub-project from the old one. A project-record frame anywhere in the workspace therefore
   * re-reads an open root projection; a content frame from another root still does not.
   */
  it('re-reads on a project-record frame from another root, for a cross-root reparent and its reversal', async () => {
    const { store, live, todosGet } = setup();
    await store.load(ROOT);

    for (const type of ['project.updated', 'project.update_undone', 'project.update_redone', 'project.archive_undone', 'project.reactivation_redone']) {
      const before = todosGet.mock.calls.length;
      live.emit({ type, entityType: 'project', entityId: 'project-moved', projectId: 'project-moved', rootProjectId: OTHER_ROOT } as LiveEvent);
      await settleLive();
      expect(todosGet.mock.calls.length, type).toBe(before + 1);
    }

    const before = todosGet.mock.calls.length;
    live.emit({ type: 'project.section_added', entityType: 'project', entityId: OTHER_ROOT, projectId: OTHER_ROOT, rootProjectId: OTHER_ROOT } as LiveEvent);
    await settleLive();
    expect(todosGet.mock.calls.length).toBe(before);
  });

  it('replays an invalidation that arrived while a read was running', async () => {
    const gate = deferred<{ projectId: ProjectId; items: ProjectTodoItem[] }>();
    let reads = 0;
    const { store, live, todosGet } = setup({
      todosGet: async (projectId) => {
        reads += 1;
        return reads === 1 ? gate.promise : { projectId, items: [taskItem('task-2')] };
      },
    });

    const load = store.load(ROOT);
    live.emit({ type: 'task.updated', entityId: 'task-2', projectId: ROOT, rootProjectId: ROOT });
    gate.resolve({ projectId: ROOT, items: [taskItem('task-1')] });
    await load;
    await settleLive();

    expect(todosGet).toHaveBeenCalledTimes(2);
    expect(store.items().map((item) => (item.kind === 'task' ? item.task.id : ''))).toEqual(['task-2']);
  });

  it('refreshes after a reconnect', async () => {
    const { store, live, todosGet } = setup();
    await store.load(ROOT);

    live.emitConnected();
    await settleLive();

    expect(todosGet).toHaveBeenCalledTimes(2);
  });

  it('clears and reloads on prototype.reloaded, and rejects the continuations it interrupted', async () => {
    const stale = deferred<{ projectId: ProjectId; items: ProjectTodoItem[] }>();
    const staleWrite = deferred<TaskWriteResult>();
    let reads = 0;
    const { store, live } = setup({
      completeTask: () => staleWrite.promise,
      todosGet: async (projectId) => {
        reads += 1;
        if (reads === 1) return { projectId, items: [taskItem('task-1')] };
        // The read left in flight by the reset, answering from the replaced document.
        if (reads === 2) return stale.promise;
        return { projectId, items: [taskItem('task-seeded')] };
      },
    });
    await store.load(ROOT);
    live.emit({ type: 'task.updated', entityId: 'task-1', projectId: ROOT, rootProjectId: ROOT });
    await settleLive();
    const staleCompletion = store.complete(store.items()[0]!);

    live.emit({ type: 'prototype.reloaded', entityId: 'prototype' });

    // Content is gone at once: the document behind it may have been replaced entirely.
    expect(store.items()).toEqual([]);
    stale.resolve({ projectId: ROOT, items: [taskItem('task-1')] });
    staleWrite.resolve(taskWrite(task('task-1', { status: 'done' })));
    // Neither continuation may write to the view, or the reseeded page shows the old document.
    expect(await staleCompletion).toBe(false);
    await settleLive();
    expect(store.items().map((item) => (item.kind === 'task' ? item.task.id : ''))).toEqual(['task-seeded']);
  });

  it('lets a late answer for one root fall on the floor when another is showing', async () => {
    const first = deferred<{ projectId: ProjectId; items: ProjectTodoItem[] }>();
    let reads = 0;
    const { store } = setup({
      todosGet: async (projectId) => {
        reads += 1;
        return reads === 1 ? first.promise : { projectId, items: [taskItem('task-b')] };
      },
    });

    const stale = store.load(ROOT);
    await store.load(OTHER_ROOT);
    first.resolve({ projectId: ROOT, items: [taskItem('task-a')] });
    await stale;

    expect(store.items().map((item) => (item.kind === 'task' ? item.task.id : ''))).toEqual(['task-b']);
  });

  it('makes a write started on one root inert once another is showing', async () => {
    const gate = deferred<TaskWriteResult>();
    const { store } = setup({ completeTask: () => gate.promise });
    await store.load(ROOT);
    const row = store.items()[0]!;

    const write = store.complete(row);
    await store.load(OTHER_ROOT);
    gate.resolve(taskWrite(task('task-1', { status: 'done' })));

    // The canonical mutation still finished; this view simply no longer owns the answer.
    expect(await write).toBe(false);
    expect(store.writeError()).toBeNull();
    expect(store.completing()).toBeNull();
  });

  it('unsubscribes on destroy and suppresses the continuations still in flight', async () => {
    const write = deferred<TaskWriteResult>();
    const { store, live, todosGet } = setup({ completeTask: () => write.promise });
    await store.load(ROOT);
    expect(live.listenerCount).toBe(1);
    const completion = store.complete(store.items()[0]!);

    TestBed.resetTestingModule();

    expect(live.listenerCount).toBe(0);
    write.resolve(taskWrite(task('task-1', { status: 'done' })));
    // `false`, so the destroyed page cannot tell the shell that project data moved.
    expect(await completion).toBe(false);
    live.emit({ type: 'task.updated', entityId: 'task-1', projectId: ROOT, rootProjectId: ROOT } as LiveEvent);
    await settleLive();
    expect(todosGet).toHaveBeenCalledTimes(1);
  });
});

describe('TodosPageStore reports completions to the header’s history (Slice 41)', () => {
  it('names each row’s own project, so a descendant’s step can be found in its history', async () => {
    const reporter = provideRecordingReporter();
    const { store } = setup({
      items: [taskItem('task-kitchen', { projectId: 'project-kitchen' }), subprojectItem('project-kitchen')],
      completeTask: async (id: TaskId) => taskWrite(task(id, { projectId: 'project-kitchen', status: 'done', completedAt: '2026-08-28T09:00:00.000Z' })),
    });
    await store.load(ROOT);

    await store.complete(store.items()[0]!);
    await store.complete(store.items()[1]!);

    expect(reporter.events).toEqual([
      'begin', { projectId: 'project-kitchen', receipt: null }, 'end',
      'begin', expect.objectContaining({ projectId: 'project-kitchen', projectName: expect.any(String), receipt: null, feedback: 'own' }), 'end',
    ]);
  });
});
