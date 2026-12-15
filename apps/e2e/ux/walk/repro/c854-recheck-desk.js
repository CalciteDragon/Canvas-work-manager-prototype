// Slice 85.4 step 7b, the live re-check at `CY` on the desk walk daemon (c854-desk: host 4369, ctl 5369, 1440x900
// mouse, dark; light where read), the static build of `CY` on 4202. Group D at 1440: the sidebar's top level, the two
// pages by URL and by in-app navigation, Go to Home, nothing current. Facts only.
// Run: node apps/e2e/ux/walk/repro/c853-run.mjs 5369 4369 apps/e2e/ux/walk/repro/c854-recheck-desk.js <json-out>
await persona(null);
for (const theme of ['light', 'dark']) {
  await tryit(`D-1440-${theme}`, async () => {
    await page.setViewportSize({ width: 1440, height: 900 }); await page.emulateMedia({ colorScheme: theme });
    await seed('agent-heavy'); await go('/app');
    const nav = page.locator('nav.sidebar');
    const top = await nav.getByRole('link').evaluateAll(ls => ls.map(l => l.innerText.replace(/\s+/g, ' ').trim()));
    const s0 = await shot(`c854-D-sidebar-1440-${theme}`);
    const pages = {};
    for (const r of ['/calendar', '/search']) {
      await go(r);
      const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ').trim();
      const h1 = await page.getByRole('heading', { level: 1 }).innerText();
      const current = await nav.evaluate(n => ({ ariaCurrent: n.querySelectorAll('[aria-current]').length, active: n.querySelectorAll('.active').length }));
      const title = await page.title();
      const s = await shot(`c854-D-${r.slice(1)}-1440-${theme}`);
      await page.getByRole('link', { name: 'Go to Home' }).click(); await page.waitForTimeout(800);
      const home = page.url().replace(/^https?:\/\/[^/]+/, '');
      // In-app: from Home, the route is reached by a typed URL only; a back navigation returns to the page with route focus on its h1.
      await page.goBack(); await page.waitForTimeout(800);
      const focusAfterBack = await active();
      pages[r] = { h1, text, mentionsSliceOrSection: /Slice \d|§\d/.test(text), current, title, goHome: home, focusAfterBack, s };
    }
    return { sidebarLinks: top, listsCalendar: top.some(t => /Calendar/.test(t)), listsSearch: top.some(t => /Search/.test(t)), s0, pages };
  });
}
