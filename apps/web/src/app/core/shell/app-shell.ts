import { CdkScrollable } from '@angular/cdk/scrolling';
import { CdkTrapFocus } from '@angular/cdk/a11y';
import { DOCUMENT } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  linkedSignal,
  signal,
  untracked,
  viewChild,
  type ElementRef,
} from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { toSignal } from '@angular/core/rxjs-interop';
import { filter, map } from 'rxjs';
import { PageTravel } from './page-travel';
import { workspacePath } from './workspace-path';
import type { ProjectId } from '@cwm/contracts';
import { SHELL_NARROW_BREAKPOINT } from '../layout/breakpoints';
import { SHELL_COMMANDS, type ShellCommands } from './shell-commands';
import { NavigationContext } from './navigation-context';
import { ShellStore } from './shell-store';
import { PinnedFailureSlot } from '../../shared/feedback/pinned-failure-slot';
import { ToastSlot } from '../../shared/feedback/toast-slot';
import { Sidebar } from './sidebar/sidebar';
import type { BreadcrumbItem } from '../../shared/components/breadcrumb/breadcrumb';
import { TopBar } from './top-bar/top-bar';

/**
 * Slice 58's phone breakpoint, at and below which the sidebar becomes a drawer. The canvas's
 * existing single-column breakpoint; `max-width` includes it, so a 768 px viewport gets the drawer
 * too (Slice 81).
 *
 * The token lint checks the shared TS value against the CSS-free Sass breakpoint partial
 * used by `app-shell.scss` and `top-bar.scss`.
 */
export const SHELL_NARROW_QUERY = `(max-width: ${SHELL_NARROW_BREAKPOINT})`;

/**
 * A plain primary activation of a link inside `within`: what a tap, a click or Enter on a link
 * produces. A modified or middle click opens elsewhere and leaves this page where it was, and
 * a button — the Projects toggle, New project, the form — is not a destination.
 */
const isPlainLinkActivation = (event: MouseEvent, within: HTMLElement): boolean => {
  if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return false;
  const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
  return link !== null && within.contains(link);
};

/**
 * §23's layout: top bar across, sidebar beside, routed workspace in the middle — and, below
 * `SHELL_NARROW_QUERY`, the same single sidebar as a modal navigation drawer behind a Menu
 * (Slice 58, docs/decisions/2026-09-phone-navigation-drawer.md).
 *
 * It owns `ShellStore`, reads the project place from `NavigationContext` (Slice 81), and hands
 * the pieces down as inputs, so §19's
 * `Page → Store → Gateway` holds and the sidebar and top bar stay presentational. Whether the
 * drawer is open is this component's own UI state, not the store's (§20). Routed pages reach the
 * shell only through `SHELL_COMMANDS`, which it provides as itself (Slice 79).
 *
 * Every focus move runs after the render that follows its state change. This app is zoneless:
 * the Menu, the `inert` attributes and the reopened create form only exist once that render has
 * happened, and a synchronous `focus()` on a still-inert or not-yet-rendered element silently
 * does nothing.
 */
@Component({
  selector: 'app-shell',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkTrapFocus, CdkScrollable, RouterOutlet, Sidebar, TopBar, PinnedFailureSlot],
  providers: [ShellStore, PageTravel, { provide: SHELL_COMMANDS, useExisting: AppShell }],
  styleUrl: './app-shell.scss',
  templateUrl: './app-shell.html',
})
export class AppShell implements ShellCommands {
  protected readonly store = inject(ShellStore);
  /** Where the person is inside a project (Slice 81, R2), handed to the presentational tree. */
  protected readonly navigation = inject(NavigationContext);
  private readonly router = inject(Router);
  private readonly routeLeaf = () => {
    let route = this.router.routerState.snapshot.root;
    while (route.firstChild !== null) route = route.firstChild;
    return route;
  };
  private readonly pathRoute = toSignal(this.router.events.pipe(
    filter((event) => event instanceof NavigationEnd),
    map(() => this.routeLeaf()),
  ), { initialValue: this.routeLeaf() });
  protected readonly path = linkedSignal<readonly BreadcrumbItem[] | null, readonly BreadcrumbItem[]>({
    source: () => {
      const route = this.pathRoute();
      const place = this.navigation.place();
      const projectId = route.paramMap.get('projectId');
      if (projectId !== null && (place?.projectId !== projectId || place.status === 'loading')) return null;
      return workspacePath(route, place, this.navigation.activeSection());
    },
    computation: (path, previous) => path ?? previous?.value ?? [{ label: 'Project', link: null }],
  });
  protected readonly travel = inject(PageTravel);
  private readonly document = inject(DOCUMENT);
  private readonly injector = inject(Injector);

