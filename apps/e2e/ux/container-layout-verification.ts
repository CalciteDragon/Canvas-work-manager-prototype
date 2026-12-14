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
    if (target && 'screenshot' in target && entry.part === 'lab') {
      const box = (await target.boundingBox())!;
      const viewport = page.viewportSize()!;
      const x = Math.max(0, box.x); const y = Math.max(0, box.y);
      await page.screenshot({ path: resolve(out, file), animations: 'disabled', clip: { x, y, width: Math.min(box.width, viewport.width - x), height: Math.min(box.height, viewport.height - y) } });
    } else if (target && 'screenshot' in target) await target.screenshot({ path: resolve(out, file), animations: 'disabled' });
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
        const file = `frames/lab-strip-${spec.name}${name ? `-${name}` : ''}-${motion}-${device.id}-${theme}-f${index}.png`;
        await page.screenshot({ path: resolve(out, file), clip, animations: 'allow' });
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

test('container layout review set', async ({ browser }) => {
  test.setTimeout(3_600_000);
  await mkdir(resolve(out, 'frames'), { recursive: true });
  if (part === 'all' || part === 'product') await productRows(browser);
  if (part === 'all' || part === 'lab') await labRows(browser);
  await writeFile(resolve(out, 'container-layout.json'), JSON.stringify({ commit, part, complete: true, entries }, null, 2));
});
