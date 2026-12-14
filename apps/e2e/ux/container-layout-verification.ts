import { test, type Browser, type BrowserContextOptions, type Locator, type Page } from '@playwright/test';
import { execFileSync } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { configureContext } from './isolation';
import type { ProjectSection } from '@cwm/contracts';
import { api, createRoot, seed, setClock } from '../seed';
import { SEED_NOW } from './matrix';

/**
 * Slice 85.5's design review set (the plan's V list and Capture scope's "new surfaces"), outside `MATRIX`. Two parts:
 * - **product** (`CL_PART=product`): Kitchen in flow (`nested-projects`) and Website launch in grid (`busy-week`) at
 *   1440, 1024 mouse, 1024 touch and 375 touch, both themes: at rest, the canvas's top right (where the picker goes),
 *   hover on a section, hover and focus on a between-section add, a grid gap and the end add, hover, focus, keyboard
 *   preview and mid-drag on a resize handle, mid-drag move in flow and grid, a collapsed section, the empty canvas.
 *   It runs unchanged on the "before" build (`UX_BEFORE=e56c93a…`), so a step the build cannot do is recorded, never
 *   thrown.
 * - **lab** (`CL_PART=lab`): the Design Lab's Container layout specimen (`[data-panel="container-layout"]`), each
 *   alternative (A, B, C) of the picker, the add-section controls and the resize handle: the live canvas in flow and
 *   grid, the state boards (rest, hover, focus-visible, pressed, disabled or dragging), live hover, focus, keyboard
 *   preview and pointer mid-drag, the touch rows, forced colours, and the move preview (dark and light).
 * Every capture is `reducedMotion: 'reduce'` with animations disabled; the frame strips (step 7) set `no-preference`.
 * Output: `ux-output/<commit>/container-layout/` and its `container-layout.json`.
 */
const commit = process.env['UX_BEFORE'] || execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
// `CL_OUT` names a review folder of its own (e.g. `ux-output/62ba1a9-review3`): stills in `stills/`, strips in `strips/`.
const root = process.env['CL_OUT'] ? resolve(process.env['CL_OUT']) : resolve('ux-output', commit, 'container-layout');
const out = process.env['CL_OUT'] ? resolve(root, 'stills') : root;
const stripsOut = process.env['CL_OUT'] ? resolve(root, 'strips') : resolve(root, 'frames');
const part = process.env['CL_PART'] ?? 'all';
type Theme = 'dark' | 'light';
interface Device { id: string; width: number; height: number; touch: boolean }
const DEVICES: Device[] = [
  { id: '1440', width: 1440, height: 900, touch: false },
  { id: '1024', width: 1024, height: 768, touch: false },
  { id: '1024t', width: 1024, height: 768, touch: true },
  { id: '375t', width: 375, height: 812, touch: true },
];
/**
 * The product set (round 3): 1440, 1024 mouse (for the before/after compare), 1024 touch, 800 mouse (round 3b: a
 * 4-column grid card's header tools on a fine pointer), 768 mouse and 375 touch.
 */
const PRODUCT_DEVICES: Device[] = [
  DEVICES[0]!, DEVICES[1]!, DEVICES[2]!,
  { id: '800', width: 800, height: 900, touch: false },
  { id: '768', width: 768, height: 1024, touch: false },
  DEVICES[3]!,
];
const THEMES: Theme[] = ['dark', 'light'];
/** `CL_DEVICES` and `CL_THEMES` narrow a run (e.g. `1440,1024t,768,375t` and `dark`). */
const pick = <T extends { id: string } | Theme>(list: T[], env: string) => list.filter((value) => !process.env[env]
  || process.env[env]!.split(',').includes(typeof value === 'string' ? value : (value as { id: string }).id));
interface Entry { file: string; part: string; row: string; alternative: string; state: string; device: string; theme: Theme | 'forced'; note?: string; error?: string }
const entries: Entry[] = [];
const save = () => writeFile(resolve(out, 'container-layout.json'), JSON.stringify({ commit, part, complete: false, entries }, null, 2));

async function open(browser: Browser, device: Device, theme: Theme, extra: BrowserContextOptions = {}, clock = true) {
  const context = await browser.newContext({ viewport: { width: device.width, height: device.height }, hasTouch: device.touch, isMobile: device.touch, colorScheme: theme, timezoneId: 'UTC', locale: 'en-US', reducedMotion: 'reduce', ...extra });
  await configureContext(context);
  const page = await context.newPage();
  // The strips keep the page's own timers and frames (a fake clock would hold back the motion's requestAnimationFrame).
  if (clock) await page.clock.install({ time: new Date(SEED_NOW) });
  return { context, page };
}

async function go(page: Page, route: string, theme: Theme, motion = false) {
  await page.goto(`http://localhost:4200${route}`);
  await page.locator('[data-identity-name]').waitFor();
  if (await page.locator('html').getAttribute('data-theme') !== theme) await page.getByRole('button', { name: `Switch to the ${theme} theme` }).click();
  await page.addStyleTag({ content: motion ? '*,*::before,*::after { caret-color:transparent!important }' : '*,*::before,*::after { animation:none!important; transition:none!important; caret-color:transparent!important }' });
  await page.waitForLoadState('networkidle');
}

/** One screenshot; a step the build cannot take is recorded with its error and a screenshot of what was there. */
type Clip = { x: number; y: number; width: number; height: number };
async function shoot(page: Page, entry: Omit<Entry, 'file'>, act: () => Promise<Locator | Clip | null | void>) {
  const file = `${entry.part}-${entry.row}-${entry.alternative}-${entry.state}-${entry.device}-${entry.theme}.png`.replaceAll('--', '-');
  const record: Entry = { ...entry, file };
  try {
    const target = await act();
    // A clip of the page, never an element screenshot: Chromium's element capture of a tall element changes the
    // device metrics for the shot, which drops the emulated coarse pointer (round 1's touch captures).
    if (target && 'screenshot' in target) {
      const box = (await target.boundingBox())!;
      const viewport = page.viewportSize()!;
      const x = Math.max(0, box.x); const y = Math.max(0, box.y);
      await page.screenshot({ path: resolve(out, file), animations: 'disabled', clip: { x, y, width: Math.min(box.x + box.width, viewport.width) - x, height: Math.min(box.y + box.height, viewport.height) - y } });
    } else if (target) await page.screenshot({ path: resolve(out, file), animations: 'disabled', clip: target });
    else await page.screenshot({ path: resolve(out, file), animations: 'disabled' });
  } catch (error) {
    record.error = String(error).split('\n')[0]!.slice(0, 240);
    await page.screenshot({ path: resolve(out, file), animations: 'disabled' }).catch(() => undefined);
  }
  entries.push(record);
  await save();
}

/**
 * Spans for the review set (the seeds are mostly full width): Kitchen 12, 8, 6, then 4; Website launch 6, 6, 4, 4,
 * then 12, as step 0's spike did, so rows hold 4, 6 and 8 spans and a grid gap of 4 free columns.
 */
async function shape(projectId: string) {
  const sections = await api.get<ProjectSection[]>(`/api/projects/${projectId}/sections`);
  const spans = projectId === 'project-kitchen' ? [12, 8, 6] : [6, 6, 4, 4];
  for (const [index, section] of sections.entries()) await api.patch(`/api/sections/${section.id}`, { columnSpan: spans[index] ?? (projectId === 'project-kitchen' ? 4 : 12) });
}

const canvas = (page: Page) => page.locator('[data-section-canvas]');
const item = (page: Page, index: number) => page.locator('[data-section-canvas] .section-canvas__item').nth(index);
const endHandle = (scope: Locator) => scope.locator('app-section-resize-handle[data-edge="end"] [data-resize-handle]');

/** The canvas bar's picker with 24 px of padding on every side and its tooltip in frame (a viewport clip). */
async function productPickerClip(page: Page): Promise<Clip> {
  const boxes = await page.locator('[data-canvas-bar] [role="group"]').first().evaluate((group) => {
    const host = group.closest('[data-canvas-bar]') ?? group;
    const rects = [group.getBoundingClientRect(), ...[...host.querySelectorAll('[data-layout-tip]')]
      .filter((tip) => Number(getComputedStyle(tip).opacity) > 0 && tip.getBoundingClientRect().width > 0).map((tip) => tip.getBoundingClientRect())];
    return { x: Math.min(...rects.map((r) => r.left)), y: Math.min(...rects.map((r) => r.top)), r: Math.max(...rects.map((r) => r.right)), b: Math.max(...rects.map((r) => r.bottom)) };
  });
  const viewport = page.viewportSize()!;
  const pad = 24;
  const x = Math.max(0, boxes.x - pad); const y = Math.max(0, boxes.y - pad);
  return { x, y, width: Math.min(viewport.width, boxes.r + pad) - x, height: Math.min(viewport.height, boxes.b + pad) - y };
}

