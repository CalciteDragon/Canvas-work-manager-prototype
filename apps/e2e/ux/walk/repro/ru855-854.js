// Slices 85.4 and 85.5 combined real use, 85.4's areas on the touch daemon at its current size (375 or 320): the
// history row after real writes in busy-week and agent-heavy, a task removed and undone from the toast, the Design
// Lab (Go to specimens, a knob), and Calendar and Search looked for in the drawer and typed. Facts only.
const V = page.viewportSize(); const tag = `${V.width}x${V.height}`;
const sideways = () => page.evaluate(() => document.scrollingElement.scrollWidth > innerWidth + 1);
await go('/app');
for (const s of ['busy-week', 'agent-heavy']) {
  await tryit(`${s}`, async () => {
    await seed(s); await go('/app');
    await page.getByRole('button', { name: 'Menu', exact: true }).tap(); await settle(500);
    const drawer = page.locator('nav').filter({ has: page.getByRole('link') }).last();
    const entries = await page.getByRole('navigation').last().getByRole('link').evaluateAll(ls => ls.map(l => l.innerText.replace(/\s+/g, ' ').trim()).slice(0, 30));
    const projLink = page.getByRole('navigation').last().getByRole('link').filter({ hasNotText: /^(Home|Settings|AI & Agents|Archived projects|Todos|Archive|Reflections)$/ }).first();
    const name = (await projLink.innerText()).trim(); await projLink.tap(); await settle(900);
    const l = await layout();
    // A task removed and undone from the toast, if the page has a Task List with a task.
    let taskRemove = null;
    const rm = page.getByRole('button', { name: /^Remove task / }).first();
    if (await rm.count()) {
      const label = await rm.getAttribute('aria-label'); await rm.scrollIntoViewIfNeeded(); await rm.tap(); await settle(1200);
      const t = await toast(); const tb = (await breaks('[data-toast]:popover-open')).flatMap(w => w.broken);
      const h = await history(); const hb = (await breaks('[aria-label="Project history"]')).flatMap(w => w.broken);
      const sh = await shot(`ru855-854-${tag}-${s}-task-removed`);
      const u = page.locator('[data-toast]:popover-open').getByRole('button', { name: /^Undo/ });
      if (await u.count()) { await u.tap(); await settle(1200); }
      taskRemove = { label, toast: t, toastBroken: tb, history: h, historyBroken: hb, restored: (await page.getByRole('button', { name: label }).count()) === 1, after: await historyRow(), sh };
    }
    return { entries, calendarOrSearch: entries.filter(e => /Calendar|Search/.test(e)), opened: name, layout: { mode: l.mode, picker: l.picker, handles: l.handles, sideways: l.sideways, n: l.items.length }, taskRemove };
  });
}
await tryit('lab', async () => {
  await go('/prototype/design'); await settle(600);
  const link = page.getByRole('link', { name: 'Go to specimens', exact: true });
  const linkShown = await link.isVisible();
  let after = null;
  if (linkShown) { await link.tap(); await settle(800); after = { url: page.url().replace(/^.*?\/prototype/, '/prototype'), focus: await active(), firstPanelTop: Math.round((await page.locator('.design-lab__catalogue [data-panel]').first().boundingBox()).y) }; }
  const knob = page.locator('#design-lab-radius'); await knob.scrollIntoViewIfNeeded(); await knob.fill('2'); await settle(400);
  const radius = await page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue('--radius-card') || null);
  return { linkShown, after, radius, sideways: await sideways(), s: await shot(`ru855-854-${tag}-lab`) };
});
for (const route of ['/calendar', '/search']) {
  await tryit(route.slice(1), async () => {
    await go(route); await settle(500);
    const text = (await page.locator('main').innerText()).replace(/\s+/g, ' ').trim().slice(0, 200);
    const focus = await active();
    await page.getByRole('button', { name: 'Menu', exact: true }).tap(); await settle(500);
    const current = await page.locator('[aria-current], nav .active').count();
    await page.keyboard.press('Escape'); await page.touchscreen.tap(V.width - 10, V.height / 2); await settle(400);
    const home = page.getByRole('link', { name: 'Go to Home' });
    let led = null; if (await home.count()) { await home.tap(); await settle(800); led = page.url().replace(/^https?:\/\/[^/]+/, ''); }
    return { text, focus, currentMarked: current, goHome: led, sideways: await sideways() };
  });
}
