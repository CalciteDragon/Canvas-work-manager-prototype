// Slice 85 step 4a batch: Slice 82.3's routes: Archive's origin link (C82-L7-001), a shortcut to a switched-off
// page (C82-L4-001), page settings' names and Archive toggle (C82-L7-004, -L2-002, -L6-006, -L7-003), the
// shortcut picker's groups (C82-L6-007), Undo's refusal details (C82-CL-02), Legacy shelving (C82-CL-19),
// Archive and Settings naming each other (L7-009), Settings restore (L3-022), a finished row's edge (L1-011),
// the drawer's place and heading (L1-019), Timeline kind labels (W1-020), the Section/Shortcut choice (W4-016).
// 1440 light daemon.
const styleOf = (loc, props) => loc.evaluate((e, props) => { const s = getComputedStyle(e); return Object.fromEntries(props.map(p => [p, s[p]])); }, props);
await persona(null);
await seed('nested-projects');
await go('/projects/project-renovation/pages/archive');
await tryit('archiveOrigin', async () => {
  const item = page.locator('li, article').filter({ hasText: /^Markdown/ }).filter({ hasText: 'Section' }).last();
  const links = await page.locator('main a').evaluateAll(as => as.map(a => a.textContent.trim() + ' -> ' + a.getAttribute('href')).filter(s => /Origin|Home renovation ->|pages\/home|#/.test(s)).slice(0, 12));
  const origin = page.getByRole('link', { name: 'Home renovation' }).last();
  const href = await origin.getAttribute('href');
  await origin.click(); await page.waitForTimeout(1000);
  const t = await text();
  return { links, href, url: page.url().replace('http://localhost:4200', ''), notice: /not on this page any more/.test(t), top: t.slice(0, 200) };
});
await go('/projects/project-kitchen');
await tryit('pageSettings', async () => {
  await page.getByRole('button', { name: 'More workstream actions' }).click(); await page.getByRole('menuitem', { name: /Pages of Home renovation/ }).click(); await page.waitForTimeout(500);
  const pop = page.getByRole('dialog').first();
  return (await pop.ariaSnapshot()).slice(0, 1200);
});
await page.keyboard.press('Escape');
await tryit('shortcutPicker', async () => {
  await page.getByRole('button', { name: 'Add a section' }).click(); await page.waitForTimeout(300);
  await page.getByRole('dialog').getByRole('button', { name: 'Shortcut' }).click(); await page.waitForTimeout(400);
  const a = (await page.getByRole('dialog').first().ariaSnapshot()).split('\n').filter(l => /group|heading|Home/.test(l)).slice(0, 14);
  await page.keyboard.press('Escape'); return a;
});
// C82-L4-001: switch off Reflections; the root canvas's Reflections shortcut says so with no Open source
await go('/projects/project-renovation');
await tryit('shortcutOff', async () => {
  const before = (await page.getByRole('region').filter({ hasText: /Reflections/ }).first().innerText()).replace(/\s+/g, ' ').slice(0, 200);
  await page.getByRole('button', { name: /More project actions/ }).click(); await page.getByRole('menuitem', { name: /Pages of Home renovation/ }).click(); await page.waitForTimeout(400);
  await page.getByRole('dialog').first().getByRole('checkbox', { name: /Reflections/ }).uncheck(); await page.waitForTimeout(800); await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  await go('/projects/project-renovation');
  const sc = page.getByRole('region').filter({ hasText: /Reflections/ }).first();
  const after = (await sc.innerText()).replace(/\s+/g, ' ').slice(0, 300);
  const openSource = await sc.getByRole('link', { name: /Open source/ }).or(sc.getByRole('button', { name: /Open source/ })).count();
  return { before, after, openSource };
});
// C82-CL-02: Undo after restoring Legacy attic
await seed('nested-projects');
await go('/projects/project-renovation/pages/archive');
await tryit('cl02', async () => {
  const item = page.locator('li, article, section').filter({ hasText: 'Legacy attic' }).filter({ has: page.getByRole('button', { name: /^Restore/ }) }).last();
  await item.getByRole('button', { name: /^Restore/ }).last().click(); await page.waitForTimeout(1000);
  const toast = (await page.locator('[role=status],[role=alert]').allInnerTexts()).filter(Boolean).join(' | ').replace(/\s+/g, ' ');
  await go('/projects/project-legacy');
  const tree = (await page.getByRole('navigation', { name: 'Workspace' }).innerText()).replace(/\s+/g, ' ');
  const undo = page.getByRole('group', { name: 'Project history' }).getByRole('button').first();
  const undoName = await undo.getAttribute('aria-label');
  await undo.click(); await page.waitForTimeout(1200);
  const msg = (await page.locator('[role=status],[role=alert]').allInnerTexts()).filter(Boolean).join(' | ').replace(/\s+/g, ' ');
  const details = page.getByRole('button', { name: /View details|Details/ }).last();
  let detail = null; if (await details.count()) { await details.click(); await page.waitForTimeout(400); detail = (await page.locator('[role=dialog],[role=status],[role=alert],details').allInnerTexts()).filter(Boolean).join(' | ').replace(/\s+/g, ' ').slice(0, 500); }
  return { toast, tree, undoName, msg, detail };
});
// C82-CL-19: Legacy shelving under the archived Legacy attic
await seed('nested-projects');
await tryit('cl19', async () => { await go('/projects/project-renovation/pages/archive'); const a = (await text()).match(/Legacy attic.{0,200}/)?.[0]; await go('/projects/project-legacy-shelving'); return { archive: a, shelving: (await text()).slice(0, 200), url: page.url().replace('http://localhost:4200', '') }; });
// L7-009: Archive and Settings link each other
await go('/projects/project-renovation/pages/archive');
await tryit('archiveLinks', async () => page.locator('main a').evaluateAll(as => as.map(a => a.textContent.trim() + ' -> ' + a.getAttribute('href')).filter(s => /settings/.test(s))));
await go('/settings/archived-projects');
await tryit('settingsArchived', async () => ({ intro: (await text()).slice(0, 400), links: await page.locator('main a').evaluateAll(as => as.map(a => a.textContent.trim() + ' -> ' + a.getAttribute('href')).filter(s => /archive/.test(s))) }));
// L3-022: Settings › Archived projects restore
await seed('busy-week');
await go('/settings/archived-projects');
await tryit('l3022', async () => {
  const aria = (await main().ariaSnapshot()).slice(0, 900);
  const restore = page.getByRole('button', { name: /^Restore/ }).first();
  if (!(await restore.count())) return { aria };
  const state = { disabled: await restore.isDisabled(), name: await restore.innerText() };
  await restore.click(); await page.waitForTimeout(1200);
  const toast = (await page.locator('[role=status],[role=alert]').allInnerTexts()).filter(Boolean).join(' | ').replace(/\s+/g, ' ');
  const toastLinks = await page.locator('[role=status] a, [role=status] button, .toast a, .toast button').allInnerTexts();
  return { aria, state, toast, toastLinks };
});
// L1-011: a finished high-priority row's edge
await go('/projects/project-launch');
await tryit('l1011', async () => page.locator('article').evaluateAll(as => as.slice(0, 8).map(a => { const s = getComputedStyle(a); return a.innerText.replace(/\s+/g, ' ').slice(0, 50) + ' | edge ' + s.borderLeftColor + ' ' + s.borderLeftWidth + ' | bg ' + s.backgroundColor; })));
await tryit('l1011shot', async () => { await page.locator('article').first().locator('..').screenshot({ path: `${out}/c85-4a-launch-rows.png` }).catch(() => page.screenshot({ path: `${out}/c85-4a-launch-rows.png` })); return 'ok'; });
// L1-019: drawer place and heading
await seed('nested-projects');
await go('/projects/project-kitchen');
await tryit('l1019', async () => { await page.getByRole('button', { name: 'Choose appliance finishes, open details' }).click(); await page.waitForTimeout(500); const d = page.getByRole('dialog').first(); const box = await d.boundingBox(); const h = await d.locator('h1,h2,h3').first().evaluate(e => e.tagName); await page.screenshot({ path: `${out}/c85-4a-drawer-1440.png` }); return { box, h, modal: await d.getAttribute('aria-modal') }; });
await page.keyboard.press('Escape');
// W1-020: Timeline kind labels' contrast, dark and light
await tryit('w1020', async () => page.getByRole('region', { name: 'Timeline' }).locator('li').first().evaluate(li => [...li.querySelectorAll('*')].filter(e => /^(Workstream|Task|Milestone|Project)$/.test(e.textContent.trim())).map(e => { const s = getComputedStyle(e); return e.textContent.trim() + ' ' + s.color + ' on ' + s.backgroundColor + ' ' + s.fontSize + ' ' + s.textTransform; })));
