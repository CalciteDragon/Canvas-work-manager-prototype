import { expect, test } from '@playwright/test';
import { seed } from './seed';

test.beforeEach(async () => { await seed('personal-workspace'); });

test('follows the device live, persists a toggle, and returns to Match device', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/app');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.emulateMedia({ colorScheme: 'dark' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.emulateMedia({ colorScheme: 'light' });
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await expect(page.locator('app-sidebar a[href="/settings"]')).toHaveCount(0);
  await expect(page.locator('[data-theme-toggle]')).toHaveCount(0);
  await page.getByRole('banner').getByRole('link', { name: 'Settings' }).click();
  await page.locator('[data-settings-theme="dark"]').check();
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.goto('/settings');
  await page.locator('[data-settings-match-device]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('themes direct Lab entry and retains explicit choice through persona switching', async ({ page }) => {
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/prototype/design');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.goto('/prototype/state');
  await page.locator('[data-theme-option="dark"]').click();
  await page.locator('[data-panel-persona]').filter({ hasText: 'Alex' }).click();
  await expect(page.locator('[data-identity-name]')).toHaveText('Alex');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.reload();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.locator('[data-panel-match-device]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('keeps theme controls usable when browser storage is blocked', async ({ page }) => {
  await page.addInitScript(() => {
    for (const method of ['getItem', 'setItem', 'removeItem']) {
      Object.defineProperty(Storage.prototype, method, { value: () => { throw new Error('Blocked storage'); } });
    }
  });
  await page.emulateMedia({ colorScheme: 'light' });
  await page.goto('/settings');
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
  await page.locator('[data-settings-theme="dark"]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark');
  await page.locator('[data-settings-match-device]').click();
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'light');
});

test('paints the device scheme before the app boots', async ({ browser }) => {
  for (const [colorScheme, ground] of [['light', 'rgb(233, 237, 247)'], ['dark', 'rgb(12, 15, 26)']] as const) {
    const context = await browser.newContext({ colorScheme, javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto('/app');
    await expect(page.locator('html')).not.toHaveAttribute('data-theme', /.+/);
    await expect(page.locator('body')).toHaveCSS('background-color', ground);
    await context.close();
  }
});

test('the top bar and Settings open the current account without hosted sign-out in local mode', async ({ page }) => {
  await page.goto('/app');
  await page.getByRole('link', { name: 'Account for Demo User' }).click();
  await expect(page).toHaveURL(/\/settings\/account$/);
  await expect(page.getByRole('main').getByRole('heading', { name: 'Account' })).toBeVisible();
  await expect(page.locator('main dd').first()).toHaveText('Demo User');
  await page.locator('[data-top-settings]').click();
  await expect(page.locator('[data-settings-sign-out]')).toHaveCount(0);
  await page.locator('[data-settings-profile]').click();
  await expect(page.locator('main dd').first()).toHaveText('Demo User');
});