/** A touch press on `target`'s centre through CDP (a touch pointer), moved `dx` px in `steps` steps and held. */
async function touchPress(page: Page, target: Locator, dx: number, steps = 8) {
  const box = (await target.boundingBox())!;
  const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
  const session = await page.context().newCDPSession(page);
  const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', x: number) =>
    session.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y: start.y, id: 1 }] });
  await touch('touchStart', start.x);
  let at = start.x;
  const move = async (by: number, count = steps) => { const from = at; for (let step = 1; step <= count; step += 1) await touch('touchMove', from + (by * step) / count); at = from + by; };
  if (dx) await move(dx);
  return { move, release: async () => { await touch('touchEnd', at); await session.detach(); } };
}

const sectionsOf = async (projectId: string) => (await api.get<ProjectSection[]>(`/api/projects/${projectId}/sections?pageId=page-${projectId}`)).sort((a, b) => a.position - b.position);
const placed = (page: Page, id: string) => page.locator(`[data-section-canvas] > [data-section-id="${id}"]`);
/** No running animation on the canvas, its plates, the handles' bars or a View Transition. */
const settled = (page: Page) => page.waitForFunction(() => !document.documentElement.hasAttribute('data-canvas-motion')
  && document.getAnimations().every((animation) => {
    const effect = animation.effect as KeyframeEffect | null;
    const target = effect?.target as Element | null;
    return !(effect?.pseudoElement ?? '').startsWith('::view-transition')
      && target?.matches('[data-section-canvas] > *, [data-section-canvas] > * > .section-canvas__plate, [data-section-canvas] > * > app-section-resize-handle .mark, .cdk-drag-preview, .cdk-drag-preview *') !== true
      && target?.closest('[data-canvas-bar]') == null;
  }), undefined, { timeout: 30_000, polling: 'raf' }).catch(() => undefined);

/**
 * Round 3's product set (the built result): Kitchen in flow (`nested-projects`, spans 12, 8, 6, 4) and Website launch
 * in grid (`busy-week`, spans 6, 6, 4, 4, 12), each state on a fresh seed and page; the read-only picker on the
 * archived Legacy attic. Every capture is a viewport screenshot or a clip of it (never an element screenshot).
 */
