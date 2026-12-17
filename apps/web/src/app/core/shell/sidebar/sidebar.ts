import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  computed,
  afterEveryRender,
  afterNextRender,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { RouterLink, RouterLinkActive } from '@angular/router';
import type { ProjectId } from '@cwm/contracts';
import type { ProjectPlace } from '../navigation-context';
import type { ProjectTreeNode } from '../shell-store';
import { Icon } from '../../../shared/components/icon/icon';
import type { Failure } from '../../../shared/feedback/failure';
import { FailureMessage } from '../../../shared/feedback/failure-message';
import { ProjectTreeItem } from './project-tree-item';
import { rootLevelOf, workRows } from './tree-model';

let nextId = 0;

/**
 * §23's sidebar. **Presentational**: it takes the project tree and the load's outcome as
 * inputs and injects neither the store nor the gateway, which is what keeps §19's
 * `Page → Store → Gateway` chain from quietly becoming `Component → Gateway`. §81's
 * "create project" is an output for the same reason — `AppShell` asks `ShellStore`.
 */
@Component({
  selector: 'app-sidebar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ProjectTreeItem, RouterLink, RouterLinkActive, Icon, FailureMessage],
  styleUrl: './sidebar.scss',
  templateUrl: './sidebar.html',
})
export class Sidebar {
  readonly projectTree = input.required<ProjectTreeNode[]>();
  /** The tree's failed read (Slice 78): it replaces the tree, politely, with Try again. */
  readonly failure = input.required<Failure | null>();
  /**
   * A read is running. With no tree yet it says "Loading projects…", never "No projects yet"
   * (L4-001); over a failure it keeps the failure and makes its Try again busy.
   */
  readonly loading = input(false);
  readonly userName = input<string | null>(null);
  /**
   * A failed creation, kept apart from `failure` on purpose: that one *replaces* the tree,
   * and losing every project from navigation because one write failed is a worse answer
   * than the write's own message beside the form that produced it.
   */
  readonly createError = input<Failure | null>(null);
  /** Archived projects exist (Slice 79): an empty tree says "No active projects." and links to them. */
  readonly hasArchived = input(false);
  /**
   * Where the person is inside a project (Slice 81, R2), from `NavigationContext` through
   * `AppShell`; `null` outside one. It identifies the active path.
   */
  readonly projectPlace = input<ProjectPlace | null>(null);

  readonly createRequested = output<string>();
  /** Try again on a failed read; `AppShell` asks `ShellStore` to read again. */
  readonly retryRequested = output<void>();
  /** Add page is available while the project route is listening. */
  readonly projectActions = input(false);
  readonly addPageRequested = output<HTMLElement>();

  protected readonly rootLevel = computed(() => rootLevelOf(this.projectPlace(), this.projectTree()));
  /** Keep every root mounted. The current path can include archived rows absent from the live tree. */
  protected readonly topRoots = computed(() => {
    const current = this.rootLevel();
    const roots = this.projectTree().map(({ project, children }) => {
      const active = project.id === current?.root.id;
      return {
        id: project.id, name: project.name, icon: project.icon ?? null, active,
        archived: project.status === 'archived',
        children: active && this.projectPlace()?.status !== 'loading' ? current.work : workRows(children, []),
      };
    });
    if (current && !roots.some(({ id }) => id === current.root.id)) {
      roots.push({ ...current.root, active: true, archived: current.root.status === 'archived', children: current.work });
    }
    return roots;
  });
  protected readonly expanded = signal<ReadonlySet<ProjectId>>(new Set());
  protected readonly addBlockedReason = computed(() => this.projectPlace()?.addBlockedReason ?? null);
  protected readonly addDescriptionId = `nav-add-page-${++nextId}`;
  protected readonly createOpen = signal(false);
  /** Survives the form closing, so a failed creation can hand the name back. */
  protected readonly draftName = signal('');
  /** A blank name was refused here, beside the field, before anything was sent (Slice 75). */
  protected readonly nameRefused = signal(false);

  private readonly nav = viewChild.required<ElementRef<HTMLElement>>('sidebarNav');
  private readonly highlight = viewChild.required<ElementRef<HTMLElement>>('selectionHighlight');
  private selectionObserver?: ResizeObserver;
  private selectedRow?: HTMLElement;
  private selectionGeometry = '';

  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('newName');
  private readonly injector = inject(Injector);
  /** + Page: nothing while an archived root blocks it (its description says why). */
  protected requestAddPage(event: Event): void {
    if (this.addBlockedReason() !== null) return;
    this.addPageRequested.emit(event.currentTarget as HTMLElement);
  }

  protected toggleWork(id: ProjectId): void {
    const open = new Set(this.expanded());
    if (!open.delete(id)) open.add(id);
    this.expanded.set(open);
  }

  /** Opening the form moves focus into its name (slice 72), after the render that creates it. */
  protected toggleCreate(): void {
    this.createOpen.update((open) => !open);
    this.nameRefused.set(false);
    if (this.createOpen()) afterNextRender(() => this.nameInput()?.nativeElement.focus(), { injector: this.injector });
  }

