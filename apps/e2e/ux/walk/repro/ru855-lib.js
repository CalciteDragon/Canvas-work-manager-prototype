// Slices 85.4 and 85.5 combined real use: helpers for the canvas, prepended after c85-4a-lib.js by ru855-run.mjs.
const KITCHEN = '/projects/project-kitchen';
const canvasEl = () => page.locator('[data-section-canvas]');
const settle = async (ms = 700) => { await page.waitForTimeout(ms); };
/** The canvas's mode, the picker's state and each placement's name and box, in reading order. */
const layout = () => page.evaluate(() => {
  const c = document.querySelector('[data-section-canvas]');
  const picker = document.querySelector('[data-canvas-bar] [role=group][aria-label=Layout]');
  const items = [...(c?.children ?? [])].filter(e => e.matches('[data-section-item],[data-shortcut-item]')).map(e => {
    const r = e.getBoundingClientRect(); const h = e.querySelector('h2,h3');
    return `${(h?.innerText ?? '?').trim()} ${Math.round(r.x)},${Math.round(r.y + scrollY)} ${Math.round(r.width)}w`;
  });
  const se = document.scrollingElement;
  return {
    mode: c?.classList.contains('section-canvas--grid') ? 'grid' : 'flow',
    picker: picker ? { shown: picker.getBoundingClientRect().width > 0, pressed: [...picker.querySelectorAll('button')].filter(b => b.getAttribute('aria-pressed') === 'true').map(b => b.getAttribute('aria-label')), disabled: picker.querySelector('button')?.getAttribute('aria-disabled') } : null,
    handles: [...document.querySelectorAll('[role=slider]')].filter(s => s.getBoundingClientRect().width > 0).length,
    sideways: Math.max(se.scrollWidth, document.querySelector('main')?.scrollWidth ?? 0) > innerWidth + 1,
    items,
  };
});
const names = async () => (await layout()).items.map(i => i.split(' ')[0] === '?' ? i : i.replace(/ \d+,\d+ \d+w$/, ''));
const historyRow = () => page.getByRole('group', { name: 'Project history' }).getByRole('button').evaluateAll(bs => bs.map(b => `${(b.getAttribute('aria-label') ?? b.innerText).replace(/\s+/g, ' ').trim()}${b.disabled ? ' (disabled)' : ''}`));
const undo = async () => { await page.getByRole('group', { name: 'Project history' }).getByRole('button').first().click(); await settle(900); };
const redo = async () => { await page.getByRole('group', { name: 'Project history' }).getByRole('button').nth(1).click(); await settle(900); };
const tapOrClick = async loc => (page.viewportSize().width < 1100 && (await page.evaluate(() => matchMedia('(pointer: coarse)').matches))) ? loc.tap() : loc.click();
/** Add a section from an insertion point (a locator), of `type`, named `name`; returns the new frame's name or the error. */
const addSection = async (point, type, name) => {
  await tapOrClick(point); const d = page.locator('[data-section-create-dialog]'); await d.waitFor();
  await d.getByRole('combobox', { name: 'Section type' }).selectOption(type);
  if (name) await d.getByRole('textbox', { name: 'Name (optional)' }).fill(name);
  await tapOrClick(d.getByRole('button', { name: 'Create' })); await d.waitFor({ state: 'hidden' }).catch(() => {}); await settle(900);
  return active();
};
/** Drag a locator's centre by (dx, dy) with the mouse in small steps. */
const dragBy = async (loc, dx, dy, steps = 20) => {
  const b = await loc.boundingBox(); const x = b.x + b.width / 2, y = b.y + b.height / 2;
  await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x + 4, y + 4, { steps: 2 });
  await page.mouse.move(x + dx, y + dy, { steps }); await page.waitForTimeout(250); await page.mouse.up(); await settle(1000);
};
const history = () => page.getByRole('group', { name: 'Project history' }).getByRole('button').evaluateAll(bs => bs.map(b => { const r = b.getBoundingClientRect(); return { visible: b.innerText.replace(/\s+/g, ' ').trim(), name: b.getAttribute('aria-label') ?? b.innerText.trim(), disabled: b.disabled || b.getAttribute('aria-disabled') === 'true', w: Math.round(r.width), clipped: b.scrollWidth > b.clientWidth || [...b.querySelectorAll('*')].some(e => e.scrollWidth > e.clientWidth + 1) }; }));
const breaks = sel => page.evaluate(sel => [...document.querySelectorAll(sel)].map(el => {
  const out = []; const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const re = /\S+/g; let m;
    while ((m = re.exec(n.data))) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const tops = new Set([...r.getClientRects()].filter(q => q.width > 0).map(q => Math.round(q.top))); if (tops.size > 1) out.push(`${m[0]} (${tops.size} lines)`); }
  }
  return { el: el.className.toString().slice(0, 40), text: el.innerText.replace(/\s+/g, ' ').trim().slice(0, 60), broken: out };
}), sel);
const toast = () => page.evaluate(() => {
  const t = document.querySelector('[data-toast]:popover-open'); if (!t) return null;
  const r = t.getBoundingClientRect(); const msg = t.querySelector('.toast__message, p, span');
  const mr = msg?.getBoundingClientRect();
  return { box: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, message: msg && { text: msg.innerText.replace(/\s+/g, ' ').trim(), w: Math.round(mr.width), h: Math.round(mr.height) }, actions: [...t.querySelectorAll('button,a')].map(b => { const q = b.getBoundingClientRect(); return `${b.getAttribute('aria-label') || b.innerText.trim()} @${Math.round(q.x)},${Math.round(q.y)} ${Math.round(q.width)}w`; }) };
});
