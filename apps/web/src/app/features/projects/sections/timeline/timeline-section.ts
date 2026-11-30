import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import type { ProjectSection, SectionConfig, TimelineItem } from '@cwm/contracts';
import { FailureMessage } from '../../../../shared/feedback/failure-message';
import type { SectionContentInputs } from '../section-contract';
import { TimelineStore } from './timeline-store';
import { taskOwnerLink } from '../../../../shared/projects/task-link';

@Component({
  selector: 'app-timeline-section',
  imports: [RouterLink, FailureMessage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [TimelineStore],
  templateUrl: './timeline-section.html',
  styleUrl: './timeline-section.scss',
})
export class TimelineSection {
  readonly section = input.required<ProjectSection>();
  readonly onConfigChange = input.required<(config: SectionConfig) => void>();
  readonly onProjectDataChange = input.required<() => void>();
  readonly projectDataRevision = input.required<number>();
  readonly projectHierarchyRevision = input.required<number>();
  readonly readOnly = input(false);
  readonly sourceLink = input<SectionContentInputs['sourceLink']>(null);
  readonly store = inject(TimelineStore);

  constructor() {
    effect(() => {
      this.projectDataRevision();
      this.projectHierarchyRevision();
      void this.store.sync(this.section().projectId);
    });
  }

  label(kind: string): string {
    return kind === 'sub-project' ? 'Workstream' : kind[0]!.toUpperCase() + kind.slice(1);
  }

  /** Open the canonical owner; a picker Preview stays inside its disclosure. */
  linkOf(item: TimelineItem): { route: string[]; fragment?: string; queryParams?: { task: string } } | null {
    if ((item.kind !== 'task' && item.kind !== 'sub-project') || !item.link ||
      (this.readOnly() && this.sourceLink() === null)) return null;
    const { projectId, pageKind, sectionId } = item.link;
    // A task row names its task (Slice 82.1, R2.1); `item.id` is the task id.
    if (item.kind === 'task' && sectionId !== undefined) return taskOwnerLink({ projectId, pageKind, sectionId }, item.id);
    return {
      route: pageKind === 'home' ? ['/projects', projectId, 'pages', 'home'] : ['/projects', projectId],
      ...(sectionId === undefined ? {} : { fragment: `section-${sectionId}` }),
    };
  }
}
