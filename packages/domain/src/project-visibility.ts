import type { Project, ProjectId } from '@cwm/contracts';
import type { ProjectRepository } from '@cwm/repositories';
import { DomainRuleError } from './errors';

/**
 * **Archiving reaches down, and comes down only with what was named.**
 *
 * §31: *"A project whose own status is `archived` hides its live contents from ordinary reads
 * too."* A group archive takes down the whole live subtree (Slice 80), so work under an archived
 * project is archived itself. Since Slice 82.4 that is an invariant: a live project under an
 * archived parent is an integrity failure at commit, and a document that arrives holding one is
 * repaired on load. So "is anything above it archived?" is never a question a read has to ask
 * about live work: its own `status` answers it.
 *
 * Pure functions over a `Project[]`, plus assertions over a `ProjectRepository`. None is a
 * domain-service edge, so the acyclic service graph (§12) is untouched and any caller with the
 * projects in hand can share the rule rather than restate it.
 */

/**
 * **What a group archive of `id` must name** (Slice 80, §31): its whole live subtree, depth first,
 * at any depth. The walk stops at an archived node, which is untouched along with anything beneath
 * it, because that was put away separately. A completed workstream is live here: only `archived`
 * stops it. Takes the complete workspace set and carries a visited set
 * because a hand-edited document can contain a cycle.
 */
export const liveSubtree = (projects: readonly Project[], id: ProjectId): Project[] => {
  const seen = new Set<ProjectId>([id]);
  const live: Project[] = [];
  const visit = (parentId: ProjectId): void => {
    for (const project of projects) {
      if (project.parentProjectId !== parentId || seen.has(project.id)) continue;
      seen.add(project.id);
      if (project.status === 'archived') continue;
      live.push(project);
      visit(project.id);
    }
  };
  visit(id);
  return live;
};

/** A workstream as `ownerId`'s group archive leaves it: archived, remembering what it was. */
export const markArchivedWith = (project: Project, ownerId: ProjectId): Project => {
  const { completedAt, ...rest } = project;
  return {
    ...rest,
    status: 'archived',
    archivedWithProject: { projectId: ownerId, status: project.status, ...(completedAt === undefined ? {} : { completedAt }) },
  } as Project;
};

/** A marked workstream as its owner's restore leaves it: exactly what its marker recorded. */
export const reviveFromMarker = (project: Project): Project => {
  const { archivedWithProject: marker, completedAt: _completedAt, ...rest } = project;
  if (marker === undefined) throw new TypeError(`project "${project.id}" has no archived-with marker`);
  return { ...rest, status: marker.status, ...(marker.completedAt === undefined ? {} : { completedAt: marker.completedAt }) } as Project;
};

/** The words a label and an Activity line add for a group: ` and 3 workstreams`, nothing for none. */
export const groupWords = (count: number): string =>
  count === 0 ? '' : ` and ${count} workstream${count === 1 ? '' : 's'}`;

/**
 * **The write freeze.**
 *
 * `TaskService`, `ReflectionService`, `SectionService` and `SectionShortcutService` refuse work
 * coming back into something someone has put away. The project's own record answers it: a
 * project inside an archived one is archived itself (the invariant above), so there is no
 * ancestor to walk to.
 *
 * A missing project is *not* this function's error to raise: every caller has already resolved
 * visibility, and answering "not found" from a freeze check would give one operation two
 * different not-found paths.
 *
 * Takes the repository rather than a service so it stays callable from inside a write that has
 * only its own grant — a `tasks.write` agent must not need `projects.read` to be told no.
 */
export const assertProjectWritable = async (projects: ProjectRepository, projectId: ProjectId): Promise<void> => {
  const project = await projects.find(projectId);
  if (project === null) return;
  // A marked project cannot reactivate alone (Slice 80, R5), so the remedy names its owner. Ids only:
  // this also refuses `tasks.write` agents that need not hold `projects.read` (Slice 82.3 R3.8).
  if (project.archivedWithProject !== undefined) {
    const owner = project.archivedWithProject.projectId;
    throw new DomainRuleError(`project "${projectId}" was archived with "${owner}"; restore "${owner}" to bring it back`);
  }
  if (project.status === 'archived') {
    throw new DomainRuleError(`project "${projectId}" is archived; restore it first`);
  }
};

/**
 * The same freeze as `assertProjectWritable`, answered rather than thrown: the **highest**
 * archived project on the chain from `projectId` up — itself included — or `undefined` when
 * nothing blocks a write. a history transition reports it as `history_blocked`, whose details need an id, not a
 * sentence. Highest, because reactivating anything below it still leaves the tree frozen.
 */
export const findHighestWriteBlocker = async (
  projects: ProjectRepository,
  projectId: ProjectId,
): Promise<ProjectId | undefined> => {
  let blocker: ProjectId | undefined;
  const seen = new Set<ProjectId>();
  let current = await projects.find(projectId);
  while (current !== null && !seen.has(current.id)) {
    if (current.status === 'archived') blocker = current.id;
    seen.add(current.id);
    current = current.parentProjectId === undefined ? null : await projects.find(current.parentProjectId);
  }
  return blocker;
};

/**
 * The workspace's projects **as if `rootId` were restored**: the same records, with that project's
 * status read as live and every project marked with it at its recorded status, in memory only
 * (Slice 79, Q7; Slice 80, R8).
 *
 * An archived root's derived reads answer no rows (§31) but say how many a restore would bring
 * back; running the ordinary derivation over this view is how they count them without a second
 * copy of the visibility rule. Nothing is written, and work archived in its own right stays
 * archived here, exactly as a restore would leave it.
 */
export function asRestored(projects: readonly Project[], rootId: ProjectId): Project[] {
  return projects.map((project) => {
    if (project.id === rootId) return { ...project, status: 'active' } as Project;
    return project.archivedWithProject?.projectId === rootId ? reviveFromMarker(project) : project;
  });
}

/** How many projects a restore of `ownerId` brings back with it, or `undefined` for none (R8). */
export const cascadeCountOf = (projects: readonly Project[], ownerId: ProjectId): number | undefined => {
  const count = projects.filter((project) => project.archivedWithProject?.projectId === ownerId).length;
  return count === 0 ? undefined : count;
};
