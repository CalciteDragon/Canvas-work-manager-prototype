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
const out = resolve('ux-output', commit, 'container-layout');
const part = process.env['CL_PART'] ?? 'all';
type Theme = 'dark' | 'light';
interface Device { id: string; width: number; height: number; touch: boolean }
const DEVICES: Device[] = [
  { id: '1440', width: 1440, height: 900, touch: false },
  { id: '1024', width: 1024, height: 768, touch: false },
  { id: '1024t', width: 1024, height: 768, touch: true },
  { id: '375t', width: 375, height: 812, touch: true },
];
const THEMES: Theme[] = ['dark', 'light'];
interface Entry { file: string; part: string; row: string; alternative: string; state: string; device: string; theme: Theme | 'forced'; note?: string; error?: string }
const entries: Entry[] = [];
const save = () => writeFile(resolve(out, 'container-layout.json'), JSON.stringify({ commit, part, complete: false, entries }, null, 2));

async function open(browser: Browser, device: Device, theme: Theme, extra: BrowserContextOptions = {}) {
  const context = await browser.newContext({ viewport: { width: device.width, height: device.height }, hasTouch: device.touch, isMobile: device.touch, colorScheme: theme, timezoneId: 'UTC', locale: 'en-US', reducedMotion: 'reduce', ...extra });
  await configureContext(context);
  const page = await context.newPage();
  await page.clock.install({ time: new Date(SEED_NOW) });
  return { context, page };
}

async function go(page: Page, route: string, theme: Theme) {
  await page.goto(`http://localhost:4200${route}`);
  await page.locator('[data-identity-name]').waitFor();
  if (await page.locator('html').getAttribute('data-theme') !== theme) await page.getByRole('button', { name: `Switch to the ${theme} theme` }).click();
  await page.addStyleTag({ content: '*,*::before,*::after { animation:none!important; transition:none!important; caret-color:transparent!important }' });
  await page.waitForLoadState('networkidle');
}

