import { expect, test, type Page } from '@playwright/test';
import { undoFromHeader } from './history-controls';
import { seed, setClock } from './seed';

const ROOT = 'project-renovation';
const onlyOneLift = async (page: Page) => {
  // A toast coexists with one interactive lift; the other lift's exclusivity is unchanged.
  await expect.poll(() => page.locator('.lift:not(.lift--toast):popover-open, dialog.lift[open]').count()).toBeLessThanOrEqual(1);
};
const more = (page: Page) => page.locator('[data-project-more]');
const editDetails = async (page: Page) => {
  await more(page).click();
  await page.locator('[data-project-edit-details]').click();
  await expect(page.locator('[data-project-rename-input]')).toBeFocused();
  await onlyOneLift(page);
};

for (const theme of ['dark', 'light'] as const) {
  for (const width of [1440, 375]) {
    test.describe(`${theme} ${width}: native lifts`, () => {
      test.use({ viewport: { width, height: 900 }, hasTouch: width === 375, colorScheme: theme });
      test.beforeEach(async ({ page }) => {
        await seed('nested-projects');
        await setClock('2026-10-16T12:00:00.000Z');
        await page.goto(`/projects/${ROOT}`);
        await expect(page.locator('[data-project-name]')).toHaveText('Home renovation');
        await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      });
      test.afterEach(async () => { await setClock(null); });

      test('More opens beside its opener, inside the viewport', async ({ page }) => {
        const opener = more(page);
        const lift = page.locator('[data-project-more-menu]');
        await opener.click();
        await expect(lift).toBeVisible();
        await expect.poll(() => lift.evaluate((node) => getComputedStyle(node).transform)).toBe('none');
        const o = (await opener.boundingBox())!;
        const l = (await lift.boundingBox())!;
        const viewport = page.viewportSize()!;
        const boxes = JSON.stringify({ opener: o, lift: l });
        expect(l.x, boxes).toBeGreaterThanOrEqual(0);
        expect(l.x + l.width, boxes).toBeLessThanOrEqual(viewport.width + 1);
        expect(l.y + l.height, boxes).toBeLessThanOrEqual(viewport.height + 1);
        // Below (or, flipped, above) the opener, and sharing a column edge with it.
        const below = l.y >= o.y + o.height - 1 && l.y - (o.y + o.height) <= 24;
        const above = l.y + l.height <= o.y + 1 && o.y - (l.y + l.height) <= 24;
        expect(below || above, boxes).toBe(true);
        expect(l.x <= o.x + o.width && l.x + l.width >= o.x, boxes).toBe(true);
        await page.keyboard.press('Escape');
        await expect(lift).toBeHidden();
      });

      test('browser Back from an open Add section releases the canvas lift', async ({ page }) => {
        const errors: string[] = [];
        page.on('pageerror', (error) => errors.push(error.message));
        const openProject = async () => {
          if (width === 375) await page.locator('[data-shell-menu]').click();
          await page.locator(`a[href="/projects/${ROOT}"]`).first().click();
          await expect(page.locator('[data-project-name]')).toHaveText('Home renovation');
        };
        await page.goto('/app');
        await openProject();
        await page.getByRole('button', { name: 'Add section', exact: true }).click();
        await expect(page.getByRole('dialog')).toBeVisible();
        await page.goBack();
        await expect(page.locator('[data-project-name]')).toHaveCount(0);
        await openProject();
        await more(page).click();
        await expect(page.locator('[data-project-edit-details]')).toBeFocused();
        await onlyOneLift(page);
        expect(errors).toEqual([]);
      });

      test('More keyboard geometry, one details PATCH and one Undo', async ({ page }) => {
        const header = page.locator('.project-header');
        const before = await header.boundingBox();
        await more(page).press('Enter');
        const menu = page.getByRole('menu', { name: 'Project actions' });
        await expect(page.locator('[data-project-edit-details]')).toBeFocused();
        await expect(menu.getByRole('menuitemradio')).toHaveCount(4);
        await onlyOneLift(page);
        const after = await header.boundingBox();
        expect(Math.abs(after!.height - before!.height)).toBeLessThanOrEqual(1);
        await page.keyboard.press('End');
        await expect(page.locator('[data-project-archive]')).toBeFocused();
        await page.keyboard.press('ArrowDown');
        await expect(page.locator('[data-project-edit-details]')).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(menu).toBeHidden();
        await expect(more(page)).toBeFocused();
        await more(page).press('Enter');
        await expect(page.locator('[data-project-edit-details]')).toBeFocused();
        await page.keyboard.press('Tab');
        await expect(menu).toBeHidden();

        let patches = 0;
        page.on('request', (request) => { if (request.method() === 'PATCH' && request.url().endsWith(`/api/projects/${ROOT}`)) patches += 1; });
        await more(page).click();
        await page.locator('[data-status="active"]').click();
        await expect(more(page)).toBeFocused();
        expect(patches).toBe(0);
        await editDetails(page);
        await page.locator('[data-project-rename-input]').fill('Kitchen refit');
        await page.locator('[data-project-description-input]').fill('Finishes first');
        await page.locator('[data-project-target-date-input]').fill('2026-11-20');
        await page.locator('[data-project-details-save]').click();
        await expect(page.locator('[data-project-details-dialog]')).toHaveCount(0);
        await expect(more(page)).toBeFocused();
        await expect(page.locator('[data-project-name]')).toHaveText('Kitchen refit');
        expect(patches).toBe(1);
        await undoFromHeader(page, 'Edited "Kitchen refit"');
        await expect(page.locator('[data-project-name]')).toHaveText('Home renovation');
        await onlyOneLift(page);
        expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
        await more(page).click();
        await page.locator('[data-status="on_hold"]').click();
        await expect(page.locator('[data-project-status]')).toHaveText('On hold');
        await expect(more(page)).toBeFocused();
      });

      test('dirty double Escape, backdrop and failed Save keep the draft until Discard', async ({ page }) => {
        await editDetails(page);
        await page.locator('[data-project-rename-input]').fill('Uncommitted draft');
        await page.keyboard.press('Escape');
        await page.keyboard.press('Escape');
        await expect(page.locator('[data-project-discard-confirm]')).toBeVisible();
        await expect(page.locator('[data-project-rename-input]')).toHaveValue('Uncommitted draft');
        await page.locator('[data-project-keep-editing]').click();
        if (width === 375) await page.touchscreen.tap(1, 1);
        else await page.mouse.click(1, 1);
        await expect(page.locator('[data-project-discard-confirm]')).toBeVisible();
        await page.locator('[data-project-keep-editing]').click();
        await page.route(`**/api/projects/${ROOT}`, (route) => route.request().method() === 'PATCH'
          ? route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: 'conflict', message: 'Details refused for this journey' }) })
          : route.fallback());
        await page.locator('[data-project-details-save]').click();
        // Slice 78: the alert is the product sentence; the host's reason is under Details.
        await expect(page.locator('[data-project-details-dialog] [role="alert"]')).toHaveText(/^Couldn’t rename “.+”\. Try again\.$/);
        await expect(page.locator('[data-project-details-error] details')).toContainText('Details refused');
        await expect(page.locator('[data-project-write-error]')).toHaveCount(0);
        await expect(page.locator('[data-project-rename-input]')).toHaveValue('Uncommitted draft');
        await page.locator('[data-project-details-cancel]').click();
        await page.locator('[data-project-discard]').click();
        await expect(page.locator('[data-project-details-dialog]')).toHaveCount(0);
        await expect(page.locator('[data-project-write-error]')).toHaveCount(0);
        await expect(more(page)).toBeFocused();
        await onlyOneLift(page);
      });

      // Slice 80: Home renovation lists what would come down, and Cancel returns to More with
      // nothing written.
      test('cancelling a group archive returns to More, Details opens the archive in place', async ({ page }) => {
        await more(page).click();
        await page.locator('[data-project-archive]').click();
        const confirm = page.locator('[data-project-archive-confirm]');
        await expect(page.locator('[data-project-archive-cancel]')).toBeFocused();
        await expect(page.locator('[data-project-archive-cancel]')).toHaveText('Cancel');
        await onlyOneLift(page);
        await expect(confirm.locator('[data-project-archive-row]')).toHaveCount(3);
        await page.locator('[data-project-archive-cancel]').click();
        await expect(confirm).toHaveCount(0);
        await expect(page.locator('[data-project-write-error]')).toHaveCount(0);
        await expect(more(page)).toBeFocused();

        await editDetails(page);
        await page.locator('[data-project-rename-input]').fill('Draft name');
        await page.locator('[data-details-open-archive]').click();
        const archive = page.locator('[data-project-archive-dialog]');
        await expect(archive).toBeVisible();
        await expect(page.locator('[data-archive-close]')).toBeFocused();
        await page.keyboard.press('Escape');
        await expect(archive).toHaveCount(0);
        await expect(page.locator('[data-details-open-archive]')).toBeFocused();
        await expect(page.locator('[data-project-rename-input]')).toHaveValue('Draft name');
        await onlyOneLift(page);
        await expect(page).toHaveURL(/\/projects\/project-renovation$/);
      });

      test('fresh loads keep focus and in-page navigation lands on the new heading', async ({ page }) => {
        await page.goto('/settings');
        await expect(page.locator('main h1')).toHaveText('Settings');
        await expect.poll(() => page.evaluate(() => document.activeElement?.tagName)).toBe('BODY');
        await page.locator('[data-settings-agents]').click();
        await expect(page.locator('main h1')).toBeFocused();

        await page.goto(`/projects/${ROOT}`);
        await expect(page.locator('[data-project-name]')).toHaveText('Home renovation');
        const brief = page.locator('[data-section-item][data-section-id="section-project-renovation-brief"]');
        await brief.locator('[data-section-remove]').click();
        // Slice 101 replaced the archive page with one native modal; focus stays inside
        // recovery until it closes, then returns to the removal toast on the same canvas.
        const archiveOpener = page.locator('[data-toast]:popover-open [data-open-archive]');
        await archiveOpener.click();
        const recovery = page.locator('dialog[open][data-project-archive-dialog]');
        await expect(recovery).toHaveCount(1);
        await expect(recovery.locator('[data-archive-close]')).toBeFocused();
        await expect(recovery.locator('[data-archived-id="section-project-renovation-brief"]')).toBeVisible();
        await expect(page).toHaveURL(new RegExp(`/projects/${ROOT}$`));
        await recovery.locator('[data-archive-close]').click();
        await expect(recovery).toHaveCount(0);
        await expect(archiveOpener).toBeFocused();

        await page.goto(`/projects/${ROOT}`);
        // Slice 81: the tree's Kitchen link. At 375 the tree is in the drawer, and a chosen link closes
        // it and focuses the workspace; at 1440 the link stays, so focus is not lost and stays on it.
        if (width === 375) await page.locator('[data-shell-menu]').click();
        const kitchen = page.locator('app-sidebar [data-nav-work][href="/projects/project-kitchen"]');
        await kitchen.click();
        await expect(page).toHaveURL(/\/projects\/project-kitchen$/);
        if (width === 375) await expect(page.locator('main.workspace')).toBeFocused();
        else {
          await expect(kitchen).toHaveAttribute('aria-current', 'page');
          await expect(kitchen).toBeFocused();
        }

        await page.goto('/app');
        await expect(page.locator('[data-identity-name]')).toHaveText('Demo User');
        if (width === 375) await page.locator('[data-shell-menu]').click();
        await page.locator('[data-new-project]').click();
        await page.locator('[data-create-project-name]').fill('Focus landing');
        await page.locator('[data-create-project-submit]').click();
        await expect(page.locator('[data-project-name]')).toHaveText('Focus landing');
        if (width === 375) await expect(page.locator('main')).toBeFocused();
        else await expect(page.locator('[data-project-name]')).toBeFocused();
      });
    });
  }
}