async function productRows(browser: Browser) {
  for (const theme of pick(THEMES, 'CL_THEMES')) for (const device of pick(PRODUCT_DEVICES, 'CL_DEVICES')) {
    const mouse = !device.touch;
    const picker = device.width >= 768;
    const resizes = device.width >= 768;
    const base = { part: 'product', alternative: 'current', device: device.id, theme } as const;
    for (const [row, seedName, route] of [['kitchen-flow', 'nested-projects', '/projects/project-kitchen'], ['launch-grid', 'busy-week', '/projects/project-launch']] as const) {
      const grid = row === 'launch-grid';
      const visible = (page: Page, selector: string) => page.locator(selector).evaluateAll((elements) => elements.some((element) => {
        const box = element.getBoundingClientRect(); const style = getComputedStyle(element);
        return box.width > 0 && box.height > 0 && style.visibility !== 'hidden' && style.display !== 'none';
      }));
      // What this width offers (the shell below 60rem has no picker, no resize and no grid; touch has no grip).
      await seed(seedName); await setClock(SEED_NOW); await shape(route.split('/').at(-1)!);
      const offers = await (async () => {
        const { context, page } = await open(browser, device, theme);
        try {
          await go(page, route, theme); await canvas(page).waitFor();
          const found = {
            picker: await visible(page, '[data-canvas-bar] [data-layout-option]'),
            handles: await visible(page, '[data-section-canvas] app-section-resize-handle[data-edge="end"] [data-resize-handle]'),
            sectionMenu: await visible(page, '[data-section-canvas] [data-section-menu-open]'),
            grip: await visible(page, '[data-section-canvas] [data-section-drag-handle]'),
            between: await page.locator('app-insertion-point[data-insertion-point="before"] button').count() > 0,
            gap: await visible(page, 'app-insertion-point[data-insertion-point="gap"] button'),
            collapse: await visible(page, '[data-section-canvas] [data-section-collapse]'),
            gridClass: await canvas(page).evaluate((element) => element.classList.contains('section-canvas--grid')),
          };
          entries.push({ ...base, row, state: 'offers', file: '', note: JSON.stringify(found) });
          return found;
        } finally { await context.close(); }
      })();
      const run = async (state: string, act: (page: Page) => Promise<Locator | Clip | null | void>, motion = false, forced = false) => {
        await seed(seedName); await setClock(SEED_NOW); await shape(route.split('/').at(-1)!);
        const { context, page } = await open(browser, device, theme, { ...(motion ? { reducedMotion: 'no-preference' } : {}), ...(forced ? { forcedColors: 'active' } : {}) });
        page.setDefaultTimeout(10_000);
        try {
          await go(page, route, theme, motion);
          await canvas(page).waitFor();
          await shoot(page, { ...base, row, state, ...(forced ? { theme: 'forced' as const } : {}) }, () => act(page));
        } finally { await context.close(); }
      };
      // A keyboard resize step: the fake clock holds the frame the draft renders on, so it is run on until the badge
      // shows (round 3's stills showed the focus state instead of the draft).
      const keyboardResize = async (page: Page) => {
        const handle = endHandle(resizable(page)); await handle.scrollIntoViewIfNeeded();
        await page.keyboard.press('Shift'); await handle.focus();
        await page.keyboard.press('ArrowRight');
        for (let tick = 0; tick < 20 && await page.locator('[data-span-badge]').count() === 0; tick += 1) await page.clock.runFor(100);
        await page.locator('[data-span-badge]').waitFor({ timeout: 5_000 });
      };
      await run('rest', async (page) => { await page.mouse.move(0, 0); });
      // Where the picker sits: the canvas's top right, under the header.
      await run('top-right', async (page) => {
        const box = (await canvas(page).boundingBox())!;
        const groups = await page.getByRole('group', { name: 'Layout' }).count();
        entries.push({ ...base, row, state: 'picker-count', file: '', note: `Layout groups on the page: ${groups}` });
        const width = Math.min(560, box.width);
        return { x: box.x + box.width - width, y: Math.max(0, box.y - 120), width, height: 280 };
      });
      const pressedMode = grid ? 'grid' : 'flow';
      const other = grid ? 'flow' : 'grid';
      const option = (page: Page, mode: string) => page.locator(`[data-canvas-bar] [data-layout-option="${mode}"]`);
      if (picker && offers.picker) {
        await run('picker-rest', async (page) => { await page.mouse.move(0, 0); return productPickerClip(page); });
        await run('picker-focus-pressed', async (page) => { await page.keyboard.press('Shift'); await option(page, pressedMode).focus(); return productPickerClip(page); });
        await run('picker-focus-unpressed', async (page) => { await page.keyboard.press('Shift'); await option(page, pressedMode).focus(); await page.keyboard.press(grid ? 'ArrowLeft' : 'ArrowRight'); return productPickerClip(page); });
        if (mouse) {
          await run('picker-hover-unpressed', async (page) => { await option(page, other).hover(); await page.waitForTimeout(150); return productPickerClip(page); });
          await run('picker-hover-pressed', async (page) => { await option(page, pressedMode).hover(); await page.waitForTimeout(150); return productPickerClip(page); });
          await run('picker-pressing', async (page) => { await option(page, other).hover(); await page.mouse.down(); return productPickerClip(page); });
        }
      }
      if (mouse && offers.between) {
        await run('hover-section', async (page) => { await item(page, 1).hover(); });
        await run('hover-between', async (page) => { await item(page, 1).locator('app-insertion-point[data-insertion-point="before"] button').hover(); return null; });
        await run('focus-between', async (page) => {
          await page.keyboard.press('Shift');
          await item(page, 1).locator('app-insertion-point[data-insertion-point="before"] button').focus();
        });
        await run('hover-end', async (page) => { const add = page.locator('[data-canvas-add]'); await add.scrollIntoViewIfNeeded(); await add.hover(); });
        await run('focus-end', async (page) => { await page.keyboard.press('Shift'); const add = page.locator('[data-canvas-add]'); await add.scrollIntoViewIfNeeded(); await add.focus(); });
        if (grid && offers.gap) {
          await run('hover-gap', async (page) => { const gap = page.locator('app-insertion-point[data-insertion-point="gap"] button').first(); await gap.scrollIntoViewIfNeeded(); await gap.hover(); });
          await run('focus-gap', async (page) => { await page.keyboard.press('Shift'); const gap = page.locator('app-insertion-point[data-insertion-point="gap"] button').first(); await gap.scrollIntoViewIfNeeded(); await gap.focus(); });
        }
      } else {
        await run('end-add', async (page) => { const add = page.locator('[data-canvas-add]'); await add.scrollIntoViewIfNeeded(); });
      }
      const resizable = (page: Page) => page.locator('[data-section-canvas] :is(.section-canvas__item--span-6, .section-canvas__item--span-8)').first();
      if (resizes && offers.handles) {
        if (mouse) {
          await run('hover-resize', async (page) => { const handle = endHandle(resizable(page)); await handle.scrollIntoViewIfNeeded(); await handle.hover(); });
          await run('focus-resize', async (page) => { await page.keyboard.press('Shift'); const handle = endHandle(resizable(page)); await handle.scrollIntoViewIfNeeded(); await handle.focus(); });
          await run('keyboard-resize', keyboardResize);
          await run('drag-resize', async (page) => {
            const handle = endHandle(resizable(page)); await handle.scrollIntoViewIfNeeded();
            const box = (await handle.boundingBox())!;
            await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
            await page.mouse.move(box.x + box.width / 2 + 220, box.y + box.height / 2, { steps: 8 });
          });
          await run('width-menu', async (page) => {
            const card = resizable(page); await card.scrollIntoViewIfNeeded(); await card.hover();
            await card.locator('[data-section-width]').first().click();
            await page.locator('[data-width-menu]:popover-open').waitFor();
          });
        } else {
          await run('rest-resize-handle', async (page) => { await resizable(page).scrollIntoViewIfNeeded(); });
          await run('drag-resize', async (page) => {
            const handle = endHandle(resizable(page)); await handle.scrollIntoViewIfNeeded();
            await touchPress(page, handle, 220);
          });
        }
      }
      if (offers.sectionMenu) await run('section-menu', async (page) => {
        // The first Section button that shows (round 3c: on a fine pointer only a narrow card shows one).
        const open = page.locator('[data-section-canvas] [data-section-menu-open]:visible').first();
        await open.scrollIntoViewIfNeeded(); if (mouse) await open.hover();
        await open.click(); await page.locator('[data-section-menu]:popover-open').waitFor();
      });
      // Design review round 3c (item 3): Website launch's 4-column cards (Progress, Reflections) at 800 with a mouse: at
      // rest, on hover and with the first one's Section menu open, clipped to the row (and the open menu).
      if (grid && mouse && device.id === '800') {
        const fourColumn = (page: Page) => page.locator('[data-section-canvas] > .section-canvas__item--span-4');
        const rowClip = async (page: Page): Promise<Clip> => {
          const rects = await page.locator('[data-section-canvas] > .section-canvas__item--span-4, [data-section-menu]:popover-open').evaluateAll((elements) =>
            elements.map((element) => element.getBoundingClientRect()).map((r) => ({ l: r.left, t: r.top, r: r.right, b: r.bottom })));
          const viewport = page.viewportSize()!;
          const x = Math.max(0, Math.min(...rects.map((r) => r.l)) - 24); const y = Math.max(0, Math.min(...rects.map((r) => r.t)) - 24);
          return { x, y, width: Math.min(viewport.width, Math.max(...rects.map((r) => r.r)) + 24) - x, height: Math.min(viewport.height, Math.max(...rects.map((r) => r.b)) + 24) - y };
        };
        const toRow = async (page: Page) => { await fourColumn(page).first().evaluate((element) => element.scrollIntoView({ block: 'start' })); await page.mouse.move(0, 0); };
        await run('4col-rest', async (page) => { await toRow(page); return rowClip(page); });
        await run('4col-hover', async (page) => { await toRow(page); await fourColumn(page).first().locator('header').hover(); await page.waitForTimeout(150); return rowClip(page); });
        await run('4col-section-menu', async (page) => {
          await toRow(page); await fourColumn(page).first().hover();
          await fourColumn(page).first().locator('[data-section-menu-open]').click();
          await page.locator('[data-section-menu]:popover-open').waitFor();
          return rowClip(page);
        });
      }
      if (mouse && offers.grip) {
        // Mid-drag move, under motion so the lift's scale and shadow show: carried onto the third placement.
        await run('drag-move', async (page) => {
          const grip = item(page, 0).locator('[data-section-drag-handle], [data-shortcut-drag-handle]').first();
          await grip.scrollIntoViewIfNeeded(); await grip.hover();
          const box = (await grip.boundingBox())!;
          const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
          const target = (await item(page, 2).boundingBox())!;
          const end = { x: target.x + target.width / 2, y: Math.min(target.y + target.height / 2, page.viewportSize()!.height - 60) };
          await page.mouse.move(start.x, start.y); await page.mouse.down();
          for (let step = 1; step <= 30; step += 1) await page.mouse.move(start.x + ((end.x - start.x) * step) / 30, start.y + ((end.y - start.y) * step) / 30);
          await page.waitForTimeout(250); await settled(page);
        }, true);
        if (grid && offers.gridClass && offers.picker) await run('grip-hint', async (page) => {
          await page.keyboard.press('Shift');
          await item(page, 1).locator('[data-section-collapse]').first().focus();
          await page.keyboard.press('ArrowRight');
          await item(page, 1).locator('app-move-hint').first().waitFor({ state: 'visible', timeout: 5_000 });
        });
      }
      if (offers.collapse) await run('collapsed', async (page) => { await page.locator('[data-section-canvas] [data-section-collapse]').first().click(); await page.mouse.move(0, 0); });
      // Forced colours at 1440 (round 3, accessibility nit 9): the picker's focus, a keyboard resize draft and the grip's
      // hint, once (in the dark pass).
      if (device.id === '1440' && theme === 'dark' && offers.picker) {
        await run('picker-focus-unpressed', async (page) => { await page.keyboard.press('Shift'); await option(page, pressedMode).focus(); await page.keyboard.press(grid ? 'ArrowLeft' : 'ArrowRight'); return productPickerClip(page); }, false, true);
        if (offers.handles) await run('keyboard-resize', keyboardResize, false, true);
        if (grid && offers.grip) await run('grip-hint', async (page) => {
          await page.keyboard.press('Shift');
          await item(page, 1).locator('[data-section-collapse]').first().focus();
          await page.keyboard.press('ArrowRight');
          await item(page, 1).locator('app-move-hint').first().waitFor({ state: 'visible', timeout: 5_000 });
        }, false, true);
      }
    }
    // Read-only: the archived Legacy attic, its picker aria-disabled with the reason.
    await seed('nested-projects'); await setClock(SEED_NOW);
    for (const state of ['rest', ...(picker ? ['picker-rest', 'picker-focus', ...(mouse ? ['picker-hover'] : [])] : [])]) {
      const { context, page } = await open(browser, device, theme);
      page.setDefaultTimeout(10_000);
      try {
        await go(page, '/projects/project-legacy', theme);
        if (state !== 'rest' && await page.locator('[data-canvas-bar] [data-layout-option]').count() === 0) { entries.push({ ...base, row: 'read-only', state, file: '', note: 'no picker at this width' }); continue; }
        await shoot(page, { ...base, row: 'read-only', state }, async () => {
          if (state === 'rest') return null;
          if (state === 'picker-focus') { await page.keyboard.press('Shift'); await page.locator('[data-canvas-bar] [data-layout-option="flow"]').focus(); }
          if (state === 'picker-hover') { await page.locator('[data-canvas-bar] [data-layout-option="grid"]').hover(); await page.waitForTimeout(150); }
          return productPickerClip(page);
        });
      } finally { await context.close(); }
    }
    // The empty canvas: a new root's Home.
    await seed('nested-projects'); await setClock(SEED_NOW);
    const root = await createRoot('Empty canvas');
    const { context, page } = await open(browser, device, theme);
    try {
      await go(page, `/projects/${root.id}`, theme);
      await shoot(page, { ...base, row: 'empty', state: 'rest' }, async () => undefined);
    } finally { await context.close(); }
  }
}

