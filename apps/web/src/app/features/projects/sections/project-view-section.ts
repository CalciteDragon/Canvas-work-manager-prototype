import { ChangeDetectionStrategy, Component, computed, inject, input } from '@angular/core';
import type { ProjectSection } from '@cwm/contracts';
import { ReflectionsPage } from '../pages/reflections-page';
import { TodosPage } from '../pages/todos-page';
import { ProjectWorkspaceStore } from '../project-workspace-store';
import type { SectionContentInputs } from './section-contract';

/**
 * Root-wide views on any canvas in the tree. Each instance hosts its own store and draft.
 * The journal writes into a Reflections container on Home so removing a view loses no entries.
 */
@Component({
  selector: 'app-project-view-section',
  imports: [TodosPage, ReflectionsPage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (home(); as page) {
      @if (section().type === 'todos') {
        <app-todos-page [projectId]="page.projectId" [pageId]="page.id" [readOnly]="readOnly()"
          [restoreBlocked]="workspace?.projectWritePending() ?? true" [onOpenArchive]="onOpenArchive()"
          [onProjectDataChange]="onProjectDataChange()" [onProjectHierarchyChange]="hierarchyChanged" />
      } @else {
        <app-reflections-page [projectId]="page.projectId" [pageId]="page.id" [readOnly]="readOnly()"
          [restoreBlocked]="workspace?.projectWritePending() ?? true" [embedded]="true"
          [onProjectDataChange]="onProjectDataChange()" [onProjectHierarchyChange]="hierarchyChanged" />
      }
    } @else {
      <p role="status">This project’s Home page is unavailable.</p>
    }
  `,
})
export class ProjectViewSection {
  readonly section = input.required<ProjectSection>();
  readonly onConfigChange = input.required<SectionContentInputs['onConfigChange']>();
  readonly onProjectDataChange = input.required<() => void>();
  readonly onOpenArchive = input<(returnTo: HTMLElement) => void>(() => {});
  readonly projectDataRevision = input.required<number>();
  readonly projectHierarchyRevision = input.required<number>();
  readonly readOnly = input(false);
  readonly sourceLink = input<SectionContentInputs['sourceLink']>(null);

  protected readonly workspace = inject(ProjectWorkspaceStore, { optional: true });
  protected readonly home = computed(() => this.workspace?.pages().find(page => page.kind === 'home'));
  protected readonly hierarchyChanged = (): void => this.workspace?.notifyHierarchyChanged();
}
