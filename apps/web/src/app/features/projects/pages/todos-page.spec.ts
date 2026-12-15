import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { RECEIPT_UNDO, type ReceiptUndo } from '../../../core/history/receipt-undo';
import { ToastSlot } from '../../../shared/feedback/toast-slot';
import { provideRouter } from '@angular/router';
import {
  ProjectSchema,
  TaskSchema,
  type ProjectId,
  type ProjectPageId,
  type ProjectTodoItem,
  type SectionId,
} from '@cwm/contracts';
import { describe, expect, it, vi } from 'vitest';
import { GatewayError } from '../../../core/gateway/gateway-error';
import { WORK_MANAGER_GATEWAY, type WorkManagerGateway } from '../../../core/gateway/work-manager-gateway';
import { LIVE_UPDATES } from '../../../core/live/live-updates';
import { FakeLiveUpdates } from '../../../core/live/testing/fake-live-updates';
import { By } from '@angular/platform-browser';
import { PinnedFailureDirective } from '../../../shared/feedback/pinned-failure.directive';
import { TodosPage } from './todos-page';
import { TodosPageStore } from './todos-page-store';

const AT = '2026-08-27T16:00:00.000Z';
const ROOT = 'project-renovation' as ProjectId;

const taskItem = (
  id: string,
  overrides: Record<string, unknown> = {},
  origin: Record<string, unknown> = {},
): ProjectTodoItem => ({
  kind: 'task',
  task: TaskSchema.parse({
    id,
    projectId: ROOT,
    sectionId: 'section-week',
    title: `Task ${id}`,
    status: 'todo',
    priority: 'medium',
    createdAt: AT,
    updatedAt: AT,
    ...overrides,
  }),
  origin: {
    projectId: ROOT,
    pageId: 'page-project-renovation' as ProjectPageId,
    pageKind: 'home',
    breadcrumb: [{ projectId: ROOT, name: 'Home renovation' }],
    sectionId: 'section-week' as SectionId,
    sectionName: 'This week',
    ...origin,
  } as Extract<ProjectTodoItem, { kind: 'task' }>['origin'],
});

const subprojectItem = (id: string, overrides: Record<string, unknown> = {}): ProjectTodoItem => ({
  kind: 'subproject',
  project: ProjectSchema.parse({
    id,
    workspaceId: 'workspace-demo',
    kind: 'subproject',
    parentProjectId: ROOT,
    name: 'Kitchen',
    status: 'active',
    targetDate: '2026-09-01',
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
      { projectId: ROOT, name: 'Home renovation' },
      { projectId: id as ProjectId, name: 'Kitchen' },
    ],
  },
});

const MIXED: ProjectTodoItem[] = [
  taskItem('task-early', { dueAt: '2026-09-01T09:00:00.000Z' }),
  subprojectItem('project-kitchen'),
  taskItem('task-nested', { projectId: 'project-kitchen' as ProjectId, dueAt: '2026-09-02T12:00:00.000Z', sectionId: 'section-kitchen' }, {
    projectId: 'project-kitchen' as ProjectId,
    pageId: 'page-project-kitchen' as ProjectPageId,
    pageKind: 'work',
    sectionId: 'section-kitchen' as SectionId,
    sectionName: 'Task List',
    breadcrumb: [
      { projectId: ROOT, name: 'Home renovation' },
      { projectId: 'project-kitchen' as ProjectId, name: 'Kitchen' },
    ],
  }),
  taskItem('task-cancelled', { status: 'cancelled', dueAt: '2026-09-03T12:00:00.000Z' }),
  taskItem('task-undated'),
];

interface RenderOptions {
  receiptUndo?: ReceiptUndo;
  items?: ProjectTodoItem[];
  restoreBlocked?: boolean;
  readOnly?: boolean;
  hiddenItemCount?: number;
  failWith?: GatewayError;
  completeRejects?: GatewayError;
  gateComplete?: boolean;
  archiveRejects?: GatewayError;
  gateArchive?: boolean;
  reopenRejects?: GatewayError;
  onOpenArchive?: () => void;
}

