import { expect, test } from '@playwright/test';
import { seed } from './seed';

for (const colorScheme of ['dark', 'light'] as const) {
  test(`form focus changes the existing border (${colorScheme})`, async ({ page }) => {
    await seed('nested-projects');
    await page.emulateMedia({ colorScheme });
    await page.goto('/projects/project-renovation');
    const field = page.locator('[data-reflection-title]').first();
    await expect(field).toBeVisible();
    const size = await field.boundingBox();
    const regular = await field.evaluate((el) => getComputedStyle(el).borderColor);
    await field.click();
    await expect(field).toHaveCSS('outline-style', 'none');
    await expect.poll(() => field.evaluate((el) => getComputedStyle(el).borderColor)).not.toBe(regular);
    const focused = await field.boundingBox();
    expect(focused?.width).toBe(size?.width);
    expect(focused?.height).toBe(size?.height);
    await page.keyboard.press('Tab');
    await expect(page.locator('select:focus')).toHaveCSS('outline-style', 'none');
    await page.emulateMedia({ forcedColors: 'active' });
    await field.focus();
    await expect(field).toHaveCSS('outline-style', 'solid');
    expect(await field.evaluate((el) => parseFloat(getComputedStyle(el).outlineOffset))).toBeLessThan(0);
  });
}
