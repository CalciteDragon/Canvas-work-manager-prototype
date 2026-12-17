import { inject } from '@angular/core';
import { Router, type ResolveFn } from '@angular/router';
import { isRootProject, ProjectStatusSchema, type Project, type ProjectId, type ProjectPage } from '@cwm/contracts';
import { WORK_MANAGER_GATEWAY, type WorkManagerGateway } from '../../core/gateway/work-manager-gateway';

export interface LoadedProjectContext {
  project: Project;
  ancestors: Project[];
  pages: ProjectPage[];
  ownPages: ProjectPage[];
  projects: Project[];
}

export type ProjectRouteContext = { projectId: ProjectId } &
  ({ context: LoadedProjectContext } | { error: unknown });

export const NAVIGABLE_STATUSES = ProjectStatusSchema.options.filter((status) => status !== 'archived');

/** Read the destination itself before reading around it; keep archived ancestors addressable. */
export async function readProjectContext(gateway: WorkManagerGateway, projectId: ProjectId): Promise<LoadedProjectContext> {
  const project = await gateway.projects.get(projectId);
  const ancestors: Project[] = [];
  const seen = new Set<ProjectId>([project.id]);
  let parent = project;
  while (!isRootProject(parent) && !seen.has(parent.parentProjectId)) {
    seen.add(parent.parentProjectId);
    parent = await gateway.projects.get(parent.parentProjectId);
    ancestors.unshift(parent);
  }
  const rootId = ancestors[0]?.id ?? project.id;
  const pagesPromise = gateway.pages.list(rootId);
  const [projects, pages, ownPages] = await Promise.all([
    gateway.projects.list({ status: NAVIGABLE_STATUSES }),
    pagesPromise,
    rootId === project.id ? pagesPromise : gateway.pages.list(project.id),
  ]);
  return { project, ancestors, pages, ownPages, projects };
}

/** A routed handoff, not a cache: the old page remains painted until the target can render. */
export const projectRouteContext: ResolveFn<ProjectRouteContext | null> = async (route) => {
  const gateway = inject(WORK_MANAGER_GATEWAY);
  const router = inject(Router);
  const projectId = route.paramMap.get('projectId') as ProjectId | null;
  // No previous page on a cold entry. Let the shell paint its loading surface immediately.
  if (projectId === null || !router.navigated) return null;
  try {
    return { projectId, context: await readProjectContext(gateway, projectId) };
  } catch (error) {
    return { projectId, error };
  }
};
