import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { configureContext } from './isolation';
import { api, seed, setClock, setPageEnabled } from '../seed';
import { SEED_NOW } from './matrix';

/**
 * Slice 82.3's evidence (Capture scope): the nine runtime contexts, light at 1440 and dark at 375
 * (`legacy-attic-tree` at 1440 only: the tree is in the drawer at 375), run once with
 * `UX_BEFORE=a131e37` against the baseline build and once against HEAD, and the core tasks. Fixtures
 * are made by using the app, the host API or a routed failure, never by editing seeds. `UX_FIX` selects
 * `contexts` or `tasks` (both when unset); `UX_FIX_MATCH` reruns a subset of contexts.
 */
const commit = process.env['UX_BEFORE'] || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const before = Boolean(process.env['UX_BEFORE']);
const out = resolve('ux-output', commit);
const only = process.env['UX_FIX'];

type Context = {
  id: string; seed: string; route: string; widths?: readonly number[];
  arrange?(): Promise<void>;
  act?(page: Page, width: number): Promise<void>;
};

const PANELS = [['light', 1440], ['dark', 375]] as const;
const phone = (width: number) => width < 768;
const WEB = 'http://localhost:4200';
const ROOT = 'project-renovation';
const KITCHEN = 'project-kitchen';
const CABINETS = 'project-cabinets';
const GARDEN = 'project-garden';
const settle = async (page: Page) => { await page.waitForLoadState('networkidle').catch(() => undefined); await page.waitForTimeout(400); };
const toast = (page: Page) => page.locator('[data-toast]:popover-open');
const cascadeRoot = () => api.patch(`/api/projects/${ROOT}`, { status: 'archived', archiveWorkstreamIds: [KITCHEN, CABINETS, GARDEN] });

const CONTEXTS: Context[] = [
  { id: 'shortcut-source-off', seed: 'nested-projects', route: `/projects/${ROOT}/pages/home`,
    arrange: async () => { await setPageEnabled(ROOT, 'reflections', false); },
    act: async page => {
      await page.locator('[data-shortcut-frame]').first().waitFor();
      const frame = page.locator('[data-shortcut-frame]').filter({ has: page.locator('[data-shortcut-source]', { hasText: 'Home renovation · Reflections' }) });
      await frame.scrollIntoViewIfNeeded();
      await settle(page);
    } },
  { id: 'undo-refusal-details', seed: 'nested-projects', route: `/projects/${ROOT}/pages/archive`,
    act: async page => {
      await page.locator('[data-archived-item][data-archived-id="project-legacy"] [data-restore-action]').click();
      await expect(toast(page)).toBeVisible();
      // After Slice 82.3 R4.2 Legacy shelving comes back with the attic, so a workstream added since blocks Undo.
      if (!before) await api.post('/api/projects', { workspaceId: 'workspace-demo', kind: 'subproject', parentProjectId: 'project-legacy', name: 'Old boxes' });
      await page.goto(WEB + '/projects/project-legacy', { waitUntil: 'load' });
      await page.waitForLoadState('networkidle');
      const undo = page.locator('[data-history-undo]').first();
      await expect(undo).toHaveAttribute('aria-label', /^Undo: /);
      await undo.click();
      await page.locator('[data-toast]:popover-open [data-toast-details-open]').click();
      await page.locator('dialog[data-toast-details][open]').waitFor();
      await settle(page);
    } },
  { id: 'settings-restore-toast', seed: 'nested-projects', route: '/settings/archived-projects',
    arrange: async () => { await api.patch(`/api/projects/${GARDEN}`, { status: 'archived' }); },
    act: async page => {
      await page.locator(`[data-archived-project][data-project-id="${GARDEN}"] [data-restore-action]`).click();
      await expect(toast(page)).toBeVisible();
      await settle(page);
    } },
  { id: 'cascade-restore-toast', seed: 'nested-projects', route: `/projects/${ROOT}/pages/archive`,
    arrange: async () => { await api.patch(`/api/projects/${KITCHEN}`, { status: 'archived', archiveWorkstreamIds: [CABINETS] }); },
    act: async page => {
      await page.locator(`[data-archived-item][data-archived-id="${KITCHEN}"] [data-restore-action]`).click();
      await expect(toast(page)).toBeVisible();
      await settle(page);
    } },
  { id: 'marked-banner', seed: 'nested-projects', route: `/projects/${CABINETS}`, arrange: async () => { await cascadeRoot(); },
    act: async page => { await expect(page.locator('app-archived-banner')).toBeVisible(); await settle(page); } },
  { id: 'archived-todos', seed: 'nested-projects', route: `/projects/${ROOT}/pages/todos`, arrange: async () => { await cascadeRoot(); },
    act: async page => { await expect(page.locator('app-todos-page')).toContainText('Restore to view'); await settle(page); } },
  { id: 'late-refusal', seed: 'nested-projects', route: `/projects/${KITCHEN}`,
    act: async page => {
      await page.route(url => url.pathname === '/prototype/events', live => live.abort());
      await page.reload({ waitUntil: 'load' });
      await page.waitForLoadState('networkidle');
      await page.getByRole('button', { name: /^More (project|workstream) actions$/ }).click();
      await page.getByRole('menuitem', { name: /^Archive (project|workstream)…$/ }).click();
      await expect(page.locator('[data-project-archive-confirm]')).toBeVisible();
      await api.post('/api/projects', { workspaceId: 'workspace-demo', kind: 'subproject', parentProjectId: KITCHEN, name: 'Late drawers' });
      await page.locator('[data-project-archive-confirm-yes]').click();
      await expect(page.locator('[data-project-write-error]')).toBeVisible();
      await settle(page);
    } },
  // Before: the attic archived and Legacy shelving stranded live under it. After (R4.2): the shelving is
  // archived with the attic, so the context restores the attic and the tree draws the shelving live under it.
  { id: 'legacy-attic-tree', seed: 'nested-projects', route: '/projects/project-legacy', widths: [1440],
    arrange: async () => { if (!before) await api.patch('/api/projects/project-legacy', { status: 'active' }); },
    act: async page => { await expect(page.locator('h1[data-project-name]')).toBeVisible(); await settle(page); } },
  { id: 'workstream-archive-url', seed: 'nested-projects', route: `/projects/${GARDEN}/pages/archive`,
    act: async page => { await expect(page.locator('[data-page-notice]')).toBeVisible(); await settle(page); } },
];

