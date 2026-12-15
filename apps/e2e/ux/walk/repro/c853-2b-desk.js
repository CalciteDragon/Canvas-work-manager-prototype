// Slice 85.3 step 2b: live re-check at CX of the records routed to Slice 85.2, on the desktop walk daemon
// (c853-re-desk: 1440x900, mouse, light; the batch switches theme and width where a record needs it). Each key reads
// what the record's repro read at C85, with the hooks of apps/e2e/comb-fixes-85-2.spec.ts. Facts only.
// Run: node apps/e2e/ux/walk/repro/c853-run.mjs 5366 4366 apps/e2e/ux/walk/repro/c853-2b-desk.js <json-out>
const theme = async t => {
  await page.emulateMedia({ colorScheme: t }); await page.waitForTimeout(300);
  const toggle = page.getByRole('button', { name: `Switch to the ${t} theme` });
  if (await page.locator('html').getAttribute('data-theme') !== t && await toggle.count()) await toggle.first().click({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(200);
  return page.locator('html').getAttribute('data-theme');
};
const bx = b => b && { x: Math.round(b.x), y: Math.round(b.y), w: Math.round(b.width), h: Math.round(b.height) };
const KITCHEN = '/projects/project-kitchen';
const sidebar = () => page.locator('app-sidebar').first();
const fail500 = route => route.request().method() === 'GET'
  ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'internal_error', message: 'c853: read failed' }) })
  : route.fallback();
const look = sel => page.evaluate(sel => [...document.querySelectorAll(sel)].map(e => { const s = getComputedStyle(e); return { sel, text: e.innerText.replace(/\s+/g, ' ').trim().slice(0, 140), border: `${s.borderTopWidth} ${s.borderTopStyle} ${s.borderTopColor}`, bg: s.backgroundColor, color: s.color, fontWeight: s.fontWeight }; }), sel);
const treeGeometry = () => sidebar().evaluate(sb => {
  const textX = link => { const w = document.createTreeWalker(link, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.textContent ?? '').trim() && !n.parentElement?.closest('[aria-hidden="true"]') ? 1 : 2 }); const node = w.nextNode(); if (!node) return null; const r = document.createRange(); r.selectNodeContents(node); return Math.round(r.getBoundingClientRect().x); };
  const rows = [...sb.querySelectorAll('[data-nav-root], [data-nav-page], [data-nav-work]')].filter(l => l.getBoundingClientRect().width > 0);
  return Object.fromEntries(rows.map(l => { const row = l.closest('.tree-row') ?? l; const done = l.querySelector('[aria-label="Completed"]'); const d = row.querySelector('[data-nav-disclosure]'); const name = (l.querySelector('.name')?.firstChild?.textContent ?? l.textContent ?? '').trim(); const lr = l.getBoundingClientRect(); return [name, { x: textX(l), done: done ? Math.round(done.getBoundingClientRect().right) : null, disclosure: d ? Math.round(d.getBoundingClientRect().right) : null, h: Math.round(lr.height), text: l.innerText.replace(/\s+/g, ' ').trim(), current: l.getAttribute('aria-current') }]; }));
});
await persona(null);
await theme('light');

// R10: C85-L1-013, C85-L5-004, C85-L2-026 (and C82-W1-015's carrier): the Archive page's items.
await seed('nested-projects');
await go('/projects/project-renovation/pages/archive');
await tryit('archive1440', async () => {
  const items = page.locator('[data-archived-item]'); await items.first().waitFor();
  const n = await items.count();
  const headings = await page.locator('[data-archive-page]').getByRole('heading', { level: 2 }).allInnerTexts();
  const articles = await page.getByRole('article').count();
  const per = [];
  for (let i = 0; i < n; i += 1) {
    const it = items.nth(i);
    const name = (await it.locator('[data-archived-name]').innerText()).trim();
    const control = it.locator('[data-archived-restore], app-restore-status-choice').first();
    const [b, cb, fb] = [await it.boundingBox(), await control.boundingBox(), await it.locator('.archived-region__identity').boundingBox()];
    const restore = it.getByRole('button', { name: /^Restore/ }).first();
    const rb = await restore.boundingBox();
    const rcls = await restore.getAttribute('class');
    const nameFont = await it.locator('[data-archived-name]').evaluate(e => getComputedStyle(e).fontSize);
    const divider = await it.evaluate(e => { const s = getComputedStyle(e); return `${s.borderTopWidth} ${s.borderTopStyle} / ${s.borderBottomWidth} ${s.borderBottomStyle}`; });
    per.push({ name, controlTopInItem: Math.round(cb.y - b.y), controlAboveFacts: cb.y < fb.y, restoreH: Math.round(rb.height), restoreClass: rcls, nameFont, divider });
  }
  const intro = await page.locator('.archive-page__description, [data-archive-page] p').first().evaluate(e => ({ text: e.innerText.slice(0, 60), font: getComputedStyle(e).fontSize })).catch(() => null);
  const card = await page.locator('.archived-region').first().evaluate(e => getComputedStyle(e).padding).catch(() => null);
  const sectionCard = null;
  return { items: n, headings, articles, per, intro, cardPadding: card, s: await shot('c853-2b-archive-1440') };
});
await go('/projects/project-legacy');
await tryit('archiveBanner', async () => {
  const r = page.getByRole('button', { name: /^Restore/ }).first(); await r.waitFor();
  return { cls: await r.getAttribute('class'), h: Math.round((await r.boundingBox()).height), text: (await r.innerText()).trim(), s: await shot('c853-2b-legacy-banner-1440') };
});

