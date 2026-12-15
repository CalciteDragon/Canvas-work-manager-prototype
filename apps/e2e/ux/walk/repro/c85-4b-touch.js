// Slice 85 step 4b batch on the touch daemon c85-repro4b-touch (375x812, hasTouch, light): the phone drawer's New
// project field and top level (C85-W2-001, -002), row height without meta (C85-W2-003), the sticky add bar after
// arriving from Today (C85-W2-004, -L1-021, -L2-028), the Pages popover's tap-through and missing close (C85-W2-007,
// -008, -L3-016), the Archive's Origin links (C85-W2-009), a tap on Move (C85-W2-011), and at 320 the removal
// toast with focus on Undo (C85-L4-011).
const toastTexts = () => page.evaluate(() => [...document.querySelectorAll('[class*=toast]')].filter(e => !/announcement/.test(e.className) && e.querySelector('p')).map(e => e.innerText.replace(/\s+/g, ' ').trim()));
const bx = r => r && `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`;
await persona(null);
await seed('empty');
await go('/app');
await tryit('drawerField', async () => {
  await page.getByRole('button', { name: 'Menu' }).first().tap(); await page.waitForTimeout(500);
  const nav = page.getByRole('navigation', { name: 'Workspace' });
  const navBox = bx(await nav.boundingBox());
  await nav.getByRole('button', { name: 'New project' }).tap(); await page.waitForTimeout(400);
  const field = page.getByRole('textbox', { name: /Project name/ }).first();
  await field.tap(); await page.keyboard.type('Wedding planning 2027');
  const f = await field.evaluate(e => ({ box: `${Math.round(e.getBoundingClientRect().width)}x${Math.round(e.getBoundingClientRect().height)}`, scrollLeft: e.scrollLeft, sw: e.scrollWidth, cw: e.clientWidth }));
  return { navBox, field: f, s: await shot('c85-4b-touch-drawer-field') };
});
await seed('nested-projects');
await go('/app');
await tryit('drawerTop', async () => {
  await page.getByRole('button', { name: 'Menu' }).first().tap(); await page.waitForTimeout(500);
  const nav = page.getByRole('navigation', { name: 'Workspace' });
  const projects = await nav.getByRole('list', { name: 'Projects' }).innerText();
  const disclosures = await nav.getByRole('button', { name: /workstreams/ }).count();
  await nav.getByRole('link', { name: /Home renovation/ }).tap(); await page.waitForTimeout(800);
  const stillOpen = await page.getByRole('button', { name: /Close navigation/ }).first().isVisible().catch(() => false);
  return { projects: projects.replace(/\s+/g, ' '), disclosures, drawerOpenAfterTap: stillOpen, url: page.url().replace('http://localhost:4200', '') };
});
await go('/projects/project-kitchen');
await tryit('rowHeight', async () => {
  const field = page.getByRole('textbox', { name: 'Task title' }).first();
  await field.tap(); await page.keyboard.type('Buy grout'); await page.getByRole('button', { name: 'Add task' }).first().tap(); await page.waitForTimeout(1000);
  const rows = await main().locator('article').evaluateAll(as => as.filter(a => a.querySelector('button[aria-label^="Remove task"]')).map(a => `${a.innerText.split('\n')[0]} | ${Math.round(a.getBoundingClientRect().height)}px | meta "${a.innerText.replace(/\s+/g, ' ').slice(a.innerText.split('\n')[0].length).trim().slice(0, 40)}"`));
  return { rows, s: await shot('c85-4b-touch-rows') };
});
await tryit('moveTap', async () => {
  const before = await main().locator('[data-section-frame]').evaluateAll(fs => fs.map(f => f.querySelector('h2')?.innerText.trim()));
  await main().getByRole('button', { name: 'Move Markdown' }).tap(); await page.waitForTimeout(600);
  const after = await main().locator('[data-section-frame]').evaluateAll(fs => fs.map(f => f.querySelector('h2')?.innerText.trim()));
  const dialogs = await page.getByRole('dialog').count();
  return { same: JSON.stringify(before) === JSON.stringify(after), order: after.slice(0, 4), dialogs, active: await active(), visibleChange: (await toastTexts()).length };
});
await seed('overdue-chaos');
await go('/app');
await tryit('stickyBar', async () => {
  await page.getByRole('link', { name: 'Review rejected rows' }).first().tap(); await page.waitForTimeout(1500);
  const r = await page.evaluate(() => {
    const field = [...document.querySelectorAll('input')].find(i => i.getAttribute('placeholder') === 'Add a task' || /Task title/.test(i.labels?.[0]?.innerText ?? ''));
    let bar = field; for (let i = 0; i < 4 && bar; i++) { if (getComputedStyle(bar).position === 'sticky') break; bar = bar.parentElement; }
    const br = (bar ?? field).getBoundingClientRect();
    const rows = [...document.querySelectorAll('main article')].map(a => ({ t: a.innerText.split('\n')[0], top: Math.round(a.getBoundingClientRect().top), bottom: Math.round(a.getBoundingClientRect().bottom) }));
    const first = rows.find(x => x.bottom > br.top && x.top < br.bottom);
    const s = bar ? getComputedStyle(bar) : null;
    return { sticky: s?.position, bg: s?.backgroundColor, bar: `${Math.round(br.top)}-${Math.round(br.bottom)}`, covered: first, cbUnderBar: first && (() => { const a = [...document.querySelectorAll('main article')].find(a => a.innerText.startsWith(first.t)); const cb = a.querySelector('input[type=checkbox]').getBoundingClientRect(); const hit = document.elementFromPoint(cb.x + cb.width / 2, cb.y + cb.height / 2); return { cbTop: Math.round(cb.top), hit: hit?.tagName + ' ' + (hit?.getAttribute('aria-label') ?? hit?.className?.toString().slice(0, 30)) }; })() };
  });
  return { ...r, url: page.url().replace('http://localhost:4200', '').slice(0, 80), s: await shot('c85-4b-touch-sticky') };
});
await seed('nested-projects');
await go('/projects/project-renovation');
await tryit('pagesTapThrough', async () => {
  await page.getByRole('button', { name: /More (workstream|project) actions/ }).tap(); await page.waitForTimeout(300);
  await page.getByRole('menuitem', { name: /Pages of Home renovation/ }).tap(); await page.waitForTimeout(600);
  const pop = page.locator('.page-settings').first();
  const popBox = bx(await pop.boundingBox());
  const closers = await pop.getByRole('button').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label') || b.innerText.trim()));
  const s0 = await shot('c85-4b-touch-pages-open');
  const add = main().getByRole('button', { name: /^Add section/ }).filter({ visible: true });
  let target = null; for (let i = 0; i < await add.count(); i++) { const r = await add.nth(i).boundingBox(); if (r && r.y > 0 && r.y < 800) { const hit = await page.evaluate(([x, y]) => !document.elementFromPoint(x, y)?.closest('.page-settings'), [r.x + r.width / 2, r.y + r.height / 2]); if (hit) { target = r; break; } } }
  if (!target) return { popBox, closers, note: 'no Add section line outside the popover' };
  await page.touchscreen.tap(target.x + target.width / 2, target.y + target.height / 2); await page.waitForTimeout(800);
  const dialog = await page.getByRole('dialog').first().getAttribute('aria-label').catch(() => null) ?? (await page.getByRole('dialog').first().innerText().catch(() => '')).split('\n')[0];
  const popOpen = await pop.isVisible().catch(() => false);
  const s1 = await shot('c85-4b-touch-pages-tap-outside');
  await page.keyboard.press('Escape');
  return { popBox, closers, tappedAt: bx(target), dialogAfterTap: dialog, popoverStillOpen: popOpen, s0, s1 };
});
await go('/projects/project-renovation/pages/archive');
await tryit('originLinks', async () => main().getByRole('link').evaluateAll(as => as.slice(0, 8).map(a => { const r = a.getBoundingClientRect(); return `${a.innerText.trim().slice(0, 30)} ${Math.round(r.width)}x${Math.round(r.height)} @${Math.round(r.x)}`; })));
await page.setViewportSize({ width: 320, height: 640 });
await go('/projects/project-kitchen');
await tryit('toast320', async () => {
  await main().getByRole('button', { name: 'Remove section Markdown' }).tap(); await page.waitForTimeout(800);
  const t = await page.evaluate(() => { const p = [...document.querySelectorAll('[class*=toast] p')].find(p => /Removed/.test(p.innerText)); let e = p; while (e && !/toast(?!__)/.test(e.className)) e = e.parentElement; const r = (e ?? p.parentElement).getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom), w: Math.round(r.width), buttons: [...(e ?? p.parentElement).querySelectorAll('button')].map(b => `${b.innerText.trim()}@${Math.round(b.getBoundingClientRect().top)}`) }; });
  const s = await shot('c85-4b-touch-toast-320');
  await page.getByRole('button', { name: 'Undo', exact: true }).first().focus();
  await page.waitForTimeout(35000);
  const still = (await toastTexts()).some(x => /Removed the Markdown section/.test(x));
  return { ...t, vh: 640, visibleAfter35sWithFocusOnUndo: still, s };
});
await page.setViewportSize({ width: 375, height: 812 });
