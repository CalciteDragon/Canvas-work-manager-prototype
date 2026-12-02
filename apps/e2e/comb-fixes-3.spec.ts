import { expect, test, type Page } from '@playwright/test';
import { api, seed, setPageEnabled } from './seed';

/**
 * Slice 82.3: the comb fixes for links, archive and restore wording, names and visual weight. Each
 * journey reseeds first. J-numbers follow the plan (`docs/roadmap/active/82.3-comb-fixes-links-and-names.md`);
 * J9 is in `mcp.spec.ts`.
 */

const ROOT = 'project-renovation';
const RENOVATION = `/projects/${ROOT}`;
const KITCHEN = '/projects/project-kitchen';
const archivedRow = (page: Page, text: string) => page.locator('[data-archived-item]', { hasText: text });
const notice = (page: Page) => page.locator('[data-page-notice]');
const pencil = (page: Page) => page.locator('app-sidebar').getByRole('button', { name: 'Pages and workstreams', exact: true });

test.beforeEach(async ({ page }) => {
  await page.setViewportSize({ width: 1440, height: 900 });
});

test('J1: Archive origins lead to a live place', async ({ page }) => {
  await seed('nested-projects');
  // A reflection archived on the Reflections page, through the host API.
  await api.post('/api/reflections/reflection-renovation-general/archive', {});
  await page.goto(`${RENOVATION}/pages/archive`);

  // An archived section (the Markdown "Old attic notes") is the item itself, so its origin has no fragment and opens a clean page.
  const notes = page.locator('[data-archived-item][data-archived-id="section-project-renovation-archived-notes"] [data-archived-origin]');
  await expect(notes).toBeVisible();
  for (const href of await notes.locator('a').evaluateAll((links) => links.map((link) => link.getAttribute('href')))) {
    expect(href).not.toContain('#section-');
  }

  // A task in a live section keeps its fragment.
  const permit = archivedRow(page, 'Old permit copy').locator('[data-archived-origin] a').last();
  await expect(permit).toHaveAttribute('href', /#section-/);

  // The Reflections origin says "Reflections" and links its page.
  const reflection = archivedRow(page, 'Sequence matters').locator('[data-archived-origin]');
  await expect(reflection).toContainText('Home renovation › Reflections');
  await expect(reflection).not.toContainText('not rendered yet');
  await expect(reflection.getByRole('link', { name: 'Reflections', exact: true })).toHaveAttribute('href', `${RENOVATION}/pages/reflections`);

  await notes.locator('a').last().click();
  await expect(page).toHaveURL(new RegExp(`${RENOVATION}(/pages/home)?$`));
  await expect(page.locator('[data-section-canvas]')).toBeVisible();
  await expect(page.locator('[data-section-target-missing]')).toHaveCount(0);

  await page.goBack();
  await permit.click();
  await expect(page).toHaveURL(/#section-/);
  const target = decodeURIComponent(new URL(page.url()).hash.slice('#section-'.length));
  await expect(page.locator(`[data-section-id="${target}"]`).first()).toBeInViewport();
  await expect(page.locator('[data-section-target-missing]')).toHaveCount(0);
});

test('J2: a switched-off source says so, and every fallback notices', async ({ page }) => {
  await seed('nested-projects');
  await setPageEnabled(ROOT, 'reflections', false);
  await page.goto(`${RENOVATION}/pages/home`);
  const frame = page.locator('[data-shortcut-frame]').filter({ has: page.locator('[data-shortcut-source]', { hasText: 'Home renovation · Reflections' }) });
  const status = frame.locator('[role="status"]', { hasText: /^The Reflections page is switched off/ });
  await expect(status).toBeVisible();
  await expect(frame.locator('[data-shortcut-open-source]')).toHaveCount(0);
  await expect(frame).not.toContainText('Open the source to change it.');
  await expect(frame.locator('[data-shortcut-content]')).toBeVisible();

  // Switched on through the host API: the live frame brings Open source back.
  await setPageEnabled(ROOT, 'reflections', true);
  await expect(frame.locator('[data-shortcut-open-source]')).toBeVisible();
  await expect(status).toHaveCount(0);

  // An in-app navigation that falls back onto the page already shown still says why, every time.
  await setPageEnabled(ROOT, 'reflections', false);
  await expect(status).toBeVisible();
  const popTo = (path: string) => page.evaluate((url) => { history.pushState(null, '', url); dispatchEvent(new PopStateEvent('popstate', { state: null })); }, path);
  const sentence = 'The Reflections page is switched off for this project. Showing Home renovation instead.';
  await popTo(`${RENOVATION}/pages/reflections`);
  await expect(page).toHaveURL(`${RENOVATION}/pages/home`);
  await expect(notice(page)).toContainText(sentence);
  await notice(page).locator('[data-page-notice-dismiss]').click();
  await expect(notice(page)).toHaveCount(0);
  await popTo(`${RENOVATION}/pages/reflections`);
  await expect(page).toHaveURL(`${RENOVATION}/pages/home`);
  await expect(notice(page)).toContainText(sentence);

  // A typed workstream Archive URL says where Archive is.
  await page.goto('/projects/project-garden/pages/archive');
  await expect(page).toHaveURL('/projects/project-garden');
  await expect(notice(page)).toContainText('Archive is Home renovation’s');
});

test('J3: the root’s first page has one name in page settings and shortcut sources', async ({ page }) => {
  await seed('nested-projects');
  await page.goto(KITCHEN);
  await pencil(page).click();
  await page.getByRole('menuitem', { name: 'Pages of Home renovation…', exact: true }).click();
  const settings = page.locator('[data-project-page-manager]');
  const required = settings.locator('[data-page-toggle-kind="home"]');
  await expect(required.locator('span')).toHaveText('Home renovation');
  await expect(required).toContainText('Required');
  await expect(settings.getByRole('checkbox', { name: 'Home renovation is required', exact: true })).toBeVisible();
  for (const text of await settings.locator('[data-page-toggle-kind] > span').allTextContents()) expect(text.trim()).not.toBe('Home');
  await expect(settings.getByRole('checkbox', { name: 'Show Archive in navigation', exact: true })).toBeVisible();
  await expect(settings.getByText('Archive stays open from More › Open archive.')).toBeVisible();
  await expect(settings.getByRole('checkbox', { name: 'Show Reflections page', exact: true })).toBeVisible();
  await page.keyboard.press('Escape');

  await page.getByRole('button', { name: 'Add a section', exact: true }).first().click();
  await page.getByRole('button', { name: /^(Add shortcut|Shortcut)$/ }).click();
  const picker = page.locator('[data-shortcut-source-group]').first();
  await expect(picker).toBeVisible();
  await expect(page.locator('[data-shortcut-location]', { hasText: /^\s*Home renovation\s*$/ })).toHaveCount(1);
  for (const text of await page.locator('[data-shortcut-location]').allTextContents()) expect(text).not.toContain('· Home');
  for (const name of await page.locator('[data-shortcut-add]').evaluateAll((buttons) => buttons.map((button) => button.getAttribute('aria-label') ?? ''))) {
    expect(name).not.toContain('· Home');
  }
});

