import { expect, test, type Locator, type Page } from '@playwright/test';
import { jsonRequest, seed, setClock } from './seed';
import { wordBreaks } from './text-breaks';

/**
 * Slice 85.4: the close-out fixes for the S2 records the targeted close-out left open. Each journey reseeds first.
 * J-letters follow the plan (`docs/roadmap/active/85.4-close-out-fixes.md`): JU (the phone Undo label, C85-L3-001)
 * and JT (the narrow toast's message, CO85-001).
 */

const KITCHEN = '/projects/project-kitchen';
const SEED_NOW = '2026-08-24T16:00:00.000Z';
const TOUCH = { hasTouch: true, isMobile: true } as const;
const LONG_TITLE = 'Confirm the delivery window for the appliance order with the supplier';
const box = async (locator: Locator) => (await locator.boundingBox())!;
const toast = (page: Page) => page.locator('[data-toast]:popover-open');

test.beforeEach(async () => { await setClock(SEED_NOW); });

/** Removes a section by its Section menu on touch (Slice 85.1 R8), else by its own control. */
const removeSection = async (page: Page, id: string) => {
  const frame = page.locator(`[data-section-id="${id}"]`).first();
  await frame.waitFor();
  const menu = frame.locator('[data-section-menu-open]');
  if (await menu.count()) {
    await menu.click();
    await page.locator('[data-section-menu]:popover-open [data-section-menu-item="remove"]').click();
  } else {
    await frame.locator('[data-section-remove]').first().click();
  }
};
const removeTask = (page: Page, title: string) => page.getByRole('button', { name: `Remove task ${title}`, exact: true }).click();

/** Renames the Kitchen task `task-kitchen-appliances` through the API, then reloads. */
const renameAppliances = async (page: Page, title: string) => {
  await jsonRequest('/api/tasks/task-kitchen-appliances', { method: 'PATCH', body: { title } });
  await page.reload();
};

/** RU: the Undo label shows its whole step, wrapped between words, inside its button and the viewport. */
const expectWholeUndo = async (page: Page, width: number, step: RegExp) => {
  const undo = page.locator('header [data-history-undo]').first();
  const redo = page.locator('header [data-history-redo]').first();
  await expect(undo).toHaveAttribute('aria-label', step);
  const label = undo.locator('.history-control__label');
  await expect(label).toBeVisible();
  await expect(label).toHaveText((await undo.getAttribute('aria-label'))!);
  const fit = await label.evaluate((e) => ({ scroll: e.scrollWidth, client: e.clientWidth, overflow: getComputedStyle(e).textOverflow }));
  expect(fit.scroll, 'the label is not cut').toBeLessThanOrEqual(fit.client);
  expect(fit.overflow).not.toBe('ellipsis');
  expect(await wordBreaks(label), 'no word breaks inside itself').toEqual([0]);
  const [l, u] = [await box(label), await box(undo)];
  expect(l.x).toBeGreaterThanOrEqual(u.x - 0.5);
  expect(l.y).toBeGreaterThanOrEqual(u.y - 0.5);
  expect(l.x + l.width).toBeLessThanOrEqual(u.x + u.width + 0.5);
  expect(l.y + l.height).toBeLessThanOrEqual(u.y + u.height + 0.5);
  for (const control of [undo, redo]) {
    const c = await box(control);
    expect(c.width).toBeGreaterThanOrEqual(44);
    expect(c.height).toBeGreaterThanOrEqual(44);
    expect(c.x).toBeGreaterThanOrEqual(0);
    expect(c.x + c.width).toBeLessThanOrEqual(width);
  }
  // A step too long to sit beside Redo takes the row, and Redo moves under it (the plan's fallback, where needed).
  const lines = await label.evaluate((e) => {
    const range = document.createRange();
    range.selectNodeContents(e);
    return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
  });
  expect(lines, 'the step takes at most three lines').toBeLessThanOrEqual(3);
  const row = await box(page.locator('.project-header__history').first());
  expect(row.x).toBeGreaterThanOrEqual(0);
  expect(row.x + row.width).toBeLessThanOrEqual(width);
  const r = await box(redo);
  test.info().annotations.push({ type: 'measure', description: `${width}: Undo ${Math.round(u.width)}×${Math.round(u.height)} at (${Math.round(u.x)}, ${Math.round(u.y)}), Redo ${Math.round(r.width)}×${Math.round(r.height)} at (${Math.round(r.x)}, ${Math.round(r.y)}), label ${Math.round(l.height)} px tall, ${lines} line(s): "${await label.innerText()}"` });
};

