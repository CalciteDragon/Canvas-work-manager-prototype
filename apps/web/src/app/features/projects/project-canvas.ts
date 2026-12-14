import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDropList } from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute } from '@angular/router';
import { map } from 'rxjs';
import type {
  ProjectId,
  ProjectLayoutMode,
  ProjectPageId,
  ResolvedSectionShortcut,
  SectionColumnSpan,
  SectionConfig,
  SectionId,
  SectionShortcutId,
  ShortcutSource,
  TaskId,
} from '@cwm/contracts';
import { OPTIONAL_PAGE_KINDS, nameOf, shortcutNameOf } from '@cwm/contracts';
import { PrototypeSettings } from '../../core/config/prototype-settings';
import { ReceiptToast } from '../../core/history/receipt-toast';
import { ProjectPageStore, type ProjectCanvasPlacement } from './project-page-store';
import { ProjectHistoryStore } from './history/project-history-store';
import { ProjectWorkspaceStore } from './project-workspace-store';
import { shortcutPageLabel } from './shortcuts/shortcut-source-location';
import { SectionCreateDialog } from './section-create-dialog';
import { Toast } from '../../shared/feedback/toast';
import { Icon } from '../../shared/components/icon/icon';
import { LiftStack } from '../../shared/lifts/lift-stack';
import { attachScrollHold } from './canvas-chrome/scroll-hold';
import { gridInsertionGaps, gridStartColumns } from './canvas-chrome/grid-insertion-gaps';
import { ResizeGuide } from './canvas-chrome/resize-guide';
import { spanAnnouncement, spanLabel } from './canvas-chrome/column-span';
import { InsertionPoint, type InsertionIntent } from './canvas-chrome/insertion-point';
import { LayoutPicker } from './canvas-chrome/layout-picker';
import { moveDirectionFor } from './canvas-chrome/move-keys';
import { toolbarFocusin, toolbarKeydown } from './canvas-chrome/toolbar-keys';
import { SectionResizeHandle, type ResizeMeasurement } from './canvas-chrome/section-resize-handle';
import { ProjectSectionFrame } from './sections/section-frame/project-section-frame';
import { SECTION_REGISTRY, definitionFor } from './sections/registry';
import { ShortcutFrame } from './shortcuts/shortcut-frame';
import { ShortcutStore } from './shortcuts/shortcut-store';
import { canvasRefreshFailedFeedback, sectionRemoveFailedFeedback } from './history/history-feedback';
import { FailureMessage } from '../../shared/feedback/failure-message';
import type { Failure } from '../../shared/feedback/failure';
import type { ArrivalOutcome, TaskArrival } from './sections/section-contract';
import { coarsePointer } from './canvas-chrome/coarse-pointer';
import { SHELL_NARROW_BREAKPOINT } from '../../core/layout/breakpoints';

interface GridInsertionTarget {
  index: number;
  availableColumns: number;
  columnSpan: SectionColumnSpan;
  hostId: string;
  beforeId: string | null;
  hostSpan: SectionColumnSpan;
}

/** How far the pointer travels, and how long it stays, before removal controls take it again. */
const SETTLE_MOVE_PX = 8;
const SETTLE_MS = 700;

/** §27's single-page canvas: always-available drag, insertion, resize and removal chrome. */
@Component({
  selector: 'app-project-canvas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    FailureMessage,
    CdkDrag,
    CdkDragHandle,
    CdkDropList,
    Icon,
    InsertionPoint,
    LayoutPicker,
    ProjectSectionFrame,
    ResizeGuide,
    SectionCreateDialog,
    Toast,
    SectionResizeHandle,
    ShortcutFrame,
  ],
  providers: [ProjectPageStore, ShortcutStore],
  host: { '[attr.data-removal-settling]': 'removalSettling() ? "" : null' },
  templateUrl: './project-canvas.html',
  styleUrl: './project-canvas.scss',
})
export class ProjectCanvas {
  readonly toast = new ReceiptToast();
  readonly projectId = input.required<ProjectId>();
  readonly pageId = input.required<ProjectPageId>();
  readonly projectLayoutMode = input.required<ProjectLayoutMode>();
  readonly shortcutsAllowed = input.required<boolean>();
  /** The project tree's root, for the store's live filter (Slice 65). */
  readonly rootProjectId = input.required<ProjectId>();
  readonly restoreBlocked = input<boolean>(false);
  /** The shell's `readOnly`: the project or an ancestor is archived (Slice 79, §31). */
  readonly readOnly = input<boolean>(false);
  readonly onProjectDataChange = input<() => void>(() => {});
  /** Page contract input; the canvas no longer writes the work hierarchy (Slice 66). */
  readonly onProjectHierarchyChange = input<() => void>(() => {});
  readonly onOpenArchive = input<(returnTo: HTMLElement) => void>(() => {});
  /**
   * The canvas picker's choice, handed to the shell, which owns the project record and writes it (Slice 85.5): the
   * shell answers with the new `projectLayoutMode` at once (optimistic), so the canvas never paints a mode itself.
   */
  readonly onLayoutModeChange = input<(mode: ProjectLayoutMode) => void>(() => {});
  private readonly lifts = inject(LiftStack);
  private releaseLift: (() => void) | null = null;

