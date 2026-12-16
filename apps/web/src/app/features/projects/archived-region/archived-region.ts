import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RestoreStatusChoice } from '../../../shared/projects/restore-status-choice';
import { Breadcrumb, type BreadcrumbItem } from '../../../shared/components/breadcrumb/breadcrumb';
import { nameOf, ownedKindOf, type ProjectArchiveItem, type ProjectId, type ProjectRestoreStatus } from '@cwm/contracts';

export interface ArchiveRestoreRequest {
  item: ProjectArchiveItem;
  status: ProjectRestoreStatus;
}

/**
 * The shared Archive list. It is deliberately presentational: the root Archive page owns the
 * whole-tree query and the canonical restore writes, while this component is also useful to
 * story the list in isolation. The old page-local Archived store was a second archive model;
 * §31 now has one projection and one set of restore affordances.
 */
@Component({
  selector: 'app-archived-region',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Breadcrumb, RouterLink, RestoreStatusChoice],
  templateUrl: './archived-region.html',
  styleUrl: './archived-region.scss',
})
export class ArchivedRegion {
  readonly items = input.required<readonly ProjectArchiveItem[]>();
  readonly rootProjectId = input.required<ProjectId>();
  /** The project itself is archived: Restore waits for reactivation, and the list says so. */
  readonly restoreBlocked = input(false);
  /**
   * The list on screen may be stale — after a refused write or a failed re-read — so Restore
   * waits for a current read. The owning page shows why; this list only disables its controls.
   */
  readonly restorePaused = input(false);
  readonly restoring = input<ReadonlySet<string>>(new Set());

  readonly restoreRequested = output<ArchiveRestoreRequest>();
  private readonly selectedProjectStatuses = signal<Record<string, ProjectRestoreStatus>>({});

  readonly hidden = computed(() => this.items().length === 0);

  private readonly pageLabels: Record<string, string> = {
    home: 'Home',
    work: 'Work canvas',
    todos: 'Todos',
    archive: 'Archive',
    reflections: 'Reflections',
  };

  label(item: ProjectArchiveItem): string {
    switch (item.kind) {
      case 'subproject':
        return item.project.name;
      case 'section':
        return nameOf(item.section);
      case 'task':
        return item.task.title;
      case 'reflection':
        return item.reflection.title?.trim() || 'Reflection';
    }
  }

  typeLabel(item: ProjectArchiveItem): string {
    switch (item.kind) {
      case 'subproject':
        return item.project.basePage ? 'Page' : 'Workstream';
      case 'section':
        return 'Section';
      case 'task':
        return 'Task';
      case 'reflection':
        return 'Reflection';
    }
  }

  /**
   * Each row's origin as a path (Slice 81, W2-030): every project on it a link, then the page
   * (a link where it can open), then the section. Memoised per item, so the inline breadcrumb's
   * input keeps its identity between change-detection passes.
   */
  readonly originPaths = computed(() => new Map(this.items().map((item) => [item, this.originPath(item)])));

  private originPath(item: ProjectArchiveItem): readonly BreadcrumbItem[] {
    const sectionName = item.origin.sectionName;
    const route = this.originRoute(item);
    const fragment = this.originFragment(item);
    // A workstream's Work canvas with no section to scroll to opens exactly what its project link
    // opens; one tab stop per place, so the page is then text.
    const repeatsProject = route !== null && route.length === 2 && fragment === undefined;
    const projects = item.origin.breadcrumb.map(({ projectId, name }): BreadcrumbItem => ({ label: name, link: ['/projects', projectId] }));
    const last = projects.at(-1);
    // Q5 (d): a root's first page is named by its project, so the path ends there and the project's
    // link opens the page (and its section) itself.
    if (item.origin.pageKind === 'home' && route !== null && last !== undefined) {
      return [...projects.slice(0, -1), { ...last, link: route, fragment },
        ...(sectionName === undefined ? [] : [{ label: sectionName, link: null }])];
    }
    return [
      ...projects,
      { label: this.originPageLabel(item), link: repeatsProject ? null : route, fragment },
      ...(sectionName === undefined ? [] : [{ label: sectionName, link: null }]),
    ];
  }