/** What each context's records name: notices, shortcut frames, toasts and their details, banners, the tree and errors. */
function probe() {
  const text = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 400) || null;
  const name = (e: Element | null) => {
    if (!e) return null;
    const copy = e.cloneNode(true) as Element;
    copy.querySelectorAll('[aria-hidden="true"]').forEach(icon => icon.remove());
    return (e.getAttribute('aria-label') || copy.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  };
  const active = document.activeElement;
  const toast = document.querySelector('[data-toast]:popover-open');
  const details = document.querySelector('dialog[data-toast-details][open]');
  return {
    url: location.pathname + location.search + location.hash,
    focus: active && active !== document.body ? { name: name(active), tag: active.tagName } : null,
    notice: text(document.querySelector('[data-page-notice]')),
    shortcuts: [...document.querySelectorAll('[data-shortcut-frame]')].map(f => ({
      title: text(f.querySelector('[data-shortcut-title]')), source: text(f.querySelector('[data-shortcut-source]')),
      readOnly: text(f.querySelector('[data-shortcut-read-only]')),
      status: [...f.querySelectorAll('[role="status"]')].map(s => text(s)),
      openSource: [...f.querySelectorAll('[data-shortcut-open-source]')].map(a => a.getAttribute('href')),
    })),
    toast: toast ? { message: text(toast.querySelector('.toast__message')), actions: [...toast.querySelectorAll('a, button')].map(b => name(b)) } : null,
    details: details ? { text: text(details), items: [...details.querySelectorAll('li')].map(li => text(li)) } : null,
    banner: (() => {
      const b = document.querySelector('app-archived-banner');
      return b ? { sentence: text(b.querySelector('[data-archived-sentence]')), buttons: [...b.querySelectorAll('button')].map(x => ({ text: text(x), name: name(x) })) } : null;
    })(),
    todos: text(document.querySelector('app-todos-page')),
    writeError: text(document.querySelector('[data-project-write-error]')),
    undo: [...document.querySelectorAll('[data-history-undo]')].map(e => e.getAttribute('aria-label')),
    tree: [...document.querySelectorAll('app-sidebar a, app-sidebar [aria-expanded]')].map(e => ({ name: name(e), expanded: e.getAttribute('aria-expanded'), current: e.getAttribute('aria-current') })),
    overflow: { document: document.documentElement.scrollWidth, viewport: innerWidth },
  };
}

