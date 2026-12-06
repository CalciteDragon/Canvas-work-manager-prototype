// Slice 85 step 4b batch (1440 light daemon c85-repro4b): two unnamed Task Lists and the new frame under the top
// bar (C85-W3-002, -W3-007, by keyboard as W3 did), and Restore as for a workstream archived while Planning
// (C85-W4-010). After it, run briefs/t12-setup.js on busy-week /projects/project-launch, then c85-4b-t12.js.
await persona(null);
await seed('nested-projects');
await go('/projects/project-kitchen');
await tryit('twoTaskLists', async () => {
  await main().getByRole('button', { name: /^Add section before Markdown/ }).first().focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(500);
  const d = page.getByRole('dialog').first();
  await d.getByRole('combobox', { name: 'Section type' }).selectOption('Task List');
  await d.getByRole('button', { name: 'Create' }).click(); await page.waitForTimeout(1500);
  const top = await page.evaluate(() => { const bar = [...document.querySelectorAll('header')].find(h => !h.closest('main')); const h = document.activeElement; const frame = h?.closest('[data-section-frame]'); return { barBottom: Math.round(bar.getBoundingClientRect().bottom), active: `${h?.tagName} ${h?.innerText?.slice(0, 30)}`, frameTop: frame && Math.round(frame.getBoundingClientRect().top), headingTop: Math.round(h.getBoundingClientRect().top), scrollY }; });
  const s = await shot('c85-4b-new-frame-top');
  return { collapse: await main().getByRole('button', { name: 'Collapse Task List' }).count(), addBefore: await main().getByRole('button', { name: 'Add section before Task List' }).count(), headings: await main().getByRole('heading', { name: 'Task List', exact: true }).count(), top, s };
});
await go('/projects/project-kitchen');
await tryit('restoreAsPlanning', async () => {
  await page.getByRole('button', { name: 'Pages and workstreams' }).click(); await page.getByRole('menuitem', { name: 'Add workstream' }).click(); await page.waitForTimeout(500);
  const d = page.getByRole('dialog').first();
  await d.getByRole('textbox').first().fill('Novels'); await d.getByRole('button', { name: 'Create' }).click(); await page.waitForTimeout(1200);
  const status = (await main().locator('header').first().innerText()).match(/STATUS\s+(\w+)/i)?.[1];
  await page.getByRole('button', { name: /More (workstream|project) actions/ }).click(); await page.waitForTimeout(300);
  await page.getByRole('menuitem', { name: /Archive workstream/ }).click(); await page.waitForTimeout(500);
  await page.getByRole('dialog').getByRole('button', { name: /^Archive/ }).click(); await page.waitForTimeout(1000);
  await go('/projects/project-renovation/pages/archive');
  const item = main().locator('li, article, [class*=item]').filter({ hasText: 'Novels' }).last();
  const val = await item.getByRole('combobox').first().evaluate(s => s.options[s.selectedIndex]?.text);
  await item.getByRole('button', { name: /^Restore/ }).first().click(); await page.waitForTimeout(1200);
  const toasts = await page.evaluate(() => [...document.querySelectorAll('[class*=toast]')].filter(e => !/announcement/.test(e.className) && e.querySelector('p')).map(e => e.innerText.replace(/\s+/g, ' ').trim()));
  return { statusBeforeArchive: status, restoreAsPreset: val, toasts, s: await shot('c85-4b-restore-as-planning') };
});
await seed('busy-week');
await go('/projects/project-launch');