  constructor() {
    afterEveryRender({ mixedReadWrite: () => this.positionSelection() });
    inject(DestroyRef).onDestroy(() => this.selectionObserver?.disconnect());

    // The sidebar cannot await the write without injecting the store, so it closes the form
    // optimistically and learns the outcome from `createError`. When one arrives it puts the
    // form back with the name still in it — otherwise a failed creation costs the user their
    // typing and they have to retype it beside the error explaining why.
    //
    // Focus goes back into the name too (Slice 58): the optimistic close removed the Create
    // button that held it, so it had fallen to the document — out of the phone drawer, and
    // nowhere useful at desktop width either. After the render, because the input the form
    // reopens does not exist until then.
    effect(() => {
      if (this.createError() !== null) untracked(() => this.reopenCreate());
    });

    // A loaded place opens its ancestors and itself (Slice 82.3 R4.1), so work added under the current
    // item arrives in view: the person's own choices survive across roots. Keyed, so a republished place
    // or a refreshed tree (any live write) does not reopen one they closed. A failed place opens its
    // path from the tree too (Slice 85.2 R20), so the failed project is visible and current.
    effect(() => {
      const key = this.ancestorsKey();
      if (key === null) return;
      untracked(() => {
        const place = this.projectPlace();
        const level = this.rootLevel();
        const rootId = key.rootId;
        const open = new Set(this.expanded());
        // The root too, as a ready place's ancestors always held it (the workspace level draws its disclosure).
        if (place !== null && place.status !== 'loading') open.add(rootId);
        for (const id of place?.status === 'loading' ? [] : level?.currentPath ?? []) open.add(id);
        if (place?.status === 'ready' && place.current !== null) open.add(place.current.id);
        if (place?.status === 'missing' && level?.currentWorkId != null) open.add(level.currentWorkId);
        this.expanded.set(open);
      });
    });
  }

  /**
   * Measure the current, visible row after Angular renders it. The box is decorative; the
   * actual link still owns aria-current, the border, and keyboard focus. Resize watches
   * the row and its groups so wrapping, panel resizing and content shifts stay aligned.
   */
  private positionSelection(): void {
    const nav = this.nav().nativeElement;
    const highlight = this.highlight().nativeElement;
    if (!this.selectionObserver && typeof ResizeObserver !== 'undefined') {
      this.selectionObserver = new ResizeObserver(() => this.positionSelection());
      this.selectionObserver.observe(nav);
      for (const group of nav.querySelectorAll(':scope > .group')) this.selectionObserver.observe(group);
    }
    const current = nav.querySelector<HTMLElement>('.tree-link[aria-current="page"]');
    const row = current?.closest<HTMLElement>('.tree-row') ?? current ?? undefined;
    if (row !== this.selectedRow) {
      if (this.selectedRow) this.selectionObserver?.unobserve(this.selectedRow);
      if (row) this.selectionObserver?.observe(row);
      this.selectedRow = row;
    }

    if (!row || row.offsetHeight === 0) {
      // Keep the previous box across a transient loading frame, but not on a collapsed/absent row.
      if (!row && this.projectPlace()?.status === 'loading') return;
      highlight.removeAttribute('data-positioned');
      this.selectionGeometry = '';
      return;
    }

    const bounds = row.getBoundingClientRect();
    const frame = nav.getBoundingClientRect();
    const x = bounds.left - frame.left + nav.scrollLeft - nav.clientLeft;
    const y = bounds.top - frame.top + nav.scrollTop - nav.clientTop;
    const geometry = [x, y, bounds.width, bounds.height].join(',');
    if (geometry === this.selectionGeometry) return;
    highlight.toggleAttribute('data-moving', this.selectionGeometry !== '');
    this.selectionGeometry = geometry;
    highlight.style.transform = 'translate(' + x + 'px, ' + y + 'px)';
    highlight.style.width = bounds.width + 'px';
    highlight.style.height = bounds.height + 'px';
    highlight.setAttribute('data-positioned', '');
  }

  /**
   * Which root and which loaded place the ancestors were opened for; null without a root level. A
   * loading place keeps the last key, so a re-created shell loading the same place again (another
   * route config of one project) is not a new place.
   */
  private readonly ancestorsKey = computed(
    () => {
      const rootId = this.rootLevel()?.root.id;
      // No root level (outside a project, not found, or a failed project the tree does not list):
      // the person's choices wait for one.
      if (rootId === undefined) return null;
      const place = this.projectPlace();
      return { rootId, place: place === null ? '' : place.projectId, loading: place?.status === 'loading' };
    },
    // A held loading key (a direct load's first frame) gives way to its ready place.
    { equal: (a, b) => a?.rootId === b?.rootId && ((a?.place === b?.place && a?.loading !== true) || b?.loading === true) },
  );

  /**
   * Puts the form back, draft and all, with focus in the name. Public because `AppShell`, which
   * sees each failure in the store, calls it too: a repeated refusal is not left to depend on
   * this input noticing the change. Idempotent.
   */
  reopenCreate(): void {
    this.createOpen.set(true);
    afterNextRender(() => this.nameInput()?.nativeElement.focus(), { injector: this.injector });
  }

  /**
   * Closes on submit, because a form that stays open behind a successful navigation reads as
   * though nothing happened. The name is **kept**, not cleared: it is what the effect above
   * restores on failure, and a successful creation navigates away from it.
   */
  protected submitCreate(event: Event, input: HTMLInputElement): void {
    event.preventDefault();
    const name = input.value.trim();
    if (name === '') {
      this.nameRefused.set(true);
      input.focus();
      return;
    }
    this.nameRefused.set(false);
    this.draftName.set(name);
    this.createOpen.set(false);
    this.createRequested.emit(name);
  }
}
