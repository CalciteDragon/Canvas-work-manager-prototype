// Slices 85.4 and 85.5 combined real use on the touch daemon (hasTouch, isMobile), at whatever size the daemon's
// page is set to: nested-projects Kitchen stored as grid with two halves; what shows (flow only on mobile); add a
// section from a pill row; the Section menu's Move down, Width and Remove; the toast's Undo and the history row;
// Undo and Redo. Facts only.
const V = page.viewportSize(); const tag = `${V.width}x${V.height}`;
const menuOf = async name => { await page.getByRole('button', { name: `Section tools for ${name}` }).tap(); const m = page.locator('[data-section-menu]:popover-open'); await m.waitFor(); return m; };
const closeMenus = async () => { if (await page.locator('[data-section-menu]:popover-open').count()) { await page.touchscreen.tap(V.width / 2, 60); await settle(300); } };
await go('/app'); await seed('nested-projects');
// Kitchen stored as grid, Markdown and Task List at six columns (as a desk would leave it).
const API = 'http://127.0.0.1:' + HOST.split(':').pop();
await fetch(`${API}/api/projects/project-kitchen`, { method: 'PATCH', headers: { 'content-type': 'application/json', 'x-prototype-user': 'user-demo' }, body: JSON.stringify({ projectLayoutMode: 'grid' }) });
const secs = await (await fetch(`${API}/api/projects/project-kitchen/sections?pageId=page-project-kitchen`, { headers: { 'x-prototype-user': 'user-demo' } })).json();
for (const s of secs.sort((a, b) => a.position - b.position).slice(0, 2)) await fetch(`${API}/api/sections/${s.id}`, { method: 'PATCH', headers: { 'content-type': 'application/json', 'x-prototype-user': 'user-demo' }, body: JSON.stringify({ columnSpan: 6 }) });
await go(KITCHEN);
await tryit('shown', async () => ({ layout: await layout(), widthTools: await page.getByRole('button', { name: /^Width of / }).evaluateAll(bs => bs.filter(b => b.getBoundingClientRect().width > 0).length), history: await historyRow(), s: await shot(`ru855-touch-${tag}-kitchen`) }));
await tryit('menu', async () => {
  const m = await menuOf('Markdown');
  const items = await m.locator('[data-section-menu-item]').evaluateAll(is => is.map(i => i.innerText.replace(/\s+/g, ' ').trim() + (i.getAttribute('aria-disabled') === 'true' ? ' (disabled)' : '')));
  await closeMenus();
  return { items, stillOpen: await page.locator('[data-section-menu]:popover-open').count() };
});
await tryit('moveDown', async () => {
  const m = await menuOf('Markdown'); await m.locator('[data-section-menu-item="move-down"]').tap(); await settle(1000);
  const after = await names(); const focus = await active(); const h = await historyRow();
  await page.getByRole('group', { name: 'Project history' }).getByRole('button').first().tap(); await settle(1000);
  return { after, focus, history: h, undone: await names(), historyAfterUndo: await historyRow() };
});
await tryit('width', async () => {
  const m = await menuOf('Progress');
  if (!(await m.locator('[data-section-menu-item="width"]').count())) { await closeMenus(); return { widthItem: false, menuClosed: !(await page.locator('[data-section-menu]:popover-open').count()) }; }
  await m.locator('[data-section-menu-item="width"]').tap(); await settle(400);
  const choices = await page.getByRole('menuitemradio').evaluateAll(xs => xs.filter(x => x.getBoundingClientRect().width > 0).map(x => x.innerText.trim() + (x.getAttribute('aria-checked') === 'true' ? ' *' : '')));
  if (choices.length) { await page.getByRole('menuitemradio').filter({ hasText: /^6 of 12|Half/ }).first().tap(); await settle(1000); }
  const l = await layout();
  return { choices, layout: l, history: await historyRow() };
});
await tryit('add', async () => {
  const point = page.getByRole('button', { name: 'Add section before Task List' });
  const b = await point.boundingBox();
  const r = await addSection(point, 'Markdown', 'Touch note');
  const l = await layout();
  return { pill: b && `${Math.round(b.width)}x${Math.round(b.height)}`, focus: r, names: await names(), sideways: l.sideways, history: await historyRow(), s: await shot(`ru855-touch-${tag}-added`) };
});
await tryit('removeUndo', async () => {
  const m = await menuOf('Touch note'); await m.locator('[data-section-menu-item="remove"]').tap(); await settle(400);
  // A confirm, if any.
  const confirm = page.getByRole('button', { name: /^Remove( section)?$/ });
  if (await confirm.count() && await confirm.first().isVisible()) { await confirm.first().tap(); }
  await settle(1200);
  const t = await toast();
  const words = await breaks('[data-toast]:popover-open');
  const hist = await history();
  const histWords = await breaks('[aria-label="Project history"]');
  const s = await shot(`ru855-touch-${tag}-removed`);
  const undoBtn = page.locator('[data-toast]:popover-open').getByRole('button', { name: /^Undo/ });
  if (await undoBtn.count()) { await undoBtn.tap(); await settle(1200); }
  return { toast: t, toastBrokenWords: words.flatMap(w => w.broken), history: hist, historyBrokenWords: histWords.flatMap(w => w.broken), back: (await names()).includes('Touch note'), historyAfter: await historyRow(), s };
});
await tryit('redoFromRow', async () => {
  await page.getByRole('group', { name: 'Project history' }).getByRole('button').nth(1).tap(); await settle(1200);
  return { names: await names(), history: await historyRow() };
});
await tryit('storedMode', async () => {
  const p = await (await fetch(`${API}/api/projects/project-kitchen`, { headers: { 'x-prototype-user': 'user-demo' } })).json();
  return { stored: p.projectLayoutMode ?? null };
});
