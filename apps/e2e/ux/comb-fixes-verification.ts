import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { configureContext } from './isolation';
import { api, seed, setClock } from '../seed';
import { SEED_NOW } from './matrix';

/**
 * Slice 82.1's evidence (Capture scope): the four runtime contexts, light at 1440 and dark at 375, run
 * once with `UX_BEFORE=f162eba` against the baseline build and once against HEAD, and the core tasks.
 * Fixtures are made by using the app or the host API, never by editing seeds. `UX_FIX` selects
 * `contexts` or `tasks` (both when unset); `UX_FIX_MATCH` reruns a subset of contexts.
 */
const commit = process.env['UX_BEFORE'] || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const before = Boolean(process.env['UX_BEFORE']);
const out = resolve('ux-output', commit);
const only = process.env['UX_FIX'];

type Theme = 'dark' | 'light';
type Context = {
  id: string; seed: string; route: string;
  /** Host-side fixture; a returned path replaces `route`. */
  prepare?(): Promise<string | void>;
  act?(page: Page, width: number): Promise<void>;
};

const PANELS = [['light', 1440], ['dark', 375]] as const;
const phone = (width: number) => width < 768;
const WEB = 'http://localhost:4200';

/** The Today widget's link for a task, read from a fresh dashboard (so the href is the build's own). */
const todayHref = async (page: Page, title: string): Promise<string> => {
  await page.goto(WEB + '/app', { waitUntil: 'load' });
  const link = page.locator('app-dashboard-widget-frame', { has: page.locator('[data-widget-title]:text-is("Today")') })
    .getByRole('link', { name: title, exact: true }).first();
  await expect(link).toBeVisible();
  return (await link.getAttribute('href'))!;
};

const CONTEXTS: Context[] = [
  { id: 'task-arrival', seed: 'overdue-chaos', route: '/app',
    act: async page => {
      const link = page.locator('app-dashboard-widget-frame', { has: page.locator('[data-widget-title]:text-is("Today")') })
        .getByRole('link', { name: 'Notify stakeholders', exact: true }).first();
      await link.click();
      await expect(page).toHaveURL(/#section-/);
      await page.waitForTimeout(400);
    } },
  { id: 'task-arrival-missing', seed: 'overdue-chaos', route: '/app',
    act: async page => {
      const href = await todayHref(page, 'Notify stakeholders');
      await api.post('/api/tasks/task-chaos-notify/archive', {});
      await page.goto(WEB + href, { waitUntil: 'load' });
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(400);
    } },
  { id: 'task-arrival-read-only', seed: 'nested-projects', route: '/projects/project-renovation/pages/todos',
    act: async page => {
      const link = page.locator('[data-todo-link]', { hasText: 'Choose appliance finishes' }).first();
      await expect(link).toBeVisible();
      const href = (await link.getAttribute('href'))!;
      await api.patch('/api/projects/project-renovation', { status: 'archived', archiveWorkstreamIds: ['project-kitchen', 'project-cabinets', 'project-garden'] });
      await page.goto(WEB + href, { waitUntil: 'load' });
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(400);
    } },
  { id: 'due-date-partial', seed: 'overdue-chaos', route: '/projects/project-client-migration',
    act: async page => {
      await page.locator('[data-task-row]', { hasText: 'Review rejected rows' }).locator('[data-task-title]').click();
      const field = page.locator('[data-task-due-date]');
      await expect(field).toBeVisible();
      const box = (await field.boundingBox())!;
      await field.click({ position: { x: 12, y: box.height / 2 } });
      await page.keyboard.type('09040202');
      await page.keyboard.press('Tab');
      await page.waitForLoadState('networkidle');
      await page.waitForTimeout(400);
    } },
];

/** Where focus is, which row is marked, and what the target section says. */
function probe() {
  const name = (e: Element | null) => {
    if (!e) return null;
    const copy = e.cloneNode(true) as Element;
    copy.querySelectorAll('[aria-hidden="true"]').forEach(icon => icon.remove());
    return (e.getAttribute('aria-label') || copy.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  };
  const box = (e: Element | null) => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height, inView: r.top >= 0 && r.bottom <= innerHeight }; };
  const active = document.activeElement;
  const arrived = document.querySelector('[data-task-arrived]');
  const date = document.querySelector<HTMLInputElement>('[data-task-due-date]');
  return {
    url: location.pathname + location.search + location.hash,
    focus: active && active !== document.body ? { name: name(active), tag: active.tagName, box: box(active) } : null,
    arrived: arrived ? { name: name(arrived.querySelector('[data-task-title]')), box: box(arrived) } : null,
    status: [...document.querySelectorAll('[data-section-frame] [role="status"], [data-container-missing]')].map(e => name(e)).filter(Boolean),
    dueDate: date ? { value: date.value, invalid: date.getAttribute('aria-invalid'), describedBy: date.getAttribute('aria-describedby') } : null,
    rows: [...document.querySelectorAll('[data-task-row]')].map(row => row.textContent?.replace(/\s+/g, ' ').trim().slice(0, 160)),
    overflow: { document: document.documentElement.scrollWidth, viewport: innerWidth },
  };
}

