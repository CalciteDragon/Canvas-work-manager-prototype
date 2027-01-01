import { expect, test, type Locator, type Page, type Route } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';
import type { ProjectSection, SectionAddResult } from '@cwm/contracts';
import { api, seed, setClock } from './seed';

/**
 * Slice 82.1, R2: a task title link names its task (`?task=`), and the owner list marks the row
 * "Linked", centres it and focuses its title. The drawer stays closed (Open question 2 (a)); a task
 * that left the list is said, not looked for (Open question 3 (a)).
 */
test.use({ locale: 'en-US', timezoneId: 'UTC' });

const SEED_NOW = '2026-08-24T16:00:00.000Z';
const CLIENT = 'project-client-migration';
const CLIENT_TASKS = 'section-project-client-migration-tasks';
const PERSONA_STORAGE_KEY = 'cwm.prototype.persona';

const widget = (page: Page, title: string) =>
  page.locator('app-dashboard-widget-frame', { has: page.locator(`[data-widget-title]:text-is("${title}")`) });
const todayLink = (page: Page, title: string) => widget(page, 'Today').getByRole('link', { name: title, exact: true }).first();
const frame = (page: Page, sectionId: string) => page.locator(`[data-section-item][data-section-id="${sectionId}"]`);
const row = (page: Page, taskId: string) => page.locator(`[data-task-row][data-task-id="${taskId}"]`);
const note = (page: Page) => page.locator('[data-section-arrival-note]');

/** The row is marked, wholly in view, and its title focused; nothing selected it. */
const landed = async (page: Page, taskId: string) => {
  await expect(row(page, taskId)).toHaveAttribute('data-task-arrived', '');
  await expect(row(page, taskId).locator('[data-task-linked]')).toHaveText('Opened from link');
  await expect(row(page, taskId).locator('[data-task-title]')).toBeFocused();
  await expect(row(page, taskId)).toBeInViewport({ ratio: 1 });
  await expect(page.locator('[data-task-drawer]')).toHaveCount(0);
};

/** The heading took focus, is in view, and no row is marked. */
const headingLanded = async (page: Page, sectionId: string) => {
  const heading = frame(page, sectionId).locator('[data-section-title]');
  await expect(heading).toBeFocused();
  await expect(heading).toBeInViewport();
  await expect(page.locator('[data-task-arrived]')).toHaveCount(0);
};

const activate = async (link: Locator, mode: 'mouse' | 'keyboard' | 'touch') => {
  if (mode === 'keyboard') { await link.focus(); await link.press('Enter'); }
  else if (mode === 'touch') await link.tap();
  else await link.click();
};

const failTasksRead = (page: Page, sectionId: string, when: () => boolean) =>
  page.route(url => url.pathname === '/api/tasks' && url.searchParams.get('sectionId') === sectionId, (route: Route) =>
    route.request().method() === 'GET' && when()
      ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'internal_error', message: 'Tasks read failed' }) })
      : route.fallback());

test.beforeEach(async () => {
  await seed('overdue-chaos');
  await setClock(SEED_NOW);
});

for (const mode of ['mouse', 'keyboard', 'touch'] as const) {
  test.describe(`A1 by ${mode}`, () => {
    test.use({ viewport: mode === 'touch' ? { width: 375, height: 812 } : { width: 1440, height: 900 }, hasTouch: mode === 'touch', isMobile: mode === 'touch' });
    test('Today › Notify stakeholders lands on the row', async ({ page }) => {
      await page.goto('/app');
      await activate(todayLink(page, 'Notify stakeholders'), mode);
      await expect(page).toHaveURL(new RegExp(`/projects/${CLIENT}/pages/home\\?task=task-chaos-notify#section-${CLIENT_TASKS}$`));
      await landed(page, 'task-chaos-notify');
      // Zero Tabs to reach the task (C82-W3-010): Enter opens its drawer.
      await page.keyboard.press('Enter');
      await expect(page.locator('[data-task-drawer]')).toBeVisible();
    });
  });
}

