import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { configureContext } from './isolation';
import { api, createProject, seed, setClock } from '../seed';
import { SEED_NOW } from './matrix';
import { runCoreTasks, waitForFailure } from './tasks';

/**
 * The §8 combs' evidence beyond the matrix (Slice 82 at `C82`, Slice 85 at `C85`, Slice 85.3's close-out at `CX`): the core tasks T01–T12
 * (`UX_COMB=tasks`) and the post-Gate 1 runtime surfaces the matrix does not reach (`UX_COMB=surfaces`, or
 * `surfaces:<group>` for one group), each light at 1440 and dark at 375. Slice 85 adds the `agents` group. Every surface borrows the steps of the slice
 * verification file its group names; fixtures come from the app, a routed failure or the host API,
 * never from editing seeds. Surfaces merge into `comb/surfaces.json`, so a group can be rerun alone.
 */
const commit = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const out = resolve('ux-output', commit);
const combDir = resolve(out, 'comb');
const [mode, only] = (process.env['UX_COMB'] ?? '').split(':');

type Group = 'feedback' | 'placement' | 'states' | 'archive' | 'navigation' | 'agents';
type Surface = {
  id: string; group: Group; seed: string; route: string;
  /** The C85 surface this one stands in for, written into each `surfaces.json` entry (Slice 85.3). */
  replaces?: string;
  /** Its own theme and width panels, in place of `PANELS` (Slice 85.4's `task-remove-feedback` reads the phone toast at 375 and 320). */
  panels?: readonly (readonly ['light' | 'dark', number])[];
  /** Fake the page clock at the seed date (default true). Slice 75's delayed saves ran on the real clock. */
  clock?: boolean;
  /** Host-side fixture; a returned path replaces `route`. */
  prepare?(): Promise<string | void>;
  /** Routes installed before navigation. */
  setup?(page: Page, state: Record<string, unknown>): Promise<unknown>;
  /** Brings the page to the surface for its main frame. */
  act?(page: Page, width: number, state: Record<string, unknown>): Promise<void>;
  /** A second frame of the same surface (e.g. Saved after Saving…). */
  after?: { name: string; run(page: Page, width: number, state: Record<string, unknown>): Promise<void> };
};

const KITCHEN = '/projects/project-kitchen';
const CABINETS = '/projects/project-cabinets';
const PANELS = [['light', 1440], ['dark', 375]] as const;
const failure = (message: string) => ({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'internal_error', message }) });
const phone = (width: number) => width < 768;
const delay = (ms: number) => new Promise(done => setTimeout(done, ms));
const toast = (page: Page) => page.locator('[data-toast]:popover-open');
/** At 375 the tree is in the drawer behind Menu (Slice 81). */
const openMenu = async (page: Page) => { await page.getByRole('button', { name: 'Menu', exact: true }).click(); await expect(page.locator('#shell-navigation')).toBeVisible(); };
const TASKS_R = '[data-section-id="section-project-kitchen-tasks"]';
const AGENTS = '/settings/agents';
const agentCard = (page: Page, id: string) => page.locator(`[data-agent-connection][data-connection-id="${id}"]`);
/** The first section's removal: its Section menu's Remove where the frame shows one (touch, Slice 85.1 R8), else its own button. */
async function removeSection(page: Page): Promise<void> {
  const open = page.locator('main [data-section-item] [data-section-menu-open]').first();
  if (await open.count() === 0 || !(await open.isVisible())) return page.getByRole('button', { name: /^Remove section / }).first().click();
  await open.click();
  await page.locator('[data-section-menu]:popover-open [data-section-menu-item="remove"]').click();
}

