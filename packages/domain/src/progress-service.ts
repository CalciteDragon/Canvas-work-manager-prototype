import { ProgressResultSchema, type ProgressResult, type ProjectId } from '@cwm/contracts';
import type { ProjectRepository, TaskRepository } from '@cwm/repositories';
import { assertPermitted, type ActorContext } from './actor';
import { EntityNotFoundError } from './errors';
import { progressOf } from './progress-formula';

export interface ProgressServiceDependencies {
  projects: ProjectRepository;
  tasks: TaskRepository;
}

/** §39's three formulas over the canonical project setting and existing tasks; the arithmetic is `progressOf`. */
export class ProgressService {
  constructor(private readonly dependencies: ProgressServiceDependencies) {}

  async calculate(actor: ActorContext, projectId: ProjectId): Promise<ProgressResult> {
    assertPermitted(actor, 'projects.read');
    const project = await this.dependencies.projects.find(projectId);
    if (project === null || project.workspaceId !== actor.workspaceId) {
      throw new EntityNotFoundError('project', projectId);
    }

    // A manual figure reads no tasks, so it skips the list.
    const tasks = project.progressFormula === 'manual' ? [] : await this.dependencies.tasks.list({ projectId });
    return ProgressResultSchema.parse({ projectId, ...progressOf(project, tasks) });
  }
}