  readonly store = inject(ProjectPageStore);
  /** The shell's header history; absent on canvas hosts without one (Slice 82.2 R5.4). */
  private readonly history = inject(ProjectHistoryStore, { optional: true });
  /** The shell's workspace, for the root's pages; absent on canvas hosts without one (82.3 R1.2). */
  private readonly workspace = inject(ProjectWorkspaceStore, { optional: true });
  /** The root's name, for Add a section's shortcut help line (82.3 R6); empty without a workspace. */
  protected readonly rootName = computed(() => this.workspace?.root()?.name ?? '');
  /**
   * The root's optional pages that are switched off (82.3 R1.2). Shortcut sources share the root,
   * so a source on one of these cannot be opened. Empty until the workspace context has loaded:
   * `pages()` is `[]` after every reset, and an empty list must not read as "off".
   */
  private readonly switchedOffPages = computed<ReadonlySet<string>>(() => {
    const workspace = this.workspace;
    if (workspace === null || workspace.project() === null) return new Set();
    const pages = workspace.pages();
    if (pages.length === 0) return new Set();
    return new Set(OPTIONAL_PAGE_KINDS.filter((kind) => !pages.some((page) => page.kind === kind && page.enabled)));
  });
  /** The source page's label when it is switched off, else `null`; the frame's `sourcePageOff`. */
  sourcePageOff(shortcut: ResolvedSectionShortcut): string | null {
    const kind = shortcut.sourcePageKind;
    return this.switchedOffPages().has(kind) ? shortcutPageLabel(kind) : null;
  }
  /** Whether the canvas's last read had failed, so recovery is seen once (R5.4). */
  private canvasFailed = false;
  readonly registry = SECTION_REGISTRY;
  readonly createDialogOpen = signal(false);
  readonly canvasMounted = signal(true);
  /** Covers overlays and the sibling add control from CDK drag start until drag end. */
  readonly sorting = signal(false);
  /**
   * After a removal paints, the next section slides under the pointer that removed one. Removal
   * controls ignore the pointer until it moves 8 px or 700 ms pass (Slice 82.2 R1.3).
   */
  readonly removalSettling = signal(false);
  private lastPointerDown: { x: number; y: number } | null = null;
  private settlingTimer: ReturnType<typeof setTimeout> | null = null;
  readonly toolbarFocusin = toolbarFocusin;
  readonly toolbarKeydown = toolbarKeydown;
  readonly resizePreview = signal<Record<string, SectionColumnSpan>>({});
  /**
   * The placement being resized (Slice 85.5): from a handle's press or first keyboard step until its commit or cancel.
   * It shows the guide and the span badge, hides the other handles and the add controls, and fades its header tools.
   */
  readonly activeResize = signal<string | null>(null);
  protected readonly spanLabel = spanLabel;
  readonly keyboardMovePending = signal<ReadonlySet<string>>(new Set());
  readonly liveAnnouncement = signal('');
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly settings = inject(PrototypeSettings);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private pendingInsertion = signal<InsertionIntent | null>(null);
  private returnFocusTo: HTMLElement | null = null;
  /** The placement a dialog create just made; closing the dialog reveals it instead of returning focus. */
  private createdPlacementId: string | null = null;
  private releaseScrollHold: () => void = () => undefined;
  private readonly route = inject(ActivatedRoute);
  private readonly fragment = toSignal(this.route.fragment, { initialValue: null });
  /** The task a link names beside its section fragment (Slice 82.1, R2.1). */
  private readonly linkedTask = toSignal(this.route.queryParamMap.pipe(map((params) => params.get('task'))), { initialValue: null });
  /** The arrival handed to its section's frame; `null` once it has ended (R2.2). */
  private readonly arrivalState = signal<(TaskArrival & { sectionId: SectionId }) | null>(null);
  /** "The task this link points at isn’t in this list any more.", under one frame's header. */
  private readonly arrivalNoteState = signal<{ sectionId: SectionId; text: string } | null>(null);
  /** The current arrival's key, kept after it ends so its URL is not replayed and stale reports are told apart. */
  private arrivalKey: string | null = null;
  private arrivalAfterUnavailable = false;
  /** Where focus was when the arrival began: a delayed move may only take it from here, `body` or the section. */
  private arrivalActive: Element | null = null;
  /** The person scrolled since the reveal, which cancels the delayed scroll and focus. */
  private arrivalScrolled = false;
  private releaseArrivalWatch: () => void = () => undefined;
  private destroyed = false;
  private readonly releasedTarget = signal<SectionId | null>(null);
  private lastTargetKey: string | null = null;
  /** The last arrival run for this page and `task`; a section that goes and comes back does not replay it. */
  private ranArrivalKey: string | null = null;
  /** Focus that started inside a removed section, waiting for the (deferred) recovery notice. */
  private pendingRemovalFocus: {
    projectId: ProjectId;
    pageId: ProjectPageId;
    originalTarget: HTMLElement | null;
  } | null = null;