export const SURFACES: Surface[] = [
  // Slice 74 (`feedback-verification.ts`, remove-listed): the toast with Undo after a section removal. Since Slice 85.1 R8
  // a touch frame's tools sit behind its Section button (at 375), so the removal goes through that menu there.
  { id: 'toast-undo-section-removal', group: 'feedback', seed: 'nested-projects', route: KITCHEN,
    act: async page => { await removeSection(page); await expect(toast(page)).toBeVisible(); } },
  // Slice 85.4 (RT): a task removal's toast carries Undo, Open archive and Dismiss, the three actions that left the
  // narrow toast's message a one-word column at 320 (CO85-001). Outside `MATRIX`, so the 194 and 42 counts hold.
  { id: 'task-remove-feedback', group: 'feedback', seed: 'nested-projects', route: KITCHEN,
    panels: [['light', 375], ['dark', 375], ['light', 320], ['dark', 320]],
    act: async page => {
      await page.getByRole('button', { name: 'Remove task Choose appliance finishes', exact: true }).click();
      await expect(toast(page)).toBeVisible();
      await expect(toast(page).getByRole('button', { name: 'Open archive', exact: true })).toBeVisible();
    } },
  // Slice 75 (`placement-verification.ts`, row-failures): two failed completions in one list.
  { id: 'row-failure', group: 'placement', seed: 'busy-week', route: '/projects/project-launch',
    setup: page => page.route('**/api/tasks/*/complete', route => route.fulfill(failure('Injected failure'))),
    act: async page => {
      const boxes = page.locator('[data-task-complete]:not(:checked)');
      await boxes.first().scrollIntoViewIfNeeded();
      for (let index = 0; index < 2; index += 1) { await boxes.nth(index).click(); await delay(500); }
      await expect(page.locator('[data-task-error]').first()).toBeVisible();
      await page.locator('[data-task-error]').first().scrollIntoViewIfNeeded();
    } },
  // Slice 75 (`placement-verification.ts`, drawer-save): Saving… on a delayed PATCH, then Saved.
  { id: 'drawer-saving', group: 'placement', seed: 'nested-projects', route: KITCHEN, clock: false,
    setup: page => page.route('**/api/tasks/*', async route => { if (route.request().method() === 'PATCH') await delay(2000); await route.fallback(); }),
    act: async page => {
      await page.getByRole('button', { name: /, open details$/ }).first().click();
      const priority = page.locator('[data-task-priority]');
      await priority.waitFor();
      await priority.selectOption((await priority.inputValue()) === 'high' ? 'low' : 'high');
      await expect(page.locator('[data-field-status="priority"]')).toContainText('Saving');
    },
    after: { name: 'saved', run: async page => { await expect(page.locator('[data-field-status="priority"]')).not.toContainText('Saving', { timeout: 6000 }); await delay(400); } } },
  // Slice 78 (`states-verification.ts`, kitchen-tasks-lifted): a failed section read, then recovered by Try again.
  { id: 'section-failed-recovered', group: 'states', seed: 'nested-projects', route: KITCHEN,
    setup: async (page, state) => { state['failing'] = true; await page.route(url => /^\/api\/tasks$/.test(new URL(url).pathname), route => route.request().method() === 'GET' && state['failing'] ? route.fulfill(failure('Audit: tasks read failed')) : route.fallback()); },
    act: async (page, _width, state) => { await waitForFailure(page, TASKS_R, 'Audit: tasks read failed'); await page.locator(TASKS_R).scrollIntoViewIfNeeded(); state['failing'] = false; },
    after: { name: 'recovered', run: async page => {
      await page.locator(TASKS_R).getByRole('button', { name: /^(Try again|Retry)$/ }).first().click();
      await expect(page.locator(`${TASKS_R} [data-task-row]`).first()).toBeVisible();
    } } },
  // Slice 80 (`cascading-archive-verification.ts`, renovation-archive-confirm): the cascade confirmation (a sheet at 375).
  { id: 'archive-cascade-confirm', group: 'archive', seed: 'nested-projects', route: '/projects/project-renovation',
    act: async page => {
      await page.getByRole('button', { name: /^More (project|workstream) actions$/ }).click();
      await page.getByRole('menuitem', { name: /^Archive (project|workstream)…$/ }).click();
      await expect(page.locator('[data-project-archive-confirm]')).toBeVisible();
    } },
  // Slice 81 (`navigation-tree-verification.ts`): one open lift from the tree, the tree at depth (in the drawer at 375), the skip link.
  // Slice 85.3: Slice 85.2 R16 removed the tree's pencil menu (C85's `edit-project-menu-open`), so the open-lift frame is now
  // the Pages lift that the tree's Choose pages… opens: a page list, not a menu of tree actions.
  { id: 'choose-pages-open', group: 'navigation', seed: 'nested-projects', route: KITCHEN, replaces: 'edit-project-menu-open',
    act: async (page, width) => { if (phone(width)) await openMenu(page); await page.locator('app-sidebar').getByRole('button', { name: 'Choose pages…', exact: true }).click(); await expect(page.locator('[data-project-page-manager]')).toBeVisible(); } },
  { id: 'tree-at-depth', group: 'navigation', seed: 'nested-projects', route: CABINETS,
    prepare: async () => {
      const { workspace } = await api.get<{ workspace: { id: string } }>('/api/me');
      let parent = 'project-cabinets';
      for (const level of [1, 2, 3, 4, 5]) parent = (await createProject({ workspaceId: workspace.id, kind: 'subproject', parentProjectId: parent, name: `Level ${level}` } as never)).id;
      return `/projects/${parent}`;
    },
    act: async (page, width) => { if (phone(width)) await openMenu(page); await expect(page.locator('#shell-navigation [aria-current="page"]')).toBeVisible(); } },
  { id: 'skip-link-focused', group: 'navigation', seed: 'nested-projects', route: CABINETS,
    act: async page => { await page.keyboard.press('Tab'); await expect(page.locator('[data-skip-link]')).toBeFocused(); } },
  // Slice 83 (`agent-connections-verification.ts`, agent-setup): the connect setup step with its token.
  { id: 'agent-setup', group: 'agents', seed: 'agent-heavy', route: AGENTS,
    act: async page => {
      await page.getByRole('button', { name: 'Connect agent', exact: true }).click();
      await page.getByLabel('Name', { exact: true }).fill('Zed');
      await page.getByRole('button', { name: 'Connect', exact: true }).click();
      await page.getByRole('dialog', { name: 'Set up Zed' }).waitFor();
    } },
  // Slice 83 (`agent-connections-verification.ts`, agent-revoke-confirm): the Revoke confirmation.
  { id: 'agent-revoke-confirm', group: 'agents', seed: 'agent-heavy', route: AGENTS,
    act: async page => {
      await page.locator('[data-agent-connection]').first().waitFor();
      await agentCard(page, 'agent-cursor').locator('[data-agent-revoke]').click();
      await page.getByRole('dialog', { name: 'Revoke “Cursor”?' }).waitFor();
    } },
];

