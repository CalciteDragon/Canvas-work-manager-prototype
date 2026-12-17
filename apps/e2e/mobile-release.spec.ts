import { expect, test } from '@playwright/test';
import { api, seed } from './seed';

test.use({ isMobile: true, hasTouch: true, deviceScaleFactor: 2 });

test('narrow touch shell stays within the screen and exposes navigation and editing controls', async ({ page }) => {
  await seed('nested-projects');
  const root = '/projects/project-renovation';
  const title = 'Japan in Spring | Vacation Demo with a long planning title';
  await api.patch('/api/projects/project-renovation', { name: title });
  await page.setViewportSize({ width: 320, height: 720 });
  await page.goto(root);
  const nav = page.getByRole('navigation', { name: 'Workspace' });
  const noHorizontalOverflow = () => expect.poll(async () => page.evaluate(() => ({
    viewport: document.documentElement.clientWidth,
    document: document.documentElement.scrollWidth,
  }))).toEqual({ viewport: 320, document: 320 });
  await expect(page.locator('[data-top-path] [aria-current="page"]')).toHaveText(title);
  await noHorizontalOverflow();

  await page.locator('[data-shell-menu]').tap();
  await expect(nav).toBeVisible();
  await nav.getByRole('link', { name: 'Kitchen', exact: true }).tap();
  await expect(page.locator('[data-top-path] [aria-current="page"]')).toHaveText('Kitchen');
  await expect(nav).not.toBeVisible();
  const parent = page.locator('[data-top-path]').getByRole('link', { name: title, exact: true });
  expect((await parent.boundingBox())?.height).toBeGreaterThanOrEqual(44);
  await noHorizontalOverflow();

  await page.locator('[data-page-back]').tap();
  await expect(page).toHaveURL(new RegExp(root + '$'));
  await noHorizontalOverflow();

  const canvas = page.locator('[data-section-canvas]');
  await expect(canvas).toHaveClass(/section-canvas--flow/);
  await expect(canvas.getByRole('slider')).toHaveCount(0);
  const grip = canvas.locator('[data-section-drag-handle]').first();
  const collapse = canvas.locator('[data-section-collapse]').first();
  for (const target of [grip, collapse, page.locator('[data-page-back]'), page.locator('[data-page-forward]')]) {
    await expect(target).toBeVisible();
    const rect = await target.boundingBox();
    expect(rect?.width).toBeGreaterThanOrEqual(44);
    expect(rect?.height).toBeGreaterThanOrEqual(44);
  }
  await expect(grip).toHaveCSS('opacity', '1');
  const prior = await collapse.getAttribute('aria-expanded');
  await collapse.tap();
  await expect(collapse).toHaveAttribute('aria-expanded', prior === 'true' ? 'false' : 'true');
  await collapse.tap();
  await expect(collapse).toHaveAttribute('aria-expanded', prior!);
  await canvas.locator('[data-insertion-point-button]').first().tap();
  await expect(page.getByRole('dialog', { name: /add a? section/i })).toBeVisible();
});
