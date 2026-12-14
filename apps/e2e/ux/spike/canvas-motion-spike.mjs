// Slice 85.5 step 0's motion spike (disposable). It drives the canvas built from the throwaway branch
// `spike/85.5-motion` (its diff is `canvas-motion-spike.patch` beside this file: a local layout override switched with or
// without a View Transition, `view-transition-name: match-element` only while one runs, CDK transform transitions in
// flow and a FLIP on `cdkDropListSorted` in grid). Rig: host on 4371, static build on 4267
// (`apps/e2e/ux/slice85-5.config.ts`'s ports). Run from apps/e2e: node ux/spike/canvas-motion-spike.mjs
// Writes apps/e2e/ux-output/slice85-5-spike/{result.json,*.png}; the step 0 reading is kept as
// docs/roadmap/70-ui-ux/container-layout-85-5/motion-spike.json.
import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { chromium } from '@playwright/test';

const repo = resolve(import.meta.dirname, '../../../..');
const out = resolve(repo, 'apps/e2e/ux-output/slice85-5-spike');
const HOST = 'http://127.0.0.1:4371';
const WEB = 'http://localhost:4267';
const result = {};
await mkdir(out, { recursive: true });

const post = (path, body) => fetch(`${HOST}${path}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-prototype-user': 'user-demo' }, body: JSON.stringify(body) })
  .then(r => { if (!r.ok) throw new Error(`${path} ${r.status}`); });

const browser = await chromium.launch({ executablePath: process.env.UX_CHROMIUM ?? '/opt/pw-browsers/chromium' });

async function open(theme = 'dark', reducedMotion = 'no-preference', path = '/projects/project-kitchen', height = 900) {
  const context = await browser.newContext({ viewport: { width: 1440, height }, colorScheme: theme, reducedMotion });
  await context.route('http://localhost:4200/**', route => route.fallback({ url: route.request().url().replace('http://localhost:4200', WEB) }));
  await context.route(/^http:\/\/(localhost|127\.0\.0\.1):4310\//, route => route.fallback({ url: route.request().url().replace(/^http:\/\/(localhost|127\.0\.0\.1):4310/, HOST) }));
  const page = await context.newPage();
  await page.goto(`http://localhost:4200${path}`);
  await page.locator('[data-section-item]').first().waitFor().catch(async e => { await page.screenshot({ path: resolve(out, 'open-failed.png') }); console.log(JSON.stringify(result)); throw e; });
  await page.waitForFunction(() => window.__spike !== undefined);
  return { context, page };
}
const slow = page => page.addStyleTag({ content: '::view-transition-group(*){animation-duration:1600ms !important; animation-timing-function: linear !important}' });
const sw = (page, mode, vt) => page.evaluate(([mode, vt]) => { window.__done = false; window.__spike.spikeSwitch(mode, vt).then(() => { window.__done = true; }); }, [mode, vt]);
const ready = page => page.evaluate(() => window.__spikeVt.ready);
const finished = page => page.waitForFunction(() => window.__done === true);
const hit = (page, selector) => page.evaluate(selector => {
  const target = [...document.querySelectorAll(selector)].find(e => { const r = e.getBoundingClientRect(); return r.y > 150 && r.y < innerHeight - 50; });
  const r = target.getBoundingClientRect();
  const at = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
  return { tag: at?.tagName ?? null, isTarget: at === target || target.contains(at) };
}, selector);
const census = page => page.evaluate(() => document.getAnimations().map(a => ({ kind: a.constructor.name, pseudo: a.effect?.pseudoElement ?? null, id: a.id, prop: a.transitionProperty ?? null, target: a.effect?.target?.className?.toString?.().slice(0, 60) ?? null })));
const spans = page => page.locator('.section-canvas > .section-canvas__item').evaluateAll(items => items.map(i => (i.className.match(/span-(\d+)/) ?? [])[1]));
const order = page => page.locator('.section-canvas > .section-canvas__item').evaluateAll(items => items.map(i => i.dataset.sectionId ?? i.dataset.shortcutId));

const patch = (path, body) => fetch(`${HOST}${path}`, { method: 'PATCH', headers: { 'content-type': 'application/json', 'x-prototype-user': 'user-demo' }, body: JSON.stringify(body) }).then(r => r.status);
async function busyWeekGrid() {
  await post('/prototype/seed', { seed: 'busy-week' });
  const page = await (await fetch(`${HOST}/api/projects/project-launch/sections`, { headers: { 'x-prototype-user': 'user-demo' } })).json();
  const sections = (Array.isArray(page) ? page : page.sections ?? []).slice(0, 4);
  result.spanPatches = await Promise.all(sections.map((section, i) => patch(`/api/sections/${section.id}`, { columnSpan: i < 2 ? 6 : 4 })));
}
const LAUNCH = '/projects/project-launch';

