// Slices 85.4 and 85.5 combined real use, the desk (a mouse and keyboard daemon; width set by the daemon, 1440 or
// 1024): nested-projects Kitchen, switching layouts, adding sections, resizing by pointer, keyboard and the Width
// menu, moving by drag, keyboard and the Section menu, Undo and Redo; then busy-week and agent-heavy, and the
// archived Legacy attic. Facts only.
const W = page.viewportSize().width;
await seed('nested-projects');
await go(KITCHEN);
await tryit('start', async () => ({ layout: await layout(), history: await historyRow() }));
await tryit('switchGrid', async () => {
  await page.getByRole('button', { name: 'Grid layout' }).click(); await settle(900);
  const after = await layout(); const h = await historyRow();
  await undo(); const undone = (await layout()).mode;
  await redo(); const redone = (await layout()).mode;
  await go(KITCHEN); const reloaded = (await layout()).mode;
  return { after, history: h, undone, redone, reloaded, shot: await shot(`ru855-desk-${W}-grid`) };
});
await tryit('resizePointer', async () => {
  const before = await layout();
  const handle = page.getByRole('slider', { name: 'Resize Markdown' });
  await page.locator('[data-section-item]').first().hover();
  const box = await handle.boundingBox(); const canvasW = (await canvasEl().boundingBox()).width;
  await dragBy(handle, -canvasW / 2, 0);
  const one = { value: await handle.getAttribute('aria-valuetext'), layout: await layout(), history: await historyRow() };
  const handle2 = page.getByRole('slider', { name: 'Resize Task List' });
  await page.locator('[data-section-item]').nth(1).hover();
  await dragBy(handle2, -canvasW / 2, 0);
  const two = { value: await handle2.getAttribute('aria-valuetext'), layout: await layout() };
  const s = await shot(`ru855-desk-${W}-halves`);
  await undo(); const undone = await layout();
  await redo(); const redone = await layout();
  return { handleBox: box && `${Math.round(box.x)},${Math.round(box.y)} ${Math.round(box.width)}x${Math.round(box.height)}`, before: before.items, one, two, undone: undone.items, redone: redone.items, s };
});
await tryit('resizeKeyboard', async () => {
  const handle = page.getByRole('slider', { name: 'Resize Progress' });
  await handle.focus(); await settle(300);
  const tip = await page.evaluate(() => [...document.querySelectorAll('[role=tooltip], .resize-tip, [data-resize-tip]')].filter(e => e.getBoundingClientRect().width > 0).map(e => e.innerText.trim()));
  await page.keyboard.press('ArrowLeft'); await settle(400); const v1 = await handle.getAttribute('aria-valuetext');
  await page.keyboard.press('ArrowLeft'); await settle(400); const v2 = await handle.getAttribute('aria-valuetext');
  await page.keyboard.press('Escape'); await settle(400); const esc = await handle.getAttribute('aria-valuetext');
  await page.keyboard.press('ArrowLeft'); await settle(300); await page.keyboard.press('Enter'); await settle(900);
  const committed = await handle.getAttribute('aria-valuetext');
  return { tip, v1, v2, esc, committed, focus: await active(), history: await historyRow(), layout: (await layout()).items };
});
await tryit('widthMenu', async () => {
  await page.getByRole('button', { name: 'Width of Reflections' }).click(); await settle(300);
  const items = await page.getByRole('menuitemradio').evaluateAll(xs => xs.map(x => x.innerText.trim() + (x.getAttribute('aria-checked') === 'true' ? ' *' : '')));
  await page.getByRole('menuitemradio', { name: /^6 of 12/ }).click(); await settle(900);
  const after = (await layout()).items; const focus = await active(); const h = await historyRow();
  await undo(); const undone = (await layout()).items;
  return { items, after, focus, history: h, undone };
});
await tryit('addSections', async () => {
  const out = {};
  // Between, by hover then click (the quiet bar becomes a chip).
  out.between = await addSection(page.getByRole('button', { name: 'Add section before Progress' }), 'Markdown', 'Notes between');
  out.afterBetween = await names();
  // At the end.
  const ends = page.locator('[data-section-canvas] ~ * button, [data-canvas-end] button').filter({ hasText: /Add section/ });
  const endPoint = (await ends.count()) ? ends.first() : page.getByRole('button', { name: /^Add section( at the end)?$/ }).last();
  out.endLabel = await endPoint.getAttribute('aria-label') ?? await endPoint.innerText();
  out.end = await addSection(endPoint, 'Progress', 'Progress at end');
  out.afterEnd = await names();
  // A grid-gap point between two halves, if one shows.
  const gaps = await page.locator('[data-section-canvas] button').evaluateAll(bs => bs.filter(b => /Add section/.test(b.getAttribute('aria-label') ?? '') && b.closest('[data-grid-gap], .insertion-point--gap, [class*=gap]')).map(b => b.getAttribute('aria-label')));
  out.gapPoints = gaps;
  if (gaps.length) { out.gap = await addSection(page.getByRole('button', { name: gaps[0], exact: true }), 'Timeline', 'Gap timeline'); out.afterGap = await names(); }
  out.layout = await layout();
  out.s = await shot(`ru855-desk-${W}-added`);
  return out;
});
await tryit('dragMove', async () => {
  const before = await names();
  const grip = page.getByRole('button', { name: 'Move Markdown' });
  await page.locator('[data-section-item]').first().hover();
  const target = await page.locator('[data-section-item]').nth(3).boundingBox();
  const g = await grip.boundingBox();
  await dragBy(grip, 0, target.y + target.height * 0.75 - (g.y + g.height / 2), 30);
  const after = await names(); const h = await historyRow();
  await undo(); const undone = await names();
  return { before, after, history: h, undone };
});
await tryit('keyboardMove', async () => {
  const grip = page.getByRole('button', { name: 'Move Task List' });
  await grip.focus(); await settle(200);
  await page.keyboard.press('ArrowDown'); await settle(900);
  const after = await names(); const focus = await active();
  await page.keyboard.press('ArrowUp'); await settle(900);
  const back = await names();
  return { after, focus, back, history: await historyRow() };
});
await tryit('sectionMenuMove', async () => {
  // The Section menu where it shows (a narrow card folds its tools into it).
  const menus = page.locator('[data-section-menu-open]');
  const n = await menus.count(); const shown = [];
  for (let i = 0; i < n; i++) if ((await menus.nth(i).boundingBox())?.width) shown.push(i);
  return { sectionMenus: n, shown: shown.length };
});
await tryit('flowResize', async () => {
  await page.getByRole('button', { name: 'Flow layout' }).click(); await settle(900);
  const handle = page.getByRole('slider', { name: 'Resize Markdown' });
  await page.locator('[data-section-item]').first().hover();
  const canvasW = (await canvasEl().boundingBox()).width;
  await dragBy(handle, -canvasW / 3, 0);
  const value = await handle.getAttribute('aria-valuetext');
  const l = await layout(); const s = await shot(`ru855-desk-${W}-flow-resized`);
  return { value, layout: l, history: await historyRow(), s };
});
await tryit('otherSeeds', async () => {
  const out = {};
  for (const [s, path] of [['busy-week', null], ['agent-heavy', null]]) {
    await seed(s); await go('/app');
    const first = page.locator('nav').getByRole('link').filter({ hasNotText: /Home|Settings|Agents|Archived/ }).first();
    const href = await first.getAttribute('href'); await go(href);
    const l0 = await layout();
    const grid = page.getByRole('button', { name: 'Grid layout' });
    let l1 = null, added = null;
    if (await grid.count()) { await grid.click(); await settle(900); l1 = await layout(); }
    const point = page.getByRole('button', { name: /^Add section/ }).first();
    if (await point.count()) added = await addSection(point, 'Markdown', `RU ${s}`);
    out[s] = { href, l0, l1, added, after: await names(), history: await historyRow(), s: await shot(`ru855-desk-${W}-${s}`) };
  }
  return out;
});
await tryit('readOnly', async () => {
  await seed('nested-projects'); await go('/projects/project-legacy');
  const l = await layout();
  const press = page.getByRole('button', { name: 'Grid layout' });
  let pressed = null;
  if (await press.count()) { await press.click({ force: true }).catch(e => String(e).slice(0, 80)); await settle(500); pressed = { layout: (await layout()).mode, reason: await page.locator('[data-canvas-bar]').innerText() }; }
  return { layout: l, pressed, adds: await page.getByRole('button', { name: /^Add section/ }).count(), grips: await page.getByRole('button', { name: /^Move / }).count(), s: await shot(`ru855-desk-${W}-legacy`) };
});
