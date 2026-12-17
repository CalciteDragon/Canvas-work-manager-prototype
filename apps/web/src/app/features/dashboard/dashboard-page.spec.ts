import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivityFeedEntrySchema, DashboardResultSchema, type DashboardResult, type DashboardWidget, type Identity } from '@cwm/contracts';
import { describe, expect, it, vi } from 'vitest';
import { GatewayError } from '../../core/gateway/gateway-error';
import { FakeWorkManagerGateway, dashboardWithoutDigest, emptyDashboard, fakeIdentityProvider } from '../../core/gateway/testing/fake-gateway';
import { testIdentity } from '../../core/gateway/testing/shell-test-providers';
import { IDENTITY_PROVIDER } from '../../core/identity/identity-provider';
import { SHELL_COMMANDS, type ShellCommands } from '../../core/shell/shell-commands';
import { WORK_MANAGER_GATEWAY } from '../../core/gateway/work-manager-gateway';
import { DashboardPage } from './dashboard-page';
import { tileSpans } from './tile-spans';

const at = '2026-08-24T16:00:00.000Z';

const widget = (id: string, type: DashboardWidget['type'], overrides: Partial<DashboardWidget> = {}): DashboardWidget => ({
  id,
  type,
  position: 0,
  size: 'medium',
  config: {},
  hidden: false,
  ...overrides,
});

// Parsed, not cast: the branded ids are what stop a fixture the host could never produce
// from compiling, and this file is the one place a `DashboardResult` is written by hand.
const task = (id: string, title: string, overrides: Record<string, unknown> = {}) => ({
  id,
  projectId: 'project-1',
  projectName: 'Website launch',
  origin: { projectId: 'project-1', pageId: 'page-home', pageKind: 'home', sectionId: 'section-tasks', sectionName: 'Tasks', breadcrumb: [{ projectId: 'project-1', name: 'Website launch' }] },
  projectIcon: '🚀',
  title,
  status: 'todo',
  priority: 'high',
  overdue: false,
  ...overrides,
});

const populated = (): DashboardResult =>
  DashboardResultSchema.parse({
  ...emptyDashboard(),
  generatedAt: at,
  today: {
    date: '2026-08-24',
    overdue: [task('task-late', 'Run launch QA', { overdue: true, dueAt: '2026-08-21T17:00:00.000Z' })],
    dueToday: [task('task-today', 'Verify analytics', { dueAt: '2026-08-24T21:00:00.000Z' })],
    inProgress: [],
  },
  upcoming: { days: 7, throughDate: '2026-08-31', tasks: [task('task-soon', 'Replace air filter', { dueAt: '2026-08-27T02:00:00.000Z' })] },
  activeProjects: [
    { id: 'project-1', name: 'Website launch', breadcrumb: [], icon: '🚀', status: 'active', targetDate: '2026-08-28', openTasks: 2, completedTasks: 1, formula: 'count', percentage: 33, daysToTarget: 4 },
  ],
  recentProgress: { days: 7, sinceDate: '2026-08-17', tasks: [task('task-done', 'Approve homepage copy', { status: 'done', completedAt: '2026-08-21T18:30:00.000Z' })] },
  dailyDigest: { lines: ['You have 1 task scheduled today.', '1 task is overdue.'], source: 'prototype', generatedAt: at },
  funFact: 'Context switching costs more time than the switch itself takes.',
  });

const render = async (...args: Parameters<typeof renderPage>) => (await renderPage(...args)).element;

const renderPage = async (
  widgets: DashboardWidget[],
  options: { dashboard?: DashboardResult; failWith?: GatewayError; identity?: Identity | GatewayError; commands?: ShellCommands } = {},
) => {
  const identity = options.identity ?? (() => {
    const base = testIdentity();
    return { ...base, user: { ...base.user, preferences: { ...base.user.preferences, dashboardWidgets: widgets } } };
  })();

  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      {
        provide: WORK_MANAGER_GATEWAY,
        useValue: new FakeWorkManagerGateway({
          dashboard: options.dashboard ?? populated(),
          ...(options.failWith === undefined ? {} : { failWith: options.failWith }),
        }),
      },
      { provide: IDENTITY_PROVIDER, useValue: fakeIdentityProvider(identity) },
      ...(options.commands === undefined ? [] : [{ provide: SHELL_COMMANDS, useValue: options.commands }]),
    ],
  });

  const fixture = TestBed.createComponent(DashboardPage);
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, element: fixture.nativeElement as HTMLElement, gateway: TestBed.inject(WORK_MANAGER_GATEWAY) as FakeWorkManagerGateway };
};

