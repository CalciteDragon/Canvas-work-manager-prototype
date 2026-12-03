import { DestroyRef, Injectable, PendingTasks, computed, inject, signal } from '@angular/core';
import { type Identity, type LiveEvent, type Project, type ProjectId } from '@cwm/contracts';
import { PrototypeSettings } from '../config/prototype-settings';
import { WORK_MANAGER_GATEWAY } from '../gateway/work-manager-gateway';
import { OPERATION_HISTORY_REPORTER, reportedWrite } from '../history/operation-history-reporter';
import { IDENTITY_PROVIDER } from '../identity/identity-provider';
import { LIVE_UPDATES } from '../live/live-updates';
import { readFailure, writeFailure, type Failure } from '../../shared/feedback/failure';

/**
 * A project and the projects under it. **Derived view state, not an entity** — it has no
 * counterpart in `@cwm/contracts` and must never get one; §23's "expand inline" is a
 * rendering concern that the domain does not know about.
 */
export interface ProjectTreeNode {
  project: Project;
  children: ProjectTreeNode[];
}

interface QueuedRead { quiet: boolean; promise: Promise<void>; resolve: () => void; reject: (error: unknown) => void; }

/**
 * The shell's own store (§19, §20). It holds the shell's state and no one else's: the
 * dashboard, the project page and the rest bring their own, so any of them can be deleted
 * without unpicking a shared one. Home reads one fact from it, `workspaceEmpty`, and only through
 * `SHELL_COMMANDS`, which `AppShell` provides (Slice 79).
 */
@Injectable()
export class ShellStore {
  private readonly gateway = inject(WORK_MANAGER_GATEWAY);
  private readonly identityProvider = inject(IDENTITY_PROVIDER);
  private readonly pendingTasks = inject(PendingTasks);
  private readonly settings = inject(PrototypeSettings);
  /** The root default is inert: the sidebar is outside any project header. */
  private readonly reporter = inject(OPERATION_HISTORY_REPORTER);

  private activeRead: Promise<void> | null = null;
  private queuedRead: QueuedRead | null = null;

  private readonly identityState = signal<Identity | null>(null);
  /**
   * Every project the read returned, archived ones included (Slice 79): one unfiltered read
   * answers both the tree and whether anything archived exists. No live project sits under an
   * archived one (Slice 82.4's invariant), so an archived row here is archived itself, alone or with
   * its owner (Slice 80).
   */
  private readonly projectsState = signal<Project[]>([]);
  /** A project read has answered. `projectsState` starts as `[]`, so emptiness alone proves nothing. */
  private readonly answeredState = signal(false);
  /** True while a non-quiet read runs: the sidebar says "Loading projects…" until one answers. */
  private readonly loadingState = signal(false);
  /**
   * The tree's read failure, in the product's words (Slice 78). A retry keeps it until the read
   * answers, so the Try again that was pressed stays on screen, busy, rather than vanishing.
   */
  private readonly errorState = signal<Failure | null>(null);
  /**
   * Deliberately **not** `errorState`. `sidebar.html` renders that notice *instead of* the
   * project tree, so routing a failed creation onto it would empty navigation because one
   * write failed. This one renders beside the create form and leaves the tree alone.
   */
  private readonly createErrorState = signal<Failure | null>(null);

