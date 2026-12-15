// Slice 85.3 step 2b: live re-check at CX of the records routed to Slice 85.2 that read the phone, on the touch walk
// daemon (c853-re-touch: 375x812, hasTouch, light; 320x640 where a record reads 320), plus the carried friction notes
// and 85.1's deviations 1 and 9 in emulation. Hooks from apps/e2e/comb-fixes-85-2.spec.ts. Facts only.
// Run: node apps/e2e/ux/walk/repro/c853-run.mjs 5367 4367 apps/e2e/ux/walk/repro/c853-2b-touch.js <json-out>
const KITCHEN = '/projects/project-kitchen';
const sidebar = () => page.locator('app-sidebar').first();
const more = () => page.getByRole('button', { name: /^More (project|workstream) actions$/ });
const openDrawer = async () => { await page.getByRole('button', { name: 'Menu', exact: true }).tap(); await page.locator('.side').evaluate(s => Promise.all(s.getAnimations().map(a => a.finished))); await page.waitForTimeout(200); };
const size = async (w, h) => { await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(1200); };
const overflowX = () => page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
const sectionMenuOpen = () => page.locator('[data-section-menu]:popover-open').count();
const moreOpen = () => page.locator('[data-project-more-menu]:popover-open, [role="menu"]:popover-open').count();
await persona(null);
await page.emulateMedia({ colorScheme: 'light' });

// R22 C85-W2-006 and C2 C85-W2-010 (overdue-chaos 375 light).
await seed('overdue-chaos');
await go('/projects/project-client-migration');
await tryit('w2006', async () => {
  const row = page.locator('[data-task-row]', { hasText: 'Review rejected rows' }).first();
  const rowDue = (await row.innerText()).match(/Due [^\n·]*|\d{1,2} \w{3} \d{4}/)?.[0];
  await page.getByRole('button', { name: 'Review rejected rows, open details', exact: true }).tap();
  const due = page.getByRole('textbox', { name: 'Due date', exact: true }); await due.waitFor();
  const v = await due.inputValue();
  const s = await shot('c853-2b-w2006-drawer-375');
  await page.keyboard.press('Escape');
  return { rowDue, field: v, type: await due.getAttribute('type').catch(() => null), s };
});
await go('/app');
await tryit('w2010', async () => {
  await page.locator('app-dashboard-widget-frame', { has: page.locator('[data-widget-title]:text-is("Today")') }).getByRole('link', { name: 'Export legacy records', exact: true }).first().tap();
  await page.waitForTimeout(1200);
  const a = page.locator('[data-task-arrived]');
  const pill = (await a.locator('[data-task-linked]').innerText()).trim();
  const desc = await a.locator('[data-task-title]').evaluate(e => (e.getAttribute('aria-describedby') ?? '').split(' ').map(i => document.getElementById(i)?.textContent?.trim()).join(' | '));
  return { pill, titleDescription: desc, s: await shot('c853-2b-w2010-arrived-375') };
});

// C3 C85-L3-023 (agent-heavy dark 375): the setup dialog's HTTP and stdio blocks.
await seed('agent-heavy');
await page.emulateMedia({ colorScheme: 'dark' }); await page.waitForTimeout(300);
await go('/settings/agents');
await tryit('l3023', async () => {
  await page.locator('[data-agent-connection]').first().locator('[data-agent-setup-open]').tap();
  const d = page.getByRole('dialog'); await d.waitFor(); await page.waitForTimeout(400);
  const blocks = await d.locator('pre, code').evaluateAll(es => es.map(e => { const s = getComputedStyle(e); const r = e.getBoundingClientRect(); return { tag: e.tagName, x: Math.round(r.x), w: Math.round(r.width), right: Math.round(r.right), clipped: e.scrollWidth > e.clientWidth + 1, wrap: `${s.whiteSpace} ${s.overflowWrap}`, text: e.innerText.slice(0, 50) }; }));
  const theme = await page.locator('html').getAttribute('data-theme');
  const note = (await d.locator('.agent-connect__note').innerText().catch(() => '')).trim();
  const s = await shot('c853-2b-l3023-setup-375-dark');
  await page.keyboard.press('Escape');
  return { theme, blocks, note, dialogOverflowX: await overflowX(), s };
});
await page.emulateMedia({ colorScheme: 'light' }); await page.waitForTimeout(300);