  readonly targetSectionId = computed<SectionId | null>(() => {
    const requested = requestedSectionId(this.fragment());
    if (requested === null) return null;
    return this.store.sections().some(({ id }) => id === requested) ? requested : null;
  });
  readonly targetMissing = computed(
    () => requestedSectionId(this.fragment()) !== null && !this.store.loading() && this.targetSectionId() === null,
  );
  readonly transientTargetId = computed<SectionId | null>(() => {
    const target = this.targetSectionId();
    return target === null || target === this.releasedTarget() ? null : target;
  });
  readonly layoutMode = computed<ProjectLayoutMode>(() =>
    this.settings.flags().gridProjectLayout ? this.projectLayoutMode() : 'flow',
  );
  /**
   * Insertion, add, drag and resize need a complete order and a page that is not read-only
   * (Slice 79: an archived project or ancestor shows its sections, never their layout writes).
   */
  readonly layoutEditable = computed(() => this.store.orderComplete() && !this.readOnly());
  /**
   * Slice 85.5: the canvas bar and its layout picker, with the flag on and at 48rem or wider (Open question 1 (a):
   * below it every placement is full width, so a switch would change nothing visible). Not tied to
   * `layoutEditable()`: a layout write names no placement, so an incomplete order cannot misplace anything; a
   * read-only page shows it disabled with its reason.
   */
  readonly showLayoutPicker = computed(() => this.settings.flags().gridProjectLayout && !this.narrow());
  private readonly narrow = narrowViewport();
  /** Slice 85.1 R8: on touch a section moves from its Section menu, so the item itself never drags. */
  protected readonly coarse = coarsePointer();
  /**
   * The Width menu's layout for every frame, or `null` where a width cannot change here: a read-only page, or below
   * 48rem, where every placement is full width (Slice 85.5).
   */
  readonly widthMode = computed<ProjectLayoutMode | null>(() => (this.readOnly() || this.narrow() ? null : this.layoutMode()));
  /** The guide's previewed width and, in grid, the resized placement's first column. */
  readonly resizeGuide = computed<{ span: SectionColumnSpan; start: number } | null>(() => {
    const id = this.activeResize();
    if (id === null) return null;
    const placements = this.store.placements();
    const index = placements.findIndex((placement) => placementId(placement) === id);
    if (index < 0) return null;
    const spans = placements.map((placement) => this.displayedSpan(placement));
    return { span: spans[index]!, start: this.layoutMode() === 'grid' ? gridStartColumns(spans)[index]! : 0 };
  });
  /** The placements whose end edge is the canvas's (a full row in flow, the twelfth column in grid). */
  readonly atCanvasEnd = computed<ReadonlySet<string>>(() => {
    const placements = this.store.placements();
    const spans = placements.map((placement) => this.displayedSpan(placement));
    const starts = this.layoutMode() === 'grid' ? gridStartColumns(spans) : spans.map(() => 0);
    return new Set(placements.filter((_, index) => starts[index]! + spans[index]! === 12).map((placement) => placementId(placement)));
  });
  /** Grid gaps are fine-pointer targets: touch adds from the rows between sections and the end (round 2, item 9). */
  readonly insertionGaps = computed<GridInsertionTarget[]>(() => {
    if (!this.layoutEditable() || this.layoutMode() !== 'grid' || this.coarse()) return [];
    const placements = this.store.placements();
    return gridInsertionGaps(placements.map((placement) => placementSpan(placement))).flatMap((gap) => {
      const hostPlacement = placements[gap.index - 1];
      if (hostPlacement === undefined) return [];
      return [{
        ...gap,
        hostId: placementId(hostPlacement),
        beforeId: placements[gap.index] === undefined ? null : placementId(placements[gap.index]!),
        hostSpan: placementSpan(hostPlacement),
      }];
    });
  });