const render = async (options: RenderOptions = {}) => {
  const items = options.items ?? MIXED;
  let releaseCompletion: (() => void) | undefined;
  let releaseArchive: (() => void) | undefined;
  const todosGet = vi.fn(async (projectId: ProjectId) => {
    if (options.failWith !== undefined) throw options.failWith;
    return { projectId, items, ...(options.hiddenItemCount === undefined ? {} : { hiddenItemCount: options.hiddenItemCount }) };
  });
  const complete = vi.fn(async (id: string) => {
    if (options.gateComplete === true) await new Promise<void>((resolve) => (releaseCompletion = resolve));
    if (options.completeRejects !== undefined) throw options.completeRejects;
    const row = items.find((item) => item.kind === 'task' && item.task.id === id);
    return {
      task: { ...(row as Extract<ProjectTodoItem, { kind: 'task' }>).task, status: 'done', completedAt: AT },
      operation: null,
    };
  });
  const archive = vi.fn(async (id: string) => {
    if (options.gateArchive === true) await new Promise<void>((resolve) => (releaseArchive = resolve));
    if (options.archiveRejects !== undefined) throw options.archiveRejects;
    const row = items.find((item) => item.kind === 'task' && item.task.id === id);
    return { task: { ...(row as Extract<ProjectTodoItem, { kind: 'task' }>).task, archivedAt: AT }, operation: null };
  });
  const taskUpdate = vi.fn(async (id: string, input: { status: string }) => {
    if (options.reopenRejects !== undefined) throw options.reopenRejects;
    const row = items.find((item) => item.kind === 'task' && item.task.id === id) as Extract<ProjectTodoItem, { kind: 'task' }>;
    const reopened = { ...row.task, status: input.status };
    delete reopened.completedAt;
    return { task: reopened, operation: null };
  });
  const update = vi.fn(async (id: ProjectId) => {
    if (options.gateComplete === true) await new Promise<void>((resolve) => (releaseCompletion = resolve));
    if (options.completeRejects !== undefined) throw options.completeRejects;
    const row = items.find((item) => item.kind === 'subproject' && item.project.id === id);
    return { project: { ...(row as Extract<ProjectTodoItem, { kind: 'subproject' }>).project, status: 'completed' as const, completedAt: AT }, operation: null };
  });
  const gateway = {
    todos: { get: todosGet },
    tasks: { complete, archive, update: taskUpdate },
    projects: { update },
  } as unknown as WorkManagerGateway;
  const dataChanged = vi.fn();
  const hierarchyChanged = vi.fn();

  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: WORK_MANAGER_GATEWAY, useValue: gateway },
      { provide: LIVE_UPDATES, useValue: new FakeLiveUpdates() },
      ...(options.receiptUndo ? [{ provide: RECEIPT_UNDO, useValue: options.receiptUndo }] : []),
    ],
  });
  const fixture = TestBed.createComponent(TodosPage);
  fixture.componentRef.setInput('projectId', ROOT);
  fixture.componentRef.setInput('pageId', 'page-todos' as ProjectPageId);
  fixture.componentRef.setInput('projectLayoutMode', 'flow');
  fixture.componentRef.setInput('shortcutsAllowed', false);
  fixture.componentRef.setInput('rootProjectId', ROOT);
  fixture.componentRef.setInput('restoreBlocked', options.restoreBlocked ?? false);
  fixture.componentRef.setInput('readOnly', options.readOnly ?? false);
  fixture.componentRef.setInput('onProjectDataChange', dataChanged);
  fixture.componentRef.setInput('onProjectHierarchyChange', hierarchyChanged);
  fixture.componentRef.setInput('onOpenArchive', options.onOpenArchive ?? (() => {}));
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();

  return {
    fixture,
    todosGet,
    complete,
    taskUpdate,
    archive,
    update,
    dataChanged,
    hierarchyChanged,
    release: () => releaseCompletion?.(),
    releaseArchive: () => releaseArchive?.(),
  };
};

type Fixture = Awaited<ReturnType<typeof render>>['fixture'];

const query = (fixture: Fixture, selector: string) => fixture.nativeElement.querySelector(selector) as HTMLElement | null;
const queryAll = (fixture: Fixture, selector: string) =>
  [...fixture.nativeElement.querySelectorAll(selector)] as HTMLElement[];
const rowFor = (fixture: Fixture, id: string) =>
  queryAll(fixture, '[data-todo-row]').find((row) => row.getAttribute('data-todo-id') === id)!;