for (const width of [375, 320] as const) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`JU at ${width} touch ${colorScheme}`, () => {
      test.use({ viewport: { width, height: width === 320 ? 640 : 812 }, colorScheme, ...TOUCH });

      test('JU: Undo shows its whole step on the phone, wrapped between words (C85-L3-001)', async ({ page }) => {
        await seed('nested-projects');
        await page.goto(KITCHEN);
        // With nothing to undo the row is unchanged: one 44 px row, Undo beside Redo.
        const [u, r] = [await box(page.locator('header [data-history-undo]').first()), await box(page.locator('header [data-history-redo]').first())];
        expect(u.height).toBe(44);
        expect(r.height).toBe(44);
        expect(r.y).toBe(u.y);
        await removeSection(page, 'section-project-kitchen-brief');
        await expectWholeUndo(page, width, /^Undo: Removed the Markdown section$/);

        await removeTask(page, 'Choose appliance finishes');
        await expectWholeUndo(page, width, /^Undo: Removed .*Choose appliance finishes/);

        // Undo brings the task back, so the long title can be its own step.
        await page.locator('header [data-history-undo]').first().click();
        await expect(page.getByRole('button', { name: 'Remove task Choose appliance finishes', exact: true })).toBeVisible();
        await renameAppliances(page, LONG_TITLE);
        await removeTask(page, LONG_TITLE);
        await expectWholeUndo(page, width, new RegExp(`^Undo: Removed .*${LONG_TITLE}`));
      });
    });
  }
}

test.describe('JU at 1440', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('JU: at 1440 the label is still one line', async ({ page }) => {
    await seed('nested-projects');
    await page.goto(KITCHEN);
    await removeSection(page, 'section-project-kitchen-brief');
    const undo = page.locator('header [data-history-undo]').first();
    await expect(undo).toHaveAttribute('aria-label', /^Undo: Removed the Markdown section$/);
    const label = undo.locator('.history-control__label');
    expect(await label.evaluate((e) => getComputedStyle(e).whiteSpace)).toBe('nowrap');
    expect(await label.evaluate((e) => getComputedStyle(e).textOverflow)).toBe('ellipsis');
    expect((await box(undo)).height).toBe(44);
  });
});

/** RT: the open toast's body keeps whole words, the toast is short, and each action is a 44 px target inside it. */
const expectReadableToast = async (page: Page, width: number, actions: string[], maxHeight: number) => {
  const open = toast(page);
  await expect(open).toBeVisible();
  for (const name of actions) await expect(open.getByRole('button', { name, exact: true })).toBeVisible();
  const body = open.locator('.toast__body');
  expect(await wordBreaks(body), 'no word breaks in the toast\'s body').toEqual([0]);
  const t = await box(open);
  expect(t.height).toBeLessThanOrEqual(maxHeight);
  for (const name of actions) {
    const c = await box(open.getByRole('button', { name, exact: true }));
    expect(c.width, name).toBeGreaterThanOrEqual(44);
    expect(c.height, name).toBeGreaterThanOrEqual(44);
    expect(c.x).toBeGreaterThanOrEqual(t.x - 0.5);
    expect(c.y).toBeGreaterThanOrEqual(t.y - 0.5);
    expect(c.x + c.width).toBeLessThanOrEqual(t.x + t.width + 0.5);
    expect(c.y + c.height).toBeLessThanOrEqual(t.y + t.height + 0.5);
  }
  const b = await box(body);
  test.info().annotations.push({ type: 'measure', description: `${width}: toast ${Math.round(t.width)}×${Math.round(t.height)}, body ${Math.round(b.width)}×${Math.round(b.height)}: "${await body.innerText()}"` });
  return { toast: t, body: b };
};

for (const width of [320, 375] as const) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`JT at ${width} touch ${colorScheme}`, () => {
      test.use({ viewport: { width, height: width === 320 ? 640 : 812 }, colorScheme, ...TOUCH });

      test('JT: the narrow toast keeps whole words with three actions, and one row with two (CO85-001)', async ({ page }) => {
        await seed('nested-projects');
        await page.goto(KITCHEN);
        const three = ['Undo', 'Open archive', 'Dismiss'];

        await removeSection(page, 'section-project-kitchen-brief');
        await expect(toast(page)).toContainText('Removed the Markdown section.');
        await expectReadableToast(page, width, three, 120);

        await removeTask(page, 'Choose appliance finishes');
        await expect(toast(page)).toContainText('Choose appliance finishes');
        await expectReadableToast(page, width, three, 120);

        // Progress is unlisted, so its toast has Undo and Dismiss only: one row, JC4's bound.
        await removeSection(page, 'section-project-kitchen-progress');
        await expect(toast(page)).toContainText('Removed the Progress section.');
        const progress = await expectReadableToast(page, width, ['Undo', 'Dismiss'], 72);
        const undo = await box(toast(page).getByRole('button', { name: 'Undo', exact: true }));
        expect(undo.y, 'Undo shares the body\'s row').toBeLessThan(progress.body.y + progress.body.height);

        // A refused write: View details stays inside the body, and no word breaks.
        await page.route((url) => /^\/api\/sections\/[^/]+$/.test(url.pathname), (route) => route.request().method() === 'DELETE'
          ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'internal_error', message: 'Section removal failed' }) })
          : route.fallback());
        await removeSection(page, 'section-project-kitchen-timeline');
        const details = toast(page).locator('.toast__body [data-toast-details-open]');
        await expect(details).toBeVisible();
        await expectReadableToast(page, width, ['Dismiss'], 256);
      });
    });
  }
}
