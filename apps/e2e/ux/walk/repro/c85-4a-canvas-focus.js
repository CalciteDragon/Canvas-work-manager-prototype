// Slice 85 step 4a batch: Slice 82.2's desktop routes (removal under the pointer, skip link, tree focus, All
// projects, history controls, pressed formula buttons, forced colours, drawer save status, quick add, write and
// read failures, Home's Try again, the Reflections composer, dialog footers, the cancelled task, the live archive
// confirmation, the pencil's name). 1440 light daemon; touch routes run on the touch daemon.
const styleOf = (loc, props) => loc.evaluate((e, props) => { const s = getComputedStyle(e); return Object.fromEntries(props.map(p => [p, s[p]])); }, props);
await persona(null);
await seed('nested-projects');
await go('/projects/project-kitchen');
// C82-W1-004: click Remove on Markdown, click again at once at the same point
await tryit('removeUnderPointer', async () => {
  const before = await page.getByRole('region').count();
  const b = page.getByRole('button', { name: 'Remove section Markdown' }); const box = await b.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(250);
  const under = await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label'), [box.x + box.width / 2, box.y + box.height / 2]);
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); await page.waitForTimeout(600);
  const after = await page.getByRole('region').count();
  return { before, after, removed: before - after, under };
});
// C82-L1-004, C82-L5-001: focused skip link is opaque
await go('/projects/project-cabinets');
await page.keyboard.press('Tab');
await tryit('skip1440', async () => ({ active: await active(), ...(await styleOf(page.getByRole('link', { name: 'Skip to content' }), ['backgroundColor', 'opacity', 'zIndex'])) }));
await tryit('skipShot1440', () => shot('c85-4a-skip-1440'));
await page.setViewportSize({ width: 375, height: 812 });
await go('/projects/project-cabinets'); await page.keyboard.press('Tab');
await tryit('skip375', async () => ({ active: await active(), ...(await styleOf(page.getByRole('link', { name: 'Skip to content' }), ['backgroundColor', 'opacity'])) }));
await tryit('skipShot375', () => shot('c85-4a-skip-375'));
await page.setViewportSize({ width: 1440, height: 900 });
// C82-W3-002: Enter on the root project link in the sidebar
await go('/app');
await tryit('treeFocus', async () => {
  let a; for (let i = 0; i < 20; i++) { await page.keyboard.press('Tab'); a = await active(); if (/Home renovation/.test(a)) break; }
  const before = a; await page.keyboard.press('Enter'); await page.waitForTimeout(900);
  const after = await active(); await page.keyboard.press('Tab'); const next = await active();
  return { before, after, next };
});
// C82-L7-007: All projects then back to Kitchen's tree
await go('/projects/project-kitchen');
await tryit('allProjects', async () => {
  await page.getByRole('button', { name: 'All projects' }).click(); await page.waitForTimeout(500);
  const nav = (await page.getByRole('navigation', { name: 'Workspace' }).ariaSnapshot()).split('\n').slice(0, 20).join('\n');
  return { url: page.url().replace('http://localhost:4200', ''), active: await active(), nav };
});
// L3-004, C82-CL-20: history controls (available edge, word, busy) and focus after Undo/Redo of a workstream creation
await go('/projects/project-cabinets');
await tryit('historyWords', async () => page.getByRole('group', { name: 'Project history' }).innerText());
await tryit('cl20', async () => {
  await page.getByRole('button', { name: 'Pages and workstreams' }).click(); await page.waitForTimeout(300);
  await page.getByRole('menuitem', { name: /Add workstream/ }).click(); await page.waitForTimeout(400);
  const dlg = page.getByRole('dialog').first();
  await dlg.getByRole('textbox').first().fill('Hinge samples'); await dlg.getByRole('button', { name: /Create|Add/ }).last().click(); await page.waitForTimeout(1200);
  await go('/projects/project-cabinets');
  const undo = page.getByRole('group', { name: 'Project history' }).getByRole('button').first();
  const undoName = await undo.getAttribute('aria-label');
  const style = await styleOf(undo, ['borderColor', 'opacity', 'color']);
  const disabledStyle = await styleOf(page.getByRole('group', { name: 'Project history' }).getByRole('button').nth(1), ['borderColor', 'opacity', 'color']);
  await undo.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
  const afterUndo = await active();
  const redo = page.getByRole('group', { name: 'Project history' }).getByRole('button').nth(1);
  await redo.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
  return { undoName, style, disabledStyle, afterUndo, afterRedo: await active() };
});
// L3-004 busy: delay the undo request 2 s and read the control mid-flight
await tryit('historyBusy', async () => {
  await page.route('**/api/**/undo**', async r => { await new Promise(res => setTimeout(res, 2000)); await r.fallback(); });
  const undo = page.getByRole('group', { name: 'Project history' }).getByRole('button').first();
  const name = await undo.getAttribute('aria-label');
  await undo.click(); await page.waitForTimeout(400);
  const mid = await page.getByRole('group', { name: 'Project history' }).evaluate(g => ({ html: g.innerText, busy: g.querySelector('[aria-busy=true]') !== null || g.getAttribute('aria-busy'), classes: [...g.querySelectorAll('button')].map(b => b.className) }));
  await page.waitForTimeout(2200); await page.unroute('**/api/**/undo**');
  return { name, mid };
});
// C82-W3-005, L3-011, L5-016: pressed formula button vs focus ring
await go('/projects/project-kitchen');
await tryit('formula', async () => {
  const g = page.getByRole('group', { name: 'Progress formula' });
  const pressed = await styleOf(g.getByRole('button', { name: 'Tasks done' }), ['backgroundColor', 'color', 'borderColor', 'boxShadow', 'outlineStyle', 'fontWeight']);
  const plain = await styleOf(g.getByRole('button', { name: 'Estimate points' }), ['backgroundColor', 'color', 'borderColor', 'boxShadow', 'outlineStyle', 'fontWeight']);
  await page.getByRole('button', { name: 'More workstream actions' }).focus(); await page.keyboard.press('Shift+Tab'); await page.keyboard.press('Tab');
  const focus = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return { el: document.activeElement.getAttribute('aria-label'), outline: s.outlineColor + ' ' + s.outlineStyle + ' ' + s.outlineWidth, boxShadow: s.boxShadow }; });
  await g.screenshot({ path: `${out}/c85-4a-formula.png` });
  return { pressed, plain, focus };
});
// L5-017 forced colours
await page.emulateMedia({ forcedColors: 'active' });
await go('/projects/project-kitchen');
await tryit('forced', async () => {
  const bar = await page.getByRole('progressbar', { name: 'Progress' }).evaluate(e => { const s = getComputedStyle(e); const f = e.querySelector('*'); const fs = f ? getComputedStyle(f) : null; return { border: s.borderStyle + ' ' + s.borderWidth, fill: fs && fs.backgroundColor, fillAdjust: fs && fs.forcedColorAdjust }; });
  const pressed = await styleOf(page.getByRole('button', { name: 'Tasks done' }), ['backgroundColor', 'borderColor', 'outlineStyle', 'borderWidth']);
  const plain = await styleOf(page.getByRole('button', { name: 'Estimate points' }), ['backgroundColor', 'borderColor', 'outlineStyle', 'borderWidth']);
  const current = await page.locator('[aria-current]').evaluateAll(es => es.map(e => { const s = getComputedStyle(e); return e.textContent.trim().slice(0, 20) + ' | ' + s.borderStyle + ' ' + s.borderWidth + ' ' + s.outlineStyle + ' ' + s.textDecorationLine + ' ' + s.backgroundColor; }));
  await page.screenshot({ path: `${out}/c85-4a-forced-colors.png` });
  return { bar, pressed, plain, current };
});
await page.emulateMedia({ forcedColors: 'none' });
// C82-L5-012: drawer priority save feedback with the PATCH held 1.5 s
await tryit('drawerSave', async () => {
  await page.route('**/api/tasks/*', async r => { if (r.request().method() === 'PATCH') await new Promise(res => setTimeout(res, 1500)); await r.fallback(); });
  await page.getByRole('button', { name: 'Choose appliance finishes, open details' }).click(); await page.waitForTimeout(400);
  const d = page.getByRole('dialog').first();
  await d.getByRole('combobox', { name: 'Priority' }).selectOption('High'); await page.waitForTimeout(300);
  const mid = (await d.ariaSnapshot()).split('\n').filter(l => /status|Saving|saved/i.test(l)).join(' / ');
  await page.waitForTimeout(1800);
  const end = (await d.ariaSnapshot()).split('\n').filter(l => /status|Saving|saved/i.test(l)).join(' / ');
  await page.unroute('**/api/tasks/*');
  await page.getByRole('button', { name: 'Close task details' }).click();
  return { mid, end };
});
