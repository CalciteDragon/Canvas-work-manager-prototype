import { expect, test, type Page } from '@playwright/test';
import type { Project, WorkspaceId } from '@cwm/contracts';
import { api, createProject, seed, setClock } from './seed';
import { redoFromHeader, undoFromHeader } from './history-controls';

const NOW = '2026-09-15T12:00:00.000Z';
const projectFixture = async () => {
  await seed('empty'); await setClock(NOW);
  const { workspace } = await api.get<{ workspace: { id: WorkspaceId } }>('/api/me');
  const root = await createProject({ workspaceId: workspace.id, kind: 'root', name: 'Emoji demo', icon: '🌱' });
  return { root, workspace };
};
const headerIcon = (page: Page) => page.locator('app-project-header [data-project-icon]');
const rootIcon = (page: Page, id: string) => page.locator(`[data-project-id="${id}"] a[data-project] .tree-icon`);
const savedIcon = async (id: string) => (await api.get<Project>(`/api/projects/${id}`)).icon;
const details = (page: Page) => page.locator('dialog[open][data-project-details-dialog]');
const opener = (page: Page) => details(page).locator('[data-emoji-picker-open]');
const search = (page: Page) => details(page).locator('[data-emoji-search]');
const select = (page: Page, label: string) => details(page).locator(`[data-emoji-choice][aria-label="${label}"]`);
const save = (page: Page) => details(page).locator('[data-project-details-save]');
const openDetails = async (page: Page, touch = false) => {
  const more = page.locator('[data-project-more]');
  const edit = page.locator('[data-project-edit-details]');
  if (touch) { await more.tap(); await edit.tap(); }
  else { await more.click(); await edit.click(); }
  await expect(details(page)).toBeVisible();
  await expect(details(page).locator('[data-project-rename-input]')).toBeFocused();
};

test('desktop picker changes only the draft until Save, updates header/sidebar, reloads, undoes and clears', async ({ page }) => {
  const { root } = await projectFixture();
  const history = () => api.get<{ revision: number }>(`/api/projects/${root.id}/history`);
  const before = await history();
  await page.goto(`/projects/${root.id}`);
  await expect(headerIcon(page)).toHaveText('🌱');
  await openDetails(page);
  await opener(page).click();
  await expect(search(page)).toBeFocused();
  await search(page).fill('rocket');
  await expect(details(page).locator('[data-emoji-choice]')).toHaveCount(1);
  await select(page, 'Rocket').click();
  await expect(opener(page)).toContainText('🚀');
  await expect(opener(page)).toBeFocused();
  expect(await savedIcon(root.id)).toBe('🌱');
  expect((await history()).revision).toBe(before.revision);
  await save(page).click();
  await expect(details(page)).toHaveCount(0);
  await expect(headerIcon(page)).toHaveText('🚀');
  await expect(rootIcon(page, root.id)).toHaveText('🚀');
  expect(await savedIcon(root.id)).toBe('🚀');
  expect((await history()).revision).toBe(before.revision + 1);
  await page.reload();
  await expect(headerIcon(page)).toHaveText('🚀');
  await expect(rootIcon(page, root.id)).toHaveText('🚀');
  const label = 'Changed the icon of "Emoji demo"';
  expect((await undoFromHeader(page, label)).response.status()).toBe(200);
  await expect(headerIcon(page)).toHaveText('🌱');
  await expect(rootIcon(page, root.id)).toHaveText('🌱');
  expect(await savedIcon(root.id)).toBe('🌱');
  expect((await redoFromHeader(page, label)).response.status()).toBe(200);
  await expect(headerIcon(page)).toHaveText('🚀');
  await expect(rootIcon(page, root.id)).toHaveText('🚀');
  await openDetails(page); await opener(page).click();
  await details(page).locator('[data-emoji-default]').click();
  await expect(opener(page)).toContainText('📁');
  await save(page).click();
  await expect(headerIcon(page)).toHaveText('📁');
  await expect(rootIcon(page, root.id)).toHaveCount(0); // existing root-sidebar fallback is no explicit glyph
  expect(await savedIcon(root.id)).toBeUndefined();
});

test('keyboard, cancel and save failure preserve the exact draft and do not write early', async ({ page }) => {
  const { root } = await projectFixture();
  const route = `**/api/projects/${root.id}`;
  const patches: unknown[] = [];
  page.on('request', (request) => {
    if (request.method() === 'PATCH' && request.url().endsWith(`/api/projects/${root.id}`)) patches.push(request.postDataJSON());
  });
  await page.goto(`/projects/${root.id}`); await openDetails(page); await opener(page).click();
  await search(page).fill('rocket'); await search(page).press('Enter');
  await expect(details(page).locator('[data-emoji-panel]')).toBeVisible();
  expect(patches).toHaveLength(0);
  await search(page).press('Escape');
  await expect(details(page).locator('[data-emoji-panel]')).toHaveCount(0);
  await expect(opener(page)).toBeFocused();
  await opener(page).click();
  await details(page).locator('[data-emoji-custom]').fill('not emoji');
  await details(page).locator('[data-emoji-custom]').press('Enter');
  await expect(details(page).locator('[data-emoji-custom-error]')).toBeVisible();
  await details(page).locator('[data-emoji-custom]').fill('👩🏽‍💻');
  await details(page).locator('[data-emoji-custom]').press('Enter');
  await expect(opener(page)).toContainText('👩🏽‍💻');
  await details(page).locator('[data-project-details-cancel]').click();
  await expect(details(page).locator('[data-project-discard-confirm]')).toBeVisible();
  await details(page).locator('[data-project-keep-editing]').click();
  expect(patches).toHaveLength(0);
  await page.route(route, async (r) => r.request().method() === 'PATCH'
    ? r.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'busy', message: 'Synthetic icon refusal' }) })
    : r.continue());
  await save(page).click();
  await expect(details(page).locator('[data-project-details-error]')).toContainText('Couldn’t change the icon');
  await expect(opener(page)).toContainText('👩🏽‍💻');
  await expect(headerIcon(page)).toHaveText('🌱');
  expect(await savedIcon(root.id)).toBe('🌱');
  await page.unroute(route); await save(page).click();
  await expect(details(page)).toHaveCount(0);
  await expect(headerIcon(page)).toHaveText('👩🏽‍💻');
  await expect(rootIcon(page, root.id)).toHaveText('👩🏽‍💻');
  expect(await savedIcon(root.id)).toBe('👩🏽‍💻');
  expect(patches).toEqual([{ icon: '👩🏽‍💻' }, { icon: '👩🏽‍💻' }]);
});

