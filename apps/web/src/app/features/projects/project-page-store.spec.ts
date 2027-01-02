import { TestBed } from '@angular/core/testing';
import {
  ProjectSchema,
  ProjectSectionSchema,
  sectionConfigWriteGuardOf,
  ResolvedSectionShortcutSchema,
  TaskSchema,
  type SectionRemovalResult,
  type Project,
  type ProjectId,
  type ProjectPageId,
  type ProjectSection,
  type ResolvedSectionShortcut,
  type SectionShortcutAddResult,
  type SectionAddResult,
  type SectionId,
  type SectionWriteResult,
  type Task,
  type OperationActionId,
  type OperationHistoryId,
  type OperationHistoryTransitionResult,
  type OperationReceipt,
  type UndoResult,
} from '@cwm/contracts';
import { OPERATION_HISTORY_REPORTER, type OperationWriteReport } from '../../core/history/operation-history-reporter';
import { RecordingReporter } from '../../core/history/testing/recording-reporter';
import { describe, expect, it, vi } from 'vitest';
import { GatewayError } from '../../core/gateway/gateway-error';
import { emptyDashboard } from '../../core/gateway/testing/fake-gateway';
import {
  WORK_MANAGER_GATEWAY,
  type WorkManagerGateway,
} from '../../core/gateway/work-manager-gateway';
import { LIVE_UPDATES } from '../../core/live/live-updates';
import { FakeLiveUpdates } from '../../core/live/testing/fake-live-updates';
import { TaskListStore } from '../tasks/task-list-store';
import { ProjectPageStore } from './project-page-store';
import type { SectionDefinition } from './sections/registry';

const AT = '2026-08-27T16:00:00.000Z';
const PROJECT = 'project-a' as ProjectId;
const PAGE = `page-${PROJECT}` as ProjectPageId;
const OTHER_PAGE = 'page-project-b' as ProjectPageId;
const GENERIC_RULE = 'The project’s rules don’t allow it, so trying again won’t change it.';

const project = (overrides: Record<string, unknown> = {}): Project =>
  ProjectSchema.parse({
    id: PROJECT,
    workspaceId: 'workspace-demo',
    kind: 'root',
    name: 'Website launch',
    icon: '🚀',
    status: 'active',
    targetDate: '2026-09-30',
    projectLayoutMode: 'flow',
    createdAt: AT,
    updatedAt: AT,
    ...overrides,
  });

const section = (
  id: string,
  type: string,
  position: number,
  overrides: Record<string, unknown> = {},
): ProjectSection =>
  ProjectSectionSchema.parse({
    id,
    projectId: PROJECT,
    pageId: `page-${PROJECT}`,
    type,
    position,
    columnSpan: 12,
    collapsed: false,
    config: {},
    createdAt: AT,
    updatedAt: AT,
    ...overrides,
  });

const task = (id: string, status: 'todo' | 'done' = 'todo'): Task =>
  TaskSchema.parse({
    id,
    projectId: PROJECT,
    sectionId: 'section-tasks',
    title: `Task ${id}`,
    status,
    priority: 'medium',
    completedAt: status === 'done' ? AT : undefined,
    createdAt: AT,
    updatedAt: AT,
  });

const shortcut = (
  id: string,
  position: number,
  overrides: Record<string, unknown> = {},
): ResolvedSectionShortcut =>
  ResolvedSectionShortcutSchema.parse({
    id,
    pageId: PAGE,
    sourceSectionId: `source-${id}`,
    position,
    columnSpan: 12,
    collapsed: false,
    createdAt: AT,
    updatedAt: AT,
    source: section(`source-${id}`, 'markdown', 0, {
      projectId: 'project-source',
      pageId: `page-source-${id}`,
    }),
    sourceProjectId: 'project-source',
    sourceProjectName: 'Source project',
    sourcePageKind: 'work',
    breadcrumb: ['Website launch', 'Source project'],
    availability: 'available',
    ...overrides,
  });

/** Every receipt in these specs comes from one history, ordered by revision as the host orders it. */
const HISTORY = 'history-test' as OperationHistoryId;
let testReceiptSequence = 0;
const receipt = (id: string): OperationReceipt => ({
  historyId: HISTORY,
  actionId: id as OperationActionId,
  operation: 'section.remove',
  revision: ++testReceiptSequence,
  label: `Removed ${id}`,
  createdAt: AT,
  expiresAt: '2026-08-28T16:00:00.000Z',
});
const addReceipt = (id: string): OperationReceipt => ({
  historyId: HISTORY,
  actionId: id as OperationActionId,
  operation: 'section.add',
  revision: ++testReceiptSequence,
  label: `Added ${id}`,
  createdAt: AT,
  expiresAt: '2026-08-28T16:00:00.000Z',
});

/** The spec's stand-in for the host's Undo executor, keyed by the action a transition names. */
type UndoExecute = (actionId: OperationActionId) => Promise<UndoResult>;

type LegacySectionOverrides = Omit<Partial<WorkManagerGateway['sections']>, 'create' | 'update' | 'move'> & {
  create?: (...args: Parameters<WorkManagerGateway['sections']['create']>) => Promise<ProjectSection | SectionAddResult>;
  update?: (...args: Parameters<WorkManagerGateway['sections']['update']>) => Promise<ProjectSection | SectionWriteResult>;
  move?: (...args: Parameters<WorkManagerGateway['sections']['move']>) => Promise<ProjectSection | SectionWriteResult>;
};

/** The header's history as this store sees it, plus the receipts it was told about, in order. */
const recordingReporter = () => {
  const reporter = new RecordingReporter();
  return Object.assign(reporter, { receipts: () => reporter.reports().map(({ receipt }) => receipt) });
};

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};

const setup = (
  options: {
    sections?: ProjectSection[];
    shortcuts?: ResolvedSectionShortcut[];
    tasks?: Task[];
    projectGet?: WorkManagerGateway['projects']['get'];
    projectUpdate?: WorkManagerGateway['projects']['update'];
    sectionOverrides?: LegacySectionOverrides;
    shortcutList?: WorkManagerGateway['shortcuts']['list'];
    shortcutOverrides?: Partial<WorkManagerGateway['shortcuts']>;
    taskList?: WorkManagerGateway['tasks']['list'];
    undoExecute?: UndoExecute;
  } = {},
) => {
  // Mutated by the write fakes, so a spec sees what a re-listing host would answer.
  let sections = options.sections ?? [
    section('section-text', 'markdown', 0),
    section('section-tasks', 'task-list', 1),
  ];
  let shortcuts = options.shortcuts ?? [];
  const removedSections = new Map<OperationActionId, ProjectSection>();
  const sectionOverrides = options.sectionOverrides ?? {};
  const { create: ignoredCreate, update: ignoredUpdate, move: ignoredMove, ...otherSectionOverrides } = sectionOverrides;
  void ignoredCreate;
  void ignoredUpdate;
  void ignoredMove;
  const defaultCreate = async (_projectId: ProjectId, input: Parameters<WorkManagerGateway['sections']['create']>[1]): Promise<SectionAddResult> => {
    const created = section(`section-${sections.length}`, input.type, sections.length, { config: input.config });
    sections = [...sections, created];
    return { section: created, operation: addReceipt(`undo-create-${created.id}`) };
  };
  const defaultUpdate = async (id: SectionId, input: Parameters<WorkManagerGateway['sections']['update']>[1]): Promise<SectionWriteResult> => {
    const updated = { ...sections.find((item) => item.id === id)!, ...input } as ProjectSection;
    sections = sections.map((item) => (item.id === id ? updated : item));
    return { section: updated, operation: null };
  };
  const defaultMove = async (id: SectionId, input: Parameters<WorkManagerGateway['sections']['move']>[1]): Promise<SectionWriteResult> => ({
    section: { ...sections.find((item) => item.id === id)!, position: input.position },
    operation: null,
  });
  const undoExecute: UndoExecute = options.undoExecute ?? vi.fn(async (actionId: OperationActionId): Promise<UndoResult> => {
    const original = removedSections.get(actionId);
    if (original === undefined) throw new GatewayError('not_found', 404, `no such history action "${actionId}"`);
    const restored = { ...original };
    delete restored.archivedAt;
    const next = [...sections];
    next.splice(Math.min(restored.position, next.length), 0, restored);
    sections = next.map((item, position) => ({ ...item, position }));
    removedSections.delete(actionId);
    const saved = sections.find(({ id }) => id === restored.id)!;
    return {
      operation: 'section.remove',
      outcome: 'restored',
      section: saved,
      placement: { pageId: saved.pageId, index: saved.position, strategy: 'index', pageEnabled: true },
      restoredRowCount: 0,
    };
  });
  const normalizeCreate = (result: ProjectSection | SectionAddResult): SectionAddResult =>
    'section' in result ? result : { section: result, operation: addReceipt(`undo-create-${result.id}`) };
  const normalizeWrite = (result: ProjectSection | SectionWriteResult): SectionWriteResult =>
    'section' in result ? result : { section: result, operation: null };

  const gateway: WorkManagerGateway = {
    // Slice 11 added `dashboard` to the boundary; nothing on the project page reads it.
    dashboard: { get: vi.fn(async () => emptyDashboard()) },
    // Slice 13 added these two for the same reason.
    agents: { list: vi.fn(async () => []), connect: vi.fn(), setup: vi.fn(), setPermissions: vi.fn(), revoke: vi.fn() },
    // Slice 25.2 added `pages`; nothing here reads it until the workspace shell lands (25.3).
    pages: { list: vi.fn(async () => []), setEnabled: vi.fn() },
    activity: { list: vi.fn(async () => []) },
    // Slice 25.5 added `todos`; this store reads a canvas, never the chronology.
    todos: { get: vi.fn(async () => ({ projectId: PROJECT, items: [] })) },
    archive: { get: vi.fn(async () => ({ projectId: PROJECT, root: project() as Extract<Project, { kind: 'root' }>, items: [] })) },
    journal: { get: vi.fn(async () => ({ projectId: PROJECT, items: [] })), completedWork: vi.fn(async () => ({ projectId: PROJECT, candidates: [] })) },
    history: {
      summary: vi.fn(async (projectId) => ({ projectId, historyId: HISTORY, revision: testReceiptSequence, undo: null, redo: null, blockedBy: null })),
      transition: vi.fn(async (_historyId, input): Promise<OperationHistoryTransitionResult> => ({
        direction: 'undo',
        actionId: input.actionId,
        result: await undoExecute(input.actionId),
        summary: { projectId: PROJECT, historyId: HISTORY, revision: ++testReceiptSequence, undo: null, redo: null, blockedBy: null },
      })),
    },
    projects: {
      list: vi.fn(async () => [project()]),
      archived: vi.fn(async () => ({ items: [] })),
      get: options.projectGet ?? vi.fn(async () => project()),
      create: vi.fn(),
      // The host's `null` clears / `undefined` leaves alone rule, so a spec clearing a
      // target date sees what the real adapter answers rather than a `null` the contract
      // forbids.
      update:
        options.projectUpdate ??
        vi.fn(async (_id, input) => {
          const next: Record<string, unknown> = { ...project(), updatedAt: '2026-08-28T09:00:00.000Z' };
          for (const [key, value] of Object.entries(input)) {
            if (value === undefined) continue;
            if (value === null) delete next[key];
            else next[key] = value;
          }
          return { project: next as Project, operation: null };
        }),
    },
    sections: {
      list: sectionOverrides.list ?? vi.fn(async () => [...sections]),
      create: vi.fn(async (...args: Parameters<WorkManagerGateway['sections']['create']>) =>
        normalizeCreate(await (sectionOverrides.create ?? defaultCreate)(...args))),
      update: vi.fn(async (...args: Parameters<WorkManagerGateway['sections']['update']>) =>
        normalizeWrite(await (sectionOverrides.update ?? defaultUpdate)(...args))),
      move: vi.fn(async (...args: Parameters<WorkManagerGateway['sections']['move']>) =>
        normalizeWrite(await (sectionOverrides.move ?? defaultMove)(...args))),
      duplicate: vi.fn(async (id) => {
        const original = sections.find((item) => item.id === id)!;
        const copy = {
          ...original,
          id: `${id}-copy` as SectionId,
          position: original.position + 1,
        };
        sections = [
          ...sections.map((item) =>
            item.position > original.position ? { ...item, position: item.position + 1 } : item,
          ),
          copy,
        ];
        // Duplication records the add it is, so it answers the add envelope.
        return { section: copy, operation: { ...addReceipt(`undo-${copy.id}`), operation: 'section.add' as const } };
      }),
      remove: vi.fn(async (id) => {
        const original = sections.find((item) => item.id === id)!;
        const actionId = `undo-${id}` as OperationActionId;
        sections = sections
          .filter((item) => item.id !== id)
          .map((item, position) => ({ ...item, position }));
        removedSections.set(actionId, original);
        const result: SectionRemovalResult = {
          section: { ...original, archivedAt: AT },
          operation: receipt(actionId),
          archiveListed: true,
        };
        return result;
      }),
      restore: vi.fn(async (id) => ({
        section: sections.find((item) => item.id === id)!,
        operation: { ...addReceipt(`undo-restore-${id}`), operation: 'section.restore' as const },
      })),
      ...otherSectionOverrides,
    },
    shortcuts: {
      list:
        options.shortcutList ??
        vi.fn(async () => [...shortcuts]),
      sources: vi.fn(async () => []),
      create: vi.fn(async (_projectId, input) => {
        const created = shortcut(`shortcut-${shortcuts.length + 1}`, shortcuts.length, {
          pageId: input.pageId,
          sourceSectionId: input.sourceSectionId,
        });
        shortcuts = [...shortcuts, created];
        return created;
      }),
      update: vi.fn(async (id, input) => {
        const current = shortcuts.find((item) => item.id === id)!;
        const updated = { ...current, ...input };
        shortcuts = shortcuts.map((item) => (item.id === id ? updated : item));
        return updated;
      }),
      move: vi.fn(async (id, input) => {
        const current = shortcuts.find((item) => item.id === id)!;
        const updated = { ...current, position: input.position };
        shortcuts = shortcuts.map((item) => (item.id === id ? updated : item));
        return updated;
      }),
      remove: vi.fn(async (id) => {
        shortcuts = shortcuts.filter((item) => item.id !== id);
        return { shortcutId: id, projectId: PROJECT, pageId: PAGE, operation: { ...receipt(`undo-${id}`), operation: 'shortcut.remove' as const } };
      }),
      ...options.shortcutOverrides,
    } as WorkManagerGateway['shortcuts'],
    tasks: {
      list:
        options.taskList ??
        vi.fn(async () => options.tasks ?? [task('task-1'), task('task-2', 'done')]),
      get: vi.fn(),
      create: vi.fn(),
      update: vi.fn(),
      complete: vi.fn(async (id: string) => ({ task: task(id, 'done'), operation: null })),
      archive: vi.fn(),
      restore: vi.fn(),
    } as unknown as WorkManagerGateway['tasks'],
    progress: { get: vi.fn(async () => { const items = options.tasks ?? [task('task-1'), task('task-2', 'done')]; const done = items.filter(({status}) => status === 'done').length; return { projectId: PROJECT, formula: 'count' as const, percentage: items.length === 0 ? null : Math.round(done / items.length * 100), completed: done, total: items.length, explanation: items.length === 0 ? 'No tasks to measure' : 'Count based' }; }) },
    timeline: { get: vi.fn(async () => ({ projectId: PROJECT, items: [] })) },
    reflections: { list: vi.fn(async () => []), create: vi.fn(), update: vi.fn(), archive: vi.fn(), restore: vi.fn() },
  };

  const live = new FakeLiveUpdates();
  const reporter = recordingReporter();
  TestBed.configureTestingModule({
    providers: [
      TaskListStore,
      ProjectPageStore,
      { provide: WORK_MANAGER_GATEWAY, useValue: gateway },
      { provide: LIVE_UPDATES, useValue: live },
      { provide: OPERATION_HISTORY_REPORTER, useValue: reporter },
    ],
  });
  return { store: TestBed.inject(ProjectPageStore), tasks: TestBed.inject(TaskListStore), gateway, live, reporter };
};

