import { DestroyRef, Injectable, PendingTasks, computed, inject, signal } from '@angular/core';
import {
  ProjectStatusSchema,
  isProjectRecordEvent,
  isRootProject,
  type LiveEvent,
  type ProgressResult,
  type Project,
  type ProjectId,
  type ProjectLayoutMode,
  type ProjectPage,
  type ProjectPageKind,
  type ProjectRestoreStatus,
  type ProjectStatus,
  type ProjectWriteResult,
  type UpdateProjectInput,
} from '@cwm/contracts';
import { WORK_MANAGER_GATEWAY } from '../../core/gateway/work-manager-gateway';
import { OPERATION_HISTORY_REPORTER, reportedWrite, type OperationWriteReport } from '../../core/history/operation-history-reporter';
import { LIVE_UPDATES } from '../../core/live/live-updates';
import { GatewayError } from '../../core/gateway/gateway-error';
import { failureCode, headedReadFailure, readFailure, writeFailure, type Failure } from '../../shared/feedback/failure';
import type { ProgressFact } from './project-header';
import { archivedHolder, archivedRule } from './refused-add';

/**
 * An archive refused as a `rule_violation` says what to do instead (Slice 80): the list the
 * confirmation named was not the live subtree, so choosing Archive again shows the current one. It
 * never says Try again. Under an archived owner no tree holds what is live, so that list would stay
 * empty and the sentence would loop; the owner's restore is what can help there. `null` for any
 * other failure, which `projectWriteSentence` and `writeFailure` word.
 */
const archiveRefusalSentence = (input: UpdateProjectInput, name: string, code: string | null, ownerName: string | undefined): string | null => {
  if (input.status !== 'archived' || code !== 'rule_violation') return null;
  return ownerName === undefined
    ? `Nothing was archived: the workstreams under “${name}” changed since the list was shown. Choose Archive again to see the current list.`
    : `Restore “${ownerName}” first.`;
};

/** What a failed project write was for, by the fields it carried (Slice 78); `writeFailure` finishes it (Slice 85.2 R21). */
const projectWriteSentence = (input: UpdateProjectInput, name: string): string => {
  const fields = Object.keys(input);
  const verb = input.status === 'archived' ? 'archive'
    : fields.length !== 1 ? 'save the details of'
    : input.name !== undefined ? 'rename'
    : input.status !== undefined ? 'change the status of'
    : input.description !== undefined ? 'change the description of'
    : input.projectLayoutMode !== undefined ? 'change the layout of'
    : 'change the date of';
  return `Couldn’t ${verb} “${name}”.`;
};

/**
 * A failed restore of the archived owner, kept apart from the header's `writeError` (Slice 79).
 * `retryable` is false when Try again could not help: any refusal (Slice 85.2 R21). After a
 * `rule_violation` or a `not_found` a context refresh moves `archivedOwner` to whatever owner is now true.
 */
export interface OwnerRestoreFailure extends Failure {
  readonly ownerId: ProjectId;
  readonly retryable: boolean;
}

/** A landed `restoreOwner`: the write as reported, and how many workstreams came back with it (Slice 82.3 R3.4). */
export interface RestoredOwner {
  readonly report: OperationWriteReport;
  readonly cascaded: number;
}

/** Navigation, so archived projects have no business in it (§31) — as in `ShellStore`. */
const NAVIGABLE_STATUSES = ProjectStatusSchema.options.filter((status) => status !== 'archived');
type ConfigurablePageKind = Exclude<ProjectPageKind, 'home' | 'work'>;
/** A page's name in a write failure's sentence ("the Todos page"). */
const pageNameOf = (kind: ConfigurablePageKind): string => kind.charAt(0).toUpperCase() + kind.slice(1);

/**
 * A subproject and the work under it. **Derived view state, not an entity**, for the same
 * reason `ShellStore`'s tree is: §23's hierarchy is a rendering concern.
 */
export interface WorkTreeNode {
  project: Project;
  children: WorkTreeNode[];
}

/**
 * §23's project context: the project the route names, the **root** it belongs to, the way back
 * through its parents, the root's pages, and the work hierarchy beneath the root — plus §26's
 * writes to the project record itself, because the header that makes them is rendered once per
 * project by `ProjectWorkspaceShell`.
 *
 * It is deliberately not in `ShellStore` (§20). That store is provided by `AppShell` and
 * therefore alive on every route; teaching it to list a root's pages and walk ancestors would
 * make `/app`, `/calendar` and `/settings` pay for one route's state. This one is provided by
 * the routed shell and dies with it.
 *
 * The **canvas** is not here. `ProjectPageStore` owns the sections of one page, and the two
 * halves talk through callback inputs rather than through a shared store.
 */
@Injectable()
export class ProjectWorkspaceStore {
  private readonly gateway = inject(WORK_MANAGER_GATEWAY);
  private readonly pendingTasks = inject(PendingTasks);
  /** The header's history hears about every page toggle and project write (Slice 41). */
  private readonly reporter = inject(OPERATION_HISTORY_REPORTER);

