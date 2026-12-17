import {
  DashboardQuerySchema,
  DashboardResultSchema,
  type DashboardProject,
  type DashboardResult,
  type DashboardTask,
  type Project,
  type Task,
  type TodoTaskOrigin,
} from '@cwm/contracts';
import type {
  AgentConnectionRepository,
  DailyDigestRepository,
  ProjectPageRepository,
  ProjectRepository,
  SectionRepository,
  TaskRepository,
} from '@cwm/repositories';
import type { ActivityService } from './activity-service';
import { assertPermitted, type ActorContext } from './actor';
import { DAY_MS, isoDayOf, isoDayOfInstant, startOfUtcDay } from './calendar';
import type { AIProvider, DailyDigestContext } from './ai-provider';
import type { Clock } from './clock';
import { progressOf } from './progress-formula';
import { byDueDate, dashboardTaskFor, isOverdue, OPEN_STATUSES } from './task-windows';
import { taskOrigin } from './task-origin';

export interface DashboardServiceDependencies {
  projects: ProjectRepository;
  tasks: TaskRepository;
  sections: SectionRepository;
  pages: ProjectPageRepository;
  activity: ActivityService;
  clock: Clock;
  ai: AIProvider;
  /** Slice 88: the agent-written digest, which wins over `ai` while it is fresh. */
  digests: DailyDigestRepository;
  /** To name the digest's author by the connection's current name. */
  agents: AgentConnectionRepository;
}

/** How long an agent-written digest stands on Home (Slice 88): a rolling day, since a workspace has no time zone. */
export const AGENT_DIGEST_TTL_MS = 24 * 60 * 60 * 1000;

/**
 * How many rows §24's Recent Agent Activity tile carries. A dashboard widget answers
 * "what have the agents been doing?", not "everything they have ever done" — the project
 * page's Recent Activity section is where a full history belongs.
 */
export const RECENT_AGENT_ACTIVITY_LIMIT = 8;

/**
 * §24's "low-priority optional daily content". Deliberately *not* behind `AIProvider`:
 * §42 pins that interface to two methods, and §24 describes the digest as AI-generated
 * while calling this merely daily. A fixture rotated by the simulated day is honest about
 * what it is and still changes when the clock moves.
 */
const FUN_FACTS: readonly string[] = [
  'The average knowledge worker checks their inbox every six minutes.',
  'Writing a task down makes you roughly twice as likely to finish it.',
  'Most people overestimate what they can do in a day and underestimate a year.',
  'A five-minute plan at the start of the day beats a thirty-minute one at the end.',
  'Context switching costs more time than the switch itself takes.',
  'Deadlines you set for yourself work best when someone else knows about them.',
  'Unfinished work occupies memory — that nagging feeling has a name, the Zeigarnik effect.',
];

/**
 * §24's dashboard, derived from the same projects and tasks the rest of the application reads,
 * through one clock reading. The one stored part is an agent-written digest (Slice 88), shown
 * instead of the provider's while it is under 24 hours old.
 */
export class DashboardService {
  constructor(private readonly dependencies: DashboardServiceDependencies) {}

