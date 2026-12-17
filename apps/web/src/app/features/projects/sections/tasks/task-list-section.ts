import type { ArrivalOutcome, SectionContentInputs, TaskArrival } from '../section-contract';
import { passUnderBar, scrollParentOf } from './sticky-edge';
import { CdkDrag, CdkDragDrop, CdkDropList } from '@angular/cdk/drag-drop';
import {
  ChangeDetectionStrategy,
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
  viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';
import { isSubproject, nameOf, type ProjectSection, type SectionConfig, type SectionId, type Task, type TaskId, type TaskPriority, type TaskStatus } from '@cwm/contracts';
import { TaskDetailDrawer, type TaskOwner } from '../../../tasks/task-detail-drawer';
import { TaskDrawerCoordinator } from '../../../tasks/task-drawer-coordinator';
import { PendingTaskRow } from '../../../tasks/pending-task-row';
import { TaskListStore } from '../../../tasks/task-list-store';
import { TaskRow } from '../../../tasks/task-row';
import { ProjectPageStore } from '../../project-page-store';
import { ProjectWorkspaceStore } from '../../project-workspace-store';
import { SHELL_NARROW_QUERY } from '../../../../core/shell/app-shell';
import { LiftFocus } from '../../../../shared/lifts/lift-focus';
import { LiftStack } from '../../../../shared/lifts/lift-stack';
import { Toast } from '../../../../shared/feedback/toast';
import { FailureMessage } from '../../../../shared/feedback/failure-message';
import { PinnedFailureDirective } from '../../../../shared/feedback/pinned-failure.directive';
import { ReceiptToast } from '../../../../core/history/receipt-toast';
import { taskRemovedFeedback } from '../../history/history-feedback';
import type { OwnerLink } from '../../../../shared/projects/task-link';

/** A CDK drop-list id per section, so two lists on one canvas can be connected by name. */
export const taskListDropId = (id: SectionId): string => `task-list-${id}`;

/**
 * §30's Task List section. It owns no task logic: `TaskListStore`, `TaskRow` and
 * `TaskDetailDrawer` are Slice 7's, reused as they are (§66 — a section should be removable
 * without destabilising unrelated code, which is only true if it adds nothing of its own).
 *
 * The store is **provided here, one per section**. It used to be provided by the project page
 * so that two Task Lists could not drift; under
 * docs/decisions/2026-09-sections-own-their-data.md a `task-list` owns its rows, so two of
 * them *must* differ, and sharing one store would render the same list twice. Header
 * progress is unaffected — it reads §39's canonical project-wide answer, not this store.
 */
/** A failed read's banner over rows created since (Slice 82.2 R5.2). */
const PARTIAL_LIST_SENTENCE = 'Your new tasks are saved. The rest of this list didn’t load.';

@Component({
  selector: 'app-task-list-section',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkDrag, CdkDropList, TaskRow, PendingTaskRow, TaskDetailDrawer, Toast, RouterLink, FailureMessage, PinnedFailureDirective],
  providers: [TaskListStore],
  templateUrl: './task-list-section.html',
  styleUrl: './task-list-section.scss',
  host: { '(pointerdown)': 'arrivalPointerdown($event)', '(focusout)': 'arrivalFocusout($event)' },
})
export class TaskListSection {
  readonly section = input.required<ProjectSection>();
  /** Part of the shared content contract; this section keeps no configuration of its own. */
  readonly onConfigChange = input.required<(config: SectionConfig) => void>();
  readonly onProjectDataChange = input.required<() => void>();
  readonly projectDataRevision = input.required<number>();
  readonly projectHierarchyRevision = input.required<number>();
  readonly readOnly = input(false);
  readonly dragging = signal(false);
  readonly sourceLink = input<SectionContentInputs['sourceLink']>(null);
  /** Each shortcut row's link, naming its task (Slice 82.1, R2.1); built once per change, not per check. */
  readonly rowLinks = computed(() => {
    const source = this.sourceLink();
    const links = new Map<TaskId, OwnerLink>();
    if (source === null) return links;
    for (const task of this.store.tasks()) links.set(task.id, { ...source, queryParams: { task: task.id } });
    return links;
  });
  readonly onOpenArchive = input<(returnTo: HTMLElement) => void>(() => {});
  /** The frame's header count; given because the registry marks Task List `summary: true` (Slice 79). */
  readonly reportSummary = input<((text: string | null) => void) | null>(null);
  /** A task link's arrival; given because the registry marks Task List `arrival: true` (Slice 82.1, R2.2). */
  readonly arrival = input<TaskArrival | null>(null);
  readonly reportArrival = input<((key: string, outcome: ArrivalOutcome, fromDestroy?: true) => void) | null>(null);
  readonly arrivalMayMove = input<(() => boolean) | null>(null);
  /** The row a task link landed on, marked "Opened from link" until the person acts in the list (R2.3). */
  readonly arrivedTaskId = signal<TaskId | null>(null);
  /** The last arrival key given, kept after the input turns `null` so the destroy report can name it. */
  private arrivalKey: string | null = null;
  private arrivalAnswered = false;
  /** `unavailable` is said once per key; the read count it was said at, so a retry is a newer answer. */
  private arrivalUnavailableAt: number | null = null;
  /** The arrived title took focus by arrival, so its first `focusout` releases the mark. */
  private arrivalFocused = false;
  private arrivalReport: ((key: string, outcome: ArrivalOutcome, fromDestroy?: true) => void) | null = null;