// R11: C85-L1-014, C85-L7-001, C85-L1-015: a tree five levels deep under Cabinets; text columns and trailing marks.
await seed('nested-projects');
await tryit('tree1440', async () => {
  const me = await (await fetch(HOST + '/api/me', { headers: { 'x-prototype-user': 'user-demo' } })).json();
  let parent = 'project-cabinets';
  for (const level of [1, 2, 3, 4, 5]) { const r = await post('/api/projects', { workspaceId: me.workspace.id, kind: 'subproject', parentProjectId: parent, name: `Level ${level}` }); const j = await r.json(); parent = j.project?.id ?? j.id; }
  await go(`/projects/${parent}`);
  await sidebar().getByRole('link', { name: 'Level 5', exact: true }).waitFor();
  const g = await treeGeometry();
  const chain = ['Kitchen', 'Cabinets', 'Level 1', 'Level 2', 'Level 3', 'Level 4', 'Level 5'];
  const steps = chain.slice(1).map((n, i) => `${n} ${g[n]?.x - g[chain[i]]?.x}`);
  const guides = await sidebar().locator('.tree-children').evaluateAll(ls => ls.map(l => getComputedStyle(l).borderInlineStartWidth + ' ' + getComputedStyle(l).borderInlineStartStyle)).catch(() => []);
  return { steps, l5current: g['Level 5']?.current, todosX: g['Todos']?.x, kitchenX: g['Kitchen']?.x, gardenDone: g['Garden']?.done, kitchenDisclosure: g['Kitchen']?.disclosure, guides: [...new Set(guides)], s: await shot('c853-2b-tree-depth-1440') };
});
await go('/projects/project-renovation');
await tryit('tree1015', async () => {
  const g = await treeGeometry();
  const legacy = Object.entries(g).find(([n]) => /Legacy attic/.test(n));
  const legacyIcon = await sidebar().locator('[data-nav-work-id="project-legacy"] app-icon').first().getAttribute('name').catch(() => null);
  const current = await sidebar().locator('[aria-current="page"]').first().evaluate(e => Math.round(e.getBoundingClientRect().width)).catch(() => null);
  return { rows: Object.fromEntries(Object.entries(g).map(([k, v]) => [k, `x ${v.x} h ${v.h} done ${v.done} disc ${v.disclosure}`])), legacy, legacyIcon, currentWidth: current, s: await shot('c853-2b-tree-renovation-1440') };
});

