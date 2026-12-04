import { expect, test, type Page } from '@playwright/test';
import { api, seed, setClock } from './seed';

/**
 * Slice 84: product words for ids, enums, dates and casing. Each journey seeds first and sets the
 * clock to the seeds' now. J-numbers follow the plan (`docs/roadmap/active/84-vocabulary.md`,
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
    await expect(drawer(page).locator('[data-task-status]')).toHaveText(/^In progress/);
    const priority = drawer(page).locator('[data-task-priority]');
    expect(await priority.locator('option').allTextContents()).toEqual(['Low', 'Medium', 'High']);
    await expect(priority).toHaveValue(task.priority);
    await expect(drawer(page).locator('[data-task-owner] dt')).toHaveText('Project');
    await expect(drawer(page).locator('[data-task-owner] dd')).toHaveText('Client migration');
    const estimate = drawer(page).getByRole('spinbutton', { name: 'Estimate (points)' });
    await expect(estimate).toHaveAccessibleDescription(/Weighted progress counts these points/);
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
    await expect(drawer(page).locator('[data-task-status]')).toHaveText(/^To do\s*·\s*Overdue$/);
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
