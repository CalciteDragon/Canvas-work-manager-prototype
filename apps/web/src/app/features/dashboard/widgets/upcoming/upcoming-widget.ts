import { RouterLink } from '@angular/router';
import { taskOwnerLink } from '../../../../shared/projects/task-link';
import { taskMeta } from '../../../tasks/task-meta';
import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import { DashboardQuerySchema, type DashboardResult, type DashboardWidget } from '@cwm/contracts';
import * as z from 'zod';
import { CalendarDatePipe } from '../../../../shared/dates/date-words.pipe';

/**
 * This widget's own config, parsed here and nowhere else — the same rule the section
 * configs follow. §24 calls Upcoming's range "configurable"; `days` is what configures it.
 */
export const UpcomingWidgetConfigSchema = z.object({ days: DashboardQuerySchema.shape.upcomingDays });

/**
 * A malformed or absent config still renders: `data.json` is hand-editable, so an
 * unreadable `days` falls back to the contract default rather than blanking the tile.
 */
export const upcomingWidgetQuery = (config: unknown) => {
  const parsed = UpcomingWidgetConfigSchema.safeParse(config);
  return parsed.success ? { upcomingDays: parsed.data.days } : {};
};

/** §24's "work approaching within configurable range". */
@Component({
  selector: 'app-upcoming-widget',
  imports: [RouterLink, CalendarDatePipe],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './upcoming-widget.html',
  styleUrl: '../widget-content.scss',
})
export class UpcomingWidget {
  /** The task's owner, naming the task (Slice 82.1, R2.1). */
  readonly ownerLink = taskOwnerLink;
  readonly taskMeta = taskMeta;
  readonly widget = input.required<DashboardWidget>();
  readonly dashboard = input.required<DashboardResult>();

  /** Mix calendar deadlines and timestamped tasks using the dashboard's UTC window. */
  protected readonly rows = computed(() => {
    const { tasks, deadlines } = this.dashboard().upcoming;
    return [
      ...tasks.map((task) => ({ kind: 'task' as const, id: task.id, sortAt: Date.parse(task.dueAt ?? ''), task })),
      ...(deadlines ?? []).map((deadline) => ({
        kind: 'deadline' as const, id: deadline.id, sortAt: Date.parse(deadline.targetDate), deadline,
      })),
    ].sort((a, b) => a.sortAt - b.sortAt || a.kind.localeCompare(b.kind) || a.id.localeCompare(b.id));
  });
}