// R12 and R16: C85-L7-002, C85-L3-004 (C82-W1-017); C85-L2-008, C85-W1-005, C85-L3-003, C85-L6-032, C85-L7-006 (C82-W1-009).
await seed('nested-projects');
await go(KITCHEN);
await tryit('actionRow', async () => {
  const row = await sidebar().locator('[data-nav-actions] button').evaluateAll(bs => bs.map(b => ({ visible: b.innerText.trim(), name: b.getAttribute('aria-label'), icon: b.querySelector('app-icon')?.getAttribute('name') })));
  const pencilMenu = await sidebar().locator('[data-edit-project], [role="menu"]').count();
  const renameIcons = await page.locator('app-icon[name="rename"]').evaluateAll(is => [...new Set(is.map(i => (i.closest('button,a')?.getAttribute('aria-label') ?? '').replace(/ .*/, '')))]);
  const sidebarIcons = await sidebar().locator('app-icon').evaluateAll(is => [...new Set(is.map(i => i.getAttribute('name')))]);
  const lastPageRow = await sidebar().locator('[data-nav-page]').last().locator('xpath=ancestor::ul[1]/li[last()]').innerText();
  await page.getByRole('button', { name: /^More (project|workstream) actions$/ }).click();
  const more = await page.getByRole('menuitem').allInnerTexts();
  await page.keyboard.press('Escape');
  const s = await shot('c853-2b-action-row-1440');
  await sidebar().locator('[data-nav-up]').click(); await page.waitForTimeout(400);
  const after = { url: page.url().replace(/^https?:\/\/[^/]+/, ''), home: await sidebar().getByRole('link', { name: 'Home', exact: true }).isVisible(), settings: await sidebar().getByRole('link', { name: 'Settings', exact: true }).isVisible(), first: (await sidebar().locator('a,button').first().innerText()).trim() };
  return { row, pencilMenu, renameIcons, sidebarIcons, lastPageRow: lastPageRow.trim(), more, afterWorkspace: after, s, s2: await shot('c853-2b-workspace-level-1440') };
});
await go(KITCHEN);
await tryit('addWorkstream', async () => {
  let clicks = 0;
  await sidebar().getByRole('button', { name: 'Add workstream', exact: true }).click(); clicks += 1;
  const d = page.getByRole('dialog', { name: 'Add workstream' });
  const parent = await d.locator('[data-create-work-parent]').inputValue();
  await d.locator('[data-create-work-name]').fill('Pantry');
  await d.locator('[data-create-work-submit]').click(); clicks += 1; await page.waitForTimeout(800);
  const heading = (await page.locator('[data-project-name]').innerText()).trim();
  await go(KITCHEN);
  await sidebar().getByRole('button', { name: 'Choose pages…', exact: true }).click();
  const panel = page.locator('[data-project-page-manager]'); await panel.waitFor();
  const title = await page.getByRole('dialog', { name: 'Pages' }).count();
  const s = await shot('c853-2b-choose-pages-1440');
  await page.keyboard.press('Escape');
  return { clicks, parent, heading, pagesDialog: title, focusAfterEscape: await active(), s };
});

// R13: C85-L7-003, C85-L6-021 (L6-018).
await seed('nested-projects');
await go('/projects/project-renovation');
await tryit('reflections', async () => {
  const section = page.locator('app-reflections-section').first();
  const empty = (await section.locator('[data-reflections-empty]').innerText()).trim();
  const link = await section.locator('[data-reflections-empty] a').getAttribute('href').catch(() => null);
  await section.locator('[data-reflection-body]').fill('Written on the first page.');
  await section.getByRole('button', { name: 'Add reflection', exact: true }).click();
  await page.waitForTimeout(600);
  const inSection = await section.locator('[data-reflection-entry]').count();
  await page.locator('app-sidebar [data-nav-page="reflections"]').click(); await page.waitForTimeout(800);
  const r = page.locator('[data-reflections-page]');
  const owner = t => r.locator('[data-reflections-entry]', { hasText: t }).locator('[data-reflections-owner-link]');
  const out = {
    empty, link, inSection,
    count: (await r.locator('[data-reflections-count]').innerText()).trim(),
    eyebrow: (await r.locator('.reflections-page__eyebrow').innerText()).trim(),
    intro: (await r.locator('p').first().innerText()).trim(),
    composerHeading: await r.getByRole('heading', { level: 2 }).allInnerTexts(),
    newOrigin: `${(await owner('Written on the first page.').innerText()).trim()} -> ${await owner('Written on the first page.').getAttribute('href')}`,
    oldOrigin: `${(await owner('A clear decision').innerText()).trim()} -> ${await owner('A clear decision').getAttribute('href')}`,
    containerLabel: await r.getByText(/Writing into/).count(),
  };
  return { ...out, s: await shot('c853-2b-reflections-page-1440') };
});

// R14: C85-L2-001, C85-L6-004; note-2026-12-10-002 (a workstream with no tasks shows no figure).
await seed('busy-week');
await go('/app');
await tryit('activeProjects', async () => {
  const rows = await page.locator('[data-widget-project]').evaluateAll(rs => rs.map(r => r.innerText.replace(/\s+/g, ' ').trim()));
  const s = await shot('c853-2b-active-projects-1440');
  await page.locator('[data-widget-project]', { hasText: 'Website launch' }).filter({ hasNot: page.locator('.object-row__context') }).getByRole('link', { name: /Website launch/ }).click();
  await page.waitForTimeout(800);
  const header = (await page.locator('[data-project-progress]').first().innerText()).replace(/\s+/g, ' ').trim();
  const section = (await page.locator('app-progress-section').first().innerText()).replace(/\s+/g, ' ').trim();
  return { rows, header, section, s };
});
// R15 (busy-week side): C85-L1-011, C85-L6-023 (L6-026): Website launch's Progress at rest; the drawer's Estimate help.
await tryit('launchProgress', async () => {
  const p = page.locator('app-progress-section').first();
  const measure = (await p.locator('[data-progress-measure]').innerText()).trim();
  const fields = await p.getByRole('spinbutton').count(); const pressed = await p.locator('[aria-pressed]').count();
  await page.getByRole('button', { name: /, open details$/ }).first().click();
  const drawer = page.locator('[data-task-drawer]'); await drawer.waitFor();
  const help = await drawer.locator('text=/estimate/i').allInnerTexts();
  await page.keyboard.press('Escape');
  return { measure, fields, pressed, help, s: await shot('c853-2b-launch-progress-1440') };
});