const deferred = <T>() => { let resolve!: (value: T) => void; const promise = new Promise<T>((yes) => { resolve = yes; }); return { promise, resolve }; };

const everyWidget = (): DashboardWidget[] =>
  (['today', 'upcoming', 'active_projects', 'recent_progress', 'daily_digest', 'fun_fact', 'recent_agent_activity'] as const)
    .map((type, position) => widget(`w-${type}`, type, { position }));

describe('DashboardPage (§24, §25)', () => {
  // Slice 81 (L5-011): the shell's workspace is the page's one `main`; the dashboard is a section in it.
  it('draws no main of its own, only a section named by its heading', async () => {
    const element = await render([widget('w-today', 'today')]);

    expect(element.querySelector('main')).toBeNull();
    const region = element.querySelector('section.dashboard');
    expect(region?.getAttribute('aria-labelledby')).toBe(element.querySelector('h1')?.id);
  });

  // Slice 81.1 R2.1 (Open question 2 (a); L1-004, W2-015): the workspace's padding is Home's one gutter, so at
  // 375 the tiles take the workspace's content width rather than 263 px inside a second inset.
  it('sets no padding of its own', async () => {
    const element = await render([widget('w-today', 'today')]);
    const region = element.querySelector('section.dashboard') as HTMLElement;

    expect(getComputedStyle(region).getPropertyValue('padding')).toBe('');
  });

  it('renders one tile per visible widget, carrying its preset size', async () => {
    const element = await render([
      widget('w-today', 'today', { position: 0, size: 'wide' }),
      widget('w-fact', 'fun_fact', { position: 1, size: 'small' }),
    ]);

    const tiles = [...element.querySelectorAll('[data-dashboard-tile]')];
    expect(tiles.map((tile) => tile.getAttribute('data-widget-type'))).toEqual(['today', 'fun_fact']);
    expect(tiles.map((tile) => tile.getAttribute('data-widget-size'))).toEqual(['wide', 'small']);
    expect([...element.querySelectorAll('[data-widget-title]')].map((node) => node.textContent)).toEqual(['Today', 'Fun Fact']);
  });

  // Slice 85.1 R5 (C85-L1-001): each tile's span comes from tileSpans, so a row's last tile fills it.
  it('gives each tile the span tileSpans packs for it', async () => {
    const sizes = ['wide', 'medium', 'medium', 'wide', 'small'] as const;
    const element = await render(sizes.map((size, position) => widget(`w-${position}`, everyWidget()[position]!.type, { position, size })));

    const tiles = [...element.querySelectorAll<HTMLElement>('[data-dashboard-tile]')];
    expect(tiles.map((tile) => tile.style.getPropertyValue('--tile-span'))).toEqual(tileSpans(sizes).map(String));
    expect(tileSpans(sizes)).toEqual([12, 6, 6, 8, 4]);
  });

  it('shows real work in the Today, Upcoming, Active Projects and Recent Progress widgets', async () => {
    const element = await render([
      widget('w-today', 'today', { position: 0 }),
      widget('w-upcoming', 'upcoming', { position: 1 }),
      widget('w-projects', 'active_projects', { position: 2 }),
      widget('w-recent', 'recent_progress', { position: 3 }),
    ]);
    const text = element.textContent ?? '';

    expect(text).toContain('Run launch QA');
    expect(text).toContain('Verify analytics');
    expect(text).toContain('Replace air filter');
    expect(text).toContain('Approve homepage copy');
    expect(element.querySelector('[data-widget-project]')?.textContent).toContain('Website launch');
    // Slice 84 R3.2: the header's date, Upcoming's "through" and Recent Progress's "Since" in words.
    expect(element.querySelector('[data-dashboard-date] time')?.textContent?.trim()).toBe('24 Aug 2026');
    expect(text).toContain('through 31 Aug 2026');
    expect(text).toContain('Since 17 Aug 2026');
    expect(text).not.toMatch(/\d{4}-\d{2}-\d{2}/);
    expect(element.querySelector('[data-widget-project] a')?.getAttribute('href')).toBe('/projects/project-1');
    // Slice 82.3 R5.2 (C82-CL-09): Home's rows have no control, so they have no control column.
    const rows = [...element.querySelectorAll('.widget-row.object-row')];
    expect(rows.length).toBeGreaterThan(0);
    expect(rows.every((row) => row.classList.contains('object-row--no-control'))).toBe(true);
  });

  // Tyler, 2026-12-04 (note-2026-12-04-005; C82-L1-001): a tile is narrow, so a widget row puts its
  // title on a line of its own above the meta, at every width, instead of squeezing it beside it.
  const place = (node: HTMLElement) => {
    const style = getComputedStyle(node);
    return [style.getPropertyValue('grid-row'), style.getPropertyValue('grid-column')];
  };
  it('stacks every widget row: the title on its own line, the meta below it, the project below that', async () => {
    const element = await render(everyWidget());
    const rows = [...element.querySelectorAll<HTMLElement>('.widget-row.object-row')];

    expect(rows.length).toBeGreaterThan(4);
    for (const row of rows) {
      expect(getComputedStyle(row).gridTemplateColumns).toBe('minmax(0, 1fr)');
      const title = row.querySelector<HTMLElement>('.object-row__title')!;
      const meta = row.querySelector<HTMLElement>('.object-row__meta')!;
      expect(place(title)).toEqual(['1', '1']);
      expect(place(meta)).toEqual(['2', '1']);
      const context = row.querySelector<HTMLElement>('.object-row__context');
      if (context) expect(place(context)).toEqual(['3', '1']);
    }
  });

  it('marks an overdue row so the day reads at a glance', async () => {
    const element = await render([widget('w-today', 'today')]);

    expect(element.querySelector('[data-widget-task]')?.classList.contains('widget-row--overdue')).toBe(true);
  });

  it('dates an overdue row and gives a still-due one only its time', async () => {
    // Found in the browser: "23:00" on a task that went overdue five days ago reads as
    // tonight, which is the opposite of what the row is trying to say.
    const element = await render([widget('w-today', 'today')]);
    const rows = [...element.querySelectorAll('[data-widget-task]')];

    expect(rows[0]?.textContent).toContain('21 Aug 2026');
    expect(rows[1]?.textContent).toContain('21:00');
  });

  it('renders the digest as separate lines and names the provider that composed it (§43)', async () => {
    const element = await render([widget('w-digest', 'daily_digest')]);

    expect([...element.querySelectorAll('[data-widget-digest-line]')].map((node) => node.textContent?.trim())).toEqual([
      'You have 1 task scheduled today.',
      '1 task is overdue.',
    ]);
    expect(element.querySelector('[data-widget-digest-source]')?.textContent).toContain('prototype AI provider');
  });

  it('gives each of the four list widgets an empty state rather than a blank tile', async () => {
    const element = await render(
      [
        widget('w-today', 'today', { position: 0 }),
        widget('w-upcoming', 'upcoming', { position: 1 }),
        widget('w-projects', 'active_projects', { position: 2 }),
        widget('w-recent', 'recent_progress', { position: 3 }),
      ],
      { dashboard: emptyDashboard() },
    );

    // Daily Digest and Fun Fact are deliberately absent from this list: both always have
    // content to show, so neither has — or needs — an empty branch.
    expect(element.querySelectorAll('[data-widget-empty]')).toHaveLength(4);
  });

  it('says so plainly for a widget type this slice does not build', async () => {
    const element = await render([widget('w-calendar', 'calendar')]);

    expect(element.querySelector('[data-widget-unavailable]')?.textContent).toContain('calendar widget is not built yet');
  });

  it('tells a persona with no visible widgets what it is looking at', async () => {
    const element = await render([widget('w-today', 'today', { hidden: true })]);

    expect(element.querySelector('[data-dashboard-empty]')).not.toBeNull();
    expect(element.querySelectorAll('[data-dashboard-tile]')).toHaveLength(0);
  });

  // Slice 78 (L4-002): one message, in product words, as the page's one alert; the host's
  // reason waits under Details.
  it('shows the failure instead of an empty dashboard when the host is unreachable', async () => {
    const element = await render([widget('w-today', 'today')], {
      failWith: new GatewayError('unreachable', 0, 'the prototype host is not running'),
    });

    const failure = element.querySelector('[data-dashboard-error]')!;
    expect(failure.querySelector('[data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t reach your workspace, so Home didn’t load.');
    expect(failure.querySelector('[data-failure-sentence]')?.getAttribute('role')).toBe('alert');
    expect(failure.querySelector('details')?.textContent).toContain('not running');
    expect(element.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(element.querySelectorAll('[data-dashboard-tile]')).toHaveLength(0);
    expect(element.querySelector('[data-dashboard-empty]')).toBeNull();
  });

  it('reads again on Try again, and shows the dashboard when the read answers', async () => {
    const { fixture, element, gateway } = await renderPage([widget('w-today', 'today')], {
      failWith: new GatewayError('internal_error', 500, 'boom'),
    });
    expect(element.querySelector('[data-dashboard-error] [data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t load Home.');

    gateway.options.failWith = undefined;
    element.querySelector<HTMLElement>('[data-dashboard-error] [data-recovery="try-again"]')!.click();
    await fixture.whenStable();

    expect(element.querySelector('[data-dashboard-error]')).toBeNull();
    expect(element.querySelectorAll('[data-dashboard-tile]')).toHaveLength(1);
  });

  // Slice 82.2 R5.3 (C82-L4-002): Home's recovery reaches the sidebar with a quiet re-read.
  it('asks the shell to refresh projects when Try again succeeds, and not when it fails', async () => {
    const refreshProjects = vi.fn(async () => undefined);
    const commands = { workspaceEmpty: signal(false), requestCreate: vi.fn(), refreshProjects } as unknown as ShellCommands;
    const { fixture, element, gateway } = await renderPage([widget('w-today', 'today')], {
      failWith: new GatewayError('internal_error', 500, 'boom'),
      commands,
    });
    expect(refreshProjects).not.toHaveBeenCalled();

    element.querySelector<HTMLElement>('[data-dashboard-error] [data-recovery="try-again"]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('[data-dashboard-error]')).not.toBeNull();
    expect(refreshProjects).not.toHaveBeenCalled();

    gateway.options.failWith = undefined;
    element.querySelector<HTMLElement>('[data-dashboard-error] [data-recovery="try-again"]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('[data-dashboard-error]')).toBeNull();
    expect(refreshProjects).toHaveBeenCalledTimes(1);
  });

  // Slice 78, Open question 11 (user decision, 2026-11-01): focus does not fall to the top of the page.
  it('moves focus from a pressed Try again to the Home heading when Home recovers', async () => {
    const { fixture, element, gateway } = await renderPage([widget('w-today', 'today')], {
      failWith: new GatewayError('internal_error', 500, 'boom'),
    });
    document.body.append(element);
    gateway.options.failWith = undefined;
    const retry = element.querySelector<HTMLElement>('[data-dashboard-error] [data-recovery="try-again"]')!;
    retry.focus();
    retry.click();
    await fixture.whenStable();

    expect(element.querySelector('[data-dashboard-error]')).toBeNull();
    expect(document.activeElement).toBe(element.querySelector('h1'));
    element.remove();
  });
});

// Slice 78 (L4-022): the provider failing costs the digest, not Home.
describe('DashboardPage — a failed digest (§24, §43)', () => {
  it('renders the other six widgets and the digest’s failure, with Try again and no Details', async () => {
    const element = await render(everyWidget(), { dashboard: dashboardWithoutDigest() });

    expect(element.querySelectorAll('[data-dashboard-tile]')).toHaveLength(7);
    const digest = element.querySelector('[data-widget-type="daily_digest"]')!;
    expect(digest.querySelector('[data-widget-failure] [data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t write today’s digest.');
    expect(digest.querySelector('[data-widget-failure] [data-recovery="try-again"]')).not.toBeNull();
    expect(digest.querySelector('details')).toBeNull();
    expect(digest.querySelector('app-daily-digest-widget')).toBeNull();
    expect(element.querySelectorAll('[data-widget-failure]')).toHaveLength(1);
    expect(element.querySelector('[data-dashboard-error]')).toBeNull();
    expect(element.querySelector('[role="alert"]')).toBeNull();
  });

  it('re-reads quietly on the digest’s Try again, busy while it runs, keeping the other widgets', async () => {
    const { fixture, element, gateway } = await renderPage(everyWidget(), { dashboard: dashboardWithoutDigest() });
    const answer = deferred<DashboardResult>();
    vi.spyOn(gateway.dashboard, 'get').mockReturnValueOnce(answer.promise);

    element.querySelector<HTMLElement>('[data-widget-failure] [data-recovery="try-again"]')!.click();
    await fixture.whenStable();

    const failure = element.querySelector('[data-widget-failure]')!;
    expect(failure.getAttribute('aria-busy')).toBe('true');
    expect(failure.querySelector('[data-recovery="try-again"]')?.getAttribute('aria-disabled')).toBe('true');
    expect(element.querySelectorAll('[data-dashboard-tile]')).toHaveLength(7);
    expect(element.querySelector('[data-dashboard-loading]')).toBeNull();

    answer.resolve(populated());
    // The quiet re-read is not a pending task, so let its promise chain settle first.
    await new Promise((settled) => setTimeout(settled));
    await fixture.whenStable();

    expect(element.querySelector('[data-widget-failure]')).toBeNull();
    expect(element.querySelectorAll('[data-widget-digest-line]')).toHaveLength(2);
    expect(element.querySelectorAll('[data-dashboard-tile]')).toHaveLength(7);
  });

  it('moves focus from the digest’s pressed Try again to the digest’s heading when it recovers (Q11)', async () => {
    const { fixture, element, gateway } = await renderPage(everyWidget(), { dashboard: dashboardWithoutDigest() });
    vi.spyOn(gateway.dashboard, 'get').mockResolvedValueOnce(populated());
    document.body.append(element);
    const retry = element.querySelector<HTMLElement>('[data-widget-failure] [data-recovery="try-again"]')!;
    retry.focus();
    retry.click();
    await new Promise((settled) => setTimeout(settled));
    await fixture.whenStable();

    expect(element.querySelector('[data-widget-failure]')).toBeNull();
    expect(document.activeElement).toBe(element.querySelector('[data-widget-type="daily_digest"] [data-widget-title]'));
    element.remove();
  });

  it('ends visibly when the digest’s retry fails again', async () => {
    const { fixture, element, gateway } = await renderPage(everyWidget(), { dashboard: dashboardWithoutDigest() });

    element.querySelector<HTMLElement>('[data-widget-failure] [data-recovery="try-again"]')!.click();
    await fixture.whenStable();

    expect(gateway.calls.filter(({ method }) => method === 'dashboard.get')).toHaveLength(2);
    const failure = element.querySelector('[data-widget-failure]')!;
    expect(failure.getAttribute('aria-busy')).toBeNull();
    expect(failure.querySelector('[data-recovery="try-again"]')?.getAttribute('aria-disabled')).toBeNull();
  });
});

describe('DashboardPage — Recent Agent Activity (§24, §57)', () => {
  const agentEntry = ActivityFeedEntrySchema.parse({
    id: 'activity-1',
    workspaceId: 'workspace-demo',
    actor: 'agent',
    actorAgentConnectionId: 'agent-claude',
    action: 'task.completed',
    entityType: 'task',
    entityId: 'task-1',
    projectId: 'project-1',
    context: {
      targetKind: 'task',
      targetId: 'task-1',
      targetLabel: 'Configure deployment',
      projectId: 'project-1',
      rootProjectId: 'project-1',
    },
    summary: 'Completed "Configure deployment"',
    createdAt: '2026-08-24T15:32:00.000Z',
    actorName: 'Claude',
    entityTitle: 'Configure deployment',
    projectName: 'Website launch',
  });

  it('renders what the agents did, attributed to the connection by name', async () => {
    const element = await render([widget('w-agents', 'recent_agent_activity', { position: 0, size: 'wide' })], {
      dashboard: DashboardResultSchema.parse({ ...populated(), recentAgentActivity: [agentEntry] }),
    });

    expect(element.querySelector('[data-widget-title]')?.textContent).toBe('Recent Agent Activity');
    expect(element.querySelector('[data-activity-actor]')?.textContent?.trim()).toBe('Claude');
    expect(element.querySelector('[data-activity-entry]')?.getAttribute('data-actor')).toBe('agent');
  });

  it('has an empty state, because a workspace no agent has touched is the ordinary case', async () => {
    const element = await render([widget('w-agents', 'recent_agent_activity', { position: 0 })], {
      dashboard: DashboardResultSchema.parse({ ...populated(), recentAgentActivity: [] }),
    });

    expect(element.querySelector('[data-activity-empty]')?.textContent?.trim()).toBe(
      'No agent has done anything yet.',
    );
  });
});


it('opens dashboard tasks at their canonical owner section, naming the task, and hides decorative emoji (§24, Slice 82.1)', async () => {
 const element=await render([widget('today','today'),widget('upcoming','upcoming'),widget('recent','recent_progress')]);
 const rows=element.querySelectorAll('[data-widget-task]'); expect(rows.length).toBe(4);
 // Today, Upcoming and Recent Progress each render at least one of these rows.
 expect(new Set([...rows].map(row=>row.closest('app-today-widget, app-upcoming-widget, app-recent-progress-widget')?.tagName)).size).toBe(3);
 const ids: Record<string, string> = { 'Run launch QA': 'task-late', 'Verify analytics': 'task-today', 'Replace air filter': 'task-soon', 'Approve homepage copy': 'task-done' };
 for(const row of rows) {
  const link=row.querySelector('a.object-row__title')!;
  // Each row names its own task, not merely some task.
  expect(link.getAttribute('href')).toBe(`/projects/project-1/pages/home?task=${ids[link.textContent!.trim()]}#section-section-tasks`);
  expect(row.querySelector('[data-project-icon]')?.getAttribute('aria-hidden')).toBe('true');
 }
 expect(rows[0]?.classList.contains('object-row--overdue')).toBe(true);
});

it('gives only an overdue row the coloured edge; high priority is its word (85.1 R7, C85-L1-005)', async () => {
 const element=await render([widget('today','today')]);
 const rows=[...element.querySelectorAll('[data-widget-task]')];
 const late=rows.find(row=>row.textContent!.includes('Run launch QA'))!;
 const today=rows.find(row=>row.textContent!.includes('Verify analytics'))!;
 expect(late.classList.contains('object-row--overdue')).toBe(true);
 expect(late.querySelector('.object-row__overdue')?.textContent?.trim()).toBe('Overdue');
 // Both fixtures are high priority: the word stays, the edge does not.
 for (const row of [late, today]) {
  expect(row.classList.contains('object-row--high-priority')).toBe(false);
  expect(row.textContent).toContain('High priority');
 }
 expect(today.classList.contains('object-row--overdue')).toBe(false);
 expect(today.querySelector('.object-row__overdue')).toBeNull();
});

// Slice 79 (W1-001, W4-001, L4-020): an empty workspace's Home says what the product is for and
// offers New project, above the widgets, which stay below with their own empty sentences (Q3 (a)).
describe('DashboardPage — first run', () => {
  const commands = (empty: boolean) => ({ workspaceEmpty: signal(empty), requestCreate: vi.fn(), refreshProjects: vi.fn(async () => undefined), projectNamed: () => null });
  const settle = async (fixture: Awaited<ReturnType<typeof renderPage>>['fixture']) => {
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
  };

  // Slice 85.1 R6 (Open question 6 (a), C85-L1-004): the block alone, as the page's lead; no widget
  // renders until the first project. This replaces Slice 79's "above the widgets" with intent.
  it('shows the block alone in an empty workspace, its heading the first after the h1', async () => {
    const shell = commands(true);
    const { fixture, element } = await renderPage(everyWidget(), { dashboard: emptyDashboard(), commands: shell });
    await settle(fixture);

    const block = element.querySelector<HTMLElement>('[data-first-run]')!;
    expect(block.querySelector('[data-first-run-sentence]')?.textContent?.trim()).not.toBe('');
    expect(element.querySelectorAll('[data-dashboard-tile]')).toHaveLength(0);
    expect(element.querySelector('.dashboard__grid')).toBeNull();
    const headings = [...element.querySelectorAll('h1, h2, h3')];
    expect(headings[0]?.tagName).toBe('H1');
    expect(headings[1]?.textContent?.trim()).toBe('Start your first project');
    expect(block.contains(headings[1]!)).toBe(true);
    const agents = block.querySelector<HTMLAnchorElement>('a[data-first-run-agents]')!;
    expect(agents.textContent?.trim()).toBe('or connect an agent');
    expect(agents.getAttribute('href')).toBe('/settings/agents');
    // The sidebar's control keeps its own hook (web.spec.ts:30).
    expect(element.querySelector('[data-new-project]')).toBeNull();
  });

  it('asks the shell for its one creation form on New project', async () => {
    const shell = commands(true);
    const { fixture, element } = await renderPage(everyWidget(), { dashboard: emptyDashboard(), commands: shell });
    await settle(fixture);

    const create = element.querySelector<HTMLButtonElement>('button[data-first-run-create]')!;
    expect(create.textContent?.trim()).toBe('New project');
    create.click();

    expect(shell.requestCreate).toHaveBeenCalledTimes(1);
  });

  // Loading, a failed read and an archived-only workspace all reach Home as `workspaceEmpty`
  // false (shell-store.spec.ts proves each); none of them is a first run.
  it('is absent while the workspace is not known to be empty', async () => {
    const { fixture, element } = await renderPage(everyWidget(), { dashboard: emptyDashboard(), commands: commands(false) });
    await settle(fixture);

    expect(element.querySelector('[data-first-run]')).toBeNull();
  });

  it('goes when the first project arrives', async () => {
    const shell = commands(true);
    const { fixture, element } = await renderPage(everyWidget(), { dashboard: emptyDashboard(), commands: shell });
    await settle(fixture);
    expect(element.querySelector('[data-first-run]')).not.toBeNull();

    shell.workspaceEmpty.set(false);
    await settle(fixture);

    expect(element.querySelector('[data-first-run]')).toBeNull();
    expect(element.querySelectorAll('[data-dashboard-tile]')).toHaveLength(7);
  });

  it('is absent outside the shell', async () => {
    const { fixture, element } = await renderPage(everyWidget(), { dashboard: emptyDashboard() });
    await settle(fixture);

    expect(element.querySelector('[data-first-run]')).toBeNull();
  });
});

it('mixes task, project and work item deadlines in chronological order', async () => {
  const base = populated();
  const dashboard = DashboardResultSchema.parse({
    ...base,
    upcoming: {
      ...base.upcoming,
      deadlines: [
        { id: 'project-child', name: 'Finish booking', kind: 'work_item', targetDate: '2026-08-28' },
        { id: 'project-parent', name: 'Trip planning', kind: 'project', targetDate: '2026-08-26' },
      ],
    },
  });
  const element = await render([widget('upcoming', 'upcoming')], { dashboard });
  const rows = [...element.querySelectorAll('app-upcoming-widget .object-row__title')];
  expect(rows.map((row) => row.textContent?.trim())).toEqual(['Trip planning', 'Replace air filter', 'Finish booking']);
  expect(rows[0]?.getAttribute('href')).toBe('/projects/project-parent');
  expect(rows[2]?.getAttribute('href')).toBe('/projects/project-child');
  expect(rows[2]?.closest('li')?.textContent).toContain('Work item');
});