  readonly store = inject(TaskListStore);
  readonly toast = new ReceiptToast();
  readonly deleteRecovery = signal<{ id: TaskId; title: string } | null>(null);
  private recoverySnapshot: readonly Task[] | null = null;
  private deleteGeneration = 0;
  /** Row Deletes awaiting their reply; while any is, lost focus belongs to its toast, not the drawer. */
  private deletesInFlight = 0;
  private currentSectionId: SectionId | null = null;
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly stack = inject(LiftStack);
  private readonly coordinator = inject(TaskDrawerCoordinator, { optional: true });
  private readonly drawer = viewChild(TaskDetailDrawer);
  private readonly stuckSentinel = viewChild<ElementRef<HTMLElement>>('stuckSentinel');
  readonly narrow = signal(false);
  private openedTaskId: TaskId | null = null;
  private openedDrawer: TaskDetailDrawer | null = null;
  private drawerFocus: LiftFocus | null = null;
  private releaseStack: (() => void) | null = null;
  private releaseCoordinator: (() => void) | null = null;
  private destroyed = false;
  /**
   * Optional on purpose. The section needs the *canvas* to know which other lists exist,
   * but §66 asks that a section stay removable and renderable on its own — a hard
   * dependency would make it un-mountable outside a project page. Without a page, the list
   * simply connects to nothing and drag-between-lists is unavailable.
   */
  private readonly page = inject(ProjectPageStore, { optional: true });
  /** The shell's workspace, which names the drawer's owner; absent outside a project page. */
  private readonly workspace = inject(ProjectWorkspaceStore, { optional: true });
  /**
   * The drawer's owner fact (Slice 84 R1.3): the workspace's project when it owns this list, by
   * name and kind. Null without a workspace or on another project's list (a shortcut), so the
   * drawer draws no owner rather than an id.
   */
  readonly owner = computed<TaskOwner | null>(() => {
    const project = this.workspace?.project();
    if (!project || project.id !== this.section().projectId) return null;
    return { kind: isSubproject(project) ? 'Work item' : 'Project', name: project.name };
  });

  readonly dropId = computed(() => taskListDropId(this.section().id));
  readonly createErrorId = computed(() => `quick-create-error-${this.section().id}`);
  readonly receiveErrorId = computed(() => `tasks-receive-error-${this.section().id}`);
  /** What a pinned drag-receive failure is called: the list it failed to land in. */
  readonly name = computed(() => nameOf(this.section()));
  /**
   * "12 tasks", open and done, once a read has answered. While loading, after a failed read and
   * at zero there is none: the loading line, the banner or the empty sentence speaks (Slice 79).
   */
  readonly summary = computed(() => {
    if (this.store.loading() || this.store.error() !== null) return null;
    const count = this.store.tasks().length;
    return count === 0 ? null : count === 1 ? '1 task' : `${count} tasks`;
  });
  /** The polite line that says a quick-add landed; the row itself is the visible confirmation. */
  readonly announcement = signal('');

