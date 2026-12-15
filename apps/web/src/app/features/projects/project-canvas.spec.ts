import { DeferBlockState, TestBed } from '@angular/core/testing';
import { ApplicationRef, signal } from '@angular/core';
import { CdkDrag } from '@angular/cdk/drag-drop';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import {
  ProjectSchema,
  ProjectSectionSchema,
  ResolvedSectionShortcutSchema,
  TaskSchema,
  type Project,
  type ProjectId,
  type ProjectSection,
  type SectionWriteResult,
  type ResolvedSectionShortcut,
  type SectionId,
  type ShortcutSource,
  type Task,
} from '@cwm/contracts';
import { BehaviorSubject, map } from 'rxjs';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { PrototypeSettings } from '../../core/config/prototype-settings';
import { GatewayError } from '../../core/gateway/gateway-error';
import { WORK_MANAGER_GATEWAY } from '../../core/gateway/work-manager-gateway';
import { FakeWorkManagerGateway } from '../../core/gateway/testing/fake-gateway';
import { LiftStack } from '../../shared/lifts/lift-stack';
import { RECEIPT_UNDO } from '../../core/history/receipt-undo';
import { ProjectHistoryStore } from './history/project-history-store';
import { ProjectWorkspaceStore } from './project-workspace-store';
import { ProjectCanvas } from './project-canvas';
import { ProjectSectionFrame } from './sections/section-frame/project-section-frame';
import { ShortcutFrame } from './shortcuts/shortcut-frame';
import { ProjectPageStore } from './project-page-store';
import { SECTION_REGISTRY } from './sections/registry';
import { CanvasMotion, type MotionChange, type MotionRun, type SnapChange, type SnapPlacement } from './canvas-chrome/canvas-motion';
import { stubCheckVisibility } from './canvas-chrome/testing/check-visibility';
import { FLOW_ONLY_QUERY } from './canvas-chrome/display-mode';

const AT = '2026-08-27T16:00:00.000Z';

const project = (overrides: Record<string, unknown> = {}): Project =>
  ProjectSchema.parse({
    id: 'project-a',
    workspaceId: 'workspace-demo',
    kind: 'root',
    name: 'Website launch',
    icon: '🚀',
    status: 'on_hold',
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
    projectId: 'project-a',
    pageId: 'page-project-a',
    type,
    position,
    columnSpan: 12,
    collapsed: false,
    config: type === 'markdown' ? { markdown: 'Launch week notes' } : {},
    createdAt: AT,
    updatedAt: AT,
    ...overrides,
  });

const task = (id: string, status: 'todo' | 'done', sectionId = 'section-tasks'): Task =>
  TaskSchema.parse({
    id,
    projectId: 'project-a',
    sectionId,
    title: `Task ${id}`,
    status,
    priority: 'medium',
    completedAt: status === 'done' ? AT : undefined,
    createdAt: AT,
    updatedAt: AT,
  });

const shortcut = (id: string, position: number, sourceSectionId = 'section-source'): ResolvedSectionShortcut =>
  ResolvedSectionShortcutSchema.parse({
    id,
    pageId: 'page-project-a',
    sourceSectionId,
    position,
    columnSpan: 12,
    collapsed: false,
    createdAt: AT,
    updatedAt: AT,
    source: section(sourceSectionId, 'task-list', 0, { pageId: 'page-source' }),
    sourceProjectId: 'project-a',
    sourceProjectName: 'Website launch',
    sourcePageKind: 'work',
    breadcrumb: ['Website launch', 'Source'],
    availability: 'available',
  });

