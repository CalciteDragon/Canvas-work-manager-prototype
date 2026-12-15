// Slices 85.4 and 85.5 combined real use, keyboard only at the desk (dark): Kitchen, Tab to the picker, arrows and
// Enter to switch; Tab to an insertion point and add a section; a drag move in flow; Undo and Redo by keyboard. Facts only.
await go('/app'); await seed('nested-projects'); await go(KITCHEN);
await tryit('picker', async () => {
  let n = 0; while (n < 80 && !/Flow layout|Grid layout/.test(await active())) { await page.keyboard.press('Tab'); n++; }
  const at = await active();
  await page.keyboard.press('ArrowRight'); const moved = await active(); await page.keyboard.press('Enter'); await settle(1000);
  const l = await layout();
  await page.keyboard.press('Tab'); const next = await active();
  return { tabs: n, at, moved, mode: l.mode, next };
});
await tryit('addByKeyboard', async () => {
  // Next Tab stops to the first insertion point.
  let n = 0; while (n < 20 && !/Add section/.test(await active())) { await page.keyboard.press('Tab'); n++; }
  const at = await active(); const s = await shot('ru855-keys-1440-insertion-focus');
  await page.keyboard.press('Enter'); const d = page.locator('[data-section-create-dialog]'); await d.waitFor();
  await page.keyboard.type('');
  let m = 0; while (m < 10 && !/Create/.test(await active())) { await page.keyboard.press('Tab'); m++; }
  await page.keyboard.press('Enter'); await settle(1000);
  return { tabs: n, at, focus: await active(), names: await names(), s };
});
await tryit('undoRedoKeys', async () => {
  const h0 = await historyRow();
  await page.keyboard.press('Control+z'); await settle(900); const a = { names: await names(), history: await historyRow() };
  await page.keyboard.press('Control+Shift+z'); await settle(900); const b = { names: await names(), history: await historyRow() };
  return { h0, a, b };
});
await tryit('flowDrag', async () => {
  await page.getByRole('button', { name: 'Flow layout' }).click(); await settle(900);
  const before = await names();
  const grip = page.getByRole('button', { name: 'Move Progress' }); await grip.scrollIntoViewIfNeeded();
  await page.locator('[data-section-item]').filter({ has: grip }).hover();
  const tgt = await page.locator('[data-section-item]').first().boundingBox(); const g = await grip.boundingBox();
  await dragBy(grip, 0, tgt.y + 10 - (g.y + g.height / 2), 30);
  return { before, after: await names(), history: await historyRow(), sideways: (await layout()).sideways };
});