  readonly renameSection = async (id: SectionId, title: string | null): Promise<boolean> =>
    this.store.renameSection(id, title);
  readonly createSectionFromDialog = async (type: string, title: string | null): Promise<Failure | null> => {
    const intent = this.pendingInsertion();
    if (intent === null) return refusal('Choose an insertion point before creating a section.');
    const position = this.resolvePosition(intent);
    if (position === null) return refusal(INSERTION_POINT_GONE);
    const definition = definitionFor(type);
    if (definition === undefined) return refusal('This section type is not available.');
    const result = await this.store.addSection(definition, {
      position,
      columnSpan: intent.columnSpan,
      ...(title === null ? {} : { title }),
    });
    if (result.ok) this.createdPlacementId = result.placementId ?? null;
    return result.ok ? null : result.failure;
  };
  readonly createShortcutFromDialog = async (source: ShortcutSource): Promise<Failure | null> => {
    const intent = this.pendingInsertion();
    if (intent === null) return refusal('Choose an insertion point before creating a shortcut.');
    const position = this.resolvePosition(intent);
    if (position === null) return refusal(INSERTION_POINT_GONE);
    const result = await this.store.addShortcut({
      pageId: this.pageId(),
      sourceSectionId: source.sourceSectionId,
      position,
      columnSpan: intent.columnSpan,
    }, source.name);
    if (result.ok) this.createdPlacementId = result.placementId ?? null;
    return result.ok ? null : result.failure;
  };

  constructor() {
    // Slice 82.2 R5.4 (C82-CL-06): a write already re-reads history; recovery with no write did
    // not. When the canvas's read goes from a failure to none while history is unavailable,
    // history re-reads once, quietly. Leaving a failed page clears the error too; `retry()` is a
    // no-op unless history is unavailable, so that is harmless.
    effect(() => {
      const failed = this.store.error() !== null;
      const recovered = this.canvasFailed && !failed;
      this.canvasFailed = failed;
      if (recovered && this.history !== null) {
        const history = this.history;
        untracked(() => { if (history.readState() === 'unavailable') history.retry(); });
      }
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.releaseArrivalWatch();
      this.releaseLift?.();
      this.releaseScrollHold();
    });
    this.watchRemovalSettling();
    // The working placement stays still while placements above it grow (Slice 75, W1-030).
    afterNextRender(() => {
      this.releaseScrollHold = attachScrollHold(this.host.nativeElement, '.section-canvas__item');
    });
    effect(() => {
      const projectId = this.projectId();
      const pageId = this.pageId();
      const shortcutsAllowed = this.shortcutsAllowed();
      // Tracked: a cross-root move changes a workstream's root, and its canvas reloads for it.
      const rootProjectId = this.rootProjectId();
      this.releaseLift?.();
      this.releaseLift = null;
      this.returnFocusTo = null;
      this.createDialogOpen.set(false);
      this.pendingInsertion.set(null);
      untracked(() => void this.store.load(projectId, pageId, shortcutsAllowed, rootProjectId));
    });
    this.watchNavigationTarget();
    effect(() => {
      const notice = this.store.recoveryNotice();
      const failed = this.store.failedRemoval();
      untracked(() => {
        if (failed !== null) this.toast.show(sectionRemoveFailedFeedback(failed.failure), undefined, this.canvasFallback);
        else if (notice !== null && !notice.undoing) this.toast.show({ tone: 'status',
          message: notice.refreshFailed ? canvasRefreshFailedFeedback().message : notice.message,
        }, notice.refreshFailed ? undefined : notice.report, this.canvasFallback);
        else if (notice === null) this.toast.close();
      });
    });
  }

  private watchNavigationTarget(): void {
    effect(() => {
      const pageId = this.pageId();
      const target = this.targetSectionId();
      const task = this.linkedTask();
      // Keyed by the task too, so a second link to another task in the same section re-runs arrival.
      const key = target === null ? null : task === null ? `${pageId}:${target}` : `${pageId}:${target}:${task}`;
      if (key === this.lastTargetKey) return;
      if (task === null || (this.ranArrivalKey !== null && !this.ranArrivalKey.startsWith(`${pageId}:`))) this.ranArrivalKey = null;
      this.lastTargetKey = key;
      untracked(() => {
        this.releasedTarget.set(null);
        this.endArrival();
        this.arrivalKey = null;
        this.arrivalNoteState.set(null);
        if (target === null) return;
        const type = this.store.sections().find(({ id }) => id === target)?.type;
        if (task !== null && key !== null && type !== undefined && definitionFor(type)?.arrival) {
          // The section only expands (transiently, as today). It neither scrolls nor focuses until its
          // list answers; on `found` the row's centring is the only scroll (R2.2, Ordering).
          if (key === this.ranArrivalKey) return;
          this.ranArrivalKey = key;
          this.arrivalKey = key;
          this.arrivalAfterUnavailable = false;
          this.watchArrival();
          this.arrivalState.set({ key, taskId: task as TaskId, sectionId: target });
          return;
        }
        afterNextRender(() => this.revealTarget(target), { injector: this.injector });
      });
    });
  }

  /** The frame's arrival, given only to the target section's frame. */
  arrivalFor(id: SectionId): TaskArrival | null {
    const arrival = this.arrivalState();
    return arrival !== null && arrival.sectionId === id ? arrival : null;
  }

  arrivalNoteFor(id: SectionId): string | null {
    const note = this.arrivalNoteState();
    return note !== null && note.sectionId === id ? note.text : null;
  }

