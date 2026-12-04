import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { configureContext } from './isolation';
import { seed, setClock } from '../seed';
import { installWordBreaks } from '../text-breaks';
import { SEED_NOW } from './matrix';

/**
 * Slice 81.1's evidence (Capture scope): the layout runtime contexts, each at the theme and size the plan
 * names, run once with `UX_BEFORE=48fc14f…` against the baseline build and once against HEAD, and the
 * core tasks. `record-rows` has no screenshot: it counts the breaks inside a word (`text-breaks.ts`) in
 * each routed record's own row, at its seed and width, and the title's narrowest share of its row (R3.2). `UX_FIX` selects `contexts` or `tasks`
 * (both when unset); `UX_FIX_MATCH` reruns a subset of contexts.
 */
const commit = process.env['UX_BEFORE'] || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const before = Boolean(process.env['UX_BEFORE']);
const out = resolve('ux-output', commit);
const only = process.env['UX_FIX'];

const WEB = 'http://localhost:4200';
const ARCHIVE = '/projects/project-renovation/pages/archive';
const KITCHEN = '/projects/project-kitchen';
type Size = { width: number; height: number };
type Context = { id: string; seed: string; route: string; theme: 'light' | 'dark'; size: Size; act?(page: Page): Promise<void> };

const settle = async (page: Page) => { await page.waitForLoadState('networkidle').catch(() => undefined); await page.waitForTimeout(400); };

/** The routed records' rows (Findings closed): where each record saw a word broken. */
const RECORD_ROWS: { records: string[]; seed: string; route: string; size: Size; rows: string; text?: string; measure: string }[] = [
  { records: ['C82-L1-001'], seed: 'overdue-chaos', route: '/app', size: { width: 1024, height: 768 }, rows: '[data-widget-type="today"] [data-widget-task]', text: 'Export legacy records', measure: '.object-row__title' },
  { records: ['C82-L2-006', 'C82-L5-009'], seed: 'busy-week', route: '/app', size: { width: 1024, height: 768 }, rows: '[data-widget-type="recent_progress"] [data-widget-task] >> nth=0', measure: '.object-row__title' },
  { records: ['C82-L3-009', 'C82-L4-005', 'C82-L7-009'], seed: 'agent-heavy', route: '/app', size: { width: 1024, height: 768 }, rows: '[data-widget-type="recent_progress"] [data-widget-task] >> nth=0', measure: '.object-row__title' },
  { records: ['C82-L6-018'], seed: 'nested-projects', route: '/app', size: { width: 1024, height: 768 }, rows: '[data-widget-type="recent_progress"] [data-widget-task] >> nth=0', measure: '.object-row__title' },
  { records: ['C82-L1-009', 'C82-L2-008', 'C82-L3-010', 'C82-L4-006', 'C82-L5-010', 'C82-L6-020'], seed: 'agent-heavy', route: '/app', size: { width: 375, height: 812 }, rows: '[data-widget-type="recent_agent_activity"] [data-activity-entry]', measure: '.object-row__title' },
  { records: ['C82-L1-002', 'C82-L2-007', 'C82-L3-008', 'C82-L6-009', 'C82-L7-010', 'C82-W2-001'], seed: 'nested-projects', route: ARCHIVE, size: { width: 375, height: 812 }, rows: '[data-archived-item]', text: 'Markdown', measure: '[data-archived-name]' },
  { records: ['L1-018', 'W2-028'], seed: 'nested-projects', route: ARCHIVE, size: { width: 320, height: 640 }, rows: '[data-archived-item]', text: 'Old permit copy', measure: '[data-archived-name]' },
];

const CONTEXTS: Context[] = [
  // L1-018, W2-028, L5-018: the Archive page at the 400% zoom width.
  { id: 'archive-320', seed: 'nested-projects', route: ARCHIVE, theme: 'light', size: { width: 320, height: 640 } },
  // L5-018: Home at 320 on the busiest seed.
  { id: 'dashboard-320', seed: 'agent-heavy', route: '/app', theme: 'light', size: { width: 320, height: 640 } },
  // W2-022: a short phone; tap Edit on Kitchen's Markdown section.
  { id: 'markdown-edit-short', seed: 'nested-projects', route: KITCHEN, theme: 'dark', size: { width: 375, height: 600 },
    act: async page => {
      const edit = page.getByRole('button', { name: /^Edit Markdown for/ }).first();
      await edit.scrollIntoViewIfNeeded();
      await edit.tap();
      await page.locator('app-markdown-source-editor textarea').waitFor();
      await settle(page);
    } },
  // R1.2: the Markdown row's Restore focused, so the sheet shows where focus sits against the name.
  { id: 'archive-1440-restore-focused', seed: 'nested-projects', route: ARCHIVE, theme: 'light', size: { width: 1440, height: 900 },
    act: async page => {
      const restore = page.locator('[data-archived-item]', { hasText: 'Markdown' }).locator('[data-archived-restore]');
      await restore.focus();
      await settle(page);
    } },
];

