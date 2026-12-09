import { expect, test, type Page } from '@playwright/test';
import { api, seed, setClock } from './seed';

/**
 * Slice 84: product words for ids, enums, dates and casing. Each journey seeds first and sets the
 * clock to the seeds' now. J-numbers follow the plan (`docs/roadmap/completed/84-vocabulary.md`,
 * Acceptance item 4); 1440 with a mouse unless named.
 */

const SEED_NOW = '2026-08-24T16:00:00.000Z';
const KITCHEN = '/projects/project-kitchen';
const TOUCH = { hasTouch: true, isMobile: true } as const;
const drawer = (page: Page) => page.locator('[data-task-drawer]');
const openDrawer = async (page: Page, title: string) => {
  await page.getByRole('button', { name: `${title}, open details`, exact: true }).click();
  await expect(drawer(page)).toBeVisible();
};
const NO_STORED_WORDS = /project-|_|\btodo\b/;

const start = async (name: string) => { await seed(name); await setClock(SEED_NOW); };

test.describe('J1: the drawer speaks product words', () => {
  const clientMigration = async () => {
    const tasks = await api.get<{ title: string; status: string; priority: string }[]>('/api/tasks?projectId=project-client-migration');
    const task = tasks.find(candidate => candidate.status === 'in_progress');
    expect(task, 'the seed has an in-progress task').toBeDefined();
    return task!;
  };

  const expectWords = async (page: Page, task: { title: string; priority: string }) => {
    await openDrawer(page, task.title);
    await expect(drawer(page).locator('[data-task-status]')).toHaveValue('in_progress');
    const priority = drawer(page).locator('[data-task-priority]');
    expect(await priority.locator('option').allTextContents()).toEqual(['Low', 'Medium', 'High']);
    await expect(priority).toHaveValue(task.priority);
    await expect(drawer(page).locator('[data-task-owner] dt')).toHaveText('Project');
    await expect(drawer(page).locator('[data-task-owner] dd')).toHaveText('Client migration');
    const estimate = drawer(page).getByRole('spinbutton', { name: 'Estimate (points)' });
    await expect(estimate).toHaveAccessibleDescription(/^How big this task is\. When progress is measured by estimate points/);
    expect(await drawer(page).textContent()).not.toMatch(NO_STORED_WORDS);
  };

  test('overdue-chaos at 1440', async ({ page }) => {
    await start('overdue-chaos');
    const task = await clientMigration();
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/projects/project-client-migration');
    await expectWords(page, task);
  });

  test.describe('375 touch', () => {
    test.use({ ...TOUCH, viewport: { width: 375, height: 812 } });
    test('overdue-chaos at 375', async ({ page }) => {
      await start('overdue-chaos');
      const task = await clientMigration();
      await page.goto('/projects/project-client-migration');
      await expectWords(page, task);
    });
  });

  test('Alex’s own project and a workstream', async ({ page, context }) => {
    await start('nested-projects');
    const list = await api.post<{ id: string }>('/api/projects/project-alex-private/sections', { type: 'task-list' }, 'user-alex');
    await api.post('/api/tasks', { projectId: 'project-alex-private', sectionId: list.id, title: 'Book the ferry', dueAt: '2026-08-20T23:59:59.999Z' }, 'user-alex');
    await context.addInitScript((key: string) => localStorage.setItem(key, 'user-alex'), 'cwm.prototype.persona');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto('/projects/project-alex-private');
    await openDrawer(page, 'Book the ferry');
    await expect(drawer(page).locator('[data-task-owner]')).toHaveText(/Project\s*Alex private plan/);
    // Slice 85.2 R19: Status is a select, with Overdue beside it.
    await expect(drawer(page).locator('[data-task-status]')).toHaveValue('todo');
    await expect(drawer(page).locator('[data-task-overdue]')).toHaveText('Overdue');
    expect(await drawer(page).textContent()).not.toMatch(NO_STORED_WORDS);
  });

  test('a Kitchen task is a workstream’s', async ({ page }) => {
    await start('nested-projects');
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto(KITCHEN);
    await openDrawer(page, 'Choose appliance finishes');
    await expect(drawer(page).locator('[data-task-owner] dt')).toHaveText('Workstream');
    await expect(drawer(page).locator('[data-task-owner] dd')).toHaveText('Kitchen');
  });
});

