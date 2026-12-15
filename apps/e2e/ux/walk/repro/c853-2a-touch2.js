// Slice 85.3 step 2a, second touch batch (c853-re-touch at 320x640, touch, light): the step 1 candidate (CO85-001):
// the removal toast's message when the toast carries Undo and Open archive, for a section and for a task; read live
// at once and after 1 s, with the words that break inside themselves. Facts only.
const breaks = () => page.evaluate(() => { const t = document.querySelector('[data-toast]:popover-open'); if (!t) return null; const out = []; const w = document.createTreeWalker(t, NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) { const re = /\S+/g; let m; while ((m = re.exec(n.data))) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const tops = new Set([...r.getClientRects()].filter(q => q.width > 0).map(q => Math.round(q.top))); if (tops.size > 1) out.push(`${m[0]} (${tops.size} lines)`); } } const r = t.getBoundingClientRect(); const msg = t.querySelector('.toast__message'); const mr = msg?.getBoundingClientRect(); return { box: `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`, message: msg && `${msg.innerText.replace(/\s+/g, ' ')} ${Math.round(mr.width)}x${Math.round(mr.height)}`, actions: [...t.querySelectorAll('button,a')].map(b => b.getAttribute('aria-label') || b.innerText.trim()), broken: out }; });
await persona(null);
await page.setViewportSize({ width: 320, height: 640 });
await seed('nested-projects');
await go('/projects/project-kitchen');
await tryit('section', async () => {
  await page.locator('[data-section-item]').first().locator('[data-section-menu-open]').tap();
  await page.locator('[data-section-menu]:popover-open [data-section-menu-item="remove"]').tap();
  await page.waitForTimeout(400); const t0 = await breaks(); await page.waitForTimeout(1000); const t1 = await breaks();
  return { t0, t1, s: await shot('c853-2a-co85-001-section-320') };
});
await seed('nested-projects');
await go('/projects/project-kitchen');
await tryit('task', async () => {
  await page.getByRole('button', { name: /^Remove task Choose appliance finishes/ }).first().tap();
  await page.waitForTimeout(1400);
  return { t: await breaks(), s: await shot('c853-2a-co85-001-task-320') };
});
await seed('nested-projects');
await page.emulateMedia({ colorScheme: 'dark' });
await go('/projects/project-kitchen');
await tryit('sectionDark', async () => {
  await page.locator('[data-section-item]').first().locator('[data-section-menu-open]').tap();
  await page.locator('[data-section-menu]:popover-open [data-section-menu-item="remove"]').tap();
  await page.waitForTimeout(1400);
  return { t: await breaks(), s: await shot('c853-2a-co85-001-section-320-dark') };
});
await page.emulateMedia({ colorScheme: 'light' });
await page.setViewportSize({ width: 375, height: 812 });