  /**
   * The other task lists on this canvas, named explicitly rather than through
   * `cdkDropListGroup`: a group would also connect the canvas's own section-reorder list,
   * and dropping a task onto the canvas is not an operation.
   */
  readonly connectedDropIds = computed(() =>
    !this.readOnly()
      ? (this.page?.sections() ?? [])
      .filter((section) => section.type === 'task-list' && section.id !== this.section().id)
      .map(({ id }) => taskListDropId(id))
      : [],
  );

  constructor() {
    const destroy = inject(DestroyRef);
    // The bar renders only once the list is writable, which can be after the first render (Step 5 real
    // use at 320), and leaves when it is read-only: the watcher follows the sentinel as it comes and goes.
    effect((onCleanup) => {
      const sentinel = this.stuckSentinel()?.nativeElement;
      if (sentinel === undefined) return;
      onCleanup(untracked(() => this.watchStuck(sentinel)));
    });
    const media = globalThis.matchMedia?.(SHELL_NARROW_QUERY);
    if (media) {
      this.narrow.set(media.matches);
      const change = (event: { matches: boolean }): void => {
        if (event.matches === this.narrow()) return;
        this.closeDrawer();
        this.narrow.set(event.matches);
      };
      media.addEventListener('change', change);
      destroy.onDestroy(() => media.removeEventListener('change', change));
    }
    destroy.onDestroy(() => {
      // If no answer came, the canvas must not wait for ever; after one, it may clear its note.
      if (this.arrivalKey !== null) this.arrivalReport?.(this.arrivalKey, this.arrivalAnswered ? 'released' : 'unavailable', true);
      this.destroyed = true;
      // A collapsed or removed list's count would go stale in the header, so it goes with it.
      this.reportSummary()?.(null);
      this.openedDrawer?.hide();
      this.releaseStack?.();
      this.releaseCoordinator?.();
    });
    effect(() => {
      const arrival = this.arrival();
      const answer = this.store.readAnswer();
      untracked(() => this.arrive(arrival, answer));
    });
    // Selecting any row is acting in the list: the arrival mark goes (R2.3).
    effect(() => {
      if (this.store.selectedTaskId() !== null) untracked(() => this.releaseArrival());
    });
    effect(() => {
      const task = this.store.selectedTask();
      const drawer = this.drawer();
      untracked(() => {
        if (task === null) {
          if (this.openedTaskId !== null) this.closeDrawer();
          return;
        }
        if (!drawer || task.id === this.openedTaskId) return;
        this.openedTaskId = task.id;
        this.openedDrawer = drawer;
        this.drawerFocus = new LiftFocus(this.taskTitle(task.id), () => this.quickTitle());
        this.releaseStack?.();
        this.releaseStack = this.stack.open(() => this.closeDrawer());
        this.releaseCoordinator?.();
        this.releaseCoordinator = this.coordinator?.select(this.section().id, () => this.closeDrawer()) ?? null;
        this.focusDrawer(task.id, drawer);
      });
    });
    effect(() => {
      const sectionId = this.section().id;
      if (this.currentSectionId !== sectionId) {
        this.currentSectionId = sectionId;
        this.deleteGeneration += 1;
        this.deleteRecovery.set(null);
        this.toast.close('navigation');
      }
    });
    effect(() => {
      const recovery = this.deleteRecovery();
      const tasks = this.store.tasks();
      if (recovery !== null && tasks !== this.recoverySnapshot && tasks.some(({ id }) => id === recovery.id)) {
        this.deleteRecovery.set(null);
        // Its own Undo can publish the returning row before the transition response arrives.
        if (this.toast.report() !== null && !this.toast.pendingUndo()) this.toast.close();
      }
    });
    effect(() => {
      const text = this.summary();
      const report = this.reportSummary();
      untracked(() => report?.(text));
    });
    // The same rule `ReflectionsSection` follows: load on mount, quietly re-read whenever
    // the page says the project's data moved underneath it.
    effect(() => {
      this.projectDataRevision();
      void this.store.sync(this.section());
    });
  }

  /**
   * A task dropped from another list. The receiving store drives the write; the source list
   * re-reads on the revision this publishes, so neither store touches the other.
   */
  async dropTask(event: CdkDragDrop<SectionId>): Promise<void> {
    if (this.readOnly()) return;
    if (event.previousContainer === event.container) return;
    if (await this.store.receive(event.item.data as TaskId, this.section().id)) {
      this.onProjectDataChange()();
    }
  }