describe('TodosPage (§34)', () => {
  it('colours only an overdue row\'s edge and says Overdue; high priority is its word (85.1 R7, C85-L1-005)', async () => {
    const { fixture } = await render({ items: [
      taskItem('task-late', { dueAt: '2020-01-01T09:00:00.000Z', priority: 'high' }),
      taskItem('task-later', { dueAt: '2999-01-01T09:00:00.000Z', priority: 'high' }),
    ] });
    const late = rowFor(fixture, 'task-late');
    const later = rowFor(fixture, 'task-later');
    expect(late.classList.contains('object-row--overdue')).toBe(true);
    expect(late.querySelector('.object-row__overdue')?.textContent?.trim()).toBe('Overdue');
    expect(later.classList.contains('object-row--overdue')).toBe(false);
    for (const row of [late, later]) {
      expect(row.classList.contains('object-row--high-priority')).toBe(false);
      expect(row.textContent).toContain('High priority');
    }
  });

  it('keeps its pending Undo toast when a live refresh returns the deleted task first', async () => {
    let resolveUndo!: (value: { tone: 'status'; message: string }) => void;
    const undo = vi.fn(() => new Promise<{ tone: 'status'; message: string }>(resolve => { resolveUndo = resolve; }));
    const item = taskItem('task-live');
    const { fixture } = await render({ items: [item], receiptUndo: {
      offer: () => 'ready', undo, writeSequence: signal(0), generation: signal(0),
    } });
    await fixture.componentInstance.delete(item);
    await fixture.whenStable();
    query(fixture, '[data-toast-undo]')!.focus();
    const pending = fixture.componentInstance.undoFeedback();
    (TestBed.inject(LIVE_UPDATES) as FakeLiveUpdates).emit({ type: 'task.restored', projectId: ROOT, rootProjectId: ROOT, entityId: 'task-live' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.toast.pendingUndo()).toBe(true);
    expect(fixture.componentInstance.toast.state()?.message).toBe('Removed “Task task-live”.');
    resolveUndo({ tone: 'status', message: 'Undone: Archived “Task task-live”.' });
    await pending;
    await fixture.whenStable();
    expect(fixture.componentInstance.toast.state()?.message).toBe('Undone: Archived “Task task-live”.');
    expect(document.activeElement).toBe(query(fixture, '[data-toast-dismiss]'));
  });

  it('renders reversible task toggles, a cancelled task’s Complete toggle (Slice 82.2 R6.3), and workstream Complete', async () => {
    const { fixture } = await render({ items: [taskItem('task-done', { status: 'done', completedAt: AT }), taskItem('task-cancelled', { status: 'cancelled' }), subprojectItem('project-kitchen')] });
    const toggle = rowFor(fixture, 'task-done').querySelector<HTMLInputElement>('[data-todo-toggle]')!;
    expect(toggle.checked).toBe(true);
    expect(toggle.getAttribute('aria-label')).toBe('Reopen task Task task-done');
    const cancelled = rowFor(fixture, 'task-cancelled').querySelector<HTMLInputElement>('[data-todo-toggle]')!;
    expect(cancelled.checked).toBe(false);
    expect(cancelled.getAttribute('aria-label')).toBe('Complete Task task-cancelled');
    expect(rowFor(fixture, 'project-kitchen').querySelector('[data-todo-complete]')).not.toBeNull();
  });

  it('unchecks after a successful reopen and refreshes project data', async () => {
    const { fixture, taskUpdate, dataChanged } = await render({ items: [taskItem('task-done', { status: 'done', completedAt: AT })] });
    const toggle = rowFor(fixture, 'task-done').querySelector<HTMLInputElement>('[data-todo-toggle]')!;
    toggle.checked = false;
    toggle.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(taskUpdate).toHaveBeenCalledWith('task-done', { status: 'todo' });
    expect(toggle.checked).toBe(false);
    expect(dataChanged).toHaveBeenCalledOnce();
  });

  it('resets a refused reopen and exposes the error without refreshing progress', async () => {
    const { fixture, dataChanged } = await render({ items: [taskItem('task-done', { status: 'done', completedAt: AT })], reopenRejects: new GatewayError('conflict', 409, 'Reopen refused') });
    const toggle = rowFor(fixture, 'task-done').querySelector<HTMLInputElement>('[data-todo-toggle]')!;
    toggle.checked = false;
    toggle.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(toggle.checked).toBe(true);
    // Slice 75: on the row, beside the box that moved back; the page alert is for Delete.
    expect(rowFor(fixture, 'task-done').querySelector('[data-todo-row-error] details')?.textContent).toContain('Reopen refused');
    expect(query(fixture, '[data-todo-write-error]')).toBeNull();
    expect(dataChanged).not.toHaveBeenCalled();
  });

  it('pins a row failure by its row, never the page’s Delete failure (Slice 78, §24)', async () => {
    const { fixture } = await render({ items: [taskItem('task-done', { status: 'done', completedAt: AT })], reopenRejects: new GatewayError('conflict', 409, 'Reopen refused') });
    const pinFor = (row: HTMLElement) => fixture.debugElement.queryAll(By.directive(PinnedFailureDirective))
      .find((pinned) => pinned.nativeElement === row)!.injector.get(PinnedFailureDirective);
    expect(pinFor(rowFor(fixture, 'task-done')).appPinnedFailure()).toBeNull();

    const toggle = rowFor(fixture, 'task-done').querySelector<HTMLInputElement>('[data-todo-toggle]')!;
    toggle.checked = false;
    toggle.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();
    const row = rowFor(fixture, 'task-done');
    const pin = pinFor(row);
    const sentence = row.querySelector<HTMLElement>('[data-todo-row-error] [data-failure-sentence]')!;
    expect(pin.appPinnedFailure()?.sentence).toBe(sentence.textContent?.trim());
    expect(pin.pinnedFailureSubject()).toBe(row.querySelector('[data-todo-link]')?.textContent?.trim());
    expect(pin.pinnedFailureSentence()).toBe(sentence.id);
    expect(toggle.getAttribute('aria-describedby')).toBe(sentence.id);
    // Only rows register: the page's alerts stay where they are.
    expect(fixture.debugElement.queryAll(By.directive(PinnedFailureDirective)).every((pinned) => pinned.nativeElement.matches('[data-todo-row]'))).toBe(true);
  });

  it('keeps blocked toggles focusable and resets their native state without writing', async () => {
    const { fixture, taskUpdate } = await render({ items: [taskItem('task-done', { status: 'done', completedAt: AT })], restoreBlocked: true });
    const toggle = rowFor(fixture, 'task-done').querySelector<HTMLInputElement>('[data-todo-toggle]')!;
    expect(toggle.disabled).toBe(false);
    expect(toggle.getAttribute('aria-disabled')).toBe('true');
    toggle.focus();
    toggle.checked = false;
    toggle.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    expect(toggle.checked).toBe(true);
    expect(document.activeElement).toBe(toggle);
    expect(taskUpdate).not.toHaveBeenCalled();
  });

  it('renders the chronology it was given, with dates, status and origin', async () => {
    const { fixture } = await render();

    const rows = queryAll(fixture, '[data-todo-row]');
    // The order is the query's; the page never re-sorts what it was handed.
    expect(rows.map((row) => row.getAttribute('data-todo-id'))).toEqual([
      'task-early',
      'project-kitchen',
      'task-nested',
      'task-cancelled',
      'task-undated',
    ]);
    // UTC, as stored: the calendar day of the instant, with no local conversion.
    expect(rowFor(fixture, 'task-early').querySelector('[data-todo-due]')?.textContent?.trim()).toBe('1 Sep 2026');
    expect(rowFor(fixture, 'project-kitchen').querySelector('[data-todo-due]')?.textContent?.trim()).toBe('1 Sep 2026');
    expect(rowFor(fixture, 'project-kitchen').querySelector('.todos__kind')?.textContent?.trim()).toBe('Workstream');
    expect(rowFor(fixture, 'task-undated').querySelector('[data-todo-due]')?.textContent?.trim()).toBe('No due date');
    expect(rowFor(fixture, 'task-cancelled').querySelector('[data-todo-status]')?.textContent?.trim()).toBe('Cancelled');
    expect(rowFor(fixture, 'task-nested').querySelector('[data-todo-origin]')?.textContent).toContain('Kitchen');
    expect(rowFor(fixture, 'task-nested').querySelector('[data-todo-origin]')?.textContent).toContain('Task List');
  });

  it('links each row to the canonical canvas that owns it', async () => {
    const { fixture } = await render();

    const href = (id: string) => rowFor(fixture, id).querySelector('[data-todo-link]')?.getAttribute('href');

    // A root's task opens Home at its own container. The fragment is the *element* id — the
    // section id under a fixed prefix — because a raw id is not a safe DOM id on its own.
    expect(href('task-early')).toBe('/projects/project-renovation/pages/home?task=task-early#section-section-week');
    // …a unit of work's task opens that unit's single canvas, which is not a tab (§26).
    expect(href('task-nested')).toBe('/projects/project-kitchen?task=task-nested#section-section-kitchen');
    // …and a unit of work opens itself.
    expect(href('project-kitchen')).toBe('/projects/project-kitchen');
  });

  it('links descendant rows to their owner history without adding a second Undo control', async () => {
    const { fixture } = await render();
    const history = (id: string) => rowFor(fixture, id).querySelector('[data-todo-history-link]');
    expect(history('task-early')).toBeNull();
    expect(history('task-nested')?.textContent?.trim()).toBe('Open Kitchen history');
    expect(history('task-nested')?.getAttribute('href')).toBe('/projects/project-kitchen#history-controls');
    expect(history('project-kitchen')?.getAttribute('href')).toBe('/projects/project-kitchen#history-controls');
    expect(rowFor(fixture, 'task-nested').querySelector('[data-todo-link]')?.getAttribute('href'))
      .toBe('/projects/project-kitchen?task=task-nested#section-section-kitchen');
    expect(rowFor(fixture, 'task-nested').querySelector('[data-todo-delete]')).not.toBeNull();
    expect(queryAll(fixture, '[data-history-undo]')).toHaveLength(0);
  });

  it('completes each kind and tells the shell what moved', async () => {
    const { fixture, complete, update, dataChanged, hierarchyChanged } = await render();

    (rowFor(fixture, 'task-early').querySelector('[data-todo-toggle]') as HTMLInputElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(complete).toHaveBeenCalledWith('task-early');
    expect(rowFor(fixture, 'task-early').querySelector('[data-todo-status]')?.textContent?.trim()).toBe('Done');
    expect(dataChanged).toHaveBeenCalledTimes(1);
    expect(hierarchyChanged).not.toHaveBeenCalled();

    (rowFor(fixture, 'project-kitchen').querySelector('[data-todo-complete]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(update).toHaveBeenCalledWith('project-kitchen', { status: 'completed' });
    // A unit of work completing moves the work tree as well as the root's progress.
    expect(hierarchyChanged).toHaveBeenCalledTimes(1);
  });

  it('offers Delete on unfinished and finished task rows, but never on project rows', async () => {
    const { fixture, archive, dataChanged } = await render();
    const unfinished = rowFor(fixture, 'task-early').querySelector<HTMLButtonElement>('[data-todo-delete]')!;
    const finished = rowFor(fixture, 'task-cancelled').querySelector<HTMLButtonElement>('[data-todo-delete]')!;

    expect(unfinished.getAttribute('aria-label')).toBe('Remove task Task task-early');
    expect(finished.getAttribute('aria-label')).toBe('Remove task Task task-cancelled');
    expect(rowFor(fixture, 'project-kitchen').querySelector('[data-todo-delete]')).toBeNull();
    expect(finished.querySelector('svg')).not.toBeNull();

    finished.focus();
    expect(document.activeElement).toBe(finished);
    finished.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(archive).toHaveBeenCalledWith('task-cancelled');
    expect(query(fixture, '[data-todo-id="task-cancelled"]')).toBeNull();
    expect(dataChanged).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(query(fixture, '[data-toast-open-archive]'));
  });

  it('offers a labelled native checkbox that a keyboard reaches, and none on a cancelled row', async () => {
    const { fixture, complete } = await render();

    const control = rowFor(fixture, 'task-early').querySelector('[data-todo-toggle]') as HTMLInputElement;
    expect(control.tagName).toBe('INPUT');
    expect(control.getAttribute('aria-label')).toContain('Task task-early');
    control.focus();
    expect(document.activeElement).toBe(control);

    // §34 keeps a cancelled row on the list and leaves it exactly as it is.
    expect(rowFor(fixture, 'task-cancelled').querySelector('[data-todo-complete]')).toBeNull();
    expect(complete).not.toHaveBeenCalled();
  });

  it('freezes every control while one completion is in flight, and while the shell blocks writes', async () => {
    const inFlight = await render({ gateComplete: true });
    (rowFor(inFlight.fixture, 'task-early').querySelector('[data-todo-toggle]') as HTMLInputElement).click();
    inFlight.fixture.detectChanges();

    // Slice 79: pending controls stay focusable — `aria-disabled` with a guarded click, never
    // `disabled`, so focus is not dropped from a row while another one settles.
    const controls = queryAll(inFlight.fixture, '[data-todo-complete], [data-todo-delete]') as HTMLButtonElement[];
    expect(controls.length).toBeGreaterThan(0);
    expect(controls.every((control) => control.getAttribute('aria-disabled') === 'true' && !control.hasAttribute('disabled'))).toBe(true);
    expect(queryAll(inFlight.fixture, '[data-todo-toggle]').every((control) => control.getAttribute('aria-disabled') === 'true')).toBe(true);
    (rowFor(inFlight.fixture, 'project-kitchen').querySelector('[data-todo-complete]') as HTMLButtonElement).click();
    (rowFor(inFlight.fixture, 'task-undated').querySelector('[data-todo-delete]') as HTMLButtonElement).click();
    expect(inFlight.update).not.toHaveBeenCalled();
    expect(inFlight.archive).not.toHaveBeenCalled();
    inFlight.release();

    // A workstream's completion pending: its own Complete is gone (optimistically completed), and
    // every task row's Delete is aria-disabled with a guarded click.
    const twoUnits = [subprojectItem('project-kitchen'), subprojectItem('project-bathroom'), taskItem('task-early')];
    const unitPending = await render({ gateComplete: true, items: twoUnits });
    (rowFor(unitPending.fixture, 'project-kitchen').querySelector('[data-todo-complete]') as HTMLButtonElement).click();
    unitPending.fixture.detectChanges();
    expect(rowFor(unitPending.fixture, 'project-kitchen').querySelector('[data-todo-complete]')).toBeNull();
    const other = rowFor(unitPending.fixture, 'project-bathroom').querySelector('[data-todo-complete]') as HTMLButtonElement;
    const remove = rowFor(unitPending.fixture, 'task-early').querySelector('[data-todo-delete]') as HTMLButtonElement;
    for (const control of [other, remove]) {
      expect(control.getAttribute('aria-disabled')).toBe('true');
      expect(control.hasAttribute('disabled')).toBe(false);
    }
    other.click();
    remove.click();
    expect(unitPending.update).toHaveBeenCalledTimes(1);
    expect(unitPending.archive).not.toHaveBeenCalled();
    unitPending.release();

    const blocked = await render({ restoreBlocked: true });
    expect(queryAll(blocked.fixture, '[data-todo-complete], [data-todo-delete]').every((c) => c.getAttribute('aria-disabled') === 'true' && !c.hasAttribute('disabled'))).toBe(true);
    expect(queryAll(blocked.fixture, '[data-todo-toggle]').every((control) => control.getAttribute('aria-disabled') === 'true')).toBe(true);
  });

  // Slice 79, §31: an archived root's page writes nothing, so its write controls are absent, not
  // disabled. The domain answers no rows for an archived root; the rows here are supplied to
  // prove the controls would not render if any arrived.
  it('renders no checkbox, Complete or Delete when read-only, and keeps each row’s link', async () => {
    const { fixture } = await render({ readOnly: true });

    expect(queryAll(fixture, '[data-todo-row]').length).toBe(MIXED.length);
    for (const selector of ['[data-todo-toggle]', '[data-todo-complete]', '[data-todo-delete]']) {
      expect(query(fixture, selector), selector).toBeNull();
    }
    expect(queryAll(fixture, '[data-todo-link]').length).toBe(MIXED.length);
  });

  // Slice 79, Q7 (the user's wording): when work is hidden the page says how much; when none is,
  // the ordinary sentence stays because it is true.
  it('says both hint sentences while the list has rows (Slice 82.3 R3.6)', async () => {
    const { fixture } = await render();
    expect(query(fixture, '.todos__hint')?.textContent?.replace(/\s+/g, ' ').trim())
      .toBe('Everything under this project, in due-date order. Open a row to work on it where it lives.');
  });

  it('says how many todos a restore would show, singular and plural, else the ordinary empty sentence', async () => {
    const empty = (fixture: Fixture) => query(fixture, '[data-todos-empty]')?.textContent?.trim();

    const six = await render({ readOnly: true, items: [], hiddenItemCount: 6 });
    expect(empty(six.fixture)).toBe('Restore to view 6 hidden todos.');
    expect(query(six.fixture, '[data-todos-empty]')?.classList).toContain('state-message--empty');

    // Slice 82.3 R3.6 (C82-CL-05): with no rows, the hint does not invite opening one.
    expect(query(six.fixture, '.todos__hint')?.textContent?.trim()).toBe('Everything under this project, in due-date order.');

    const one = await render({ readOnly: true, items: [], hiddenItemCount: 1 });
    expect(empty(one.fixture)).toBe('Restore to view 1 hidden todo.');

    for (const hiddenItemCount of [0, undefined]) {
      const none = await render({ readOnly: true, items: [], ...(hiddenItemCount === undefined ? {} : { hiddenItemCount }) });
      expect(empty(none.fixture)).toBe('There is no work under this project yet — no tasks, and no workstreams.');
    }
  });

  it('serializes Delete with Complete and reports a failed delete without removing the row', async () => {
    const inFlight = await render({ gateArchive: true });
    const remove = rowFor(inFlight.fixture, 'task-early').querySelector<HTMLButtonElement>('[data-todo-delete]')!;
    remove.focus();
    remove.click();
    inFlight.fixture.detectChanges();
    // The target and its live descendants disappear optimistically. Remaining rows are frozen
    // until the reversible archive settles.
    expect(query(inFlight.fixture, '[data-todo-id="task-early"]')).toBeNull();
    const frozen = rowFor(inFlight.fixture, 'task-undated').querySelector('[data-todo-delete]') as HTMLButtonElement;
    expect(frozen.getAttribute('aria-disabled')).toBe('true');
    expect(frozen.hasAttribute('disabled')).toBe(false);
    expect((rowFor(inFlight.fixture, 'task-undated').querySelector('[data-todo-toggle]') as HTMLInputElement).getAttribute('aria-disabled')).toBe('true');
    expect(document.activeElement).toBe(document.body);
    inFlight.releaseArchive();
    await inFlight.fixture.whenStable();
    expect(query(inFlight.fixture, '[data-todo-id="task-early"]')).toBeNull();

    const failed = await render({ archiveRejects: new GatewayError('conflict', 409, 'the task cannot be archived') });
    const failedDelete = rowFor(failed.fixture, 'task-early').querySelector('[data-todo-delete]') as HTMLButtonElement;
    failedDelete.focus();
    failedDelete.click();
    await failed.fixture.whenStable();
    failed.fixture.detectChanges();
    expect(query(failed.fixture, '[data-todo-write-error] [data-failure-sentence]')?.textContent?.trim()).toMatch(/^Couldn’t remove “.+”. Try again.$/);
    expect(query(failed.fixture, '[data-todo-write-error] [data-failure-sentence]')?.getAttribute('role')).toBe('alert');
    expect(query(failed.fixture, '[data-todo-write-error] details')?.textContent).toContain('cannot be archived');
    expect(query(failed.fixture, '[data-todo-id="task-early"]')).not.toBeNull();
    expect(document.activeElement).toBe(rowFor(failed.fixture, 'task-early').querySelector('[data-todo-delete]'));
  });

  it('announces root Delete only after commit, outside the final row, and opens Archive through the shell', async () => {
    const openArchive = vi.fn();
    const { fixture, releaseArchive } = await render({
      items: [taskItem('task-only')], gateArchive: true, onOpenArchive: openArchive,
    });
    (rowFor(fixture, 'task-only').querySelector('[data-todo-delete]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(query(fixture, '[data-todo-id="task-only"]')).toBeNull();
    expect(query(fixture, '[data-toast-open]')).toBeNull();
    releaseArchive();
    await fixture.whenStable();
    fixture.detectChanges();
    const status = query(fixture, '[data-toast-open]')!;
    expect(query(fixture, 'app-toast [role=status]')?.textContent).toContain('Removed');
    expect(status.getAttribute('popover')).toBe('manual');
    expect(status.textContent).toContain('Removed “Task task-only”.');
    expect(status.textContent).toContain('Open archive');
    expect(status.textContent).not.toContain('header');
    expect(status.querySelector('[data-todo-recovery-owner]')).toBeNull();
    expect(query(fixture, '[data-todos-empty]')).not.toBeNull();
    (status.querySelector('[data-toast-open-archive]') as HTMLButtonElement).click();
    expect(openArchive).toHaveBeenCalledOnce();
    expect(query(fixture, '[data-history-undo]')).toBeNull();
  });

  it('withdraws the archive cue after a fresh chronology restores that task', async () => {
    const { fixture, todosGet } = await render({ items: [taskItem('task-only')] });
    (rowFor(fixture, 'task-only').querySelector('[data-todo-delete]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(query(fixture, '[data-toast-open]')).not.toBeNull();

    todosGet.mockResolvedValueOnce({ projectId: ROOT, items: [taskItem('task-only')] });
    await fixture.debugElement.injector.get(TodosPageStore).load(ROOT);
    fixture.detectChanges();
    expect(query(fixture, '[data-toast-open]')).toBeNull();
  });

  it('offers descendant Delete Undo directly, through the receipt owner', async () => {
    const undo = vi.fn(async () => ({ tone: 'status' as const, message: 'Undone: Archived “Task task-nested”.' }));
    const { fixture } = await render({ receiptUndo: {
      offer: () => 'ready', undo, writeSequence: signal(0), generation: signal(0),
    } });
    (rowFor(fixture, 'task-nested').querySelector('[data-todo-delete]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    const status = query(fixture, '[data-toast-open]')!;
    expect(status.textContent).toContain('Removed “Task task-nested”.');
    (status.querySelector('[data-toast-undo]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(undo).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'project-kitchen', feedback: 'own' }));
  });

  it('confirms workstream Complete once with Undo and Open Kitchen, and recovers toast focus', async () => {
    const undo = vi.fn(async () => ({ tone: 'status' as const, message: 'Undone: Completed Kitchen.' }));
    const { fixture } = await render({ receiptUndo: {
      offer: () => 'ready', undo, writeSequence: signal(0), generation: signal(0),
    } });
    const claim = vi.spyOn(TestBed.inject(ToastSlot), 'claim');
    const control = rowFor(fixture, 'project-kitchen').querySelector<HTMLElement>('[data-todo-complete]')!;
    control.focus(); control.click();
    await fixture.whenStable();
    expect(query(fixture, '[data-toast-open]')?.textContent).toContain('Completed Kitchen.');
    const open = query(fixture, '[data-toast-open-owner]') as HTMLAnchorElement;
    expect(open.textContent).toContain('Open Kitchen');
    expect(open.getAttribute('href')).toBe('/projects/project-kitchen');
    expect(claim).toHaveBeenCalledOnce();
    expect(document.activeElement).toBe(query(fixture, '[data-toast-undo]'));
    query(fixture, '[data-toast-undo]')!.click();
    await fixture.whenStable();
    expect(undo).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'project-kitchen', feedback: 'own' }));
    expect(document.activeElement).toBe(query(fixture, '[data-toast-dismiss]'));
    query(fixture, '[data-toast-dismiss]')!.click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(rowFor(fixture, 'task-nested').querySelector('[data-todo-toggle]'));
  });

  it('returns dismissed Complete feedback to the next incomplete workstream control', async () => {
    const { fixture } = await render({ items: [
      subprojectItem('project-kitchen'),
      subprojectItem('project-garden', { name: 'Garden' }),
    ] });
    const complete = rowFor(fixture, 'project-kitchen').querySelector<HTMLElement>('[data-todo-complete]')!;
    complete.focus(); complete.click();
    await fixture.whenStable();
    const dismiss = query(fixture, '[data-toast-dismiss]')!;
    dismiss.focus(); dismiss.click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(rowFor(fixture, 'project-garden').querySelector('[data-todo-complete]'));
  });

  it('keeps focus moved to another row while Delete is pending', async () => {
    const { fixture, releaseArchive } = await render({ gateArchive: true });
    const remove = rowFor(fixture, 'task-early').querySelector<HTMLElement>('[data-todo-delete]')!;
    remove.focus(); remove.click(); fixture.detectChanges();
    const elsewhere = rowFor(fixture, 'task-nested').querySelector<HTMLElement>('[data-todo-link]')!;
    elsewhere.focus();
    releaseArchive();
    await fixture.whenStable();
    expect(query(fixture, '[data-toast-open]')).not.toBeNull();
    expect(document.activeElement).toBe(elsewhere);
  });

  it('does not schedule a focus handoff after destruction during Delete', async () => {
    const { fixture, releaseArchive } = await render({ gateArchive: true });
    const claim = vi.spyOn(TestBed.inject(ToastSlot), 'claim');
    const item = fixture.debugElement.injector.get(TodosPageStore).items().find(candidate => candidate.kind === 'task')!;
    rowFor(fixture, 'task-early').querySelector<HTMLElement>('[data-todo-delete]')!.focus();
    const write = fixture.componentInstance.delete(item);
    fixture.destroy();
    releaseArchive();
    await write;
    expect(claim).not.toHaveBeenCalled();
  });

  it.each([
    new GatewayError('permission_denied', 403, 'tasks.write is required'),
    new GatewayError('unreachable', 0, 'the host is not answering'),
  ])('restores the row and never announces a refused Delete (%s)', async (failure) => {
    const { fixture } = await render({ archiveRejects: failure });
    (rowFor(fixture, 'task-early').querySelector('[data-todo-delete]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(query(fixture, '[data-todo-id="task-early"]')).not.toBeNull();
    expect(query(fixture, '[data-todo-write-error] details')?.textContent).toContain(failure.message);
    expect(query(fixture, '[data-toast-open]')).toBeNull();
  });

  it('clears old feedback on a new Delete and a root navigation, ignoring a late commit', async () => {
    const { fixture, releaseArchive } = await render({ gateArchive: true });
    (rowFor(fixture, 'task-early').querySelector('[data-todo-delete]') as HTMLButtonElement).click();
    releaseArchive();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(query(fixture, '[data-toast-open]')).not.toBeNull();

    (rowFor(fixture, 'task-nested').querySelector('[data-todo-delete]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(query(fixture, '[data-toast-open]')).toBeNull();
    fixture.componentRef.setInput('projectId', 'project-other' as ProjectId);
    fixture.detectChanges();
    releaseArchive();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(query(fixture, '[data-toast-open]')).toBeNull();
  });

  it('does not paint an old Delete after navigating away and back to the same root', async () => {
    const { fixture, releaseArchive } = await render({ gateArchive: true });
    (rowFor(fixture, 'task-early').querySelector('[data-todo-delete]') as HTMLButtonElement).click();
    fixture.componentRef.setInput('projectId', 'project-other' as ProjectId);
    fixture.detectChanges();
    fixture.componentRef.setInput('projectId', ROOT);
    fixture.detectChanges();
    releaseArchive();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(query(fixture, '[data-toast-open]')).toBeNull();
  });

  it('withdraws a prior success when the next Delete is refused', async () => {
    const options: RenderOptions = {};
    const { fixture } = await render(options);
    (rowFor(fixture, 'task-early').querySelector('[data-todo-delete]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(query(fixture, '[data-toast-open]')).not.toBeNull();

    options.archiveRejects = new GatewayError('permission_denied', 403, 'tasks.write is required');
    (rowFor(fixture, 'task-nested').querySelector('[data-todo-delete]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(query(fixture, '[data-toast-open]')).toBeNull();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(query(fixture, '[data-todo-id="task-nested"]')).not.toBeNull();
    expect(query(fixture, '[data-todo-write-error] details')?.textContent).toContain('tasks.write');
    expect(query(fixture, '[data-toast-open]')).toBeNull();
  });

  it('reports a rejected completion, restores the row and does not tell the shell', async () => {
    const { fixture, dataChanged } = await render({ completeRejects: new GatewayError('conflict', 409, 'the task is archived') });

    (rowFor(fixture, 'task-early').querySelector('[data-todo-toggle]') as HTMLInputElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    const message = rowFor(fixture, 'task-early').querySelector<HTMLElement>('[data-todo-row-error] [data-failure-sentence]')!;
    expect(message.textContent?.trim()).toMatch(/^Couldn’t complete “.+”. Try again.$/);
    expect(message.getAttribute('role')).toBe('alert');
    // The toggle is described by the sentence alone; the reason waits behind a closed Details (Slice 78).
    const details = rowFor(fixture, 'task-early').querySelector<HTMLDetailsElement>('[data-todo-row-error] details')!;
    expect(details.open).toBe(false);
    expect(details.textContent).toContain('the task is archived');
    expect(rowFor(fixture, 'task-early').querySelector('[data-todo-toggle]')?.getAttribute('aria-describedby')).toBe(message.id);
    expect(query(fixture, '[data-todo-write-error]')).toBeNull();
    expect(rowFor(fixture, 'task-early').querySelector('[data-todo-status]')?.textContent?.trim()).toBe('To do');
    expect(dataChanged).not.toHaveBeenCalled();
    // Retryable: the control is back rather than stuck pending.
    expect((rowFor(fixture, 'task-early').querySelector('[data-todo-toggle]') as HTMLInputElement).disabled).toBe(false);
  });

  it('says a failed refresh over the list politely, with Try again and Details, never “Couldn’t load” (Slice 78)', async () => {
    const { fixture, todosGet } = await render();
    todosGet.mockRejectedValue(new GatewayError('unreachable', 0, 'the host is not answering'));
    (TestBed.inject(LIVE_UPDATES) as FakeLiveUpdates).emit({ type: 'task.updated', projectId: ROOT, rootProjectId: ROOT, entityId: 'task-early' });
    await fixture.whenStable();
    fixture.detectChanges();

    const status = query(fixture, '[data-todos-status]')!;
    expect(status.getAttribute('role')).toBe('status');
    expect(status.querySelector('[data-todos-refresh-error] [data-failure-sentence]')?.textContent?.trim()).toBe('This list may be out of date.');
    expect(status.querySelector('[data-todos-refresh-error] details')?.textContent).toContain('not answering');
    expect(fixture.nativeElement.textContent).not.toContain('Couldn’t load');
    expect(query(fixture, '[data-todos-list]')).not.toBeNull();

    const reads = todosGet.mock.calls.length;
    status.querySelector<HTMLButtonElement>('[data-recovery="try-again"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(todosGet.mock.calls.length).toBe(reads + 1);
    expect(query(fixture, '[data-todos-refresh-error]')).not.toBeNull();
    expect(query(fixture, '[data-todos-list]')).not.toBeNull();
  });

  it('keeps an unreadable page, an empty one and a full one distinct', async () => {
    const failed = await render({ failWith: new GatewayError('unreachable', 0, 'the host is not answering') });
    expect(query(failed.fixture, '[data-todos-error]')?.textContent).toContain('not answering');
    expect(query(failed.fixture, '[data-todos-error] [data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t reach your workspace, so this list didn’t load.');
    expect(query(failed.fixture, '[data-todos-empty]')).toBeNull();
    expect(query(failed.fixture, '[data-todos-list]')).toBeNull();

    (query(failed.fixture, '[data-todos-error] [data-recovery="try-again"]') as HTMLButtonElement).click();
    await failed.fixture.whenStable();
    expect(failed.todosGet).toHaveBeenCalledTimes(2);

    const empty = await render({ items: [] });
    expect(query(empty.fixture, '[data-todos-empty]')).not.toBeNull();
    expect(query(empty.fixture, '[data-todos-empty]')?.textContent).toContain('no tasks, and no workstreams.');
    expect(query(empty.fixture, '[data-todos-list]')).toBeNull();
    expect(query(empty.fixture, '[data-todos-error]')).toBeNull();
  });

  it('offers no way to create, reorder or configure anything (§34)', async () => {
    const { fixture } = await render();

    for (const selector of [
      '[data-project-quick-add]',
      '[data-layout-edit-toggle]',
      '[cdkDrag]',
      '[data-section-frame]',
      'input:not([data-todo-toggle])',
      'select',
    ]) {
      expect(query(fixture, selector), selector).toBeNull();
    }
  });
});


it('puts the checkbox before the owner title, with a plain origin and exact To do status (slice 77)', async () => {
 const {fixture}=await render({items:[taskItem('task-open')]});
 const row=rowFor(fixture,'task-open');
 const toggle=row.querySelector('[data-todo-toggle]')!, title=row.querySelector('[data-todo-link]')!;
 expect(toggle.compareDocumentPosition(title) & Node.DOCUMENT_POSITION_FOLLOWING).not.toBe(0);
 expect(row.querySelector('[data-todo-status]')?.textContent?.trim()).toBe('To do');
 expect(row.querySelector('[data-todo-origin] a')).toBeNull();
});

it('says a task status by taskStatusLabel, never the stored value (Slice 84 R2.1)', async () => {
  const { fixture } = await render({ items: [taskItem('task-doing', { status: 'in_progress' }), taskItem('task-stuck', { status: 'blocked' })] });
  expect(rowFor(fixture, 'task-doing').querySelector('[data-todo-status]')?.textContent?.trim()).toBe('In progress');
  expect(rowFor(fixture, 'task-stuck').querySelector('[data-todo-status]')?.textContent?.trim()).toBe('Blocked');
});