  async load(actor: ActorContext, query: unknown): Promise<DashboardResult> {
    // `workspace.read` is deliberately a *superset* grant: what comes back includes task
    // and project content in aggregate. §53's grid says so on the row rather than the UI
    // implying it is a narrower thing than it is — see the decision log.
    assertPermitted(actor, 'workspace.read');
    const { upcomingDays, recentDays } = DashboardQuerySchema.parse(query);
    const { clock, ai } = this.dependencies;

    const now = clock.now();
    const nowMs = now.getTime();
    const today = isoDayOf(nowMs);
    const todayStart = startOfUtcDay(nowMs);

    // Archived projects are filed away, not merely inactive: their tasks must not surface
    // anywhere on the dashboard. `TimelineService` excludes archived descendants for the
    // same reason. `on_hold` and `planning` projects stay — an overdue task is overdue
    // whoever paused the project, and "active project overview" is a narrower question
    // than "what should I do today?".
    const all = await this.dependencies.projects.list({ workspaceId: actor.workspaceId });
    // `status` alone: work under an archived project is archived itself (Slice 82.4's invariant).
    const projects = all.filter(({ status }) => status !== 'archived');
    const byId = new Map(projects.map((project) => [project.id, project]));
    const [allTasks, sections, pages] = await Promise.all([
      this.dependencies.tasks.list(), this.dependencies.sections.list(), this.dependencies.pages.list(),
    ]);
    const origins = new Map<string, TodoTaskOrigin>();
    // Two sets (Slice 85.2 R14). `live` is every live task of a live project — the set the
    // project's own header measures, so a percentage here is the header's. `tasks` keeps only
    // the rows this build can route to; every list and count on the screen reads it.
    const live = allTasks.filter((task) => task.archivedAt === undefined && byId.has(task.projectId));
    const tasks = live.filter((task) => {
      const origin = taskOrigin(task, projects, sections, pages);
      if (origin === undefined) return false;
      origins.set(task.id, origin);
      return true;
    });

    const row = (task: Task): DashboardTask => dashboardTaskFor(task, byId.get(task.projectId), nowMs, origins.get(task.id)!);

    const open = tasks.filter((task) => OPEN_STATUSES.has(task.status));

    const overdue = open.filter((task) => isOverdue(task, nowMs)).sort(byDueDate);
    const dueToday = open
      .filter((task) => task.dueAt !== undefined && Date.parse(task.dueAt) >= nowMs && isoDayOfInstant(task.dueAt) === today)
      .sort(byDueDate);
    // A task can be overdue *and* running, or running *and* due on Thursday. Every list on
    // this screen is disjoint from every other: a task appears exactly once, in the bucket
    // that asks for action soonest, so the digest's counts add up to what the eye sees.
    const todayIds = new Set([...overdue, ...dueToday].map(({ id }) => id));
    const inProgress = open.filter((task) => task.status === 'in_progress' && !todayIds.has(task.id)).sort(byDueDate);
    const claimed = new Set([...todayIds, ...inProgress.map(({ id }) => id)]);

    const throughMs = todayStart + upcomingDays * DAY_MS;
    const upcoming = open
      .filter((task) => {
        if (task.dueAt === undefined || claimed.has(task.id)) return false;
        const due = Date.parse(task.dueAt);
        return due >= todayStart + DAY_MS && due < throughMs + DAY_MS;
      })
      .sort(byDueDate);

    const throughDate = isoDayOf(throughMs);
    const deadlines = projects.flatMap((project) => {
      const { id, name, targetDate } = project;
      if (project.basePage || project.status === 'completed' || targetDate === undefined
        || targetDate <= today || targetDate > throughDate) return [];
      return [{ id, name, kind: project.kind === 'subproject' ? 'work_item' : 'project', targetDate }];
    }).sort((a, b) => a.targetDate.localeCompare(b.targetDate) || a.name.localeCompare(b.name) || a.id.localeCompare(b.id));

    // `recentDays` calendar days *including today*, so "the last 7 days" spans seven days
    // rather than seven-and-a-bit — the same width `upcomingDays` covers going forward.
    const sinceMs = todayStart - (recentDays - 1) * DAY_MS;
    const recent = tasks
      .filter((task) => task.status === 'done' && task.completedAt !== undefined && Date.parse(task.completedAt) >= sinceMs)
      .sort((a, b) => (b.completedAt ?? '').localeCompare(a.completedAt ?? ''));

    const activeProjects = projects
      .filter((project) => !project.basePage && project.status === 'active')
      .map((project) => this.summarize(project, tasks, live, todayStart, projects))
      .sort(
        (a, b) =>
          (a.targetDate ?? '9999-12-31').localeCompare(b.targetDate ?? '9999-12-31') || a.name.localeCompare(b.name),
      );

    // "Closest" means nearest in time, in either direction — a deadline three days gone is
    // closer than one three weeks out, and both are worth a sentence.
    const nearest = activeProjects.reduce<DashboardProject | undefined>(
      (best, project) =>
        project.daysToTarget === null
          ? best
          : best === undefined || Math.abs(project.daysToTarget) < Math.abs(best.daysToTarget ?? Infinity)
            ? project
            : best,
      undefined,
    );
    const digestContext: DailyDigestContext = {
      generatedAt: now.toISOString(),
      dueTodayCount: dueToday.length,
      overdueCount: overdue.length,
      inProgressCount: inProgress.length,
      upcomingCount: upcoming.length,
      upcomingDays,
      completedRecentlyCount: recent.length,
      recentDays,
      activeProjectCount: activeProjects.length,
      ...(nearest === undefined || nearest.targetDate === undefined || nearest.daysToTarget === null
        ? {}
        : {
            nearestDeadline: {
              projectName: nearest.name,
              // A summarised project with ancestors is a workstream (Slice 84 R4.2).
              noun: nearest.breadcrumb.length > 0 ? 'workstream' : 'project',
              targetDate: nearest.targetDate,
              daysAway: nearest.daysToTarget,
            },
          }),
    };

    return DashboardResultSchema.parse({
      generatedAt: now.toISOString(),
      today: { date: today, overdue: overdue.map(row), dueToday: dueToday.map(row), inProgress: inProgress.map(row) },
      upcoming: { days: upcomingDays, throughDate, tasks: upcoming.map(row), deadlines },
      activeProjects,
      recentProgress: { days: recentDays, sinceDate: isoDayOf(sinceMs), tasks: recent.map(row) },
      // The digest is the one part of this read allowed to fail alone (§24, §44): a provider
      // rejection becomes `null` and the lists still answer. Only the provider call is caught —
      // a repository failure above still rejects the whole read. The reason is the provider's
      // to log; it never crosses the contract.
      dailyDigest: (await this.agentDigest(actor, nowMs)) ?? (await ai.generateDailyDigest(digestContext).catch(() => null)),
      // The same read as everything else on this screen. `ActivityService.list` asserts
      // `workspace.read` too, which the actor has already passed above — a harmless repeat,
      // and the alternative (an unchecked internal variant) would be a hole waiting for a
      // later caller to find.
      recentAgentActivity: await this.dependencies.activity.list(actor, {
        actor: 'agent',
        limit: RECENT_AGENT_ACTIVITY_LIMIT,
      }),
      // `%` keeps the sign of its left operand, so a clock simulated before 1970 would
      // index backwards off the front of the array. The double modulo makes the rotation
      // continue in both directions instead.
      funFact: FUN_FACTS[(((todayStart / DAY_MS) % FUN_FACTS.length) + FUN_FACTS.length) % FUN_FACTS.length]!,
    });
  }

