// Slice 85.3 step 2a: live re-check at CX of the records routed to Slice 85.1, on the desktop walk daemon
// (c853-re-desk: 1440x900, mouse, light; the batch switches theme and width where a record needs it). Each key reads
// what the record's repro, or its c85-4b step, read at C85, so the verdict compares like with like. Facts only.
// Run: node apps/e2e/ux/walk/repro/c853-run.mjs 5366 4366 apps/e2e/ux/walk/repro/c853-2a-desk.js <json-out>
const bx = r => r && { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) };
const theme = async t => {
  await page.emulateMedia({ colorScheme: t }); await page.waitForTimeout(300);
  const toggle = page.getByRole('button', { name: `Switch to the ${t} theme` });
  if (await page.locator('html').getAttribute('data-theme') !== t && await toggle.count()) await toggle.first().click({ timeout: 3000 }).catch(() => {});
  await page.waitForTimeout(200);
};
const toastBox = () => page.evaluate(() => {
  const t = document.querySelector('[data-toast]:popover-open'); if (!t) return null;
  const r = t.getBoundingClientRect();
  return { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height), text: t.innerText.replace(/\s+/g, ' ').trim(), buttons: [...t.querySelectorAll('button,a')].map(b => b.getAttribute('aria-label') || b.innerText.trim()) };
});
const overlap = (a, b) => a && b && a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y;
const KITCHEN = '/projects/project-kitchen';
await persona(null);

// C85-W3-006 (and the T07 re-walks of step 1): Tab and Shift+Tab from a source's Preview in Shortcut mode.
await seed('nested-projects');
await go(KITCHEN);
await tryit('w3006', async () => {
  await main().getByRole('button', { name: 'Add a section', exact: true }).first().click();
  const d = page.locator('[data-section-create-dialog]'); await d.waitFor();
  await d.getByRole('button', { name: 'Shortcut', exact: true }).click(); await page.waitForTimeout(800);
  const previews = d.locator('summary');
  const n = await previews.count();
  await previews.nth(0).focus();
  await page.keyboard.press('Tab'); const tabFromFirst = await active();
  await previews.nth(1).focus();
  await page.keyboard.press('Shift+Tab'); const shiftTabFromSecond = await active();
  const inDialog = await page.evaluate(() => !!document.activeElement?.closest('[data-section-create-dialog]'));
  const s = await shot('c853-2a-w3006-shift-tab');
  await page.keyboard.press('Escape');
  return { previews: n, tabFromFirstPreview: tabFromFirst, shiftTabFromSecondPreview: shiftTabFromSecond, inDialog, s };
});

// C85-W3-007: a section created by keyboard; the new frame's top against the top bar's bottom.
await go(KITCHEN);
await tryit('w3007', async () => {
  await main().getByRole('button', { name: 'Add a section', exact: true }).first().focus();
  await page.keyboard.press('Enter');
  const d = page.locator('[data-section-create-dialog]'); await d.waitFor();
  await d.getByRole('button', { name: /^Task List/ }).first().click().catch(() => {});
  const create = d.getByRole('button', { name: /^(Create|Add)( section)?$/ });
  if (await create.count()) await create.first().click();
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => {
    const bar = document.querySelector('app-top-bar, header')?.getBoundingClientRect();
    const f = document.activeElement?.closest('[data-section-frame]') ?? document.activeElement;
    const fr = f?.getBoundingClientRect();
    return { focus: document.activeElement?.tagName + ' ' + (document.activeElement?.textContent ?? '').trim().slice(0, 40), barBottom: bar && Math.round(bar.bottom), frameTop: fr && Math.round(fr.top) };
  });
  return { ...r, clearance: r.frameTop - r.barBottom, s: await shot('c853-2a-w3007-created') };
});