test('A1 as Alex: a root’s Home in another workspace', async ({ page, context }) => {
  await seed('nested-projects');
  await setClock(SEED_NOW);
  const list = (await api.post<SectionAddResult>('/api/projects/project-alex-private/sections', { type: 'task-list' }, 'user-alex')).section as ProjectSection;
  for (let i = 1; i <= 12; i += 1) await api.post('/api/tasks', { projectId: 'project-alex-private', sectionId: list.id, title: `Alex filler ${String(i).padStart(2, '0')}` }, 'user-alex');
  const { task } = await api.post<{ task: { id: string } }>('/api/tasks', { projectId: 'project-alex-private', sectionId: list.id, title: 'Alex overdue', dueAt: '2026-08-20T23:59:59.999Z' }, 'user-alex');
  await context.addInitScript((key: string) => localStorage.setItem(key, 'user-alex'), PERSONA_STORAGE_KEY);
  await page.goto('/app');
  await todayLink(page, 'Alex overdue').click();
  await expect(page).toHaveURL(new RegExp(`/projects/project-alex-private/pages/home\\?task=${task.id}#section-${list.id}$`));
  await landed(page, task.id);
  // Slice 82.2 (J19, note-2026-12-01-003): script focus after a mouse click still shows its ring.
  expect(await row(page, task.id).locator('[data-task-title]').evaluate((element) => getComputedStyle(element).outlineStyle)).toBe('solid');
});

