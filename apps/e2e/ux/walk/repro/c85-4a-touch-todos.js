// Slice 85 step 4a batch, touch daemon: C85-CL-02's Todos rows and taps at 375 and 320 (c85-4a-touch.js's
// row probe matched Task List articles only).
await persona(null);
for (const [w, h] of [[375, 812], [320, 640]]) {
  await seed('nested-projects');
  await page.setViewportSize({ width: w, height: h });
  await go('/projects/project-renovation/pages/todos');
  await tryit(`todos ${w}`, async () => page.evaluate(() => [...document.querySelectorAll('main li')].filter(li => li.querySelector('button[aria-label^="Remove task"]') && !li.querySelector('li')).slice(0, 4).map(li => {
    const lr = li.getBoundingClientRect(); const t = li.querySelector('a'); const tr = t.getBoundingClientRect(); const rm = li.querySelector('button[aria-label^="Remove task"]').getBoundingClientRect();
    const words = []; const wk = document.createTreeWalker(li, NodeFilter.SHOW_TEXT);
    for (let n = wk.nextNode(); n; n = wk.nextNode()) for (const m of n.textContent.matchAll(/[A-Za-z][A-Za-z’'-]{2,}/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); if (new Set([...r.getClientRects()].filter(x => x.width).map(x => Math.round(x.top))).size > 1) words.push(m[0]); }
    return { title: t.textContent.trim().slice(0, 30), row: `${Math.round(lr.width)}x${Math.round(lr.height)}`, title_w: Math.round(tr.width), remove: `${Math.round(rm.width)}x${Math.round(rm.height)} top${Math.round(rm.top - lr.top)} inRow ${rm.right <= lr.right + 0.5}`, broken: words };
  })));
  await tryit(`todosShot ${w}`, async () => { await page.screenshot({ path: `${out}/c85-cl02-todos-${w}.png` }); return `apps/e2e/ux-output/walk/c85-repro-touch/c85-cl02-todos-${w}.png`; });
  await tryit(`todosTap ${w}`, async () => { await page.getByRole('button', { name: 'Remove task Confirm tile samples' }).tap(); await page.waitForTimeout(800); return { gone: await page.getByRole('link', { name: 'Confirm tile samples' }).count() === 0, others: await page.getByRole('link', { name: 'Confirm tap samples' }).count() }; });
  await go('/projects/project-kitchen');
  await tryit(`kitchenTaps ${w}`, async () => {
    await page.getByRole('button', { name: 'Choose appliance finishes, open details' }).tap(); await page.waitForTimeout(500);
    const opened = await page.getByRole('dialog', { name: 'Choose appliance finishes' }).isVisible();
    await page.getByRole('button', { name: 'Close task details' }).tap(); await page.waitForTimeout(300);
    await page.getByRole('checkbox', { name: 'Complete Choose appliance finishes' }).tap(); await page.waitForTimeout(800);
    return { opened, completed: await page.getByRole('checkbox', { name: 'Reopen task Choose appliance finishes' }).count() };
  });
}
await page.setViewportSize({ width: 375, height: 812 });
