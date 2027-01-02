import { NgTemplateOutlet } from '@angular/common';
import { CdkDrag, CdkDragDrop, CdkDragHandle, CdkDragMove, CdkDragRelease, CdkDragStart, CdkDropList } from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
  ChangeDetectorRef,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  type TemplateRef,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
  viewChild,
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
  SectionConfigWriteGuard,
  SectionId,
  SectionShortcutId,
  ShortcutSource,
  TaskId,
} from '@cwm/contracts';
import { OPTIONAL_PAGE_KINDS, nameOf, shortcutNameOf } from '@cwm/contracts';
import { PrototypeSettings } from '../../core/config/prototype-settings';
import { ReceiptToast } from '../../core/history/receipt-toast';
import { NavigationContext } from '../../core/shell/navigation-context';
import { ProjectPageStore, type ProjectCanvasPlacement } from './project-page-store';
import { ProjectHistoryStore } from './history/project-history-store';
import { ProjectWorkspaceStore } from './project-workspace-store';
import { shortcutPageLabel } from './shortcuts/shortcut-source-location';
import { SectionCreateDialog } from './section-create-dialog';
import { Toast } from '../../shared/feedback/toast';
import { Icon } from '../../shared/components/icon/icon';
import { LiftStack } from '../../shared/lifts/lift-stack';
import { attachScrollHold, type ScrollHoldHandle } from './canvas-chrome/scroll-hold';
import { CanvasMotion, type MotionKind, type MotionPace } from './canvas-chrome/canvas-motion';
import { GridDragTarget } from './canvas-chrome/grid-drag-target';
import { gridInsertionGaps, gridStartColumns } from './canvas-chrome/grid-insertion-gaps';
import { ResizeGuide } from './canvas-chrome/resize-guide';
import { spanAnnouncement, spanLabel } from './canvas-chrome/column-span';
import { InsertionPoint, type InsertionIntent } from './canvas-chrome/insertion-point';
import { LayoutPicker } from './canvas-chrome/layout-picker';
import { moveDirectionFor } from './canvas-chrome/move-keys';
import { toolbarFocusin, toolbarKeydown } from './canvas-chrome/toolbar-keys';
import { SectionResizeHandle, type ResizeMeasurement, type ResizeSource } from './canvas-chrome/section-resize-handle';
import { ProjectSectionFrame } from './sections/section-frame/project-section-frame';
import { SECTION_REGISTRY, definitionFor } from './sections/registry';
import { ShortcutFrame } from './shortcuts/shortcut-frame';
import { ShortcutStore } from './shortcuts/shortcut-store';
import { canvasRefreshFailedFeedback, sectionRemoveFailedFeedback } from './history/history-feedback';
import { FailureMessage } from '../../shared/feedback/failure-message';
import type { Failure } from '../../shared/feedback/failure';
import type { ArrivalOutcome, TaskArrival } from './sections/section-contract';
import { coarsePointer } from './canvas-chrome/coarse-pointer';
import { canvasDisplayMode, flowOnlyViewport } from './canvas-chrome/display-mode';
import { MOVE_ANCHOR, WIDTH_ANCHOR, focusFirstShown, focusVisible, shows } from './canvas-chrome/shown-focus';

interface GridInsertionTarget {
  index: number;
  availableColumns: number;
  columnSpan: SectionColumnSpan;
  hostId: string;
  beforeId: string | null;
  hostSpan: SectionColumnSpan;
}

/**
 * The canvas's layout as the template shows it (Slice 85.5): the key `CanvasMotion`'s state-keyed entry watches. The
 * context changes on a page change or a refused move's re-mount (`canvasRevision`), which always land at once.
 */
interface CanvasLayout {
  context: string;
  mode: ProjectLayoutMode;
  /** The viewport forced flow (post-Gate-2): a change of it is a rotation or a resize, which lands at once. */
  flowOnly: boolean;
  order: readonly string[];
  spans: Readonly<Record<string, SectionColumnSpan>>;
}

const sameLayout = (a: CanvasLayout, b: CanvasLayout): boolean =>
  a.context === b.context && a.mode === b.mode && a.flowOnly === b.flowOnly && a.order.length === b.order.length
  && a.order.every((id, index) => id === b.order[index] && a.spans[id] === b.spans[id]);

/** The same placements, in any order: a move or a resize, not an add or a remove. */
const sameMembers = (a: CanvasLayout, b: CanvasLayout): boolean =>
  a.order.length === b.order.length && b.order.every((id) => id in a.spans);

/**
 * How long a change the canvas announced (`expectChange`) waits for the store or the shell to paint it: they paint
 * optimistically, at once, so this only bounds a change that never came (a drop back onto its own place).
 */