// RCL: C85-CL-01, C85-L1-012 (375 and 320): Todos, Archive and Reflections from the header card's edge.
await seed('nested-projects');
for (const [w, h] of [[375, 812], [320, 640]]) {
  await size(w, h);
  await tryit(`column${w}`, async () => {
    const out = {};
    for (const [kind, root] of [['todos', '[data-todos-page]'], ['archive', '[data-archive-page]'], ['reflections', '[data-reflections-page]']]) {
      await go(`/projects/project-renovation/pages/${kind}`);
      const hd = await page.locator('header.project-header').boundingBox(); const b = await page.locator(`${root} > :first-child`).boundingBox(); const r = await page.locator(root).boundingBox();
      out[kind] = { headerX: Math.round(hd.x), headerW: Math.round(hd.width), blockX: Math.round(b.x), width: Math.round(r.width), overflowX: await overflowX() };
    }
    out.s = await shot(`c853-2b-reflections-${w}`);
    return out;
  });
  // R10 at the phone widths: C85-L1-013 (both all).
  await tryit(`archive${w}`, async () => {
    await go('/projects/project-renovation/pages/archive');
    const items = page.locator('[data-archived-item]'); await items.first().waitFor();
    const n = await items.count(); const per = [];
    for (let i = 0; i < n; i += 1) {
      const it = items.nth(i);
      const control = it.locator('[data-archived-restore], app-restore-status-choice').first();
      const [cb, fb] = [await control.boundingBox(), await it.locator('.archived-region__identity').boundingBox()];
      per.push({ name: (await it.locator('[data-archived-name]').innerText()).trim(), controlAboveFacts: cb.y < fb.y });
    }
    return { items: n, headings: await page.locator('[data-archive-page]').getByRole('heading', { level: 2 }).count(), per, overflowX: await overflowX(), s: await shot(`c853-2b-archive-${w}`) };
  });
}
await size(375, 812);

// R11 and R12 in the phone drawer: C85-L7-001, C85-L1-014, C85-L7-002 (both all).
await seed('nested-projects');
await tryit('tree375', async () => {
  const me = await (await fetch(HOST + '/api/me', { headers: { 'x-prototype-user': 'user-demo' } })).json();
  let parent = 'project-cabinets';
  for (const level of [1, 2, 3, 4, 5]) { const r = await post('/api/projects', { workspaceId: me.workspace.id, kind: 'subproject', parentProjectId: parent, name: `Level ${level}` }); const j = await r.json(); parent = j.project?.id ?? j.id; }
  await go(`/projects/${parent}`);
  await openDrawer();
  const xs = await sidebar().evaluate(sb => Object.fromEntries([...sb.querySelectorAll('[data-nav-root], [data-nav-page], [data-nav-work]')].filter(l => l.getBoundingClientRect().width > 0).map(l => { const w = document.createTreeWalker(l, NodeFilter.SHOW_TEXT, { acceptNode: n => (n.textContent ?? '').trim() && !n.parentElement?.closest('[aria-hidden="true"]') ? 1 : 2 }); const node = w.nextNode(); const r = document.createRange(); if (node) r.selectNodeContents(node); return [(l.querySelector('.name')?.firstChild?.textContent ?? l.textContent ?? '').trim(), node ? Math.round(r.getBoundingClientRect().x) : null]; })));
  const chain = ['Kitchen', 'Cabinets', 'Level 1', 'Level 2', 'Level 3', 'Level 4', 'Level 5'];
  const steps = chain.slice(1).map((n, i) => `${n} ${xs[n] - xs[chain[i]]}`);
  const s = await shot('c853-2b-tree-depth-375');
  const up = sidebar().locator('[data-nav-up]');
  const upText = (await up.innerText()).trim(); const upName = await up.getAttribute('aria-label');
  await up.tap(); await page.waitForTimeout(500);
  const home = await sidebar().getByRole('link', { name: 'Home', exact: true }).isVisible(); const settings = await sidebar().getByRole('link', { name: 'Settings', exact: true }).isVisible();
  const s2 = await shot('c853-2b-workspace-level-375');
  await page.keyboard.press('Escape');
  return { steps, upText, upName, homeVisible: home, settingsVisible: settings, url: page.url().replace(/^https?:\/\/[^/]+/, ''), s, s2 };
});

// note-2026-12-09-002: the 320 More menu's scroll cue.
await size(320, 640);
await go(KITCHEN);
await tryit('more320', async () => {
  await more().tap(); await page.waitForTimeout(600);
  const m = await page.evaluate(() => {
    const menu = document.querySelector('[data-project-more-menu]:popover-open') ?? document.querySelector('[role="menu"]');
    if (!menu) return null; const r = menu.getBoundingClientRect(); const s = getComputedStyle(menu);
    const items = [...menu.querySelectorAll('[role="menuitem"]')].map(i => { const q = i.getBoundingClientRect(); return { t: i.innerText.trim(), top: Math.round(q.top), bottom: Math.round(q.bottom), cut: q.bottom > r.bottom + 0.5 || q.top < r.top - 0.5, hidden: q.top >= r.bottom }; });
    return { box: `${Math.round(r.x)},${Math.round(r.y)} ${Math.round(r.width)}x${Math.round(r.height)}`, scrollH: menu.scrollHeight, clientH: menu.clientHeight, overflowY: s.overflowY, shadow: s.boxShadow.slice(0, 60), maskImage: s.maskImage || s.webkitMaskImage, after: getComputedStyle(menu, '::after').content, items };
  });
  const s = await shot('c853-2b-more-320');
  await page.keyboard.press('Escape');
  return { menu: m, s };
});
await size(375, 812);

