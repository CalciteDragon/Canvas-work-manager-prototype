import { expect, test } from '@playwright/test';
import { api, addSection, createRoot, seed, setClock } from './seed';
import { historyControl } from './history-controls';

const NOW = '2026-09-15T12:00:00.000Z';

test('section removal opens the only recovery dialog on the same canvas, without replacing history', async ({ page }) => {
  await seed('empty');
  await setClock(NOW);
  const root = await createRoot('Single Archive');
  const notes = await addSection(root.id, { type: 'markdown', title: 'Recoverable notes', config: { markdown: 'Saved canvas content' } });
  await page.goto(`/projects/${root.id}`);
  const section = page.locator(`[data-section-item][data-section-id="${notes.id}"]`);
  await section.locator('[data-section-remove]').click();
  await expect(section).toHaveCount(0);
  const afterRemove = await api.get(`/api/projects/${root.id}/history`);
  const opener = page.locator('[data-open-archive]');
  await opener.click();
  const dialog = page.locator('dialog[open][data-project-archive-dialog]');
  await expect(dialog).toHaveCount(1);
  await expect(dialog.locator('[data-archive-close]')).toBeFocused();
  await expect(page).toHaveURL(new RegExp(`/projects/${root.id}$`));
  await expect(page.locator('h1[data-page-heading]')).toHaveText('Single Archive');
  expect(await api.get(`/api/projects/${root.id}/history`)).toEqual(afterRemove);
  const row = dialog.locator(`[data-archived-id="${notes.id}"]`);
  await expect(row).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(dialog).toHaveCount(0);
  await expect(opener).toBeFocused();
  await opener.click();
  await row.locator('[data-archived-restore]').click();
  await expect(row).toHaveCount(0);
  await dialog.locator('[data-archive-close]').click();
  await expect(section).toBeVisible();
  await expect(section).toContainText('Saved canvas content');
  await expect(historyControl(page, 'undo')).toHaveAttribute('aria-label', 'Undo: Restored the Recoverable notes section');
});

test('legacy root Archive bookmarks open the same dialog once on canonical Home', async ({ page }) => {
  await seed('nested-projects');
  await setClock(NOW);
  const root = 'project-renovation';
  const before = await api.get(`/api/projects/${root}/history`);
  await page.goto(`/projects/${root}/pages/archive`);
  const dialog = page.locator('dialog[open][data-project-archive-dialog]');
  await expect(dialog).toHaveCount(1);
  await expect(page).toHaveURL(new RegExp(`/projects/${root}/pages/home$`));
  await expect(dialog.locator('[data-archived-id="task-renovation-archived"]')).toBeVisible();
  expect(await api.get(`/api/projects/${root}/history`)).toEqual(before);
  await dialog.locator('[data-archive-close]').click();
  await expect(dialog).toHaveCount(0);
  await expect(page.locator('[data-project-more]')).toBeFocused();
  await page.reload();
  await expect(page.locator('[data-section-canvas]')).toBeVisible();
  await expect(dialog).toHaveCount(0);
  await page.locator('[data-facts-open-archive]').click();
  await expect(dialog).toHaveCount(1);
});

test.describe('phone recovery', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  test('More opens root recovery from a child and close restores the child', async ({ page }) => {
    await seed('nested-projects');
    await setClock(NOW);
    await page.goto('/projects/project-kitchen');
    await page.locator('[data-project-more]').tap();
    await page.locator('[data-project-open-archive]').tap();
    const dialog = page.locator('dialog[open][data-project-archive-dialog]');
    await expect(dialog).toHaveCount(1);
    await expect(dialog.locator('[data-archived-id="task-renovation-archived"]')).toBeVisible();
    await expect(page).toHaveURL(/\/projects\/project-kitchen$/);
    await expect(page.locator('h1[data-page-heading]')).toHaveText('Kitchen');
    const bounds = await dialog.boundingBox();
    expect(bounds!.x).toBeGreaterThanOrEqual(0);
    expect(bounds!.x + bounds!.width).toBeLessThanOrEqual(375);
    expect(bounds!.y).toBeGreaterThanOrEqual(0);
    expect(bounds!.y + bounds!.height).toBeLessThanOrEqual(812);
    await dialog.locator('[data-archive-close]').tap();
    await expect(dialog).toHaveCount(0);
    await expect(page.locator('[data-project-more]')).toBeFocused();
  });
});