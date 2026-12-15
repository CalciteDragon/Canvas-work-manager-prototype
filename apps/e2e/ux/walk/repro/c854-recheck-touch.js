// Slice 85.4 step 7b, the live re-check at `CY` on the touch walk daemon (c854-touch: host 4370, ctl 5370, 375x812
// hasTouch, light; 320x640 and dark where read), the static build of `CY` on 4202. Groups A (C85-L3-001), B
// (CO85-001), C (the Design Lab's seven records) and D at the phone (the drawer, the two pages). Facts only.
// Run: node apps/e2e/ux/walk/repro/c853-run.mjs 5370 4370 apps/e2e/ux/walk/repro/c854-recheck-touch.js <json-out>
// Helpers as c853-2a-touch.js reads them.
const history = () => page.getByRole('group', { name: 'Project history' }).getByRole('button').evaluateAll(bs => bs.map(b => { const r = b.getBoundingClientRect(); return { visible: b.innerText.replace(/\s+/g, ' ').trim(), name: b.getAttribute('aria-label') ?? b.innerText.trim(), disabled: b.disabled || b.getAttribute('aria-disabled') === 'true', w: Math.round(r.width), clipped: b.scrollWidth > b.clientWidth || [...b.querySelectorAll('*')].some(e => e.scrollWidth > e.clientWidth + 1) }; }));
const breaks = sel => page.evaluate(sel => [...document.querySelectorAll(sel)].map(el => {
  const out = []; const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  for (let n = walker.nextNode(); n; n = walker.nextNode()) {
    const re = /\S+/g; let m;
    while ((m = re.exec(n.data))) { const r = document.createRange(); r.setStart(n, m.index); r.setEnd(n, m.index + m[0].length); const tops = new Set([...r.getClientRects()].filter(q => q.width > 0).map(q => Math.round(q.top))); if (tops.size > 1) out.push(`${m[0]} (${tops.size} lines)`); }
  }
  return { el: el.className.toString().slice(0, 40), text: el.innerText.replace(/\s+/g, ' ').trim().slice(0, 60), broken: out };
}), sel);
const toast = () => page.evaluate(() => {
  const t = document.querySelector('[data-toast]:popover-open'); if (!t) return null;
  const r = t.getBoundingClientRect(); const msg = t.querySelector('.toast__message, p, span');
  const mr = msg?.getBoundingClientRect();
  return { box: { x: Math.round(r.x), y: Math.round(r.y), w: Math.round(r.width), h: Math.round(r.height) }, message: msg && { text: msg.innerText.replace(/\s+/g, ' ').trim(), w: Math.round(mr.width), h: Math.round(mr.height) }, actions: [...t.querySelectorAll('button,a')].map(b => { const q = b.getBoundingClientRect(); return `${b.getAttribute('aria-label') || b.innerText.trim()} @${Math.round(q.x)},${Math.round(q.y)} ${Math.round(q.width)}w`; }) };
});
const size = async (w, h, theme = 'light') => { await page.setViewportSize({ width: w, height: h }); await page.emulateMedia({ colorScheme: theme }); };
const sideways = () => page.evaluate(() => Math.max(document.scrollingElement.scrollWidth, document.querySelector('main')?.scrollWidth ?? 0) > innerWidth + 1);
const removeFirstSection = async () => {
  await page.locator('main [data-section-item] [data-section-menu-open]').first().tap();
  await page.locator('[data-section-menu]:popover-open [data-section-menu-item="remove"]').tap();
  await page.locator('[data-toast]:popover-open').waitFor(); await page.waitForTimeout(1200);
};
await persona(null);
// A — C85-L3-001: Undo shows its whole step on the phone.
for (const [w, h] of [[375, 812], [320, 640]]) {
  for (const theme of ['light', 'dark']) {
    await tryit(`A-${w}-${theme}`, async () => {
      await size(w, h, theme); await seed('nested-projects'); await go('/projects/project-kitchen');
      await removeFirstSection();
      const rows = await history(); const words = (await breaks('[aria-label="Project history"]')).flatMap(x => x.broken);
      const label = await page.locator('[data-history-undo] .history-control__label').evaluate(e => ({ text: e.innerText.replace(/\s+/g, ' ').trim(), overflow: getComputedStyle(e).textOverflow, clipped: e.scrollWidth > e.clientWidth + 1 }));
      return { rows, label, brokenWords: words, sideways: await sideways(), s: await shot(`c854-A-history-${theme}-${w}`) };
    });
  }
}
// B — CO85-001: the removal toast keeps whole words at 320 (a section removed, and a task, which adds Open archive).
for (const theme of ['light', 'dark']) {
  await tryit(`B-320-${theme}`, async () => {
    await size(320, 640, theme); await seed('nested-projects'); await go('/projects/project-kitchen');
    await removeFirstSection();
    const section = { toast: await toast(), brokenWords: (await breaks('[data-toast]:popover-open .toast__message, [data-toast]:popover-open p')).flatMap(x => x.broken), s: await shot(`c854-B-section-${theme}-320`) };
    await seed('nested-projects'); await go('/projects/project-kitchen');
    await page.getByRole('button', { name: 'Remove task Choose appliance finishes', exact: true }).tap();
    await page.locator('[data-toast]:popover-open').getByRole('button', { name: 'Open archive', exact: true }).waitFor(); await page.waitForTimeout(800);
    const task = { toast: await toast(), brokenWords: (await breaks('[data-toast]:popover-open .toast__message, [data-toast]:popover-open p')).flatMap(x => x.broken), sideways: await sideways(), s: await shot(`c854-B-task-${theme}-320`) };
    return { section, task };
  });
}
// C — the Design Lab at phone width (L1-024 and its six C82 records): main's scroll width, the specimen headings' start,
// Go to specimens, and a knob driving a specimen.
for (const [w, h] of [[375, 812], [320, 640]]) {
  await tryit(`C-${w}`, async () => {
    await size(w, h); await seed('agent-heavy'); await go('/prototype/design');
    const main = await page.evaluate(() => { const m = document.querySelector('main'); return { scrollWidth: m.scrollWidth, clientWidth: m.clientWidth, doc: document.scrollingElement.scrollWidth }; });
    const headings = await page.evaluate(() => [...document.querySelectorAll('.design-lab__catalogue [data-panel] :is(h2,h3)')].filter(e => e.getBoundingClientRect().width > 1 && e.checkVisibility()).map(e => Math.round(e.getBoundingClientRect().left)));
    const past = await page.evaluate(() => [...document.querySelectorAll('.design-lab__catalogue [data-panel]')].filter(p => p.getBoundingClientRect().right > innerWidth + 0.5).length);
    const link = page.getByRole('link', { name: 'Go to specimens', exact: true });
    const linkBox = await link.boundingBox();
    await link.tap(); await page.waitForTimeout(800);
    const afterLink = { url: page.url().replace(/^https?:\/\/[^/]+/, ''), focus: await active(), catalogueTop: Math.round((await page.locator('.design-lab__catalogue').boundingBox()).y) };
    const card = page.locator('.design-lab__catalogue [data-panel]').first();
    const r0 = await card.evaluate(e => getComputedStyle(e).borderTopLeftRadius);
    await page.locator('#design-lab-radius').fill('2'); await page.waitForTimeout(400);
    const r1 = await card.evaluate(e => getComputedStyle(e).borderTopLeftRadius);
    return { main, headingsMinX: Math.min(...headings), headingsMaxX: Math.max(...headings), headings: headings.length, panelsPastViewport: past, linkInFirstScreen: !!linkBox && linkBox.y + linkBox.height <= h, afterLink, knob: { before: r0, after: r1 }, sideways: await sideways(), s: await shot(`c854-C-lab-${w}`) };
  });
}
// D at the phone: the drawer lists neither Calendar nor Search; the two pages in plain words, Go to Home, nothing current.
await tryit('D-375', async () => {
  await size(375, 812); await seed('agent-heavy'); await go('/app');
  await page.getByRole('button', { name: 'Menu', exact: true }).tap(); await page.locator('#shell-navigation').waitFor();
  const drawer = await page.locator('#shell-navigation').innerText();
  const s0 = await shot('c854-D-drawer-375');
  const pages = {};
  for (const r of ['/calendar', '/search']) {
    await go(r);
    const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ').trim();
    await page.getByRole('button', { name: 'Menu', exact: true }).tap(); await page.locator('#shell-navigation').waitFor();
    const current = await page.locator('#shell-navigation').evaluate(n => ({ ariaCurrent: n.querySelectorAll('[aria-current]').length, active: n.querySelectorAll('.active').length }));
    const s = await shot(`c854-D-${r.slice(1)}-375-drawer`);
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    await go(r);
    await page.getByRole('link', { name: 'Go to Home' }).tap(); await page.waitForTimeout(800);
    pages[r] = { text, mentionsSliceOrSection: /Slice \d|§\d/.test(text), current, goHome: page.url().replace(/^https?:\/\/[^/]+/, ''), s };
  }
  return { drawerListsCalendar: /Calendar/.test(drawer), drawerListsSearch: /Search/.test(drawer), drawer: drawer.replace(/\s+/g, ' ').slice(0, 300), s0, pages };
});
