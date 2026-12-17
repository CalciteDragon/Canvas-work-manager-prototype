import { ProjectJump } from '../../../../shared/projects/project-jump';
import { ChangeDetectionStrategy, Component, effect, inject, input } from '@angular/core';
import { RouterLink } from '@angular/router';
import { MilestoneStatusSchema, ProjectStatusSchema, TaskStatusSchema, type MilestoneStatus, type ProjectSection, type SectionConfig, type TimelineItem } from '@cwm/contracts';
import { taskStatusLabel } from '../../../tasks/task-meta';
import { projectStatusLabel } from '../../../../shared/projects/project-status-label';
import { FailureMessage } from '../../../../shared/feedback/failure-message';
import { CalendarDatePipe, DateRangePipe } from '../../../../shared/dates/date-words.pipe';
import type { SectionContentInputs } from '../section-contract';
import { TimelineStore } from './timeline-store';
import { taskOwnerLink } from '../../../../shared/projects/task-link';

/** A milestone's status as a word (Slice 84 R2.2): a display map over the contract's enum. */
const MILESTONE_STATUS_LABELS: Readonly<Record<MilestoneStatus, string>> = { upcoming: 'Upcoming', achieved: 'Achieved', missed: 'Missed' };

@Component({
  selector: 'app-timeline-section',
  imports: [RouterLink, ProjectJump, FailureMessage, DateRangePipe, CalendarDatePipe],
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
    return kind === 'sub-project' ? 'Work item' : kind[0]!.toUpperCase() + kind.slice(1);
  }

  /**
   * A row's status in its kind's words (Slice 84 R2.2). `TimelineItem.status` is a plain string, so a
   * value outside its kind's set says nothing rather than the stored value.
   */
  statusLabel(item: TimelineItem): string {
    if (item.status === undefined) return '';
    if (item.kind === 'task') {
      const status = TaskStatusSchema.safeParse(item.status);
      return status.success ? taskStatusLabel(status.data) : '';
    }
    if (item.kind === 'milestone') {
      const status = MilestoneStatusSchema.safeParse(item.status);
      return status.success ? MILESTONE_STATUS_LABELS[status.data] : '';
    }
    const status = ProjectStatusSchema.safeParse(item.status);
    return status.success ? projectStatusLabel(status.data) : '';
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