const definition = (overrides: Partial<SectionDefinition> = {}): SectionDefinition => ({
  type: 'markdown',
  kind: 'view',
  displayName: 'Markdown',
  icon: 'markdown',
  createDefaultConfig: () => ({ markdown: '' }),
  // Satisfies the content contract `SectionDefinition.component` requires; never rendered.
  component: class {
    readonly section = undefined;
    readonly onConfigChange = undefined;
    readonly onProjectDataChange = undefined;

    readonly projectDataRevision = undefined;
    readonly projectHierarchyRevision = undefined;
    readonly readOnly = undefined;
    readonly sourceLink = null;
  },
  ...overrides,
});
describe('ProjectPageStore (§19, §26)', () => {
  it('does not read shortcut placements when the routed page does not allow them', async () => {
    const { store, gateway, live } = setup({ shortcuts: [shortcut('shortcut-hidden', 0)] });

    await store.load(PROJECT, PAGE, false);
    expect(gateway.shortcuts.list).not.toHaveBeenCalled();
    expect(store.shortcuts()).toEqual([]);

    live.emit({ type: 'project.updated', entityType: 'project', entityId: PROJECT, projectId: PROJECT });
    await settleLive();
    expect(gateway.shortcuts.list).not.toHaveBeenCalled();
    expect(store.shortcuts()).toEqual([]);
  });

  it('quietly ignores a not-found canvas refresh after creation Undo until the shell unmounts it', async () => {
    const { store, gateway, live } = setup();
    await store.load(PROJECT, PAGE);
    const list = gateway.sections.list;
    gateway.sections.list = vi.fn(async () => { throw new GatewayError('not_found', 404, 'project was removed'); });
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);

    live.emit({
      type: 'project.creation_undone',
      entityType: 'project',
      entityId: PROJECT,
      projectId: PROJECT,
      rootProjectId: PROJECT,
    } as never);
    await settleLive();

    expect(gateway.sections.list).not.toBe(list);
    expect(store.error()).toBeNull();
    expect(store.sectionError()).toBeNull();
    expect(error).not.toHaveBeenCalled();
    error.mockRestore();
  });

  it('loads its page’s sections in position order, and reads no rows itself', async () => {
    const { store, gateway } = setup({
      sections: [section('section-tasks', 'task-list', 1), section('section-text', 'markdown', 0)],
    });

    await store.load(PROJECT, PAGE);

    // Ordering is the store's job — the canvas renders what it is handed.
    expect(store.sections().map(({ id }) => id)).toEqual(['section-text', 'section-tasks']);
    // A container owns its rows, so the Task List section reads them; this store does not.
    expect(gateway.tasks.list).not.toHaveBeenCalled();
    expect(store.error()).toBeNull();
  });

  it('merges sections and shortcuts into one ordered placement list', async () => {
    const { store } = setup({
      sections: [section('section-text', 'markdown', 0), section('section-tasks', 'task-list', 2)],
      shortcuts: [shortcut('shortcut-a', 1)],
    });

    await store.load(PROJECT, PAGE);

    expect(store.placements().map((placement) => [placement.kind, placement.kind === 'section' ? placement.section.id : placement.shortcut.id])).toEqual([
      ['section', 'section-text'],
      ['shortcut', 'shortcut-a'],
      ['section', 'section-tasks'],
    ]);
  });

  it('renders an empty placement list for a page with neither sections nor shortcuts', async () => {
    const { store } = setup({ sections: [], shortcuts: [] });

    await store.load(PROJECT, PAGE);

    expect(store.placements()).toEqual([]);
  });

  it('does not let a late shortcut response from the previous page write into the new page', async () => {
    const previous = deferred<ResolvedSectionShortcut[]>();
    const current = deferred<ResolvedSectionShortcut[]>();
    const other = 'project-b' as ProjectId;
    const { store } = setup({
      sectionOverrides: {
        list: vi.fn(async (projectId: ProjectId) =>
          projectId === PROJECT
            ? [section('section-text', 'markdown', 0)]
            : [section('section-b', 'markdown', 0, { projectId: other, pageId: OTHER_PAGE })],
        ),
      },
      shortcutList: vi.fn(async (projectId: ProjectId) => {
        if (projectId === PROJECT) {
          await previous.promise;
          return [shortcut('shortcut-previous', 1)];
        }
        await current.promise;
        return [];
      }),
    });

    const oldLoad = store.load(PROJECT, PAGE);
    const newLoad = store.load(other, OTHER_PAGE);
    current.resolve([]);
    await newLoad;
    previous.reject(new GatewayError('unreachable', 0, 'old shortcut read failed'));
    await oldLoad;

    expect(store.shortcuts()).toEqual([]);
    expect(store.sections().map(({ id }) => id)).toEqual(['section-b']);
    expect(store.orderComplete()).toBe(true);
  });

  it('keeps a successfully loaded section canvas when the placement read fails, and reports it', async () => {
    const { store } = setup({
      shortcutList: vi.fn(async () => {
        throw new GatewayError('unreachable', 0, 'shortcut read failed');
      }),
    });

    await store.load(PROJECT, PAGE);

    expect(store.sections()).toHaveLength(2);
    expect(store.placements().every((placement) => placement.kind === 'section')).toBe(true);
    expect(store.shortcutsError()).toEqual({ sentence: 'Couldn’t load all of this page’s sections, so adding and moving are paused.', reason: 'shortcut read failed' });
    expect(store.sectionError()).toBeNull();
    expect(store.error()).toBeNull();
  });

  it('a shortcuts read failure is its own state: a later section write does not clear it (Slice 78, §19)', async () => {
    const { store } = setup({
      shortcutList: vi.fn(async () => { throw new GatewayError('unreachable', 0, 'shortcut read failed'); }),
    });
    await store.load(PROJECT, PAGE);

    await store.renameSection(store.sections()[0]!.id, 'Renamed');

    expect(store.shortcutsError()?.sentence).toBe('Couldn’t load all of this page’s sections, so adding and moving are paused.');
  });

  it('the shortcuts Try again re-reads, busy while it runs, and clears the failure', async () => {
    const shortcutList = vi.fn()
      .mockRejectedValueOnce(new GatewayError('unreachable', 0, 'shortcut read failed'))
      .mockResolvedValue([shortcut('shortcut-a', 2)]);
    const { store } = setup({ shortcutList });
    await store.load(PROJECT, PAGE);

    const retry = store.retryShortcuts();
    expect(store.shortcutsRetryPending()).toBe(true);
    await retry;

    expect(store.shortcutsRetryPending()).toBe(false);
    expect(store.shortcutsError()).toBeNull();
    expect(store.orderComplete()).toBe(true);
    expect(store.shortcuts()).toHaveLength(1);
  });

  it('marks the combined order incomplete on a load or refreshSections read failure and recovers', async () => {
    const { store, live } = setup({
      shortcutList: vi.fn()
        .mockRejectedValueOnce(new GatewayError('unreachable', 0, 'load shortcut read failed'))
        .mockRejectedValueOnce(new GatewayError('unreachable', 0, 'refresh shortcut read failed'))
        .mockResolvedValue([shortcut('shortcut-a', 2)]),
    });

    await store.load(PROJECT, PAGE);
    expect(store.orderComplete()).toBe(false);
    expect(store.shortcutsError()?.reason).toBe('load shortcut read failed');

    live.emit({ type: 'project.updated', entityType: 'project', entityId: PROJECT, projectId: PROJECT });
    await settleLive();
    expect(store.orderComplete()).toBe(false);
    expect(store.shortcutsError()?.reason).toBe('refresh shortcut read failed');

    live.emit({ type: 'project.updated', entityType: 'project', entityId: PROJECT, projectId: PROJECT });
    await settleLive();
    expect(store.orderComplete()).toBe(true);
    expect(store.shortcutsError()).toBeNull();
  });

  it('updates orderComplete on refreshShortcuts and reconcileSections reads', async () => {
    const shortcutReads = vi.fn()
      .mockResolvedValueOnce([shortcut('shortcut-a', 2)])
      .mockRejectedValueOnce(new GatewayError('unreachable', 0, 'shortcut refresh failed'))
      .mockResolvedValueOnce([shortcut('shortcut-a', 2)])
      .mockRejectedValueOnce(new GatewayError('unreachable', 0, 'shortcut reconcile failed'))
      .mockResolvedValue([shortcut('shortcut-a', 2)]);
    const { store, live } = setup({
      shortcuts: [shortcut('shortcut-a', 2)],
      shortcutList: shortcutReads,
    });
    await store.load(PROJECT, PAGE);
    expect(store.orderComplete()).toBe(true);

    const descendantChanged = {
      type: 'project.updated' as const,
      entityType: 'project' as const,
      entityId: 'project-source',
      projectId: 'project-source' as ProjectId,
      rootProjectId: PROJECT,
    };
    live.emit(descendantChanged);
    await settleLive();
    expect(store.orderComplete()).toBe(false);

    live.emit(descendantChanged);
    await settleLive();
    expect(store.orderComplete()).toBe(true);

    expect(await store.moveSection('section-text' as SectionId, 1)).toBe(true);
    expect(store.orderComplete()).toBe(false);

    live.emit(descendantChanged);
    await settleLive();
    expect(store.orderComplete()).toBe(true);
  });

  it('keeps orderComplete true on a page that does not allow shortcuts', async () => {
    const { store, gateway } = setup({
      shortcutList: vi.fn(async () => {
        throw new GatewayError('unreachable', 0, 'must not read shortcuts');
      }),
    });

    await store.load(PROJECT, PAGE, false);

    expect(store.orderComplete()).toBe(true);
    expect(gateway.shortcuts.list).not.toHaveBeenCalled();
  });

  it('refuses section and shortcut moves while Home has an incomplete combined order', async () => {
    const { store, gateway } = setup({
      shortcuts: [shortcut('shortcut-a', 2)],
      shortcutList: vi.fn(async () => {
        throw new GatewayError('unreachable', 0, 'shortcut placements unavailable');
      }),
    });
    await store.load(PROJECT, PAGE, true);
    const original = store.placements();

    expect(store.orderComplete()).toBe(false);
    expect(await store.moveSection('section-text' as SectionId, 1)).toBe(false);
    expect(await store.moveShortcut('shortcut-a' as ResolvedSectionShortcut['id'], 0)).toBe(false);
    expect(gateway.sections.move).not.toHaveBeenCalled();
    expect(gateway.shortcuts.move).not.toHaveBeenCalled();
    expect(store.placements()).toEqual(original);
  });

  it('keeps a failed section read loud and paints no placements even when shortcuts answer', async () => {
    const { store } = setup({
      sectionOverrides: {
        list: vi.fn(async () => {
          throw new GatewayError('not_found', 404, 'canvas read failed');
        }),
      },
      shortcuts: [shortcut('shortcut-a', 0)],
    });

    await store.load(PROJECT, PAGE);

    expect(store.placements()).toEqual([]);
    expect(store.error()).toEqual({ sentence: 'This page isn’t available.', reason: 'canvas read failed' });
  });

  it('does not carry one page’s sections read failure onto the next page’s load, nor its busy shortcuts retry', async () => {
    const list = vi.fn()
      .mockRejectedValueOnce(new GatewayError('internal_error', 500, 'disk on fire'))
      .mockResolvedValue([section('section-text', 'markdown', 0)]);
    const { store } = setup({ sectionOverrides: { list } });
    await store.load(PROJECT, PAGE);
    expect(store.error()).not.toBeNull();

    const next = store.load(PROJECT, 'page-other' as ProjectPageId);
    expect(store.error()).toBeNull();
    await next;
    expect(store.error()).toBeNull();
  });

  it('a shortcuts retry left behind on another page does not keep the new page’s Try again busy', async () => {
    const gate = deferred<ResolvedSectionShortcut[]>();
    const shortcutList = vi.fn()
      .mockRejectedValueOnce(new GatewayError('unreachable', 0, 'shortcut read failed'))
      .mockReturnValueOnce(gate.promise)
      .mockResolvedValue([]);
    const { store } = setup({ shortcutList });
    await store.load(PROJECT, PAGE);
    const left = store.retryShortcuts();
    expect(store.shortcutsRetryPending()).toBe(true);

    await store.load(PROJECT, 'page-other' as ProjectPageId);
    expect(store.shortcutsRetryPending()).toBe(false);
    gate.resolve([]);
    await left;
    expect(store.shortcutsRetryPending()).toBe(false);
  });

  it('says a failed sections read in product words, keeps it while Try again re-reads, then clears it (Slice 78)', async () => {
    const list = vi.fn()
      .mockRejectedValueOnce(new GatewayError('internal_error', 500, 'disk on fire'))
      .mockResolvedValue([section('section-text', 'markdown', 0)]);
    const { store } = setup({ sectionOverrides: { list } });
    await store.load(PROJECT, PAGE);
    expect(store.error()).toEqual({ sentence: 'Couldn’t load this page.', reason: 'disk on fire' });

    const retry = store.retry();
    expect(store.loading()).toBe(true);
    expect(store.error()?.sentence).toBe('Couldn’t load this page.');
    await retry;

    expect(store.loading()).toBe(false);
    expect(store.error()).toBeNull();
    expect(store.sections()).toHaveLength(1);
  });

  it('keeps the rest of the canvas when one container’s rows cannot be read', async () => {
    const { store, tasks } = setup({
      taskList: vi.fn(async () => {
        throw new GatewayError('unreachable', 0, 'could not reach the prototype host');
      }) as unknown as WorkManagerGateway['tasks']['list'],
    });

    await store.load(PROJECT, PAGE);
    await tasks.load(section('section-tasks', 'task-list', 1));

    // One container's failure must not blank the Markdown section beside it.
    expect(store.sections()).toHaveLength(2);
    expect(store.error()).toBeNull();
    expect(tasks.error()?.reason).toContain('could not reach');
  });

  it('ignores a slower earlier page load, so two clicks cannot mix two canvases', async () => {
    const other = 'project-b' as ProjectId;
    const gates = new Map<string, () => void>();
    const { store } = setup({
      sectionOverrides: {
        list: vi.fn(async (projectId: ProjectId) => {
          await new Promise<void>((resolve) => gates.set(projectId, resolve));
          return projectId === PROJECT
            ? [section('section-text', 'markdown', 0)]
            : [section('section-b', 'markdown', 0, { projectId: other, pageId: OTHER_PAGE })];
        }),
      },
    });

    const first = store.load(PROJECT, PAGE);
    const second = store.load(other, OTHER_PAGE);
    // The first click's response lands last — the shape that leaves A's sections under B.
    gates.get(other)!();
    await second;
    gates.get(PROJECT)!();
    await first;

    expect(store.sections().map(({ id }) => id)).toEqual(['section-b']);
  });

  it('reports a write that succeeded as a success even when the re-read fails', async () => {
    let listCalls = 0;
    const { store } = setup({
      sectionOverrides: {
        list: vi.fn(async () => {
          listCalls += 1;
          if (listCalls > 1)
            throw new GatewayError('unreachable', 0, 'could not reach the prototype host');
          return [
            section('section-text', 'markdown', 0),
            section('section-tasks', 'task-list', 1),
          ];
        }),
      },
    });
    await store.load(PROJECT, PAGE);

    // The receipt went to the header before the failed re-read, so a committed removal never
    // looks like a failed write and can still be undone from there.
    expect(await store.removeSection('section-text' as SectionId)).toBe(true);
    expect(store.sectionError()).toBeNull();
    expect(store.sections().map(({ id }) => id)).toEqual(['section-tasks']);
    expect(store.recoveryNotice()).toMatchObject({ removal: { archiveListed: true }, refreshFailed: true });
  });

  it('surfaces an unreadable canvas as a visible error rather than a silently empty one', async () => {
    const { store } = setup({
      sectionOverrides: {
        list: vi.fn(async () => {
          throw new GatewayError('not_found', 404, 'no such page "page-project-a"');
        }),
      },
    });

    await store.load(PROJECT, PAGE);

    // An empty canvas is a legitimate state, so "nothing to draw" and "could not read it"
    // must not look the same. The project itself is the shell's error to report.
    expect(store.sections()).toEqual([]);
    expect(store.error()?.sentence).toBe('This page isn’t available.');
    expect(store.error()?.reason).toContain('no such page');
  });

  it('adds a section with the registry definition’s default config', async () => {
    const { store, gateway } = setup();
    await store.load(PROJECT, PAGE);

    // Slice 75: the result names the created placement so the canvas can reveal and focus it.
    expect(await store.addSection(definition())).toEqual({ ok: true, placementId: 'section-2' });

    // The registry's default is what has to reach persistence — otherwise a new type's
    // config would silently start life as `{}`.
    // The registry's default *and* the canvas's own page: §27 resolves an unnamed write onto
    // the project's canonical page, which is the wrong answer for any other page a root shows.
    expect(gateway.sections.create).toHaveBeenCalledWith(PROJECT, {
      type: 'markdown',
      pageId: PAGE,
      config: { markdown: '' },
    });
    expect(store.sections()).toHaveLength(3);
  });

  it('refuses a definition whose default config is not an object', async () => {
    const { store, gateway } = setup();
    await store.load(PROJECT, PAGE);

    // §29 types `createDefaultConfig()` as `unknown`; this is where that stops being safe.
    // The popup owns the failure message; this write does not overwrite the canvas error line.
    expect(await store.addSection(definition({ createDefaultConfig: () => 'not an object' }))).toEqual({
      ok: false,
      failure: { sentence: 'Couldn’t add the Markdown section. Try again.', reason: expect.any(String) },
    });
    expect(gateway.sections.create).not.toHaveBeenCalled();
    expect(store.sectionError()).toBeNull();
  });

  it('adds a section at its requested position before reconciling the canonical combined order', async () => {
    const reconcile = deferred<ProjectSection[]>();
    const existingSections = [
      section('section-text', 'markdown', 0),
      section('section-tasks', 'task-list', 2),
    ];
    const inserted = section('section-new', 'markdown', 1, {
      title: 'Research',
      columnSpan: 6,
      config: { markdown: '' },
    });
    const { store, gateway } = setup({
      sections: existingSections,
      shortcuts: [shortcut('shortcut-a', 1)],
      sectionOverrides: {
        list: vi.fn()
          .mockResolvedValueOnce(existingSections)
          .mockImplementationOnce(() => reconcile.promise),
        create: vi.fn(async () => inserted),
      },
      shortcutList: vi.fn()
        .mockResolvedValueOnce([shortcut('shortcut-a', 1)])
        .mockResolvedValue([shortcut('shortcut-a', 2)]),
    });
    await store.load(PROJECT, PAGE);

    const adding = store.addSection(definition(), { position: 1, columnSpan: 6, title: 'Research' });
    await settleLive();

    expect(gateway.sections.create).toHaveBeenCalledWith(PROJECT, {
      type: 'markdown',
      pageId: PAGE,
      config: { markdown: '' },
      position: 1,
      columnSpan: 6,
      title: 'Research',
    });
    expect(store.placements().map((placement) =>
      placement.kind === 'section' ? placement.section.id : placement.shortcut.id,
    )).toEqual(['section-text', 'section-new', 'shortcut-a', 'section-tasks']);

    reconcile.resolve([existingSections[0]!, inserted, section('section-tasks', 'task-list', 3)]);
    expect(await adding).toEqual({ ok: true, placementId: 'section-new' });
    expect(store.placements().map((placement) =>
      placement.kind === 'section' ? placement.section.id : placement.shortcut.id,
    )).toEqual(['section-text', 'section-new', 'shortcut-a', 'section-tasks']);
  });

  it('returns a create failure without changing the canvas or section error', async () => {
    const { store } = setup({
      sectionOverrides: {
        create: vi.fn(async () => {
          throw new GatewayError('rule_violation', 409, 'section create refused');
        }),
        update: vi.fn(async () => {
          throw new GatewayError('rule_violation', 409, 'section update refused');
        }),
      },
    });
    await store.load(PROJECT, PAGE);
    await store.setCollapsed('section-text' as SectionId, true);
    const sectionError = store.sectionError();
    const before = store.placements();

    // Slice 78: a product sentence, the host's reason kept for Details; Slice 85.2 R21: a refusal
    // says it was refused, and why where the store's own re-read knows (here it finds neither rule).
    expect(await store.addSection(definition())).toEqual({
      ok: false,
      failure: { sentence: `Couldn’t add the Markdown section. ${GENERIC_RULE}`, reason: 'section create refused', refused: true },
    });
    expect(await store.addSection(definition(), { title: 'Research' })).toEqual({
      ok: false,
      failure: { sentence: `Couldn’t add “Research”. ${GENERIC_RULE}`, reason: 'section create refused', refused: true },
    });

    expect(store.placements()).toEqual(before);
    expect(store.sectionError()).toBe(sectionError);
  });

  describe('a refused add says why from the store’s own re-read (Slice 85.2 R21)', () => {
    const refusedCreate = () => ({
      sectionOverrides: { create: vi.fn(async () => { throw new GatewayError('rule_violation', 409, `project "${PROJECT}" is archived and cannot take new work`); }) },
    });
    const pageRecord = (enabled: boolean) => ({ id: PAGE, projectId: PROJECT, kind: 'reflections' as const, enabled, createdAt: AT, updatedAt: AT });

    it('names the project when the re-read finds it archived', async () => {
      const { store, gateway } = setup(refusedCreate());
      await store.load(PROJECT, PAGE);
      gateway.projects.get = vi.fn(async () => project({ status: 'archived' }));
      expect(await store.addSection(definition())).toEqual({
        ok: false,
        failure: {
          sentence: 'Couldn’t add the Markdown section. “Website launch” is archived, so nothing can be added to it.',
          reason: `project "${PROJECT}" is archived and cannot take new work`,
          refused: true,
        },
      });
    });

    it('names an archived owner of a work item', async () => {
      const { store, gateway } = setup(refusedCreate());
      await store.load(PROJECT, PAGE);
      const owner = project({ id: 'project-owner', name: 'Home renovation', status: 'archived' });
      gateway.projects.get = vi.fn(async (id) => id === PROJECT
        ? project({ kind: 'subproject', parentProjectId: 'project-owner', name: 'Kitchen' })
        : owner);
      expect((await store.addSection(definition())) as unknown).toMatchObject({
        failure: { sentence: 'Couldn’t add the Markdown section. “Home renovation” is archived, so nothing can be added to it.', refused: true },
      });
    });

    it('names the page when the re-read finds it turned off', async () => {
      const { store, gateway } = setup(refusedCreate());
      await store.load(PROJECT, PAGE);
      gateway.pages.list = vi.fn(async () => [pageRecord(false)]);
      expect((await store.addSection(definition())) as unknown).toMatchObject({
        failure: { sentence: 'Couldn’t add the Markdown section. The Reflections page is turned off, so nothing can be added to it.', refused: true },
      });
    });

    it('keeps the generic clause when the re-read finds neither rule', async () => {
      const { store, gateway } = setup(refusedCreate());
      await store.load(PROJECT, PAGE);
      gateway.pages.list = vi.fn(async () => [pageRecord(true)]);
      expect((await store.addSection(definition())) as unknown).toMatchObject({
        failure: { sentence: `Couldn’t add the Markdown section. ${GENERIC_RULE}`, refused: true },
      });
    });

    it('keeps the generic clause when the re-read fails', async () => {
      const { store, gateway } = setup(refusedCreate());
      await store.load(PROJECT, PAGE);
      gateway.projects.get = vi.fn(async () => { throw new GatewayError('unreachable', 0, 'offline'); });
      expect((await store.addSection(definition())) as unknown).toMatchObject({
        failure: { sentence: `Couldn’t add the Markdown section. ${GENERIC_RULE}`, reason: `project "${PROJECT}" is archived and cannot take new work`, refused: true },
      });
    });

    it('re-reads nothing after a transient failure, which ends Try again', async () => {
      const { store, gateway } = setup({ sectionOverrides: { create: vi.fn(async () => { throw new GatewayError('conflict', 409, 'Reload and retry.'); }) } });
      await store.load(PROJECT, PAGE);
      const get = vi.mocked(gateway.projects.get);
      get.mockClear();
      expect(await store.addSection(definition())).toEqual({
        ok: false,
        failure: { sentence: 'Couldn’t add the Markdown section. Try again.', reason: 'Reload and retry.' },
      });
      expect(get).not.toHaveBeenCalled();
    });
  });

  it('refuses positioned creates while a shortcut-allowed canvas order is incomplete', async () => {
    const { store, gateway } = setup({
      shortcutList: vi.fn(async () => {
        throw new GatewayError('unreachable', 0, 'shortcut read failed');
      }),
    });
    await store.load(PROJECT, PAGE);
    const sectionError = store.shortcutsError()?.sentence;

    expect(store.orderComplete()).toBe(false);
    // The shortcuts read's own sentence, with no Details: the refusal is not a host reason.
    expect(await store.addSection(definition(), { position: 1 })).toEqual({
      ok: false,
      failure: { sentence: sectionError, reason: null },
    });
    expect(await store.addShortcut({
      pageId: PAGE,
      sourceSectionId: 'section-source' as SectionId,
      position: 1,
      columnSpan: 6,
    }, 'Brief')).toEqual({
      ok: false,
      failure: { sentence: sectionError, reason: null },
    });

    expect(gateway.sections.create).not.toHaveBeenCalled();
    expect(gateway.shortcuts.create).not.toHaveBeenCalled();
    expect(store.shortcutsError()?.sentence).toBe(sectionError);
    expect(store.sectionError()).toBeNull();
  });

  it('returns a loading result before the first canvas read and treats a stale create as complete', async () => {
    const { store } = setup();
    expect(await store.addSection(definition())).toEqual({
      ok: false,
      failure: { sentence: 'The page is still loading. Try again in a moment.', reason: null },
    });

    TestBed.resetTestingModule();
    const gate = deferred<ProjectSection>();
    const other = 'project-b' as ProjectId;
    const stale = setup({
      projectGet: vi.fn(async (id: ProjectId) => project({ id })),
      sectionOverrides: {
        list: vi.fn(async (projectId: ProjectId) =>
          projectId === PROJECT
            ? [section('section-text', 'markdown', 0)]
            : [section('section-b', 'markdown', 0, { projectId: other, pageId: OTHER_PAGE })],
        ),
        create: vi.fn(() => gate.promise),
      },
    });
    await stale.store.load(PROJECT, PAGE);
    const adding = stale.store.addSection(definition(), { position: 1, columnSpan: 6 });
    await stale.store.load(other, OTHER_PAGE);
    gate.resolve(section('section-created', 'markdown', 1));

    expect(await adding).toEqual({ ok: true });
    expect(stale.store.sections().map(({ id }) => id)).toEqual(['section-b']);
  });

  it('adds a shortcut at its requested position before reconciling, and reports a refusal as a result', async () => {
    const reconcile = deferred<ResolvedSectionShortcut[]>();
    const initialSections = [
      section('section-text', 'markdown', 0),
      section('section-tasks', 'task-list', 2),
    ];
    const inserted = shortcut('shortcut-new', 1, {
      sourceSectionId: 'section-source',
      columnSpan: 6,
    });
    const { store, gateway } = setup({
      sections: initialSections,
      shortcuts: [shortcut('shortcut-a', 1)],
      sectionOverrides: {
        list: vi.fn()
          .mockResolvedValueOnce(initialSections)
          .mockResolvedValue([initialSections[0]!, section('section-tasks', 'task-list', 3)]),
      },
      shortcutList: vi.fn()
        .mockResolvedValueOnce([shortcut('shortcut-a', 1)])
        .mockImplementationOnce(() => reconcile.promise)
        .mockResolvedValue([shortcut('shortcut-a', 2)]),
      shortcutOverrides: {
        create: vi.fn()
          .mockResolvedValueOnce({ shortcut: inserted, operation: { ...addReceipt('undo-shortcut-new'), operation: 'shortcut.add' as const } })
          .mockRejectedValueOnce(new GatewayError('rule_violation', 409, 'shortcut refused')),
      },
    });
    await store.load(PROJECT, PAGE);

    const adding = store.addShortcut({
      pageId: PAGE,
      sourceSectionId: 'section-source' as SectionId,
      position: 1,
      columnSpan: 6,
    }, 'Brief');
    await settleLive();

    expect(gateway.shortcuts.create).toHaveBeenCalledWith(PROJECT, {
      pageId: PAGE,
      sourceSectionId: 'section-source',
      position: 1,
      columnSpan: 6,
    });
    expect(store.placements().map((placement) =>
      placement.kind === 'section' ? placement.section.id : placement.shortcut.id,
    )).toEqual(['section-text', 'shortcut-new', 'shortcut-a', 'section-tasks']);

    reconcile.resolve([inserted, shortcut('shortcut-a', 2)]);
    expect(await adding).toEqual({ ok: true, placementId: 'shortcut-new' });
    expect(await store.addShortcut({
      pageId: PAGE,
      sourceSectionId: 'section-source' as SectionId,
      position: 0,
      columnSpan: 8,
    }, 'Brief')).toEqual({
      ok: false,
      failure: { sentence: `Couldn’t add a shortcut to “Brief”. ${GENERIC_RULE}`, reason: 'shortcut refused', refused: true },
    });
    expect(store.sectionError()).toBeNull();
  });

  // Slice 78 (L4-018): the config save's failure belongs to the section's own editor.
  it('returns a config save failure and neither sets nor clears the canvas section error', async () => {
    const { store } = setup({
      sectionOverrides: {
        update: vi.fn(async (_id, input) => {
          throw new GatewayError('rule_violation', 409, 'config' in input ? 'config refused' : 'collapse refused');
        }),
      },
    });
    expect(await store.updateConfig('section-text' as SectionId, { markdown: 'early' })).toEqual({
      sentence: 'The page is still loading. Try again in a moment.',
      reason: null,
    });
    await store.load(PROJECT, PAGE);
    await store.renameSection('section-text' as SectionId, 'Brief');
    const unrelated = store.sectionError();
    expect(unrelated).not.toBeNull();

    const failure = await store.updateConfig('section-text' as SectionId, { markdown: 'edited' });

    // Slice 85.2 R21: a refused save says it was refused.
    expect(failure?.sentence).toMatch(new RegExp(`^Couldn’t save .+\\. ${GENERIC_RULE}$`));
    expect(failure?.reason).toBe('config refused');
    expect(store.sectionError()).toBe(unrelated);

    TestBed.resetTestingModule();
    const clean = setup({ sectionOverrides: { update: vi.fn(async () => { throw new GatewayError('unreachable', 0, 'config refused'); }) } });
    await clean.store.load(PROJECT, PAGE);
    expect(await clean.store.updateConfig('section-text' as SectionId, { markdown: 'edited' })).not.toBeNull();
    expect(clean.store.sectionError()).toBeNull();
  });

  it('passes the observed config guard and refreshes on a typed stale-config refusal without a canvas alert', async () => {
    const original = section('section-text', 'markdown', 0, { config: { markdown: 'before' } });
    const external = { ...original, config: { markdown: 'someone else' } };
    const list = vi.fn().mockResolvedValueOnce([original]).mockResolvedValue([external]);
    const { store, gateway } = setup({
      sections: [original],
      sectionOverrides: {
        list,
        update: vi.fn(async () => {
          throw new GatewayError('rule_violation', 409, 'section_config_changed',
            { reason: 'section_config_changed', sectionId: original.id });
        }),
      },
    });
    await store.load(PROJECT, PAGE);
    const configGuard = sectionConfigWriteGuardOf(original);
    const failure = await store.updateConfig(original.id, { markdown: 'mine' }, configGuard);
    expect(gateway.sections.update).toHaveBeenCalledExactlyOnceWith(original.id, { config: { markdown: 'mine' }, configGuard });
    expect(failure).toMatchObject({ configChanged: true, sentence: 'This section changed elsewhere. Your draft is kept.' });
    expect(store.sectionError()).toBeNull();
    await vi.waitFor(() => expect(store.sections()[0]?.config).toEqual(external.config));
  });

  it('collapses, resizes and re-configures a section through the gateway', async () => {
    const { store, gateway } = setup();
    await store.load(PROJECT, PAGE);

    expect(await store.setCollapsed('section-text' as SectionId, true)).toBe(true);
    expect(await store.setColumnSpan('section-text' as SectionId, 6)).toBe(true);
    expect(await store.updateConfig('section-text' as SectionId, { markdown: 'edited' })).toBeNull();

    expect(gateway.sections.update).toHaveBeenNthCalledWith(1, 'section-text', { collapsed: true });
    expect(gateway.sections.update).toHaveBeenNthCalledWith(2, 'section-text', { columnSpan: 6 });
    expect(gateway.sections.update).toHaveBeenNthCalledWith(3, 'section-text', {
      config: { markdown: 'edited' },
    });
    expect(store.sections()[0]).toMatchObject({
      collapsed: true,
      columnSpan: 6,
      config: { markdown: 'edited' },
    });
  });

  describe('optimistic collapse (Slice 76, §63)', () => {
    const id = 'section-text' as SectionId;
    it('paints before saving, reports pending and keeps a resize answer from repainting collapse', async () => {
      const gate = deferred<ProjectSection>();
      const { store } = setup({ sectionOverrides: { update: async (_id, input) => 'collapsed' in input ? gate.promise : section(id, 'markdown', 0, input) } });
      await store.load(PROJECT, PAGE);
      const saving = store.setCollapsed(id, true);
      expect(store.sections()[0].collapsed).toBe(true);
      expect(store.collapsePending().has(id)).toBe(true);
      await store.setColumnSpan(id, 6);
      expect(store.sections()[0]).toMatchObject({ collapsed: true, columnSpan: 6 });
      gate.reject(new GatewayError('rule_violation', 0, 'refused')); await saving;
      expect(store.sections()[0]).toMatchObject({ collapsed: false, columnSpan: 6 });
      expect(store.collapsePending().has(id)).toBe(false);
      expect(store.sectionError()).toBeNull();
    });
    it.each(['unreachable', 'internal_error', 'invalid_response', 'rule_violation'] as const)('reverts %s and only uncertain failures owe a quiet read', async code => {
      const { store, gateway, live } = setup({ sectionOverrides: { update: async () => { throw new GatewayError(code, 200, 'refused'); } } });
      await store.load(PROJECT, PAGE);
      expect(await store.setCollapsed(id, true)).toBe(false);
      expect(store.sections()[0].collapsed).toBe(false);
      expect(calls(gateway.sections.list)).toBe(code === 'rule_violation' ? 1 : 2);
      // Slice 85.2 R21: a rule_violation says it was refused; the uncertain failures end Try again.
      expect(store.collapseErrors()[id]).toEqual(code === 'rule_violation'
        ? { sentence: expect.stringMatching(new RegExp(`^Couldn’t (collapse|expand) “.+”\\. ${GENERIC_RULE}$`)), reason: expect.stringContaining('refused'), refused: true }
        : { sentence: expect.stringMatching(/^Couldn’t (collapse|expand) “.+”\. Try again\.$/), reason: expect.stringContaining('refused') });
      expect(store.sectionError()).toBeNull();
      live.emit({ type: 'project.updated', entityId: PROJECT, projectId: PROJECT }); await settleLive();
      expect(store.collapseErrors()[id]?.reason).toContain('refused');
      vi.mocked(gateway.sections.list).mockResolvedValue([section(id, 'markdown', 0, { collapsed: true })]);
      live.emit({ type: 'project.updated', entityId: PROJECT, projectId: PROJECT }); await settleLive();
      expect(store.collapseErrors()[id]).toBeUndefined();
    });
    it('lets the owed read confirm a committed collapse', async () => {
      let reads = 0;
      const { store } = setup({ sectionOverrides: { list: async () => [section(id, 'markdown', 0, { collapsed: ++reads > 1 })], update: async () => { throw new GatewayError('unreachable', 0, 'lost answer'); } } });
      await store.load(PROJECT, PAGE); await store.setCollapsed(id, true);
      expect(store.sections()[0].collapsed).toBe(true);
      expect(store.collapseErrors()[id]).toBeUndefined();
    });
    it('discards an old owed read after a newer toggle has already committed', async () => {
      const owed = deferred<ProjectSection[]>();
      let reads = 0;
      let writes = 0;
      const { store } = setup({ sectionOverrides: {
        list: async () => ++reads === 2 ? owed.promise : [section(id, 'markdown', 0, { collapsed: false })],
        update: async () => {
          if (++writes === 1) throw new GatewayError('unreachable', 0, 'lost answer');
          return section(id, 'markdown', 0, { collapsed: false });
        },
      } });
      await store.load(PROJECT, PAGE);
      const older = store.setCollapsed(id, true);
      await settleLive();
      expect(reads).toBe(2);
      expect(await store.setCollapsed(id, false)).toBe(true);
      owed.resolve([section(id, 'markdown', 0, { collapsed: true })]);
      await older;
      await settleLive();
      expect(store.sections()[0].collapsed).toBe(false);
      expect(store.collapseErrors()[id]).toBeUndefined();
    });
    it.each(['section', 'shortcut'] as const)('keeps a read-confirmed %s collapse through an older resize response', async kind => {
      const resize = deferred<ProjectSection>();
      const shortcutResize = deferred<Awaited<ReturnType<WorkManagerGateway['shortcuts']['update']>>>();
      let reads = 0;
      const { store } = setup(kind === 'section' ? { sectionOverrides: {
        list: async () => [section(id, 'markdown', 0, { collapsed: ++reads > 1 })],
        update: async (_id, input) => {
          if ('collapsed' in input) throw new GatewayError('unreachable', 0, 'lost answer');
          return resize.promise;
        },
      } } : { shortcuts: [shortcut('shortcut-a', 1)], shortcutOverrides: {
        list: async () => [shortcut('shortcut-a', 1, { collapsed: ++reads > 1 })],
        update: async (_id, input) => {
          if ('collapsed' in input) throw new GatewayError('unreachable', 0, 'lost answer');
          return shortcutResize.promise;
        },
      } });
      await store.load(PROJECT, PAGE);
      const width = kind === 'section' ? store.setColumnSpan(id, 6) : store.setColumnSpanShortcut('shortcut-a' as never, 6);
      await (kind === 'section' ? store.setCollapsed(id, true) : store.setCollapsedShortcut('shortcut-a' as never, true));
      const record = () => kind === 'section' ? store.sections()[0] : store.shortcuts()[0];
      expect(record().collapsed).toBe(true);
      expect(store.collapseErrors()[kind === 'section' ? id : 'shortcut-a']).toBeUndefined();
      if (kind === 'section') resize.resolve(section(id, 'markdown', 0, { columnSpan: 6, collapsed: false }));
      else shortcutResize.resolve({ shortcut: shortcut('shortcut-a', 1, { columnSpan: 6, collapsed: false }), operation: null });
      await width;
      expect(record()).toMatchObject({ collapsed: true, columnSpan: 6 });
    });
    it.each([true, false])('uses confirmed rollback when first toggle succeeds: %s', async firstSucceeds => {
      const first = deferred<ProjectSection>(); const second = deferred<ProjectSection>(); let writes = 0;
      const { store } = setup({ sectionOverrides: { update: () => ++writes === 1 ? first.promise : second.promise } });
      await store.load(PROJECT, PAGE);
      const a = store.setCollapsed(id, true); const b = store.setCollapsed(id, false);
      expect(store.sections()[0].collapsed).toBe(false);
      if (firstSucceeds) first.resolve(section(id, 'markdown', 0, { collapsed: true })); else first.reject(new GatewayError('rule_violation', 0, 'first'));
      await a; expect(store.sections()[0].collapsed).toBe(false);
      if (firstSucceeds) second.reject(new GatewayError('rule_violation', 0, 'second')); else second.resolve(section(id, 'markdown', 0, { collapsed: false }));
      await b; expect(store.sections()[0].collapsed).toBe(firstSucceeds);
    });
    it('keeps pending fields through rename, move reconcile and collapse answers', async () => {
      const collapse = deferred<ProjectSection>(); const resize = deferred<ProjectSection>();
      const { store } = setup({ sectionOverrides: { update: async (_id, input) => 'collapsed' in input ? collapse.promise : 'columnSpan' in input ? resize.promise : section(id, 'markdown', 0, { title: 'New name' }) } });
      await store.load(PROJECT, PAGE); const a = store.setCollapsed(id, true);
      await store.renameSection(id, 'New name'); expect(store.sections()[0]).toMatchObject({ collapsed: true, title: 'New name' });
      const b = store.setColumnSpan(id, 6); await store.moveSection(id, 1);
      expect(store.sections().find(s => s.id === id)).toMatchObject({ collapsed: true, columnSpan: 6 });
      collapse.resolve(section(id, 'markdown', 0, { collapsed: true })); await a;
      expect(store.sections().find(s => s.id === id)?.columnSpan).toBe(6);
      resize.resolve(section(id, 'markdown', 0, { columnSpan: 6, collapsed: false })); await b;
      expect(store.sections().find(s => s.id === id)?.collapsed).toBe(true);
    });
    it('paints and reverts shortcuts, clearing errors on next toggle and generation change', async () => {
      const gate = deferred<Awaited<ReturnType<WorkManagerGateway['shortcuts']['update']>>>();
      const { store, gateway } = setup({ shortcuts: [shortcut('shortcut-a', 1)], shortcutOverrides: { update: () => gate.promise } });
      await store.load(PROJECT, PAGE); const saving = store.setCollapsedShortcut('shortcut-a' as never, true);
      expect(store.shortcuts()[0].collapsed).toBe(true);
      gate.reject(new GatewayError('rule_violation', 0, 'shortcut refused')); await saving;
      expect(store.shortcuts()[0].collapsed).toBe(false); expect(store.collapseErrors()['shortcut-a']?.reason).toContain('shortcut refused');
      const next = deferred<Awaited<ReturnType<WorkManagerGateway['shortcuts']['update']>>>(); vi.spyOn(gateway.shortcuts, 'update').mockReturnValue(next.promise);
      const retry = store.setCollapsedShortcut('shortcut-a' as never, true); expect(store.collapseErrors()['shortcut-a']).toBeUndefined();
      next.reject(new GatewayError('rule_violation', 0, 'again')); await retry;
      await store.load(PROJECT, OTHER_PAGE); expect(store.collapseErrors()).toEqual({}); expect(store.collapsePending().size).toBe(0);
    });
  });

  it('paints a section resize immediately and defers a live canvas refresh until it settles', async () => {
    const resize = deferred<ProjectSection>();
    const { store, gateway, live } = setup({
      sectionOverrides: { update: vi.fn(() => resize.promise) },
    });
    await store.load(PROJECT, PAGE);
    const sectionReads = calls(gateway.sections.list);

    const saving = store.setColumnSpan('section-text' as SectionId, 8);
    expect(store.sections().find(({ id }) => id === 'section-text')?.columnSpan).toBe(8);

    live.emit({ type: 'project.updated', entityType: 'project', entityId: PROJECT, projectId: PROJECT });
    await settleLive();
    expect(calls(gateway.sections.list)).toBe(sectionReads);
    expect(store.sections().find(({ id }) => id === 'section-text')?.columnSpan).toBe(8);

    resize.resolve(section('section-text', 'markdown', 0, { columnSpan: 8 }));
    expect(await saving).toBe(true);
    expect(gateway.sections.update).toHaveBeenCalledWith('section-text', { columnSpan: 8 });
  });

  it('rolls back only the section width after a failure, preserving a concurrent collapse and rename', async () => {
    const resize = deferred<ProjectSection>();
    let persisted = section('section-text', 'markdown', 0);
    const update = vi.fn(async (
      _id: SectionId,
      input: Parameters<WorkManagerGateway['sections']['update']>[1],
    ) => {
      if ('columnSpan' in input) return resize.promise;
      persisted = { ...persisted, ...input } as ProjectSection;
      return persisted;
    });
    const { store } = setup({ sectionOverrides: { update } });
    await store.load(PROJECT, PAGE);

    const saving = store.setColumnSpan('section-text' as SectionId, 8);
    expect(await store.setCollapsed('section-text' as SectionId, true)).toBe(true);
    expect(await store.renameSection('section-text' as SectionId, 'Backlog')).toBe(true);
    resize.reject(new GatewayError('unreachable', 0, 'resize refused'));

    expect(await saving).toBe(false);
    expect(store.sections().find(({ id }) => id === 'section-text')).toMatchObject({
      columnSpan: 12,
      collapsed: true,
      title: 'Backlog',
    });
    expect(store.sectionError()).toEqual({ sentence: expect.stringMatching(/^Couldn’t resize “.+”\. Try again\.$/), reason: 'resize refused' });
  });

  it('does not let an older failed section resize roll back a newer width', async () => {
    const older = deferred<ProjectSection>();
    const newer = deferred<ProjectSection>();
    const { store } = setup({
      sectionOverrides: {
        update: vi.fn()
          .mockImplementationOnce(() => older.promise)
          .mockImplementationOnce(() => newer.promise),
      },
    });
    await store.load(PROJECT, PAGE);

    const first = store.setColumnSpan('section-text' as SectionId, 8);
    const second = store.setColumnSpan('section-text' as SectionId, 4);
    expect(store.sections().find(({ id }) => id === 'section-text')?.columnSpan).toBe(4);

    older.reject(new GatewayError('unreachable', 0, 'older resize failed'));
    expect(await first).toBe(false);
    expect(store.sections().find(({ id }) => id === 'section-text')?.columnSpan).toBe(4);

    newer.resolve(section('section-text', 'markdown', 0, { columnSpan: 4 }));
    expect(await second).toBe(true);
    expect(store.sections().find(({ id }) => id === 'section-text')?.columnSpan).toBe(4);
  });

  it('restores the last confirmed width when every overlapping section resize fails', async () => {
    const older = deferred<ProjectSection>();
    const newer = deferred<ProjectSection>();
    const { store } = setup({
      sectionOverrides: {
        update: vi.fn()
          .mockImplementationOnce(() => older.promise)
          .mockImplementationOnce(() => newer.promise),
      },
    });
    await store.load(PROJECT, PAGE);

    const first = store.setColumnSpan('section-text' as SectionId, 8);
    const second = store.setColumnSpan('section-text' as SectionId, 4);
    expect(store.sections().find(({ id }) => id === 'section-text')?.columnSpan).toBe(4);

    older.reject(new GatewayError('unreachable', 0, 'older resize failed'));
    expect(await first).toBe(false);
    expect(store.sections().find(({ id }) => id === 'section-text')?.columnSpan).toBe(4);

    newer.reject(new GatewayError('unreachable', 0, 'newer resize failed'));
    expect(await second).toBe(false);
    expect(store.sections().find(({ id }) => id === 'section-text')?.columnSpan).toBe(12);
    expect(store.sectionError()?.reason).toBe('newer resize failed');
  });

  it('keeps the earlier preview until its request also fails when the newer resize fails first', async () => {
    const older = deferred<ProjectSection>();
    const newer = deferred<ProjectSection>();
    const { store } = setup({
      sectionOverrides: {
        update: vi.fn()
          .mockImplementationOnce(() => older.promise)
          .mockImplementationOnce(() => newer.promise),
      },
    });
    await store.load(PROJECT, PAGE);

    const first = store.setColumnSpan('section-text' as SectionId, 8);
    const second = store.setColumnSpan('section-text' as SectionId, 4);
    newer.reject(new GatewayError('unreachable', 0, 'newer resize failed'));

    expect(await second).toBe(false);
    expect(store.sections().find(({ id }) => id === 'section-text')?.columnSpan).toBe(8);

    older.reject(new GatewayError('unreachable', 0, 'older resize failed'));
    expect(await first).toBe(false);
    expect(store.sections().find(({ id }) => id === 'section-text')?.columnSpan).toBe(12);
    expect(store.sectionError()?.reason).toBe('newer resize failed');
  });

  it('paints a shortcut resize immediately and restores only its width on failure', async () => {
    const { store, gateway } = setup({
      shortcuts: [shortcut('shortcut-a', 1, { collapsed: true })],
      shortcutOverrides: {
        update: vi.fn(async () => {
          throw new GatewayError('unreachable', 0, 'shortcut resize failed');
        }),
      },
    });
    await store.load(PROJECT, PAGE);

    const saving = store.setColumnSpanShortcut('shortcut-a' as never, 6);
    expect(store.shortcuts()[0]).toMatchObject({ columnSpan: 6, collapsed: true });
    expect(await saving).toBe(false);
    expect(gateway.shortcuts.update).toHaveBeenCalledWith('shortcut-a', { columnSpan: 6 });
    expect(store.shortcuts()[0]).toMatchObject({ columnSpan: 12, collapsed: true });
    expect(store.sectionError()).toEqual({ sentence: expect.stringMatching(/^Couldn’t resize “.+”\. Try again\.$/), reason: 'shortcut resize failed' });
  });

  it('removes a section, closes the position gap, reports its receipt and points to the header for Undo', async () => {
    const { store, reporter } = setup();
    await store.load(PROJECT, PAGE);

    expect(await store.removeSection('section-text' as SectionId)).toBe(true);

    expect(store.sections().map(({ id, position }) => [id, position])).toEqual([
      ['section-tasks', 0],
    ]);
    expect(reporter.events).toEqual(['begin', expect.objectContaining({ projectId: PROJECT, receipt: expect.objectContaining({ actionId: 'undo-section-text' }) }), 'end']);
    expect(store.recoveryNotice()).toMatchObject({
      message: 'Removed the Markdown section.',
      removal: { sectionId: 'section-text', archiveListed: true },
    });
  });

  it('withdraws the removal notice once the removed section is back on the canvas (a header Undo)', async () => {
    const { store, gateway, live } = setup();
    await store.load(PROJECT, PAGE);
    await store.removeSection('section-text' as SectionId);
    expect(store.recoveryNotice()).toMatchObject({ removal: { sectionId: 'section-text' } });

    // The header's Undo runs elsewhere; its live frame brings the section back.
    await gateway.history.transition(HISTORY, { actionId: 'undo-section-text' as OperationActionId, direction: 'undo', expectedRevision: 0 });
    live.emit({ type: 'project.section_removal_undone', entityType: 'project', entityId: PROJECT, projectId: PROJECT });
    await vi.waitFor(() => expect(store.sections().map(({ id }) => id)).toContain('section-text'));

    expect(store.recoveryNotice()).toBeNull();
  });

  it('confirms an unlisted removal with its receipt and no Archive action (§31, Slice 74)', async () => {
    const first = section('section-text', 'markdown', 0);
    const remove = vi.fn<WorkManagerGateway['sections']['remove']>()
      .mockResolvedValueOnce({ section: { ...first, archivedAt: AT }, operation: receipt('undo-unlisted'), archiveListed: false });
    const list = vi.fn().mockResolvedValueOnce([first]).mockResolvedValue([]);
    const { store, reporter } = setup({ sectionOverrides: { remove, list } });
    await store.load(PROJECT, PAGE);

    expect(await store.removeSection(first.id)).toBe(true);
    expect(store.recoveryNotice()).toMatchObject({
      message: 'Removed the Markdown section.',
      removal: { sectionId: first.id, archiveListed: false },
      report: { projectId: PROJECT, receipt: expect.objectContaining({ actionId: 'undo-unlisted' }), feedback: 'own' },
    });
    expect(reporter.receipts()).toEqual([expect.objectContaining({ actionId: 'undo-unlisted' })]);
  });

  it('reports the same actor’s receipt recovered from a repeated-removal refusal', async () => {
    const undo = receipt('undo-lost-response');
    const list = vi.fn()
      .mockResolvedValueOnce([section('section-text', 'markdown', 0)])
      .mockResolvedValue([]);
    const remove = vi.fn(async () => {
      throw new GatewayError('rule_violation', 409, 'section_already_removed: retry with undo', {
        reason: 'section_already_removed',
        sectionId: 'section-text',
        operation: undo,
      });
    });
    const { store, reporter } = setup({ sectionOverrides: { list, remove } });
    await store.load(PROJECT, PAGE);

    expect(await store.removeSection('section-text' as SectionId)).toBe(true);

    expect(reporter.receipts()).toEqual([undo]);
    expect(store.recoveryNotice()).toMatchObject({ message: 'The Markdown section was already removed.', removal: { sectionId: 'section-text' } });
    expect(store.sections()).toEqual([]);
    expect(remove).toHaveBeenCalledTimes(1);
  });

  it('recovers its receipt for the header after a committed remove response is lost', async () => {
    const first = section('section-text', 'markdown', 0);
    const undo = receipt('undo-lost-response');
    let removalCommitted = false;
    const list = vi.fn(async () => (!removalCommitted ? [first] : []));
    const remove = vi.fn<WorkManagerGateway['sections']['remove']>()
      .mockImplementationOnce(async () => {
        removalCommitted = true;
        throw new GatewayError('unreachable', 0, 'remove response was lost');
      })
      .mockRejectedValueOnce(new GatewayError('rule_violation', 409, 'section_already_removed: retry with undo', {
        reason: 'section_already_removed',
        sectionId: first.id,
        operation: undo,
      }));
    const { store, reporter } = setup({ sectionOverrides: { list, remove } });
    await store.load(PROJECT, PAGE);

    expect(await store.removeSection(first.id)).toBe(false);
    // The lost response ended without a commit, which the header answers with a fresh read.
    expect(reporter.events).toEqual(['begin', 'end']);
    expect(store.failedRemoval()?.sectionId).toBe(first.id);
    expect(await store.retryFailedRemoval()).toBe(true);
    expect(reporter.receipts()).toEqual([undo]);
    expect(store.recoveryNotice()).toMatchObject({ removal: {} });
    expect(store.failedRemoval()).toBeNull();
  });

  it('does not replace an unresolved removal retry with another request', async () => {
    const first = section('section-text', 'markdown', 0);
    const next = section('section-tasks', 'task-list', 1);
    const remove = vi.fn<WorkManagerGateway['sections']['remove']>()
      .mockRejectedValueOnce(new GatewayError('unreachable', 0, 'remove response was lost'))
      .mockResolvedValueOnce({ section: { ...next, archivedAt: AT }, operation: receipt('undo-next'), archiveListed: true });
    const { store } = setup({ sectionOverrides: { remove } });
    await store.load(PROJECT, PAGE);

    expect(await store.removeSection(first.id)).toBe(false);
    const unresolved = store.failedRemoval();
    expect(unresolved?.sectionId).toBe(first.id);

    expect(await store.removeSection(next.id)).toBe(false);

    expect(remove).toHaveBeenCalledOnce();
    expect(store.failedRemoval()).toEqual(unresolved);
    expect(store.sectionError()).toEqual({ sentence: expect.stringContaining('Retry or dismiss'), reason: null });

    store.dismissFailedRemoval();
    expect(store.sectionError()).toBeNull();
    expect(await store.removeSection(next.id)).toBe(true);
    expect(remove).toHaveBeenCalledTimes(2);
  });

  // Slice 85.2 R21 (step 7's remainder): a refused removal offers no Retry remove, so the guard names only Dismiss.
  it('asks only to dismiss an unresolved refused removal before removing another section', async () => {
    const first = section('section-text', 'markdown', 0);
    const next = section('section-tasks', 'task-list', 1);
    const remove = vi.fn<WorkManagerGateway['sections']['remove']>()
      .mockRejectedValueOnce(new GatewayError('permission_denied', 403, 'not allowed'));
    const { store } = setup({ sectionOverrides: { remove } });
    await store.load(PROJECT, PAGE);

    expect(await store.removeSection(first.id)).toBe(false);
    expect(store.failedRemoval()?.failure.refused).toBe(true);
    expect(await store.removeSection(next.id)).toBe(false);

    expect(store.sectionError()).toEqual({ sentence: 'Dismiss the unresolved removal above before removing another section.', reason: null });
    expect(store.sectionError()?.sentence).not.toContain('Retry');
  });

  it('keeps the prior notice after a failed remove and retries the same section explicitly', async () => {
    const first = section('section-text', 'markdown', 0);
    const next = section('section-tasks', 'task-list', 1);
    let listed = [first, next];
    const remove = vi.fn<WorkManagerGateway['sections']['remove']>()
      .mockResolvedValueOnce({ section: { ...first, archivedAt: AT }, operation: receipt('undo-first'), archiveListed: true })
      .mockRejectedValueOnce(new GatewayError('unreachable', 0, 'remove response was lost'))
      .mockResolvedValueOnce({ section: { ...next, archivedAt: AT }, operation: receipt('undo-second'), archiveListed: true });
    remove.mockImplementation(async () => { throw new Error('unexpected fourth removal'); });
    const list = vi.fn(async () => [...listed]);
    const { store, reporter } = setup({ sectionOverrides: { remove, list } });
    await store.load(PROJECT, PAGE);

    listed = [next];
    expect(await store.removeSection(first.id)).toBe(true);
    const previous = store.recoveryNotice();
    expect(await store.removeSection(next.id)).toBe(false);

    expect(store.recoveryNotice()).toEqual(previous);
    expect(store.failedRemoval()).toEqual({ sectionId: next.id, failure: { sentence: expect.stringMatching(/^Couldn’t remove the .+ section\. Try again\.$/), reason: 'remove response was lost' } });
    listed = [];
    expect(await store.retryFailedRemoval()).toBe(true);
    expect(remove).toHaveBeenLastCalledWith(next.id);
    expect(store.recoveryNotice()?.message).toBe('Removed the Task List section.');
    expect(reporter.receipts().map((held) => held?.actionId)).toEqual(['undo-first', 'undo-second']);
    expect(store.failedRemoval()).toBeNull();
  });

  it('dismissing either notice leaves the other standing', async () => {
    const first = section('section-text', 'markdown', 0);
    const next = section('section-tasks', 'task-list', 1);
    const remove = vi.fn<WorkManagerGateway['sections']['remove']>()
      .mockResolvedValueOnce({ section: { ...first, archivedAt: AT }, operation: receipt('undo-first'), archiveListed: true })
      .mockRejectedValueOnce(new GatewayError('unreachable', 0, 'remove response was lost'));
    const { store } = setup({ sectionOverrides: { remove } });
    await store.load(PROJECT, PAGE);
    await store.removeSection(first.id);
    await store.removeSection(next.id);
    const failed = store.failedRemoval();
    const notice = store.recoveryNotice();

    store.dismissFailedRemoval();
    expect(store.failedRemoval()).toBeNull();
    expect(store.recoveryNotice()).toEqual(notice);

    await store.removeSection(next.id).catch(() => false);
    store.dismissRecoveryNotice();
    expect(store.recoveryNotice()).toBeNull();
    expect(failed?.sectionId).toBe(next.id);
  });

  it('retries only the read after a committed removal whose refresh failed', async () => {
    let listCallCount = 0;
    const list = vi.fn(async () => {
      listCallCount += 1;
      if (listCallCount === 2) throw new GatewayError('unreachable', 0, 'read after remove failed');
      // After the removal the host no longer lists it; a read that did would withdraw the notice.
      return listCallCount === 1
        ? [section('section-text', 'markdown', 0), section('section-tasks', 'task-list', 1)]
        : [section('section-tasks', 'task-list', 0)];
    });
    const { store, gateway } = setup({ sectionOverrides: { list } });
    await store.load(PROJECT, PAGE);
    expect(await store.removeSection('section-text' as SectionId)).toBe(true);
    const removeCalls = calls(gateway.sections.remove);
    expect(store.recoveryNotice()).toMatchObject({ removal: { archiveListed: true }, refreshFailed: true });

    expect(await store.retryRefresh()).toBe(true);

    expect(calls(gateway.sections.remove)).toBe(removeCalls);
    // The removal keeps its Open Archive once the read succeeds.
    expect(store.recoveryNotice()).toMatchObject({ removal: { archiveListed: true }, refreshFailed: false });
  });

  it('does not let a pending removal or a late response replace the next page’s notice', async () => {
    const pending = deferred<Awaited<ReturnType<WorkManagerGateway['sections']['remove']>>>();
    const remove = vi.fn(() => pending.promise);
    const { store } = setup({ sectionOverrides: { remove } });
    await store.load(PROJECT, PAGE);
    const first = store.removeSection('section-text' as SectionId);

    expect(await store.removeSection('section-tasks' as SectionId)).toBe(false);
    await store.load('project-b' as ProjectId, OTHER_PAGE);
    pending.resolve({ section: { ...section('section-text', 'markdown', 0), archivedAt: AT }, operation: receipt('undo-stale'), archiveListed: true });
    await first;

    expect(store.recoveryNotice()).toBeNull();
    expect(store.sections().map(({ id }) => id)).toEqual(['section-text', 'section-tasks']);
  });

  it('ignores a removal response after the canvas store is destroyed', async () => {
    const pending = deferred<Awaited<ReturnType<WorkManagerGateway['sections']['remove']>>>();
    const { store } = setup({ sectionOverrides: { remove: vi.fn(() => pending.promise) } });
    await store.load(PROJECT, PAGE);
    const before = store.sections();
    const removal = store.removeSection('section-text' as SectionId);

    TestBed.resetTestingModule();
    pending.resolve({ section: { ...section('section-text', 'markdown', 0), archivedAt: AT }, operation: receipt('undo-destroyed'), archiveListed: true });
    await removal;

    expect(store.sections()).toEqual(before);
    expect(store.recoveryNotice()).toBeNull();
  });

  it('does not fabricate sibling positions when a successful remove cannot be re-read', async () => {
    let listCalls = 0;
    const { store } = setup({
      sectionOverrides: {
        list: vi.fn(async () => {
          if (listCalls++ === 0)
            return [section('section-text', 'markdown', 0), section('section-tasks', 'task-list', 1)];
          throw new GatewayError('unreachable', 0, 're-read failed');
        }),
      },
    });
    await store.load(PROJECT, PAGE);

    expect(await store.removeSection('section-text' as SectionId)).toBe(true);

    expect(store.sections().map(({ id, position }) => [id, position])).toEqual([
      ['section-tasks', 1],
    ]);
  });

  it('leaves the canvas exactly as it was and shows why when a section write fails', async () => {
    const { store } = setup({
      sectionOverrides: {
        remove: vi.fn(async () => {
          throw new GatewayError('unreachable', 0, 'could not reach the prototype host');
        }),
      },
    });
    await store.load(PROJECT, PAGE);
    const before = store.sections();

    expect(await store.removeSection('section-text' as SectionId)).toBe(false);

    // A silently dropped remove or config save is the failure that costs the user work.
    expect(store.sections()).toEqual(before);
    expect(store.failedRemoval()).toMatchObject({
      sectionId: 'section-text',
      failure: { reason: 'could not reach the prototype host' },
    });
    expect(store.failedRemoval()?.failure.sentence).not.toContain('could not reach');
    expect(store.sectionError()).toBeNull();
  });

  it('renames a section after the gateway answers, and leaves it alone when it refuses', async () => {
    // Rename joins `setCollapsed`/`setColumnSpan`/`updateConfig` on the store's awaited path
    // rather than forking a fourth idiom. **Not** an optimism test: the plan deliberately
    // does not make one pass — `updateSection` has nothing to revert.
    const { store, gateway } = setup();
    await store.load(PROJECT, PAGE);

    expect(await store.renameSection('section-tasks' as SectionId, 'Backlog')).toBe(true);
    expect(gateway.sections.update).toHaveBeenCalledWith('section-tasks', { title: 'Backlog' });
    expect(store.sections().find(({ id }) => id === 'section-tasks')?.title).toBe('Backlog');
    // `null` clears the override, so the name falls back to the derived default.
    await store.renameSection('section-tasks' as SectionId, null);
    expect(gateway.sections.update).toHaveBeenLastCalledWith('section-tasks', { title: null });
  });

  it('leaves the section unchanged and says why when a rename is refused', async () => {
    const { store } = setup({
      sectionOverrides: {
        update: vi.fn(async () => {
          throw new GatewayError('rule_violation', 409, 'nope');
        }),
      },
    });
    await store.load(PROJECT, PAGE);
    const before = store.sections();

    expect(await store.renameSection('section-tasks' as SectionId, 'Backlog')).toBe(false);
    expect(store.sections()).toEqual(before);
    expect(store.sectionError()).toEqual({ sentence: expect.stringMatching(new RegExp(`^Couldn’t rename “.+”\\. ${GENERIC_RULE}$`)), reason: 'nope', refused: true });
  });

  it('removes a live-row container with one ID-only write and refreshes owned data', async () => {
    const container = section('section-tasks', 'task-list', 0);
    let listCalls = 0;
    const { store, gateway } = setup({
      sections: [container],
      sectionOverrides: {
        list: vi.fn(async () => listCalls++ === 0 ? [container] : []),
        remove: vi.fn(async () => ({ section: { ...container, archivedAt: AT }, operation: receipt('undo-container'), archiveListed: true })),
      },
    });
    await store.load(PROJECT, PAGE);
    const revision = store.projectDataRevision();

    expect(await store.removeSection('section-tasks' as SectionId)).toBe(true);
    expect(gateway.sections.remove).toHaveBeenCalledWith('section-tasks');
    expect(store.projectDataRevision()).toBe(revision + 1);
    expect(store.failedRemoval()).toBeNull();
    expect(store.recoveryNotice()).toMatchObject({ removal: { sectionId: 'section-tasks', archiveListed: true } });
  });

  it('surfaces a removal refusal as an error instead of reviving policy-choice UI', async () => {
    let details: unknown;
    const { store } = setup({
      sectionOverrides: {
        remove: vi.fn(async () => {
          throw new GatewayError('rule_violation', 409, 'still holds 3 tasks', details);
        }),
      },
    });
    await store.load(PROJECT, PAGE);

    for (const candidate of [undefined, null, 'section_already_removed', { reason: 'section_already_removed', sectionId: 'section-other', operation: receipt('undo-other') }]) {
      details = candidate;

      expect(await store.removeSection('section-tasks' as SectionId)).toBe(false);
      expect(store.failedRemoval()?.failure.reason).toContain('still holds 3 tasks');
      expect(store.sectionError()).toBeNull();
    }
  });

  it('offers no retry of a refused removal: retrying writes nothing (Slice 85.2 R21)', async () => {
    const { store, gateway } = setup({
      sectionOverrides: { remove: vi.fn(async () => { throw new GatewayError('rule_violation', 409, 'still holds 3 tasks'); }) },
    });
    await store.load(PROJECT, PAGE);
    expect(await store.removeSection('section-tasks' as SectionId)).toBe(false);
    expect(store.failedRemoval()?.failure).toEqual({
      sentence: expect.stringMatching(new RegExp(`^Couldn’t remove the .+ section\\. ${GENERIC_RULE}$`)),
      reason: 'still holds 3 tasks',
      refused: true,
    });
    const calls = vi.mocked(gateway.sections.remove).mock.calls.length;
    expect(await store.retryFailedRemoval()).toBe(false);
    expect(vi.mocked(gateway.sections.remove).mock.calls.length).toBe(calls);
  });

  it('moves through the gateway and reconciles every authoritative sibling position (§32)', async () => {
    const movedSections = [
      section('section-tasks', 'task-list', 0),
      section('section-text', 'markdown', 1),
    ];
    let listCalls = 0;
    const { store, gateway } = setup({
      sectionOverrides: {
        list: vi.fn(async () =>
          listCalls++ === 0
            ? [section('section-text', 'markdown', 0), section('section-tasks', 'task-list', 1)]
            : movedSections,
        ),
        move: vi.fn(async () => movedSections[1]!),
      },
    });
    await store.load(PROJECT, PAGE);

    expect(await store.moveSection('section-text' as SectionId, 1)).toBe(true);

    expect(gateway.sections.move).toHaveBeenCalledWith('section-text', { position: 1 });
    expect(store.sections().map(({ id, position }) => [id, position])).toEqual([
      ['section-tasks', 0],
      ['section-text', 1],
    ]);
  });

  it('skips a same-index drop without writing or recording activity', async () => {
    const { store, gateway } = setup();
    await store.load(PROJECT, PAGE);

    expect(await store.moveSection('section-text' as SectionId, 0)).toBe(true);

    expect(gateway.sections.move).not.toHaveBeenCalled();
  });

  it('restores a fresh canonical list and exposes the reason when a move fails', async () => {
    const { store } = setup({
      sectionOverrides: {
        move: vi.fn(async () => {
          throw new GatewayError('unreachable', 0, 'move did not persist');
        }),
      },
    });
    await store.load(PROJECT, PAGE);
    const before = store.sections();
    const revision = store.canvasRevision();

    expect(await store.moveSection('section-text' as SectionId, 1)).toBe(false);

    expect(store.sections()).toEqual(before);
    expect(store.sections()).not.toBe(before);
    expect(store.canvasRevision()).toBe(revision + 1);
    expect(store.sectionError()).toEqual({ sentence: expect.stringMatching(/^Couldn’t move “.+”\. Try again\.$/), reason: 'move did not persist' });
  });

  it('ignores a move answer for the project left during the write', async () => {
    const gate = deferred<ProjectSection>();
    const other = 'project-b' as ProjectId;
    const { store } = setup({
      sectionOverrides: {
        list: vi.fn(async (projectId: ProjectId) =>
          projectId === PROJECT
            ? [section('section-text', 'markdown', 0), section('section-tasks', 'task-list', 1)]
            : [section('section-b', 'markdown', 0, { projectId: other, pageId: OTHER_PAGE })],
        ),
        move: vi.fn(() => gate.promise),
      },
    });
    await store.load(PROJECT, PAGE);

    const move = store.moveSection('section-text' as SectionId, 1);
    await store.load(other, OTHER_PAGE);
    gate.resolve(section('section-text', 'markdown', 1));
    await move;

    expect(store.sections().map(({ id }) => id)).toEqual(['section-b']);
    expect(store.sectionError()).toBeNull();
  });

  it('does not append a created section after navigation leaves its project', async () => {
    const gate = deferred<ProjectSection>();
    const other = 'project-b' as ProjectId;
    const { store } = setup({
      projectGet: vi.fn(async (id: ProjectId) => project({ id })),
      sectionOverrides: {
        list: vi.fn(async (projectId: ProjectId) =>
          projectId === PROJECT
            ? [section('section-text', 'markdown', 0)]
            : [section('section-b', 'markdown', 0, { projectId: other })],
        ),
        create: vi.fn(() => gate.promise),
      },
    });
    await store.load(PROJECT, PAGE);

    const add = store.addSection(definition());
    await store.load(other, OTHER_PAGE);
    gate.resolve(section('section-created', 'markdown', 1));
    expect(await add).toEqual({ ok: true });

    expect(store.sections().map(({ id }) => id)).toEqual(['section-b']);
  });

  it('does not leak a rejected update after navigation', async () => {
    const updateGate = deferred<ProjectSection>();
    const other = 'project-b' as ProjectId;
    const { store } = setup({
      projectGet: vi.fn(async (id: ProjectId) => project({ id })),
      sectionOverrides: {
        list: vi.fn(async (projectId: ProjectId) =>
          projectId === PROJECT
            ? [section('section-text', 'markdown', 0)]
            : [section('section-b', 'markdown', 0, { projectId: other })],
        ),
        update: vi.fn(() => updateGate.promise),
      },
    });
    await store.load(PROJECT, PAGE);

    const update = store.setCollapsed('section-text' as SectionId, true);
    await store.load(other, OTHER_PAGE);
    updateGate.reject(new GatewayError('unreachable', 0, 'old project write failed'));
    await update;

    expect(store.sections().map(({ id }) => id)).toEqual(['section-b']);
    expect(store.sectionError()).toBeNull();
  });

  it('previews order without fabricating persisted sibling positions', async () => {
    const gate = deferred<ProjectSection>();
    const { store } = setup({ sectionOverrides: { move: vi.fn(() => gate.promise) } });
    await store.load(PROJECT, PAGE);

    const move = store.moveSection('section-text' as SectionId, 1);

    expect(store.sections().map(({ id, position }) => [id, position])).toEqual([
      ['section-tasks', 1],
      ['section-text', 0],
    ]);
    gate.resolve(section('section-text', 'markdown', 1));
    await move;
  });
});