test('comb fixes 3 runtime contexts', async ({ browser }) => {
  test.skip(only === 'tasks');
  await mkdir(out, { recursive: true });
  const match = process.env['UX_FIX_MATCH'];
  const file = resolve(out, 'comb-fixes-3-contexts.json');
  const entries: Record<string, unknown>[] = match ? await readFile(file, 'utf8').then(s => JSON.parse(s).entries).catch(() => []) : [];
  const key = (e: Record<string, unknown>) => [e['context'], e['theme'], e['width']].join('|');
  for (const fixture of CONTEXTS) for (const [theme, width] of PANELS) {
    if (fixture.widths && !fixture.widths.includes(width)) continue;
    if (match && !new RegExp(match).test([fixture.id, theme, width].join('|'))) continue;
    const entry: Record<string, unknown> = { context: fixture.id, theme, width, route: fixture.route };
    const consoleErrors: string[] = [];
    await seed(fixture.seed); await setClock(SEED_NOW);
    await fixture.arrange?.();
    const context = await browser.newContext({ viewport: { width, height: phone(width) ? 812 : 900 }, hasTouch: phone(width), isMobile: phone(width), colorScheme: theme, timezoneId: 'UTC', locale: 'en-US', reducedMotion: 'reduce' });
    await configureContext(context);
    const page = await context.newPage();
    await page.clock.install({ time: new Date(SEED_NOW) });
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => consoleErrors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    try {
      await page.goto(WEB + fixture.route, { waitUntil: 'load' });
      await page.waitForLoadState('networkidle');
      const toggle = page.getByRole('button', { name: `Switch to the ${theme} theme` });
      if (await page.locator('html').getAttribute('data-theme') !== theme && await toggle.count()) await toggle.click();
      await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;caret-color:transparent!important}' });
      await fixture.act?.(page, width);
      entry['screenshot'] = `comb-fixes-3-${fixture.id}-${theme}-${width}.png`;
      // Viewport, not full page: what is in view with the state is the evidence.
      await page.screenshot({ path: resolve(out, String(entry['screenshot'])) });
      Object.assign(entry, await page.evaluate(probe));
      const scan = await new AxeBuilder({ page }).options({ rules: { 'target-size': { enabled: true } } }).analyze();
      entry['axe'] = { violations: scan.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.map(n => n.target) })) };
    } catch (error) { entry['error'] = String(error); }
    finally {
      entry['consoleErrors'] = consoleErrors;
      const prior = entries.findIndex(e => key(e) === key(entry)); if (prior >= 0) entries.splice(prior, 1); entries.push(entry);
      await context.close();
      await writeFile(file, JSON.stringify({ commit, before, entries }, null, 2));
    }
    console.log(`${entry['error'] ? 'error' : 'captured'}: ${key(entry)}${entry['error'] ? ' — ' + String(entry['error']).slice(0, 300) : ''}`);
  }
  expect(entries.filter(e => e['error']).map(e => `${key(e)}: ${String(e['error'])}`), 'all contexts captured').toEqual([]);
});

test('comb fixes 3 core tasks', async ({ browser }) => {
  test.skip(only === 'contexts');
  // The rig sets `UX_BEFORE_TREE`, so `tasks.ts` uses the tree's controls on the `a131e37` baseline too.
  const { runCoreTasks } = await import('./tasks');
  await runCoreTasks(browser, resolve(out, 'tasks'));
  const tasks: { id: string; status: string; clicks: number; steps: { action: string; status: string }[] }[] = JSON.parse(await readFile(resolve(out, 'tasks/tasks.json'), 'utf8'));
  await writeFile(resolve(out, 'comb-fixes-3-verification.json'), JSON.stringify({ commit, before, tasks }, null, 2));
  const knownDeadEnd = (t: (typeof tasks)[number]) => t.id === 'T10' && t.steps.filter(s => s.status === 'blocked').map(s => s.action).join() === 'Find Connect agent control';
  expect(tasks.filter(t => t.status !== 'completed' && !knownDeadEnd(t)).map(t => t.id), 'core tasks complete').toEqual([]);
});
