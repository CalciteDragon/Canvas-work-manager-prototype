import { test, expect, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { configureContext } from './isolation';
import { seed, setClock, type Persona } from '../seed';
import { SEED_NOW } from './matrix';

/**
 * Slice 83's evidence (Capture scope): the agents page's runtime contexts, light at 1440 and dark at
 * 375, run once with `UX_BEFORE=ca5af95` against the baseline build and once against HEAD, and the
 * core tasks. A context with `after: true` has no before (the control it opens does not exist at the
 * baseline). Fixtures are made by using the app or a routed write, never by editing seeds. `UX_FIX`
 * selects `contexts` or `tasks` (both when unset); `UX_FIX_MATCH` reruns a subset of contexts.
 */
const commit = process.env['UX_BEFORE'] || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const before = Boolean(process.env['UX_BEFORE']);
const out = resolve('ux-output', commit);
const only = process.env['UX_FIX'];

type Context = {
  id: string; seed: string; route: string; persona?: Persona; after?: boolean;
  act?(page: Page, width: number): Promise<void>;
};

const PANELS = [['light', 1440], ['dark', 375]] as const;
const phone = (width: number) => width < 768;
const WEB = 'http://localhost:4200';
const settle = async (page: Page) => { await page.waitForLoadState('networkidle').catch(() => undefined); await page.waitForTimeout(400); };
const card = (page: Page, id: string) => page.locator(`[data-agent-connection][data-connection-id="${id}"]`);
const cards = async (page: Page) => { await page.locator('[data-agent-connection]').first().waitFor(); };

const CONTEXTS: Context[] = [
  { id: 'settings-agents', seed: 'agent-heavy', route: '/settings/agents', act: async page => { await cards(page); await settle(page); } },
  { id: 'agent-connect-dialog', seed: 'agent-heavy', route: '/settings/agents', after: true,
    act: async page => {
      await page.getByRole('button', { name: 'Connect agent', exact: true }).click();
      await page.getByRole('dialog', { name: 'Connect an agent' }).waitFor();
      await settle(page);
    } },
  { id: 'agent-setup', seed: 'agent-heavy', route: '/settings/agents', after: true,
    act: async page => {
      await page.getByRole('button', { name: 'Connect agent', exact: true }).click();
      await page.getByLabel('Name', { exact: true }).fill('Zed');
      await page.getByRole('button', { name: 'Connect', exact: true }).click();
      await page.getByRole('dialog', { name: 'Set up Zed' }).waitFor();
      await settle(page);
    } },
  // Before: one click revokes Cursor with no dialog. After (R3.1): the danger dialog.
  { id: 'agent-revoke-confirm', seed: 'agent-heavy', route: '/settings/agents',
    act: async page => {
      await cards(page);
      await card(page, 'agent-cursor').locator('[data-agent-revoke]').click();
      if (before) await expect(card(page, 'agent-cursor').locator('[data-agent-revoked]')).toBeVisible();
      else await page.getByRole('dialog', { name: 'Revoke “Cursor”?' }).waitFor();
      await settle(page);
    } },
  { id: 'agent-revoked-card', seed: 'agent-heavy', route: '/settings/agents',
    act: async page => { await cards(page); await card(page, 'agent-old').scrollIntoViewIfNeeded(); await settle(page); } },
  // Claude's permission write held, so the card's pending state is what is in view (R5.1).
  { id: 'agent-saved', seed: 'agent-heavy', route: '/settings/agents',
    act: async page => {
      await cards(page);
      await page.route('**/api/agent-connections/agent-claude', async route => {
        if (route.request().method() !== 'PATCH') return route.fallback();
        await new Promise(done => setTimeout(done, 1500));
        await route.fallback();
      });
      await card(page, 'agent-claude').locator('[data-permission="projects.write"]').click();
      await page.waitForTimeout(300);
    } },
  { id: 'agents-empty-alex', seed: 'agent-heavy', route: '/settings/agents', persona: 'user-alex',
    act: async page => { await page.locator('[data-agents-empty]').waitFor(); await settle(page); } },
];

/** What the records name: the page's controls, each card's grant and Revoke, the status lines, dialogs and widths. */
function probe() {
  const text = (e: Element | null) => (e?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 400) || null;
  const name = (e: Element | null) => {
    if (!e) return null;
    const copy = e.cloneNode(true) as Element;
    copy.querySelectorAll('[aria-hidden="true"]').forEach(icon => icon.remove());
    return (e.getAttribute('aria-label') || copy.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 200);
  };
  const box = (e: Element | null) => { if (!e) return null; const r = e.getBoundingClientRect(); return { x: Math.round(r.x), y: Math.round(r.y), width: Math.round(r.width), height: Math.round(r.height) }; };
  const active = document.activeElement;
  const main = document.querySelector('main') ?? document.body;
  const dialog = document.querySelector('dialog[open]');
  return {
    url: location.pathname,
    focus: active && active !== document.body ? { name: name(active), tag: active.tagName } : null,
    intro: text(document.querySelector('.agents__intro')),
    empty: text(document.querySelector('[data-agents-empty]')),
    pageAlerts: [...document.querySelectorAll('app-agent-connections-page [role="alert"]')].map(e => text(e)).filter(Boolean),
    mainButtons: [...main.querySelectorAll('button')].filter(b => b.getBoundingClientRect().width > 0).map(b => ({ name: name(b), box: box(b) })),
    cards: [...document.querySelectorAll('[data-agent-connection]')].map(c => {
      const revoke = c.querySelector('[data-agent-revoke]') as HTMLElement | null;
      const style = revoke ? getComputedStyle(revoke) : null;
      // Where the card's content ends, against the card's own width (L1-027).
      const right = Math.max(...[...c.querySelectorAll('label, legend, .agents__note, h2, [data-agent-last-used], [role="status"]')].map(e => e.getBoundingClientRect().right));
      return {
        id: c.getAttribute('data-connection-id'), heading: text(c.querySelector('h2')), revoked: Boolean(c.querySelector('[data-agent-revoked]')),
        box: box(c), contentRight: Number.isFinite(right) ? Math.round(right) : null,
        checkboxes: [...c.querySelectorAll('input[type="checkbox"]')].map(i => ({ permission: i.getAttribute('data-permission'), checked: (i as HTMLInputElement).checked, disabled: (i as HTMLInputElement).disabled, ariaDisabled: i.getAttribute('aria-disabled') })),
        status: [...c.querySelectorAll('[role="status"]')].map(s => text(s)),
        text: text(c),
        revoke: revoke ? { name: name(revoke), className: revoke.className, disabled: (revoke as HTMLButtonElement).disabled, opacity: style!.opacity, cursor: style!.cursor, color: style!.color, borderColor: style!.borderColor } : null,
      };
    }),
    dialog: dialog ? { name: name(dialog.querySelector('h2, h1')), text: text(dialog), buttons: [...dialog.querySelectorAll('button')].map(b => name(b)) } : null,
    overflow: { document: document.documentElement.scrollWidth, viewport: innerWidth },
  };
}

test('agent connections runtime contexts', async ({ browser }) => {
  test.skip(only === 'tasks');
  await mkdir(out, { recursive: true });
  const match = process.env['UX_FIX_MATCH'];
  const file = resolve(out, 'agent-connections-contexts.json');
  const entries: Record<string, unknown>[] = match ? await readFile(file, 'utf8').then(s => JSON.parse(s).entries).catch(() => []) : [];
  const key = (e: Record<string, unknown>) => [e['context'], e['theme'], e['width']].join('|');
  for (const fixture of CONTEXTS) for (const [theme, width] of PANELS) {
    if (before && fixture.after) continue;
    if (match && !new RegExp(match).test([fixture.id, theme, width].join('|'))) continue;
    const entry: Record<string, unknown> = { context: fixture.id, theme, width, route: fixture.route, persona: fixture.persona ?? 'user-demo' };
    const consoleErrors: string[] = [];
    await seed(fixture.seed); await setClock(SEED_NOW);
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
      await fixture.act?.(page, width);
      entry['screenshot'] = `agent-connections-${fixture.id}-${theme}-${width}.png`;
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

test('agent connections core tasks', async ({ browser }) => {
  test.skip(only === 'contexts');
  const { runCoreTasks } = await import('./tasks');
  await runCoreTasks(browser, resolve(out, 'tasks'));
  const tasks: { id: string; status: string; clicks: number; steps: { action: string; status: string }[] }[] = JSON.parse(await readFile(resolve(out, 'tasks/tasks.json'), 'utf8'));
  await writeFile(resolve(out, 'agent-connections-verification.json'), JSON.stringify({ commit, before, tasks }, null, 2));
  // T10 is the known dead end at the baseline only; after Step 1 it must complete like the rest.
  const knownDeadEnd = (t: (typeof tasks)[number]) => before && t.id === 'T10' && t.steps.filter(s => s.status === 'blocked').map(s => s.action).join() === 'Find Connect agent control';
  expect(tasks.filter(t => t.status !== 'completed' && !knownDeadEnd(t)).map(t => t.id), 'core tasks complete').toEqual([]);
});