test('comb fixes runtime contexts', async ({ browser }) => {
  test.skip(only === 'tasks');
  await mkdir(out, { recursive: true });
  const match = process.env['UX_FIX_MATCH'];
  const file = resolve(out, 'comb-fixes-contexts.json');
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
      const route = (await fixture.prepare?.()) || fixture.route;
      entry['route'] = route;
      await page.goto(WEB + route, { waitUntil: 'load' });
      await page.waitForLoadState('networkidle');
      const toggle = page.getByRole('button', { name: `Switch to the ${theme} theme` });
      if (await page.locator('html').getAttribute('data-theme') !== theme && await toggle.count()) await toggle.click();
      await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' });
      await fixture.act?.(page, width);
      await page.waitForLoadState('networkidle').catch(() => undefined);
      entry['screenshot'] = `comb-fixes-${fixture.id}-${theme}-${width}.png`;
      // Viewport, not full page: where the row lands relative to the fold is the evidence.
      await page.screenshot({ path: resolve(out, String(entry['screenshot'])) });
      Object.assign(entry, await page.evaluate(probe));
      const scan = await new AxeBuilder({ page }).options({ rules: { 'target-size': { enabled: true } } }).analyze();
      entry['axe'] = { violations: scan.violations.map(v => ({ id: v.id, nodes: v.nodes.map(n => n.target) })) };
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

test('comb fixes core tasks', async ({ browser }) => {
  test.skip(only === 'contexts');
  // `tasks.ts` reads `UX_BEFORE` to pick Slice 81's pre-tree navigation; this baseline (`f162eba`)
  // already has the tree, so the tasks load and run with it unset and use the current controls.
  const label = process.env['UX_BEFORE'];
  delete process.env['UX_BEFORE'];
  try {
    const { runCoreTasks } = await import('./tasks');
    await runCoreTasks(browser, resolve(out, 'tasks'));
  } finally { if (label) process.env['UX_BEFORE'] = label; }
  const tasks: { id: string; status: string; clicks: number; steps: { action: string; status: string }[] }[] = JSON.parse(await readFile(resolve(out, 'tasks/tasks.json'), 'utf8'));
  await writeFile(resolve(out, 'comb-fixes-verification.json'), JSON.stringify({ commit, before, tasks }, null, 2));
  const knownDeadEnd = (t: (typeof tasks)[number]) => t.id === 'T10' && t.steps.filter(s => s.status === 'blocked').map(s => s.action).join() === 'Find Connect agent control';
  expect(tasks.filter(t => t.status !== 'completed' && !knownDeadEnd(t)).map(t => t.id), 'core tasks complete').toEqual([]);
});
