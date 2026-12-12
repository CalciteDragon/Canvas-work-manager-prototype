// Slice 85.3 step 2b, third touch batch (c853-re-touch): where an unavailable project's page starts at 375 and 320,
// against the not-found route and Todos (CO85-002). Facts only.
// Run: node apps/e2e/ux/walk/repro/c853-run.mjs 5367 4367 apps/e2e/ux/walk/repro/c853-2b-touch3.js <json-out>
const edge = () => page.evaluate(() => { const m = document.querySelector('main'); const h = m.querySelector('header.project-header, section.unavailable'); const h1 = m.querySelector('h1'); const p = m.querySelector('section.unavailable p'); return { mainX: Math.round(m.getBoundingClientRect().x), firstX: h && Math.round(h.getBoundingClientRect().x), h1: h1?.innerText.trim(), h1X: h1 && Math.round(h1.getBoundingClientRect().x), pRight: p && Math.round(p.getBoundingClientRect().right), overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth }; });
await persona(null);
await seed('nested-projects');
for (const [w, h] of [[375, 812], [320, 640]]) {
  await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(800);
  for (const [k, p] of [['project', '/projects/project-nope'], ['route', '/no-such-page'], ['todos', '/projects/project-renovation/pages/todos']]) {
    await go(p);
    await tryit(`${k}${w}`, async () => ({ ...(await edge()), s: await shot(`c853-2b-unavailable-${k}-${w}`) }));
  }
}
await page.setViewportSize({ width: 375, height: 812 });
