import { expect, test } from '@playwright/test';
import { seed } from './seed';

test('keeps the current pane and breadcrumb while a destination project is loading', async ({ page }) => {
  await seed('nested-projects');
  await page.goto('/projects/project-renovation');
  const paneTitle = page.locator('.project-header h1');
  const pathLabel = page.locator('[data-top-path] [aria-current="page"]');
  await expect(paneTitle).toHaveText('Home renovation');
  await expect(pathLabel).toHaveText('Home renovation');

  const deferred = () => {
    let resolve!: () => void;
    const promise = new Promise<void>((done) => { resolve = done; });
    return { promise, resolve };
  };
  const paused = deferred();
  const encountered = deferred();
  await page.route('**/api/projects/project-kitchen', async (route) => {
    encountered.resolve();
    await paused.promise;
    await route.continue();
  });
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('link', { name: 'Kitchen', exact: true }).click();
  try {
    await encountered.promise;
    await expect(paneTitle).toHaveText('Home renovation');
    await expect(pathLabel).toHaveText('Home renovation');
    await expect(page.locator('[data-project-loading]')).toHaveCount(0);
  } finally {
    paused.resolve();
  }
  await expect(paneTitle).toHaveText('Kitchen');
  await expect(pathLabel).toHaveText('Kitchen');
  await expect(page.locator('[data-top-path]').getByRole('link', { name: 'Home renovation' })).toBeVisible();
});

test('section shortcuts only add a history step when they open a different page', async ({ page }) => {
  await seed('nested-projects');
  const home = '/projects/project-renovation';
  const reflections = home + '/pages/reflections';
  await page.goto(home);
  const source = page.locator('[data-shortcut-open-source][href^="' + reflections + '#section-"]');
  await source.click();
  await expect(page).toHaveURL(new RegExp(reflections + '#section-'));
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(home + '$'));

  // Enter without a hash, then follow a section link in the same page.
  await page.locator('[data-reflections-elsewhere]').click();
  await expect(page).toHaveURL(new RegExp(reflections + '$'));
  await page.locator('[data-reflections-owner-link][href^="' + reflections + '#section-"]').first().click();
  await expect(page).toHaveURL(new RegExp(reflections + '#section-'));
  await page.locator('[data-page-back]').click();
  await expect(page).toHaveURL(new RegExp(home + '$'));
  await page.locator('[data-page-forward]').click();
  await expect(page).toHaveURL(new RegExp(reflections + '#section-'));
  await page.goBack();
  await expect(page).toHaveURL(new RegExp(home + '$'));
});
