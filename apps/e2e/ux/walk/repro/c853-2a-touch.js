// Slice 85.3 step 2a: live re-check at CX of the records routed to Slice 85.1, on the touch walk daemon
// (c853-re-touch: 375x812, hasTouch, light; 320x640 where a record reads 320). Each key reads what the record's
// repro, or its c85-4b-touch step, read at C85. Facts only.
// Run: node apps/e2e/ux/walk/repro/c853-run.mjs 5367 4367 apps/e2e/ux/walk/repro/c853-2a-touch.js <json-out>
const bx = r => r && { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
const KITCHEN = '/projects/project-kitchen';
const more = () => page.getByRole('button', { name: /^More (project|workstream) actions$/ });
const history = () => page.getByRole('group', { name: 'Project history' }).getByRole('button').evaluateAll(bs => bs.map(b => { const r = b.getBoundingClientRect(); return { visible: b.innerText.replace(/\s+/g, ' ').trim(), name: b.getAttribute('aria-label') ?? b.innerText.trim(), disabled: b.disabled || b.getAttribute('aria-disabled') === 'true', w: Math.round(r.width), clipped: b.scrollWidth > b.clientWidth || [...b.querySelectorAll('*')].some(e => e.scrollWidth > e.clientWidth + 1) }; }));
// Words that break inside themselves, per element (a word whose range has more than one line box).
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
const sectionMenu = async (frame, item) => {
  await frame.locator('[data-section-menu-open]').first().tap();
  const menu = page.locator('[data-section-menu]:popover-open'); await menu.waitFor();
  const items = await menu.locator('[data-section-menu-item]').evaluateAll(is => is.map(i => `${i.dataset.sectionMenuItem}${i.getAttribute('aria-disabled') === 'true' ? ' (disabled)' : ''}`));
  if (item) await menu.locator(`[data-section-menu-item="${item}"]`).tap();
  return items;
};
await persona(null);

// C85-W2-007, C85-W2-008, C85-L3-016 (375 touch): Pages from More; Done; the closing tap on a task checkbox and on
// an Add section line outside it; then the More menu's closing tap.
await seed('nested-projects');
await go('/projects/project-renovation');
await tryit('w2007pages', async () => {
  const first = page.locator('[data-section-frame]').first(); const before = Math.round((await first.boundingBox()).y);
  await more().tap(); await page.waitForTimeout(300);
  await page.getByRole('menuitem', { name: /^Pages of / }).tap(); await page.waitForTimeout(600);
  const pop = page.getByRole('dialog', { name: 'Pages' });
  const popBox = bx(await pop.boundingBox());
  const buttons = await pop.getByRole('button').evaluateAll(bs => bs.map(b => `${b.getAttribute('aria-label') || b.innerText.trim()} ${Math.round(b.getBoundingClientRect().height)}h`));
  const during = Math.round((await first.boundingBox()).y);
  const s0 = await shot('c853-2a-w2007-pages-open-375');
  // An Add section line outside the popover, as W2 tapped at C85.
  const adds = main().getByRole('button', { name: /^Add (a )?section/ });
  let target = null;
  for (let i = 0; i < await adds.count(); i++) { const r = await adds.nth(i).boundingBox(); if (!r || r.y < 0 || r.y > 800) continue; const c = { x: r.x + r.width / 2, y: r.y + r.height / 2 }; const out = await page.evaluate(([x, y]) => !document.elementFromPoint(x, y)?.closest('[role=dialog]'), [c.x, c.y]); if (out) { target = c; break; } }
  let afterAdd = null;
  if (target) {
    await page.touchscreen.tap(target.x, target.y); await page.waitForTimeout(800);
    afterAdd = { tappedAt: `${Math.round(target.x)},${Math.round(target.y)}`, popoverOpen: await pop.isVisible().catch(() => false), addDialogOpen: await page.locator('[data-section-create-dialog]').count(), s: await shot('c853-2a-w2007-after-tap-add-375') };
    await page.waitForTimeout(750);
    await page.touchscreen.tap(target.x, target.y); await page.waitForTimeout(800);
    afterAdd.secondTapOpensDialog = await page.locator('[data-section-create-dialog]').count();
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  }
  return { before, during, popBox, buttons, afterAdd, s0 };
});
await go('/projects/project-renovation');
await tryit('w2007checkbox', async () => {
  await more().tap(); await page.waitForTimeout(300);
  await page.getByRole('menuitem', { name: /^Pages of / }).tap(); await page.waitForTimeout(600);
  const pop = page.getByRole('dialog', { name: 'Pages' }); const pb = await pop.boundingBox();
  const boxes = main().locator('[data-task-complete]');
  let target = null;
  for (let i = 0; i < await boxes.count(); i++) { const r = await boxes.nth(i).boundingBox(); if (!r) continue; const c = { x: r.x + r.width / 2, y: r.y + r.height / 2 }; if (c.y < 0 || c.y > 812) continue; if (c.x >= pb.x && c.x <= pb.x + pb.width && c.y >= pb.y && c.y <= pb.y + pb.height) continue; target = c; break; }
  if (!target) return 'no checkbox outside the popover on screen';
  const checked0 = await main().locator('[data-task-complete]:checked').count();
  await page.touchscreen.tap(target.x, target.y); await page.waitForTimeout(800);
  const r = { popoverOpen: await pop.isVisible().catch(() => false), checkedChanged: (await main().locator('[data-task-complete]:checked').count()) - checked0 };
  return r;
});
await go(KITCHEN);
await tryit('w2007more', async () => {
  await more().tap(); await page.waitForTimeout(400);
  const menu = page.getByRole('menu').first(); const mb = await menu.boundingBox();
  const boxes = main().locator('[data-task-complete]');
  let target = null;
  for (let i = 0; i < await boxes.count(); i++) { const r = await boxes.nth(i).boundingBox(); if (!r) continue; const c = { x: r.x + r.width / 2, y: r.y + r.height / 2 }; if (c.y < 0 || c.y > 812) continue; if (c.x >= mb.x && c.x <= mb.x + mb.width && c.y >= mb.y && c.y <= mb.y + mb.height) continue; target = c; break; }
  if (!target) return { note: 'no checkbox outside the menu on screen', menu: bx(mb) };
  const checked0 = await main().locator('[data-task-complete]:checked').count();
  await page.touchscreen.tap(target.x, target.y); await page.waitForTimeout(800);
  return { menuOpen: await menu.isVisible().catch(() => false), checkedChanged: (await main().locator('[data-task-complete]:checked').count()) - checked0, sectionMenusOpen: await page.locator('[data-section-menu]:popover-open').count() };
});

// C85-W2-004 (375): overdue-chaos /app, Today's "Review rejected rows"; the arrived row and the first row against the bar.
await seed('overdue-chaos');
await go('/app');
await tryit('w2004', async () => {
  await page.getByRole('link', { name: /Review rejected rows/ }).first().tap(); await page.waitForTimeout(1500);
  const read = () => page.evaluate(() => {
    const b = document.querySelector('[data-quick-create]'); const r = b.getBoundingClientRect(); const plate = b.querySelector('.quick-create__plate');
    const rows = [...document.querySelectorAll('[data-task-row]')].map(row => { const c = row.querySelector('[data-task-complete]').getBoundingClientRect(); const t = row.querySelector('[data-task-title]').getBoundingClientRect(); return { t: row.innerText.split('\n')[0], top: Math.round(Math.min(c.top, t.top)), bottom: Math.round(row.getBoundingClientRect().bottom) }; });
    const firstVisible = rows.find(x => x.bottom > r.bottom);
    const hit = firstVisible && (() => { const row = [...document.querySelectorAll('[data-task-row]')].find(q => q.innerText.startsWith(firstVisible.t)); const c = row.querySelector('[data-task-complete]').getBoundingClientRect(); const h = document.elementFromPoint(c.x + c.width / 2, c.y + c.height / 2); return `${h?.tagName} ${h?.getAttribute('aria-label') ?? h?.className?.toString().slice(0, 30)}`; })();
    return { bar: `${Math.round(r.top)}-${Math.round(r.bottom)}`, stuck: b.hasAttribute('data-stuck'), plate: plate && getComputedStyle(plate).backgroundColor, firstRowBelowBar: firstVisible, checkboxHit: hit, rowsUnderBar: rows.filter(x => x.bottom > r.top && x.top < r.bottom - 0.5 && x.top > -100).map(x => x.t) };
  });
  const arrived = await read();
  const s = await shot('c853-2a-w2004-arrived-375');
  await page.locator('[data-task-row]').first().evaluate(r => r.scrollIntoView({ block: 'start' })); await page.waitForTimeout(400);
  return { url: page.url().replace('http://localhost:4200', ''), arrived, scrolledToFirst: await read(), s, s2: await shot('c853-2a-w2004-first-row-375') };
});
await tryit('l1002_375', async () => { await go('/app'); return page.locator('[data-dashboard-tile]').evaluateAll(ts => ts.map(t => (t.querySelector('h2,h3')?.innerText ?? '').trim())); });

// C85-L1-006, C85-W2-012, C85-L2-031 (busy-week Website launch, 375): first screen and section chrome at rest.
await seed('busy-week');
await go('/projects/project-launch');
await tryit('l1006', async () => {
  await page.locator('[data-section-frame]').first().waitFor();
  const r = await page.evaluate(() => {
    const rows = [...document.querySelectorAll('[data-task-row]')].map(x => Math.round(x.getBoundingClientRect().top));
    const frames = [...document.querySelectorAll('[data-section-item], [data-shortcut-item]')];
    const toolRows = document.querySelectorAll('.section-frame__header .tool').length;
    const visibleTools = [...document.querySelectorAll('.section-frame__header .tool')].filter(t => t.offsetParent).length;
    const sectionButtons = [...document.querySelectorAll('[data-section-menu-open]')].map(b => `${b.innerText.trim()} | ${b.getAttribute('aria-label')} | ${Math.round(b.getBoundingClientRect().height)}h`);
    const inserts = [...document.querySelectorAll('main button')].filter(b => /^Add section/.test(b.getAttribute('aria-label') ?? b.innerText.trim())).slice(0, 3).map(b => { const s = getComputedStyle(b); const lab = b.querySelector('span') ?? b; return `${b.getAttribute('aria-label') ?? b.innerText.trim()} | color ${getComputedStyle(lab).color} | ${Math.round(b.getBoundingClientRect().height)}h`; });
    const accent = getComputedStyle(document.documentElement).getPropertyValue('--color-accent').trim();
    return { firstTaskRowTop: rows[0], viewportH: innerHeight, frames: frames.length, sectionButtons: sectionButtons.slice(0, 3), sectionButtonCount: sectionButtons.length, visibleToolButtons: visibleTools, toolNodes: toolRows, inserts, accent };
  });
  return { ...r, s: await shot('c853-2a-l1006-launch-375') };
});
// C85-W2-011: the Section menu's items and Move down on the first section (Kitchen in C85's repro; busy-week here).
await tryit('w2011', async () => {
  const order = () => page.locator('[data-section-item], [data-shortcut-item]').evaluateAll(is => is.map(i => i.querySelector('h2')?.innerText.trim()));
  const before = await order();
  const items = await sectionMenu(page.locator('[data-section-item], [data-shortcut-item]').first(), 'move-down');
  await page.waitForTimeout(900);
  const after = await order();
  return { items, before: before.slice(0, 3), after: after.slice(0, 3), moved: before[0] === after[1] && before[1] === after[0], s: await shot('c853-2a-w2011-moved-375') };
});

// C85-L3-010 (Kitchen 375): a task title at rest.
await seed('nested-projects');
await go(KITCHEN);
await tryit('l3010', async () => {
  const t = main().locator('[data-task-title]').first();
  const st = await t.evaluate(e => { const s = getComputedStyle(e); return { text: e.innerText.trim(), line: s.textDecorationLine, color: s.textDecorationColor, ink: s.color }; });
  return { ...st, s: await shot('c853-2a-l3010-kitchen-375') };
});
// C85-L3-002 (375): the history controls at rest.
await tryit('l3002_375', async () => history());

// C85-L1-007 (375): the header on Kitchen, Todos, Reflections; the archived project's header.
const header = async () => page.evaluate(() => {
  const h = document.querySelector('main h1'); const hr = h.getBoundingClientRect(); const head = h.closest('header, [class*=project-header]'); const top = head?.getBoundingClientRect().top ?? 0;
  const facts = [...(head?.querySelectorAll('[class*=status], [class*=pill], time') ?? [])].filter(e => e.offsetParent).map(e => e.innerText.trim()).filter(Boolean).slice(0, 4);
  const crumb = head?.querySelector('nav, [class*=crumb], [class*=path]');
  const cr = crumb?.getBoundingClientRect();
  return { h1: h.innerText.trim(), h1Top: Math.round(hr.top), h1FromHeaderTop: Math.round(hr.top - top), crumb: crumb && `${crumb.innerText.replace(/\s+/g, ' ').trim()} ${Math.round(cr.height)}h`, facts };
});
for (const [k, path] of [['kitchen', KITCHEN], ['todos', '/projects/project-renovation/pages/todos'], ['reflections', '/projects/project-renovation/pages/reflections']]) {
  await go(path);
  await tryit(`l1007_${k}`, async () => ({ ...(await header()), s: await shot(`c853-2a-l1007-${k}-375`) }));
}
await tryit('l1007_archived', async () => {
  await go('/app');
  const attic = await page.evaluate(() => fetch('http://localhost:4310/api/projects', { headers: { 'x-prototype-user': 'user-demo' } }).then(r => r.ok ? r.json() : null).catch(() => null));
  const list = (attic?.projects ?? attic ?? []);
  const arch = Array.isArray(list) ? list.find(p => p.status === 'archived' || p.archivedAt) : null;
  if (!arch) return 'no archived project found in nested-projects through /api/projects';
  await go(`/projects/${arch.id}`);
  return { project: arch.name, ...(await header()), archivedWords: (await text()).match(/Archived[^.]{0,40}/g)?.slice(0, 3), s: await shot('c853-2a-l1007-archived-375') };
});

// C85-L3-001 (375 and 320): Undo after removing Markdown through the Section menu.
for (const [w, h] of [[375, 812], [320, 640]]) {
  await page.setViewportSize({ width: w, height: h });
  await seed('nested-projects');
  await go(KITCHEN);
  await tryit(`l3001_${w}`, async () => {
    await sectionMenu(page.locator('[data-section-item]').first(), 'remove'); await page.waitForTimeout(1000);
    return { history: await history(), toast: await toast(), toastBreaks: await breaks('[data-toast]:popover-open'), mainBreaks: (await breaks('main')).flatMap(x => x.broken), s: await shot(`c853-2a-remove-markdown-${w}`) };
  });
}
// C85-L4-011 and the step 1 candidate (320): Progress removal too, as JC4 removes it; the toast with focus on Undo.
await seed('nested-projects');
await go(KITCHEN);
await tryit('toast320_progress', async () => {
  await sectionMenu(page.locator('[data-section-id="section-project-kitchen-progress"]').first(), 'remove'); await page.waitForTimeout(1000);
  const t = await toast(); const b = await breaks('[data-toast]:popover-open');
  const s = await shot('c853-2a-remove-progress-320');
  await page.locator('[data-toast]:popover-open [data-toast-undo]').first().focus();
  await page.waitForTimeout(35000);
  return { toast: t, toastBreaks: b, visibleAfter35sWithFocusOnUndo: !!(await toast()), s };
});
// C85-L6-030 (320): the top bar's product name.
await tryit('l6030', async () => page.evaluate(() => { const b = document.querySelector('app-top-bar, header'); const n = [...b.querySelectorAll('a, span, strong, h1, p')].find(e => /Canvas/.test(e.innerText)); return n && { text: n.innerText.trim(), name: n.getAttribute('aria-label') ?? n.closest('a')?.getAttribute('aria-label'), clipped: n.scrollWidth > n.clientWidth }; }));
// C85-N-01 (320): the More menu's box and items, at once and after 500 ms.
await go(KITCHEN);
await tryit('n01', async () => {
  await more().tap();
  const menu = page.locator('[data-project-more-menu]'); await menu.waitFor();
  const read = () => menu.evaluate(m => { const r = m.getBoundingClientRect(); return { box: `${Math.round(r.left)},${Math.round(r.top)} ${Math.round(r.width)}x${Math.round(r.height)} right ${Math.round(r.right)} bottom ${Math.round(r.bottom)}`, scrolls: m.scrollHeight > m.clientHeight, items: [...m.querySelectorAll('[role^=menuitem]')].map(i => { const q = i.getBoundingClientRect(); return { t: i.innerText.trim(), x: Math.round(q.left), right: Math.round(q.right), clipped: i.scrollWidth > i.clientWidth }; }) }; });
  const t0 = await read(); const s0 = await shot('c853-2a-n01-more-320-t0');
  await page.waitForTimeout(500);
  const t500 = await read(); const s500 = await shot('c853-2a-n01-more-320-t500');
  const items = menu.locator('[role^=menuitem]'); const out = [];
  for (let i = 0; i < await items.count(); i++) { await items.nth(i).evaluate(e => e.scrollIntoView({ block: 'nearest' })); const q = await items.nth(i).boundingBox(); if (q.x < 0 || q.x + q.width > 320 || q.y < 0 || q.y + q.height > 640) out.push(await items.nth(i).innerText()); }
  await page.keyboard.press('Escape');
  return { t0, t500, itemsOffScreenAfterScrollIntoView: out, s0, s500 };
});
// C85-L1-007 (320): the header on Kitchen.
await go(KITCHEN);
await tryit('l1007_kitchen320', async () => ({ ...(await header()), mainBreaks: (await breaks('main header, main h1')).flatMap(x => x.broken) }));
await page.setViewportSize({ width: 375, height: 812 });
