// Slice 85 step 4a: the capture note on kitchen-more-light-320 (More menu clipped in the PNG, in view in its
// layout.json). Opens More at 320 on the touch daemon and reads the menu's box at once, after a frame and later.
await persona(null);
await seed('nested-projects');
await page.setViewportSize({ width: 320, height: 640 });
await go('/projects/project-kitchen');
const box = () => page.getByRole('menu').first().evaluate(m => { const r = m.getBoundingClientRect(); return { x: Math.round(r.x), right: Math.round(r.right), w: Math.round(r.width) }; });
await page.getByRole('button', { name: 'More workstream actions' }).click();
await tryit('t0', box);
await tryit('shot0', async () => { await page.screenshot({ path: `${out}/c85-4a-more-320-t0.png` }); return 'apps/e2e/ux-output/walk/c85-repro-touch/c85-4a-more-320-t0.png'; });
await page.waitForTimeout(500);
await tryit('t500', box);
await tryit('shot500', async () => { await page.screenshot({ path: `${out}/c85-4a-more-320-t500.png` }); return 'apps/e2e/ux-output/walk/c85-repro-touch/c85-4a-more-320-t500.png'; });
await page.keyboard.press('Escape');
await page.setViewportSize({ width: 375, height: 812 });
