// Slice 85.4 step 7a, the guards at `CY` (docs/roadmap/completed/85.4-close-out-fixes.md, "The re-measure"): axe through
// `AxeBuilder` (with `target-size`, as `capture.ts` runs it, reduced motion) over the cells RU, RT, RL and RP change, both
// themes, at their widths (the 320 run's light cells, and task-remove-feedback's four panels). Two walk daemons on the
// static build of `CY` (`static.mjs apps/web/dist/web/browser 4202`, `walkd.mjs --static 4202`): c854-desk (host 4369,
// ctl 5369, mouse) for 1440 and 1024, c854-touch (host 4370, ctl 5370, hasTouch) for 375 and 320. Raw output in
// apps/e2e/ux-output/walk/c854-guards/ (axe-<cell>-<theme>-<width>.json and c854-guards.json).
// Usage: node apps/e2e/ux/walk/repro/c854-guards.mjs desk|touch
import { copyFileSync, mkdirSync, readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
const which = process.argv[2];
const REPO = resolve(import.meta.dirname, '..', '..', '..', '..', '..');
const OUT = resolve(REPO, 'apps/e2e/ux-output/walk/c854-guards');
mkdirSync(OUT, { recursive: true });
const [ctl, host] = which === 'desk' ? [5369, 4369] : [5370, 4370];
const SEEDS = ['empty', 'personal-workspace', 'busy-week', 'nested-projects', 'overdue-chaos', 'agent-heavy'];
const both = ['light', 'dark'];
const cells = [];
const add = (cell, seed, route, state, themes, widths) => { for (const width of widths) for (const theme of themes) cells.push({ cell, seed, route, state, theme, width }); };
if (which === 'desk') {
  add('kitchen-remove-feedback', 'nested-projects', '/projects/project-kitchen', 'remove-feedback', both, [1440]);
  add('prototype-design', 'agent-heavy', '/prototype/design', 'default', both, [1440]);
  add('calendar', 'agent-heavy', '/calendar', 'default', both, [1440]);
  add('search', 'agent-heavy', '/search', 'default', both, [1440]);
  for (const s of SEEDS) add(`${s}-dashboard`, s, '/app', 'populated', both, [1440, 1024]);
} else {
  add('kitchen-remove-feedback', 'nested-projects', '/projects/project-kitchen', 'remove-feedback', both, [375]);
  add('kitchen-remove-feedback', 'nested-projects', '/projects/project-kitchen', 'remove-feedback', ['light'], [320]);
  add('task-remove-feedback', 'nested-projects', '/projects/project-kitchen', 'task-remove-feedback', both, [375, 320]);
  add('prototype-design', 'agent-heavy', '/prototype/design', 'default', both, [375]);
  add('prototype-design', 'agent-heavy', '/prototype/design', 'default', ['light'], [320]);
  for (const r of ['calendar', 'search']) { add(r, 'agent-heavy', `/${r}`, 'default', both, [375]); add(r, 'agent-heavy', `/${r}`, 'default', ['light'], [320]); }
  for (const s of SEEDS) add(`${s}-dashboard`, s, '/app', 'populated', both, [375]);
  add('phone-menu', 'nested-projects', '/app', 'phone-menu', both, [375]);
}
const HEIGHT = { 1440: 900, 1024: 768, 375: 812, 320: 640 };
const post = (p, b) => fetch(`http://127.0.0.1:${host}${p}`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-prototype-user': 'user-demo' }, body: JSON.stringify(b) });
const ctlPost = async (cmd, body) => (await fetch(`http://127.0.0.1:${ctl}/${cmd}`, { method: 'POST', body: JSON.stringify(body) })).json();
const results = [];
for (const c of cells) {
  await ctlPost('run', { code: "await page.goto('about:blank');" });
  await post('/prototype/seed', { seed: c.seed }); await post('/prototype/clock', { now: '2026-08-24T16:00:00.000Z' });
  const code = `
    await page.setViewportSize({ width: ${c.width}, height: ${HEIGHT[c.width]} });
    await page.emulateMedia({ colorScheme: '${c.theme}', reducedMotion: 'reduce' });
    await page.goto('http://localhost:4200${c.route}'); await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(600);
    const tap = async l => (await page.evaluate(() => matchMedia('(pointer: coarse)').matches)) ? l.tap() : l.click();
    const state = '${c.state}';
    if (state === 'remove-feedback') {
      const open = page.locator('main [data-section-item] [data-section-menu-open]').first();
      if (await open.count() && await open.isVisible()) { await tap(open); await tap(page.locator('[data-section-menu]:popover-open [data-section-menu-item="remove"]')); }
      else await page.getByRole('button', { name: /^Remove section / }).first().click();
      await page.locator('[data-toast]:popover-open').waitFor();
    }
    if (state === 'task-remove-feedback') { await tap(page.getByRole('button', { name: 'Remove task Choose appliance finishes', exact: true })); await page.locator('[data-toast]:popover-open').getByRole('button', { name: 'Open archive', exact: true }).waitFor(); }
    if (state === 'phone-menu') { await tap(page.getByRole('button', { name: 'Menu', exact: true })); await page.locator('#shell-navigation').waitFor(); }
    await page.waitForTimeout(500);
    return page.url();`;
  const run = await ctlPost('run', { code });
  const axe = await ctlPost('axe', { name: `${c.cell}-${c.theme}-${c.width}`, options: { rules: { 'target-size': { enabled: true } } } });
  const dest = `apps/e2e/ux-output/walk/c854-guards/axe-${c.cell}-${c.theme}-${c.width}.json`;
  if (axe.ok) copyFileSync(axe.file, resolve(REPO, dest));
  const v = axe.violations ?? [];
  const count = impact => v.filter(x => x.impact === impact).reduce((n, x) => n + x.nodes, 0);
  results.push({ cell: c.cell, theme: c.theme, width: c.width, state: c.state, url: run.result ?? run.error, serious: count('serious'), critical: count('critical'), moderate: count('moderate'), minor: count('minor'), violations: v.map(x => `${x.id} (${x.impact}, ${x.nodes})`), evidence: [dest], error: axe.ok ? undefined : axe.error });
  console.log(`${c.cell} ${c.theme} ${c.width}: serious ${count('serious')} critical ${count('critical')}${v.length ? ' — ' + v.map(x => `${x.id}/${x.impact}/${x.nodes}`).join(', ') : ''}${run.ok ? '' : ' RUN ERROR ' + run.error}`);
}
const file = resolve(OUT, 'c854-guards.json');
const prior = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
prior[`axe-${which}`] = results;
writeFileSync(file, JSON.stringify(prior, null, 1) + '\n');
