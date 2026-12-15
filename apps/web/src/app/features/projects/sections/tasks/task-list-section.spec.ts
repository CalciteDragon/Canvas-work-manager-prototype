import { CdkDrag, CdkDropList } from '@angular/cdk/drag-drop';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { RECEIPT_UNDO } from '../../../../core/history/receipt-undo';
import { ToastSlot } from '../../../../shared/feedback/toast-slot';
import { nameOf, OperationReceiptSchema, ProjectSchema, ProjectSectionSchema, TaskSchema, type ProjectSection, type Task, type TaskAddResult, type TaskId, type TaskWriteResult } from '@cwm/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GatewayError } from '../../../../core/gateway/gateway-error';
import { WORK_MANAGER_GATEWAY } from '../../../../core/gateway/work-manager-gateway';
import { FakeWorkManagerGateway } from '../../../../core/gateway/testing/fake-gateway';
import { TaskListStore } from '../../../tasks/task-list-store';
import { TaskListSection } from './task-list-section';
import { PinnedFailureDirective } from '../../../../shared/feedback/pinned-failure.directive';
import { PIN_CLEARANCE_ATTRIBUTE } from '../../../../shared/feedback/pinned-failure-slot';
import { LiftStack } from '../../../../shared/lifts/lift-stack';
import { ProjectWorkspaceStore } from '../../project-workspace-store';

const AT = '2026-08-27T16:00:00.000Z';
const nativeMethods = [
  [HTMLElement.prototype, 'showPopover'],
  [HTMLElement.prototype, 'hidePopover'],
  [HTMLDialogElement.prototype, 'showModal'],
  [HTMLDialogElement.prototype, 'close'],
] as const;
const nativeDescriptors = nativeMethods.map(([prototype, name]) => Object.getOwnPropertyDescriptor(prototype, name));

beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'showPopover', { configurable: true, value: vi.fn() });
  Object.defineProperty(HTMLElement.prototype, 'hidePopover', { configurable: true, value: vi.fn() });
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: vi.fn() });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: vi.fn() });
});

afterEach(() => {
  TestBed.resetTestingModule();
  nativeMethods.forEach(([prototype, name], index) => {
    const descriptor = nativeDescriptors[index];
    if (descriptor) Object.defineProperty(prototype, name, descriptor);
    else Reflect.deleteProperty(prototype, name);
  });
  vi.unstubAllGlobals();
});

const section = (): ProjectSection =>
  ProjectSectionSchema.parse({
    id: 'section-tasks',
    projectId: 'project-a',
    pageId: 'page-project-a',
    type: 'task-list',
    position: 0,
    columnSpan: 12,
    collapsed: false,
    config: {},
    createdAt: AT,
    updatedAt: AT,
  });

const task = (id: string, projectId = 'project-a', sectionId = 'section-tasks'): Task =>
  TaskSchema.parse({
    id,
    projectId,
    sectionId,
    title: `Task ${id}`,
    status: 'todo',
    priority: 'medium',
    createdAt: AT,
    updatedAt: AT,
  });

const render = async (
  gateway = new FakeWorkManagerGateway({ tasks: [task('task-1'), task('task-2')] }),
  readOnly = false,
  workspace: { project: () => unknown } | null = null,
) => {
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: WORK_MANAGER_GATEWAY, useValue: gateway },
      ...(workspace ? [{ provide: ProjectWorkspaceStore, useValue: workspace }] : [])],
  });
  const onProjectDataChange = vi.fn();
  const fixture = TestBed.createComponent(TaskListSection);
  fixture.componentRef.setInput('section', section());
  fixture.componentRef.setInput('onConfigChange', vi.fn());
  fixture.componentRef.setInput('onProjectDataChange', onProjectDataChange);
  fixture.componentRef.setInput('projectDataRevision', 0);
  fixture.componentRef.setInput('projectHierarchyRevision', 0);
  fixture.componentRef.setInput('readOnly', readOnly);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  // The section provides its own store now — a container owns its rows, so it loads them.
  const store = fixture.debugElement.injector.get(TaskListStore);
  return { fixture, store, gateway, onProjectDataChange };
};

const query = (fixture: Awaited<ReturnType<typeof render>>['fixture'], selector: string) =>
  fixture.nativeElement.querySelector(selector) as HTMLElement | null;

describe('TaskListSection sticky add bar (85.1 R4, C85-W2-004)', () => {
  type Stub = { callback: IntersectionObserverCallback; options?: IntersectionObserverInit; targets: Element[]; disconnect: () => void; disconnected: boolean };
  const observers: Stub[] = [];
  const original = globalThis.IntersectionObserver;
  beforeEach(() => {
    observers.length = 0;
    globalThis.IntersectionObserver = class {
      private readonly stub: Stub;
      constructor(callback: IntersectionObserverCallback, options?: IntersectionObserverInit) {
        this.stub = { callback, options, targets: [], disconnected: false, disconnect: () => { this.stub.disconnected = true; } };
        observers.push(this.stub);
      }
      observe(target: Element) { this.stub.targets.push(target); }
      unobserve() {}
      disconnect() { this.stub.disconnect(); }
      takeRecords() { return []; }
    } as unknown as typeof IntersectionObserver;
  });
  afterEach(() => { globalThis.IntersectionObserver = original; });

  it('marks the bar stuck while the sentinel before it is above the scroller, and clears it when it returns', async () => {
    const { fixture } = await render();
    const bar = query(fixture, '[data-quick-create]')!;
    const sentinel = query(fixture, '[data-quick-create-sentinel]')!;
    expect(sentinel.nextElementSibling).toBe(bar);
    const observer = observers.find((o) => o.targets.includes(sentinel))!;
    expect(observer).toBeDefined();
    // Step 5 real use: a jump from below the scroller to above it (a removal's scroll hold, a fling)
    // crosses no intersection, so the root reaches far below: only "above" is outside it.
    expect(observer.options?.rootMargin).toBe('0px 0px 10000% 0px');
    const entry = (isIntersecting: boolean, top: number) =>
      ({ isIntersecting, target: sentinel, boundingClientRect: { top } as DOMRectReadOnly, rootBounds: { top: 48 } as DOMRectReadOnly }) as unknown as IntersectionObserverEntry;

    expect(bar.hasAttribute('data-stuck')).toBe(false);
    observer.callback([entry(false, 20)], {} as IntersectionObserver);
    expect(bar.hasAttribute('data-stuck')).toBe(true);
    observer.callback([entry(true, 60)], {} as IntersectionObserver);
    expect(bar.hasAttribute('data-stuck')).toBe(false);
    // Below the scroller's bottom is not stuck either.
    observer.callback([entry(false, 900)], {} as IntersectionObserver);
    expect(bar.hasAttribute('data-stuck')).toBe(false);
    fixture.destroy();
    expect(observer.disconnected).toBe(true);
  });

  // Step 5 real use: at 320 the bar rendered after the first render (read-only until the read answered),
  // and the watcher, set up once, never saw it. It follows the bar as it comes and goes.
  it('watches a bar that renders after the first render, and lets go of one that leaves', async () => {
    const { fixture } = await render(undefined, true);
    expect(query(fixture, '[data-quick-create-sentinel]')).toBeNull();
    fixture.componentRef.setInput('readOnly', false);
    fixture.detectChanges();
    await fixture.whenStable();
    const sentinel = query(fixture, '[data-quick-create-sentinel]')!;
    const observer = observers.find((o) => o.targets.includes(sentinel));
    expect(observer).toBeDefined();
    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(observer!.disconnected).toBe(true);
  });
});

