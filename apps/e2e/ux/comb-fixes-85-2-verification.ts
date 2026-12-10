import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { configureContext } from './isolation';
import { api, createProject, seed, setClock } from '../seed';
import { SEED_NOW } from './matrix';

/**
 * Slice 85.2's evidence (Capture scope): the new runtime contexts and L4-003's reproduction with a `conflict`
 * and a `rule_violation` 409 (Open question 3 (b)), and the core tasks, run once with `UX_BEFORE=c1b969f`
 * against the baseline build and once against HEAD. Fixtures are made by using the app or the host API, never
 * by editing seeds. `UX_FIX` selects `contexts` or `tasks` (both when unset); `UX_FIX_MATCH` reruns a subset
 * of contexts.
 */
const commit = process.env['UX_BEFORE'] || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const before = Boolean(process.env['UX_BEFORE']);
const out = resolve('ux-output', commit);
const only = process.env['UX_FIX'];

type Panel = readonly [theme: 'light' | 'dark', width: number, height?: number];
type Context = {
  id: string; seed: string; route: string; panels?: readonly Panel[];
  /** Host-side fixture; a returned path replaces `route`. */
  arrange?(): Promise<string | void>;
  act?(page: Page, width: number): Promise<Record<string, unknown> | void>;
};

const PANELS: readonly Panel[] = [['light', 1440], ['dark', 375]];
const phone = (width: number) => width < 768;
const WEB = 'http://localhost:4200';
const KITCHEN = 'project-kitchen';
const text = (s: string | null | undefined) => (s ?? '').replace(/\s+/g, ' ').trim();
const settle = async (page: Page) => { await page.waitForLoadState('networkidle').catch(() => undefined); await page.waitForTimeout(400); };
/** On a phone the sidebar is in the drawer, shown only once Menu is pressed. */
const openSidebar = async (page: Page, width: number) => {
  if (!phone(width)) return;
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  if (await menu.isVisible()) await menu.click();
  await page.locator('app-sidebar').first().waitFor();
  await page.waitForTimeout(300);
};

/** Every visible tree row: its name, nesting depth, where its text starts and its trailing marks' right edges. */
const treeRows = (page: Page) => page.evaluate(() => {
  const textX = (e: Element) => {
    const walker = document.createTreeWalker(e, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.textContent ?? '').trim() && !(n.parentElement?.closest('[aria-hidden="true"], .visually-hidden')) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT });
    const node = walker.nextNode();
    if (!node) return null;
    const range = document.createRange(); range.selectNodeContents(node);
    return Math.round(range.getBoundingClientRect().x * 10) / 10;
  };
  const visible = (e: Element) => { const b = e.getBoundingClientRect(); return b.width > 0 && b.height > 0; };
  const sidebar = document.querySelector('app-sidebar');
  if (!sidebar) return [];
  return [...sidebar.querySelectorAll('[data-nav-root], [data-nav-page], [data-nav-work]')].filter(visible).map(link => {
    const li = link.closest('li');
    const row = link.closest('.tree-row') ?? link;
    const done = link.querySelector('[aria-label="Completed"]');
    const disclosure = row.querySelector('[data-nav-disclosure]');
    return {
      kind: link.hasAttribute('data-nav-root') ? 'root' : link.hasAttribute('data-nav-page') ? 'page' : 'work',
      name: (link.querySelector('.name')?.textContent ?? link.textContent ?? '').replace(/\s+/g, ' ').trim(),
      depth: li ? (() => { let d = 0; for (let n = li.parentElement; n && n !== sidebar; n = n.parentElement) if (n.matches('ul.tree-children')) d++; return d; })() : 0,
      textX: textX(link), current: link.getAttribute('aria-current'),
      doneRight: done ? Math.round(done.getBoundingClientRect().right) : null,
      disclosureRight: disclosure ? Math.round(disclosure.getBoundingClientRect().right) : null,
    };
  });
});

