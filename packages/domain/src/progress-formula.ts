import type { ProgressResult, Project, Task } from '@cwm/contracts';

/** What §39's arithmetic needs of a project: its chosen formula and, for `manual`, its figure. */
export type ProgressSubject = Pick<Project, 'progressFormula' | 'manualProgress'>;

/** What §39's arithmetic needs of a task. */
export type ProgressTask = Pick<Task, 'status' | 'estimate'>;

export type ProgressFigure = Omit<ProgressResult, 'projectId'>;

/**
 * §39's three formulas, pure (Slice 85.2 R14). `ProgressService` (the project header) and
 * `DashboardService` (Home's Active Projects) both quote this, so a project's progress is
 * one number wherever it is read — the formula belongs to the project, not the screen.
 *
 * `tasks` is the project's own live tasks, every status: `cancelled` counts against done,
 * as the header always has.
 */
export const progressOf = (project: ProgressSubject, tasks: readonly ProgressTask[]): ProgressFigure => {
  const formula = project.progressFormula;
  if (formula === 'manual') {
    const percentage = project.manualProgress ?? 0;
    return { formula, percentage, completed: percentage, total: 100, explanation: `${percentage}% entered manually` };
  }
  if (tasks.length === 0) {
    return { formula, percentage: null, completed: 0, total: 0, explanation: 'No tasks to measure' };
  }
  const weight = formula === 'weighted' ? (estimate: number | undefined) => estimate ?? 1 : () => 1;
  const completed = tasks
    .filter(({ status }) => status === 'done')
    .reduce((sum, task) => sum + weight(task.estimate), 0);
  const total = tasks.reduce((sum, task) => sum + weight(task.estimate), 0);
  const noun = formula === 'weighted' ? 'estimate points' : 'tasks';
  return {
    formula,
    percentage: Math.round((completed / total) * 100),
    completed,
    total,
    explanation: `${completed} of ${total} ${noun} complete`,
  };
};