  /**
   * The counts read the routable `tasks`, like every other widget. The percentage is the
   * project's own, by its own §39 formula over `live` — the set `ProgressService` reads —
   * so Home and the project header can never disagree (Slice 85.2 R14; the formula
   * decision's "the selected value belongs to the project").
   */
  private summarize(project: Project, tasks: Task[], live: Task[], todayStart: number, projects: Project[]): DashboardProject {
    const mine = tasks.filter((task) => task.projectId === project.id);
    const completedTasks = mine.filter(({ status }) => status === 'done').length;
    const openTasks = mine.filter(({ status }) => OPEN_STATUSES.has(status)).length;
    const { formula, percentage } = progressOf(project, live.filter((task) => task.projectId === project.id));
    const breadcrumb: string[] = [];
    const seen = new Set([project.id]);
    let parentId = project.parentProjectId;
    while (parentId !== undefined && !seen.has(parentId)) {
      seen.add(parentId);
      const parent = projects.find(({ id }) => id === parentId);
      if (parent === undefined) break;
      breadcrumb.unshift(parent.name);
      parentId = parent.parentProjectId;
    }
    return {
      breadcrumb,
      id: project.id,
      name: project.name,
      ...(project.icon === undefined ? {} : { icon: project.icon }),
      status: project.status,
      ...(project.targetDate === undefined ? {} : { targetDate: project.targetDate }),
      openTasks,
      completedTasks,
      formula,
      percentage,
      daysToTarget:
        project.targetDate === undefined
          ? null
          : Math.round((Date.parse(`${project.targetDate}T00:00:00.000Z`) - todayStart) / DAY_MS),
    };
  }

  /** The workspace's agent-written digest while it is fresh, as `GeneratedContent`; else `null`. */
  private async agentDigest(actor: ActorContext, nowMs: number): Promise<DashboardResult['dailyDigest']> {
    const digest = await this.dependencies.digests.findForWorkspace(actor.workspaceId);
    if (digest === null) return null;
    // Fresh means written in the last 24 hours, and not after now: the prototype's clock can move back.
    const age = nowMs - Date.parse(digest.writtenAt);
    if (age < 0 || age >= AGENT_DIGEST_TTL_MS) return null;
    const writer = await this.dependencies.agents.find(digest.agentConnectionId);
    return {
      lines: digest.lines,
      source: 'agent',
      generatedAt: digest.writtenAt,
      ...(writer === null ? {} : { author: writer.name }),
    };
  }

}