/** Add a section and answer its POST with a faked 409 of `code` (L4-003's repro); read the dialog's alert. */
const refusedWith = (code: 'conflict' | 'rule_violation', message: string) => async (page: Page) => {
  await page.route('**/api/projects/*/sections', route => route.request().method() === 'POST'
    ? route.fulfill({ status: 409, contentType: 'application/json', body: JSON.stringify({ error: code, message }) }) : route.fallback());
  await page.getByRole('button', { name: 'Add a section', exact: true }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.getByRole('button', { name: 'Create', exact: true }).click();
  const alert = dialog.getByRole('alert').first();
  await expect(alert).toBeVisible();
  await settle(page);
  return { code, alert: text(await alert.textContent()),
    buttons: await dialog.getByRole('button').evaluateAll(bs => bs.filter(b => (b as HTMLElement).offsetParent).map(b => (b.getAttribute('aria-label') || b.textContent || '').replace(/\s+/g, ' ').trim())) };
};

const CONTEXTS: Context[] = [
  // R11 (L1-014, L7-001, L1-015): Level 1 to Level 5 under Cabinets, the deepest current so its path is open.
  { id: 'tree-at-depth', seed: 'nested-projects', route: '/projects/project-cabinets',
    arrange: async () => {
      const { workspace } = await api.get<{ workspace: { id: string } }>('/api/me');
      let parent = 'project-cabinets';
      for (let level = 1; level <= 5; level++) parent = (await createProject({ workspaceId: workspace.id, kind: 'subproject', parentProjectId: parent, name: `Level ${level}` } as never)).id;
      return `/projects/${parent}`;
    },
    act: async (page, width) => {
      await openSidebar(page, width);
      await settle(page);
      return { rows: await treeRows(page) };
    } },
  // C5 (W1-011, W4-003): remove Kitchen's first section, then press the toast's Undo; the toast's words after.
  { id: 'undo-removal-feedback', seed: 'nested-projects', route: `/projects/${KITCHEN}`,
    act: async page => {
      const menu = page.locator('main [data-section-item] [data-section-menu-open]').first();
      if (await menu.count() && await menu.isVisible()) {
        await menu.click();
        await page.locator('[data-section-menu]:popover-open [data-section-menu-item="remove"]').click();
      } else await page.getByRole('button', { name: /^Remove section / }).first().click();
      const toast = page.locator('[data-toast][data-toast-open]');
      await expect(toast).toBeVisible();
      const removed = text(await toast.locator('.toast__message').textContent());
      await toast.getByRole('button', { name: 'Undo', exact: true }).click();
      await expect(toast.locator('.toast__message')).not.toHaveText(removed);
      await settle(page);
      return { removed, undone: text(await toast.locator('.toast__message').textContent()) };
    } },
  // R20 (L4-001) at 1440: Kitchen's read fails after a click in Home renovation's tree.
  { id: 'project-failed-from-tree', seed: 'nested-projects', route: '/projects/project-renovation', panels: [['light', 1440], ['dark', 1440]],
    act: async page => {
      const link = page.locator(`app-sidebar [data-nav-work-id="${KITCHEN}"] > .tree-row [data-nav-work]`);
      await link.waitFor();
      const rowsBefore = await treeRows(page);
      await page.route(`**/api/projects/${KITCHEN}`, route => route.request().method() === 'GET'
        ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'internal_error', message: 'Audit: project read failed' }) }) : route.fallback());
      await link.click();
      await expect(page.locator('[data-project-error]')).toBeVisible();
      await settle(page);
      return { rowsBefore, url: new URL(page.url()).pathname,
        heading: text(await page.locator('main h1, main h2').first().textContent()),
        failure: text(await page.locator('[data-project-error]').textContent()),
        // R20's parent line sits under the heading, outside the failure region.
        within: text(await page.locator('[data-project-failure-within]').textContent().catch(() => null)),
        title: await page.title(),
        rootLevel: await page.locator('app-sidebar [data-nav-root-level]').count(),
        actions: await page.locator('app-sidebar [data-nav-actions] button').evaluateAll(bs => bs.map(b => (b.getAttribute('aria-label') || b.textContent || '').replace(/\s+/g, ' ').trim())),
        rows: await treeRows(page) };
    } },
  // C2 (W1-016, W2-010, W3-004, W4-002): the 82.1 `task-arrival` context, re-taken.
  { id: 'task-arrival', seed: 'overdue-chaos', route: '/app',
    act: async page => {
      const link = page.locator('app-dashboard-widget-frame', { has: page.locator('[data-widget-title]:text-is("Today")') })
        .getByRole('link', { name: 'Notify stakeholders', exact: true }).first();
      await link.click();
      await expect(page).toHaveURL(/#section-/);
      await settle(page);
      const row = page.locator('[data-task-row][data-task-arrived]').first();
      // A row's tool another element covers (the dark 375 baseline's axe `target-size`): what covers it.
      const obscured = await page.evaluate(() => [...document.querySelectorAll('[data-task-row] button')].flatMap(b => {
        const r = b.getBoundingClientRect();
        if (!r.width || r.bottom < 0 || r.top > innerHeight) return [];
        const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
        if (!top || b.contains(top)) return [];
        const cover = top.closest('[class]');
        return [{ button: b.getAttribute('aria-label'), top: Math.round(r.top), bottom: Math.round(r.bottom), by: cover ? `${cover.tagName.toLowerCase()}.${[...cover.classList].join('.')}` : top.tagName }];
      }));
      return { arrived: await row.count(), obscured, row: text(await row.textContent().catch(() => null)),
        title: text(await row.locator('[data-task-title]').textContent().catch(() => null)) };
    } },
  // C3 (W4-011, L3-019): Cursor holds Modify tasks without Read tasks.
  { id: 'agent-modify-without-read', seed: 'agent-heavy', route: '/settings/agents',
    arrange: async () => { await api.patch('/api/agent-connections/agent-cursor', { permissions: ['projects.read', 'tasks.write'] }); },
    act: async page => {
      const card = page.locator('app-agent-connections-page article, app-agent-connections-page li').filter({ hasText: 'Cursor' }).first();
      await card.waitFor();
      await card.scrollIntoViewIfNeeded();
      await settle(page);
      return { card: text(await card.textContent()),
        grants: await card.locator('input[type="checkbox"]').evaluateAll(boxes => boxes.map(b => `${b.getAttribute('aria-label') ?? (b as HTMLInputElement).labels?.[0]?.textContent?.trim()}: ${(b as HTMLInputElement).checked}`)) };
    } },
  // L4-003, reproduced with the comb's `conflict` and with a real refusal's code (Open question 3 (b)).
  { id: 'refused-conflict', seed: 'nested-projects', route: `/projects/${KITCHEN}`,
    act: refusedWith('conflict', 'The insertion location is no longer available. Reload and retry.') },
  { id: 'refused-rule-violation', seed: 'nested-projects', route: `/projects/${KITCHEN}`,
    act: refusedWith('rule_violation', 'Audit refusal: this page is not accepting new sections.') },
];