  private requestedProjectId: ProjectId | undefined;
  private loadGeneration = 0;
  private workCreateGeneration: number | null = null;
  /**
   * `setLayoutMode`'s last write wins: the latest choice's sequence, the last confirmed mode, and the writes out for one
   * load (`generation`), so a choice still in flight on the project left behind lends nothing to the next (step 9).
   */
  private layoutSequence = 0;
  private layoutConfirmed: { sequence: number; mode: ProjectLayoutMode } = { sequence: 0, mode: 'flow' };
  private layoutLatestFailed = false;
  private layoutWrites = { generation: -1, inFlight: 0 };
  /** Writes to the project record in flight; see `writeProject`. */
  private projectWrites = 0;
  private projectRefreshQueued = false;
  private contextRefresh: Promise<void> | null = null;
  /** Invalidates a page enable/reconciliation when the route changes or a newer toggle wins. */
  private contextWriteEpoch = 0;
  private destroyed = false;

  private readonly projectState = signal<Project | null>(null);
  private readonly ancestorsState = signal<Project[]>([]);
  private readonly pagesState = signal<ProjectPage[]>([]);
  private readonly ownPagesState = signal<ProjectPage[]>([]);
  private readonly descendantsState = signal<Project[]>([]);
  private readonly progressState = signal<ProgressResult | null>(null);
  /** Set only when no value has been read for this project: a failed re-read keeps the last one. */
  private readonly progressFailedState = signal(false);
  private progressReadSequence = 0;
  private readonly loadingState = signal(true);
  private readonly missingState = signal(false);
  /** The project the latest load asked for, so a reader can tell its failure from an earlier one's. */
  private readonly loadedForState = signal<ProjectId | undefined>(undefined);
  /**
   * The project read's failure, in the product's words (Slice 78). Kept apart from every write
   * failure below. Try again keeps it until the read answers, so the button stays on screen, busy.
   */
  private readonly errorState = signal<Failure | null>(null);
  private readonly writeErrorState = signal<Failure | null>(null);
  private readonly pageWritePendingState = signal(false);
  private readonly pageWriteErrorState = signal<Failure | null>(null);
  private readonly pageWriteRetryKindState = signal<ConfigurablePageKind | null>(null);
  private readonly pageWriteRetryEnabledState = signal<boolean | null>(null);
  private readonly projectWritesState = signal(0);
  private readonly restorePendingState = signal(false);
  private readonly restoreFailureState = signal<OwnerRestoreFailure | null>(null);

  readonly project = this.projectState.asReadonly();
  /** Root first, immediate parent last, and the project itself never in it. */
  readonly breadcrumbs = this.ancestorsState.asReadonly();
  /** The **root's** pages: the column's list. */
  readonly pages = this.pagesState.asReadonly();
  /** The routed project's own pages, which on a sub-project is its sole `work` canvas. */
  readonly ownPages = this.ownPagesState.asReadonly();
  readonly loading = this.loadingState.asReadonly();
  readonly missing = this.missingState.asReadonly();
  /** The id the latest `load` was for: `missing` and `error` describe this project only. */
  readonly loadedFor = this.loadedForState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly writeError = this.writeErrorState.asReadonly();
  readonly pageWritePending = this.pageWritePendingState.asReadonly();
  readonly pageWriteError = this.pageWriteErrorState.asReadonly();
  readonly pageWriteRetryKind = this.pageWriteRetryKindState.asReadonly();

  readonly root = computed<Project | null>(() => this.ancestorsState()[0] ?? this.projectState());
  readonly progress = computed<ProgressFact>(() => {
    const result = this.progressState();
    if (result === null) return this.progressFailedState() ? 'failed' : 'pending';
    return result.percentage ?? 'empty';
  });
  readonly projectWritePending = computed(() => this.projectWritesState() > 0);

  /**
   * The project that makes this page read-only (Slice 79, §31): the **outermost** archived project
   * among the breadcrumbs and the project itself, or `null` on live work. Outermost, because
   * reactivating under an archived ancestor is refused, so only its restore can succeed; once it
   * is restored this moves on to the next archived owner, if there is one.
   */
  readonly archivedOwner = computed<Project | null>(() => {
    const project = this.projectState();
    if (project === null) return null;
    return [...this.ancestorsState(), project].find(({ status }) => status === 'archived') ?? null;
  });
  /** Nothing on this project's pages is writable but its header (Slice 79). */
  readonly readOnly = computed(() => this.archivedOwner() !== null);
  /** `restoreOwner` is in flight; it also holds `projectWritePending`. */
  readonly restorePending = this.restorePendingState.asReadonly();
  readonly restoreFailure = this.restoreFailureState.asReadonly();

  readonly subprojectTree = computed<WorkTreeNode[]>(() => {
    const rootId = this.root()?.id;
    return rootId === undefined ? [] : toWorkTree(rootId, this.descendantsState());
  });

