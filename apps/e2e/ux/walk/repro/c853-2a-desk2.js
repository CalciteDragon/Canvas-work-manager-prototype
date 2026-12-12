// Slice 85.3 step 2a, second desktop batch (c853-re-desk, 1440x900 light): C85-L5-001 (the drawer's scrim and Tab),
// C85-L5-007 and C85-L6-028 (history names while a drawer write is pending; the write held 2.5 s), and C85-W3-007
// (a section created by keyboard at the end of the canvas, so the page must scroll to it). Facts only.
// Run: node apps/e2e/ux/walk/repro/c853-run.mjs 5366 4366 apps/e2e/ux/walk/repro/c853-2a-desk2.js <json-out>
const KITCHEN = '/projects/project-kitchen';
const drawerSel = 'dialog.task-drawer, dialog[data-task-drawer]';
const history = () => page.getByRole('group', { name: 'Project history' }).getByRole('button').evaluateAll(bs => bs.map(b => ({ visible: b.innerText.replace(/\s+/g, ' ').trim(), name: b.getAttribute('aria-label') ?? b.innerText.trim(), disabled: b.disabled || b.getAttribute('aria-disabled') === 'true' })));
await persona(null);
await seed('nested-projects');
await go(KITCHEN);
await tryit('l5001', async () => {
  await page.mouse.move(2, 2);
  const frame = page.locator('[data-section-frame]').first();
  const px = async () => { const b = await frame.boundingBox(); return (await page.screenshot({ clip: { x: b.x + 6, y: b.y + 6, width: 1, height: 1 } })).toString('base64'); };
  const closed = await px();
  await page.getByRole('button', { name: 'Choose appliance finishes, open details' }).click();
  const drawer = page.locator(drawerSel).first(); await drawer.waitFor({ state: 'visible' }); await page.waitForTimeout(500);
  const info = await drawer.evaluate(d => { const s = getComputedStyle(d, '::backdrop'); return { modal: d.matches(':modal'), ariaModal: d.getAttribute('aria-modal'), backdrop: { display: s.display, opacity: s.opacity, bg: s.backgroundColor } }; });
  await page.mouse.move(2, 2);
  const samePixel = (await px()) === closed;
  const s = await shot('c853-2a-l5001-drawer-1440');
  await drawer.getByRole('button', { name: /^Close/ }).first().focus();
  const trail = [];
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Tab'); trail.push(await active()); }
  const fields = await drawer.locator('select, input, button').evaluateAll(es => es.map(e => `${e.tagName} ${e.getAttribute('aria-label') ?? e.labels?.[0]?.innerText ?? e.innerText}`.trim()).slice(0, 12));
  await page.keyboard.press('Escape');
  return { ...info, canvasPixelUnchanged: samePixel, tabFromClose: trail, fields, s };
});
await tryit('l5007', async () => {
  await go(KITCHEN);
  let held = 0;
  await page.route(/127\.0\.0\.1:\d+\/api\//, async r => { if (r.request().method() === 'GET') return r.fallback(); held++; await new Promise(res => setTimeout(res, 2500)); await r.fallback(); });
  await page.route(/localhost:\d+\/api\//, async r => { if (r.request().method() === 'GET') return r.fallback(); held++; await new Promise(res => setTimeout(res, 2500)); await r.fallback(); });
  await page.getByRole('button', { name: 'Choose appliance finishes, open details' }).click();
  const drawer = page.locator(drawerSel).first(); await drawer.waitFor({ state: 'visible' }); await page.waitForTimeout(500);
  const prio = drawer.getByRole('combobox', { name: /Priority/ }).first();
  let how;
  if (await prio.count()) { const cur = await prio.inputValue(); const next = await prio.locator('option').evaluateAll((os, cur) => os.map(o => o.value).find(v => v && v !== cur), cur); await prio.selectOption(next); how = `select ${cur} -> ${next}`; }
  else { const radio = drawer.getByRole('radio').filter({ hasNot: page.locator(':checked') }).first(); await radio.click(); how = 'radio'; }
  await page.waitForTimeout(500);
  const during = await history();
  const s = await shot('c853-2a-l5007-saving-1440');
  await page.waitForTimeout(3500);
  const afterSave = await history();
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.keyboard.press('Escape');
  return { how, held, during, afterSave, s };
});
await seed('nested-projects');
await go(KITCHEN);
await tryit('w3007', async () => {
  const adds = main().getByRole('button', { name: 'Add a section', exact: true });
  const last = adds.last(); await last.scrollIntoViewIfNeeded(); await last.focus();
  await page.evaluate(() => (document.querySelector('.workspace') ?? document.scrollingElement).scrollTo(0, 0)); await page.waitForTimeout(300);
  await last.focus(); await page.keyboard.press('Enter');
  const d = page.locator('[data-section-create-dialog]'); await d.waitFor();
  const before = await page.locator('[data-section-frame]').count();
  const btns = await d.getByRole('button').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label') || b.innerText.trim()));
  // Keyboard: Tab to the first section type and Enter, then Tab to Create (or Add) and Enter.
  const pick = d.getByRole('button', { name: /Task List/ }).first();
  if (await pick.count()) { await pick.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(300); }
  const create = d.getByRole('button', { name: /^(Create|Add)\b/ }).last();
  if (await d.isVisible() && await create.count()) { await create.focus(); await page.keyboard.press('Enter'); }
  await page.waitForTimeout(1800);
  const after = await page.locator('[data-section-frame]').count();
  const r = await page.evaluate(() => {
    const bar = document.querySelector('app-top-bar')?.getBoundingClientRect() ?? { bottom: 48 };
    const sc = document.querySelector('.workspace'); const scTop = sc?.getBoundingClientRect().top;
    const f = document.activeElement?.closest('[data-section-frame]'); const fr = f?.getBoundingClientRect();
    return { focus: `${document.activeElement?.tagName} ${(document.activeElement?.textContent ?? '').trim().slice(0, 40)}`, barBottom: Math.round(bar.bottom), scrollerTop: scTop && Math.round(scTop), frameTop: fr && Math.round(fr.top), scrolled: sc ? Math.round(sc.scrollTop) : null };
  });
  return { dialogButtons: btns.slice(0, 12), framesBefore: before, framesAfter: after, ...r, clearance: r.frameTop - r.barBottom, s: await shot('c853-2a-w3007-created-end-1440') };
});