  private readonly drawer = viewChild<ElementRef<HTMLElement>>('drawer');
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  private readonly topBar = viewChild.required(TopBar);
  private readonly sidebar = viewChild(Sidebar);

  private readonly drawerOpenState = signal(false);
  /** Below `SHELL_NARROW_QUERY`. Stays `false` where there is no `matchMedia` (jsdom). */
  protected readonly narrow = signal(false);
  /** The drawer is a dialog only while narrow *and* open; at desktop width it does not exist. */
  protected readonly drawerOpen = computed(() => this.narrow() && this.drawerOpenState());
  /** `ShellCommands.workspaceEmpty`, for Home's first run. */
  readonly workspaceEmpty = this.store.workspaceEmpty;

  /**
   * §19: the store decided, the page navigates. A failure has already been recorded on
   * `createError`, which the sidebar renders beside its form — and there it also reopens the
   * form and takes focus back, so an open drawer simply stays open around it.
   */
  protected async createProject(name: string): Promise<void> {
    const projectId = await this.store.createProject(name);
    if (projectId === null) return;
    await this.router.navigate(['/projects', projectId]);
    if (this.drawerOpen()) this.closeDrawerThen(() => this.main().nativeElement.focus());
  }

  /** The skip link (Slice 81, L5-014): focus to `main`, without the fragment reaching the router. */
  protected skipToContent(event: Event): void {
    event.preventDefault();
    this.main().nativeElement.focus();
  }

  constructor() {
    void this.store.load();
    const toastSlot = inject(ToastSlot);
    effect((onCleanup) => {
      if (this.drawerOpen()) toastSlot.suppress(this);
      else toastSlot.release(this);
      onCleanup(() => toastSlot.release(this));
    });

    // A create that fails after the drawer was dismissed would report, and reopen its form, inside
    // a hidden, inert drawer. Reopened without taking focus: the sidebar puts it in the name input.
    // Keyed on the error alone, so a resize never reopens the drawer for an old failure. It also
    // reopens the sidebar's form: an identical repeat reaches this effect but not the input.
    effect(() => {
      if (this.store.createError() === null) return;
      untracked(() => {
        if (this.narrow()) this.drawerOpenState.set(true);
        this.sidebar()?.reopenCreate();
      });
    });

    const query = globalThis.matchMedia?.(SHELL_NARROW_QUERY);
    if (query !== undefined) {
      this.narrow.set(query.matches);
      const onChange = (event: { matches: boolean }): void => this.onNarrowChange(event.matches);
      query.addEventListener('change', onChange);
      // The `MediaQueryList` outlives this component; an unremoved listener is a closure over it.
      inject(DestroyRef).onDestroy(() => query.removeEventListener('change', onChange));
    }
  }

  protected openDrawer(): void {
    this.drawerOpenState.set(true);
    // Explicitly, as `DevPanel` does: `cdkTrapFocusAutoCapture` resolves on zone stability and
    // never fires zoneless. The trap still keeps Tab inside once focus is there.
    // The current item is brought into the drawer's scroll port (Slice 81): a deep tree can
    // start below the fold, and the person opened the drawer from where they are.
    this.afterRender(() => {
      const drawer = this.drawer()?.nativeElement;
      drawer?.focus();
      drawer?.querySelector('[aria-current]')?.scrollIntoView?.({ block: 'nearest' });
    });
  }

  /**
   * `ShellCommands.requestCreate`, a page's New project (Slice 79): the sidebar's one form, with
   * the Menu opened first when narrow. The form reopens only after the drawer's own focus move,
   * so the name field, not the dialog container, ends with focus.
   */
  requestCreate(): void {
    if (!this.narrow() || this.drawerOpen()) return this.sidebar()?.reopenCreate();
    this.openDrawer();
    this.afterRender(() => this.sidebar()?.reopenCreate());
  }

