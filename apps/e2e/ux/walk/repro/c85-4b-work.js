// Slice 85 step 4b batch (1440 light daemon c85-repro4b): row edges in busy-week (C85-W1-010, -L1-005), a new
// workstream's toast, its Restore as preset and a status change's feedback (C85-W1-004, -W4-010, -L3-015), two
// unnamed Task Lists (C85-W3-002), the new frame under the top bar (C85-W3-007), the Shortcut list by Tab alone
// (C85-W3-006), a shortcut's header (C85-W4-005), All projects (C85-L7-002), the agents' Set up note and grants
// (C85-W1-015, -W3-008, -W4-006, -L6-035, -W4-011, -L3-019), the development dialog's agents (C85-L7-015), the
// switched-off Todos page (C85-L4-006), and as Alex a new project's sidebar icon (C85-W4-001). Persona reset.
const toastTexts = () => page.evaluate(() => [...document.querySelectorAll('[class*=toast]')].filter(e => !/announcement/.test(e.className) && e.querySelector('p')).map(e => e.innerText.replace(/\s+/g, ' ').trim()));
await persona(null);
await seed('busy-week');
await go('/projects/project-launch');
await tryit('edgesBusy', async () => main().locator('article').evaluateAll(as => as.slice(0, 6).map(a => `${a.innerText.split('\n')[0].slice(0, 28)} | ${getComputedStyle(a).borderLeftWidth} ${getComputedStyle(a).borderLeftColor} | ${a.innerText.replace(/\s+/g, ' ').slice(0, 110)}`)));
await seed('nested-projects');
await go('/projects/project-kitchen');
await tryit('workstreamToast', async () => {
  await page.getByRole('button', { name: 'Pages and workstreams' }).click(); await page.getByRole('menuitem', { name: 'Add workstream' }).click(); await page.waitForTimeout(500);
  const d = page.getByRole('dialog').first();
  await d.getByRole('textbox').first().fill('Novels'); await d.getByRole('button', { name: 'Create' }).click(); await page.waitForTimeout(1200);
  const toasts = await toastTexts();
  const header = (await main().locator('header').first().innerText()).replace(/\s+/g, ' ').slice(0, 160);
  return { url: page.url().replace('http://localhost:4200', ''), toasts, header };
});
await tryit('statusNoToast', async () => {
  await page.getByRole('button', { name: /More (workstream|project) actions/ }).click(); await page.waitForTimeout(300);
  const items = await page.getByRole('menu').getByRole('menuitem').evaluateAll(es => es.map(e => e.innerText.trim()));
  await page.getByRole('menuitem', { name: /^Active/ }).click().catch(async () => page.getByRole('menuitemradio', { name: /^Active/ }).click());
  await page.waitForTimeout(1000);
  const toasts = await toastTexts();
  return { items, toasts, header: (await main().locator('header').first().innerText()).replace(/\s+/g, ' ').slice(0, 160) };
});
await tryit('restoreAs', async () => {
  await page.getByRole('button', { name: /More (workstream|project) actions/ }).click(); await page.waitForTimeout(300);
  await page.getByRole('menuitem', { name: /Archive workstream/ }).click(); await page.waitForTimeout(500);
  await page.getByRole('dialog').getByRole('button', { name: /^Archive/ }).click(); await page.waitForTimeout(1000);
  await go('/projects/project-renovation/pages/archive');
  const item = main().locator('li, article, [class*=item]').filter({ hasText: 'Novels' }).last();
  const select = item.getByRole('combobox').first();
  const val = await select.evaluate(s => ({ value: s.value, label: s.options[s.selectedIndex]?.text, options: [...s.options].map(o => o.text) })).catch(e => 'no select ' + e.message.slice(0, 60));
  return { val, s: await shot('c85-4b-archive-restore-as') };
});
await seed('nested-projects');
await go('/projects/project-kitchen');
await tryit('twoTaskLists', async () => {
  await main().getByRole('button', { name: /^Add section before Markdown/ }).first().click({ force: true }); await page.waitForTimeout(500);
  const d = page.getByRole('dialog').first();
  await d.getByRole('radio', { name: 'Task List' }).check().catch(async () => d.getByText('Task List', { exact: true }).click());
  await d.getByRole('button', { name: 'Create' }).click(); await page.waitForTimeout(1200);
  const top = await page.evaluate(() => { const bar = document.querySelector('header.top-bar, .top-bar, [role=banner]'); const h = document.activeElement; const region = h?.closest('[role=region], section'); return { barBottom: Math.round(bar.getBoundingClientRect().bottom), active: h?.tagName + ' ' + h?.innerText?.slice(0, 30), regionTop: region && Math.round(region.getBoundingClientRect().top), headingTop: Math.round(h.getBoundingClientRect().top) }; });
  const s = await shot('c85-4b-new-frame-top');
  return { collapse: await main().getByRole('button', { name: 'Collapse Task List' }).count(), addBefore: await main().getByRole('button', { name: 'Add section before Task List' }).count(), headings: await main().getByRole('heading', { name: 'Task List', exact: true }).count(), top, s };
});
await go('/projects/project-kitchen');
await tryit('shortcutTab', async () => {
  await main().getByRole('button', { name: /^Add section before Markdown/ }).first().focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  const d = page.getByRole('dialog').first();
  await d.getByRole('button', { name: 'Shortcut' }).click(); await page.waitForTimeout(500);
  const previews = d.getByText('Preview', { exact: true });
  const n = await previews.count();
  await previews.first().focus().catch(() => {});
  const seen = [];
  const where = () => page.evaluate(() => { const e = document.activeElement; return `${e.tagName} ${(e.getAttribute('aria-label') ?? e.innerText).trim().slice(0, 40)}`; });
  seen.push('start ' + await where());
  await page.keyboard.press('Tab'); seen.push('Tab ' + await where());
  await previews.first().focus().catch(() => {}); await page.keyboard.press('Shift+Tab'); seen.push('Shift+Tab ' + await where());
  const s = await shot('c85-4b-shortcut-tab');
  const open = await page.getByRole('dialog').count();
  await page.keyboard.press('Escape');
  return { previews: n, seen, dialogStillOpen: open };
});
await go('/projects/project-renovation');
await tryit('shortcutHeader', async () => main().getByRole('heading', { name: /\(/ }).evaluateAll(hs => hs.map(h => { const frame = h.closest('[role=region], section'); return `${h.innerText.trim()} || ${(frame?.innerText ?? '').split('\n').slice(0, 3).join(' / ')}`; })));
await go('/projects/project-kitchen');
await tryit('allProjects', async () => {
  const before = page.url(); await page.getByRole('button', { name: 'All projects' }).click(); await page.waitForTimeout(500);
  const nav = (await page.getByRole('navigation', { name: 'Workspace' }).innerText()).replace(/\s+/g, ' ').slice(0, 200);
  return { urlUnchanged: page.url() === before, nav };
});
await seed('agent-heavy');
await go('/settings/agents');
await tryit('setupNote', async () => {
  await main().getByRole('button', { name: 'Connect agent' }).click(); await page.waitForTimeout(400);
  const d = page.getByRole('dialog').first();
  await d.getByRole('textbox').first().fill('Reader'); await d.getByRole('button', { name: /^Connect/ }).last().click(); await page.waitForTimeout(1200);
  const d2 = page.getByRole('dialog').first();
  const pos = await d2.evaluate(d => { const find = t => [...d.querySelectorAll('h2,h3,h4,p,strong,span')].find(e => e.innerText.trim().startsWith(t)); const r = e => e && Math.round(e.getBoundingClientRect().top) + '/' + Math.round(e.getBoundingClientRect().left); const note = [...d.querySelectorAll('p')].find(p => /beside it/.test(p.innerText)); return { http: r(find('HTTP clients')), stdio: r(find('Stdio clients')), note: r(note), noteText: note?.innerText }; });
  const s = await shot('c85-4b-agent-setup');
  await d2.getByRole('button', { name: /^Done/ }).click().catch(() => page.keyboard.press('Escape')); await page.waitForTimeout(600);
  return { ...pos, s };
});
await tryit('grants', async () => {
  const card = main().locator('article, li, section').filter({ hasText: 'Reader' }).last();
  const read = card.getByRole('checkbox', { name: /Read tasks|Tasks.*Read|^Read$/ }).first();
  const modify = card.getByRole('checkbox', { name: /Modify tasks/ }).first();
  if (!(await modify.isChecked())) { await modify.check(); await page.waitForTimeout(800); }
  await read.uncheck(); await page.waitForTimeout(1000);
  const txt = (await card.innerText()).replace(/\s+/g, ' ');
  return { readChecked: await read.isChecked(), modifyChecked: await modify.isChecked(), saved: txt.match(/Saved[^.]*\.[^.]*\./)?.[0] ?? txt.slice(-200), s: await shot('c85-4b-grants') };
});
await tryit('devPanelAgents', async () => {
  await page.keyboard.press('Control+Shift+D'); await page.waitForTimeout(700);
  const t = (await page.getByRole('dialog').last().innerText()).replace(/\s+/g, ' ');
  const i = t.indexOf('Retired'); const s = await shot('c85-4b-devpanel-agents');
  await page.keyboard.press('Escape');
  return { retired: i >= 0 ? t.slice(i - 20, i + 220) : 'no Retired in dialog', arrow: (t.match(/Settings → AI & Agents/) ?? [null])[0], s };
});
await seed('personal-workspace');
await go('/projects/project-personal/pages/todos');
await tryit('todosOff', async () => ({ url: page.url().replace('http://localhost:4200', ''), notice: (await main().innerText()).replace(/\s+/g, ' ').match(/The Todos page[^.]*\.[^.]*\./)?.[0] ?? (await main().innerText()).slice(0, 200), buttons: await main().getByRole('button', { name: /Dismiss|Turn on|Show/ }).evaluateAll(bs => bs.map(b => b.innerText.trim())), s: await shot('c85-4b-todos-off') }));
await seed('nested-projects');
await persona('user-alex');
await go('/app');
await tryit('alexNewProject', async () => {
  await page.getByRole('navigation', { name: 'Workspace' }).getByRole('button', { name: 'New project' }).click(); await page.waitForTimeout(300);
  await page.keyboard.type('Alex garden shed'); await page.getByRole('button', { name: /^Create/ }).first().click(); await page.waitForTimeout(1500);
  const header = (await main().locator('header').first().innerText()).split('\n')[0];
  await go('/app');
  const rows = await page.getByRole('list', { name: 'Projects' }).getByRole('link').evaluateAll(as => as.map(a => { const t = a.innerText.replace(/\s+/g, ' ').trim(); const txt = [...a.querySelectorAll('*')].find(e => e.childElementCount === 0 && /\w/.test(e.textContent)); return `${t} | nameX ${txt ? Math.round(txt.getBoundingClientRect().x) : '?'}`; }));
  return { header, rows, s: await shot('c85-4b-alex-sidebar') };
});
await persona(null);
await go('/app');
await tryit('personaReset', async () => page.evaluate(() => localStorage.getItem('cwm.prototype.persona')));