// R15 (Kitchen): C85-L3-013, C85-L4-008: one figure at rest; Change; Percentage prefilled.
await seed('nested-projects');
await go(KITCHEN);
await tryit('kitchenProgress', async () => {
  const p = page.locator('app-progress-section').first();
  const rest = { figure: (await p.locator('.progress-section__summary strong').innerText()).trim(), measure: (await p.locator('[data-progress-measure]').innerText()).trim(), fields: await p.getByRole('spinbutton').count(), textboxes: await p.getByRole('textbox').count(), pressed: await p.locator('[aria-pressed]').count() };
  const s = await shot('c853-2b-kitchen-progress-rest-1440');
  await p.getByRole('button', { name: 'Change', exact: true }).click();
  const g = p.getByRole('group', { name: 'Progress formula' });
  const choices = await g.getByRole('button').evaluateAll(bs => bs.map(b => `${b.innerText.trim()}${b.getAttribute('aria-pressed') === 'true' ? ' (pressed)' : ''}`));
  const pressedLook = await g.getByRole('button').evaluateAll(bs => bs.map(b => getComputedStyle(b).backgroundColor));
  await g.getByRole('button', { name: 'Percentage', exact: true }).click(); await page.waitForTimeout(300);
  const field = await p.locator('input').first().inputValue().catch(() => null);
  const s2 = await shot('c853-2b-kitchen-progress-percentage-1440');
  await page.keyboard.press('Escape');
  return { rest, choices, pressedLook, percentageField: field, s, s2 };
});

// R19: C85-L3-011, C85-L6-006, C85-L1-025: the drawer's Status and Description; order of fields.
await go(KITCHEN);
await tryit('drawer', async () => {
  await page.getByRole('button', { name: 'Choose appliance finishes, open details', exact: true }).click();
  const d = page.locator('[data-task-drawer]'); await d.waitFor();
  const labels = await d.locator('label, dt, legend').evaluateAll(ls => ls.map(l => l.innerText.replace(/\s+/g, ' ').trim()).filter(Boolean));
  const status = d.getByRole('combobox', { name: 'Status', exact: true });
  const value = await status.inputValue();
  const desc = await d.getByRole('textbox', { name: 'Description', exact: true }).getAttribute('placeholder');
  const noDesc = await d.getByText('No description yet.').count();
  await status.selectOption('in_progress'); await page.waitForTimeout(800);
  const row = (await page.locator('[data-task-row]', { hasText: 'Choose appliance finishes' }).locator('.object-row__meta').innerText()).replace(/\s+/g, ' ');
  const saved = (await d.locator('[data-field-status="status"]').innerText().catch(() => '')).trim();
  const s = await shot('c853-2b-drawer-status-1440');
  await d.getByRole('textbox', { name: 'Description', exact: true }).fill('Matte black or brushed steel.');
  await d.getByRole('combobox', { name: 'Status', exact: true }).focus(); await page.waitForTimeout(800);
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.getByRole('button', { name: 'Choose appliance finishes, open details', exact: true }).click(); await page.waitForTimeout(500);
  const descAfter = await page.locator('[data-task-drawer]').getByRole('textbox', { name: 'Description', exact: true }).inputValue();
  await page.keyboard.press('Escape');
  return { labels, value, descPlaceholder: desc, noDescriptionLine: noDesc, rowAfterInProgress: row, saved, descAfter, s };
});
await seed('overdue-chaos');
await go('/projects/project-client-migration');
await tryit('drawerOverdue', async () => {
  await page.getByRole('button', { name: 'Export legacy records, open details', exact: true }).click();
  const d = page.locator('[data-task-drawer]'); await d.waitFor();
  const order = await d.evaluate(e => [...e.querySelectorAll('label, [data-task-overdue], .overdue, dt')].map(x => `${x.innerText.replace(/\s+/g, ' ').trim()}@${Math.round(x.getBoundingClientRect().y)}`).filter(t => !t.startsWith('@')));
  // C85-W1-009 (overdue-chaos 1440 light): the Due date field against the row.
  const due = await d.getByRole('textbox', { name: 'Due date', exact: true }).inputValue();
  const rowDue = (await page.locator('[data-task-row]', { hasText: 'Export legacy records' }).first().innerText()).match(/Due[^\n·]*|\d{1,2} \w{3} \d{4}/)?.[0];
  const s = await shot('c853-2b-drawer-overdue-1440');
  await page.keyboard.press('Escape');
  return { order, due, rowDue, s };
});