  /** Stable: the Task List asks before a delayed scroll or focus (R2.2). */
  readonly arrivalMayMove = (): boolean => {
    if (this.arrivalScrolled) return false;
    const active = document.activeElement;
    if (active === null || active === document.body || active === this.arrivalActive) return true;
    const sectionId = this.arrivalState()?.sectionId;
    return sectionId !== undefined && (this.findSectionElement(sectionId)?.contains(active) ?? false);
  };

  /** Stable: the target list's keyed answer (R2.2). */
  readonly reportArrival = (key: string, outcome: ArrivalOutcome, fromDestroy?: true): void => {
    if (this.destroyed || key !== this.arrivalKey) return;
    const sectionId = this.arrivalState()?.sectionId ?? null;
    if (outcome === 'released') {
      this.arrivalNoteState.set(null);
      return;
    }
    if (fromDestroy) {
      // Unmounted before answering (collapsed mid-read, page changed): nothing moves, the arrival ends.
      this.endArrival();
      return;
    }
    if (sectionId === null) return;
    const retry = this.arrivalAfterUnavailable;
    if (outcome === 'unavailable') {
      // The list's own alert speaks; the heading takes focus. The arrival waits for a retry.
      this.arrivalAfterUnavailable = true;
      if (this.arrivalMayMove()) this.revealTarget(sectionId);
      return;
    }
    if (outcome === 'missing') {
      this.arrivalNoteState.set({ sectionId, text: 'The task this link points at isn’t in this list any more.' });
      const move = !retry && this.arrivalMayMove();
      this.endArrival();
      if (move) afterNextRender(() => this.revealTarget(sectionId), { injector: this.injector });
      return;
    }
    this.endArrival();
  };

  /** Ends the arrival: the frame's input turns `null`, and the key stays recorded so it is not replayed. */
  private endArrival(): void {
    this.arrivalState.set(null);
    this.releaseArrivalWatch();
  }