  /**
   * Slice 75's quick-add. The store paints the pending row synchronously; the field clears only
   * when that row is this submit's, so a refused second submit keeps its draft. Focus never
   * leaves the field. A failed add gives its title back only to a field the person has not
   * typed into since, and never when the owed read could not say whether it landed.
   */
  async quickCreate(event: SubmitEvent, input: HTMLInputElement): Promise<void> {
    event.preventDefault();
    if (this.readOnly()) return;
    const before = this.store.pendingCreate();
    const result = this.store.create(input.value);
    const pending = this.store.pendingCreate();
    if (pending === null || pending === before) {
      await result;
      // An empty title's refusal leaves the cursor where the title goes (Slice 82.2 R4.2).
      if (!this.destroyed && this.store.createError()?.invalid) input.focus({ preventScroll: true });
      return;
    }
    input.value = '';
    // A click on Add task leaves the cursor in the field, as Enter does (Slice 82.2 R4.2).
    input.focus({ preventScroll: true });
    this.announcement.set('');
    const sectionId = this.section().id;
    const known = new Set(this.store.tasks().map(({ id }) => id));
    const outcome = await result;
    if (this.destroyed || this.section().id !== sectionId) return;
    if (outcome === 'failed' && input.value === '') input.value = pending.title;
    if (outcome !== 'added') return;
    this.announcement.set(`Added “${pending.title}”.`);
    this.onProjectDataChange()();
    const created = this.store.tasks().find((task) => !known.has(task.id) && task.title === pending.title);
    if (created !== undefined) this.revealRow(created.id);
  }

  /** The new row comes into view; the sticky add form keeps the field on screen above it. */
  private revealRow(id: TaskId): void {
    afterNextRender(() => {
      if (this.destroyed) return;
      const row = [...this.host.nativeElement.querySelectorAll<HTMLElement>('[data-task-row]')]
        .find((candidate) => candidate.getAttribute('data-task-id') === id);
      row?.scrollIntoView?.({ block: 'nearest' });
    }, { injector: this.injector });
  }

  editTitle(event: { id: TaskId; title: string }): void {
    if (this.readOnly()) return;
    void this.store.updateTitle(event.id, event.title);
  }

  changePriority(event: { id: TaskId; priority: TaskPriority }): void {
    if (this.readOnly()) return;
    void this.store.updatePriority(event.id, event.priority);
  }

  changeDueDate(event: { id: TaskId; dueDate: string }): void {
    if (this.readOnly()) return;
    void this.store.updateDueDate(event.id, event.dueDate);
  }

  /**
   * The read's banner. With rows added since the read failed, the list is partial, so the banner
   * says what it does show (Slice 82.2 R5.2); its reason, Details and Try again stay.
   */
  readonly bannerFailure = computed(() => {
    const failure = this.store.error();
    if (failure === null || this.store.tasks().length === 0) return failure;
    return { ...failure, sentence: PARTIAL_LIST_SENTENCE };
  });

  /**
   * A row's Try again repeats its failed write (Slice 82.2 R5.1). Focus then goes to the row's
   * checkbox after a complete or reopen, to the list's heading after a delete, or to the new Try
   * again when the repeat fails as well.
   */
  async retryRow(id: TaskId): Promise<void> {
    const verb = this.store.rowRetryVerbs().get(id);
    if (verb === undefined || this.readOnly()) return;
    const host = this.host.nativeElement;
    const rowOf = () => [...host.querySelectorAll<HTMLElement>('[data-task-row]')].find((candidate) => candidate.getAttribute('data-task-id') === id);
    const heading = () => host.closest('[data-section-frame], [data-shortcut-frame]')?.querySelector<HTMLElement>('[data-recovery-focus]');
    // A live frame may already have done what the failed write meant to: the failure goes, and
    // focus goes where the repeat would have left it.
    if (this.store.dropStaleRowError(id)) {
      afterNextRender(() => (rowOf()?.querySelector<HTMLElement>('[data-task-complete]') ?? heading())?.focus(), { injector: this.injector });
      return;
    }
    // The Try again unmounts while the repeat runs, so focus moves first to where a success leaves it.
    (verb === 'delete' ? heading() : rowOf()?.querySelector<HTMLElement>('[data-task-complete]'))?.focus();
    if (verb === 'complete') await this.complete(id);
    else if (verb === 'reopen') await this.reopen(id);
    else await this.archive(id);
    if (this.destroyed) return;
    const failed = this.store.rowErrors().has(id);
    afterNextRender(() => {
      const row = rowOf();
      const target = failed ? row?.querySelector<HTMLElement>('[data-task-error] button')
        : verb === 'delete' ? heading()
        : row?.querySelector<HTMLElement>('[data-task-complete]');
      target?.focus();
    }, { injector: this.injector });
  }

