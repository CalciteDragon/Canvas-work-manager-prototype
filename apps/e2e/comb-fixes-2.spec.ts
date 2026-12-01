import { expect, test, type Locator, type Page } from '@playwright/test';
import { seed } from './seed';

/**
 * Slice 82.2: the comb fixes on the canvas, the shell and the Task List. Each journey reseeds first.
 * J-numbers follow the plan (`docs/roadmap/active/82.2-comb-fixes-continued.md`).
 */

const RENOVATION = '/projects/project-renovation';
const frame = (page: Page, sectionId: string) => page.locator(`[data-section-item][data-section-id="${sectionId}"]`);
const row = (page: Page, taskId: string) => page.locator(`[data-task-row][data-task-id="${taskId}"]`);

/** The alpha of a computed colour: `rgb()` is 1, `rgba()` and `color()` carry it after a slash or comma. */
const alpha = (colour: string): number => {
  const slash = /\/\s*([\d.]+)\s*\)$/.exec(colour);
  if (slash) return Number(slash[1]);
  const rgba = /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)$/.exec(colour);
  if (rgba) return Number(rgba[1]);
  return colour === 'transparent' ? 0 : 1;
};
const style = (locator: Locator, property: string) =>
  locator.evaluate((element, name) => getComputedStyle(element).getPropertyValue(name), property);

for (const width of [1440, 375] as const) {
  for (const theme of ['light', 'dark'] as const) {
    test(`J3 (${width}, ${theme}): the focused skip link is solid and moves into main`, async ({ page }) => {
      await seed('nested-projects');
      await page.setViewportSize({ width, height: 900 });
      await page.emulateMedia({ colorScheme: theme });
      await page.goto('/projects/project-kitchen');
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      await page.keyboard.press('Tab');
      const skip = page.getByRole('link', { name: 'Skip to content' });
      await expect(skip).toBeFocused();
      // Polled: the control's background transitions in.
      await expect.poll(async () => alpha(await style(skip, 'background-color'))).toBe(1);
      expect(await style(skip, 'outline-style')).not.toBe('none');
      await page.keyboard.press('Enter');
      await expect.poll(() => page.evaluate(() => !!document.activeElement?.closest('main'))).toBe(true);
    });
  }
}

test('J7: selected reads apart from focus, and forced colours keep every state', async ({ page }) => {
  await seed('nested-projects');
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(RENOVATION);
  const progress = frame(page, 'section-project-renovation-progress');
  const group = progress.getByRole('group', { name: 'Progress formula' });
  const count = group.getByRole('button', { name: 'Count', exact: true });
  const weighted = group.getByRole('button', { name: 'Weighted', exact: true });
  await count.click();
  await expect(count).toHaveAttribute('aria-pressed', 'true');

  // Focus elsewhere (the section heading): Count shows its selected edge and no outline.
  await progress.locator('[data-section-title]').first().evaluate((element: HTMLElement) => element.focus());
  expect(await style(count, 'outline-style')).toBe('none');
  const countShadow = await style(count, 'box-shadow');
  expect(countShadow).not.toBe('none');

  // Tab onto Weighted: only Weighted carries the (accent) ring, and it is a different colour.
  await count.focus();
  await page.keyboard.press('Tab');
  await expect(weighted).toBeFocused();
  expect(await style(weighted, 'outline-style')).not.toBe('none');
  expect(await style(count, 'outline-style')).toBe('none');
  const ring = await style(weighted, 'outline-color');
  expect(countShadow).not.toContain(ring);

  // Select a row so the forced-colours outline has something to show.
  const budget = row(page, 'task-renovation-budget');
  await row(page, 'task-renovation-undated').getByRole('button', { name: /open details$/ }).click();
  await expect(row(page, 'task-renovation-undated')).toHaveClass(/task-row--selected/);

  await page.emulateMedia({ forcedColors: 'active' });
  const unpressed = await style(weighted, 'background-color');
  expect(await style(count, 'background-color')).not.toBe(unpressed);
  const bar = progress.locator('[role="progressbar"]');
  expect(await style(bar, 'border-top-style')).toBe('solid');
  expect(parseFloat(await style(bar, 'border-top-width'))).toBeGreaterThan(0);
  await expect(budget).toHaveClass(/object-row--overdue/);
  expect(await style(budget, 'border-left-style')).toBe('double');
  expect(parseFloat(await style(budget, 'border-left-width'))).toBeGreaterThanOrEqual(3);
  expect(await style(row(page, 'task-renovation-undated'), 'outline-style')).not.toBe('none');
  const current = page.locator('.tree-link[aria-current]').first();
  expect(await style(current, 'border-left-style')).not.toBe('none');
  expect(parseFloat(await style(current, 'border-left-width'))).toBeGreaterThan(0);
});
