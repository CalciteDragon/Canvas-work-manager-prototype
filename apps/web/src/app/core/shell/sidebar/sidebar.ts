import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  Injector,
  computed,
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
import { rootLevelOf } from './tree-model';

let nextId = 0;

/**
 * §23's sidebar. **Presentational**: it takes the project tree and the load's outcome as
 * inputs and injects neither the store nor the gateway, which is what keeps §19's
 * `Page → Store → Gateway` chain from quietly becoming `Component → Gateway`. §81's
 * "create project" is an output for the same reason — `AppShell` asks `ShellStore`.
 *
 * **Tooltips** (Slice 81, decision 3): an icon-only control marked `data-tooltip` has its
 * `aria-label` drawn by `_controls.scss` on hover and keyboard focus (no `title`, so the name is not
 * announced twice). WCAG 1.4.13: the label is part of the control's box, so the pointer can move
 * onto it, and Escape on a control whose label shows hides it (`data-tooltip-hidden`) without
 * moving focus: inside the tree, one that was showing keeps that Escape from the phone drawer;
 * a merely hovered one hears it from the document. Leaving or blurring clears it. One
 * delegated listener here covers Workspace.
 */
@Component({
  selector: 'app-sidebar',
  host: { '(keydown.escape)': 'hideTooltip($event)', '(document:keydown.escape)': 'hideTooltip()', '(focusout)': 'resetTooltip($event)', '(mouseout)': 'resetTooltip($event)' },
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
   * `AppShell`; `null` outside one. It decides the tree's level and its current item.
   */
  readonly projectPlace = input<ProjectPlace | null>(null);

  readonly createRequested = output<string>();
  /** Try again on a failed read; `AppShell` asks `ShellStore` to read again. */
  readonly retryRequested = output<void>();
  /**
   * A project shell has registered its handlers (`NavigationContext.hasHandlers`). Without one
   * + Workstream and Choose pages… are not drawn: a control that can do nothing is absent (R2).
   */
  readonly projectActions = input(false);
  /**
   * Choose pages…, the page list's last row (Slice 85.2 R16), with itself as the lift's anchor and
   * focus return. `AppShell` hands both requests to the project shell's handlers (`NavigationContext`).
   */
  readonly pageSettingsRequested = output<HTMLElement>();
  /** + Workstream, at the action row's end (Slice 85.2 R16), with itself. */
  readonly addWorkstreamRequested = output<HTMLElement>();

  /**
   * B's level is view state, not a route (Slice 81): set by `showTopLevel()`, reset by every
   * place change and by every link chosen in the tree, so a navigation always lands on its level.
   */
  private readonly upState = signal(false);
  /** Focus left the tree for the document, not for another element (Slice 82.2 R2.3). */
  private treeDroppedFocus = false;
  /** The root level's rows, or `null` where there is none to show (outside a project, a missing one). */
  protected readonly rootLevel = computed(() => rootLevelOf(this.projectPlace(), this.projectTree()));
  protected readonly level = computed<'top' | 'root'>(() => (this.rootLevel() !== null && !this.upState() ? 'root' : 'top'));
  /** At the top level inside a project the current root is the location, not the page (R3, B's exception). */
  protected readonly locationRootId = computed(() => (this.level() === 'top' ? this.rootLevel()?.root.id ?? null : null));
  /**
   * The top level's roots: the live ones from the read, and an archived root while it is current,
   * which the read leaves out but which has to carry the location (Q11 (a)).
   */
  protected readonly topRoots = computed(() => {
    const roots = this.projectTree().map(({ project }) => ({ id: project.id, name: project.name, icon: project.icon ?? null, archived: false }));
    const current = this.rootLevel()?.root;
    if (current?.status === 'archived' && !roots.some(({ id }) => id === current.id)) roots.push({ ...current, archived: true });
    return roots;
  });
  /**
   * Workstream disclosures (Q4 (a)): which rows are open. A place change opens the current item's
   * ancestors and keeps the person's own choices in the same root; another root starts afresh.
   */
  protected readonly expanded = signal<ReadonlySet<ProjectId>>(new Set());
  private expandedRootId: ProjectId | null = null;
  protected readonly addBlockedReason = computed(() => this.projectPlace()?.addBlockedReason ?? null);
  protected readonly addDescriptionId = `nav-add-workstream-${++nextId}`;
  protected readonly createOpen = signal(false);
  /** Survives the form closing, so a failed creation can hand the name back. */
  protected readonly draftName = signal('');
  /** A blank name was refused here, beside the field, before anything was sent (Slice 75). */
  protected readonly nameRefused = signal(false);

  private readonly nameInput = viewChild<ElementRef<HTMLInputElement>>('newName');
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef).nativeElement;

  /** The top level, without navigating (B's back-chevron, Slice 81). */
  showTopLevel(): void {
    this.upState.set(true);
  }

  /** "Back to <root>": the root's level again, without navigating, focus on its current item (Slice 82.2). */
  protected goBack(): void {
    this.upState.set(false);
    afterNextRender(() => this.focusCurrent(), { injector: this.injector });
  }

  /** The current item at the root level, or the root's row when nothing there is current. */
  private focusCurrent(): void {
    (this.host.querySelector<HTMLElement>('[aria-current="page"]') ?? this.host.querySelector<HTMLElement>('[data-nav-root]'))?.focus();
  }

  /** The chevron: the top level, with focus kept in the tree on the current root's row there. */
  protected goUp(): void {
    this.showTopLevel();
    // The root's row carries the location there; the Projects label when the read has failed or
    // not answered, so focus stays in the tree.
    afterNextRender(() => (this.host.querySelector<HTMLElement>('[aria-current]') ?? this.host.querySelector<HTMLElement>('[data-projects-label]'))?.focus(), { injector: this.injector });
  }

  /** + Workstream: nothing while an archived root blocks it (its description says why). */
  protected requestAddWorkstream(event: Event): void {
    if (this.addBlockedReason() !== null) return;
    this.addWorkstreamRequested.emit(event.currentTarget as HTMLElement);
  }

  protected requestPageSettings(event: Event): void {
    this.pageSettingsRequested.emit(event.currentTarget as HTMLElement);
  }

  protected hideTooltip(event?: Event): void {
    const shown = this.host.querySelector('[data-tooltip]:is(:focus-visible, :hover):not([data-tooltip-hidden])');
    shown?.setAttribute('data-tooltip-hidden', '');
    if (shown) event?.stopPropagation();
  }

  /** Focus or the pointer has left the control (its icon takes no pointer events, `_controls.scss`). */
  protected resetTooltip(event: Event): void {
    (event.target as Element).removeAttribute?.('data-tooltip-hidden');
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

    // Slice 82.2 R2.3: a flip from the top level to a root's level re-renders the tree under the
    // focused link. If focus was in the tree (or fell to the document with that link), it follows
    // to the current item, as `goUp` keeps it there the other way. Focus elsewhere is left alone.
    let previousLevel: 'top' | 'root' | null = null;
    effect(() => {
      const level = this.level();
      const flipped = previousLevel === 'top' && level === 'root';
      previousLevel = level;
      if (!flipped) return;
      const active = document.activeElement;
      // The creation form is not the tree: a created root's flip leaves focus to the shell, which
      // lands it on the new project's heading.
      const inTree = active !== null && this.host.contains(active) && active.closest('form') === null;
      // The document holds focus on a first load too; only a tree link that just lost it counts.
      const droppedFromTree = (active === null || active === document.body) && this.treeDroppedFocus;
      if (!inTree && !droppedFromTree) return;
      afterNextRender(() => {
        // A closed phone drawer is inert: the shell hands focus to the workspace there.
        if (this.host.closest('[inert]') !== null) return;
        const now = document.activeElement;
        if (now === null || now === document.body || this.host.contains(now)) this.focusCurrent();
      }, { injector: this.injector });
    });

    // Every place change resets the level; a link chosen in the tree does too, because choosing the
    // current page navigates nowhere and still has to drill back in. Captured, because a link to the
    // other project route config re-creates the routed shell inside `RouterLink`'s own handler.
    effect(() => {
      this.placeKey();
      untracked(() => this.upState.set(false));
    });
    // A loaded place opens its ancestors and itself (Slice 82.3 R4.1), so work added under the current
    // item arrives in view: the person's own choices stay within a root. Keyed, so a republished place
    // or a refreshed tree (any live write) does not reopen one they closed. A failed place opens its
    // path from the tree too (Slice 85.2 R20), so the failed project is visible and current.
    effect(() => {
      const key = this.ancestorsKey();
      if (key === null) return;
      untracked(() => {
        const place = this.projectPlace();
        const level = this.rootLevel();
        const rootId = key.rootId;
        const open = new Set(rootId === this.expandedRootId ? this.expanded() : []);
        // The root too, as a ready place's ancestors always held it (the workspace level draws its disclosure).
        if (place !== null && place.status !== 'loading') open.add(rootId);
        for (const id of place?.status === 'loading' ? [] : level?.currentPath ?? []) open.add(id);
        if (place?.status === 'ready' && place.current !== null) open.add(place.current.id);
        if (place?.status === 'missing' && level?.currentWorkId != null) open.add(level.currentWorkId);
        this.expandedRootId = rootId;
        this.expanded.set(open);
      });
    });
    const host = this.host;
    // Whether focus last left the tree for nowhere (its link was destroyed or blurred).
    const onFocusOut = (event: FocusEvent): void => {
      this.treeDroppedFocus = event.relatedTarget === null && !(event.target instanceof Element && event.target.closest('form') !== null);
    };
    const onFocusIn = (): void => { this.treeDroppedFocus = false; };
    // A press anywhere is the person acting: a focus the tree dropped earlier is no longer theirs to follow.
    const onPointerDown = (): void => { this.treeDroppedFocus = false; };
    document.addEventListener('pointerdown', onPointerDown, { capture: true });
    host.addEventListener('focusout', onFocusOut);
    document.addEventListener('focusin', onFocusIn, { capture: true });
    inject(DestroyRef).onDestroy(() => {
      host.removeEventListener('focusout', onFocusOut);
      document.removeEventListener('focusin', onFocusIn, { capture: true });
      document.removeEventListener('pointerdown', onPointerDown, { capture: true });
    });
    const onClick = (event: MouseEvent): void => {
      // A plain primary activation only: a modified or middle click opens elsewhere and stays here.
      if (event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
      if (event.target instanceof Element && event.target.closest('a[href]') !== null) this.upState.set(false);
    };
    host.addEventListener('click', onClick, { capture: true });
    inject(DestroyRef).onDestroy(() => host.removeEventListener('click', onClick, { capture: true }));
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

  private readonly placeKey = computed(() => {
    const place = this.projectPlace();
    return place === null ? null : `${place.projectId}:${place.currentKind ?? ''}`;
  });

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
