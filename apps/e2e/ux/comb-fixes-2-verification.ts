import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { configureContext } from './isolation';
import { api, seed, setClock } from '../seed';
import { SEED_NOW } from './matrix';

/**
 * Slice 82.2's evidence (Capture scope): the six runtime contexts, light at 1440 and dark at 375, run once
 * with `UX_BEFORE=4c40ff2` against the baseline build and once against HEAD, and the core tasks. Fixtures
 * are made by using the app, the host API or a routed failure, never by editing seeds. `UX_FIX` selects
 * `contexts` or `tasks` (both when unset); `UX_FIX_MATCH` reruns a subset of contexts. The probe also
 * records the header Undo's two states, the re-measure Gate 1 L3-004 asks for (plan R2.4).
 */
const commit = process.env['UX_BEFORE'] || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const before = Boolean(process.env['UX_BEFORE']);
const out = resolve('ux-output', commit);
const only = process.env['UX_FIX'];

type Context = {
  id: string; seed: string; route: string;
  act?(page: Page, width: number): Promise<void>;
};

const PANELS = [['light', 1440], ['dark', 375]] as const;
const phone = (width: number) => width < 768;
const WEB = 'http://localhost:4200';
const KITCHEN = '/projects/project-kitchen';
const tasksRegion = (page: Page) => page.locator('[data-section-id="section-project-kitchen-tasks"]');
const settle = async (page: Page) => { await page.waitForLoadState('networkidle').catch(() => undefined); await page.waitForTimeout(400); };
const fail = (page: Page, pattern: RegExp, method: string) =>
  page.route(url => pattern.test(url.pathname), route => route.request().method() === method
    ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'internal', message: 'Routed failure (Slice 82.2 evidence)' } }) })
    : route.fallback());
const quickAdd = async (page: Page, title: string) => {
  const field = tasksRegion(page).getByRole('textbox', { name: 'Task title' });
  await field.fill(title);
  await field.press('Enter');
};

const CONTEXTS: Context[] = [
  { id: 'skip-link-focused', seed: 'nested-projects', route: KITCHEN,
    act: async page => { await page.keyboard.press('Tab'); await page.waitForTimeout(200); } },
  { id: 'progress-focused', seed: 'nested-projects', route: KITCHEN,
    act: async page => {
      const group = page.locator('[data-section-id="section-project-kitchen-progress"]');
      await group.scrollIntoViewIfNeeded();
      await group.getByRole('button', { name: 'Tasks done', exact: true }).focus();
      await page.keyboard.press('Tab');
      await page.waitForTimeout(200);
    } },
  { id: 'row-failure', seed: 'busy-week', route: '/projects/project-launch',
    act: async page => {
      await fail(page, /^\/api\/tasks\/task-launch-qa\/complete$/, 'POST');
      const box = page.getByRole('checkbox', { name: /Run launch QA/ }).first();
      await box.scrollIntoViewIfNeeded();
      await box.click();
      await expect(page.locator('[data-task-row]', { hasText: 'Run launch QA' }).locator('[data-failure-sentence]')).toBeVisible();
      await settle(page);
    } },
  { id: 'task-list-partial', seed: 'nested-projects', route: KITCHEN,
    act: async page => {
      // The read fails from the first load; the context's goto already ran, so reload under the route.
      await fail(page, /^\/api\/tasks$/, 'GET');
      await page.reload({ waitUntil: 'load' });
      await expect(tasksRegion(page).locator('[data-failure-sentence]')).toBeVisible();
      await quickAdd(page, 'Quote deadline');
      await expect(tasksRegion(page).locator('[data-task-row]', { hasText: 'Quote deadline' })).toBeVisible();
      await tasksRegion(page).scrollIntoViewIfNeeded();
      await settle(page);
    } },
  { id: 'history-pending', seed: 'nested-projects', route: KITCHEN,
    act: async page => {
      await quickAdd(page, 'Order hinge samples');
      const undo = page.locator('[data-history-undo]').first();
      await expect(undo).toHaveAttribute('aria-label', /^Undo/);
      await page.route(url => /^\/api\/history\/[^/]+\/transition$/.test(url.pathname), async route => {
        await new Promise(done => setTimeout(done, 6000));
        await route.fallback();
      });
      await page.evaluate(() => window.scrollTo(0, 0));
      await undo.click();
      await page.waitForTimeout(600);
    } },
  { id: 'archive-confirm-changed', seed: 'nested-projects', route: KITCHEN,
    act: async page => {
      await page.getByRole('button', { name: /^More (project|workstream) actions$/ }).click();
      await page.getByRole('menuitem', { name: /^Archive (project|workstream)…$/ }).click();
      const dialog = page.locator('[data-project-archive-confirm]');
      await expect(dialog).toBeVisible();
      await api.post('/api/projects', { workspaceId: 'workspace-demo', kind: 'subproject', parentProjectId: 'project-kitchen', name: 'Late drawers' });
      await expect(dialog.locator('[data-project-archive-row]')).toHaveCount(2);
      await page.waitForTimeout(400);
    } },
];