async function open(browser: import('@playwright/test').Browser, theme: 'light' | 'dark', width: number, height?: number) {
  const context = await browser.newContext({ viewport: { width, height: height ?? (phone(width) ? 812 : 900) }, hasTouch: phone(width), isMobile: phone(width), colorScheme: theme, timezoneId: 'UTC', locale: 'en-US', reducedMotion: 'reduce' });
  await configureContext(context);
  const page = await context.newPage();
  await page.clock.install({ time: new Date(SEED_NOW) });
  page.setDefaultTimeout(8000);
  return { context, page };
}

async function goto(page: Page, route: string, theme: string) {
  await page.goto(WEB + route, { waitUntil: 'load' });
  await page.waitForLoadState('networkidle');
  const toggle = page.getByRole('button', { name: `Switch to the ${theme} theme` });
  if (await page.locator('html').getAttribute('data-theme') !== theme && await toggle.count()) await toggle.click();
  await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;caret-color:transparent!important}' });
}

test('comb fixes 85.2 runtime contexts', async ({ browser }) => {
  test.skip(Boolean(only) && only !== 'contexts');
  await mkdir(out, { recursive: true });
  const match = process.env['UX_FIX_MATCH'];
  const file = resolve(out, 'comb-fixes-85-2-contexts.json');
  const entries: Record<string, unknown>[] = match ? await readFile(file, 'utf8').then(s => JSON.parse(s).entries).catch(() => []) : [];
  const key = (e: Record<string, unknown>) => [e['context'], e['theme'], e['width']].join('|');
  for (const fixture of CONTEXTS) for (const [theme, width, height] of fixture.panels ?? PANELS) {
    if (match && !new RegExp(match).test([fixture.id, theme, width].join('|'))) continue;
    const entry: Record<string, unknown> = { context: fixture.id, theme, width, route: fixture.route };
    const consoleErrors: string[] = [];
    await seed(fixture.seed); await setClock(SEED_NOW);
    const route = (await fixture.arrange?.()) || fixture.route;
    entry['route'] = route;
    const { context, page } = await open(browser, theme, width, height);
    page.on('pageerror', error => consoleErrors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    try {
      await goto(page, route, theme);
      Object.assign(entry, (await fixture.act?.(page, width)) ?? {});
      entry['screenshot'] = `comb-fixes-85-2-${fixture.id}-${theme}-${width}.png`;
      // Viewport, not full page: what is in view with the state is the evidence.
      await page.screenshot({ path: resolve(out, String(entry['screenshot'])) });
      const scan = await new AxeBuilder({ page }).options({ rules: { 'target-size': { enabled: true } } }).analyze();
      entry['axe'] = { violations: scan.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.map(n => ({ target: n.target, summary: n.failureSummary })) })) };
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

test('comb fixes 85.2 core tasks', async ({ browser }) => {
  test.skip(Boolean(only) && only !== 'tasks');
  // The rig sets `UX_BEFORE_TREE`, so `tasks.ts` uses the tree's controls on the `c1b969f` baseline too.
  const { runCoreTasks } = await import('./tasks');
  await runCoreTasks(browser, resolve(out, 'tasks'));
  const tasks: { id: string; status: string; clicks: number; steps: { action: string; status: string }[] }[] = JSON.parse(await readFile(resolve(out, 'tasks/tasks.json'), 'utf8'));
  await writeFile(resolve(out, 'comb-fixes-85-2-verification.json'), JSON.stringify({ commit, before, tasks }, null, 2));
  expect(tasks.filter(t => t.status !== 'completed').map(t => t.id), 'core tasks complete').toEqual([]);
});
