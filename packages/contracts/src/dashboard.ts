import * as z from 'zod';
import { ActivityFeedEntrySchema } from './activity';
import { IsoDateSchema, IsoDateTimeSchema, PositionSchema } from './common';
import { ProjectIdSchema, TaskIdSchema } from './ids';
import { ProgressFormulaSchema, ProjectStatusSchema } from './project';
import { TaskPrioritySchema, TaskStatusSchema } from './task';
import { TodoTaskOriginSchema } from './project-todos';

/** §25's preset sizes. No pixel resizing until the prototype shows resizing is useful. */
export const WidgetSizeSchema = z.enum(['small', 'medium', 'wide', 'full']);
export type WidgetSize = z.infer<typeof WidgetSizeSchema>;

/** §24's initial widgets. Which survive daily use is a §83 question. */
export const DashboardWidgetTypeSchema = z.enum([
  'today',
  'upcoming',
  'active_projects',
  'calendar',
  'recent_progress',
  'daily_digest',
  'work_summary',
  'fun_fact',
  'recent_agent_activity',
]);
export type DashboardWidgetType = z.infer<typeof DashboardWidgetTypeSchema>;

/** §25's model exactly. Widgets belong to a persona — they live on `UserPreferences`. */
export const DashboardWidgetSchema = z.object({
  id: z.string().min(1),
  type: DashboardWidgetTypeSchema,
  position: PositionSchema,
  size: WidgetSizeSchema,
  config: z.unknown(),
  hidden: z.boolean(),
});
export type DashboardWidget = z.infer<typeof DashboardWidgetSchema>;

/**
 * The ranges §24 calls "configurable": Upcoming's horizon and Recent Progress's lookback.
 * Both are days, both are bounded — an unbounded range would make "upcoming" mean "every
 * task", which is the project list, not a dashboard.
 */
export const DashboardQuerySchema = z.object({
  upcomingDays: z.number().int().min(1).max(90).default(7),
  recentDays: z.number().int().min(1).max(90).default(7),
});
export type DashboardQuery = z.infer<typeof DashboardQuerySchema>;

/**
 * A task as a dashboard row. It carries its project's name because every widget shows
 * work from several projects at once, and a row that cannot say where it came from is
 * not an answer to "what should I do today?".
 */
export const DashboardTaskSchema = z.object({
  origin: TodoTaskOriginSchema,
  id: TaskIdSchema,
  projectId: ProjectIdSchema,
  projectName: z.string().min(1),
  projectIcon: z.string().optional(),
  title: z.string().min(1),
  status: TaskStatusSchema,
  priority: TaskPrioritySchema,
  dueAt: IsoDateTimeSchema.optional(),
  completedAt: IsoDateTimeSchema.optional(),
  /** Derived against the clock, not stored — a row is overdue relative to *now*. */
  overdue: z.boolean(),
});
export type DashboardTask = z.infer<typeof DashboardTaskSchema>;

export const DashboardProjectSchema = z.object({
  /** Ancestors only, root first; empty for a root project (§24). */
  breadcrumb: z.array(z.string().min(1)),
  id: ProjectIdSchema,
  name: z.string().min(1),
  icon: z.string().optional(),
  status: ProjectStatusSchema,
  targetDate: IsoDateSchema.optional(),
  openTasks: z.number().int().nonnegative(),
  completedTasks: z.number().int().nonnegative(),
  /** The project's own §39 formula, so a reader can say what `percentage` measures. */
  formula: ProgressFormulaSchema,
  /**
   * The project's own figure by its own formula — the same number its header shows
   * (Slice 85.2 R14). `null` when there is nothing to measure.
   */
  percentage: z.number().min(0).max(100).nullable(),
  /** Whole days from today to the target date; negative when the date has passed. */
  daysToTarget: z.number().int().nullable(),
});
export type DashboardProject = z.infer<typeof DashboardProjectSchema>;

/**
 * §42's `GeneratedContent`, given a shape. `lines` rather than one blob because §43's
 * example is a short stack of independent sentences, and a widget wants to lay them out
 * rather than parse them back apart.
 *
 * No `title`: the widget frame heads every tile from the registry's `displayName`, so a
 * title here would be a member nothing renders — the same claim-no-test-backs rule that
 * keeps unimplemented methods off the gateway interfaces.
 */
export const GeneratedContentSchema = z.object({
  lines: z.array(z.string().min(1)).min(1),
  /**
   * Who composed this. `prototype` and `real` are §44's providers; `agent` is a digest the
   * person's connected agent wrote (Slice 88). The UI says so rather than implying real AI.
   */
  source: z.enum(['prototype', 'real', 'agent']),
  /** For `agent`: the connection's current name. */
  author: z.string().min(1).optional(),
  generatedAt: IsoDateTimeSchema,
});
export type GeneratedContent = z.infer<typeof GeneratedContentSchema>;

/**
 * Everything the dashboard renders, from one derivation over one clock reading. Widgets
 * overlap — the digest counts what Today and Recent Progress list — so deriving them
 * separately would let them disagree on screen.
 *
 * The *layout* is not here: §25's widgets live on the persona (`UserPreferences`), so
 * this is content only.
 */
export const DashboardResultSchema = z.object({
  generatedAt: IsoDateTimeSchema,
  today: z.object({
    date: IsoDateSchema,
    overdue: z.array(DashboardTaskSchema),
    dueToday: z.array(DashboardTaskSchema),
    inProgress: z.array(DashboardTaskSchema),
  }),
  upcoming: z.object({
    days: z.number().int().min(1).max(90),
    throughDate: IsoDateSchema,
    tasks: z.array(DashboardTaskSchema),
    /** Optional so older dashboard hosts and saved fixtures can still open Home. */
    deadlines: z.array(z.object({
      id: ProjectIdSchema,
      name: z.string().min(1),
      kind: z.enum(['project', 'work_item']),
      targetDate: IsoDateSchema,
    })).optional(),
  }),
  activeProjects: z.array(DashboardProjectSchema),
  recentProgress: z.object({
    days: z.number().int().min(1).max(90),
    sinceDate: IsoDateSchema,
    tasks: z.array(DashboardTaskSchema),
  }),
  /**
   * §24's digest, or `null` when the AI provider failed (§44): only the digest's widget says
   * so, and the rest of the dashboard still answers. No reason travels with it — a real
   * provider's error could carry endpoint or key details, so it stays on the host's console.
   */
  dailyDigest: GeneratedContentSchema.nullable(),
  /** §24's "low-priority optional daily content" — a fixture, not AI (see the decision log). */
  funFact: z.string().min(1),
  /**
   * §24's Recent Agent Activity. Part of the one dashboard read for the same reason every
   * other widget is: the digest counts what the lists show, and a tile that fetched for
   * itself could contradict the one beside it over a different clock reading.
   */
  recentAgentActivity: z.array(ActivityFeedEntrySchema),
});
export type DashboardResult = z.infer<typeof DashboardResultSchema>;