const lab = (page: Page) => page.locator('[data-panel="container-layout"]');
const specimen = (page: Page) => lab(page).locator('[data-lab-canvas]');
const labItem = (page: Page, key: string) => specimen(page).locator(`[data-lab-item][data-key="${key}"]`);
const tasksHandle = (page: Page) => labItem(page, 'lab-tasks').locator('app-lab-resize-handle[data-edge="end"] [data-resize-handle]');

async function labOpen(browser: Browser, device: Device, theme: Theme, extra: BrowserContextOptions = {}, motion = false) {
  // Tall enough that the specimen and each board fit on screen (the stage scrolls inside itself), so every capture
  // is a clip of the viewport.
  const opened = await open(browser, { ...device, height: device.width === 375 ? 2600 : 2000 }, theme, extra);
  await go(opened.page, '/prototype/design', theme, motion);
  // The full-width stage: the product's ground and glass, the canvas as wide as a project page's at this width.
  await lab(opened.page).locator('[data-lab-stage]').dispatchEvent('click');
  await lab(opened.page).locator('[data-lab-stage]').evaluate(async () => { await new Promise(requestAnimationFrame); });
  const coarse = await opened.page.evaluate(() => matchMedia('(any-pointer: coarse)').matches);
  entries.push({ file: '', part: 'lab', row: 'context', alternative: '', state: `coarse=${coarse}`, device: device.id, theme: extra.forcedColors === 'active' ? 'forced' : theme });
  return opened;
}

/** No stale focus or hover between steps. */
async function calm(page: Page) {
  await page.evaluate(() => (document.activeElement as HTMLElement | null)?.blur?.());
  await page.mouse.move(0, 0);
}

/** Keyboard focus that matches `:focus-visible`. */
async function keyFocus(page: Page, target: Locator) {
  await calm(page);
  await page.keyboard.press('Shift');
  await target.focus();
}

async function setMode(page: Page, mode: 'flow' | 'grid') {
  await lab(page).locator(`[data-lab-set-mode="${mode}"]`).dispatchEvent('click');
  await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finish())));
}

async function setReadOnly(page: Page, on: boolean) {
  const box = lab(page).locator('[data-lab-read-only]');
  if ((await box.isChecked()) !== on) await box.dispatchEvent('click');
}

/** The picker with 24 px of padding on every side and its tooltip in frame. */
async function pickerClip(page: Page): Promise<Clip> {
  const boxes = await lab(page).locator('[data-lab-canvas-bar] app-lab-layout-picker').evaluate((host) => {
    const rects = [host.getBoundingClientRect(), ...[...host.querySelectorAll('.picker__tip')]
      .filter((tip) => Number(getComputedStyle(tip).opacity) > 0).map((tip) => tip.getBoundingClientRect())];
    return { x: Math.min(...rects.map((r) => r.left)), y: Math.min(...rects.map((r) => r.top)), r: Math.max(...rects.map((r) => r.right)), b: Math.max(...rects.map((r) => r.bottom)) };
  });
  const pad = 24;
  return { x: boxes.x - pad, y: boxes.y - pad, width: boxes.r - boxes.x + pad * 2, height: boxes.b - boxes.y + pad * 2 };
}

async function pointerDrag(page: Page, handle: Locator, dx: number) {
  const box = (await handle.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + dx, box.y + box.height / 2, { steps: 8 });
}

async function releaseDrag(page: Page) {
  await page.keyboard.press('Escape'); await page.mouse.up(); await calm(page);
}

/** Every state of every control on the specimen, at one width and theme (or forced colours). */
async function labStates(page: Page, device: Device, theme: Theme | 'forced') {
  const mouse = !device.touch;
  const narrow = device.width < 768;
  const row = (rowName: string, state: string) => ({ part: 'lab', row: rowName, alternative: '', state, device: device.id, theme });
  for (const board of ['picker', 'add', 'resize', 'menu', 'move']) {
    if (narrow && board === 'resize') continue;
    await calm(page);
    await shoot(page, row(`board-${board}`, 'states'), async () => { const target = lab(page).locator(`[data-lab-board="${board}"]`); await target.scrollIntoViewIfNeeded(); return target; });
  }
  for (const mode of ['flow', 'grid'] as const) {
    await setMode(page, mode); await calm(page);
    await shoot(page, row('canvas', `${mode}-rest`), async () => { await specimen(page).scrollIntoViewIfNeeded(); return specimen(page); });
    if (narrow) continue;
    await shoot(page, row('picker', `${mode}-rest`), async () => { await specimen(page).scrollIntoViewIfNeeded(); return pickerClip(page); });
    await shoot(page, row('picker', `${mode}-focus`), async () => { await keyFocus(page, lab(page).locator(`[data-lab-canvas-bar] [data-layout-option="${mode}"]`)); return pickerClip(page); });
    if (mouse) await shoot(page, row('picker', `${mode}-hover-unpressed`), async () => { await calm(page); await lab(page).locator(`[data-lab-canvas-bar] [data-layout-option="${mode === 'flow' ? 'grid' : 'flow'}"]`).hover(); return pickerClip(page); });
    await calm(page);
    if (mouse) {
      await shoot(page, row('canvas', `${mode}-hover-section`), async () => { await labItem(page, 'lab-tasks').locator('app-project-section-frame').hover(); return specimen(page); });
      await calm(page);
      await shoot(page, row('canvas', `${mode}-hover-between`), async () => { await labItem(page, 'lab-tasks').locator('app-lab-insertion[data-kind="before"] button').hover(); return specimen(page); });
      await calm(page);
      await shoot(page, row('canvas', `${mode}-focus-between`), async () => { await keyFocus(page, labItem(page, 'lab-tasks').locator('app-lab-insertion[data-kind="before"] button')); return specimen(page); });
      await calm(page);
      await shoot(page, row('canvas', `${mode}-hover-end`), async () => { await specimen(page).locator('app-lab-insertion[data-kind="end"] button').hover(); return specimen(page); });
      await calm(page);
      if (mode === 'grid') {
        await shoot(page, row('canvas', 'grid-hover-gap'), async () => { await specimen(page).locator('app-lab-insertion[data-kind="gap"] button').first().hover(); return specimen(page); });
        await calm(page);
        await shoot(page, row('canvas', 'grid-focus-gap'), async () => { await keyFocus(page, specimen(page).locator('app-lab-insertion[data-kind="gap"] button').first()); return specimen(page); });
        await calm(page);
      }
      await shoot(page, row('canvas', `${mode}-hover-resize`), async () => { await tasksHandle(page).hover(); return specimen(page); });
      await calm(page);
    }
    await shoot(page, row('canvas', `${mode}-focus-resize`), async () => { await keyFocus(page, tasksHandle(page)); return specimen(page); });
    await shoot(page, row('canvas', `${mode}-keyboard-resize`), async () => {
      await keyFocus(page, tasksHandle(page)); await page.keyboard.press('ArrowLeft');
      await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finish())));
      return specimen(page);
    });
    await page.keyboard.press('Escape'); await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finish()))); await calm(page);
    await shoot(page, row('canvas', `${mode}-drag-resize`), async () => {
      await pointerDrag(page, tasksHandle(page), -(device.width >= 1440 ? 260 : 190));
      await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finish())));
      return specimen(page);
    });
    await releaseDrag(page);
    await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finish())));
  }
  // Read-only: the picker disabled with its reason; no handles, add controls or grips.
  await setMode(page, 'grid'); await setReadOnly(page, true); await calm(page);
  await shoot(page, row('canvas', 'grid-read-only'), async () => { await specimen(page).scrollIntoViewIfNeeded(); return specimen(page); });
  if (!narrow) {
    await shoot(page, row('picker', 'read-only-focus'), async () => { await keyFocus(page, lab(page).locator('[data-lab-canvas-bar] [data-layout-option="grid"]')); return pickerClip(page); });
    if (mouse) await shoot(page, row('picker', 'read-only-hover'), async () => { await calm(page); await lab(page).locator('[data-lab-canvas-bar] [data-layout-option="flow"]').hover(); return pickerClip(page); });
  }
  await setReadOnly(page, false); await setMode(page, 'flow'); await calm(page);
}