  async complete(id: TaskId): Promise<void> {
    if (this.readOnly()) return;
    const sectionId = this.section().id;
    if (await this.store.complete(id) && this.section().id === sectionId) this.onProjectDataChange()();
  }

  /** Reverse completion through the same container-bound store and refresh progress. */
  async reopen(id: TaskId): Promise<void> {
    if (this.readOnly()) return;
    const sectionId = this.section().id;
    if (await this.store.reopen(id) && this.section().id === sectionId) this.onProjectDataChange()();
  }

  /** Every explicit row selection lands on the drawer heading, including a repeated selection. */
  selectTask(id: TaskId): void {
    if (this.readOnly()) return;
    this.store.selectTask(id);
    if (this.openedTaskId === id && this.openedDrawer) this.focusDrawer(id, this.openedDrawer);
  }

  private focusDrawer(id: TaskId, drawer: TaskDetailDrawer): void {
    afterNextRender(() => {
      if (this.destroyed || this.store.selectedTaskId() !== id || this.openedDrawer !== drawer) return;
      drawer.open();
      this.drawerFocus?.enter(drawer.element.querySelector('h2'));
    }, { injector: this.injector });
  }

  private taskTitle(id: TaskId): HTMLElement | null {
    const row = [...this.host.nativeElement.querySelectorAll<HTMLElement>('[data-task-row]')]
      .find((candidate) => candidate.getAttribute('data-task-id') === id);
    return row?.querySelector<HTMLElement>('[data-task-title]') ?? null;
  }

  private quickTitle(): HTMLInputElement | null {
    return this.host.nativeElement.querySelector<HTMLInputElement>('[data-quick-task-title]');
  }

  /**
   * Slice 82.1, R2.3: once per arrival key, after the list's first read has answered, mark the named
   * row, centre and focus its title (unless the person has moved on), and report `found`; or report
   * `missing`. A failed read reports `unavailable` once and waits for the next good answer, which marks
   * without moving anything. A `null` arrival (ended) never releases the mark.
   */
  private arrive(arrival: TaskArrival | null, answer: { count: number; ok: boolean } | null): void {
    if (arrival === null) return;
    if (arrival.key !== this.arrivalKey) {
      this.arrivalKey = arrival.key;
      this.arrivalAnswered = false;
      this.arrivalUnavailableAt = null;
      this.releaseArrival();
    }
    this.arrivalReport = this.reportArrival();
    if (this.arrivalAnswered || answer === null) return;
    const key = arrival.key;
    if (!answer.ok) {
      if (this.arrivalUnavailableAt === null) {
        this.arrivalUnavailableAt = answer.count;
        this.arrivalReport?.(key, 'unavailable');
      }
      return;
    }
    const retry = this.arrivalUnavailableAt !== null;
    this.arrivalAnswered = true;
    if (!this.store.tasks().some(({ id }) => id === arrival.taskId)) {
      this.arrivalReport?.(key, 'missing');
      return;
    }
    // Asked before `found` ends the canvas's arrival: after it, the canvas no longer knows the section,
    // so focus the person put inside this section would wrongly forbid the move.
    const move = !retry && (this.arrivalMayMove()?.() ?? false);
    this.arrivedTaskId.set(arrival.taskId);
    this.arrivalReport?.(key, 'found');
    if (!move) return;
    afterNextRender(() => {
      if (this.destroyed || this.arrivedTaskId() !== arrival.taskId) return;
      const row = this.arrivedRow(arrival.taskId);
      const title = row?.querySelector<HTMLElement>('[data-task-title]');
      if (!row || !title) return;
      // Centre, so a row low in a long list is fully shown under the phone's sticky header too.
      row.scrollIntoView?.(this.narrow() ? { block: 'center', behavior: 'instant' } : { block: 'center' });
      this.clearStickyEdge(row);
      title.focus({ preventScroll: true });
      this.arrivalFocused = document.activeElement === title;
      if (this.narrow()) {
        // Compact layout can finish adjusting over several frames. Keep the sticky boundary
        // clear while this arrival still owns focus; never chase a later user interaction.
        const settle = (frames: number): void => {
          requestAnimationFrame(() => {
            if (this.destroyed || this.arrivedTaskId() !== arrival.taskId
              || !this.arrivalFocused || document.activeElement !== title) return;
            this.clearStickyEdge(row);
            if (frames > 1) settle(frames - 1);
          });
        };
        settle(3);
      }
    }, { injector: this.injector });
  }

