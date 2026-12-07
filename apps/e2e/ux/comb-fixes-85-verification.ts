import { test, expect, type Locator, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import AxeBuilder from '@axe-core/playwright';
import { configureContext } from './isolation';
import { addSection, seed, setClock } from '../seed';
import { SEED_NOW } from './matrix';

/**
 * Slice 85.1's evidence (Capture scope): the new runtime contexts, the rest-contrast probe (RX), the 320
 * header and More menu (R9, RN) and the core tasks, run once with `UX_BEFORE=ed85f86` against the baseline
 * build and once against HEAD. Fixtures are made by using the app or the host API, never by editing seeds.
 * `UX_FIX` selects `contexts`, `contrast` or `tasks` (all when unset); `UX_FIX_MATCH` reruns a subset of
 * contexts.
 */
const commit = process.env['UX_BEFORE'] || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
const before = Boolean(process.env['UX_BEFORE']);
const out = resolve('ux-output', commit);
const only = process.env['UX_FIX'];

type Panel = readonly [theme: 'light' | 'dark', width: number, height?: number];
type Context = {
  id: string; seed: string; route: string; panels?: readonly Panel[];
  arrange?(): Promise<void>;
  act?(page: Page, width: number): Promise<Record<string, unknown> | void>;
};

const PANELS: readonly Panel[] = [['light', 1440], ['dark', 375]];
const phone = (width: number) => width < 768;
const WEB = 'http://localhost:4200';
const KITCHEN = 'project-kitchen';
const settle = async (page: Page) => { await page.waitForLoadState('networkidle').catch(() => undefined); await page.waitForTimeout(400); };
const named = async (page: Page) => page.evaluate(() => {
  const e = document.activeElement;
  return e && e !== document.body ? (e.getAttribute('aria-label') || (e.textContent ?? '').replace(/\s+/g, ' ').trim()).slice(0, 120) : null;
});
const box = async (l: Locator) => l.boundingBox();
/** Every item's box, the menu's box and whether a label is clipped, read now. */
const menuBoxes = (menu: Locator) => menu.evaluate(m => {
  const r = (e: Element) => { const b = e.getBoundingClientRect(); return { x: Math.round(b.x), y: Math.round(b.y), right: Math.round(b.right), bottom: Math.round(b.bottom) }; };
  return { menu: r(m), viewport: { width: innerWidth, height: innerHeight }, items: [...m.querySelectorAll('[role="menuitem"]')].map(i => ({ name: (i.textContent ?? '').replace(/\s+/g, ' ').trim(), ...r(i), clipped: i.scrollWidth > i.clientWidth })) };
});

const CONTEXTS: Context[] = [
  // R1 (W3-006): Tab from the first source's Add four times; after the fix it is on the third Add.
  { id: 'shortcut-picker-tab', seed: 'nested-projects', route: `/projects/${KITCHEN}`,
    arrange: async () => {
      for (const name of ['Lighting notes', 'Supplier notes']) await addSection(KITCHEN, { type: 'markdown', title: name, config: { markdown: name } } as never).catch(() => undefined);
    },
    act: async page => {
      await page.getByRole('button', { name: 'Add a section', exact: true }).first().click();
      await page.getByRole('button', { name: 'Shortcut', exact: true }).click();
      const adds = page.locator('[data-shortcut-add]:not([disabled])');
      await adds.first().waitFor();
      await adds.first().focus();
      const walk: (string | null)[] = [await named(page)];
      for (let i = 0; i < 4; i++) { await page.keyboard.press('Tab'); walk.push(await named(page)); }
      await settle(page);
      return { sources: await adds.count(), walk };
    } },
  // R2 (W1-014, W2-007): open Pages, then tap an Add section control outside it.
  { id: 'page-settings-dismissed', seed: 'nested-projects', route: `/projects/${KITCHEN}`, panels: [['light', 375]],
    act: async page => {
      const firstFrame = page.locator('[data-section-frame]').first();
      const top0 = (await box(firstFrame))?.y ?? null;
      await page.getByRole('button', { name: /^More (project|workstream) actions$/ }).click();
      await page.getByRole('menuitem', { name: /^Pages of / }).click();
      const popover = page.locator('[data-project-page-manager]').first();
      await popover.waitFor();
      const top1 = (await box(firstFrame))?.y ?? null;
      const pop = await box(popover);
      // After R8 a touch frame's Collapse is inside its Section menu, a lift opener that F1 lets through, and
      // the page is shorter, so the insertion lines on screen sit under Pages; the tap then goes to the first
      // task checkbox whose centre is in view outside Pages. The baseline still taps Collapse.
      const candidates = [page.locator('main').getByRole('button', { name: /^(Add a section|Collapse |Add section )/ }), page.locator('main [data-task-complete]')];
      const checkedBefore = await page.locator('main [data-task-complete]:checked').count();
      let tapped: { x: number; y: number } | null = null;
      for (const inserts of candidates) {
        for (let i = 0; i < await inserts.count() && !tapped; i++) {
          const b = await box(inserts.nth(i));
          if (!b) continue;
          const c = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
          if (c.y < 0 || c.y > page.viewportSize()!.height) continue;
          if (pop && c.x >= pop.x && c.x <= pop.x + pop.width && c.y >= pop.y && c.y <= pop.y + pop.height) continue;
          tapped = c;
        }
        if (tapped) break;
      }
      const target = tapped ? await page.evaluate(({ x, y }) => { const e = document.elementFromPoint(x, y)?.closest('button, input'); return e?.getAttribute('aria-label') ?? e?.textContent?.trim() ?? null; }, tapped) : null;
      if (tapped) await page.touchscreen.tap(tapped.x, tapped.y);
      await settle(page);
      return { firstFrameTop: { closed: top0, open: top1 }, popover: pop, tapped, target,
        collapsedAfter: await page.locator('main').getByRole('button', { name: /^Expand / }).count(),
        popoverOpen: await popover.evaluate(e => e.matches(':popover-open')).catch(() => false),
        dialogOpened: await page.locator('[data-section-create-dialog]').isVisible(),
        sectionMenuOpened: await page.locator('[data-section-menu]:popover-open').count(),
        checked: { before: checkedBefore, after: await page.locator('main [data-task-complete]:checked').count() } };
    } },
  // R4 (W2-004): at 375 the arrival from Today; at 1440 a scroll that sticks the bar.
  { id: 'sticky-add-stuck', seed: 'overdue-chaos', route: '/app', panels: [['light', 375]],
    act: async page => {
      await page.getByRole('link', { name: /Review rejected rows/ }).first().click();
      await page.locator('[data-task-row][data-arrived], [data-task-row]').first().waitFor();
      await settle(page);
      return stuckProbe(page);
    } },
  { id: 'sticky-add-stuck', seed: 'agent-heavy', route: '/projects/project-work-manager', panels: [['dark', 1440]],
    act: async page => {
      const bar = page.locator('[data-quick-create]').first();
      await bar.waitFor();
      await page.locator('main.workspace').evaluate((scroller, selector) => {
        const b = document.querySelector(selector)!.getBoundingClientRect();
        scroller.scrollTop += b.top - scroller.getBoundingClientRect().top + 24;
      }, '[data-quick-create]');
      await settle(page);
      return stuckProbe(page);
    } },
  // R9 and L6-030: the 320 header.
  { id: 'header-320', seed: 'nested-projects', route: `/projects/${KITCHEN}`, panels: [['light', 320, 640]],
    act: async page => {
      await settle(page);
      return page.evaluate(() => {
        const h = document.querySelector('app-project-header')?.getBoundingClientRect();
        const h1 = document.querySelector('h1')?.getBoundingClientRect();
        return { headerTop: h?.top, h1Top: h1?.top, h1FromHeader: h && h1 ? Math.round(h1.top - h.top) : null,
          topBar: (document.querySelector('app-top-bar')?.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 80) };
      });
    } },
  // RN (note-2026-12-06-001): the More menu at 320, read at once and after 500 ms.
  { id: 'more-320', seed: 'nested-projects', route: `/projects/${KITCHEN}`, panels: [['light', 320, 640]],
    act: async page => {
      await page.getByRole('button', { name: /^More (project|workstream) actions$/ }).click();
      const menu = page.getByRole('menu').first();
      await menu.waitFor();
      const t0 = await menuBoxes(menu);
      await page.waitForTimeout(500);
      const t500 = await menuBoxes(menu);
      const anchor = await page.getByRole('button', { name: /^More (project|workstream) actions$/ }).boundingBox();
      const styles = await menu.evaluate(m => { const s = getComputedStyle(m); return { top: s.top, left: s.left, right: s.right, bottom: s.bottom, height: s.height, maxHeight: s.maxHeight, positionTryFallbacks: s.getPropertyValue('position-try-fallbacks') || s.getPropertyValue('position-try-options') }; });
      return { t0, t500, anchor, styles };
    } },
  // RN's second menu: the sidebar pencil menu in the drawer at 320.
  { id: 'pencil-320', seed: 'nested-projects', route: `/projects/${KITCHEN}`, panels: [['light', 320, 640]],
    act: async page => {
      await page.getByRole('button', { name: 'Menu', exact: true }).click();
      await page.locator('app-sidebar').getByRole('button', { name: /^(Edit project|Pages and workstreams)$/ }).click();
      const menu = page.getByRole('menu').first();
      await menu.waitFor();
      const t0 = await menuBoxes(menu);
      await page.waitForTimeout(500);
      return { t0, t500: await menuBoxes(menu) };
    } },
];

async function stuckProbe(page: Page) {
  return page.evaluate(() => {
    const bar = document.querySelector('[data-quick-create]')!;
    const scroller = document.querySelector('main.workspace')!;
    const b = bar.getBoundingClientRect();
    const plate = bar.querySelector('.quick-create__plate');
    const rows = [...document.querySelectorAll('[data-task-row]')].map(r => r.getBoundingClientRect()).filter(r => r.bottom > b.top && r.top < b.bottom);
    // The row the arrival lands on (Today's link names it), and whether any of it is under the bar.
    const arrived = [...document.querySelectorAll('[data-task-row][data-task-arrived]')].map(r => r.getBoundingClientRect());
    return { barTop: Math.round(b.top), barBottom: Math.round(b.bottom), scrollerTop: Math.round(scroller.getBoundingClientRect().top),
      arrivedRows: arrived.length, arrivedUnderBar: arrived.filter(r => r.top < b.bottom - 0.5 && r.bottom > b.top).length,
      stuck: Math.abs(b.top - scroller.getBoundingClientRect().top) < 1, plate: plate ? getComputedStyle(plate).backgroundColor : null,
      dataStuck: bar.hasAttribute('data-stuck'), rowsUnderBar: rows.length };
  });
}

/** RX: each section tool's effective opacity at rest and the token it reads (the contrast is measured on paint). */
function restContrast() {
  const tools = [...document.querySelectorAll('.section-frame__header .tool')].filter(t => (t as HTMLElement).offsetParent);
  return tools.slice(0, 5).map(tool => {
    let alpha = 1;
    for (let n: Element | null = tool.querySelector('svg') ?? tool; n; n = n.parentElement) { alpha *= Number(getComputedStyle(n).opacity); if (n.matches('[data-section-frame]')) break; }
    return { tool: tool.getAttribute('aria-label'), opacity: Number(alpha.toFixed(3)), restToken: getComputedStyle(document.documentElement).getPropertyValue('--canvas-chrome-rest-opacity').trim() };
  });
}

async function paintedContrast([shown, hidden]: readonly [string, string]) {
  const pixels = async (b64: string) => {
    const bitmap = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob());
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const g = canvas.getContext('2d')!; g.drawImage(bitmap, 0, 0);
    return g.getImageData(0, 0, bitmap.width, bitmap.height).data;
  };
  const [a, b] = [await pixels(shown), await pixels(hidden)];
  const lum = (d: Uint8ClampedArray, i: number) => { const f = (c: number) => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(d[i]!) + 0.7152 * f(d[i + 1]!) + 0.0722 * f(d[i + 2]!); };
  let best = 1;
  for (let i = 0; i < a.length; i += 4) { const [l1, l2] = [lum(a, i), lum(b, i)].sort((x, y) => y - x); best = Math.max(best, (l1! + 0.05) / (l2! + 0.05)); }
  return Number(best.toFixed(2));
}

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

