// Slice 85 step 4a batch, on the touch daemon (375x812, hasTouch, light): the touch routes of Slices 82.1–83
// (C82-L3-002, -W2-004 insertion; -L3-003, -W2-002 section tools; -L3-001 the phone drawer's Close; -W2-006 a
// tapped Today link; -W2-012, W2-031 Connect agent from Menu; -CL-11 the archive confirmation's buttons;
// -W2-007 the drawer's words; W2-022 the editor) and the §8 comb list items C85-CL-01 and C85-CL-02 at 375 and 320.
const breaks = sel => page.evaluate(sel => {
  const out = []; const root = document.querySelector(sel) ?? document.body;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    if (!n.parentElement?.offsetParent) continue;
    for (const m of n.textContent.matchAll(/[A-Za-z][A-Za-z’'-]{2,}/g)) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const rects = [...r.getClientRects()].filter(x => x.width > 0); if (new Set(rects.map(x => Math.round(x.top))).size > 1) out.push(m[0]); }
  }
  return out;
}, sel);
await persona(null);
await seed('nested-projects');
await go('/projects/project-kitchen');
await tryit('insertion', async () => main().getByRole('button', { name: /^Add section/ }).first().evaluate(b => ({ text: b.innerText.trim(), w: Math.round(b.getBoundingClientRect().width), h: Math.round(b.getBoundingClientRect().height), opacity: getComputedStyle(b).opacity })));
await tryit('tools', async () => page.getByRole('toolbar', { name: 'Markdown tools' }).evaluate(t => [...t.querySelectorAll('button')].map(b => `${b.getAttribute('aria-label')} | "${b.innerText.trim()}" | ${getComputedStyle(b).opacity} | ${Math.round(b.getBoundingClientRect().width)}x${Math.round(b.getBoundingClientRect().height)}`)));
await tryit('toolsShot', () => shot('c85-4a-touch-kitchen-375'));
await tryit('drawerClose', async () => {
  await page.getByRole('button', { name: 'Menu' }).first().tap(); await page.waitForTimeout(500);
  const close = page.getByRole('button', { name: /Close navigation/ }).first();
  const r = await close.boundingBox(); const vis = await close.isVisible();
  const hit = r ? await page.evaluate(([x, y]) => document.elementFromPoint(x, y)?.closest('button')?.getAttribute('aria-label'), [r.x + r.width / 2, r.y + r.height / 2]) : null;
  await page.screenshot({ path: `${out}/c85-4a-touch-drawer-375.png` });
  await close.tap(); await page.waitForTimeout(400);
  return { vis, r, hit, closed: !(await page.getByRole('button', { name: /Close navigation/ }).first().isVisible().catch(() => false)) };
});
await page.getByRole('button', { name: 'Choose appliance finishes, open details' }).tap(); await page.waitForTimeout(500);
await tryit('drawerWords', async () => (await page.getByRole('dialog').first().innerText()).replace(/\s+/g, ' ').slice(-120));
await page.getByRole('button', { name: 'Close task details' }).tap(); await page.waitForTimeout(300);
await tryit('editor', async () => { await page.getByRole('button', { name: 'Edit Markdown for Markdown' }).tap(); await page.waitForTimeout(800); const r = await page.getByRole('button', { name: /^Save/ }).first().boundingBox(); await page.screenshot({ path: `${out}/c85-4a-touch-editor-375.png` }); return { saveTop: Math.round(r.y), saveBottom: Math.round(r.y + r.height), vh: 812 }; });
await go('/projects/project-kitchen');
await tryit('archiveConfirm', async () => {
  await page.getByRole('button', { name: 'More workstream actions' }).tap(); await page.getByRole('menuitem', { name: /Archive workstream/ }).tap(); await page.waitForTimeout(600);
  const d = page.getByRole('dialog').first();
  const bs = await d.evaluate(d => [...d.querySelectorAll('button')].filter(b => b.offsetParent).slice(-2).map(b => { const r = b.getBoundingClientRect(); return { t: b.innerText.trim(), l: Math.round(r.left), r: Math.round(r.right), top: Math.round(r.top), b: Math.round(r.bottom) }; }));
  await d.screenshot({ path: `${out}/c85-4a-touch-archive-confirm-375.png` });
  await page.keyboard.press('Escape');
  return bs;
});
await seed('overdue-chaos');
await go('/app');
await tryit('tapToday', async () => { await page.getByRole('link', { name: 'Notify stakeholders' }).first().tap(); await page.waitForTimeout(1200); return page.evaluate(() => { const e = document.activeElement; const row = e?.closest('article'); const r = (row ?? e).getBoundingClientRect(); return { url: location.pathname + location.search, active: e.getAttribute('aria-label'), row: row?.innerText.replace(/\s+/g, ' ').slice(0, 80), top: Math.round(r.top), bottom: Math.round(r.bottom), vh: innerHeight }; }); });
await seed('agent-heavy');
await go('/app');
await tryit('agentsMenu', async () => { await page.getByRole('button', { name: 'Menu' }).first().tap(); await page.waitForTimeout(400); await page.getByRole('link', { name: 'AI & Agents' }).tap(); await page.waitForTimeout(800); return { url: page.url().replace('http://localhost:4200', ''), connect: await main().getByRole('button', { name: 'Connect agent' }).isVisible() }; });
// C85-CL-01: the Reflections page's own padding, against Todos and Archive, at 375 and 320
await seed('nested-projects');
for (const w of [375, 320]) {
  await page.setViewportSize({ width: w, height: w === 375 ? 812 : 640 });
  const inset = async p => { await go(p); return page.evaluate(() => { const m = document.querySelector('main'); const head = m.querySelector('header, [class*=project-header]'); const page_ = m.querySelector('.reflections-page, .archive-page, .todos-page, [class*=-page]'); const hr = head?.getBoundingClientRect(); const pr = page_?.getBoundingClientRect(); const firstBlock = [...(page_?.children ?? [])].find(c => c.getBoundingClientRect().height > 0)?.getBoundingClientRect(); const ps = page_ ? getComputedStyle(page_) : null; return { headerX: hr && Math.round(hr.x), headerW: hr && Math.round(hr.width), page: page_ && (page_.className.split(' ')[0] + ' x=' + Math.round(pr.x) + ' w=' + Math.round(pr.width) + ' pad=' + ps.paddingLeft + '/' + ps.paddingRight), firstX: firstBlock && Math.round(firstBlock.x), firstW: firstBlock && Math.round(firstBlock.width), sideways: document.documentElement.scrollWidth - innerWidth }; }); };
  await tryit(`cl01 reflections ${w}`, () => inset('/projects/project-renovation/pages/reflections'));
  await tryit(`cl01 reflections shot ${w}`, async () => { await page.screenshot({ path: `${out}/c85-cl01-reflections-${w}.png` }); return `apps/e2e/ux-output/walk/c85-repro-touch/c85-cl01-reflections-${w}.png`; });
  await tryit(`cl01 todos ${w}`, () => inset('/projects/project-renovation/pages/todos'));
  await tryit(`cl01 archive ${w}`, () => inset('/projects/project-renovation/pages/archive'));
}
// C85-CL-02: phone rows with a tool at 375 and 320 (Kitchen's and Home renovation's Task Lists, Todos)
const rows = () => page.evaluate(() => [...document.querySelectorAll('main article')].filter(a => a.querySelector('button[aria-label^="Remove task"]')).slice(0, 8).map(a => {
  const ar = a.getBoundingClientRect(); const t = a.querySelector('button[aria-label$="open details"], a'); const tr = t?.getBoundingClientRect(); const rm = a.querySelector('button[aria-label^="Remove task"]').getBoundingClientRect(); const cb = a.querySelector('input[type=checkbox]')?.getBoundingClientRect();
  const kids = [...a.querySelectorAll('*')].filter(e => e.getBoundingClientRect().width > 0 && !e.contains(a.querySelector('button[aria-label^="Remove task"]')));
  const overlap = kids.filter(e => { const r = e.getBoundingClientRect(); return !(r.right <= rm.left || r.left >= rm.right || r.bottom <= rm.top || r.top >= rm.bottom) && !e.closest('button[aria-label^="Remove task"]'); }).map(e => e.tagName + ':' + e.textContent.trim().slice(0, 20));
  return { title: t?.textContent.trim().slice(0, 40), row: `${Math.round(ar.width)}x${Math.round(ar.height)}`, titleBox: tr && `x${Math.round(tr.x)} w${Math.round(tr.width)} top${Math.round(tr.top - ar.top)}`, remove: `x${Math.round(rm.x)} top${Math.round(rm.top - ar.top)} ${Math.round(rm.width)}x${Math.round(rm.height)} rightGap${Math.round(ar.right - rm.right)}`, checkbox: cb && `${Math.round(cb.width)}x${Math.round(cb.height)}`, overlap: overlap.slice(0, 3), inRow: rm.right <= ar.right + 0.5 && rm.left >= ar.left };
}));
for (const w of [375, 320]) {
  await page.setViewportSize({ width: w, height: w === 375 ? 812 : 640 });
  for (const p of ['/projects/project-kitchen', '/projects/project-renovation', '/projects/project-renovation/pages/todos']) {
    await go(p);
    await tryit(`cl02 ${w} ${p}`, async () => ({ rows: await rows(), broken: await breaks('main'), sideways: await page.evaluate(() => document.documentElement.scrollWidth - innerWidth) }));
    await tryit(`cl02 shot ${w} ${p}`, async () => { const name = `c85-cl02-${p.split('/').pop()}-${w}`; await page.locator('main article').first().scrollIntoViewIfNeeded(); await page.screenshot({ path: `${out}/${name}.png` }); return `apps/e2e/ux-output/walk/c85-repro-touch/${name}.png`; });
  }
  // a tap on Remove task removes only that task; a tap on the title opens it
  await go('/projects/project-kitchen');
  await tryit(`cl02 taps ${w}`, async () => {
    await page.getByRole('button', { name: 'Choose appliance finishes, open details' }).tap(); await page.waitForTimeout(500);
    const opened = await page.getByRole('dialog', { name: 'Choose appliance finishes' }).isVisible();
    await page.getByRole('button', { name: 'Close task details' }).tap(); await page.waitForTimeout(300);
    await page.getByRole('button', { name: 'Remove task Approve the cabinet measurements' }).tap(); await page.waitForTimeout(800);
    const left = await page.locator('main article').filter({ has: page.locator('button[aria-label^="Remove task"]') }).allInnerTexts();
    return { opened, left: left.map(t => t.split('\n')[0]) };
  });
}
// a longer title, as a fresh row in Kitchen at 320
await seed('nested-projects');
await post('/api/tasks', { projectId: 'project-kitchen', title: 'Confirm the dishwasher installation measurements', priority: 'high', dueAt: '2026-08-20T12:00:00.000Z' });
await go('/projects/project-kitchen');
await tryit('cl02 long 320', async () => ({ rows: await rows(), broken: await breaks('main') }));
await tryit('cl02 long shot 320', async () => { await page.locator('main article').first().scrollIntoViewIfNeeded(); await page.screenshot({ path: `${out}/c85-cl02-kitchen-long-320.png` }); return 'apps/e2e/ux-output/walk/c85-repro-touch/c85-cl02-kitchen-long-320.png'; });
await page.setViewportSize({ width: 375, height: 812 });