await busyWeekGrid();

// ── 1. View Transition of a layout switch: the planes, the stacking under the top bar, hit testing during and after.
for (const theme of ['dark', 'light']) {
  const { context, page } = await open(theme, 'no-preference', LAUNCH);
  await slow(page);
  await page.mouse.move(800, 600);
  await page.mouse.wheel(0, 300);
  await page.waitForTimeout(400);
  await page.screenshot({ path: resolve(out, `vt-switch-${theme}-before.png`) });
  await sw(page, 'flow', true);
  await ready(page);
  await page.waitForTimeout(500);
  await page.screenshot({ path: resolve(out, `vt-switch-${theme}-mid.png`) });
  const during = { census: (await census(page)).filter(a => a.pseudo).length, collapse: await hit(page, '[data-section-collapse]') };
  await finished(page);
  await page.screenshot({ path: resolve(out, `vt-switch-${theme}-end.png`) });
  const after = { collapse: await hit(page, '[data-section-collapse]'), flow: await page.locator('.section-canvas--flow').count() };
  result[`vt-${theme}`] = { during, after };
  await context.close();
}

// ── 1a. Nested groups: the scroller names a group that clips its placements, so nothing paints over the top bar.
const NESTED = 'html:active-view-transition main.workspace{view-transition-name:workspace} html:active-view-transition .section-canvas__item{view-transition-group:nearest} ::view-transition-group-children(workspace){overflow:clip}';
for (const theme of ['dark', 'light']) {
  const { context, page } = await open(theme, 'no-preference', LAUNCH);
  await slow(page);
  await page.addStyleTag({ content: NESTED });
  await page.mouse.move(800, 600);
  await page.mouse.wheel(0, 300);
  await page.waitForTimeout(400);
  await sw(page, 'flow', true);
  await ready(page);
  await page.waitForTimeout(500);
  await page.screenshot({ path: resolve(out, `vt-nested-${theme}-mid.png`) });
  const pseudos = [...new Set((await census(page)).map(a => a.pseudo?.replace(/\(.*/, '')))];
  await finished(page);
  result[`vt-nested-${theme}`] = { pseudos };
  await context.close();
}

// ── 1b. Same with ::view-transition { pointer-events: none }: does hit testing reach the live DOM during the transition?
{
  const { context, page } = await open('dark', 'no-preference', LAUNCH);
  await slow(page);
  await page.addStyleTag({ content: '::view-transition{pointer-events:none}' });
  await sw(page, 'flow', true);
  await ready(page);
  await page.waitForTimeout(300);
  const during = await hit(page, '[data-section-collapse]');
  const button = page.locator('[data-section-collapse]').first();
  const expandedBefore = await button.getAttribute('aria-expanded');
  const box = await button.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(100);
  const expandedAfterClick = await button.getAttribute('aria-expanded');
  await finished(page);
  result['vt-pointer-events-none'] = { during, clickDuringChangedCollapse: expandedBefore !== expandedAfterClick };
  await context.close();
}

// ── 1c. A click during a default transition: is it lost?
{
  const { context, page } = await open('dark', 'no-preference', LAUNCH);
  await slow(page);
  await sw(page, 'flow', true);
  await ready(page);
  const button = page.locator('[data-section-collapse]').first();
  const before = await button.getAttribute('aria-expanded');
  const box = await button.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
  await page.waitForTimeout(100);
  const lost = before === await button.getAttribute('aria-expanded');
  await finished(page);
  result['vt-click-during-default'] = { lost };
  await context.close();
}

// ── 2. Pointer capture after a transition: a resize drag on the end handle still snaps and commits.
{
  const { context, page } = await open('dark', 'no-preference', LAUNCH);
  await sw(page, 'flow', true);
  await finished(page);
  const item = page.locator('.section-canvas > .section-canvas__item').first();
  await item.hover();
  const handle = item.locator('app-section-resize-handle[data-edge=end] [data-resize-handle]');
  const box = await handle.boundingBox();
  const width = (await item.boundingBox()).width;
  const before = (await spans(page))[0];
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 10; i++) await page.mouse.move(box.x + box.width / 2 - (width * 0.5 * i) / 10, box.y + box.height / 2);
  const mid = (await spans(page))[0];
  await page.mouse.up();
  await page.waitForTimeout(400);
  result['resize-after-vt'] = { before, mid, after: (await spans(page))[0] };
  await context.close();
}