// R22: C85-L6-005, C85-L1-023, C85-L2-005 (C82-W1-018): the drawer's Due date and Project details' date; a typed date.
await seed('nested-projects');
await go(KITCHEN);
await tryit('dates', async () => {
  const row = page.locator('[data-task-row]', { hasText: 'Choose appliance finishes' });
  const rowText = (await row.innerText()).match(/Due [^\n·]*/)?.[0];
  await page.getByRole('button', { name: 'Choose appliance finishes, open details', exact: true }).click();
  const due = page.getByRole('textbox', { name: 'Due date', exact: true });
  const v = await due.inputValue(); const type = await due.getAttribute('type');
  const picker = await page.getByRole('button', { name: 'Choose due date', exact: true }).count();
  const s = await shot('c853-2b-drawer-date-1440');
  await due.fill('25/9/2026'); await due.press('Enter'); await page.waitForTimeout(600);
  const after = { field: await due.inputValue(), row: (await row.innerText()).match(/Due [^\n·]*/)?.[0] };
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await page.getByRole('button', { name: /^More (project|workstream) actions$/ }).click();
  await page.locator('[data-project-edit-details]').click();
  const target = page.locator('[data-project-target-date-input]'); await target.waitFor();
  const details = { value: await target.inputValue(), type: await target.getAttribute('type'), header: (await page.locator('header.project-header').innerText()).match(/Due [^\n·]*/)?.[0] };
  const s2 = await shot('c853-2b-project-details-date-1440');
  await page.keyboard.press('Escape');
  const panelDate = await page.locator('[data-panel-date]').getAttribute('type').catch(() => 'not on page');
  return { rowText, field: v, type, picker, after, details, devPanelSimulatedDay: panelDate, s, s2 };
});

// R20: C85-L4-001, C85-L4-002, C85-L2-025: a failed Kitchen by reload and from the tree; other read failures.
await seed('nested-projects');
await tryit('failedReload', async () => {
  await page.route('**/api/projects/project-kitchen', fail500);
  await go(KITCHEN);
  const out = {
    h1: (await page.locator('main h1').innerText()).trim(),
    within: (await page.locator('[data-project-failure-within]').innerText().catch(() => '')).trim(),
    sentence: (await page.locator('[data-project-error] [data-failure-sentence]').innerText().catch(() => '')).trim(),
    root: (await sidebar().locator('[data-nav-root]').innerText().catch(() => 'none')).trim(),
    kitchenCurrent: await sidebar().locator('[data-nav-work-id="project-kitchen"] > .tree-row a').getAttribute('aria-current').catch(() => null),
    actionRow: await sidebar().locator('[data-nav-actions] button').allInnerTexts(),
    tryAgain: await page.locator('[data-project-error]').getByRole('button', { name: /Try again/ }).count(),
    look: await look('[data-project-error], .project-workspace__failure'),
  };
  await page.unrouteAll();
  return { ...out, s: await shot('c853-2b-kitchen-failed-reload-1440') };
});
await go('/projects/project-renovation');
await tryit('failedTree', async () => {
  const link = sidebar().locator('[data-nav-work-id="project-kitchen"] > .tree-row a'); await link.waitFor();
  await page.route('**/api/projects/project-kitchen', fail500);
  await link.click(); await page.waitForTimeout(1200);
  const out = { h1: (await page.locator('main h1').innerText()).trim(), within: (await page.locator('[data-project-failure-within]').innerText().catch(() => '')).trim(), pages: await sidebar().locator('[data-nav-page]').count(), kitchenCurrent: await sidebar().locator('[data-nav-work-id="project-kitchen"] > .tree-row a').getAttribute('aria-current').catch(() => null), actionRow: await sidebar().locator('[data-nav-actions] button').allInnerTexts() };
  await page.unrouteAll();
  return { ...out, s: await shot('c853-2b-kitchen-failed-tree-1440') };
});
const readFailure = async (path, pattern) => {
  await page.route(pattern, fail500);
  await go(path); await page.waitForTimeout(500);
  const sentences = await page.locator('[data-failure-sentence]').allInnerTexts();
  const headings = await page.locator('main h1').allInnerTexts();
  await page.unrouteAll();
  return { path, headings, sentences: sentences.map(t => t.trim()) };
};
await tryit('readFailures', async () => {
  const out = [];
  out.push(await readFailure('/app', '**/api/dashboard**'));
  out.push(await readFailure('/settings/agents', '**/api/agent-connections'));
  out.push(await readFailure('/settings/archived-projects', '**/api/archived-projects'));
  out.push(await readFailure('/projects/project-renovation/pages/todos', '**/api/projects/project-renovation/todos'));
  out.push(await readFailure('/projects/project-renovation/pages/archive', '**/api/projects/project-renovation/archive'));
  out.push(await readFailure(KITCHEN, '**/api/projects/project-kitchen'));
  return out;
});
// L2-025: the look of a section failure (a task list read) beside the page failure read above.
await tryit('sectionFailureLook', async () => {
  await page.route(u => u.pathname === '/api/tasks', fail500);
  await go(KITCHEN); await page.waitForTimeout(800);
  const l = await look('app-task-list-section [data-failure-sentence], app-task-list-section .state-message, app-task-list-section [role="alert"]');
  const s = await shot('c853-2b-section-failure-1440');
  await page.unrouteAll();
  return { look: l, s };
});