test('user-created page and work items change their own existing icon, not their parent or app navigation', async ({ page }) => {
  const { root, workspace } = await projectFixture();
  const child = await createProject({ workspaceId: workspace.id, kind: 'subproject', basePage: true, parentProjectId: root.id, name: 'Demo page' });
  const work = await createProject({ workspaceId: workspace.id, kind: 'subproject', parentProjectId: root.id, name: 'Demo work item' });
  for (const [owner, fallback, label, glyph] of [[child, '📄', 'Artist palette', '🎨'], [work, '🧩', 'Video game', '🎮']] as const) {
    await page.goto(`/projects/${owner.id}`);
    await expect(headerIcon(page)).toHaveText(fallback);
    await openDetails(page);
    await expect(opener(page)).toContainText(fallback);
    await opener(page).click(); await select(page, label).click();
    expect(await savedIcon(owner.id)).toBeUndefined();
    await save(page).click();
    await expect(headerIcon(page)).toHaveText(glyph);
    const sidebar = page.locator('app-sidebar a').filter({ hasText: owner.name }).locator('.tree-icon');
    await expect(sidebar).toHaveText(glyph);
    expect(await savedIcon(owner.id)).toBe(glyph);
    expect(await savedIcon(root.id)).toBe('🌱');
    await page.reload(); await expect(headerIcon(page)).toHaveText(glyph);
  }
  await expect(rootIcon(page, root.id)).toHaveText('🌱');
});

test.describe('touch phone', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  test('actual swipe scrolls the bounded palette, reveals the last tap target and commits the chosen emoji', async ({ page }) => {
    const { root } = await projectFixture();
    await page.goto(`/projects/${root.id}`); await openDetails(page, true);
    await opener(page).tap();
    const list = details(page).locator('[data-emoji-list]');
    await list.scrollIntoViewIfNeeded();
    const measure = () => list.evaluate((el) => {
      const target = el.querySelector<HTMLElement>('[aria-label="Wrapped gift"]')!;
      const r = el.getBoundingClientRect(), t = target.getBoundingClientRect();
      const supported = t.top >= r.top && t.bottom <= r.bottom && t.top >= 0 && t.bottom <= innerHeight;
      return { scrollTop: el.scrollTop, clientHeight: el.clientHeight, scrollHeight: el.scrollHeight,
        targetVisible: supported, targetHit: supported && target.contains(document.elementFromPoint(t.x + t.width/2, t.y + t.height/2)),
        width: t.width, height: t.height, x: r.x, y: r.y, bottom: r.bottom,
      };
    });
    const before = await measure();
    expect(before.scrollHeight).toBeGreaterThan(before.clientHeight);
    expect(before.targetVisible).toBe(false);
    const session = await page.context().newCDPSession(page);
    for (let i=0; i<12; i++) {
      const r = await measure();
      if (r.targetVisible && r.targetHit) break;
      const x = r.x + 110, start = Math.min(r.bottom - 18, 780), end = Math.max(r.y + 15, 10);
      expect(start - end).toBeGreaterThan(60);
      await session.send('Input.dispatchTouchEvent', { type:'touchStart', touchPoints:[{x,y:start}] });
      for (let j=1; j<=8; j++) {
        await session.send('Input.dispatchTouchEvent', { type:'touchMove', touchPoints:[{x,y:start+(end-start)*j/8}] });
        await page.waitForTimeout(15);
      }
      await session.send('Input.dispatchTouchEvent', { type:'touchEnd', touchPoints:[] });
      await page.waitForTimeout(200);
    }
    const after = await measure();
    expect(after.scrollTop).toBeGreaterThan(before.scrollTop);
    expect(after.targetVisible).toBe(true); expect(after.targetHit).toBe(true);
    expect(after.width).toBeGreaterThanOrEqual(44); expect(after.height).toBeGreaterThanOrEqual(44);
    const dialog = (await details(page).boundingBox())!;
    expect(dialog.x).toBeGreaterThanOrEqual(0); expect(dialog.x + dialog.width).toBeLessThanOrEqual(375);
    expect(dialog.y).toBeGreaterThanOrEqual(0); expect(dialog.y + dialog.height).toBeLessThanOrEqual(812);
    expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
    await select(page, 'Wrapped gift').tap();
    await expect(opener(page)).toContainText('🎁');
    expect(await savedIcon(root.id)).toBe('🌱');
    await save(page).tap();
    await expect(details(page)).toHaveCount(0);
    await expect(headerIcon(page)).toHaveText('🎁');
    await page.locator('[data-shell-menu]').tap();
    await expect(rootIcon(page, root.id)).toHaveText('🎁');
    expect(await savedIcon(root.id)).toBe('🎁');
    await page.reload(); await expect(headerIcon(page)).toHaveText('🎁');
  });
});