/** Where focus is and what lift is open, for the auditors' reading of a frame. */
function probe() {
  const text = (e: Element | null) => ((e as HTMLElement | null)?.innerText ?? '').trim();
  const active = document.activeElement;
  const lift = document.querySelector('dialog[open], [role="dialog"], [popover]:popover-open:not([data-toast])');
  const toastEl = document.querySelector('[data-toast]:popover-open');
  return {
    url: location.pathname, title: document.title, h1: text(document.querySelector('h1')) || null,
    lift: lift ? text(lift).slice(0, 600) : null, toast: toastEl ? text(toastEl).slice(0, 300) : null,
    focus: active && active !== document.body ? (active.getAttribute('aria-label') || text(active)).slice(0, 200) : null,
    overflow: { document: document.documentElement.scrollWidth, viewport: innerWidth },
  };
}

test('comb core tasks', async ({ browser }) => {
  test.skip(Boolean(mode) && mode !== 'tasks', 'UX_COMB selects another part');
  await runCoreTasks(browser, resolve(out, 'tasks'));
  const tasks: { id: string; status: string; steps: { action: string; status: string }[] }[] = JSON.parse(await readFile(resolve(out, 'tasks/tasks.json'), 'utf8'));
  // T10's dead end (no Connect agent control, slice 8) is the one known; any other is a comb finding, recorded, not hidden.
  const knownDeadEnd = (t: (typeof tasks)[number]) => t.id === 'T10' && t.steps.filter(s => s.status === 'blocked').map(s => s.action).join() === 'Find Connect agent control';
  expect(tasks.filter(t => t.status !== 'completed' && !knownDeadEnd(t)).map(t => t.id), 'core tasks complete').toEqual([]);
});

