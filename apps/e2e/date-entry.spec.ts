import { expect, test, type Page, type Request } from '@playwright/test';
import type { OperationHistorySummary, Project, ProjectSection, SectionAddResult } from '@cwm/contracts';
import { api, seed, setClock, type Persona } from './seed';
import { redoFromHeader, undoFromHeader } from './history-controls';

/**
 * Slice 82.1, R1: a typed due date saves once. Chromium fires `change` per settled part while a date
 * is typed (through years such as 0202), so the drawer waits for a commit point; Project details
 * refuses a half-typed date at Save. `keyboard.type` reaches the date parts; `fill()` is the picker's
 * path (no key), which still saves at once.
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

/** Asserts en-US's month/day/year order, then clicks near the field's start edge: the month part. */
const monthPart = async (page: Page) => {
  const order = await page.evaluate(() => new Intl.DateTimeFormat(navigator.language).formatToParts(new Date(Date.UTC(2026, 8, 4)))
    .filter(part => part.type !== 'literal').map(part => part.type).join(','));
  expect(order).toBe('month,day,year');
  const box = (await field(page).boundingBox())!;
  await field(page).click({ position: { x: 12, y: box.height / 2 } });
};

/** Chromium's date field holds two Tab stops (its parts, then the calendar button), so Tab out is two. */
const tabOut = async (page: Page) => {
  await page.keyboard.press('Tab');
  if (await field(page).evaluate(element => element === document.activeElement)) await page.keyboard.press('Tab');
  await expect(field(page)).not.toBeFocused();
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
  await monthPart(page);
  await page.keyboard.type('09042026');
  expect(writes).toHaveLength(0);
  // Slice 82.2 (J19): dirty, the field says so; the first Tab (onto the calendar button) saves
  // nothing and says how to save, once; the next Tab leaves and saves.
  await expect(page.locator('[data-field-status="dueAt"]')).toHaveText('Not saved yet');
  await page.keyboard.press('Tab');
  await expect(field(page)).toBeFocused();
  await expect(page.locator('[data-field-status="dueAt"]')).toHaveText('Not saved yet');
  await expect(page.locator('[data-task-save-announcement]')).toHaveText('Due date not saved yet. Leave the field or press Enter to save.');
  expect(writes).toHaveLength(0);
  // Moving back between the full date's parts and its button sends nothing either.
  await page.keyboard.press('Shift+Tab');
  await expect(field(page)).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(field(page)).toBeFocused();
  expect(writes).toHaveLength(0);
  await page.keyboard.press('Tab');
  await expect(field(page)).not.toBeFocused();
  await expect(row(page, 'Review rejected rows')).toContainText('Due 4 Sep 2026');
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
  await monthPart(page);
  await page.keyboard.type('09042026');
  await page.keyboard.press('Enter');
  await expect(row(page, 'Review rejected rows')).toContainText('Due 4 Sep 2026');
  await tabOut(page);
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
  await monthPart(page);
  await page.keyboard.type('08282026');
  await tabOut(page);
  await expect(row(page, 'Sam task')).toContainText('Due 28 Aug 2026');
  expect(writes).toHaveLength(1);
  expect((await history(project.id, 'user-sam')).revision).toBe(before + 1);
  await undoFromHeader(page, /^Undo: /);
  await expect(row(page, 'Sam task')).toContainText('Due 20 Aug 2026');
});

