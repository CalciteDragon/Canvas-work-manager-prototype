import { DestroyRef, Injectable, PendingTasks, inject, signal } from '@angular/core';
import { isProjectRecordEvent, type LiveEvent, type ProjectId, type ProjectTodoItem } from '@cwm/contracts';
import { WORK_MANAGER_GATEWAY } from '../../../core/gateway/work-manager-gateway';
import { OPERATION_HISTORY_REPORTER, reportedWrite, type OperationWriteReport } from '../../../core/history/operation-history-reporter';
import { LIVE_UPDATES } from '../../../core/live/live-updates';
import { readFailure, writeFailure, type Failure } from '../../../shared/feedback/failure';

/** A failed re-read over a list still on screen: polite, never "Couldn’t load" (Slice 78). */
const staleFailure = (error: unknown): Failure => ({ ...readFailure(error, 'this list'), sentence: 'This list may be out of date.' });

/** The id a row is addressed by, whichever kind it is. */
export const todoIdOf = (item: ProjectTodoItem): string =>
  item.kind === 'task' ? item.task.id : item.project.id;

/** What a row is called, whichever kind it is. */
export const todoTitleOf = (item: ProjectTodoItem): string =>
  item.kind === 'task' ? item.task.title : item.project.name;

/** §34's finished rows: still on the list, and with nothing left to complete. */
export const isTodoFinished = (item: ProjectTodoItem): boolean =>
  item.kind === 'task'
    ? item.task.status === 'done' || item.task.status === 'cancelled'
    : item.project.status === 'completed' || item.project.status === 'archived';

/** The live task ids a parent-first archive removes from the chronology. */
const taskSubtreeIds = (items: readonly ProjectTodoItem[], rootId: string): Set<string> => {
  const ids = new Set([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const item of items) {
      if (item.kind !== 'task' || item.task.parentTaskId === undefined || !ids.has(item.task.parentTaskId)) continue;
      if (ids.has(item.task.id)) continue;
      ids.add(item.task.id);
      changed = true;
    }
  }
  return ids;
};

/**
 * §34's Todos page, as one store: **the chronology of one root, and the completion of a row in
 * it** (§20 — feature-scoped, provided by the page component alone).
 *
 * It owns no work. Every row is a canonical record the query returned, and completing one calls
 * the canonical operation for its kind — `tasks.complete` or `projects.update` — so archive
 * guards, activity attribution, completion timestamps and §39's progress all behave exactly as
 * they do on the canvas the row lives on.
 *
 * Its two hard parts are both timing. §62's frame is flushed at commit, so a tab's own write is
 * echoed back to it *before* its response lands: a re-read in that window would repaint the row
 * with its pre-write status. And a route change can leave a read or a write in flight for a root
 * this view is no longer showing. Both are answered the same way — a generation that every
 * continuation checks before it touches anything.
 */
@Injectable()
export class TodosPageStore {
  /** Last committed Delete or workstream Complete, for the page's own receipt toast. */
  readonly lastFeedbackReport = signal<OperationWriteReport | null>(null);
  private readonly gateway = inject(WORK_MANAGER_GATEWAY);
  private readonly pendingTasks = inject(PendingTasks);
  /**
   * Both completions report to the header's history (Slice 41). A row's owning project is often a
   * descendant, whose history is not the root's: the report names it, from the response, so the
   * header can say where the step was recorded.
   */
  private readonly reporter = inject(OPERATION_HISTORY_REPORTER);

  private readonly itemsState = signal<readonly ProjectTodoItem[]>([]);
  private readonly hiddenCountState = signal(0);
  // Starts true for the reason `ProjectPageStore` states: before the first read resolves the
  // page matches none of the template's branches and paints blank.
  private readonly loadingState = signal(true);
  private readonly errorState = signal<Failure | null>(null);
  private readonly refreshErrorState = signal<Failure | null>(null);
  private readonly refreshPendingState = signal(false);
  private readonly writeErrorState = signal<Failure | null>(null);
  private readonly rowErrorsState = signal<ReadonlyMap<string, Failure>>(new Map());
  private readonly completingState = signal<string | null>(null);
  private readonly deletingState = signal<string | null>(null);