  readonly identity = this.identityState.asReadonly();
  /** The sidebar is navigation, so archived projects have no business in it. */
  readonly projects = computed(() => this.projectsState().filter((project) => project.status !== 'archived'));
  readonly answered = this.answeredState.asReadonly();
  /** Something is archived: an empty tree then says "No active projects.", not "No projects yet". */
  readonly hasArchived = computed(() => this.projectsState().length > this.projects().length);
  /**
   * No projects at all, live or archived, said only by a read that answered (W1-001): never while
   * loading, never after a failure. Home's first-run block reads it through `ShellCommands`.
   */
  readonly workspaceEmpty = computed(
    () => this.answeredState() && !this.loadingState() && this.errorState() === null && this.projectsState().length === 0,
  );
  readonly loading = this.loadingState.asReadonly();
  readonly error = this.errorState.asReadonly();
  readonly createError = this.createErrorState.asReadonly();
  /**
   * §47's `nestedProjects`, read here rather than in `Sidebar`: the sidebar is
   * presentational and injects nothing, and a flag check in it would be the first crack in
   * that. Because the flag is a signal and this is a `computed`, turning it re-derives the
   * tree with no reload and no second fetch.
   *
   * Off, the roots keep no work under them (Slice 81): with one navigation tree a workstream
   * appears only under its root, so the flag hides the work hierarchy rather than flattening it.
   */
  readonly projectTree = computed(() => {
    const tree = toTree(this.projects());
    return this.settings.flags().nestedProjects ? tree : tree.map(({ project }) => ({ project, children: [] }));
  });

  /**
   * Registered with `PendingTasks` so `ApplicationRef.isStable` — and therefore
   * `fixture.whenStable()` — knows the app is mid-load. Without it a zoneless app
   * considers itself stable while this promise is still in flight, and every spec that
   * awaits `whenStable()` reads signals that have not been written yet.
   * (`PendingTasks.run` would do the same but returns void, and callers want the promise.)
   */
  load(): Promise<void> {
    return this.read(false);
  }

  /**
   * §81's "create project", from the sidebar. Name only: §26 gives a project ten optional
   * fields and a creation dialog asking for all of them is the kind of form this prototype
   * exists to avoid — everything else takes its contract default.
   *
   * It returns the new id rather than navigating: §19's stores decide, pages navigate, and
   * only `DevPanelStore` injects `Router` today.
   */
  async createProject(name: string): Promise<ProjectId | null> {
    const workspaceId = this.identityState()?.workspace.id;
    // `/api/me` rejecting leaves identity `null`, and "create a project in *which*
    // workspace" has no answer then. A message beside the form, not a crash.
    if (workspaceId === undefined) {
      // Through `null`, as below, so an identical second refusal still reads as a new failure.
      this.createErrorState.set(null);
      this.createErrorState.set({ sentence: 'No workspace is loaded yet, so there is nowhere to put a new project.', reason: null });
      return null;
    }

    this.createErrorState.set(null);
    const settled = this.pendingTasks.add();
    try {
      const created = await reportedWrite(
        this.reporter,
        () => this.gateway.projects.create({ workspaceId, kind: 'root', name }),
        ({ project, operation }) => ({ projectId: project.id, projectName: project.name, receipt: operation }),
      );
      // Quiet: the tree is already on screen and this is the user's own write.
      await this.refresh();
      return created.project.id;
    } catch (error) {
      this.createErrorState.set(writeFailure(error, `Couldn’t create “${name}”. Try again.`));
      return null;
    } finally {
      settled();
    }
  }

  constructor() {
    const unsubscribe = inject(LIVE_UPDATES).subscribe(
      (event) => this.onLiveEvent(event),
      () => void this.refresh(),
    );
    inject(DestroyRef).onDestroy(unsubscribe);
  }

  /**
   * §62. The sidebar renders projects, so only project-shaped news moves it — a task
   * completing changes nothing here, and re-reading on every one of them would put a
   * request behind every keystroke an agent makes.
   */
  private onLiveEvent(event: LiveEvent): void {
    if (event.type.startsWith('project.') || event.type === 'prototype.reloaded') void this.refresh();
  }

  /**
   * A quiet re-read of the tree: no `loading`, and the rendered sidebar survives a failure.
   * Navigation flickering because an agent renamed something is worse than a stale label,
   * and an error banner over the sidebar for a write the user did not make is worse again.
   * Public for `ShellCommands.refreshProjects` (Slice 81): a new workstream's row exists before
   * focus lands on it. Never rejects.
   */
  async refresh(): Promise<void> {
    return this.read(true);
  }

  private read(quiet: boolean): Promise<void> {
    if (this.activeRead !== null) return this.enqueue(quiet);
    return this.startRead(quiet);
  }

