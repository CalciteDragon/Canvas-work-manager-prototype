// Slice 85 step 4a batch: Slice 84's routes (drawer facts, timeline, reflections, archive, progress, digest,
// activity lines, removal verbs). 1440 light daemon; 375 checks resize the same page.
const drawerFacts = async () => { const d = page.getByRole('dialog').first(); return { text: (await d.innerText()).replace(/\s+/g, ' ').slice(-220), prio: await d.getByRole('combobox', { name: 'Priority' }).locator('option').allInnerTexts(), labels: await d.locator('label').allInnerTexts() }; };
await seed('nested-projects');
await go('/projects/project-kitchen');
await page.getByRole('button', { name: 'Choose appliance finishes, open details' }).click(); await page.waitForTimeout(400);
await tryit('kitchenDrawer', drawerFacts);
await page.keyboard.press('Escape');
await tryit('kitchenTimeline', async () => (await page.getByRole('region', { name: 'Timeline' }).innerText()).replace(/\s+/g, ' '));
await tryit('kitchenProgress', async () => (await page.getByRole('region', { name: 'Progress' }).innerText()).replace(/\s+/g, ' '));
// activity: add a Task List named Lighting jobs, remove the Markdown section
await tryit('addSection', async () => {
  await page.getByRole('button', { name: 'Add a section' }).click(); await page.waitForTimeout(300);
  const dlg = page.getByRole('dialog').first();
  const aria = await dlg.ariaSnapshot();
  return aria.slice(0, 900);
});
await page.keyboard.press('Escape');
await go('/projects/project-renovation/pages/reflections');
await tryit('reflectionsPage', async () => { const t = await text(); return { iso: ISO.test(t), sample: (t.match(/A clear decision.{0,120}/) ?? [''])[0] }; });
await go('/projects/project-renovation');
await tryit('rootCanvasIso', async () => { const t = await text(); return { iso: (t.match(ISO) ?? [null])[0] }; });
await go('/projects/project-renovation/pages/archive');
await tryit('archive', async () => { const t = await text(); return { independently: /independently archived/i.test(t), directly: /Archived directly/.test(t), oldPermit: (t.match(/Old permit copy.{0,200}/) ?? [''])[0], intro: t.slice(0, 400) }; });
await go('/projects/project-renovation/pages/todos');
await tryit('todos', async () => { const t = await text(); return { iso: (t.match(ISO) ?? [null])[0], enum: (t.match(/\b(todo|in_progress|blocked|done|cancelled)\b/) ?? [null])[0], kitchenRow: (t.match(/Choose appliance finishes.{0,120}/) ?? [''])[0] }; });
await go('/app');
await tryit('homeNested', async () => { const t = await text(); return { iso: (t.match(ISO) ?? [null])[0], digest: (t.match(/Daily Digest.{0,300}/) ?? [''])[0], active: (t.match(/Active Projects.{0,300}/) ?? [''])[0] }; });
await tryit('navGroups', async () => (await page.getByRole('navigation').first().innerText()).replace(/\s+/g, ' ').slice(0, 300));
// Alex: own task in Alex private plan
await persona('user-alex');
await go('/app');
await tryit('alexNav', async () => (await page.getByRole('navigation').first().innerText()).replace(/\s+/g, ' ').slice(0, 300));
await persona(null);
// overdue-chaos drawer
await seed('overdue-chaos');
await go('/projects/project-client-migration');
for (const t of ['Review rejected rows', 'Export legacy records']) {
  await page.getByRole('button', { name: `${t}, open details` }).click(); await page.waitForTimeout(400);
  await tryit('drawer ' + t, drawerFacts);
  await page.keyboard.press('Escape'); await page.waitForTimeout(200);
}
await page.setViewportSize({ width: 375, height: 812 });
await go('/projects/project-client-migration');
await page.getByRole('button', { name: 'Review rejected rows, open details' }).click(); await page.waitForTimeout(400);
await tryit('drawer375', drawerFacts);
await page.setViewportSize({ width: 1440, height: 900 });
// busy-week: timeline and digest
await seed('busy-week');
await go('/projects/project-launch');
await tryit('launchTimeline', async () => { const t = (await page.getByRole('region', { name: 'Timeline' }).innerText()).replace(/\s+/g, ' '); return { enum: (t.match(/\b(todo|in_progress)\b/) ?? [null])[0], qa: (t.match(/Run launch QA.{0,60}/) ?? [''])[0] }; });
await tryit('launchTimelineAria', async () => (await page.getByRole('region', { name: 'Timeline' }).ariaSnapshot()).match(/Run launch QA.*$/m)?.[0] ?? null);
await go('/app');
await tryit('homeBusy', async () => { const t = await text(); return { digest: (t.match(/Daily Digest.{0,260}/) ?? [''])[0], iso: (t.match(ISO) ?? [null])[0], projectWord: (t.match(/Launch communications (project|workstream)/) ?? [null])[0] }; });
