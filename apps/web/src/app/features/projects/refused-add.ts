import { isRootProject, type Project, type ProjectId, type ProjectPage } from '@cwm/contracts';

/**
 * The rule a refused add broke, worded from what the store reads again after the refusal, never
 * from the host's message (Slice 85.2 R21): an archived project or owner, or a page turned off.
 * Anything else, or a re-read that fails, leaves `writeFailure`'s generic clause.
 */
export const archivedRule = (name: string): string => `“${name}” is archived, so nothing can be added to it.`;

/** A page's name in a sentence ("The Reflections page"). */
export const turnedOffRule = (page: Pick<ProjectPage, 'kind'>): string =>
  `The ${page.kind.charAt(0).toUpperCase()}${page.kind.slice(1)} page is turned off, so nothing can be added to it.`;

/**
 * The nearest archived project from `projectId` up through its owners, read one record at a time
 * (an archived project is not in the navigation list); `null` when none is. Rejects as `get` does.
 */
export const archivedHolder = async (get: (id: ProjectId) => Promise<Project>, projectId: ProjectId): Promise<Project | null> => {
  const seen = new Set<ProjectId>();
  let current = await get(projectId);
  for (;;) {
    if (current.status === 'archived') return current;
    if (isRootProject(current) || seen.has(current.parentProjectId)) return null;
    seen.add(current.id);
    current = await get(current.parentProjectId);
  }
};