  private generation = 0;
  private requestedProjectId: ProjectId | undefined;
  private activeRead: Promise<void> | null = null;
  private readQueued = false;
  private writing = false;
  /**
   * Bumped when a completion starts. A read that was **already running** at that moment answers
   * from before the write, so its epoch no longer matches and its result is discarded rather than
   * painted over the settled row — deferring only the reads that have not begun would leave that
   * one free to revert the row to its pre-write status.
   */
  private writeEpoch = 0;
  private destroyed = false;

  readonly items = this.itemsState.asReadonly();
  /**
   * How many rows a restore would bring back: the result's `hiddenItemCount`, which the domain
   * sets only for an archived root (Slice 79, Q7), and 0 when it is absent. Cleared with the rows
   * on a new root and on a failed load, so a count is never left over a failure.
   */
  readonly hiddenCount = this.hiddenCountState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  /** A first read that failed: the page has nothing to show and offers a retry. */
  readonly error = this.errorState.asReadonly();
  /** A **re-read** that failed: what is on screen is still the better answer than a blank page. */
  readonly refreshError = this.refreshErrorState.asReadonly();
  /** True while `retryRefresh` runs: the stale notice's Try again is busy. */
  readonly refreshPending = this.refreshPendingState.asReadonly();
  /** A failed Delete. Completion failures are said on their row instead (Slice 75). */
  readonly writeError = this.writeErrorState.asReadonly();
  /** A failed complete or reopen, by row id, beside the control that moved back (Slice 75, L4-005). */
  readonly rowErrors = this.rowErrorsState.asReadonly();
  /** The row whose completion toggle is in flight. Non-null freezes every row's control. */
  readonly completing = this.completingState.asReadonly();
  /** The task whose reversible Delete is in flight. */
  readonly deleting = this.deletingState.asReadonly();

  constructor() {
    const unsubscribe = inject(LIVE_UPDATES).subscribe(
      (event) => this.onLiveEvent(event),
      () => this.invalidate(),
    );
    inject(DestroyRef).onDestroy(() => {
      // Disposal is a staleness reason like any other: a read must not write to a view that is
      // gone, and a write must not report success to a component that can no longer act on it.
      this.destroyed = true;
      unsubscribe();
    });
  }

  /** The root's name as the page knows it, for a failed read's subject (Slice 85.2 R20, L4-002). */
  private rootName: string | null = null;

  /** The chronology of one root. Called again when the shell routes to another one. */
  load(projectId: ProjectId, rootName: string | null = null): Promise<void> {
    // Slice 85.2 R20 (L4-002): a failed read names whose todos did not load, when the page knows.
    this.rootName = rootName;
    const generation = ++this.generation;
    // A re-read of the same root keeps its failure on screen until it answers (Slice 78).
    if (this.requestedProjectId !== projectId) this.errorState.set(null);
    this.requestedProjectId = projectId;
    // Cleared immediately: another root's chronology on screen under this root's heading would
    // be worse than an empty page for the length of a read.
    this.itemsState.set([]);
    this.hiddenCountState.set(0);
    this.refreshErrorState.set(null);
    this.refreshPendingState.set(false);
    this.writeErrorState.set(null);
    this.rowErrorsState.set(new Map());
    this.completingState.set(null);
    this.deletingState.set(null);
    this.readQueued = false;
    this.writing = false;
    return this.read(generation, projectId, { quiet: false });
  }

  /** The retry the load-error state offers. */
  retry(): Promise<void> {
    const projectId = this.requestedProjectId;
    if (projectId === undefined) return Promise.resolve();
    return this.load(projectId, this.rootName);
  }

  /** The stale notice's Try again: a quiet read, so the list stays and a failure leaves it stale. */
  async retryRefresh(): Promise<void> {
    if (this.requestedProjectId === undefined || this.refreshPendingState()) return;
    const generation = this.generation;
    this.refreshPendingState.set(true);
    try {
      await this.refresh();
    } finally {
      if (generation === this.generation) this.refreshPendingState.set(false);
    }
  }

