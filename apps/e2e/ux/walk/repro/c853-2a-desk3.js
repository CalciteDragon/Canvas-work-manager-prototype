// Slice 85.3 step 2a, third desktop batch (c853-re-desk, 1440x900 light): C85-W3-007 with the page scrolled to its
// end first, so the section created at the top of the canvas (keyboard, the first insertion point) must be scrolled
// back to; then the new frame's top against the top bar's bottom, and the placement's scroll margin. Facts only.
const KITCHEN = '/projects/project-kitchen';
await persona(null);
await seed('nested-projects');
await go(KITCHEN);
await tryit('w3007', async () => {
  await page.locator('[data-section-frame]').first().waitFor();
  const first = main().getByRole('button', { name: /^Add (a )?section/ }).first();
  const name = await first.getAttribute('aria-label') ?? await first.innerText();
  await page.evaluate(() => { const sc = document.querySelector('.workspace'); sc.scrollTo(0, sc.scrollHeight); }); await page.waitForTimeout(300);
  await first.evaluate(b => b.focus({ preventScroll: true }));
  await page.keyboard.press('Enter');
  const d = page.locator('[data-section-create-dialog]'); await d.waitFor();
  await d.getByRole('button', { name: 'Create', exact: true }).focus(); await page.keyboard.press('Enter');
  await page.waitForTimeout(1800);
  const r = await page.evaluate(() => {
    const sc = document.querySelector('.workspace'); const scTop = sc.getBoundingClientRect().top;
    const f = document.activeElement?.closest('[data-section-frame]'); const fr = f?.getBoundingClientRect();
    const item = f?.closest('.section-canvas__item');
    return { focus: `${document.activeElement?.tagName} ${(document.activeElement?.textContent ?? '').trim().slice(0, 40)}`, scrollerTop: Math.round(scTop), frameTop: fr && Math.round(fr.top), scrollTop: Math.round(sc.scrollTop), scrollMargin: item && getComputedStyle(item).scrollMarginBlockStart };
  });
  return { opener: name, ...r, clearance: r.frameTop - r.scrollerTop, s: await shot('c853-2a-w3007-created-top-1440') };
});
