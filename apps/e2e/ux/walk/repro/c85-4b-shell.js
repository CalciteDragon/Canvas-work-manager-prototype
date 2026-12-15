// Slice 85 step 4b batch (1440 light daemon c85-repro4b): the sidebar New project form (C85-W1-001, -002, -004,
// -W4-007, -L1-028, -L3-017), the pencil menu and its tooltip (C85-W1-003, -005, -L2-032, -L3-003, -L7-006), the
// All projects chevron (C85-L3-004, -L7-002), the Add a section dialog (C85-W1-006, -L1-022, -L3-014, -L4-004,
// -L6-015), resize tabs at rest (C85-W1-007, -L1-008), the Undo toast (C85-W1-011, -W4-003, -L3-020, -L1-026),
// the Markdown editor's buttons (C85-W1-012, -L1-027, -L2-012), names that double the type (C85-W3-005,
// -W4-004, -L6-011), the Pages popover shift and click-through (C85-W1-014, -W4-009), and the tree's hover fill
// (C85-W1-013, dark).
const toastTexts = () => page.evaluate(() => [...document.querySelectorAll('[class*=toast]')].filter(e => !/announcement/.test(e.className) && e.querySelector('p')).map(e => e.innerText.replace(/\s+/g, ' ').trim()));
const box = async loc => { const r = await loc.boundingBox(); return r && { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }; };
await persona(null);
await seed('empty');
await go('/app');
await tryit('newProjectForm', async () => {
  const btn = main().getByRole('button', { name: /New project/ }).first();
  const b = await box(btn); await btn.click(); await page.waitForTimeout(500);
  const field = page.getByRole('textbox', { name: /Project name/ }).first();
  const f = await box(field); await page.keyboard.type('Garage workshop build');
  const shown = await field.evaluate(e => ({ scrollLeft: e.scrollLeft, w: e.clientWidth, sw: e.scrollWidth }));
  const cancel = await page.getByRole('button', { name: /^Cancel/ }).count();
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const openAfterEsc = await field.isVisible();
  const s = await shot('c85-4b-new-project-form');
  return { button: b, field: f, distanceX: b && f && b.x - f.x, shown, cancelButtons: cancel, openAfterEsc, s };
});
await tryit('newProjectToast', async () => {
  await page.getByRole('button', { name: /^Create/ }).first().click(); await page.waitForTimeout(1200);
  const toasts = await toastTexts();
  return { url: page.url().replace('http://localhost:4200', ''), toasts, s: await shot('c85-4b-new-project-created') };
});
await seed('nested-projects');
await go('/projects/project-kitchen');
await tryit('pencilTooltip', async () => {
  const pencil = page.getByRole('button', { name: 'Pages and workstreams' });
  await pencil.hover(); await page.waitForTimeout(1200);
  const tipBefore = await page.locator('[role=tooltip], .mat-mdc-tooltip, [class*=tooltip]').allInnerTexts();
  await pencil.click(); await page.waitForTimeout(500);
  const tipAfter = await page.locator('[role=tooltip], .mat-mdc-tooltip, [class*=tooltip]').evaluateAll(es => es.filter(e => e.offsetParent || getComputedStyle(e).position === 'fixed').map(e => { const r = e.getBoundingClientRect(); return { t: e.innerText.trim(), x: Math.round(r.x), r: Math.round(r.right), y: Math.round(r.y), vis: getComputedStyle(e).visibility, op: getComputedStyle(e).opacity }; }));
  const menu = await page.getByRole('menu').first().evaluate(m => { const r = m.getBoundingClientRect(); return { x: Math.round(r.x), r: Math.round(r.right), y: Math.round(r.y), b: Math.round(r.bottom), items: [...m.querySelectorAll('[role=menuitem]')].map(i => i.innerText.trim()) }; });
  const s = await shot('c85-4b-pencil-menu');
  await page.keyboard.press('Escape');
  return { tipBefore, tipAfter, menu, s };
});
await tryit('kitchenMainButtons', async () => (await main().getByRole('button').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label') || b.innerText.trim()))).filter(n => /workstream/i.test(n)));
await tryit('resizeAtRest', async () => {
  await page.mouse.move(700, 20); await page.waitForTimeout(400);
  return page.locator('[class*=resize]').evaluateAll(es => es.filter(e => e.getBoundingClientRect().width > 0).slice(0, 4).map(e => { const r = e.getBoundingClientRect(); const s = getComputedStyle(e); return { cls: e.className.toString().slice(0, 40), x: Math.round(r.x), r: Math.round(r.right), w: Math.round(r.width), h: Math.round(r.height), op: s.opacity, bg: s.backgroundColor, vis: s.visibility }; }));
});
await tryit('resizeShot', () => shot('c85-4b-kitchen-rest'));
await tryit('names', async () => ({ edit: await main().getByRole('button', { name: 'Edit Markdown for Markdown' }).count(), remove: await main().getByRole('button', { name: 'Remove section Markdown' }).count() }));
await tryit('editorButtons', async () => {
  await main().getByRole('button', { name: 'Edit Markdown for Markdown' }).click(); await page.waitForTimeout(600);
  const src = await page.getByRole('textbox', { name: 'Markdown source for Markdown' }).count();
  const region = page.getByRole('region', { name: 'Markdown' }).first();
  const order = await region.getByRole('button').evaluateAll(bs => bs.filter(b => b.offsetParent).map(b => b.innerText.trim()).filter(t => /^(Preview|Save|Cancel)/.test(t)));
  const s = await shot('c85-4b-md-editor');
  await page.getByRole('button', { name: /^Cancel/ }).first().click(); await page.waitForTimeout(300);
  return { src, order, s };
});
await tryit('addSectionDialog', async () => {
  await main().getByRole('button', { name: /^Add section before Progress/ }).first().click({ force: true }); await page.waitForTimeout(600);
  const d = page.getByRole('dialog').first();
  const pressed = await d.getByRole('button', { name: 'Section' }).getAttribute('aria-pressed');
  const txt = (await d.innerText()).replace(/\s+/g, ' ').slice(0, 260);
  const footer = await d.getByRole('button').evaluateAll(bs => bs.filter(b => b.offsetParent).map(b => b.innerText.trim()).slice(-2));
  const modes = await d.getByRole('button', { name: /^(Section|Shortcut)$/ }).evaluateAll(bs => bs.map(b => { const s = getComputedStyle(b); return `${b.innerText.trim()} pressed=${b.getAttribute('aria-pressed')} bg=${s.backgroundColor} border=${s.borderColor} ${s.borderWidth}`; }));
  const s = await shot('c85-4b-add-section-dialog');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  return { pressed, txt, footer, modes, s };
});
await go('/projects/project-kitchen');
await tryit('undoToast', async () => {
  await main().getByRole('button', { name: 'Remove section Progress' }).click(); await page.waitForTimeout(700);
  const t0 = await toastTexts();
  const tb = await page.getByRole('paragraph').filter({ hasText: 'Removed the Progress section.' }).last().evaluate(p => { const t = p.closest('[class*=toast]') ?? p.parentElement; const r = t.getBoundingClientRect(); return { x: r.x, y: r.y, width: r.width, height: r.height }; });
  const header = await page.getByRole('group', { name: 'Project history' }).getByRole('button').evaluateAll(bs => bs.map(b => `${b.innerText.trim() || '(icon)'} | ${b.getAttribute('aria-label')}`));
  const s0 = await shot('c85-4b-remove-toast');
  await page.getByRole('button', { name: 'Undo', exact: true }).first().click(); await page.waitForTimeout(800);
  const t1 = await toastTexts();
  const s1 = await shot('c85-4b-undo-toast');
  return { t0, toastBox: tb && { x: Math.round(tb.x), y: Math.round(tb.y), w: Math.round(tb.width), h: Math.round(tb.height) }, header, t1, s0, s1 };
});
await tryit('toastDwell', async () => {
  await page.mouse.move(700, 20);
  await main().getByRole('button', { name: 'Remove section Progress' }).click(); await page.waitForTimeout(500);
  await page.mouse.move(700, 20);
  const vis = async () => (await toastTexts()).some(t => /Removed the Progress section/.test(t));
  await page.waitForTimeout(12500); const at13 = await vis();
  await page.waitForTimeout(15000); const at28 = await vis();
  return { at13, at28 };
});
await seed('nested-projects');
await go('/projects/project-renovation');
await tryit('pagesShift', async () => {
  const top = () => main().getByRole('region').first().evaluate(e => Math.round(e.getBoundingClientRect().top));
  const before = await top();
  await page.getByRole('button', { name: 'Pages and workstreams' }).click(); await page.getByRole('menuitem', { name: /Pages of Home renovation/ }).click(); await page.waitForTimeout(600);
  const during = await top(); const s = await shot('c85-4b-pages-open');
  const closers = await page.locator('.page-settings').getByRole('button').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label') || b.innerText.trim())).catch(e => 'no .page-settings: ' + e.message.slice(0, 60));
  // click on a task row's empty middle, as W1 did
  const row = main().locator('article').filter({ hasText: 'Confirm renovation budget' }).first();
  const rb = await row.boundingBox();
  await page.mouse.click(rb.x + rb.width * 0.6, rb.y + rb.height / 2); await page.waitForTimeout(700);
  const after = await top();
  const drawer = await page.getByRole('dialog').count();
  const s2 = await shot('c85-4b-pages-click-outside');
  await page.keyboard.press('Escape');
  return { before, during, after, closers, rowAt: Math.round(rb.y), drawerOpened: drawer, s, s2 };
});
await page.emulateMedia({ colorScheme: 'dark' });
await go('/projects/project-renovation');
await tryit('treeHoverDark', async () => {
  const nav = page.getByRole('navigation', { name: 'Workspace' });
  const cur = nav.locator('[aria-current=page]').first();
  const refl = nav.getByRole('link', { name: /^Reflections/ }).first();
  await refl.hover(); await page.waitForTimeout(400);
  const fill = loc => loc.evaluate(e => { const el = e.closest('li') ?? e; const s = getComputedStyle(e); return { bg: s.backgroundColor, liBg: getComputedStyle(el).backgroundColor, bl: s.borderLeft, shadow: s.boxShadow.slice(0, 60) }; });
  const r = { current: await fill(cur), hovered: await fill(refl), s: await shot('c85-4b-tree-hover-dark') };
  return r;
});
await page.emulateMedia({ colorScheme: 'light' });