/** 1024 touch: the end handle's 44 × 44 px target, hit-tested around the bar's centre, never reaching a content box. */
async function touchHitTest(page: Page, device: Device, theme: Theme) {
  for (const mode of ['flow', 'grid'] as const) {
    await setMode(page, mode); await calm(page);
    const result = await labItem(page, 'lab-tasks').evaluate((item) => {
      const host = item.querySelector('app-lab-resize-handle[data-edge="end"]')!;
      const handle = host.querySelector('[data-resize-handle]')!;
      const box = host.getBoundingClientRect();
      const bar = host.querySelector('.mark')!.getBoundingClientRect();
      // The 44 × 44 px square at the bar's height across the target's width (one padding in, 28 px out).
      const cy = bar.top + bar.height / 2;
      let hits = 0; let total = 0;
      for (let x = box.left + 0.5; x <= box.right - 0.5; x += (box.width - 1) / 14) for (let dy = -21.5; dy <= 21.5; dy += 43 / 14) { total++; if (handle.contains(document.elementFromPoint(x, cy + dy))) hits++; }
      const content = item.querySelector('.section-frame')!;
      const padding = Number.parseFloat(getComputedStyle(content).paddingInlineEnd);
      const contentRight = content.getBoundingClientRect().right - padding;
      const next = item.nextElementSibling?.querySelector('.section-frame');
      const nextContentLeft = next ? next.getBoundingClientRect().left + Number.parseFloat(getComputedStyle(next).paddingInlineStart) : null;
      return { width: box.width, barOffsetFromLeft: Math.round(bar.left + bar.width / 2 - box.left), hits, total, intoOwnContent: box.left < contentRight - 0.5, intoNeighbourContent: nextContentLeft !== null && Math.abs(next!.getBoundingClientRect().top - content.getBoundingClientRect().top) < 1 && box.right > nextContentLeft + 0.5 };
    });
    const pass = result.width >= 44 && result.hits === result.total && !result.intoOwnContent && !result.intoNeighbourContent;
    entries.push({ file: '', part: 'lab', row: 'check', alternative: '', state: `${mode}-touch-hit-test`, device: device.id, theme, note: `${pass ? 'PASS' : 'FAIL'} ${JSON.stringify(result)}` });
  }
  await setMode(page, 'flow');
}

/** Contrast of a painted pair: the pixel in `fg` that contrasts most with the pixel at `bg`. */
interface Pair { name: string; fg: Locator; fgBox?: (box: Clip) => Clip; bg: (box: Clip) => { x: number; y: number } }
async function measure(page: Page, theme: Theme, device: Device, pairs: Pair[]) {
  for (const pair of pairs) {
    try {
      await pair.fg.scrollIntoViewIfNeeded();
      const raw = (await pair.fg.boundingBox())!;
      const fg = pair.fgBox ? pair.fgBox(raw) : raw;
      const bg = pair.bg(raw);
      const shot = await page.screenshot({ animations: 'disabled' });
      const result = await page.evaluate(async ({ data, fg, bg }) => {
        const image = new Image(); image.src = `data:image/png;base64,${data}`; await image.decode();
        const canvas = new OffscreenCanvas(image.width, image.height); const context = canvas.getContext('2d')!; context.drawImage(image, 0, 0);
        const pixel = (x: number, y: number) => [...context.getImageData(Math.round(x), Math.round(y), 1, 1).data.slice(0, 3)];
        const lum = ([r, g, b]: number[]) => { const c = [r!, g!, b!].map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }); return 0.2126 * c[0]! + 0.7152 * c[1]! + 0.0722 * c[2]!; };
        const ratio = (a: number[], b: number[]) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x! + 0.05) / (y! + 0.05); };
        const background = pixel(bg.x, bg.y);
        let best = { ratio: 0, rgb: background };
        for (let x = Math.floor(fg.x); x < fg.x + fg.width; x++) for (let y = Math.floor(fg.y); y < fg.y + fg.height; y++) { const p = pixel(x, y); const r = ratio(p, background); if (r > best.ratio) best = { ratio: r, rgb: p }; }
        const hex = (p: number[]) => `#${p.map((v) => v.toString(16).padStart(2, '0')).join('')}`;
        return { ratio: Math.round(best.ratio * 100) / 100, fg: hex(best.rgb), bg: hex(background) };
      }, { data: shot.toString('base64'), fg, bg });
      entries.push({ file: '', part: 'lab', row: 'contrast', alternative: '', state: pair.name, device: device.id, theme, note: `${result.ratio}:1 (${result.fg} on ${result.bg})` });
    } catch (error) {
      entries.push({ file: '', part: 'lab', row: 'contrast', alternative: '', state: pair.name, device: device.id, theme, error: String(error).split('\n')[0]!.slice(0, 240) });
    }
  }
  await save();
}

async function contrasts(page: Page, device: Device, theme: Theme) {
  // Each pair on the stage (the product's ground art, where the picker sits on its strongest corner) and on the plain
  // ground (the nominal background).
  for (const ground of ['art', 'plain'] as const) {
    if (ground === 'plain') await lab(page).locator('[data-lab-stage]').dispatchEvent('click');
    await setMode(page, 'flow'); await calm(page);
    await specimen(page).scrollIntoViewIfNeeded();
    const picker = lab(page).locator('[data-lab-canvas-bar]');
    const unpressed = picker.locator('[data-layout-option="grid"]');
    // The track shows under the unpressed segment (its inline-start edge, clear of the glyph).
    const segment = (await unpressed.boundingBox())!;
    const track = { x: segment.x + 3, y: segment.y + segment.height / 2 };
    const name = (text: string) => `${text} [${ground} ground]`;
    await measure(page, theme, device, [
      { name: name('picker thumb edge vs track'), fg: picker.locator('.picker__thumb'), fgBox: (b) => ({ x: b.x + b.width - 2, y: b.y + 8, width: 3, height: b.height - 16 }), bg: () => track },
      { name: name('picker unpressed ink vs track'), fg: unpressed.locator('app-icon'), bg: () => track },
      { name: name('picker pressed ink vs thumb'), fg: picker.locator('[data-layout-option="flow"] app-icon'), bg: (b) => ({ x: b.x - 6, y: b.y + b.height / 2 }) },
      { name: name('resize bar at rest vs ground'), fg: tasksHandle(page).locator('.mark'), bg: (b) => ({ x: b.x + b.width + 4, y: b.y + b.height / 2 }) },
      { name: name('end button text vs ground'), fg: specimen(page).locator('app-lab-insertion[data-kind="end"] button'), fgBox: (b) => ({ x: b.x + 4, y: b.y + 4, width: b.width - 8, height: b.height - 8 }), bg: (b) => ({ x: b.x + b.width + 12, y: b.y + b.height / 2 }) },
    ]);
    // The lifted card's edge against what is beside it (flow: a sheet under it; grid: the ground or a sheet).
    for (const mode of ['flow', 'grid']) {
      await measure(page, theme, device, [
        { name: name(`lifted card edge vs beside (${mode})`), fg: lab(page).locator(`[data-lab-move="${mode}"] [data-lab-lifted]`), fgBox: (b) => ({ x: b.x - 1, y: b.y + b.height / 2 - 4, width: 3, height: 8 }), bg: (b) => ({ x: b.x - 4, y: b.y + b.height / 2 }) },
        { name: name(`lifted card top edge vs ground (${mode})`), fg: lab(page).locator(`[data-lab-move="${mode}"] [data-lab-lifted]`), fgBox: (b) => ({ x: b.x + b.width / 2 - 4, y: b.y - 1, width: 8, height: 3 }), bg: (b) => ({ x: b.x + b.width / 2, y: b.y - 5 }) },
        { name: name(`drop slot edge vs ground (${mode})`), fg: lab(page).locator(`[data-lab-move="${mode}"] [data-lab-slot]`), fgBox: (b) => ({ x: b.x, y: b.y + 20, width: 2, height: b.height - 40 }), bg: (b) => ({ x: b.x - 4, y: b.y + b.height / 2 }) },
      ]);
    }
    // The ghost cell's dash (hover only; the chip carries the control).
    await setMode(page, 'grid'); await calm(page);
    const gap = specimen(page).locator('app-lab-insertion[data-kind="gap"] button').first();
    await gap.hover();
    await measure(page, theme, device, [
      { name: name('grid gap ghost dash vs ground (hover)'), fg: gap, fgBox: (b) => ({ x: b.x, y: b.y + 30, width: 1, height: b.height - 60 }), bg: (b) => ({ x: b.x + 6, y: b.y + b.height / 2 }) },
    ]);
    await calm(page); await setMode(page, 'flow');
    if (ground === 'plain') await lab(page).locator('[data-lab-stage]').dispatchEvent('click');
  }
}

