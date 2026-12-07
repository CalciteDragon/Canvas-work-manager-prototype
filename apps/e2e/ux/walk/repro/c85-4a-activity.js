// Slice 85 step 4a batch: activity lines after adding and removing a section, Remove task's words, Todos'
// cancelled row. nested-projects, 1440 light daemon.
await seed('nested-projects');
await go('/projects/project-renovation/pages/todos');
await tryit('todosCancelled', async () => { const t = await text(); return (t.match(/.{0,80}cancelled.{0,80}/i) ?? [''])[0]; });
await tryit('todosCancelledAria', async () => (await main().ariaSnapshot()).split('\n').filter(l => /ancel/.test(l)).slice(0, 6));
await go('/projects/project-kitchen');
await page.getByRole('button', { name: 'Add a section' }).click(); await page.waitForTimeout(300);
const dlg = page.getByRole('dialog', { name: 'Add a section' });
await dlg.getByRole('combobox', { name: 'Section type' }).selectOption({ label: 'Task List' });
await dlg.getByRole('textbox', { name: 'Name (optional)' }).fill('Lighting jobs');
await dlg.getByRole('button', { name: 'Create' }).click(); await page.waitForTimeout(800);
await page.getByRole('button', { name: 'Remove section Markdown' }).click(); await page.waitForTimeout(800);
await tryit('removeToast', async () => (await page.locator('[role=status],[role=alert]').allInnerTexts()).filter(Boolean).join(' | ').replace(/\s+/g, ' '));
await page.waitForTimeout(500);
await go('/projects/project-kitchen');
await tryit('activity', async () => (await page.getByRole('region', { name: 'Recent Activity' }).innerText()).replace(/\s+/g, ' '));
await page.getByRole('button', { name: 'Remove task Choose appliance finishes' }).click(); await page.waitForTimeout(800);
await tryit('removeTaskToast', async () => (await page.locator('[role=status],[role=alert]').allInnerTexts()).filter(Boolean).join(' | ').replace(/\s+/g, ' '));
await tryit('moreMenu', async () => { await page.getByRole('button', { name: 'More workstream actions' }).click(); await page.waitForTimeout(300); const t = await page.getByRole('menu').first().innerText(); await page.keyboard.press('Escape'); return t.replace(/\s+/g, ' '); });
await go('/projects/project-renovation/pages/archive');
await tryit('archiveAfter', async () => (await text()).slice(400, 1200));