  /**
   * §34's inline completion, through the canonical operation for the row's kind.
   *
   * Answers whether **this view** applied the result: `false` for a refused click (a finished
   * row, or another write in flight), for a rejected write, and for a write whose answer came
   * back after the view moved on. The caller uses it to decide whether to tell the shell that
   * project data moved — a callback fired for a root nobody is looking at is a re-read of the
   * wrong thing.
   */
  async complete(item: ProjectTodoItem): Promise<boolean> {
    const projectId = this.requestedProjectId;
    if (projectId === undefined) return false;
    // Serialized, deliberately: a bounded first implementation (§71). A second click on the
    // same row, and a click on another row, are both refused while one write is in flight.
    // A cancelled task is finished but can still be completed from its checkbox (Slice 82.2 R6.3).
    const completable = !isTodoFinished(item) || (item.kind === 'task' && item.task.status === 'cancelled');
    if (this.completingState() !== null || this.deletingState() !== null || !completable) return false;

    const generation = this.generation;
    const id = todoIdOf(item);
    // The store's one staleness predicate — root, generation and disposal — rather than a second
    // copy of two thirds of it.
    const current = () => this.current(generation, projectId);

    this.writeErrorState.set(null);
    this.setRowError(id, null);
    this.completingState.set(id);
    this.writing = true;
    this.writeEpoch += 1;

    try {
      if (item.kind === 'task') {
        // Optimistic **status only**. `completedAt` is the clock's (§45) and arrives with the
        // canonical record; inventing one here would print a time nothing recorded.
        this.replace(id, { ...item, task: { ...item.task, status: 'done' } });
        const record = await this.track(() => reportedWrite(
          this.reporter,
          () => this.gateway.tasks.complete(item.task.id),
          ({ task, operation }) => ({ projectId: task.projectId, receipt: operation }),
        ));
        if (!current()) return false;
        this.replace(id, { ...item, task: record.task });
      } else {
        this.replace(id, { ...item, project: { ...item.project, status: 'completed' } });
        // §26's completion of a unit of work is an ordinary status update, so it goes through
        // the same call the header uses — and it does **not** complete anything beneath it.
        const result = await this.track(() => reportedWrite(
          this.reporter,
          () => this.gateway.projects.update(item.project.id, { status: 'completed' }),
          ({ project, operation }) => ({ projectId: project.id, projectName: project.name, receipt: operation, feedback: 'own' }),
        ));
        if (!current()) return false;
        const record = result.project;
        this.lastFeedbackReport.set({ projectId: record.id, projectName: record.name, receipt: result.operation, feedback: 'own' });
        // A root coming back here would mean the id named something else entirely; keep the
        // optimistic row rather than putting a shape this page cannot render into the list.
        if (record.kind !== 'subproject') return false;
        this.replace(id, { ...item, project: record });
      }
      return true;
    } catch (error) {
      if (!current()) return false;
      // The **exact** prior record, not a guessed `todo`: the row may have been in progress or
      // blocked, and the canvas it lives on still says so.
      this.replace(id, item);
      this.setRowError(id, writeFailure(error, `Couldn’t complete “${todoTitleOf(item)}”.`));
      return false;
    } finally {
      if (current()) {
        this.writing = false;
        this.completingState.set(null);
        // Whatever arrived while the write was in flight — including the write's own §62 echo —
        // is read now, once, against the settled row.
        if (this.readQueued) {
          this.readQueued = false;
          void this.refresh();
        }
      }
    }
  }

  private setRowError(id: string, failure: Failure | null): void {
    if (failure === null && !this.rowErrorsState().has(id)) return;
    this.rowErrorsState.update((errors) => {
      const next = new Map(errors);
      if (failure === null) next.delete(id);
      else next.set(id, failure);
      return next;
    });
  }

