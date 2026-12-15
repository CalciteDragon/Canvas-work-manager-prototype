import { NgComponentOutlet } from '@angular/common';
import { Location } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injectable,
  Injector,
  afterEveryRender,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  signal,
  untracked,
} from '@angular/core';
import { DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterLink } from '@angular/router';
import { ProjectPageKindSchema, canonicalPageKindFor, type Project, type ProjectId, type ProjectLayoutMode, type ProjectPageKind, type ProjectRestoreStatus, type UpdateProjectInput } from '@cwm/contracts';
import { TaskDrawerCoordinator } from '../tasks/task-drawer-coordinator';
import { LiftStack } from '../../shared/lifts/lift-stack';
import { LiftFocus } from '../../shared/lifts/lift-focus';
import { OPERATION_HISTORY_REPORTER, type OperationWriteReport } from '../../core/history/operation-history-reporter';
import { NavigationContext, type PlaceProject, type ProjectPlace, type ProjectPlaceRequest } from '../../core/shell/navigation-context';
import { RECEIPT_UNDO, type ReceiptUndoResult } from '../../core/history/receipt-undo';
import { SHELL_COMMANDS } from '../../core/shell/shell-commands';
import { ReceiptToast } from '../../core/history/receipt-toast';
import { FailureMessage } from '../../shared/feedback/failure-message';
import { UnavailablePage } from '../../shared/components/unavailable-page/unavailable-page';
import type { BreadcrumbItem } from '../../shared/components/breadcrumb/breadcrumb';
import type { Failure } from '../../shared/feedback/failure';
import { Toast } from '../../shared/feedback/toast';
import { archivedHereFeedback, createdSubjectOf, createdUnderFeedback, restoredProjectFeedback } from './history/history-feedback';
import { ProjectHistoryControls } from './history/project-history-controls';
import { ProjectHistoryStore } from './history/project-history-store';
import { ArchivedBanner } from './archived-banner';
import { ProjectHeader } from './project-header';
import type { ProjectPageRendererInputs } from './project-page-contract';
import {
  isOptionalProjectPageKind,
  navigablePages,
  pageDefinitionFor,
  resolveProjectPage,
  type OptionalProjectPageKind,
  type ProjectPageResolution,
} from './project-page-registry';
import { ProjectWorkspaceStore, type WorkTreeNode } from './project-workspace-store';
import { WORKSPACE_TREE } from './workspace-tree';
import { WorkCreateDialog, type WorkCreateParent } from './work-create-dialog';
import { PageSettingsPopover } from './page-settings-popover';
import type { SettableProjectStatus } from './project-more-menu';

/** How a fallback's reason travels a redirect. See `noticeFromNavigation`. */
interface PageNoticeState {
  pageNotice?: string;
  pageEnableKind?: OptionalProjectPageKind;
}

const placeProject = ({ id, name, status }: Project): PlaceProject => ({ id, name, status });

/**
 * Open archive's landing, until the Archive heading can take focus. Root-scoped rather than a
 * shell field: `/projects/:projectId` and `/projects/:projectId/pages/:pageKind` are two route
 * configs, so moving between them makes the router re-create the shell, and a field would be
 * lost with the heading it meant to focus.
 */
@Injectable({ providedIn: 'root' })
export class ArchiveFocusRequest {
  /** The Archive URL, as `Router.url` will read once the navigation lands. */
  readonly archiveUrl = signal<string | null>(null);

  constructor() {
    // A navigation that lands anywhere else ends the request, including on a route with no
    // project shell to drop it — otherwise a later visit to the same URL would take focus.
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (event instanceof NavigationEnd && this.archiveUrl() !== null && event.urlAfterRedirects !== this.archiveUrl()) {
          this.archiveUrl.set(null);
        }
      });
  }
}

/** A workstream this shell created and opened (Slice 81, Q13 (b)). */
interface CreatedWorkstream { readonly report: OperationWriteReport; readonly parentId: ProjectId }

/** A navigation the shell started, to land on a project's heading and then its toast. */
interface ProjectLanding { readonly url: string; readonly projectId: ProjectId; readonly feedback: ReceiptUndoResult; readonly created?: CreatedWorkstream }

/**
 * The create's and its Undo's landing (Slice 81, Q13 (b)). Root-scoped for the same reason as
 * `ArchiveFocusRequest`: leaving a page URL re-creates the shell, which would lose a field.
 */
@Injectable({ providedIn: 'root' })
export class ProjectLandingRequest {
  readonly landing = signal<ProjectLanding | null>(null);

  constructor() {
    // A navigation that lands anywhere else ends the request.
    inject(Router)
      .events.pipe(takeUntilDestroyed())
      .subscribe((event) => {
        if (event instanceof NavigationEnd && this.landing() !== null && event.urlAfterRedirects !== this.landing()!.url) this.landing.set(null);
      });
  }
}