test.describe('J2: Timeline words', () => {
  test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 1440, height: 900 }); });

  test('statuses are words, never stored values', async ({ page }) => {
    await start('busy-week');
    await page.goto('/projects/project-launch');
    const rows = page.locator('app-timeline-section [data-timeline-row]');
    await expect(rows.first()).toBeVisible();
    await expect(rows.filter({ hasText: 'Run launch QA' }).locator('.timeline__status')).toHaveText('In progress');
    for (const text of await rows.allTextContents()) expect(text).not.toContain('_');
  });
});

test.describe('J2: a workstream’s Timeline calls it a workstream', () => {
  test('Kitchen and Cabinets are workstreams; Home renovation’s own row is a project', async ({ page }) => {
    await start('nested-projects');
    await page.setViewportSize({ width: 1440, height: 900 });
    const kind = (title: string) => page.locator('app-timeline-section [data-timeline-row]', { has: page.locator('.object-row__title', { hasText: new RegExp(`^${title}$`) }) }).locator('.timeline__kind');
    await page.goto(KITCHEN);
    await expect(kind('Kitchen')).toHaveText('Workstream');
    await expect(kind('Cabinets')).toHaveText('Workstream');
    await page.goto('/projects/project-renovation');
    await expect(kind('Home renovation')).toHaveText('Project');
  });
});

test.describe('J4: a workstream is called a workstream', () => {
  test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 1440, height: 900 }); });

  test('the digest and Active Projects', async ({ page }) => {
    await start('busy-week');
    await page.goto('/app');
    await expect(page.getByText(/Launch communications workstream has the closest deadline/)).toBeVisible();
    const row = page.locator('[data-widget-project]', { hasText: 'Launch communications' });
    await expect(row.locator('.object-row__context')).toHaveText('Workstream in Website launch');
  });

  test('the header’s More, the details dialog and its refusal', async ({ page }) => {
    await start('nested-projects');
    await page.goto(KITCHEN);
    await page.getByRole('button', { name: 'More workstream actions', exact: true }).click();
    await page.getByRole('menuitem', { name: 'Edit details…', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Workstream details' });
    await expect(dialog).toBeVisible();
    await dialog.getByLabel('Name', { exact: true }).fill('');
    await dialog.getByRole('button', { name: 'Save', exact: true }).click();
    await expect(dialog.getByRole('alert')).toHaveText('A workstream name is required.');
    await page.goto('/projects/project-renovation');
    await expect(page.getByRole('button', { name: 'More project actions', exact: true })).toBeVisible();
  });
});

test('J7: Progress says what each formula measures', async ({ page }) => {
  await start('nested-projects');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(KITCHEN);
  const progress = page.locator('app-progress-section');
  // Slice 85.2 R15: one line says the measure; Change discloses the choice and Percentage its field.
  await expect(progress.locator('[data-progress-measure]')).toHaveText('Measured by tasks done · Change');
  await progress.locator('[data-progress-change]').click();
  const group = progress.getByRole('group', { name: 'Progress formula' });
  await expect(group.getByRole('button', { name: 'Tasks done', exact: true })).toBeVisible();
  await group.getByRole('button', { name: 'Percentage', exact: true }).click();
  await expect(progress.getByRole('spinbutton', { name: 'Percentage', exact: true })).toBeVisible();
  await expect(progress.locator('[data-progress-percent-unit]')).toHaveText('%');
  await group.getByRole('button', { name: 'Estimate points', exact: true }).click();
  await expect(progress.locator('[data-progress-measure]')).toHaveText('Measured by estimate points · Change');
  await expect(progress.locator('.progress-section__summary span')).toHaveText(/estimate points complete$/);
});

test('J5: an activity line names the section it is about', async ({ page }) => {
  await start('nested-projects');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(KITCHEN);
  await page.getByRole('button', { name: 'Add a section', exact: true }).click();
  await page.locator('[data-create-section-type]').selectOption('task-list');
  await page.locator('[data-create-section-name]').fill('Lighting jobs');
  await page.locator('[data-create-section-submit]').click();
  await expect(page.locator('[data-section-create-dialog]')).toHaveCount(0);
  const feed = page.locator('app-recent-activity-section');
  const first = feed.locator('[data-activity-entry]').first();
  await expect(first.locator('[data-activity-line]')).toHaveText('Added the Lighting jobs section');
  await expect(first.locator('[data-activity-project]')).toHaveText('Kitchen');
  await page.getByRole('button', { name: /^Remove section Markdown/ }).first().click();
  await expect(first.locator('[data-activity-line]')).toHaveText('Removed the Markdown section');
  for (const line of await feed.locator('[data-activity-line]').allTextContents()) expect(line).not.toContain('“Kitchen”');
});