/** How many times a spy has been called, so a spec can assert a *further* call. */
const calls = (spy: unknown): number => (spy as ReturnType<typeof vi.fn>).mock.calls.length;
const settleLive = async () => {
  for (let index = 0; index < 12; index += 1) await Promise.resolve();
};

describe('ProjectPageStore and live updates (§62)', () => {
  it('bumps the data revision on a task event for this project, without re-listing the canvas', async () => {
    const { store, gateway, live } = setup();
    await store.load(PROJECT, PAGE);
    const sectionReads = calls(gateway.sections.list);

    live.emit({ type: 'task.completed', entityType: 'task', entityId: 'task-1', projectId: PROJECT });
    await settleLive();

    // The rows themselves are re-read by whichever container owns them, off this revision —
    // this store no longer knows which task lists are on the canvas, and does not need to. A
    // task cannot change which *sections* exist, so it earns no `sections.list`.
    expect(store.projectDataRevision()).toBe(1);
    expect(store.projectHierarchyRevision()).toBe(0);
    expect(calls(gateway.sections.list)).toBe(sectionReads);
    // Quiet: the canvas never blinks back to its loading state for someone else's write.
    expect(store.loading()).toBe(false);
    expect(store.error()).toBeNull();
  });

  it('bumps the data revision for a descendant frame only while the page holds a shortcut', async () => {
    const withoutShortcut = setup();
    await withoutShortcut.store.load(PROJECT, PAGE);
    withoutShortcut.live.emit({
      type: 'task.updated',
      entityType: 'task',
      entityId: 'task-source',
      projectId: 'project-source' as ProjectId,
      rootProjectId: PROJECT,
    });
    await settleLive();
    expect(withoutShortcut.store.projectDataRevision()).toBe(0);

    TestBed.resetTestingModule();
    const withShortcut = setup({ shortcuts: [shortcut('shortcut-a', 0)] });
    await withShortcut.store.load(PROJECT, PAGE);
    withShortcut.live.emit({
      type: 'task.updated',
      entityType: 'task',
      entityId: 'task-source',
      projectId: 'project-source' as ProjectId,
      rootProjectId: PROJECT,
    });
    await settleLive();
    expect(withShortcut.store.projectDataRevision()).toBe(1);
  });

  describe('on a work item Work canvas (Slice 65)', () => {
    const WORKSTREAM = 'project-kitchen' as ProjectId;
    const WORK_PAGE = 'page-project-kitchen' as ProjectPageId;
    const ROOT = 'project-renovation' as ProjectId;
    const SIBLING = 'project-garden' as ProjectId;

    const loadWork = async () => {
      const state = setup({ shortcuts: [shortcut('shortcut-a', 0)] });
      await state.store.load(WORKSTREAM, WORK_PAGE, true, ROOT);
      return state;
    };

    it('re-reads its shortcuts for a same-root section frame and ignores another root', async () => {
      const { gateway, live } = await loadWork();
      const shortcutReads = calls(gateway.shortcuts.list);

      live.emit({ type: 'project.section_updated', entityType: 'project', entityId: SIBLING, projectId: SIBLING, rootProjectId: 'project-other' as ProjectId });
      await settleLive();
      expect(calls(gateway.shortcuts.list)).toBe(shortcutReads);

      live.emit({ type: 'project.section_updated', entityType: 'project', entityId: SIBLING, projectId: SIBLING, rootProjectId: ROOT });
      await settleLive();
      expect(calls(gateway.shortcuts.list)).toBe(shortcutReads + 1);
      expect(gateway.shortcuts.list).toHaveBeenLastCalledWith(WORKSTREAM, { pageId: WORK_PAGE });
    });

    it('re-reads its shortcuts when the source work item is archived', async () => {
      const { gateway, live } = await loadWork();
      const shortcutReads = calls(gateway.shortcuts.list);

      live.emit({ type: 'project.archived', entityType: 'project', entityId: SIBLING, projectId: SIBLING, rootProjectId: ROOT });
      await settleLive();

      expect(calls(gateway.shortcuts.list)).toBe(shortcutReads + 1);
    });

    it('bumps the data revision for a task in a same-root sibling', async () => {
      const { store, live } = await loadWork();

      live.emit({ type: 'task.updated', entityType: 'task', entityId: 'task-garden-plan', projectId: SIBLING, rootProjectId: ROOT });
      await settleLive();

      expect(store.projectDataRevision()).toBe(1);
    });

    it('re-reads its shortcuts on reconnect and on a prototype reload, keeping the root', async () => {
      const { store, gateway, live } = await loadWork();
      const shortcutReads = calls(gateway.shortcuts.list);

      live.emitConnected();
      await settleLive();
      expect(calls(gateway.shortcuts.list)).toBe(shortcutReads + 1);

      live.emit({ type: 'prototype.reloaded', entityId: 'seed' });
      await settleLive();
      // After the reload, a same-root sibling frame must still reach the canvas: the root survived.
      const revisionAfterReload = store.projectDataRevision();
      live.emit({ type: 'task.updated', entityType: 'task', entityId: 'task-garden-plan', projectId: SIBLING, rootProjectId: ROOT });
      await settleLive();
      expect(store.projectDataRevision()).toBe(revisionAfterReload + 1);
      expect(gateway.shortcuts.list).toHaveBeenLastCalledWith(WORKSTREAM, { pageId: WORK_PAGE });
    });
  });

  it('re-reads placements, not the section list, for a project frame elsewhere in the root tree', async () => {
    const { store, gateway, live } = setup({ shortcuts: [shortcut('shortcut-a', 0)] });
    await store.load(PROJECT, PAGE);
    const sectionReads = calls(gateway.sections.list);
    const shortcutReads = calls(gateway.shortcuts.list);

    live.emit({
      type: 'project.updated',
      entityType: 'project',
      entityId: 'project-source',
      projectId: 'project-source' as ProjectId,
      rootProjectId: PROJECT,
    });
    await settleLive();

    expect(calls(gateway.sections.list)).toBe(sectionReads);
    expect(calls(gateway.shortcuts.list)).toBe(shortcutReads + 1);
    expect(store.projectDataRevision()).toBe(1);
  });

  it('paints a shortcut added by another tab after the destination frame arrives', async () => {
    const added = shortcut('shortcut-added', 2);
    const list = vi.fn().mockResolvedValueOnce([]).mockResolvedValue([added]);
    const { store, live } = setup({ shortcutList: list });
    await store.load(PROJECT, PAGE);

    live.emit({
      type: 'project.shortcut_added',
      entityType: 'project',
      entityId: PROJECT,
      projectId: PROJECT,
      rootProjectId: PROJECT,
    });
    await settleLive();

    expect(store.shortcuts().map(({ id }) => id)).toEqual(['shortcut-added']);
  });

  it('defers a placement refresh that arrives while a shortcut write is in flight', async () => {
    const create = deferred<SectionShortcutAddResult>();
    const { store, gateway, live } = setup({
      shortcutOverrides: { create: vi.fn(() => create.promise) },
    });
    await store.load(PROJECT, PAGE);
    const sectionReads = calls(gateway.sections.list);

    const add = store.addShortcut({ pageId: PAGE, sourceSectionId: 'section-source' as SectionId }, 'Brief');
    live.emit({ type: 'project.updated', entityType: 'project', entityId: PROJECT, projectId: PROJECT });
    await settleLive();
    expect(calls(gateway.sections.list)).toBe(sectionReads);

    create.resolve({ shortcut: shortcut('shortcut-created', 2), operation: { ...addReceipt('undo-shortcut-created'), operation: 'shortcut.add' as const } });
    await add;
    await settleLive();
    expect(calls(gateway.sections.list)).toBeGreaterThan(sectionReads);
  });

  it('rolls back a failed placement save and reports the reason', async () => {
    const { store } = setup({
      shortcuts: [shortcut('shortcut-a', 1)],
      shortcutOverrides: {
        update: vi.fn(async () => {
          throw new GatewayError('unreachable', 0, 'shortcut update failed');
        }),
      },
    });
    await store.load(PROJECT, PAGE);
    const before = store.placements();

    expect(await store.setCollapsedShortcut('shortcut-a' as never, true)).toBe(false);

    expect(store.placements()).toEqual(before);
    expect(store.collapseErrors()['shortcut-a']?.reason).toContain('shortcut update failed');
  });

  it('removes only the placement and leaves the source section collection visible', async () => {
    const { store } = setup({
      sections: [section('section-text', 'markdown', 0)],
      shortcuts: [shortcut('shortcut-a', 1)],
    });
    await store.load(PROJECT, PAGE);

    expect(await store.removeShortcut('shortcut-a' as never)).toBe(true);

    expect(store.sections().map(({ id }) => id)).toEqual(['section-text']);
    expect(store.shortcuts()).toEqual([]);
  });

  it('marks removalPaintedAt when a section or shortcut removal paints, not when it is refused (Slice 82.2 R1.3)', async () => {
    const { store } = setup({
      sections: [section('section-text', 'markdown', 0), section('section-tasks', 'task-list', 1)],
      shortcuts: [shortcut('shortcut-a', 2)],
    });
    await store.load(PROJECT, PAGE);
    expect(store.removalPaintedAt()).toBe(0);

    expect(await store.removeSection('section-text' as SectionId)).toBe(true);
    const afterSection = store.removalPaintedAt();
    expect(afterSection).toBeGreaterThan(0);

    expect(await store.removeShortcut('shortcut-a' as never)).toBe(true);
    expect(store.removalPaintedAt()).toBeGreaterThan(afterSection);
  });

  it('leaves removalPaintedAt alone when a removal is refused (Slice 82.2 R1.3)', async () => {
    const remove = vi.fn<WorkManagerGateway['sections']['remove']>()
      .mockRejectedValue(new GatewayError('unreachable', 0, 'remove response was lost'));
    const { store } = setup({ sectionOverrides: { remove } });
    await store.load(PROJECT, PAGE);
    expect(await store.removeSection('section-text' as SectionId)).toBe(false);
    expect(store.removalPaintedAt()).toBe(0);
  });

  it('restores the combined order after a rejected section move past a shortcut', async () => {
    const { store } = setup({
      sections: [section('section-text', 'markdown', 0), section('section-tasks', 'task-list', 2)],
      shortcuts: [shortcut('shortcut-a', 1)],
      sectionOverrides: {
        move: vi.fn(async () => {
          throw new GatewayError('unreachable', 0, 'section move failed');
        }),
      },
    });
    await store.load(PROJECT, PAGE);
    const before = store.placements().map((placement) => placement.kind === 'section' ? placement.section.id : placement.shortcut.id);

    expect(await store.moveSection('section-text' as SectionId, 2)).toBe(false);

    expect(store.placements().map((placement) => placement.kind === 'section' ? placement.section.id : placement.shortcut.id)).toEqual(before);
    expect(store.sectionError()?.reason).toBe('section move failed');
  });

  it('routes a minimal current-project event by type and entityId and bumps both revisions', async () => {
    const { store, gateway, live } = setup();
    await store.load(PROJECT, PAGE);
    const sectionReads = calls(gateway.sections.list);

    live.emit({ type: 'project.updated', entityId: PROJECT });
    await settleLive();

    expect(calls(gateway.sections.list)).toBe(sectionReads + 1);
    expect(store.projectDataRevision()).toBe(1);
    expect(store.projectHierarchyRevision()).toBe(1);
  });

  // The hierarchy revision is the one signal that ignores `projectId`: Timeline reads
  // the work tree, so a sibling's creation has to move it.
  it('invalidates hierarchy only for a project event naming another workspace project', async () => {
    const { store, gateway, live } = setup();
    await store.load(PROJECT, PAGE);
    const sectionReads = calls(gateway.sections.list);

    live.emit({ type: 'project.created', entityType: 'project', entityId: 'project-child', projectId: 'project-child' as ProjectId });
    await settleLive();

    expect(calls(gateway.sections.list)).toBe(sectionReads);
    expect(store.projectDataRevision()).toBe(0);
    expect(store.projectHierarchyRevision()).toBe(1);
  });

  it('quietly recovers the open canvas when the live connection opens', async () => {
    const { store, gateway, live } = setup();
    await store.load(PROJECT, PAGE);
    const sectionReads = calls(gateway.sections.list);

    live.emitConnected();
    await settleLive();

    expect(calls(gateway.sections.list)).toBe(sectionReads + 1);
    // The containers recover on the revision the reconnect bumps.
    expect(store.projectDataRevision()).toBeGreaterThan(0);
    expect(store.loading()).toBe(false);
  });

  it('recovers a failed first canvas load when the live connection opens', async () => {
    const list = vi.fn()
      .mockRejectedValueOnce(new GatewayError('unreachable', 0, 'host starting'))
      .mockResolvedValue([section('section-text', 'markdown', 0), section('section-tasks', 'task-list', 1)]);
    const listTasks = vi.fn()
      .mockRejectedValueOnce(new GatewayError('unreachable', 0, 'host starting'))
      .mockResolvedValue([task('task-recovered')]);
    const { store, tasks, live } = setup({ sectionOverrides: { list }, taskList: listTasks });
    const container = section('section-tasks', 'task-list', 1);

    await store.load(PROJECT, PAGE);
    await tasks.load(container);
    expect(store.sections()).toEqual([]);
    expect(store.error()?.reason).toBe('host starting');
    expect(tasks.error()?.reason).toBe('host starting');

    live.emitConnected();
    await settleLive();

    expect(store.sections()).toHaveLength(2);
    expect(store.error()).toBeNull();
    expect(store.sectionError()).toBeNull();

    // The container recovers itself off the revision, the way the section component does.
    await tasks.sync(container);
    expect(tasks.tasks().map(({ id }) => id)).toEqual(['task-recovered']);
    expect(tasks.error()).toBeNull();
  });

  // The recovery above repaints the canvas and clears the error, which is the whole point of
  // it — so the canvas must be *writable* afterwards. `loaded` was set only by `load()`, and
  // every write guard reads it, so a recovered canvas rendered a full set of controls that
  // silently did nothing: no write, no error, and a dragged section snapping back.
  it('is writable again after a quiet recovery, not merely readable', async () => {
    const list = vi.fn()
      .mockRejectedValueOnce(new GatewayError('unreachable', 0, 'host starting'))
      .mockResolvedValue([section('section-text', 'markdown', 0)]);
    const { store, gateway, live } = setup({ sectionOverrides: { list } });

    await store.load(PROJECT, PAGE);
    expect(store.error()?.reason).toBe('host starting');

    live.emitConnected();
    await settleLive();
    expect(store.sections()).toHaveLength(1);

    expect(await store.setCollapsed('section-text' as SectionId, true)).toBe(true);
    expect(gateway.sections.update).toHaveBeenCalled();
  });

  it('queues an event that arrives before the first canvas response', async () => {
    const first = deferred<ProjectSection[]>();
    const list = vi.fn()
      .mockImplementationOnce(() => first.promise)
      .mockResolvedValue([section('section-recovered', 'markdown', 0)]);
    const { store, gateway, live } = setup({ sectionOverrides: { list } });

    const loading = store.load(PROJECT, PAGE);
    live.emit({ type: 'project.updated', entityId: PROJECT, projectId: PROJECT });
    first.resolve([section('section-text', 'markdown', 0)]);
    await loading;
    await settleLive();

    expect(calls(gateway.sections.list)).toBe(2);
    expect(store.projectDataRevision()).toBe(1);
    expect(store.sections().map(({ id }) => id)).toEqual(['section-recovered']);
  });

  it('coalesces a second full recovery behind one already in flight', async () => {
    const firstRecovery = deferred<ProjectSection[]>();
    const list = vi.fn()
      .mockResolvedValueOnce([section('section-text', 'markdown', 0)])
      .mockImplementationOnce(() => firstRecovery.promise)
      .mockResolvedValue([section('section-trailing', 'markdown', 0)]);
    const { store, gateway, live } = setup({ sectionOverrides: { list } });
    await store.load(PROJECT, PAGE);

    live.emitConnected();
    await settleLive();
    live.emitConnected();
    await settleLive();
    expect(calls(gateway.sections.list)).toBe(2);

    firstRecovery.resolve([section('section-first', 'markdown', 0)]);
    await settleLive();
    expect(calls(gateway.sections.list)).toBe(3);
    await settleLive();
    expect(store.sections().map(({ id }) => id)).toEqual(['section-trailing']);
  });

  it('ignores an event for another project', async () => {
    const { store, gateway, live } = setup();
    await store.load(PROJECT, PAGE);
    const sectionReads = calls(gateway.sections.list);

    live.emit({ type: 'task.completed', entityType: 'task', entityId: 'task-9', projectId: 'project-z' as ProjectId });
    await settleLive();

    expect(calls(gateway.sections.list)).toBe(sectionReads);
    expect(store.projectDataRevision()).toBe(0);
  });

  it('re-reads its canvas on a project event naming this project', async () => {
    const { store, gateway, live } = setup();
    await store.load(PROJECT, PAGE);
    const sectionReads = calls(gateway.sections.list);

    // §57 records a section change against the *project*, which is why routing is on
    // `type` and `projectId` rather than on `entityType`.
    live.emit({ type: 'project.section_added', entityType: 'project', entityId: PROJECT, projectId: PROJECT });
    await settleLive();

    expect(calls(gateway.sections.list)).toBe(sectionReads + 1);
    expect(store.sections()).toHaveLength(2);
  });

  it('reads the canvas of the page it is showing, never the whole project', async () => {
    const { store, gateway, live } = setup();
    await store.load(PROJECT, PAGE);

    live.emit({ type: 'project.section_added', entityType: 'project', entityId: PROJECT, projectId: PROJECT });
    await settleLive();

    for (const call of (gateway.sections.list as ReturnType<typeof vi.fn>).mock.calls) {
      expect(call[1]).toEqual({ pageId: PAGE });
    }
  });

  it.each([
    'task.created',
    'reflection.added',
    'task.task_addition_undone',
    'task.task_addition_redone',
    'reflection.reflection_addition_undone',
    'reflection.reflection_addition_redone',
  ])('re-resolves implicit container existence after %s', async (type) => {
    const { store, gateway, live } = setup();
    await store.load(PROJECT, PAGE);
    const sectionReads = calls(gateway.sections.list);

    live.emit({ type, entityType: type.startsWith('task.') ? 'task' : 'reflection', entityId: 'row-1', projectId: PROJECT });
    await settleLive();

    expect(calls(gateway.sections.list)).toBe(sectionReads + 1);
  });

  it('does not clobber an optimistic section reorder that is still in flight', async () => {
    const move = deferred<ProjectSection>();
    const { store, gateway, live } = setup({
      sectionOverrides: { move: vi.fn(async () => move.promise) },
    });
    await store.load(PROJECT, PAGE);
    const sectionReads = calls(gateway.sections.list);

    const moving = store.moveSection('section-tasks' as SectionId, 0);
    expect(store.sections().map(({ id }) => id)).toEqual(['section-tasks', 'section-text']);

    live.emit({ type: 'project.updated', entityType: 'project', entityId: PROJECT, projectId: PROJECT });
    await settleLive();

    // The preview survives, and the write's own reconcile is still the thing that lands it.
    expect(store.sections().map(({ id }) => id)).toEqual(['section-tasks', 'section-text']);
    expect(calls(gateway.sections.list)).toBe(sectionReads);

    move.resolve(section('section-tasks', 'task-list', 0));
    await moving;
  });

  it('discards a live re-read that was already in flight when a write began, and reads again', async () => {
    const text = section('section-text', 'markdown', 0);
    const tasks = section('section-tasks', 'task-list', 1);
    let hostOrder = [text, tasks];
    let heldRead: ReturnType<typeof deferred<ProjectSection[]>> | null = null;
    const { store, gateway, live } = setup({
      sectionOverrides: {
        list: vi.fn(async () => {
          if (heldRead !== null) {
            const held = heldRead;
            heldRead = null;
            return held.promise;
          }
          return [...hostOrder];
        }),
        move: vi.fn(async (id, input) => {
          hostOrder = [
            { ...tasks, position: 0 },
            { ...text, position: 1 },
          ];
          return { ...(id === tasks.id ? tasks : text), position: input.position };
        }),
      },
    });
    await store.load(PROJECT, PAGE);

    // Someone else's change starts a re-read, which answers with the order before the move.
    const staleRead = deferred<ProjectSection[]>();
    heldRead = staleRead;
    live.emit({ type: 'project.updated', entityType: 'project', entityId: PROJECT, projectId: PROJECT });
    await settleLive();

    await store.moveSection('section-tasks' as SectionId, 0);
    expect(store.sections().map(({ id }) => id)).toEqual(['section-tasks', 'section-text']);
    const readsBeforeStaleAnswer = calls(gateway.sections.list);

    staleRead.resolve([text, tasks]);
    await settleLive();

    expect(store.sections().map(({ id }) => id)).toEqual(['section-tasks', 'section-text']);
    // The discarded answer is replaced by a read that started after the write.
    expect(calls(gateway.sections.list)).toBe(readsBeforeStaleAnswer + 1);
  });

  it('reloads the canvas when the host state is replaced', async () => {
    const { store, gateway, live } = setup();
    await store.load(PROJECT, PAGE);
    const sectionReads = calls(gateway.sections.list);

    live.emit({ type: 'prototype.reloaded', entityId: 'seed' });
    await settleLive();

    expect(calls(gateway.sections.list)).toBe(sectionReads + 1);
  });

  it('stops listening once the store is destroyed', async () => {
    const { store, live } = setup();
    await store.load(PROJECT, PAGE);
    expect(live.listenerCount).toBeGreaterThan(0);

    TestBed.resetTestingModule();

    expect(live.listenerCount).toBe(0);
  });
});