describe('TaskListSection (§30, §66)', () => {
  describe('the drawer names the task’s owner (Slice 84 R1.3)', () => {
    const project = (overrides: Record<string, unknown>) => ProjectSchema.parse({
      id: 'project-a', workspaceId: 'workspace-demo', kind: 'root', name: 'Client migration', status: 'active',
      projectLayoutMode: 'flow', createdAt: AT, updatedAt: AT, ...overrides,
    });
    const owner = async (workspace: { project: () => unknown } | null) => {
      const { fixture } = await render(undefined, false, workspace);
      query(fixture, 'button[data-task-title]')!.click();
      await fixture.whenStable();
      const drawer = fixture.debugElement.query(By.css('app-task-detail-drawer'));
      return { owner: drawer.componentInstance.owner(), text: query(fixture, '[data-task-drawer]')!.textContent ?? '' };
    };

    it('is the workspace project, by name and kind', async () => {
      expect((await owner({ project: signal(project({})) })).owner).toEqual({ kind: 'Project', name: 'Client migration' });
    });

    it('is a workstream when the workspace project is nested', async () => {
      const kitchen = project({ kind: 'subproject', parentProjectId: 'project-root', name: 'Kitchen' });
      const drawn = await owner({ project: signal(kitchen) });
      expect(drawn.owner).toEqual({ kind: 'Workstream', name: 'Kitchen' });
      expect(drawn.text).toContain('Kitchen');
      expect(drawn.text).not.toContain('project-a');
    });

    it('is null without a workspace, or when the workspace is another project', async () => {
      expect((await owner(null)).owner).toBeNull();
      TestBed.resetTestingModule();
      expect((await owner({ project: signal(project({ id: 'project-other' })) })).owner).toBeNull();
    });
  });

  it('keeps its pending Undo toast when a live refresh returns the deleted task first', async () => {
    let resolveUndo!: (value: { tone: 'status'; message: string }) => void;
    const undo = vi.fn(() => new Promise<{ tone: 'status'; message: string }>(resolve => { resolveUndo = resolve; }));
    TestBed.configureTestingModule({ providers: [{ provide: RECEIPT_UNDO, useValue: {
      offer: () => 'ready', undo, writeSequence: signal(0), generation: signal(0),
    } }] });
    const { fixture, store, gateway } = await render();
    query(fixture, '[data-task-delete]')!.click();
    await fixture.whenStable();
    const action = query(fixture, '[data-toast-undo]')!;
    action.focus();
    const pending = fixture.componentInstance.undoDelete();
    gateway.tasks.list = async () => [task('task-1'), task('task-2')];
    await store.refresh();
    fixture.detectChanges();
    expect(fixture.componentInstance.toast.pendingUndo()).toBe(true);
    expect(fixture.componentInstance.toast.state()?.message).toBe('Removed “Task task-1”.');
    resolveUndo({ tone: 'status', message: 'Undone: Archived “Task task-1”.' });
    await pending;
    await fixture.whenStable();
    expect(fixture.componentInstance.toast.state()?.message).toBe('Undone: Archived “Task task-1”.');
    expect(document.activeElement).toBe(query(fixture, '[data-toast-dismiss]'));
  });

  it('offers one receipt Undo for a descendant-owned task and lands lost Delete focus on it', async () => {
    const undo = vi.fn(async () => ({ tone: 'status' as const, message: 'Undone: Archived “Task task-1”.' }));
    TestBed.configureTestingModule({ providers: [{ provide: RECEIPT_UNDO, useValue: {
      offer: () => 'ready', undo, writeSequence: signal(0), generation: signal(0),
    } }] });
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1', 'project-child')] });
    const { fixture } = await render(gateway);
    const announcement = query(fixture, '[role=status]');
    expect(announcement?.textContent).toBe('');
    const claim = vi.spyOn(TestBed.inject(ToastSlot), 'claim');
    const remove = query(fixture, '[data-task-delete]')!;
    remove.focus(); remove.click();
    await fixture.whenStable();
    const action = query(fixture, '[data-toast-undo]')!;
    expect(document.activeElement).toBe(action);
    expect(query(fixture, '[data-toast-open]')?.textContent).toContain('Removed “Task task-1”.');
    expect(claim).toHaveBeenCalledOnce();
    expect(query(fixture, '[role=status]')).toBe(announcement);
    action.click();
    await fixture.whenStable();
    expect(undo).toHaveBeenCalledWith(expect.objectContaining({ projectId: 'project-child', feedback: 'own' }));
    expect(document.activeElement).toBe(query(fixture, '[data-toast-dismiss]'));
    query(fixture, '[data-toast-dismiss]')!.click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(query(fixture, '[data-quick-task-title]'));
  });

  it('lands row Delete focus on the toast when a live refresh closes the deleted task’s drawer first', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1')] });
    let release!: () => void;
    const original = gateway.tasks.archive;
    gateway.tasks.archive = (id) => new Promise((resolve) => { release = () => { void original(id).then(resolve); }; });
    const { fixture, store } = await render(gateway);
    query(fixture, 'button[data-task-title]')!.click();
    await fixture.whenStable();
    expect(query(fixture, '[data-task-drawer]')).not.toBeNull();
    const reads: Array<() => void> = [];
    gateway.tasks.list = () => new Promise((resolve) => reads.push(() => resolve([])));
    const remove = query(fixture, '[data-task-delete]') as HTMLButtonElement;
    remove.focus(); remove.click();
    fixture.detectChanges();
    expect(remove.getAttribute('aria-disabled')).toBe('true');
    expect(store.selectedTaskId()).toBe('task-1');
    // Focus can still be lost to the body while Delete waits (here, simulated).
    const stand = document.body.appendChild(document.createElement('input'));
    stand.focus(); stand.remove();
    expect(document.activeElement).toBe(document.body);
    // The live event of the same write asks for a re-read; the store coalesces it until the
    // write settles, so it is answered, and rendered, before Delete's own re-read.
    await store.refresh();
    release();
    await vi.waitFor(() => expect(reads).toHaveLength(2));
    reads[0]!();
    await new Promise((resolve) => setTimeout(resolve));
    fixture.autoDetectChanges();
    await new Promise((resolve) => setTimeout(resolve, 20));
    expect(store.selectedTaskId()).toBeNull();
    await new Promise((resolve) => setTimeout(resolve));
    reads[1]!();
    await fixture.whenStable();
    expect(document.activeElement?.closest('[data-toast]')).not.toBeNull();
  });

  it('keeps focus moved elsewhere while Delete is pending', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1')] });
    let release!: () => void;
    const original = gateway.tasks.archive;
    gateway.tasks.archive = (id) => new Promise((resolve) => { release = () => { void original(id).then(resolve); }; });
    const { fixture } = await render(gateway);
    const remove = query(fixture, '[data-task-delete]')!;
    remove.focus(); remove.click();
    const input = query(fixture, '[data-quick-task-title]')!;
    input.focus();
    release();
    await fixture.whenStable();
    expect(query(fixture, '[data-toast-open]')).not.toBeNull();
    expect(document.activeElement).toBe(input);
  });

  it('does not reclaim feedback after the section was destroyed during Delete', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1')] });
    let release!: () => void;
    const original = gateway.tasks.archive;
    gateway.tasks.archive = (id) => new Promise((resolve) => { release = () => { void original(id).then(resolve); }; });
    const { fixture } = await render(gateway);
    const claim = vi.spyOn(TestBed.inject(ToastSlot), 'claim');
    const write = fixture.componentInstance.archive('task-1' as TaskId);
    fixture.destroy();
    release();
    await write;
    expect(claim).not.toHaveBeenCalled();
  });
  it('opens a modal sheet on narrow screens and closes with title focus at a breakpoint change', async () => {
    // Every listener hears a crossing: the section's own and, since Slice 85.1 C4, its toast's.
    const listeners: ((event: { matches: boolean }) => void)[] = [];
    const changed = (event: { matches: boolean }) => listeners.forEach((listener) => listener(event));
    const removeEventListener = vi.fn();
    vi.stubGlobal('matchMedia', vi.fn(() => ({
      matches: true,
      addEventListener: (_type: string, listener: (event: { matches: boolean }) => void) => { listeners.push(listener); },
      removeEventListener,
    })));
    const { fixture, store } = await render();
    const title = query(fixture, 'button[data-task-title]')!;
    title.click();
    await fixture.whenStable();
    expect(query(fixture, 'dialog.lift--sheet')?.getAttribute('aria-modal')).toBe('true');
    expect(HTMLDialogElement.prototype.showModal).toHaveBeenCalledOnce();
    changed({ matches: false });
    await fixture.whenStable();
    expect(store.selectedTaskId()).toBeNull();
    expect(document.activeElement).toBe(title);
    fixture.destroy();
    for (const listener of listeners) expect(removeEventListener).toHaveBeenCalledWith('change', listener);
  });
  describe('a dirty typed date is flushed by a close that does not blur (Slice 82.1, R1.1)', () => {
    const typeDate = (fixture: Awaited<ReturnType<typeof render>>['fixture'], next: string) => {
      // Slice 85.2 R22: a typed entry in the day-first text field.
      const field = query(fixture, '[data-task-due-date]') as HTMLInputElement;
      field.value = next;
      field.dispatchEvent(new Event('input', { bubbles: true }));
    };

    it('a breakpoint crossing flushes the dirty date once', async () => {
      const listeners: ((event: { matches: boolean }) => void)[] = [];
      const changed = (event: { matches: boolean }) => listeners.forEach((listener) => listener(event));
      vi.stubGlobal('matchMedia', vi.fn(() => ({
        matches: false,
        addEventListener: (_type: string, listener: (event: { matches: boolean }) => void) => { listeners.push(listener); },
        removeEventListener: vi.fn(),
      })));
      const { fixture, store } = await render();
      const write = vi.spyOn(store, 'updateDueDate');
      query(fixture, 'button[data-task-title]')!.click();
      await fixture.whenStable();
      typeDate(fixture, '4 Sep 2026');
      expect(write).not.toHaveBeenCalled();
      changed({ matches: true });
      await fixture.whenStable();
      expect(write.mock.calls).toEqual([['task-1', '2026-09-04']]);
      expect(store.selectedTaskId()).toBeNull();
    });

    it('a lift-stack close (a shortcut-opened lift) flushes the dirty date once', async () => {
      const { fixture, store } = await render();
      const write = vi.spyOn(store, 'updateDueDate');
      query(fixture, 'button[data-task-title]')!.click();
      await fixture.whenStable();
      typeDate(fixture, '5/9/2026');
      TestBed.inject(LiftStack).open(vi.fn());
      await fixture.whenStable();
      expect(write.mock.calls).toEqual([['task-1', '2026-09-05']]);
    });

    // Step 11's review: the description is flushed beside the date.
    it('a lift-stack close flushes a dirty description once', async () => {
      const { fixture, store } = await render();
      const write = vi.spyOn(store, 'updateDescription');
      query(fixture, 'button[data-task-title]')!.click();
      await fixture.whenStable();
      const field = query(fixture, '[data-task-description]') as HTMLTextAreaElement;
      field.value = 'Typed, never blurred';
      field.dispatchEvent(new Event('input', { bubbles: true }));
      TestBed.inject(LiftStack).open(vi.fn());
      await fixture.whenStable();
      expect(write.mock.calls).toEqual([['task-1', 'Typed, never blurred']]);
    });
  });

  it('focuses the drawer heading after a title selection and has no drawer column', async () => {
    const { fixture } = await render();
    query(fixture, 'button[data-task-title]')!.click();
    await fixture.whenStable();
    expect(document.activeElement).toBe(query(fixture, '[data-task-drawer] h2'));
    expect(query(fixture, '.task-workspace--drawer-open')).toBeNull();
    expect(query(fixture, '[data-task-drawer]')?.getAttribute('popover')).toBe('manual');
    expect(HTMLElement.prototype.showPopover).toHaveBeenCalledOnce();
  });

  it('clears selection on a lift-stack close and reopens the same row', async () => {
    const { fixture, store } = await render();
    const title = query(fixture, 'button[data-task-title]')!;
    title.click();
    await fixture.whenStable();
    TestBed.inject(LiftStack).open(vi.fn());
    await fixture.whenStable();
    expect(store.selectedTaskId()).toBeNull();
    title.click();
    await fixture.whenStable();
    expect(query(fixture, '[data-task-drawer]')).not.toBeNull();
    expect(document.activeElement).toBe(query(fixture, '[data-task-drawer] h2'));
  });

  it('hands focus to quick-create when the selected task vanishes during refresh', async () => {
    const { fixture, store, gateway } = await render();
    query(fixture, 'button[data-task-title]')!.click();
    await fixture.whenStable();
    query(fixture, '[data-task-drawer-title]')!.focus();
    gateway.tasks.list = async () => [];
    await store.refresh();
    await fixture.whenStable();
    expect(store.selectedTaskId()).toBeNull();
    expect(document.activeElement).toBe(query(fixture, '[data-quick-task-title]'));
  });

  it('leaves focus on the next lift after its stack closes the drawer', async () => {
    const { fixture, store } = await render();
    query(fixture, 'button[data-task-title]')!.click();
    await fixture.whenStable();
    const nextItem = document.createElement('button');
    fixture.nativeElement.append(nextItem);
    TestBed.inject(LiftStack).open(vi.fn());
    nextItem.focus();
    await fixture.whenStable();
    expect(store.selectedTaskId()).toBeNull();
    expect(document.activeElement).toBe(nextItem);
  });
  it('reopens through the row, resets its checkbox and tells the page only after success', async () => {
    const completed = { ...task('task-1'), status: 'done' as const, completedAt: AT };
    const gateway = new FakeWorkManagerGateway({ tasks: [completed] });
    gateway.tasks.update = vi.fn(async () => ({ task: task('task-1'), operation: null }));
    const { fixture, onProjectDataChange } = await render(gateway);
    const box = query(fixture, '[data-task-complete]') as HTMLInputElement;
    box.checked = false;
    box.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(gateway.tasks.update).toHaveBeenCalledWith('task-1', { status: 'todo' });
    expect(box.checked).toBe(false);
    expect(onProjectDataChange).toHaveBeenCalledOnce();
  });

  it('does not notify the page for a refused reopen or a completion answered in another section', async () => {
    const { fixture, store, onProjectDataChange } = await render();
    vi.spyOn(store, 'reopen').mockResolvedValue(false);
    await fixture.componentInstance.reopen('task-1' as TaskId);
    expect(onProjectDataChange).not.toHaveBeenCalled();
    let release!: (applied: boolean) => void;
    vi.spyOn(store, 'complete').mockImplementation(() => new Promise((resolve) => { release = resolve; }));
    const completion = fixture.componentInstance.complete('task-1' as TaskId);
    fixture.componentRef.setInput('section', { ...section(), id: 'section-other' });
    fixture.detectChanges();
    release(true);
    await completion;
    expect(onProjectDataChange).not.toHaveBeenCalled();
  });

  it('does not notify the page for a reopen answered after the section changes', async () => {
    const { fixture, store, onProjectDataChange } = await render();
    let release!: (applied: boolean) => void;
    vi.spyOn(store, 'reopen').mockImplementation(() => new Promise((resolve) => { release = resolve; }));
    const reopening = fixture.componentInstance.reopen('task-1' as TaskId);
    fixture.componentRef.setInput('section', { ...section(), id: 'section-other' });
    fixture.detectChanges();
    release(true);
    await reopening;
    expect(onProjectDataChange).not.toHaveBeenCalled();
  });

  it('selects by title, edits through the drawer and returns Close focus to the title', async () => {
    const { fixture, gateway } = await render();
    const title = query(fixture, 'button[data-task-title]') as HTMLButtonElement;
    title.click();
    await fixture.whenStable();
    fixture.detectChanges();
    const editor = query(fixture, '[data-task-drawer-title]') as HTMLInputElement;
    editor.value = 'Renamed task';
    editor.dispatchEvent(new Event('input'));
    editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();
    expect(gateway.argumentTo('tasks.update')).toEqual({ id: 'task-1', input: { title: 'Renamed task' } });
    const close = query(fixture, '[data-close-drawer]') as HTMLButtonElement;
    close.focus();
    close.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(query(fixture, '[data-task-drawer]')).toBeNull();
    expect(document.activeElement).toBe(title);
  });

  it('returns drawer Close focus to quick-create when the selected row has gone', async () => {
    const { fixture, store } = await render();
    store.selectTask('task-1' as TaskId);
    fixture.detectChanges();
    const close = query(fixture, '[data-close-drawer]') as HTMLButtonElement;
    close.focus();
    fixture.componentInstance.closeDrawer();
    vi.spyOn(store, 'tasks').mockReturnValue([]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.activeElement).toBe(query(fixture, '[data-quick-task-title]'));
  });

  it('keeps a refused title draft and explicit Enter retries it without a duplicate blur write', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1')] });
    let reject!: (error: unknown) => void;
    gateway.tasks.update = vi.fn(() => new Promise<TaskWriteResult>((_, refuse) => { reject = refuse; }));
    const { fixture } = await render(gateway);
    query(fixture, 'button[data-task-title]')!.click();
    fixture.detectChanges();
    const editor = query(fixture, '[data-task-drawer-title]') as HTMLInputElement;
    editor.value = 'Retain this draft';
    editor.dispatchEvent(new Event('input'));
    editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await Promise.resolve();
    fixture.detectChanges();
    // Optimistic (Slice 75): the drawer and the row agree on the new title while it saves.
    expect(query(fixture, '[data-task-drawer] h2')?.textContent).toBe('Retain this draft');
    reject(new GatewayError('conflict', 409, 'Title refused'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(editor.value).toBe('Retain this draft');
    expect(query(fixture, '[data-task-drawer] h2')?.textContent).toBe('Task task-1');
    expect(query(fixture, '[data-field-status="title"]')?.textContent?.trim()).toBe('Not saved. Try again.');
    expect(query(fixture, '[data-field-details="title"]')?.textContent).toContain('Title refused');
    expect(query(fixture, '[data-tasks-error]')).toBeNull();
    editor.dispatchEvent(new FocusEvent('blur'));
    expect(gateway.tasks.update).toHaveBeenCalledOnce();
    gateway.tasks.update = vi.fn(async () => ({ task: { ...task('task-1'), title: 'Retain this draft' }, operation: null }));
    editor.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(gateway.tasks.update).toHaveBeenCalledOnce();
    expect(query(fixture, '[data-task-drawer] h2')?.textContent).toBe('Retain this draft');
  });

  it('asks the gateway for only its own container’s tasks', async () => {
    const { gateway } = await render();

    expect(gateway.argumentTo('tasks.list')).toEqual({ sectionId: section().id, includeArchived: false });
  });

  it('renders Slice 7’s task rows rather than a second implementation of them', async () => {
    const { fixture } = await render();

    expect(fixture.nativeElement.querySelectorAll('[data-task-row]')).toHaveLength(2);
    expect(query(fixture, '[data-task-complete]')).not.toBeNull();
  });

  it('renders source rows read-only with no form, drawer, or task drop list', async () => {
    const { fixture, gateway } = await render(undefined, true);

    expect(fixture.nativeElement.querySelectorAll('[data-task-row]')).toHaveLength(2);
    expect(query(fixture, '[data-quick-create]')).toBeNull();
    expect(query(fixture, '[data-task-complete]')).toBeNull();
    expect(query(fixture, '[data-task-details]')).toBeNull();
    expect(query(fixture, '[data-task-delete]')).toBeNull();
    expect(query(fixture, '[data-task-title-editor]')).toBeNull();
    expect(query(fixture, '#task-list-section-tasks')).toBeNull();

    await fixture.componentInstance.complete('task-1' as TaskId);
    await fixture.componentInstance.archive('task-1' as TaskId);
    expect(gateway.calls.filter(({ method }) => method === 'tasks.complete' || method === 'tasks.archive')).toHaveLength(0);
  });

  it('quick-creates into the section’s project through the injected store', async () => {
    const { fixture, gateway } = await render();

    const input = query(fixture, '[data-quick-task-title]') as HTMLInputElement;
    input.value = 'Draft the release note';
    query(fixture, '[data-quick-create]')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    // The container is named: this list owns the row, and leaving it to the domain would
    // resolve to the project's *first* task list, which need not be this one.
    expect(gateway.argumentTo('tasks.create')).toEqual({
      projectId: 'project-a',
      sectionId: section().id,
      title: 'Draft the release note',
    });
  });

  it('completes a task through the store, not through a gateway of its own', async () => {
    const { fixture, gateway } = await render();

    query(fixture, '[data-task-complete]')!.dispatchEvent(new Event('change'));
    await fixture.whenStable();

    expect(gateway.argumentTo('tasks.complete')).toBe('task-1');
  });

  it('says so when its container holds no tasks yet', async () => {
    const { fixture } = await render(new FakeWorkManagerGateway({ tasks: [] }));

    expect(query(fixture, '[data-tasks-empty]')).not.toBeNull();
  });

  it('archives a task through the store, so row, section and store are one path', async () => {
    const { fixture, store, gateway } = await render();
    const archive = vi.spyOn(store, 'archive');

    const firstDelete = query(fixture, '[data-task-delete]') as HTMLButtonElement;
    firstDelete.focus();
    firstDelete.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(archive).toHaveBeenCalledWith('task-1');
    expect(gateway.argumentTo('tasks.archive')).toBe('task-1');
    expect(document.activeElement).toBe(query(fixture, '[data-toast-open-archive]'));
  });

  it('announces a committed Delete outside the rows, including the final completed row', async () => {
    const completed = { ...task('task-1'), status: 'done' as const, completedAt: AT };
    const gateway = new FakeWorkManagerGateway({ tasks: [completed] });
    let release!: () => void;
    const original = gateway.tasks.archive;
    gateway.tasks.archive = (id) => new Promise((resolve, reject) => {
      release = () => {
        gateway.tasks.list = async () => [];
        original(id).then(resolve, reject);
      };
    });
    const { fixture } = await render(gateway);

    query(fixture, '[data-task-delete]')!.click();
    fixture.detectChanges();
    expect(query(fixture, '[data-toast-open]')).toBeNull();
    release();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(query(fixture, '[data-task-row]')).toBeNull();
    const cue = query(fixture, '[data-toast-open]');
    expect(query(fixture, '[role=status]')?.textContent).toContain('Removed');
    expect(cue?.textContent).toContain('Task task-1');
    expect(cue?.textContent).toContain('Removed');
    expect(cue?.textContent).toContain('Open archive');
    expect(cue?.textContent).not.toContain('header');
  });

  it('clears committed feedback on another Delete attempt and never announces refusal', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1'), task('task-2')] });
    const { fixture } = await render(gateway);
    query(fixture, '[data-task-delete]')!.click();
    await fixture.whenStable();
    expect(query(fixture, '[data-toast-open]')).not.toBeNull();

    gateway.tasks.archive = async () => { throw new GatewayError('permission_denied', 403, 'No task grant'); };
    query(fixture, '[data-task-delete]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(query(fixture, '[data-toast-open]')).toBeNull();
    expect(query(fixture, '[data-task-error]')?.textContent).toContain('No task grant');
  });

  it('keeps a committed cue when the follow-up read fails', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1')] });
    const { fixture } = await render(gateway);
    gateway.tasks.list = async () => { throw new GatewayError('unreachable', 0, 'Read failed'); };

    query(fixture, '[data-task-delete]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(query(fixture, '[data-toast-open]')?.textContent).toContain('Removed');
    // Quiet reconciliation leaves the old row until a later live read; the archive verdict
    // still comes from the committed write, and must not be recast as a failed Delete.
    expect(query(fixture, '[data-tasks-error]')).toBeNull();
  });

  it('withdraws the archive cue when a fresh list contains the restored task', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1')] });
    const { fixture, store } = await render(gateway);
    gateway.tasks.list = async () => [];
    query(fixture, '[data-task-delete]')!.click();
    await fixture.whenStable();
    expect(query(fixture, '[data-toast-open]')).not.toBeNull();

    gateway.tasks.list = async () => [task('task-1')];
    await store.refresh();
    fixture.detectChanges();
    expect(query(fixture, '[data-toast-open]')).toBeNull();
  });

  it('does not announce a transport refusal or a late commit from another section', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1')] });
    const { fixture } = await render(gateway);
    gateway.tasks.archive = async () => { throw new GatewayError('unreachable', 0, 'Offline'); };
    query(fixture, '[data-task-delete]')!.click();
    await fixture.whenStable();
    expect(query(fixture, '[data-toast-open]')).toBeNull();

    let release!: () => void;
    gateway.tasks.archive = () => new Promise((resolve) => {
      release = () => resolve({ task: task('task-1'), operation: null });
    });
    query(fixture, '[data-task-delete]')!.click();
    fixture.componentRef.setInput('section', { ...section(), id: 'section-other' });
    fixture.detectChanges();
    release();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(query(fixture, '[data-toast-open]')).toBeNull();
  });

  it('tells the page a successful archive happened, so projections can refresh', async () => {
    const { fixture, onProjectDataChange } = await render();

    query(fixture, '[data-task-delete]')!.click();
    await fixture.whenStable();

    expect(onProjectDataChange).toHaveBeenCalled();
  });

  it('leaves the page alone when the archive fails, because nothing moved', async () => {
    const { fixture, onProjectDataChange } = await render(
      new FakeWorkManagerGateway({
        tasks: [task('task-1')],
        failOn: { 'tasks.archive': new GatewayError('unreachable', 0, 'offline') },
      }),
    );

    query(fixture, '[data-task-delete]')!.click();
    await fixture.whenStable();

    expect(onProjectDataChange).not.toHaveBeenCalled();
    expect(query(fixture, '[data-task-error]')?.textContent).toContain('offline');
  });

  it('marks the row’s archive control unavailable while the store reports the write in flight', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1')] });
    let settle = (): void => undefined;
    gateway.tasks.archive = () => new Promise((resolve) => (settle = () => resolve({ task: task('task-1'), operation: null })));
    const { fixture, store } = await render(gateway);

    query(fixture, '[data-task-delete]')!.click();
    fixture.detectChanges();

    // The row cannot paint the outcome itself, so the only honest feedback it can give while
    // the write is out is to refuse a second one.
    expect(store.archivingIds().has('task-1' as TaskId)).toBe(true);
    expect(query(fixture, '[data-task-delete]')?.getAttribute('aria-disabled')).toBe('true');

    settle();
    await fixture.whenStable();
  });

  it('renders only what its own container owns, so two lists differ', async () => {
    const { fixture } = await render(
      new FakeWorkManagerGateway({ tasks: [task('task-1'), task('task-elsewhere', 'project-a', 'section-other')] }),
    );

    expect(fixture.nativeElement.textContent).toContain('Task task-1');
    expect(fixture.nativeElement.textContent).not.toContain('Task task-elsewhere');
  });
});

