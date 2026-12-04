import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { configureContext } from './isolation';
import { api, seed, setClock, type Persona } from '../seed';
import { SEED_NOW } from './matrix';

/**
 * Slice 84's evidence (Capture scope): the vocabulary runtime contexts, light at 1440 and dark at 375,
 * run once with `UX_BEFORE=417912b` against the baseline build and once against HEAD, and the core
 * tasks. Fixtures are made by using the app, never by editing seeds. `UX_FIX` selects `contexts` or
 * `tasks` (both when unset); `UX_FIX_MATCH` reruns a subset of contexts. Each context records the text
 * the records name, so the sheet reads as a text diff per pair.
 */
const commit = process.env['UX_BEFORE'] || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const before = Boolean(process.env['UX_BEFORE']);
const out = resolve('ux-output', commit);
const only = process.env['UX_FIX'];

type Context = { id: string; seed: string; route: string; persona?: Persona; setup?(): Promise<void>; act(page: Page, width: number): Promise<void> };

const PANELS = [['light', 1440], ['dark', 375]] as const;
const phone = (width: number) => width < 768;
const WEB = 'http://localhost:4200';
const KITCHEN = '/projects/project-kitchen';
const settle = async (page: Page) => { await page.waitForLoadState('networkidle').catch(() => undefined); await page.waitForTimeout(400); };
const inView = async (page: Page, selector: string) => {
  const target = page.locator(selector).first();
  await target.waitFor();
  await target.scrollIntoViewIfNeeded();
  await settle(page);
};

const CONTEXTS: Context[] = [
  // J2: Kitchen's own Timeline row ("Project" before R4.1), statuses and dates.
  { id: 'vocab-timeline-kitchen', seed: 'nested-projects', route: KITCHEN, act: page => inView(page, 'app-timeline-section') },
  // J5: Recent Activity after adding a Task List named Lighting jobs.
  { id: 'vocab-activity-added', seed: 'nested-projects', route: KITCHEN,
    act: async page => {
      await page.getByRole('button', { name: 'Add a section', exact: true }).click();
      await page.locator('[data-create-section-type]').selectOption('task-list');
      await page.locator('[data-create-section-name]').fill('Lighting jobs');
      await page.locator('[data-create-section-submit]').click();
      await expect(page.locator('[data-section-create-dialog]')).toHaveCount(0);
      // The feed's own frame names the section too once the line arrives (R5.1), so either match will do.
      await expect(page.locator('[data-section-frame]', { hasText: 'Lighting jobs' }).first()).toBeVisible();
      await page.reload({ waitUntil: 'load' });
      await inView(page, 'app-recent-activity-section');
    } },
  // J7: the Progress formula controls.
  { id: 'vocab-progress', seed: 'nested-projects', route: KITCHEN, act: page => inView(page, 'app-progress-section') },
  // J1: Alex's own project's task drawer (the id, `todo` and lowercase priorities before R1). The seed gives
  // Alex private plan no Task List, so the host API adds one and an overdue task, as Alex, as C82-W4-003 did.
  { id: 'vocab-drawer-alex', seed: 'nested-projects', route: '/projects/project-alex-private', persona: 'user-alex',
    setup: async () => {
      const list = await api.post<{ id: string }>('/api/projects/project-alex-private/sections', { type: 'task-list' }, 'user-alex');
      await api.post('/api/tasks', { projectId: 'project-alex-private', sectionId: list.id, title: 'Book the ferry', dueAt: '2026-08-20T23:59:59.999Z' }, 'user-alex');
    },
    act: async page => {
      await page.getByRole('button', { name: /, open details$/ }).first().click();
      await page.locator('[data-task-drawer]').waitFor();
      await settle(page);
    } },
  // J6: the task row's removal action, focused so its name is what the sheet's notes show.
  { id: 'vocab-task-archive-action', seed: 'nested-projects', route: KITCHEN,
    act: async page => {
      const action = page.locator('[data-task-delete]').first();
      await action.scrollIntoViewIfNeeded();
      await action.focus();
      await settle(page);
    } },
  // J8: Cursor revoked (Slice 83's confirmation); before, the card shows two "Revoked." sentences.
  { id: 'agent-revoked-once', seed: 'agent-heavy', route: '/settings/agents',
    act: async page => {
      const cursor = page.locator('[data-agent-connection][data-connection-id="agent-cursor"]');
      await cursor.getByRole('button', { name: 'Revoke Cursor', exact: true }).click();
      await page.getByRole('dialog', { name: 'Revoke “Cursor”?' }).getByRole('button', { name: 'Revoke', exact: true }).click();
      await expect(cursor.locator('[data-agent-revoked]')).toBeVisible();
      await cursor.scrollIntoViewIfNeeded();
      await settle(page);
    } },
];

