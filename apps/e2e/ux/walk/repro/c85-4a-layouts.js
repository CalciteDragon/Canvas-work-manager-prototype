// Slice 85 step 4a batch: Slice 81.1's routes (and PR #14's). Words broken inside themselves on Home's rows at
// 1024 and 375 (C82-L1-001, -L2-006, -L3-009, -L4-005, -L5-009, -L6-018, -L7-009; -L1-009, -L2-008, -L3-010,
// -L4-006, -L5-010, -L6-020), the Archive's rows at 375 and 320 (C82-L1-002, -L2-007, -L3-008, -L6-009, -L7-010,
// -W2-001; L1-018, W2-028), Home's one gutter and rows inside the card (L1-004, W2-015), no sideways scroll at
// 320 (L5-018), the Markdown editor in view (W2-022). One page resized; desktop pointer.
const breaks = sel => page.evaluate(sel => {
  const out = []; const root = document.querySelector(sel) ?? document.body;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.parentElement?.offsetParent) continue;
    for (const m of n.textContent.matchAll(/[A-Za-z][A-Za-z’'-]{2,}/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const rects = [...r.getClientRects()].filter(x => x.width > 0); if (new Set(rects.map(x => Math.round(x.top))).size > 1) out.push(m[0]); }
  }
  return out;
}, sel);
const sideways = () => page.evaluate(() => ({ doc: document.documentElement.scrollWidth - innerWidth, main: (() => { const m = document.querySelector('main'); return m ? m.scrollWidth - m.clientWidth : null; })() }));
const at = async (w, h) => page.setViewportSize({ width: w, height: h });
await persona(null);
for (const [s, w] of [['overdue-chaos', 1024], ['busy-week', 1024], ['agent-heavy', 1024], ['nested-projects', 1024], ['agent-heavy', 375], ['busy-week', 375], ['overdue-chaos', 375], ['overdue-chaos', 320]]) {
  await seed(s); await at(w, w === 1024 ? 768 : w === 375 ? 812 : 640); await go('/app');
  await tryit(`home ${s} ${w}`, async () => ({ broken: await breaks('main'), sideways: await sideways(), grid: await page.evaluate(() => { const c = document.querySelector('main section, main [class*=widget]'); const r = c?.getBoundingClientRect(); return r ? { x: Math.round(r.x), w: Math.round(r.width) } : null; }), rowOverflow: await page.evaluate(() => [...document.querySelectorAll('main li')].filter(li => [...li.querySelectorAll('*')].some(e => e.getBoundingClientRect().right > li.getBoundingClientRect().right + 1 || e.getBoundingClientRect().right > innerWidth)).length) }));
  await tryit(`homeShot ${s} ${w}`, () => shot(`c85-4a-home-${s}-${w}`));
}
await seed('nested-projects');
for (const [w, h] of [[375, 812], [320, 640]]) {
  await at(w, h); await go('/projects/project-renovation/pages/archive');
  await tryit(`archive ${w}`, async () => ({ broken: await breaks('main'), sideways: await sideways(), names: await page.evaluate(() => [...document.querySelectorAll('main h2, main h3, main [class*=name]')].filter(e => /Markdown|Legacy attic|Old permit copy|Choose/.test(e.textContent)).map(e => e.textContent.trim().slice(0, 20) + ' w=' + Math.round(e.getBoundingClientRect().width) + ' x=' + Math.round(e.getBoundingClientRect().x))) }));
  await tryit(`archiveShot ${w}`, async () => { await page.screenshot({ path: `${out}/c85-4a-archive-${w}.png`, fullPage: true }); return `apps/e2e/ux-output/walk/c85-repro/c85-4a-archive-${w}.png`; });
  await go('/projects/project-renovation/pages/reflections');
  await tryit(`reflections ${w}`, async () => ({ sideways: await sideways(), moreVisible: await page.getByRole('button', { name: 'More project actions' }).evaluate(b => { const r = b.getBoundingClientRect(); return r.right <= innerWidth && r.left >= 0; }) }));
}
await at(375, 812);
await go('/projects/project-kitchen');
await tryit('editor375', async () => {
  await page.getByRole('button', { name: 'Edit Markdown for Markdown' }).click(); await page.waitForTimeout(800);
  const save = page.getByRole('button', { name: /^Save/ }).first(); const r = await save.boundingBox();
  const cls = await save.getAttribute('class');
  await page.screenshot({ path: `${out}/c85-4a-editor-375.png` });
  return { save: r && { top: Math.round(r.y), bottom: Math.round(r.y + r.height) }, vh: 812, cls };
});
await at(1440, 900);