/** The project the router shows now, which a destroyed shell's input no longer tracks. */
const routedProjectId = (url: string): string | null => {
  const match = /^\/projects\/([^/?#]+)/.exec(url);
  return match ? decodeURIComponent(match[1]!) : null;
};

/**
 * §23's project workspace, and §68's two project routes: `/projects/:projectId` and
 * `/projects/:projectId/pages/:pageKind` both resolve here.
 *
 * One component for both, because they are one surface: Angular re-uses the instance across a
 * param change, so moving between a root's pages keeps the context — the project, its pages
 * and its work hierarchy — loaded once.
 *
 * The layout is one track: the header, the fallback notice and the routed renderer stack in it.
 * Navigation is the global tree (Slice 81), which reads this route's place from
 * `NavigationContext`. §26's "Project Header / Project Navigation / Controls / Section Canvas" is read as
 * the page's parts rather than as a strict vertical stack — what matters, and what this
 * placement gives, is that the header is rendered **once per project** rather than once per
 * page.
 */
/** How long a transition started from a history control may hand focus back to one (Slice 82.2 R2.5). */
const HISTORY_FOCUS_MS = 5000;

@Component({
  selector: 'app-project-workspace-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgComponentOutlet, FailureMessage, UnavailablePage, ProjectHeader, ProjectHistoryControls, Toast, WorkCreateDialog, PageSettingsPopover, RouterLink, ArchivedBanner],
  // `providers`, not `viewProviders`: the page renderers are mounted through `NgComponentOutlet`,
  // and every writer store inside them must resolve the header's history as its reporter
  // (Slice 41). The inert root default would otherwise hide a wiring mistake.
  providers: [
    ProjectWorkspaceStore,
    ProjectHistoryStore,
    TaskDrawerCoordinator,
    { provide: OPERATION_HISTORY_REPORTER, useExisting: ProjectHistoryStore },
    { provide: RECEIPT_UNDO, useExisting: ProjectHistoryStore },
    { provide: WORKSPACE_TREE, useExisting: ProjectWorkspaceStore },
  ],
  templateUrl: './project-workspace-shell.html',
  styleUrl: './project-workspace-shell.scss',
  // The shell owns the workspace region's gutters, so `AppShell` gives it the full bleed. Keyed
  // on this attribute rather than on the component's selector, so a rename cannot silently stop
  // matching.
  host: { 'data-flush-workspace': '' },
})
export class ProjectWorkspaceShell {
  readonly toast = new ReceiptToast();
  /** Bound from the route by `withComponentInputBinding()` (§68). */
  readonly projectId = input.required<ProjectId>();
  /** Absent on `/projects/:projectId`, which means "this project's canonical page". */
  readonly pageKind = input<string | undefined>(undefined);

  readonly store = inject(ProjectWorkspaceStore);
  /** §26's Undo/Redo: the displayed project's history (Slice 41). */
  readonly history = inject(ProjectHistoryStore);
  readonly drawerCoordinator = inject(TaskDrawerCoordinator);
  private readonly lifts = inject(LiftStack);
  private releaseWorkLift: (() => void) | null = null;
  readonly saveDetails = (patch: Pick<UpdateProjectInput, 'name' | 'description' | 'targetDate'>): Promise<boolean> => this.store.saveDetails(patch);
  readonly clearWriteError = (): void => this.store.clearWriteError();
  readonly archiveProject = (workstreamIds: ProjectId[]): Promise<boolean> => this.confirmArchive(workstreamIds);
  private readonly router = inject(Router);
  private readonly location = inject(Location);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly archiveFocus = inject(ArchiveFocusRequest);
  private focusedHistoryUrl: string | null = null;

  private readonly noticeState = signal<string | null>(null);
  private readonly noticeEnableKindState = signal<OptionalProjectPageKind | null>(null);
  /** The page the current notice was read for; see the resolve effect. */
  private noticedFor: string | null = null;
  /** The navigation whose fallback notice was last read (82.3 R1.3). */
  private noticedNavigation: number | null = null;
  private readonly archiveNavigationPendingState = signal(false);
  /** A single reconciliation key prevents a held summary from reloading forever. */
  private creationReconciliationKey: string | null = null;
  readonly workCreateOpen = signal(false);
  /** Where a chosen close of the dialog returns focus: the request's menu button, or Menu. */
  private workCreateReturn: HTMLElement | null = null;
  /** The open page settings' request (Slice 81, R2); `null` while closed. */
  readonly pageSettingsRequest = signal<ProjectPlaceRequest | null>(null);
  /**
   * A tree request made while this route's project loads. The tree draws + Workstream and Choose
   * pages… as soon as this shell registers its handlers, before the load answers, so a press then
   * would otherwise do nothing (navigation-tree J5 by keyboard). Served for the project it was made
   * on, once that load has answered; the latest request wins.
   */
  private readonly heldRequest = signal<{ readonly kind: 'work' | 'pages'; readonly projectId: ProjectId; readonly request: ProjectPlaceRequest } | null>(null);
  private workCreateRootId: ProjectId | null = null;
  readonly workCreateBlocked = computed(() => {
    const root = this.store.root();
    return root?.status === 'archived' ? `unavailable while ${root.name} is archived` : null;
  });
  readonly workCreateParents = computed<WorkCreateParent[]>(() => {
    const root = this.store.root();
    if (root === null) return [];
    const result: WorkCreateParent[] = [{ id: root.id, name: root.name, depth: 0, completed: root.status === 'completed' }];
    const visit = (nodes: WorkTreeNode[], depth: number): void => {
      for (const node of nodes) {
        result.push({ id: node.project.id, name: node.project.name, depth, completed: node.project.status === 'completed' });
        visit(node.children, depth + 1);
      }
    };
    visit(this.store.subprojectTree(), 1);
    return result;
  });
  private readonly shellCommands = inject(SHELL_COMMANDS, { optional: true });
  private readonly landingRequest = inject(ProjectLandingRequest);
  /** Set on destroy: a create may answer after its shell is gone, which then has no dialog to close. */
  private destroyed = false;
  /** The shown toast's new workstream, whose committed Undo returns to its parent. */
  private created: CreatedWorkstream | null = null;

  /**
   * A new workstream opens (W1-014, W2-007): the dialog closes, the tree re-reads so the row exists,
   * then the route moves to it; its heading takes focus and its toast follows. A refusal stays in
   * the dialog. A create that answers after the person left this project moves nothing; it reads the
   * router, since the shell that started it may be gone (a page URL is the other route config).
   */
  readonly createWorkstream = async (parentId: ProjectId, name: string): Promise<Failure | null> => {
    const from = this.projectId();
    const parentName = this.workCreateParents().find(({ id }) => id === parentId)?.name ?? '';
    const report = await this.store.createWorkstream(parentId, name);
    if ('sentence' in report) return report;
    if (!this.destroyed) { this.workCreateReturn = null; this.closeWorkCreate(); }
    await this.shellCommands?.refreshProjects().catch(() => undefined);
    if (routedProjectId(this.router.url) === from) this.land(report.projectId, createdUnderFeedback(report.projectName!, parentName), { report, parentId });
    return null;
  };

  /** The create toast's Undo: a commit returns to the parent, a push so Back reaches “Creation undone”. */
  async undoToast(): Promise<void> {
    const created = this.toast.report() === this.created?.report ? this.created : null;
    const result = await this.toast.undo();
    if (created !== null && result?.committed && routedProjectId(this.router.url) === created.report.projectId) {
      this.land(created.parentId, { ...result, link: { projectId: created.report.projectId, label: `Open ${created.report.projectName} to redo` } });
    }
  }

  private land(projectId: ProjectId, feedback: ReceiptUndoResult, created?: CreatedWorkstream): void {
    const target = ['/projects', projectId];
    const landing: ProjectLanding = { url: this.router.serializeUrl(this.router.createUrlTree(target)), projectId, feedback, created };
    this.landingRequest.landing.set(landing);
    void this.router.navigate(target).then((moved) => { if (!moved && this.landingRequest.landing() === landing) this.landingRequest.landing.set(null); });
  }

  /** After the landing project has rendered: its history's generation has started, so the toast stays. */
  private focusLanding(): void {
    const landing = this.landingRequest.landing();
    const heading = this.host.nativeElement.querySelector<HTMLElement>('h1[data-page-heading]');
    if (landing === null || heading === null || this.store.loading() || this.store.project()?.id !== landing.projectId) return;
    this.landingRequest.landing.set(null);
    heading.focus();
    this.created = landing.created ?? null;
    this.toast.show(landing.feedback, landing.created?.report, () => this.host.nativeElement.querySelector<HTMLElement>('h1[data-page-heading]'));
  }

  readonly notice = this.noticeState.asReadonly();
  readonly noticeEnableKind = this.noticeEnableKindState.asReadonly();
  readonly archiveNavigationPending = this.archiveNavigationPendingState.asReadonly();
  /** Only the creating actor's held project.add Redo can recover a missing route. */
  readonly creationRecovery = computed(() => {
    const summary = this.history.summary();
    const redo = this.history.creationRedo();
    return this.store.missing() && summary?.projectId === this.projectId() ? redo : null;
  });
  /** The removed project's quoted name, read from its creation label. */
  readonly creationSubject = createdSubjectOf;

  /**
   * §68's rule, run over what the store loaded. `null` until there is a project to decide
   * about, which is what keeps the outlet unmounted while the context is still in flight.
   */
  readonly resolution = computed<ProjectPageResolution | null>(() => {
    const project = this.store.project();
    // Not just "is anything loaded" — is the loaded thing *this* project. Angular re-uses this
    // component across a parameter change, and a load leaves the previous record in place while
    // `projects.get` is in flight. Both halves of the route can change at once (one root's page
    // to another root's), and resolving the new kind against the old project would refuse a page
    // that exists and redirect the user back to the workspace they had just left.
    if (project === null || project.id !== this.projectId()) return null;
    return resolveProjectPage({
      project,
      ownPages: this.store.ownPages(),
      requestedKind: this.pageKind() ?? null,
      rootName: this.store.root()?.name,
    });
  });

  readonly rendered = computed(() => {
    const resolution = this.resolution();
    return resolution?.outcome === 'render' ? resolution : null;
  });

  readonly unavailable = computed(() => {
    const resolution = this.resolution();
    return resolution?.outcome === 'unavailable' ? resolution.reason : null;
  });

  readonly pages = this.store.pages;

  /** `null` on a sub-project: its work canvas is not one of the root's tabs (§26). */
  readonly activeKind = computed<ProjectPageKind | null>(() => {
    const rendered = this.rendered();
    return rendered === null || rendered.kind === 'work' ? null : rendered.kind;
  });

  /**
   * The header's path (Slice 81, L7-004): a workstream's ancestors from the root, then itself; on a
   * root's other pages, the root then the page. None on a root's first page, where one step would
   * repeat the heading.
   */
  readonly headerPath = computed<readonly BreadcrumbItem[]>(() => {
    const project = this.store.project();
    if (project === null) return [];
    const step = ({ id, name }: Project): BreadcrumbItem => ({ label: name, link: ['/projects', id] });
    if (project.kind === 'subproject') return [...this.store.breadcrumbs().map(step), { label: project.name, link: null }];
    const kind = this.activeKind();
    if (kind === null || kind === canonicalPageKindFor(project.kind)) return [];
    return [step(project), { label: pageDefinitionFor(kind)?.label ?? kind, link: null }];
  });

  /**
   * The header's h1 on a root's other pages (Slice 81, Q6 (i)): the page's name, which the path's
   * last step repeats; `null` on the root's first page and on a workstream, where the h1 is the
   * project's name.
   */
  readonly pageHeading = computed<string | null>(() => {
    const project = this.store.project();
    const kind = this.activeKind();
    if (project === null || project.kind === 'subproject' || kind === null || kind === canonicalPageKindFor(project.kind)) return null;
    return pageDefinitionFor(kind)?.label ?? kind;
  });

  /**
   * Class-property arrows, so their identity never changes. `NgComponentOutlet` applies its
   * inputs from `ngDoCheck` and calls `setInput` for each key on every change-detection pass;
   * only `setInput`'s `Object.is` check stops that from marking the renderer dirty every
   * cycle, and an inline arrow in the template would defeat it.
   */
  private readonly onProjectDataChange = (): void => void this.store.refreshProgress();
  private readonly onProjectHierarchyChange = (): void => this.store.notifyHierarchyChanged();
  private readonly onOpenArchive = (returnTo: HTMLElement): void => void this.openArchive(returnTo);
  private readonly onLayoutModeChange = (mode: ProjectLayoutMode): void => void this.store.setLayoutMode(mode);

  /**
   * The failed project's name and where it sits, from the shell's projects read (Slice 85.2 R20), so
   * the failure heading names it; `null` when the read does not list it, and the heading stays general.
   */
  protected readonly failedName = computed(() => this.shellCommands?.projectNamed(this.projectId()) ?? null);

  readonly rendererInputs = computed<ProjectPageRendererInputs | null>(() => {
    const rendered = this.rendered();
    const project = this.store.project();
    if (rendered === null || project === null) return null;
    return {
      projectId: project.id,
      pageId: rendered.pageId,
      projectLayoutMode: project.projectLayoutMode,
      // Restoring into an archived project is a domain refusal, and this page stays reachable
      // by direct URL for one — so the control is disabled with guidance rather than offered
      // and guaranteed to fail. The pending half matters as much as the status: `setStatus`
      // paints optimistically, so the loaded status alone would enable Restore during a
      // reactivation that has not landed.
      restoreBlocked: project.status === 'archived' || this.store.projectWritePending(),
      readOnly: this.store.readOnly(),
      // The canonical page — Home for a root, the Work canvas for a workstream (Slice 65).
      shortcutsAllowed: rendered.kind === canonicalPageKindFor(project.kind),
      // `root()` falls back to the project itself, so this is never null once a project is.
      rootProjectId: this.store.root()?.id ?? project.id,
      onProjectDataChange: this.onProjectDataChange,
      onProjectHierarchyChange: this.onProjectHierarchyChange,
      onOpenArchive: this.onOpenArchive,
      onLayoutModeChange: this.onLayoutModeChange,
    };
  });

  /**
   * This route's place, for the navigation tree (Slice 81, R2): plain view data published to
   * `NavigationContext`. Ready once the loaded project is the routed one (a same-project re-read
   * keeps it ready); loading until then; missing after a failed or not-found load.
   */
  readonly place = computed<ProjectPlace>(() => {
    const projectId = this.projectId();
    const project = this.store.project();
    const root = this.store.root();
    if (project !== null && project.id === projectId && root !== null) {
      const activeKind = this.activeKind();
      return {
        projectId,
        status: 'ready',
        root: placeProject(root),
        ancestors: this.store.breadcrumbs().map(placeProject),
        current: placeProject(project),
        // Q5 (d): the root's own row opens its first page, so the tree lists the others.
        pages: navigablePages(this.store.pages(), activeKind)
          .filter(({ kind }) => kind !== canonicalPageKindFor(root.kind))
          .map(({ kind, label }) => ({ kind, label })),
        currentKind: activeKind,
        addBlockedReason: this.workCreateBlocked(),
      };
    }
    // Missing only once this project's load has said so. This computed reads a new `projectId`
    // before the load effect has run, with the previous project (or its failure) still in the
    // store: that is loading too.
    const loading = this.store.loadedFor() !== projectId || (!this.store.missing() && this.store.error() === null);
    const requested = ProjectPageKindSchema.safeParse(this.pageKind());
    return {
      projectId,
      status: loading ? 'loading' : 'missing',
      ...(loading ? {} : { missingReason: this.creationRecovery() !== null ? 'creation-undone' as const : this.store.missing() ? 'not-found' as const : 'failed' as const }),
      root: null,
      ancestors: [],
      current: null,
      pages: [],
      currentKind: loading && requested.success ? requested.data : null,
      addBlockedReason: null,
    };
  });

  /** The banner's restore cannot start while another project write runs (its own pending shows instead). */
  readonly bannerRestoreDisabled = computed(() => this.store.projectWritePending() && !this.store.restorePending());

  constructor() {
    // Slice 81 (R2): the tree follows this route's place. Never cleared here: a re-created shell
    // replaces it, and `NavigationContext` clears it when a navigation lands on no project route.
    const navigation = inject(NavigationContext);
    effect(() => {
      const place = this.place();
      untracked(() => navigation.publish(place));
    });
    // The tree's + Workstream and Choose pages… (Slice 85.2 R16) and More reach this route through handlers: nothing replays into a
    // re-created shell, and the disposer removes only this shell's own (R2).
    inject(DestroyRef).onDestroy(navigation.register({
      openPageSettings: (request) => this.openPageSettings(request),
      openAddWorkstream: (request) => this.openWorkCreate(request),
    }));
    // Slice 79: the drawer is a write surface, so a project going read-only closes it (Q5 (a)).
    effect(() => {
      if (this.store.readOnly()) untracked(() => this.drawerCoordinator.close());
    });
    effect(() => {
      const feedback = this.history.feedback();
      untracked(() => {
        if (feedback !== null) this.toast.show(feedback, feedback.report, () => this.host.nativeElement.querySelector<HTMLElement>('h1[data-page-heading], #project-creation-recovery-heading'));
      });
    });
    document.addEventListener('pointerdown', this.dropHistoryFocus, { capture: true });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.releaseWorkLift?.();
      document.removeEventListener('pointerdown', this.dropHistoryFocus, { capture: true });
    });
    effect(() => {
      const loading = this.store.loading();
      const rootId = this.store.root()?.id ?? null;
      if (loading || rootId !== this.workCreateRootId) {
        // A forced close leaves no lift on the stack (step 11's review).
        if (untracked(this.workCreateOpen)) { this.releaseWorkLift?.(); this.releaseWorkLift = null; }
        this.workCreateOpen.set(false);
        this.pageSettingsRequest.set(null);
      }
      this.workCreateRootId = rootId;
      // A tree request held while this project loaded is served once it has, after the close above, and
      // only for the project it was made on.
      const held = this.heldRequest();
      if (held === null || loading) return;
      untracked(() => {
        this.heldRequest.set(null);
        if (held.projectId !== this.projectId() || this.store.loadedFor() !== held.projectId) return;
        if (held.kind === 'work') this.openWorkCreate(held.request);
        else this.openPageSettings(held.request);
      });
    });
    // A direct load resolves asynchronously and a fragment-only navigation can reuse the shell.
    // Inspect the current URL after each render until its matching header exists, then focus once.
    afterEveryRender(() => { this.focusHistoryFragment(); this.focusArchiveLanding(); this.focusLanding(); this.restoreHistoryFocus(); }, { injector: this.injector });

    // Re-loads when the route changes projects, which sidebar navigation does without
    // re-creating this component. Moving between two pages of the same project changes only
    // `pageKind`, and must not re-read the context.
    effect(() => {
      const projectId = this.projectId();
      untracked(() => {
        void this.store.load(projectId);
        this.history.load(projectId);
      });
    });

    // A transition result includes the refreshed summary even if its live frame was dropped.
    // Re-read only the project context, keyed by the held history revision; history.load here
    // would discard the very summary that tells us which direction just landed.
    effect(() => {
      const projectId = this.projectId();
      const loading = this.store.loading();
      const missing = this.store.missing();
      const project = this.store.project();
      const summary = this.history.summary();
      if (loading || summary?.projectId !== projectId || summary.historyId === null) return;
      const creationUndoLanded = project?.id === projectId && summary.redo?.operation === 'project.add';
      const creationRedoLanded = missing && summary.undo?.operation === 'project.add';
      if (!creationUndoLanded && !creationRedoLanded) return;
      const key = `${summary.historyId}:${summary.revision}`;
      if (this.creationReconciliationKey === key) return;
      this.creationReconciliationKey = key;
      untracked(() => void this.store.load(projectId));
    });

    // §68's fallback. `replaceUrl` so Back still goes where the user came from, and the reason
    // travels in navigation state: the sub-project case crosses from the three-segment route
    // to the two-segment one, which destroys this component and any field it was held in.
    effect(() => {
      const resolution = this.resolution();
      if (resolution === null) return;
      if (resolution.outcome === 'redirect') {
        void this.router.navigate(resolution.to, {
          replaceUrl: true,
          state: {
            pageNotice: resolution.reason,
            ...(resolution.enableKind === undefined ? {} : { pageEnableKind: resolution.enableKind }),
          } satisfies PageNoticeState,
        });
        return;
      }
      // Read here rather than on init, so one code path covers a reused component, a
      // re-created one and a reload — but keyed on the page that was *resolved*, not on the
      // resolution object. That object is a fresh literal whenever the project record is
      // replaced, and every optimistic write replaces it; re-reading history state on each one
      // would undo a notice the user had already dismissed.
      // A fallback redirect can also land on the page already shown (82.3 R1.3): it is read
      // once per navigation that carries a notice, keyed by the router's `navigationId`, so a
      // rerun within the same navigation leaves a dismissed notice dismissed, and any other
      // navigation (a `?task=`, a fragment) leaves a shown one as it is.
      const settled = resolution.outcome === 'render' ? resolution.pageId ?? resolution.kind : 'unavailable';
      untracked(() => {
        const notice = this.noticeFromNavigation();
        const navigationId = this.navigationIdFromState();
        const freshRedirect = notice !== null && navigationId !== null && navigationId !== this.noticedNavigation;
        if (this.noticedFor === settled && !freshRedirect) return;
        this.noticedFor = settled;
        if (notice !== null) this.noticedNavigation = navigationId;
        this.noticeState.set(notice?.pageNotice ?? null);
        this.noticeEnableKindState.set(notice?.pageEnableKind ?? null);
        // A redirect onto the same page can drop focus to `body`; it lands on the heading, as
        // after any lost focus.
        if (freshRedirect) {
          afterNextRender(() => {
            if (document.activeElement !== null && document.activeElement !== document.body) return;
            this.host.nativeElement.querySelector<HTMLElement>('h1[data-page-heading]')?.focus();
          }, { injector: this.injector });
        }
      });
    });
  }

  private focusHistoryFragment(): void {
    const projectId = this.projectId();
    const url = this.router.url;
    if (this.router.parseUrl(url).fragment !== 'history-controls') {
      this.focusedHistoryUrl = null;
      return;
    }
    if (this.focusedHistoryUrl === url || this.store.project()?.id !== projectId) return;
    const group = this.host.nativeElement.querySelector<HTMLElement>('#history-controls');
    if (group === null) return;
    group.scrollIntoView?.({ block: 'nearest' });
    group.focus();
    this.focusedHistoryUrl = url;
  }

  private navigationIdFromState(): number | null {
    const state = this.location.getState() as { navigationId?: unknown } | null;
    return typeof state?.navigationId === 'number' ? state.navigationId : null;
  }

  private noticeFromNavigation(): PageNoticeState | null {
    const state = this.location.getState() as PageNoticeState | null;
    if (state === null || typeof state.pageNotice !== 'string') return null;
    return {
      pageNotice: state.pageNotice,
      ...(this.isOptionalNoticeKind(state.pageEnableKind) ? { pageEnableKind: state.pageEnableKind } : {}),
    };
  }

  private isOptionalNoticeKind(kind: unknown): kind is OptionalProjectPageKind {
    return typeof kind === 'string' &&
      (kind === 'todos' || kind === 'reflections') &&
      isOptionalProjectPageKind(kind as ProjectPageKind);
  }

  noticePageLabel(): string {
    const kind = this.noticeEnableKindState();
    return kind === null ? 'page' : pageDefinitionFor(kind)?.label ?? kind;
  }

  /** A full reload retries a failed deferred dependency while preserving the current route. */
  navigationReloadUrl(): string { return this.router.url; }

  /**
   * The tree's Choose pages… or More asks for page settings (Slice 81, R2): rendered in a deferred block,
   * which opens itself under the request's source. Not before the root has loaded: a request made while
   * this project loads is held and served once it has (`heldRequest`).
   */
  openPageSettings(request: ProjectPlaceRequest): void {
    if (this.holdWhileLoading('pages', request)) return;
    if (this.store.root() === null) return;
    this.claimRoot();
    this.pageSettingsRequest.set(request);
  }

  /**
   * The tree's + Workstream or More requests the dialog; the loaded root determines whether creation is available.
   * Not without a root: a failed load (or a held request it answered) opens nothing.
   */
  openWorkCreate(request: ProjectPlaceRequest): void {
    if (this.holdWhileLoading('work', request)) return;
    if (this.store.root() === null) return;
    if (this.workCreateBlocked() === null) {
      this.claimRoot();
      // A page-settings request left set (its chunk failed, so no `closed`) must not word this one's failure.
      this.pageSettingsRequest.set(null);
      this.workCreateReturn = request.returnFocus;
      this.releaseWorkLift = this.lifts.open(() => this.closeWorkCreate());
      this.workCreateOpen.set(true);
    }
  }

  /**
   * An open belongs to the root as it is now. The effect that closes both on a root change may not
   * have run yet for a root that has just arrived; without this it would close what a press opened
   * in between (work-navigation's Choose pages… by keyboard).
   */
  private claimRoot(): void {
    this.workCreateRootId = this.store.root()?.id ?? null;
  }

  /** Holds a tree request while this project loads; `false` once it has, so the caller serves it now. */
  private holdWhileLoading(kind: 'work' | 'pages', request: ProjectPlaceRequest): boolean {
    if (!this.store.loading()) return false;
    this.heldRequest.set({ kind, projectId: this.projectId(), request });
    return true;
  }

  /** A chosen close returns focus to the request's opener after the dialog leaves. Loads move no focus. */
  closeWorkCreate(): void {
    this.releaseWorkLift?.(); this.releaseWorkLift = null;
    this.workCreateOpen.set(false);
    const opener = this.workCreateReturn;
    afterNextRender(() => new LiftFocus(opener, () => this.host.nativeElement.querySelector<HTMLElement>('h1[data-page-heading]')).restore(), { injector: this.injector });
  }

  /**
   * Clears the message **and** the history entry that carries it, so a reload or a Back onto
   * this URL does not resurrect something the user has already read and dismissed.
   */
  dismissNotice(): void {
    this.noticeState.set(null);
    this.noticeEnableKindState.set(null);
    this.location.replaceState(this.location.path(), '', {});
  }

  setPageEnabled(kind: OptionalProjectPageKind, enabled: boolean): void {
    void this.store.setPageEnabled(kind, enabled);
  }

  retryPageContext(): void {
    void this.store.retryPageContext();
  }

  /**
   * The failed project read's Try again repeats what opening the project read: the project, and
   * the history when its read failed too (a no-op otherwise), so no bare header Retry is left.
   */
  retryProject(): void {
    void this.store.retry();
    this.history.retry();
  }

  async enableNoticedPage(): Promise<void> {
    const kind = this.noticeEnableKindState();
    const root = this.store.root();
    if (kind === null || root === null) return;
    if (!await this.store.setPageEnabled(kind, true)) return;
    this.dismissNotice();
    await this.router.navigate(['/projects', root.id, 'pages', kind]);
  }

  rename(name: string): void {
    void this.store.rename(name);
  }

  setDescription(description: string | null): void {
    void this.store.setDescription(description);
  }

  setStatus(status: SettableProjectStatus): void {
    void this.store.setStatus(status);
  }

  setTargetDate(targetDate: string | null): void {
    void this.store.setTargetDate(targetDate);
  }

  async openArchive(returnTo?: HTMLElement): Promise<void> {
    if (this.archiveNavigationPendingState()) return;
    this.archiveNavigationPendingState.set(true);
    try {
      const root = this.store.root();
      if (root !== null) {
        const target = ['/projects', root.id, 'pages', 'archive'];
        this.archiveFocus.archiveUrl.set(this.router.serializeUrl(this.router.createUrlTree(target)));
        if (await this.router.navigate(target)) {
          this.focusArchiveLanding();
          return;
        }
        this.archiveFocus.archiveUrl.set(null);
      }
      if (returnTo) new LiftFocus(returnTo, () => this.host.nativeElement.querySelector('[data-project-more]')).restore();
    } finally {
      this.archiveNavigationPendingState.set(false);
    }
  }

  private focusArchiveLanding(): void {
    const url = this.archiveFocus.archiveUrl();
    if (url === null || this.router.url !== url) return;
    // The header's h1 is the Archive heading only once this shell draws the Archive page (Q6 (i)).
    if (this.host.nativeElement.querySelector('[data-archive-page]') === null) return;
    const heading = this.host.nativeElement.querySelector<HTMLElement>('h1[data-page-heading]');
    if (heading) { this.archiveFocus.archiveUrl.set(null); heading.focus(); }
  }

  /**
   * §19: the store decided, the shell words it. A successful archive **stays on the archived
   * project's page** (Slice 41), which §31 keeps rendering, so the header's enabled Undo is the one
   * place the archive can be reversed — the dashboard has no header to offer it. A refusal leaves
   * the domain's own reason in the header.
   */
  async confirmArchive(workstreamIds: ProjectId[] = []): Promise<boolean> {
    const project = this.store.project();
    if (project === null) return false;
    if (!await this.store.archive(workstreamIds)) return false;
    // Only if the person is still on it: after a sidebar move during the awaited PATCH, this header
    // belongs to another project, whose history holds no such step.
    if (this.projectId() !== project.id) return true;
    // The confirmation's caller closes its native modal before the next render paints feedback.
    afterNextRender(() => {
      if (this.projectId() === project.id) this.toast.show(archivedHereFeedback(project.name, this.store.archiveCascadeCount()), this.store.archiveReport() ?? undefined,
        () => this.host.nativeElement.querySelector<HTMLElement>('[data-project-more]'));
    }, { injector: this.injector });
    return true;
  }

  /**
   * The banner's Restore (Slice 79, §31): restores the archived owner, then moves focus once the
   * store has resolved, as the banner leaves or moves on. With no owner left, to the project's
   * heading; archived twice, to the banner's restore choice for the next owner. A refusal, or a
   * restore landing after the route moved to another project, leaves focus where it is.
   *
   * The page's own project adds no toast: the heading and the header's Undo are right there.
   * Another owner's restore (a marked or contained workstream) shows the toast Archive and
   * Settings show, "Restored X as S." with Go to it and Undo (Slice 82.3 R3.4); the store reports
   * that write as `feedback: 'own'`, so the history adds no cross-owner toast as well.
   */
  async restoreFromBanner(status: ProjectRestoreStatus): Promise<void> {
    const owner = this.store.archivedOwner();
    const projectId = this.projectId();
    if (owner === null) return;
    const restored = await this.store.restoreOwner(owner.id, status);
    if (restored === null) return;
    // Landing after the person opened another project moves nothing on that one.
    if (this.projectId() !== projectId) return;
    if (owner.id !== projectId) {
      this.toast.show({ ...restoredProjectFeedback(owner.name, status, restored.cascaded), link: { projectId: owner.id, label: 'Go to it' } },
        restored.report, () => this.host.nativeElement.querySelector<HTMLElement>('h1[data-page-heading]'));
    }
    afterNextRender(() => {
      const host = this.host.nativeElement;
      const target = this.store.archivedOwner() === null
        ? host.querySelector<HTMLElement>('h1[data-page-heading]')
        : host.querySelector<HTMLElement>('app-archived-banner select[data-restore-status]');
      target?.focus();
    }, { injector: this.injector });
  }

  readonly undo = (): void => this.runHistory('undo', () => this.history.undo());
  readonly redo = (): void => this.runHistory('redo', () => this.history.redo());

  /**
   * Slice 82.2 R2.5 (C82-CL-20): Undo or Redo of a workstream creation swaps the header for
   * "Creation undone" or back, destroying the control that had focus. A transition started from
   * that control keeps focus on the same control in whichever branch rendered, or on the recovery
   * heading. Focus the person moved elsewhere is left alone.
   */
  private historyFocus: { direction: 'undo' | 'redo'; until: number } | null = null;

  private runHistory(direction: 'undo' | 'redo', run: () => Promise<void>): void {
    const active = document.activeElement;
    const fromControl = active instanceof HTMLElement && active.matches(`[data-history-${direction}]`) && this.host.nativeElement.contains(active);
    // The swap can follow the transition by a project read, so the intent outlives the promise
    // for a while; it ends when it is used, when focus goes elsewhere, or when it expires.
    this.historyFocus = fromControl ? { direction, until: Date.now() + HISTORY_FOCUS_MS } : null;
    void run().finally(() => { if (!this.destroyed) afterNextRender(() => this.restoreHistoryFocus(), { injector: this.injector }); });
  }

  /** A press anywhere but a history control is the person moving on: the intent ends there. */
  private readonly dropHistoryFocus = (event: PointerEvent): void => {
    if (this.historyFocus !== null && !(event.target instanceof Element && event.target.closest('[data-history-undo], [data-history-redo]'))) this.historyFocus = null;
  };

  private restoreHistoryFocus(): void {
    const intent = this.historyFocus;
    if (intent === null) return;
    if (Date.now() > intent.until) {
      this.historyFocus = null;
      return;
    }
    const active = document.activeElement;
    const host = this.host.nativeElement;
    if (active !== null && active !== document.body) {
      // Still on a history control: the swap may not have come yet. Anywhere else: the person moved.
      if (!(active instanceof HTMLElement && host.contains(active) && active.matches('[data-history-undo], [data-history-redo]'))) this.historyFocus = null;
      return;
    }
    // Mid-swap the old control can still be in the document but unable to take focus; the intent
    // then waits for a later render.
    const target = host.querySelector<HTMLElement>(`[data-history-${intent.direction}]`) ?? host.querySelector<HTMLElement>('#project-creation-recovery-heading');
    target?.focus();
    if (target !== null && document.activeElement === target) this.historyFocus = null;
  }
}