describe('ProjectPageStore — every canvas write reports to the header’s history (Slice 41)', () => {
  const editReceipt = (id: string, operation: OperationReceipt['operation'], revision: number): OperationReceipt => ({
    historyId: HISTORY,
    actionId: id as OperationActionId,
    operation,
    revision,
    label: `${operation} ${id}`,
    createdAt: AT,
    expiresAt: '2026-08-28T16:00:00.000Z',
  });

  it('begins before the request, reports the section’s own project and receipt, and ends in finally', async () => {
    const text = section('section-text', 'markdown', 0);
    let resolveUpdate!: (result: SectionWriteResult) => void;
    const update = vi.fn<WorkManagerGateway['sections']['update']>()
      .mockImplementationOnce(() => new Promise((resolve) => { resolveUpdate = resolve; }))
      .mockResolvedValueOnce({ section: { ...text, title: 'Renamed' }, operation: null })
      .mockRejectedValueOnce(new GatewayError('unreachable', 0, 'offline'));
    const { store, reporter } = setup({ sections: [text], sectionOverrides: { update } });
    await store.load(PROJECT, PAGE);

    const renaming = store.renameSection(text.id, 'Renamed');
    await Promise.resolve();
    expect(reporter.events).toEqual(['begin']);
    resolveUpdate({ section: { ...text, title: 'Renamed' }, operation: editReceipt('undo-rename', 'section.update', 900) });
    await renaming;
    expect(reporter.events).toEqual(['begin', { projectId: PROJECT, receipt: editReceipt('undo-rename', 'section.update', 900) }, 'end']);

    // A no-op reports a null receipt; a failure ends without a commit, so the header re-reads.
    await store.renameSection(text.id, 'Renamed');
    await store.setCollapsed(text.id, true);
    expect(reporter.events.slice(3)).toEqual(['begin', { projectId: PROJECT, receipt: null }, 'end', 'begin', 'end']);
    expect(store.recoveryNotice()).toBeNull();
  });

  it('reports adds, moves and resizes, and shows no notice for a forward write whose read succeeded', async () => {
    const { store, reporter } = setup();
    await store.load(PROJECT, PAGE);

    await store.addSection({ type: 'progress', createDefaultConfig: () => ({}) } as unknown as SectionDefinition);
    await store.moveSection('section-tasks' as SectionId, 0);
    await store.setColumnSpan('section-text' as SectionId, 6);

    expect(reporter.events.filter((event) => event === 'begin')).toHaveLength(3);
    expect(reporter.events.filter((event) => event === 'end')).toHaveLength(3);
    expect(reporter.receipts()[0]).toMatchObject({ operation: 'section.add' });
    expect(store.recoveryNotice()).toBeNull();
  });

  it('reports every shortcut write in the destination root, this canvas’s project', async () => {
    const placed = shortcut('shortcut-a', 2);
    const envelope = (value: ResolvedSectionShortcut, id: string) => ({ shortcut: value, operation: editReceipt(id, 'shortcut.update', 950) });
    const { store, reporter } = setup({
      shortcuts: [placed],
      shortcutOverrides: {
        create: vi.fn(async () => ({ shortcut: shortcut('shortcut-b', 3), operation: editReceipt('undo-add', 'shortcut.add', 951) })) as never,
        update: vi.fn(async (_id, input) => envelope({ ...placed, ...input }, 'undo-update')) as never,
        move: vi.fn(async (_id, input) => envelope({ ...placed, position: input.position }, 'undo-move')) as never,
        remove: vi.fn(async () => ({ shortcutId: placed.id, projectId: PROJECT, pageId: PAGE, operation: editReceipt('undo-remove', 'shortcut.remove', 952) })) as never,
      },
    });
    await store.load(PROJECT, PAGE);

    await store.addShortcut({ pageId: PAGE, sourceSectionId: 'source-b' as SectionId }, 'Brief');
    await store.setCollapsedShortcut(placed.id, true);
    await store.setColumnSpanShortcut(placed.id, 6);
    await store.moveShortcut(placed.id, 0);
    await store.removeShortcut(placed.id);

    const reports = reporter.events.filter((event): event is OperationWriteReport => typeof event === 'object');
    expect(reports.map(({ projectId }) => projectId)).toEqual([PROJECT, PROJECT, PROJECT, PROJECT, PROJECT]);
    expect(reports.map(({ receipt: held }) => held?.actionId)).toEqual(['undo-add', 'undo-update', 'undo-update', 'undo-move', 'undo-remove']);
  });

  it('offers read-only Retry refresh when the read after a committed move fails', async () => {
    const text = section('section-text', 'markdown', 0);
    const tasks = section('section-tasks', 'task-list', 1);
    const list = vi.fn<WorkManagerGateway['sections']['list']>()
      .mockResolvedValueOnce([text, tasks])
      .mockRejectedValueOnce(new GatewayError('unreachable', 0, 'read offline'))
      .mockResolvedValue([{ ...tasks, position: 0 }, { ...text, position: 1 }]);
    const move = vi.fn<WorkManagerGateway['sections']['move']>(async () => ({
      section: { ...tasks, position: 0 },
      operation: editReceipt('undo-move', 'section.move', 6000),
    }));
    const { store } = setup({ sections: [text, tasks], sectionOverrides: { list, move } });
    await store.load(PROJECT, PAGE);

    expect(await store.moveSection(tasks.id, 0)).toBe(true);
    expect(store.recoveryNotice()).toEqual({ message: 'The change was saved, but this canvas could not be refreshed.', refreshFailed: true });

    expect(await store.retryRefresh()).toBe(true);
    expect(move).toHaveBeenCalledTimes(1);
    // A refresh-only notice has nothing left to offer once the read succeeds.
    expect(store.recoveryNotice()).toBeNull();
  });
});