  constructor() {
    const unsubscribe = inject(LIVE_UPDATES).subscribe(
      (event) => this.onLiveEvent(event),
      () => this.onLiveConnected(),
    );
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.loadGeneration += 1;
      this.contextWriteEpoch += 1;
      this.requestedProjectId = undefined;
      unsubscribe();
    });
  }

  /**
   * §62, with three rules that are easy to conflate and are not the same one.
   *
   * Progress moves on **any** frame naming this project, a completed task included — narrowing
   * it to `project.*` would stop an agent's work from moving the header percentage. The project
   * **record** re-reads only when a `project.*` frame names this project, so a sibling
   * sub-project's writes do not put a request behind every frame they produce. The **tree**
   * follows `rootProjectId`, because a unit of work created three levels down belongs in this
   * column and its `projectId` is not this project — and also any project-record frame in the
   * workspace, because a sub-project reparented out of this root (or its Undo/Redo) is announced
   * under its new root only (Slice 39, `isProjectRecordEvent`).
   */
  private onLiveEvent(event: LiveEvent): void {
    const projectId = this.requestedProjectId;
    if (event.type === 'prototype.reloaded') {
      if (projectId !== undefined) void this.load(projectId);
      return;
    }
    if (projectId === undefined) return;

    const aboutThisProject =
      event.projectId === projectId ||
      (event.type.startsWith('project.') && event.entityId === projectId);
    if (aboutThisProject) void this.refreshProgress();

    if (!event.type.startsWith('project.')) return;
    if (aboutThisProject || event.rootProjectId === this.root()?.id || isProjectRecordEvent(event)) this.refreshContext();
  }

  private onLiveConnected(): void {
    if (this.requestedProjectId === undefined) return;
    this.refreshContext();
    void this.refreshProgress();
  }

  /**
   * The project record, the ancestry, the pages and the work hierarchy, re-read quietly after
   * someone else changed one of them. Quiet on failure: the context on screen is a better
   * answer than an error the user did not cause.
   */
  private refreshContext(): void {
    if (this.projectWrites > 0 || this.pageWritePendingState()) {
      this.projectRefreshQueued = true;
      return;
    }
    // Coalesced, like the canvas store's. A context read is four or five sequential round trips,
    // so a burst of frames — an agent creating three sub-projects — would otherwise start three
    // overlapping reads whose guards are identical, and whichever *finished* last would win.
    // That is how a stale name and a stale tree get painted over fresh ones.
    if (this.contextRefresh !== null) {
      this.projectRefreshQueued = true;
      return;
    }
    const projectId = this.requestedProjectId;
    if (projectId === undefined) return;
    const generation = this.loadGeneration;
    const epoch = this.contextWriteEpoch;

    const refresh = this.track(async () => {
      do {
        this.projectRefreshQueued = false;
        try {
          const context = await this.readContext(projectId);
          if (
            !this.destroyed &&
            epoch === this.contextWriteEpoch &&
            generation === this.loadGeneration &&
            this.requestedProjectId === projectId
          ) {
            this.applyContext(context);
            this.errorState.set(null);
          }
        } catch (error) {
          // Other failures are quiet, but not-found is an authoritative change: after creation
          // Undo, keeping the old project mounted would expose a canvas whose owner is gone.
          if (
            error instanceof GatewayError && error.code === 'not_found' &&
            !this.destroyed &&
            epoch === this.contextWriteEpoch &&
            generation === this.loadGeneration &&
            this.requestedProjectId === projectId
          ) {
            this.markMissing(error);
          }
        }
      } while (
        this.projectRefreshQueued &&
        this.projectWrites === 0 &&
        generation === this.loadGeneration &&
        epoch === this.contextWriteEpoch &&
        !this.destroyed
      );
    }).finally(() => {
      if (this.contextRefresh === refresh) this.contextRefresh = null;
      if (
        this.contextRefresh === null &&
        this.projectRefreshQueued &&
        this.projectWrites === 0 &&
        !this.pageWritePendingState() &&
        !this.destroyed
      ) {
        this.projectRefreshQueued = false;
        this.refreshContext();
      }
    });
    this.contextRefresh = refresh;
  }

  /**
   * §23's context for one project. Sequential where it has to be: a project the caller cannot
   * see must fail as "not found" rather than racing reads that would report it less clearly.
   */
  load(projectId: ProjectId): Promise<void> {
    if (this.destroyed) return Promise.resolve();
    const generation = ++this.loadGeneration;
    this.contextWriteEpoch += 1;
    const current = () => generation === this.loadGeneration;
    const sameProject = this.requestedProjectId === projectId;
    this.requestedProjectId = projectId;
    this.loadedForState.set(projectId);
    this.projectRefreshQueued = false;

    return this.track(async () => {
      this.loadingState.set(true);
      // A re-read of the same project keeps its failure until it answers; another project's
      // load must not show this one's.
      if (!sameProject) {
        this.missingState.set(false);
        this.errorState.set(null);
      }
      // A failed write belongs to the project it was made on; one component instance serves
      // every project, so without this a failed rename follows the user to the next one.
      this.writeErrorState.set(null);
      this.restoreFailureState.set(null);
      this.pageWriteErrorState.set(null);
      this.pageWriteRetryKindState.set(null);
      this.pageWriteRetryEnabledState.set(null);
      this.progressState.set(null);
      this.progressFailedState.set(false);
      try {
        const context = await this.readContext(projectId);
        if (!current()) return;
        this.applyContext(context);
        this.errorState.set(null);
      } catch (error) {
        if (!current()) return;
        if (error instanceof GatewayError && error.code === 'not_found') this.markMissing(error);
        else {
          this.clearContext();
          this.missingState.set(false);
          // The shell heads this failure "Couldn’t load this project".
          this.errorState.set(headedReadFailure(error));
        }
      } finally {
        if (current()) {
          // The page renders without waiting on the measurement, whose header fact says
          // "Measuring…" meanwhile (Slice 78). Only when there is a project to measure: a second
          // guaranteed-failing request adds nothing to a page that cannot read the project.
          this.loadingState.set(false);
          if (this.projectState() !== null) await this.readProgress(projectId, generation);
        }
      }
    });
  }

  /** The failed project read's Try again: the same load, which keeps the failure until it answers. */
  retry(): Promise<void> {
    const projectId = this.requestedProjectId;
    return projectId === undefined ? Promise.resolve() : this.load(projectId);
  }

  /**
   * Creates named work through the existing project gateway; the new child's history owns it.
   * Resolves the create's report (it names the new workstream, Slice 81), or the dialog's `Failure`:
   * a refusal before sending has no reason (Slice 78).
   */
  createWorkstream(parentId: ProjectId, rawName: string): Promise<Failure | OperationWriteReport> {
    const refuse = (sentence: string) => Promise.resolve({ sentence, reason: null });
    const name = rawName.trim();
    if (name === '') return refuse('A workstream name is required.');
    const root = this.root();
    if (this.destroyed || this.loading() || root === null || this.project()?.id !== this.requestedProjectId) {
      return refuse('Load a project before adding a workstream.');
    }
    const contains = (nodes: WorkTreeNode[]): boolean => nodes.some((node) => node.project.id === parentId || contains(node.children));
    if (parentId !== root.id && !contains(this.subprojectTree())) {
      return refuse('Choose an available parent for this workstream.');
    }
    const generation = this.loadGeneration;
    if (this.workCreateGeneration === generation) return refuse('A workstream is already being created.');
    this.workCreateGeneration = generation;
    return this.track(async () => {
      try {
        let report!: OperationWriteReport;
        await reportedWrite(this.reporter,
          () => this.gateway.projects.create({ workspaceId: root.workspaceId, kind: 'subproject', parentProjectId: parentId, name }),
          // `own`: the shell opens the new workstream and words its toast there (Q13 (b)).
          ({ project, operation }) => (report = { projectId: project.id, projectName: project.name, receipt: operation, feedback: 'own' }));
        if (!this.destroyed && generation === this.loadGeneration) this.refreshContext();
        return report;
      } catch (error) {
        // Slice 85.2 R21: a rule refused it, so say which, from a re-read of the parent and its owners.
        // Only read: the dialog keeps the parent the person chose (a live frame moves the tree).
        let rule: string | undefined;
        if (failureCode(error) === 'rule_violation') {
          try {
            const holder = await archivedHolder((id) => this.gateway.projects.get(id), parentId);
            if (holder !== null) rule = archivedRule(holder.name);
          } catch {
            // The generic clause.
          }
        }
        return writeFailure(error, `Couldn’t add “${name}”.`, { rule });
      } finally {
        if (this.workCreateGeneration === generation) this.workCreateGeneration = null;
      }
    });
  }

  private async readContext(projectId: ProjectId): Promise<LoadedContext> {
    const project = await this.gateway.projects.get(projectId);
    // Walked one record at a time rather than taken from the list below: §31 keeps an archived
    // project's own page rendering, and the navigation list deliberately excludes archived
    // projects — so an ancestor chain read from it would break exactly where it matters.
    const ancestors = await this.readAncestors(project);
    const rootProject = ancestors[0] ?? project;
    const projects = await this.gateway.projects.list({ status: NAVIGABLE_STATUSES });
    const pages = await this.gateway.pages.list(rootProject.id);
    const ownPages =
      rootProject.id === project.id ? pages : await this.gateway.pages.list(project.id);
    return { project, ancestors, pages, ownPages, projects };
  }

  private applyContext(context: LoadedContext): void {
    this.missingState.set(false);
    this.projectState.set(context.project);
    this.ancestorsState.set(context.ancestors);
    this.pagesState.set(context.pages);
    this.ownPagesState.set(context.ownPages);
    this.descendantsState.set(context.projects);
  }

  private markMissing(error: unknown): void {
    this.clearContext();
    this.missingState.set(true);
    this.errorState.set(readFailure(error, 'this project'));
  }

  private clearContext(): void {
    this.projectState.set(null);
    this.ancestorsState.set([]);
    this.pagesState.set([]);
    this.ownPagesState.set([]);
    this.descendantsState.set([]);
    this.progressState.set(null);
    this.progressFailedState.set(false);
  }

  /**
   * §26's page manager. The confirmed page record is deliberately not painted optimistically:
   * a tab is navigation, so changing it before the write and fresh context agree would make the
   * browser offer a route the store cannot yet resolve. Home and work are structural records and
   * are refused here as a defensive second boundary behind the presentational control.
   */
  setPageEnabled(kind: ProjectPageKind, enabled: boolean): Promise<boolean> {
    if (kind === 'home' || kind === 'work') return Promise.resolve(false);
    return this.writePage(kind, enabled);
  }

  /** Read-only retry after a committed optional-page write could not reconcile its context. */
  retryPageContext(): Promise<boolean> {
    const kind = this.pageWriteRetryKindState();
    const enabled = this.pageWriteRetryEnabledState();
    return kind === null || enabled === null
      ? Promise.resolve(false)
      : this.reconcilePageContext(kind, enabled);
  }

  private writePage(
    kind: ConfigurablePageKind,
    enabled: boolean,
  ): Promise<boolean> {
    return this.track(async () => {
      const root = this.root();
      const routedProjectId = this.requestedProjectId;
      const routedProject = this.projectState();
      if (
        this.destroyed ||
        root === null ||
        routedProject === null ||
        routedProject.id !== routedProjectId ||
        routedProjectId === undefined ||
        this.pageWritePendingState()
      ) return false;

      const generation = this.loadGeneration;
      const epoch = ++this.contextWriteEpoch;
      this.pageWritePendingState.set(true);
      this.clearPageFeedback();
      try {
        try {
          // The page's own project — the root — names the history, never the routed sub-project.
          await reportedWrite(this.reporter, () => this.gateway.pages.setEnabled(root.id, { kind, enabled }),
            (written) => ({ projectId: written.page.projectId, projectName: root.name, receipt: written.operation }));
        } catch (error) {
          if (this.pageOperationCurrent(generation, epoch, routedProjectId)) {
            this.setPageOperationError(writeFailure(error, `Couldn’t turn ${enabled ? 'on' : 'off'} the ${pageNameOf(kind)} page.`));
          }
          return false;
        }

        if (!this.pageOperationCurrent(generation, epoch, routedProjectId)) return false;
        try {
          const context = await this.readContext(routedProjectId);
          if (!this.pageOperationCurrent(generation, epoch, routedProjectId)) return false;
          this.applyContext(context);
          this.clearPageFeedback();
          return true;
        } catch (error) {
          if (this.pageOperationCurrent(generation, epoch, routedProjectId)) {
            this.setPageOperationError(this.pageRefreshError(kind, enabled, error), kind, enabled);
          }
          return false;
        }
      } finally {
        this.pageWritePendingState.set(false);
        this.resumeQueuedContextRefresh();
      }
    });
  }

  private reconcilePageContext(
    kind: ConfigurablePageKind,
    enabled: boolean,
  ): Promise<boolean> {
    return this.track(async () => {
      const routedProjectId = this.requestedProjectId;
      const routedProject = this.projectState();
      if (
        this.destroyed ||
        routedProject === null ||
        routedProject.id !== routedProjectId ||
        routedProjectId === undefined ||
        this.pageWritePendingState()
      ) return false;
      const generation = this.loadGeneration;
      const epoch = ++this.contextWriteEpoch;
      this.pageWritePendingState.set(true);
      try {
        const context = await this.readContext(routedProjectId);
        if (!this.pageOperationCurrent(generation, epoch, routedProjectId)) return false;
        this.applyContext(context);
        this.clearPageFeedback();
        return true;
      } catch (error) {
        if (this.pageOperationCurrent(generation, epoch, routedProjectId)) {
          this.setPageOperationError(this.pageRefreshError(kind, enabled, error), kind, enabled);
        }
        return false;
      } finally {
        this.pageWritePendingState.set(false);
        this.resumeQueuedContextRefresh();
      }
    });
  }

  private pageOperationCurrent(generation: number, epoch: number, projectId: ProjectId): boolean {
    return !this.destroyed && generation === this.loadGeneration && epoch === this.contextWriteEpoch && this.requestedProjectId === projectId;
  }

  private clearPageFeedback(): void {
    this.pageWriteErrorState.set(null);
    this.pageWriteRetryKindState.set(null);
    this.pageWriteRetryEnabledState.set(null);
  }

  private setPageOperationError(
    failure: Failure,
    retryKind?: ConfigurablePageKind,
    retryEnabled?: boolean,
  ): void {
    this.pageWriteErrorState.set(failure);
    this.pageWriteRetryKindState.set(retryKind ?? null);
    this.pageWriteRetryEnabledState.set(retryEnabled ?? null);
  }

  private pageRefreshError(kind: ConfigurablePageKind, enabled: boolean, error: unknown): Failure {
    // Its Retry refresh is a button beside it.
    return writeFailure(error, `Turned ${enabled ? 'on' : 'off'} the ${pageNameOf(kind)} page, but navigation couldn’t refresh.`, { retry: 'button' });
  }

  private resumeQueuedContextRefresh(): void {
    if (!this.destroyed && this.projectWrites === 0 && this.projectRefreshQueued) {
      this.projectRefreshQueued = false;
      this.refreshContext();
    }
  }

  /** Root first. A visited set stops a hand-edited parent cycle from walking forever. */
  private async readAncestors(project: Project): Promise<Project[]> {
    const chain: Project[] = [];
    const seen = new Set<ProjectId>([project.id]);
    let current = project;
    while (!isRootProject(current)) {
      const parentId = current.parentProjectId;
      if (seen.has(parentId)) break;
      seen.add(parentId);
      current = await this.gateway.projects.get(parentId);
      chain.unshift(current);
    }
    return chain;
  }

  /**
   * A project page changed the work hierarchy. §62's own frame will say so too, but the
   * page that made the write knows first, and waiting for the round trip would leave the
   * column a step behind the page beside it.
   */
  notifyHierarchyChanged(): void {
    this.refreshContext();
  }

  refreshProgress(): Promise<void> {
    const projectId = this.requestedProjectId;
    if (projectId === undefined) return Promise.resolve();
    return this.track(() => this.readProgress(projectId, this.loadGeneration));
  }

  private async readProgress(projectId: ProjectId, generation: number): Promise<void> {
    // Only the newest read speaks: the page renders before the first one answers, so a task
    // completed meanwhile starts a second read that the first must not overwrite.
    const sequence = ++this.progressReadSequence;
    const current = () => !this.destroyed && generation === this.loadGeneration && this.requestedProjectId === projectId
      && sequence === this.progressReadSequence;
    try {
      const result = await this.gateway.progress.get(projectId);
      if (current()) {
        this.progressState.set(result);
        this.progressFailedState.set(false);
      }
    } catch {
      // "Couldn't load" only while nothing has been read; a failed re-read keeps the last value.
      if (current() && this.progressState() === null) this.progressFailedState.set(true);
    }
  }

  /** Commits the details dialog's changed fields together as one optimistic project write. */
  saveDetails(patch: Pick<UpdateProjectInput, 'name' | 'description' | 'targetDate'>): Promise<boolean> {
    if (Object.keys(patch).length === 0) return Promise.resolve(true);
    return this.writeProject(patch, (project) => {
      const next = { ...project };
      if (patch.name !== undefined) next.name = patch.name;
      if (patch.description === null) delete next.description;
      else if (patch.description !== undefined) next.description = patch.description;
      if (patch.targetDate === null) delete next.targetDate;
      else if (patch.targetDate !== undefined) next.targetDate = patch.targetDate;
      return next;
    });
  }

  /** Withdraws the details dialog's dismissed write failure from the header. */
  clearWriteError(): void {
    this.writeErrorState.set(null);
  }

  /** §26's Rename, optimistic per §63. */
  rename(name: string): Promise<boolean> {
    return this.writeProject({ name }, (project) => ({ ...project, name }));
  }

  /** §26 gives a work unit a description; `UpdateProjectInput` carries it on both kinds. */
  setDescription(description: string | null): Promise<boolean> {
    return this.writeProject({ description }, (project) => {
      const next = { ...project };
      if (description === null || description === '') delete next.description;
      else next.description = description;
      return next;
    });
  }

  /**
   * §26's Status. `archived` is deliberately not settable here: `ProjectService.update` runs
   * the whole archive path on any transition into it, so a status list built from the enum
   * would archive a project with no confirmation. `archive()` below is the deliberate door.
   */
  setStatus(status: Exclude<ProjectStatus, 'archived'>): Promise<boolean> {
    return this.writeProject({ status }, (project) => ({ ...project, status }));
  }

  /** §26's Target date on a root, Due date on a work unit. `null` clears it. */
  setTargetDate(targetDate: string | null): Promise<boolean> {
    return this.writeProject({ targetDate }, (project) => {
      const next = { ...project };
      if (targetDate === null) delete next.targetDate;
      else next.targetDate = targetDate;
      return next;
    });
  }

  /**
   * The canvas picker's layout choice (Slice 85.5, §27, §28): one `project.update` step per choice, optimistic, and
   * **last write wins by a per-field sequence**, as `ProjectPageStore.writePlacementField` does for a span. Not
   * `writeProject`, which sets the header's error on any failure and repaints the whole record on any success, so a
   * stale reply would change the screen. Each choice paints only `projectLayoutMode` and takes a sequence; any success
   * newer than the confirmed one advances the confirmed mode; only the latest choice's reply speaks on screen (its
   * success keeps the mode, its failure restores the confirmed mode with the write error), and a stale success that
   * lands after the latest failed repaints the confirmed mode, so the screen follows the server. The client sequence
   * orders replies, not the host's application order, which the prototype host keeps as arrival order.
   * Nothing is written for the mode on screen, while loading, or on a read-only page. Shares the write count,
   * `whileWriting`'s refresh hold and the history report with the other project writes.
   */
  setLayoutMode(mode: ProjectLayoutMode): Promise<boolean> {
    const before = this.projectState();
    if (before === null || this.readOnly() || before.projectLayoutMode === mode) return Promise.resolve(false);
    const projectId = before.id;
    const generation = this.loadGeneration;
    const current = () => generation === this.loadGeneration && this.projectState()?.id === projectId;
    // With no layout write in flight for this load the screen holds the confirmed mode (a write's, a load's or a
    // refresh's).
    if (this.layoutWrites.generation !== generation) this.layoutWrites = { generation, inFlight: 0 };
    const writes = this.layoutWrites;
    if (writes.inFlight === 0) this.layoutConfirmed = { sequence: this.layoutSequence, mode: before.projectLayoutMode };
    const sequence = ++this.layoutSequence;
    this.layoutLatestFailed = false;
    writes.inFlight += 1;
    const paintMode = (value: ProjectLayoutMode) => {
      const project = this.projectState();
      if (project !== null && project.projectLayoutMode !== value) this.projectState.set({ ...project, projectLayoutMode: value });
    };

    this.writeErrorState.set(null);
    this.projectWritesState.update((count) => count + 1);
    paintMode(mode);

    return this.track(() =>
      this.whileWriting(async () => {
        try {
          const { project: updated } = await reportedWrite(this.reporter, () => this.gateway.projects.update(projectId, { projectLayoutMode: mode }),
            ({ project, operation }) => ({ projectId: project.id, projectName: project.name, receipt: operation }));
          if (!current()) return true;
          if (sequence > this.layoutConfirmed.sequence) this.layoutConfirmed = { sequence, mode: updated.projectLayoutMode };
          if (sequence === this.layoutSequence) paintMode(updated.projectLayoutMode);
          else if (this.layoutLatestFailed) paintMode(this.layoutConfirmed.mode);
          return true;
        } catch (error) {
          if (current() && sequence === this.layoutSequence) {
            this.layoutLatestFailed = true;
            paintMode(this.layoutConfirmed.mode);
            this.writeErrorState.set(writeFailure(error, projectWriteSentence({ projectLayoutMode: mode }, before.name)));
          }
          return false;
        } finally {
          writes.inFlight -= 1;
          this.projectWritesState.update((count) => count - 1);
        }
      }),
    );
  }

  /**
   * §81's archive. `PATCH` with `status: 'archived'` *is* the domain's archive path, so there
   * is no gateway method to add. Awaited rather than optimistic, because the shell words its
   * outcome — the page stays on the archived project, whose header offers its Undo (Slice 41) —
   * and it answers that outcome instead of deciding anything, because §19's stores decide and
   * pages navigate. On success the returned record is applied, so the header reads `archived`
   * without waiting for a frame. `workstreamIds` are the ones the confirmation showed, sent only when
   * there are any (Slice 80).
   */
  archive(workstreamIds: readonly ProjectId[] = []): Promise<boolean> {
    this.archiveReport.set(null);
    this.archiveCascadeCount.set(0);
    return this.writeProject({ status: 'archived', ...(workstreamIds.length === 0 ? {} : { archiveWorkstreamIds: [...workstreamIds] }) }, null);
  }

  /** The committed archive's own receipt, retained for the shell's confirmation Undo. */
  readonly archiveReport = signal<OperationWriteReport | null>(null);
  /** How many workstreams that archive took down, from the response and never from the press. */
  readonly archiveCascadeCount = signal(0);

  /**
   * One project write, optimistic unless `paint` is `null` (archive alone, which is awaited). The
   * server's record is applied on success either way, and the write is reported to the header's
   * history with the updated project's own id and name.
   */
  private writeProject(
    input: UpdateProjectInput,
    paint: ((project: Project) => Project) | null,
  ): Promise<boolean> {
    const before = this.projectState();
    if (before === null) return Promise.resolve(false);
    const projectId = before.id;
    const generation = this.loadGeneration;
    const current = () =>
      generation === this.loadGeneration && this.projectState()?.id === projectId;
    // This write sends no layout: once a layout choice is made while it is out, its reply and its rollback keep the
    // screen's mode, which `setLayoutMode` owns (step 9 review).
    const layoutAt = this.layoutSequence;
    const keepLayout = (project: Project): Project => {
      const shown = this.projectState()?.projectLayoutMode;
      return this.layoutSequence === layoutAt || shown === undefined || shown === project.projectLayoutMode
        ? project : { ...project, projectLayoutMode: shown };
    };

    this.writeErrorState.set(null);
    // Raised **before** the paint, and lowered only once the write succeeded or rolled back: a
    // consumer must never read an optimistic `active` as a persisted reactivation. The canvas's
    // Restore controls read exactly this through the outlet.
    this.projectWritesState.update((count) => count + 1);
    if (paint !== null) this.projectState.set(paint(before));

    return this.track(() =>
      this.whileWriting(async () => {
        try {
          const { project: updated } = await reportedWrite(this.reporter, () => this.gateway.projects.update(projectId, input),
            ({ project, operation, cascaded }) => {
              const report: OperationWriteReport = { projectId: project.id, projectName: project.name, receipt: operation,
                ...(input.status === 'archived' ? { feedback: 'own' as const } : {}),
              };
              if (current() && input.status === 'archived') {
                this.archiveReport.set(report);
                this.archiveCascadeCount.set(cascaded?.length ?? 0);
              }
              return report;
            });
          // The server's record, not the paint: the host may have normalised something.
          if (current()) this.projectState.set(keepLayout(updated));
          return true;
        } catch (error) {
          if (current()) {
            if (paint !== null) this.projectState.set(keepLayout(before));
            const code = failureCode(error);
            const failure = writeFailure(error, projectWriteSentence(input, before.name));
            const archiveRefusal = archiveRefusalSentence(input, before.name, code, this.archivedOwner()?.name);
            this.writeErrorState.set(archiveRefusal === null ? failure : { ...failure, sentence: archiveRefusal });
            // A rule refused it, so the context on screen was stale (for an archive, the tree):
            // re-read it, so the next confirmation says so first. Queued by `whileWriting`.
            if (code === 'rule_violation') this.refreshContext();
          }
          return false;
        } finally {
          this.projectWritesState.update((count) => count - 1);
        }
      }),
    );
  }

  /**
   * Restores the archived owner (Slice 79, §31), which may be an ancestor, so it is
   * not `writeProject`: that paints the page's own record and words a failure with its name. Not
   * optimistic and painting nothing; it holds the project-write count, so `restoreBlocked` and the
   * header hold still, and runs inside `whileWriting`, so a frame meanwhile waits for it. On
   * success the owner's record and any group that came back with it (Slice 80) replace the
   * breadcrumbs and the project itself, or a marked project's page would move `archivedOwner` on to
   * itself and focus a restore choice that vanishes when the frame lands. The context epoch
   * moves so an older read in flight cannot repaint it archived, and the tree is re-read. The
   * write is reported with the owner's id and name.
   * Resolves the write's report and how many workstreams came back (Slice 82.3 R3.4), or `null` for
   * a stale owner, while loading or while any project write runs (a header write's rollback would
   * repaint the pre-restore record), or for a failure, which is `restoreFailure`'s; a
   * `rule_violation` or `not_found` also queues a context refresh. Another owner's write is
   * reported with `feedback: 'own'`: the shell shows its toast, so the reporter adds none.
   */
  restoreOwner(ownerId: ProjectId, status: ProjectRestoreStatus): Promise<RestoredOwner | null> {
    const owner = this.archivedOwner();
    const projectId = this.requestedProjectId;
    if (
      this.destroyed || this.loading() || owner === null || owner.id !== ownerId ||
      projectId === undefined || this.projectState()?.id !== projectId || this.projectWritePending()
    ) {
      return Promise.resolve(null);
    }
    const generation = this.loadGeneration;
    const current = () => !this.destroyed && generation === this.loadGeneration && this.requestedProjectId === projectId;

    this.restoreFailureState.set(null);
    this.restorePendingState.set(true);
    this.projectWritesState.update((count) => count + 1);

    return this.track(() =>
      this.whileWriting(async () => {
        try {
          // Another owner's restore is worded by the shell itself (Slice 82.3 R3.4); the page's own is silent.
          const reportOf = ({ project, operation }: ProjectWriteResult): OperationWriteReport =>
            ({ projectId: project.id, projectName: project.name, receipt: operation, ...(owner.id === projectId ? {} : { feedback: 'own' as const }) });
          const written = await reportedWrite(this.reporter, () => this.gateway.projects.update(owner.id, { status }), reportOf);
          const { project: restored, cascaded, operation } = written;
          const result: RestoredOwner = { report: reportOf(written), cascaded: cascaded?.length ?? 0 };
          if (!current()) return result;
          const epoch = ++this.contextWriteEpoch;
          const changed = new Map([restored, ...(cascaded ?? [])].map((project) => [project.id, project]));
          const own = changed.get(projectId);
          if (own !== undefined) this.projectState.set(own);
          this.ancestorsState.update((ancestors) => ancestors.map((ancestor) => changed.get(ancestor.id) ?? ancestor));
          // Already restored elsewhere: the answer names no group, and this page's records are stale.
          if (operation === null) this.refreshContext();
          try {
            const projects = await this.gateway.projects.list({ status: NAVIGABLE_STATUSES });
            if (current() && epoch === this.contextWriteEpoch) this.descendantsState.set(projects);
          } catch {
            // Quiet, as a refresh is: the restore landed, and the next frame re-reads the tree.
          }
          return result;
        } catch (error) {
          if (current()) {
            const code = failureCode(error);
            // The two refusals a refresh can explain keep their own words; the rest follow `writeFailure`.
            const coded =
              code === 'rule_violation' ? `Couldn’t restore “${owner.name}”. Something above it may have been archived.`
              : code === 'not_found' ? `Couldn’t restore “${owner.name}”. It may have changed elsewhere.`
              : null;
            const failure = writeFailure(error, `Couldn’t restore “${owner.name}”.`);
            // Slice 85.2 R21: no Try again for any refusal.
            const retryable = failure.refused !== true;
            this.restoreFailureState.set({ ownerId: owner.id, ...failure, ...(coded === null ? {} : { sentence: coded }), retryable });
            // Queued behind this write by `whileWriting`; nothing here waits on it.
            if (coded !== null) this.refreshContext();
          }
          return null;
        } finally {
          this.restorePendingState.set(false);
          this.projectWritesState.update((count) => count - 1);
        }
      }),
    );
  }

  /**
   * Holds off §62's re-read for the length of an optimistic write. The host flushes its frame
   * at commit, which is before the tab's own response lands, so a re-read in that window
   * replaces the optimistic paint with the pre-write value for a frame.
   */
  private whileWriting<T>(operation: () => Promise<T>): Promise<T> {
    this.projectWrites += 1;
    return operation().finally(() => {
      this.projectWrites -= 1;
      if (this.projectWrites === 0 && this.projectRefreshQueued) {
        this.projectRefreshQueued = false;
        this.refreshContext();
      }
    });
  }

  /**
   * Registered with `PendingTasks` so `ApplicationRef.isStable` — and therefore
   * `fixture.whenStable()` — knows the shell is mid-load. Without it a zoneless app considers
   * itself stable while these promises are in flight.
   */
  private track<T>(operation: () => Promise<T>): Promise<T> {
    const settled = this.pendingTasks.add();
    return operation().finally(settled);
  }
}

interface LoadedContext {
  project: Project;
  ancestors: Project[];
  pages: ProjectPage[];
  ownPages: ProjectPage[];
  projects: Project[];
}

/**
 * The work under one root, as §23's hierarchy. Only descendants of `rootId` — the list is the
 * whole workspace, and the column is one root's.
 */
const toWorkTree = (rootId: ProjectId, projects: Project[]): WorkTreeNode[] => {
  const childrenOf = new Map<ProjectId, Project[]>();
  for (const project of projects) {
    const parentId = project.parentProjectId;
    if (parentId === undefined) continue;
    childrenOf.set(parentId, [...(childrenOf.get(parentId) ?? []), project]);
  }

  const seen = new Set<ProjectId>([rootId]);
  const build = (parentId: ProjectId): WorkTreeNode[] =>
    (childrenOf.get(parentId) ?? [])
      .filter((project) => !seen.has(project.id) && seen.add(project.id))
      .map((project) => ({ project, children: build(project.id) }));
  return build(rootId);
};