// R21: C85-L4-003; note-2026-12-10-003 (Create after a refusal).
await seed('nested-projects');
await go(KITCHEN);
const refuse = async answer => {
  await page.route('**/api/projects/*/sections', r => r.request().method() === 'POST' ? r.fulfill({ status: answer.status, contentType: 'application/json', body: JSON.stringify({ error: answer.error, message: answer.message }) }) : r.fallback());
  await page.getByRole('button', { name: 'Add a section', exact: true }).first().click();
  const d = page.locator('[data-section-create-dialog]');
  await d.getByRole('button', { name: 'Create', exact: true }).click(); await page.waitForTimeout(600);
  return d;
};
await tryit('refused', async () => {
  const d = await refuse({ status: 409, error: 'rule_violation', message: 'Audit refusal: this page is not accepting new sections.' });
  const alert = (await d.getByRole('alert').innerText()).trim();
  const details = (await d.locator('details').innerText().catch(() => '')).replace(/\s+/g, ' ').trim();
  const create = d.getByRole('button', { name: 'Create', exact: true });
  const createState = { disabled: await create.isDisabled(), ariaDisabled: await create.getAttribute('aria-disabled') };
  const look1 = await look('[data-section-create-dialog] [role="alert"]');
  const s = await shot('c853-2b-refused-1440');
  await create.click().catch(() => {}); await page.waitForTimeout(500);
  const again = (await d.getByRole('alert').innerText()).trim();
  await page.locator('[data-create-section-cancel]').click(); await page.unrouteAll();
  const d2 = await refuse({ status: 409, error: 'conflict', message: 'Reload and retry.' });
  const conflict = (await d2.getByRole('alert').innerText()).trim();
  await page.locator('[data-create-section-cancel]').click(); await page.unrouteAll();
  return { alert, details, createState, againAfterSecondPress: again, look: look1, conflict, s };
});

// C1: C85-W1-006, C85-L1-022, C85-L3-014, C85-L4-004, C85-L6-015.
await go(KITCHEN);
await tryit('sectionDialog', async () => {
  await page.getByRole('button', { name: 'Add a section', exact: true }).first().click();
  const d = page.locator('[data-section-create-dialog]');
  const g = d.getByRole('group', { name: 'What to add' });
  const help = d.locator('[data-create-shortcut-help]');
  const fill = n => g.getByRole('button', { name: n, exact: true }).evaluate(e => `${getComputedStyle(e).backgroundColor} ${e.getAttribute('aria-pressed')}`);
  const section = { help: (await help.innerText()).trim(), Section: await fill('Section'), Shortcut: await fill('Shortcut'), cls: await g.getAttribute('class') };
  const s = await shot('c853-2b-section-dialog-1440');
  await g.getByRole('button', { name: 'Shortcut', exact: true }).click(); await page.waitForTimeout(300);
  const shortcut = { help: (await help.innerText()).trim(), Section: await fill('Section'), Shortcut: await fill('Shortcut') };
  await page.keyboard.press('Escape');
  return { section, shortcut, s };
});