// ── 3. A View Transition started mid-drag (what the rule forbids): does the drag survive?
{
  await post('/prototype/seed', { seed: 'nested-projects' });
  const { context, page } = await open('dark');
  await page.evaluate(() => { window.__spikeSorted = 0; });
  const grip = page.locator('[data-section-drag-handle]').first();
  const box = await grip.boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  for (let i = 1; i <= 5; i++) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + i * 8);
  await slow(page);
  await sw(page, 'flow', true); // same mode; a VT with nothing to change still captures and hit-tests to the root
  const readyOutcome = await ready(page).then(() => 'ready', e => `rejected: ${e.message}`);
  const during = await page.evaluate(() => { const g = document.querySelector('[data-section-drag-handle]').getBoundingClientRect(); return document.elementFromPoint(g.x + 4, g.y + 4)?.tagName; });
  const sortedBefore = await page.evaluate(() => window.__spikeSorted);
  for (let i = 1; i <= 20; i++) await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + 40 + i * 25);
  const sortedDuring = await page.evaluate(() => window.__spikeSorted) - sortedBefore;
  const duplicateNames = await page.evaluate(() => document.querySelectorAll('.cdk-drag-preview, .cdk-drag-placeholder').length);
  await page.mouse.up();
  await page.waitForTimeout(1800);
  result['vt-mid-drag'] = { readyOutcome, elementFromPointDuring: during, sortedDuringTransition: sortedDuring, clonesPresent: duplicateNames };
  await context.close();
}

// ── 4. CDK sorting in flow: siblings slide on transform transitions, the drop settles, the order commits.
{
  await post('/prototype/seed', { seed: 'nested-projects' });
  const { context, page } = await open('dark');
  const first = await order(page);
  await page.evaluate(() => { window.__spikeSorted = 0; });
  const grip = page.locator('[data-section-drag-handle]').first();
  const box = await grip.boundingBox();
  const second = await page.locator('.section-canvas > .section-canvas__item').nth(1).boundingBox();
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  const steps = 30;
  const target = second.y + second.height * 0.75;
  const slides = [];
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2 + ((target - box.y) * i) / steps);
    const running = (await census(page)).filter(a => a.kind === 'CSSTransition' && a.prop === 'transform');
    if (running.length) slides.push(running.length);
  }
  await page.screenshot({ path: resolve(out, 'flow-drag-mid.png') });
  await page.mouse.up();
  const settle = (await census(page)).filter(a => a.prop === 'transform').length;
  await page.waitForTimeout(600);
  const sorted = await page.evaluate(() => window.__spikeSorted);
  result['flow-sort'] = { sorted, framesWithSiblingSlide: slides.length, settleAnimationsAtDrop: settle, orderBefore: first.slice(0, 3), orderAfter: (await order(page)).slice(0, 3) };
  await context.close();
}

// ── 5. Grid sorting: FLIP on cdkDropListSorted vs none (oscillation check), and the drop commits.
for (const variant of ['inner', 'wrapper', 'none']) {
  const flip = variant !== 'none';
  await busyWeekGrid();
  const { context, page } = await open('dark', 'no-preference', LAUNCH);
  await page.evaluate(([noFlip, wrapper]) => { window.__spikeSorted = 0; window.__spikeNoFlip = noFlip; window.__spikeWrapperFlip = wrapper; }, [!flip, variant === 'wrapper']);
  // Give a couple of placements smaller spans so grid has real rows.
  const items = page.locator('.section-canvas > .section-canvas__item');
  const firstBox = await items.nth(0).boundingBox();
  const lastIndex = 3;
  result.gridSpans = await spans(page);
  const lastBox = await items.nth(lastIndex).boundingBox();
  const grip = items.nth(0).locator('[data-section-drag-handle], [data-shortcut-drag-handle]').first();
  const box = await grip.boundingBox();
  const before = await order(page);
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  const flips = [];
  const steps = 60;
  const tx = lastBox.x + lastBox.width / 2, ty = lastBox.y + lastBox.height / 2;
  for (let i = 1; i <= steps; i++) {
    await page.mouse.move(box.x + ((tx - box.x) * i) / steps, box.y + ((ty - box.y) * i) / steps);
    const running = (await census(page)).filter(a => a.id === 'flip').length;
    if (running) flips.push(running);
    if (i === 40 && variant === 'inner') await page.screenshot({ path: resolve(out, 'grid-drag-mid.png') });
  }
  await page.waitForTimeout(400);
  await page.mouse.up();
  await page.waitForTimeout(800);
  const sorted = await page.evaluate(() => window.__spikeSorted);
  result[`grid-sort-${variant}`] = { sorted, framesWithFlip: flips.length, maxConcurrentFlips: Math.max(0, ...flips), moved: before[0] !== (await order(page))[0], landedAt: (await order(page)).indexOf(before[0]), count: before.length, firstBox: !!firstBox };
  await context.close();
}

