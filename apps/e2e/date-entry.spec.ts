import { expect, test, type Page, type Request } from '@playwright/test';
import type { OperationHistorySummary, Project, ProjectSection, SectionAddResult } from '@cwm/contracts';
import { api, seed, setClock, type Persona } from './seed';
import { redoFromHeader, undoFromHeader } from './history-controls';

/**
 * Slice 82.1, R1: a typed due date saves once. Since Slice 85.2 (R22) the field is a day-first text
 * field ("4 Sep 2026", "4/9/2026") with a calendar button that opens the native picker: typing sends
 * nothing, and leaving the field, Enter or a close commits once; Project details refuses a partial
 * date at Save. The locale stays en-US so the field is seen to read day first whatever the browser's.
 */
test.use({ locale: 'en-US', timezoneId: 'UTC' });

const SEED_NOW = '2026-08-24T16:00:00.000Z';
const CLIENT = 'project-client-migration';
const PERSONA_STORAGE_KEY = 'cwm.prototype.persona';

const row = (page: Page, title: string) => page.locator('[data-task-row]', { hasText: title });
const field = (page: Page) => page.locator('[data-task-due-date]');
/** Activity lines naming the task: a typed date adds exactly one (§57). */
const activityFor = async (title: string) =>
  (await api.get<{ summary: string }[]>('/api/activity?limit=200')).filter(event => event.summary.includes(`"${title}"`));
const history = (projectId: string, persona: Persona = 'user-demo') =>
  api.get<OperationHistorySummary>(`/api/projects/${projectId}/history`, persona);

/** Counts the task writes a journey sends. */
const taskWrites = (page: Page) => {
  const writes: Request[] = [];
  page.on('request', request => { if (request.method() === 'PATCH' && /\/api\/tasks\/[^/]+$/.test(new URL(request.url()).pathname)) writes.push(request); });
  return writes;
};

/** Selects the field's text and types over it, key by key. */
const typeOver = async (page: Page, text: string) => {
  await field(page).click();
  await page.keyboard.press('ControlOrMeta+A');
  if (text === '') await page.keyboard.press('Backspace');
  else await page.keyboard.type(text);
};

const openTask = async (page: Page, title: string) => {
  await row(page, title).locator('[data-task-title]').click();
  await expect(page.locator('[data-task-drawer]')).toBeVisible();
};

test.beforeEach(async () => {
  await seed('overdue-chaos');
  await setClock(SEED_NOW);
});

test('D1: a typed date is one write and one Undo step', async ({ page }) => {
  await page.goto(`/projects/${CLIENT}`);
  const before = (await history(CLIENT)).revision;
  const activityBefore = (await activityFor('Review rejected rows')).length;
  const writes = taskWrites(page);
  await openTask(page, 'Review rejected rows');
  await expect(field(page)).toHaveValue('20 Aug 2026');
  await typeOver(page, '4/9/2026');
  expect(writes).toHaveLength(0);
  // Slice 82.2: dirty, the field says so; leaving it (Tab, onto the calendar button) saves once.
  await expect(page.locator('[data-field-status="dueAt"]')).toHaveText('Not saved yet');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('button', { name: 'Choose due date', exact: true })).toBeFocused();
  await expect(row(page, 'Review rejected rows')).toContainText('Due 4 Sep 2026');
  await expect(field(page)).toHaveValue('4 Sep 2026');
  await expect(page.locator('[data-field-status="dueAt"]')).toHaveText('Saved');
  expect(writes).toHaveLength(1);
  expect((await history(CLIENT)).revision).toBe(before + 1);
  const activity = await activityFor('Review rejected rows');
  expect(activity).toHaveLength(activityBefore + 1);
  expect(activity[0]!.summary).toMatch(/^Updated "Review rejected rows"/);
  await undoFromHeader(page, /^Undo: /);
  await expect(row(page, 'Review rejected rows')).toContainText('Due 20 Aug 2026');
  await redoFromHeader(page, /^Redo: /);
  await expect(row(page, 'Review rejected rows')).toContainText('Due 4 Sep 2026');
  expect(writes).toHaveLength(1);
});