  /** Slice 85.2 K4: the stuck add bar's lower edge falls between rows, never across a row's controls. */
  private clearStickyEdge(row: HTMLElement): void {
    const bar = this.host.nativeElement.querySelector<HTMLElement>('.quick-create');
    if (bar === null) return;
    const rows = [...this.host.nativeElement.querySelectorAll<HTMLElement>('[data-task-row]')].map((each) => each.getBoundingClientRect());
    const port = scrollParentOf(row);
    const portBottom = port === null || port === document.scrollingElement ? innerHeight : port.getBoundingClientRect().bottom;
    const room = port === null ? undefined : { on: port.scrollHeight - port.clientHeight - port.scrollTop, back: port.scrollTop };
    const by = passUnderBar(bar.getBoundingClientRect().bottom, rows, row.getBoundingClientRect(), portBottom, room);
    if (by !== 0) port?.scrollBy?.(this.narrow() ? { top: by, behavior: 'instant' } : { top: by });
  }

  private releaseArrival(): void {
    this.arrivedTaskId.set(null);
    this.arrivalFocused = false;
  }

  /** A pointer elsewhere in the list releases the mark (R2.3). */
  arrivalPointerdown(event: Event): void {
    const id = this.arrivedTaskId();
    if (id === null) return;
    const title = this.arrivedTitle(id);
    if (title !== null && event.target instanceof Node && title.contains(event.target)) return;
    this.releaseArrival();
  }

  /** The arrived title's first `focusout` after arrival focused it releases the mark (R2.3). */
  arrivalFocusout(event: FocusEvent): void {
    const id = this.arrivedTaskId();
    if (id === null || !this.arrivalFocused) return;
    if (event.target === this.arrivedTitle(id)) this.releaseArrival();
  }

  private arrivedRow(id: TaskId): HTMLElement | undefined {
    return [...this.host.nativeElement.querySelectorAll<HTMLElement>('[data-task-row]')].find((row) => row.getAttribute('data-task-id') === id);
  }

  private arrivedTitle(id: TaskId): HTMLElement | null {
    return this.arrivedRow(id)?.querySelector<HTMLElement>('[data-task-title]') ?? null;
  }

  /** Close either native mode, clearing selection and restoring only focus the drawer owned. */
  closeDrawer(): void {
    const sectionId = this.section().id;
    const drawer = this.openedDrawer;
    const focus = this.drawerFocus;
    const element = drawer?.element;
    const active = document.activeElement;
    const lost = (active === null || active === document.body) && this.deletesInFlight === 0;
    const returnFocus = lost || (element?.contains(active) ?? false);
    // Some closes never blur the date field (a breakpoint crossing, a coordinator hand-off, a lift
    // opened by a shortcut), so a typed date is committed here first (Slice 82.1, R1.1), and so is a
    // typed description (Slice 85.2, step 11's review).
    drawer?.flushDueDate();
    drawer?.flushDescription();
    this.openedTaskId = null;
    this.openedDrawer = null;
    this.drawerFocus = null;
    this.releaseStack?.();
    this.releaseStack = null;
    this.releaseCoordinator?.();
    this.releaseCoordinator = null;
    drawer?.hide();
    this.store.selectTask(null);
    if (!focus || !returnFocus) return;
    afterNextRender(() => {
      if (this.destroyed || this.section().id !== sectionId || this.store.selectedTaskId() !== null) return;
      focus.restore(element);
    }, { injector: this.injector });
  }

