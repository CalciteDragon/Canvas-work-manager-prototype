// Slice 85 step 4a batch: the Digest's link (C82-L7-002) and Alex's own overdue task under a tall section
// (C82-W4-005). 1440 light daemon.
const arrival = async () => page.evaluate(() => { const e = document.activeElement; const row = e?.closest('article'); const r = (row ?? e).getBoundingClientRect(); return { url: location.pathname + location.search, active: e === document.body ? 'BODY' : (e.getAttribute('aria-label') ?? e.textContent.trim().slice(0, 60)), rowText: row?.innerText.replace(/\s+/g, ' ').slice(0, 120), top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight }; });
await persona(null);
await seed('overdue-chaos');
await go('/app');
await tryit('regions', async () => page.getByRole('region').evaluateAll(rs => rs.map(r => r.getAttribute('aria-label') ?? r.querySelector('h2,h3')?.textContent.trim())));
await tryit('digestArrival', async () => { const l = page.locator('main a[href*="task="]').filter({ hasText: 'Notify stakeholders' }).last(); await l.click(); await page.waitForTimeout(1200); return arrival(); });
await go('/app');
await tryit('todayFinish', async () => { await page.locator('main a[href*="task="]').filter({ hasText: 'Finish field mapping' }).first().click(); await page.waitForTimeout(1200); return arrival(); });
await seed('nested-projects');
await tryit('alexSetup', async () => {
  const a = await post('/api/projects/project-alex-private/sections', { type: 'markdown', title: 'Notes', config: { markdown: Array.from({ length: 40 }, (_, i) => 'Line ' + i + ' of the long notes.').join('\n\n') } }, 'user-alex');
  const b = await post('/api/tasks', { projectId: 'project-alex-private', title: 'Book the ferry', dueAt: '2026-08-20T12:00:00.000Z' }, 'user-alex');
  return [a.status, b.status, (await b.text()).slice(0, 160)];
});
await persona('user-alex');
await go('/app');
await tryit('alexToday', async () => { const l = page.locator('main a[href*="task="]').filter({ hasText: 'Book the ferry' }).first(); await l.click(); await page.waitForTimeout(1200); return arrival(); });
await tryit('alexShot', () => shot('c85-4a-arrival-alex-1440'));
await persona(null);