  originPageLabel(item: ProjectArchiveItem): string {
    if (item.kind === 'subproject' && item.project.basePage) return 'Page';
    const label = this.pageLabels[item.origin.pageKind] ?? item.origin.pageKind;
    return item.origin.pageEnabled ? label : `${label} (disabled)`;
  }

  originRoute(item: ProjectArchiveItem): readonly unknown[] | null {
    if (!item.origin.pageEnabled) return null;
    if (item.origin.pageKind === 'home') {
      return ['/projects', item.origin.projectId, 'pages', 'home'];
    }
    if (item.origin.pageKind === 'work') return ['/projects', item.origin.projectId];
    if (item.origin.pageKind === 'reflections') return ['/projects', item.origin.projectId, 'pages', 'reflections'];
    return null;
  }

  /**
   * The origin section's fragment, only where it can match (82.3 R1.1): an archived section is the
   * item itself and is not on the canvas, and the Reflections page is not a canvas. Every other listed
   * item's section is live, since §31 suppresses the rows of an archived section.
   */
  originFragment(item: ProjectArchiveItem): string | undefined {
    if (item.origin.sectionId === undefined || item.kind === 'section' || item.origin.pageKind === 'reflections') return undefined;
    return `section-${item.origin.sectionId}`;
  }

  /** The breadcrumb carries the owner name even when that project is archived. */
  historyOwner(item: ProjectArchiveItem): { name: string; route: unknown[] } | null {
    const id = item.origin.projectId;
    if (id === this.rootProjectId()) return null;
    const name = item.kind === 'subproject'
      ? item.project.name
      : item.origin.breadcrumb.find((step) => step.projectId === id)?.name;
    if (name === undefined) return null;
    const route = item.origin.pageKind === 'home'
      ? ['/projects', id, 'pages', 'home']
      : ['/projects', id];
    return { name, route };
  }

  causeLabel(item: ProjectArchiveItem): string {
    switch (item.cause.kind) {
      case 'own':
        return 'Archived on its own';
      case 'section-cascade':
        return 'Archived with its section';
      case 'task-cascade':
        return 'Archived with its task';
      case 'hidden-by-project':
        return 'Hidden by an archived project';
    }
  }

  /**
   * Copy for the domain's `recovery` verdict. Presentational only: whether a section is listed,
   * and what it holds, was decided by `sectionRecoveryOf` — nothing here re-derives it.
   */
  contentLabel(item: ProjectArchiveItem): string | null {
    if (item.kind !== 'section' || item.recovery === undefined) return null;
    switch (item.recovery.kind) {
      case 'owned-content':
        return `${this.rows(item.recovery.ownedData, item.recovery.contentCount)} in this section`;
      case 'config':
        return 'Keeps its text';
      case 'unknown':
        return 'Content this version cannot read — kept to be safe';
    }
  }

  /** The exact `archivedWithSectionId` count for an archived container; what a workstream brings back. */
  cascadeLabel(item: ProjectArchiveItem): string | null {
    if (item.kind === 'subproject') {
      return item.cascadeCount === undefined ? null : `Comes back with ${item.cascadeCount} item${item.cascadeCount === 1 ? '' : 's'}`;
    }
    if (item.kind !== 'section' || item.cascadeCount === undefined) return null;
    const ownedData = item.recovery?.kind === 'owned-content' ? item.recovery.ownedData : ownedKindOf(item.section.type);
    if (ownedData === undefined) return null;
    const verb = item.cascadeCount === 1 ? 'restores' : 'restore';
    return `${this.rows(ownedData, item.cascadeCount)} ${verb} with this section`;
  }

