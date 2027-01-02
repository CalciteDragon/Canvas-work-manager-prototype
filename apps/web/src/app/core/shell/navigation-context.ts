import { Injectable, computed, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router } from '@angular/router';
import type { ProjectId, ProjectPageKind, ProjectStatus, SectionId } from '@cwm/contracts';

/** A project on the current place's path, as the navigation tree draws it: plain view data. */
export interface PlaceProject {
  readonly id: ProjectId;
  readonly name: string;
  readonly status: ProjectStatus;
  readonly basePage?: true;
}

/** One of the root's enabled pages that this build can draw (§23, Slice 74's Archive while current). */
export interface PlacePage {
  readonly kind: ProjectPageKind;
  readonly label: string;
}

/**
 * Where the person is inside a project, as the routed project shell knows it (Slice 81, R2). The
 * shell owns the project's state (§20); this is the copy the global navigation tree reads.
 *
 * - `loading`: the route names `projectId` and its load has not answered. The context keeps the
 *   previous place's rows, so a move between the two project route configs draws no empty frame.
 * - `ready`: everything below is the loaded project's.
 * - `missing`: a failed, not-found or undone load. A failed one (`missingReason: 'failed'`) keeps
 *   the previous place's rows, as `loading` does, so the tree keeps the person's place around the
 *   failed project (Slice 85.2 R20); the others have their own page, and keep nothing.
 */
export interface ProjectPlace {
  /** The project the route names, known before its load answers. */
  readonly projectId: ProjectId;
  readonly status: 'loading' | 'ready' | 'missing';
  /** Why a `missing` place shows nothing, as the page says it (the document title follows); absent means not found. */
  readonly missingReason?: 'not-found' | 'failed' | 'creation-undone';
  readonly root: PlaceProject | null;
  /** Root first, immediate parent last; empty on a root. */
  readonly ancestors: readonly PlaceProject[];
  /** The routed project once loaded; it may be archived, alone or with an archived ancestor (Q11). */
  readonly current: PlaceProject | null;
  /** The root's enabled, renderable pages, without the first page, which the root's own row opens (Q5 (d)). */
  readonly pages: readonly PlacePage[];
  /** The page kind the route shows; `null` on a workstream, or while unknown. */
  readonly currentKind: ProjectPageKind | null;
  /** Why Add page is unavailable here (an archived root), or `null`. */
  readonly addBlockedReason: string | null;
}

/**
 * The section the person is working in (Calva chunk 1): the one they last focused or pressed in, or
 * the one a link opened. The top path ends at it. Plain view data, published by the project canvas.
 */
export interface ActiveSection {
  readonly projectId: ProjectId;
  readonly sectionId: SectionId;
  readonly name: string;
}

/** What a tree trigger hands a handler (R2): the anchor for a lift, and where focus returns. */
export interface ProjectPlaceRequest {
  /** The menu's button at desktop width; `null` from the phone drawer, which is closed first. */
  readonly source: HTMLElement | null;
  readonly returnFocus: HTMLElement;
}

/** The project shell's commands for the tree's triggers. Handlers, not signals: nothing replays. */
export interface ProjectPlaceHandlers {
  openAddPage(request: ProjectPlaceRequest): void;
}

/**
 * Slice 81's one navigation tree reads the project place from here (R2,
 * docs/decisions/2026-11-navigation-reads-project-place-from-a-context.md). Root-provided because
 * the tree is on every route; it holds plain view data only, makes no gateway calls and knows
 * nothing about features. `ProjectWorkspaceShell` publishes and registers; `AppShell` reads.
 *
 * **Keyed, not cleared.** `/projects/:id` and `/projects/:id/pages/:kind` are two route configs,
 * so moving between them re-creates the publishing shell. The place is replaced when the new one
 * publishes and cleared only by a `NavigationEnd` whose route has no `projectId` (a `/projects/…`
 * URL that no project route matches is the not-found page, so it clears too).
 */
/** The activated leaf route is a project route: it carries a `projectId`. */
const landsOnProject = (router: Router): boolean => {
  let route = router.routerState.snapshot.root;
  while (route.firstChild !== null) route = route.firstChild;
  return route.paramMap.has('projectId');
};

/** A URL without its query or fragment. */
const pathOf = (url: string): string => url.split(/[?#]/, 1)[0] ?? url;

@Injectable({ providedIn: 'root' })
export class NavigationContext {
  private readonly placeState = signal<ProjectPlace | null>(null);
  private readonly handlersState = signal<ProjectPlaceHandlers | null>(null);
  private readonly activeSectionState = signal<ActiveSection | null>(null);

  readonly place = this.placeState.asReadonly();
  /** The section the person is working in, for the end of the top path (Calva chunk 1). */
  readonly activeSection = this.activeSectionState.asReadonly();
  /** A project shell is listening; with none, the tree draws no project triggers. */
  readonly hasHandlers = computed(() => this.handlersState() !== null);

  constructor() {
    const router = inject(Router);
    let path = pathOf(router.url);
    router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (!(event instanceof NavigationEnd)) return;
      if (!landsOnProject(router)) this.placeState.set(null);
      // Another page is another place to work; a fragment on the same page is not (it names a section).
      const next = pathOf(event.urlAfterRedirects);
      if (next !== path) this.activeSectionState.set(null);
      path = next;
    });
  }

  /**
   * The shell's place. A `loading` place keeps the previous place's rows (its root, pages and
   * path) and takes only what the route already says, so the tree keeps drawing while the load runs.
   * A failed place keeps them too, still `missing` and `failed`, so the document title and the
   * project actions still see the failure (Slice 85.2 R20).
   */
  publish(place: ProjectPlace): void {
    const previous = this.placeState();
    if (place.status === 'loading' && previous !== null && previous.root !== null) {
      // A retry after a failure loads again: the kept rows stay, the failure's reason does not.
      const { missingReason: _reason, ...rows } = previous;
      this.placeState.set({ ...rows, projectId: place.projectId, status: 'loading', currentKind: place.currentKind });
      return;
    }
    if (place.status === 'missing' && place.missingReason === 'failed' && previous !== null && previous.root !== null) {
      this.placeState.set({ ...previous, projectId: place.projectId, status: 'missing', missingReason: 'failed', currentKind: place.currentKind });
      return;
    }
    this.placeState.set(place);
  }

  /** The canvas's report of the section the person is now working in. */
  setActiveSection(section: ActiveSection): void {
    const current = this.activeSectionState();
    if (current?.sectionId === section.sectionId && current.projectId === section.projectId && current.name === section.name) return;
    this.activeSectionState.set(section);
  }

  /** Forgets `sectionId` if it is still the active one: a canvas leaving clears only its own report. */
  clearActiveSection(sectionId: SectionId): void {
    if (this.activeSectionState()?.sectionId === sectionId) this.activeSectionState.set(null);
  }

  /**
   * Registers the shell's handlers and returns the disposer for its destroy. A disposer removes
   * only its own handlers: a re-created shell registers before the old one is destroyed.
   */
  register(handlers: ProjectPlaceHandlers): () => void {
    this.handlersState.set(handlers);
    return () => {
      if (this.handlersState() === handlers) this.handlersState.set(null);
    };
  }


  /** Calls the current shell's handler; `false` when no shell is listening. */
  openAddPage(request: ProjectPlaceRequest): boolean {
    const handlers = this.handlersState();
    handlers?.openAddPage(request);
    return handlers !== null;
  }
}
