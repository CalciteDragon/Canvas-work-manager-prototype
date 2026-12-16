import { describe, expect, it } from 'vitest';
import {
  DashboardTaskSchema,
  DashboardProjectSchema,
  DashboardQuerySchema,
  DashboardResultSchema,
  DashboardWidgetSchema,
  DashboardWidgetTypeSchema,
  GeneratedContentSchema,
  WidgetSizeSchema,
} from './dashboard';

const widget = {
  id: 'widget-1',
  type: 'today',
  position: 0,
  size: 'medium',
  config: {},
  hidden: false,
};

describe('DashboardWidgetSchema', () => {
  it('accepts each of the four §25 sizes', () => {
    for (const size of WidgetSizeSchema.options) {
      expect(DashboardWidgetSchema.parse({ ...widget, size }).size).toBe(size);
    }
    expect(WidgetSizeSchema.options).toEqual(['small', 'medium', 'wide', 'full']);
  });

  it('keeps widget config opaque and honours hidden', () => {
    const parsed = DashboardWidgetSchema.parse({
      ...widget,
      type: 'upcoming',
      config: { rangeDays: 7 },
      hidden: true,
    });
    expect(parsed).toMatchObject({ config: { rangeDays: 7 }, hidden: true });
  });

  it('rejects a pixel-ish size — presets only (§25)', () => {
    expect(DashboardWidgetSchema.safeParse({ ...widget, size: 'large' }).success).toBe(false);
  });

  it('rejects a widget type outside §24', () => {
    expect(DashboardWidgetSchema.safeParse({ ...widget, type: 'weather' }).success).toBe(false);
    expect(DashboardWidgetTypeSchema.options).toEqual([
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
  });
});

describe('DashboardQuerySchema', () => {
  it('defaults both ranges to a week', () => {
    expect(DashboardQuerySchema.parse({})).toEqual({ upcomingDays: 7, recentDays: 7 });
  });

  it('rejects a range outside 1..90 days', () => {
    expect(DashboardQuerySchema.safeParse({ upcomingDays: 0 }).success).toBe(false);
    expect(DashboardQuerySchema.safeParse({ upcomingDays: 91 }).success).toBe(false);
    expect(DashboardQuerySchema.safeParse({ recentDays: 1.5 }).success).toBe(false);
  });
});

const dashboardTask = {
  id: 'task-1',
  projectId: 'project-1',
  projectName: 'Website launch',
  origin: { projectId: 'project-1', pageId: 'page-1', pageKind: 'home', sectionId: 'section-1', sectionName: 'Tasks', breadcrumb: [{ projectId: 'project-1', name: 'Website launch' }] },
  title: 'Run launch QA',
  status: 'in_progress',
  priority: 'high',
  dueAt: '2026-08-25T23:00:00.000Z',
  overdue: false,
};

const generated = {
  lines: ['You have 3 tasks scheduled today.'],
  source: 'prototype',
  generatedAt: '2026-08-24T16:00:00.000Z',
};

describe('DashboardResultSchema', () => {
  const result = {
    generatedAt: '2026-08-24T16:00:00.000Z',
    today: { date: '2026-08-24', overdue: [], dueToday: [dashboardTask], inProgress: [] },
    upcoming: { days: 7, throughDate: '2026-08-31', tasks: [] },
    activeProjects: [
      {
        id: 'project-1',
        name: 'Website launch',
        breadcrumb: [],
        icon: '🚀',
        status: 'active',
        targetDate: '2026-08-28',
        openTasks: 2,
        completedTasks: 1,
        formula: 'count',
        percentage: 33,
        daysToTarget: 4,
      },
    ],
    recentProgress: { days: 7, sinceDate: '2026-08-17', tasks: [] },
    dailyDigest: generated,
    funFact: 'Most people overestimate what they can finish in a day.',
    recentAgentActivity: [],
  };

  it('accepts a fully derived dashboard', () => {
    expect(DashboardResultSchema.parse(result).today.dueToday[0]?.projectName).toBe('Website launch');
  });

  it('allows a project with nothing to measure and a target date already passed', () => {
    const parsed = DashboardResultSchema.parse({
      ...result,
      activeProjects: [{ ...result.activeProjects[0], percentage: null, daysToTarget: -3 }],
    });
    expect(parsed.activeProjects[0]).toMatchObject({ percentage: null, daysToTarget: -3 });
  });

  it('accepts a null digest — the provider failed, and only that widget says so (§24, §44)', () => {
    expect(DashboardResultSchema.parse({ ...result, dailyDigest: null }).dailyDigest).toBeNull();
  });

  it('rejects generated content with no lines — a widget would render an empty tile', () => {
    expect(
      DashboardResultSchema.safeParse({ ...result, dailyDigest: { ...generated, lines: [] } }).success,
    ).toBe(false);
  });

  it('accepts an agent-written digest with its author (Slice 88)', () => {
    expect(GeneratedContentSchema.parse({ ...generated, source: 'agent', author: 'Claude' })).toMatchObject({ source: 'agent', author: 'Claude' });
  });

  it('rejects an unknown generated-content source', () => {
    expect(GeneratedContentSchema.safeParse({ ...generated, source: 'openai' }).success).toBe(false);
  });
});

it('requires a canonical task origin and project ancestors (slice 77, §24)', () => {
  const { origin: _origin, ...withoutOrigin } = dashboardTask;
  expect(DashboardTaskSchema.safeParse(withoutOrigin).success).toBe(false);
  const origin = { projectId: 'project-1', pageId: 'page-1', pageKind: 'home', sectionId: 'section-1', sectionName: 'Tasks', breadcrumb: [{ projectId: 'project-1', name: 'Website launch' }] };
  expect(DashboardTaskSchema.parse({ ...dashboardTask, origin })).toHaveProperty('origin', origin);
  const project = { id: 'project-1', name: 'Kitchen', status: 'active', openTasks: 0, completedTasks: 0, formula: 'count', percentage: null, daysToTarget: null };
  expect(DashboardProjectSchema.safeParse(project).success).toBe(false);
  expect(DashboardProjectSchema.parse({ ...project, breadcrumb: ['Renovation', 'Downstairs'] }).breadcrumb).toEqual(['Renovation', 'Downstairs']);
  expect(DashboardProjectSchema.parse({ ...project, breadcrumb: [] }).breadcrumb).toEqual([]);
});


it('carries the project’s own progress formula beside its percentage (Slice 85.2 R14, §39)', () => {
  const project = { id: 'project-1', name: 'Website launch', breadcrumb: [], status: 'active', openTasks: 1, completedTasks: 1, percentage: 20, daysToTarget: null };
  expect(DashboardProjectSchema.safeParse(project).success).toBe(false);
  for (const formula of ['count', 'weighted', 'manual'] as const) {
    expect(DashboardProjectSchema.parse({ ...project, formula }).formula).toBe(formula);
  }
  expect(DashboardProjectSchema.safeParse({ ...project, formula: 'average' }).success).toBe(false);
});