async function touchContrasts(page: Page, device: Device, theme: Theme) {
  await setMode(page, 'flow'); await calm(page);
  const pill = labItem(page, 'lab-tasks').locator('app-lab-insertion[data-kind="before"] .chip');
  await measure(page, theme, device, [
    { name: 'touch pill text vs its fill', fg: pill.locator('.chip__word'), bg: (b) => ({ x: b.x - 3, y: b.y + b.height / 2 }) },
    { name: 'touch pill edge vs ground', fg: pill, fgBox: (b) => ({ x: b.x + b.width / 2 - 4, y: b.y, width: 8, height: 1 }), bg: (b) => ({ x: b.x + b.width / 2, y: b.y - 3 }) },
    { name: 'touch between hairline vs ground (decorative)', fg: labItem(page, 'lab-tasks').locator('app-lab-insertion[data-kind="before"] .rule'), fgBox: (b) => ({ x: b.x + 40, y: b.y, width: 20, height: 1 }), bg: (b) => ({ x: b.x + 50, y: b.y - 6 }) },
    ...(device.width >= 768 ? [{ name: 'resize bar at rest vs ground (touch)', fg: tasksHandle(page).locator('.mark'), bg: (b: Clip) => ({ x: b.x + b.width + 4, y: b.y + b.height / 2 }) }] : []),
  ]);
}

/** Frame strips: a change seeked to 0, ¼, ½, ¾ and 1 of its longest animation, each frame cropped to `clips`. */
interface Strip { name: string; setup?: (page: Page) => Promise<void>; trigger: string; clips: Record<string, (page: Page) => Promise<Clip>> }
async function strip(page: Page, device: Device, theme: Theme, motion: 'motion' | 'reduce', spec: Strip) {
  try {
    await calm(page);
    if (spec.setup) await spec.setup(page);
    await page.evaluate(() => Promise.all(document.getAnimations().map((animation) => animation.finish())));
    const clips: Record<string, Clip> = {};
    for (const [name, clip] of Object.entries(spec.clips)) clips[name] = await clip(page);
    // The trigger runs in the page, so the animations it starts are paused before a frame is painted.
    const total = await page.evaluate((trigger) => {
      // eslint-disable-next-line no-new-func
      new Function(trigger)();
      void document.body.getBoundingClientRect();
      const animations = document.getAnimations();
      for (const animation of animations) animation.pause();
      (window as unknown as { stripAnimations: Animation[] }).stripAnimations = animations;
      return Math.max(0, ...animations.map((animation) => Number(animation.effect?.getComputedTiming().endTime ?? 0)));
    }, spec.trigger);
    const span = total || 180;
    const frames = [0, 0.25, 0.5, 0.75, 1];
    for (const [index, fraction] of frames.entries()) {
      await page.evaluate((time) => { for (const animation of (window as unknown as { stripAnimations: Animation[] }).stripAnimations) animation.currentTime = Math.min(time, Number(animation.effect?.getComputedTiming().endTime ?? 0)); }, span * fraction);
      for (const [name, clip] of Object.entries(clips)) {
        const file = `lab-strip-${spec.name}${name ? `-${name}` : ''}-${motion}-${device.id}-${theme}-f${index}.png`;
        await page.screenshot({ path: resolve(stripsOut, file), clip, animations: 'allow' });
      }
    }
    await page.evaluate(() => { for (const animation of (window as unknown as { stripAnimations: Animation[] }).stripAnimations) animation.finish(); });
    entries.push({ file: `lab-strip-${spec.name}-${motion}-${device.id}-${theme}.png`, part: 'lab', row: 'strip', alternative: '', state: `${spec.name}-${motion}`, device: device.id, theme, note: `animations ${total ? `ran ${Math.round(total)} ms` : 'none (one-frame change)'}; frames at ${frames.map((f) => Math.round(span * f)).join(', ')} ms; clips ${Object.keys(clips).join(', ') || 'canvas'}` });
  } catch (error) {
    entries.push({ file: '', part: 'lab', row: 'strip', alternative: '', state: `${spec.name}-${motion}`, device: device.id, theme, error: String(error).split('\n')[0]!.slice(0, 240) });
  }
  await save();
}

