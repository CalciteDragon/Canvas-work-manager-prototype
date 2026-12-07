// Slice 85 step 4a batch: the 12 records open by decision. Design Lab at 375 (C82-L1-003, -L2-010, -L3-006,
// -L4-007, -L5-011, -L7-008; L1-024), Calendar and Search (C82-L7-005; L7-011), the canvas's development banner
// (L6-001, L7-013), the agents page's empty state on nested-projects (L6-023, also in c85-4a-agents.js); and
// Project unavailable's words (L6-003). Desktop pointer, one page resized.
await persona(null);
await seed('agent-heavy');
await page.setViewportSize({ width: 375, height: 812 });
await go('/prototype/design');
await tryit('designLab375', async () => page.evaluate(() => { const m = document.querySelector('main'); const cols = [...(m?.querySelectorAll('section, aside, [class*=preview], [class*=specimen]') ?? [])].slice(0, 6).map(e => { const r = e.getBoundingClientRect(); return (e.className || e.tagName).toString().slice(0, 30) + ' x=' + Math.round(r.x) + ' w=' + Math.round(r.width); }); return { docOverflow: document.documentElement.scrollWidth - innerWidth, mainOverflow: m ? m.scrollWidth - m.clientWidth : null, cols }; }));
await tryit('designLabShot', () => shot('c85-4a-design-lab-375'));
await page.setViewportSize({ width: 1440, height: 900 });
await go('/calendar');
await tryit('calendar', async () => (await text()).slice(0, 300));
await go('/search');
await tryit('search', async () => (await text()).slice(0, 300));
await tryit('navEntries', async () => (await page.getByRole('navigation').first().getByRole('link').allInnerTexts()).slice(0, 6));
await seed('nested-projects');
await go('/projects/project-kitchen');
await tryit('banner', async () => { const t = await text(); return { prototypeState: /prototype\/state/.test(t), chord: /Ctrl\s*\+\s*Shift|development panel/i.test(t), flow: /Flow layout|Switch layout/i.test(t), regions: await main().getByRole('region').evaluateAll(rs => rs.map(r => r.getAttribute('aria-label'))) }; });
await go('/projects/project-renovation');
await tryit('bannerRoot', async () => { const t = await text(); return { prototypeState: /prototype\/state/.test(t), chord: /Ctrl\s*\+\s*Shift|development panel/i.test(t), flow: /Flow layout|Switch layout/i.test(t) }; });
await go('/settings/agents');
await tryit('agentsNested', async () => { const t = await text(); return { seedAdvice: /agent-heavy|seed|development panel/i.test(t), sample: t.slice(0, 260) }; });
await tryit('projectUnavailable', async () => {
  await page.route('**/api/projects/project-kitchen**', r => r.request().method() === 'GET' ? r.abort('connectionrefused') : r.fallback());
  await go('/projects/project-kitchen');
  const t = (await text()).slice(0, 400);
  await page.unroute('**/api/projects/project-kitchen**');
  return t;
});