/** What the records name: the words of the timeline, activity, progress, drawer, row action and revoked card. */
function probe() {
  const text = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 1200) || null;
  const name = (e: Element | null) => {
    if (!e) return null;
    const copy = e.cloneNode(true) as Element;
    copy.querySelectorAll('[aria-hidden="true"]').forEach(icon => icon.remove());
    return (e.getAttribute('aria-label') || copy.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  };
  const active = document.activeElement;
  const drawer = document.querySelector('[data-task-drawer]');
  const cursor = document.querySelector('[data-agent-connection][data-connection-id="agent-cursor"]');
  return {
    url: location.pathname,
    focus: active && active !== document.body ? { name: name(active), title: active.getAttribute('title'), tag: active.tagName } : null,
    timeline: [...document.querySelectorAll('app-timeline-section li')].map(e => text(e)),
    activity: [...document.querySelectorAll('app-recent-activity-section li')].slice(0, 6).map(e => text(e)),
    progress: text(document.querySelector('app-progress-section')),
    progressControls: [...document.querySelectorAll('app-progress-section button, app-progress-section label')].map(e => name(e)),
    drawer: drawer ? {
      text: text(drawer),
      priorities: [...drawer.querySelectorAll('select option')].map(o => ({ value: (o as HTMLOptionElement).value, text: text(o) })),
    } : null,
    revokedCard: cursor ? { text: text(cursor), revokedSentences: (cursor.textContent ?? '').match(/Revoked\./g)?.length ?? 0 } : null,
    isoText: /\d{4}-\d{2}-\d{2}|T\d{2}:\d{2}/.test(document.querySelector('main')?.textContent ?? ''),
    overflow: { document: document.documentElement.scrollWidth, viewport: innerWidth },
  };
}

test('vocabulary runtime contexts', async ({ browser }) => {
  test.skip(only === 'tasks');
  await mkdir(out, { recursive: true });
  const match = process.env['UX_FIX_MATCH'];
  const file = resolve(out, 'vocabulary-contexts.json');
  const entries: Record<string, unknown>[] = match ? await readFile(file, 'utf8').then(s => JSON.parse(s).entries).catch(() => []) : [];
  const key = (e: Record<string, unknown>) => [e['context'], e['theme'], e['width']].join('|');
  for (const fixture of CONTEXTS) for (const [theme, width] of PANELS) {
    if (match && !new RegExp(match).test([fixture.id, theme, width].join('|'))) continue;
    const entry: Record<string, unknown> = { context: fixture.id, theme, width, route: fixture.route, persona: fixture.persona ?? 'user-demo' };
    const consoleErrors: string[] = [];
    await seed(fixture.seed); await setClock(SEED_NOW); await fixture.setup?.();
    const context = await browser.newContext({ viewport: { width, height: phone(width) ? 812 : 900 }, hasTouch: phone(width), isMobile: phone(width), colorScheme: theme, timezoneId: 'UTC', locale: 'en-US', reducedMotion: 'reduce' });
    await configureContext(context);
    if (fixture.persona) await context.addInitScript(persona => localStorage.setItem('cwm.prototype.persona', persona), fixture.persona);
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
      await fixture.act(page, width);
      entry['screenshot'] = `vocabulary-${fixture.id}-${theme}-${width}.png`;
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

test('vocabulary core tasks', async ({ browser }) => {
  test.skip(only === 'contexts');
  const { runCoreTasks } = await import('./tasks');
  await runCoreTasks(browser, resolve(out, 'tasks'));
  const tasks: { id: string; status: string; clicks: number }[] = JSON.parse(await readFile(resolve(out, 'tasks/tasks.json'), 'utf8'));
  await writeFile(resolve(out, 'vocabulary-verification.json'), JSON.stringify({ commit, before, tasks }, null, 2));
  expect(tasks.filter(t => t.status !== 'completed').map(t => t.id), 'core tasks complete').toEqual([]);
});