  /**
   * What recovering the rows a section Restore will *not* bring back takes. An archived
   * container's other rows were archived on their own, so they need their own Restore after
   * it. The projection includes only the highest currently restorable owner, so this guidance
   * prepares the person for rows that will appear after the section has been restored.
   */
  recoveryGuidance(item: ProjectArchiveItem): string | null {
    if (item.kind !== 'section' || item.recovery?.kind !== 'owned-content') return null;
    // Restore calls, not rows: the domain already excludes cascade members and subtasks that
    // return with an archived parent.
    const separate = item.recovery.separateRestoreCount;
    if (separate === 0) return null;
    const rows = this.noun(item.recovery.ownedData, separate);
    if ((item.cascadeCount ?? 0) > 0) {
      return separate === 1
        ? `1 other ${rows} stays archived; restore it separately afterwards.`
        : `${separate} other ${rows} stay archived; restore them separately afterwards.`;
    }
    const which = separate === 1 ? `its archived ${rows}` : `its ${separate} archived ${rows}`;
    return `Restore this section first, then restore ${which} separately.`;
  }

  /**
   * Where an archived section lands, said before the click. Archive Restore appends the section
   * at the end of its page — its old index needs positions the canvas has since reused — so a
   * section that sat first comes back last, which surprised a real use (`note-2026-09-15-007`).
   * Undo is the operation that returns a section between its old neighbours; this one does not,
   * and the row should not let a person assume otherwise.
   *
   * Only archived sections reach this list.
   */
  placementHint(item: ProjectArchiveItem): string | null {
    if (item.kind !== 'section') return null;
    return 'Returns at the end of its page, not its old position.';
  }

  canRestore(item: ProjectArchiveItem): boolean {
    return !this.restoreBlocked() && !this.restorePaused() && this.restoring().size === 0 && item.restoration.kind === 'ready';
  }

  isRestoring(item: ProjectArchiveItem): boolean {
    return this.restoring().has(this.idOf(item));
  }

  restoreActionLabel(item: ProjectArchiveItem): string {
    if (this.isRestoring(item)) return 'Restoring…';
    return item.kind === 'section' ? 'Restore saved content' : 'Restore';
  }

  restoreActionAriaLabel(item: ProjectArchiveItem): string {
    return item.kind === 'section'
      ? `Restore saved content for ${this.label(item)}`
      : `Restore ${this.label(item)}`;
  }

  projectStatus(item: ProjectArchiveItem): ProjectRestoreStatus {
    return this.selectedProjectStatuses()[this.idOf(item)] ?? 'active';
  }

  /** A workstream row's `RestoreStatusChoice` reports its status here, so a re-read keeps it. */
  selectProjectStatus(item: ProjectArchiveItem, status: ProjectRestoreStatus): void {
    if (item.kind !== 'subproject') return;
    this.selectedProjectStatuses.update((statuses) => ({ ...statuses, [item.project.id]: status }));
  }

  restore(item: ProjectArchiveItem, status = this.projectStatus(item)): void {
    if (!this.canRestore(item)) return;
    this.restoreRequested.emit({ item, status });
  }

  private rows(ownedData: 'tasks' | 'reflections', count: number): string {
    return `${count} ${this.noun(ownedData, count)}`;
  }

  private noun(ownedData: 'tasks' | 'reflections', count: number): string {
    const singular = ownedData === 'tasks' ? 'task' : 'reflection';
    return count === 1 ? singular : `${singular}s`;
  }

  /** The item's `h2` id, which names its `article` (Slice 85.2 R10). */
  nameId(item: ProjectArchiveItem): string {
    return `archived-name-${this.idOf(item)}`;
  }

  idOf(item: ProjectArchiveItem): string {
    switch (item.kind) {
      case 'subproject':
        return item.project.id;
      case 'section':
        return item.section.id;
      case 'task':
        return item.task.id;
      case 'reflection':
        return item.reflection.id;
    }
  }
}