test('D1 by keyboard: Enter commits once', async ({ page }) => {
  await page.goto(`/projects/${CLIENT}`);
  const writes = taskWrites(page);
  await row(page, 'Review rejected rows').locator('[data-task-title]').focus();
  await page.keyboard.press('Enter');
  await expect(page.locator('[data-task-drawer]')).toBeVisible();
  await typeOver(page, '4 Sep 2026');
  await page.keyboard.press('Enter');
  await expect(row(page, 'Review rejected rows')).toContainText('Due 4 Sep 2026');
  await page.keyboard.press('Tab');
  await page.waitForLoadState('networkidle');
  expect(writes).toHaveLength(1);
});

test('D1 as Sam (C82-W4-014): one write, one Undo', async ({ page, context }) => {
  await seed('nested-projects');
  await setClock(SEED_NOW);
  const project = (await api.post<{ project: Project }>('/api/projects', { workspaceId: 'workspace-sam', kind: 'root', name: 'Sam plan' }, 'user-sam')).project;
  const list = (await api.post<SectionAddResult>(`/api/projects/${project.id}/sections`, { type: 'task-list' }, 'user-sam')).section as ProjectSection;
  await api.post('/api/tasks', { projectId: project.id, sectionId: list.id, title: 'Sam task', dueAt: '2026-08-20T23:59:59.999Z' }, 'user-sam');
  await context.addInitScript((key: string) => localStorage.setItem(key, 'user-sam'), PERSONA_STORAGE_KEY);
  await page.goto(`/projects/${project.id}`);
  const before = (await history(project.id, 'user-sam')).revision;
  const writes = taskWrites(page);
  await openTask(page, 'Sam task');
  await typeOver(page, '28 8 2026');
  await page.keyboard.press('Tab');
  await expect(row(page, 'Sam task')).toContainText('Due 28 Aug 2026');
  expect(writes).toHaveLength(1);
  await expect.poll(async () => (await history(project.id, 'user-sam')).revision).toBe(before + 1);
  await undoFromHeader(page, /^Undo: /);
  await expect(row(page, 'Sam task')).toContainText('Due 20 Aug 2026');
});