// ── 6. ScrollHold during a View Transition: the working placement stays still, the same as without one.
for (const variant of ['plain', 'vt', 'vt-held']) {
  const vt = variant !== 'plain';
  await post('/prototype/seed', { seed: 'nested-projects' });
  const { context, page } = await open('dark', 'no-preference', '/projects/project-kitchen', 500);
  const items = page.locator('.section-canvas > .section-canvas__item');
  result.scroller = await page.evaluate(() => { let n = document.querySelector('.section-canvas').parentElement; while (n && n !== document.body) { if (/(auto|scroll)/.test(getComputedStyle(n).overflowY)) return n.tagName + '.' + n.className; n = n.parentElement; } return 'document'; });
  await page.evaluate(() => { document.querySelector('main.workspace').scrollTop = 250; });
  await page.waitForTimeout(100);
  const tops = await items.evaluateAll(all => all.map(e => e.getBoundingClientRect().top));
  const workingIndex = tops.findIndex((t, i) => i > 0 && t > 60 && t < 400);
  result.scrollHoldWorkingIndex = workingIndex;
  const working = items.nth(workingIndex);
  await working.locator('[data-section-collapse], [data-shortcut-collapse]').first().evaluate(e => e.focus({ preventScroll: true }));
  await page.waitForTimeout(200);
  // Make the placements above taller: a change above the working one, as an Undo of a resize does.
  const top = async () => working.evaluate(e => Math.round(e.getBoundingClientRect().top * 10) / 10);
  const t0 = await top();
  await page.evaluate(([vt, held]) => {
    window.__done = false;
    const apply = () => { if (held) queueMicrotask(() => undefined); const grow = document.createElement('div'); grow.style.height = '120px'; document.querySelector('.section-canvas > .section-canvas__item').append(grow); if (held) window.__spikeHold.hold.check(); };
    if (vt) { const t = document.startViewTransition(apply); window.__spikeVt = t; t.finished.then(() => { window.__done = true; }); } else { apply(); window.__done = true; }
  }, [vt, variant === 'vt-held']);
  const groups = vt ? await page.evaluate(async () => { await window.__spikeVt.ready; return document.getAnimations().filter(a => a.effect?.pseudoElement?.startsWith('::view-transition-group')).map(a => { const k = a.effect.getKeyframes(); const y = t => t && t !== 'none' ? Math.round(new DOMMatrix(t).m42 * 10) / 10 : null; return [y(k[0]?.transform), y(k.at(-1)?.transform)]; }).filter(([a, b]) => a !== null); }) : null;
  const firstFrame = await page.evaluate(() => new Promise(r => requestAnimationFrame(() => requestAnimationFrame(() => r(null))))).then(top);
  await finished(page);
  await page.waitForTimeout(200);
  result[`scroll-hold-${variant}`] = { groupsFromToY: groups, before: t0, firstFrames: firstFrame, after: await top(), scrollTop: await page.evaluate(() => document.querySelector('main.workspace').scrollTop), shot: await page.screenshot({ path: resolve(out, `scroll-hold-${variant}.png`) }).then(() => true) };
  await context.close();
}

// ── 7. Reduced motion: the FLIP and transitions honour reduce (the spike's own checks; K3 proper is step 5's).
{
  const { context, page } = await open('dark', 'reduce');
  const dur = await page.evaluate(() => getComputedStyle(document.querySelector('.section-canvas__item')).transitionDuration);
  result['reduce'] = { itemTransitionDuration: dur };
  await context.close();
}

await writeFile(resolve(out, 'result.json'), JSON.stringify(result, null, 2));
console.log(JSON.stringify(result, null, 2));
await browser.close();
