/** Named pages, root scoping and refusal paths. */
import type { Project, ProjectWriteResult } from '@cwm/contracts';
import { expect, test, type Page } from '@playwright/test';
import { addPageButton, treeWork } from './project-tree';
import { api, createRoot, seed, setClock } from './seed';

const ROOT = 'project-renovation';
const dialogOf = (page: Page) => page.getByRole('dialog', { name: 'Add page' });
const nameOf = (page: Page) => dialogOf(page).getByRole('textbox', { name: 'Name', exact: true });
const projects = () => api.get<Project[]>('/api/projects');

test.beforeEach(async () => {
  await seed('nested-projects');
  await setClock('2026-09-30T12:00:00.000Z');
});

test('Add page creates once, opens the page, updates another tab and offers Undo back to the root', async ({ page }) => {
  test.setTimeout(120_000);
  await page.goto(`/projects/${ROOT}`);
  await expect(page.locator('[data-project-name]')).toHaveText('Home renovation');
  const before = await projects();
  await addPageButton(page).click();
  await expect(nameOf(page)).toBeFocused();
  await expect(dialogOf(page).getByRole('combobox')).toHaveCount(0);
  await nameOf(page).fill('   ');
  await dialogOf(page).locator('[data-create-work-submit]').click();
  await expect(dialogOf(page).getByRole('alert')).toHaveText('Enter a name.');
  await dialogOf(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  await expect(dialogOf(page)).toHaveCount(0);
  expect((await projects()).map(({ id }) => id)).toEqual(before.map(({ id }) => id));
  await expect(addPageButton(page)).toBeFocused();

  const watcher = await page.context().newPage();
  const stream = watcher.waitForResponse((response) => response.url().includes('/prototype/events') && response.status() === 200);
  await watcher.goto(`/projects/${ROOT}/pages/todos`);
  await stream;
  await expect(watcher.locator('section.todos')).toBeVisible();
  await addPageButton(page).click();
  await nameOf(page).fill('Paint samples');
  await expect(dialogOf(page)).toContainText('Inside Home renovation');
  const created = page.waitForResponse((response) => response.request().method() === 'POST' && response.url().endsWith('/api/projects'));
  await dialogOf(page).getByRole('button', { name: 'Create', exact: true }).dblclick();
  const child = ((await (await created).json()) as ProjectWriteResult).project;
  await expect(dialogOf(page)).toHaveCount(0);
  const after = await projects();
  expect(after.length).toBe(before.length + 1);
  expect(after.filter(({ name }) => name === 'Paint samples')).toHaveLength(1);
  expect(child.parentProjectId).toBe(ROOT);
  expect(child.basePage).toBe(true);
  await expect(page).toHaveURL(new RegExp(`/projects/${child.id}$`));
  await expect(page.locator('h1[data-project-name]')).toHaveText('Paint samples');
  await expect(page.locator('h1[data-project-name]')).toBeFocused();
  await expect(treeWork(page, child.id).locator(':scope > .tree-row > a')).toHaveAttribute('aria-current', 'page');
  const toast = page.locator('[data-toast]:popover-open');
  await expect(toast).toContainText('Created Paint samples under Home renovation.');
  await expect(toast.locator('[data-toast-open]')).toHaveCount(0);
  await expect(treeWork(watcher, child.id)).toBeVisible();
  await expect(watcher.locator(`[data-todo-id="${child.id}"]`)).toHaveCount(0);
  // Q13 (b): the toast's Undo returns to the parent, a push; its link reaches the new page's Redo.
  await toast.locator('[data-toast-undo]:not([aria-disabled])').click();
  await expect(page).toHaveURL(new RegExp(`/projects/${ROOT}$`));
  await expect(page.locator('h1[data-project-name]')).toHaveText('Home renovation');
  await expect(page.locator('h1[data-project-name]')).toBeFocused();
  await expect(treeWork(page, child.id)).toHaveCount(0);
  await expect(toast).toContainText('Undid: Created “Paint samples”.');
  await expect(toast.locator('[data-toast-undo]')).toHaveCount(0);
  await expect(toast.locator('[data-toast-open]')).toHaveText('Open Paint samples to redo');
  await toast.locator('[data-toast-open]').click();
  await expect(page).toHaveURL(new RegExp(`/projects/${child.id}$`));
  await expect(page.locator('[data-project-creation-recovery]')).toContainText('Creation undone');
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/projects/${ROOT}$`));
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(`/projects/${child.id}$`));
  await expect(page.locator('[data-project-creation-recovery]')).toContainText('Creation undone');

  await page.goto('/projects/project-cabinets');
  await addPageButton(page).click();
  await expect(dialogOf(page).getByRole('combobox')).toHaveCount(0);
  await expect(dialogOf(page)).toContainText('Inside Home renovation');
  await nameOf(page).fill('Cabinet hardware');
  const nestedResponse = page.waitForResponse((response) => response.request().method() === 'POST' && response.url().endsWith('/api/projects'));
  await dialogOf(page).getByRole('button', { name: 'Create', exact: true }).click();
  const nested = ((await (await nestedResponse).json()) as ProjectWriteResult).project;
  expect(nested.parentProjectId).toBe(ROOT);
  await expect(page).toHaveURL(new RegExp(`/projects/${nested.id}$`));
  await watcher.close();
});

test('real archived-ancestry refusal retains the name and parent without creating', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (error) => errors.push(error.message));
  page.on('console', (message) => {
    if (message.type() === 'error' && !message.text().includes('net::ERR_FAILED') && !message.text().includes('status of 409')) errors.push(message.text());
  });
  await page.route((url) => url.pathname === '/prototype/events', (route) => route.abort());
  const root = await createRoot('Scratch');
  await page.goto(`/projects/${root.id}`);
  await addPageButton(page).click();
  await nameOf(page).fill('Refused draft');
  const before = await projects();
  await api.patch(`/api/projects/${root.id}`, { status: 'archived' });
  await dialogOf(page).getByRole('button', { name: 'Create', exact: true }).click();
  // Slice 78: the alert is the product sentence; the host's reason is under Details. Slice 85.2 R21: a refusal
  // says it was refused, and names the archived parent from the store's own re-read.
  await expect(dialogOf(page).getByRole('alert')).toHaveText('Couldn’t add “Refused draft”. “Scratch” is archived, so nothing can be added to it.');
  await expect(dialogOf(page).locator('[data-create-work-error] details')).toContainText('archived');
  await expect(nameOf(page)).toHaveValue('Refused draft');
  expect((await projects()).length).toBe(before.length);
  expect(errors).toEqual([]);
});

test('a failed create keeps its draft and an archived root explains why Add page is unavailable', async ({ page }) => {
  await page.goto(`/projects/${ROOT}`);
  await addPageButton(page).click();
  await nameOf(page).fill('Transport draft');
  const before = await projects();
  await page.route('**/api/projects', (route) => route.request().method() === 'POST'
    ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'internal_error', message: 'Create failed for this journey' }) })
    : route.fallback());
  await dialogOf(page).getByRole('button', { name: 'Create', exact: true }).click();
  await expect(dialogOf(page).getByRole('alert')).toHaveText('Couldn’t add “Transport draft”. Try again.');
  await expect(dialogOf(page).locator('[data-create-work-error] details')).toContainText('Create failed for this journey');
  await expect(nameOf(page)).toHaveValue('Transport draft');
  expect((await projects()).length).toBe(before.length);
  await page.unroute('**/api/projects');
  await dialogOf(page).getByRole('button', { name: 'Cancel', exact: true }).click();
  const root = await createRoot('Archived scratch');
  await api.patch(`/api/projects/${root.id}`, { status: 'archived' });
  await page.goto(`/projects/${root.id}`);
  const add = addPageButton(page);
  await expect(add).toHaveAttribute('aria-disabled', 'true');
  await expect(add).toHaveAccessibleName('Add page');
  await expect(add).toHaveAccessibleDescription('unavailable while Archived scratch is archived');
  await add.focus();
  await expect(add).toBeFocused();
  await add.press('Enter');
  await expect(dialogOf(page)).toHaveCount(0);
});
