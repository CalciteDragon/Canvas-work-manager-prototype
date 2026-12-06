// Slice 85 step 4a batch: Slice 82.2's form and failure routes: quick add as Alex (C82-W4-001), failed writes
// leave no invalid mark (C82-L4-003), a failed completion offers a Try again button (C82-L2-005, -L3-005), a
// partly loaded list (C82-L4-004), Home's Try again refreshes the sidebar (C82-L4-002), the Reflections composer
// (C82-L1-005), dialog footers (C82-L2-001, -CL-11), the cancelled task on both surfaces (C82-L2-009), the live
// archive confirmation (C82-CL-16). 1440 light daemon.
await persona(null);
await seed('nested-projects');
await post('/api/tasks', { projectId: 'project-alex-private', title: 'Seed row' }, 'user-alex');
await persona('user-alex');
await go('/projects/project-alex-private');
await tryit('quickAdd', async () => {
  const field = page.getByRole('textbox', { name: 'Task title' }).first();
  await field.click(); await page.keyboard.type('Book ferry'); await page.getByRole('button', { name: 'Add task' }).first().click(); await page.waitForTimeout(800);
  const a1 = await active(); await page.keyboard.type('Pack bags'); await page.getByRole('button', { name: 'Add task' }).first().click(); await page.waitForTimeout(800);
  const rows = await page.locator('article').allInnerTexts();
  return { afterFirst: a1, rows: rows.map(r => r.split('\n')[0]), error: await page.getByText('Enter a task title.').count() };
});
await persona(null);
await go('/projects/project-kitchen');
await tryit('writeFailInvalid', async () => {
  await page.route('**/api/tasks**', r => ['POST', 'PATCH'].includes(r.request().method()) ? r.abort('connectionrefused') : r.fallback());
  const field = page.getByRole('textbox', { name: 'Task title' }).first();
  await field.fill('Failing task'); await page.getByRole('button', { name: 'Add task' }).first().click(); await page.waitForTimeout(1000);
  const titleInvalid = await field.evaluate(e => ({ ariaInvalid: e.getAttribute('aria-invalid'), border: getComputedStyle(e).borderColor, outline: getComputedStyle(e).outlineColor }));
  const msgs = (await page.getByRole('region', { name: 'Task List' }).locator('[role=alert],[role=status]').allInnerTexts()).filter(Boolean);
  await page.getByRole('button', { name: 'Choose appliance finishes, open details' }).click(); await page.waitForTimeout(400);
  const prio = page.getByRole('dialog').getByRole('combobox', { name: 'Priority' });
  await prio.selectOption('High'); await page.waitForTimeout(1200);
  const prioState = await prio.evaluate(e => ({ value: e.value, ariaInvalid: e.getAttribute('aria-invalid'), border: getComputedStyle(e).borderColor }));
  const drawerMsg = (await page.getByRole('dialog').innerText()).replace(/\s+/g, ' ').match(/(Couldn.t|Could not)[^.]*\./)?.[0];
  await page.unroute('**/api/tasks**');
  await page.getByRole('button', { name: 'Close task details' }).click();
  return { titleInvalid, msgs, prioState, drawerMsg };
});
await seed('busy-week');
await go('/projects/project-launch');
await tryit('completeFail', async () => {
  await page.route('**/api/tasks/*/complete', r => r.abort('connectionrefused'));
  const cb = page.getByRole('checkbox', { name: 'Complete Run launch QA' }); await cb.click(); await page.waitForTimeout(1000);
  const row = page.locator('article').filter({ hasText: 'Run launch QA' }).first();
  const aria = (await row.ariaSnapshot()).slice(0, 600);
  const listAria = (await page.getByRole('region', { name: /Task List|Launch tasks/ }).first().ariaSnapshot()).split('\n').filter(l => /Try again|alert|Couldn/.test(l)).slice(0, 6);
  await page.unroute('**/api/tasks/*/complete');
  const retry = page.getByRole('button', { name: /Try again/ }).first();
  let after = null; if (await retry.count()) { await retry.click(); await page.waitForTimeout(1000); after = { checked: await page.getByRole('checkbox', { name: /Run launch QA/ }).first().isChecked(), active: await active() }; }
  await page.screenshot({ path: `${out}/c85-4a-complete-fail.png` });
  return { aria, listAria, after };
});
await seed('nested-projects');
await tryit('partialList', async () => {
  await page.route('**/api/**section-project-kitchen-tasks**', r => r.request().method() === 'GET' ? r.abort('connectionrefused') : r.fallback());
  await page.route('**/api/tasks?**', r => r.request().method() === 'GET' && /section-project-kitchen-tasks/.test(r.request().url()) ? r.abort('connectionrefused') : r.fallback());
  await go('/projects/project-kitchen');
  const before = (await page.getByRole('region', { name: 'Task List' }).innerText()).replace(/\s+/g, ' ');
  await page.getByRole('textbox', { name: 'Task title' }).first().fill('State audit item'); await page.getByRole('button', { name: 'Add task' }).first().click(); await page.waitForTimeout(1000);
  const mid = (await page.getByRole('region', { name: 'Task List' }).innerText()).replace(/\s+/g, ' ');
  await page.unroute('**/api/**section-project-kitchen-tasks**'); await page.unroute('**/api/tasks?**');
  return { before, mid };
});
await tryit('homeRetry', async () => {
  await page.route('**/api/**', r => r.request().method() === 'GET' ? r.abort('connectionrefused') : r.fallback());
  await go('/app');
  const failing = (await page.locator('body').innerText()).replace(/\s+/g, ' ').slice(0, 300);
  await page.unroute('**/api/**');
  const tries = await page.getByRole('button', { name: /Try again/ }).count();
  await page.locator('main').getByRole('button', { name: /Try again/ }).first().click(); await page.waitForTimeout(1500);
  const nav = (await page.getByRole('navigation', { name: 'Workspace' }).innerText()).replace(/\s+/g, ' ');
  return { failing, tries, nav, mainOk: /Active Projects/.test(await main().innerText()) };
});
await go('/projects/project-renovation/pages/reflections');
await tryit('reflectionComposer', async () => (await main().ariaSnapshot()).split('\n').filter(l => /textbox|combobox|button "Add reflection"|Subject|About/.test(l)).slice(0, 12));
await go('/projects/project-kitchen');
const footer = async () => page.getByRole('dialog').first().evaluate(d => [...d.querySelectorAll('button')].filter(b => b.offsetParent).map(b => b.innerText.trim() || b.getAttribute('aria-label')).slice(-3));
await tryit('footers', async () => {
  const r = {};
  await page.getByRole('button', { name: 'More workstream actions' }).click(); await page.getByRole('menuitem', { name: /Edit details/ }).click(); await page.waitForTimeout(400); r.details = await footer(); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'More workstream actions' }).click(); await page.getByRole('menuitem', { name: /Add workstream/ }).click(); await page.waitForTimeout(400); r.workstream = await footer(); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Add a section' }).click(); await page.waitForTimeout(400); r.section = await footer(); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'More workstream actions' }).click(); await page.getByRole('menuitem', { name: /Archive workstream/ }).click(); await page.waitForTimeout(600);
  r.archive = await footer();
  r.gap = await page.getByRole('dialog').first().evaluate(d => { const bs = [...d.querySelectorAll('button')].filter(b => b.offsetParent).slice(-2).map(b => b.getBoundingClientRect()); return bs.length === 2 ? Math.round(bs[1].left - bs[0].right) : null; });
  r.archiveText = (await page.getByRole('dialog').first().innerText()).replace(/\s+/g, ' ').slice(0, 300);
  await page.getByRole('dialog').first().screenshot({ path: `${out}/c85-4a-archive-confirm-1440.png` });
  // C82-CL-16: a second writer adds a workstream under Kitchen while the confirmation is open
  await post('/api/projects', { kind: 'subproject', name: 'Late drawers', parentProjectId: 'project-kitchen', workspaceId: 'workspace-demo' });
  await page.waitForTimeout(2500);
  r.archiveAfterLive = (await page.getByRole('dialog').first().innerText()).replace(/\s+/g, ' ').slice(0, 400);
  await page.keyboard.press('Escape');
  return r;
});
await go('/projects/project-renovation');
await tryit('cancelledList', async () => { const row = page.locator('article').filter({ hasText: 'Compare a cancelled quote' }).first(); return { aria: (await row.ariaSnapshot()).slice(0, 300), deco: await row.getByRole('button', { name: /Compare a cancelled quote/ }).evaluate(e => getComputedStyle(e).textDecorationLine + ' / ' + getComputedStyle(e.querySelector('*') ?? e).textDecorationLine) }; });
await go('/projects/project-renovation/pages/todos');
await tryit('cancelledTodos', async () => { const l = page.getByRole('link', { name: 'Compare a cancelled quote' }); return { deco: await l.evaluate(e => getComputedStyle(e).textDecorationLine), checkbox: await page.getByRole('checkbox', { name: /Compare a cancelled quote/ }).count() }; });
