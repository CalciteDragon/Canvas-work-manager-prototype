// Slice 85 step 4a batch: Slice 82.1's routes. A typed due date saves once with one Undo step (C82-W1-002,
// C82-W4-014); Today and Digest links land on, mark and focus their row (C82-L7-002, -W1-003, -W2-006, -W3-010,
// -W4-005). 1440 light daemon; 375 resizes the page (W2-006's touch tap is re-run on the touch daemon).
await seed('overdue-chaos');
await go('/projects/project-client-migration');
await page.getByRole('button', { name: 'Review rejected rows, open details' }).click(); await page.waitForTimeout(400);
const due = page.getByRole('dialog').getByRole('textbox', { name: 'Due date' });
await tryit('dueBefore', () => due.inputValue());
await due.click(); await page.keyboard.press('Home').catch(() => {});
await due.pressSequentially('09042026', { delay: 60 }); await page.waitForTimeout(400);

await page.getByRole('button', { name: 'Close task details' }).click().catch(() => {}); await page.waitForTimeout(600);
const rowDue = async () => (await page.locator('article').filter({ hasText: 'Review rejected rows' }).first().innerText()).replace(/\s+/g, ' ');
await tryit('rowAfterType', rowDue);
await tryit('undoNames', async () => page.getByRole('group', { name: 'Project history' }).getByRole('button').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label') + (b.disabled ? ' [disabled]' : ''))));
const undo = async () => { await page.getByRole('group', { name: 'Project history' }).getByRole('button').first().click({ timeout: 3000 }).catch(e => F.undoErr = String(e.message).slice(0, 80)); await page.waitForTimeout(700); };
await undo(); await tryit('rowAfterUndo1', rowDue);
await tryit('undoNames2', async () => page.getByRole('group', { name: 'Project history' }).getByRole('button').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label') + (b.disabled ? ' [disabled]' : ''))));
// Same via Enter commit path: type a date and press Enter, count history steps
await page.getByRole('button', { name: 'Review rejected rows, open details' }).click(); await page.waitForTimeout(400);
await due.click(); await due.pressSequentially('08282026', { delay: 60 }); await page.keyboard.press('Enter'); await page.waitForTimeout(600);
await tryit('dueAfterEnter', () => due.inputValue());
await page.getByRole('button', { name: 'Close task details' }).click().catch(() => {}); await page.waitForTimeout(400);
await undo(); await tryit('rowAfterUndoEnter', rowDue);
// task arrival from Today
await seed('overdue-chaos');
await go('/app');
await page.getByRole('link', { name: 'Notify stakeholders' }).first().click(); await page.waitForTimeout(1200);
const arrival = async () => page.evaluate(() => { const e = document.activeElement; const row = e?.closest('article'); const r = (row ?? e).getBoundingClientRect(); return { url: location.pathname + location.search, active: e === document.body ? 'BODY' : (e.getAttribute('aria-label') ?? e.textContent.trim().slice(0, 60)), rowText: row?.innerText.replace(/\s+/g, ' ').slice(0, 120), top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight }; });
await tryit('todayArrival1440', arrival);
await tryit('todayArrivalShot', () => shot('c85-4a-arrival-today-1440'));
await go('/app');
await tryit('digestLinks', async () => (await page.locator('main a[href*="task="]').evaluateAll(as => as.map(a => a.textContent.trim() + ' -> ' + a.getAttribute('href')))).slice(0, 12));
const dig = page.getByRole('region', { name: /Daily Digest/ }).getByRole('link').first();
await tryit('digestFirst', async () => { if (!(await dig.count())) return 'no digest link'; const n = await dig.innerText(); await dig.click(); await page.waitForTimeout(1200); return { n, ...(await arrival()) }; });
// keyboard: from /app, Tab to Review rejected rows in Today, Enter, then count Tabs to the row title
await go('/app');
await tryit('keyboard', async () => {
  for (let i = 0; i < 40; i++) { await page.keyboard.press('Tab'); const a = await active(); if (/Review rejected rows/.test(a)) break; }
  const before = await active(); await page.keyboard.press('Enter'); await page.waitForTimeout(1200);
  return { before, after: await arrival() };
});
// 375
await page.setViewportSize({ width: 375, height: 812 });
await go('/app');
await page.getByRole('link', { name: 'Notify stakeholders' }).first().click(); await page.waitForTimeout(1200);
await tryit('todayArrival375', arrival);
await tryit('todayArrival375Shot', () => shot('c85-4a-arrival-today-375'));
await page.setViewportSize({ width: 1440, height: 900 });
// Alex: own overdue task in a list low on the canvas
await seed('nested-projects');
await persona('user-alex');
await tryit('alexSetup', async () => {
  const r1 = await post('/api/projects/project-alex-private/sections', { kind: 'tasks', name: 'Errands' }, 'user-alex');
  return r1.status + ' ' + (await r1.text()).slice(0, 200);
});