// C5: C85-W1-011, C85-W4-003 (C82-W2-018): Undo of a removal.
await seed('nested-projects');
await go(KITCHEN);
await tryit('undoRemoval', async () => {
  const frame = page.locator('[data-section-frame]', { hasText: 'Progress' }).first();
  await frame.hover(); await frame.getByRole('button', { name: /^Remove section / }).click();
  const toast = page.locator('[data-toast][data-toast-open]');
  const removed = (await toast.locator('.toast__message').innerText()).trim();
  await toast.getByRole('button', { name: 'Undo', exact: true }).click(); await page.waitForTimeout(600);
  const undone = (await toast.locator('.toast__message').innerText()).trim();
  const s = await shot('c853-2b-undo-removal-1440');
  const back = await page.locator('[data-section-frame]', { hasText: 'Progress' }).count();
  return { removed, undone, sectionBack: back, s };
});

// C2: C85-W1-016, C85-W3-004 (dark, keyboard), C85-W4-002: the arrived row's pill.
await seed('overdue-chaos');
await go('/app');
await tryit('arrived1440', async () => {
  await page.locator('app-dashboard-widget-frame', { has: page.locator('[data-widget-title]:text-is("Today")') }).getByRole('link', { name: 'Review rejected rows', exact: true }).first().click();
  await page.waitForTimeout(1000);
  const a = page.locator('[data-task-arrived]');
  const pill = (await a.locator('[data-task-linked]').innerText()).trim();
  const desc = await a.locator('[data-task-title]').evaluate(e => { const ids = (e.getAttribute('aria-describedby') ?? '').split(' '); return ids.map(i => document.getElementById(i)?.textContent?.trim()).join(' | '); });
  return { pill, titleDescription: desc, s: await shot('c853-2b-arrived-1440') };
});
await go('/app');
await tryit('arrivedDarkKeyboard', async () => {
  const t = await theme('dark');
  const link = page.locator('app-dashboard-widget-frame', { has: page.locator('[data-widget-title]:text-is("Today")') }).getByRole('link', { name: 'Review rejected rows', exact: true }).first();
  await link.focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(1000);
  const pill = (await page.locator('[data-task-arrived] [data-task-linked]').innerText()).trim();
  // C85-W3-003: Enter on the focused row's title opens the drawer; the Due date against the row.
  await page.locator('[data-task-arrived]').getByRole('button', { name: /, open details$/ }).first().focus();
  await page.keyboard.press('Enter'); await page.waitForTimeout(600);
  const due = await page.getByRole('textbox', { name: 'Due date', exact: true }).inputValue().catch(() => null);
  const rowDue = (await page.locator('[data-task-row]', { hasText: 'Review rejected rows' }).first().innerText()).match(/Due [^\n·]*|\d{1,2} \w{3} \d{4}/)?.[0];
  const s = await shot('c853-2b-arrived-dark-drawer-1440');
  await page.keyboard.press('Escape');
  await theme('light');
  return { theme: t, pill, due, rowDue, s };
});
await seed('nested-projects');
await tryit('arrivedAlex', async () => {
  await persona('user-alex');
  await go('/app');
  const links = page.locator('app-dashboard-widget-frame', { has: page.locator('[data-widget-title]:text-is("Today")') }).getByRole('link');
  const n = await links.count();
  if (!n) { await persona(null); return { todayLinks: 0 }; }
  const name = (await links.first().innerText()).trim();
  await links.first().click(); await page.waitForTimeout(1000);
  const pill = (await page.locator('[data-task-arrived] [data-task-linked]').innerText().catch(() => '')).trim();
  await persona(null);
  return { todayLinks: n, name, pill };
});

