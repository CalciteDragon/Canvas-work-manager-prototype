// Slice 85 step 4b (1440 light daemon c85-repro4b): after briefs/t12-setup.js on busy-week /projects/project-launch,
// the Task List frame's controls during the read failure (C85-W3-009). No seed: it reads the state t12-setup left.
const frame = page.locator('[data-section-frame][data-section-type="task-list"]').first();
await tryit('t12', async () => {
  const order = await frame.evaluate(f => [...f.querySelectorAll('input, button, summary, [role=alert]')].filter(e => e.getBoundingClientRect().width > 0).map(e => `${e.getAttribute('role') === 'alert' ? 'ALERT ' + e.innerText.trim().slice(0, 40) : e.tagName + ' ' + (e.getAttribute('aria-label') ?? e.innerText ?? '').trim().slice(0, 30)}${e.disabled ? ' (disabled)' : ''}`));
  return { order, s: await shot('c85-4b-t12-failure') };
});
