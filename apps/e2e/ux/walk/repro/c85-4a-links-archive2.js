// Slice 85 step 4a batch: a shortcut to a switched-off page (C82-L4-001) and Settings › Archived projects'
// Restore (L3-022), on nested-projects. 1440 light daemon.
await persona(null);
await seed('nested-projects');
await go('/projects/project-renovation');
await tryit('rootMore', async () => main().getByRole('button').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label') ?? b.innerText.trim()).filter(n => /More|Undo|undo/.test(n))));
await tryit('shortcutOff', async () => {
  const before = await main().getByRole('region').evaluateAll(rs => rs.map(r => r.getAttribute('aria-label')));
  await main().getByRole('button', { name: /^More .*actions$/ }).first().click(); await page.getByRole('menuitem', { name: /Pages of Home renovation/ }).click(); await page.waitForTimeout(400);
  await page.getByRole('checkbox', { name: 'Show Reflections page' }).uncheck(); await page.waitForTimeout(900); await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  await go('/projects/project-kitchen');
  const regions = await main().getByRole('region').evaluateAll(rs => rs.map(r => r.getAttribute('aria-label')));
  const scs = await main().locator('[class*=shortcut]').evaluateAll(es => es.map(e => e.innerText.replace(/\s+/g, ' ').slice(0, 220)).filter(Boolean).slice(0, 3));
  return { before, regions, scs };
});
await tryit('shortcutHome', async () => {
  await go('/projects/project-renovation');
  const t = await text();
  return { notice: (t.match(/.{0,40}(switched off|turned off|is off).{0,160}/) ?? [null])[0], openSource: await main().getByRole('link', { name: /Open source/ }).count() + await main().getByRole('button', { name: /Open source/ }).count() };
});
await tryit('typedUrl', async () => { await go('/projects/project-renovation/pages/reflections'); return { url: page.url().replace('http://localhost:4200', ''), notice: (await page.locator('[role=status],[role=alert]').allInnerTexts()).filter(Boolean).join(' | ').replace(/\s+/g, ' ').slice(0, 300) }; });
await seed('nested-projects');
await go('/settings/archived-projects');
await tryit('l3022', async () => {
  const restore = page.getByRole('button', { name: 'Restore Legacy attic' });
  const state = { disabled: await restore.isDisabled(), preselected: await page.getByRole('combobox', { name: 'Restore as' }).inputValue() };
  await restore.click(); await page.waitForTimeout(1200);
  const toast = (await page.locator('[role=status],[role=alert]').allInnerTexts()).filter(Boolean).join(' | ').replace(/\s+/g, ' ');
  const actions = await page.locator('[role=status], [class*=toast]').locator('a,button').allInnerTexts();
  await page.screenshot({ path: `${out}/c85-4a-settings-restore.png` });
  return { state, toast, actions: [...new Set(actions)], after: (await text()).slice(0, 300) };
});