// C3: C85-W1-015, C85-W3-008, C85-W4-006, C85-L6-035 (dark and light 1440), C85-L4-012, C85-W4-011, C85-L3-019, C85-L6-034 (L6-027).
await seed('agent-heavy');
await go('/settings/agents');
await tryit('agentsCards', async () => {
  const retired = page.locator('[data-agent-connection]').filter({ hasText: 'Retired assistant' }).first();
  const retiredText = (await retired.innerText()).replace(/\s+/g, ' ').trim();
  const labels = await page.locator('[data-agent-connection]').first().getByRole('checkbox').evaluateAll(cs => cs.map(c => c.closest('label')?.innerText.trim() ?? c.getAttribute('aria-label')));
  const note = (await page.locator('.permission-groups__note').first().innerText()).trim();
  const card = await page.locator('[data-agent-connection]').first().boundingBox();
  const action = await page.locator('[data-agent-connect]').boundingBox();
  const cursor = page.locator('[data-agent-connection]').filter({ hasText: 'Cursor' }).first();
  const modify = cursor.getByRole('checkbox', { name: 'Modify tasks', exact: true });
  if (!(await modify.isChecked())) { await modify.click(); await page.waitForTimeout(600); }
  await cursor.getByRole('checkbox', { name: 'Read tasks', exact: true }).click(); await page.waitForTimeout(800);
  const without = (await cursor.locator('[data-agent-tasks-without-read]').innerText().catch(() => '')).trim();
  const saved = (await cursor.innerText()).match(/Saved[^\n]*/)?.[0];
  return { retiredText, revokedCount: (retiredText.match(/Revoked/g) ?? []).length, labels, note, connectEndVsCardEnd: Math.round(action.x + action.width - (card.x + card.width)), without, saved, s: await shot('c853-2b-agents-cards-1440') };
});
const connect = async (name, check) => {
  await page.locator('[data-agent-connect]').click();
  const d = page.getByRole('dialog'); await d.waitFor();
  await d.getByRole('textbox').first().fill(name);
  if (check) await d.getByRole('checkbox', { name: check, exact: true }).check().catch(() => {});
  await d.getByRole('button', { name: /^Connect/ }).last().click(); await page.waitForTimeout(800);
  return d;
};
await tryit('setupDark', async () => {
  await theme('dark');
  await go('/settings/agents');
  const d = await connect('Close-out check');
  const note = (await d.locator('.agent-connect__note').innerText()).trim();
  const blocks = await d.locator('pre, code').evaluateAll(es => es.map(e => ({ y: Math.round(e.getBoundingClientRect().y), clipped: e.scrollWidth > e.clientWidth + 1 })));
  const http = await d.getByText(/HTTP clients/).first().boundingBox(); const stdio = await d.getByText(/Stdio clients/).first().boundingBox();
  const s = await shot('c853-2b-setup-dark-1440');
  await d.locator('[data-agent-setup-done]').click().catch(() => page.keyboard.press('Escape'));
  await theme('light');
  return { note, httpAboveStdio: http && stdio ? http.y < stdio.y : null, blocks, s };
});
await tryit('sam', async () => {
  await persona('user-sam'); await go('/settings/agents');
  const d = await connect('Sam test', 'Modify tasks');
  await d.locator('[data-agent-setup-done]').click().catch(() => page.keyboard.press('Escape')); await page.waitForTimeout(500);
  const card = page.locator('[data-agent-connection]').filter({ hasText: 'Sam test' }).first();
  await card.getByRole('checkbox', { name: 'Read tasks', exact: true }).uncheck(); await page.waitForTimeout(800);
  const without = (await card.locator('[data-agent-tasks-without-read]').innerText().catch(() => '')).trim();
  const s = await shot('c853-2b-sam-modify-without-read-1440');
  await persona(null);
  return { without, s };
});

// RCL (1440): C85-L1-012, C85-L2-019 (L1-005), C85-CL-01's desktop side: Todos, Archive, Reflections, not-found.
await seed('nested-projects');
await tryit('column1440', async () => {
  const out = {};
  for (const [kind, root] of [['todos', '[data-todos-page]'], ['archive', '[data-archive-page]'], ['reflections', '[data-reflections-page]']]) {
    await go(`/projects/project-renovation/pages/${kind}`);
    const h = await page.locator('header.project-header').boundingBox(); const b = await page.locator(`${root} > :first-child`).boundingBox(); const r = await page.locator(root).boundingBox();
    out[kind] = { headerX: Math.round(h.x), blockX: Math.round(b.x), width: Math.round(r.width) };
  }
  await go('/projects/project-renovation/pages/nope');
  const nf = await page.evaluate(() => { const m = document.querySelector('main'); const h = m.querySelector('h1'); const c = h?.closest('section,article,div'); return { h1: h?.innerText, h1X: h && Math.round(h.getBoundingClientRect().x), mainX: Math.round(m.getBoundingClientRect().x), pad: c && getComputedStyle(c).paddingLeft }; });
  out.notFound = nf;
  out.s = await shot('c853-2b-not-found-1440');
  return out;
});

// note-2026-12-09-003: the digest's overdue sentence (overdue-chaos, 1440).
await seed('overdue-chaos');
await go('/app');
await tryit('digest', async () => ({ lines: await page.locator('[data-widget-digest-line]').allInnerTexts(), overdue: await page.locator('.digest-overdue').allInnerTexts(), s: await shot('c853-2b-digest-1440') }));