test('D2: an out-of-range or partial date is refused, and Escape restores it', async ({ page }) => {
  await page.goto(`/projects/${CLIENT}`);
  const writes = taskWrites(page);
  await openTask(page, 'Review rejected rows');
  const refusal = page.locator('[data-due-date-error]');

  // Out of range: a year the digits had only reached.
  await typeOver(page, '4/9/202');
  await page.keyboard.press('Tab');
  await expect(refusal).toHaveText('Enter a full date, such as 4 Sep 2026.');
  await expect(field(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(field(page)).toHaveAttribute('aria-describedby', (await refusal.getAttribute('id'))!);
  expect(writes).toHaveLength(0);
  await field(page).focus();
  await page.keyboard.press('Escape');
  await expect(field(page)).toHaveValue('20 Aug 2026');
  await expect(refusal).toHaveCount(0);
  await expect(page.locator('[data-task-drawer]')).toBeVisible();

  // Partial: no year.
  await typeOver(page, '4 Sep');
  await page.keyboard.press('Enter');
  await expect(refusal).toBeVisible();
  expect(writes).toHaveLength(0);
  await page.keyboard.press('Escape');
  await expect(field(page)).toHaveValue('20 Aug 2026');
  await expect(page.locator('[data-task-drawer]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-task-drawer]')).toHaveCount(0);
  await expect(row(page, 'Review rejected rows').locator('[data-task-title]')).toBeFocused();
  expect(writes).toHaveLength(0);
});

test('D3: the picker path saves at once', async ({ page }) => {
  await page.goto(`/projects/${CLIENT}`);
  const writes = taskWrites(page);
  await openTask(page, 'Review rejected rows');
  // The native picker's own UI is the browser's; its choice reaches the page as the hidden input's change.
  await page.locator('[data-task-drawer] app-date-field input[type="date"]').fill('2026-10-01', { force: true });
  await expect(row(page, 'Review rejected rows')).toContainText('Due 1 Oct 2026');
  await expect(field(page)).toHaveValue('1 Oct 2026');
  expect(writes).toHaveLength(1);
});

test('D4: leaving without Tab saves once', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/projects/${CLIENT}`);
  const writes = taskWrites(page);

  await openTask(page, 'Review rejected rows');
  await typeOver(page, '4/9/2026');
  await page.locator('[data-close-drawer]').click();
  await expect(row(page, 'Review rejected rows')).toContainText('Due 4 Sep 2026');
  expect(writes).toHaveLength(1);

  await openTask(page, 'Review rejected rows');
  await typeOver(page, '5/9/2026');
  await row(page, 'Notify stakeholders').locator('[data-task-title]').click();
  await expect(row(page, 'Review rejected rows')).toContainText('Due 5 Sep 2026');
  await expect(field(page)).toHaveValue('21 Aug 2026');
  await expect(page.locator('[data-due-date-error]')).toHaveCount(0);
  expect(writes).toHaveLength(2);
  expect(new URL(writes[1]!.url()).pathname).toBe('/api/tasks/task-chaos-review');

  await openTask(page, 'Review rejected rows');
  await typeOver(page, '6/9/2026');
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.locator('[data-task-drawer]')).toHaveCount(0);
  await expect(row(page, 'Review rejected rows')).toContainText('Due 6 Sep 2026');
  expect(writes).toHaveLength(3);
});

test('D5: emptying the field is one write and one Undo', async ({ page }) => {
  await page.goto(`/projects/${CLIENT}`);
  const writes = taskWrites(page);
  await openTask(page, 'Review rejected rows');
  await typeOver(page, '');
  await page.keyboard.press('Tab');
  await expect(row(page, 'Review rejected rows')).not.toContainText('Due ');
  expect(writes).toHaveLength(1);
  expect(writes[0]!.postDataJSON()).toMatchObject({ dueAt: null });
  await undoFromHeader(page, /^Undo: /);
  await expect(row(page, 'Review rejected rows')).toContainText('Due 20 Aug 2026');
});

test('D6: Project details refuses a partial date at Save', async ({ page }) => {
  await seed('nested-projects');
  await setClock(SEED_NOW);
  const writes: Request[] = [];
  page.on('request', request => { if (request.method() === 'PATCH' && new URL(request.url()).pathname === '/api/projects/project-kitchen') writes.push(request); });
  await page.goto('/projects/project-kitchen');
  const openDetails = async () => {
    await page.getByRole('button', { name: /^More (project|work item|page) actions$/ }).click();
    await page.locator('[data-project-edit-details]').click();
    await expect(page.locator('[data-project-details-dialog]')).toBeVisible();
  };
  const date = page.locator('[data-project-target-date-input]');
  const typeDate = async (text: string) => {
    await date.click();
    await page.keyboard.press('ControlOrMeta+A');
    await page.keyboard.type(text);
  };
  await openDetails();
  await expect(date).toHaveValue('4 Sep 2026');
  await typeDate('4 Sep 202');
  await page.locator('[data-project-details-save]').click();
  await expect(page.locator('[data-project-date-error]')).toContainText('Enter a full date, such as 4 Sep 2026.');
  await expect(date).toBeFocused();
  await expect(date).toHaveAttribute('aria-invalid', 'true');
  expect(writes).toHaveLength(0);
  await typeDate('4 Sep 2027');
  await page.locator('[data-project-details-save]').click();
  await expect(page.locator('[data-project-details-dialog]')).toHaveCount(0);
  expect(writes).toHaveLength(1);
  expect(writes[0]!.postDataJSON()).toMatchObject({ targetDate: '2027-09-04' });

  await openDetails();
  await typeDate('4 9 20');
  await page.locator('[data-project-target-date-clear]').click();
  await expect(date).toHaveValue('');
  await page.locator('[data-project-details-save]').click();
  await expect(page.locator('[data-project-details-dialog]')).toHaveCount(0);
  expect(writes).toHaveLength(2);
  expect(writes[1]!.postDataJSON()).toMatchObject({ targetDate: null });
});