test('D2: an out-of-range or partial date is refused, and Escape restores it', async ({ page }) => {
  await page.goto(`/projects/${CLIENT}`);
  const writes = taskWrites(page);
  await openTask(page, 'Review rejected rows');
  const refusal = page.locator('[data-due-date-error]');

  // Out of range: 0904 then a single year digit is 0002-09-04, a complete value.
  await monthPart(page);
  await page.keyboard.type('09042');
  await tabOut(page);
  await expect(refusal).toHaveText('Enter a full date, such as 4 Sep 2026.');
  await expect(field(page)).toHaveAttribute('aria-invalid', 'true');
  await expect(field(page)).toHaveAttribute('aria-describedby', (await refusal.getAttribute('id'))!);
  expect(writes).toHaveLength(0);
  await field(page).focus();
  await page.keyboard.press('Escape');
  await expect(field(page)).toHaveValue('2026-08-20');
  await expect(refusal).toHaveCount(0);
  await expect(page.locator('[data-task-drawer]')).toBeVisible();

  // Partial: the month typed, the year part emptied (value '', badInput).
  await monthPart(page);
  await page.keyboard.type('09');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Backspace');
  await tabOut(page);
  await expect(refusal).toBeVisible();
  expect(writes).toHaveLength(0);
  await field(page).focus();
  await page.keyboard.press('Escape');
  await expect(field(page)).toHaveValue('2026-08-20');
  await expect(page.locator('[data-task-drawer]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('[data-task-drawer]')).toHaveCount(0);
  await expect(row(page, 'Review rejected rows').locator('[data-task-title]')).toBeFocused();
  expect(writes).toHaveLength(0);
});

test('D3: the picker path (fill) saves at once', async ({ page }) => {
  await page.goto(`/projects/${CLIENT}`);
  const writes = taskWrites(page);
  await openTask(page, 'Review rejected rows');
  await field(page).fill('2026-10-01');
  await expect(row(page, 'Review rejected rows')).toContainText('Due 1 Oct 2026');
  await expect(field(page)).toBeFocused();
  expect(writes).toHaveLength(1);
});

test('D4: leaving without Tab saves once', async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(`/projects/${CLIENT}`);
  const writes = taskWrites(page);

  await openTask(page, 'Review rejected rows');
  await monthPart(page);
  await page.keyboard.type('09042026');
  await page.locator('[data-close-drawer]').click();
  await expect(row(page, 'Review rejected rows')).toContainText('Due 4 Sep 2026');
  expect(writes).toHaveLength(1);

  await openTask(page, 'Review rejected rows');
  await monthPart(page);
  await page.keyboard.type('09052026');
  await row(page, 'Notify stakeholders').locator('[data-task-title]').click();
  await expect(row(page, 'Review rejected rows')).toContainText('Due 5 Sep 2026');
  await expect(field(page)).toHaveValue('2026-08-21');
  await expect(page.locator('[data-due-date-error]')).toHaveCount(0);
  expect(writes).toHaveLength(2);
  expect(new URL(writes[1]!.url()).pathname).toBe('/api/tasks/task-chaos-review');

  await openTask(page, 'Review rejected rows');
  await monthPart(page);
  await page.keyboard.type('09062026');
  await page.setViewportSize({ width: 375, height: 812 });
  await expect(page.locator('[data-task-drawer]')).toHaveCount(0);
  await expect(row(page, 'Review rejected rows')).toContainText('Due 6 Sep 2026');
  expect(writes).toHaveLength(3);
});

test('D5: clearing every part is one write and one Undo', async ({ page }) => {
  await page.goto(`/projects/${CLIENT}`);
  const writes = taskWrites(page);
  await openTask(page, 'Review rejected rows');
  await monthPart(page);
  for (let part = 0; part < 3; part += 1) {
    await page.keyboard.press('Backspace');
    if (part < 2) await page.keyboard.press('ArrowRight');
  }
  await tabOut(page);
  await expect(row(page, 'Review rejected rows')).not.toContainText('Due ');
  expect(writes).toHaveLength(1);
  expect(writes[0]!.postDataJSON()).toMatchObject({ dueAt: null });
  await undoFromHeader(page, /^Undo: /);
  await expect(row(page, 'Review rejected rows')).toContainText('Due 20 Aug 2026');
});

test('D6: Project details refuses a half-typed date at Save', async ({ page }) => {
  await seed('nested-projects');
  await setClock(SEED_NOW);
  const writes: Request[] = [];
  page.on('request', request => { if (request.method() === 'PATCH' && new URL(request.url()).pathname === '/api/projects/project-kitchen') writes.push(request); });
  await page.goto('/projects/project-kitchen');
  const openDetails = async () => {
    await page.getByRole('button', { name: /^More (project|workstream) actions$/ }).click();
    await page.locator('[data-project-edit-details]').click();
    await expect(page.locator('[data-project-details-dialog]')).toBeVisible();
  };
  const date = page.locator('[data-project-target-date-input]');
  const typeYear = async (digits: string) => {
    const box = (await date.boundingBox())!;
    await date.click({ position: { x: 12, y: box.height / 2 } });
    await page.keyboard.press('ArrowRight');
    await page.keyboard.press('ArrowRight');
    await page.keyboard.type(digits);
  };
  await openDetails();
  await expect(date).toHaveValue('2026-09-04');
  await typeYear('202');
  await page.locator('[data-project-details-save]').click();
  await expect(page.locator('[data-project-date-error]')).toContainText('Enter a full date, such as 4 Sep 2026.');
  await expect(date).toBeFocused();
  await expect(date).toHaveAttribute('aria-invalid', 'true');
  expect(writes).toHaveLength(0);
  await typeYear('2027');
  await page.locator('[data-project-details-save]').click();
  await expect(page.locator('[data-project-details-dialog]')).toHaveCount(0);
  expect(writes).toHaveLength(1);
  expect(writes[0]!.postDataJSON()).toMatchObject({ targetDate: '2027-09-04' });

  await openDetails();
  await typeYear('20');
  await page.locator('[data-project-target-date-clear]').click();
  await expect(date).toHaveValue('');
  await page.locator('[data-project-details-save]').click();
  await expect(page.locator('[data-project-details-dialog]')).toHaveCount(0);
  expect(writes).toHaveLength(2);
  expect(writes[1]!.postDataJSON()).toMatchObject({ targetDate: null });
});
