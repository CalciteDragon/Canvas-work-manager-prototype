// Slice 85 step 4b batch (1440 light daemon c85-repro4b): Home's Today and Daily Digest words (C85-W1-008, -017,
// -L2-002, -L2-003, -L6-003, -W4-008), arrival from Today and the 'Linked' pill (C85-W1-016, -W3-004, -W4-002),
// the task drawer's date field, description, status and modality (C85-W1-009, -W3-003, -L1-023, -L2-005,
// -L6-005, -L6-006, -L3-011, -L1-025, -L5-001), row edges (C85-W1-010, -L1-005), the title's affordance
// (C85-L3-010), Active Projects against the header (C85-L2-001, -L6-004), and the address of a root's first
// page (C85-L7-008).
await persona(null);
await seed('overdue-chaos');
await go('/app');
const region = name => main().locator('app-dashboard-widget-frame').filter({ has: page.getByRole('heading', { name, exact: true }) }).first();
const sectionRegion = name => main().getByRole('region', { name }).first();
await tryit('today', async () => (await region('Today').innerText()).replace(/\s+/g, ' ').slice(0, 400));
await tryit('todayOverdueColour', async () => region('Today').getByText('Overdue', { exact: true }).first().evaluate(e => getComputedStyle(e).color).catch(() => 'no exact Overdue node'));
await tryit('digest', async () => (await region('Daily Digest').innerText()).replace(/\s+/g, ' ').slice(0, 600));
await tryit('arrive', async () => {
  await region('Today').getByRole('link', { name: 'Export legacy records' }).first().click(); await page.waitForTimeout(1200);
  const row = main().locator('article').filter({ hasText: 'Export legacy records' }).first();
  const pill = await row.locator('.pill, [class*=pill]').allInnerTexts();
  const titleBtn = row.getByRole('button', { name: /Export legacy records/ }).first();
  const describedBy = await titleBtn.evaluate(b => (b.getAttribute('aria-describedby') ?? '').split(' ').map(id => document.getElementById(id)?.innerText).join(' | '));
  return { url: page.url().replace('http://localhost:4200', ''), pills: pill, describedBy, s: await shot('c85-4b-arrive-linked') };
});
await tryit('drawer', async () => {
  await main().getByRole('button', { name: 'Export legacy records, open details' }).click(); await page.waitForTimeout(700);
  const d = page.getByRole('dialog').first();
  const due = d.getByLabel('Due date');
  const dueInfo = await due.evaluate(e => ({ type: e.type, value: e.value }));
  const text = (await d.innerText()).replace(/\s+/g, ' ');
  const fields = await d.locator('textarea, [contenteditable=true]').count();
  const modal = await d.evaluate(e => ({ ariaModal: e.getAttribute('aria-modal'), tag: e.tagName, modalOpen: e.matches?.(':modal') ?? null }));
  const s = await shot('c85-4b-drawer-date');
  const tabs = [];
  await d.getByRole('button', { name: 'Close task details' }).focus();
  for (let i = 0; i < 12; i++) { await page.keyboard.press('Tab'); tabs.push(await page.evaluate(() => { const e = document.activeElement; const inDrawer = !!e.closest('[role=dialog]'); return `${inDrawer ? 'IN' : 'OUT'} ${e.tagName} ${(e.getAttribute('aria-label') ?? e.innerText ?? '').trim().slice(0, 40)}`; })); }
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  return { dueInfo, rowRight: null, tail: text.slice(-320), descriptionFields: fields, modal, tabs, s };
});
await tryit('rowEdge', async () => {
  await go('/projects/project-client-migration');
  return main().locator('article').evaluateAll(as => as.slice(0, 6).map(a => { const s = getComputedStyle(a); const b = getComputedStyle(a, '::before'); return `${a.innerText.split('\n')[0].slice(0, 30)} | border-left ${s.borderLeftWidth} ${s.borderLeftColor} | shadow ${s.boxShadow.slice(0, 50)} | before ${b.backgroundColor} ${b.width} | ${a.innerText.replace(/\s+/g, ' ').slice(30, 110)}`; }));
});
await tryit('rowEdgeShot', () => shot('c85-4b-row-edges'));
await tryit('titleStyle', async () => main().getByRole('button', { name: /open details$/ }).first().evaluate(b => { const s = getComputedStyle(b); return { color: s.color, deco: s.textDecorationLine, weight: s.fontWeight, cursor: s.cursor }; }));
await seed('busy-week');
await go('/app');
await tryit('activeProjects', async () => (await region('Active Projects').innerText()).replace(/\s+/g, ' ').slice(0, 300));
await go('/projects/project-launch');
await tryit('launchHeader', async () => (await main().locator('header, [class*=header]').first().innerText()).replace(/\s+/g, ' ').slice(0, 200));
await tryit('launchProgress', async () => (await sectionRegion('Progress').innerText()).replace(/\s+/g, ' ').slice(0, 160));
await seed('nested-projects');
await go('/app');
await tryit('homeLinks', async () => ({
  sidebarRoot: await page.getByRole('navigation', { name: 'Workspace' }).getByRole('link', { name: /Home renovation/ }).first().getAttribute('href'),
  dashboardLinks: (await main().getByRole('link').evaluateAll(as => as.map(a => a.getAttribute('href')).filter(h => /renovation/.test(h)))).slice(0, 6),
}));
