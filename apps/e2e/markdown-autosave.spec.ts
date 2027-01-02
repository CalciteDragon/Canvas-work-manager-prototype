import { expect, test, type Page } from '@playwright/test';
import type { ProjectSection } from '@cwm/contracts';
import { api, addSection, createRoot, seed, setClock } from './seed';

const NOW = '2026-09-15T12:00:00.000Z';
const setup = async (page: Page) => {
  await seed('empty');
  await setClock(NOW);
  const root = await createRoot('Autosave demo');
  const notes = await addSection(root.id, { type: 'markdown', title: 'Demo notes', config: { markdown: '# Original notes' } });
  await page.goto(`/projects/${root.id}`);
  const frame = page.locator(`[data-section-id="${notes.id}"]`);
  await expect(frame.locator('[data-markdown-edit]')).toBeVisible();
  const config = async () => (await api.get<ProjectSection[]>(`/api/projects/${root.id}/sections`)).find((row) => row.id === notes.id)?.config;
  const history = () => api.get<{ revision: number }>(`/api/projects/${root.id}/history`);
  const route = `**/api/sections/${notes.id}`;
  const editor = frame.locator('[data-markdown-source]');
  const status = frame.locator('[data-markdown-save-status]');
  const save = frame.locator('[data-markdown-save]');
  const close = frame.locator('[data-markdown-cancel]');
  return { root, notes, frame, editor, status, save, close, config, history, route };
};

for (const device of ['desktop', 'phone'] as const) {
  test.describe(device, () => {
    if (device === 'phone') test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
    test('idle save remains in the editor, makes a single history step, and survives reload', async ({ page }) => {
      const { frame, editor, status, close, config, history } = await setup(page);
      const before = await history();
      if (device === 'phone') await frame.locator('[data-markdown-edit]').tap();
      else await frame.locator('[data-markdown-edit]').click();
      await expect(editor).toBeFocused();
      await editor.fill('# Latest notes\n\n- Synthetic text');
      await expect(status).toContainText('Unsaved changes');
      await expect(status).toHaveText('Saved');
      await expect(editor).toBeVisible();
      await expect(editor).toBeFocused();
      expect(await config()).toEqual({ markdown: '# Latest notes\n\n- Synthetic text' });
      expect((await history()).revision).toBe(before.revision + 1);
      if (device === 'phone') await close.tap(); else await close.click();
      await expect(frame.locator('[data-markdown-edit]')).toBeFocused();
      await expect(frame.locator('h3')).toHaveText('Latest notes');
      await page.reload();
      await expect(frame.locator('h3')).toHaveText('Latest notes');
      expect((await history()).revision).toBe(before.revision + 1);
    });
  });
}

test('typing during a held autosave persists the newer snapshot, not the stale response', async ({ page }) => {
  const { frame, editor, status, save, close, config, history, route } = await setup(page);
  const before = await history();
  let release!: () => void;
  const hold = new Promise<void>((done) => { release = done; });
  let entered!: () => void;
  const started = new Promise<void>((done) => { entered = done; });
  let writes = 0;
  await page.route(route, async (request) => {
    if (request.request().method() === 'PATCH') {
      writes++;
      if (writes === 1) { entered(); await hold; }
    }
    await request.continue();
  });
  await frame.locator('[data-markdown-edit]').click();
  await editor.fill('# First snapshot');
  await started;
  try {
    await expect(status).toContainText('Saving');
    await expect(editor).toBeEditable();
    await expect(save).toHaveAttribute('aria-disabled', 'true');
    await expect(close).toHaveAttribute('aria-disabled', 'true');
    await editor.fill('# Latest snapshot');
    expect(writes).toBe(1);
  } finally { release(); }
  await expect(status).toHaveText('Saved');
  await expect(editor).toHaveValue('# Latest snapshot');
  expect(await config()).toEqual({ markdown: '# Latest snapshot' });
  expect(writes).toBe(2);
  expect((await history()).revision).toBe(before.revision + 2);
  await page.reload();
  await expect(frame.locator('h3')).toHaveText('Latest snapshot');
});