/** Focus, the skip link's paint, pressed versus focused controls, history controls, failures and the confirmation. */
function probe() {
  const name = (e: Element | null) => {
    if (!e) return null;
    const copy = e.cloneNode(true) as Element;
    copy.querySelectorAll('[aria-hidden="true"]').forEach(icon => icon.remove());
    return (e.getAttribute('aria-label') || copy.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  };
  const paint = (e: Element | null) => {
    if (!e) return null;
    const s = getComputedStyle(e);
    let opacity = 1;
    for (let n: Element | null = e; n; n = n.parentElement) opacity *= Number(getComputedStyle(n).opacity);
    return { background: s.backgroundColor, border: s.borderColor, boxShadow: s.boxShadow, outline: `${s.outlineStyle} ${s.outlineColor}`, opacity, animation: s.animationName };
  };
  const active = document.activeElement;
  const history = (selector: string) => [...document.querySelectorAll(selector)].map(e => ({
    name: e.getAttribute('aria-label'), disabled: e.getAttribute('aria-disabled'), busy: e.getAttribute('aria-busy'), paint: paint(e),
  }));
  return {
    url: location.pathname + location.search + location.hash,
    focus: active && active !== document.body ? { name: name(active), tag: active.tagName } : null,
    skipLink: paint(document.querySelector('[data-skip-link]')),
    pressed: [...document.querySelectorAll('[aria-pressed="true"]')].map(e => ({ name: name(e), focused: e === active, paint: paint(e) })),
    undo: history('[data-history-undo]'),
    redo: history('[data-history-redo]'),
    retry: [...document.querySelectorAll('[data-history-retry]')].map(e => name(e)),
    failures: [...document.querySelectorAll('[data-failure-sentence]')].map(e => ({
      sentence: name(e),
      buttons: [...(e.closest('app-failure-message')?.querySelectorAll('button') ?? [])].map(b => name(b)),
    })),
    invalid: [...document.querySelectorAll('[aria-invalid="true"]')].map(e => name(e) || e.getAttribute('name') || e.tagName),
    confirm: (() => {
      const dialog = document.querySelector('[data-project-archive-confirm]');
      if (!dialog) return null;
      const buttons = [...dialog.querySelectorAll('button')].map(b => ({ name: name(b), box: b.getBoundingClientRect().toJSON() }));
      return { heading: name(dialog.querySelector('h2')), rows: [...dialog.querySelectorAll('[data-project-archive-row]')].map(r => name(r)), status: [...dialog.querySelectorAll('[role="status"]')].map(s => name(s)), buttons };
    })(),
    rows: [...document.querySelectorAll('[data-task-row]')].map(row => row.textContent?.replace(/\s+/g, ' ').trim().slice(0, 160)),
    overflow: { document: document.documentElement.scrollWidth, viewport: innerWidth },
  };
}

test('comb fixes 2 runtime contexts', async ({ browser }) => {
  test.skip(only === 'tasks');
  await mkdir(out, { recursive: true });
  const match = process.env['UX_FIX_MATCH'];
  const file = resolve(out, 'comb-fixes-2-contexts.json');
  const entries: Record<string, unknown>[] = match ? await readFile(file, 'utf8').then(s => JSON.parse(s).entries).catch(() => []) : [];
  const key = (e: Record<string, unknown>) => [e['context'], e['theme'], e['width']].join('|');
  for (const fixture of CONTEXTS) for (const [theme, width] of PANELS) {
    if (match && !new RegExp(match).test([fixture.id, theme, width].join('|'))) continue;
    const entry: Record<string, unknown> = { context: fixture.id, theme, width, route: fixture.route };
    const consoleErrors: string[] = [];
    await seed(fixture.seed); await setClock(SEED_NOW);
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
      entry['screenshot'] = `comb-fixes-2-${fixture.id}-${theme}-${width}.png`;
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

test('comb fixes 2 core tasks', async ({ browser }) => {
  test.skip(only === 'contexts');
  // The rig sets `UX_BEFORE_TREE`, so `tasks.ts` uses the tree's controls on the `4c40ff2` baseline too.
  const { runCoreTasks } = await import('./tasks');
  await runCoreTasks(browser, resolve(out, 'tasks'));
  const tasks: { id: string; status: string; clicks: number; steps: { action: string; status: string }[] }[] = JSON.parse(await readFile(resolve(out, 'tasks/tasks.json'), 'utf8'));
  await writeFile(resolve(out, 'comb-fixes-2-verification.json'), JSON.stringify({ commit, before, tasks }, null, 2));
  const knownDeadEnd = (t: (typeof tasks)[number]) => t.id === 'T10' && t.steps.filter(s => s.status === 'blocked').map(s => s.action).join() === 'Find Connect agent control';
  expect(tasks.filter(t => t.status !== 'completed' && !knownDeadEnd(t)).map(t => t.id), 'core tasks complete').toEqual([]);
});
