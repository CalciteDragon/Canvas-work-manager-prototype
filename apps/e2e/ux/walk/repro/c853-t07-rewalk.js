// Slice 85.3 step 1: the T07 keyboard re-walk ("Place a shortcut on Work", nested-projects, Kitchen), as W3 walked
// it at C85 (comb-85/walkthroughs/w3.json: keyboard only), on whichever walk daemon runs it (dark 1440x900, or light
// 375x812 without touch). Keyboard only from Kitchen's route: Tab to "Add a section", Enter; Tab to Shortcut,
// Enter; W3's dead-end probe (Tab to the first Add, Tab to its Preview, Shift+Tab must return to that Add); the full
// forward order (every Add and Preview, Back, Cancel, then round to Section) and back; then Tab to a later source's
// Add and Enter, which must place it with focus on the frame and its top below the top bar. A dead end is a step
// where the walker's next key leaves them lost: the dialog closes with nothing placed, focus leaves the dialog, a
// source's Add cannot be reached, or the order breaks. Run with c853-run.mjs; prints F.t07.
const label = name => name.replace(/[^a-z0-9]+/gi, '-').toLowerCase();
const dlg = () => page.locator('[data-section-create-dialog]');
const nameOf = () => page.evaluate(() => {
  const e = document.activeElement;
  return e && e !== document.body ? (e.getAttribute('aria-label') || (e.textContent ?? '').replace(/\s+/g, ' ').trim()).slice(0, 80) : null;
});
const inDialog = () => page.evaluate(() => !!document.activeElement?.closest('[data-section-create-dialog]'));
await tryit('t07', async () => {
  const theme = await page.evaluate(() => matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  const viewport = page.viewportSize();
  const tag = `c853-t07-${theme}-${viewport.width}`;
  const steps = [];
  let keys = 0, deadEnds = 0, n = 0;
  const press = async k => { await page.keyboard.press(k); keys++; await page.waitForTimeout(60); };
  const step = async (expect, action, observed, mismatch, dead = false) => {
    if (dead) deadEnds++;
    steps.push({ expect, action, observed, mismatch, deadEnd: dead, evidence: await shot(`${tag}-${String(++n).padStart(2, '0')}-${label(expect).slice(0, 30)}`) });
  };

  await seed('nested-projects');
  await go('/projects/project-kitchen');
  await page.locator('[data-section-frame]').first().waitFor();
  const frames0 = await page.locator('[data-shortcut-id]').count();

  // 1. Tab from the top of Kitchen to "Add a section".
  let tabs = 0;
  while (tabs < 150 && (await nameOf()) !== 'Add a section') { await press('Tab'); tabs++; }
  const reached = (await nameOf()) === 'Add a section';
  await step('Tab reaches Add a section', `Tab x${tabs}`, `focus: ${await nameOf()}`, !reached, !reached);
  if (!reached) return { theme, viewport: `${viewport.width}x${viewport.height}`, keys, deadEnds, completed: false, steps };
  await press('Enter');
  await dlg().waitFor({ state: 'visible' });

  // 2. Tab to the Section/Shortcut choice's Shortcut, Enter.
  let t2 = 0;
  while (t2 < 10 && (await nameOf()) !== 'Shortcut') { await press('Tab'); t2++; }
  const onShortcut = (await nameOf()) === 'Shortcut';
  await step('Enter opens the dialog; Tab reaches Shortcut', `Enter, Tab x${t2}`, `focus: ${await nameOf()}`, !onShortcut, !onShortcut);
  await press('Enter');
  await dlg().locator('[data-shortcut-add]').first().waitFor();
  const options = dlg().locator('[data-shortcut-source-option]');
  const expected = [];
  const adds = [];
  for (let i = 0; i < await options.count(); i++) {
    const add = options.nth(i).locator('[data-shortcut-add]');
    if (await add.isEnabled()) { const a = await add.getAttribute('aria-label'); expected.push(a); adds.push(a); }
    expected.push(await options.nth(i).locator('summary').getAttribute('aria-label'));
  }
  expected.push('Back', 'Cancel');
  await step('Enter shows the sources', 'Enter', `${await options.count()} sources, ${adds.length} enabled Add; focus: ${await nameOf()}`, false);

  // 3. W3's probe: Tab to the first Add, Tab to its Preview, Shift+Tab back to that Add.
  await press('Tab'); const p1 = await nameOf();
  await press('Tab'); const p2 = await nameOf();
  await press('Shift+Tab'); const p3 = await nameOf();
  const probeOk = p1 === expected[0] && p2 === expected[1] && p3 === expected[0] && await dlg().isVisible();
  await step('Shift+Tab from Preview returns to its Add (W3\'s dead end at C85)', 'Tab, Tab, Shift+Tab', `${p1} -> ${p2} -> ${p3}`, !probeOk, !probeOk);

  // 4. The full order forward from the first Add, then round to Section, then back.
  const forward = [p3];
  for (let i = 1; i < expected.length; i++) { await press('Tab'); forward.push(await nameOf()); }
  await press('Tab'); const wrapped = await nameOf();
  const forwardOk = JSON.stringify(forward) === JSON.stringify(expected) && wrapped === 'Section' && await inDialog();
  await step('Tab walks every Add and Preview, Back, Cancel, then Section', `Tab x${expected.length}`, `${forward.join(' | ')} | ${wrapped}`, !forwardOk, !forwardOk);
  const back = [];
  for (let i = 0; i < expected.length; i++) { await press('Shift+Tab'); back.push(await nameOf()); }
  const backOk = JSON.stringify(back) === JSON.stringify([...expected].reverse()) && await dlg().isVisible() && await inDialog();
  await step('Shift+Tab walks back one stop at a time, Cancel not activated', `Shift+Tab x${expected.length}`, back.join(' | '), !backOk, !backOk);

  // 5. Tab to a later source's Add (the third enabled, or the last), Enter places it.
  const target = adds[Math.min(2, adds.length - 1)];
  let t5 = 0;
  while (t5 < expected.length && (await nameOf()) !== target) { await press('Tab'); t5++; }
  const onTarget = (await nameOf()) === target;
  await press('Enter');
  await dlg().waitFor({ state: 'hidden' }).catch(() => {});
  await page.waitForTimeout(400);
  const closed = !(await dlg().isVisible());
  const placed = page.locator('[data-shortcut-id]').filter({ has: page.locator(':focus') });
  const placedCount = await placed.count();
  const frames1 = await page.locator('[data-shortcut-id]').count();
  let clearance = null;
  if (placedCount === 1) {
    const s = await page.locator('main.workspace').boundingBox();
    const f = await placed.boundingBox();
    clearance = s && f ? Math.round(f.y - s.y) : null;
  }
  const placeOk = onTarget && closed && placedCount === 1 && frames1 === frames0 + 1;
  await step(`Tab to ${target}, Enter places it with focus on the frame`, `Tab x${t5}, Enter`, `dialog closed: ${closed}; focused frame: ${placedCount}; shortcut frames ${frames0} -> ${frames1}; focus: ${await nameOf()}; frame top ${clearance}px below the scroller top`, !placeOk, !placeOk);

  return { theme, viewport: `${viewport.width}x${viewport.height}`, keys, deadEnds, completed: placeOk, sources: adds.length, placed: target, frameTopClearancePx: clearance, steps };
});
