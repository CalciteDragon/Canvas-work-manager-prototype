// Slice 85 step 4a batch: history controls with something to undo (L3-004), focus after Undo and Redo of a
// workstream creation (C82-CL-20), the drawer's save message's live region (C82-L5-012). 1440 light daemon.
const styleOf = (loc, props) => loc.evaluate((e, props) => { const s = getComputedStyle(e); return Object.fromEntries(props.map(p => [p, s[p]])); }, props);
await persona(null);
await seed('nested-projects');
await go('/projects/project-kitchen');
await page.getByRole('button', { name: 'Choose appliance finishes, open details' }).click(); await page.waitForTimeout(400);
await tryit('drawerLive', async () => page.getByRole('dialog').first().evaluate(d => [...d.querySelectorAll('[aria-live],[role=status],[role=alert]')].map(e => `${e.tagName} live=${e.getAttribute('aria-live')} role=${e.getAttribute('role')} atomic=${e.getAttribute('aria-atomic')} text="${e.textContent.trim().slice(0, 40)}"`)));
await page.getByRole('button', { name: 'Close task details' }).click(); await page.waitForTimeout(300);
await page.getByRole('button', { name: 'More workstream actions' }).click(); await page.waitForTimeout(300);
await page.getByRole('menuitemradio', { name: 'On hold' }).or(page.getByRole('menuitem', { name: 'On hold' })).first().click(); await page.waitForTimeout(900);
const hist = page.getByRole('group', { name: 'Project history' });
await tryit('historyAvailable', async () => ({ names: await hist.getByRole('button').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label') + ' | text="' + b.innerText.trim() + '" | disabled=' + (b.disabled || b.getAttribute('aria-disabled')))), undo: await styleOf(hist.getByRole('button').first(), ['borderColor', 'opacity', 'backgroundColor']), redo: await styleOf(hist.getByRole('button').nth(1), ['borderColor', 'opacity', 'backgroundColor']) }));
await tryit('historyShot', async () => { await hist.screenshot({ path: `${out}/c85-4a-history-available.png` }); return 'apps/e2e/ux-output/walk/c85-repro/c85-4a-history-available.png'; });
await tryit('historyBusy', async () => {
  await page.route(/\/api\/.*(undo|history)/, async r => { if (r.request().method() !== 'GET') await new Promise(res => setTimeout(res, 2000)); await r.fallback(); });
  await hist.getByRole('button').first().click(); await page.waitForTimeout(500);
  const mid = await hist.evaluate(g => ({ text: g.innerText.trim(), busy: [...g.querySelectorAll('button')].map(b => b.getAttribute('aria-busy') + '/' + b.getAttribute('aria-label') + '/' + b.className) }));
  await hist.screenshot({ path: `${out}/c85-4a-history-busy.png` });
  await page.waitForTimeout(2300); await page.unroute(/\/api\/.*(undo|history)/);
  return mid;
});
// C82-CL-20: add a workstream to Cabinets from Pages and workstreams, then Undo and Redo by keyboard
await go('/projects/project-cabinets');
await tryit('cl20menu', async () => { await page.getByRole('button', { name: 'Pages and workstreams' }).click(); await page.waitForTimeout(300); return (await page.getByRole('menu').first().ariaSnapshot()).slice(0, 400); });
await tryit('cl20create', async () => {
  await page.getByRole('menuitem', { name: /Add workstream/ }).click(); await page.waitForTimeout(400);
  const dlg = page.getByRole('dialog').first(); const aria = (await dlg.ariaSnapshot()).slice(0, 500);
  await dlg.getByRole('textbox').first().fill('Hinge samples'); await dlg.getByRole('button', { name: /^(Create|Add)/ }).last().click(); await page.waitForTimeout(1500);
  return { aria, url: page.url().replace('http://localhost:4200', '') };
});
await tryit('cl20undo', async () => {
  const names = await hist.getByRole('button').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label')));
  await hist.getByRole('button').first().focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
  const afterUndo = await active(); const url1 = page.url().replace('http://localhost:4200', '');
  await hist.getByRole('button').nth(1).focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(1500);
  return { names, afterUndo, url1, afterRedo: await active(), url2: page.url().replace('http://localhost:4200', '') };
});
