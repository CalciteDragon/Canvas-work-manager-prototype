/**
 * Where a link to a task's owner goes (Slice 82.1, R2.1): the owner page's route, the section's
 * fragment, and, when it names a task, `?task=<id>`. The fragment stays, so a link whose task is gone
 * still lands on its section; the task is a query parameter because a URL has one fragment and ids
 * contain hyphens, so `section-<s>-task-<t>` could not be split reliably.
 */
export interface OwnerLink {
  route: string[];
  fragment: string;
  queryParams?: { task: string };
}

/** What a task's owner is: what `TodoTaskOrigin`, a Timeline item's `link` and an Archive origin carry. */
export interface TaskOwner {
  projectId: string;
  pageKind: string;
  sectionId: string;
}

/**
 * The one link to a task's owner: a work unit's canvas is the project route, any other page its page
 * route (Slice 79's rule). Today, the Daily Digest, Upcoming, Recent Progress, Todos, Timeline, a Task
 * List shortcut's rows and Archive's "Go to it" all link through it.
 */
export const taskOwnerLink = (owner: TaskOwner, taskId?: string): OwnerLink => ({
  route: owner.pageKind === 'work' ? ['/projects', owner.projectId] : ['/projects', owner.projectId, 'pages', owner.pageKind],
  fragment: `section-${owner.sectionId}`,
  ...(taskId === undefined ? {} : { queryParams: { task: taskId } }),
});