// C85-W1-014, C85-W4-009, C85-L5-006, C85-W2-008/L3-016 (1440): Pages from More; shift, role, Done, click outside.
await seed('nested-projects');
await go('/projects/project-renovation');
await tryit('pages1440', async () => {
  const top = () => page.locator('[data-section-frame]').first().evaluate(e => Math.round(e.getBoundingClientRect().top));
  const before = await top();
  await page.getByRole('button', { name: /^More (project|workstream) actions$/ }).click();
  await page.getByRole('menuitem', { name: /^Pages of / }).click(); await page.waitForTimeout(600);
  const during = await top();
  const pop = page.getByRole('dialog', { name: 'Pages' });
  const role = await pop.count();
  const buttons = await pop.getByRole('button').evaluateAll(bs => bs.map(b => b.getAttribute('aria-label') || b.innerText.trim()));
  const focus = await active();
  const s = await shot('c853-2a-pages-open-1440');
  const row = main().locator('[data-task-row]').filter({ hasText: 'Confirm renovation budget' }).first();
  const rb = await row.boundingBox();
  const popBox = await pop.boundingBox();
  await page.mouse.click(rb.x + rb.width * 0.6, rb.y + rb.height / 2); await page.waitForTimeout(700);
  const after = await top();
  const popOpen = await pop.isVisible().catch(() => false);
  const drawers = await page.locator('dialog[open]').count();
  const s2 = await shot('c853-2a-pages-click-outside-1440');
  await page.waitForTimeout(750);
  await page.mouse.click(rb.x + rb.width * 0.6, rb.y + rb.height / 2); await page.waitForTimeout(700);
  const drawersSecond = await page.locator('dialog[open]').count();
  await page.keyboard.press('Escape');
  return { before, during, after, dialogNamedPages: role, buttons, focusOnOpen: focus, popBox: bx(popBox), clickAt: bx(rb), popoverOpenAfterClick: popOpen, dialogsAfterFirstClick: drawers, dialogsAfterSecondClick: drawersSecond, s, s2 };
});
await go('/projects/project-renovation');
await tryit('pagesDone1440', async () => {
  await page.getByRole('button', { name: /^More (project|workstream) actions$/ }).click();
  await page.getByRole('menuitem', { name: /^Pages of / }).click(); await page.waitForTimeout(500);
  await page.getByRole('dialog', { name: 'Pages' }).getByRole('button', { name: 'Done', exact: true }).click(); await page.waitForTimeout(400);
  return { openAfterDone: await page.getByRole('dialog', { name: 'Pages' }).isVisible().catch(() => false), focus: await active() };
});

// C85-L5-001: the desktop drawer's scrim and Tab order.
await seed('nested-projects');
await go(KITCHEN);
await tryit('l5001', async () => {
  await page.mouse.move(2, 2);
  const frame = page.locator('[data-section-frame]').first();
  const px = async () => { const b = await frame.boundingBox(); return (await page.screenshot({ clip: { x: b.x + 6, y: b.y + 6, width: 1, height: 1 } })).toString('base64'); };
  const closed = await px();
  await page.getByRole('button', { name: 'Choose appliance finishes, open details' }).click(); await page.waitForTimeout(800);
  const drawer = page.locator('dialog[open]').first();
  const info = await drawer.evaluate(d => { const s = getComputedStyle(d, '::backdrop'); return { modal: d.matches(':modal'), ariaModal: d.getAttribute('aria-modal'), backdrop: { display: s.display, opacity: s.opacity, bg: s.backgroundColor } }; });
  await page.mouse.move(2, 2);
  const samePixel = (await px()) === closed;
  const s = await shot('c853-2a-l5001-drawer');
  await drawer.getByRole('button', { name: /^Close/ }).first().focus();
  const trail = [];
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Tab'); trail.push(await active()); }
  await page.keyboard.press('Escape');
  return { ...info, canvasPixelUnchanged: samePixel, tabFromClose: trail, s };
});

// C85-L3-010 at 1440: a task title at rest.
await tryit('l3010desk', async () => main().locator('[data-task-title]').first().evaluate(e => { const s = getComputedStyle(e); return { line: s.textDecorationLine, color: s.textDecorationColor, text: e.innerText.trim() }; }));