/** One screenshot; a step the build cannot take is recorded with its error and a screenshot of what was there. */
type Clip = { x: number; y: number; width: number; height: number };
async function shoot(page: Page, entry: Omit<Entry, 'file'>, act: () => Promise<Locator | Clip | null | void>) {
  const file = `${entry.part}-${entry.row}-${entry.alternative}-${entry.state}-${entry.device}-${entry.theme}.png`.replaceAll('--', '-');
  const record: Entry = { ...entry, file };
  try {
    const target = await act();
    if (target && 'screenshot' in target) await target.screenshot({ path: resolve(out, file), animations: 'disabled' });
    else if (target) await page.screenshot({ path: resolve(out, file), animations: 'disabled', clip: target });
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

async function productRows(browser: Browser) {
  for (const theme of THEMES) for (const device of DEVICES) {
    const mouse = !device.touch;
    const base = { part: 'product', alternative: 'current', device: device.id, theme } as const;
    for (const [row, seedName, route] of [['kitchen-flow', 'nested-projects', '/projects/project-kitchen'], ['launch-grid', 'busy-week', '/projects/project-launch']] as const) {
      const run = async (state: string, act: (page: Page) => Promise<Locator | Clip | null | void>) => {
        await seed(seedName); await setClock(SEED_NOW); await shape(route.split('/').at(-1)!);
        const { context, page } = await open(browser, device, theme);
        try {
          await go(page, route, theme);
          await shoot(page, { ...base, row, state }, () => act(page));
        } finally { await context.close(); }
      };
      await run('rest', async (page) => { await canvas(page).waitFor(); });
      // Where the picker goes: the canvas's top right, under the header.
      await run('top-right', async (page) => {
        const box = (await canvas(page).boundingBox())!;
        const groups = await page.getByRole('group', { name: 'Layout' }).count();
        entries.push({ ...base, row, state: 'picker-count', file: '', note: `Layout groups on the page: ${groups}` });
        const width = Math.min(560, box.width);
        return { x: box.x + box.width - width, y: Math.max(0, box.y - 120), width, height: 280 };
      });
      if (!mouse) continue;
      await run('hover-section', async (page) => { await item(page, 1).hover(); });
      await run('hover-between', async (page) => {
        const button = item(page, 1).locator('app-insertion-point[data-insertion-point="before"] button');
        await button.hover(); return null;
      });
      await run('focus-between', async (page) => {
        await page.keyboard.press('Shift');
        await item(page, 1).locator('app-insertion-point[data-insertion-point="before"] button').focus();
      });
      await run('hover-end', async (page) => { const add = page.locator('[data-canvas-add]'); await add.scrollIntoViewIfNeeded(); await add.hover(); });
      await run('focus-end', async (page) => { await page.keyboard.press('Shift'); const add = page.locator('[data-canvas-add]'); await add.scrollIntoViewIfNeeded(); await add.focus(); });
      if (row === 'launch-grid') await run('hover-gap', async (page) => {
        const gap = page.locator('app-insertion-point[data-insertion-point="gap"] button').first();
        await gap.scrollIntoViewIfNeeded(); await gap.hover();
      });
      const resizable = (page: Page) => page.locator('[data-section-canvas] :is(.section-canvas__item--span-6, .section-canvas__item--span-8)').first();
      await run('hover-resize', async (page) => { const handle = endHandle(resizable(page)); await handle.scrollIntoViewIfNeeded(); await handle.hover(); });
      await run('focus-resize', async (page) => { await page.keyboard.press('Shift'); const handle = endHandle(resizable(page)); await handle.scrollIntoViewIfNeeded(); await handle.focus(); });
      await run('keyboard-resize', async (page) => { const handle = endHandle(resizable(page)); await handle.scrollIntoViewIfNeeded(); await handle.focus(); await page.keyboard.press('ArrowRight'); });
      await run('drag-resize', async (page) => {
        const handle = endHandle(resizable(page)); await handle.scrollIntoViewIfNeeded();
        const box = (await handle.boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2 + 220, box.y + box.height / 2, { steps: 8 });
      });
      await run('drag-move', async (page) => {
        const grip = item(page, 0).locator('[data-section-drag-handle], [data-shortcut-drag-handle]').first();
        await grip.scrollIntoViewIfNeeded();
        const box = (await grip.boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2 + 40, box.y + box.height / 2 + 260, { steps: 12 });
      });
      await run('collapsed', async (page) => { await page.locator('main').getByRole('button', { name: /^Collapse / }).first().click(); await page.mouse.move(0, 0); });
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

async function labOpen(browser: Browser, device: Device, theme: Theme, extra: BrowserContextOptions = {}) {
  // Tall enough that the whole specimen is on screen: the Lab scrolls inside the workspace, which an element
  // screenshot does not.
  const opened = await open(browser, { ...device, height: device.width === 375 ? 1500 : 1300 }, theme, extra);
  await go(opened.page, '/prototype/design', theme);
  // The full-width stage: the canvas as wide as a project page's at this width.
  await lab(opened.page).locator('[data-lab-stage]').dispatchEvent('click');
  await lab(opened.page).locator('[data-lab-stage]').evaluate(async (input) => { await new Promise(requestAnimationFrame); return (input as HTMLInputElement).checked; });
  const coarse = await opened.page.evaluate(() => matchMedia('(any-pointer: coarse)').matches);
  entries.push({ file: '', part: 'lab', row: 'context', alternative: '-', state: `coarse=${coarse}`, device: device.id, theme });
  return opened;
}

async function choose(page: Page, alternative: string) {
  for (const control of ['picker', 'add', 'resize']) await lab(page).locator(`[data-lab-choice="${control}"] input[value="${alternative}"]`).dispatchEvent("click");
}

async function labRows(browser: Browser) {
  await seed('agent-heavy'); await setClock(SEED_NOW);
  const probe = await labOpen(browser, DEVICES[0]!, 'dark');
  const present = await lab(probe.page).count();
  await probe.context.close();
  if (!present) { entries.push({ file: '', part: 'lab', row: 'absent', alternative: '-', state: '-', device: '-', theme: 'dark', note: 'No Container layout specimen in this build.' }); await save(); return; }
  const specimen = (page: Page) => lab(page).locator('[data-lab-canvas]');
  for (const theme of THEMES) for (const device of DEVICES) {
    const mouse = !device.touch;
    const { context, page } = await labOpen(browser, device, theme);
    try {
      // The state boards: every alternative side by side, per control.
      for (const board of ['picker', 'add', 'resize']) {
        if (device.id === '1024t') continue;
        await shoot(page, { part: 'lab', row: `board-${board}`, alternative: 'abc', state: 'states', device: device.id, theme }, async () => { const target = lab(page).locator(`[data-lab-board="${board}"]`); await target.scrollIntoViewIfNeeded(); return target; });
      }
      for (const alternative of ['a', 'b', 'c']) {
        await page.mouse.move(0, 0);
        await choose(page, alternative);
        const row = (state: string) => ({ part: 'lab', row: 'canvas', alternative, state, device: device.id, theme });
        for (const mode of ['flow', 'grid'] as const) {
          await lab(page).locator(`[data-lab-set-mode="${mode}"]`).dispatchEvent("click");
          await page.mouse.move(0, 0);
          await shoot(page, row(`${mode}-rest`), async () => { await specimen(page).scrollIntoViewIfNeeded(); return specimen(page); });
          if (!mouse || device.id !== '1440') continue;
          await shoot(page, row(`${mode}-hover-section`), async () => { await specimen(page).locator('[data-lab-item]').nth(1).hover(); return specimen(page); });
          await shoot(page, row(`${mode}-hover-between`), async () => { await specimen(page).locator('[data-lab-item]').nth(1).locator('app-lab-insertion[data-kind="before"] button').hover(); return specimen(page); });
          await shoot(page, row(`${mode}-focus-between`), async () => { await page.mouse.move(0, 0); await page.keyboard.press('Shift'); await specimen(page).locator('[data-lab-item]').nth(1).locator('app-lab-insertion[data-kind="before"] button').focus(); return specimen(page); });
          await shoot(page, row(`${mode}-hover-end`), async () => { await specimen(page).locator('app-lab-insertion[data-kind="end"] button').hover(); return specimen(page); });
          if (mode === 'grid') await shoot(page, row('grid-hover-gap'), async () => { await specimen(page).locator('app-lab-insertion[data-kind="gap"] button').first().hover(); return specimen(page); });
          const handle = specimen(page).locator('[data-lab-item]').nth(1).locator('app-lab-resize-handle[data-edge="end"] [data-resize-handle]');
          await shoot(page, row(`${mode}-hover-resize`), async () => { await handle.hover(); return specimen(page); });
          await shoot(page, row(`${mode}-focus-resize`), async () => { await page.mouse.move(0, 0); await page.keyboard.press('Shift'); await handle.focus(); return specimen(page); });
          await shoot(page, row(`${mode}-keyboard-resize`), async () => { await handle.focus(); await page.keyboard.press('ArrowRight'); return specimen(page); });
          await page.keyboard.press('Escape'); await page.mouse.move(0, 0);
          await shoot(page, row(`${mode}-drag-resize`), async () => {
            const box = (await handle.boundingBox())!;
            await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
            await page.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 2, { steps: 8 });
            return specimen(page);
          });
          await page.keyboard.press('Escape'); await page.mouse.up(); await page.mouse.move(0, 0);
          await shoot(page, row(`${mode}-picker-hover`), async () => { await lab(page).locator(`[data-lab-canvas-bar] [data-layout-option="${mode === 'flow' ? 'grid' : 'flow'}"]`).hover(); return lab(page).locator('[data-lab-canvas-bar]'); });
          await shoot(page, row(`${mode}-picker-focus`), async () => { await page.mouse.move(0, 0); await page.keyboard.press('Shift'); await lab(page).locator(`[data-lab-canvas-bar] [data-layout-option="${mode}"]`).focus(); return lab(page).locator('[data-lab-canvas-bar]'); });
          await page.locator('body').click({ position: { x: 1, y: 1 } }).catch(() => undefined);
        }
      }
      if (device.id === '1440') for (const mode of ['flow', 'grid']) await shoot(page, { part: 'lab', row: 'move-preview', alternative: 'm', state: mode, device: device.id, theme }, async () => { const target = lab(page).locator(`[data-lab-move="${mode}"]`); await target.scrollIntoViewIfNeeded(); return target; });
    } finally { await context.close(); }
  }
  // Forced colours: the boards and the grid canvas per alternative, at 1440.
  const { context, page } = await labOpen(browser, DEVICES[0]!, 'dark', { forcedColors: 'active' });
  try {
    for (const board of ['picker', 'add', 'resize']) await shoot(page, { part: 'lab', row: `board-${board}`, alternative: 'abc', state: 'states', device: '1440', theme: 'forced' }, async () => { const target = lab(page).locator(`[data-lab-board="${board}"]`); await target.scrollIntoViewIfNeeded(); return target; });
    for (const alternative of ['a', 'b', 'c']) {
      await choose(page, alternative);
      await lab(page).locator(`[data-lab-set-mode="grid"]`).dispatchEvent("click");
      await shoot(page, { part: 'lab', row: 'canvas', alternative, state: 'grid-hover-between', device: '1440', theme: 'forced' }, async () => { await specimen(page).locator('[data-lab-item]').nth(1).locator('app-lab-insertion[data-kind="before"] button').hover(); return specimen(page); });
      await page.mouse.move(0, 0);
      await shoot(page, { part: 'lab', row: 'canvas', alternative, state: 'grid-drag-resize', device: '1440', theme: 'forced' }, async () => {
        const handle = specimen(page).locator('[data-lab-item]').nth(1).locator('app-lab-resize-handle[data-edge="end"] [data-resize-handle]');
        const box = (await handle.boundingBox())!;
        await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down();
        await page.mouse.move(box.x + box.width / 2 + 160, box.y + box.height / 2, { steps: 8 });
        return specimen(page);
      });
      await page.keyboard.press('Escape'); await page.mouse.up(); await page.mouse.move(0, 0);
    }
    await shoot(page, { part: 'lab', row: 'move-preview', alternative: 'm', state: 'grid', device: '1440', theme: 'forced' }, async () => { const target = lab(page).locator('[data-lab-move="grid"]'); await target.scrollIntoViewIfNeeded(); return target; });
  } finally { await context.close(); }
}

test('container layout review set', async ({ browser }) => {
  test.setTimeout(3_600_000);
  await mkdir(out, { recursive: true });
  if (part === 'all' || part === 'product') await productRows(browser);
  if (part === 'all' || part === 'lab') await labRows(browser);
  await writeFile(resolve(out, 'container-layout.json'), JSON.stringify({ commit, part, complete: true, entries }, null, 2));
});