test('A1w: a work route from Todos', async ({ page }) => {
  await seed('nested-projects');
  await setClock(SEED_NOW);
  await page.goto('/projects/project-renovation/pages/todos');
  await page.locator('[data-todo-link]', { hasText: 'Choose appliance finishes' }).click();
  await expect(page).toHaveURL(/\/projects\/project-kitchen\?task=[^#]+#section-section-project-kitchen-tasks$/);
  const id = new URL(page.url()).searchParams.get('task')!;
  await landed(page, id);
});

test('A2: the Daily Digest, Upcoming and Recent Progress land on their rows', async ({ page }) => {
  // overdue-chaos has nothing finished; Recent Progress needs one finished task.
  await api.patch('/api/tasks/task-chaos-review', { status: 'done' });
  for (const [title, locate] of [
    ['Daily Digest', (p: Page) => p.locator('[data-digest-overdue] a').first()],
    ['Upcoming', (p: Page) => widget(p, 'Upcoming').locator('[data-widget-task] a').first()],
    ['Recent Progress', (p: Page) => widget(p, 'Recent Progress').locator('[data-widget-task] a').first()],
  ] as const) {
    await page.goto('/app');
    const link = locate(page);
    await expect(link, `${title} has a row at SEED_NOW`).toBeVisible();
    await link.click();
    await expect(page).toHaveURL(/\?task=/);
    await landed(page, new URL(page.url()).searchParams.get('task')!);
  }
});

test('A2: Todos, Timeline, a shortcut row and Archive’s Go to it land on their rows', async ({ page }) => {
  await seed('nested-projects');
  await setClock(SEED_NOW);

  await page.goto('/projects/project-renovation/pages/todos');
  const todo = page.locator('[data-todo-row][data-todo-kind="task"] [data-todo-link]').filter({ hasNotText: 'Choose appliance finishes' }).first();
  await todo.click();
  await landed(page, new URL(page.url()).searchParams.get('task')!);

  await page.goto('/projects/project-renovation/pages/home');
  await page.locator('[data-timeline-id="task-renovation-budget"] a').click();
  await expect(page).toHaveURL(/\?task=task-renovation-budget#/);
  await landed(page, 'task-renovation-budget');

  await page.goto('/projects/project-renovation/pages/home');
  await page.locator('[data-shortcut-id="shortcut-renovation-kitchen-tasks"] [data-task-row] a').first().click();
  await expect(page).toHaveURL(/\/projects\/project-kitchen\?task=/);
  await landed(page, new URL(page.url()).searchParams.get('task')!);

  await page.goto('/projects/project-renovation/pages/archive');
  await expect(page.locator('dialog[open][data-project-archive-dialog]')).toBeVisible();
  await page.getByRole('button', { name: /^Restore .*Old permit copy/ }).first().click();
  await page.locator('[data-restore-go]').click();
  await expect(page).toHaveURL(/\?task=task-renovation-archived#/);
  await landed(page, 'task-renovation-archived');
});

test('A2s: a same-page Timeline link only changes the query and fragment', async ({ page }) => {
  await seed('nested-projects');
  await setClock(SEED_NOW);
  await page.goto('/projects/project-renovation/pages/home');
  // Tag the shell element and record every focus move: the shell must survive, and focus goes from
  // the link straight to the row, never through the heading.
  await page.evaluate(() => {
    (document.querySelector('app-shell') as unknown as { marker: number }).marker = 1;
    const moves: string[] = [];
    (window as unknown as { moves: string[] }).moves = moves;
    document.addEventListener('focusin', event => { const e = event.target as Element; moves.push(e.matches('[data-section-title]') ? 'heading' : e.matches('[data-task-title]') ? 'row' : e.closest('[data-timeline-id]') ? 'link' : e.tagName); });
  });
  const link = page.locator('[data-timeline-id="task-renovation-budget"] a');
  await link.focus();
  await link.press('Enter');
  await landed(page, 'task-renovation-budget');
  expect(new URL(page.url()).pathname).toBe('/projects/project-renovation/pages/home');
  expect(await page.evaluate(() => (document.querySelector('app-shell') as unknown as { marker?: number }).marker)).toBe(1);
  expect(await page.evaluate(() => (window as unknown as { moves: string[] }).moves)).toEqual(['link', 'row']);
});

test('A3: a collapsed list expands for the visit, and no collapse write is sent', async ({ page }) => {
  await api.patch(`/api/sections/${CLIENT_TASKS}`, { collapsed: true });
  const writes: string[] = [];
  page.on('request', request => { if (request.method() === 'PATCH' && request.url().includes('/api/sections/')) writes.push(request.url()); });
  await page.goto('/app');
  await todayLink(page, 'Notify stakeholders').click();
  await landed(page, 'task-chaos-notify');
  expect(writes).toEqual([]);
});

test.describe('A4: a stale link whose task left the list', () => {
  const sentence = 'The task this link points at isn’t in this list any more.';
  test('archived', async ({ page }) => {
    await page.goto('/app');
    const href = (await todayLink(page, 'Notify stakeholders').getAttribute('href'))!;
    await api.post('/api/tasks/task-chaos-notify/archive', {});
    await page.goto(href);
    await headingLanded(page, CLIENT_TASKS);
    await expect(note(page)).toHaveText(sentence);
    await expect(note(page)).toBeInViewport();
  });

  test('moved to another list', async ({ page }) => {
    await page.goto('/app');
    const href = (await todayLink(page, 'Notify stakeholders').getAttribute('href'))!;
    const other = (await api.post<SectionAddResult>(`/api/projects/${CLIENT}/sections`, { type: 'task-list', title: 'Second list' })).section as ProjectSection;
    await api.patch('/api/tasks/task-chaos-notify', { sectionId: other.id });
    await page.goto(href);
    await headingLanded(page, CLIENT_TASKS);
    await expect(note(page)).toHaveText(sentence);
  });

  test('an unknown id', async ({ page }) => {
    await page.goto(`/projects/${CLIENT}/pages/home?task=unknown#section-${CLIENT_TASKS}`);
    await headingLanded(page, CLIENT_TASKS);
    await expect(note(page)).toHaveText(sentence);
  });
});

test('A5: a removed section says only the container sentence', async ({ page }) => {
  await page.goto('/app');
  const href = (await todayLink(page, 'Notify stakeholders').getAttribute('href'))!;
  await api.delete(`/api/sections/${CLIENT_TASKS}`);
  await page.goto(href);
  await expect(page.locator('[data-section-target-missing]')).toBeVisible();
  await expect(note(page)).toHaveCount(0);
});

test('A6: a failed read focuses the heading with no task sentence; Try again marks the row', async ({ page }) => {
  let failing = true;
  await failTasksRead(page, CLIENT_TASKS, () => failing);
  await page.goto('/app');
  await todayLink(page, 'Notify stakeholders').click();
  await expect(frame(page, CLIENT_TASKS).locator('[data-failure-sentence]')).toBeVisible();
  await expect(frame(page, CLIENT_TASKS).locator('[data-section-title]')).toBeFocused();
  await expect(note(page)).toHaveCount(0);
  failing = false;
  await frame(page, CLIENT_TASKS).getByRole('button', { name: 'Try again', exact: true }).click();
  await expect(row(page, 'task-chaos-notify')).toHaveAttribute('data-task-arrived', '');
  await expect(frame(page, CLIENT_TASKS).locator('[data-section-title]')).toBeFocused();
});

test('A6q: after a failed read, a quiet live refresh marks the row without moving focus or scroll', async ({ page }) => {
  let failing = true;
  await failTasksRead(page, CLIENT_TASKS, () => failing);
  await page.goto('/app');
  await todayLink(page, 'Notify stakeholders').click();
  const heading = frame(page, CLIENT_TASKS).locator('[data-section-title]');
  await expect(heading).toBeFocused();
  const scrolled = () => page.evaluate(() => [...document.querySelectorAll('*')].map(e => e.scrollTop).reduce((a, b) => a + b, 0));
  const before = await scrolled();
  failing = false;
  // Any write to the list sends a live frame, and the list re-reads quietly.
  await api.patch('/api/tasks/task-chaos-export', { priority: 'medium' });
  await expect(row(page, 'task-chaos-notify')).toHaveAttribute('data-task-arrived', '');
  await expect(heading).toBeFocused();
  expect(await scrolled()).toBe(before);
});

test('A6q: after a failed read, a quiet refresh that finds the task gone shows the note and moves nothing', async ({ page }) => {
  let failing = true;
  await failTasksRead(page, CLIENT_TASKS, () => failing);
  await page.goto('/app');
  await todayLink(page, 'Notify stakeholders').click();
  const heading = frame(page, CLIENT_TASKS).locator('[data-section-title]');
  await expect(heading).toBeFocused();
  const scrolled = () => page.evaluate(() => [...document.querySelectorAll('*')].map(e => e.scrollTop).reduce((a, b) => a + b, 0));
  const before = await scrolled();
  failing = false;
  await api.post('/api/tasks/task-chaos-notify/archive', {});
  await expect(note(page)).toBeVisible();
  await expect(heading).toBeFocused();
  expect(await scrolled()).toBe(before);
});

test('A6b: focus moved before the read answered stays where the person put it', async ({ page }) => {
  await page.route(url => url.pathname === '/api/tasks' && url.searchParams.get('sectionId') === CLIENT_TASKS, async (route: Route) => {
    if (route.request().method() === 'GET') await new Promise(resolve => setTimeout(resolve, 2000));
    await route.fallback();
  });
  await page.goto('/app');
  await todayLink(page, 'Notify stakeholders').click();
  await expect(page).toHaveURL(/\?task=task-chaos-notify/);
  await expect(frame(page, CLIENT_TASKS)).toBeVisible();
  await expect(row(page, 'task-chaos-notify')).toHaveCount(0);
  await page.keyboard.press('Tab');
  const moved = await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80));
  await expect(row(page, 'task-chaos-notify')).toHaveAttribute('data-task-arrived', '', { timeout: 8000 });
  await expect(row(page, 'task-chaos-notify').locator('[data-task-title]')).not.toBeFocused();
  expect(await page.evaluate(() => document.activeElement?.outerHTML.slice(0, 80))).toBe(moved);
});

test('A7 and A8: a read-only arrival focuses the title span; Tab or a click elsewhere releases it', async ({ page }) => {
  await seed('nested-projects');
  await setClock(SEED_NOW);
  await page.goto('/projects/project-renovation/pages/todos');
  const href = (await page.locator('[data-todo-link]', { hasText: 'Choose appliance finishes' }).getAttribute('href'))!;
  const id = new URL(href, 'http://x').searchParams.get('task')!;
  await api.patch('/api/projects/project-renovation', { status: 'archived', archiveWorkstreamIds: ['project-kitchen', 'project-cabinets', 'project-garden'] });
  await page.goto(href);
  const span = row(page, id).locator('span[data-task-title]');
  await expect(row(page, id)).toHaveAttribute('data-task-arrived', '');
  await expect(span).toBeFocused();
  await expect(span).toHaveAttribute('tabindex', '-1');
  await page.keyboard.press('Tab');
  await expect(row(page, id)).not.toHaveAttribute('data-task-arrived', '');
  await expect(span).not.toHaveAttribute('tabindex', /.*/);

  await page.goto('/app');
  await page.goto(href);
  await expect(span).toBeFocused();
  await page.locator('[data-task-row]:not([data-task-arrived])').first().click();
  await expect(page.locator('[data-task-arrived]')).toHaveCount(0);
  await expect(span).not.toHaveAttribute('tabindex', /.*/);
});

test('A8: selecting a different row releases the mark', async ({ page }) => {
  await page.goto('/app');
  await todayLink(page, 'Notify stakeholders').click();
  await landed(page, 'task-chaos-notify');
  await row(page, 'task-chaos-review').locator('[data-task-title]').click();
  await expect(page.locator('[data-task-arrived]')).toHaveCount(0);
});

test('A9: another persona’s stale link shows the unavailable page, no sentence and no mark', async ({ page, context }) => {
  await seed('nested-projects');
  await setClock(SEED_NOW);
  const list = (await api.post<SectionAddResult>('/api/projects/project-alex-private/sections', { type: 'task-list' }, 'user-alex')).section as ProjectSection;
  const { task } = await api.post<{ task: { id: string } }>('/api/tasks', { projectId: 'project-alex-private', sectionId: list.id, title: 'Alex overdue', dueAt: '2026-08-20T23:59:59.999Z' }, 'user-alex');
  const href = `/projects/project-alex-private/pages/home?task=${task.id}#section-${list.id}`;
  await context.addInitScript((key: string) => localStorage.setItem(key, 'user-sam'), PERSONA_STORAGE_KEY);
  const errors: string[] = [];
  page.on('console', message => {
    if (message.type() === 'error' && !/404|Not Found|not_found/i.test(message.text())) errors.push(message.text());
  });
  await page.goto(href);
  await expect(page.getByText('This project isn’t available')).toBeVisible();
  await expect(note(page)).toHaveCount(0);
  await expect(page.locator('[data-task-arrived]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

/**
 * Slice 85.2 K4: the controls of rows the sticky Add bar has passed over, after an arrival scroll. A
 * control straddling the bar's lower edge is partly covered (axe's `target-size` counts what is left).
 */
const straddlingBar = (page: Page) => page.evaluate(() => {
  const arrived = document.querySelector('[data-task-row][data-task-arrived]');
  const bar = arrived?.closest('[data-section-item]')?.querySelector('.quick-create');
  if (!arrived || !bar) return ['no arrival or bar'];
  const edge = bar.getBoundingClientRect().bottom;
  return [...document.querySelectorAll<HTMLElement>('[data-task-row] button, [data-task-row] input, [data-task-row] a')]
    .filter((control) => bar.compareDocumentPosition(control) & Node.DOCUMENT_POSITION_FOLLOWING)
    .flatMap((control) => {
      const box = control.getBoundingClientRect();
      return box.height > 0 && box.top < edge - 0.5 && box.bottom > edge + 0.5
        ? [`${control.getAttribute('aria-label') ?? control.textContent?.trim()}: ${Math.round(box.top)}–${Math.round(box.bottom)} across ${Math.round(edge)}`]
        : [];
    });
});

for (const height of [812, 790, 770, 750, 730, 710, 690, 670, 650, 630]) {
  test.describe(`K4 at 375 by ${height}, touch, dark`, () => {
    test.use({ viewport: { width: 375, height }, hasTouch: true, isMobile: true, colorScheme: 'dark', contextOptions: { reducedMotion: 'reduce' } });

    // Slice 85.2 K4 (the dark 375 baseline's axe `target-size`): the arrival leaves no row control partly
    // under the sticky Add bar. Heights vary where the centred row puts the bar's edge.
    test(`K4 (${height}): no row control straddles the bar after a task link’s arrival, and axe finds no target-size result`, async ({ page }) => {
      await seed('overdue-chaos');
      await page.goto('/app');
      await todayLink(page, 'Notify stakeholders').click();
      await expect(page).toHaveURL(/#section-/);
      await expect(page.locator('[data-task-row][data-task-arrived] [data-task-title]')).toBeFocused();
      await expect(page.locator('[data-task-row][data-task-arrived]')).toBeInViewport({ ratio: 1 });
      await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      expect(await straddlingBar(page)).toEqual([]);
      const results = await new AxeBuilder({ page }).withRules(['target-size']).analyze();
      expect(results.violations.flatMap((violation) => violation.nodes.map((node) => node.target.join(' ')))).toEqual([]);
    });
  });
}