  /**
   * The row leaves this list and the shell needs to hear about it, so the root Archive page and
   * progress projection can refresh through the existing page callback.
   */
  async archive(id: TaskId): Promise<void> {
    if (this.readOnly()) return;
    const sectionId = this.section().id;
    const title = this.store.tasks().find((task) => task.id === id)?.title;
    const generation = ++this.deleteGeneration;
    this.deleteRecovery.set(null);
    this.toast.close('write');
    const row = [...this.host.nativeElement.querySelectorAll<HTMLElement>('[data-task-row]')]
      .find(candidate => candidate.getAttribute('data-task-id') === id);
    const focusedDelete = row?.querySelector<HTMLButtonElement>('[data-task-delete]') ?? null;
    this.deletesInFlight += 1;
    let archived: boolean;
    try { archived = await this.store.archive(id); } finally { this.deletesInFlight -= 1; }
    if (!archived) return;
    if (this.destroyed) return;
    this.onProjectDataChange()();
    if (this.section().id !== sectionId || generation !== this.deleteGeneration) return;
    if (title !== undefined) {
      this.recoverySnapshot = this.store.tasks();
      this.deleteRecovery.set({ id, title });
      this.toast.show(taskRemovedFeedback(title), this.store.archiveReport(id) ?? undefined, () => this.quickTitle());
    }

    const active = document.activeElement;
    if (active !== document.body && active !== null && active !== focusedDelete) return;
    afterNextRender(() => {
      if (this.section().id !== sectionId) return;
      const activeAfterRender = document.activeElement;
      if (activeAfterRender !== document.body && activeAfterRender !== null && activeAfterRender !== focusedDelete) return;
      this.toast.focusFirst();
    }, { injector: this.injector });
  }

  async undoDelete(): Promise<void> {
    await this.toast.undo();
    if (this.toast.state()?.tone === 'status' && this.toast.report() === null) {
      this.onProjectDataChange()();
      void this.store.refresh();
    }
  }

  /**
   * The drawer's Status (Slice 85.2 R19). Done and back move progress, as `complete` and `reopen` do,
   * so a successful save tells the page; a failed one changed nothing.
   */
  async changeStatus(event: { id: TaskId; status: TaskStatus }): Promise<void> {
    if (this.readOnly()) return;
    if (await this.store.updateStatus(event.id, event.status)) this.onProjectDataChange()();
  }

  changeDescription(event: { id: TaskId; description: string }): void {
    if (this.readOnly()) return;
    void this.store.updateDescription(event.id, event.description);
  }

  async changeEstimate(event: { id: TaskId; estimate: number | null }): Promise<void> {
    if (this.readOnly()) return;
    if (await this.store.updateEstimate(event.id, event.estimate)) this.onProjectDataChange()();
  }

  /**
   * 85.1 R4 (C85-W2-004): the add bar's stuck state is set by script, not a scroll-state query, so
   * engines without one paint the solid plate too. A zero-height sentinel sits before the bar; while
   * it is above the shell's scroller the bar is stuck. The bar's height is published as
   * `--quick-create-block-size`, which rows add to their scroll margin so an arrival or a focus scroll
   * never lands a row under the bar. Returns the teardown.
   */
  private watchStuck(sentinel: HTMLElement): () => void {
    const host = this.host.nativeElement;
    const bar = sentinel.nextElementSibling instanceof HTMLElement && sentinel.nextElementSibling.matches('[data-quick-create]') ? sentinel.nextElementSibling : null;
    if (bar === null) return () => {};
    const measure = () => host.style.setProperty('--quick-create-block-size', `${bar.getBoundingClientRect().height}px`);
    measure();
    const resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    resize?.observe(bar);
    if (typeof IntersectionObserver === 'undefined') return () => resize?.disconnect();
    const stuck = new IntersectionObserver((entries) => {
      const entry = entries.at(-1);
      if (entry === undefined) return;
      const above = !entry.isIntersecting && entry.rootBounds !== null && entry.boundingClientRect.top < entry.rootBounds.top;
      bar.toggleAttribute('data-stuck', above);
      // The root reaches far below the scroller, so a jump from below to above it (a removal's scroll
      // hold, a fling) still crosses an edge: the only way out of the root is above it.
    }, { root: host.closest<HTMLElement>('main.workspace'), rootMargin: '0px 0px 10000% 0px' });
    stuck.observe(sentinel);
    // Step 7 review: the bar's size leaves with the bar, so rows keep no stale scroll margin.
    return () => { stuck.disconnect(); resize?.disconnect(); host.style.removeProperty('--quick-create-block-size'); };
  }
}
