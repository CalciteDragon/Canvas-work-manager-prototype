import { DashboardQuerySchema, SearchWorkspaceQuerySchema, UpcomingWorkQuerySchema, WriteDailyDigestInputSchema } from '@cwm/contracts';
import { defineTool, type WorkManagerTool } from '../tool';

/**
 * §54's three workspace-wide reads, all backed by `workspace.read`, and Slice 88's
 * `write_daily_digest`, backed by its own `digest.write`.
 *
 * That grant is a **superset**: what comes back includes project and task content in
 * aggregate, and — since this slice — reflection titles too. §53's grid labels it honestly
 * rather than implying it is narrower than it is.
 */
export const workspaceTools: readonly WorkManagerTool[] = [
  defineTool({
    name: 'search_workspace',
    description:
      'Search projects, tasks and reflections at once by a text fragment. Returns one ranked-by-kind list of hits, each saying which project it belongs to.',
    permission: 'workspace.read',
    inputSchema: SearchWorkspaceQuerySchema,
    execute: (input, { actor, services }) => services.workspace.search(actor, input),
  }),
  defineTool({
    name: 'get_upcoming_work',
    description:
      'What is due soon: overdue tasks, and tasks due within the next few calendar days including today. Each task includes canonical page and section origin identity. Use this to answer “what should be worked on next?”.',
    permission: 'workspace.read',
    inputSchema: UpcomingWorkQuerySchema,
    execute: (input, { actor, services }) => services.workspace.upcomingWork(actor, input),
  }),
  defineTool({
    name: 'get_dashboard_context',
    description:
      'The whole daily picture: today’s and overdue work, what is in progress, upcoming tasks, active projects, recent progress, and the daily digest. Task rows include canonical page and section origins under workspace.read. dailyDigest has source "agent" when a connected agent wrote it in the last 24 hours (possibly you, with write_daily_digest; do not treat it as new information), otherwise the built-in summary; it is null only when the built-in summary failed, and every other field still answers.',
    permission: 'workspace.read',
    inputSchema: DashboardQuerySchema,
    execute: (input, { actor, services }) => services.dashboard.load(actor, input),
  }),
  defineTool({
    name: 'write_daily_digest',
    description:
      'Write the person’s daily digest for their Home page: 1 to 6 short lines (up to 300 characters each) on what matters today. Read get_dashboard_context first and write from it: what is due or overdue, what to start with, a nearing deadline, recent progress. Home shows it, with your connection’s name and the time, for 24 hours; writing again replaces it. Answers the stored digest.',
    permission: 'digest.write',
    inputSchema: WriteDailyDigestInputSchema,
    execute: (input, { actor, services }) => services.digest.write(actor, input),
  }),
];
