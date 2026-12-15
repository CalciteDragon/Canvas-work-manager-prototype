// Slice 85.3 step 2b, second desktop batch (c853-re-desk, 1440x900, light): readings the first batch left open:
// the not-found page's and the Design Lab's content edge (C85-L2-019, C85-L1-012), the Reflections intro (C85-L6-021),
// a Today arrival on nested-projects (C85-W4-002), a row failure's look (C85-L2-025) and a workstream's current-row
// highlight (C85-L1-015). Facts only.
// Run: node apps/e2e/ux/walk/repro/c853-run.mjs 5366 4366 apps/e2e/ux/walk/repro/c853-2b-desk2.js <json-out>
const KITCHEN = '/projects/project-kitchen';
const edge = () => page.evaluate(() => {
  const m = document.querySelector('main'); const mr = m.getBoundingClientRect();
  const header = document.querySelector('header.project-header')?.getBoundingClientRect();
  const h1 = m.querySelector('h1'); const hr = h1?.getBoundingClientRect();
  const firstBlocks = [...m.querySelectorAll('h1, h2, p, section, article')].slice(0, 6).map(e => `${e.tagName}.${e.className.toString().split(' ')[0]} x ${Math.round(e.getBoundingClientRect().x)}`);
  return { mainX: Math.round(mr.x), headerX: header ? Math.round(header.x) : null, h1: h1?.innerText.trim(), h1X: hr && Math.round(hr.x), firstBlocks };
});
await persona(null);
await page.emulateMedia({ colorScheme: 'light' }); await page.waitForTimeout(300);
await seed('nested-projects');
await go('/projects/project-renovation/pages/todos');
await tryit('todosEdge', async () => edge());
await go('/no-such-page');
await tryit('notFoundRoute', async () => ({ ...(await edge()), s: await shot('c853-2b-not-found-route-1440') }));
await go('/projects/project-renovation/pages/nope');
await tryit('notFoundPage', async () => ({ ...(await edge()), s: await shot('c853-2b-not-found-page-1440') }));
await go('/projects/project-nope');
await tryit('notFoundProject', async () => ({ ...(await edge()), s: await shot('c853-2b-not-found-project-1440') }));
await go('/prototype/design');
await tryit('designLab', async () => ({ ...(await edge()), s: await shot('c853-2b-design-lab-1440') }));
await go('/projects/project-renovation/pages/reflections');
await tryit('reflectionsIntro', async () => {
  const r = page.locator('[data-reflections-page]');
  return { paragraphs: (await r.locator('p').allInnerTexts()).slice(0, 4), labels: await r.locator('label').allInnerTexts() };
});
await go('/app');
await tryit('todayArrival', async () => {
  const links = page.locator('app-dashboard-widget-frame', { has: page.locator('[data-widget-title]:text-is("Today")') }).getByRole('link');
  const n = await links.count(); if (!n) return { todayLinks: 0 };
  const name = (await links.first().innerText()).trim();
  await links.first().click(); await page.waitForTimeout(1000);
  return { todayLinks: n, name, pill: (await page.locator('[data-task-arrived] [data-task-linked]').innerText().catch(() => '')).trim(), s: await shot('c853-2b-w4002-arrived-1440') };
});
await go(KITCHEN);
await tryit('kitchenCurrent', async () => sidebar().locator('[aria-current="page"]').evaluateAll(es => es.map(e => `${e.innerText.trim()} ${Math.round(e.getBoundingClientRect().width)} (row ${Math.round((e.closest('.tree-row') ?? e).getBoundingClientRect().width)})`)));
// A row failure (a completion answered with a 500), beside the section and page failures of c853-2b-desk.js.
await tryit('rowFailureLook', async () => {
  await page.route(u => /\/api\/tasks\/[^/]+$/.test(u.pathname), r => r.request().method() === 'PATCH' ? r.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'internal_error', message: 'c853' }) }) : r.fallback());
  await page.getByRole('checkbox', { name: 'Complete Choose appliance finishes' }).click(); await page.waitForTimeout(1200);
  const look = await page.evaluate(() => [...document.querySelectorAll('[data-task-row] [data-failure-sentence], [data-task-row][aria-invalid], [data-task-row].object-row--failed, [data-task-row] .row-failure, [data-task-row]')].filter(e => /Couldn|Try again/.test(e.innerText)).slice(0, 3).map(e => { const s = getComputedStyle(e); return { cls: e.className.toString().slice(0, 60), text: e.innerText.replace(/\s+/g, ' ').slice(0, 100), border: `${s.borderTopWidth} ${s.borderTopStyle} ${s.borderTopColor}`, outline: `${s.outlineWidth} ${s.outlineStyle}`, bg: s.backgroundColor, color: s.color }; }));
  const s = await shot('c853-2b-row-failure-1440');
  await page.unrouteAll();
  return { look, s };
});
function sidebar() { return page.locator('app-sidebar').first(); }