/** What the plan's Visual acceptance names: the rows' breaks and boxes, the gutters, the editor's reach. */
function probe() {
  const breaks = (window as unknown as { cwmWordBreaks: (e: Element) => number }).cwmWordBreaks;
  const box = (e: Element | null) => { if (!e) return null; const r = e.getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; };
  const contentLeft = (e: Element | null) => e ? e.getBoundingClientRect().left + parseFloat(getComputedStyle(e).borderLeftWidth) + parseFloat(getComputedStyle(e).paddingLeft) : null;
  const text = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 300) || null;
  const lines = (e: Element | null) => { if (!e) return 0; const lh = parseFloat(getComputedStyle(e).lineHeight) || 1; return Math.round(e.getBoundingClientRect().height / lh); };
  const workspace = document.querySelector('main.workspace');
  const pastRow = (row: Element) => [...row.querySelectorAll('*')].filter(d => d.getBoundingClientRect().right > row.getBoundingClientRect().right + 1).length;
  const active = document.activeElement;
  const editor = document.querySelector('app-markdown-source-editor');
  const textarea = editor?.querySelector('textarea') ?? null;
  const save = editor?.querySelector('[data-markdown-save]') ?? null;
  const wsBox = box(workspace);
  return {
    url: location.pathname,
    focus: active && active !== document.body ? { name: active.getAttribute('aria-label') || text(active), tag: active.tagName, box: box(active) } : null,
    overflow: { document: document.documentElement.scrollWidth, viewport: innerWidth, workspace: workspace ? workspace.scrollWidth - workspace.clientWidth : null },
    gutter: {
      workspaceContentLeft: contentLeft(workspace),
      dashboardGrid: box(document.querySelector('.dashboard__grid')),
      trackContentLeft: contentLeft(document.querySelector('.project-workspace__main')),
      archivedRegion: box(document.querySelector('[data-archived-region]')),
    },
    header: { more: box(document.querySelector('app-project-header button[aria-label^="More "]')), count: box(document.querySelector('[data-archive-count]')) },
    archived: [...document.querySelectorAll('[data-archived-item]')].map(row => {
      const name = row.querySelector('[data-archived-name]');
      const facts = row.querySelector('.archived-region__identity');
      const control = row.querySelector('[data-archived-restore], app-restore-status-choice');
      return { name: text(name), breaks: name ? breaks(name) : null, lines: lines(name), row: box(row), rowContentLeft: contentLeft(row), nameBox: box(name), facts: box(facts), control: box(control), pastRow: pastRow(row) };
    }),
    widgetRows: [...document.querySelectorAll('.widget-row, [data-activity-entry]')].map(row => ({ text: text(row.querySelector('.object-row__title')), breaks: breaks(row), pastRow: pastRow(row) })),
    editor: editor ? {
      focused: active === textarea,
      textarea: box(textarea), save: box(save),
      visible: wsBox ? { top: Math.max(0, wsBox.top), bottom: Math.min(innerHeight, wsBox.bottom) } : null,
      primaries: [...editor.querySelectorAll('.button--primary')].map(b => text(b)),
      scrollTop: workspace?.scrollTop ?? null,
    } : null,
  };
}