// C85-L1-001, C85-L1-002: the dashboard grid at 1440 and 1024 (busy-week, light).
await seed('busy-week');
const tiles = () => page.evaluate(() => {
  const ts = [...document.querySelectorAll('[data-dashboard-tile]')].map(t => { const r = t.getBoundingClientRect(); return { name: (t.querySelector('h2,h3')?.innerText ?? '').trim(), x: Math.round(r.x), y: Math.round(r.y + scrollY), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right) }; });
  const grid = document.querySelector('[data-dashboard-tile]')?.parentElement?.getBoundingClientRect();
  return { gridRight: grid && Math.round(grid.right), tiles: ts };
});
for (const [w, h] of [[1440, 900], [1024, 768]]) {
  await page.setViewportSize({ width: w, height: h });
  await go('/app');
  await tryit(`l1001_${w}`, async () => {
    const t = await tiles();
    const rows = {}; for (const x of t.tiles) (rows[x.y] ??= []).push(x);
    const rowEnds = Object.values(rows).map(r => ({ tiles: r.map(x => `${x.name} ${x.w}`), right: Math.max(...r.map(x => x.right)) }));
    return { gridRight: t.gridRight, rowEnds, rowsShort: rowEnds.filter(r => Math.abs(r.right - t.gridRight) > 1).length, funFact: t.tiles.find(x => /fun fact/i.test(x.name)), order: t.tiles.map(x => x.name), s: await shot(`c853-2a-dashboard-${w}`) };
  });
}
await page.setViewportSize({ width: 1440, height: 900 });

// C85-L1-005, C85-W1-010: row edges (busy-week Website launch, light and dark) and the dashboard's Overdue word.
const edges = () => main().locator('[data-task-row]').evaluateAll(rs => rs.filter(r => /Run launch QA|Verify analytics events/.test(r.innerText)).map(r => { const a = r.closest('article') ?? r; const s = getComputedStyle(a); return { row: r.innerText.split('\n')[0], cls: a.className.toString().match(/object-row--[a-z-]+/g), edge: `${s.borderLeftWidth} ${s.borderLeftColor}`, meta: r.innerText.replace(/\s+/g, ' ').slice(0, 90) }; }));
for (const t of ['light', 'dark']) {
  await go('/projects/project-launch'); await theme(t);
  await tryit(`l1005_${t}`, async () => ({ rows: await edges(), s: await shot(`c853-2a-l1005-launch-${t}`) }));
}
await theme('light');
await go('/app');
await tryit('l1005_dashOverdue', async () => page.evaluate(() => [...document.querySelectorAll('main *')].filter(e => e.children.length === 0 && /^Overdue$/.test(e.textContent.trim())).slice(0, 4).map(e => `${e.className} ${getComputedStyle(e).color}`)));
await seed('overdue-chaos');
await go('/projects/project-client-migration');
await tryit('w1010', async () => main().locator('[data-task-row]').evaluateAll(rs => rs.slice(0, 6).map(r => { const a = r.closest('article') ?? r; const s = getComputedStyle(a); return `${r.innerText.split('\n')[0]} | ${s.borderLeftWidth} ${s.borderLeftColor} | ${(a.className.toString().match(/object-row--[a-z-]+/g) ?? []).join(',')}`; })));

// C85-L1-004, C85-L4-013: the empty workspace.
await seed('empty');
await go('/app');
await tryit('l1004', async () => {
  const tilesN = await page.locator('[data-dashboard-tile]').count();
  const headings = await main().getByRole('heading').allInnerTexts();
  const links = await main().getByRole('link').evaluateAll(as => as.map(a => `${a.innerText.trim()} -> ${a.getAttribute('href')}`));
  const buttons = await main().getByRole('button').allInnerTexts();
  return { tiles: tilesN, headings, links, buttons, text: (await text()).slice(0, 300), s: await shot('c853-2a-l1004-empty-1440') };
});
await theme('dark');
await tryit('l1004dark', async () => ({ tiles: await page.locator('[data-dashboard-tile]').count(), s: await shot('c853-2a-l1004-empty-1440-dark') }));
await theme('light');