const shortcutSource: ShortcutSource = {
  section: section('section-source', 'task-list', 0, { pageId: 'page-source' }),
  sourceSectionId: 'section-source' as SectionId,
  type: 'task-list',
  name: 'Source list',
  projectId: 'project-a' as Project['id'],
  projectName: 'Website launch',
  pageId: 'page-source' as ProjectSection['pageId'],
  pageKind: 'work',
  breadcrumb: ['Website launch', 'Source'],
  alreadyPlaced: false,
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

const render = async (
  options: {
    project?: Project;
    pageId?: string;
    shortcutsAllowed?: boolean;
    rootProjectId?: ProjectId;
    restoreBlocked?: boolean;
    /** The shell's `readOnly`: the project or an ancestor is archived (Slice 79). */
    readOnly?: boolean;
    sections?: ProjectSection[];
    shortcuts?: ResolvedSectionShortcut[];
    shortcutSources?: ShortcutSource[];
    tasks?: Task[];
    failWith?: GatewayError;
    failOn?: Record<string, GatewayError>;
    /** The route fragment this canvas was opened with, driveable during the test. */
    fragment?: BehaviorSubject<string | null>;
    /** The `?task=` a link carries beside the fragment (Slice 82.1), driveable during the test. */
    task?: BehaviorSubject<string | null>;
    /** Holds the section read open, so "the target has not loaded yet" is a real state. */
    sectionsGate?: ReturnType<typeof deferred<void>>;
    /** Replaces the canvas's `CanvasMotion` (Slice 85.5). */
    motion?: MotionStub;
  } = {},
) => {
  const renderedProject = options.project ?? project();
  const renderedTasks = options.tasks ?? [task('task-1', 'todo'), task('task-2', 'done')];
  const gateway = new FakeWorkManagerGateway({
    projects: [renderedProject],
    sections: options.sections ?? [
      section('section-text', 'markdown', 0),
      section('section-tasks', 'task-list', 1),
    ],
    tasks: renderedTasks,
    shortcuts: options.shortcuts,
    shortcutSources: options.shortcutSources,
    progress: { projectId: renderedProject.id, formula: 'count', percentage: renderedTasks.length === 0 ? null : Math.round(renderedTasks.filter(({ status }) => status === 'done').length / renderedTasks.length * 100), completed: renderedTasks.filter(({ status }) => status === 'done').length, total: renderedTasks.length, explanation: renderedTasks.length === 0 ? 'No tasks to measure' : 'Count based' },
    failWith: options.failWith,
    failOn: options.failOn,
  });

  if (options.sectionsGate !== undefined) {
    const list = gateway.sections.list.bind(gateway.sections);
    gateway.sections.list = (projectId, query) => options.sectionsGate!.promise.then(() => list(projectId, query));
  }

  TestBed.configureTestingModule({
    providers: [
      { provide: WORK_MANAGER_GATEWAY, useValue: gateway },
      provideRouter([]),
      // After `provideRouter`, so the canvas reads the fragment a test drives rather than the
      // empty one a router with no navigation reports.
      ...(options.fragment === undefined
        ? []
        : [{ provide: ActivatedRoute, useValue: {
          fragment: options.fragment.asObservable(),
          queryParamMap: (options.task ?? new BehaviorSubject<string | null>(null)).pipe(map((task) => convertToParamMap(task === null ? {} : { task }))),
        } }]),
    ],
  });
  if (options.motion !== undefined) {
    TestBed.overrideComponent(ProjectCanvas, { add: { providers: [{ provide: CanvasMotion, useValue: options.motion }] } });
    await TestBed.compileComponents();
  }
  const fixture = TestBed.createComponent(ProjectCanvas);
  fixture.componentRef.setInput('projectId', renderedProject.id);
  fixture.componentRef.setInput('pageId', options.pageId ?? 'page-project-a');
  // The shell owns the project record; the canvas is handed only what it renders with.
  fixture.componentRef.setInput('projectLayoutMode', renderedProject.projectLayoutMode);
  fixture.componentRef.setInput('shortcutsAllowed', options.shortcutsAllowed ?? false);
  fixture.componentRef.setInput('rootProjectId', options.rootProjectId ?? renderedProject.id);
  fixture.componentRef.setInput('restoreBlocked', options.restoreBlocked ?? false);
  if (options.readOnly !== undefined) fixture.componentRef.setInput('readOnly', options.readOnly);
  fixture.detectChanges();
  // A gated read is deliberately still in flight, so waiting for stability here would hang:
  // that test resolves the gate itself and waits then.
  if (options.sectionsGate === undefined) {
    await fixture.whenStable();
    fixture.detectChanges();
  }
  return { fixture, gateway };
};

/**
 * `CanvasMotion`, recorded (Slice 85.5): every change the canvas hands it, and how a run would go. With `hold` on, a
 * discrete change waits, as a View Transition's update callback does, until `release()`.
 */
class MotionStub {
  readonly runs: MotionChange[] = [];
  hold = false;
  gestures = 0;
  readonly skips = vi.fn();
  private readonly held: { change: MotionChange; done: () => void }[] = [];
  readonly gestureActive = (): boolean => this.gestures > 0;
  beginGesture(): void { this.gestures += 1; }
  endGesture(): void { this.gestures -= 1; }
  skip(): void { this.skips(); }
  durationMs(): number { return 0; }
  readonly tracked: HTMLElement[][] = [];
  readonly slides: { item: HTMLElement; plate: HTMLElement }[][] = [];
  sortsEnded = 0;
  trackSort(items: HTMLElement[]): void { this.tracked.push(items); }
  slidePlates(placements: { item: HTMLElement; plate: HTMLElement }[]): void { this.slides.push(placements); }
  endSort(): void { this.sortsEnded += 1; }
  readonly snaps: { pace: string; placements: SnapPlacement[]; finish: () => void }[] = [];
  /** Called after each snap's render, before anything would animate. */
  afterSnapRender: () => void = () => undefined;
  snap(change: SnapChange): Promise<void> {
    change.apply();
    change.render();
    change.rendered?.();
    this.afterSnapRender();
    const finished = deferred<void>();
    this.snaps.push({ pace: change.pace, placements: change.placements(), finish: () => finished.resolve() });
    return finished.promise;
  }
  run(change: MotionChange): MotionRun {
    this.runs.push(change);
    if (this.hold && change.kind === 'discrete') {
      const done = deferred<void>();
      this.held.push({ change, done: () => done.resolve() });
      return { technique: 'view-transition', updateCallbackDone: done.promise, finished: done.promise };
    }
    change.apply();
    return { technique: change.kind === 'instant' ? 'none' : change.kind === 'discrete' ? 'view-transition' : 'flip',
      updateCallbackDone: Promise.resolve(), finished: Promise.resolve() };
  }
  /** Runs the held update callbacks, as the browser does after capturing the old state. */
  release(): void {
    for (const { change, done } of this.held.splice(0)) {
      change.apply();
      change.render();
      change.rendered?.();
      done();
    }
  }
  /** The kinds of the runs that changed something visible (instant ones included). */
  kinds(): string[] { return this.runs.map((run) => `${run.kind}:${run.pace}`); }
}

const query = (fixture: Awaited<ReturnType<typeof render>>['fixture'], selector: string) =>
  fixture.nativeElement.querySelector(selector.startsWith('[data-toast') ? `:scope > app-toast ${selector}` : selector) as HTMLElement | null;

const queryAll = (fixture: Awaited<ReturnType<typeof render>>['fixture'], selector: string) =>
  [...fixture.nativeElement.querySelectorAll(selector.startsWith('[data-toast') ? `:scope > app-toast ${selector}` : selector)] as HTMLElement[];

const completeDeferredBlocks = async (fixture: Awaited<ReturnType<typeof render>>['fixture']): Promise<void> => {
  const blocks = await fixture.getDeferBlocks();
  await Promise.all(blocks.map((block) => block.render(DeferBlockState.Complete)));
  fixture.detectChanges();
};

describe('ProjectCanvas (§27, §31, §32)', () => {
  it('keeps the end insertion host for existing journeys while offering the labelled add', async () => {
    const { fixture } = await render();
    const host = query(fixture, 'app-insertion-point[data-insertion-point="end"]');
    expect(host).not.toBeNull();
    expect(host?.querySelector('[data-insertion-point-button]')).not.toBeNull();
    expect(host?.querySelector('[data-canvas-add]')?.textContent?.trim()).toBe('Add section');
    expect(host?.previousElementSibling).toBe(query(fixture, '[data-section-canvas]'));
  });

  // Slice 85.5, design review round 2, item 8: one label, "Add section", on the end button and the touch pill.
  it('offers Add section after, and outside, the populated drop list', async () => {
    const { fixture } = await render();
    const add = query(fixture, '[data-canvas-add]')!;
    expect(add).not.toBeNull();
    expect(add.textContent?.trim()).toBe('Add section');
    expect(add.parentElement?.previousElementSibling).toBe(query(fixture, '[data-section-canvas]'));
    expect(add.closest('[data-section-canvas]')).toBeNull();
    add.click();
    expect(fixture.componentInstance.resolvePosition({ kind: 'end', beforeId: null, columnSpan: 12 })).toBe(2);
    expect(fixture.componentInstance.createDialogOpen()).toBe(true);
  });

  it('keeps the empty primary add and withholds the populated add for an incomplete order', async () => {
    const empty = await render({ sections: [] });
    expect(query(empty.fixture, '[data-empty-canvas-add]')).not.toBeNull();
    expect(query(empty.fixture, '[data-canvas-add]')).toBeNull();
    empty.fixture.destroy();
    TestBed.resetTestingModule();
    const incomplete = await render({ shortcutsAllowed: true, failOn: {
      'shortcuts.list': new GatewayError('unreachable', 0, 'Shortcut read failed'),
    } });
    expect(query(incomplete.fixture, '[data-canvas-add]')).toBeNull();
  });

  it('makes insertion and the sibling add inert while sorting', async () => {
    const { fixture } = await render();
    const item = fixture.debugElement.query(By.directive(CdkDrag));
    item.triggerEventHandler('cdkDragStarted', {});
    fixture.detectChanges();
    expect(query(fixture, '[data-canvas-add]')?.hasAttribute('inert')).toBe(true);
    expect(queryAll(fixture, 'app-insertion-point').every(mark => mark.hasAttribute('inert'))).toBe(true);
    fixture.componentInstance.openCreate({ kind: 'end', beforeId: null, columnSpan: 12 });
    expect(fixture.componentInstance.createDialogOpen()).toBe(false);
    item.triggerEventHandler('cdkDragEnded', {});
    fixture.detectChanges();
    expect(query(fixture, '[data-canvas-add]')?.hasAttribute('inert')).toBe(false);
  });

  it('releases section creation on destruction without invoking a dead canvas when another lift opens', async () => {
    const { fixture } = await render();
    fixture.componentInstance.openCreate({ kind: 'end', beforeId: null, columnSpan: 12 });
    const close = vi.spyOn(fixture.componentInstance, 'closeCreate');
    fixture.destroy();
    expect(() => TestBed.inject(LiftStack).open(vi.fn())).not.toThrow();
    expect(close).not.toHaveBeenCalled();
  });

  it('releases section creation on a page change without restoring its old opener', async () => {
    const { fixture } = await render();
    fixture.componentInstance.openCreate({ kind: 'end', beforeId: null, columnSpan: 12 });
    const close = vi.spyOn(fixture.componentInstance, 'closeCreate');
    fixture.componentRef.setInput('pageId', 'page-next');
    fixture.detectChanges();
    await fixture.whenStable();
    expect(fixture.componentInstance.createDialogOpen()).toBe(false);
    TestBed.inject(LiftStack).open(vi.fn());
    expect(close).not.toHaveBeenCalled();
  });

  it('reloads for page inputs without tracking signals read inside the store load', async () => {
    const internalState = signal(0);
    const load = vi.spyOn(ProjectPageStore.prototype, 'load').mockImplementation(async () => {
      internalState();
    });
    try {
      const { fixture } = await render();
      expect(load).toHaveBeenCalledTimes(1);
      internalState.set(1);
      fixture.detectChanges();
      await fixture.whenStable();
      expect(load).toHaveBeenCalledTimes(1);

      fixture.componentRef.setInput('pageId', 'page-next');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(load).toHaveBeenLastCalledWith('project-a', 'page-next', false, 'project-a');
      expect(load).toHaveBeenCalledTimes(2);

      // A cross-root move changes a workstream's root; its canvas reloads under the new one (Slice 65).
      fixture.componentRef.setInput('rootProjectId', 'project-other-root');
      fixture.detectChanges();
      await fixture.whenStable();
      expect(load).toHaveBeenLastCalledWith('project-a', 'page-next', false, 'project-other-root');
      expect(load).toHaveBeenCalledTimes(3);
    } finally {
      load.mockRestore();
    }
  });

  it('renders every registered section inside one frame, in position order', async () => {
    const { fixture } = await render();
    await completeDeferredBlocks(fixture);

    const frames = queryAll(fixture, '[data-section-frame]');
    expect(frames.map((frame) => frame.getAttribute('data-section-type'))).toEqual([
      'markdown',
      'task-list',
    ]);
    // The two content components, each inside the shared §31 chrome.
    expect(query(fixture, '[data-markdown-edit]')).not.toBeNull();
    expect(query(fixture, '[data-quick-create]')).not.toBeNull();
  });

  it('renders duplicate source placements as read-only frames without duplicate task drop lists', async () => {
    const { fixture } = await render({
      shortcutsAllowed: true,
      shortcuts: [shortcut('shortcut-a', 2), shortcut('shortcut-b', 3)],
      tasks: [task('task-source', 'todo', 'section-source')],
    });

    expect(queryAll(fixture, '[data-shortcut-frame]')).toHaveLength(2);
    expect(queryAll(fixture, '[data-shortcut-content]')).toHaveLength(2);
    expect(queryAll(fixture, '#task-list-section-source')).toHaveLength(0);
    expect(queryAll(fixture, '[data-shortcut-content] [data-task-complete]')).toHaveLength(0);
  });

  // Acceptance 3, as a test rather than a claim: §30 says Home and a work canvas take "all
  // registered types", including ones registered after that sentence was written — so the case
  // iterates the registry instead of naming six types it would then have to be kept in step
  // with. Both canvases, because a sub-project's page is the one whose id is not canonical.
  it.each([
    ['a root’s Home', 'page-project-a'],
    ['a sub-project’s work canvas', 'page-work'],
  ])('mounts a frame for every registered section type on %s', async (_case, pageId) => {
    const { fixture } = await render({
      pageId,
      sections: SECTION_REGISTRY.map((definition, index) =>
        section(`section-${definition.type}`, definition.type, index, { pageId }),
      ),
    });

    expect(
      queryAll(fixture, '[data-section-frame]').map((frame) => frame.getAttribute('data-section-type')),
    ).toEqual(SECTION_REGISTRY.map(({ type }) => type));
    expect(queryAll(fixture, '[data-unknown-section]')).toHaveLength(0);
  });

  // §63 on the one toggle a person can fail in this slice: 25.3 ships no page-enable control,
  // so the collapse toggle is it.
  it('rolls a failed collapse back onto the canvas and names the reason', async () => {
    const { fixture } = await render({
      sections: [section('section-text', 'markdown', 0)],
      failOn: { 'sections.update': new GatewayError('unreachable', 0, 'the host is not running') },
    });
    const collapse = query(fixture, '[data-section-collapse]')!;

    collapse.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(query(fixture, '[data-section-frame] [role="alert"]')?.textContent?.trim()).toMatch(/^Couldn’t collapse “.+”\. Try again\.$/);
    expect(query(fixture, '[data-section-frame] app-failure-message details')?.textContent).toContain('the host is not running');
    expect(query(fixture, '[data-section-error]')).toBeNull();
    // Still expanded: the write never landed, so nothing on the canvas moved.
    expect(query(fixture, '[data-section-collapse]')?.getAttribute('aria-expanded')).toBe('true');
  });

  it('invites the user to add something when the canvas is empty', async () => {
    const { fixture } = await render({ sections: [] });

    expect(query(fixture, '[data-empty-canvas]')?.textContent).toContain('Add section');
    expect(query(fixture, '[data-empty-canvas-add]')).not.toBeNull();
    expect(queryAll(fixture, '[data-section-frame]')).toHaveLength(0);
  });

  it('creates the first empty-canvas section at position zero and ignores a repeated submit', async () => {
    const { fixture, gateway } = await render({ sections: [] });
    query(fixture, '[data-empty-canvas-add]')!.click();
    fixture.detectChanges();
    await completeDeferredBlocks(fixture);
    const submit = query(fixture, '[data-create-section-submit]') as HTMLButtonElement;
    submit.click();
    submit.click();
    expect(gateway.calls.filter(({ method }) => method === 'sections.create')).toHaveLength(1);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(gateway.argumentTo('sections.create')).toMatchObject({
      input: { type: 'markdown', pageId: 'page-project-a', position: 0, columnSpan: 12 },
    });
    expect(queryAll(fixture, '[data-section-item]')).toHaveLength(1);
    expect(query(fixture, '[data-section-create-dialog]')).toBeNull();
  });

  it('cancels contextual creation on Cancel and Escape without writing', async () => {
    const { fixture, gateway } = await render({ sections: [] });
    query(fixture, '[data-empty-canvas-add]')!.click();
    fixture.detectChanges();
    query(fixture, '[data-create-section-cancel]')!.click();
    expect(gateway.calls.some(({ method }) => method === 'sections.create')).toBe(false);

    query(fixture, '[data-empty-canvas-add]')!.click();
    fixture.detectChanges();
    query(fixture, '[data-section-create-dialog]')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    fixture.detectChanges();
    expect(gateway.calls.some(({ method }) => method === 'sections.create')).toBe(false);
    expect(query(fixture, '[data-section-create-dialog]')).toBeNull();
  });

  it('creates into a grid gap with the widest span that fits the selected row', async () => {
    const { fixture, gateway } = await render({
      project: project({ projectLayoutMode: 'grid' }),
      sections: [
        section('section-wide', 'markdown', 0, { columnSpan: 8 }),
        section('section-next-row', 'task-list', 1, { columnSpan: 6 }),
      ],
    });
    const gap = query(fixture, 'app-insertion-point[data-insertion-point="gap"] button');
    expect(gap).not.toBeNull();
    // Slice 82.2 R1.1: the visible words begin the name; the position stays in it. Design review round 3 (nit 13): it
    // says the width it adds, after the visible words (WCAG 2.5.3).
    expect(gap!.getAttribute('aria-label')).toBe('Add section after Markdown, 4 columns wide');
    expect(query(fixture, 'app-insertion-point[data-insertion-point="before"] button')?.getAttribute('aria-label')).toMatch(/^Add section before /);
    gap!.click();
    fixture.detectChanges();
    query(fixture, '[data-create-section-submit]')!.click();
    await fixture.whenStable();

    expect(gateway.argumentTo('sections.create')).toMatchObject({
      input: { position: 1, columnSpan: 4 },
    });
  });

  it('resolves the remembered anchor after a live placement is added', async () => {
    const { fixture, gateway } = await render({
      sections: [section('section-text', 'markdown', 0), section('section-tasks', 'task-list', 1)],
    });
    fixture.nativeElement.querySelector(
      'app-insertion-point[data-insertion-point="before"][data-before-id="section-tasks"] button',
    ).click();
    fixture.detectChanges();
    const definition = SECTION_REGISTRY.find(({ type }) => type === 'progress')!;
    const result = await fixture.componentInstance.store.addSection(definition, { position: 2 });
    expect(result.ok).toBe(true);
    fixture.detectChanges();

    query(fixture, '[data-create-section-submit]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    const creates = gateway.calls.filter(({ method }) => method === 'sections.create');
    expect((creates.at(-1)?.argument as { input: { position: number } }).input.position).toBe(1);
  });

  describe('on a workstream Work page (Slice 65)', () => {
    const workstream = () => project({ kind: 'subproject', parentProjectId: 'project-root' });
    const WORK_PAGE = 'page-project-a-work' as ProjectSection['pageId'];
    const onWork = (id: string, type: string, position: number) => section(id, type, position, { pageId: WORK_PAGE });

    it('offers a shortcut at an insertion anchor that survives a refresh, onto the Work page', async () => {
      const { fixture, gateway } = await render({
        project: workstream(),
        pageId: WORK_PAGE,
        rootProjectId: 'project-root' as ProjectId,
        shortcutsAllowed: true,
        shortcutSources: [shortcutSource],
        sections: [onWork('section-text', 'markdown', 0), onWork('section-tasks', 'task-list', 1)],
      });
      fixture.nativeElement.querySelector(
        'app-insertion-point[data-insertion-point="before"][data-before-id="section-tasks"] button',
      ).click();
      fixture.detectChanges();
      query(fixture, '[data-create-shortcut-mode]')!.click();
      await fixture.whenStable();
      fixture.detectChanges();

      gateway.options.sections = [
        onWork('section-new', 'progress', 0),
        onWork('section-text', 'markdown', 1),
        onWork('section-tasks', 'task-list', 2),
      ];
      await fixture.componentInstance.store.load('project-a' as Project['id'], WORK_PAGE, true, 'project-root' as ProjectId);
      fixture.detectChanges();
      query(fixture, '[data-shortcut-add]')!.click();
      await fixture.whenStable();

      expect(gateway.argumentTo('shortcuts.create')).toMatchObject({
        projectId: 'project-a',
        input: { pageId: WORK_PAGE, sourceSectionId: 'section-source', position: 2 },
      });
    });

    it('blocks insertion and moves while its combined order is incomplete', async () => {
      const { fixture } = await render({
        project: workstream(),
        pageId: WORK_PAGE,
        rootProjectId: 'project-root' as ProjectId,
        shortcutsAllowed: true,
        sections: [onWork('section-text', 'markdown', 0)],
        failOn: { 'shortcuts.list': new GatewayError('unreachable', 0, 'shortcut placements unavailable') },
      });

      expect(query(fixture, '[data-shortcuts-error] [data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t load all of this page’s sections, so adding and moving are paused.');
      expect(queryAll(fixture, 'app-insertion-point')).toHaveLength(0);
      expect(query(fixture, '[data-section-drag-handle]')?.getAttribute('aria-disabled')).toBe('true');
    });
  });

  it('keeps the dialog open and reports when its remembered anchor disappeared', async () => {
    const { fixture, gateway } = await render({
      sections: [section('section-text', 'markdown', 0), section('section-tasks', 'task-list', 1)],
    });
    fixture.nativeElement.querySelector(
      'app-insertion-point[data-insertion-point="before"][data-before-id="section-tasks"] button',
    ).click();
    fixture.detectChanges();
    gateway.options.sections = [section('section-text', 'markdown', 0)];
    await fixture.componentInstance.store.load('project-a' as Project['id'], 'page-project-a' as ProjectSection['pageId'], false);
    fixture.detectChanges();

    query(fixture, '[data-create-section-submit]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(query(fixture, '[data-create-section-error]')?.textContent).toContain('no longer available');
    expect(query(fixture, '[data-section-create-dialog]')).not.toBeNull();
    expect(gateway.calls.some(({ method }) => method === 'sections.create')).toBe(false);
  });

  it('hides insertion controls when a Home shortcut read leaves the combined order incomplete', async () => {
    const { fixture } = await render({
      shortcutsAllowed: true,
      failOn: { 'shortcuts.list': new GatewayError('unreachable', 0, 'shortcut placements unavailable') },
    });

    expect(query(fixture, '[data-shortcuts-error] [data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t load all of this page’s sections, so adding and moving are paused.');
    expect(queryAll(fixture, 'app-insertion-point')).toHaveLength(0);
    expect(query(fixture, '[data-section-drag-handle]')?.getAttribute('aria-disabled')).toBe('true');
  });

  it('a shortcuts read failure is one message with Try again and Details, and Try again re-reads (Slice 78, §19)', async () => {
    const { fixture, gateway } = await render({
      shortcutsAllowed: true,
      failOn: { 'shortcuts.list': new GatewayError('unreachable', 0, 'shortcut placements unavailable') },
    });

    const failure = query(fixture, '[data-shortcuts-error]');
    expect(queryAll(fixture, 'app-failure-message')).toHaveLength(1);
    expect(failure?.querySelector('details')?.textContent).toContain('shortcut placements unavailable');
    expect(failure?.querySelector('[data-failure-sentence]')?.textContent).not.toContain('unavailable');
    expect(query(fixture, '[data-section-error]')).toBeNull();

    gateway.options.failOn = undefined;
    (failure?.querySelector('[data-recovery="try-again"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(query(fixture, '[data-shortcuts-error]')).toBeNull();
    expect(queryAll(fixture, 'app-insertion-point').length).toBeGreaterThan(0);
  });

  // Slice 82.3 R1.2 (C82-L4-001): a source on a switched-off optional page cannot be opened.
  describe('sourcePageOff', () => {
    const page = (kind: string, enabled: boolean) => ({ id: `page-${kind}`, projectId: 'project-a', kind, enabled });
    const provideWorkspace = (pages: ReturnType<typeof page>[], loaded = true) => {
      const workspace = { project: signal(loaded ? project() : null), pages: signal(pages) };
      TestBed.configureTestingModule({ providers: [{ provide: ProjectWorkspaceStore, useValue: workspace }] });
      return workspace;
    };
    const onPage = (id: string, kind: string) => ({ ...shortcut(id, 0, `section-${id}`), sourcePageKind: kind }) as ResolvedSectionShortcut;
    const frames = (fixture: Awaited<ReturnType<typeof render>>['fixture']) =>
      Object.fromEntries(fixture.debugElement.queryAll(By.directive(ShortcutFrame))
        .map((frame) => [(frame.componentInstance as ShortcutFrame).shortcut().id, (frame.componentInstance as ShortcutFrame).sourcePageOff()]));
    const shortcuts = [onPage('on-reflections', 'reflections'), onPage('on-work', 'work'), onPage('on-home', 'home')];

    it('names the page for a shortcut whose optional source page is disabled, and null for the rest; toggling updates it', async () => {
      const workspace = provideWorkspace([page('home', true), page('reflections', false)]);
      const { fixture } = await render({ shortcutsAllowed: true, shortcuts });
      expect(frames(fixture)).toEqual({ 'on-reflections': 'Reflections', 'on-work': null, 'on-home': null });

      workspace.pages.set([page('home', true), page('reflections', true)]);
      fixture.detectChanges();
      expect(frames(fixture)['on-reflections']).toBeNull();
    });

    it('treats an absent optional page record as off', async () => {
      provideWorkspace([page('home', true)]);
      const { fixture } = await render({ shortcutsAllowed: true, shortcuts });
      expect(frames(fixture)['on-reflections']).toBe('Reflections');
    });

    it('gives no shortcut sourcePageOff before the workspace context loads', async () => {
      provideWorkspace([], false);
      const { fixture } = await render({ shortcutsAllowed: true, shortcuts });
      expect(frames(fixture)).toEqual({ 'on-reflections': null, 'on-work': null, 'on-home': null });
    });

    it('gives null on a canvas with no workspace store', async () => {
      const { fixture } = await render({ shortcutsAllowed: true, shortcuts });
      expect(frames(fixture)['on-reflections']).toBeNull();
    });
  });

  // Slice 82.2 R5.4 (C82-CL-06): history re-reads after the workspace answers, with no write.
  describe('history recovery', () => {
    const provideHistory = (readState: 'loading' | 'ready' | 'unavailable') => {
      const history = { readState: signal(readState), retry: vi.fn(), transitionPending: signal(null) };
      TestBed.configureTestingModule({ providers: [{ provide: ProjectHistoryStore, useValue: history }] });
      return history;
    };
    const recover = async (fixture: Awaited<ReturnType<typeof render>>['fixture'], gateway: FakeWorkManagerGateway) => {
      gateway.options.failOn = undefined;
      (query(fixture, '[data-canvas-error] [data-recovery="try-again"]') as HTMLButtonElement).click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(query(fixture, '[data-canvas-error]')).toBeNull();
    };

    it('retries history once when the canvas read recovers while history is unavailable', async () => {
      const history = provideHistory('unavailable');
      const { fixture, gateway } = await render({ failOn: { 'sections.list': new GatewayError('unreachable', 0, 'host down') } });
      expect(history.retry).not.toHaveBeenCalled();

      await recover(fixture, gateway);

      expect(history.retry).toHaveBeenCalledTimes(1);
    });

    it('leaves history alone when it is ready', async () => {
      const history = provideHistory('ready');
      const { fixture, gateway } = await render({ failOn: { 'sections.list': new GatewayError('unreachable', 0, 'host down') } });

      await recover(fixture, gateway);

      expect(history.retry).not.toHaveBeenCalled();
    });

    it('recovers with no history store at all', async () => {
      const { fixture, gateway } = await render({ failOn: { 'sections.list': new GatewayError('unreachable', 0, 'host down') } });

      await recover(fixture, gateway);

      expect(query(fixture, '[data-section-canvas]')).not.toBeNull();
    });
  });

  it('a failed sections read shows Try again, no empty sentence, and Try again re-reads (Slice 78, L4-002, L4-003)', async () => {
    const { fixture, gateway } = await render({
      failOn: { 'sections.list': new GatewayError('internal_error', 500, 'disk on fire') },
    });

    const failure = query(fixture, '[data-canvas-error]');
    expect(failure?.querySelector('[data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t load this page.');
    expect(failure?.querySelector('[data-failure-sentence]')?.getAttribute('role')).toBe('alert');
    expect(failure?.querySelector('details')?.textContent).toContain('disk on fire');
    expect(query(fixture, '[data-empty-canvas]')).toBeNull();

    gateway.options.failOn = undefined;
    (failure?.querySelector('[data-recovery="try-again"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(query(fixture, '[data-canvas-error] [data-recovery]')?.getAttribute('aria-disabled')).toBe('true');
    expect(query(fixture, '[data-canvas-loading]')).toBeNull();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(query(fixture, '[data-canvas-error]')).toBeNull();
    expect(queryAll(fixture, '[data-section-frame]').length).toBeGreaterThan(0);
  });

  it('while the first load is pending says Loading canvas…, busy, and no failure text (Slice 78)', async () => {
    const sectionsGate = deferred<void>();
    const { fixture } = await render({ shortcutsAllowed: true, sectionsGate });

    const loading = query(fixture, '[data-canvas-loading]');
    expect(loading?.textContent).toContain('Loading canvas…');
    expect(loading?.classList).toContain('state-message--loading');
    expect(loading?.getAttribute('aria-busy')).toBe('true');
    expect(query(fixture, 'app-failure-message')).toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('could not be loaded');
    sectionsGate.resolve();
    await fixture.whenStable();
  });

  it('adds a Home shortcut through the same popup and remembers its insertion position', async () => {
    const { fixture, gateway } = await render({ shortcutsAllowed: true, shortcutSources: [shortcutSource] });
    query(fixture, '[data-insertion-point-button]')!.click();
    fixture.detectChanges();
    query(fixture, '[data-create-shortcut-mode]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    query(fixture, '[data-shortcut-add]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(gateway.argumentTo('shortcuts.create')).toMatchObject({
      input: {
        pageId: 'page-project-a',
        sourceSectionId: 'section-source',
        position: 0,
        columnSpan: 12,
      },
    });
    expect(queryAll(fixture, '[data-shortcut-frame]')).toHaveLength(1);
    expect(query(fixture, '[data-section-create-dialog]')).toBeNull();
  });

  describe('bringing a created placement into view (Slice 75, W1-024, W3-016)', () => {
    let scrolled: Element[];
    beforeEach(() => {
      scrolled = [];
      // jsdom has no layout, so the reveal's scroll is observed rather than measured.
      HTMLElement.prototype.scrollIntoView = vi.fn(function (this: HTMLElement) { scrolled.push(this); });
    });
    afterEach(() => {
      delete (HTMLElement.prototype as Partial<HTMLElement>).scrollIntoView;
    });

    const openBeforeTasks = (fixture: Awaited<ReturnType<typeof render>>['fixture']): HTMLButtonElement => {
      const opener = fixture.nativeElement.querySelector(
        'app-insertion-point[data-insertion-point="before"][data-before-id="section-tasks"] button',
      ) as HTMLButtonElement;
      opener.focus();
      opener.click();
      fixture.detectChanges();
      return opener;
    };

    it('scrolls to the new section and focuses its heading, not the opener', async () => {
      const { fixture } = await render();
      const opener = openBeforeTasks(fixture);
      query(fixture, '[data-create-section-submit]')!.click();
      await fixture.whenStable();
      fixture.detectChanges();

      const created = queryAll(fixture, '[data-section-item]')[1]!;
      expect(created.dataset['sectionId']).not.toBe('section-tasks');
      expect(scrolled).toEqual([created]);
      expect(document.activeElement).toBe(created.querySelector('[data-section-title]'));
      expect(document.activeElement).not.toBe(opener);
    });

    it('scrolls to a new shortcut and focuses its heading through data-shortcut-id', async () => {
      const { fixture } = await render({ shortcutsAllowed: true, shortcutSources: [shortcutSource] });
      query(fixture, '[data-insertion-point-button]')!.click();
      fixture.detectChanges();
      query(fixture, '[data-create-shortcut-mode]')!.click();
      await fixture.whenStable();
      fixture.detectChanges();
      query(fixture, '[data-shortcut-add]')!.click();
      await fixture.whenStable();
      fixture.detectChanges();

      const wrapper = query(fixture, '[data-shortcut-id]')!;
      expect(scrolled).toEqual([wrapper]);
      expect(document.activeElement).toBe(wrapper.querySelector('[data-shortcut-title]'));
    });

    it('returns focus to the opener when the create has nothing on this canvas to name', async () => {
      const { fixture } = await render();
      // A write that landed after its page changed resolves ok with no placement.
      vi.spyOn(fixture.componentInstance.store, 'addSection').mockResolvedValue({ ok: true });
      const opener = openBeforeTasks(fixture);
      query(fixture, '[data-create-section-submit]')!.click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(scrolled).toEqual([]);
      expect(document.activeElement).toBe(opener);
    });

    it('a cancelled dialog returns focus to the opener as before', async () => {
      const { fixture } = await render();
      const opener = openBeforeTasks(fixture);
      query(fixture, '[data-create-section-cancel]')!.click();
      await fixture.whenStable();
      fixture.detectChanges();

      expect(scrolled).toEqual([]);
      expect(document.activeElement).toBe(opener);
    });
  });

  it.each(['flow', 'grid'] as const)('previews and commits a snapped width in %s without moving its position', async (mode) => {
    const { fixture, gateway } = await render({ project: project({ projectLayoutMode: mode }) });
    const target = query(fixture, '[data-section-item]')!;
    const handle = query(fixture, 'app-section-resize-handle[data-edge="end"] [data-resize-handle]')!;
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    fixture.detectChanges();
    expect(target.classList).toContain('section-canvas__item--span-8');
    expect(queryAll(fixture, '[data-section-item]').map((item) => item.dataset['sectionId'])).toEqual([
      'section-text',
      'section-tasks',
    ]);

    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(gateway.argumentTo('sections.update')).toMatchObject({ id: 'section-text', input: { columnSpan: 8 } });
    expect(target.classList).toContain('section-canvas__item--span-8');
  });

  it('restores the saved width after a rejected resize commit', async () => {
    const { fixture } = await render({
      failOn: { 'sections.update': new GatewayError('unreachable', 0, 'resize could not be saved') },
    });
    const target = query(fixture, '[data-section-item]')!;
    const handle = query(fixture, 'app-section-resize-handle[data-edge="end"] [data-resize-handle]')!;
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    fixture.detectChanges();
    expect(target.classList).toContain('section-canvas__item--span-8');
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(target.classList).toContain('section-canvas__item--span-12');
    // A canvas write says what failed in product words, the reason under a closed Details (Slice 78).
    expect(query(fixture, '[data-section-error] [data-failure-sentence]')?.textContent?.trim()).toMatch(/^Couldn’t resize “.+”\. Try again\.$/);
    expect(query(fixture, '[data-section-error] [data-failure-sentence]')?.getAttribute('role')).toBe('alert');
    expect((query(fixture, '[data-section-error] details') as HTMLDetailsElement | null)?.open).toBe(false);
    expect(query(fixture, '[data-section-error] details')?.textContent).toContain('resize could not be saved');
  });

  // Slice 85.1 R8 (C85-W2-011): on touch, Move down in the Section menu takes the keyboard move's path,
  // so it records the same history step and says where the section went; the drag is off on touch.
  it('moves a section from its touch Section menu through the keyboard move', async () => {
    const original = globalThis.matchMedia;
    Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: (query: string) => ({
      // Touch held in landscape: the touch query matches, the flow-only one (post-Gate-2) does not.
      matches: query !== FLOW_ONLY_QUERY && query.includes('pointer: coarse'), media: query, addEventListener: () => {}, removeEventListener: () => {},
    }) });
    try {
      const { fixture, gateway } = await render();
      const move = vi.spyOn(fixture.componentInstance, 'moveWithKeyboard');
      const first = query(fixture, '[data-section-item]')!;
      expect(first.classList).toContain('cdk-drag-disabled');
      const up = first.querySelector<HTMLElement>('[data-section-menu-item="move-up"]')!;
      expect(up.getAttribute('aria-disabled')).toBe('true');
      first.querySelector<HTMLElement>('[data-section-menu-item="move-down"]')!.click();
      await fixture.whenStable();
      fixture.detectChanges();
      expect(move).toHaveBeenCalledWith('section-text', 'next');
      expect(gateway.argumentTo('sections.move')).toEqual({ id: 'section-text', input: { position: 1 } });
      expect(query(fixture, '[data-canvas-live-region]')?.textContent).toContain('Moved Markdown to position 2 of 2');
    } finally {
      Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: original });
    }
  });

  it('moves a section by keyboard, announces its position, and restores focus', async () => {
    const { fixture, gateway } = await render();
    const firstGrip = query(fixture, '[data-section-item] [data-section-drag-handle]')!;
    firstGrip.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(gateway.argumentTo('sections.move')).toEqual({ id: 'section-text', input: { position: 1 } });
    expect(queryAll(fixture, '[data-section-item]').map((item) => item.dataset['sectionId'])).toEqual([
      'section-tasks',
      'section-text',
    ]);
    expect(query(fixture, '[data-canvas-live-region]')?.textContent).toContain('Moved Markdown to position 2 of 2');
    expect(document.activeElement).toBe(query(fixture, '[data-section-item][data-section-id="section-text"] [data-section-drag-handle]'));
    expect((document.activeElement as HTMLElement).tabIndex).toBe(0);
    expect(queryAll(fixture, '[data-section-id="section-text"] [role="toolbar"] button').filter(button => button.tabIndex === 0)).toHaveLength(1);
  });

  it('qualifies shortcut resize, insertion and keyboard move names with the source owner', async () => {
    const { fixture, gateway } = await render({
      sections: [section('section-text', 'markdown', 0)],
      shortcutsAllowed: true,
      shortcuts: [shortcut('shortcut-a', 1)],
    });
    const item = '[data-shortcut-id="shortcut-a"]';

    expect(query(fixture, `${item} app-section-resize-handle[data-edge="end"] [data-resize-handle]`)?.getAttribute('aria-label')).toBe('Resize Task List (Website launch)');
    expect(query(fixture, `${item} [data-insertion-point="before"] button`)?.getAttribute('aria-label')).toBe('Add section before Task List (Website launch)');
    expect(query(fixture, '[data-section-id="section-text"] app-section-resize-handle[data-edge="end"] [data-resize-handle]')?.getAttribute('aria-label')).toBe('Resize Markdown');

    const grip = query(fixture, `${item} [data-shortcut-drag-handle]`)!;
    grip.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(gateway.argumentTo('shortcuts.move')).toEqual({ id: 'shortcut-a', input: { position: 0 } });
    expect(query(fixture, '[data-canvas-live-region]')?.textContent?.trim()).toBe('Moved Task List (Website launch) to position 1 of 2.');
    expect(document.activeElement).toBe(query(fixture, `${item} [data-shortcut-drag-handle]`));
  });

  it('moves focus from a removed section to the toast Undo before Open archive', async () => {
    TestBed.configureTestingModule({ providers: [{ provide: RECEIPT_UNDO, useValue: {
      writeSequence: signal(0), generation: signal(0), offer: () => 'ready', undo: vi.fn(),
    } }] });
    const { fixture } = await render();
    const remove = query(fixture, '[data-section-id="section-text"] [data-section-remove]') as HTMLButtonElement;
    remove.focus();
    remove.click();
    await fixture.whenStable();
    fixture.detectChanges();
    await completeDeferredBlocks(fixture);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(query(fixture, '[data-toast]')?.textContent).toContain('Removed the Markdown section.');
    const archive = query(fixture, '[data-open-archive]') as HTMLButtonElement;
    expect(archive).not.toBeNull();
    expect(document.activeElement).toBe(query(fixture, '[data-toast-undo]'));
  });

  describe('removal settling (Slice 82.2 R1.3)', () => {
    const pointer = (target: HTMLElement, type: string, x: number, y: number) =>
      target.dispatchEvent(new MouseEvent(type, { bubbles: true, clientX: x, clientY: y }));
    const removeByPointer = async (fixture: Awaited<ReturnType<typeof render>>['fixture']) => {
      const remove = query(fixture, '[data-section-id="section-text"] [data-section-remove]') as HTMLButtonElement;
      pointer(remove, 'pointerdown', 100, 100);
      remove.click();
      await fixture.whenStable();
      fixture.detectChanges();
    };

    it('settles after a painted removal and clears on a move of 8 px or more, not a smaller one', async () => {
      const { fixture } = await render();
      const host = fixture.nativeElement as HTMLElement;
      expect(host.hasAttribute('data-removal-settling')).toBe(false);
      await removeByPointer(fixture);
      expect(host.hasAttribute('data-removal-settling')).toBe(true);
      pointer(host, 'pointermove', 104, 104);
      fixture.detectChanges();
      expect(host.hasAttribute('data-removal-settling')).toBe(true);
      pointer(host, 'pointermove', 108, 100);
      fixture.detectChanges();
      expect(host.hasAttribute('data-removal-settling')).toBe(false);
    });

    it('clears 700 ms after the paint without a move', async () => {
      const { fixture } = await render();
      const host = fixture.nativeElement as HTMLElement;
      await removeByPointer(fixture);
      expect(host.hasAttribute('data-removal-settling')).toBe(true);
      await new Promise((resolve) => setTimeout(resolve, 760));
      fixture.detectChanges();
      expect(host.hasAttribute('data-removal-settling')).toBe(false);
    });

    it('does not settle when a removal is refused', async () => {
      const { fixture } = await render({ failOn: { 'sections.remove': new GatewayError('unreachable', 0, 'lost') } });
      await removeByPointer(fixture);
      expect((fixture.nativeElement as HTMLElement).hasAttribute('data-removal-settling')).toBe(false);
    });
  });

  it('does not steal focus when a removal was started outside its section frame', async () => {
    const { fixture } = await render();

    query(fixture, '[data-section-id="section-text"] [data-section-remove]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(query(fixture, '[data-toast]')?.textContent).toContain('Removed the Markdown section.');
    expect(document.activeElement).not.toBe(query(fixture, '[data-open-archive]'));
  });

  it('returns focus to surviving canvas content when the recovery notice is dismissed', async () => {
    const { fixture } = await render();
    const remove = query(fixture, '[data-section-id="section-text"] [data-section-remove]') as HTMLButtonElement;
    remove.focus();
    remove.click();
    await fixture.whenStable();
    fixture.detectChanges();
    query(fixture, '[data-toast-dismiss]')!.focus();
    query(fixture, '[data-toast-dismiss]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(fixture.componentInstance.toast.state()).toBeNull();
    expect(document.activeElement).toBe(query(fixture, '[data-section-title]'));
  });

  it('replaces a previous confirmation with one retry toast after a failed removal', async () => {
    const { fixture, gateway } = await render();
    const removeSection = gateway.sections.remove.bind(gateway.sections);
    gateway.sections.remove = async (id) => {
      if (id === 'section-tasks') throw new GatewayError('unreachable', 0, 'Task removal response was lost');
      return removeSection(id);
    };
    query(fixture, '[data-section-id="section-text"] [data-section-remove]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    query(fixture, '[data-section-id="section-tasks"] [data-section-remove]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(query(fixture, '[data-open-archive]')).toBeNull();
    expect(query(fixture, '[data-retry-remove]')).not.toBeNull();
    expect(queryAll(fixture, '[data-toast]')).toHaveLength(1);
    // Slice 78: the sentence alone; Slice 79 Q9: the reason opens from View details, not inside the toast.
    expect(query(fixture, '[data-toast]')?.textContent).not.toContain('response was lost');
    expect(query(fixture, '[data-toast] .toast__message')?.textContent).toMatch(/^Couldn’t remove the .+ section\. Try again\.$/);
    expect(query(fixture, '[data-toast] details')).toBeNull();
    expect(query(fixture, '[data-toast] [data-toast-details-open]')?.textContent?.trim()).toBe('View details');
    expect(query(fixture, 'app-toast [data-toast-details]')?.textContent).toContain('Task removal response was lost');
    query(fixture, '[data-toast-dismiss]')!.focus();
    query(fixture, '[data-toast-dismiss]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(fixture.componentInstance.toast.state()).toBeNull();
    expect(document.activeElement).toBe(query(fixture, '[data-section-title]'));
  });

  it('shows no notice after a forward write whose read succeeded: the header label is its confirmation', async () => {
    const { fixture } = await render();
    const grip = query(fixture, '[data-section-id="section-text"] [data-section-drag-handle]')!;
    grip.focus();
    grip.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    await completeDeferredBlocks(fixture);
    fixture.detectChanges();

    expect(queryAll(fixture, '[data-section-item]').map((item) => item.dataset['sectionId'])).toEqual(['section-tasks', 'section-text']);
    expect(query(fixture, '[data-recovery-notice]')).toBeNull();
    expect(query(fixture, '[data-undo-action]')).toBeNull();
  });

  it('renders a removable fallback for a section type nothing registers', async () => {
    // `data.json` is hand-editable and outlives any one registry, so this is a real state.
    const { fixture, gateway } = await render({
      sections: [section('section-unknown', 'unknown-future-type', 0)],
    });

    expect(query(fixture, '[data-unknown-section]')?.textContent).toContain('unknown-future-type');
    // It must not leave the user stuck with a card they can never get rid of.
    query(fixture, '[data-unknown-section-remove]')!.click();
    await fixture.whenStable();

    // No policy: an unknown type reads as a view, so removing it can never touch data.
    expect(gateway.argumentTo('sections.remove')).toEqual({ id: 'section-unknown' });
  });

  it('inserts a named section before the selected anchor from the contextual dialog', async () => {
    const { fixture, gateway } = await render({
      sections: [section('section-text', 'markdown', 0), section('section-tasks', 'task-list', 1)],
    });
    const beforeTasks = fixture.nativeElement.querySelector(
      'app-insertion-point[data-insertion-point="before"][data-before-id="section-tasks"] button',
    ) as HTMLButtonElement;
    beforeTasks.click();
    fixture.detectChanges();
    const type = query(fixture, '[data-create-section-type]') as HTMLSelectElement;
    type.value = 'markdown';
    type.dispatchEvent(new Event('change'));
    const name = query(fixture, '[data-create-section-name]') as HTMLInputElement;
    name.value = 'Release notes';
    name.dispatchEvent(new Event('input'));
    query(fixture, '[data-create-section-submit]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(gateway.argumentTo('sections.create')).toMatchObject({
      projectId: 'project-a',
      input: { type: 'markdown', pageId: 'page-project-a', position: 1, columnSpan: 12, title: 'Release notes' },
    });
    expect(queryAll(fixture, '[data-section-item]').map((item) => item.dataset['sectionId'])).toEqual([
      'section-text',
      expect.stringContaining('section'),
      'section-tasks',
    ]);
  });

  // Test 31 of the plan: the same write, on the one canvas whose page is not canonical for
  // the project the caller would otherwise resolve to.
  it('creates on a sub-project’s work page and does not offer shortcut mode', async () => {
    const { fixture, gateway } = await render({
      pageId: 'page-work',
      sections: [section('section-work', 'markdown', 0, { pageId: 'page-work' })],
    });

    query(fixture, '[data-insertion-point-button]')!.click();
    fixture.detectChanges();
    expect(query(fixture, '[data-create-shortcut-mode]')).toBeNull();
    query(fixture, '[data-create-section-submit]')!.click();
    await fixture.whenStable();

    expect((gateway.argumentTo('sections.create') as { input: { pageId?: string; position?: number } }).input)
      .toMatchObject({ pageId: 'page-work', position: 0 });
  });

  it('gives two Task List sections on one project their own rows', async () => {
    // The inverse of the rule this test used to hold. A shared store was right while a
    // `task-list` merely *queried* the project's tasks; under
    // docs/decisions/2026-09-sections-own-their-data.md it **owns** them, so two lists that
    // rendered the same rows would be the defect rather than the guarantee.
    const { fixture } = await render({
      tasks: [task('task-1', 'todo'), task('task-2', 'done'), task('task-3', 'todo', 'section-tasks-copy')],
      sections: [
        section('section-tasks', 'task-list', 0),
        section('section-tasks-copy', 'task-list', 1),
      ],
    });

    const lists = queryAll(fixture, '[data-section-frame][data-section-type="task-list"]');
    expect(lists).toHaveLength(2);
    expect(lists.map((list) => list.querySelectorAll('[data-task-row]').length)).toEqual([2, 1]);
    expect(lists[1]!.textContent).toContain('Task task-3');
    expect(lists[0]!.textContent).not.toContain('Task task-3');

    // Completing in one list moves §39's canonical answer, which the *header* renders — and
    // the header belongs to the shell now. The canvas's job is to say so, which it does
    // through `onProjectDataChange`; `project-workspace-shell.spec.ts` asserts the other end.
    let reported = 0;
    fixture.componentRef.setInput('onProjectDataChange', () => (reported += 1));
    lists[0]!.querySelector<HTMLElement>('[data-task-complete]')!.dispatchEvent(new Event('change'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(reported).toBeGreaterThan(0);
  });

  it('renames a section inline on Enter and persists the override', async () => {
    const { fixture, gateway } = await render({
      sections: [section('section-tasks', 'task-list', 0)],
    });
    query(fixture, '[data-section-title-edit]')!.click();
    fixture.detectChanges();
    const input = query(fixture, '[data-section-name]') as HTMLInputElement;

    input.value = 'Backlog';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(gateway.calls.filter(({ method }) => method === 'sections.update').at(-1)?.argument).toMatchObject({
      id: 'section-tasks',
      input: { title: 'Backlog' },
    });
    expect(query(fixture, '.section-frame__title')?.textContent).toContain('Backlog');
    expect(query(fixture, '[data-section-name]')).toBeNull();
  });

  it('leaves the header and the field on the persisted name when a rename fails', async () => {
    // The DOM inconsistency a store-only test cannot see: the write is not optimistic, so a
    // refusal must leave the header *and* the control on what is actually stored.
    const { fixture } = await render({
      sections: [section('section-tasks', 'task-list', 0, { title: 'Backlog' })],
      failOn: { 'sections.update': new GatewayError('unreachable', 0, 'could not reach the prototype host') },
    });
    query(fixture, '[data-section-title-edit]')!.click();
    fixture.detectChanges();
    const input = query(fixture, '[data-section-name]') as HTMLInputElement;

    input.value = 'Shipped';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();

    expect((query(fixture, '[data-section-name]') as HTMLInputElement).value).toBe('Shipped');
    expect(query(fixture, '[data-section-error]')?.textContent).toContain('could not reach');
  });

  it('removes a live-row container in one request without a policy dialog', async () => {
    const { fixture, gateway } = await render({
      sections: [
        section('section-tasks', 'task-list', 0),
      ],
    });
    const remove = query(fixture, '[data-section-remove]') as HTMLButtonElement;
    remove.focus();
    remove.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(gateway.calls.filter(({ method }) => method === 'sections.remove').at(-1)?.argument).toEqual({ id: 'section-tasks' });
    expect(query(fixture, '[data-section-removal-dialog]')).toBeNull();
    expect(query(fixture, '[data-section-frame]')).toBeNull();
    expect(document.activeElement).toBe(query(fixture, '[data-open-archive]'));
  });

  it('reloads every duplicated Progress view after one changes the canonical formula', async () => {
    const { fixture, gateway } = await render({
      tasks: [
        TaskSchema.parse({ ...task('task-1', 'done'), estimate: 2 }),
        TaskSchema.parse({ ...task('task-2', 'todo'), estimate: 8 }),
      ],
      sections: [
        section('section-progress', 'progress', 0),
        section('section-progress-copy', 'progress', 1),
      ],
    });
    const before = gateway.calls.filter(({ method }) => method === 'progress.get').length;
    const progressSections = queryAll(fixture, '[data-section-frame][data-section-type="progress"]');

    // Slice 85.2 R15: the formula is behind Change.
    progressSections[0]!.querySelector<HTMLButtonElement>('[data-progress-change]')!.click();
    fixture.detectChanges();
    const weighted = [...progressSections[0]!.querySelectorAll<HTMLButtonElement>('button')]
      .find((button) => button.textContent?.trim() === 'Estimate points');
    expect(weighted).toBeDefined();
    weighted!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const after = gateway.calls.filter(({ method }) => method === 'progress.get').length;
    // Each Progress view owns a project-keyed store. They still agree on one project, but the
    // second view performs its own read instead of sharing a canvas-scoped store.
    expect(after - before).toBe(3);
    expect(progressSections.map((region) => region.querySelector('[data-progress-measure]')?.textContent))
      .toEqual([expect.stringContaining('Measured by estimate points'), expect.stringContaining('Measured by estimate points')]);
    expect(progressSections.map((region) => region.textContent)).toEqual([
      expect.stringContaining('2 of 10 estimate points complete'),
      expect.stringContaining('2 of 10 estimate points complete'),
    ]);

  });

  it('keeps every section, including an unknown type, in the same draggable order', async () => {
    const { fixture } = await render({
      sections: [
        section('section-text', 'markdown', 0),
        section('section-unknown', 'unknown-future-type', 1),
        section('section-tasks', 'task-list', 2),
      ],
    });

    // Only the section frames: task rows are draggable too now, between containers.
    expect(
      fixture.debugElement
        .queryAll(By.directive(CdkDrag))
        .filter((drag) => (drag.nativeElement as HTMLElement).hasAttribute('data-section-item')),
    ).toHaveLength(3);
    expect(
      queryAll(fixture, '[data-section-item]').map((item) => item.dataset['sectionId']),
    ).toEqual(['section-text', 'section-unknown', 'section-tasks']);
  });

  it('shows direct canvas controls without edit mode, Quick Add, size or duplicate controls', async () => {
    const root = await render({ shortcutsAllowed: true });
    expect(query(root.fixture, '[data-section-drag-handle]')).not.toBeNull();
    expect(query(root.fixture, '[data-section-collapse]')).not.toBeNull();
    expect(query(root.fixture, '[data-section-remove]')).not.toBeNull();
    expect(query(root.fixture, '[data-section-size]')).toBeNull();
    expect(query(root.fixture, '[data-section-duplicate]')).toBeNull();
    for (const selector of [
      '[data-layout-edit-toggle]',
      '[data-project-quick-add]',
      '[data-project-add-shortcut]',
      '[data-add-section-menu]',
    ]) {
      expect(query(root.fixture, selector), selector).toBeNull();
    }
    query(root.fixture, '[data-insertion-point-button]')!.click();
    root.fixture.detectChanges();
    expect(query(root.fixture, '[data-create-shortcut-mode]')).not.toBeNull();
    query(root.fixture, '[data-section-create-dialog]')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
    );
    root.fixture.detectChanges();
    expect(query(root.fixture, '[data-section-create-dialog]')).toBeNull();
  });

  it('sends section and shortcut drops as positions in the same combined sequence', async () => {
    const { fixture, gateway } = await render({
      shortcutsAllowed: true,
      sections: [section('section-text', 'markdown', 0), section('section-tasks', 'task-list', 2)],
      shortcuts: [shortcut('shortcut-a', 1)],
      tasks: [task('task-source', 'todo', 'section-source')],
    });
    await fixture.componentInstance.drop({
      previousIndex: 1,
      currentIndex: 0,
      item: { data: { kind: 'shortcut', id: 'shortcut-a' } },
    } as never);
    expect(gateway.argumentTo('shortcuts.move')).toEqual({
      id: 'shortcut-a',
      input: { position: 0 },
    });

    await fixture.componentInstance.drop({
      previousIndex: 0,
      currentIndex: 2,
      item: { data: { kind: 'section', id: 'section-text' } },
    } as never);
    expect(gateway.argumentTo('sections.move')).toEqual({
      id: 'section-text',
      input: { position: 2 },
    });
  });

  it('dispatches a drop by the dragged section id and complete-list index', async () => {
    const { fixture, gateway } = await render({
      sections: [
        section('section-text', 'markdown', 0),
        section('section-unknown', 'unknown-future-type', 1),
        section('section-tasks', 'task-list', 2),
      ],
    });
    await fixture.componentInstance.drop({
      previousIndex: 0,
      currentIndex: 2,
      item: { data: 'section-text' },
    } as never);

    expect(gateway.argumentTo('sections.move')).toEqual({
      id: 'section-text',
      input: { position: 2 },
    });
  });

  it('recreates canonical wrappers after a rejected mixed-grid drop', async () => {
    const { fixture } = await render({
      project: project({ projectLayoutMode: 'grid' }),
      failOn: { 'sections.move': new GatewayError('unreachable', 0, 'move did not persist') },
    });
    const canvas = query(fixture, '[data-section-canvas]')!;
    const [first, second] = queryAll(fixture, '[data-section-item]');
    canvas.insertBefore(second!, first!);

    await fixture.componentInstance.drop({
      previousIndex: 0,
      currentIndex: 1,
      item: { data: 'section-text' },
    } as never);
    fixture.detectChanges();

    expect(
      queryAll(fixture, '[data-section-item]').map((item) => item.dataset['sectionId']),
    ).toEqual(['section-text', 'section-tasks']);
    expect(query(fixture, '[data-section-error]')?.textContent).toContain('move did not persist');
    expect(query(fixture, '[data-canvas-add]')?.closest('[data-section-canvas]')).toBeNull();
  });

  it('does not remount the new canvas when the page left behind rejects a move', async () => {
    const gate = deferred<SectionWriteResult>();
    const { fixture, gateway } = await render({
      sections: [
        section('section-text', 'markdown', 0),
        section('section-tasks', 'task-list', 1),
        section('section-b', 'markdown', 0, { pageId: 'page-b' }),
      ],
    });
    gateway.sections.move = vi.fn(() => gate.promise);
    const drop = fixture.componentInstance.drop({
      previousIndex: 0,
      currentIndex: 1,
      item: { data: 'section-text' },
    } as never);
    // The user moved on to another page of the same project — the identity the rollback
    // has to compare against is the page, not only the project.
    fixture.componentRef.setInput('pageId', 'page-b');
    fixture.detectChanges();
    // Not `whenStable()`: the rejected move below is still registered with `PendingTasks`, so
    // waiting for stability here would wait for the very thing this test has not released yet.
    // A few microtask turns are enough for the new page's own list to land, and the canvas is
    // absent until it does — loading, error and empty are one chain now.
    for (let pass = 0; pass < 4; pass += 1) {
      await Promise.resolve();
      fixture.detectChanges();
    }
    const pageBCanvas = query(fixture, '[data-section-canvas]');
    expect(pageBCanvas).not.toBeNull();

    gate.reject(new GatewayError('unreachable', 0, 'old move failed'));
    await drop;
    await fixture.whenStable();
    fixture.detectChanges();

    expect(query(fixture, '[data-section-canvas]')).toBe(pageBCanvas);
  });
});

/**
 * §47's `gridProjectLayout`. The flag gates what is *rendered*, not what is stored — the
 * project keeps its own choice, so turning the flag back on restores it rather than
 * needing a data fix.
 */
/**
 * Slice 85.5 step 4 (design reviews 1 and 2): the end edge is the one resize handle; a resize marks its placement and
 * the canvas, shows the guide and the span badge, hides the other handles, and is announced (cleared before the same
 * words repeat); the Width menu commits through the same path; no grid-gap targets on touch.
 */
describe('ProjectCanvas — resize and width (Slice 85.5)', () => {
  const grid = () => render({ project: project({ projectLayoutMode: 'grid' }), sections: [
    section('section-text', 'markdown', 0, { columnSpan: 6 }),
    section('section-tasks', 'task-list', 1, { columnSpan: 4 }),
  ] });
  const handle = (fixture: Awaited<ReturnType<typeof render>>['fixture'], id: string) =>
    query(fixture, `[data-section-id="${id}"] app-section-resize-handle [data-resize-handle]`)!;
  const key = (element: HTMLElement, name: string) => element.dispatchEvent(new KeyboardEvent('keydown', { key: name, bubbles: true }));

  it('offers one handle per placement, on its end edge', async () => {
    const { fixture } = await grid();
    const handles = queryAll(fixture, 'app-section-resize-handle');
    expect(handles).toHaveLength(2);
    expect(handles.every((element) => element.getAttribute('data-edge') === 'end')).toBe(true);
  });

  it('a keyboard draft shows the guide and the badge, marks the placement, and Escape clears them and says so', async () => {
    const { fixture } = await grid();
    key(handle(fixture, 'section-text'), 'ArrowRight');
    fixture.detectChanges();
    const canvas = query(fixture, '[data-section-canvas]')!;
    expect(canvas.classList).toContain('section-canvas--resizing');
    expect(query(fixture, '[data-section-id="section-text"]')?.classList).toContain('section-canvas__item--resizing');
    expect(query(fixture, '[data-section-id="section-tasks"]')?.classList).not.toContain('section-canvas__item--resizing');
    const guide = query(fixture, '[data-section-canvas] > app-resize-guide')!;
    expect(guide.getAttribute('data-mode')).toBe('grid');
    expect(guide.querySelectorAll('[data-guide-column][data-on]')).toHaveLength(8);
    expect(query(fixture, '[data-section-id="section-text"] [data-span-badge]')?.textContent?.trim()).toBe('8 of 12');

    key(handle(fixture, 'section-text'), 'Escape');
    fixture.detectChanges();
    expect(canvas.classList).not.toContain('section-canvas--resizing');
    expect(query(fixture, 'app-resize-guide')).toBeNull();
    expect(query(fixture, '[data-span-badge]')).toBeNull();
    expect(query(fixture, '[data-canvas-live-region]')?.textContent?.trim()).toBe('Resize cancelled.');
  });

  it('names a flow width as a fraction on the badge', async () => {
    const { fixture } = await render();
    key(handle(fixture, 'section-text'), 'ArrowLeft');
    fixture.detectChanges();
    expect(query(fixture, '[data-span-badge]')?.textContent?.trim()).toBe('Two thirds');
    expect(query(fixture, 'app-resize-guide')?.getAttribute('data-mode')).toBe('flow');
  });

  it('a committed width is announced, and the same words twice are cleared in between (round 2, item 15)', async () => {
    const { fixture } = await grid();
    const announced = vi.spyOn(fixture.componentInstance.liveAnnouncement, 'set');
    key(handle(fixture, 'section-text'), 'Home');
    key(handle(fixture, 'section-text'), 'Escape');
    key(handle(fixture, 'section-text'), 'Home');
    key(handle(fixture, 'section-text'), 'Escape');
    expect(announced.mock.calls.map(([text]) => text)).toEqual(['', 'Resize cancelled.', '', 'Resize cancelled.']);
    key(handle(fixture, 'section-text'), 'End');
    key(handle(fixture, 'section-text'), 'Enter');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(query(fixture, '[data-canvas-live-region]')?.textContent?.trim()).toBe('Markdown set to full width.');
  });

  it('the Width menu commits through the resize’s path and announces it', async () => {
    const { fixture, gateway } = await grid();
    const frame = fixture.debugElement.query(By.directive(ProjectSectionFrame));
    expect((frame.componentInstance as ProjectSectionFrame).widthMode()).toBe('grid');
    frame.triggerEventHandler('widthChosen', 4);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(gateway.argumentTo('sections.update')).toMatchObject({ id: 'section-text', input: { columnSpan: 4 } });
    expect(query(fixture, '[data-section-id="section-text"]')?.classList).toContain('section-canvas__item--span-4');
    expect(query(fixture, '[data-canvas-live-region]')?.textContent?.trim()).toBe('Markdown set to 4 of 12 columns.');
  });

  it('hands the frames no width mode on a read-only page', async () => {
    const { fixture } = await render({ readOnly: true });
    const frame = fixture.debugElement.query(By.directive(ProjectSectionFrame));
    expect((frame.componentInstance as ProjectSectionFrame).widthMode()).toBeNull();
  });

  it('offers no grid-gap targets on touch (round 2, item 9)', async () => {
    const quarters = () => render({ project: project({ projectLayoutMode: 'grid' }), sections: [
      section('section-text', 'markdown', 0, { columnSpan: 4 }),
      section('section-tasks', 'task-list', 1, { columnSpan: 4 }),
    ] });
    const fine = await quarters();
    expect(queryAll(fine.fixture, 'app-insertion-point[data-insertion-point="gap"]').length).toBeGreaterThan(0);
    fine.fixture.destroy();
    TestBed.resetTestingModule();
    const original = globalThis.matchMedia;
    Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: (query: string) => ({
      // Touch held in landscape: the touch query matches, the flow-only one (post-Gate-2) does not.
      matches: query !== FLOW_ONLY_QUERY && query.includes('pointer: coarse'), media: query, addEventListener: () => {}, removeEventListener: () => {},
    }) });
    try {
      const { fixture } = await quarters();
      expect(queryAll(fixture, 'app-insertion-point[data-insertion-point="gap"]')).toHaveLength(0);
      expect(queryAll(fixture, 'app-insertion-point[data-insertion-point="before"]')).toHaveLength(2);
    } finally {
      Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: original });
    }
  });
});

describe('ProjectCanvas — the gridProjectLayout flag (§47)', () => {
  it('renders a grid project as grid while the flag is on', async () => {
    const { fixture } = await render({ project: project({ projectLayoutMode: 'grid' }) });

    expect(query(fixture, '[data-section-canvas]')?.classList).toContain('section-canvas--grid');
  });

  it('renders the same project as flow when the flag is off', async () => {
    const { fixture } = await render({ project: project({ projectLayoutMode: 'grid' }) });

    // Set after rendering, and the canvas re-renders: the flag is a signal, so this is
    // the no-reload behaviour the panel promises.
    TestBed.inject(PrototypeSettings).setFlag('gridProjectLayout', false);
    fixture.detectChanges();

    const canvas = query(fixture, '[data-section-canvas]');
    expect(canvas?.classList).toContain('section-canvas--flow');
    expect(canvas?.classList).not.toContain('section-canvas--grid');
  });
});

describe('ProjectCanvas — no layout card', () => {
  it('shows no flow or grid layout card above the sections', async () => {
    const { fixture } = await render({ project: project({ projectLayoutMode: 'grid' }) });
    const text = fixture.nativeElement.textContent as string;

    expect(query(fixture, '[data-layout-name]')).toBeNull();
    expect(text).not.toContain('Grid layout');
    expect(text).not.toContain('Switch layout');
  });
});

/**
 * Slice 85.5 step 5: the state-keyed motion entry. The canvas renders from a displayed copy of its layout (mode, order,
 * spans); a change reaching the inputs or the store goes through `CanvasMotion` before it renders, as the person's own
 * discrete change (a View Transition), a change from elsewhere (FLIP), or at once (a gesture's result, a first render,
 * an add or a remove).
 */
describe('ProjectCanvas — motion (Slice 85.5, step 5)', () => {
  const ids = (fixture: Awaited<ReturnType<typeof render>>['fixture']) =>
    queryAll(fixture, '[data-section-canvas] > [data-section-item]').map((item) => item.dataset['sectionId']);
  const canvasClass = (fixture: Awaited<ReturnType<typeof render>>['fixture']) => query(fixture, '[data-section-canvas]')!.classList;
  const halves = () => [
    section('section-text', 'markdown', 0, { columnSpan: 6 }),
    section('section-tasks', 'task-list', 1, { columnSpan: 6 }),
  ];

  it('a first render lands at once', async () => {
    const motion = new MotionStub();
    const { fixture } = await render({ motion });
    expect(motion.runs.every((run) => run.kind === 'instant')).toBe(true);
    expect(ids(fixture)).toEqual(['section-text', 'section-tasks']);
  });

  it('the picker’s choice reaches the canvas through a View Transition on the slow token, before it renders', async () => {
    const motion = new MotionStub();
    const { fixture } = await render({ motion, sections: halves() });
    motion.runs.length = 0;
    motion.hold = true;
    fixture.componentRef.setInput('onLayoutModeChange', (mode: string) => fixture.componentRef.setInput('projectLayoutMode', mode));
    fixture.detectChanges();
    query(fixture, '[data-canvas-bar] [data-layout-option="grid"]')!.click();
    fixture.detectChanges();

    expect(motion.kinds()).toEqual(['discrete:slow']);
    // The picker follows the choice at once; the canvas waits for the transition's update callback.
    expect(query(fixture, '[data-layout-option="grid"]')?.getAttribute('aria-pressed')).toBe('true');
    expect(canvasClass(fixture)).toContain('section-canvas--flow');
    motion.release();
    expect(canvasClass(fixture)).toContain('section-canvas--grid');
    // Round 2, item 7: the cards' header tools are faded for the switch.
    expect(canvasClass(fixture)).toContain('section-canvas--switching');
  });

  it('a layout change nobody here chose (another tab, an agent) runs as a change from elsewhere: FLIP', async () => {
    const motion = new MotionStub();
    const { fixture } = await render({ motion, sections: halves() });
    motion.runs.length = 0;
    fixture.componentRef.setInput('projectLayoutMode', 'grid');
    fixture.detectChanges();
    expect(motion.kinds()).toEqual(['elsewhere:slow']);
    expect(canvasClass(fixture)).toContain('section-canvas--grid');
  });

  it('an order or span change from the store while history steps (Undo, Redo) is the person’s own: a View Transition', async () => {
    const pending = signal<'undo' | 'redo' | null>(null);
    TestBed.configureTestingModule({ providers: [{ provide: ProjectHistoryStore, useValue: { readState: signal('ready'), retry: vi.fn(), transitionPending: pending } }] });
    const motion = new MotionStub();
    const { fixture } = await render({ motion, project: project({ projectLayoutMode: 'grid' }), sections: halves() });
    motion.runs.length = 0;
    motion.hold = true;
    pending.set('undo');
    fixture.detectChanges();
    const store = fixture.debugElement.injector.get(ProjectPageStore);
    store.setColumnSpan('section-text' as SectionId, 12);
    fixture.detectChanges();

    expect(motion.kinds()).toEqual(['discrete:base']);
    // `displayedSpan` reads the displayed copy: the old width until the transition's update callback.
    expect(query(fixture, '[data-section-id="section-text"]')?.classList).toContain('section-canvas__item--span-6');
    motion.release();
    expect(query(fixture, '[data-section-id="section-text"]')?.classList).toContain('section-canvas__item--span-12');
  });

  it('a drop and a resize release are gestures: their change lands at once, with no View Transition', async () => {
    const motion = new MotionStub();
    const { fixture } = await render({ motion, project: project({ projectLayoutMode: 'grid' }), sections: halves() });
    motion.runs.length = 0;
    motion.hold = true;
    await fixture.componentInstance.drop({ previousIndex: 0, currentIndex: 1, item: { data: { kind: 'section', id: 'section-text' } } } as never);
    fixture.detectChanges();
    expect(ids(fixture)).toEqual(['section-tasks', 'section-text']);

    const handle = query(fixture, '[data-section-id="section-text"] app-section-resize-handle [data-resize-handle]')!;
    Object.assign(handle, { setPointerCapture: vi.fn(), hasPointerCapture: vi.fn(() => false), releasePointerCapture: vi.fn() });
    const pointer = (type: string, clientX: number) => Object.assign(new Event(type, { bubbles: true, cancelable: true }), { clientX, pointerId: 3, button: 0 });
    handle.dispatchEvent(pointer('pointerdown', 300));
    expect(motion.gestureActive()).toBe(true);
    fixture.componentInstance.setResizePreview('section-text', 4);
    handle.dispatchEvent(pointer('pointerup', 300));
    fixture.detectChanges();
    expect(motion.gestureActive()).toBe(false);
    expect(motion.runs.every((run) => run.kind === 'instant')).toBe(true);
  });

  // Step 6b: a pointer resize's snaps and its rollback are the gesture itself: rendered at once through
  // `CanvasMotion.snap`, which slides the plates and the resized edge's chrome (never the wrappers).
  it('a pointer resize snaps through CanvasMotion.snap on the fast token, and Escape rolls back on the base token', async () => {
    const motion = new MotionStub();
    const { fixture, gateway } = await render({ motion, project: project({ projectLayoutMode: 'grid' }), sections: halves() });
    motion.runs.length = 0;
    const update = vi.spyOn(gateway.sections, 'update');
    const handle = query(fixture, '[data-section-id="section-text"] app-section-resize-handle [data-resize-handle]')!;
    Object.assign(handle, { setPointerCapture: vi.fn(), hasPointerCapture: vi.fn(() => false), releasePointerCapture: vi.fn() });
    const pointer = (type: string, clientX: number) => Object.assign(new Event(type, { bubbles: true, cancelable: true }), { clientX, pointerId: 4, button: 0 });
    handle.dispatchEvent(pointer('pointerdown', 300));
    fixture.detectChanges();
    fixture.componentInstance.setResizePreview('section-text', 8);
    expect(motion.snaps.map(({ pace }) => pace)).toEqual(['fast']);
    // Rendered at once: the snap is the gesture, not a change to hold or transition.
    expect(query(fixture, '[data-section-id="section-text"]')?.classList).toContain('section-canvas__item--span-8');
    expect(query(fixture, '[data-section-id="section-text"] [data-span-badge]')?.textContent?.trim()).toBe('8 of 12');
    const [placements] = motion.snaps.map((snap) => snap.placements);
    expect(placements!.map(({ item }) => item.dataset['sectionId'])).toEqual(['section-text', 'section-tasks']);
    expect(placements!.map(({ plate }) => plate.classList.contains('section-canvas__plate'))).toEqual([true, true]);
    expect(placements!.map(({ resized }) => resized === true)).toEqual([true, false]);
    // The resized edge's chrome: its handle's bar (not its target, which stays put for the next press) and its badge.
    expect(placements![0]!.edges!.map((edge) => edge.classList.contains('mark') || edge.hasAttribute('data-span-badge')))
      .toEqual([true, true]);
    // The other placement's bar follows its own plate.
    expect(placements![1]!.edges!.map((edge) => edge.className)).toEqual(['mark']);

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(motion.snaps.map(({ pace }) => pace)).toEqual(['fast', 'base']);
    expect(query(fixture, '[data-section-id="section-text"]')?.classList).toContain('section-canvas__item--span-6');
    expect(query(fixture, '[data-canvas-live-region]')?.textContent?.trim()).toBe('Resize cancelled.');
    expect(motion.gestureActive()).toBe(false);
    expect(motion.runs.filter((run) => run.kind !== 'instant')).toEqual([]);
    expect(update).not.toHaveBeenCalled();
  });

  // Design review round 3, item 1: Escape's rollback drops the dragging bar before the snap renders, and the card stays
  // raised until the rollback's animations have finished, so no sibling passes over the card that just shrank.
  it('Escape mid-drag: the bar is back at rest before the rollback renders, and the card stays raised until it ends', async () => {
    const motion = new MotionStub();
    const { fixture } = await render({ motion, project: project({ projectLayoutMode: 'grid' }), sections: halves() });
    const handle = query(fixture, '[data-section-id="section-text"] app-section-resize-handle [data-resize-handle]')!;
    Object.assign(handle, { setPointerCapture: vi.fn(), hasPointerCapture: vi.fn(() => false), releasePointerCapture: vi.fn() });
    const pointer = (type: string) => Object.assign(new Event(type, { bubbles: true, cancelable: true }), { clientX: 300, pointerId: 6, button: 0 });
    const card = () => query(fixture, '[data-section-id="section-text"]')!;
    handle.dispatchEvent(pointer('pointerdown'));
    fixture.detectChanges();
    expect(card().classList).toContain('section-canvas__item--raised');
    fixture.componentInstance.setResizePreview('section-text', 12);
    motion.snaps[0]!.finish();
    const dragging: boolean[] = [];
    motion.afterSnapRender = () => dragging.push(handle.classList.contains('is-dragging'));
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(dragging).toEqual([false]);
    expect(card().classList).not.toContain('section-canvas__item--resizing');
    expect(card().classList).toContain('section-canvas__item--raised');
    motion.snaps[1]!.finish();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(card().classList).not.toContain('section-canvas__item--raised');
  });

  it('a cancelled pointer (pointercancel) rolls back through the snap too', async () => {
    const motion = new MotionStub();
    const { fixture } = await render({ motion, project: project({ projectLayoutMode: 'grid' }), sections: halves() });
    const handle = query(fixture, '[data-section-id="section-text"] app-section-resize-handle [data-resize-handle]')!;
    Object.assign(handle, { setPointerCapture: vi.fn(), hasPointerCapture: vi.fn(() => false), releasePointerCapture: vi.fn() });
    const pointer = (type: string) => Object.assign(new Event(type, { bubbles: true, cancelable: true }), { clientX: 300, pointerId: 5, button: 0 });
    handle.dispatchEvent(pointer('pointerdown'));
    fixture.componentInstance.setResizePreview('section-text', 4);
    handle.dispatchEvent(pointer('pointercancel'));
    fixture.detectChanges();
    expect(motion.snaps.map(({ pace }) => pace)).toEqual(['fast', 'base']);
    expect(query(fixture, '[data-section-id="section-text"]')?.classList).toContain('section-canvas__item--span-6');
  });

  // Open question 6 (a) for a resize (step 6b): a refresh that arrives mid-resize is held until the release.
  it('with the real CanvasMotion, a change from elsewhere during a pointer resize is held until the release, then lands', async () => {
    const { fixture } = await render({ project: project({ projectLayoutMode: 'grid' }), sections: halves() });
    const store = fixture.debugElement.injector.get(ProjectPageStore);
    const handle = query(fixture, '[data-section-id="section-text"] app-section-resize-handle [data-resize-handle]')!;
    Object.assign(handle, { setPointerCapture: vi.fn(), hasPointerCapture: vi.fn(() => false), releasePointerCapture: vi.fn() });
    const pointer = (type: string) => Object.assign(new Event(type, { bubbles: true, cancelable: true }), { clientX: 300, pointerId: 6, button: 0 });
    handle.dispatchEvent(pointer('pointerdown'));
    fixture.detectChanges();
    // Elsewhere, mid-resize: the other placement's width.
    store.setColumnSpan('section-tasks' as SectionId, 12);
    fixture.detectChanges();
    expect(query(fixture, '[data-section-id="section-tasks"]')?.classList).toContain('section-canvas__item--span-6');
    // Released where it started: nothing to write, and the held change plays after the next render.
    handle.dispatchEvent(pointer('pointerup'));
    TestBed.inject(ApplicationRef).tick();
    fixture.detectChanges();
    expect(query(fixture, '[data-section-id="section-tasks"]')?.classList).toContain('section-canvas__item--span-12');
  });

  it('a release’s own width lands at once and carries a change held during the resize with it', async () => {
    const { fixture } = await render({ project: project({ projectLayoutMode: 'grid' }), sections: halves() });
    const store = fixture.debugElement.injector.get(ProjectPageStore);
    const handle = query(fixture, '[data-section-id="section-text"] app-section-resize-handle [data-resize-handle]')!;
    Object.assign(handle, { setPointerCapture: vi.fn(), hasPointerCapture: vi.fn(() => false), releasePointerCapture: vi.fn() });
    // A 1200 px track: a column and its gap are 101⅓ px.
    Object.assign(fixture.componentInstance, { measureCanvas: () => ({ trackWidth: 1200, columnGap: 16 }) });
    fixture.detectChanges();
    const pointer = (type: string, clientX: number) => Object.assign(new Event(type, { bubbles: true, cancelable: true }), { clientX, pointerId: 7, button: 0 });
    handle.dispatchEvent(pointer('pointerdown', 300));
    fixture.detectChanges();
    handle.dispatchEvent(pointer('pointermove', 97));
    fixture.detectChanges();
    expect(query(fixture, '[data-section-id="section-text"]')?.classList).toContain('section-canvas__item--span-4');
    store.setColumnSpan('section-tasks' as SectionId, 12);
    fixture.detectChanges();
    expect(query(fixture, '[data-section-id="section-tasks"]')?.classList).toContain('section-canvas__item--span-6');
    handle.dispatchEvent(pointer('pointerup', 97));
    fixture.detectChanges();
    expect(query(fixture, '[data-section-id="section-text"]')?.classList).toContain('section-canvas__item--span-4');
    expect(query(fixture, '[data-section-id="section-tasks"]')?.classList).toContain('section-canvas__item--span-12');
    expect(query(fixture, '[data-canvas-live-region]')?.textContent?.trim()).toMatch(/set to 4 of 12 columns\.$/);
  });

  it('Undo right after a pointer resize’s release is the person’s own change: a View Transition back, not held', async () => {
    const pending = signal<'undo' | 'redo' | null>(null);
    TestBed.configureTestingModule({ providers: [{ provide: ProjectHistoryStore, useValue: { readState: signal('ready'), retry: vi.fn(), transitionPending: pending } }] });
    const motion = new MotionStub();
    const { fixture } = await render({ motion, project: project({ projectLayoutMode: 'grid' }), sections: halves() });
    Object.assign(fixture.componentInstance, { measureCanvas: () => ({ trackWidth: 1200, columnGap: 16 }) });
    fixture.detectChanges();
    const handle = query(fixture, '[data-section-id="section-text"] app-section-resize-handle [data-resize-handle]')!;
    Object.assign(handle, { setPointerCapture: vi.fn(), hasPointerCapture: vi.fn(() => false), releasePointerCapture: vi.fn() });
    const pointer = (type: string, clientX: number) => Object.assign(new Event(type, { bubbles: true, cancelable: true }), { clientX, pointerId: 8, button: 0 });
    handle.dispatchEvent(pointer('pointerdown', 300));
    fixture.detectChanges();
    handle.dispatchEvent(pointer('pointermove', 97));
    fixture.detectChanges();
    handle.dispatchEvent(pointer('pointerup', 97));
    fixture.detectChanges();
    expect(query(fixture, '[data-section-id="section-text"]')?.classList).toContain('section-canvas__item--span-4');
    expect(motion.gestureActive()).toBe(false);
    motion.runs.length = 0;
    // The header's Undo, pressed from the keyboard: its step is in flight, then the store paints the old width.
    pending.set('undo');
    fixture.detectChanges();
    fixture.debugElement.injector.get(ProjectPageStore).setColumnSpan('section-text' as SectionId, 6);
    fixture.detectChanges();
    expect(motion.kinds()).toEqual(['discrete:base']);
    expect(query(fixture, '[data-section-id="section-text"]')?.classList).toContain('section-canvas__item--span-6');
  });

  it('each keyboard resize step goes through CanvasMotion as a discrete change on the fast token', async () => {
    const motion = new MotionStub();
    const { fixture } = await render({ motion, project: project({ projectLayoutMode: 'grid' }), sections: halves() });
    motion.runs.length = 0;
    motion.hold = true;
    const handle = query(fixture, '[data-section-id="section-text"] app-section-resize-handle [data-resize-handle]')!;
    handle.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(motion.kinds()).toEqual(['discrete:fast']);
    expect(query(fixture, '[data-section-id="section-text"]')?.classList).toContain('section-canvas__item--span-6');
    motion.release();
    expect(query(fixture, '[data-section-id="section-text"]')?.classList).toContain('section-canvas__item--span-8');
    expect(motion.gestureActive()).toBe(false);
  });

  it('the Width menu’s choice is a discrete change through the entry', async () => {
    const motion = new MotionStub();
    const { fixture } = await render({ motion, project: project({ projectLayoutMode: 'grid' }), sections: halves() });
    motion.runs.length = 0;
    const frame = fixture.debugElement.query(By.directive(ProjectSectionFrame));
    frame.triggerEventHandler('widthChosen', 4);
    fixture.detectChanges();
    expect(motion.kinds()).toEqual(['discrete:base']);
    expect(query(fixture, '[data-section-id="section-text"]')?.classList).toContain('section-canvas__item--span-4');
  });

  it('a keyboard move restores focus to the moved grip only after the transition’s update callback is done', async () => {
    const motion = new MotionStub();
    const { fixture } = await render({ motion });
    motion.runs.length = 0;
    motion.hold = true;
    const grip = query(fixture, '[data-section-id="section-text"] [data-section-drag-handle]')!;
    grip.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(motion.kinds()).toEqual(['discrete:base']);
    expect(ids(fixture)).toEqual(['section-text', 'section-tasks']);
    expect(document.activeElement).not.toBe(grip);

    motion.release();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(ids(fixture)).toEqual(['section-tasks', 'section-text']);
    expect(document.activeElement).toBe(query(fixture, '[data-section-id="section-text"] [data-section-drag-handle]'));
  });

  // Design review round 3d, must-fix 1: a width that folds or unfolds a narrow card's tools hides the control that had
  // focus (a container query); focus goes to the card's control that shows once the change is in the DOM.
  describe('a width change that folds or unfolds the card (design review round 3d)', () => {
    const grid = async () => {
      const motion = new MotionStub();
      const rendered = await render({ motion, project: project({ projectLayoutMode: 'grid' }), sections: halves() });
      motion.runs.length = 0;
      motion.hold = true;
      return { ...rendered, motion, card: query(rendered.fixture, '[data-section-id="section-text"]')! };
    };
    const choose = (fixture: Awaited<ReturnType<typeof render>>['fixture'], span: number) => {
      fixture.debugElement.query(By.directive(ProjectSectionFrame)).triggerEventHandler('widthChosen', span);
      fixture.detectChanges();
    };
    const settle = async (fixture: Awaited<ReturnType<typeof render>>['fixture'], motion: MotionStub) => {
      motion.release();
      await fixture.whenStable();
      fixture.detectChanges();
      await fixture.whenStable();
    };
    let restore: () => void = () => undefined;
    beforeEach(() => { restore = stubCheckVisibility(); });
    afterEach(() => restore());

    it('a narrowing from the Width tool that folds the card: its Section button takes focus', async () => {
      const { fixture, motion, card } = await grid();
      const tool = card.querySelector<HTMLElement>('[data-section-width]')!;
      tool.focus();
      choose(fixture, 4);
      for (const hidden of card.querySelectorAll<HTMLElement>('[role="toolbar"] > .tool:not(.section-frame__handle)')) hidden.style.display = 'none';
      await settle(fixture, motion);
      expect(document.activeElement).toBe(card.querySelector('.section-frame__folded-tools [data-section-menu-open]'));
    });

    it('a widening from the Section menu that unfolds the card: its Width tool takes focus', async () => {
      const { fixture, motion, card } = await grid();
      const opener = card.querySelector<HTMLElement>('.section-frame__folded-tools [data-section-menu-open]')!;
      opener.focus();
      choose(fixture, 8);
      card.querySelector<HTMLElement>('app-section-tools-menu.section-frame__folded-tools')!.style.display = 'none';
      await settle(fixture, motion);
      expect(document.activeElement).toBe(card.querySelector('[data-section-width]'));
    });

    it('leaves focus the person moved out of the card alone', async () => {
      const { fixture, motion, card } = await grid();
      const elsewhere = query(fixture, '[data-section-id="section-tasks"] [data-section-collapse]')!;
      card.querySelector<HTMLElement>('[data-section-width]')!.focus();
      choose(fixture, 4);
      elsewhere.focus();
      await settle(fixture, motion);
      expect(document.activeElement).toBe(elsewhere);
    });
  });

  // Design review round 3d, should-fix 2: a move from the Section menu returns focus to that card's Section button (the
  // menu-button pattern, as on touch), so the grip of a folded card does not become a tab stop; a grip's move keeps the grip.
  it('a Move down from the Section menu returns focus to the moved card’s Section button, not the grip', async () => {
    const restore = stubCheckVisibility();
    try {
      const { fixture } = await render();
      query(fixture, '[data-section-id="section-text"] .section-frame__folded-tools [data-section-menu-item="move-down"]')!.click();
      await fixture.whenStable();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(ids(fixture)).toEqual(['section-tasks', 'section-text']);
      const card = query(fixture, '[data-section-id="section-text"]')!;
      expect(document.activeElement).toBe(card.querySelector('.section-frame__folded-tools [data-section-menu-open]'));
      expect(card.querySelector<HTMLElement>('[data-section-drag-handle]')!.tabIndex).toBe(-1);
    } finally {
      restore();
    }
  });

  // Design review round 3 (accessibility, item 5): three ArrowDown presses while the first move is pending move the
  // card three places; the queued presses land as one write of their net move once the first has settled.
  it('move keys pressed while a move is pending are queued: three ArrowDowns move the card three places', async () => {
    const motion = new MotionStub();
    const { fixture, gateway } = await render({ motion, sections: [
      section('section-text', 'markdown', 0),
      section('section-tasks', 'task-list', 1),
      section('section-notes', 'markdown', 2),
      section('section-more', 'markdown', 3),
    ] });
    motion.runs.length = 0;
    motion.hold = true;
    const move = vi.spyOn(gateway.sections, 'move');
    const grip = query(fixture, '[data-section-id="section-text"] [data-section-drag-handle]')!;
    for (let press = 0; press < 3; press += 1) {
      grip.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
      fixture.detectChanges();
    }
    await fixture.whenStable();
    fixture.detectChanges();
    expect(move).toHaveBeenCalledTimes(1);
    motion.release();
    await fixture.whenStable();
    fixture.detectChanges();
    motion.release();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(move).toHaveBeenCalledTimes(2);
    expect(queryAll(fixture, '[data-section-canvas] > [data-section-item]').map((item) => item.dataset['sectionId']))
      .toEqual(['section-tasks', 'section-notes', 'section-more', 'section-text']);
    expect(query(fixture, '[data-canvas-live-region]')?.textContent?.trim()).toBe('Moved Markdown to position 4 of 4.');
    expect(document.activeElement).toBe(query(fixture, '[data-section-id="section-text"] [data-section-drag-handle]'));
  });

  it('an add or a remove lands at once; collapse and content changes do not go through motion', async () => {
    const motion = new MotionStub();
    const { fixture } = await render({ motion });
    motion.runs.length = 0;
    const store = fixture.debugElement.injector.get(ProjectPageStore);
    await store.setCollapsed('section-text' as SectionId, true);
    fixture.detectChanges();
    expect(motion.runs).toEqual([]);
    await fixture.componentInstance.removeSectionFromCanvas('section-text' as SectionId);
    fixture.detectChanges();
    expect(motion.kinds()).toEqual(['instant:base']);
    expect(ids(fixture)).toEqual(['section-tasks']);
  });

  it('derived values read the displayed copy: grid gaps follow the displayed spans', async () => {
    const motion = new MotionStub();
    const { fixture } = await render({ motion, project: project({ projectLayoutMode: 'grid' }), sections: [
      section('section-text', 'markdown', 0, { columnSpan: 12 }),
      section('section-tasks', 'task-list', 1, { columnSpan: 12 }),
    ] });
    motion.runs.length = 0;
    motion.hold = true;
    fixture.debugElement.query(By.directive(ProjectSectionFrame)).triggerEventHandler('widthChosen', 6);
    fixture.detectChanges();
    expect(queryAll(fixture, 'app-insertion-point[data-insertion-point="gap"]')).toHaveLength(0);
    motion.release();
    expect(queryAll(fixture, 'app-insertion-point[data-insertion-point="gap"]').length).toBeGreaterThan(0);
  });
});

/**
 * Slice 85.5 step 6a: pointer move. The preview is held inside the canvas (`cdkDragBoundary`) and, in flow, on the
 * vertical axis; each wrapper holds one plate (the card) that the grid's sort slides; nothing moves under a drag, so a
 * change from elsewhere is held until it ends; the drop says where the placement went.
 */
describe('ProjectCanvas — pointer move (Slice 85.5, step 6a)', () => {
  const ids = (fixture: Awaited<ReturnType<typeof render>>['fixture']) =>
    queryAll(fixture, '[data-section-canvas] > [data-section-item]').map((item) => item.dataset['sectionId']);
  const drags = (fixture: Awaited<ReturnType<typeof render>>['fixture']) =>
    fixture.debugElement.queryAll(By.css('[data-section-canvas] > .section-canvas__item')).map((element) => element.injector.get(CdkDrag));
  const halves = () => [
    section('section-text', 'markdown', 0, { columnSpan: 6 }),
    section('section-tasks', 'task-list', 1, { columnSpan: 6 }),
  ];

  it('holds the preview inside the canvas’s width, unbounded down and up, and on the vertical axis in flow only', async () => {
    const { fixture } = await render({ sections: halves() });
    const canvas = query(fixture, '[data-section-canvas]')!;
    canvas.getBoundingClientRect = () => new DOMRect(200, 300, 900, 400);
    // CDK sorts by the clamped point, so a boundary at the canvas's bottom would keep a tall card's grip out of a
    // short last placement: the block axis is left free (the pointer, and autoscroll, bound it).
    for (const drag of drags(fixture)) {
      const bounds = (drag.boundaryElement as { nativeElement: HTMLElement }).nativeElement.getBoundingClientRect();
      expect([bounds.left, bounds.right, bounds.width]).toEqual([200, 1100, 900]);
      expect(bounds.top).toBeLessThan(-100_000);
      expect(bounds.bottom).toBeGreaterThan(100_000);
    }
    expect(drags(fixture).map((drag) => drag.lockAxis)).toEqual(['y', 'y']);
    fixture.componentRef.setInput('projectLayoutMode', 'grid');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(drags(fixture).map((drag) => drag.lockAxis)).toEqual([null, null]);
  });

  it('gives CDK a boundary that is a node, so a scroll during a drag (autoscroll, the wheel) keeps the preview under the pointer', async () => {
    const { fixture } = await render({ sections: halves() });
    // CDK's `_updateOnScroll` asks `scrolled.contains(boundary)` on every scroll of a drag; a non-node threw there,
    // before the pickup point took the scroll, so the lifted card drifted from the pointer.
    for (const drag of drags(fixture)) {
      const bounds = (drag.boundaryElement as { nativeElement: HTMLElement }).nativeElement;
      expect(bounds).toBeInstanceOf(Node);
      expect(() => document.documentElement.contains(bounds)).not.toThrow();
      expect(document.documentElement.contains(bounds)).toBe(false);
    }
  });

  it('gives each wrapper one plate, the card, which the grid’s sort slides', async () => {
    const { fixture } = await render({ shortcuts: [] });
    for (const wrapper of queryAll(fixture, '[data-section-canvas] > .section-canvas__item')) {
      const plates = wrapper.querySelectorAll(':scope > .section-canvas__plate');
      expect(plates).toHaveLength(1);
      expect(plates[0]!.matches('app-project-section-frame, app-shortcut-frame, section.unknown-section')).toBe(true);
    }
  });

  it('in grid a sort slides the plates from where they were; flow leaves its sort to CSS', async () => {
    const motion = new MotionStub();
    const { fixture } = await render({ motion, project: project({ projectLayoutMode: 'grid' }), sections: halves() });
    const canvas = fixture.componentInstance;
    canvas.dragStarted();
    expect(motion.tracked).toHaveLength(1);
    expect(motion.tracked[0]).toEqual(queryAll(fixture, '[data-section-canvas] > .section-canvas__item'));
    canvas.sorted();
    expect(motion.slides).toHaveLength(1);
    expect(motion.slides[0]!.map(({ item, plate }) => [item.dataset['sectionId'], plate.tagName.toLowerCase()])).toEqual([
      ['section-text', 'app-project-section-frame'],
      ['section-tasks', 'app-project-section-frame'],
    ]);
    canvas.dragEnded();
    expect(motion.sortsEnded).toBe(1);

    fixture.componentRef.setInput('projectLayoutMode', 'flow');
    fixture.detectChanges();
    canvas.dragStarted();
    canvas.sorted();
    canvas.dragEnded();
    expect(motion.tracked).toHaveLength(1);
    expect(motion.slides).toHaveLength(1);
  });

  it('a change from elsewhere during a drag goes to CanvasMotion as one, not at once (CanvasMotion holds it)', async () => {
    const motion = new MotionStub();
    const { fixture } = await render({ motion, sections: halves() });
    motion.runs.length = 0;
    fixture.componentInstance.dragStarted();
    fixture.componentRef.setInput('projectLayoutMode', 'grid');
    fixture.detectChanges();
    expect(motion.kinds()).toEqual(['elsewhere:slow']);
    fixture.componentInstance.dragEnded();
  });

  it('with the real CanvasMotion, the change is held until the drag ends, then lands', async () => {
    const { fixture } = await render({ sections: halves() });
    const canvasClass = () => query(fixture, '[data-section-canvas]')!.classList;
    fixture.componentInstance.dragStarted();
    fixture.componentRef.setInput('projectLayoutMode', 'grid');
    fixture.detectChanges();
    expect(canvasClass()).toContain('section-canvas--flow');
    fixture.componentInstance.dragEnded();
    TestBed.inject(ApplicationRef).tick();
    fixture.detectChanges();
    expect(canvasClass()).toContain('section-canvas--grid');
  });

  it('a drop’s own order lands at once even with a change held, and says where the placement went', async () => {
    const { fixture } = await render({ project: project({ projectLayoutMode: 'grid' }), sections: halves() });
    const store = fixture.debugElement.injector.get(ProjectPageStore);
    fixture.componentInstance.dragStarted();
    // Elsewhere, during the drag: a width change.
    store.setColumnSpan('section-tasks' as SectionId, 12);
    fixture.detectChanges();
    expect(query(fixture, '[data-section-id="section-tasks"]')?.classList).toContain('section-canvas__item--span-6');
    fixture.componentInstance.dragEnded();
    const dropped = fixture.componentInstance.drop({ previousIndex: 0, currentIndex: 1, item: { data: { kind: 'section', id: 'section-text' } } } as never);
    fixture.detectChanges();
    expect(ids(fixture)).toEqual(['section-tasks', 'section-text']);
    expect(query(fixture, '[data-section-id="section-tasks"]')?.classList).toContain('section-canvas__item--span-12');
    await dropped;
    fixture.detectChanges();
    expect(query(fixture, '[data-canvas-live-region]')?.textContent?.trim()).toMatch(/^Moved .+ to position 2 of 2\.$/);
  });

  // Step 9 review: CDK's indices count the displayed order, which a change held during the drag leaves behind the
  // store's. The drop keeps the neighbour it showed: moved down, it lands after the card it was dropped after.
  it('a drop under a held reorder lands next to the card it was dropped beside, in the store’s order', async () => {
    const { fixture, gateway } = await render({ sections: [
      section('section-text', 'markdown', 0), section('section-tasks', 'task-list', 1), section('section-notes', 'markdown', 2),
    ] });
    const store = fixture.debugElement.injector.get(ProjectPageStore);
    const move = vi.spyOn(gateway.sections, 'move');
    fixture.componentInstance.dragStarted();
    // Elsewhere, during the drag: the third card moves to the top. The screen holds the old order.
    void store.moveSection('section-notes' as SectionId, 0);
    fixture.detectChanges();
    expect(ids(fixture)).toEqual(['section-text', 'section-tasks', 'section-notes']);
    fixture.componentInstance.dragEnded();
    // The second card dropped last, after section-notes as the screen showed it: in the store's order, after
    // section-notes (position 1), not at index 2, where it already was (no write at all).
    const dropped = fixture.componentInstance.drop({ previousIndex: 1, currentIndex: 2, item: { data: { kind: 'section', id: 'section-tasks' } } } as never);
    fixture.detectChanges();
    expect(move.mock.calls.at(-1)).toEqual(['section-tasks', { position: 1 }]);
    expect(ids(fixture)).toEqual(['section-notes', 'section-tasks', 'section-text']);
    await dropped;
    fixture.detectChanges();
    expect(query(fixture, '[data-canvas-live-region]')?.textContent?.trim()).toMatch(/^Moved .+ to position 2 of 3\.$/);
  });

  it('the lifted preview is a picture of the card: hidden from assistive technology and inert', async () => {
    const { fixture } = await render({ sections: halves() });
    // CDK appends its clone, grip and all, to the document before the drag starts.
    const preview = document.createElement('div');
    preview.className = 'section-canvas__item cdk-drag-preview';
    document.body.append(preview);
    fixture.componentInstance.dragStarted();
    expect(preview.getAttribute('aria-hidden')).toBe('true');
    expect(preview.hasAttribute('inert')).toBe(true);
    fixture.componentInstance.dragEnded();
    preview.remove();
  });

  it('a drop where it started writes nothing and says nothing', async () => {
    const { fixture, gateway } = await render({ sections: halves() });
    const move = vi.spyOn(gateway.sections, 'move');
    await fixture.componentInstance.drop({ previousIndex: 1, currentIndex: 1, item: { data: { kind: 'section', id: 'section-tasks' } } } as never);
    fixture.detectChanges();
    expect(move).not.toHaveBeenCalled();
    expect(query(fixture, '[data-canvas-live-region]')?.textContent?.trim()).toBe('');
  });

  // CDK takes the dragged wrapper out of the list until its drop settles; a key move then would re-render the order
  // under it. The grip's key move waits for the settle to end (a pointer gesture is one move at a time).
  it('a key move while a drag or its settle runs writes nothing', async () => {
    const motion = new MotionStub();
    const { fixture, gateway } = await render({ motion, sections: halves() });
    const move = vi.spyOn(gateway.sections, 'move');
    fixture.componentInstance.dragStarted();
    await fixture.componentInstance.moveWithKeyboard('section-text', 'next');
    expect(move).not.toHaveBeenCalled();
    fixture.componentInstance.dragEnded();
    await fixture.componentInstance.moveWithKeyboard('section-text', 'next');
    expect(move).toHaveBeenCalledTimes(1);
  });
});

/**
 * Slice 85.5 step 3: the layout picker in a canvas bar at the canvas's top right (Open questions 1, 2, 7 (a)). It
 * shows the stored choice, hands a choice to the shell's callback, is disabled with its reason on a read-only page,
 * is not tied to a complete order, and is absent with the flag off and below 48rem.
 */
describe('ProjectCanvas — the layout picker (Slice 85.5, §27, §28)', () => {
  const picker = (fixture: Awaited<ReturnType<typeof render>>['fixture']) => query(fixture, '[data-canvas-bar] app-layout-picker');
  const segment = (fixture: Awaited<ReturnType<typeof render>>['fixture'], mode: string) =>
    query(fixture, `[data-canvas-bar] [data-layout-option="${mode}"]`);

  it('sits in the canvas bar before the canvas, showing the stored choice, and hands a choice to the shell', async () => {
    const { fixture } = await render({ project: project({ projectLayoutMode: 'grid' }) });
    const chosen: string[] = [];
    fixture.componentRef.setInput('onLayoutModeChange', (mode: string) => chosen.push(mode));
    fixture.detectChanges();

    const bar = query(fixture, '[data-canvas-bar]')!;
    expect(bar.nextElementSibling).toBe(query(fixture, '[data-section-canvas]'));
    expect(picker(fixture)).not.toBeNull();
    expect(segment(fixture, 'grid')?.getAttribute('aria-pressed')).toBe('true');
    segment(fixture, 'flow')!.click();
    expect(chosen).toEqual(['flow']);
  });

  // Design review round 3 (accessibility, nit 10): a choice made with the pointer is said in the canvas's live region;
  // a keyboard choice is heard as the focused segment's pressed state.
  it('says a pointer choice in the live region, "Layout set to grid."', async () => {
    const { fixture } = await render();
    fixture.componentRef.setInput('onLayoutModeChange', (mode: string) => fixture.componentRef.setInput('projectLayoutMode', mode));
    fixture.detectChanges();
    segment(fixture, 'grid')!.click();
    fixture.detectChanges();
    expect(query(fixture, '[data-canvas-live-region]')?.textContent?.trim()).toBe('Layout set to grid.');
  });

  // Design review round 3 (visual item 11): the picker fades with the header tools while a resize runs.
  it('fades the canvas bar while a resize runs', async () => {
    const { fixture } = await render();
    const placement = fixture.componentInstance.displayedPlacements()[0]!;
    fixture.componentInstance.startResize(placement, 'keyboard');
    fixture.detectChanges();
    expect(query(fixture, '[data-canvas-bar]')?.classList).toContain('canvas-bar--resizing');
    fixture.componentInstance.cancelResize(placement);
    fixture.detectChanges();
    expect(query(fixture, '[data-canvas-bar]')?.classList).not.toContain('canvas-bar--resizing');
  });

  it('follows the shell’s mode as soon as it is handed a new one', async () => {
    const { fixture } = await render();
    fixture.componentRef.setInput('projectLayoutMode', 'grid');
    fixture.detectChanges();
    expect(segment(fixture, 'grid')?.getAttribute('aria-pressed')).toBe('true');
    expect(query(fixture, '[data-section-canvas]')?.classList).toContain('section-canvas--grid');
  });

  it('is there on an empty canvas', async () => {
    const { fixture } = await render({ sections: [] });
    expect(picker(fixture)).not.toBeNull();
  });

  it('stays enabled while the combined order is incomplete (a layout write names no placement)', async () => {
    const { fixture } = await render({ shortcutsAllowed: true, failOn: {
      'shortcuts.list': new GatewayError('unreachable', 0, 'Shortcut read failed'),
    } });
    expect(fixture.componentInstance.layoutEditable()).toBe(false);
    expect(segment(fixture, 'grid')?.hasAttribute('aria-disabled')).toBe(false);
  });

  it('is present and aria-disabled with its reason on a read-only page', async () => {
    const { fixture } = await render({ readOnly: true });
    const chosen: string[] = [];
    fixture.componentRef.setInput('onLayoutModeChange', (mode: string) => chosen.push(mode));
    fixture.detectChanges();
    expect(segment(fixture, 'grid')?.getAttribute('aria-disabled')).toBe('true');
    segment(fixture, 'grid')!.click();
    expect(chosen).toEqual([]);
  });

  it('is absent with the gridProjectLayout flag off', async () => {
    const { fixture } = await render();
    TestBed.inject(PrototypeSettings).setFlag('gridProjectLayout', false);
    fixture.detectChanges();
    expect(query(fixture, '[data-canvas-bar]')).toBeNull();
    expect(query(fixture, 'app-layout-picker')).toBeNull();
  });

  it('is absent below 48rem', async () => {
    const original = globalThis.matchMedia;
    Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: (query: string) => ({
      matches: query.includes('max-width: 48rem'), media: query, addEventListener: () => {}, removeEventListener: () => {},
    }) });
    try {
      const { fixture } = await render();
      expect(query(fixture, '[data-canvas-bar]')).toBeNull();
    } finally {
      Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: original });
    }
  });
});

/**
 * Slice 85.5, a post-Gate-2 change (Tyler, 2026-12-15: "force flow layout only on mobile"): on a flow-only viewport (at
 * or below 48rem, or a coarse primary pointer in portrait) the canvas shows flow whatever the project stores, with no
 * picker and no width tools; a rotation switches it live, at once, writing nothing.
 */
describe('ProjectCanvas — flow only on mobile (Slice 85.5, post-Gate-2)', () => {
  const halves = () => [
    section('section-text', 'markdown', 0, { columnSpan: 6 }),
    section('section-tasks', 'task-list', 1, { columnSpan: 6 }),
  ];
  const original = globalThis.matchMedia;
  let flowOnlyNow = false;
  const listeners = new Set<(event: { matches: boolean }) => void>();
  /** Turns the device: the flow-only query's answer changes and its listeners hear it. */
  const rotate = (flowOnly: boolean) => {
    flowOnlyNow = flowOnly;
    for (const listener of listeners) listener({ matches: flowOnly });
  };
  let restoreVisibility: () => void = () => undefined;
  beforeEach(() => {
    flowOnlyNow = false;
    listeners.clear();
    restoreVisibility = stubCheckVisibility();
    Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: (media: string) => ({
      matches: media === FLOW_ONLY_QUERY ? flowOnlyNow : false,
      media,
      addEventListener: (_: string, listener: (event: { matches: boolean }) => void) => { if (media === FLOW_ONLY_QUERY) listeners.add(listener); },
      removeEventListener: (_: string, listener: (event: { matches: boolean }) => void) => listeners.delete(listener),
    }) });
  });
  afterEach(() => {
    Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: original });
    restoreVisibility();
  });
  const writes = (gateway: FakeWorkManagerGateway) =>
    gateway.calls.filter((call) => call.method === 'projects.update' || call.method === 'sections.update');

  it('shows a grid project as flow, at full width, with no picker and no Width tool, and writes nothing', async () => {
    flowOnlyNow = true;
    const { fixture, gateway } = await render({ project: project({ projectLayoutMode: 'grid' }), sections: halves() });
    const canvas = query(fixture, '[data-section-canvas]')!;
    expect(canvas.classList).toContain('section-canvas--flow');
    expect(canvas.classList).toContain('section-canvas--flow-only');
    expect(canvas.classList).not.toContain('section-canvas--grid');
    expect(query(fixture, '[data-canvas-bar]')).toBeNull();
    expect(query(fixture, '[data-section-width]')).toBeNull();
    expect(fixture.componentInstance.widthMode()).toBeNull();
    expect(writes(gateway)).toEqual([]);
  });

  it('keeps a grid project as grid where the viewport allows it', async () => {
    const { fixture } = await render({ project: project({ projectLayoutMode: 'grid' }), sections: halves() });
    const canvas = query(fixture, '[data-section-canvas]')!;
    expect(canvas.classList).toContain('section-canvas--grid');
    expect(canvas.classList).not.toContain('section-canvas--flow-only');
    expect(query(fixture, '[data-canvas-bar]')).not.toBeNull();
    expect(fixture.componentInstance.widthMode()).toBe('grid');
  });

  it('switches the display live on a rotation, at once (no View Transition or FLIP), writing nothing', async () => {
    const motion = new MotionStub();
    const { fixture, gateway } = await render({ motion, project: project({ projectLayoutMode: 'grid' }), sections: halves() });
    motion.runs.length = 0;
    rotate(true);
    fixture.detectChanges();
    expect(query(fixture, '[data-section-canvas]')!.classList).toContain('section-canvas--flow');
    expect(motion.runs.map((run) => run.kind)).toEqual(['instant']);
    rotate(false);
    fixture.detectChanges();
    expect(query(fixture, '[data-section-canvas]')!.classList).toContain('section-canvas--grid');
    expect(motion.runs.map((run) => run.kind)).toEqual(['instant', 'instant']);
    expect(writes(gateway)).toEqual([]);
  });

  it('a rotation that hides the focused picker moves focus to the first card’s first tool', async () => {
    const { fixture } = await render({ project: project({ projectLayoutMode: 'grid' }), sections: halves() });
    query(fixture, '[data-canvas-bar] [data-layout-option="grid"]')!.focus();
    rotate(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(query(fixture, '[data-section-id="section-text"] [data-section-drag-handle]'));
  });

  it('a rotation that hides a focused Width tool moves focus to that card’s tool that shows', async () => {
    const { fixture } = await render({ project: project({ projectLayoutMode: 'grid' }), sections: halves() });
    const card = query(fixture, '[data-section-id="section-tasks"]')!;
    card.querySelector<HTMLElement>('app-section-tools-menu.section-frame__folded-tools')!.style.display = 'none';
    card.querySelector<HTMLElement>('[data-section-width]')!.focus();
    rotate(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(card.querySelector('[data-section-drag-handle]'));
  });

  it('leaves focus that still shows where it is', async () => {
    const { fixture } = await render({ project: project({ projectLayoutMode: 'grid' }), sections: halves() });
    const grip = query(fixture, '[data-section-id="section-tasks"] [data-section-drag-handle]')!;
    grip.focus();
    rotate(true);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.activeElement).toBe(grip);
  });

  it('moves in reading order, said as a position, while a stored grid shows as flow', async () => {
    flowOnlyNow = true;
    const { fixture, gateway } = await render({ project: project({ projectLayoutMode: 'grid' }), sections: halves() });
    await fixture.componentInstance.moveWithKeyboard('section-text', 'next');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(gateway.argumentTo('sections.move')).toEqual({ id: 'section-text', input: { position: 1 } });
    expect(query(fixture, '[data-canvas-live-region]')?.textContent).toContain('Moved Markdown to position 2 of 2');
    expect(gateway.calls.some((call) => call.method === 'projects.update')).toBe(false);
  });
});

