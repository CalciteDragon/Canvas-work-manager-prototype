import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { DashboardProject, DashboardResult, DashboardWidget } from '@cwm/contracts';
import { RouterLink } from '@angular/router';

/**
 * §24's "active project overview". Each percentage is the project's own, by its own §39
 * formula (Slice 85.2 R14); a row names the measure unless it simply counts tasks.
 */
@Component({
  selector: 'app-active-projects-widget',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  templateUrl: './active-projects-widget.html',
  styleUrl: '../widget-content.scss',
})
export class ActiveProjectsWidget {
  readonly widget = input.required<DashboardWidget>();
  readonly dashboard = input.required<DashboardResult>();

  /**
   * "20% · by estimate points · 2 open · in 4 days". A non-count figure names its measure, so
   * 20% of estimate points never reads as 20% of tasks; a count figure stands alone.
   */
  meta(project: DashboardProject): string {
    const parts: string[] = [];
    if (project.percentage !== null) {
      parts.push(`${project.percentage}%`);
      if (project.formula === 'weighted') parts.push('by estimate points');
      if (project.formula === 'manual') parts.push('entered by hand');
    }
    parts.push(`${project.openTasks} open`, this.target(project));
    return parts.join(' · ');
  }

  /** `daysToTarget` is signed, so the same field says "in 4 days" and "4 days ago". */
  target(project: DashboardProject): string {
    if (project.daysToTarget === null) return 'No target date';
    if (project.daysToTarget === 0) return 'Due today';
    const days = Math.abs(project.daysToTarget);
    const noun = days === 1 ? 'day' : 'days';
    return project.daysToTarget > 0 ? `in ${days} ${noun}` : `${days} ${noun} overdue`;
  }
}