  private enqueue(quiet: boolean): Promise<void> {
    if (this.queuedRead === null) {
      let resolve!: () => void;
      let reject!: (error: unknown) => void;
      const promise = new Promise<void>((yes, no) => { resolve = yes; reject = no; });
      this.queuedRead = { quiet, promise, resolve, reject };
    } else if (!quiet) {
      this.queuedRead.quiet = false;
    }
    // A loud read queued behind a quiet one is busy from now, so Try again visibly took.
    if (!quiet) this.loadingState.set(true);
    return this.queuedRead.promise;
  }

  private startRead(quiet: boolean): Promise<void> {
    const settled = this.pendingTasks.add();
    if (!quiet) this.loadingState.set(true);
    const operation = (async () => {
      const [identity, projects] = await Promise.allSettled([
        this.identityProvider.getCurrentIdentity(),
        this.gateway.projects.list({}),
      ]);
      if (identity.status === 'fulfilled') this.identityState.set(identity.value);
      if (projects.status === 'fulfilled' && (quiet || identity.status === 'fulfilled')) {
        this.projectsState.set(projects.value);
        this.answeredState.set(true);
      }
      if (identity.status === 'fulfilled' && projects.status === 'fulfilled') {
        this.errorState.set(null);
      } else if (!quiet) {
        this.projectsState.set([]);
        const error = identity.status === 'rejected' ? identity.reason : projects.status === 'rejected' ? projects.reason : undefined;
        this.errorState.set(readFailure(error, 'your projects'));
      }
    })().finally(() => {
      settled();
      if (!quiet) this.loadingState.set(false);
      if (this.activeRead !== operation) return;
      this.activeRead = null;
      const queued = this.queuedRead;
      this.queuedRead = null;
      if (queued !== null) void this.startRead(queued.quiet).then(queued.resolve, queued.reject);
    });
    this.activeRead = operation;
    return operation;
  }
}

/**
 * A flat list becomes §23's inline hierarchy. Two rules earn their place:
 * a project whose parent is not in the list stays at the top level, so a filtered list
 * cannot make it invisible; and a visited set stops a parent cycle from recursing forever.
 * The prototype host rejects a cyclic document at load, but this walks a list it does not
 * own — a production API makes no such promise.
 */
const toTree = (projects: Project[]): ProjectTreeNode[] => {
  const nodes = new Map<string, ProjectTreeNode>(
    projects.map((project) => [project.id, { project, children: [] }]),
  );
  const inCycle = cycleMembers(nodes);

  const roots: ProjectTreeNode[] = [];
  for (const node of nodes.values()) {
    const parentId = node.project.parentProjectId;
    // A node *inside* a cycle is cut loose; a node merely pointing at one keeps its edge.
    // The first version cut both, so a project whose parent happened to self-reference
    // was rendered as its own parent's sibling.
    const parent = parentId === undefined || inCycle.has(node.project.id) ? undefined : nodes.get(parentId);
    if (parent === undefined) roots.push(node);
    else parent.children.push(node);
  }
  return roots;
};

/**
 * Every id that sits on a parent cycle. One pass with a shared `settled` set, so the whole
 * walk is O(n) rather than a fresh ancestor climb per node.
 */
const cycleMembers = (nodes: ReadonlyMap<string, ProjectTreeNode>): ReadonlySet<string> => {
  const cyclic = new Set<string>();
  const settled = new Set<string>();

  for (const start of nodes.keys()) {
    if (settled.has(start)) continue;

    const path: string[] = [];
    const onPath = new Set<string>();
    let current: string | undefined = start;

    while (current !== undefined && !settled.has(current) && !onPath.has(current)) {
      path.push(current);
      onPath.add(current);
      current = nodes.get(current)?.project.parentProjectId;
    }

    // Stopping on a node already on this path means everything from it onward is the loop.
    if (current !== undefined && onPath.has(current)) {
      for (const id of path.slice(path.indexOf(current))) cyclic.add(id);
    }
    for (const id of path) settled.add(id);
  }
  return cyclic;
};