// 85.1 deviation 1: a Section button tapped while More (and while Pages) is open, at 375 touch.
await seed('nested-projects');
await go(KITCHEN);
await tryit('deviation1More', async () => {
  await more().tap(); await page.waitForTimeout(600);
  const before = await moreOpen();
  const btn = page.locator('[data-section-item]').nth(1).locator('[data-section-menu-open]');
  const bb = await btn.boundingBox();
  await btn.tap(); await page.waitForTimeout(150);
  const t150 = { more: await moreOpen(), section: await sectionMenuOpen() };
  await page.waitForTimeout(700);
  const t850 = { more: await moreOpen(), section: await sectionMenuOpen() };
  const s = await shot('c853-2b-deviation1-more-375');
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  // Under the menu? The Section button's box against More's menu box.
  return { moreOpenBefore: before, sectionButton: bb && `${Math.round(bb.x)},${Math.round(bb.y)}`, t150, t850, s };
});
await go(KITCHEN);
await tryit('deviation1MoreRetap', async () => {
  await more().tap(); await page.waitForTimeout(600);
  const btn = page.locator('[data-section-item]').nth(1).locator('[data-section-menu-open]');
  await btn.tap(); await page.waitForTimeout(900);
  const afterFirst = { more: await moreOpen(), section: await sectionMenuOpen() };
  await btn.tap(); await page.waitForTimeout(600);
  const afterSecond = { more: await moreOpen(), section: await sectionMenuOpen() };
  await page.keyboard.press('Escape');
  return { afterFirst, afterSecond };
});
await go(KITCHEN);
await tryit('deviation1Pages', async () => {
  await more().tap(); await page.waitForTimeout(400);
  await page.getByRole('menuitem', { name: /^Pages of / }).tap(); await page.waitForTimeout(700);
  const pages = await page.getByRole('dialog', { name: 'Pages' }).count();
  // Pages is a sheet at 375; a Section button not under it, if any.
  const pbox = await page.getByRole('dialog', { name: 'Pages' }).boundingBox();
  const buttons = page.locator('[data-section-item] [data-section-menu-open]'); const n = await buttons.count();
  let target = null;
  for (let i = 0; i < n; i += 1) { const b = await buttons.nth(i).boundingBox(); if (b && b.y > 0 && b.y + b.height < 812 && (b.y + b.height < pbox.y || b.y > pbox.y + pbox.height)) { target = i; break; } }
  if (target === null) { await page.keyboard.press('Escape'); return { pagesOpen: pages, pagesBox: `${Math.round(pbox.y)}+${Math.round(pbox.height)}`, note: 'no Section button outside Pages on the screen' }; }
  await buttons.nth(target).tap(); await page.waitForTimeout(900);
  const after = { pages: await page.getByRole('dialog', { name: 'Pages' }).isVisible().catch(() => false), section: await sectionMenuOpen() };
  await page.keyboard.press('Escape');
  return { pagesOpen: pages, target, after };
});

// 85.1 deviation 9: the first tap within about 700 ms of a touch resize (375x812 -> 812x375 and back), against a
// tap after 1.5 s. The target is More, whose menu opening is the reading.
await go(KITCHEN);
await tryit('deviation9', async () => {
  const runs = [];
  for (const [w, h, wait] of [[812, 375, 100], [375, 812, 100], [812, 375, 400], [375, 812, 400], [812, 375, 1500], [375, 812, 1500]]) {
    await page.setViewportSize({ width: w, height: h }); await page.waitForTimeout(wait);
    await more().tap({ timeout: 3000 }).catch(() => {}); await page.waitForTimeout(400);
    const opened = await moreOpen();
    runs.push(`${w}x${h} tap after ${wait} ms: More ${opened ? 'opened' : 'did not open'}`);
    if (opened) { await page.keyboard.press('Escape'); }
    await page.waitForTimeout(800);
  }
  // A plain button tap in the same way: the drawer's Menu button.
  return { runs, s: await shot('c853-2b-deviation9-375') };
});
await size(375, 812);