describe('ProjectCanvas — read-only (Slice 79, §26, §31)', () => {
  it('renders no insertion points, end add, drag or resize, and passes readOnly to every frame', async () => {
    const { fixture } = await render({
      readOnly: true,
      project: project({ projectLayoutMode: 'grid' }),
      shortcutsAllowed: true,
      shortcuts: [shortcut('shortcut-a', 2)],
      sections: [
        section('section-text', 'markdown', 0, { columnSpan: 6 }),
        section('section-tasks', 'task-list', 1),
        section('section-unknown', 'unknown-future-type', 3),
      ],
    });
    await completeDeferredBlocks(fixture);

    expect(queryAll(fixture, '[data-section-frame]')).toHaveLength(2);
    expect(queryAll(fixture, '[data-shortcut-frame]')).toHaveLength(1);
    expect(queryAll(fixture, 'app-insertion-point')).toHaveLength(0);
    expect(query(fixture, '[data-canvas-add]')).toBeNull();
    expect(queryAll(fixture, 'app-section-resize-handle')).toHaveLength(0);
    expect(fixture.debugElement.queryAll(By.directive(CdkDrag)).every((drag) => drag.injector.get(CdkDrag).disabled)).toBe(true);
    for (const hook of ['[data-section-drag-handle]', '[data-section-remove]', '[data-section-title-edit]', '[data-section-config]', '[data-shortcut-drag-handle]', '[data-shortcut-remove]', '[data-unknown-section-drag-handle]', '[data-unknown-section-remove]']) {
      expect(queryAll(fixture, hook), hook).toHaveLength(0);
    }
    expect(fixture.debugElement.queryAll(By.directive(ProjectSectionFrame)).every((frame) => frame.componentInstance.readOnly())).toBe(true);
    expect(fixture.debugElement.query(By.directive(ShortcutFrame)).componentInstance.readOnly()).toBe(true);
    // The unknown section still says what it is.
    expect(query(fixture, '[data-unknown-section]')?.textContent).toContain('unknown-future-type');
    // Inside sections, the content's own readOnly hides quick-add.
    expect(query(fixture, '[data-quick-create]')).toBeNull();
  });

  it('makes no move and opens no creation from the keyboard paths', async () => {
    const { fixture, gateway } = await render({ readOnly: true });
    const before = gateway.calls.length;

    await fixture.componentInstance.moveWithKeyboard('section-text', 'next');
    fixture.componentInstance.openCreate({ kind: 'end', beforeId: null, columnSpan: 12 });
    fixture.detectChanges();

    expect(gateway.calls.slice(before)).toEqual([]);
    expect(fixture.componentInstance.createDialogOpen()).toBe(false);
  });

  // Slice 85.2 R21: a refused removal would be refused again, so the toast offers no Retry remove.
  it('offers no Retry remove after a refused removal, and says it was refused', async () => {
    const { fixture, gateway } = await render();
    gateway.sections.remove = async () => { throw new GatewayError('rule_violation', 409, 'project "project-a" is archived'); };
    query(fixture, '[data-section-id="section-tasks"] [data-section-remove]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(query(fixture, '[data-toast] .toast__message')?.textContent)
      .toMatch(/^Couldn’t remove the .+ section\. The project’s rules don’t allow it, so trying again won’t change it\.$/);
    expect(query(fixture, '[data-retry-remove]')).toBeNull();
    expect(query(fixture, '[data-toast-dismiss]')).not.toBeNull();
  });

  it('withdraws a failed removal’s Retry remove when the page turns read-only, and retrying writes nothing', async () => {
    const { fixture, gateway } = await render();
    gateway.sections.remove = async () => { throw new GatewayError('unreachable', 0, 'Task removal response was lost'); };
    query(fixture, '[data-section-id="section-tasks"] [data-section-remove]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(query(fixture, '[data-retry-remove]')).not.toBeNull();

    // Archived elsewhere: the shell turns the page read-only while the toast is still open.
    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();
    const before = gateway.calls.length;
    expect(query(fixture, '[data-retry-remove]')).toBeNull();
    fixture.componentInstance.retryFailedRemoval();
    await fixture.whenStable();
    expect(gateway.calls.slice(before)).toEqual([]);
  });

  it('says "This page has no sections." on an archived empty canvas, with no add action', async () => {
    const { fixture } = await render({ readOnly: true, sections: [] });

    expect(query(fixture, '[data-empty-canvas]')?.textContent?.trim()).toBe('This page has no sections.');
    expect(query(fixture, '[data-empty-canvas-add]')).toBeNull();
    expect(query(fixture, '[data-canvas-add]')).toBeNull();
  });

  it('keeps every write affordance when live', async () => {
    const { fixture } = await render({ readOnly: false });
    await completeDeferredBlocks(fixture);

    expect(queryAll(fixture, 'app-insertion-point').length).toBeGreaterThan(0);
    expect(query(fixture, '[data-canvas-add]')).not.toBeNull();
    expect(queryAll(fixture, 'app-section-resize-handle').length).toBeGreaterThan(0);
    expect(fixture.debugElement.queryAll(By.directive(CdkDrag)).some((drag) => drag.injector.get(CdkDrag).disabled)).toBe(false);
    expect(queryAll(fixture, '[data-section-drag-handle]')).toHaveLength(2);
  });
});

describe('ProjectCanvas — Archive boundary (§31, §32)', () => {
  it('does not render a page-local archive region, even when an archived section is returned', async () => {
    const { fixture } = await render({
      sections: [section('section-text', 'markdown', 0), section('section-backlog', 'task-list', 2, { archivedAt: AT })],
    });

    expect(query(fixture, '[data-archived-region]')).toBeNull();
  });
});

/**
 * §34's Todos rows link to the container that owns them, so a canvas has to be able to arrive at
 * one: `/projects/:id/pages/home#section-<id>`. The router's global anchor scrolling cannot do
 * this — the app scrolls its own region, and the section may not have loaded, or may be collapsed.
 */
describe('ProjectCanvas — arriving at a container (§27, §34)', () => {
  const frameFor = (fixture: Awaited<ReturnType<typeof render>>['fixture'], id: string) =>
    queryAll(fixture, '[data-section-item]').find((item) => item.dataset['sectionId'] === id)!;

  it('waits for the section to load, then focuses its heading', async () => {
    const sectionsGate = deferred<void>();
    const { fixture } = await render({ fragment: new BehaviorSubject<string | null>('section-section-tasks'), sectionsGate });
    // Nothing to focus yet, and nothing claimed to be missing while the read is in flight.
    expect(query(fixture, '[data-section-target-missing]')).toBeNull();

    sectionsGate.resolve();
    await fixture.whenStable();
    fixture.detectChanges();

    const heading = frameFor(fixture, 'section-tasks').querySelector('[data-section-title]');
    expect(document.activeElement).toBe(heading);
    expect(frameFor(fixture, 'section-tasks').getAttribute('id')).toBe('section-section-tasks');
  });

  it('opens a collapsed target for the visit, and writes nothing to get there', async () => {
    const { fixture, gateway } = await render({
      sections: [section('section-text', 'markdown', 0), section('section-tasks', 'task-list', 1, { collapsed: true })],
      fragment: new BehaviorSubject<string | null>('section-section-tasks'),
    });

    const frame = frameFor(fixture, 'section-tasks');
    expect(frame.querySelector('[data-section-content]')).not.toBeNull();
    expect(frame.querySelector('[data-section-collapse]')!.getAttribute('aria-expanded')).toBe('true');
    // Arrival is a read: no layout was persisted to open it.
    expect(gateway.calls.some(({ method }) => method === 'sections.update')).toBe(false);
  });

  it('releases the transient open state when the reader collapses that container', async () => {
    const { fixture, gateway } = await render({
      sections: [section('section-tasks', 'task-list', 0, { collapsed: true })],
      fragment: new BehaviorSubject<string | null>('section-section-tasks'),
    });

    (frameFor(fixture, 'section-tasks').querySelector('[data-section-collapse]') as HTMLElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(frameFor(fixture, 'section-tasks').querySelector('[data-section-content]')).toBeNull();
    // The ordinary canonical operation, not a second collapse mechanism.
    expect(gateway.calls.some(({ method }) => method === 'sections.update')).toBe(true);
  });

  it('follows a second target and forgets the first', async () => {
    const fragment = new BehaviorSubject<string | null>('section-section-tasks');
    const { fixture } = await render({ fragment });

    fragment.next('section-section-text');
    await fixture.whenStable();
    fixture.detectChanges();

    expect(document.activeElement).toBe(frameFor(fixture, 'section-text').querySelector('[data-section-title]'));
  });

  it('leaves the canvas usable when the fragment names nothing on this page', async () => {
    for (const fragment of ['section-section-gone', 'section-"]:not(*)', 'notes']) {
      TestBed.resetTestingModule();
      const { fixture } = await render({ fragment: new BehaviorSubject<string | null>(fragment) });

      // Every section still rendered; only a fragment that *looks* like a target says anything.
      expect(queryAll(fixture, '[data-section-frame]')).toHaveLength(2);
      expect(query(fixture, '[data-section-target-missing]') === null).toBe(!fragment.startsWith('section-'));
    }
  });
});

/**
 * Slice 82.1, R2.2–R2.3: a task link (`?task=`) hands its task to the section's list, which marks and
 * focuses the row; the canvas only expands the section, and takes the heading on `missing` or
 * `unavailable`.
 */
describe('ProjectCanvas — arriving at a task (Slice 82.1)', () => {
  const frameFor = (fixture: Awaited<ReturnType<typeof render>>['fixture'], id: string) =>
    queryAll(fixture, '[data-section-item]').find((item) => item.dataset['sectionId'] === id)!;
  const settle = async (fixture: Awaited<ReturnType<typeof render>>['fixture']) => {
    for (let i = 0; i < 3; i += 1) { await fixture.whenStable(); fixture.detectChanges(); }
  };
  const arrive = async (taskId: string, options: Parameters<typeof render>[0] = {}) => {
    const task$ = new BehaviorSubject<string | null>(taskId);
    const fragment = new BehaviorSubject<string | null>('section-section-tasks');
    const result = await render({ fragment, task: task$, ...options });
    await settle(result.fixture);
    return { ...result, task$, fragment };
  };

  it('found: expands without focusing the heading, and the list marks and focuses the row', async () => {
    const { fixture } = await arrive('task-2', {
      sections: [section('section-text', 'markdown', 0), section('section-tasks', 'task-list', 1, { collapsed: true })],
    });
    const frame = frameFor(fixture, 'section-tasks');
    const row = frame.querySelector('[data-task-row][data-task-id="task-2"]')!;
    expect(frame.querySelector('[data-section-content]')).not.toBeNull();
    expect(row.hasAttribute('data-task-arrived')).toBe(true);
    expect(document.activeElement).toBe(row.querySelector('[data-task-title]'));
    expect(frame.querySelector('[data-section-arrival-note]')).toBeNull();
    // Arrival never selects or opens the drawer (Open question 2 (a)).
    expect(frame.querySelector('[data-task-drawer]')).toBeNull();
  });

  it('missing: the heading takes focus and the frame says the task is not in this list', async () => {
    const { fixture } = await arrive('task-gone');
    const frame = frameFor(fixture, 'section-tasks');
    const heading = frame.querySelector<HTMLElement>('[data-section-title]')!;
    const note = frame.querySelector<HTMLElement>('[data-section-arrival-note]')!;
    expect(note.textContent?.trim()).toBe('The task this link points at isn’t in this list any more.');
    expect(note.getAttribute('role')).toBe('status');
    expect(heading.getAttribute('aria-describedby')).toBe(note.id);
    expect(document.activeElement).toBe(heading);
    expect(frame.querySelector('[data-task-arrived]')).toBeNull();
  });

  it('unavailable: the heading takes focus and no task sentence is added', async () => {
    const { fixture } = await arrive('task-1', { failOn: { 'tasks.list': new GatewayError('unreachable', 0, 'offline') } });
    const frame = frameFor(fixture, 'section-tasks');
    expect(document.activeElement).toBe(frame.querySelector('[data-section-title]'));
    expect(frame.querySelector('[data-section-arrival-note]')).toBeNull();
  });

  it('a stale key and a report after destroy are ignored', async () => {
    const { fixture } = await arrive('task-1');
    const canvas = fixture.componentInstance;
    const before = document.activeElement;
    canvas.reportArrival('page-project-a:section-tasks:task-other', 'missing');
    await settle(fixture);
    expect(query(fixture, '[data-section-arrival-note]')).toBeNull();
    expect(document.activeElement).toBe(before);
    fixture.destroy();
    expect(() => canvas.reportArrival('page-project-a:section-tasks:task-1', 'missing')).not.toThrow();
  });

  it('a second link to another task in the same section re-runs arrival; the same key does not', async () => {
    const { fixture, task$ } = await arrive('task-1');
    const frame = () => frameFor(fixture, 'section-tasks');
    expect(frame().querySelector('[data-task-id="task-1"]')!.hasAttribute('data-task-arrived')).toBe(true);
    task$.next('task-2');
    await settle(fixture);
    expect(frame().querySelector('[data-task-id="task-1"]')!.hasAttribute('data-task-arrived')).toBe(false);
    expect(frame().querySelector('[data-task-id="task-2"]')!.hasAttribute('data-task-arrived')).toBe(true);
    (document.activeElement as HTMLElement).blur();
    task$.next('task-2');
    await settle(fixture);
    expect(document.activeElement).toBe(document.body);
  });

  it('a target that goes and comes back under the same link does not replay the arrival', async () => {
    const { fixture, fragment } = await arrive('task-1');
    const frame = () => frameFor(fixture, 'section-tasks');
    (document.activeElement as HTMLElement).blur();
    fragment.next(null);
    await settle(fixture);
    fragment.next('section-section-tasks');
    await settle(fixture);
    expect(frame().querySelector('[data-task-arrived]')).toBeNull();
    expect(document.activeElement).toBe(document.body);
  });

  it('after found, a collapse then expand does not mark, focus or scroll again', async () => {
    const { fixture } = await arrive('task-1');
    const toggle = () => (frameFor(fixture, 'section-tasks').querySelector('[data-section-collapse]') as HTMLElement).click();
    toggle(); await settle(fixture);
    toggle(); await settle(fixture);
    expect(frameFor(fixture, 'section-tasks').querySelector('[data-task-arrived]')).toBeNull();
    expect(document.activeElement?.hasAttribute('data-task-title')).toBe(false);
    expect(document.activeElement?.hasAttribute('data-section-title')).toBe(false);
  });

  it('a Markdown target with a task behaves as today: heading focus, no sentence', async () => {
    const task$ = new BehaviorSubject<string | null>('task-1');
    const { fixture } = await render({ fragment: new BehaviorSubject<string | null>('section-section-text'), task: task$ });
    await settle(fixture);
    const frame = frameFor(fixture, 'section-text');
    expect(document.activeElement).toBe(frame.querySelector('[data-section-title]'));
    expect(frame.querySelector('[data-section-arrival-note]')).toBeNull();
  });

  it('a missing section with a task shows only the container sentence', async () => {
    const { fixture } = await render({ fragment: new BehaviorSubject<string | null>('section-section-gone'), task: new BehaviorSubject<string | null>('task-1') });
    await settle(fixture);
    expect(query(fixture, '[data-section-target-missing]')?.textContent?.trim()).toBe('The section this link points at isn’t on this page any more.');
    expect(query(fixture, '[data-section-arrival-note]')).toBeNull();
  });

  it('on missing, focus the person moved elsewhere meanwhile is kept, and the sentence still shows', async () => {
    const outside = document.body.appendChild(document.createElement('button'));
    const task$ = new BehaviorSubject<string | null>('task-gone');
    const result = await render({ fragment: new BehaviorSubject<string | null>('section-section-tasks'), task: task$ });
    outside.focus();
    await settle(result.fixture);
    // The list answered after focus moved to a control the arrival did not start from.
    expect(document.activeElement).toBe(outside);
    expect(frameFor(result.fixture, 'section-tasks').querySelector('[data-section-arrival-note]')).not.toBeNull();
    outside.remove();
  });
});

// Slice 78 (L4-018): the failure is returned to the section's editor, never a second canvas alert.
it('section config save resolves its failure and leaves the canvas alert alone', async () => {
  const { fixture } = await render({
    sections: [section('section-text', 'markdown', 0)],
    failOn: { 'sections.update': new GatewayError('unreachable', 0, 'source could not be saved') },
  });
  const frame = fixture.debugElement.query(By.directive(ProjectSectionFrame)).componentInstance as ProjectSectionFrame;
  expect(await frame.contentInputs().onConfigChange({ markdown: 'kept draft' })).toEqual({
    sentence: expect.stringMatching(/^Couldn’t save .+\. Try again\.$/),
    reason: 'source could not be saved',
  });
  await fixture.whenStable();
  fixture.detectChanges();
  expect(query(fixture, '[data-section-error]')).toBeNull();
});
