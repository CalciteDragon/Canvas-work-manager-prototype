import { expect, test, type Page } from '@playwright/test';
import { historyControl } from './history-controls';
import { seed, setClock } from './seed';

/**
 * Slice 85.2: the second comb's routed records for navigation, words and states. Each journey reseeds
 * first. J-numbers follow the plan (`docs/roadmap/active/85.2-comb-fixes-navigation-words-states.md`).
 */

const KITCHEN = '/projects/project-kitchen';
const SEED_NOW = '2026-08-24T16:00:00.000Z';

test.use({ viewport: { width: 1440, height: 900 } });
test.beforeEach(async () => { await setClock(SEED_NOW); });

const progressOf = (page: Page) => page.locator('app-progress-section').first();

test('J15: Progress shows one number at rest; the formula changes behind Change and Undo reverses it (L3-013)', async ({ page }) => {
  await seed('nested-projects');
  await page.goto(KITCHEN);
  const progress = progressOf(page);
  const measure = progress.locator('[data-progress-measure]');
  const change = progress.getByRole('button', { name: 'Change', exact: true });
  await expect(measure).toHaveText('Measured by tasks done · Change');

  // At rest: one figure, no field, no formula buttons.
  await expect(progress.locator('.progress-section__summary strong')).toHaveText(/^\d+%$/);
  await expect(progress.getByRole('spinbutton')).toHaveCount(0);
  await expect(progress.locator('[aria-pressed]')).toHaveCount(0);
  await expect(change).toHaveAttribute('aria-expanded', 'false');

  // Change shows the choice group with the current formula pressed; Escape closes it onto Change.
  await change.click();
  const group = progress.getByRole('group', { name: 'Progress formula' });
  await expect(group.getByRole('button', { name: 'Tasks done', exact: true })).toHaveAttribute('aria-pressed', 'true');
  await page.keyboard.press('Escape');
  await expect(group).toHaveCount(0);
  await expect(change).toBeFocused();

  // Switch to Estimate points and back; each writes at once and closes.
  await change.click();
  await group.getByRole('button', { name: 'Estimate points', exact: true }).click();
  await expect(measure).toHaveText('Measured by estimate points · Change');
  await expect(group).toHaveCount(0);
  await expect(change).toBeFocused();
  await change.click();
  await group.getByRole('button', { name: 'Tasks done', exact: true }).click();
  await expect(measure).toHaveText('Measured by tasks done · Change');

  // Undo reverses each.
  await historyControl(page, 'undo').click();
  await expect(measure).toHaveText('Measured by estimate points · Change');
  await historyControl(page, 'undo').click();
  await expect(measure).toHaveText('Measured by tasks done · Change');
});

test('JC1: the section dialog’s help line follows the choice, an F2 group (C1)', async ({ page }) => {
  await seed('nested-projects');
  await page.goto(KITCHEN);
  await page.getByRole('button', { name: 'Add a section', exact: true }).first().click();
  const dialog = page.locator('[data-section-create-dialog]');
  const group = dialog.getByRole('group', { name: 'What to add' });
  await expect(group).toHaveClass(/choice-group/);
  const help = dialog.locator('[data-create-shortcut-help]');
  await expect(help).toHaveText('A section adds new content to this page.');
  await group.getByRole('button', { name: 'Shortcut', exact: true }).click();
  await expect(help).toHaveText('A shortcut shows a section from elsewhere in Home renovation here, without copying it.');
  // The pressed segment is drawn as chosen: the selected fill, unlike its neighbour.
  const fill = (name: string) => group.getByRole('button', { name, exact: true }).evaluate((e) => getComputedStyle(e).backgroundColor);
  expect(await fill('Shortcut')).not.toBe(await fill('Section'));
});