  /** `ShellCommands.refreshProjects`: the store's quiet re-read (Slice 81). */
  refreshProjects(): Promise<void> { return this.store.refresh(); }

  /** `ShellCommands.projectNamed` (Slice 85.2 R20), from the shell's live projects read. */
  projectNamed(id: ProjectId): { name: string; within: string | null } | null {
    const projects = this.store.projects();
    const project = projects.find((candidate) => candidate.id === id);
    if (project === undefined) return null;
    const parentId = project.kind === 'subproject' ? project.parentProjectId : undefined;
    return { name: project.name, within: projects.find((candidate) => candidate.id === parentId)?.name ?? null };
  }

  /**
   * The tree's project actions (Slice 85.2 R20): only while a project shell listens, and not on a
   * failed place, whose handlers can do nothing until a root has loaded. While loading they stay.
   */
  protected readonly projectActions = computed(() => this.navigation.hasHandlers() && this.navigation.place()?.status !== 'missing');

  /**
   * The tree's Add page button. At desktop
   * width the control is the lift's anchor and focus return. In the drawer the drawer closes first —
   * it is hidden and inert behind a lift, and its control cannot take focus back — and the lift opens
   * with no source, returning to Menu.
   */
  protected toPlace(control: HTMLElement): void {
    if (!this.drawerOpen()) {
      this.navigation.openAddPage({ source: control, returnFocus: control });
      return;
    }
    this.closeDrawerThen(() => {
      const menu = this.topBar().menuElement();
      if (menu === null) return;
      menu.focus();
      this.navigation.openAddPage({ source: null, returnFocus: menu });
    });
  }

  /** Escape, Close navigation and the backdrop: the drawer goes and focus returns to the Menu that opened it. */
  protected dismissDrawer(): void {
    if (!this.drawerOpen()) return;
    this.closeDrawerThen(() => this.topBar().focusMenu());
  }

  /**
   * A delegated listener, so every link the sidebar renders — the recursive project tree
   * included — closes the drawer without the sidebar knowing it is in one. It closes on the
   * route already current too, where the router emits no navigation to listen for. The chosen
   * link is about to be hidden, so focus goes to the workspace it opened.
   */
  protected onDrawerClick(event: MouseEvent): void {
    const drawer = this.drawer()?.nativeElement;
    if (!this.drawerOpen() || drawer === undefined || !isPlainLinkActivation(event, drawer)) return;
    this.closeDrawerThen(() => this.main().nativeElement.focus());
  }

  private closeDrawerThen(focus: () => void): void {
    this.drawerOpenState.set(false);
    this.afterRender(focus);
  }

  /**
   * A resize resets the drawer to closed either way, so no dialog state outlives the layout it
   * belonged to. What needs care is focus: whatever held it may be about to disappear.
   */
  private onNarrowChange(narrow: boolean): void {
    const drawer = this.drawer()?.nativeElement;
    // Before the first render there is no drawer and no focus to look after.
    if (drawer === undefined) {
      this.narrow.set(narrow);
      return;
    }
    // Read now, synchronously: after the render the element may already have been removed.
    const active = this.document.activeElement;
    const inDrawer = active !== null && drawer.contains(active);
    const onPhoneChrome =
      active === drawer ||
      (active?.hasAttribute('data-shell-drawer-dismiss') ?? false) ||
      (active?.hasAttribute('data-shell-menu') ?? false);
    this.drawerOpenState.set(false);
    this.narrow.set(narrow);
    if (narrow && inDrawer) {
      // The inline sidebar is about to become a hidden, inert drawer.
      this.afterRender(() => this.topBar().focusMenu());
    } else if (!narrow && onPhoneChrome) {
      // Menu, Close navigation and the dialog container do not exist at desktop width — Menu holds focus
      // after every dismissal — but the sidebar they stood for does.
      this.afterRender(() => drawer.querySelector<HTMLElement>('[data-nav-item]')?.focus());
    }
  }

  private afterRender(callback: () => void): void {
    afterNextRender(callback, { injector: this.injector });
  }
}
