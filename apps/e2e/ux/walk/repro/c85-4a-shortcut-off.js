// Slice 85 step 4a batch: the root canvas's Reflections shortcut once the Reflections page is switched off (C82-L4-001).
await seed('nested-projects');
await go('/projects/project-renovation');
await main().getByRole('button', { name: 'More project actions' }).click(); await page.getByRole('menuitem', { name: /Pages of Home renovation/ }).click(); await page.waitForTimeout(400);
await page.getByRole('checkbox', { name: 'Show Reflections page' }).click(); await page.waitForTimeout(1200); await page.keyboard.press('Escape');
await go('/projects/project-renovation');
const aria = (await main().ariaSnapshot()).split('\n'); const i = aria.findIndex(l => /switched off, so/.test(l));
F.around = aria.slice(Math.max(0, i - 12), i + 6);
