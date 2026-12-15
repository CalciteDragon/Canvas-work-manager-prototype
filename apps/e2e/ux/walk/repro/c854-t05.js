// Slice 85.4 step 7a guard T05 at `CY` ("Remove a section and undo removal"), as the core task counts it: nested-projects
// Kitchen at 1440 by mouse, remove the first section from its own tool, then Undo in the toast; clicks counted against
// the Gate 0 baseline (2). Run with c853-run.mjs on c854-desk; prints F.t05.
await tryit('t05', async () => {
  await page.setViewportSize({ width: 1440, height: 900 }); await page.emulateMedia({ colorScheme: 'light', reducedMotion: 'no-preference' });
  await persona(null); await seed('nested-projects'); await go('/projects/project-kitchen');
  const before = await page.locator('[data-section-item] h2').allInnerTexts();
  let clicks = 0;
  const first = page.locator('[data-section-item]').first(); await first.hover();
  await page.getByRole('button', { name: `Remove section ${before[0]}`, exact: true }).click(); clicks++;
  const t = page.locator('[data-toast]:popover-open'); await t.waitFor();
  const message = (await t.innerText()).replace(/\s+/g, ' ').trim();
  const removed = await page.locator('[data-section-item] h2').allInnerTexts();
  const s1 = await shot('c854-t05-1-removed');
  await t.getByRole('button', { name: /^Undo/ }).click(); clicks++;
  await page.waitForTimeout(1200);
  const after = await page.locator('[data-section-item] h2').allInnerTexts();
  const s2 = await shot('c854-t05-2-undone');
  const restored = JSON.stringify(after) === JSON.stringify(before);
  return { status: restored ? 'completed' : 'not-completed', clicks, keystrokes: 0, deadEnds: restored ? 0 : 1, baselineClicks: 2, message, removedCount: before.length - removed.length, before, after, evidence: [s1, s2] };
});