test('comb runtime surfaces', async ({ browser }) => {
  test.skip(Boolean(mode) && mode !== 'surfaces', 'UX_COMB selects another part');
  await mkdir(combDir, { recursive: true });
  const file = resolve(combDir, 'surfaces.json');
  const entries: Record<string, unknown>[] = await readFile(file, 'utf8').then(s => JSON.parse(s).entries).catch(() => []);
  const key = (e: Record<string, unknown>) => [e['surface'], e['theme'], e['width']].join('|');
  // `UX_COMB=surfaces:<group>` runs one group, and `surfaces:<id>` one surface (Slice 85.4).
  for (const surface of SURFACES.filter(s => !only || s.group === only || s.id === only)) for (const [theme, width] of surface.panels ?? PANELS) {
    const entry: Record<string, unknown> = { surface: surface.id, group: surface.group, seed: surface.seed, theme, width, route: surface.route, ...(surface.replaces ? { replaces: surface.replaces } : {}), frames: [] };
    const consoleErrors: string[] = [];
    const state: Record<string, unknown> = {};
    await seed(surface.seed); await setClock(SEED_NOW);
    const context = await browser.newContext({ viewport: { width, height: phone(width) ? 812 : 900 }, hasTouch: phone(width), isMobile: phone(width), colorScheme: theme, timezoneId: 'UTC', locale: 'en-US', reducedMotion: 'reduce' });
    await configureContext(context);
    const page = await context.newPage();
    if (surface.clock !== false) await page.clock.install({ time: new Date(SEED_NOW) });
    page.setDefaultTimeout(8000);
    page.on('pageerror', error => consoleErrors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    const frame = async (name: string) => {
      const base = `${surface.id}${name ? '-' + name : ''}-${theme}-${width}`;
      await page.screenshot({ path: resolve(combDir, `${base}.png`), fullPage: true });
      const scan = await new AxeBuilder({ page }).options({ rules: { 'target-size': { enabled: true } } }).analyze();
      await writeFile(resolve(combDir, `${base}.axe.json`), JSON.stringify({ violations: scan.violations, incomplete: scan.incomplete }, null, 2));
      await writeFile(resolve(combDir, `${base}.aria.yml`), await page.locator('body').ariaSnapshot());
      (entry['frames'] as unknown[]).push({ name: name || 'main', screenshot: `comb/${base}.png`, ...(await page.evaluate(probe)),
        axe: { violations: scan.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.length })), incomplete: scan.incomplete.map(v => ({ id: v.id, nodes: v.nodes.length })) } });
    };
    try {
      const route = (await surface.prepare?.()) || surface.route;
      entry['route'] = route;
      await surface.setup?.(page, state);
      await page.goto('http://localhost:4200' + route, { waitUntil: 'load' });
      await expect(page.locator('[data-identity-name]')).toHaveText('Demo User');
      await page.waitForLoadState('networkidle');
      const toggle = page.getByRole('button', { name: `Switch to the ${theme} theme` });
      if (await page.locator('html').getAttribute('data-theme') !== theme && await toggle.count()) await toggle.click();
      await page.addStyleTag({ content: '*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}' });
      await surface.act?.(page, width, state);
      await frame('');
      if (surface.after) { await surface.after.run(page, width, state); await frame(surface.after.name); }
    } catch (error) {
      entry['error'] = String(error).slice(0, 600);
      await page.screenshot({ path: resolve(combDir, `${surface.id}-error-${theme}-${width}.png`), fullPage: true }).catch(() => undefined);
    } finally {
      entry['consoleErrors'] = consoleErrors;
      const prior = entries.findIndex(e => key(e) === key(entry)); if (prior >= 0) entries.splice(prior, 1); entries.push(entry);
      await context.close();
      await writeFile(file, JSON.stringify({ commit, entries }, null, 2));
    }
    console.log(`${entry['error'] ? 'error' : 'captured'}: ${key(entry)}${entry['error'] ? ' — ' + String(entry['error']).slice(0, 300) : ''}`);
  }
  expect(entries.filter(e => e['error']).map(e => `${key(e)}: ${String(e['error'])}`), 'all runtime surfaces captured').toEqual([]);
});