test('comb fixes 85 runtime contexts', async ({ browser }) => {
  test.skip(Boolean(only) && only !== 'contexts');
  await mkdir(out, { recursive: true });
  const match = process.env['UX_FIX_MATCH'];
  const file = resolve(out, 'comb-fixes-85-contexts.json');
  const entries: Record<string, unknown>[] = match ? await readFile(file, 'utf8').then(s => JSON.parse(s).entries).catch(() => []) : [];
  const key = (e: Record<string, unknown>) => [e['context'], e['theme'], e['width']].join('|');
  for (const fixture of CONTEXTS) for (const [theme, width, height] of fixture.panels ?? PANELS) {
    if (match && !new RegExp(match).test([fixture.id, theme, width].join('|'))) continue;
    const entry: Record<string, unknown> = { context: fixture.id, theme, width, route: fixture.route };
    const consoleErrors: string[] = [];
    await seed(fixture.seed); await setClock(SEED_NOW);
    await fixture.arrange?.();
    const { context, page } = await open(browser, theme, width, height);
    page.on('pageerror', error => consoleErrors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') consoleErrors.push(message.text()); });
    try {
      await goto(page, fixture.route, theme);
      Object.assign(entry, (await fixture.act?.(page, width)) ?? {});
      entry['screenshot'] = `comb-fixes-85-${fixture.id}-${theme}-${width}.png`;
      // Viewport, not full page: what is in view with the state is the evidence.
      await page.screenshot({ path: resolve(out, String(entry['screenshot'])) });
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

test('comb fixes 85 rest contrast', async ({ browser }) => {
  test.skip(Boolean(only) && only !== 'contrast');
  await mkdir(out, { recursive: true });
  const results: Record<string, unknown>[] = [];
  for (const theme of ['light', 'dark'] as const) {
    await seed('nested-projects'); await setClock(SEED_NOW);
    const { context, page } = await open(browser, theme, 1440);
    await goto(page, `/projects/${KITCHEN}`, theme);
    await page.mouse.move(2, 2);
    await page.locator('[data-section-frame]').first().waitFor();
    await settle(page);
    const tools = await page.evaluate(restContrast);
    // Painted, not computed: the icon's strongest pixel against the same pixel with the icon hidden.
    const tool = page.locator('.section-frame__header .tool').first();
    const shown = (await tool.screenshot()).toString('base64');
    await tool.evaluate(t => { (t.querySelector('svg') as SVGElement).style.visibility = 'hidden'; });
    const hidden = (await tool.screenshot()).toString('base64');
    await tool.evaluate(t => { (t.querySelector('svg') as SVGElement).style.visibility = ''; });
    const painted = await page.evaluate(paintedContrast, [shown, hidden] as const);
    results.push({ theme, painted, tools });
    await context.close();
  }
  await writeFile(resolve(out, 'comb-fixes-85-contrast.json'), JSON.stringify({ commit, before, results }, null, 2));
  console.log(JSON.stringify(results));
});

test('comb fixes 85 core tasks', async ({ browser }) => {
  test.skip(Boolean(only) && only !== 'tasks');
  // The rig sets `UX_BEFORE_TREE`, so `tasks.ts` uses the tree's controls on the `ed85f86` baseline too.
  const { runCoreTasks } = await import('./tasks');
  await runCoreTasks(browser, resolve(out, 'tasks'));
  const tasks: { id: string; status: string; clicks: number; steps: { action: string; status: string }[] }[] = JSON.parse(await readFile(resolve(out, 'tasks/tasks.json'), 'utf8'));
  await writeFile(resolve(out, 'comb-fixes-85-verification.json'), JSON.stringify({ commit, before, tasks }, null, 2));
  expect(tasks.filter(t => t.status !== 'completed').map(t => t.id), 'core tasks complete').toEqual([]);
});