  /** Records where focus is and cancels the delayed move if the person scrolls (R2.2). */
  private watchArrival(): void {
    this.releaseArrivalWatch();
    this.arrivalActive = document.activeElement;
    this.arrivalScrolled = false;
    const scrolled = (): void => { this.arrivalScrolled = true; };
    const key = (event: KeyboardEvent): void => {
      if (SCROLL_KEYS.has(event.key) && !(event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable="true"]'))) scrolled();
    };
    document.addEventListener('wheel', scrolled, { passive: true });
    document.addEventListener('touchmove', scrolled, { passive: true });
    document.addEventListener('keydown', key);
    this.releaseArrivalWatch = () => {
      document.removeEventListener('wheel', scrolled);
      document.removeEventListener('touchmove', scrolled);
      document.removeEventListener('keydown', key);
      this.releaseArrivalWatch = () => undefined;
    };
  }

  /**
   * Scrolls a placement to its top and focuses its heading: an arrival target, or a section or
   * shortcut a dialog create just made (Slice 75). Returns false when nothing by that id is drawn.
   */
  private revealTarget(id: string): boolean {
    const wrapper = [...this.host.nativeElement.querySelectorAll<HTMLElement>('[data-section-id], [data-shortcut-id]')].find(
      (element) => element.getAttribute('data-section-id') === id || element.getAttribute('data-shortcut-id') === id,
    );
    if (wrapper === undefined) return false;
    wrapper.scrollIntoView?.({ block: 'start' });
    wrapper.querySelector<HTMLElement>('[data-section-title], [data-shortcut-title]')?.focus({ preventScroll: true });
    return true;
  }

  definitionFor(type: string) {
    return definitionFor(type);
  }

  placementId(placement: ProjectCanvasPlacement): string {
    return placementId(placement);
  }

  placementName(placement: ProjectCanvasPlacement): string {
    return placement.kind === 'section'
      ? nameOf(placement.section)
      : shortcutNameOf(placement.shortcut.source, placement.shortcut.sourceProjectName);
  }

  displayedSpan(placement: ProjectCanvasPlacement): SectionColumnSpan {
    return this.resizePreview()[placementId(placement)] ?? placementSpan(placement);
  }

  /** Every handle measures the same track, so one stable function serves them all. */
  readonly measureCanvas = (): ResizeMeasurement => {
    const canvas = this.host.nativeElement.querySelector<HTMLElement>('[data-section-canvas]');
    const style = canvas === null ? null : getComputedStyle(canvas);
    return {
      trackWidth: canvas?.getBoundingClientRect().width ?? 0,
      columnGap: style === null ? 0 : Number.parseFloat(style.columnGap) || 0,
    };
  };

  setResizePreview(id: string, span: SectionColumnSpan): void {
    this.resizePreview.update((current) => ({ ...current, [id]: span }));
  }

  clearResizePreview(id: string): void {
    this.resizePreview.update((current) => {
      if (!(id in current)) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  startResize(placement: ProjectCanvasPlacement): void {
    this.activeResize.set(placementId(placement));
  }

  /** A pointer release, Enter or blur, and the Width menu: one write, one history step, one announcement. */
  commitResize(placement: ProjectCanvasPlacement, span: SectionColumnSpan): void {
    const id = placementId(placement);
    this.clearResizePreview(id);
    this.endResize(id);
    if (span === placementSpan(placement)) return;
    this.announce(spanAnnouncement(this.placementName(placement), this.layoutMode(), span));
    if (placement.kind === 'section') void this.store.setColumnSpan(placement.section.id, span);
    else void this.store.setColumnSpanShortcut(placement.shortcut.id, span);
  }

  cancelResize(placement: ProjectCanvasPlacement): void {
    const id = placementId(placement);
    this.clearResizePreview(id);
    if (this.endResize(id)) this.announce('Resize cancelled.');
  }

  /** The Width menu's choice (WCAG 2.5.7), committed as a resize is. */
  chooseWidth(placement: ProjectCanvasPlacement, span: SectionColumnSpan): void {
    this.commitResize(placement, span);
  }

  /** Ends the resize of `id`, if it is the one running; says whether it was. */
  private endResize(id: string): boolean {
    if (this.activeResize() !== id) return false;
    this.activeResize.set(null);
    return true;
  }

  /**
   * The live region's words, cleared first and flushed, so the same words said twice are heard twice (design review
   * round 2, item 15).
   */
  private announce(text: string): void {
    this.liveAnnouncement.set('');
    this.changeDetector.detectChanges();
    this.liveAnnouncement.set(text);
  }

  gapTargetsAfter(placement: ProjectCanvasPlacement): GridInsertionTarget[] {
    const id = placementId(placement);
    return this.insertionGaps().filter((target) => target.hostId === id);
  }

  gapWidth(target: GridInsertionTarget): string {
    return `calc((100% + var(--space-4)) / ${target.hostSpan} * ${target.availableColumns} - var(--space-4))`;
  }

  openCreate(intent: InsertionIntent): void {
    if (!this.layoutEditable() || this.sorting()) return;
    this.releaseLift = this.lifts.open(() => this.closeCreate());
    this.pendingInsertion.set(intent);
    this.returnFocusTo = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    this.createdPlacementId = null;
    this.createDialogOpen.set(true);
  }

  unknownMoveKeydown(event: KeyboardEvent, id: string): void {
    const direction = moveDirectionFor(event.key);
    if (direction === null) return;
    event.preventDefault();
    if (!this.store.orderComplete() || this.keyboardMovePending().has(id)) return;
    void this.moveWithKeyboard(id, direction);
  }

  closeCreate(): void {
    this.releaseLift?.(); this.releaseLift = null;
    this.createDialogOpen.set(false);
    this.pendingInsertion.set(null);
    const focusTarget = this.returnFocusTo;
    const created = this.createdPlacementId;
    this.returnFocusTo = null;
    this.createdPlacementId = null;
    afterNextRender(() => {
      if (created !== null && this.revealTarget(created)) return;
      if (focusTarget?.isConnected) focusTarget.focus();
    }, { injector: this.injector });
  }

  resolvePosition(intent: InsertionIntent): number | null {
    if (intent.beforeId === null) return this.store.placements().length;
    const index = this.store.placements().findIndex((placement) => placementId(placement) === intent.beforeId);
    return index < 0 ? null : index;
  }

  async drop(event: CdkDragDrop<unknown>): Promise<void> {
    const droppedPageId = this.pageId();
    const data = event.item.data as { kind?: string; id?: string } | string;
    const isShortcut = typeof data !== 'string' && data.kind === 'shortcut';
    const id = (typeof data === 'string' ? data : data.id) as string;
    const persisted = isShortcut
      ? await this.store.moveShortcut(id as SectionShortcutId, event.currentIndex)
      : await this.store.moveSection(id as SectionId, event.currentIndex);
    if (!persisted && this.pageId() === droppedPageId) {
      this.canvasMounted.set(false);
      this.changeDetector.detectChanges();
      this.canvasMounted.set(true);
      this.changeDetector.detectChanges();
    }
  }

  async moveWithKeyboard(id: string, direction: 'previous' | 'next'): Promise<void> {
    if (!this.layoutEditable()) return;
    const placements = this.store.placements();
    const from = placements.findIndex((placement) => placementId(placement) === id);
    if (from < 0) return;
    const position = from + (direction === 'previous' ? -1 : 1);
    if (position < 0 || position >= placements.length) return;
    const moved = placements[from]!;
    this.keyboardMovePending.update((current) => new Set(current).add(id));
    const ok = moved.kind === 'section'
      ? await this.store.moveSection(moved.section.id, position)
      : await this.store.moveShortcut(moved.shortcut.id, position);
    if (ok) {
      this.announce(`Moved ${this.placementName(moved)} to position ${position + 1} of ${placements.length}.`);
    }
    afterNextRender(() => {
      // On touch (Slice 85.1 R8) the moved item's Section button takes focus; there is no grip.
      const handle = [...this.host.nativeElement.querySelectorAll<HTMLElement>('[data-section-drag-handle], [data-shortcut-drag-handle], [data-section-menu-open]')]
        .find((element) => element.closest<HTMLElement>('[data-section-id], [data-shortcut-id]')?.dataset['sectionId'] === id
          || element.closest<HTMLElement>('[data-section-id], [data-shortcut-id]')?.dataset['shortcutId'] === id);
      handle?.focus();
      this.keyboardMovePending.update((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
    }, { injector: this.injector });
  }

  collapseShortcut(event: { id: SectionShortcutId; collapsed: boolean }): void {
    void this.store.setCollapsedShortcut(event.id, event.collapsed);
  }

  removeShortcut(id: SectionShortcutId): void {
    void this.store.removeShortcut(id);
  }

  async removeSectionFromCanvas(id: SectionId): Promise<boolean> {
    // A failed removal's toast can outlive an archive made elsewhere (Slice 79, §31).
    if (this.readOnly()) return false;
    const projectId = this.projectId();
    const pageId = this.pageId();
    this.pendingRemovalFocus = null;
    const focusedElement = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const focusStartedInRemoval = this.focusIsInSection(id) || this.focusIsInRecoveryNotice();
    const removed = await this.store.removeSection(id, { exempt: this.focusIsInRecoveryNotice() });
    if (this.projectId() !== projectId || this.pageId() !== pageId) return removed;

    if (!removed) return false;
    // A vanished control hands focus to this action's first toast control.
    const active = document.activeElement;
    const focusWasNotMovedElsewhere = active === document.body || active === null || active === focusedElement;
    if (focusStartedInRemoval && focusWasNotMovedElsewhere) {
      this.pendingRemovalFocus = { projectId, pageId, originalTarget: focusedElement };
      afterNextRender(() => this.focusAfterRemoval(), { injector: this.injector });
    }
    return true;
  }

  /** Focus only after the toast's actions render, preserving a move made during the request. */
  focusAfterRemoval(): void {
    const pending = this.pendingRemovalFocus;
    if (pending === null) return;
    if (this.projectId() !== pending.projectId || this.pageId() !== pending.pageId) {
      this.pendingRemovalFocus = null;
      return;
    }
    const active = document.activeElement;
    if (active !== null && active !== document.body && active !== pending.originalTarget) {
      this.pendingRemovalFocus = null;
      return;
    }
    const target = this.host.nativeElement.querySelector<HTMLElement>(':scope > app-toast [data-toast] button, :scope > app-toast [data-toast] a[href]');
    if (target === null && this.store.recoveryNotice() !== null) return;
    this.pendingRemovalFocus = null;
    (target ?? this.host.nativeElement.querySelector<HTMLElement>('[data-section-title]') ??
      this.host.nativeElement.querySelector<HTMLElement>('[data-section-canvas]'))?.focus();
  }

  private watchRemovalSettling(): void {
    const host = this.host.nativeElement as HTMLElement;
    const down = (event: MouseEvent) => { this.lastPointerDown = { x: event.clientX, y: event.clientY }; };
    const move = (event: MouseEvent) => {
      if (!this.removalSettling()) return;
      const from = this.lastPointerDown;
      if (from === null || Math.hypot(event.clientX - from.x, event.clientY - from.y) >= SETTLE_MOVE_PX) this.endSettling();
    };
    host.addEventListener('pointerdown', down, { capture: true });
    host.addEventListener('pointermove', move, { capture: true, passive: true });
    let seen = untracked(this.store.removalPaintedAt);
    effect(() => {
      const painted = this.store.removalPaintedAt();
      if (painted === seen) return;
      seen = painted;
      untracked(() => this.beginSettling());
    });
    inject(DestroyRef).onDestroy(() => {
      host.removeEventListener('pointerdown', down, { capture: true });
      host.removeEventListener('pointermove', move, { capture: true });
      this.endSettling();
    });
  }

  private beginSettling(): void {
    if (this.settlingTimer !== null) clearTimeout(this.settlingTimer);
    this.removalSettling.set(true);
    this.settlingTimer = setTimeout(() => this.endSettling(), SETTLE_MS);
  }

  private endSettling(): void {
    if (this.settlingTimer !== null) clearTimeout(this.settlingTimer);
    this.settlingTimer = null;
    this.removalSettling.set(false);
  }

  retryFailedRemoval(): void {
    const failed = this.store.failedRemoval();
    // A refused removal has no Retry remove (Slice 85.2 R21).
    if (failed !== null && !failed.failure.refused) void this.removeSectionFromCanvas(failed.sectionId);
  }

  readonly canvasFallback = (): HTMLElement | null => this.host.nativeElement.querySelector<HTMLElement>('[data-section-title]') ?? this.host.nativeElement.querySelector<HTMLElement>('[data-section-canvas]');

  dismissToast(): void {
    this.pendingRemovalFocus = null;
    this.toast.close();
    this.store.dismissRecoveryNotice();
    this.store.dismissFailedRemoval();
  }

  async undoRemoval(): Promise<void> {
    const id = this.store.recoveryNotice()?.removal?.sectionId;
    this.store.retainRemovalNoticeForUndo();
    await this.toast.undo(() => {
      const deadline = Date.now() + 2000;
      const focusReturnedSection = (): void => {
        const popover = this.host.nativeElement.querySelector<HTMLElement>(':scope > app-toast [data-toast]');
        if (!popover?.contains(document.activeElement)) return;
        const heading = id === undefined ? null : this.findSectionElement(id)?.querySelector<HTMLElement>('[data-section-title]');
        if (heading) heading.focus();
        else if (Date.now() < deadline) setTimeout(focusReturnedSection, 50);
      };
      focusReturnedSection();
    });
  }

  async retryRefresh(): Promise<void> {
    const projectId = this.projectId();
    const pageId = this.pageId();
    const retry = this.host.nativeElement.querySelector<HTMLElement>('[data-retry-refresh]');
    const focusedRetry = document.activeElement === retry;
    const refreshed = await this.store.retryRefresh();
    if (!refreshed || !focusedRetry || this.projectId() !== projectId || this.pageId() !== pageId) return;
    afterNextRender(() => {
      if (this.projectId() !== projectId || this.pageId() !== pageId || this.store.recoveryNotice()?.refreshFailed) return;
      const active = document.activeElement;
      if (active !== null && active !== document.body && active !== retry) return;
      const target = this.host.nativeElement.querySelector<HTMLElement>(':scope > app-toast [data-toast] button, :scope > app-toast [data-toast] a[href]') ??
        this.host.nativeElement.querySelector<HTMLElement>('[data-section-title]') ??
        this.host.nativeElement.querySelector<HTMLElement>('[data-section-canvas]');
      target?.focus();
    }, { injector: this.injector });
  }

  private focusIsInSection(id: SectionId): boolean {
    const active = document.activeElement;
    return active instanceof HTMLElement && this.findSectionElement(id)?.contains(active) === true;
  }

  private focusIsInRecoveryNotice(): boolean {
    const active = document.activeElement;
    return active instanceof HTMLElement && this.host.nativeElement.contains(active) && active.closest('[data-toast]') !== null;
  }

  private findSectionElement(id: SectionId): HTMLElement | undefined {
    return [...this.host.nativeElement.querySelectorAll<HTMLElement>('[data-section-id]')]
      .find((element) => element.getAttribute('data-section-id') === id);
  }

  collapse(event: { id: SectionId; collapsed: boolean }): void {
    if (event.id === this.targetSectionId()) this.releasedTarget.set(event.id);
    void this.store.setCollapsed(event.id, event.collapsed);
  }

  /** Stable, awaited callback shared by all content frames. */
  readonly saveSectionConfig = (id: SectionId, config: SectionConfig): Promise<Failure | null> =>
    this.store.updateConfig(id, config);

  projectDataChanged(): void {
    this.store.notifyProjectDataChanged();
    this.onProjectDataChange()();
  }

}

/** The canvas's own create refusals: product sentences with no host reason, so no Details (Slice 78). */
const refusal = (sentence: string): Failure => ({ sentence, reason: null });
const INSERTION_POINT_GONE = 'That insertion point is no longer available. Close this dialog and choose another point.';

const placementId = (placement: ProjectCanvasPlacement): string =>
  placement.kind === 'section' ? placement.section.id : placement.shortcut.id;


const placementSpan = (placement: ProjectCanvasPlacement): SectionColumnSpan =>
  placement.kind === 'section' ? placement.section.columnSpan : placement.shortcut.columnSpan;

/** Keys that scroll the page; one pressed after an arrival's reveal cancels its delayed move. */
const SCROLL_KEYS = new Set(['PageUp', 'PageDown', 'Home', 'End', 'ArrowUp', 'ArrowDown', ' ']);

const requestedSectionId = (fragment: string | null): SectionId | null => {
  if (fragment === null || !fragment.startsWith('section-')) return null;
  const id = fragment.slice('section-'.length);
  return id === '' ? null : (id as SectionId);
};

/** Below 48rem (the shell's narrow breakpoint), kept current; `false` where there is no `matchMedia` (jsdom). */
function narrowViewport(): () => boolean {
  const narrow = signal(false);
  const query = globalThis.matchMedia?.(`(max-width: ${SHELL_NARROW_BREAKPOINT})`);
  if (query !== undefined) {
    narrow.set(query.matches);
    const change = (event: { matches: boolean }): void => narrow.set(event.matches);
    query.addEventListener?.('change', change);
    inject(DestroyRef).onDestroy(() => query.removeEventListener?.('change', change));
  }
  return narrow.asReadonly();
}