test('layout runtime contexts', async ({ browser }) => {
  test.skip(only === 'tasks');
  await mkdir(out, { recursive: true });
  const match = process.env['UX_FIX_MATCH'];
  const file = resolve(out, 'layouts-contexts.json');
  const entries: Record<string, unknown>[] = match ? await readFile(file, 'utf8').then(s => JSON.parse(s).entries).catch(() => []) : [];
  const key = (e: Record<string, unknown>) => [e['context'], e['theme'], e['width']].join('|');
  const keep = async (entry: Record<string, unknown>) => {
    const prior = entries.findIndex(e => key(e) === key(entry)); if (prior >= 0) entries.splice(prior, 1); entries.push(entry);
    await writeFile(file, JSON.stringify({ commit, before, entries }, null, 2));
    console.log(`${entry['error'] ? 'error' : 'captured'}: ${key(entry)}${entry['error'] ? ' — ' + String(entry['error']).slice(0, 300) : ''}`);
  };
  const open = async (seedName: string, size: Size, theme: 'light' | 'dark') => {
    await seed(seedName); await setClock(SEED_NOW);
    const phone = size.width < 768;
    const context = await browser.newContext({ viewport: size, hasTouch: phone, isMobile: phone, colorScheme: theme, timezoneId: 'UTC', locale: 'en-US', reducedMotion: 'reduce' });
    await configureContext(context);
    const page = await context.newPage();
    await page.clock.install({ time: new Date(SEED_NOW) });
    page.setDefaultTimeout(8000);
    return { context, page };
  };
  const visit = async (page: Page, route: string, theme: 'light' | 'dark') => {
    await page.goto(WEB + route, { waitUntil: 'load' });
    await page.waitForLoadState('networkidle');
    const toggle = page.getByRole('button', { name: `Switch to the ${theme} theme` });
    if (await page.locator('html').getAttribute('data-theme') !== theme && await toggle.count()) await toggle.click();
    await page.addStyleTag({ content: '*,*::before,*::after{transition:none!important;caret-color:transparent!important}' });
    await settle(page);
    await installWordBreaks(page);
  };

  // record-rows (R3.2): one entry, no screenshot.
  if (!match || new RegExp(match).test('record-rows|light|0')) {
    const entry: Record<string, unknown> = { context: 'record-rows', theme: 'light', width: 0, rows: [] };
    try {
      for (const record of RECORD_ROWS) {
        const { context, page } = await open(record.seed, record.size, 'light');
        try {
          await visit(page, record.route, 'light');
          let rows = page.locator(record.rows);
          if (record.text) rows = rows.filter({ hasText: record.text });
          await rows.first().waitFor();
          // Per row: the breaks inside a word, and the title's share of the row's content width (the squeeze).
          const measured = await rows.evaluateAll((es, measure) => es.map(row => {
            const title = row.querySelector(measure)!;
            const style = getComputedStyle(row);
            const content = row.getBoundingClientRect().width - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight) - parseFloat(style.borderLeftWidth) - parseFloat(style.borderRightWidth);
            return { text: (title.textContent ?? '').replace(/\s+/g, ' ').trim(), breaks: (window as unknown as { cwmWordBreaks: (e: Element) => number }).cwmWordBreaks(title), share: title.getBoundingClientRect().width / content };
          }), record.measure);
          (entry['rows'] as unknown[]).push({ records: record.records, seed: record.seed, width: record.size.width, rows: measured.length, breaks: measured.reduce((n, r) => n + r.breaks, 0), share: Math.min(...measured.map(r => r.share)), texts: measured.map(r => r.text) });
        } finally { await context.close(); }
      }
    } catch (error) { entry['error'] = String(error); }
    await keep(entry);
  }

  for (const fixture of CONTEXTS) {
    const { theme, size } = fixture;
    if (match && !new RegExp(match).test([fixture.id, theme, size.width].join('|'))) continue;
    const entry: Record<string, unknown> = { context: fixture.id, theme, width: size.width, height: size.height, route: fixture.route };
    const consoleErrors: string[] = [];
    const { context, page } = await open(fixture.seed, size, theme);
    page.on('pageerror', error => consoleErrors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    try {
      await visit(page, fixture.route, theme);
      await fixture.act?.(page);
      entry['screenshot'] = `layouts-${fixture.id}-${theme}-${size.width}.png`;
      // Viewport, not full page: what is in view with the state is the evidence.
      await page.screenshot({ path: resolve(out, String(entry['screenshot'])) });
      Object.assign(entry, await page.evaluate(probe));
      const scan = await new AxeBuilder({ page }).options({ rules: { 'target-size': { enabled: true } } }).analyze();
      entry['axe'] = { violations: scan.violations.map(v => ({ id: v.id, impact: v.impact, nodes: v.nodes.map(n => n.target) })) };
    } catch (error) { entry['error'] = String(error); }
    finally {
      entry['consoleErrors'] = consoleErrors;
      await context.close();
      await keep(entry);
    }
  }
  expect(entries.filter(e => e['error']).map(e => `${key(e)}: ${String(e['error'])}`), 'all contexts captured').toEqual([]);
});

test('layout core tasks', async ({ browser }) => {
  test.skip(only === 'contexts');
  const { runCoreTasks } = await import('./tasks');
  await runCoreTasks(browser, resolve(out, 'tasks'));
  const tasks: { id: string; status: string; clicks: number }[] = JSON.parse(await readFile(resolve(out, 'tasks/tasks.json'), 'utf8'));
  await writeFile(resolve(out, 'layouts-verification.json'), JSON.stringify({ commit, before, tasks }, null, 2));
  expect(tasks.filter(t => t.status !== 'completed').map(t => t.id), 'core tasks complete').toEqual([]);
});