  /**
   * Optimistically reopens a done task to todo through its canonical update operation. Like
   * complete, it occupies the page's single write slot and reports only a result this view
   * still owns; failure restores the exact item, including its domain completion timestamp.
   */
  async reopen(item: ProjectTodoItem): Promise<boolean> {
    const projectId = this.requestedProjectId;
    if (projectId === undefined || item.kind !== 'task' || item.task.status !== 'done') return false;
    if (this.completingState() !== null || this.deletingState() !== null) return false;

    const generation = this.generation;
    const id = item.task.id;
    const current = () => this.current(generation, projectId);

    this.writeErrorState.set(null);
    this.setRowError(id, null);
    this.completingState.set(id);
    this.writing = true;
    this.writeEpoch += 1;
    const optimistic = { ...item.task, status: 'todo' as const };
    delete optimistic.completedAt;
    this.replace(id, { ...item, task: optimistic });

    try {
      const { task } = await this.track(() => reportedWrite(
        this.reporter,
        () => this.gateway.tasks.update(id, { status: 'todo' }),
        ({ task, operation }) => ({ projectId: task.projectId, receipt: operation }),
      ));
      if (!current()) return false;
      this.replace(id, { ...item, task });
      return true;
    } catch (error) {
      if (!current()) return false;
      this.replace(id, item);
      this.setRowError(id, writeFailure(error, `Couldn’t reopen “${item.task.title}”.`));
      return false;
    } finally {
      if (current()) {
        this.writing = false;
        this.completingState.set(null);
        if (this.readQueued) {
          this.readQueued = false;
          void this.refresh();
        }
      }
    }
  }

  /**
   * Reversible Delete for a task shown in Todos. The row remains an archive operation at the
   * gateway, so the response receipt is reported to the task's own project history. The page
   * removes the task and its descendants optimistically, then restores its exact snapshot if
   * the write fails.
   */
  async delete(item: ProjectTodoItem): Promise<boolean> {
    const projectId = this.requestedProjectId;
    if (projectId === undefined || item.kind !== 'task') return false;
    // Complete and Delete share one write slot across all rows on this bounded prototype page.
    if (this.completingState() !== null || this.deletingState() !== null) return false;

    const generation = this.generation;
    const id = item.task.id;
    const current = () => this.current(generation, projectId);
    const before = this.itemsState();
    const removedIds = taskSubtreeIds(before, id);

    this.writeErrorState.set(null);
    this.deletingState.set(id);
    this.writing = true;
    this.writeEpoch += 1;
    this.itemsState.set(before.filter((candidate) => candidate.kind !== 'task' || !removedIds.has(candidate.task.id)));

    try {
      const result = await this.track(() => reportedWrite(
        this.reporter,
        () => this.gateway.tasks.archive(id),
        ({ task, operation }) => ({ projectId: task.projectId, receipt: operation, feedback: 'own' }),
      ));
      if (!current()) return false;
      this.lastFeedbackReport.set({ projectId: result.task.projectId, receipt: result.operation, feedback: 'own' });
      return true;
    } catch (error) {
      if (!current()) return false;
      this.itemsState.set(before);
      this.writeErrorState.set(writeFailure(error, `Couldn’t remove “${todoTitleOf(item)}”.`));
      return false;
    } finally {
      if (current()) {
        this.writing = false;
        this.deletingState.set(null);
        if (this.readQueued) {
          this.readQueued = false;
          void this.refresh();
        }
      }
    }
  }

  /**
   * §62's routing, for one root.
   *
   * A Todos page projects rows from anywhere beneath its root, so `rootProjectId` is the whole
   * question — a task written three units of work down changes this page while `projectId` names
   * a project it is not open on. `prototype.reloaded` is the loud exception: the document behind
   * every row may have been replaced, so the content goes immediately even though the root id
   * has not changed. (Choosing a persona reloads the browser through the prototype panel, so it
   * needs nothing here.) A project-record frame from **any** root also re-reads: a sub-project moved
   * out of this root is announced under its new one only (`isProjectRecordEvent`).
   */
  private onLiveEvent(event: LiveEvent): void {
    const projectId = this.requestedProjectId;
    if (projectId === undefined) return;
    if (event.type === 'prototype.reloaded') {
      void this.load(projectId, this.rootName);
      return;
    }
    if (event.rootProjectId !== projectId && event.projectId !== projectId && !isProjectRecordEvent(event)) return;
    this.invalidate();
  }