test('J6 (Archive): the intro and an item’s own cause say what happens', async ({ page }) => {
  await start('nested-projects');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/projects/project-renovation/pages/archive');
  const archive = page.locator('[data-archive-page]');
  await expect(archive).toContainText('anything archived on its own stays here');
  await expect(archive.locator('[data-archived-cause]', { hasText: 'Archived on its own' }).first()).toBeVisible();
  await expect(archive).not.toContainText('Archived directly');
  await expect(archive).not.toContainText('independently');
});

test('J8: the revoked card says it once, before and after a reload', async ({ page }) => {
  await start('agent-heavy');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto('/settings/agents');
  const cursor = page.locator('[data-agent-connection][data-connection-id="agent-cursor"]');
  await cursor.getByRole('button', { name: 'Revoke Cursor', exact: true }).click();
  await page.getByRole('dialog', { name: 'Revoke “Cursor”?' }).getByRole('button', { name: 'Revoke', exact: true }).click();
  await expect(cursor.locator('[data-agent-revoked]')).toBeVisible();
  const sentences = async () => ((await cursor.textContent()) ?? '').match(/Revoked\./g)?.length ?? 0;
  await expect(cursor).toContainText('Revoked. It can’t make calls, and none of its permissions apply.');
  expect(await sentences()).toBe(1);
  await page.reload();
  await expect(cursor).toContainText('Revoked. It can’t make calls, and none of its permissions apply.');
  expect(await sentences()).toBe(1);
});

test('J6 (row): removing a task says Remove, and its toast says Removed (Open question 2 (b))', async ({ page }) => {
  await start('nested-projects');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(KITCHEN);
  const title = 'Choose appliance finishes';
  const action = page.getByRole('button', { name: `Remove task ${title}`, exact: true });
  await expect(action).toHaveAttribute('title', `Remove task ${title}`);
  await action.click();
  await expect(page.getByRole('status').filter({ hasText: `Removed “${title}”.` })).toBeVisible();
  const activity = page.locator('app-recent-activity-section [data-activity-line]').first();
  await expect(activity).toHaveText(`Removed “${title}”`);
  await page.goto('/projects/project-renovation/pages/todos');
  const todo = page.locator('[data-todo-delete]').first();
  await expect(todo).toHaveAttribute('aria-label', /^Remove task /);
  await expect(page.getByRole('button', { name: /^Delete task / })).toHaveCount(0);
});

test.describe('J3: dates read one way (Open question 1 (a))', () => {
  test.beforeEach(async ({ page }) => { await page.setViewportSize({ width: 1440, height: 900 }); });
  const ISO_DATE = /\d{4}-\d{2}-\d{2}/;
  const ISO_TIME = /T\d{2}:\d{2}/;
  const expectNoIsoText = async (page: Page, route: string) => {
    await page.goto(route);
    const main = page.locator('main').first();
    await expect(main).toBeVisible();
    await page.waitForLoadState('networkidle');
    const text = (await main.textContent()) ?? '';
    expect(text, route).not.toMatch(ISO_DATE);
    expect(text, route).not.toMatch(ISO_TIME);
    for (const datetime of await main.locator('time').evaluateAll(times => times.map(time => time.getAttribute('datetime')))) {
      expect(datetime, route).toMatch(ISO_DATE);
    }
  };

  test('nested-projects: reflections, pages, canvases and the dashboard', async ({ page }) => {
    await start('nested-projects');
    await page.goto('/projects/project-renovation/pages/reflections');
    await expect(page.locator('article', { hasText: 'A clear decision' }).locator('time').first()).toHaveText('24 Aug 2026, 17:00');
    for (const route of ['/projects/project-renovation', '/projects/project-renovation/pages/todos', '/projects/project-renovation/pages/reflections',
      '/projects/project-renovation/pages/archive', KITCHEN, '/app']) await expectNoIsoText(page, route);
  });

  test('busy-week and overdue-chaos: dashboards and project pages', async ({ page }) => {
    await start('busy-week');
    for (const route of ['/app', '/projects/project-launch']) await expectNoIsoText(page, route);
    await start('overdue-chaos');
    for (const route of ['/app', '/projects/project-client-migration']) await expectNoIsoText(page, route);
  });

  test('a task row’s due text reads Due and a date in words', async ({ page }) => {
    await start('overdue-chaos');
    await page.goto('/projects/project-client-migration');
    const due = page.locator('[data-task-row]').filter({ hasText: /Due / }).first();
    await expect(due).toContainText(/Due \d{1,2} (Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec) 20\d\d/);
  });
});
