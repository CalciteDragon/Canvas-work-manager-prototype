import { RouterLink } from '@angular/router';
import { taskOwnerLink } from '../../../../shared/projects/task-link';
import { taskMeta } from '../../../tasks/task-meta';
import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { DashboardQuerySchema, type DashboardResult, type DashboardWidget } from '@cwm/contracts';
import * as z from 'zod';
import { CalendarDatePipe } from '../../../../shared/dates/date-words.pipe';

/** This widget's own config: how far back "recently" reaches (§24). */
export const RecentProgressWidgetConfigSchema = z.object({ days: DashboardQuerySchema.shape.recentDays });

export const recentProgressWidgetQuery = (config: unknown) => {
  const parsed = RecentProgressWidgetConfigSchema.safeParse(config);
  return parsed.success ? { recentDays: parsed.data.days } : {};
};

/** §24's "recently completed work". */
@Component({
  selector: 'app-recent-progress-widget',
  imports: [RouterLink, CalendarDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './recent-progress-widget.html',
  styleUrl: '../widget-content.scss',
})
export class RecentProgressWidget {
  /** The task's owner, naming the task (Slice 82.1, R2.1). */
  readonly ownerLink = taskOwnerLink;
  readonly taskMeta = taskMeta;
  readonly widget = input.required<DashboardWidget>();
  readonly dashboard = input.required<DashboardResult>();
}