// C85-L1-021, C85-L2-028: agent-heavy Work manager; scroll until the add bar sticks.
await seed('agent-heavy');
await go('/projects/project-work-manager');
await tryit('l1021', async () => {
  const bar = page.locator('[data-quick-create]').first();
  await bar.waitFor();
  const res = [];
  for (const dy of [300, 500, 700]) {
    await page.evaluate(([dy]) => { const sc = document.querySelector('.workspace') ?? document.scrollingElement; const b = document.querySelector('[data-quick-create]'); const top = b.getBoundingClientRect().top; sc.scrollBy(0, top - 48 + dy * 0); }, [dy]);
    await page.waitForTimeout(300);
    await page.evaluate(([dy]) => { const sc = document.querySelector('.workspace') ?? document.scrollingElement; sc.scrollBy(0, dy / 3); }, [dy]);
    await page.waitForTimeout(400);
    res.push(await page.evaluate(() => {
      const b = document.querySelector('[data-quick-create]'); const r = b.getBoundingClientRect();
      const plate = b.querySelector('.quick-create__plate');
      const under = [...document.querySelectorAll('[data-task-row]')].map(row => { const c = row.querySelector('[data-task-complete]')?.getBoundingClientRect(); const t = row.querySelector('[data-task-title]')?.getBoundingClientRect(); return { t: row.innerText.split('\n')[0], top: Math.round(Math.min(c?.top ?? 1e9, t?.top ?? 1e9)), bottom: Math.round(row.getBoundingClientRect().bottom) }; }).filter(x => x.bottom > r.bottom && x.top < r.bottom - 0.5);
      return { barTop: Math.round(r.top), barBottom: Math.round(r.bottom), stuck: b.hasAttribute('data-stuck'), plate: plate && getComputedStyle(plate).backgroundColor, rowsPartlyUnder: under };
    }));
  }
  return { res, s: await shot('c853-2a-l1021-stuck-1440') };
});
await tryit('l2028', async () => page.evaluate(() => { const c = document.querySelector('[data-reflection-composer], .reflections-composer, [class*=composer]'); return c ? getComputedStyle(c).position : 'no composer on this page'; }));

// C85-L3-001, C85-L3-002: the header's history controls at rest and after removing Markdown (1440).
await seed('nested-projects');
await go(KITCHEN);
const history = () => page.getByRole('group', { name: 'Project history' }).getByRole('button').evaluateAll(bs => bs.map(b => ({ visible: b.innerText.replace(/\s+/g, ' ').trim(), name: b.getAttribute('aria-label') ?? b.innerText.trim(), disabled: b.disabled || b.getAttribute('aria-disabled') === 'true', color: getComputedStyle(b).color })));
await tryit('l3002', async () => ({ history: await history(), s: await shot('c853-2a-l3002-rest-1440') }));
await tryit('l3001', async () => {
  await page.mouse.move(700, 20);
  await main().locator('[data-section-id="section-project-kitchen-markdown"], [data-section-frame]').first().locator('[data-section-remove]').first().click();
  await page.waitForTimeout(900);
  return { history: await history(), toast: await toastBox(), s: await shot('c853-2a-l3001-after-remove-1440') };
});

// C85-L1-026, C85-L3-020: the removal toast's place at 1440 (remove Progress, as JC4 and c85-4b did) and dwell.
await seed('nested-projects');
await go(KITCHEN);
await tryit('toast1440', async () => {
  await page.mouse.move(700, 20);
  await page.locator('[data-section-id="section-project-kitchen-progress"]').locator('[data-section-remove]').first().click();
  await page.waitForTimeout(800);
  const t = await toastBox();
  const controls = await page.evaluate(() => [...document.querySelectorAll('main [data-section-frame] button, main [data-section-frame] input, main [data-quick-create] input, main [data-quick-create] button')].filter(e => e.offsetParent).map(e => { const r = e.getBoundingClientRect(); return { n: (e.getAttribute('aria-label') || e.innerText || e.getAttribute('placeholder') || e.tagName).trim().slice(0, 40), x: r.x, y: r.y, w: r.width, h: r.height }; }));
  const covered = controls.filter(c => overlap(t, c) && c.y < 900).map(c => c.n);
  const track = await page.locator('.project-workspace__main').boundingBox();
  const s = await shot('c853-2a-toast-1440');
  await page.mouse.move(700, 20);
  await page.waitForTimeout(12000); const at13 = !!(await toastBox());
  await page.waitForTimeout(15000); const at28 = !!(await toastBox());
  return { toast: t, trackRight: Math.round(track.x + track.width), covered, at13, at28, s };
});