const EXPECTED_CHANGE_MS = 1000;
/** After Undo or Redo answers, how long a layout change still counts as that step's (its refresh follows the reply). */
const HISTORY_STEP_MS = 1500;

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
    NgTemplateOutlet,
    LayoutPicker,
    ProjectSectionFrame,
    ResizeGuide,
    SectionCreateDialog,
    Toast,
    SectionResizeHandle,
    ShortcutFrame,
  ],
  providers: [ProjectPageStore, ShortcutStore, CanvasMotion],
  host: {
    '[attr.data-removal-settling]': 'removalSettling() ? "" : null',
    // Calva chunk 1: where the person works is the section they focus or press in.
    '(focusin)': 'noteActiveSection($event)',
    '(pointerdown)': 'noteActiveSection($event)',
  },
  templateUrl: './project-canvas.html',
  styleUrl: './project-canvas.scss',
})
export class ProjectCanvas {
  readonly layoutToolsInHeader = input(false);
  readonly layoutTools = viewChild.required<TemplateRef<unknown>>('layoutToolbar');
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
  private readonly navigation = inject(NavigationContext);
  /** The section this canvas last reported as active (Calva chunk 1), to rename or clear only its own report. */
  private readonly publishedSection = signal<SectionId | null>(null);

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
  private gridDrag: {
    canvas: HTMLElement; items: HTMLElement[]; original: number; index: number; target: GridDragTarget;
    point: { x: number; y: number } | null; minHeight: string; cancelled: boolean;
  } | null = null;
  private gridDrop: { index: number; cancelled: boolean } | null = null;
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
  /**
   * The placement raised above its siblings (`section-canvas__item--raised`): from a pointer resize's press until its
   * last snap or rollback has finished animating, so no sibling passes over it (design review round 3, item 1c); a
   * keyboard resize raises it for its draft.
   */
  readonly raisedResize = signal<string | null>(null);
  protected readonly spanLabel = spanLabel;
  readonly keyboardMovePending = signal<ReadonlySet<string>>(new Set());
  /** Each placement's move keys pressed while its move was pending: their net move, in places. */
  private readonly queuedMoves = new Map<string, number>();
  readonly liveAnnouncement = signal('');
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly settings = inject(PrototypeSettings);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private pendingInsertion = signal<InsertionIntent | null>(null);
  private returnFocusTo: HTMLElement | null = null;
  /** The placement a dialog create just made; closing the dialog reveals it instead of returning focus. */
  private createdPlacementId: string | null = null;
  private releaseScrollHold: ScrollHoldHandle = Object.assign(() => undefined, { check: () => undefined });
  /** Slice 85.5: every canvas animation goes through it. */
  private readonly motion = inject(CanvasMotion);
  /**
   * The canvas's layout as displayed (Slice 85.5). The template, `displayedSpan`, the grid gaps, `atCanvasEnd` and the
   * guide read it; writes, `resolvePosition` and `layoutEditable` read the store. The motion entry sets it, inside a
   * View Transition's update callback for the person's own change.
   */
  private readonly displayedLayout = signal<CanvasLayout | null>(null);
  /** A layout switch is running: the cards' header tools are faded (design review round 2, item 7). */
  readonly switching = signal(false);
  /** The change the canvas just asked for, so the entry knows it is the person's own, or a gesture's result. */
  private expected: { kind: 'own' | 'gesture'; pace: MotionPace; until: number; settle: () => void } | null = null;
  private expectedTimer: ReturnType<typeof setTimeout> | null = null;
  /** The placement a pointer resize is running on: a gesture (step 6b animates its snaps). */
  private pointerResize: string | null = null;
  /** The latest pointer snap, so only its end lowers the raised card. */
  private snapSequence = 0;
  private snapRunning = false;
  private layoutSequence = 0;
  /** Undo or Redo is in flight, or answered moments ago: its layout change is the person's own. */
  private historyStepUntil = 0;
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
  /**
   * The mode the canvas shows (before the motion entry carries it over): the stored one, or flow with the flag off or on
   * a flow-only viewport (Slice 85.5, post-Gate-2: at or below 48rem, or a coarse primary pointer in portrait). A display
   * rule: the stored mode and the spans are untouched, so the project is still grid on a desktop.
   */
  readonly layoutMode = computed<ProjectLayoutMode>(() => canvasDisplayMode(this.projectLayoutMode(), {
    gridEnabled: this.settings.flags().gridProjectLayout,
    flowOnly: this.flowOnly(),
  }));
  /** The layout the inputs and the store say now; the motion entry carries it to `displayedLayout`. */
  private readonly targetLayout = computed<CanvasLayout>(() => {
    const placements = this.store.placements();
    return {
      context: `${this.projectId()}:${this.pageId()}:${this.store.canvasRevision()}`,
      mode: this.layoutMode(),
      flowOnly: this.flowOnly(),
      order: placements.map(placementId),
      spans: Object.fromEntries(placements.map((placement) => [placementId(placement), placementSpan(placement)])),
    };
  }, { equal: sameLayout });
  /** The mode the canvas shows: the store's once the motion entry has carried it over. */
  readonly displayedMode = computed<ProjectLayoutMode>(() => this.displayedLayout()?.mode ?? this.layoutMode());
  /**
   * The store's placements (their content is always current) in the displayed order. Until the entry has carried an
   * add or a remove over, which it does at once, the store's own order.
   */
  readonly displayedPlacements = computed<ProjectCanvasPlacement[]>(() => {
    const placements = this.store.placements();
    const shown = this.displayedLayout();
    if (shown === null || shown.order.length !== placements.length) return placements;
    const byId = new Map(placements.map((placement) => [placementId(placement), placement]));
    const ordered = shown.order.flatMap((id) => byId.get(id) ?? []);
    return ordered.length === placements.length ? ordered : placements;
  });
  /**
   * Insertion, add, drag and resize need a complete order and a page that is not read-only
   * (Slice 79: an archived project or ancestor shows its sections, never their layout writes).
   */
  readonly layoutEditable = computed(() => this.store.orderComplete() && !this.readOnly());
  /**
   * Slice 85.5: the canvas bar and its layout picker, with the flag on and off a flow-only viewport (Open question 1
   * (a), widened after Gate 2: wider than 48rem and not a coarse primary pointer in portrait, where the canvas always
   * shows flow, so a switch would change nothing visible). Not tied to `layoutEditable()`: a layout write names no
   * placement, so an incomplete order cannot misplace anything; a read-only page shows it disabled with its reason.
   */
  readonly showLayoutPicker = computed(() => this.settings.flags().gridProjectLayout && !this.flowOnly());
  /** At or below 48rem, or a coarse primary pointer in portrait (`FLOW_ONLY_QUERY`), kept current through a rotation. */
  readonly flowOnly = flowOnlyViewport();
  /** Slice 85.1 R8: on touch a section moves from its Section menu, so the item itself never drags. */
  protected readonly coarse = coarsePointer();
  /**
   * The pointer move's boundary (Slice 85.5 step 6a): the canvas's inline extent, so the lifted card never covers the
   * sidebar, and no block bound. CDK sorts by the clamped point, so a bound at the canvas's bottom kept a tall card's
   * grip out of a short last placement and its slot unreachable; the pointer and autoscroll bound it instead. CDK reads
   * the rect (`getBoundingClientRect`) when the press starts, and on every scroll of a drag asks whether the scrolled
   * element `contains` the boundary, so it is a real node: a detached one (never contained, so the scroll leaves the
   * rect alone) whose rect is the canvas's width.
   */
  readonly dragBounds = new ElementRef(
    Object.assign(document.createElement('div'), {
      getBoundingClientRect: (): DOMRect => {
        const canvas = this.canvasElement()?.getBoundingClientRect();
        const left = canvas?.left ?? 0;
        const width = canvas?.width ?? 0;
        return new DOMRect(left, -UNBOUNDED, width, UNBOUNDED * 2);
      },
    }),
  );
  /**
   * The Width menu's layout for every frame, or `null` where a width cannot change here: a read-only page, or a
   * flow-only viewport, where every placement is full width (Slice 85.5).
   */
  readonly widthMode = computed(() => !this.readOnly() && this.displayedMode() === 'grid' ? 'grid' : null);
  /** The guide's previewed width and, in grid, the resized placement's first column. */
  readonly resizeGuide = computed<{ span: SectionColumnSpan; start: number } | null>(() => {
    const id = this.activeResize();
    if (id === null) return null;
    const placements = this.displayedPlacements();
    const index = placements.findIndex((placement) => placementId(placement) === id);
    if (index < 0) return null;
    const spans = placements.map((placement) => this.displayedSpan(placement));
    return { span: spans[index]!, start: this.displayedMode() === 'grid' ? gridStartColumns(spans)[index]! : 0 };
  });
  /** The placements whose end edge is the canvas's (a full row in flow, the twelfth column in grid). */
  readonly atCanvasEnd = computed<ReadonlySet<string>>(() => {
    const placements = this.displayedPlacements();
    const spans = placements.map((placement) => this.displayedSpan(placement));
    const starts = this.displayedMode() === 'grid' ? gridStartColumns(spans) : spans.map(() => 0);
    return new Set(placements.filter((_, index) => starts[index]! + spans[index]! === 12).map((placement) => placementId(placement)));
  });
  /** Grid gaps are fine-pointer targets: touch adds from the rows between sections and the end (round 2, item 9). */
  readonly insertionGaps = computed<GridInsertionTarget[]>(() => {
    if (!this.layoutEditable() || this.displayedMode() !== 'grid' || this.coarse()) return [];
    const placements = this.displayedPlacements();
    return gridInsertionGaps(placements.map((placement) => this.layoutSpan(placement))).flatMap((gap) => {
      const hostPlacement = placements[gap.index - 1];
      if (hostPlacement === undefined) return [];
      return [{
        ...gap,
        hostId: placementId(hostPlacement),
        beforeId: placements[gap.index] === undefined ? null : placementId(placements[gap.index]!),
        hostSpan: this.layoutSpan(hostPlacement),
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
      const published = this.publishedSection();
      if (published !== null) this.navigation.clearActiveSection(published);
      this.destroyed = true;
      this.clearGridDrag();
      this.settleExpected();
      this.motion.skip();
      this.releaseArrivalWatch();
      this.releaseLift?.();
      this.releaseScrollHold();
    });
    this.watchActiveSection();
    this.watchRemovalSettling();
    this.watchLayoutChanges();
    this.watchFlowOnly();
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

  /** A focus or press inside a section makes it the one the person works in (Calva chunk 1). */
  noteActiveSection(event: Event): void {
    const target = event.target;
    if (!(target instanceof Element)) return;
    const id = target.closest('[data-section-item]')?.getAttribute('data-section-id');
    if (!id) return;
    this.publishedSection.set(id as SectionId);
    const found = this.store.sections().find((candidate) => candidate.id === id);
    if (found !== undefined) this.navigation.setActiveSection({ projectId: this.projectId(), sectionId: found.id, name: nameOf(found) });
  }

  /**
   * Keeps the navigation context's active section true to this canvas (Calva chunk 1): a section a link
   * opens becomes active, a renamed one is reported under its new name, and a removed one is cleared.
   */
  private watchActiveSection(): void {
    effect(() => {
      const target = this.targetSectionId();
      if (target !== null) untracked(() => this.publishedSection.set(target));
    });
    effect(() => {
      const id = this.publishedSection();
      if (id === null) return;
      const found = this.store.sections().find((candidate) => candidate.id === id);
      const projectId = this.projectId();
      untracked(() => {
        if (found === undefined) {
          if (!this.store.loading()) this.navigation.clearActiveSection(id);
          return;
        }
        this.navigation.setActiveSection({ projectId, sectionId: id, name: nameOf(found) });
      });
    });
  }

  placementName(placement: ProjectCanvasPlacement): string {
    return placement.kind === 'section'
      ? nameOf(placement.section)
      : shortcutNameOf(placement.shortcut.source, placement.shortcut.sourceProjectName);
  }

  /** The width shown: a resize's preview over the displayed layout's span. */
  displayedSpan(placement: ProjectCanvasPlacement): SectionColumnSpan {
    if (this.displayedMode() === 'flow') return 12;
    return this.resizePreview()[placementId(placement)] ?? this.layoutSpan(placement);
  }

  /** The displayed layout's span, without a preview. */
  private layoutSpan(placement: ProjectCanvasPlacement): SectionColumnSpan {
    return this.displayedLayout()?.spans[placementId(placement)] ?? placementSpan(placement);
  }

  /**
   * Slice 85.5: the state-keyed motion entry. A layout, order or span change reaching the inputs or the store does not
   * reach the template directly: this effect hands it to `CanvasMotion`, which carries it to `displayedLayout`. A first
   * render, a page change, an add or a remove and a gesture's own result (a drop, a resize's release, which showed it
   * already) land at once; the person's own discrete change (announced with `expectChange`, or Undo and Redo) runs in a
   * View Transition; anything else came from elsewhere and plays by FLIP. While a gesture runs, `CanvasMotion` holds a
   * change that would animate until the gesture ends (step 6a), and the gesture's own result supersedes it.
   */
  private watchLayoutChanges(): void {
    let stepping = false;
    effect(() => {
      const pending = this.history?.transitionPending() ?? null;
      if (pending !== null) this.historyStepUntil = Number.POSITIVE_INFINITY;
      else if (stepping) this.historyStepUntil = performance.now() + HISTORY_STEP_MS;
      stepping = pending !== null;
    });
    effect(() => {
      const next = this.targetLayout();
      untracked(() => this.present(next));
    });
  }

  private present(next: CanvasLayout): void {
    const shown = this.displayedLayout();
    if (shown !== null && sameLayout(shown, next)) return;
    const resizing = this.activeResize();
    if (next.mode === 'flow' && resizing !== null) {
      this.clearResizePreview(resizing);
      this.endResize(resizing);
    }
    const expected = this.takeExpected();
    // A rotation or a window resize that crosses the flow-only rule lands at once: the viewport itself just jumped, and
    // the canvas follows it in the same frame, as everything else on the page does (post-Gate-2).
    const kind: MotionKind =
      shown === null || shown.context !== next.context || !sameMembers(shown, next) || expected?.kind === 'gesture'
      || shown.flowOnly !== next.flowOnly ? 'instant'
      : expected?.kind === 'own' || performance.now() < this.historyStepUntil ? 'discrete' : 'elsewhere';
    const switching = kind !== 'instant' && shown !== null && shown.mode !== next.mode;
    // Round 2, item 7: the canvas holds the larger of its old and new heights until the switch ends.
    const heldHeight = switching ? this.canvasElement()?.getBoundingClientRect().height ?? 0 : 0;
    const sequence = ++this.layoutSequence;
    const run = this.motion.run({
      kind,
      pace: shown !== null && shown.mode !== next.mode ? 'slow' : expected?.pace ?? 'base',
      apply: () => {
        if (shown?.mode === 'grid' && this.targetLayout().mode === 'flow') this.keepFocusThroughViewportChange();
        this.displayedLayout.set(this.targetLayout());
        this.switching.set(switching);
      },
      render: () => this.renderNow(),
      rendered: () => {
        this.releaseScrollHold.check();
        if (heldHeight > 0) this.holdCanvasHeight(heldHeight);
      },
      items: () => this.placementElements(),
    });
    void run.updateCallbackDone.then(() => expected?.settle());
    void run.finished.then(() => {
      if (this.layoutSequence !== sequence) return;
      this.switching.set(false);
      this.holdCanvasHeight(0);
    });
  }

  /**
   * Post-Gate-2 (WCAG 2.4.3): a rotation or a window resize across the flow-only rule removes the picker, the Width tool
   * and the resize handles, or brings them back (and a card's new width can fold its tools). Focus the change took goes
   * to the nearest control that shows: in a card, its Width tool or else its first tool (grip or Section button); from
   * the picker, the first card's first tool, which follows it in the reading order, or else the canvas. Focus the
   * change left alone stays. The effect runs before the template takes the change, so it still sees where focus was.
   */
  private watchFlowOnly(): void {
    let previous: boolean | null = null;
    effect(() => {
      const flowOnly = this.flowOnly();
      const changed = previous !== null && previous !== flowOnly;
      previous = flowOnly;
      if (changed) untracked(() => this.keepFocusThroughViewportChange());
    });
  }

  private lastLayoutPickerFocus: HTMLElement | null = null;

  protected noteLayoutPickerFocus(event: FocusEvent): void {
    if (event.target instanceof HTMLElement) this.lastLayoutPickerFocus = event.target;
  }

  protected leaveLayoutPickerFocus(event: FocusEvent): void {
    if (event.relatedTarget !== null || !this.flowOnly()) this.lastLayoutPickerFocus = null;
  }

  private keepFocusThroughViewportChange(): void {
    const active = document.activeElement;
    if (!(active instanceof HTMLElement)) return;
    // When the header renders first, its picker may already be detached before this effect.
    const fromRemovedBar = active === document.body && this.flowOnly()
      && this.lastLayoutPickerFocus?.isConnected === false;
    this.lastLayoutPickerFocus = null;
    const fromBar = fromRemovedBar || (active.closest('[data-canvas-bar]') !== null
      && this.host.nativeElement.closest('.project-workspace__main')?.contains(active) === true);
    if (!fromBar && !this.host.nativeElement.contains(active)) return;
    const fromOwnBar = fromBar || active.closest('[data-canvas-bar]') !== null;
    const card = active.closest<HTMLElement>('[data-section-canvas] > .section-canvas__item');
    const id = card?.dataset['sectionId'] ?? card?.dataset['shortcutId'] ?? null;
    if (!fromOwnBar && id === null) return;
    afterNextRender(() => {
      const now = document.activeElement;
      if (now !== null && now !== document.body && now.isConnected && shows(now)) return;
      if (id !== null) {
        const placement = this.placementElement(id);
        if (placement !== null) focusFirstShown(placement, WIDTH_ANCHOR) ?? focusFirstShown(placement, MOVE_ANCHOR);
        return;
      }
      const first = this.placementElements()[0];
      if ((first === undefined ? null : focusFirstShown(first, MOVE_ANCHOR)) === null) this.canvasElement()?.focus();
    }, { injector: this.injector });
  }

  /**
   * Says the next layout change is the canvas's own: `own` (a discrete change, a View Transition at `pace`) or
   * `gesture` (lands at once). Resolves once that change is in the DOM, or after `EXPECTED_CHANGE_MS` if none came.
   */
  private expectChange(kind: 'own' | 'gesture', pace: MotionPace = 'base'): Promise<void> {
    this.settleExpected();
    return new Promise<void>((resolve) => {
      const expected = { kind, pace, until: performance.now() + EXPECTED_CHANGE_MS, settle: resolve };
      this.expected = expected;
      this.expectedTimer = setTimeout(() => {
        if (this.expected === expected) this.settleExpected();
      }, EXPECTED_CHANGE_MS);
    });
  }

  private takeExpected(): { kind: 'own' | 'gesture'; pace: MotionPace; settle: () => void } | null {
    const expected = this.expected;
    if (this.expectedTimer !== null) clearTimeout(this.expectedTimer);
    this.expectedTimer = null;
    this.expected = null;
    if (expected === null) return null;
    if (performance.now() > expected.until) {
      expected.settle();
      return null;
    }
    return expected;
  }

  private settleExpected(): void {
    this.takeExpected()?.settle();
  }

  /** Inside a View Transition's update callback: render the new state now. */
  private renderNow(): void {
    if (!this.destroyed) this.changeDetector.detectChanges();
  }

  private canvasElement(): HTMLElement | null {
    return this.host.nativeElement.querySelector<HTMLElement>('[data-section-canvas]');
  }

  private placementElements(): HTMLElement[] {
    return [...this.host.nativeElement.querySelectorAll<HTMLElement>('[data-section-canvas] > .section-canvas__item')];
  }

  /** Holds the canvas at least `height` tall during a switch, so nothing below it snaps; 0 lets it go. */
  private holdCanvasHeight(height: number): void {
    const canvas = this.canvasElement();
    if (canvas === null) return;
    canvas.style.minHeight = height > canvas.getBoundingClientRect().height ? `${height}px` : '';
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

  /**
   * A resize's live width. A keyboard step is a discrete change, so it runs through `CanvasMotion` on the fast token
   * (and is dropped if the resize ended before its transition's update callback); a pointer's snap is the gesture
   * itself, rendered at once and animated by `CanvasMotion.snap` on the fast token (step 6b).
   */
  setResizePreview(id: string, span: SectionColumnSpan): void {
    if (this.widthMode() !== 'grid' || this.layoutMode() !== 'grid') return;
    const apply = () => this.resizePreview.update((current) => ({ ...current, [id]: span }));
    if (this.pointerResize === id) {
      this.snapResize(id, 'fast', apply);
      return;
    }
    if (this.activeResize() !== id) {
      apply();
      return;
    }
    this.runDiscrete('fast', () => {
      if (this.activeResize() === id) apply();
    });
  }

  /** One discrete change the canvas makes to its own displayed state (a keyboard resize step, its Escape). */
  private runDiscrete(pace: MotionPace, apply: () => void): void {
    this.motion.run({
      kind: 'discrete',
      pace,
      apply,
      render: () => this.renderNow(),
      rendered: () => this.releaseScrollHold.check(),
      items: () => this.placementElements(),
    });
  }

  /**
   * A pointer resize's snap or rollback (step 6b): rendered at once, then each plate slides from where it showed, the
   * resized plate's growth is revealed, and each handle (and the resized one's badge) follows its card's end edge. Plates, not wrappers: the
   * wrappers keep the layout boxes everything else reads.
   */
  private snapResize(id: string, pace: MotionPace, apply: () => void): void {
    const finished = this.motion.snap({
      pace,
      apply,
      render: () => this.renderNow(),
      rendered: () => this.releaseScrollHold.check(),
      placements: () => this.placementElements().flatMap((item) => {
        const plate = plateOf(item);
        if (plate === null) return [];
        // Every handle's bar follows its card's end edge, so one shown again after a rollback is never ahead of its
        // plate; the handle's target stays at its layout place, so a press there lands while the bar slides.
        const edges = [...item.querySelectorAll<HTMLElement>(':scope > app-section-resize-handle .mark, :scope > [data-span-badge]')];
        const resized = item.dataset['sectionId'] === id || item.dataset['shortcutId'] === id;
        return [resized ? { item, plate, edges, resized } : { item, plate, edges }];
      }),
    });
    const sequence = ++this.snapSequence;
    this.snapRunning = true;
    // The card stays raised until its last snap has finished, unless another resize has raised its own.
    void finished.then(() => {
      if (this.snapSequence !== sequence) return;
      this.snapRunning = false;
      if (this.raisedResize() === id && this.activeResize() !== id) this.raisedResize.set(null);
    });
  }

  clearResizePreview(id: string): void {
    this.resizePreview.update((current) => {
      if (!(id in current)) return current;
      const next = { ...current };
      delete next[id];
      return next;
    });
  }

  /** A resize began; a pointer's is a gesture, so no View Transition runs until it ends. */
  startResize(placement: ProjectCanvasPlacement, source: ResizeSource = 'keyboard'): void {
    if (this.widthMode() !== 'grid' || this.layoutMode() !== 'grid') return;
    const id = placementId(placement);
    this.activeResize.set(id);
    this.raisedResize.set(id);
    if (source === 'pointer' && this.pointerResize === null) {
      this.pointerResize = id;
      this.motion.beginGesture();
    }
  }

  /**
   * A pointer release, Enter or blur: one write, one history step, one announcement. The preview already showed the
   * width, so the store's change is a gesture's result and lands at once.
   */
  commitResize(placement: ProjectCanvasPlacement, span: SectionColumnSpan): void {
    const id = placementId(placement);
    this.clearResizePreview(id);
    this.endResize(id);
    this.writeSpan(placement, span);
  }

  /**
   * Escape or a cancelled pointer: a keyboard draft's width goes back as a discrete change, a pointer's through the
   * snap on the base token (the rollback, step 6b).
   */
  cancelResize(placement: ProjectCanvasPlacement): void {
    const id = placementId(placement);
    if (this.pointerResize === id) {
      // The rollback renders the resize's end with it: the guide, the badge and the hidden handles go in the same frame
      // the width goes back (design review round 3, item 1).
      this.snapResize(id, 'base', () => {
        this.clearResizePreview(id);
        this.activeResize.set(null);
      });
      this.endResize(id);
      this.announce('Resize cancelled.');
      return;
    }
    if (!(id in this.resizePreview())) this.clearResizePreview(id);
    else this.runDiscrete('base', () => this.clearResizePreview(id));
    if (this.endResize(id)) this.announce('Resize cancelled.');
  }

  private writeSpan(placement: ProjectCanvasPlacement, span: SectionColumnSpan): void {
    if (this.widthMode() !== 'grid' || this.layoutMode() !== 'grid') return;
    if (span === placementSpan(placement)) return;
    const id = placementId(placement);
    const focusInCard = this.placementElement(id)?.contains(document.activeElement) === true;
    const shown = this.expectChange('gesture');
    this.announce(spanAnnouncement(this.placementName(placement), this.layoutMode(), span));
    if (placement.kind === 'section') void this.store.setColumnSpan(placement.section.id, span);
    else void this.store.setColumnSpanShortcut(placement.shortcut.id, span);
    if (focusInCard) {
      void shown.then(() => {
        if (!this.destroyed) afterNextRender(() => this.keepFocusShown(id, WIDTH_ANCHOR), { injector: this.injector });
      });
    }
  }

  /**
   * Design review round 3d (must-fix 1, WCAG 2.4.3): a new width can fold or unfold a narrow card's tools (a container
   * query), hiding the control that had focus, which the browser then drops to the body. Focus lost that way goes to the
   * card's control that shows (`anchor`); focus the person moved elsewhere is left alone.
   */
  private keepFocusShown(id: string, anchor: string): void {
    const card = this.placementElement(id);
    if (card === null) return;
    const active = document.activeElement;
    const lost = active === null || active === document.body || (card.contains(active) && !shows(active));
    if (lost) focusFirstShown(card, anchor);
  }

  private placementElement(id: string): HTMLElement | null {
    return this.placementElements().find((element) => element.dataset['sectionId'] === id || element.dataset['shortcutId'] === id) ?? null;
  }

  /** Ends the resize of `id`, if it is the one running; says whether it was. */
  private endResize(id: string): boolean {
    const pointer = this.pointerResize === id;
    if (pointer) {
      this.pointerResize = null;
      this.motion.endGesture();
    }
    // A pointer's last snap lowers the card when it has finished (`snapResize`); anything else lowers it now.
    if (!(pointer && this.snapRunning) && this.raisedResize() === id) this.raisedResize.set(null);
    if (this.activeResize() !== id) return false;
    this.activeResize.set(null);
    return true;
  }


  /**
   * A CDK drag is a gesture (Slice 85.5): no View Transition runs and a layout change from elsewhere is held until it
   * ends. In grid the sort's plates start where their wrappers are.
   */
  dragStarted(event?: CdkDragStart): void {
    this.gridDrop = null;
    this.sorting.set(true);
    // CDK's preview is a clone of the card, grip and ids and all, left in the document until it settles: a picture of
    // the card, so assistive technology and the pointer skip it (the card itself is in its slot).
    for (const preview of document.querySelectorAll<HTMLElement>('.section-canvas__item.cdk-drag-preview')) {
      preview.setAttribute('aria-hidden', 'true');
      preview.setAttribute('inert', '');
    }
    this.motion.beginGesture();
    if (event === undefined || this.displayedMode() !== 'grid') return;
    const canvas = this.canvasElement();
    const items = this.placementElements();
    const original = items.indexOf(event.source.getPlaceholderElement());
    if (canvas === null || original < 0) return;
    const bounds = canvas.getBoundingClientRect();
    const boxes = items.map((item) => {
      const { left, right, top, bottom } = item.getBoundingClientRect();
      return { left: left - bounds.left, right: right - bounds.left, top: top - bounds.top, bottom: bottom - bounds.top };
    });
    this.gridDrag = {
      canvas, items, original, index: original, target: new GridDragTarget(boxes, original),
      point: null, minHeight: canvas.style.minHeight, cancelled: false,
    };
    // Do not pull the canvas out from under the cursor if a different packing is shorter.
    canvas.style.minHeight = `${bounds.height}px`;
    this.motion.trackSort(items);
    document.addEventListener('scroll', this.gridScrolled, { capture: true, passive: true });
  }

  /** CDK keeps lift, scroll and settle; Grid owns the slot, independent of its rendered position. */
  dragMoved({ event }: CdkDragMove): void {
    if (this.gridDrag === null) return;
    const point = 'touches' in event ? event.touches[0] : event;
    if (point === undefined) return;
    this.gridDrag.point = { x: point.clientX, y: point.clientY };
    this.updateGridSlot();
  }

  private readonly gridScrolled = (event: Event): void => {
    const drag = this.gridDrag;
    if (drag !== null && event.target instanceof Node && event.target.contains(drag.canvas)) this.updateGridSlot();
  };

  private updateGridSlot(): void {
    const drag = this.gridDrag;
    if (drag === null || drag.point === null || drag.cancelled) return;
    const { x, y } = drag.point;
    const bounds = drag.canvas.getBoundingClientRect();
    if (x < bounds.left || x > bounds.right || y < bounds.top || y > bounds.bottom) return;
    this.showGridSlot(drag.target.at(x - bounds.left, y - bounds.top));
  }

  private showGridSlot(index: number): void {
    const drag = this.gridDrag;
    if (drag === null || index === drag.index) return;
    drag.index = index;
    // CSS order is temporary visual packing only. Do not move Angular's or CDK's DOM nodes.
    const ordered = [...drag.items];
    ordered.splice(index, 0, ordered.splice(drag.original, 1)[0]!);
    ordered.forEach((item, order) => { item.style.order = String(order); });
    this.motion.slidePlates(drag.items.flatMap((item) => {
      const plate = plateOf(item);
      return plate === null ? [] : [{ item, plate }];
    }));
  }

  dragReleased({ event }: CdkDragRelease): void {
    const drag = this.gridDrag;
    if (drag === null) return;
    // Lock the shown slot while CDK settles the released card.
    drag.point = null;
    const point = 'changedTouches' in event ? event.changedTouches[0] : event;
    const { left, right, top, bottom } = drag.canvas.getBoundingClientRect();
    if (event.type === 'touchcancel' || point === undefined || point.clientX < left || point.clientX > right
        || point.clientY < top || point.clientY > bottom) {
      drag.cancelled = true;
      this.showGridSlot(drag.original);
    }
  }

  private clearGridDrag(): void {
    const drag = this.gridDrag;
    if (drag === null) return;
    document.removeEventListener('scroll', this.gridScrolled, true);
    for (const item of drag.items) item.style.removeProperty('order');
    drag.canvas.style.minHeight = drag.minHeight;
    this.gridDrag = null;
  }

  dragEnded(): void {
    const drag = this.gridDrag;
    this.gridDrop = drag === null ? null : { index: drag.index, cancelled: drag.cancelled };
    this.clearGridDrag();
    this.sorting.set(false);
    this.motion.endSort();
    this.motion.endGesture();
  }

  /** The picker's choice: the shell paints it at once, and the switch is the person's own (a View Transition). */
  chooseLayout(mode: ProjectLayoutMode): void {
    void this.expectChange('own', 'slow');
    this.onLayoutModeChange()(mode);
    // Design review round 3 (accessibility, nit 10): a pointer's choice is said in the live region, as a resize's or a
    // move's is; a keyboard choice is heard as the focused segment's pressed state, so it is not said twice.
    const active = document.activeElement;
    const keyboard = active instanceof HTMLElement && active.closest('app-layout-picker') !== null && focusVisible(active);
    if (!keyboard) this.announce(`Layout set to ${mode}.`);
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

  readonly canAddSection = computed(() => this.layoutEditable() && !this.sorting());

  appendSectionFrom(opener: HTMLElement): void {
    this.openCreate({ kind: 'end', beforeId: null, columnSpan: 12 }, opener);
  }

  openCreate(intent: InsertionIntent, opener?: HTMLElement): void {
    if (!this.canAddSection()) return;
    this.releaseLift = this.lifts.open(() => this.closeCreate());
    this.pendingInsertion.set(intent);
    this.returnFocusTo = opener ?? (document.activeElement instanceof HTMLElement ? document.activeElement : null);
    this.createdPlacementId = null;
    this.createDialogOpen.set(true);
  }

  unknownMoveKeydown(event: KeyboardEvent, id: string): void {
    const direction = moveDirectionFor(event.key);
    if (direction === null) return;
    event.preventDefault();
    if (!this.store.orderComplete()) return;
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
    const gridDrop = this.gridDrop;
    this.gridDrop = null;
    const currentIndex = gridDrop?.index ?? event.currentIndex;
    // Outside Grid or back where it started: nothing to write or say.
    if (gridDrop?.cancelled || event.previousIndex === currentIndex) return;
    const placements = this.store.placements();
    const moved = placements.find((placement) => placementId(placement) === id);
    const position = this.storePositionOfDrop(id, event.previousIndex, currentIndex);
    // The drop showed where it lands: the store's new order is the gesture's result and lands at once.
    void this.expectChange('gesture');
    const persisted = isShortcut
      ? await this.store.moveShortcut(id as SectionShortcutId, position)
      : await this.store.moveSection(id as SectionId, position);
    if (persisted && moved !== undefined) {
      this.announce(`Moved ${this.placementName(moved)} to position ${position + 1} of ${placements.length}.`);
    }
    if (!persisted && this.pageId() === droppedPageId) {
      this.canvasMounted.set(false);
      this.changeDetector.detectChanges();
      this.canvasMounted.set(true);
      this.changeDetector.detectChanges();
    }
  }

  /**
   * Drop indices count the displayed order, which a change from elsewhere held during the drag leaves behind the
   * store's (step 9 review). The drop keeps the neighbour it showed: moved down, the placement lands after the one now
   * displayed before it; moved up, before the one now displayed after it. With nothing held the two orders agree and
   * this is `currentIndex`.
   */
  private storePositionOfDrop(id: string, previousIndex: number, currentIndex: number): number {
    const shown = this.displayedPlacements().map(placementId).filter((other) => other !== id);
    const rest = this.store.placements().map(placementId).filter((other) => other !== id);
    if (currentIndex > previousIndex) {
      const after = shown[currentIndex - 1];
      return after === undefined ? 0 : rest.indexOf(after) + 1;
    }
    const before = shown[currentIndex];
    return before === undefined || !rest.includes(before) ? rest.length : rest.indexOf(before);
  }

  /**
   * A grip's or the Section menu's one-place move. A move key pressed while this placement's move is pending is queued
   * (design review round 3, accessibility item 5): the queued presses' net move runs as one more move once the pending
   * one has landed and focus is back on the grip.
   */
  async moveWithKeyboard(id: string, direction: 'previous' | 'next'): Promise<void> {
    const step = direction === 'previous' ? -1 : 1;
    if (this.keyboardMovePending().has(id)) {
      this.queuedMoves.set(id, (this.queuedMoves.get(id) ?? 0) + step);
      return;
    }
    await this.moveBy(id, step);
  }

  private async moveBy(id: string, delta: number): Promise<void> {
    if (!this.layoutEditable()) return;
    // A drag, or its drop's settle, holds the dragged wrapper out of the list: one move at a time (step 6a).
    if (this.sorting()) return;
    const placements = this.store.placements();
    const from = placements.findIndex((placement) => placementId(placement) === id);
    if (from < 0) return;
    const position = Math.max(0, Math.min(placements.length - 1, from + delta));
    if (position === from) return;
    const moved = placements[from]!;
    // Design review round 3d (should-fix 2): a move from the Section menu comes back to that card's Section button (the
    // menu-button pattern, as on touch), so a folded card's grip does not become a tab stop; a grip's move keeps the grip.
    const fromMenu = document.activeElement instanceof HTMLElement && document.activeElement.matches('[data-section-menu-open]')
      && this.placementElement(id)?.contains(document.activeElement) === true;
    this.keyboardMovePending.update((current) => new Set(current).add(id));
    // A discrete change of the person's own: a View Transition. Focus waits for its update callback, so it lands on
    // the new DOM, not the old state's snapshot.
    const shown = this.expectChange('own');
    const ok = moved.kind === 'section'
      ? await this.store.moveSection(moved.section.id, position)
      : await this.store.moveShortcut(moved.shortcut.id, position);
    if (ok) {
      this.announce(`Moved ${this.placementName(moved)} to position ${position + 1} of ${placements.length}.`);
    }
    await shown;
    if (this.destroyed) return;
    afterNextRender(() => {
      // A grip's move keeps the grip; a menu's (and every move on touch, Slice 85.1 R8, where there is no grip) the
      // moved card's Section button that shows.
      const card = this.placementElement(id);
      if (card !== null) focusFirstShown(card, fromMenu ? '[data-section-menu-open]' : MOVE_ANCHOR);
      const queued = ok ? this.queuedMoves.get(id) ?? 0 : 0;
      this.queuedMoves.delete(id);
      this.keyboardMovePending.update((current) => {
        const next = new Set(current);
        next.delete(id);
        return next;
      });
      if (queued !== 0) void this.moveBy(id, queued);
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
  readonly saveSectionConfig = (id: SectionId, config: SectionConfig, guard?: SectionConfigWriteGuard) =>
    this.store.updateConfig(id, config, guard);

  projectDataChanged(): void {
    this.store.notifyProjectDataChanged();
    this.onProjectDataChange()();
  }

}

/** The canvas's own create refusals: product sentences with no host reason, so no Details (Slice 78). */
const refusal = (sentence: string): Failure => ({ sentence, reason: null });
/** A placement wrapper's one plate, the card (step 6a). */
const plateOf = (item: HTMLElement): HTMLElement | null => item.querySelector<HTMLElement>(':scope > .section-canvas__plate');

/** The drag boundary's block extent either side of the viewport: far enough that nothing clamps. */
const UNBOUNDED = 1_000_000;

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

