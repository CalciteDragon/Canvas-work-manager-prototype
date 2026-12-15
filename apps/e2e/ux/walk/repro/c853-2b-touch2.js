// Slice 85.3 step 2b, second touch batch (c853-re-touch, 375x812 touch, light): 85.1 deviation 1 read with the
// More menu and the Section menu told apart (the first batch's probe counted either), at once and after 850 ms, and
// with the Section button's position against More's menu. Facts only.
// Run: node apps/e2e/ux/walk/repro/c853-run.mjs 5367 4367 apps/e2e/ux/walk/repro/c853-2b-touch2.js <json-out>
const KITCHEN = '/projects/project-kitchen';
const more = () => page.getByRole('button', { name: /^More (project|workstream) actions$/ });
const state = () => page.evaluate(() => ({ more: !!document.querySelector('[data-project-more-menu]:popover-open'), section: [...document.querySelectorAll('[data-section-menu]:popover-open')].map(m => m.closest('[data-section-item]')?.querySelector('h2,h3')?.innerText.trim() ?? '?') }));
await persona(null);
await page.setViewportSize({ width: 375, height: 812 });
await seed('nested-projects');
for (const i of [0, 1, 2]) {
  await go(KITCHEN);
  await tryit(`deviation1_frame${i}`, async () => {
    await more().tap(); await page.waitForTimeout(600);
    const menu = await page.locator('[data-project-more-menu]:popover-open').boundingBox();
    const btn = page.locator('[data-section-item]').nth(i).locator('[data-section-menu-open]');
    await btn.scrollIntoViewIfNeeded().catch(() => {});
    const b = await btn.boundingBox();
    const under = menu && b ? (b.x < menu.x + menu.width && b.x + b.width > menu.x && b.y < menu.y + menu.height && b.y + b.height > menu.y) : null;
    const before = await state();
    await btn.tap(); await page.waitForTimeout(150);
    const t150 = await state(); await page.waitForTimeout(700); const t850 = await state();
    const s = await shot(`c853-2b-deviation1-frame${i}-375`);
    await page.keyboard.press('Escape');
    return { menu: menu && `${Math.round(menu.x)},${Math.round(menu.y)} ${Math.round(menu.width)}x${Math.round(menu.height)}`, button: b && `${Math.round(b.x)},${Math.round(b.y)}`, underMenu: under, before, t150, t850, s };
  });
}