const box = async (locator: Locator, pad = 16): Promise<Clip> => { const b = (await locator.boundingBox())!; return { x: b.x - pad, y: b.y - pad, width: b.width + pad * 2, height: b.height + pad * 2 }; };
const STRIPS: Strip[] = [
  { name: 'switch', setup: async (page) => { await setMode(page, 'flow'); await specimen(page).scrollIntoViewIfNeeded(); },
    trigger: `document.querySelector('[data-lab-canvas-bar] [data-layout-option="grid"]').click()`,
    clips: { '': (page) => box(specimen(page), 0), picker: (page) => pickerClip(page) } },
  { name: 'keyboard-move', setup: async (page) => { await setMode(page, 'grid'); await specimen(page).scrollIntoViewIfNeeded(); },
    trigger: `document.querySelector('[data-lab-board="menu"] [data-lab-menu-item="move-down"]').click()`,
    clips: { '': (page) => box(specimen(page), 0) } },
  { name: 'resize-snap', setup: async (page) => { await setMode(page, 'grid'); await specimen(page).scrollIntoViewIfNeeded(); },
    trigger: `document.querySelector('[data-key="lab-tasks"] app-lab-resize-handle[data-edge="end"] [role="slider"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))`,
    clips: { '': (page) => box(specimen(page), 0) } },
  { name: 'rollback', setup: async (page) => { await page.evaluate(() => document.querySelector('[data-key="lab-tasks"] app-lab-resize-handle[data-edge="end"] [role="slider"]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }))); },
    trigger: `document.querySelector('[data-key="lab-tasks"] app-lab-resize-handle[data-edge="end"] [role="slider"]').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`,
    clips: { '': (page) => box(specimen(page), 0) } },
  { name: 'width-menu', setup: async (page) => { await setMode(page, 'grid'); await specimen(page).scrollIntoViewIfNeeded(); },
    trigger: `document.querySelector('[data-lab-board="menu"] app-lab-width-menu [data-lab-width="4"]').click()`,
    clips: { '': (page) => box(specimen(page), 0) } },
  { name: 'sibling-slide-flow', setup: async (page) => { await lab(page).locator('[data-lab-move="flow"]').scrollIntoViewIfNeeded(); },
    trigger: `document.querySelectorAll('app-lab-move-board')[0].querySelector('[data-lab-move-next]').click()`,
    clips: { '': (page) => box(lab(page).locator('[data-lab-move="flow"]'), 0) } },
  { name: 'drop-settle-flow', trigger: `document.querySelectorAll('app-lab-move-board')[0].querySelector('[data-lab-move-drop]').click()`,
    clips: { '': (page) => box(lab(page).locator('[data-lab-move="flow"]'), 0) } },
  { name: 'sibling-slide-grid', setup: async (page) => { await lab(page).locator('[data-lab-move="grid"]').scrollIntoViewIfNeeded(); },
    trigger: `document.querySelectorAll('app-lab-move-board')[1].querySelector('[data-lab-move-next]').click()`,
    clips: { '': (page) => box(lab(page).locator('[data-lab-move="grid"]'), 0) } },
  { name: 'drop-settle-grid', trigger: `document.querySelectorAll('app-lab-move-board')[1].querySelector('[data-lab-move-drop]').click()`,
    clips: { '': (page) => box(lab(page).locator('[data-lab-move="grid"]'), 0) } },
  { name: 'reveal-between', setup: async (page) => { await setMode(page, 'flow'); await specimen(page).scrollIntoViewIfNeeded(); },
    trigger: `document.querySelector('[data-key="lab-tasks"] app-lab-insertion[data-kind="before"] button').classList.add('is-hover')`,
    clips: { '': async (page) => { const b = (await labItem(page, 'lab-tasks').boundingBox())!; return { x: b.x - 16, y: b.y - 60, width: Math.min(b.width + 32, 900), height: 120 }; } } },
];

async function labRows(browser: Browser) {
  await seed('agent-heavy'); await setClock(SEED_NOW);
  const probe = await labOpen(browser, DEVICES[0]!, 'dark');
  const present = await lab(probe.page).count();
  await probe.context.close();
  if (!present) { entries.push({ file: '', part: 'lab', row: 'absent', alternative: '', state: '-', device: '-', theme: 'dark', note: 'No Container layout specimen in this build.' }); await save(); return; }
  const only = process.env['CL_LAB'] ?? 'states,forced,strips,contrast';
  // `CL_DEVICES` and `CL_THEMES` narrow a run while iterating (e.g. `1440` and `dark`).
  const devices = DEVICES.filter((device) => !process.env['CL_DEVICES'] || process.env['CL_DEVICES'].split(',').includes(device.id));
  const themes = THEMES.filter((theme) => !process.env['CL_THEMES'] || process.env['CL_THEMES'].split(',').includes(theme));
  for (const theme of themes) for (const device of devices) {
    if (!only.includes('states') && !(only.includes('contrast'))) break;
    const { context, page } = await labOpen(browser, device, theme);
    try {
      if (only.includes('states')) await labStates(page, device, theme);
      if (device.id === '1024t') await touchHitTest(page, device, theme);
      if (only.includes('contrast') && device.id === '1440') await contrasts(page, device, theme);
      if (only.includes('contrast') && device.touch) await touchContrasts(page, device, theme);
    } finally { await context.close(); }
  }
  // Forced colours: every board and canvas state at 1440 and 1024 touch.
  if (only.includes('forced')) for (const device of [DEVICES[0]!, DEVICES[2]!].filter((device) => devices.includes(device))) {
    const { context, page } = await labOpen(browser, device, 'dark', { forcedColors: 'active' });
    try { await labStates(page, device, 'forced'); } finally { await context.close(); }
  }
  // Frame strips at reducedMotion no-preference (the motion spec), each beside its reduce strip.
  if (only.includes('strips')) for (const theme of themes) for (const motion of ['motion', 'reduce'] as const) {
    if (theme === 'light' && motion === 'reduce') continue;
    const { context, page } = await labOpen(browser, DEVICES[0]!, theme, { reducedMotion: motion === 'motion' ? 'no-preference' : 'reduce' }, true);
    try { for (const spec of STRIPS) await strip(page, DEVICES[0]!, theme, motion, spec); } finally { await context.close(); }
  }
}

/**
 * Round 3's frame strips on the product: `reducedMotion: 'no-preference'`, the page's animations slowed through CDP
 * (`Animation.setPlaybackRate`, `CL_RATE`, 0.05 by default: a 180 ms slide runs 3.6 s), frames sampled on the wall
 * clock and labelled with the animation time they stand for (wall time × rate, so approximate). Each strip's frames
 * are saved to `strips/frames/` and composed into one PNG in `strips/`. Kitchen (`nested-projects`) at 1440, both
 * themes; the pointer resize snap at 1024 touch too.
 */
const RATE = Number(process.env['CL_RATE'] ?? 0.05);
interface Frame { file: string; label: string }
interface MotionStrip { name: string; device: Device; theme: Theme; note: string; frames: Frame[]; error?: string }
const motionStrips: MotionStrip[] = [];

/** Kitchen in grid at spans 8, 6, 6 (then full rows), or in flow with its first two at 6; Recent activity collapsed. */
async function kitchen(mode: 'flow' | 'grid') {
  await seed('nested-projects'); await setClock(SEED_NOW);
  const sections = await sectionsOf('project-kitchen');
  const spans = mode === 'grid' ? [8, 6, 6] : [6, 6];
  for (const [index, columnSpan] of spans.entries()) await api.patch(`/api/sections/${sections[index]!.id}`, { columnSpan });
  const activity = sections.find(({ type }) => type === 'recent-activity');
  if (activity) await api.patch(`/api/sections/${activity.id}`, { collapsed: true });
  if (mode === 'grid') await api.patch('/api/projects/project-kitchen', { projectLayoutMode: 'grid' });
  return sections;
}

async function productStrip(browser: Browser, device: Device, theme: Theme, name: string, mode: 'flow' | 'grid',
  body: (page: Page, sections: ProjectSection[], shot: (label: string) => Promise<void>, sample: (label: string, count: number, animationMs: number) => Promise<void>, slow: (on: boolean) => Promise<void>) => Promise<string>) {
  const record: MotionStrip = { name, device, theme, note: '', frames: [] };
  const sections = await kitchen(mode);
  const { context, page } = await open(browser, device, theme, { reducedMotion: 'no-preference' }, false);
  const cdp = await context.newCDPSession(page);
  try {
    await go(page, '/projects/project-kitchen', theme, true);
    await canvas(page).waitFor();
    await page.waitForLoadState('networkidle');
    await settled(page);
    await cdp.send('Animation.enable');
    const slow = async (on: boolean) => { await cdp.send('Animation.setPlaybackRate', { playbackRate: on ? RATE : 1 }); };
    // The canvas bar and as much of the canvas as the window shows.
    const region = async (): Promise<Clip> => {
      const bar = (await page.locator('[data-canvas-bar]').boundingBox()) ?? (await canvas(page).boundingBox())!;
      const area = (await canvas(page).boundingBox())!;
      const viewport = page.viewportSize()!;
      const x = Math.max(0, Math.min(bar.x, area.x) - 12); const y = Math.max(0, Math.min(bar.y, area.y) - 12);
      return { x, y, width: Math.min(viewport.width, Math.max(bar.x + bar.width, area.x + area.width) + 12) - x, height: viewport.height - y };
    };
    let index = 0;
    const shot = async (label: string) => {
      const file = `frames/${name}-${device.id}-${theme}-f${String(index).padStart(2, '0')}.png`;
      index += 1;
      await page.screenshot({ path: resolve(stripsOut, file), clip: await region(), animations: 'allow' });
      record.frames.push({ file, label });
    };
    // `count` frames evenly over `animationMs` of animation time (from now), each labelled with its time.
    const sample = async (label: string, count: number, animationMs: number) => {
      const t0 = Date.now(); const wall = animationMs / RATE;
      for (let frame = 0; frame < count; frame += 1) {
        const due = t0 + (wall * frame) / Math.max(1, count - 1);
        const wait = due - Date.now(); if (wait > 0) await page.waitForTimeout(wait);
        await shot(`${label} ~${Math.round((Date.now() - t0) * RATE)} ms`);
      }
    };
    await slow(true);
    record.note = await body(page, sections, shot, sample, slow);
  } catch (error) {
    record.error = String(error).split('\n')[0]!.slice(0, 240);
  } finally {
    await cdp.send('Animation.setPlaybackRate', { playbackRate: 1 }).catch(() => undefined);
    await context.close();
    await setClock(null).catch(() => undefined);
  }
  motionStrips.push(record);
  await compose(browser, record);
}

/** One PNG per strip: the frames in reading order, four to a row at half size, each with its label. */
async function compose(browser: Browser, strip: MotionStrip) {
  if (strip.frames.length === 0) return;
  const { readFile } = await import('node:fs/promises');
  const images = await Promise.all(strip.frames.map(async (frame) => `data:image/png;base64,${(await readFile(resolve(stripsOut, frame.file))).toString('base64')}`));
  const context = await browser.newContext({ viewport: { width: 2000, height: 600 }, colorScheme: strip.theme });
  try {
    const page = await context.newPage();
    const columns = Math.min(4, strip.frames.length);
    await page.setContent(`<!doctype html><html><body style="margin:0;padding:16px;background:${strip.theme === 'dark' ? '#111' : '#f4f4f4'};color:${strip.theme === 'dark' ? '#eee' : '#111'};font:14px/1.3 system-ui,sans-serif;width:max-content">
      <div style="font-weight:600;margin-bottom:4px">${strip.name} · ${strip.device.id} · ${strip.theme} · playback ${RATE}×</div>
      <div style="margin-bottom:12px;max-width:1800px">${strip.note.replaceAll('<', '&lt;')}</div>
      <div id="grid" style="display:grid;grid-template-columns:repeat(${columns}, auto);gap:12px">
      ${images.map((src, i) => `<figure style="margin:0"><img src="${src}" style="display:block;outline:1px solid #888"><figcaption style="margin-top:4px">f${i}: ${strip.frames[i]!.label.replaceAll('<', '&lt;')}</figcaption></figure>`).join('')}
      </div></body></html>`);
    await page.evaluate(async () => {
      const imgs = [...document.images]; await Promise.all(imgs.map((img) => img.decode()));
      for (const img of imgs) img.style.width = `${Math.round(img.naturalWidth / 2)}px`;
    });
    await page.screenshot({ path: resolve(stripsOut, `${strip.name}-${strip.device.id}-${strip.theme}.png`), fullPage: true });
  } finally { await context.close(); }
}

async function productStrips(browser: Browser) {
  const only = process.env['CL_STRIPS']?.split(',');
  const want = (name: string) => !only || only.includes(name);
  const slowMs = 240; const baseMs = 180; const fastMs = 120;
  const step = async (page: Page) => ((await canvas(page).boundingBox())!.width - 11 * 16) / 12 + 16;
  const option = (page: Page, mode: string) => page.locator(`[data-canvas-bar] [data-layout-option="${mode}"]`);
  const wall = (page: Page, ms: number) => page.waitForTimeout(ms / RATE + 300);
  for (const theme of pick(THEMES, 'CL_THEMES')) {
    const desk = DEVICES[0]!;
    if (want('switch')) await productStrip(browser, desk, theme, 'switch-flow-to-grid', 'flow', async (page, _s, shot, sample) => {
      await shot('before');
      await option(page, 'grid').click();
      await sample('after click', 8, slowMs + 40);
      return 'Kitchen in flow (first two at 6), Grid pressed in the picker: the View Transition (--duration-slow) and the thumb slide.';
    });
    if (want('keyboard-move')) await productStrip(browser, desk, theme, 'keyboard-move-grid', 'grid', async (page, sections, shot, sample) => {
      const grip = placed(page, sections[0]!.id).locator('[data-section-drag-handle]');
      await page.keyboard.press('Shift'); await grip.focus();
      await shot('before (grip focused)');
      await page.keyboard.press('ArrowDown');
      await sample('after ArrowDown', 7, baseMs + 30);
      return 'Kitchen in grid (8, 6, 6): ArrowDown on the first card’s grip moves it one place (a View Transition on --duration-base).';
    });
    if (want('undo-switch')) await productStrip(browser, desk, theme, 'undo-switch', 'flow', async (page, _s, shot, sample, slow) => {
      await slow(false);
      await option(page, 'grid').click();
      await page.locator('[data-history-undo]').and(page.locator('[aria-label^="Undo: Changed the layout"]')).waitFor({ timeout: 15_000 });
      await settled(page); await page.mouse.move(0, 0);
      await slow(true);
      await shot('before (grid)');
      await page.locator('[data-history-undo]').click();
      // The Undo answers from the host first: sample from the transition's start (round 3: the light strip jumped from
      // 0 to 212 ms while it waited for the reply).
      await page.waitForFunction(() => document.documentElement.hasAttribute('data-canvas-motion'), undefined, { timeout: 15_000, polling: 'raf' });
      await sample('after Undo (from the transition’s start)', 8, slowMs + 40);
      return 'Kitchen switched to grid, then the header’s Undo: the switch back to flow animates (View Transition).';
    });
    if (want('drag-move')) await productStrip(browser, desk, theme, 'drag-move-grid', 'grid', async (page, sections, shot, sample) => {
      const grip = placed(page, sections[0]!.id).locator('[data-section-drag-handle]');
      await grip.hover();
      const box = (await grip.boundingBox())!;
      const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      await shot('rest (pointer on grip)');
      await page.mouse.move(start.x, start.y); await page.mouse.down();
      await page.mouse.move(start.x + 6, start.y + 6, { steps: 2 }); await page.mouse.move(start.x + 12, start.y + 12, { steps: 2 });
      await sample('lift', 3, fastMs);
      const target = (await placed(page, sections[2]!.id).boundingBox())!;
      const end = { x: target.x + target.width / 2, y: Math.min(target.y + target.height / 2, page.viewportSize()!.height - 80) };
      const from = { x: start.x + 12, y: start.y + 12 };
      for (let i = 1; i <= 20; i += 1) await page.mouse.move(from.x + ((end.x - from.x) * i) / 20, from.y + ((end.y - from.y) * i) / 20);
      await sample('carried over the third card: slot, siblings slide', 3, fastMs + 30);
      await page.mouse.up();
      await sample('drop settle', 4, baseMs + 30);
      return 'Kitchen in grid (8, 6, 6): the first card lifted by its grip, carried onto the third (the slot at its span, the plates slide on --duration-fast), dropped (settle on --duration-base).';
    });
    for (const device of [desk, DEVICES[2]!]) if (want('resize-snap')) await productStrip(browser, device, theme, 'resize-snap', 'grid', async (page, sections, shot, sample) => {
      const card = placed(page, sections[1]!.id);
      await card.evaluate((element) => element.scrollIntoView({ block: 'start' }));
      await settled(page);
      const unit = await step(page);
      const handle = endHandle(card);
      const box = (await handle.boundingBox())!;
      const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      await shot('rest (6 of 12)');
      let press: { move: (by: number, count?: number) => Promise<void>; release: () => Promise<void> };
      if (device.touch) press = await touchPress(page, handle, 0);
      else {
        await page.mouse.move(start.x, start.y); await page.mouse.down();
        let at = start.x;
        press = { move: async (by, count = 8) => { await page.mouse.move(at + by, start.y, { steps: count }); at += by; }, release: () => page.mouse.up() };
      }
      await sample('pressed: guide, badge, tools fade', 2, fastMs);
      await press.move(2 * unit);
      await sample('snap 6 → 8', 4, fastMs + 20);
      await press.move(4 * unit);
      await sample('snap 8 → 12 (growth revealed)', 4, fastMs + 20);
      await press.release();
      await sample('released (no motion)', 2, fastMs);
      return `Kitchen in grid (8, 6, 6): the second card's end handle dragged ${device.touch ? 'by touch (CDP) ' : ''}two columns (6 → 8), then four more (8 → 12), then released.`;
    });
    if (want('escape-rollback')) await productStrip(browser, desk, theme, 'escape-rollback', 'grid', async (page, sections, shot, sample) => {
      const card = placed(page, sections[1]!.id);
      await card.evaluate((element) => element.scrollIntoView({ block: 'start' }));
      await settled(page);
      const unit = await step(page);
      const box = (await endHandle(card).boundingBox())!;
      const start = { x: box.x + box.width / 2, y: box.y + box.height / 2 };
      await page.mouse.move(start.x, start.y); await page.mouse.down();
      await page.mouse.move(start.x + 6 * unit, start.y, { steps: 8 });
      await wall(page, fastMs); await settled(page);
      await shot('mid-drag at full width');
      await page.keyboard.press('Escape');
      await sample('after Escape', 7, baseMs + 30);
      await page.mouse.up();
      return 'Kitchen in grid (8, 6, 6): the second card dragged from 6 to 12, then Escape: the rollback (--duration-base).';
    });
    if (want('elsewhere')) await productStrip(browser, desk, theme, 'change-from-elsewhere', 'grid', async (page, sections, shot, sample) => {
      await shot('before');
      const id = sections[0]!.id;
      await api.patch(`/api/sections/${id}`, { columnSpan: 12 });
      await page.waitForFunction((sid) => document.querySelector(`[data-section-canvas] > [data-section-id="${sid}"]`)?.classList.contains('section-canvas__item--span-12') === true, id, { timeout: 15_000, polling: 'raf' });
      await sample('after the change arrives', 7, baseMs + 30);
      return 'Kitchen in grid (8, 6, 6): another actor sets the first card to 12 through the API; the page hears it and slides the placements (FLIP, --duration-base).';
    });
  }
  await writeFile(resolve(stripsOut, 'strips.json'), JSON.stringify({ commit, rate: RATE, strips: motionStrips }, null, 2));
}

test('container layout review set', async ({ browser }) => {
  test.setTimeout(3_600_000);
  await mkdir(resolve(out, 'frames'), { recursive: true });
  await mkdir(resolve(stripsOut, 'frames'), { recursive: true });
  if (part === 'all' || part === 'product') await productRows(browser);
  if (part === 'all' || part === 'strips') await productStrips(browser);
  if (part === 'all' || part === 'lab') await labRows(browser);
  // A strips-only run records nothing here: it leaves a product run's entries in the same folder alone.
  if (part === 'strips') return;
  await writeFile(resolve(out, 'container-layout.json'), JSON.stringify({ commit, part, complete: true, entries }, null, 2));
});