test('a competing write during a held autosave is refused and does not erase either source or draft', async ({ page }) => {
  const { frame, editor, status, save, config, history, notes, route } = await setup(page);
  const before = await history();
  let release!: () => void;
  const hold = new Promise<void>((done) => { release = done; });
  let entered!: () => void;
  const started = new Promise<void>((done) => { entered = done; });
  let writes = 0;
  await page.route(route, async (request) => {
    if (request.request().method() === 'PATCH') {
      writes++;
      if (writes === 1) { entered(); await hold; }
    }
    await request.continue();
  });
  await frame.locator('[data-markdown-edit]').click();
  await editor.fill('# My unsaved draft');
  await started;
  try {
    await api.patch(`/api/sections/${notes.id}`, { config: { markdown: '# External source' } });
  } finally { release(); }
  await expect(frame.locator('[data-markdown-failed]')).toContainText('This section changed elsewhere');
  await expect(status).toContainText('autosave paused');
  await expect(editor).toHaveValue('# My unsaved draft');
  expect(await config()).toEqual({ markdown: '# External source' });
  expect((await history()).revision).toBe(before.revision + 1);
  await page.waitForTimeout(1200);
  expect(writes).toBe(1);
  // Save explicitly chooses the currently observed replacement (and the server guards that too).
  await expect(frame.locator('[data-markdown-changed-elsewhere]')).toContainText('Saving replaces it.');
  await save.click();
  await expect(editor).toHaveCount(0);
  expect(await config()).toEqual({ markdown: '# My unsaved draft' });
  expect((await history()).revision).toBe(before.revision + 2);
});

test('a transient failure remains clear and the explicit Save retry is immediate', async ({ page }) => {
  const { frame, editor, status, save, route, config, history } = await setup(page);
  const before = await history();
  let attempts = 0;
  await page.route(route, async (request) => {
    if (request.request().method() === 'PATCH') {
      attempts++;
      await request.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'busy', message: 'synthetic failed save' }) });
    } else await request.continue();
  });
  await frame.locator('[data-markdown-edit]').click();
  await editor.fill('# Draft after failure');
  await expect(frame.locator('[data-markdown-failed]')).toBeVisible();
  await expect(status).toContainText('autosave paused');
  await expect(editor).toHaveValue('# Draft after failure');
  await page.waitForTimeout(1200);
  expect(attempts).toBe(1);
  expect(await config()).toEqual({ markdown: '# Original notes' });
  expect((await history()).revision).toBe(before.revision);
  await page.unroute(route);
  await save.focus(); await page.keyboard.press('Enter');
  await expect(frame.locator('[data-markdown-edit]')).toBeFocused();
  expect(await config()).toEqual({ markdown: '# Draft after failure' });
  expect((await history()).revision).toBe(before.revision + 1);
});

test('a quick in-app navigation retains only the unsaved draft, and explicit Save persists it', async ({ page }) => {
  const { frame, editor, status, save, config, history } = await setup(page);
  const before = await history();
  await frame.locator('[data-markdown-edit]').click();
  await editor.fill('# Keep this before leaving');
  await page.locator('a[data-nav-item]').click();
  await expect(page).toHaveURL(/\/app$/);
  await page.goBack();
  await frame.locator('[data-markdown-edit]').click();
  await expect(editor).toHaveValue('# Keep this before leaving');
  await expect(frame.locator('[data-markdown-restored]')).toBeVisible();
  await expect(status).toContainText('Unsaved changes');
  expect(await config()).toEqual({ markdown: '# Original notes' });
  expect((await history()).revision).toBe(before.revision);
  await save.click();
  await expect(frame.locator('h3')).toHaveText('Keep this before leaving');
  expect((await history()).revision).toBe(before.revision + 1);
});