describe('TaskListSection — the per-row Archive control (§34)', () => {
  it('carries a row’s archive intent through to the store', async () => {
    // The row, the wrapper and the store are three separate pieces; this is the only place
    // that proves they are actually wired to each other.
    const { fixture, store } = await render();
    const archive = vi.spyOn(store, 'archive');

    query(fixture, '[data-task-delete]')!.click();
    await fixture.whenStable();

    expect(archive).toHaveBeenCalledWith('task-1');
  });

  it('tells the page after a successful archive', async () => {
    // The row moves out of this live list; the shell callback lets the owner refresh its
    // projections without coupling this section to the root Archive store.
    const { fixture, onProjectDataChange } = await render();

    query(fixture, '[data-task-delete]')!.click();
    await fixture.whenStable();

    expect(onProjectDataChange).toHaveBeenCalled();
  });

  it('says nothing to the page when the archive fails, and keeps the row', async () => {
    const { fixture, onProjectDataChange } = await render(
      new FakeWorkManagerGateway({
        tasks: [task('task-1')],
        failOn: { 'tasks.archive': new GatewayError('rule_violation', 409, 'nope') },
      }),
    );

    query(fixture, '[data-task-delete]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(onProjectDataChange).not.toHaveBeenCalled();
    expect(fixture.nativeElement.querySelectorAll('[data-task-row]')).toHaveLength(1);
    expect(query(fixture, '[data-task-error]')?.textContent).toContain('Couldn’t remove');
    expect(query(fixture, '[data-tasks-error]')).toBeNull();
  });

  it('marks only the row whose Delete archive is in flight', async () => {
    // Driven through a real pending write rather than a stubbed signal: the disabled state
    // has to survive the store's own change propagation, which is the part that can break.
    let release!: () => void;
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1'), task('task-2')] });
    const archive = vi
      .spyOn(gateway.tasks, 'archive')
      .mockReturnValue(new Promise((resolve) => (release = () => resolve({ task: task('task-1'), operation: null }))));
    const { fixture } = await render(gateway);

    query(fixture, '[data-task-delete]')!.click();
    fixture.detectChanges();

    const controls = [...fixture.nativeElement.querySelectorAll('[data-task-delete]')] as HTMLButtonElement[];
    expect(controls.map((control) => control.getAttribute('aria-disabled'))).toEqual(['true', null]);
    expect(controls[0]!.getAttribute('aria-label')).toBe('Remove task ' + task('task-1').title);

    release();
    await fixture.whenStable();
    archive.mockRestore();
  });
});

describe('TaskListSection quick-add feedback (Slice 75, §34, §63)', () => {
  const submit = (fixture: Awaited<ReturnType<typeof render>>['fixture'], title: string): HTMLInputElement => {
    const input = query(fixture, '[data-quick-task-title]') as HTMLInputElement;
    input.focus();
    input.value = title;
    query(fixture, '[data-quick-create]')!.dispatchEvent(new Event('submit'));
    fixture.detectChanges();
    return input;
  };
  const held = (gateway: FakeWorkManagerGateway) => {
    let answer!: (value: TaskAddResult) => void;
    let refuse!: (error: unknown) => void;
    const create = vi.fn(() => new Promise<TaskAddResult>((yes, no) => {
      answer = yes;
      refuse = no;
    }));
    gateway.tasks.create = create as unknown as typeof gateway.tasks.create;
    return { create, answer: (value: TaskAddResult) => answer(value), refuse: (error: unknown) => refuse(error) };
  };
  const added = (id: string, title: string): TaskAddResult => ({
    task: { ...task(id), title },
    operation: OperationReceiptSchema.parse({
      historyId: 'history-a', actionId: `action-${id}`, revision: 1, operation: 'task.add', label: 'Added',
      createdAt: AT, expiresAt: '2026-08-28T16:00:00.000Z',
    }),
  });

  it('paints a pending row at once, clears and keeps focus in the field, and marks Add task busy', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1')] });
    const pending = held(gateway);
    const { fixture } = await render(gateway);

    const input = submit(fixture, 'Order tiles');
    expect(query(fixture, '[data-task-pending]')?.textContent).toContain('Order tiles');
    expect(input.value).toBe('');
    expect(document.activeElement).toBe(input);
    const button = query(fixture, '[data-quick-create] button[type="submit"]')!;
    expect(button.textContent?.trim()).toBe('Adding…');
    expect(button.getAttribute('aria-disabled')).toBe('true');

    pending.answer(added('task-new', 'Order tiles'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(query(fixture, '[data-task-pending]')).toBeNull();
    expect(query(fixture, '[data-task-id="task-new"]')).not.toBeNull();
    expect(query(fixture, '[data-quick-create-status]')?.textContent?.trim()).toBe('Added “Order tiles”.');
    expect(button.textContent?.trim()).toBe('Add task');
    expect(button.hasAttribute('aria-disabled')).toBe(false);
  });

  it('keeps a second draft in the field while the first add is pending', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1')] });
    const pending = held(gateway);
    const { fixture } = await render(gateway);

    submit(fixture, 'Order tiles');
    const input = submit(fixture, 'Second');
    expect(input.value).toBe('Second');
    expect(pending.create).toHaveBeenCalledTimes(1);
    pending.answer(added('task-new', 'Order tiles'));
    await fixture.whenStable();
  });

  it('replaces the empty state with the pending row, outside the drag list', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [] });
    const pending = held(gateway);
    const { fixture } = await render(gateway);
    expect(query(fixture, '[data-tasks-empty]')).not.toBeNull();

    submit(fixture, 'Order tiles');
    expect(query(fixture, '[data-tasks-empty]')).toBeNull();
    const row = query(fixture, '[data-task-pending]')!;
    expect(row.closest('[cdkdrag], .cdk-drag')).toBeNull();
    pending.answer(added('task-new', 'Order tiles'));
    await fixture.whenStable();
  });

  it('returns a failed title to an empty field and names it beside the form', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1')] });
    const pending = held(gateway);
    const { fixture } = await render(gateway);

    const input = submit(fixture, 'Order tiles');
    pending.refuse(new GatewayError('unreachable', 0, 'offline'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(input.value).toBe('Order tiles');
    const message = query(fixture, '[data-quick-create-error] [data-failure-sentence]')!;
    expect(message.textContent?.trim()).toBe('Couldn’t add “Order tiles”. Try again.');
    expect(message.getAttribute('role')).toBe('alert');
    expect(input.getAttribute('aria-describedby')).toBe(message.id);
    // The reason is a closed Details beside the described sentence (Slice 78).
    expect(query(fixture, '[data-quick-create-error] details')?.textContent).toContain('offline');
    expect(message.textContent).not.toContain('offline');
    expect(query(fixture, '[data-tasks-error]')).toBeNull();
  });

  it('never overwrites a draft typed while the failed add was pending', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1')] });
    const pending = held(gateway);
    const { fixture } = await render(gateway);

    const input = submit(fixture, 'Order tiles');
    input.value = 'Something newer';
    pending.refuse(new GatewayError('unreachable', 0, 'offline'));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(input.value).toBe('Something newer');
    expect(query(fixture, '[data-quick-create-error]')?.textContent).toContain('Order tiles');
  });

  it('refuses an empty title on the field, sends nothing, and clears the message on typing', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1')] });
    const pending = held(gateway);
    const { fixture } = await render(gateway);

    const input = submit(fixture, '   ');
    fixture.detectChanges();
    expect(pending.create).not.toHaveBeenCalled();
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(query(fixture, '[data-quick-create-error] [data-failure-sentence]')?.textContent?.trim()).toBe('Enter a task title.');
    expect(query(fixture, '[data-quick-create-error] details')).toBeNull();
    expect(document.activeElement).toBe(input);

    input.value = 'O';
    input.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(query(fixture, '[data-quick-create-error]')).toBeNull();
    expect(input.hasAttribute('aria-invalid')).toBe(false);
  });

  it('shows a failed read in the banner with Try again, never the empty sentence, and keeps quick-add enabled (Slice 78)', async () => {
    const options: ConstructorParameters<typeof FakeWorkManagerGateway>[0] = {
      tasks: [],
      failOn: { 'tasks.list': new GatewayError('unreachable', 0, 'host down') },
    };
    const gateway = new FakeWorkManagerGateway(options);
    const { fixture } = await render(gateway);

    expect(query(fixture, '[data-tasks-error] [data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t reach your workspace, so this task list didn’t load.');
    expect(query(fixture, '[data-tasks-error] details')?.textContent).toContain('host down');
    expect(query(fixture, '[data-tasks-empty]')).toBeNull();
    expect(query(fixture, '[data-quick-task-title]')?.hasAttribute('disabled')).toBe(false);
    expect(query(fixture, '[data-quick-create] button[type="submit"]')?.getAttribute('aria-disabled')).toBeNull();

    options.failOn = {};
    query(fixture, '[data-tasks-error] [data-recovery="try-again"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(query(fixture, '[data-tasks-error]')).toBeNull();
    expect(query(fixture, '[data-tasks-empty]')).not.toBeNull();
  });

  it('shows a drag-receive failure in the banner with no Try again, beside an intact list (§34)', async () => {
    const { fixture, store } = await render(new FakeWorkManagerGateway({
      tasks: [task('task-1'), task('task-2')],
      failOn: { 'tasks.update': new GatewayError('internal_error', 500, 'move refused') },
    }));

    await store.receive('task-elsewhere' as TaskId, section().id);
    fixture.detectChanges();

    expect(query(fixture, '[data-tasks-receive-error] [data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t move the task into this list. Try again.');
    expect(query(fixture, '[data-tasks-receive-error] [data-failure-sentence]')?.getAttribute('role')).toBe('alert');
    expect(query(fixture, '[data-tasks-receive-error] details')?.textContent).toContain('move refused');
    expect(query(fixture, '[data-tasks-receive-error] [data-recovery]')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('[data-task-row]')).toHaveLength(2);
  });

  it('pins a drag-receive failure by its banner sentence, never the read banner (Slice 78, §24)', async () => {
    const { fixture, store } = await render(new FakeWorkManagerGateway({
      tasks: [task('task-1')],
      failOn: { 'tasks.update': new GatewayError('internal_error', 500, 'move refused') },
    }));
    const pinned = fixture.debugElement.queryAll(By.directive(PinnedFailureDirective))
      .find((candidate) => candidate.nativeElement.matches('.task-list-section'))!;
    const pin = pinned.injector.get(PinnedFailureDirective);
    expect(pin.appPinnedFailure()).toBeNull();

    await store.receive('task-elsewhere' as TaskId, section().id);
    fixture.detectChanges();
    const sentence = query(fixture, '[data-tasks-receive-error] [data-failure-sentence]')!;
    expect(pin.appPinnedFailure()).toBe(store.receiveError());
    expect(pin.pinnedFailureSubject()).toBe(nameOf(section()));
    expect(pin.pinnedFailureSentence()).toBe(sentence.id);
    expect(sentence.id).not.toBe('');
  });

  it('registers no pin for a failed read, and marks the sticky quick-add as the top edge’s clearance', async () => {
    const { fixture } = await render(new FakeWorkManagerGateway({ failOn: { 'tasks.list': new GatewayError('internal_error', 500, 'read refused') } }));
    expect(query(fixture, '[data-tasks-error]')).not.toBeNull();
    for (const pinned of fixture.debugElement.queryAll(By.directive(PinnedFailureDirective))) {
      expect(pinned.injector.get(PinnedFailureDirective).appPinnedFailure()).toBeNull();
    }
    expect(query(fixture, '[data-quick-create]')!.hasAttribute(PIN_CLEARANCE_ATTRIBUTE)).toBe(true);
  });

  it('shows a failed completion on its row, not as a section banner', async () => {
    const { fixture } = await render(new FakeWorkManagerGateway({
      tasks: [task('task-1'), task('task-2')],
      failOn: { 'tasks.complete': new GatewayError('unreachable', 0, 'offline') },
    }));
    const rows = fixture.nativeElement.querySelectorAll('[data-task-row]') as NodeListOf<HTMLElement>;
    (rows[1]!.querySelector('[data-task-complete]') as HTMLInputElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    const refreshed = fixture.nativeElement.querySelectorAll('[data-task-row]') as NodeListOf<HTMLElement>;
    expect(refreshed[0]!.querySelector('[data-task-error]')).toBeNull();
    expect(refreshed[1]!.querySelector('[data-task-error]')?.textContent).toContain('Couldn’t complete “Task task-2”');
    expect(query(fixture, '[data-tasks-error]')).toBeNull();
  });

  it('brings a new row into view without moving focus out of the field', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1')] });
    const pending = held(gateway);
    const scrolled: Element[] = [];
    const scroll = vi.fn(function (this: Element) { scrolled.push(this); });
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value: scroll });
    const { fixture } = await render(gateway);

    const input = submit(fixture, 'Order tiles');
    pending.answer(added('task-new', 'Order tiles'));
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(scrolled.some((element) => element.getAttribute('data-task-id') === 'task-new')).toBe(true);
    expect(scroll).toHaveBeenCalledWith({ block: 'nearest' });
    expect(document.activeElement).toBe(input);
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  it('renders no pending row or row error in a read-only list', async () => {
    const { fixture, store } = await render(new FakeWorkManagerGateway({ tasks: [task('task-1')] }), true);
    expect(query(fixture, '[data-quick-create]')).toBeNull();
    expect(store.pendingCreate()).toBeNull();
    expect(query(fixture, '[data-task-error]')).toBeNull();
  });
});


it('keeps order fixed during drag and explains cross-list movement (slice 77, §34)', async () => {
 const {fixture}=await render();
 const list=fixture.debugElement.query(By.directive(CdkDropList)).injector.get(CdkDropList);
 expect(list.sortingDisabled).toBe(true);
 const drag=fixture.debugElement.query(By.directive(CdkDrag)).injector.get(CdkDrag);
 drag.started.emit({source:drag,event:new MouseEvent('mousedown')}); fixture.detectChanges();
 expect(query(fixture,'[data-task-drag-hint]')?.textContent).toContain("Order within a list can't be changed yet.");
 drag.ended.emit({source:drag,distance:{x:0,y:0},dropPoint:{x:0,y:0},event:new MouseEvent('mouseup')}); fixture.detectChanges();
 expect(query(fixture,'[data-task-drag-hint]')).toBeNull();
});
it('links a shortcut task to its source and distinguishes the empty source (slice 77)', async () => {
 const {fixture}=await render(undefined,true);
 fixture.componentRef.setInput('sourceLink',{route:['/projects','project-a'],fragment:'section-section-tasks'}); await fixture.whenStable();
 expect(query(fixture,'a[data-task-title]')?.getAttribute('href')).toBe('/projects/project-a?task=task-1#section-section-tasks');
 TestBed.resetTestingModule();
 const empty=await render(new FakeWorkManagerGateway(),true);
 empty.fixture.componentRef.setInput('sourceLink',{route:['/projects','project-a'],fragment:'section-section-tasks'}); empty.fixture.detectChanges();
 expect(query(empty.fixture,'[data-tasks-empty]')?.textContent).toBe('The source has no tasks yet.');
});

describe('TaskListSection on an archived page (Slice 79, Q5 (a), §31)', () => {
  it('renders static rows: title and status, with no Complete, Delete, drag, drop list or drawer', async () => {
    const done = TaskSchema.parse({ ...task('task-2'), status: 'done', completedAt: AT });
    const { fixture, store } = await render(new FakeWorkManagerGateway({ tasks: [task('task-1'), done] }), true);

    const rows = [...fixture.nativeElement.querySelectorAll('[data-task-row]')] as HTMLElement[];
    expect(rows).toHaveLength(2);
    for (const row of rows) {
      const title = row.querySelector('[data-task-title]')!;
      expect(title.tagName).toBe('SPAN');
      expect(row.classList).toContain('object-row--static');
    }
    expect(rows[1]!.textContent).toContain('Done');
    expect(rows[1]!.querySelector('time')?.getAttribute('datetime')).toBe(AT);
    for (const hook of ['[data-task-complete]', '[data-task-delete]', '[data-quick-create]', 'a[data-task-title]']) {
      expect(query(fixture, hook), hook).toBeNull();
    }
    expect(fixture.debugElement.query(By.directive(CdkDrag))).toBeNull();
    expect(fixture.debugElement.query(By.directive(CdkDropList))).toBeNull();

    // Neither the title nor the row background opens the drawer.
    rows[0]!.querySelector<HTMLElement>('[data-task-title]')!.click();
    rows[0]!.click();
    fixture.detectChanges();
    expect(store.selectedTaskId()).toBeNull();
    expect(query(fixture, 'app-task-detail-drawer')).toBeNull();
  });

  it('says "No tasks." when the archived list is empty', async () => {
    const { fixture } = await render(new FakeWorkManagerGateway(), true);
    expect(query(fixture, '[data-tasks-empty]')?.textContent?.trim()).toBe('No tasks.');
  });
});

describe('TaskListSection header count and drag hint (Slice 79, L4-023)', () => {
  const counted = async (gateway: FakeWorkManagerGateway, readOnly = false) => {
    const reported: (string | null)[] = [];
    TestBed.configureTestingModule({
      providers: [provideRouter([]), { provide: WORK_MANAGER_GATEWAY, useValue: gateway }],
    });
    const fixture = TestBed.createComponent(TaskListSection);
    fixture.componentRef.setInput('section', section());
    fixture.componentRef.setInput('onConfigChange', vi.fn());
    fixture.componentRef.setInput('onProjectDataChange', vi.fn());
    fixture.componentRef.setInput('projectDataRevision', 0);
    fixture.componentRef.setInput('projectHierarchyRevision', 0);
    fixture.componentRef.setInput('readOnly', readOnly);
    fixture.componentRef.setInput('reportSummary', (text: string | null) => reported.push(text));
    return { fixture, reported, last: () => reported.at(-1) };
  };

  it('reports "N tasks" after a read, counting open and done, and "1 task" for one', async () => {
    const done = TaskSchema.parse({ ...task('task-3'), status: 'done', completedAt: AT });
    const { fixture, last } = await counted(new FakeWorkManagerGateway({ tasks: [task('task-1'), task('task-2'), done] }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(last()).toBe('3 tasks');

    TestBed.resetTestingModule();
    const one = await counted(new FakeWorkManagerGateway({ tasks: [task('task-1')] }), true);
    one.fixture.detectChanges();
    await one.fixture.whenStable();
    expect(one.last()).toBe('1 task');
  });

  it('reports null while loading, after a failed read, at zero, and when it goes away', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1')] });
    const reads: (() => void)[] = [];
    gateway.tasks.list = () => new Promise((resolve) => reads.push(() => resolve([task('task-1'), task('task-2')])));
    const { fixture, reported, last } = await counted(gateway);
    fixture.detectChanges();
    await vi.waitFor(() => expect(reads.length).toBeGreaterThan(0));
    fixture.detectChanges();
    expect(reported.every((text) => text === null)).toBe(true);
    for (const read of reads) read();
    await vi.waitFor(() => {
      fixture.detectChanges();
      expect(last()).toBe('2 tasks');
    });
    fixture.destroy();
    expect(last()).toBeNull();

    TestBed.resetTestingModule();
    const failing = new FakeWorkManagerGateway();
    failing.tasks.list = async () => { throw new GatewayError('unreachable', 0, 'Read failed'); };
    const failed = await counted(failing);
    failed.fixture.detectChanges();
    await failed.fixture.whenStable();
    expect(failed.fixture.nativeElement.querySelector('[data-tasks-error]')).not.toBeNull();
    expect(failed.reported.every((text) => text === null)).toBe(true);

    TestBed.resetTestingModule();
    const empty = await counted(new FakeWorkManagerGateway());
    empty.fixture.detectChanges();
    await empty.fixture.whenStable();
    expect(empty.reported.every((text) => text === null)).toBe(true);
  });

  it('overlays the drag hint on quick-add, out of flow, so the first row does not move', async () => {
    const { fixture } = await render();
    const drag = fixture.debugElement.query(By.directive(CdkDrag)).injector.get(CdkDrag);
    drag.started.emit({ source: drag, event: new MouseEvent('mousedown') });
    fixture.detectChanges();
    const hint = query(fixture, '[data-task-drag-hint]')!;
    expect(hint.closest('[data-quick-create]')).not.toBeNull();
    expect(getComputedStyle(hint).position).toBe('absolute');
    // Nothing of quick-add shows round the hint's corners (S79S13B: the field and Add task did).
    const form = hint.closest<HTMLElement>('[data-quick-create]')!;
    const covered = [...form.children].filter((child) => child !== hint && !child.classList.contains('quick-create__plate'));
    expect(covered.length).toBeGreaterThan(0);
    for (const child of covered) expect(getComputedStyle(child).visibility).toBe('hidden');
  });
});

describe('TaskListSection — arrival (Slice 82.1, R2.3)', () => {
  const arriveIn = async (options: { taskId?: string; readOnly?: boolean; gateway?: FakeWorkManagerGateway; mayMove?: () => boolean } = {}) => {
    const { fixture, store, gateway } = await render(options.gateway, options.readOnly ?? false);
    const report = vi.fn();
    fixture.componentRef.setInput('reportArrival', report);
    fixture.componentRef.setInput('arrivalMayMove', options.mayMove ?? (() => true));
    fixture.componentRef.setInput('arrival', { key: 'k1', taskId: options.taskId ?? 'task-2' });
    await fixture.whenStable();
    fixture.detectChanges();
    return { fixture, store, gateway, report };
  };
  const row = (fixture: Awaited<ReturnType<typeof render>>['fixture'], id: string) =>
    query(fixture, `[data-task-row][data-task-id="${id}"]`)!;

  it('a list that has not answered never reports; after its first read it marks, focuses the title and reports found', async () => {
    const { fixture, report, store } = await arriveIn();
    expect(report.mock.calls).toEqual([['k1', 'found']]);
    expect(row(fixture, 'task-2').hasAttribute('data-task-arrived')).toBe(true);
    expect(document.activeElement).toBe(row(fixture, 'task-2').querySelector('[data-task-title]'));
    expect(store.selectedTaskId()).toBeNull();
  });

  it('asks whether it may move before reporting found, while the canvas still knows the section', async () => {
    const order: string[] = [];
    const { fixture } = await render();
    fixture.componentRef.setInput('reportArrival', (_key: string, outcome: string) => { order.push(outcome); });
    fixture.componentRef.setInput('arrivalMayMove', () => { order.push('mayMove'); return true; });
    fixture.componentRef.setInput('arrival', { key: 'k1', taskId: 'task-2' });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(order).toEqual(['mayMove', 'found']);
  });

  it('focus the person moved elsewhere is kept, and the row is still marked', async () => {
    const { fixture } = await arriveIn({ mayMove: () => false });
    expect(row(fixture, 'task-2').hasAttribute('data-task-arrived')).toBe(true);
    expect(document.activeElement).not.toBe(row(fixture, 'task-2').querySelector('[data-task-title]'));
  });

  it('an id not in the settled list reports missing and marks nothing', async () => {
    const { fixture, report } = await arriveIn({ taskId: 'task-gone' });
    expect(report.mock.calls).toEqual([['k1', 'missing']]);
    expect(query(fixture, '[data-task-arrived]')).toBeNull();
  });

  it('a refused read (403) reports unavailable once; the next good answer marks without moving focus', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1'), task('task-2')] });
    const list = gateway.tasks.list.bind(gateway.tasks);
    gateway.tasks.list = async () => { throw new GatewayError('permission_denied', 403, 'no'); };
    const { fixture, store, report } = await arriveIn({ gateway });
    expect(report.mock.calls).toEqual([['k1', 'unavailable']]);
    await store.refresh();
    await fixture.whenStable();
    expect(report.mock.calls).toEqual([['k1', 'unavailable']]);
    gateway.tasks.list = list;
    const heading = document.body.appendChild(document.createElement('button'));
    heading.focus();
    await store.retry();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(report.mock.calls).toEqual([['k1', 'unavailable'], ['k1', 'found']]);
    expect(row(fixture, 'task-2').hasAttribute('data-task-arrived')).toBe(true);
    expect(document.activeElement).toBe(heading);
    heading.remove();
  });

  it('a live re-read after arrival does not re-run it; selecting any row releases the mark', async () => {
    const { fixture, store, report } = await arriveIn();
    await store.refresh();
    await fixture.whenStable();
    expect(report).toHaveBeenCalledOnce();
    fixture.componentRef.setInput('arrival', null);
    await fixture.whenStable();
    fixture.detectChanges();
    // An ended (null) arrival keeps the mark.
    expect(row(fixture, 'task-2').hasAttribute('data-task-arrived')).toBe(true);
    (row(fixture, 'task-1').querySelector('button[data-task-title]') as HTMLElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(query(fixture, '[data-task-arrived]')).toBeNull();
  });

  it('the mark goes on the title’s first focusout after arrival focus, and on pointerdown elsewhere', async () => {
    const first = await arriveIn();
    const title = row(first.fixture, 'task-2').querySelector<HTMLElement>('[data-task-title]')!;
    title.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    first.fixture.detectChanges();
    expect(query(first.fixture, '[data-task-arrived]')).toBeNull();
    TestBed.resetTestingModule();
    const second = await arriveIn({ mayMove: () => false });
    query(second.fixture, '[data-quick-task-title]')!.dispatchEvent(new Event('pointerdown', { bubbles: true }));
    second.fixture.detectChanges();
    expect(query(second.fixture, '[data-task-arrived]')).toBeNull();
  });

  it('a read-only list marks the row and focuses its title span, which stops being focusable once released by a click elsewhere', async () => {
    const { fixture } = await arriveIn({ readOnly: true });
    const span = row(fixture, 'task-2').querySelector<HTMLElement>('span[data-task-title]')!;
    expect(span.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(span);
    row(fixture, 'task-1').dispatchEvent(new Event('pointerdown', { bubbles: true }));
    fixture.detectChanges();
    expect(span.hasAttribute('tabindex')).toBe(false);
  });

  it('destroy reports unavailable while unanswered, and released with the old key after an answer', async () => {
    const { fixture, gateway } = await render();
    // Point the list at another section whose read never answers, so the arrival is unanswered.
    gateway.tasks.list = () => new Promise(() => undefined);
    fixture.componentRef.setInput('section', { ...section(), id: 'section-other' });
    fixture.detectChanges();
    const report = vi.fn();
    fixture.componentRef.setInput('reportArrival', report);
    fixture.componentRef.setInput('arrivalMayMove', () => true);
    fixture.componentRef.setInput('arrival', { key: 'k1', taskId: 'task-1' });
    fixture.detectChanges();
    expect(report).not.toHaveBeenCalled();
    fixture.destroy();
    expect(report.mock.calls).toEqual([['k1', 'unavailable', true]]);
    TestBed.resetTestingModule();
    const answered = await arriveIn();
    answered.fixture.componentRef.setInput('arrival', null);
    answered.fixture.detectChanges();
    answered.fixture.destroy();
    expect(answered.report.mock.calls).toEqual([['k1', 'found'], ['k1', 'released', true]]);
  });
});

describe('TaskListSection — Slice 82.2 forms and recovery (R4.2, R4.3, R5.1, R5.2)', () => {
  const settle = async (fixture: Awaited<ReturnType<typeof render>>['fixture']) => {
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  };
  const attached = async (gateway: FakeWorkManagerGateway) => {
    const rendered = await render(gateway);
    document.body.append(rendered.fixture.nativeElement);
    return rendered;
  };
  const detach = (fixture: Awaited<ReturnType<typeof render>>['fixture']) => (fixture.nativeElement as HTMLElement).remove();

  it('R4.2: a click on Add task leaves focus in the cleared field', async () => {
    const { fixture } = await attached(new FakeWorkManagerGateway({ tasks: [task('task-1')] }));
    const input = query(fixture, '[data-quick-task-title]') as HTMLInputElement;
    const button = query(fixture, '[data-quick-create] button[type="submit"]') as HTMLButtonElement;
    input.value = 'Order tiles';
    button.focus();
    button.click();
    await settle(fixture);
    expect(input.value).toBe('');
    expect(document.activeElement).toBe(input);
    detach(fixture);
  });

  it('R4.3: a connection failure describes the field but does not mark it invalid', async () => {
    const { fixture } = await render(new FakeWorkManagerGateway({ tasks: [task('task-1')], failOn: { 'tasks.create': new GatewayError('unreachable', 0, 'offline') } }));
    const input = query(fixture, '[data-quick-task-title]') as HTMLInputElement;
    input.value = 'Order tiles';
    query(fixture, '[data-quick-create]')!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    expect(input.getAttribute('aria-describedby')).toBe(query(fixture, '[data-quick-create-error] [data-failure-sentence]')!.id);
    expect(input.hasAttribute('aria-invalid')).toBe(false);
  });

  it('R5.1: a row’s Try again repeats its write and lands on the checkbox, or on the new Try again when it fails again', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1')], failOn: { 'tasks.complete': new GatewayError('unreachable', 0, 'offline') } });
    const { fixture } = await attached(gateway);
    (query(fixture, '[data-task-complete]') as HTMLInputElement).click();
    await settle(fixture);
    const retry = () => query(fixture, '[data-task-error] button') as HTMLButtonElement | null;
    expect(query(fixture, '[data-task-error] [data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t complete “Task task-1”.');
    expect(retry()?.textContent?.trim()).toBe('Try again');

    retry()!.focus();
    retry()!.click();
    await settle(fixture);
    expect(retry()).not.toBeNull();
    expect(document.activeElement).toBe(retry());

    gateway.options.failOn = undefined;
    retry()!.click();
    await settle(fixture);
    expect(query(fixture, '[data-task-error]')).toBeNull();
    expect(gateway.calls.filter(({ method }) => method === 'tasks.complete')).toHaveLength(3);
    expect(document.activeElement).toBe(query(fixture, '[data-task-complete]'));
    detach(fixture);
  });

  it('R5.1: a Try again whose write a live frame already did drops the failure without writing', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1')], failOn: { 'tasks.complete': new GatewayError('unreachable', 0, 'offline') } });
    const { fixture, store } = await attached(gateway);
    (query(fixture, '[data-task-complete]') as HTMLInputElement).click();
    await settle(fixture);
    expect(query(fixture, '[data-task-error]')).not.toBeNull();
    // A live frame: the task is done elsewhere.
    gateway.options.failOn = undefined;
    gateway.options.tasks = [{ ...task('task-1'), status: 'done', completedAt: AT }];
    await store.refresh();
    await settle(fixture);
    expect(store.tasks()[0]?.status).toBe('done');
    const before = gateway.calls.filter(({ method }) => method === 'tasks.complete').length;
    (query(fixture, '[data-task-error] button') as HTMLButtonElement).click();
    await settle(fixture);
    expect(query(fixture, '[data-task-error]')).toBeNull();
    expect(gateway.calls.filter(({ method }) => method === 'tasks.complete')).toHaveLength(before);
    detach(fixture);
  });

  it('R5.2: a failed read with rows created since says what it shows; with none, the plain sentence', async () => {
    // The fake answers a create with its first task, which its failing list never shows.
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-new')], failOn: { 'tasks.list': new GatewayError('unreachable', 0, 'host down') } });
    const { fixture } = await render(gateway);
    const sentence = () => query(fixture, '[data-tasks-error] [data-failure-sentence]')?.textContent?.trim();
    expect(sentence()).toBe('Couldn’t reach your workspace, so this task list didn’t load.');
    const input = query(fixture, '[data-quick-task-title]') as HTMLInputElement;
    input.value = 'Quote deadline';
    query(fixture, '[data-quick-create]')!.dispatchEvent(new Event('submit'));
    await settle(fixture);
    expect(query(fixture, '[data-task-row]')?.textContent).toContain('Task task-new');
    expect(sentence()).toBe('Your new tasks are saved. The rest of this list didn’t load.');
    expect(query(fixture, '[data-tasks-error] [data-recovery="try-again"]')).not.toBeNull();
  });
});

describe('TaskListSection — the drawer’s Status (Slice 85.2 R19)', () => {
  const chooseStatus = async (fixture: Awaited<ReturnType<typeof render>>['fixture'], status: string) => {
    (query(fixture, 'button[data-task-title]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    const select = query(fixture, 'select[data-task-status]') as HTMLSelectElement;
    select.value = status;
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
  };
  const firstRow = (fixture: Awaited<ReturnType<typeof render>>['fixture']) => query(fixture, '[data-task-row]')!;

  it('the row is busy while a Done status save is pending, and not while a To do → Blocked one is', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1')] });
    let answer!: (value: TaskWriteResult) => void;
    gateway.tasks.update = vi.fn(() => new Promise<TaskWriteResult>((resolve) => { answer = resolve; }));
    const { fixture } = await render(gateway);
    await chooseStatus(fixture, 'done');
    expect(gateway.tasks.update).toHaveBeenCalledWith('task-1', { status: 'done' });
    expect(firstRow(fixture).getAttribute('aria-busy')).toBe('true');
    answer({ task: { ...task('task-1'), status: 'done', completedAt: AT }, operation: null });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(firstRow(fixture).getAttribute('aria-busy')).toBe('false');

    const blocked = new FakeWorkManagerGateway({ tasks: [task('task-1')] });
    TestBed.resetTestingModule();
    blocked.tasks.update = vi.fn(() => new Promise<TaskWriteResult>(() => undefined));
    const second = await render(blocked);
    await chooseStatus(second.fixture, 'blocked');
    expect(blocked.tasks.update).toHaveBeenCalledWith('task-1', { status: 'blocked' });
    expect(firstRow(second.fixture).getAttribute('aria-busy')).toBe('false');
  });

  it('a successful status change tells the page once; a failed one does not', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [task('task-1')] });
    gateway.tasks.update = vi.fn(async () => ({ task: { ...task('task-1'), status: 'in_progress' as const }, operation: null }));
    const { fixture, onProjectDataChange } = await render(gateway);
    await chooseStatus(fixture, 'in_progress');
    await fixture.whenStable();
    expect(onProjectDataChange).toHaveBeenCalledOnce();

    TestBed.resetTestingModule();
    const failing = new FakeWorkManagerGateway({ tasks: [task('task-1')] });
    failing.tasks.update = vi.fn(async () => { throw new Error('offline'); });
    const second = await render(failing);
    await chooseStatus(second.fixture, 'in_progress');
    await second.fixture.whenStable();
    expect(failing.tasks.update).toHaveBeenCalledOnce();
    expect(second.onProjectDataChange).not.toHaveBeenCalled();
  });

  it('a description committed in the drawer saves through the store', async () => {
    const { fixture, gateway } = await render();
    (query(fixture, 'button[data-task-title]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();
    const description = query(fixture, 'textarea[data-task-description]') as HTMLTextAreaElement;
    description.value = 'Bring the samples.';
    description.dispatchEvent(new Event('input'));
    description.dispatchEvent(new FocusEvent('blur'));
    await fixture.whenStable();
    expect(gateway.argumentTo('tasks.update')).toEqual({ id: 'task-1', input: { description: 'Bring the samples.' } });
  });
});