// C85-L5-007, C85-L6-028: the history names while a drawer write is pending (the PATCH held for 2.5 s).
await seed('nested-projects');
await go(KITCHEN);
await tryit('l5007', async () => {
  await page.route(/\/api\/.*tasks\//, async r => { if (r.request().method() === 'GET') return r.fallback(); await new Promise(res => setTimeout(res, 2500)); await r.fallback(); });
  await page.getByRole('button', { name: 'Choose appliance finishes, open details' }).click(); await page.waitForTimeout(800);
  const drawer = page.locator('dialog[open]').first();
  const prio = drawer.getByLabel(/Priority/).first();
  const tag = await prio.evaluate(e => e.tagName);
  if (tag === 'SELECT') { const opts = await prio.locator('option').allInnerTexts(); const cur = await prio.inputValue(); const next = await prio.locator('option').evaluateAll((os, cur) => os.map(o => o.value).find(v => v && v !== cur), cur); await prio.selectOption(next); }
  else await prio.click();
  await page.waitForTimeout(400);
  const during = await history();
  const s = await shot('c853-2a-l5007-saving');
  await page.waitForTimeout(3000);
  const afterSave = await history();
  await page.unrouteAll({ behavior: 'ignoreErrors' });
  await page.keyboard.press('Escape');
  return { control: tag, during, afterSave, s };
});

// C85-L5-002: section tools at rest at 1440, light and dark: effective opacity and the painted contrast.
const painted = async ([shown, hidden]) => {
  const pixels = async b64 => { const bm = await createImageBitmap(await (await fetch('data:image/png;base64,' + b64)).blob()); const c = new OffscreenCanvas(bm.width, bm.height); const g = c.getContext('2d'); g.drawImage(bm, 0, 0); return g.getImageData(0, 0, bm.width, bm.height).data; };
  const [a, b] = [await pixels(shown), await pixels(hidden)];
  const lum = (d, i) => { const f = c => { c /= 255; return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(d[i]) + 0.7152 * f(d[i + 1]) + 0.0722 * f(d[i + 2]); };
  let best = 1; for (let i = 0; i < a.length; i += 4) { const [l1, l2] = [lum(a, i), lum(b, i)].sort((x, y) => y - x); best = Math.max(best, (l1 + 0.05) / (l2 + 0.05)); }
  return Number(best.toFixed(2));
};
for (const t of ['light', 'dark']) {
  await seed('nested-projects');
  await go('/projects/project-renovation'); await theme(t);
  await page.mouse.move(2, 2); await page.waitForTimeout(500);
  await tryit(`l5002_${t}`, async () => {
    const tools = await page.evaluate(() => [...document.querySelectorAll('.section-frame__header .tool')].filter(t => t.offsetParent).slice(0, 4).map(tool => { let a = 1; for (let n = tool.querySelector('svg') ?? tool; n; n = n.parentElement) { a *= Number(getComputedStyle(n).opacity); if (n.matches('[data-section-frame]')) break; } return { tool: tool.getAttribute('aria-label'), opacity: Number(a.toFixed(3)) }; }));
    const token = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--canvas-chrome-rest-opacity').trim());
    const tool = page.locator('.section-frame__header .tool').first();
    const shown = (await tool.screenshot()).toString('base64');
    await tool.evaluate(x => { x.querySelector('svg').style.visibility = 'hidden'; });
    const hidden = (await tool.screenshot()).toString('base64');
    await tool.evaluate(x => { x.querySelector('svg').style.visibility = ''; });
    return { token, tools, painted: await page.evaluate(painted, [shown, hidden]), s: await shot(`c853-2a-l5002-rest-${t}`) };
  });
}
await theme('light');
await tryit('console', async () => (await page.evaluate(() => 0), 'see walkd console'));