  private invalidate(): void {
    if (this.requestedProjectId === undefined) return;
    // Deferred, never dropped: applying a read mid-write would paint the pre-write row.
    if (this.writing || this.activeRead !== null) {
      this.readQueued = true;
      return;
    }
    void this.refresh();
  }

  /**
   * A re-read after someone else changed something. Quiet: an agent finishing a task must not
   * flash a skeleton, and a failure must not blank a page the reader is using — least of all
   * undo a completion this tab has just persisted.
   */
  private refresh(): Promise<void> {
    const projectId = this.requestedProjectId;
    if (projectId === undefined) return Promise.resolve();
    return this.read(this.generation, projectId, { quiet: true });
  }

  private read(generation: number, projectId: ProjectId, { quiet }: { quiet: boolean }): Promise<void> {
    // A **loud** read is a new root or an explicit retry, so it starts regardless: the read it
    // overtakes belongs to a page nobody is looking at any more, and its continuation exits on
    // the generation guard below. Only a quiet re-read waits its turn.
    if (quiet && this.activeRead !== null) {
      this.readQueued = true;
      return this.activeRead;
    }
    if (!quiet) this.loadingState.set(true);

    const epoch = this.writeEpoch;
    const operation = this.track(async () => {
      try {
        const result = await this.gateway.todos.get(projectId);
        if (!this.current(generation, projectId)) return;
        if (this.writing || this.writeEpoch !== epoch) {
          // Answered from before a write this view has since made. Queue a fresh read rather than
          // repainting the row the user just completed.
          this.readQueued = true;
          return;
        }
        this.itemsState.set(result.items);
        this.hiddenCountState.set(result.hiddenItemCount ?? 0);
        // A row error for a row that has left the chronology has nothing left to describe.
        if ([...this.rowErrorsState().keys()].some((id) => !result.items.some((item) => todoIdOf(item) === id))) {
          this.rowErrorsState.update((errors) => new Map([...errors].filter(([id]) => result.items.some((item) => todoIdOf(item) === id))));
        }
        this.errorState.set(null);
        this.refreshErrorState.set(null);
      } catch (error) {
        if (!this.current(generation, projectId)) return;
        // Stale only over a list: a held load failure already says the page didn't load.
        if (quiet) { if (this.errorState() === null) this.refreshErrorState.set(staleFailure(error)); }
        else {
          this.itemsState.set([]);
          this.hiddenCountState.set(0);
          this.errorState.set(readFailure(error, this.rootName === null ? 'this list' : `${this.rootName}’s todos`));
        }
      } finally {
        if (!quiet && this.current(generation, projectId)) this.loadingState.set(false);
      }
    }).finally(() => {
      if (this.activeRead !== operation) return;
      this.activeRead = null;
      if (!this.readQueued || this.writing || !this.current(generation, projectId)) return;
      this.readQueued = false;
      void this.refresh();
    });

    this.activeRead = operation;
    return operation;
  }

  private current(generation: number, projectId: ProjectId): boolean {
    return !this.destroyed && generation === this.generation && this.requestedProjectId === projectId;
  }

  private replace(id: string, next: ProjectTodoItem): void {
    this.itemsState.update((items) => items.map((item) => (todoIdOf(item) === id ? next : item)));
  }

  private track<T>(operation: () => Promise<T>): Promise<T> {
    const settled = this.pendingTasks.add();
    try {
      return operation().finally(settled);
    } catch (error) {
      // A synchronous throw would otherwise leave the token outstanding and `whenStable()` would
      // never settle again — a hang, rather than the error the caller is about to see.
      settled();
      throw error;
    }
  }
}
