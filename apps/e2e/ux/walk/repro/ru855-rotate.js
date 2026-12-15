// Slices 85.4 and 85.5 combined real use, touch: a pointer resize by touch at 1024 × 768 (CDP touch events), then the
// tablet turned upright (768 × 1024) and back, and a phone turned sideways (390 × 844 → 844 × 390) and back, on Kitchen
// stored as grid with two halves. Facts only.
await tryit('touchResize', async () => {
  await page.setViewportSize({ width: 1024, height: 768 }); await go(KITCHEN);
  const handle = page.getByRole('slider', { name: 'Resize Reflections' });
  await handle.scrollIntoViewIfNeeded(); await settle(300);
  const b = await handle.boundingBox(); const cw = (await canvasEl().boundingBox()).width;
  const cdp = await context.newCDPSession(page);
  const x = b.x + b.width / 2, y = b.y + b.height / 2;
  const t = async (type, px) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: px, y }] });
  await t('touchStart', x); for (let i = 1; i <= 15; i++) { await t('touchMove', x - (cw / 2) * i / 15); await page.waitForTimeout(16); }
  await page.waitForTimeout(200); await t('touchEnd', x); await settle(1000);
  return { value: await handle.getAttribute('aria-valuetext'), history: await historyRow(), layout: (await layout()).items };
});
const at = async (w, h) => { await page.setViewportSize({ width: w, height: h }); await settle(900); const l = await layout(); return { size: `${w}x${h}`, mode: l.mode, picker: l.picker?.shown ?? false, handles: l.handles, sideways: l.sideways, focus: await active(), first: l.items.slice(0, 3) }; };
await tryit('tablet', async () => {
  await page.setViewportSize({ width: 1024, height: 768 }); await go(KITCHEN);
  await page.getByRole('button', { name: 'Grid layout' }).focus();
  const a = await at(1024, 768); const b = await at(768, 1024); const s = await shot('ru855-rotate-768x1024'); const c = await at(1024, 768);
  return { a, b, c, s };
});
await tryit('phone', async () => {
  const a = await at(390, 844); const b = await at(844, 390); const s = await shot('ru855-rotate-844x390'); const c = await at(390, 844);
  return { a, b, c, s };
});
await tryit('stored', async () => (await (await fetch(`http://127.0.0.1:${HOST.split(':').pop()}/api/projects/project-kitchen`, { headers: { 'x-prototype-user': 'user-demo' } })).json()).projectLayoutMode);
