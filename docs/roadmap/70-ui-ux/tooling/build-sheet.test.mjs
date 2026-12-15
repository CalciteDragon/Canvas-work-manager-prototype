import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, mkdir, writeFile, readFile, rm, access } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const builder = join(dirname(fileURLToPath(import.meta.url)), 'build-sheet.mjs');

test('profile 80 fails without its runtime evidence: a dropped rig does not pass', async t => {
  const f = await fixture(t);
  const result = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '80'], { encoding: 'utf8' });
  assert.notEqual(result.status, 0);
  assert.match(await readFile(join(f.dirs[2], 'report.json'), 'utf8'), /cascading-archive-verification\.json missing/);
});

// Profile 81: the navigation and header regions must change, the content below them keeps its census.
const nav81Aria = ({ nav = '- link "Home renovation"', header = '- heading "Website launch" [level=1]\n  - button "More project actions"', content = '- region "Task List":\n    - heading "Task List" [level=2]' } = {}) =>
  `- banner:\n  - text: Canvas Work Manager\n- navigation "Workspace":\n  ${nav}\n- main:\n  ${header}\n  ${content}\n`;
const NAV81_TASKS = { T01: [2, 16], T02: [3, 19], T03: [10, 38], T04: [1, 0], T05: [2, 0], T06: [2, 16], T07: [3, 0], T08: [3, 0], T09: [1, 0], T11: [1, 0], T12: [1, 0] };
const nav81Tasks = (edit = {}) => [...Object.entries(NAV81_TASKS).map(([id, [clicks, keystrokes]]) => ({ id, status: 'completed', clicks, keystrokes, deadEnds: 0, steps: [], ...edit[id] })), { id: 'T10', status: 'blocked', clicks: 0, keystrokes: 0, deadEnds: 1, steps: [{ action: 'Find Connect agent control', status: 'blocked' }] }];
const nav81Entry = (context, theme, width, extra = {}) => ({ context, theme, width, screenshot: 'shot.png', consoleErrors: [], axe: { violations: [] }, overflow: { document: width, viewport: width },
  current: { name: { cabinets: 'Cabinets', 'deep-tree': 'Level 5', 'legacy-shelving': 'Legacy shelving Archived' }[context] ?? 'Kitchen', border: 'solid', outline: 'none' },
  navigation: { visible: true, text: 'Home renovation Legacy attic Pages of Home renovation… Add workstream' }, header: { text: 'Home renovation Kitchen Level 4' },
  lift: { text: 'Inside Kitchen Reflections Pages of Home renovation… Add workstream' }, location: null, focus: null, ...extra });
const nav81Contexts = (afterOnly = true) => {
  const P = [['light', 1440], ['dark', 375]];
  const rows = [['kitchen', P], ['cabinets', P], ['kitchen-menu-open', [['dark', 375]]], ['add-workstream-kitchen', P], ['page-settings-open', P], ['legacy-shelving', P], ['forced-colours-kitchen', P]];
  const only = [['deep-tree', P], ['skip-link-focused', P, { focus: 'Skip to content' }], ['edit-project-menu-open', P, { focus: 'Pages of Home renovation…' }], ['all-projects-level', P, { current: null, location: 'Home renovation' }], ['drawer-dismiss-focused', [['dark', 375]], { focus: 'Close navigation' }]];
  return [...rows, ...(afterOnly ? only : [])].flatMap(([context, views, extra]) => views.map(([theme, width]) => nav81Entry(context, theme, width, extra)));
};
async function nav81Sheet(t, { before = {}, after = {}, route, state, width, tasks = nav81Tasks(), beforeTasks = nav81Tasks(), contexts = nav81Contexts(), skip = [], afterAria } = {}) {
  const f = await fixture(t);
  const cell = { ...f.cell, ...(route ? { route } : {}), ...(state ? { state } : {}), ...(width ? { id: `busy-week-project-dark-${width}`, viewport: { width, height: 812 } } : {}), artifacts: { ...f.cell.artifacts, tree: skip.includes('tree') ? undefined : 'tree.aria.yml' } };
  for (const phase of [0, 1]) {
    await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [cell] });
    await writeFile(join(f.dirs[phase], 'tree.aria.yml'), phase && afterAria ? afterAria : nav81Aria(phase ? { nav: '- button "All projects"', header: '- navigation "Breadcrumb":\n  - heading "Website launch" [level=1]\n  - button "More project actions"', ...after } : before));
  }
  if (!skip.includes('beforeTasks')) await f.json(0, 'navigation-tree-verification.json', { commit: 'before', before: true, tasks: beforeTasks });
  await f.json(0, 'navigation-tree-contexts.json', { commit: 'before', before: true, entries: nav81Contexts(false) });
  if (!skip.includes('tasks')) await f.json(1, 'navigation-tree-verification.json', { commit: 'after', before: false, tasks });
  if (!skip.includes('contexts')) await f.json(1, 'navigation-tree-contexts.json', { commit: 'after', before: false, entries: contexts });
  const result = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '81'], { encoding: 'utf8' });
  return { result, report: await readFile(join(f.dirs[2], 'report.json'), 'utf8'), dirs: f.dirs };
}

test('profile 81 passes changed navigation and header with the content census kept, and lists T08’s accepted +1', async t => {
  const { result, report } = await nav81Sheet(t, { tasks: nav81Tasks({ T02: { clicks: 3 }, T08: { clicks: 4 } }) });
  assert.equal(result.status, 0, report);
  assert.match(report, /"T08"[^}]*\+1 accepted with the pick/);
});

test('profile 81 fails without its runtime evidence or its core tasks', async t => {
  for (const skip of ['contexts', 'tasks']) {
    const { result, report } = await nav81Sheet(t, { skip: [skip] });
    assert.notEqual(result.status, 0, skip);
    assert.match(report, new RegExp(`navigation-tree-${skip === 'tasks' ? 'verification' : 'contexts'}\\.json missing`));
  }
});

test('profile 81 fails when the navigation or a project header does not change', async t => {
  const same = await nav81Sheet(t, { after: { nav: '- link "Home renovation"' } });
  assert.notEqual(same.result.status, 0);
  assert.match(same.report, /navigation region unchanged/);
  const header = await nav81Sheet(t, { after: { header: '- heading "Website launch" [level=1]\n  - button "More project actions"' } });
  assert.notEqual(header.result.status, 0);
  assert.match(header.report, /project header unchanged/);
});

test('profile 81 fails an unlisted content census change and lists the plan’s expected ones', async t => {
  const moved = await nav81Sheet(t, { after: { content: '- region "Checklist":\n    - heading "Task List" [level=2]' } });
  assert.notEqual(moved.result.status, 0);
  assert.match(moved.report, /content census changed/);
  const dashboard = await nav81Sheet(t, { route: '/app', before: { header: '- heading "Home" [level=1]', content: '- main:\n    - heading "Today" [level=2]' }, after: { header: '- heading "Home" [level=1]', content: '- region "Home":\n    - heading "Today" [level=2]' } });
  assert.equal(dashboard.result.status, 0, dashboard.report);
  assert.match(dashboard.report, /main → section/);
});

test('profile 81 checks the drawer’s navigation when it is open, and fails a missing landmark, snapshot or before run', async t => {
  const drawer = nav => `- dialog "Navigation":\n  - navigation "Workspace":\n    ${nav}\n- main:\n  - heading "Website launch" [level=1]\n  - button "More project actions"\n  - region "Task List":\n      - heading "Task List" [level=2]\n`;
  const open = await nav81Sheet(t, { width: 375, state: 'phone-menu', afterAria: drawer('- link "Home renovation"') });
  assert.notEqual(open.result.status, 0);
  assert.match(open.report, /navigation region unchanged/);
  const missing = await nav81Sheet(t, { afterAria: nav81Aria().replace(/- navigation "Workspace":\n.*\n/, '') });
  assert.notEqual(missing.result.status, 0);
  assert.match(missing.report, /navigation region missing/);
  for (const [options, reason] of [[{ skip: ['tree'] }, /ARIA snapshot missing/], [{ skip: ['beforeTasks'] }, /before navigation-tree-verification\.json missing/], [{ beforeTasks: nav81Tasks({ T05: { clicks: 3 } }) }, /T05: the before run differs from step 0/]]) {
    const { result, report } = await nav81Sheet(t, options);
    assert.notEqual(result.status, 0, String(reason));
    assert.match(report, reason);
  }
});

test('profile 81 refuses a task above its baseline, a changed baseline and a failed context check', async t => {
  for (const [options, reason] of [
    [{ tasks: nav81Tasks({ T03: { clicks: 11 } }) }, /T03 is above its baseline/],
    [{ tasks: nav81Tasks({ T08: { clicks: 5 } }) }, /T08 is above its baseline/],
    [{ contexts: nav81Contexts().map(e => e.context === 'all-projects-level' ? { ...e, location: null } : e) }, /all-projects-level[\s\S]*?context check failed/],
    [{ contexts: nav81Contexts().filter(e => e.context !== 'deep-tree') }, /deep-tree[\s\S]*?context missing/],
    [{ contexts: nav81Contexts().map(e => e.context === 'kitchen' ? { ...e, axe: { violations: [{ id: 'color-contrast', nodes: [['app-sidebar', 'a']] }] } } : e) }, /kitchen\|light\|1440[\s\S]*?axe color-contrast/],
  ]) {
    const { result, report } = await nav81Sheet(t, options);
    assert.notEqual(result.status, 0, String(reason));
    assert.match(report, reason);
  }
});

// Profile 82.1: every matrix cell held, the four contexts paired, and the core tasks at their step 0 counts.
const COMB_TASKS = { ...NAV81_TASKS, T08: [4, 0] };
const combTasks = (edit = {}) => nav81Tasks(Object.fromEntries(Object.entries(COMB_TASKS).map(([id, [clicks, keystrokes]]) => [id, { clicks, keystrokes, ...edit[id] }])));
const combEntry = (context, theme, width, after) => ({ context, theme, width, screenshot: `comb-fixes-${context}-${theme}-${width}.png`, consoleErrors: [], axe: { violations: [] }, overflow: { document: width, viewport: width }, url: '/projects/x?task=t#section-s',
  ...(!after ? { focus: { name: 'Task List', tag: 'H2' }, arrived: null, status: [], dueDate: context === 'due-date-partial' ? { value: '0202-09-04', invalid: null, describedBy: null } : null, rows: [] }
    : context === 'task-arrival' ? { focus: { name: 'Notify stakeholders, open details', tag: 'BUTTON' }, arrived: { name: 'Notify stakeholders', box: { inView: true } }, status: [] }
    : context === 'task-arrival-missing' ? { focus: { name: 'Task List', tag: 'H2' }, arrived: null, status: ['The task this link points at isn’t in this list any more.'] }
    : context === 'task-arrival-read-only' ? { focus: { name: 'Linked: Choose appliance finishes', tag: 'SPAN' }, arrived: { name: 'Linked: Choose appliance finishes', box: { inView: true } }, status: [] }
    : { focus: { name: '', tag: 'INPUT' }, arrived: null, status: [], dueDate: { value: '', invalid: 'true', describedBy: 'task-due-date-error-t' }, rows: ['Review rejected rows Due 2026-08-20'] }) });
const combContexts = after => ['task-arrival', 'task-arrival-missing', 'task-arrival-read-only', 'due-date-partial'].flatMap(context => [['light', 1440], ['dark', 375]].map(([theme, width]) => combEntry(context, theme, width, after)));
async function combSheet(t, { contexts = combContexts(true), tasks = combTasks(), beforeTasks = combTasks(), moved = false, skip = [] } = {}) {
  const f = await fixture(t);
  for (const phase of [0, 1]) await f.json(phase, 'layout.json', { ...f.layout, immutable: [], planes: [{ ...f.layout.planes[0], y: phase && moved ? 6 : 0 }] });
  await f.json(0, 'comb-fixes-contexts.json', { commit: 'before', before: true, entries: combContexts(false) });
  await f.json(0, 'comb-fixes-verification.json', { commit: 'before', before: true, tasks: beforeTasks });
  for (const e of [...combContexts(false), ...contexts]) for (const phase of [0, 1]) await writeFile(join(f.dirs[phase], e.screenshot), 'context image');
  if (!skip.includes('contexts')) await f.json(1, 'comb-fixes-contexts.json', { commit: 'after', before: false, entries: contexts });
  if (!skip.includes('tasks')) await f.json(1, 'comb-fixes-verification.json', { commit: 'after', before: false, tasks });
  const result = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '82.1'], { encoding: 'utf8' });
  return { result, dirs: f.dirs, report: await readFile(join(f.dirs[2], 'report.json'), 'utf8').catch(() => result.stderr) };
}

test('profile 82.1 accepts held matrix cells, the four context pairs and the step 0 task counts', async t => {
  const { result, report, dirs } = await combSheet(t);
  assert.equal(result.status, 0, report);
  const html = await readFile(join(dirs[2], 'index.html'), 'utf8');
  assert.match(html, /<title>Slice 82\.1 · Comb fixes · Gate 2<\/title>/);
  for (const context of ['task-arrival', 'task-arrival-missing', 'task-arrival-read-only', 'due-date-partial']) assert.ok(html.includes(`after-comb-fixes-${context}-light-1440.png`), context);
  assert.doesNotMatch(html, /Missing evidence/);
});

test('profile 82.1 fails a moved matrix cell, missing evidence, a failed context check and a costlier task', async t => {
  const swap = (context, edit) => combContexts(true).map(e => e.context === context ? { ...e, ...edit } : e);
  for (const [options, reason] of [
    [{ moved: true }, /"changes"/],
    [{ skip: ['contexts'] }, /comb-fixes-contexts\.json missing/],
    [{ skip: ['tasks'] }, /comb-fixes-verification\.json missing/],
    [{ contexts: swap('task-arrival', { arrived: null }) }, /task-arrival\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('task-arrival-missing', { status: [] }) }, /task-arrival-missing\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('due-date-partial', { dueDate: { value: '0202-09-04', invalid: null } }) }, /due-date-partial\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('task-arrival-read-only', { axe: { violations: [{ id: 'aria-hidden-focus', nodes: [['[data-task-arrived]', 'span']] }] } }) }, /axe aria-hidden-focus on this slice’s nodes/],
    [{ contexts: combContexts(true).filter(e => e.context !== 'due-date-partial') }, /due-date-partial\|light\|1440[\s\S]*?context missing/],
    [{ tasks: combTasks({ T11: { clicks: 2 } }) }, /T11 is above its baseline/],
    [{ beforeTasks: combTasks({ T04: { clicks: 2 } }) }, /T04: the before run differs from step 0/],
  ]) {
    const { result, report } = await combSheet(t, options);
    assert.notEqual(result.status, 0, String(reason));
    assert.match(report, reason);
  }
});

// Profile 82.2: the six contexts paired and checked, Must change cells reported, every other cell held.
const comb2Entry = (context, theme, width, after) => {
  const base = { context, theme, width, screenshot: `comb-fixes-2-${context}-${theme}-${width}.png`, consoleErrors: [], axe: { violations: [] }, overflow: { document: width, viewport: width },
    focus: { name: '', tag: 'BODY' }, skipLink: { background: 'rgba(0, 0, 0, 0.07)', opacity: 1 }, pressed: [], undo: [{ name: 'Nothing to undo', busy: null }], failures: [], confirm: null, rows: [] };
  if (!after) return base;
  return { ...base, ...({
    'skip-link-focused': { focus: { name: 'Skip to content', tag: 'A' }, skipLink: { background: 'color(srgb 0.1 0.1 0.1)', opacity: 1 } },
    'progress-focused': { focus: { name: 'Weighted', tag: 'BUTTON' }, pressed: [{ name: 'Count', focused: false, paint: { boxShadow: 'rgba(18, 22, 32, 0.72) 0px 0px 0px 2px inset' } }] },
    'row-failure': { failures: [{ sentence: 'Couldn’t complete “Run launch QA”.', buttons: ['Try again', 'Details'] }] },
    'task-list-partial': { failures: [{ sentence: 'Your new tasks are saved. The rest of this list didn’t load.', buttons: ['Try again'] }], rows: ['Quote deadline'] },
    'history-pending': { undo: [{ name: 'Undoing…', busy: 'true' }] },
    'archive-confirm-changed': { confirm: { status: ['This list changed while it was open. It now has 2 workstreams.'], buttons: [
      { name: 'Cancel', box: { left: 400, right: 476, top: 500, bottom: 540 } }, { name: 'Archive all', box: { left: 488, right: 589, top: 500, bottom: 540 } }] } },
  })[context] };
};
const COMB2 = ['skip-link-focused', 'progress-focused', 'row-failure', 'task-list-partial', 'history-pending', 'archive-confirm-changed'];
const comb2Contexts = after => COMB2.flatMap(context => [['light', 1440], ['dark', 375]].map(([theme, width]) => comb2Entry(context, theme, width, after)));
async function comb2Sheet(t, { contexts = comb2Contexts(true), tasks = combTasks(), moved = false, cellId = 'busy-week-project-dark-1440', width = 1440, texts = ['Cancel', 'Cancel'] } = {}) {
  const f = await fixture(t);
  f.cell.id = cellId;
  f.cell.viewport = { width, height: 900 };
  for (const phase of [0, 1]) await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
  for (const phase of [0, 1]) await f.json(phase, 'layout.json', { ...f.layout, viewport: width, document: width, immutable: [], planes: [{ ...f.layout.planes[0], width, y: 0 }], controls: [{ text: texts[phase], scope: 'product', x: phase && moved ? 40 : 0, y: 0, width: 80, height: 44 }] });
  await f.json(0, 'comb-fixes-2-contexts.json', { commit: 'before', before: true, entries: comb2Contexts(false) });
  await f.json(0, 'comb-fixes-2-verification.json', { commit: 'before', before: true, tasks: combTasks() });
  for (const e of [...comb2Contexts(false), ...contexts]) for (const phase of [0, 1]) await writeFile(join(f.dirs[phase], e.screenshot), 'context image');
  await f.json(1, 'comb-fixes-2-contexts.json', { commit: 'after', before: false, entries: contexts });
  await f.json(1, 'comb-fixes-2-verification.json', { commit: 'after', before: false, tasks });
  const result = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '82.2'], { encoding: 'utf8' });
  return { result, dirs: f.dirs, report: await readFile(join(f.dirs[2], 'report.json'), 'utf8').catch(() => result.stderr) };
}

test('profile 82.2 accepts the six context pairs, a held cell and a moved Must change cell, and shows them', async t => {
  const held = await comb2Sheet(t);
  assert.equal(held.result.status, 0, held.report);
  const html = await readFile(join(held.dirs[2], 'index.html'), 'utf8');
  assert.match(html, /<title>Slice 82\.2 · Comb fixes: canvas, focus and forms · Gate 2<\/title>/);
  for (const context of COMB2) assert.ok(html.includes(`after-comb-fixes-2-${context}-light-1440.png`), context);
  const dialog = await comb2Sheet(t, { moved: true, cellId: 'kitchen-archive-confirm-light-1440' });
  assert.equal(dialog.result.status, 0, dialog.report);
  assert.match(await readFile(join(dialog.dirs[2], 'index.html'), 'utf8'), /Must change matrix cells[\s\S]*kitchen-archive-confirm-light-1440/);
  const grid = await comb2Sheet(t, { moved: true, cellId: 'kitchen-grid-dark-375', width: 375 });
  assert.equal(grid.result.status, 0, grid.report);
  // Gate 2's tool order: a section's Rename, Collapse and Move trade places in a held cell.
  const reordered = await comb2Sheet(t, { texts: ['Rename Markdown', 'Collapse Markdown'] });
  assert.equal(reordered.result.status, 0, reordered.report);
  assert.match(reordered.report, /Slice 82\.2 tool order \(Gate 2\)/);
});

test('profile 82.2 fails a moved held cell, the grid at 1440, a failed context check and a costlier task', async t => {
  const swap = (context, edit) => comb2Contexts(true).map(e => e.context === context ? { ...e, ...edit } : e);
  for (const [options, reason] of [
    [{ moved: true }, /"changes"/],
    [{ moved: true, cellId: 'kitchen-grid-light-1440' }, /"changes"/],
    [{ texts: ['Rename Markdown', 'Collapse Task List'] }, /control identity/],
    [{ contexts: swap('skip-link-focused', { skipLink: { background: 'rgba(0, 0, 0, 0.07)', opacity: 1 } }) }, /skip-link-focused\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('row-failure', { failures: [{ sentence: 'Couldn’t complete “Run launch QA”. Try again.', buttons: [] }] }) }, /row-failure\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('archive-confirm-changed', { confirm: { status: [], buttons: [] } }) }, /archive-confirm-changed\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('history-pending', { undo: [{ name: 'Undoing…', busy: null }] }) }, /history-pending\|light\|1440[\s\S]*?context check failed/],
    [{ tasks: combTasks({ T08: { clicks: 5 } }) }, /T08 is above its baseline/],
  ]) {
    const { result, report } = await comb2Sheet(t, options);
    assert.notEqual(result.status, 0, String(reason));
    assert.match(report, reason);
  }
});

// Profile 82.3: the nine contexts paired and checked (Legacy attic's tree at 1440 only), Must change cells reported, every other cell held.
const COMB3 = ['shortcut-source-off', 'undo-refusal-details', 'settings-restore-toast', 'cascade-restore-toast', 'marked-banner', 'archived-todos', 'late-refusal', 'legacy-attic-tree', 'workstream-archive-url'];
const comb3Entry = (context, theme, width, after) => {
  const base = { context, theme, width, screenshot: `comb-fixes-3-${context}-${theme}-${width}.png`, consoleErrors: [], axe: { violations: [] }, overflow: { document: width, viewport: width },
    focus: null, notice: null, shortcuts: [], toast: null, details: null, banner: null, todos: null, writeError: null, undo: [], tree: [] };
  if (!after) return base;
  return { ...base, ...({
    'shortcut-source-off': { shortcuts: [{ title: 'Reflections', readOnly: null, status: ['The Reflections page is switched off, so its source can’t be opened. Turn it on from Pages of Home renovation.'], openSource: [] }] },
    'undo-refusal-details': { details: { text: 'Couldn’t undo. Restored “Legacy attic” and 1 workstream. It can’t be undone: something it changed has changed since. Old boxes is live inside it, so it can’t go back to archived. Archive or move Old boxes, then try Undo again. Close',
      items: ['Old boxes is live inside it, so it can’t go back to archived. Archive or move Old boxes, then try Undo again.'] } },
    'settings-restore-toast': { toast: { message: 'Restored Garden as Active.', actions: ['Go to it', 'Undo', 'Dismiss'] } },
    'cascade-restore-toast': { toast: { message: 'Restored Kitchen as Active.', actions: ['Go to it', 'Undo', 'View details', 'Dismiss'] } },
    'marked-banner': { banner: { sentence: '“Cabinets” was archived with “Home renovation”.', buttons: [{ text: 'Restore Home renovation', name: 'Restore Home renovation' }] } },
    'archived-todos': { todos: 'Restore to view 12 hidden todos.' },
    'late-refusal': { writeError: 'Nothing was archived: the workstreams under “Kitchen” changed since the list was shown. Choose Archive again to see the current list.',
      consoleErrors: ['Failed to load resource: net::ERR_FAILED', 'Failed to load resource: the server responded with a status of 409 (Conflict)'] },
    'legacy-attic-tree': { tree: [{ name: 'Legacy attic', expanded: null, current: 'page' }, { name: 'Legacy shelving', expanded: null, current: null }] },
    'workstream-archive-url': { notice: '“Garden” is a workstream with a single canvas, so it has no pages. Archive is Home renovation’s: choose Open archive under More.' },
  })[context] };
};
const comb3Contexts = after => COMB3.flatMap(context => [['light', 1440], ['dark', 375]].filter(([, width]) => context !== 'legacy-attic-tree' || width === 1440).map(([theme, width]) => comb3Entry(context, theme, width, after)));
async function comb3Sheet(t, { contexts = comb3Contexts(true), tasks = combTasks(), moved = false, cellId = 'search-dark-375', width = 375, texts = ['Cancel', 'Cancel'], route = '/search' } = {}) {
  const f = await fixture(t);
  f.cell.id = cellId;
  f.cell.route = route;
  f.cell.viewport = { width, height: 900 };
  for (const phase of [0, 1]) await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
  for (const phase of [0, 1]) await f.json(phase, 'layout.json', { ...f.layout, viewport: width, document: width, immutable: [], planes: [{ ...f.layout.planes[0], width, y: 0 }], controls: [{ text: texts[phase], scope: 'product', x: phase && moved ? 40 : 0, y: 0, width: 80, height: 44 }] });
  await f.json(0, 'comb-fixes-3-contexts.json', { commit: 'before', before: true, entries: comb3Contexts(false) });
  await f.json(0, 'comb-fixes-3-verification.json', { commit: 'before', before: true, tasks: combTasks() });
  for (const e of [...comb3Contexts(false), ...contexts]) for (const phase of [0, 1]) await writeFile(join(f.dirs[phase], e.screenshot), 'context image');
  await f.json(1, 'comb-fixes-3-contexts.json', { commit: 'after', before: false, entries: contexts });
  await f.json(1, 'comb-fixes-3-verification.json', { commit: 'after', before: false, tasks });
  const result = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '82.3'], { encoding: 'utf8' });
  return { result, dirs: f.dirs, report: await readFile(join(f.dirs[2], 'report.json'), 'utf8').catch(() => result.stderr) };
}

test('profile 82.3 accepts the nine context pairs, a held cell, moved Must change cells and the renames, and shows them', async t => {
  const held = await comb3Sheet(t);
  assert.equal(held.result.status, 0, held.report);
  const html = await readFile(join(held.dirs[2], 'index.html'), 'utf8');
  assert.match(html, /<title>Slice 82\.3 · Comb fixes: links, archive and names · Gate 2<\/title>/);
  for (const context of COMB3) assert.ok(html.includes(`after-comb-fixes-3-${context}-light-1440.png`), context);
  assert.ok(!html.includes('after-comb-fixes-3-legacy-attic-tree-dark-375.png'));
  assert.doesNotMatch(html, /Missing evidence/);
  for (const [cellId, width, route] of [['kitchen-page-settings-light-1440', 1440, '/projects/project-kitchen'], ['busy-week-dashboard-light-1024', 1024, '/app'], ['phone-menu-dark-375', 375, '/app'], ['kitchen-collapsed-dark-1024', 1024, '/projects/project-kitchen'], ['todos-dark-375', 375, '/projects/project-renovation/pages/todos'], ['settings-archived-projects-light-1440', 1440, '/settings/archived-projects']]) {
    const moved = await comb3Sheet(t, { moved: true, cellId, width, route });
    assert.equal(moved.result.status, 0, `${cellId}: ${moved.report}`);
    assert.match(await readFile(join(moved.dirs[2], 'index.html'), 'utf8'), new RegExp(`Must change matrix cells[\\s\\S]*${cellId}`));
  }
  for (const texts of [['Show Archive page', 'Show Archive in navigation'], ['Add shortcut', 'Shortcut'], ['On Hold', 'On hold']]) {
    const renamed = await comb3Sheet(t, { texts });
    assert.equal(renamed.result.status, 0, renamed.report);
    assert.match(renamed.report, /Slice 82\.3 rename/);
  }
});

test('profile 82.3 fails a moved held cell, an unlisted rename, a failed context check, a missing context and a costlier task', async t => {
  const swap = (context, edit) => comb3Contexts(true).map(e => e.context === context ? { ...e, ...edit } : e);
  for (const [options, reason] of [
    [{ moved: true, cellId: 'search-light-1440', width: 1440, route: '/search' }, /"changes"/],
    [{ moved: true, cellId: 'nested-projects-project-dark-375', width: 375, route: '/projects/project-renovation' }, /"changes"/],
    [{ texts: ['Show Todos page', 'Show Todos in navigation'] }, /control identity/],
    [{ contexts: swap('shortcut-source-off', { shortcuts: [{ status: [], openSource: ['/projects/project-renovation/pages/reflections'], readOnly: 'Read-only here. Open the source to change it.' }] }) }, /shortcut-source-off\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('undo-refusal-details', { details: { text: 'Restored “Legacy attic”. It can’t be undone. Legacy shelving [project-legacy-child]', items: ['Legacy shelving [project-legacy-child]: Restore or move the new dependent, then try Undo again.'] } }) }, /undo-refusal-details\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('settings-restore-toast', { toast: { message: 'Restored Garden as Active.', actions: ['Open it', 'Dismiss'] } }) }, /settings-restore-toast\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('legacy-attic-tree', { tree: [{ name: 'Legacy attic Archived' }] }) }, /legacy-attic-tree\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: comb3Contexts(true).filter(e => e.context !== 'workstream-archive-url') }, /workstream-archive-url\|light\|1440[\s\S]*?context missing/],
    [{ contexts: swap('marked-banner', { axe: { violations: [{ id: 'button-name', nodes: [['[data-restore-open]']] }] } }) }, /axe button-name on this slice’s nodes/],
    [{ contexts: swap('undo-refusal-details', { consoleErrors: ['Failed to load resource: the server responded with a status of 500 (Internal Server Error)'] }) }, /undo-refusal-details\|light\|1440[\s\S]*?console errors/],
    [{ contexts: swap('marked-banner', { consoleErrors: ['Failed to load resource: the server responded with a status of 409 (Conflict)'] }) }, /marked-banner\|light\|1440[\s\S]*?console errors/],
    [{ tasks: combTasks({ T08: { clicks: 5 } }) }, /T08 is above its baseline/],
  ]) {
    const { result, report } = await comb3Sheet(t, options);
    assert.notEqual(result.status, 0, String(reason));
    assert.match(report, reason);
  }
});

// Profile 83: the seven contexts (the connect dialog and setup step after only), the agents page and
// Settings as Must change cells, every other cell held; T10 completes within its measured path.
const AGENT83 = ['settings-agents', 'agent-connect-dialog', 'agent-setup', 'agent-revoke-confirm', 'agent-revoked-card', 'agent-saved', 'agents-empty-alex'];
const AGENT83_AFTER_ONLY = ['agent-connect-dialog', 'agent-setup'];
const agentBox = { x: 0, y: 0, width: 80, height: 44 };
const agentCard = (id, edit = {}) => ({ id, heading: id, revoked: false, box: agentBox, contentRight: 600, status: [''], text: `${id} What it may do Connection setup Revoke`, revoke: { name: 'Revoke ' + id, className: 'button button--danger', disabled: false, opacity: '1' },
  checkboxes: ['projects.read', 'projects.write', 'tasks.read', 'tasks.write', 'reflections.read', 'reflections.write', 'workspace.read'].map(permission => ({ permission, checked: true, disabled: false, ariaDisabled: null })), ...edit });
const agentRevoked = id => agentCard(id, { revoked: true, checkboxes: [], revoke: null, text: `${id} Revoked Revoked. It can’t make calls, and none of its permissions apply. Last used: 2 days ago` });
const agent83Entry = (context, theme, width) => {
  const cards = [agentCard('agent-claude'), agentCard('agent-cursor'), agentRevoked('agent-old')];
  return { context, theme, width, screenshot: `agent-connections-${context}-${theme}-${width}.png`, consoleErrors: [], axe: { violations: [] }, overflow: { document: width, viewport: width },
    intro: 'Connect an agent and choose what it may do. Changes take effect on its next call, with nothing to restart.', empty: null, pageAlerts: [], dialog: null,
    mainButtons: [{ name: 'Connect agent', box: agentBox }], cards, ...({
      'agent-connect-dialog': { dialog: { name: 'Connect an agent', text: 'Connect an agent Name What it may do Projects Read Modify Workspace overview Read Cancel Connect', buttons: ['Cancel', 'Connect'] } },
      'agent-setup': { dialog: { name: 'Set up Zed', text: 'Set up Zed Token Copy token HTTP clients {"url": "http://127.0.0.1:4359/mcp"} Copy settings Stdio clients CWM_MCP_TOKEN=prototype-agent-1a2b3c4d pnpm mcp:stdio Copy command Done',
        buttons: ['Copy token', 'Copy settings', 'Copy command', 'Done'] } },
      'agent-revoke-confirm': { dialog: { name: 'Revoke “Cursor”?', text: 'Revoke “Cursor”? Cursor’s next call is refused, and none of its permissions apply. This can’t be undone: to let it back in, connect it again as a new agent.', buttons: ['Cancel', 'Revoke'] } },
      'agent-saved': { cards: [agentCard('agent-claude', { status: ['Saving…'], checkboxes: agentCard('x').checkboxes.map(b => ({ ...b, ariaDisabled: 'true' })) }), agentCard('agent-cursor'), agentRevoked('agent-old')] },
      'agents-empty-alex': { cards: [], empty: 'No agent is connected to this workspace yet. Connect one to let it read or change your work.' },
    })[context] };
};
const agent83Before = (context, theme, width) => ({ context, theme, width, screenshot: `agent-connections-${context}-${theme}-${width}.png`, consoleErrors: [], axe: { violations: [] }, overflow: { document: width, viewport: width }, mainButtons: [], cards: [] });
const agent83Contexts = after => AGENT83.filter(context => after || !AGENT83_AFTER_ONLY.includes(context)).flatMap(context => [['light', 1440], ['dark', 375]].map(([theme, width]) => (after ? agent83Entry : agent83Before)(context, theme, width)));
const agent83Tasks = (t10 = {}) => [...combTasks().filter(t => t.id !== 'T10'), { id: 'T10', status: 'completed', clicks: 3, keystrokes: 3, deadEnds: 0, steps: [], ...t10 }];
async function agent83Sheet(t, { contexts = agent83Contexts(true), before = agent83Contexts(false), tasks = agent83Tasks(), tasksBefore = combTasks(), moved = false, cellId = 'search-dark-375', width = 375, texts = ['Cancel', 'Cancel'], route = '/search' } = {}) {
  const f = await fixture(t);
  f.cell.id = cellId;
  f.cell.route = route;
  f.cell.viewport = { width, height: 900 };
  for (const phase of [0, 1]) await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
  for (const phase of [0, 1]) await f.json(phase, 'layout.json', { ...f.layout, viewport: width, document: width, immutable: [], planes: [{ ...f.layout.planes[0], width, y: 0 }], controls: [{ text: texts[phase], scope: 'product', x: phase && moved ? 40 : 0, y: 0, width: 80, height: 44 }] });
  await f.json(0, 'agent-connections-contexts.json', { commit: 'before', before: true, entries: before });
  await f.json(0, 'agent-connections-verification.json', { commit: 'before', before: true, tasks: tasksBefore });
  for (const e of [...before, ...contexts]) for (const phase of [0, 1]) await writeFile(join(f.dirs[phase], e.screenshot), 'context image');
  await f.json(1, 'agent-connections-contexts.json', { commit: 'after', before: false, entries: contexts });
  await f.json(1, 'agent-connections-verification.json', { commit: 'after', before: false, tasks });
  const result = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '83'], { encoding: 'utf8' });
  return { result, dirs: f.dirs, report: await readFile(join(f.dirs[2], 'report.json'), 'utf8').catch(() => result.stderr) };
}

test('profile 83 accepts the seven contexts, the after-only dialogs, a held cell, moved Must change cells and T10 at 3 and 3, and shows them', async t => {
  const held = await agent83Sheet(t);
  assert.equal(held.result.status, 0, held.report);
  const html = await readFile(join(held.dirs[2], 'index.html'), 'utf8');
  assert.match(html, /<title>Slice 83 · Agent connections · Gate 2<\/title>/);
  for (const context of AGENT83) assert.ok(html.includes(`after-agent-connections-${context}-light-1440.png`), context);
  for (const context of AGENT83_AFTER_ONLY) assert.ok(!html.includes(`before-agent-connections-${context}-light-1440.png`), context);
  assert.ok(html.includes('before-agent-connections-agent-revoke-confirm-dark-375.png'));
  assert.doesNotMatch(html, /Missing evidence/);
  assert.match(html, /<th>T10<\/th><td>3 \/ 3<\/td><td>0 \/ 0<\/td><td>3 \/ 3<\/td><td>completed<\/td>/);
  for (const [cellId, width, route] of [['settings-agents-light-1440', 1440, '/settings/agents'], ['settings-agents-dark-375', 375, '/settings/agents'], ['settings-dark-375', 375, '/settings']]) {
    const moved = await agent83Sheet(t, { moved: true, cellId, width, route });
    assert.equal(moved.result.status, 0, `${cellId}: ${moved.report}`);
    assert.match(await readFile(join(moved.dirs[2], 'index.html'), 'utf8'), new RegExp(`Must change matrix cells[\\s\\S]*${cellId}`));
  }
  const fewer = await agent83Sheet(t, { tasks: agent83Tasks({ clicks: 2 }) });
  assert.equal(fewer.result.status, 0, fewer.report);
});

test('profile 83 fails a moved held cell, a failed context check, a missing context, a before for a new dialog, a costlier or blocked T10 and a changed baseline', async t => {
  const swap = (context, edit) => agent83Contexts(true).map(e => e.context === context ? { ...e, ...edit } : e);
  const saved = agent83Entry('agent-saved', 'light', 1440);
  for (const [options, reason] of [
    [{ moved: true }, /"changes"/],
    [{ moved: true, cellId: 'prototype-state-light-1440', width: 1440, route: '/prototype/state' }, /"changes"/],
    [{ moved: true, cellId: 'settings-archived-projects-dark-375', width: 375, route: '/settings/archived-projects' }, /"changes"/],
    [{ contexts: swap('settings-agents', { mainButtons: [{ name: 'Revoke Claude', box: agentBox }] }) }, /settings-agents\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('agent-connect-dialog', { dialog: { name: 'Connect an agent', text: 'Name Workspace overview', buttons: ['Connect', 'Cancel'] } }) }, /agent-connect-dialog\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('agent-setup', { dialog: { name: 'Set up Zed', text: 'CWM_MCP_TOKEN=prototype-agent-1 http://127.0.0.1:4359/mcp', buttons: ['Copy token', 'Done'] } }) }, /agent-setup\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('agent-revoke-confirm', { dialog: null, cards: [agentCard('agent-claude'), agentRevoked('agent-cursor')] }) }, /agent-revoke-confirm\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('agent-revoked-card', { cards: [agentCard('agent-old', { revoked: true, checkboxes: agentCard('x').checkboxes.map(b => ({ ...b, disabled: true })) })] }) }, /agent-revoked-card\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('agent-saved', { cards: [saved.cards[0], agentCard('agent-cursor', { checkboxes: agentCard('x').checkboxes.map(b => ({ ...b, disabled: true })) })] }) }, /agent-saved\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('agents-empty-alex', { empty: 'No agent has been connected to this workspace yet. Load the agent-heavy seed from the development panel to see one.' }) }, /agents-empty-alex\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: agent83Contexts(true).filter(e => e.context !== 'agent-setup') }, /agent-setup\|light\|1440[\s\S]*?context missing/],
    [{ before: agent83Contexts(false).filter(e => e.context !== 'agent-saved') }, /agent-saved\|light\|1440[\s\S]*?before context missing/],
    [{ before: [...agent83Contexts(false), agent83Before('agent-setup', 'light', 1440)] }, /agent-setup\|light\|1440[\s\S]*?a before for a context the baseline cannot open/],
    [{ contexts: swap('agent-setup', { axe: { violations: [{ id: 'button-name', nodes: [['[data-agent-setup-copy="token"]']] }] } }) }, /axe button-name on this slice’s nodes/],
    [{ contexts: swap('agent-saved', { consoleErrors: ['Failed to load resource: the server responded with a status of 500 (Internal Server Error)'] }) }, /agent-saved\|light\|1440[\s\S]*?console errors/],
    [{ tasks: agent83Tasks({ clicks: 4 }) }, /T10 is above its measured path/],
    [{ tasks: agent83Tasks({ keystrokes: 4 }) }, /T10 is above its measured path/],
    [{ tasks: combTasks() }, /T10 did not complete/],
    [{ tasksBefore: agent83Tasks() }, /T10: the before run is not the known dead end/],
    [{ tasks: agent83Tasks().map(t => t.id === 'T03' ? { ...t, clicks: 11 } : t) }, /T03 is above its baseline/],
  ]) {
    const { result, report } = await agent83Sheet(t, options);
    assert.notEqual(result.status, 0, String(reason));
    assert.match(report, reason);
  }
});

// Profile 84: the six vocabulary contexts, every matrix cell but the seven held ones as Must change, and
// every core task at its step 0 count, T10 included (the baseline already has Slice 83's connect path).
const VOCAB84 = ['vocab-timeline-kitchen', 'vocab-activity-added', 'vocab-progress', 'vocab-drawer-alex', 'vocab-task-archive-action', 'agent-revoked-once'];
const vocab84Entry = (context, theme, width, after) => {
  const base = { context, theme, width, screenshot: `vocabulary-${context}-${theme}-${width}.png`, consoleErrors: [], axe: { violations: [] }, overflow: { document: width, viewport: width },
    focus: null, timeline: [], activity: [], progress: null, progressControls: [], drawer: null, revokedCard: null, isoText: false };
  if (!after) return { ...base, isoText: true, timeline: ['KitchenProjectactive 2026-09-04', 'Choose appliance finishesTasktodo 2026-09-08 → 2026-09-18'],
    activity: ['YouDemo UserSection added “Kitchen”Kitchen 24 Aug, 16:00'], progressControls: ['Count', 'Weighted', 'Manual', 'Use manual'],
    focus: { name: 'Delete task Choose appliance finishes', tag: 'BUTTON' }, revokedCard: { text: 'Revoked. Revoked.', revokedSentences: 2 } };
  return { ...base, ...({
    'vocab-timeline-kitchen': { timeline: ['KitchenWorkstreamActive 4 Sep 2026', 'Choose appliance finishesTaskTo do 8 Sep → 18 Sep 2026', 'Cabinet order placedMilestoneUpcoming 2 Oct 2026', 'CabinetsWorkstreamActive 15 Oct 2026'] },
    'vocab-activity-added': { activity: ['YouDemo UserAdded the Lighting jobs sectionKitchen 24 Aug 2026, 16:00'] },
    'vocab-progress': { progressControls: ['Tasks done', 'Estimate points', 'Percentage %', 'Use percentage'] },
    'vocab-drawer-alex': { drawer: { text: 'Task detailsBook the ferryTitlePriorityLowMediumHighDue dateEstimate (points)Progress by Estimate points adds these up. A task without one counts as 1.StatusTo do · OverdueProjectAlex private plan',
      priorities: [{ value: 'low', text: 'Low' }, { value: 'medium', text: 'Medium' }, { value: 'high', text: 'High' }] } },
    'vocab-task-archive-action': { focus: { name: 'Remove task Choose appliance finishes', title: 'Remove task Choose appliance finishes', tag: 'BUTTON' } },
    'agent-revoked-once': { revokedCard: { text: 'CursorRevokedRevoked. It can’t make calls, and none of its permissions apply.Never used', revokedSentences: 1 } },
  })[context] };
};
const vocab84Contexts = after => VOCAB84.flatMap(context => [['light', 1440], ['dark', 375]].map(([theme, width]) => vocab84Entry(context, theme, width, after)));
const vocab84Tasks = (edit = {}) => agent83Tasks(edit.T10).map(t => edit[t.id] && t.id !== 'T10' ? { ...t, ...edit[t.id] } : t);
async function vocab84Sheet(t, { contexts = vocab84Contexts(true), before = vocab84Contexts(false), tasks = vocab84Tasks(), tasksBefore = vocab84Tasks(), moved = false, cellId = 'search-dark-375', width = 375, texts = ['Cancel', 'Cancel'], route = '/search' } = {}) {
  const f = await fixture(t);
  f.cell.id = cellId;
  f.cell.route = route;
  f.cell.viewport = { width, height: 900 };
  for (const phase of [0, 1]) await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
  for (const phase of [0, 1]) await f.json(phase, 'layout.json', { ...f.layout, viewport: width, document: width, immutable: [], planes: [{ ...f.layout.planes[0], width, y: 0 }], controls: [{ text: texts[phase], scope: 'product', x: phase && moved ? 40 : 0, y: 0, width: 80, height: 44 }] });
  await f.json(0, 'vocabulary-contexts.json', { commit: 'before', before: true, entries: before });
  await f.json(0, 'vocabulary-verification.json', { commit: 'before', before: true, tasks: tasksBefore });
  for (const e of [...before, ...contexts]) for (const phase of [0, 1]) await writeFile(join(f.dirs[phase], e.screenshot), 'context image');
  await f.json(1, 'vocabulary-contexts.json', { commit: 'after', before: false, entries: contexts });
  await f.json(1, 'vocabulary-verification.json', { commit: 'after', before: false, tasks });
  const result = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '84'], { encoding: 'utf8' });
  return { result, dirs: f.dirs, report: await readFile(join(f.dirs[2], 'report.json'), 'utf8').catch(() => result.stderr) };
}

test('profile 84 accepts the six context pairs, a held cell, moved and reworded Must change cells and every task at step 0, and shows them', async t => {
  const held = await vocab84Sheet(t);
  assert.equal(held.result.status, 0, held.report);
  const html = await readFile(join(held.dirs[2], 'index.html'), 'utf8');
  assert.match(html, /<title>Slice 84 · Vocabulary · Gate 2<\/title>/);
  for (const context of VOCAB84) for (const phase of ['before', 'after']) assert.ok(html.includes(`${phase}-vocabulary-${context}-light-1440.png`), `${phase} ${context}`);
  assert.doesNotMatch(html, /Missing evidence/);
  assert.match(html, /<th>T10<\/th><td>3 \/ 3<\/td><td>3 \/ 3<\/td><td>3 \/ 3<\/td><td>completed<\/td>/);
  for (const [cellId, width, route] of [['kitchen-task-drawer-light-1440', 1440, '/projects/project-kitchen'], ['busy-week-dashboard-dark-375', 375, '/app'], ['reflections-light-1024', 1024, '/projects/project-renovation/pages/reflections'], ['todos-dark-375', 375, '/projects/project-renovation/pages/todos'], ['phone-menu-dark-375', 375, '/app']]) {
    const moved = await vocab84Sheet(t, { moved: true, cellId, width, route, texts: ['Delete task Tile', 'Remove task Tile'] });
    assert.equal(moved.result.status, 0, `${cellId}: ${moved.report}`);
    assert.match(await readFile(join(moved.dirs[2], 'index.html'), 'utf8'), new RegExp(`Must change matrix cells[\\s\\S]*${cellId}`));
  }
});

test('profile 84 fails a changed held cell, a failed context check, a missing context, a costlier task and a changed baseline', async t => {
  const swap = (context, edit) => vocab84Contexts(true).map(e => e.context === context ? { ...e, ...edit } : e);
  for (const [options, reason] of [
    [{ moved: true }, /"changes"/],
    [{ moved: true, cellId: 'settings-agents-light-1440', width: 1440, route: '/settings/agents' }, /"changes"/],
    [{ moved: true, cellId: 'settings-archived-projects-dark-375', width: 375, route: '/settings/archived-projects' }, /"changes"/],
    [{ cellId: 'calendar-light-1440', width: 1440, route: '/calendar', texts: ['Delete task Tile', 'Remove task Tile'] }, /control identity/],
    [{ contexts: swap('vocab-timeline-kitchen', { timeline: ['KitchenProjectActive 4 Sep 2026'] }) }, /vocab-timeline-kitchen\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('vocab-timeline-kitchen', { timeline: ['KitchenWorkstreamActive 4 Sep 2026', 'Choose appliance finishesTaskin_progress 8 Sep 2026'] }) }, /vocab-timeline-kitchen\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('vocab-activity-added', { activity: ['YouDemo UserSection added “Kitchen”Kitchen 24 Aug 2026, 16:00'] }) }, /vocab-activity-added\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('vocab-progress', { progressControls: ['Count', 'Weighted', 'Manual', 'Use manual'] }) }, /vocab-progress\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('vocab-drawer-alex', { drawer: { text: 'StatusTo doProjectproject-alex-private', priorities: [{ value: 'low', text: 'Low' }, { value: 'medium', text: 'Medium' }, { value: 'high', text: 'High' }] } }) }, /vocab-drawer-alex\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('vocab-drawer-alex', { isoText: true }) }, /vocab-drawer-alex\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('vocab-task-archive-action', { focus: { name: 'Delete task Choose appliance finishes', tag: 'BUTTON' } }) }, /vocab-task-archive-action\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('agent-revoked-once', { revokedCard: { text: 'Revoked. Revoked.', revokedSentences: 2 } }) }, /agent-revoked-once\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: vocab84Contexts(true).filter(e => e.context !== 'vocab-progress') }, /vocab-progress\|light\|1440[\s\S]*?context missing/],
    [{ before: vocab84Contexts(false).filter(e => e.context !== 'agent-revoked-once') }, /agent-revoked-once\|light\|1440[\s\S]*?before context missing/],
    [{ contexts: swap('vocab-drawer-alex', { axe: { violations: [{ id: 'aria-valid-attr-value', nodes: [['[data-task-estimate-hint]']] }] } }) }, /axe aria-valid-attr-value on this slice’s nodes/],
    [{ contexts: swap('vocab-progress', { consoleErrors: ['Failed to load resource: the server responded with a status of 500 (Internal Server Error)'] }) }, /vocab-progress\|light\|1440[\s\S]*?console errors/],
    [{ tasks: vocab84Tasks({ T10: { clicks: 4 } }) }, /T10 is above its baseline/],
    [{ tasks: vocab84Tasks({ T03: { clicks: 11 } }) }, /T03 is above its baseline/],
    [{ tasks: vocab84Tasks({ T05: { status: 'blocked' } }) }, /T05 did not complete/],
    [{ tasksBefore: vocab84Tasks({ T08: { clicks: 5 } }) }, /T08: the before run differs from step 0/],
  ]) {
    const { result, report } = await vocab84Sheet(t, options);
    assert.notEqual(result.status, 0, String(reason));
    assert.match(report, reason);
  }
});

// Profile 81.1: five layout contexts at their own theme and size (record-rows has no screenshot), Home and the
// Archive as Must change (and must move), the Recent activity and Lab cells as May change, the rest held, and
// every core task at its step 0 count.
const LAYOUT811 = [['record-rows', 'light', 0], ['archive-320', 'light', 320], ['dashboard-320', 'light', 320], ['markdown-edit-short', 'dark', 375], ['archive-1440-restore-focused', 'light', 1440]];
const RECORD_GROUPS = ['C82-L1-001', 'C82-L2-006', 'C82-L3-009', 'C82-L6-018', 'C82-L1-009', 'C82-L1-002', 'L1-018'];
const archivedRow = (name, after, edit = {}) => after
  ? { name, breaks: 0, lines: 1, row: { left: 24, width: 272 }, rowContentLeft: 38, nameBox: { left: 38, top: 10, bottom: 30, width: 244 }, facts: { left: 38, top: 34, bottom: 120 }, control: { left: 38, top: 124 }, pastRow: 0, ...edit }
  : { name, breaks: name === 'Markdown' ? 7 : 0, lines: name === 'Markdown' ? 8 : 1, row: { left: 48, width: 224 }, rowContentLeft: 62, nameBox: { left: 108, top: 10, bottom: 190, width: 1 }, facts: { left: 108, top: 200, bottom: 300 }, control: { left: 120, top: 10 }, pastRow: 0, ...edit };
const layout811Entry = (context, theme, width, after) => {
  const base = { context, theme, width, consoleErrors: [], axe: { violations: [] } };
  if (context === 'record-rows') return { ...base, rows: RECORD_GROUPS.map((record, i) => ({ records: [record], rows: 1, breaks: after ? 0 : i === 3 ? 0 : 3, share: after ? 1 : 0.2, texts: ['Row'] })) };
  const shot = { ...base, screenshot: `layouts-${context}-${theme}-${width}.png`, overflow: { document: width, viewport: width, workspace: 0 }, focus: null, header: { more: { right: 279 }, count: { right: 272 } }, archived: [], widgetRows: [], editor: null,
    gutter: { workspaceContentLeft: 24, dashboardGrid: { left: after ? 24 : 56 }, trackContentLeft: 24, archivedRegion: { left: after ? 24 : 48 } } };
  if (context.startsWith('archive')) shot.archived = ['Legacy attic', 'Markdown', 'Old permit copy'].map(name => archivedRow(name, after));
  if (context === 'dashboard-320') shot.widgetRows = [{ text: 'Configure deployment', breaks: after ? 0 : 5, pastRow: 0 }];
  if (context === 'markdown-edit-short') shot.editor = { focused: true, textarea: { top: after ? 100 : 413 }, save: { bottom: after ? 560 : 697 }, visible: { top: 48, bottom: 600 }, primaries: ['Save'], scrollTop: after ? 300 : 0 };
  if (context === 'archive-1440-restore-focused') shot.focus = { name: 'Restore saved content for Markdown', tag: 'BUTTON' };
  return shot;
};
const layout811Contexts = after => LAYOUT811.map(([context, theme, width]) => layout811Entry(context, theme, width, after));
const swap811 = (context, edit) => layout811Contexts(true).map(e => e.context === context ? { ...e, ...(typeof edit === 'function' ? edit(e) : edit) } : e);
// Every after cell carries its in-word break sweep (Tyler's Gate 2 feedback), and so does the 320 run beside it.
const HEADER_HIT = { element: 'h1.project-header__name', owner: 'header', text: 'Kitchen', breaks: 1 };
async function layout811Sheet(t, { contexts = layout811Contexts(true), before = layout811Contexts(false), tasks = vocab84Tasks(), tasksBefore = vocab84Tasks(), moved = false, cellId = 'search-dark-375', width = 375, texts = ['Cancel', 'Cancel'], route = '/search', wordBreaks = [], sweep320 = [[]], beforeBreaks = [] } = {}) {
  const f = await fixture(t);
  f.cell.id = cellId;
  f.cell.route = route;
  f.cell.viewport = { width, height: 900 };
  for (const phase of [0, 1]) await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
  for (const phase of [0, 1]) await f.json(phase, 'layout.json', { ...f.layout, viewport: width, document: width, immutable: [], planes: [{ ...f.layout.planes[0], width, y: 0 }], controls: [{ text: texts[phase], scope: 'product', x: phase && moved ? 24 : 56, y: 0, width: 80, height: 44 }], ...(phase ? wordBreaks === null ? {} : { wordBreaks } : { wordBreaks: beforeBreaks }) });
  if (sweep320) {
    const dir = f.dirs[1] + '-w320';
    await mkdir(dir);
    t.after(() => rm(dir, { recursive: true, force: true }));
    const cells = sweep320.map((hits, i) => ({ id: `kitchen-more-light-320-${i}`, theme: 'light', route: '/projects/project-kitchen', status: 'captured', viewport: { width: 320, height: 640 }, artifacts: { layout: `layout-${i}.json` } }));
    await writeFile(join(dir, 'index.json'), JSON.stringify({ commit: 'after', cells }));
    for (const [i, hits] of sweep320.entries()) await writeFile(join(dir, `layout-${i}.json`), JSON.stringify(hits === undefined ? {} : { wordBreaks: hits }));
  }
  await f.json(0, 'layouts-contexts.json', { commit: 'before', before: true, entries: before });
  await f.json(0, 'layouts-verification.json', { commit: 'before', before: true, tasks: tasksBefore });
  for (const e of [...before, ...contexts]) if (e.screenshot) for (const phase of [0, 1]) await writeFile(join(f.dirs[phase], e.screenshot), 'context image');
  await f.json(1, 'layouts-contexts.json', { commit: 'after', before: false, entries: contexts });
  await f.json(1, 'layouts-verification.json', { commit: 'after', before: false, tasks });
  const result = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '81.1'], { encoding: 'utf8' });
  return { result, dirs: f.dirs, report: await readFile(join(f.dirs[2], 'report.json'), 'utf8').catch(() => result.stderr) };
}

test('profile 81.1 accepts the context pairs and record rows, a held cell, moved Must and May cells, an unmoved May cell and every task at step 0, and shows them', async t => {
  const held = await layout811Sheet(t);
  assert.equal(held.result.status, 0, held.report);
  const html = await readFile(join(held.dirs[2], 'index.html'), 'utf8');
  assert.match(html, /<title>Slice 81\.1 · Dashboard and Archive layouts · Gate 2<\/title>/);
  for (const [context, theme, width] of LAYOUT811.slice(1)) for (const phase of ['before', 'after']) assert.ok(html.includes(`${phase}-layouts-${context}-${theme}-${width}.png`), `${phase} ${context}`);
  assert.doesNotMatch(html, /Missing evidence/);
  assert.match(html, /Record rows[\s\S]*C82-L6-018[\s\S]*0 \/ 0\.20[\s\S]*0 \/ 1\.00/);
  assert.match(html, /<th>T10<\/th><td>3 \/ 3<\/td><td>3 \/ 3<\/td><td>3 \/ 3<\/td><td>completed<\/td>/);
  for (const [cellId, width, route] of [['busy-week-dashboard-dark-375', 375, '/app'], ['empty-dashboard-light-1024', 1024, '/app'], ['archive-light-1440', 1440, '/projects/project-renovation/pages/archive'], ['kitchen-markdown-edit-dark-375', 375, '/projects/project-kitchen'], ['nested-projects-project-light-1440', 1440, '/projects/project-renovation'], ['agent-heavy-project-dark-1024', 1024, '/projects/project-work-manager'], ['phone-menu-dark-375', 375, '/app']]) {
    const moved = await layout811Sheet(t, { moved: true, cellId, width, route });
    assert.equal(moved.result.status, 0, `${cellId}: ${moved.report}`);
    assert.match(await readFile(join(moved.dirs[2], 'index.html'), 'utf8'), new RegExp(`Must change and May change matrix cells[\\s\\S]*${cellId}`));
  }
  const still = await layout811Sheet(t, { cellId: 'kitchen-more-light-1440', width: 1440, route: '/projects/project-kitchen' });
  assert.equal(still.result.status, 0, still.report);
  // The project header gives the name its own row below 48rem, so every phone project cell may move.
  const header = await layout811Sheet(t, { moved: true, cellId: 'todos-light-375', width: 375, route: '/projects/project-renovation/pages/todos', beforeBreaks: [HEADER_HIT] });
  assert.equal(header.result.status, 0, header.report);
  const headerHtml = await readFile(join(header.dirs[2], 'index.html'), 'utf8');
  assert.match(headerHtml, /Must change and May change matrix cells[\s\S]*todos-light-375/);
  assert.match(headerHtml, /In-word breaks[\s\S]*2 swept cells[\s\S]*0 in-word breaks after/);
});

test('profile 81.1 fails any in-word break in the after matrix or the 320 sweep, and a missing sweep', async t => {
  for (const [options, reason] of [
    [{ wordBreaks: [HEADER_HIT] }, /search-dark-375[\s\S]*?in-word break[\s\S]*?project-header__name/],
    [{ wordBreaks: null }, /search-dark-375[\s\S]*?in-word break sweep missing/],
    [{ sweep320: [[], [HEADER_HIT]] }, /kitchen-more-light-320-1[\s\S]*?in-word break[\s\S]*?Kitchen/],
    [{ sweep320: [undefined] }, /kitchen-more-light-320-0[\s\S]*?in-word break sweep missing/],
    [{ sweep320: null }, /320 in-word break sweep missing/],
  ]) {
    const { result, report } = await layout811Sheet(t, options);
    assert.notEqual(result.status, 0, String(reason));
    assert.match(report, reason, String(reason));
  }
});

test('profile 81.1 fails a moved held cell, an unmoved Must cell, a failed context or record check, a missing context, a costlier task and a changed baseline', async t => {
  const rows = (edit) => e => ({ rows: e.rows.map((r, i) => i === 0 ? { ...r, ...edit } : r) });
  const beforeRows = edit => layout811Contexts(false).map(e => e.context === 'record-rows' ? { ...e, ...rows(edit)(e) } : e);
  const archived = (index, edit) => e => ({ archived: e.archived.map((r, i) => i === index ? { ...r, ...edit } : r) });
  for (const [options, reason] of [
    [{ moved: true }, /"changes"/],
    [{ moved: true, cellId: 'busy-week-project-dark-1440', width: 1440, route: '/projects/project-launch' }, /"changes"/],
    [{ moved: true, cellId: 'todos-light-1024', width: 1024, route: '/projects/project-renovation/pages/todos' }, /"changes"/],
    [{ moved: true, cellId: 'overdue-chaos-task-drawer-dark-1440', width: 1440, route: '/projects/project-client-migration' }, /"changes"/],
    [{ cellId: 'archive-light-375', width: 375, route: '/projects/project-renovation/pages/archive' }, /archive-light-375[\s\S]*?Must change cell did not move/],
    [{ cellId: 'agent-heavy-dashboard-dark-1440', width: 1440, route: '/app' }, /agent-heavy-dashboard-dark-1440[\s\S]*?Must change cell did not move/],
    [{ before: beforeRows({ breaks: 0, share: 0.9 }) }, /record-rows\|light\|0[\s\S]*?context check failed/],
    [{ contexts: swap811('record-rows', rows({ breaks: 1 })) }, /record-rows\|light\|0[\s\S]*?context check failed/],
    [{ contexts: swap811('record-rows', rows({ share: 0.4 })) }, /record-rows\|light\|0[\s\S]*?context check failed/],
    [{ contexts: swap811('record-rows', e => ({ rows: e.rows.slice(1) })) }, /record-rows\|light\|0[\s\S]*?context check failed/],
    [{ contexts: swap811('archive-320', archived(1, { breaks: 2, lines: 3 })) }, /archive-320\|light\|320[\s\S]*?context check failed/],
    [{ contexts: swap811('archive-320', archived(0, { control: { left: 200, top: 10 } })) }, /archive-320\|light\|320[\s\S]*?context check failed/],
    [{ contexts: swap811('archive-320', archived(2, { nameBox: { left: 62, top: 10, bottom: 30, width: 220 } })) }, /archive-320\|light\|320[\s\S]*?context check failed/],
    [{ contexts: swap811('archive-320', e => ({ gutter: { ...e.gutter, archivedRegion: { left: 48 } } })) }, /archive-320\|light\|320[\s\S]*?context check failed/],
    [{ contexts: swap811('archive-320', e => ({ header: { ...e.header, more: { right: 330 } } })) }, /archive-320\|light\|320[\s\S]*?context check failed/],
    [{ contexts: swap811('dashboard-320', { widgetRows: [{ text: 'Configure deployment', breaks: 2, pastRow: 0 }] }) }, /dashboard-320\|light\|320[\s\S]*?context check failed/],
    [{ contexts: swap811('dashboard-320', e => ({ overflow: { ...e.overflow, workspace: 32 } })) }, /dashboard-320\|light\|320[\s\S]*?context check failed/],
    [{ contexts: swap811('dashboard-320', e => ({ gutter: { ...e.gutter, dashboardGrid: { left: 56 } } })) }, /dashboard-320\|light\|320[\s\S]*?context check failed/],
    [{ contexts: swap811('markdown-edit-short', e => ({ editor: { ...e.editor, save: { bottom: 697 } } })) }, /markdown-edit-short\|dark\|375[\s\S]*?context check failed/],
    [{ contexts: swap811('markdown-edit-short', e => ({ editor: { ...e.editor, primaries: ['Save', 'Preview'] } })) }, /markdown-edit-short\|dark\|375[\s\S]*?context check failed/],
    [{ contexts: swap811('archive-1440-restore-focused', { focus: { name: 'Open Home renovation history', tag: 'A' } }) }, /archive-1440-restore-focused\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: layout811Contexts(true).filter(e => e.context !== 'dashboard-320') }, /dashboard-320\|light\|320[\s\S]*?context missing/],
    [{ before: layout811Contexts(false).filter(e => e.context !== 'record-rows') }, /record-rows\|light\|0[\s\S]*?before context missing/],
    [{ before: layout811Contexts(false).filter(e => e.context !== 'markdown-edit-short') }, /markdown-edit-short\|dark\|375[\s\S]*?before context missing/],
    [{ contexts: swap811('archive-320', { axe: { violations: [{ id: 'list', nodes: [['.archived-region__list']] }] } }) }, /axe list on this slice’s nodes/],
    [{ contexts: swap811('dashboard-320', { axe: { violations: [{ id: 'region', nodes: [['.top-bar']] }] } }) }, /new axe nodes against the before context/],
    [{ contexts: swap811('markdown-edit-short', { consoleErrors: ['TypeError: x'] }) }, /markdown-edit-short\|dark\|375[\s\S]*?console errors/],
    [{ tasks: vocab84Tasks({ T06: { clicks: 3 } }) }, /T06 is above its baseline/],
    [{ tasks: vocab84Tasks({ T09: { status: 'blocked' } }) }, /T09 did not complete/],
    [{ tasks: vocab84Tasks({ T10: { clicks: 4 } }) }, /T10 is above its baseline/],
    [{ tasksBefore: vocab84Tasks({ T11: { clicks: 2 } }) }, /T11: the before run differs from step 0/],
  ]) {
    const { result, report } = await layout811Sheet(t, options);
    assert.notEqual(result.status, 0, String(reason));
    assert.match(report, reason, String(reason));
  }
});

// Profile 85.1: seven runtime contexts at their own theme and size, the rest contrast (RX), the dashboards,
// Pages and the removal toast as Must change (and must move), every /app, /projects and Lab cell as May change,
// the settings, search, calendar and state cells held, and every core task at its step 0 count.
const COMB851 = [['shortcut-picker-tab', 'light', 1440], ['shortcut-picker-tab', 'dark', 375], ['page-settings-dismissed', 'light', 375], ['sticky-add-stuck', 'light', 375], ['sticky-add-stuck', 'dark', 1440], ['header-320', 'light', 320], ['more-320', 'light', 320], ['pencil-320', 'light', 320]];
const menu851 = (fits) => ({ menu: { x: fits ? 16 : 235, y: fits ? 68 : 217, right: fits ? 304 : 523, bottom: fits ? 600 : 684 }, viewport: { width: 320, height: 640 },
  items: [{ name: 'Edit details…', x: fits ? 25 : 244, y: 77, right: fits ? 295 : 514, bottom: 121, clipped: false }] });
const comb851Entry = (context, theme, width, after) => {
  const base = { context, theme, width, screenshot: `comb-fixes-85-${context}-${theme}-${width}.png`, consoleErrors: [], axe: { violations: [] } };
  return { ...base, ...({
    'shortcut-picker-tab': { walk: after ? ['Add Markdown, Home renovation', 'Preview Markdown, Home renovation', 'Add Lighting notes, Kitchen', 'Preview Lighting notes, Kitchen', 'Add Supplier notes, Kitchen'] : ['Add Markdown, Home renovation', 'Preview Markdown, Home renovation', 'Section', 'Shortcut', 'Add Markdown, Home renovation'] },
    'page-settings-dismissed': { firstFrameTop: { closed: 328.5, open: after ? 328.5 : 352.5 }, tapped: { x: 72, y: 724 }, target: after ? 'Section tools for Task List' : 'Collapse Task List', collapsedAfter: after ? 0 : 1, popoverOpen: false, dialogOpened: false, sectionMenuOpened: 0, ...(after ? { checked: { before: 0, after: 0 } } : {}) },
    'sticky-add-stuck': { stuck: true, dataStuck: after, plate: theme === 'light' ? 'rgb(255, 255, 255)' : 'rgb(26, 31, 46)', rowsUnderBar: 1, arrivedRows: after && width === 375 ? 1 : 0, arrivedUnderBar: 0 },
    'header-320': { h1FromHeader: after ? 52 : 137 },
    'more-320': { t0: menu851(after), t500: menu851(after) },
    'pencil-320': { t0: menu851(true), t500: menu851(true) },
  })[context] };
};
const comb851Contexts = after => COMB851.map(([context, theme, width]) => comb851Entry(context, theme, width, after));
const contrast851 = (light = 3.04, dark = 4.41) => ({ results: [{ theme: 'light', painted: light }, { theme: 'dark', painted: dark }] });
async function comb851Sheet(t, { contexts = comb851Contexts(true), before = comb851Contexts(false), tasks = vocab84Tasks(), tasksBefore = vocab84Tasks(), contrast = contrast851(), moved = false, cellId = 'search-dark-375', width = 375, texts = ['Cancel', 'Cancel'], route = '/search', immutable = [[], []], axe = null } = {}) {
  const f = await fixture(t);
  f.cell.id = cellId;
  f.cell.route = route;
  f.cell.viewport = { width, height: 900 };
  for (const phase of [0, 1]) await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
  for (const phase of [0, 1]) await f.json(phase, 'layout.json', { ...f.layout, viewport: width, document: width, immutable: immutable[phase], planes: [{ ...f.layout.planes[0], width, y: 0 }], controls: [{ text: texts[phase], scope: 'product', x: phase && moved ? 40 : 0, y: 0, width: 80, height: 44 }] });
  if (axe) for (const phase of [0, 1]) await f.json(phase, 'axe.json', { violations: axe[phase], incomplete: [] });
  await f.json(0, 'comb-fixes-85-contexts.json', { commit: 'before', before: true, entries: before });
  await f.json(0, 'comb-fixes-85-verification.json', { commit: 'before', before: true, tasks: tasksBefore });
  await f.json(0, 'comb-fixes-85-contrast.json', { commit: 'before', before: true, ...contrast851(2.3, 3.24) });
  for (const e of [...before, ...contexts]) for (const phase of [0, 1]) await writeFile(join(f.dirs[phase], e.screenshot), 'context image');
  await f.json(1, 'comb-fixes-85-contexts.json', { commit: 'after', before: false, entries: contexts });
  await f.json(1, 'comb-fixes-85-verification.json', { commit: 'after', before: false, tasks });
  if (contrast) await f.json(1, 'comb-fixes-85-contrast.json', { commit: 'after', before: false, ...contrast });
  const result = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '85.1'], { encoding: 'utf8' });
  return { result, dirs: f.dirs, report: await readFile(join(f.dirs[2], 'report.json'), 'utf8').catch(() => result.stderr) };
}

test('profile 85.1 accepts the context pairs, the rest contrast, a held cell, moved Must and May cells, an unmoved May cell and every task at step 0, and shows them', async t => {
  const held = await comb851Sheet(t);
  assert.equal(held.result.status, 0, held.report);
  const html = await readFile(join(held.dirs[2], 'index.html'), 'utf8');
  assert.match(html, /<title>Slice 85\.1 · Comb fixes: canvas, overlays and layout · Gate 2<\/title>/);
  for (const [context, theme, width] of COMB851) for (const phase of ['before', 'after']) assert.ok(html.includes(`${phase}-comb-fixes-85-${context}-${theme}-${width}.png`), `${phase} ${context}`);
  assert.doesNotMatch(html, /Missing evidence/);
  assert.match(html, /Rest contrast \(RX\)[\s\S]*light[\s\S]*2\.3[\s\S]*3\.04/);
  assert.match(html, /<th>T10<\/th><td>3 \/ 3<\/td><td>3 \/ 3<\/td><td>3 \/ 3<\/td><td>completed<\/td>/);
  for (const [cellId, width, route] of [['busy-week-dashboard-dark-375', 375, '/app'], ['empty-dashboard-light-1024', 1024, '/app'], ['kitchen-page-settings-light-1440', 1440, '/projects/project-kitchen'], ['kitchen-remove-feedback-dark-375', 375, '/projects/project-kitchen'], ['reflections-light-1440', 1440, '/projects/project-renovation/pages/reflections'], ['busy-week-project-dark-375', 375, '/projects/project-launch'], ['kitchen-collapsed-light-375', 375, '/projects/project-kitchen'], ['phone-menu-dark-375', 375, '/app']]) {
    const moved = await comb851Sheet(t, { moved: true, cellId, width, route });
    assert.equal(moved.result.status, 0, `${cellId}: ${moved.report}`);
    assert.match(await readFile(join(moved.dirs[2], 'index.html'), 'utf8'), new RegExp(`Must change and May change matrix cells[\\s\\S]*${cellId}`));
  }
  const still = await comb851Sheet(t, { cellId: 'kitchen-more-light-1440', width: 1440, route: '/projects/project-kitchen' });
  assert.equal(still.result.status, 0, still.report);
  // R8: at 375 a frame's tool row folds into its Section menu, so its unchanged regions go; that is reported.
  const tool = { id: 'frame:0:tool:1', x: 71, y: 35, width: 44, height: 44 };
  const folded = await comb851Sheet(t, { cellId: 'kitchen-collapsed-dark-375', width: 375, route: '/projects/project-kitchen', immutable: [[tool], []] });
  assert.equal(folded.result.status, 0, folded.report);
  assert.match(folded.report, /touch tool folded into the Section menu \(R8\)/);
  // F1 marks the dev panel `data-light-dismiss-passes`, which re-anchors its carried aria-allowed-role node.
  const aside = anchor => [{ id: 'aria-allowed-role', nodes: [{ target: ['aside'], stableAnchor: anchor }] }];
  const carried = await comb851Sheet(t, { cellId: 'dev-panel-dark-1440', width: 1440, route: '/app', axe: [aside('|data-dev-panel=|ASIDE|ASIDE|dialog|Panel'), aside('|data-dev-panel=|data-light-dismiss-passes=|ASIDE|ASIDE|dialog|Panel')] });
  assert.equal(carried.result.status, 0, carried.report);
});

test('profile 85.1 fails a moved held cell, an unmoved Must cell, a failed context check, low rest contrast, a missing context, a costlier task and a changed baseline', async t => {
  const swap = (context, edit, width) => comb851Contexts(true).map(e => e.context === context && (width === undefined || e.width === width) ? { ...e, ...edit } : e);
  for (const [options, reason] of [
    [{ moved: true }, /"changes"/],
    [{ moved: true, cellId: 'settings-light-1440', width: 1440, route: '/settings' }, /"changes"/],
    [{ moved: true, cellId: 'calendar-dark-375', width: 375, route: '/calendar' }, /"changes"/],
    [{ cellId: 'busy-week-dashboard-light-1440', width: 1440, route: '/app' }, /busy-week-dashboard-light-1440[\s\S]*?Must change cell did not move/],
    [{ cellId: 'kitchen-collapsed-dark-1440', width: 1440, route: '/projects/project-kitchen', immutable: [[{ id: 'frame:0:tool:1', x: 71, y: 35, width: 44, height: 44 }], []] }, /objects matrix unchanged region moved more than 1 px/],
    [{ cellId: 'dev-panel-dark-1440', width: 1440, route: '/app', axe: [[], [{ id: 'aria-allowed-role', nodes: [{ target: ['aside'], stableAnchor: '|data-dev-panel=|data-light-dismiss-passes=|ASIDE|ASIDE|dialog|Panel' }] }]] }, /new axe node aria-allowed-role/],
    [{ cellId: 'kitchen-page-settings-dark-375', width: 375, route: '/projects/project-kitchen' }, /kitchen-page-settings-dark-375[\s\S]*?Must change cell did not move/],
    [{ contexts: swap('shortcut-picker-tab', { walk: ['Add Markdown, Home renovation', 'Preview Markdown, Home renovation', 'Section', 'Shortcut', 'Add Markdown, Home renovation'] }) }, /shortcut-picker-tab\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('page-settings-dismissed', { firstFrameTop: { closed: 328.5, open: 352.5 } }) }, /page-settings-dismissed\|light\|375[\s\S]*?context check failed/],
    [{ contexts: swap('page-settings-dismissed', { sectionMenuOpened: 1 }) }, /page-settings-dismissed\|light\|375[\s\S]*?context check failed/],
    [{ contexts: swap('page-settings-dismissed', { collapsedAfter: 1 }) }, /page-settings-dismissed\|light\|375[\s\S]*?context check failed/],
    [{ contexts: swap('page-settings-dismissed', { tapped: null }) }, /page-settings-dismissed\|light\|375[\s\S]*?context check failed/],
    [{ contexts: swap('page-settings-dismissed', { checked: { before: 0, after: 1 } }) }, /page-settings-dismissed\|light\|375[\s\S]*?context check failed/],
    [{ contexts: swap('sticky-add-stuck', { dataStuck: false }, 1440) }, /sticky-add-stuck\|dark\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('sticky-add-stuck', { plate: 'rgba(0, 0, 0, 0)' }, 1440) }, /sticky-add-stuck\|dark\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('sticky-add-stuck', { arrivedUnderBar: 1 }, 375) }, /sticky-add-stuck\|light\|375[\s\S]*?context check failed/],
    [{ contexts: swap('sticky-add-stuck', { arrivedRows: 0 }, 375) }, /sticky-add-stuck\|light\|375[\s\S]*?context check failed/],
    [{ contexts: swap('header-320', { h1FromHeader: 137 }) }, /header-320\|light\|320[\s\S]*?context check failed/],
    [{ contexts: swap('more-320', { t500: menu851(false) }) }, /more-320\|light\|320[\s\S]*?context check failed/],
    [{ contexts: swap('pencil-320', { t0: { ...menu851(true), items: [{ name: 'Add workstream', x: 25, y: 121, right: 295, bottom: 165, clipped: true }] } }) }, /pencil-320\|light\|320[\s\S]*?context check failed/],
    [{ contexts: comb851Contexts(true).filter(e => e.context !== 'header-320') }, /header-320\|light\|320[\s\S]*?context missing/],
    [{ before: comb851Contexts(false).filter(e => e.context !== 'more-320') }, /more-320\|light\|320[\s\S]*?before context missing/],
    [{ contexts: swap('more-320', { axe: { violations: [{ id: 'aria-required-children', nodes: [['[data-section-menu]']] }] } }) }, /axe aria-required-children on this slice’s nodes/],
    [{ contexts: swap('header-320', { consoleErrors: ['TypeError: x'] }) }, /header-320\|light\|320[\s\S]*?console errors/],
    [{ contrast: contrast851(2.75, 4.41) }, /rest contrast below 3:1[\s\S]*?light/],
    [{ contrast: null }, /comb-fixes-85-contrast\.json missing/],
    [{ tasks: vocab84Tasks({ T07: { clicks: 4 } }) }, /T07 is above its baseline/],
    [{ tasks: vocab84Tasks({ T10: { keystrokes: 4 } }) }, /T10 is above its baseline/],
    [{ tasks: vocab84Tasks({ T02: { status: 'blocked' } }) }, /T02 did not complete/],
    [{ tasksBefore: vocab84Tasks({ T01: { clicks: 3 } }) }, /T01: the before run differs from step 0/],
  ]) {
    const { result, report } = await comb851Sheet(t, options);
    assert.notEqual(result.status, 0, String(reason));
    assert.match(report, reason, String(reason));
  }
});

// Profile 85.2: seven runtime contexts (the failed project at 1440 in both themes), the project-level sidebar and the
// named states as Must change (the archive, the drawers and a Progress section must move), the rest held, T02, T04
// and T08 at their measured paths, and no serious or critical axe node in the after matrix or its 320 run.
const COMB852 = [['tree-at-depth', 'light', 1440], ['tree-at-depth', 'dark', 375], ['undo-removal-feedback', 'light', 1440], ['undo-removal-feedback', 'dark', 375],
  ['project-failed-from-tree', 'light', 1440], ['project-failed-from-tree', 'dark', 1440], ['task-arrival', 'light', 1440], ['task-arrival', 'dark', 375],
  ['agent-modify-without-read', 'light', 1440], ['agent-modify-without-read', 'dark', 375], ['refused-conflict', 'light', 1440], ['refused-conflict', 'dark', 375],
  ['refused-rule-violation', 'light', 1440], ['refused-rule-violation', 'dark', 375]];
const tree852 = after => [
  { kind: 'root', name: 'Home renovation', depth: 0, textX: 46.7, doneRight: null, disclosureRight: null },
  { kind: 'page', name: 'Todos', depth: 1, textX: after ? 62.7 : 36, doneRight: null, disclosureRight: null },
  { kind: 'work', name: 'Kitchen', depth: 1, textX: 62.7, doneRight: null, disclosureRight: 227 },
  { kind: 'work', name: 'Garden', depth: 1, textX: 62.7, doneRight: after ? 227 : 139, disclosureRight: null },
  { kind: 'work', name: 'Cabinets', depth: 2, textX: 78.7, doneRight: null, disclosureRight: 227 },
  ...[1, 2, 3, 4, 5].map(level => ({ kind: 'work', name: `Level ${level}`, depth: level + 2, textX: after ? 94.7 + Math.min(level - 1, 2) * 16 + Math.max(level - 3, 0) * 8 : Math.min(94.7 + (level - 1) * 16, 110.7), doneRight: null, disclosureRight: level < 5 ? 227 : null, current: level === 5 ? 'page' : null })),
];
const comb852Entry = (context, theme, width, after) => {
  const base = { context, theme, width, screenshot: `comb-fixes-85-2-${context}-${theme}-${width}.png`, consoleErrors: [], axe: { violations: [] } };
  const refusal = /^refused-/.test(context) ? ['Failed to load resource: the server responded with a status of 409 (Conflict)'] : [];
  return { ...base, consoleErrors: context === 'project-failed-from-tree' ? ['Failed to load resource: the server responded with a status of 500 (Internal Server Error)'] : refusal, ...({
    'tree-at-depth': { rows: tree852(after) },
    'undo-removal-feedback': { removed: 'Removed the Markdown section.', undone: after ? 'The Markdown section is back.' : 'Undone: Removed the Markdown section.' },
    'project-failed-from-tree': { url: '/projects/project-kitchen', heading: after ? 'Couldn’t load Kitchen' : 'Couldn’t load this project', failure: after ? 'Its sections and tasks didn’t load.Try again' : 'Something went wrong while it was loading.Try again', within: after ? 'In Home renovation' : '',
      rootLevel: after ? 1 : 0, actions: after ? ['Workspace: Home, projects and Settings'] : [], rows: after ? [{ kind: 'work', name: 'Kitchen', depth: 1, textX: 62.7, current: 'page' }] : [] },
    'task-arrival': { arrived: 1, obscured: [], row: after ? 'Notify stakeholders Opened from linkHigh priority' : 'Notify stakeholders LinkedHigh priority' },
    'agent-modify-without-read': { card: after ? 'Cursor … Without Read tasks it can add tasks and change one whose id it has, but it can’t list or look up tasks. Revoke' : 'Cursor … Revoke' },
    'refused-conflict': { code: 'conflict', alert: 'Couldn’t add the Markdown section. Try again.' },
    'refused-rule-violation': { code: 'rule_violation', alert: after ? 'Couldn’t add the Markdown section. This page doesn’t accept it, so trying again won’t change it.' : 'Couldn’t add the Markdown section. Try again.' },
  })[context] };
};
const menu852 = { text: 'Menu', class: 'button button--sm', scope: 'product', x: 12, y: 2, width: 53, height: 44 };
const tree852Controls = after => [menu852, ...(after
  ? [['Workspace: Home, projects and Settings', 'button button--ghost button--sm nav-action nav-up', 12, 105], ['Add workstream', 'button button--ghost button--sm nav-action', 117, 110]]
  : [['All projects', 'icon-button icon-button--sm nav-action', 12, 44], ['Pages and workstreams', 'icon-button icon-button--sm nav-action', 183, 44]]).map(([text, cls, x, w]) => ({ text, class: cls, scope: 'product', x, y: 16, width: w, height: 44 })),
  { text: 'Kitchen', class: 'tree-link', scope: 'product', x: after ? 29 : 28, y: after ? 164 : 120, width: 198, height: 44 },
  ...(after ? [{ text: 'Choose pages…', class: 'button button--ghost button--sm nav-action tree-choose-pages', scope: 'product', x: 29, y: 120, width: 143, height: 44 }] : [])];
const comb852Contexts = after => COMB852.map(([context, theme, width]) => comb852Entry(context, theme, width, after));
const comb852Tasks = (edit = {}) => vocab84Tasks({ T02: { clicks: 2 }, T04: { keystrokes: 11 }, T08: { clicks: 3 }, ...edit });
async function comb852Sheet(t, { contexts = comb852Contexts(true), before = comb852Contexts(false), tasks = comb852Tasks(), tasksBefore = vocab84Tasks(), moved = false, cellId = 'search-dark-375', width = 375, texts = ['Cancel', 'Cancel'], route = '/search', axe = [[], []], narrow = [[], []], noNarrow = false, controls = null } = {}) {
  const f = await fixture(t);
  f.cell.id = cellId;
  f.cell.route = route;
  f.cell.viewport = { width, height: 900 };
  for (const phase of [0, 1]) await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
  for (const phase of [0, 1]) await f.json(phase, 'layout.json', { ...f.layout, viewport: width, document: width, immutable: [], planes: [{ ...f.layout.planes[0], width, y: 0 }], controls: [{ text: texts[phase], scope: 'product', x: phase && moved ? 40 : 0, y: 0, width: 80, height: 44 }] });
  if (controls) for (const phase of [0, 1]) await f.json(phase, 'layout.json', { ...f.layout, viewport: width, document: width, immutable: [], planes: [{ ...f.layout.planes[0], width, y: 0 }], controls: controls[phase] });
  for (const phase of [0, 1]) await f.json(phase, 'axe.json', { violations: axe[phase], incomplete: [] });
  // The 320 run sits beside each matrix directory, as `<commit>-w320`.
  for (const phase of noNarrow ? [] : [0, 1]) {
    const dir = f.dirs[phase] + '-w320';
    await mkdir(dir, { recursive: true });
    t.after(() => rm(dir, { recursive: true, force: true }));
    await writeFile(join(dir, 'index.json'), JSON.stringify({ commit: phase ? 'after' : 'before', cells: [{ id: 'kitchen-more-light-320', status: 'captured', artifacts: { axe: 'axe.json' } }] }));
    await writeFile(join(dir, 'axe.json'), JSON.stringify({ violations: narrow[phase], incomplete: [] }));
  }
  await f.json(0, 'comb-fixes-85-2-contexts.json', { commit: 'before', before: true, entries: before });
  await f.json(0, 'comb-fixes-85-2-verification.json', { commit: 'before', before: true, tasks: tasksBefore });
  for (const e of [...before, ...contexts]) for (const phase of [0, 1]) await writeFile(join(f.dirs[phase], e.screenshot), 'context image');
  await f.json(1, 'comb-fixes-85-2-contexts.json', { commit: 'after', before: false, entries: contexts });
  await f.json(1, 'comb-fixes-85-2-verification.json', { commit: 'after', before: false, tasks });
  const result = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '85.2'], { encoding: 'utf8' });
  return { result, dirs: f.dirs, report: await readFile(join(f.dirs[2], 'report.json'), 'utf8').catch(() => result.stderr) };
}

test('profile 85.2 accepts the context pairs, a held cell, moved Must cells, an unmoved Must cell, the measured tasks and a clean axe run, and shows them', async t => {
  const held = await comb852Sheet(t);
  assert.equal(held.result.status, 0, held.report);
  const html = await readFile(join(held.dirs[2], 'index.html'), 'utf8');
  assert.match(html, /<title>Slice 85\.2 · Comb fixes: navigation, words and states · Gate 2<\/title>/);
  for (const [context, theme, width] of COMB852) for (const phase of ['before', 'after']) assert.ok(html.includes(`${phase}-comb-fixes-85-2-${context}-${theme}-${width}.png`), `${phase} ${context} ${theme} ${width}`);
  assert.doesNotMatch(html, /Missing evidence/);
  assert.match(html, /<th>T04<\/th><td>1 \/ 0 \(after at most 1 \/ 11\)<\/td><td>1 \/ 0<\/td><td>1 \/ 11<\/td><td>completed<\/td>/);
  assert.match(html, /<th>T02<\/th><td>3 \/ 19 \(after at most 2 \/ 19\)<\/td><td>3 \/ 19<\/td><td>2 \/ 19<\/td>/);
  assert.match(html, /Serious and critical axe nodes[\s\S]*320 run \(1 cells\)<\/th><td>0<\/td><td>0<\/td>/);
  for (const [cellId, width, route] of [['nested-projects-project-light-1440', 1440, '/projects/project-renovation'], ['agent-heavy-project-dark-1024', 1024, '/projects/project-work-manager'],
    ['archive-dark-375', 375, '/projects/project-renovation/pages/archive'], ['kitchen-task-drawer-dark-375', 375, '/projects/project-kitchen'], ['kitchen-error-light-375', 375, '/projects/project-kitchen'],
    ['busy-week-dashboard-dark-375', 375, '/app'], ['overdue-chaos-dashboard-light-1024', 1024, '/app'], ['settings-agents-light-375', 375, '/settings/agents'], ['not-a-route-dark-1440', 1440, '/not-a-route']]) {
    const moved = await comb852Sheet(t, { moved: true, cellId, width, route });
    assert.equal(moved.result.status, 0, `${cellId}: ${moved.report}`);
    assert.match(await readFile(join(moved.dirs[2], 'index.html'), 'utf8'), new RegExp(`Must change and May change matrix cells[\\s\\S]*${cellId}`));
  }
  const still = await comb852Sheet(t, { cellId: 'kitchen-refused-light-1440', width: 1440, route: '/projects/project-kitchen' });
  assert.equal(still.result.status, 0, still.report);
  // At 375 the closed drawer's tree controls are measured; in a held phone cell they are set aside and reported.
  const kitchen375 = { cellId: 'kitchen-loading-dark-375', width: 375, route: '/projects/project-kitchen' };
  const drawer = await comb852Sheet(t, { ...kitchen375, controls: [tree852Controls(false), tree852Controls(true)] });
  assert.equal(drawer.result.status, 0, drawer.report);
  assert.match(drawer.report, /the closed drawer’s tree controls \(R11, R12, R16\)[\s\S]*All projects[\s\S]*Workspace: Home, projects and Settings/);
  // R22's hidden native picker (1 px, tabindex -1, aria-hidden) is a census exception, not a small target.
  const picker = { text: '', class: 'date-field__picker', scope: 'product', x: 0, y: 0, width: 1, height: 1 };
  const drawn = await comb852Sheet(t, { cellId: 'kitchen-task-drawer-light-1440', width: 1440, route: '/projects/project-kitchen', controls: [[menu852], [menu852, picker]] });
  assert.equal(drawn.result.status, 0, drawn.report);
  assert.match(await readFile(join(drawn.dirs[2], 'index.html'), 'utf8'), /kitchen-task-drawer-light-1440 ·  · slice 85\.2 R22/);
  // A colour-contrast node the baseline's 320 run had is counted before, not failed after.
  const was = await comb852Sheet(t, { narrow: [[{ id: 'color-contrast', impact: 'serious', nodes: [{ target: ['.muted'] }] }], []] });
  assert.equal(was.result.status, 0, was.report);
  assert.match(await readFile(join(was.dirs[2], 'index.html'), 'utf8'), /320 run \(1 cells\)<\/th><td>1<\/td><td>0<\/td>/);
});

test('profile 85.2 fails a moved held cell, an unmoved moving cell, a failed context check, a missing context, a costlier task, a serious axe node and a missing 320 run', async t => {
  const swap = (context, edit, width) => comb852Contexts(true).map(e => e.context === context && (width === undefined || e.width === width) ? { ...e, ...edit } : e);
  const serious = [{ id: 'target-size', impact: 'serious', nodes: [{ target: ['.task-row__delete'] }] }];
  for (const [options, reason] of [
    [{ moved: true }, /"changes"/],
    [{ moved: true, cellId: 'empty-dashboard-light-1440', width: 1440, route: '/app' }, /"changes"/],
    [{ moved: true, cellId: 'phone-menu-dark-375', width: 375, route: '/app' }, /"changes"/],
    [{ moved: true, cellId: 'agent-heavy-project-light-375', width: 375, route: '/projects/project-work-manager' }, /"changes"/],
    [{ moved: true, cellId: 'kitchen-loading-dark-375', width: 375, route: '/projects/project-kitchen' }, /"changes"/],
    [{ cellId: 'archive-light-1440', width: 1440, route: '/projects/project-renovation/pages/archive' }, /archive-light-1440[\s\S]*?Must change cell did not move/],
    [{ cellId: 'kitchen-task-drawer-dark-375', width: 375, route: '/projects/project-kitchen' }, /kitchen-task-drawer-dark-375[\s\S]*?Must change cell did not move/],
    [{ contexts: swap('tree-at-depth', { rows: tree852(false) }, 1440) }, /tree-at-depth\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('undo-removal-feedback', { undone: 'Undone: Removed the Markdown section.' }, 375) }, /undo-removal-feedback\|dark\|375[\s\S]*?context check failed/],
    [{ contexts: swap('project-failed-from-tree', { heading: 'Couldn’t load this project' }, 1440) }, /project-failed-from-tree\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('project-failed-from-tree', { within: '' }, 1440) }, /project-failed-from-tree\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('project-failed-from-tree', { rootLevel: 0 }, 1440) }, /project-failed-from-tree\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('task-arrival', { row: 'Notify stakeholders LinkedHigh priority' }, 1440) }, /task-arrival\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('task-arrival', { obscured: [{ button: 'Export legacy records, open details', by: 'label.quick-create__title' }] }, 375) }, /task-arrival\|dark\|375[\s\S]*?context check failed/],
    [{ contexts: swap('agent-modify-without-read', { card: 'Cursor … Revoke' }, 1440) }, /agent-modify-without-read\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('refused-conflict', { alert: 'Couldn’t add the Markdown section. This page doesn’t accept it, so trying again won’t change it.' }, 1440) }, /refused-conflict\|light\|1440[\s\S]*?context check failed/],
    [{ contexts: swap('refused-rule-violation', { alert: 'Couldn’t add the Markdown section. Try again.' }, 375) }, /refused-rule-violation\|dark\|375[\s\S]*?context check failed/],
    [{ contexts: swap('refused-rule-violation', { alert: 'Couldn’t add the Markdown section. Audit refusal: closed, so trying again won’t change it.' }, 375) }, /refused-rule-violation\|dark\|375[\s\S]*?context check failed/],
    [{ contexts: comb852Contexts(true).filter(e => e.context !== 'agent-modify-without-read') }, /agent-modify-without-read\|light\|1440[\s\S]*?context missing/],
    [{ before: comb852Contexts(false).filter(e => e.context !== 'tree-at-depth') }, /tree-at-depth\|light\|1440[\s\S]*?before context missing/],
    [{ contexts: swap('tree-at-depth', { axe: { violations: [{ id: 'aria-required-children', nodes: [['[data-nav-choose-pages]']] }] } }, 1440) }, /axe aria-required-children on this slice’s nodes/],
    [{ contexts: swap('undo-removal-feedback', { consoleErrors: ['TypeError: x'] }, 1440) }, /undo-removal-feedback\|light\|1440[\s\S]*?console errors/],
    [{ contexts: swap('undo-removal-feedback', { consoleErrors: ['Failed to load resource: the server responded with a status of 409 (Conflict)'] }, 1440) }, /undo-removal-feedback\|light\|1440[\s\S]*?console errors/],
    [{ tasks: comb852Tasks({ T02: { clicks: 3 } }) }, /T02 is above its baseline/],
    [{ tasks: comb852Tasks({ T04: { keystrokes: 12 } }) }, /T04 is above its baseline/],
    [{ tasks: comb852Tasks({ T07: { clicks: 4 } }) }, /T07 is above its baseline/],
    [{ tasks: comb852Tasks({ T10: { keystrokes: 4 } }) }, /T10 is above its baseline/],
    [{ tasksBefore: vocab84Tasks({ T04: { keystrokes: 11 } }) }, /T04: the before run differs from step 0/],
    [{ axe: [[], serious] }, /serious or critical axe target-size/],
    [{ axe: [serious, serious] }, /serious or critical axe target-size/],
    [{ narrow: [[], serious] }, /320 run: serious or critical axe target-size/],
    [{ noNarrow: true }, /320 run missing/],
    // Outside the drawer's tree a held phone cell is still gated, and a visible 1 px control is still a small target.
    [{ cellId: 'kitchen-loading-dark-375', width: 375, route: '/projects/project-kitchen', controls: [tree852Controls(false), [...tree852Controls(true), { text: 'Retry', class: 'button', scope: 'product', x: 12, y: 500, width: 80, height: 44 }]] }, /"count"/],
    [{ cellId: 'kitchen-task-drawer-light-1440', width: 1440, route: '/projects/project-kitchen', controls: [[menu852], [menu852, { text: '', class: 'date-field__input', scope: 'product', x: 0, y: 0, width: 1, height: 1 }]] }, /target under 24 px/],
  ]) {
    const { result, report } = await comb852Sheet(t, options);
    assert.notEqual(result.status, 0, String(reason));
    assert.match(report, reason, String(reason));
  }
});

async function feedbackSheet(t,{ changed = false, open = false, overflow = false, badGeometry = false, missingFocus = false } = {}) {
  const f = await fixture(t);
  f.cell.state = open ? 'remove-feedback' : 'populated';
  f.cell.viewport = { width: 375, height: 812 };
  for (const phase of [0, 1]) await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
  await f.json(1, 'layout.json', { ...f.layout, viewport: 375, document: overflow ? 400 : 375,
    planes: [{ ...f.layout.planes[0], y: changed ? 20 : 0 }] });
  await f.json(1, 'tasks/tasks.json', [{ id: 'T05', status: 'completed', clicks: 2, keystrokes: 0, deadEnds: 0 }, { id: 'T09', status: 'completed', clicks: 1, keystrokes: 0, deadEnds: 0 }]);
  await f.json(1, 'feedback-verification.json', { complete: true, entries: ['dark', 'light'].flatMap(theme => [1440, 375].map(width => ({ theme, width,
    inlineClearance: badGeometry ? -10 : 16, drawerIntersection: false, focusedIntersection: false, transient: 1,
    fallbacks: ['forced-colors', 'reduced-transparency'].map(mode => ({ mode, backdropFilter: 'none' })),
    suppression: width === 375 ? { hidden: true, returned: true } : null,
  }))), focus: missingFocus ? [] : ['remove-listed', 'remove-unlisted', 'task-delete', 'project-archive', 'header-transition', 'cross-owner', 'archive-restore', 'todos-complete'].map(row => ({ row, passed: true })) });
  const result = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '74'], { encoding: 'utf8' });
  return { result, dirs: f.dirs, report: await readFile(join(f.dirs[2], 'report.json'), 'utf8').catch(() => result.stderr) };
}

// Profile 85.4 (Slice 85.4's close-out fixes): the "before" matrix is `CX`'s capture, the `task-remove-feedback`
// surface's before comes from `--context-before`, and the 320 run beside each matrix is swept for in-word breaks.
const SURF854 = [['light', 375], ['dark', 375], ['light', 320], ['dark', 320]];
const surf854 = (theme, width, edit = {}) => ({ surface: 'task-remove-feedback', group: 'feedback', seed: 'nested-projects', theme, width, route: '/projects/project-kitchen', consoleErrors: [],
  frames: [{ name: 'main', screenshot: `comb/task-remove-feedback-${theme}-${width}.png`, toast: 'Removed “Choose appliance finishes”.', overflow: { document: width, viewport: width }, axe: { violations: [], incomplete: [] } }], ...edit });
async function sheet854(t, { cellId = 'search-dark-375', width = 375, route = '/search', moved = false, surfaces = SURF854.map(([theme, w]) => surf854(theme, w)), noSurfaces = false, narrowHits = [[], []], narrowSweep = true, matrixHits = [[], []], matrixSweep = true, scrollRegions = [], extraControls = [[], []], immutable = [[], []], narrowLayout = {} } = {}) {
  const f = await fixture(t);
  f.cell.id = cellId; f.cell.route = route; f.cell.viewport = { width, height: 900 };
  for (const phase of [0, 1]) await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
  // The matrix layouts carry the in-word break sweep (the after matrix is swept too) and the after's scroll regions.
  for (const phase of [0, 1]) await f.json(phase, 'layout.json', { ...f.layout, viewport: width, document: width, ...(matrixSweep || !phase ? { wordBreaks: matrixHits[phase] } : {}), scrollRegions: phase ? scrollRegions : [], planes: [{ ...f.layout.planes[0], width, y: 0 }], immutable: immutable[phase], controls: [{ text: 'Cancel', scope: 'product', x: phase && moved ? 40 : 0, y: 0, width: 80, height: 44 }, ...extraControls[phase],
    // The census asks every Lab cell for its Controls panel.
    ...(route === '/prototype/design' ? [{ text: 'Primary · Rest', scope: 'product', x: 0, y: 60, width: 120, height: 44 }] : [])] });
  for (const phase of [0, 1]) await f.json(phase, 'axe.json', { violations: [], incomplete: [] });
  for (const phase of [0, 1]) {
    const dir = f.dirs[phase] + '-w320';
    await mkdir(dir, { recursive: true });
    t.after(() => rm(dir, { recursive: true, force: true }));
    await writeFile(join(dir, 'index.json'), JSON.stringify({ commit: phase ? 'after' : 'before', cells: [{ id: 'kitchen-remove-feedback-light-320', status: 'captured', artifacts: { axe: 'axe.json', layout: 'layout.json', screenshot: 'shot.png' } }] }));
    await writeFile(join(dir, 'axe.json'), JSON.stringify({ violations: [], incomplete: [] }));
    await writeFile(join(dir, 'layout.json'), JSON.stringify({ viewport: 320, document: 320, scrollRegions: [{ class: 'workspace', width: 320, scrollWidth: 320 }], ...(phase ? narrowLayout : {}), ...(narrowSweep ? { wordBreaks: narrowHits[phase] } : {}) }));
    await writeFile(join(dir, 'shot.png'), 'narrow image');
  }
  // The surface's before sits in its own capture (the rig at `<plan-accept>`), named by `--context-before`.
  const contextBefore = join(f.dirs[0], '..', 'context-before');
  for (const [dir, list] of [[contextBefore, SURF854.map(([theme, w]) => surf854(theme, w))], [f.dirs[1], noSurfaces ? null : surfaces]]) {
    await mkdir(join(dir, 'comb'), { recursive: true });
    if (list) await writeFile(join(dir, 'comb', 'surfaces.json'), JSON.stringify({ entries: list }));
    for (const [theme, w] of SURF854) await writeFile(join(dir, 'comb', `task-remove-feedback-${theme}-${w}.png`), 'surface image');
  }
  const result = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '85.4', '--context-before', contextBefore], { encoding: 'utf8' });
  return { result, dirs: f.dirs, report: await readFile(join(f.dirs[2], 'report.json'), 'utf8').catch(() => result.stderr) };
}

test('profile 85.4 accepts a held cell, moved Must cells, the task-remove-feedback pairs and a clean 320 run, and shows them', async t => {
  const held = await sheet854(t, { cellId: 'busy-week-project-dark-1440', width: 1440, route: '/projects/project-launch' });
  assert.equal(held.result.status, 0, held.report);
  const html = await readFile(join(held.dirs[2], 'index.html'), 'utf8');
  assert.match(html, /<title>Slice 85\.4 · Close-out fixes · Gate 2<\/title>/);
  for (const [theme, width] of SURF854) for (const phase of ['before', 'after']) assert.ok(html.includes(`${phase}-task-remove-feedback-${theme}-${width}.png`), `${phase} ${theme} ${width}`);
  assert.match(html, /In-word breaks in the matrix and the 320 run[\s\S]*2 cells swept · 0 after/);
  // A held workspace-level cell loses Calendar and Search from its (closed) drawer's tree: set aside and reported (RP).
  const tree = (text, y) => ({ text, class: 'tree-link', scope: 'product', x: 12, y, width: 215, height: 44 });
  const drawer = await sheet854(t, { cellId: 'settings-dark-375', route: '/settings', extraControls: [[tree('Home', 16), tree('Calendar', 64), tree('Search', 112), tree('Settings', 341)], [tree('Home', 16), tree('Settings', 245)]] });
  assert.equal(drawer.result.status, 0, drawer.report);
  assert.match(drawer.report, /the closed drawer’s tree controls \(RP\)[\s\S]*Calendar/);
  // A May cell's drawer region that is gone with the two rows is reported, not failed.
  const box = { id: 'dialog:0:control:7', x: 29, y: 385, width: 198, height: 44 };
  const menu = await sheet854(t, { moved: true, cellId: 'phone-menu-dark-375', route: '/app', immutable: [[box], []] });
  assert.equal(menu.result.status, 0, menu.report);
  // Slice 85.2 R22's hidden native date picker stays a reported census exception.
  const picker = { text: '', class: 'date-field__picker', tag: 'input', scope: 'product', x: 0, y: 300, width: 1, height: 1 };
  const drawerPicker = await sheet854(t, { cellId: 'kitchen-task-drawer-light-375', route: '/projects/project-kitchen', extraControls: [[picker], [picker]] });
  assert.equal(drawerPicker.result.status, 0, drawerPicker.report);
  assert.match(drawerPicker.report, /hidden native date picker/);
  // The Lab's 375 cells are in the sideways-scroll census: a region that fits passes.
  const lab = await sheet854(t, { moved: true, cellId: 'prototype-design-light-375', route: '/prototype/design', scrollRegions: [{ class: 'workspace', width: 375, scrollWidth: 375 }] });
  assert.equal(lab.result.status, 0, lab.report);
  for (const [cellId, width, route] of [['calendar-light-1440', 1440, '/calendar'], ['search-dark-375', 375, '/search'], ['prototype-design-light-375', 375, '/prototype/design'],
    ['kitchen-remove-feedback-dark-375', 375, '/projects/project-kitchen'], ['nested-projects-dashboard-light-1024', 1024, '/app'], ['settings-agents-dark-1440', 1440, '/settings/agents'],
    ['phone-menu-light-375', 375, '/app'], ['kitchen-collapsed-light-375', 375, '/projects/project-kitchen'], ['kitchen-grid-dark-375', 375, '/projects/project-kitchen'],
    ['dev-panel-light-1440', 1440, '/app'], ['new-project-dark-1440', 1440, '/app'], ['new-project-light-375', 375, '/app']]) {
    const moved = await sheet854(t, { moved: true, cellId, width, route });
    assert.equal(moved.result.status, 0, `${cellId}: ${moved.report}`);
    assert.match(await readFile(join(moved.dirs[2], 'index.html'), 'utf8'), new RegExp(`Must change and May change matrix cells[\\s\\S]*${cellId}`));
  }
});

test('profile 85.4 fails a moved held cell, an unmoved moving cell, a missing or errored surface, a 320 in-word break and a missing 320 sweep', async t => {
  // A project cell at 375 with no step to undo is held (RU wraps the history row only while a step exists).
  for (const [cellId, width, route] of [['busy-week-project-dark-1440', 1440, '/projects/project-launch'], ['settings-agents-dark-375', 375, '/settings/agents'], ['prototype-state-light-1024', 1024, '/prototype/state'],
    ['kitchen-more-light-375', 375, '/projects/project-kitchen'], ['nested-projects-project-dark-375', 375, '/projects/project-renovation'], ['dev-panel-dark-375', 375, '/app']]) {
    const held = await sheet854(t, { moved: true, cellId, width, route });
    assert.equal(held.result.status, 1, cellId);
  }
  for (const [cellId, width, route] of [['prototype-design-light-375', 375, '/prototype/design'], ['kitchen-remove-feedback-dark-375', 375, '/projects/project-kitchen'], ['calendar-dark-1440', 1440, '/calendar'], ['kitchen-collapsed-dark-375', 375, '/projects/project-kitchen'], ['kitchen-grid-light-375', 375, '/projects/project-kitchen']]) {
    const still = await sheet854(t, { cellId, width, route });
    assert.equal(still.result.status, 1, cellId);
    assert.match(still.report, /Must change cell did not move/);
  }
  const none = await sheet854(t, { noSurfaces: true });
  assert.equal(none.result.status, 1);
  assert.match(none.report, /surfaces\.json missing/);
  const errored = await sheet854(t, { surfaces: SURF854.map(([theme, w]) => surf854(theme, w, theme === 'dark' && w === 320 ? { error: 'Timeout' } : {})) });
  assert.equal(errored.result.status, 1);
  assert.match(errored.report, /task-remove-feedback\|dark\|320[\s\S]*surface missing or errored/);
  const sideways = await sheet854(t, { surfaces: SURF854.map(([theme, w]) => surf854(theme, w, w === 320 ? { frames: [{ ...surf854(theme, w).frames[0], overflow: { document: 360, viewport: 320 } }] } : {})) });
  assert.equal(sideways.result.status, 1);
  assert.match(sideways.report, /scrolls sideways/);
  const broken = await sheet854(t, { narrowHits: [[], [{ element: 'span.toast__message', text: 'Removed', breaks: 'Re|moved' }]] });
  assert.equal(broken.result.status, 1);
  assert.match(broken.report, /in-word break/);
  const unswept = await sheet854(t, { narrowSweep: false });
  assert.equal(unswept.result.status, 1);
  assert.match(unswept.report, /in-word break sweep missing/);
  // The 320 run is in the sideways-scroll census too: the page and its scroll regions fit 320 px.
  for (const narrowLayout of [{ document: 360 }, { scrollRegions: [{ class: 'workspace', width: 320, scrollWidth: 566 }] }]) {
    const wide = await sheet854(t, { narrowLayout });
    assert.equal(wide.result.status, 1, JSON.stringify(narrowLayout));
    assert.match(wide.report, /kitchen-remove-feedback-light-320[\s\S]*320 run: scrolls sideways/);
  }
  // The after matrix is swept as well as the 320 run.
  const matrixBroken = await sheet854(t, { cellId: 'busy-week-project-dark-1440', width: 1440, route: '/projects/project-launch', matrixHits: [[], [{ element: 'span.toast__message', text: 'Removed', breaks: 'Re|moved' }]] });
  assert.equal(matrixBroken.result.status, 1);
  assert.match(matrixBroken.report, /busy-week-project-dark-1440[\s\S]*in-word break/);
  const matrixUnswept = await sheet854(t, { cellId: 'busy-week-project-dark-1440', width: 1440, route: '/projects/project-launch', matrixSweep: false });
  assert.equal(matrixUnswept.result.status, 1);
  assert.match(matrixUnswept.report, /busy-week-project-dark-1440[\s\S]*in-word break sweep missing/);
  // The Lab's 375 cells are no longer exempt from the scroll-region census (RL); the state page still is.
  const labSideways = await sheet854(t, { moved: true, cellId: 'prototype-design-dark-375', route: '/prototype/design', scrollRegions: [{ class: 'workspace', width: 375, scrollWidth: 621 }] });
  assert.equal(labSideways.result.status, 1);
  assert.match(labSideways.report, /prototype-design-dark-375[\s\S]*scroll region scrolls sideways/);
});

// Profile 85.5 (Slice 85.5's container layout pass): the before is `e56c93a`'s matrix and its container layout set; the
// after adds the canvas bar to every canvas, so a canvas cell at 1440 and 1024 must move; the 320 run is swept; the
// container layout capture (`container-layout/container-layout.json`, `container-layout/frames/strips.json`) must be
// complete and error-free; and a dialog, drawer, toast or form region never moves, even in a moving cell.
async function sheet855(t, { cellId = 'busy-week-project-dark-1440', width = 1440, route = '/projects/project-launch', moved = false, immutable = [[], []],
  product = { complete: true, entries: [{ file: 'product-launch-grid-current-rest-1440-dark.png', row: 'launch-grid', state: 'rest', device: '1440', theme: 'dark' }] },
  strips = { strips: [{ name: 'switch-flow-to-grid', device: { id: '1440' }, theme: 'dark', note: 'n', frames: [{ file: 'frames/a.png', label: 'before' }, { file: 'frames/b.png', label: 'after' }] }] },
  narrowLayout = {}, narrowHits = [[], []], extraControls = [[], []] } = {}) {
  const f = await fixture(t);
  f.cell.id = cellId; f.cell.route = route; f.cell.viewport = { width, height: 900 };
  for (const phase of [0, 1]) await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
  for (const phase of [0, 1]) await f.json(phase, 'layout.json', { ...f.layout, viewport: width, document: width, wordBreaks: [], immutable: immutable[phase],
    planes: [{ ...f.layout.planes[0], width, y: 0 }],
    controls: [{ text: 'Cancel', scope: 'product', x: 0, y: phase && moved ? 52 : 0, width: 80, height: 44 },
      ...(route === '/prototype/design' ? [{ text: 'Primary · Rest', scope: 'product', x: 0, y: 60, width: 120, height: 44 }] : []), ...extraControls[phase]] });
  for (const phase of [0, 1]) await f.json(phase, 'axe.json', { violations: [], incomplete: [] });
  for (const phase of [0, 1]) {
    const dir = f.dirs[phase] + '-w320';
    await mkdir(dir, { recursive: true });
    t.after(() => rm(dir, { recursive: true, force: true }));
    await writeFile(join(dir, 'index.json'), JSON.stringify({ commit: phase ? 'after' : 'before', cells: [{ id: 'kitchen-grid-light-320', status: 'captured', artifacts: { axe: 'axe.json', layout: 'layout.json', screenshot: 'shot.png' } }] }));
    await writeFile(join(dir, 'axe.json'), JSON.stringify({ violations: [], incomplete: [] }));
    await writeFile(join(dir, 'layout.json'), JSON.stringify({ viewport: 320, document: 320, scrollRegions: [], wordBreaks: narrowHits[phase], ...(phase ? narrowLayout : {}) }));
    await writeFile(join(dir, 'shot.png'), 'narrow image');
  }
  await mkdir(join(f.dirs[1], 'container-layout', 'frames'), { recursive: true });
  if (product) await writeFile(join(f.dirs[1], 'container-layout', 'container-layout.json'), JSON.stringify({ commit: 'after', part: 'product', ...product }));
  if (strips) await writeFile(join(f.dirs[1], 'container-layout', 'frames', 'strips.json'), JSON.stringify({ commit: 'after', rate: 0.05, ...strips }));
  const result = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '85.5'], { encoding: 'utf8' });
  return { result, dirs: f.dirs, report: await readFile(join(f.dirs[2], 'report.json'), 'utf8').catch(() => result.stderr) };
}

test('profile 85.5 accepts moved canvas cells, held cells, the Lab and the panel, and a complete container layout capture', async t => {
  for (const [cellId, width, route] of [['busy-week-project-dark-1440', 1440, '/projects/project-launch'], ['kitchen-grid-light-1024', 1024, '/projects/project-kitchen'],
    ['kitchen-archived-dark-1440', 1440, '/projects/project-legacy'], ['kitchen-section-create-light-1024', 1024, '/projects/project-kitchen'],
    ['nested-projects-project-dark-375', 375, '/projects/project-renovation'], ['prototype-design-light-1440', 1440, '/prototype/design'], ['dev-panel-dark-1024', 1024, '/app']]) {
    const run = await sheet855(t, { moved: true, cellId, width, route });
    assert.equal(run.result.status, 0, `${cellId}: ${run.report}`);
    assert.match(await readFile(join(run.dirs[2], 'index.html'), 'utf8'), new RegExp(`Must change and May change matrix cells[\\s\\S]*${cellId}`));
  }
  // A canvas cell at 375 may hold still (the picker is hidden below 48rem); a held cell that holds still passes.
  for (const [cellId, width, route] of [['kitchen-more-light-375', 375, '/projects/project-kitchen'], ['todos-dark-1440', 1440, '/projects/project-renovation/pages/todos'], ['nested-projects-dashboard-light-1024', 1024, '/app']]) {
    const still = await sheet855(t, { cellId, width, route });
    assert.equal(still.result.status, 0, `${cellId}: ${still.report}`);
  }
  // The development panel (and the state page, which shows its controls) loses its layout switch: the panel's own
  // regions move up, reported, not failed.
  const panelBox = { id: 'dialog:0:control:16', x: 25, y: 902, width: 60, height: 38 };
  for (const [cellId, route] of [['dev-panel-dark-1440', '/app'], ['prototype-state-light-1440', '/prototype/state']]) {
    const panel = await sheet855(t, { moved: true, cellId, route, immutable: [[panelBox], [{ ...panelBox, y: 811 }]] });
    assert.equal(panel.result.status, 0, `${cellId}: ${panel.report}`);
  }
  // The end "Add section" is as tall as the picker's 36 px track: a reported census exception beside 32 and 40 px buttons.
  const button = (text, height, y) => ({ text, class: 'button button--ghost', tag: 'button', scope: 'product', x: 0, y, width: 120, height });
  const heights = [[button('Edit', 32, 100), button('Add task', 40, 200), button('Add a section', 40, 300)], [button('Edit', 32, 152), button('Add task', 40, 252), button('Add section', 36, 352)]];
  const endAdd = await sheet855(t, { moved: true, extraControls: heights });
  assert.equal(endAdd.result.status, 0, endAdd.report);
  assert.match(endAdd.report, /the end Add section matches the picker/);
  const ok = await sheet855(t, { moved: true });
  const html = await readFile(join(ok.dirs[2], 'index.html'), 'utf8');
  assert.match(html, /<title>Slice 85\.5 · Container layout pass · Gate 2<\/title>/);
  assert.match(html, /Container layout capture[\s\S]*1 stills · 1 strips/);
});

test('profile 85.5 fails a moved held cell, an unmoved canvas cell, a moved dialog, a broken capture and a bad 320 run', async t => {
  for (const [cellId, width, route] of [['todos-dark-1440', 1440, '/projects/project-renovation/pages/todos'], ['archive-light-375', 375, '/projects/project-renovation/pages/archive'],
    ['nested-projects-dashboard-light-1024', 1024, '/app'], ['settings-dark-1440', 1440, '/settings'], ['phone-menu-light-375', 375, '/app']]) {
    const held = await sheet855(t, { moved: true, cellId, width, route });
    assert.equal(held.result.status, 1, cellId);
  }
  for (const [cellId, width, route] of [['busy-week-project-dark-1440', 1440, '/projects/project-launch'], ['kitchen-collapsed-light-1024', 1024, '/projects/project-kitchen']]) {
    const still = await sheet855(t, { cellId, width, route });
    assert.equal(still.result.status, 1, cellId);
    assert.match(still.report, /Must change cell did not move/);
  }
  // The dialog over a moving canvas holds still.
  const box = { id: 'dialog:0:control:1', x: 400, y: 200, width: 120, height: 44 };
  const dialog = await sheet855(t, { moved: true, cellId: 'kitchen-section-create-dark-1440', route: '/projects/project-kitchen', immutable: [[box], [{ ...box, y: 252 }]] });
  assert.equal(dialog.result.status, 1);
  assert.match(dialog.report, /dialog, drawer, toast or form region moved/);
  const button = (text, height, y) => ({ text, class: 'button button--ghost', tag: 'button', scope: 'product', x: 0, y, width: 120, height });
  const third = await sheet855(t, { moved: true, extraControls: [[], [button('Edit', 32, 100), button('Add task', 40, 200), button('Open', 36, 300)]] });
  assert.equal(third.result.status, 1);
  assert.match(third.report, /more than two button heights/);
  const missing = await sheet855(t, { moved: true, product: null });
  assert.match(missing.report, /container-layout\.json missing/);
  const incomplete = await sheet855(t, { moved: true, product: { complete: false, entries: [] } });
  assert.match(incomplete.report, /container layout capture incomplete/);
  const errored = await sheet855(t, { moved: true, product: { complete: true, entries: [{ file: 'x.png', row: 'r', state: 's', device: '1440', theme: 'dark', error: 'Timeout' }] } });
  assert.match(errored.report, /container layout still errored/);
  const noStrips = await sheet855(t, { moved: true, strips: null });
  assert.match(noStrips.report, /strips\.json missing/);
  const badStrip = await sheet855(t, { moved: true, strips: { strips: [{ name: 'switch-flow-to-grid', device: { id: '1440' }, theme: 'dark', note: '', frames: [], error: 'Timeout' }] } });
  assert.match(badStrip.report, /strip errored or empty/);
  for (const r of [missing, incomplete, errored, noStrips, badStrip]) assert.equal(r.result.status, 1);
  const broken = await sheet855(t, { moved: true, narrowHits: [[], [{ element: 'h2', text: 'Reflections', breaks: 'Re|flections' }]] });
  assert.equal(broken.result.status, 1);
  assert.match(broken.report, /in-word break/);
  const wide = await sheet855(t, { moved: true, narrowLayout: { document: 360 } });
  assert.equal(wide.result.status, 1);
  assert.match(wide.report, /320 run: scrolls sideways/);
});

test('profile 74 renders all twenty findings, copies feedback images and reports unpaired visual evidence', async t => {
  const f = await feedbackSheet(t);
  const verification = JSON.parse(await readFile(join(f.dirs[1], 'feedback-verification.json'), 'utf8'));
  verification.focus[0] = { ...verification.focus[0], theme: 'dark', width: 1440,
    screenshot: 'feedback-remove-listed-dark-1440.png', intersectsActedRegion: true };
  await writeFile(join(f.dirs[1], verification.focus[0].screenshot), 'feedback screenshot');
  await writeFile(join(f.dirs[1], 'feedback-verification.json'), JSON.stringify(verification));
  const result = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '74'], { encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  const html = await readFile(join(f.dirs[2], 'index.html'), 'utf8');
  assert.match(html, /<title>Slice 74 · Feedback/);
  const report = JSON.parse(await readFile(join(f.dirs[2], 'report.json'), 'utf8'));
  const ids = ['W1-036', 'L4-026', 'L3-009', 'L6-016', 'L3-010', 'W1-037', 'W2-021', 'L1-023', 'L3-005', 'L6-015', 'W1-013', 'W4-007', 'L3-020', 'W1-047', 'W2-029', 'L3-021', 'W4-021', 'L4-010', 'W3-004', 'W4-020'];
  assert.deepEqual(report.feedbackFindings.map(row => row.id).sort(), ids.sort());
  for (const id of ids) assert.ok(html.includes(id), id);
  assert.match(html, /After only; baseline capture unavailable/);
  assert.match(html, /intersects acted region: true/);
  assert.equal(await readFile(join(f.dirs[2], verification.focus[0].screenshot), 'utf8'), 'feedback screenshot');
  assert.ok(report.feedbackVisualPairs.some(row => row.status === 'missing before and after'));
  assert.ok(report.feedbackVisualPairs.some(row => row.status === 'after only'));
  assert.match(html, /Visual evidence gaps/);
  await writeFile(join(f.dirs[0], 'feedback-verification.json'), JSON.stringify({ commit: 'before', focus: [verification.focus[0]] }));
  await writeFile(join(f.dirs[0], verification.focus[0].screenshot), 'genuine before feedback');
  const paired = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '74'], { encoding: 'utf8' });
  assert.equal(paired.status, 0, paired.stderr);
  assert.equal(await readFile(join(f.dirs[2], 'before-' + verification.focus[0].screenshot), 'utf8'), 'genuine before feedback');
  const pairedReport = JSON.parse(await readFile(join(f.dirs[2], 'report.json'), 'utf8'));
  assert.equal(pairedReport.feedbackVisualPairs.find(row => row.row === 'remove-listed' && row.theme === 'dark' && row.width === 1440).status, 'paired');
  verification.visualFocus = [{ row: 'remove-listed', theme: 'dark', width: 1440, screenshot: 'visual.png', visualSupplement: true }];
  await writeFile(join(f.dirs[1], 'visual.png'), 'separate supplemental fixture');
  await writeFile(join(f.dirs[1], 'feedback-verification.json'), JSON.stringify(verification));
  const supplemented = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '74'], { encoding: 'utf8' });
  assert.equal(supplemented.status, 0, supplemented.stderr);
  const supplementedReport = JSON.parse(await readFile(join(f.dirs[2], 'report.json'), 'utf8'));
  assert.equal(supplementedReport.feedbackVisualPairs.find(row => row.row === 'remove-listed' && row.theme === 'dark' && row.width === 1440).after, 'visual.png');
  assert.equal(supplementedReport.feedback.focus[0].screenshot, verification.focus[0].screenshot);
  assert.equal(supplementedReport.feedback.focus[0].intersectsActedRegion, true);
  const supplementedHtml = await readFile(join(f.dirs[2], 'index.html'), 'utf8');
  assert.match(supplementedHtml, /supplemental visual capture/);
  assert.match(supplementedHtml, /measured runtime capture/);
});

test('profile 74 reports intended feedback movement and gates closed-state geometry', async t => {
  const allowed = await feedbackSheet(t, { changed: true, open: true });
  assert.equal(allowed.result.status, 0, allowed.report);
  const closed = await feedbackSheet(t, { changed: true });
  assert.equal(closed.result.status, 1);
  assert.match(closed.report, /"field": "y"/);
});

/** A project header that loses `shrink` px, with a section and a control below it that move by `shift`. */
async function headerSheet(t, { shrink, shift = -shrink }) {
  const f = await fixture(t);
  f.cell.state = 'populated';
  f.cell.viewport = { width: 1440, height: 900 };
  for (const phase of [0, 1]) await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
  const layout = (shrinkBy, moveBy) => ({ ...f.layout,
    planes: [{ selector: 'app-top-bar', index: 0, x: 0, y: 0, width: 1440, height: 64 },
      { selector: 'app-project-header', index: 0, x: 300, y: 100, width: 900, height: 180 - shrinkBy },
      { selector: 'app-project-section-frame', index: 0, x: 300, y: 300 + moveBy, width: 900, height: 200 }],
    // Settings sits in the sidebar beside the header, so it must not move.
    controls: [{ tag: 'button', text: 'Undo', x: 1100, y: 120, width: 32, height: 32 }, { tag: 'button', text: 'Edit', x: 320, y: 340 + moveBy, width: 60, height: 32 },
      { tag: 'a', text: 'Settings', x: 12, y: 410, width: 200, height: 32 },
      // An open More item is anchored to its opener in the header, so it stays put too.
      { tag: 'button', role: 'menuitemradio', text: 'Planning', x: 900, y: 300, width: 300, height: 38 }],
    scrollRegions: [{ tag: 'MAIN', class: 'workspace', x: 300, y: 64, width: 900, height: 900 + moveBy, scrollWidth: 900, scrollHeight: 900 + moveBy }] });
  await f.json(0, 'layout.json', layout(0, 0));
  await f.json(1, 'layout.json', layout(shrink, shift));
  await f.json(1, 'tasks/tasks.json', [{ id: 'T05', status: 'completed', clicks: 2, keystrokes: 0, deadEnds: 0 }, { id: 'T09', status: 'completed', clicks: 1, keystrokes: 0, deadEnds: 0 }]);
  await f.json(1, 'feedback-verification.json', { complete: true, entries: ['dark', 'light'].flatMap(theme => [1440, 375].map(width => ({ theme, width,
    inlineClearance: 16, drawerIntersection: false, focusedIntersection: false, transient: 1,
    fallbacks: ['forced-colors', 'reduced-transparency'].map(mode => ({ mode, backdropFilter: 'none' })),
    suppression: width === 375 ? { hidden: true, returned: true } : null,
  }))), focus: ['remove-listed', 'remove-unlisted', 'task-delete', 'project-archive', 'header-transition', 'cross-owner', 'archive-restore', 'todos-complete'].map(row => ({ row, passed: true })) });
  const result = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '74'], { encoding: 'utf8' });
  return { result, report: await readFile(join(f.dirs[2], 'report.json'), 'utf8').catch(() => result.stderr) };
}

test('profile 74 lists the removed 12 px header feedback row and still gates any other movement', async t => {
  const listed = await headerSheet(t, { shrink: 12 });
  assert.equal(listed.result.status, 0, listed.report);
  assert.match(listed.report, /empty header feedback row removed/);
  // A different shrink, content moving by another amount, or a section left behind all fail.
  for (const options of [{ shrink: 20 }, { shrink: 12, shift: -20 }, { shrink: 12, shift: 0 }]) {
    const { result, report } = await headerSheet(t, options);
    assert.equal(result.status, 1, report);
  }
});

test('profile 74 refuses phone overflow, bad toast clearance and missing focus evidence', async t => {
  for (const options of [{ overflow: true }, { badGeometry: true }, { missingFocus: true }]) {
    const { result, report } = await feedbackSheet(t, options);
    assert.equal(result.status, 1, report);
    assert.match(report, /scrolls sideways|toast clearance|feedback focus evidence/);
  }
});
async function liftSheet(t, { open = false, overflow = false, violation = false, missingFocus = false } = {}) {
  const fixtureData = await fixture(t);
  fixtureData.cell.state = open ? 'more' : 'populated';
  fixtureData.cell.id = open ? 'kitchen-more-dark-1440' : 'busy-week-project-dark-1440';
  fixtureData.cell.viewport = { width: overflow ? 375 : 1440, height: 900 };
  for (const phase of [0, 1]) await fixtureData.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [fixtureData.cell] });
  await fixtureData.json(1, 'layout.json', { ...fixtureData.layout, viewport: overflow ? 375 : 1440, document: overflow ? 400 : 1440, planes: [{ ...fixtureData.layout.planes[0], y: 20 }] });
  await fixtureData.json(1, 'lifts-verification.json', { complete: true, lifts: ['dark', 'light'].flatMap(theme => ['side', 'sheet', 'menu', 'popover', 'details', 'confirm'].map(kind => ({ kind, theme, persistent: 3, persistentBefore: 3, transient: 1, fallbacks: [{ mode: 'forced-colors', backdropFilter: 'none' }, { mode: 'reduced-transparency', backdropFilter: 'none' }] }))), focus: missingFocus ? [] : ['dark', 'light'].map(theme => ({ theme, findings: ['W3-003', 'W3-005', 'W3-006', 'L5-009', 'L5-010'], passed: true })) });
  if (violation) await fixtureData.json(1, 'axe.json', { violations: [{ id: 'aria-dialog-name', nodes: [{ target: ['dialog'] }] }], incomplete: [] });
  const result = spawnSync(process.execPath, [builder, ...fixtureData.dirs, '--profile', '73'], { encoding: 'utf8' });
  return { result, dirs: fixtureData.dirs, report: await readFile(join(fixtureData.dirs[2], 'report.json'), 'utf8').catch(() => result.stderr) };
}

test('profile 73 reports intended open-lift geometry', async t => {
  const { result, report } = await liftSheet(t, { open: true });
  assert.equal(result.status, 0, result.stderr);
  assert.match(report, /geometryReport/);
});

test('profile 73 gates closed-state geometry', async t => {
  const { result, report } = await liftSheet(t);
  assert.equal(result.status, 1);
  assert.match(report, /"field": "y"/);
});

test('profile 73 gates open-lift axe roles and phone overflow', async t => {
  for (const options of [{ open: true, violation: true }, { open: true, overflow: true }]) {
    const { result, report } = await liftSheet(t, options);
    assert.equal(result.status, 1);
    assert.match(report, /aria-dialog-name|scrolls sideways/);
  }
});

test('profile 73 refuses incomplete lift evidence', async t => {
  const fixtureData = await fixture(t);
  await fixtureData.json(1, 'lifts-verification.json', { complete: false, lifts: [], focus: [] });
  const result = spawnSync(process.execPath, [builder, ...fixtureData.dirs, '--profile', '73'], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(await readFile(join(fixtureData.dirs[2], 'report.json'), 'utf8'), /incomplete lift evidence/);
});

test('profile 73 refuses missing focus paths', async t => {
  const { result, report } = await liftSheet(t, { open: true, missingFocus: true });
  assert.equal(result.status, 1);
  assert.match(report, /focus evidence missing/);
});

test('profile 73 rejects persistent blur already added to the after closed page', async t => {
  const data = await liftSheet(t, { open: true });
  const lifts = JSON.parse(await readFile(join(data.dirs[1], 'lifts-verification.json'), 'utf8'));
  lifts.lifts[0].persistentBefore = 4;
  lifts.lifts[0].persistent = 4;
  await writeFile(join(data.dirs[1], 'lifts-verification.json'), JSON.stringify(lifts));
  const result = spawnSync(process.execPath, [builder, ...data.dirs, '--profile', '73'], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(await readFile(join(data.dirs[2], 'report.json'), 'utf8'), /persistent blur exceeds genuine before/);
});

test('profile 73 limits prototype phone overflow to the baseline Lab workspace, never wider', async t => {
  for (const [route, beforeWidth, afterWidth, accepted] of [
    ['/prototype/design', 625, 625, true],
    ['/prototype/design', 625, 613, true],
    ['/prototype/design', 625, 626, false],
    ['/prototype/state', 625, 625, false],
  ]) {
    const data = await liftSheet(t, { open: true });
    for (const [phase, scrollWidth] of [[0, beforeWidth], [1, afterWidth]]) {
      const index = JSON.parse(await readFile(join(data.dirs[phase], 'index.json'), 'utf8'));
      index.cells[0].route = route;
      index.cells[0].viewport.width = 375;
      await writeFile(join(data.dirs[phase], 'index.json'), JSON.stringify(index));
      const layout = JSON.parse(await readFile(join(data.dirs[phase], 'layout.json'), 'utf8'));
      layout.viewport = layout.document = 375;
      layout.scrollRegions = [{ tag: 'MAIN', class: 'workspace', width: 375, scrollWidth }];
      await writeFile(join(data.dirs[phase], 'layout.json'), JSON.stringify(layout));
    }
    const result = spawnSync(process.execPath, [builder, ...data.dirs, '--profile', '73'], { encoding: 'utf8' });
    assert.equal(result.status, accepted ? 0 : 1, route + ' ' + afterWidth);
    if (!accepted) assert.match(await readFile(join(data.dirs[2], 'report.json'), 'utf8'), /scroll region scrolls sideways/);
  }
});

test('profile 73 refuses a core task regression', async t => {
  const fixtureData = await fixture(t);
  await fixtureData.json(1, 'tasks/tasks.json', [{ id: 'T03', status: 'completed', clicks: 11, keystrokes: 38, deadEnds: 0 }]);
  const result = spawnSync(process.execPath, [builder, ...fixtureData.dirs, '--profile', '73'], { encoding: 'utf8' });
  assert.match(await readFile(join(fixtureData.dirs[2], 'report.json'), 'utf8'), /core task regression/);
  assert.equal(result.status, 1);
});
async function fixture(t) {
  const root = await mkdtemp(join(tmpdir(), 'slice71-sheet-'));
  t.after(() => rm(root, { recursive: true, force: true }));
  const dirs = ['before', 'after', 'sheet'].map(name => join(root, name));
  await Promise.all(dirs.map(dir => mkdir(dir)));
  await mkdir(join(dirs[1], 'tasks'));
  await writeFile(join(dirs[1], 'tasks', 'tasks.json'), JSON.stringify([{ id: 'T03', status: 'completed', clicks: 10, keystrokes: 38, deadEnds: 0 }, { id: 'T04', status: 'completed', clicks: 1, keystrokes: 0, deadEnds: 0 }, { id: 'T08', status: 'completed', clicks: 3, keystrokes: 0, deadEnds: 0 }]));
  const json = (phase, file, value) => writeFile(join(dirs[phase], file), JSON.stringify(value));
  await json(0, 'lift-baseline.json', { commit: 'before', complete: true, layers: ['dark', 'light'].flatMap(theme => [375, 1440].map(width => ({ theme, width, persistent: 3 }))) });
  const cell = { id: 'busy-week-project-dark-1440', theme: 'dark', route: '/projects/project-launch', status: 'captured', artifacts: { layout: 'layout.json', axe: 'axe.json', screenshot: 'shot.png' } };
  const layout = { planes: [{ selector: 'app-top-bar', index: 0, x: 0, y: 0, width: 1440, height: 64 }], controls: [], scrollRegions: [] };
  for (const phase of [0, 1]) {
    await json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [cell] });
    await json(phase, 'layout.json', layout);
    await json(phase, 'axe.json', { violations: [{ id: 'color-contrast', impact: 'serious', nodes: [{ target: ['.muted'], failureSummary: 'Low contrast' }] }], incomplete: [{ id: 'color-contrast', nodes: [{ target: ['.glass'] }] }] });
    await writeFile(join(dirs[phase], 'shot.png'), 'copy-only image fixture');
  }
  const tokens = Object.fromEntries(['pane', 'sheet', 'lift'].flatMap(plane => [[`--plane-${plane}-tint`, '#101010'], [`--plane-${plane}-solid`, '#101010'], [`--plane-${plane}-alpha`, '50%']]));
  Object.assign(tokens, { '--plane-ground-solid': '#000000', '--color-text': '#ffffff', '--color-text-muted': '#aaaaaa', '--color-accent': '#ffaa88', '--color-accent-contrast': '#000000', '--focus-ring-color': '#ffaa88', '--art-warm': 'rgb(0 0 0 / 50%)', '--art-cool': 'rgb(16 16 16 / 50%)', '--art-teal': 'rgb(8 8 8 / 40%)', '--ground-art-strength': '100%' });
  await json(1, 'depth-verification.json', { tokens: { dark: tokens, light: tokens }, focus: [{ theme: 'dark', rings: [{ target: 'More', outline: '2px solid', screenshot: 'focus.png' }] }], fallbacks: [{ theme: 'dark', mode: 'forced-colors', screenshot: 'fallback.png' }], deviceTheme: { screenshot: 'device.png' }, lab: { screenshot: 'lab.png' } });
  for (const file of ['focus.png', 'fallback.png', 'device.png', 'lab.png']) await writeFile(join(dirs[1], file), 'copy-only verification image');
  return { cell, layout, json, dirs, run: () => spawnSync(process.execPath, [builder, ...dirs], { encoding: 'utf8' }) };
}

test('fails when an after capture cell disappears', async t => {
  const f = await fixture(t);
  await f.json(1, 'index.json', { commit: 'after', cells: [] });
  const result = f.run();
  assert.equal(result.status, 1, result.stderr);
  assert.match(await readFile(join(f.dirs[2], 'report.json'), 'utf8'), /missing after cell/);
});
test('fails on missing numeric geometry', async t => {
  const f = await fixture(t);
  delete f.layout.planes[0].x;
  await f.json(1, 'layout.json', f.layout);
  assert.equal(f.run().status, 1);
});
test('does not exempt Lab shell movement', async t => {
  const f = await fixture(t);
  f.cell.route = '/prototype/design';
  for (const phase of [0, 1]) await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
  f.layout.planes[0].x = 999;
  await f.json(1, 'layout.json', f.layout);
  assert.equal(f.run().status, 1);
});
test('compares existing Lab catalogue controls across the added knobs', async t => {
  const f = await fixture(t);
  f.cell.route = '/prototype/design';
  for (const phase of [0, 1]) await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
  const box = text => ({ text, x: 0, y: 0, width: 50, height: 20 });
  f.layout.controls = [box('Copy CSS'), box('Reset'), ...Array.from({ length: 7 }, () => box('')), box('Existing task')];
  await f.json(0, 'layout.json', f.layout);
  f.layout.controls = [...f.layout.controls.slice(0, 9), ...Array.from({ length: 13 }, () => box('')), { ...box('Existing task'), y: 999 }, box('Play motion')];
  await f.json(1, 'layout.json', f.layout);
  assert.equal(f.run().status, 1);
});
test('renders contrast and copies every verification image into the standalone sheet', async t => {
  const f = await fixture(t);
  const result = f.run();
  assert.equal(result.status, 0, result.stderr);
  const html = await readFile(join(f.dirs[2], 'index.html'), 'utf8');
  assert.match(html, /id="composite-contrast"/);
  assert.match(html, /Accent text on fill/);
  assert.match(html, /Before violations/);
  assert.match(html, /Remaining serious exceptions/);
  assert.match(html, /Low contrast/);
  for (const file of ['focus.png', 'fallback.png', 'device.png', 'lab.png']) {
    await access(join(f.dirs[2], file));
    assert.ok(html.includes(`src="${file}"`), file);
  }
});
test('pairs genuine before keyboard and fallback captures when supplied', async t => {
  const f = await fixture(t);
  await f.json(0, 'depth-verification.json', { baseline: true, focus: [{ theme: 'dark', rings: [{ target: 'More', outline: '1px auto', screenshot: 'focus.png' }] }], fallbacks: [{ theme: 'dark', mode: 'forced-colors', baselineSolidStyling: true, screenshot: 'fallback.png' }] });
  for (const file of ['focus.png', 'fallback.png']) await writeFile(join(f.dirs[0], file), 'genuine baseline fixture');
  assert.equal(f.run().status, 0);
  const html = await readFile(join(f.dirs[2], 'index.html'), 'utf8');
  for (const file of ['focus.png', 'fallback.png']) {
    assert.equal(await readFile(join(f.dirs[2], 'before-'+file), 'utf8'), 'genuine baseline fixture');
    assert.ok(html.includes(`src="before-${file}"`));
  }
  assert.match(html, /baseline solid styling/);
});
async function labKnobs(t, shifts) {
  const f = await fixture(t);
  f.cell.route = '/prototype/design';
  for (const phase of [0, 1]) await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
  const box = (text, y = 0) => ({ text, x: 0, y, width: 50, height: 20 });
  f.layout.controls = [box('Copy CSS'), box('Reset'), ...Array.from({ length: 7 }, (_, i) => box('', 100 + i * 80)), box('Existing task')];
  await f.json(0, 'layout.json', f.layout);
  f.layout.controls = [box('Copy CSS'), box('Reset'), ...Array.from({ length: 7 }, (_, i) => box('', 100 + i * 80 + shifts[i])), ...Array.from({ length: 13 }, () => box('')), box('Existing task'), box('Play motion')];
  await f.json(1, 'layout.json', f.layout);
  return f;
}
test('reports one uniform shift of the original Lab knobs as the shortened hint', async t => {
  const f = await labKnobs(t, Array(7).fill(-19.5));
  const result = f.run();
  assert.equal(result.status, 0, result.stdout);
  assert.match(await readFile(join(f.dirs[2], 'report.json'), 'utf8'), /hint shortened/);
});
test('fails when the original Lab knobs move unevenly', async t => {
  const f = await labKnobs(t, [-19.5, -19.5, -19.5, -40, -19.5, -19.5, -19.5]);
  assert.equal(f.run().status, 1);
});
const withoutArt = tokens => Object.fromEntries(Object.entries(tokens).filter(([key]) => !key.startsWith('--art-') && key !== '--ground-art-strength'));
async function composites(t, tokens) {
  const f = await fixture(t);
  const verification = JSON.parse(await readFile(join(f.dirs[1], 'depth-verification.json'), 'utf8'));
  verification.tokens = { dark: tokens(verification.tokens.dark), light: tokens(verification.tokens.light) };
  await f.json(1, 'depth-verification.json', verification);
  const result = f.run();
  return { result, report: JSON.parse(await readFile(join(f.dirs[2], 'report.json'), 'utf8')) };
}
test('measures panes and sheets over the ground and its art, and lifts over busy content too', async t => {
  const { result, report } = await composites(t, tokens => tokens);
  assert.equal(result.status, 0, result.stderr);
  const rows = Object.fromEntries(report.composites[0].rows.map(row => [row.plane, row]));
  assert.ok(rows.pane.muted > 4.5, `pane muted ${rows.pane.muted}`);
  assert.ok(rows.sheet.muted > 4.5, `sheet muted ${rows.sheet.muted}`);
  assert.ok(rows.lift.muted < 2, `lift keeps the text-coloured backing: ${rows.lift.muted}`);
});
test('fails rather than guessing when the ground-art tokens are missing', async t => {
  const { result, report } = await composites(t, withoutArt);
  assert.equal(result.status, 1);
  assert.match(JSON.stringify(report.geometryFailures), /ground-art tokens/);
});

// ── Profile 72: geometry is reported, the control census and the accessibility names gate. ──
const control = (overrides = {}) => ({ text: 'Save', tag: 'button', type: 'button', role: null, class: 'button', scope: 'product', x: 0, y: 0, width: 80, height: 40, ...overrides });
async function census(t, { width = 1440, before = [control()], after = [control()], document = width } = {}) {
  const f = await fixture(t);
  f.cell.id = `busy-week-project-dark-${width}`;
  f.cell.viewport = { width, height: 900 };
  for (const phase of [0, 1]) await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
  await f.json(0, 'layout.json', { ...f.layout, controls: before, viewport: width, document: width });
  await f.json(1, 'layout.json', { ...f.layout, controls: after, viewport: width, document });
  for (const phase of [0, 1]) {
    await f.json(phase, 'primitives-verification.json', { forcedColors: [{ surface: 'kitchen', theme: 'dark', screenshot: 'forced.png' }] });
    await writeFile(join(f.dirs[phase], 'forced.png'), `forced ${phase}`);
  }
  const result = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '72'], { encoding: 'utf8' });
  return { result, report: JSON.parse(await readFile(join(f.dirs[2], 'report.json'), 'utf8')), html: await readFile(join(f.dirs[2], 'index.html'), 'utf8').catch(() => '') };
}
test('profile 72 flags a button under 24 px at 1440', async t => {
  const { result, report } = await census(t, { after: [control({ height: 23 })] });
  assert.equal(result.status, 1);
  assert.match(JSON.stringify(report.censusFailures), /target/);
});
test('profile 72 flags a 40 px button at 375 on touch', async t => {
  const { result, report } = await census(t, { width: 375, after: [control({ height: 40 })] });
  assert.equal(result.status, 1);
  assert.match(JSON.stringify(report.censusFailures), /touch/);
});
test('profile 72 flags a third button height', async t => {
  const { result, report } = await census(t, { after: [control({ height: 32 }), control({ height: 40 }), control({ height: 36 })] });
  assert.equal(result.status, 1);
  assert.match(JSON.stringify(report.censusFailures), /button heights/);
});
test('profile 72 flags an unlisted small control and reports a listed exception without failing', async t => {
  const unlisted = await census(t, { after: [control({ class: 'odd', height: 12 })] });
  assert.equal(unlisted.result.status, 1);
  const listed = await census(t, { after: [control({ class: 'insertion-point', text: 'Insert before Notes', height: 12 })] });
  assert.equal(listed.result.status, 0, listed.result.stdout);
  assert.match(JSON.stringify(listed.report.censusExceptions), /Insert before Notes/);
});
test('profile 72 reports intended renames and geometry movement without failing, and ignores prototype and prose scope', async t => {
  const { result, report, html } = await census(t, {
    before: [control({ text: 'Add', y: 0 }), control({ text: '+' })],
    after: [control({ text: 'Add Notes, Home · Work canvas', y: 30 }), control({ text: 'New project' }), control({ scope: 'prototype', height: 10 }), control({ tag: 'a', scope: 'prose', height: 10 })],
  });
  assert.equal(result.status, 0, result.stdout);
  assert.match(JSON.stringify(report.intendedChanges), /Add Notes/);
  assert.ok(report.geometryReport.length > 0);
  assert.match(html, /forced\.png/);
});
test('profile 72 fails a 375 cell that scrolls sideways', async t => {
  const { result, report } = await census(t, { width: 375, after: [control({ height: 44 })], document: 400 });
  assert.equal(result.status, 1);
  assert.match(JSON.stringify(report.censusFailures), /sideways/);
});
test('profile 72 still fails on corrupt geometry and changed plane identity', async t => {
  const broken = await (async () => {
    const g = await fixture(t);
    g.cell.viewport = { width: 1440, height: 900 };
    for (const phase of [0, 1]) await g.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [g.cell] });
    await g.json(1, 'layout.json', { ...g.layout, planes: [{ selector: 'app-sidebar', index: 0, y: 0, width: 1, height: 1 }], viewport: 1440, document: 1440 });
    for (const phase of [0, 1]) {
      await g.json(phase, 'primitives-verification.json', { forcedColors: [] });
    }
    const result = spawnSync(process.execPath, [builder, ...g.dirs, '--profile', '72'], { encoding: 'utf8' });
    return { result, report: JSON.parse(await readFile(join(g.dirs[2], 'report.json'), 'utf8')) };
  })();
  assert.equal(broken.result.status, 1);
  assert.match(JSON.stringify(broken.report.geometryFailures), /plane identity/);
  assert.match(JSON.stringify(broken.report.geometryFailures), /missing numeric geometry/);
});
test('profile 72 fails a 375 cell whose scroll region overflows sideways', async t => {
  const f = await fixture(t);
  f.cell.id = 'archive-light-375';
  f.cell.viewport = { width: 375, height: 812 };
  for (const phase of [0, 1]) await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
  const regions = scrollWidth => [{ tag: 'MAIN', class: 'workspace', width: 375, scrollWidth, height: 700, scrollHeight: 900 }];
  await f.json(0, 'layout.json', { ...f.layout, viewport: 375, document: 375, scrollRegions: regions(375) });
  await f.json(1, 'layout.json', { ...f.layout, viewport: 375, document: 375, scrollRegions: regions(401) });
  for (const phase of [0, 1]) await f.json(phase, 'primitives-verification.json', { forcedColors: [] });
  const result = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '72'], { encoding: 'utf8' });
  assert.equal(result.status, 1);
  assert.match(await readFile(join(f.dirs[2], 'report.json'), 'utf8'), /scroll region scrolls sideways/);
});

/** Complete passing Slice 75 placement evidence; `edit` changes one entry to prove a gate. */
const placementEntries = () => [
  ...['dark', 'light'].map((theme, i) => ({ row: 'section-create', theme, width: [1440, 375][i], focus: { heading: true, inView: true } })),
  { row: 'shortcut-create', theme: 'dark', width: 1440, focus: { heading: true, inView: true } },
  ...['dark', 'light'].map((theme, i) => ({ row: 'quick-add-pending', theme, width: [1440, 375][i], worstMs: 12 })),
  { row: 'long-list', theme: 'dark', width: 1440, rowInView: true, fieldInView: true, fieldFocused: true },
  { row: 'drawer-save', theme: 'dark', width: 1440, savingMs: 8, rowMs: 8 },
  { row: 'drawer-saved', theme: 'dark', width: 1440, statusAfter: 'Saved' },
  { row: 'phone-due-date', theme: 'light', width: 375, statusAfter: 'todo', fieldStatus: 'Saved' },
  { row: 'row-failures', theme: 'dark', width: 1440, rowErrors: 2, sectionBanner: 0 },
  { row: 'permission-failure', theme: 'dark', width: 1440, inCard: 1, pageAlert: 0 },
  ...['empty-project-name', 'empty-work-name'].map(row => ({ row, theme: 'dark', width: 1440, message: 'Enter a name.' })),
  ...['dark', 'light'].map((theme, i) => ({ row: 'hold-before', theme, width: [1440, 375][i], deltas: [0, 0.5], scrollTop: 400 })),
  ...['dark', 'light'].map((theme, i) => ({ row: 'three-quick-adds', theme, width: [1440, 375][i], drawerOpen: false, fieldFocused: true })),
];

async function placementSheet(t, { edit = entries => entries, tasks = { clicks: 10, keystrokes: 38 }, state = 'populated', changed = false, pre73 = false } = {}) {
  const f = await fixture(t);
  f.cell.state = state;
  for (const phase of [0, 1]) await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
  await f.json(1, 'layout.json', { ...f.layout, planes: [{ ...f.layout.planes[0], y: changed ? 20 : 0 }] });
  await f.json(1, 'tasks/tasks.json', [{ id: 'T03', status: 'completed', deadEnds: 0, ...tasks }]);
  const entries = edit(placementEntries());
  entries[0].screenshot = 'placement-section-create-dark-1440.png';
  await writeFile(join(f.dirs[1], entries[0].screenshot), 'after placement');
  await f.json(1, 'placement-verification.json', { commit: 'after', complete: true, entries });
  await f.json(0, 'placement-verification.json', { commit: 'before', complete: true, entries: [{ row: 'section-create', theme: 'dark', width: 1440, screenshot: 'placement-section-create-dark-1440.png', focus: { tag: 'BODY' } }] });
  await writeFile(join(f.dirs[0], 'placement-section-create-dark-1440.png'), 'before placement');
  const args = [builder, ...f.dirs, '--profile', '75'];
  if (pre73) {
    const dir = join(f.dirs[0], '..', 'pre73');
    await mkdir(dir);
    await writeFile(join(dir, 'placement-verification.json'), JSON.stringify({ commit: 'pre73', complete: true, entries: [{ row: 'three-quick-adds', theme: 'dark', width: 1440, screenshot: 'placement-three-quick-adds-dark-1440.png', drawerOpen: true }] }));
    await writeFile(join(dir, 'placement-three-quick-adds-dark-1440.png'), 'pre-73 drawer open');
    args.push('--pre73', dir);
  }
  const result = spawnSync(process.execPath, args, { encoding: 'utf8' });
  return { result, dirs: f.dirs, report: await readFile(join(f.dirs[2], 'report.json'), 'utf8').catch(() => result.stderr) };
}

test('profile 75 renders the placement pairs, copies their images and passes complete evidence', async t => {
  const f = await placementSheet(t, { pre73: true });
  assert.equal(f.result.status, 0, f.report);
  const html = await readFile(join(f.dirs[2], 'index.html'), 'utf8');
  assert.match(html, /<title>Slice 75 · Pending and placement/);
  for (const id of ['W1-024', 'W3-016', 'L3-007', 'L4-023', 'L3-008', 'W2-018', 'L4-005', 'L4-024', 'W1-030', 'W1-026']) assert.ok(html.includes(id), id);
  assert.equal(await readFile(join(f.dirs[2], 'before-placement-section-create-dark-1440.png'), 'utf8'), 'before placement');
  assert.equal(await readFile(join(f.dirs[2], 'after-placement-section-create-dark-1440.png'), 'utf8'), 'after placement');
  assert.equal(await readFile(join(f.dirs[2], 'before-pre73-placement-three-quick-adds-dark-1440.png'), 'utf8'), 'pre-73 drawer open');
  const report = JSON.parse(f.report);
  assert.equal(report.placementPairs.find(pair => pair.row === 'section-create' && pair.theme === 'dark').status, 'paired');
  assert.equal(report.placementPairs.find(pair => pair.row === 'three-quick-adds' && pair.theme === 'dark').status, 'before only');
  assert.match(html, /Visual evidence gaps/);
});

test('profile 75 gates the pending row, the hold, the reveal and T03', async t => {
  const cases = [
    [entries => entries.map(e => e.row === 'quick-add-pending' && e.width === 375 ? { ...e, worstMs: 140 } : e), /pending row later than 100 ms/],
    [entries => entries.map(e => e.row === 'hold-before' && e.width === 1440 ? { ...e, deltas: [0, 48.5] } : e), /working list moved more than 1 px/],
    [entries => entries.map(e => e.row === 'section-create' && e.width === 375 ? { ...e, focus: { tag: 'BODY', heading: false, inView: false } } : e), /created section not revealed/],
    [entries => entries.filter(e => e.row !== 'long-list'), /placement evidence missing/],
    [entries => entries.map(e => e.row === 'row-failures' ? { ...e, error: 'Timeout' } : e), /row failures not on their rows/],
  ];
  for (const [edit, reason] of cases) {
    const f = await placementSheet(t, { edit });
    assert.equal(f.result.status, 1, String(reason));
    assert.match(f.report, reason);
  }
  const slow = await placementSheet(t, { tasks: { clicks: 11, keystrokes: 38 } });
  assert.equal(slow.result.status, 1);
  assert.match(slow.report, /core task regression/);
});

test('profile 75 reports drawer and dialog movement and gates every other cell', async t => {
  const drawer = await placementSheet(t, { state: 'task-drawer', changed: true });
  assert.equal(drawer.result.status, 0, drawer.report);
  assert.match(drawer.report, /"geometryReport": \[\s*\{/);
  const rest = await placementSheet(t, { changed: true });
  assert.equal(rest.result.status, 1);
  assert.match(rest.report, /"field": "y"/);
});

test('profile 75 lists the canvas live region leaving the grid as an exact 24 px rise, and still gates other movement', async t => {
  const rise = async (shift) => {
    const f = await fixture(t);
    for (const phase of [0, 1]) await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
    const layout = (by) => ({ ...f.layout, planes: [f.layout.planes[0], { selector: 'app-project-section-frame', index: 0, x: 300, y: 400 + by, width: 900, height: 200 }],
      scrollRegions: [{ tag: 'MAIN', class: 'workspace', x: 300, y: 64, width: 900, height: 900, scrollWidth: 900, scrollHeight: 1500 + by }] });
    await f.json(0, 'layout.json', layout(0));
    await f.json(1, 'layout.json', layout(shift));
    await f.json(1, 'tasks/tasks.json', [{ id: 'T03', status: 'completed', clicks: 10, keystrokes: 38, deadEnds: 0 }]);
    await f.json(1, 'placement-verification.json', { complete: true, entries: placementEntries() });
    const result = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '75'], { encoding: 'utf8' });
    return { result, report: await readFile(join(f.dirs[2], 'report.json'), 'utf8').catch(() => result.stderr) };
  };
  const listed = await rise(-24);
  assert.equal(listed.result.status, 0, listed.report);
  assert.match(listed.report, /canvas live region left the grid/);
  const other = await rise(-30);
  assert.equal(other.result.status, 1);
});

const chromeFlow=()=>['project-kitchen','project-client-migration','project-renovation/pages/home'].flatMap(project=>[['dark',1440],['light',1440],['light',375]].map(([theme,width])=>({project,theme,width,layout:'flow',aria:'- region Notes',screenshot:'shot.png',hitScreenshot:'shot.png',restHitScreenshot:'shot.png',pendingScreenshot:'shot.png',rest:{restToken:'.5',frames:[{heading:'Notes',headingButton:null,titleOffset:0,tools:[{opacity:.5}]}],marks:[{opacity:.5}],add:[{opacity:1}]},tabWalk:[{section:'a',kind:'before',content:false},{section:'a',kind:'toolbar',content:false},{section:'a',kind:'content',content:true},{section:'a',kind:'resize',content:false}],restHitMap:[{points:Array(9).fill({hit:true})}],activeHitMap:[{points:Array(9).fill({hit:true})}],collapse:{runs:[5,5,5,5,5],worstMs:5}})));
const chromeEntries=()=>{const flow=chromeFlow();return [...flow,...flow.filter(e=>e.project==='project-kitchen').map(e=>({...e,layout:'grid',resize:{width:24,inside:[true,true,true,true],gap:[true,true]}}))];};

async function chromeSheet(t, change = {}) {
  const f = await fixture(t);
  await f.json(1,'tasks/tasks.json',[{id:'T03',status:'completed',clicks:10,keystrokes:38,deadEnds:0},{id:'T05',status:'completed',clicks:2,keystrokes:0,deadEnds:0},{id:'T06',status:'completed',clicks:2,keystrokes:16,deadEnds:0}]);
  await f.json(1, 'chrome-verification.json', { complete: true, entries: chromeEntries() });
  await f.json(0, 'chrome-verification.json', { complete: true, entries: chromeEntries() });
  await f.json(1, 'layout.json', { ...f.layout, sectionContents: [{ id: 'a', x: 10, width: change.content ? 102 : 100 }], controls: change.controls ?? [] });
  await f.json(0, 'layout.json', { ...f.layout, sectionContents: [{ id: 'a', x: 10, width: 100 }] });
  if (change.axe) await f.json(1, 'axe.json', { violations: change.axe, incomplete: [] });
  if (change.missing) await rm(join(f.dirs[1], 'chrome-verification.json'));
  if (change.noDepth) await rm(join(f.dirs[1], 'depth-verification.json'));
  const result = spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '76'], { encoding: 'utf8' });
  return { result, dirs:f.dirs, report: await readFile(join(f.dirs[2], 'report.json'), 'utf8').catch(() => result.stderr) };
}
test('profile 76 accepts listed canvas changes and reports contrast', async t => {
  const { result, report } = await chromeSheet(t);
  assert.equal(result.status, 0, report);
});

test('profile 76 does not require the frozen depth verifier output', async t => {
  const { result, report } = await chromeSheet(t, { noDepth: true });
  assert.equal(result.status, 0, report);
});
test('profile 76 gates insertion targets, title controls, content widths, new axe nodes and missing evidence', async t => {
  for (const change of [
    { controls: [{ scope: 'product', text: 'Insert before Notes', class: 'insertion-point', width: 16, height: 16 }] },
    { controls: [{ scope: 'product', text: 'Rename Notes', class: 'section-frame__title-button', width: 16, height: 16 }] },
    { controls: [24,32,44].map(height => ({ scope: 'product', class: 'button', width: 80, height })) },
    { content: true }, { missing: true },
    { axe: [{ id: 'button-name', impact: 'serious', nodes: [{ target: ['.new'], failureSummary: 'missing name' }] }] },
  ]) { const { result, report } = await chromeSheet(t, change); assert.equal(result.status, 1, report); }
});

test('profile 76 gates touch insertion and a new node under an existing axe rule, retaining later-slice exceptions', async t => {
  const f = await fixture(t);
  f.cell.viewport = { width: 375, height: 812 };
  f.layout.sectionContents = []; await f.json(0,'layout.json',f.layout);
  for (const phase of [0,1]) await f.json(phase,'index.json',{commit:phase?'after':'before',cells:[f.cell]});
  const complete={complete:true,entries:chromeEntries()};
  await f.json(1,'chrome-verification.json',complete); await f.json(0,'chrome-verification.json',complete);
  await f.json(1,'tasks/tasks.json',[{id:'T03',status:'completed',clicks:10,keystrokes:38,deadEnds:0},{id:'T05',status:'completed',clicks:2,keystrokes:0,deadEnds:0},{id:'T06',status:'completed',clicks:2,keystrokes:16,deadEnds:0}]);
  const run=()=>spawnSync(process.execPath,[builder,...f.dirs,'--profile','76'],{encoding:'utf8'});
  await f.json(1,'layout.json',{...f.layout,controls:[{scope:'product',text:'Insert before Notes',width:44,height:40}],viewport:375,document:375});
  assert.equal(run().status,1);
  await f.json(1,'layout.json',{...f.layout,controls:[{scope:'product',class:'task-row__title',text:'A task',width:80,height:16}],viewport:375,document:375});
  assert.equal(run().status,0);
  const node={target:['.one'],stableAnchor:'data-section-id=first|Missing name',failureSummary:'Missing name'};
  await f.json(0,'axe.json',{violations:[{id:'button-name',nodes:[node]}],incomplete:[]});
  await f.json(1,'axe.json',{violations:[{id:'button-name',nodes:[node,{...node,target:['.two'],stableAnchor:'data-section-id=second|Missing name'}]}],incomplete:[]});
  assert.equal(run().status,1);
  await f.json(1,'axe.json',{violations:[{id:'color-contrast',impact:'serious',nodes:[{target:['.brand-new'],failureSummary:'Low contrast'}]}],incomplete:[]});
  assert.equal(run().status,0);
});

test('profile 76 rejects incomplete runtime contexts and each broken measurement',async t=>{
  for(const mutate of [
    entries=>entries.slice(0,1),
    entries=>{entries[0].rest.frames[0].tools[0].opacity=0;return entries;},
    entries=>{entries[0].restHitMap[0].points[0].hit=false;return entries;},
    entries=>{entries[0].tabWalk.push({section:'a',kind:'toolbar',content:false});return entries;},
    entries=>{entries[0].collapse.worstMs=101;return entries;},
    entries=>{entries[0].rest.frames[0].titleOffset=2;return entries;},
    entries=>entries.filter(e=>e.layout!=='grid'),
  ]){
    const f=await chromeSheet(t);const data={complete:true,entries:mutate(chromeEntries())};
    await writeFile(join(f.dirs[1],'chrome-verification.json'),JSON.stringify(data));
    const result=spawnSync(process.execPath,[builder,...f.dirs,'--profile','76'],{encoding:'utf8'});
    assert.equal(result.status,1);
  }
});

test('profile 76 keeps Lab Controls geometry and paint while allowing frame tools and the knob',async t=>{
  for(const change of ['none','geometry','paint','frame-flow','unexplained-y']) {
    const f=await chromeSheet(t);const index={commit:'fixture',cells:[{...JSON.parse(await readFile(join(f.dirs[0],'index.json'),'utf8')).cells[0],route:'/prototype/design'}]};
    for(const phase of [0,1])await writeFile(join(f.dirs[phase],'index.json'),JSON.stringify(index));
    const danger={text:'Danger icon button',class:'tool tool--danger',scope:'prototype',tag:'button',x:100,y:200,width:32,height:32,color:'rgb(255, 156, 156)',background:'transparent',border:'none'};
    const frame={...danger,text:'Move Notes',x:100,y:40};
    const base=JSON.parse(await readFile(join(f.dirs[0],'layout.json'),'utf8'));
    const specimen={selector:'app-project-section-frame',index:0,x:100,y:40,width:100,height:100};
    const shift=change==='frame-flow'||change==='unexplained-y'?-5:0;
    await writeFile(join(f.dirs[0],'layout.json'),JSON.stringify({...base,planes:[...base.planes,specimen],controls:[frame,danger,{...danger,text:'Primary · Rest'}]}));
    await writeFile(join(f.dirs[1],'layout.json'),JSON.stringify({...base,planes:[...base.planes,{...specimen,height:change==='frame-flow'?95:100}],controls:[{...frame,x:50,panel:'section-frame'}, {...danger,y:danger.y+shift,x:change==='geometry'?102:100,color:change==='paint'?'rgb(76, 84, 100)':danger.color}, {...danger,y:danger.y+shift,text:'Primary · Rest'}, {id:'design-lab-canvasChromeRestOpacity',x:10,y:20,width:20,height:32,tag:'input',scope:'prototype'}]}));
    const result=spawnSync(process.execPath,[builder,...f.dirs,'--profile','76'],{encoding:'utf8'});
    assert.equal(result.status,change==='none'||change==='frame-flow'?0:1,result.stderr);
  }
});

const objectTasks = () => [...Array.from({length:9},(_,i)=>'T'+String(i+1).padStart(2,'0')),'T11'].map(id=>({id,status:'completed',clicks:1,keystrokes:0,deadEnds:0}));
const objectVisualRows = ['timeline','timeline-busy','todos','task-list','shortcut','shortcut-empty','picker-preview','drag','archived-projects','archived-projects-root','progress','reflections','lab','dashboard-owner',...['overdue-chaos','busy-week','nested-projects','agent-heavy'].flatMap(seed=>['user-demo','user-alex','user-sam'].map(persona=>'dashboard-'+seed+'-'+persona))];
const objectEntries = () => objectVisualRows.flatMap(row=>['dark','light'].flatMap(theme=>(row.startsWith('dashboard-')&&row!=='dashboard-owner'?[1440,1024,375]:[1440,375]).map(width=>({row,theme,width,groups:[{id:'one',titles:[40,40]}],screenshot:'shot.png',screenshotTarget:{visible:true,selector:'[data-target]',box:{x:20,y:100,width:100,height:40}},aria:'- link Task',controls:[],axe:{violations:[],incomplete:[]},immutable:[{id:'shell',x:0,y:0,width:1440,height:64}],ownerAvailable:true,ownerFocused:true,dragging:true,hoverScreenshot:'shot.png',focusScreenshot:'shot.png'}))));
async function objectsSheet(t, change={}) {
  const f=await fixture(t);
  f.layout.immutable=[];
  if(change.route)f.cell.route=change.route;
  if(change.width)f.cell.viewport={width:change.width,height:812};
  for(const phase of [0,1]) {
    await mkdir(join(f.dirs[phase],'tasks'),{recursive:true});
    await f.json(phase,'index.json',{commit:phase?'after':'before',cells:[f.cell]});
    await f.json(phase,'layout.json',f.layout);
    await f.json(phase,'objects-verification.json',{complete:true,entries:objectEntries(),tasks:objectTasks().map(e=>phase===0 && e.id==='T11'?{...e,status:'blocked',deadEnds:1}:e)});
    await f.json(phase,'tasks/tasks.json',objectTasks());
  }
  if(change.entries)await f.json(1,'objects-verification.json',{complete:true,entries:change.entries(objectEntries()),tasks:change.tasks??objectTasks()});
  if(change.tasks)await f.json(1,'objects-verification.json',{complete:true,entries:objectEntries(),tasks:change.tasks});
  if(change.missing)await rm(join(f.dirs[1],'objects-verification.json'));
  await f.json(1,'layout.json',{...f.layout,planes:[{...f.layout.planes[0],selector:change.rowPlane?'app-dashboard-widget-frame':f.layout.planes[0].selector,y:change.move??0}],controls:change.controls??[],viewport:change.width??1440,document:change.width??1440});
  if(change.rowPlane)await f.json(0,'layout.json',{...f.layout,planes:[{...f.layout.planes[0],selector:'app-dashboard-widget-frame'}]});
  if(change.axe)await f.json(1,'axe.json',{violations:change.axe,incomplete:[]});
  const result=spawnSync(process.execPath,[builder,...f.dirs,'--profile','77'],{encoding:'utf8'});
  return {result,dirs:f.dirs,report:await readFile(join(f.dirs[2],'report.json'),'utf8').catch(()=>result.stderr)};
}
test('profile 77 accepts complete object evidence and emits the Gate 2 sheet',async t=>{
  const f=await objectsSheet(t);assert.equal(f.result.status,0,f.report);
  const html=await readFile(join(f.dirs[2],'index.html'),'utf8');
  assert.match(html,/Slice 77 · Objects/);
  assert.match(html,/ARIA snapshots/);
  assert.match(html,/Core task costs/);
});
test('profile 77 removes task and widget census exceptions and keeps the breadcrumb exception',async t=>{
  for(const width of [1440,375])for(const cls of ['task-row__title','widget-row__title']) {
    const f=await objectsSheet(t,{width,controls:[{scope:'product',class:cls,text:'Task',width:80,height:width===375?40:20}]});
    assert.equal(f.result.status,1);assert.match(f.report,/target under/);
  }
  const f=await objectsSheet(t,{controls:[{scope:'product',class:'project-nav__breadcrumb',text:'Home',width:80,height:16}]});
  assert.equal(f.result.status,0,f.report);assert.match(f.report,/project navigation breadcrumbs/);
});
test('profile 77 gates new nested interactive nodes, missing runtime and title alignment',async t=>{
  for(const change of [
    {axe:[{id:'nested-interactive',nodes:[{target:['.new']}]}]},
    {missing:true},
    {entries:entries=>entries.map(e=>e.row==='dashboard-owner'?{...e,focusScreenshot:null}:e)},
    {entries:entries=>entries.slice(1)},
    {entries:entries=>entries.filter(e=>e.row!=='picker-preview')},
    {entries:entries=>entries.map((e,i)=>i?e:{...e,immutable:[{...e.immutable[0],height:66}]})},
    {entries:entries=>entries.map((e,i)=>i?e:{...e,groups:[{id:'one',titles:[40,42]}]})},
    {entries:entries=>entries.map((e,i)=>i?e:{...e,groups:[]})},
    {entries:entries=>entries.map(e=>e.row==='timeline-busy'?{...e,groups:[]}:e)},
    {tasks:objectTasks().map(e=>e.id==='T04'?{...e,clicks:2}:e)},
    {tasks:objectTasks().filter(e=>e.id!=='T11')},
  ]) { const f=await objectsSheet(t,change);assert.equal(f.result.status,1,f.report); }
});
test('profile 77 gates unchanged cells at 1px and reports changed row cells',async t=>{
  const stable=await objectsSheet(t,{route:'/settings/agents',move:1});assert.equal(stable.result.status,0,stable.report);
  const moved=await objectsSheet(t,{route:'/settings/agents',move:2});assert.equal(moved.result.status,1,moved.report);
  const dashboard=await objectsSheet(t,{route:'/app',move:20,rowPlane:true});assert.equal(dashboard.result.status,0,dashboard.report);
});

test('profile 77 keeps dashboard shell and nonchanging Lab controls fixed while row panels change',async t=>{
  const shell=await objectsSheet(t,{route:'/app',move:2});assert.equal(shell.result.status,1,shell.report);
  for(const [panel,expected] of [['task-row',0],['widget-frame',0],['activity',0],['cards',0],['controls',1]]) {
    const f=await objectsSheet(t,{route:'/prototype/design'});
    const base=JSON.parse(await readFile(join(f.dirs[0],'layout.json'),'utf8'));
    const control={tag:'button',text:'Primary · Rest',panel,scope:'prototype',class:'button',x:20,y:100,width:80,height:32};
    await writeFile(join(f.dirs[0],'layout.json'),JSON.stringify({...base,controls:[control]}));
    await writeFile(join(f.dirs[1],'layout.json'),JSON.stringify({...base,controls:[{...control,width:82}]}));
    const result=spawnSync(process.execPath,[builder,...f.dirs,'--profile','77'],{encoding:'utf8'});
    assert.equal(result.status,expected,panel+' '+result.stderr);
  }
});

test('profile 77 translates unchanged Lab controls only by their measured panel movement',async t=>{
  for(const observed of [true,false]) {
    const f=await objectsSheet(t,{route:'/prototype/design'});
    const base=JSON.parse(await readFile(join(f.dirs[0],'layout.json'),'utf8'));
    const control={tag:'button',text:'Primary · Rest',panel:'controls',scope:'prototype',x:20,y:100,width:80,height:32};
    for(const phase of [0,1]) {
      await writeFile(join(f.dirs[phase],'layout.json'),JSON.stringify({...base,controls:[{...control,y:100+phase*40}]}));
      const evidence=JSON.parse(await readFile(join(f.dirs[phase],'objects-verification.json'),'utf8'));
      evidence.entries=evidence.entries.map(e=>e.row==='lab'?{...e,panels:[{id:'controls',x:20,y:observed?phase*40:0,width:100,height:200}]}:e);
      await writeFile(join(f.dirs[phase],'objects-verification.json'),JSON.stringify(evidence));
    }
    const result=spawnSync(process.execPath,[builder,...f.dirs,'--profile','77'],{encoding:'utf8'});
    assert.equal(result.status,observed?0:1,result.stderr);
  }
});

test('profile 77 refuses a disappearing shell plane on a changed row surface',async t=>{
  const f=await objectsSheet(t,{route:'/app'});
  const layout=JSON.parse(await readFile(join(f.dirs[1],'layout.json'),'utf8'));layout.planes=[];
  await writeFile(join(f.dirs[1],'layout.json'),JSON.stringify(layout));
  const result=spawnSync(process.execPath,[builder,...f.dirs,'--profile','77'],{encoding:'utf8'});
  assert.equal(result.status,1,result.stderr);
});

test('profile 77 gates immutable drawer, dialog and tool boxes within changing project cells',async t=>{
  for(const region of ['drawer','dialog-header','insertion','toast-tool'])for(const change of ['move','missing','collector']) {
    const f=await objectsSheet(t,{route:'/projects/project-kitchen'});
    for(const phase of [0,1]) {
      const layout=JSON.parse(await readFile(join(f.dirs[phase],'layout.json'),'utf8'));
      layout.immutable=[{id:region,x:20,y:100,width:120,height:44}];
      if(phase===1) {
        if(change==='move')layout.immutable[0].y+=2;
        if(change==='missing')layout.immutable=[];
        if(change==='collector')delete layout.immutable;
      }
      await writeFile(join(f.dirs[phase],'layout.json'),JSON.stringify(layout));
    }
    const result=spawnSync(process.execPath,[builder,...f.dirs,'--profile','77'],{encoding:'utf8'});
    assert.equal(result.status,1,region+' '+change+' '+result.stderr);
  }
});

test('profile 77 gates runtime-only controls and new axe nodes in each persona and Preview cell',async t=>{
  for(const row of ['dashboard-agent-heavy-user-sam','picker-preview','shortcut'])for(const change of ['small','axe','missing-controls','missing-axe']) {
    const f=await objectsSheet(t,{entries:entries=>entries.map(e=>{
      if(e.row!==row)return e;
      if(change==='small')return {...e,controls:[{scope:'product',class:'object-row__title',text:'Task',width:80,height:20}]};
      if(change==='axe')return {...e,axe:{violations:[{id:'nested-interactive',nodes:[{target:['.new']}]}],incomplete:[]}};
      if(change==='missing-controls')return {...e,controls:undefined};
      return {...e,axe:undefined};
    })});
    assert.equal(f.result.status,1,row+' '+change+' '+f.report);
  }
});

test('profile 77 requires the named immutable lift in each open-state cell',async t=>{
  const f=await objectsSheet(t,{route:'/projects/project-kitchen'});
  for(const phase of [0,1]) {
    const index=JSON.parse(await readFile(join(f.dirs[phase],'index.json'),'utf8'));
    index.cells[0].state='task-drawer';
    await writeFile(join(f.dirs[phase],'index.json'),JSON.stringify(index));
  }
  const result=spawnSync(process.execPath,[builder,...f.dirs,'--profile','77'],{encoding:'utf8'});
  assert.equal(result.status,1,result.stderr);
});

test('profile 77 requires root archive and empty shortcut visual pairs',async t=>{
  for(const row of ['archived-projects-root','shortcut-empty']) {
    const f=await objectsSheet(t,{entries:entries=>entries.filter(e=>e.row!==row)});
    assert.equal(f.result.status,1,row+' missing pair must fail');
  }
});

test('profile 77 measures contained Lab shell specimens relative to their observed panel',async t=>{
  for(const change of ['panel-flow','overflow-flow','panel-size','internal-move','internal-size','shell-move']) {
    const f=await objectsSheet(t);
    for(const phase of [0,1]) {
      const evidence=JSON.parse(await readFile(join(f.dirs[phase],'objects-verification.json'),'utf8'));
      evidence.entries=evidence.entries.map(e=>e.row==='lab'?{...e,
        panels:[{id:'navigation',x:600,y:100+phase*128,width:800+(phase && change==='panel-size'?2:0),height:500},{id:'drawer',x:600,y:700+phase*128,width:800,height:700}],
        immutable:[{id:'app-sidebar:0',x:0,y:48+(phase && change==='shell-move'?2:0),width:240,height:850},
          {id:'app-sidebar:1',x:620+(phase && change==='internal-move'?2:0),y:(change==='overflow-flow'?599:150)+phase*128,width:240+(phase && change==='internal-size'?2:0),height:350},
          {id:'[data-task-drawer]:0',x:620,y:750+phase*128,width:750,height:600}]}:e);
      await writeFile(join(f.dirs[phase],'objects-verification.json'),JSON.stringify(evidence));
    }
    const result=spawnSync(process.execPath,[builder,...f.dirs,'--profile','77'],{encoding:'utf8'});
    assert.equal(result.status,['panel-flow','overflow-flow'].includes(change)?0:1,change+' '+result.stderr);
  }
});

test('profile 77 matrix keeps Lab specimen geometry local while the actual shell stays absolute',async t=>{
  for(const change of ['panel-flow','internal-move','internal-size','shell-move']) {
    const f=await objectsSheet(t,{route:'/prototype/design'});
    for(const phase of [0,1]) {
      const layout=JSON.parse(await readFile(join(f.dirs[phase],'layout.json'),'utf8'));
      layout.planes=[{selector:'app-sidebar',index:0,x:0,y:48+(phase && change==='shell-move'?2:0),width:240,height:850},
        {selector:'app-sidebar',index:1,x:620+(phase && change==='internal-move'?2:0),y:150+phase*128,width:240+(phase && change==='internal-size'?2:0),height:350}];
      layout.controls=[{scope:'prototype',panel:'controls',text:'Primary · Rest',x:20,y:100,width:80,height:32}];
      await writeFile(join(f.dirs[phase],'layout.json'),JSON.stringify(layout));
      const evidence=JSON.parse(await readFile(join(f.dirs[phase],'objects-verification.json'),'utf8'));
      evidence.entries=evidence.entries.map(e=>e.row==='lab'?{...e,panels:[{id:'navigation',x:600,y:100+phase*128,width:800,height:500}]}:e);
      await writeFile(join(f.dirs[phase],'objects-verification.json'),JSON.stringify(evidence));
    }
    const result=spawnSync(process.execPath,[builder,...f.dirs,'--profile','77'],{encoding:'utf8'});
    assert.equal(result.status,change==='panel-flow'?0:1,change+' '+result.stderr);
  }
});

test('profile 77 axe comparison retains equal selectors when a legacy anchor contains changed text',async t=>{
  for(const newNode of [false,true]) {
    const f=await objectsSheet(t,{axe:[{id:'landmark-unique',nodes:[{target:[newNode?'.new-landmark':'.dashboard-main'],stableAnchor:'main|Changed child text'}]}]});
    await writeFile(join(f.dirs[0],'axe.json'),JSON.stringify({violations:[{id:'landmark-unique',nodes:[{target:['.dashboard-main'],stableAnchor:'main|Old child text'}]}],incomplete:[]}));
    const result=spawnSync(process.execPath,[builder,...f.dirs,'--profile','77'],{encoding:'utf8'});
    assert.equal(result.status,newNode?1:0,result.stderr);
  }
});

test('profile 77 does not let a reused selector stand in for a different structural anchor',async t=>{
  for(const moved of [false,true]) {
    const anchor=moved?'|data-section-id=s|SECTION|DIV:2|BUTTON|BUTTON||':'|data-section-id=s|SECTION|DIV:1|BUTTON|BUTTON||';
    const f=await objectsSheet(t,{axe:[{id:'landmark-unique',nodes:[{target:['.tool'],stableAnchor:anchor}]}]});
    await writeFile(join(f.dirs[0],'axe.json'),JSON.stringify({violations:[{id:'landmark-unique',nodes:[{target:['.tool'],stableAnchor:'|data-section-id=s|SECTION|DIV:1|BUTTON|BUTTON||'}]}],incomplete:[]}));
    const result=spawnSync(process.execPath,[builder,...f.dirs,'--profile','77'],{encoding:'utf8'});
    assert.equal(result.status,moved?1:0,result.stderr);
  }
});

test('profile 77 requires proof that each named screenshot target was visible',async t=>{
  for(const row of ['timeline','timeline-busy','task-list','shortcut','progress','reflections']) {
    const f=await objectsSheet(t,{entries:entries=>entries.map(e=>e.row===row?{...e,screenshotTarget:undefined}:e)});
    assert.equal(f.result.status,1,row+' must have visible-target evidence');
  }
});

test('profile 77 rejects a screenshot target box outside its viewport',async t=>{
  for(const box of [{x:20,y:1200,width:100,height:40},{x:-90,y:100,width:100,height:40}]) {
    const f=await objectsSheet(t,{entries:entries=>entries.map(e=>e.row==='shortcut'?{...e,screenshotTarget:{...e.screenshotTarget,box}}:e)});
    assert.equal(f.result.status,1,JSON.stringify(box)+' is not inside the viewport');
  }
});

test('profile 77 features the observed six-state Lab scrollshot as after-only evidence',async t=>{
  const f=await objectsSheet(t);
  const image='prototype-design-dark-1440.scroll-0-6.png';
  for(const phase of [0,1]) {
    const index=JSON.parse(await readFile(join(f.dirs[phase],'index.json'),'utf8'));
    index.cells[0].id='prototype-design-dark-1440';
    if(phase===1)index.cells[0].artifacts.scrolls=[image];
    await writeFile(join(f.dirs[phase],'index.json'),JSON.stringify(index));
  }
  await writeFile(join(f.dirs[1],image),'observed six-state image');
  const result=spawnSync(process.execPath,[builder,...f.dirs,'--profile','77'],{encoding:'utf8'});
  assert.equal(result.status,0,result.stderr);
  const html=await readFile(join(f.dirs[2],'index.html'),'utf8');
  assert.match(html,/After only: six Object rows states/);
  assert.equal(await readFile(join(f.dirs[2],'after-'+image),'utf8'),'observed six-state image');
});

test('profile 77 measures the real inline New project form rather than requiring a nonexistent dialog',async t=>{
  for(const width of [1440,375])for(const change of ['none','missing','moved']) {
    const f=await objectsSheet(t,{route:'/app',width});
    for(const phase of [0,1]) {
      const index=JSON.parse(await readFile(join(f.dirs[phase],'index.json'),'utf8'));index.cells[0].state='new-project';
      await writeFile(join(f.dirs[phase],'index.json'),JSON.stringify(index));
      const layout=JSON.parse(await readFile(join(f.dirs[phase],'layout.json'),'utf8'));
      layout.immutable=[{id:'project-form:0',x:20,y:170,width:200,height:80},{id:'project-form:0:control:0',x:0,y:20,width:120,height:40}];
      if(phase===1 && change==='missing')layout.immutable=[];
      if(phase===1 && change==='moved')layout.immutable[1].x+=2;
      await writeFile(join(f.dirs[phase],'layout.json'),JSON.stringify(layout));
    }
    const result=spawnSync(process.execPath,[builder,...f.dirs,'--profile','77'],{encoding:'utf8'});
    assert.equal(result.status,change==='none'?0:1,width+' '+change+' '+result.stderr);
  }
});

// Profile 78: the states gate. A copy of `apps/e2e/ux/states-verification.ts`'s context table,
// with evidence that satisfies every rule; each test breaks one thing and expects the gate to fail.
const kitchenSection = id => `[data-section-id="section-project-kitchen-${id}"]`;
const [TASKS_R, REFL_R, TIME_R, PROG_R, ACT_R, BRIEF_R] = ['tasks', 'reflections', 'timeline', 'progress', 'recent-activity', 'brief'].map(kitchenSection);
const SHORTCUT_R = '[data-shortcut-id="shortcut-renovation-kitchen-tasks"]';
const stateRow = (context, region, kind, recovery, details, emptyHook = null, pinned = null, text = null) => ({ context, region, kind, recovery, details, emptyHook, pinned, text });
const stateRows = () => [
  stateRow('dashboard-me-failing', 'app-dashboard-page', 'read', 'try-again', true, 'data-dashboard-empty'),
  stateRow('dashboard-me-failing', 'app-sidebar', 'read', 'try-again', true, 'data-projects-empty'),
  stateRow('dashboard-real-ai', '[data-dashboard-tile][data-widget-type="daily_digest"]', 'read', 'try-again', false),
  stateRow('sidebar-loading', 'app-sidebar', 'loading', 'none', false, 'data-projects-empty'),
  stateRow('sidebar-failed', 'app-sidebar', 'read', 'try-again', true, 'data-projects-empty'),
  stateRow('project-read-failing', 'main', 'read', 'try-again', true),
  stateRow('project-unavailable-alex', 'main', 'read', 'go-home', false),
  stateRow('kitchen-sections-failing', 'app-project-canvas', 'read', 'try-again', true, 'data-empty-canvas'),
  stateRow('kitchen-shortcuts-failing', 'app-project-canvas', 'read', 'try-again', true),
  stateRow('kitchen-bodies-failing', TASKS_R, 'read', 'try-again', true, 'data-tasks-empty'),
  stateRow('kitchen-bodies-failing', REFL_R, 'read', 'try-again', true, 'data-reflections-empty'),
  stateRow('kitchen-bodies-failing', TIME_R, 'read', 'try-again', true, 'data-timeline-empty'),
  stateRow('kitchen-bodies-failing', PROG_R, 'read', 'try-again', true),
  stateRow('kitchen-bodies-failing', ACT_R, 'read', 'try-again', true, 'data-activity-empty'),
  stateRow('kitchen-reflection-create-failing', REFL_R, 'write', 'none', true),
  stateRow('kitchen-reflection-edit-failing', REFL_R, 'write', 'none', true),
  stateRow('kitchen-section-create-failing', 'app-section-create-dialog', 'write', 'none', true),
  stateRow('kitchen-tasks-lifted', TASKS_R, 'read', 'try-again', true, 'data-tasks-empty'),
  stateRow('todos-failing', 'app-todos-page', 'read', 'try-again', true, 'data-todos-empty'),
  stateRow('reflections-page-failing', 'app-reflections-page', 'read', 'try-again', true, 'data-reflections-empty'),
  stateRow('archive-failing', 'app-archive-page', 'read', 'try-again', true, 'data-archive-empty'),
  stateRow('archived-projects-failing', 'app-archived-projects-page', 'read', 'try-again', true, 'data-archived-empty'),
  stateRow('agents-failing', 'app-agent-connections-page', 'read', 'try-again', true, 'data-agents-empty'),
  stateRow('picker-discovery-failing', 'app-shortcut-picker', 'read', 'try-again', true, 'data-shortcut-picker-empty'),
  stateRow('todos-stale', 'app-todos-page', 'stale', 'try-again', true, 'data-todos-empty'),
  stateRow('archive-restore-failing', 'app-archive-page', 'write', 'try-again', true),
  stateRow('archive-restore-unrefreshed', 'app-archive-page', 'write', 'retry-refresh', true),
  stateRow('archive-stale', 'app-archive-page', 'stale', 'try-again', true, 'data-archive-empty'),
  stateRow('archived-projects-stale', 'app-archived-projects-page', 'stale', 'try-again', true, 'data-archived-empty'),
  stateRow('kitchen-progress-formula-failing', PROG_R, 'write', 'none', true),
  stateRow('write-task-complete', TASKS_R, 'write', 'none', true),
  stateRow('write-drawer-field', 'app-task-detail-drawer', 'write', 'none', true),
  stateRow('write-quick-add', TASKS_R, 'write', 'none', true),
  stateRow('write-section-removal-toast', '[data-toast]:popover-open', 'write', 'none', true),
  stateRow('markdown-save-failing', BRIEF_R, 'write', 'none', true),
  stateRow('pin-todos-below', 'app-todos-page', 'write', 'none', true, null, 'bottom'),
  stateRow('pin-tasklist-above', TASKS_R, 'write', 'none', true, null, 'top'),
  stateRow('pin-section-collapse', BRIEF_R, 'write', 'none', true, null, 'top'),
  stateRow('pin-shortcut-collapse', SHORTCUT_R, 'write', 'none', true, null, 'bottom'),
  stateRow('pin-tall-tasklist-banner', TASKS_R, 'write', 'none', true, null, 'top'),
  stateRow('header-progress-empty-project', 'app-project-header', 'settled', 'none', false),
  stateRow('header-progress-failing', 'app-project-header', 'read', 'none', false),
  stateRow('header-progress-legacy', 'app-project-header', 'settled', 'none', false),
  stateRow('not-found', 'main', 'read', 'go-home', false),
  stateRow('kitchen-loading', 'app-project-canvas', 'loading', 'none', false, 'data-empty-canvas'),
  stateRow('header-progress-pending', 'app-project-header', 'pending', 'none', false, null, null, 'Measuring…'),
];
const STATE_VIEWS = [['dark', 1440], ['dark', 375], ['light', 1440], ['light', 375]];
const RECOVERY_NAMES = { 'try-again': 'Try again', 'go-home': 'Go to Home', 'retry-refresh': 'Retry refresh', reload: 'Reload page' };
/** The workspace's scroll port and the content track inside it, per width. */
const stateGeometry = width => width === 375
  ? { port: { x: 0, y: 56, width: 375, height: 756 }, track: { x: 0, y: 56, width: 375, height: 756 } }
  : { port: { x: 240, y: 48, width: 1200, height: 852 }, track: { x: 480, y: 48, width: 960, height: 852 } };
const stateLabPanels = () => ['controls', 'state-messages', 'states', 'task-row', 'navigation', 'section-states', 'buttons'].map((id, i) => ({ id, x: 20, y: 100 + i * 400, width: 600, height: 380 }));
function stateEntry(context, theme, width, rows) {
  const mine = rows.filter(r => r.context === context), g = stateGeometry(width);
  const reason = mine.some(r => r.details) ? `Audit: ${context} failed` : null;
  const pinned = mine.find(r => r.pinned)?.pinned ?? null;
  const sticky = context === 'pin-tasklist-above' ? [{ box: { x: g.track.x, y: g.port.y, width: g.track.width, height: 60 } }] : [];
  const toast = context === 'pin-todos-below' ? { x: g.track.x + 8, y: g.port.y + g.port.height - 80, width: g.track.width - 16, height: 64 } : null;
  const clearTop = g.port.y + (sticky.length ? 60 : 0), clearBottom = toast ? toast.y : g.port.y + g.port.height;
  const anchor = y => ({ id: 'sentence-1', text: 'Couldn’t save this.', box: { x: g.track.x + 20, y, width: 300, height: 20 } });
  const hidden = pinned === 'top' ? anchor(g.port.y - 120) : anchor(g.port.y + g.port.height + 120);
  const region = (r, open, anchors = r.pinned ? [hidden] : []) => ({
    region: r.region, present: true, box: { x: g.track.x, y: 200, width: g.track.width, height: 300 }, text: r.text ?? 'Couldn’t load this.',
    buttons: r.recovery === 'none' ? [] : [{ name: RECOVERY_NAMES[r.recovery], tag: r.recovery === 'go-home' ? 'a' : 'button', recovery: r.recovery, visible: true, disabled: false, box: { x: g.track.x + 10, y: 220, width: 96, height: width === 375 ? 44 : 32 } }],
    details: r.details ? [{ open, visible: true, summary: 'Details', text: `Details ${reason}` }] : [],
    visibleEmptyHooks: [], emptyHookFrames: [], loading: r.kind === 'loading' ? [{ text: 'Loading…', visible: true, busy: true }] : [],
    failures: [{ box: { x: g.track.x + 10, y: 240, width: 200, height: 20 } }], anchors,
  });
  const pin = edge => {
    const x = g.track.x + 8, w = g.track.width - 16, h = 52, y = edge === 'top' ? clearTop + 8 : clearBottom - 8 - h;
    return { edge, indicator: edge === 'top' ? '↑' : '↓', sentence: 'Couldn’t save this.', box: { x, y, width: w, height: h }, show: { x: x + 4, y: y + 4, width: w - 56, height: 44 }, dismiss: { x: x + w - 48, y: y + 4, width: 44, height: 44 } };
  };
  const frame = { scrollPort: { ...g.port, client: { ...g.port } }, track: { ...g.track }, sticky, toast };
  return {
    context, theme, width, reason, screenshot: `states-${context}-${theme}-${width}.png`, aria: '- main', ...frame,
    regions: mine.map(r => region(r, false)), reasonVisible: reason ? false : null, rawReasonHits: [], pins: pinned ? [pin(pinned)] : [],
    detailsOpen: reason ? mine.map(r => region(r, true, r.pinned ? [anchor(g.port.y + 300)] : [])) : undefined,
    afterPinPress: pinned ? { ...frame, pins: [], regions: mine.map(r => region(r, false, [anchor(g.port.y + 300)])), focus: { inRegion: true, describes: true, isAnchor: false, tag: 'button' } } : undefined,
    controls: [], axe: { violations: [], incomplete: [] }, consoleErrors: [], canvasFailures: [],
    ...(context === 'lab' ? { panels: stateLabPanels() } : {}),
  };
}
const stateTasks = phase => [...[...Array.from({ length: 9 }, (_, i) => 'T' + String(i + 1).padStart(2, '0')), 'T11'].map(id => ({ id, status: 'completed', clicks: 2, keystrokes: 1, deadEnds: 0 })),
  phase ? { id: 'T12', status: 'completed', clicks: 1, keystrokes: 0, deadEnds: 0 } : { id: 'T12', status: 'blocked', clicks: 0, keystrokes: 0, deadEnds: 1 }];
const stateEvidence = phase => {
  const rows = stateRows();
  const contexts = [...new Set(rows.map(r => r.context)), 'lab'];
  return { commit: phase ? 'after' : 'before', complete: true, rows, entries: contexts.flatMap(context => STATE_VIEWS.map(([theme, width]) => stateEntry(context, theme, width, rows))), tasks: stateTasks(phase) };
};
/** Applies `fn` to one context's entries: every view, or only `view` (`'dark|1440'`). */
const editState = (evidence, context, fn, view = null) => { for (const e of evidence.entries) if (e.context === context && (!view || view === `${e.theme}|${e.width}`)) fn(e); return evidence; };
async function statesSheet(t, change = {}) {
  const f = await fixture(t);
  f.layout.immutable = [];
  if (change.route) f.cell.route = change.route;
  if (change.cellId) f.cell.id = change.cellId;
  if (change.width) f.cell.viewport = { width: change.width, height: 812 };
  const evidence = [stateEvidence(0), stateEvidence(1)];
  for (const phase of [0, 1]) {
    await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
    await f.json(phase, 'layout.json', { ...f.layout, controls: change.controls ?? [] });
    change[phase ? 'evidence' : 'before']?.(evidence[phase]);
    await f.json(phase, 'states-verification.json', evidence[phase]);
    for (const entry of evidence[phase].entries) for (const file of [entry.screenshot, entry.focusScreenshot]) if (file) await writeFile(join(f.dirs[phase], file), 'state image');
  }
  if (change.missing !== undefined) await rm(join(f.dirs[change.missing], 'states-verification.json'));
  await f.json(1, 'layout.json', { ...f.layout, planes: [{ ...f.layout.planes[0], y: change.move ?? 0 }], controls: change.controls ?? [], viewport: change.width ?? 1440, document: change.width ?? 1440 });
  if (change.axe) await f.json(1, 'axe.json', { violations: change.axe, incomplete: [] });
  change.layouts?.(f);
  const run = () => spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '78'], { encoding: 'utf8' });
  const result = change.layouts ? null : run();
  return { f, run, result, dirs: f.dirs, report: result ? await readFile(join(f.dirs[2], 'report.json'), 'utf8').catch(() => result.stderr) : null };
}
/** A refusal counts only when the gate ran to its report and listed a failure: a crash is not a refusal. */
const statesFails = async (t, change, label) => {
  const s = await statesSheet(t, change);
  assert.equal(s.result.status, 1, `${label} passed the gate`);
  const report = JSON.parse(await readFile(join(s.dirs[2], 'report.json'), 'utf8').catch(() => 'null'));
  assert.ok(report?.geometryFailures?.length, `${label}: the gate did not run to a report: ${s.result.stderr.slice(0, 400)}`);
  return s;
};

test('profile 78 accepts complete states evidence and emits the Gate 2 sheet', async t => {
  const s = await statesSheet(t);
  assert.equal(s.result.status, 0, s.report);
  const html = await readFile(join(s.dirs[2], 'index.html'), 'utf8');
  assert.match(html, /Slice 78 · States/);
  assert.match(html, /Core task costs/);
  assert.match(html, /T12/);
  const report = JSON.parse(s.report);
  assert.equal(report.statesVisualPairs.filter(p => p.status !== 'paired').length, 0);
  assert.equal(await readFile(join(s.dirs[2], 'after-states-pin-todos-below-dark-1440.png'), 'utf8'), 'state image');
});

test('profile 78 shows a pair\'s scrolled focus shot beside it, before and after, when the rig took one', async t => {
  const focus = evidence => editState(evidence, 'lab', e => { e.focusScreenshot = `states-lab-${e.theme}-${e.width}-focus.png`; }, 'dark|1440');
  const s = await statesSheet(t, { before: focus, evidence: focus });
  assert.equal(s.result.status, 0, s.report);
  const html = await readFile(join(s.dirs[2], 'index.html'), 'utf8');
  const lab = html.slice(html.indexOf('id="pair-lab-dark-1440"'), html.indexOf('</article>', html.indexOf('id="pair-lab-dark-1440"')));
  assert.match(lab, /before-states-lab-dark-1440-focus\.png/);
  assert.match(lab, /after-states-lab-dark-1440-focus\.png/);
  assert.match(lab, /scrolled to the region/);
  assert.equal(await readFile(join(s.dirs[2], 'after-states-lab-dark-1440-focus.png'), 'utf8'), 'state image');
});

test('profile 78 fails on a missing or incomplete states-verification.json', async t => {
  await statesFails(t, { missing: 1 }, 'missing after evidence');
  await statesFails(t, { missing: 0 }, 'missing before evidence');
  await statesFails(t, { evidence: e => { e.complete = false; } }, 'incomplete after evidence');
});

test('profile 78 fails on a Capture scope context with no table row or an uncaptured view', async t => {
  await statesFails(t, { evidence: e => { e.rows = e.rows.filter(r => r.context !== 'todos-stale'); } }, 'dropped row');
  await statesFails(t, { evidence: e => { e.rows = e.rows.filter(r => r.context !== 'pin-todos-below'); e.entries = e.entries.filter(x => x.context !== 'pin-todos-below'); } }, 'dropped row and context');
  await statesFails(t, { evidence: e => { e.entries = e.entries.filter(x => !(x.context === 'not-found' && x.width === 375 && x.theme === 'dark')); } }, 'missing view');
  await statesFails(t, { evidence: e => editState(e, 'kitchen-loading', x => { x.error = 'Timeout'; }, 'light|375') }, 'errored view');
  await statesFails(t, { evidence: e => { e.rows.find(r => r.context === 'todos-failing').kind = 'broken'; } }, 'invalid kind');
});

test('profile 78 fails when a row names an empty hook the web source no longer has', async t => {
  await statesFails(t, { evidence: e => { e.rows.find(r => r.context === 'todos-failing').emptyHook = 'data-todo-list-empty'; } }, 'renamed hook');
});

test('profile 78 fails on an empty hook shown inside a read row region, or a region that is not there', async t => {
  await statesFails(t, { evidence: e => editState(e, 'todos-failing', x => { x.regions[0].visibleEmptyHooks = ['data-todos-empty']; }, 'dark|1440') }, 'visible empty hook');
  await statesFails(t, { evidence: e => editState(e, 'kitchen-sections-failing', x => { x.regions[0].visibleEmptyHooks = ['data-empty-canvas']; }, 'light|375') }, 'visible empty canvas');
  await statesFails(t, { evidence: e => editState(e, 'agents-failing', x => { x.regions[0] = { region: x.regions[0].region, present: false }; }, 'dark|1440') }, 'absent region');
});

test('profile 78 does not hold a settled row to the empty rule, and holds it to everything else (Open question 6)', async t => {
  // "No tasks to measure" is the right answer for a project with nothing to measure, not a failure.
  const asRead = e => { e.rows.find(r => r.context === 'header-progress-empty-project').kind = 'read'; };
  const empty = e => editState(e, 'header-progress-empty-project', x => { x.regions[0].visibleEmptyHooks = ['data-project-progress-empty']; });
  const pass = await statesSheet(t, { evidence: e => { empty(e); } });
  assert.equal(pass.result.status, 0, 'a settled row may show its empty hook: ' + pass.report);
  await statesFails(t, { evidence: e => { asRead(e); empty(e); } }, 'the same hook on a read row');
  await statesFails(t, { evidence: e => { e.rows.find(r => r.context === 'header-progress-legacy').recovery = 'try-again'; } }, 'a settled row declaring a recovery');
  await statesFails(t, { evidence: e => { e.rows.find(r => r.context === 'header-progress-legacy').details = true; } }, 'a settled row declaring Details');
  await statesFails(t, { evidence: e => { editState(e, 'header-progress-legacy', x => { x.regions[0].buttons = [{ name: 'Try again', tag: 'button', recovery: 'try-again', visible: true, box: { x: 0, y: 0, width: 96, height: 32 } }]; }, 'dark|1440'); } }, 'a settled row showing Try again');
  await statesFails(t, { evidence: e => { editState(e, 'header-progress-legacy', x => { x.regions[0].details = [{ open: false, visible: true, summary: 'Details', text: 'Details' }]; }, 'light|375'); } }, 'a settled row showing Details');
  await statesFails(t, { evidence: e => { editState(e, 'header-progress-legacy', x => { x.reason = 'Audit: injected'; x.reasonVisible = false; }); } }, 'a settled row in a context with an injected failure');
});

test('profile 78 lets a canvas row ignore empty hooks inside frames that have their own rows, and nothing else (Open question 8)', async t => {
  const hooks = (frames, context = 'kitchen-shortcuts-failing') => e => editState(e, context, x => {
    x.regions[0].visibleEmptyHooks = [...new Set(frames.map(f => f.hook))];
    x.regions[0].emptyHookFrames = frames;
  });
  const owned = [{ hook: 'data-reflections-empty', frame: REFL_R }, { hook: 'data-activity-empty', frame: ACT_R }];
  const pass = await statesSheet(t, { evidence: hooks(owned) });
  assert.equal(pass.result.status, 0, 'Reflections and Recent Activity are truly empty: ' + pass.report);
  await statesFails(t, { evidence: hooks([...owned, { hook: 'data-empty-canvas', frame: null }]) }, 'an empty hook outside every frame');
  await statesFails(t, { evidence: hooks([{ hook: 'data-notes-empty', frame: '[data-section-id="section-project-kitchen-notes"]' }]) }, 'an empty hook in a frame with no row of its own');
  await statesFails(t, { evidence: e => editState(e, 'kitchen-shortcuts-failing', x => { x.regions[0].visibleEmptyHooks = ['data-reflections-empty']; }) }, 'an empty hook with no frame evidence');
  await statesFails(t, { evidence: e => editState(e, 'kitchen-shortcuts-failing', x => { delete x.regions[0].emptyHookFrames; x.regions[0].visibleEmptyHooks = ['data-reflections-empty']; }) }, 'frame evidence missing');
  await statesFails(t, { evidence: hooks([{ hook: 'data-tasks-empty', frame: TASKS_R }], 'kitchen-tasks-lifted') }, 'a section row still owns its own empty hook');
});

test('profile 78 gates the declared recovery control and its target size', async t => {
  await statesFails(t, { evidence: e => editState(e, 'archive-failing', x => { x.regions[0].buttons = []; }, 'dark|1440') }, 'missing Try again');
  await statesFails(t, { evidence: e => editState(e, 'archive-failing', x => { x.regions[0].buttons[0].visible = false; }, 'dark|1440') }, 'hidden Try again');
  await statesFails(t, { evidence: e => editState(e, 'archive-restore-unrefreshed', x => { x.regions[0].buttons[0].name = 'Try again'; x.regions[0].buttons[0].recovery = 'try-again'; }, 'dark|1440') }, 'wrong recovery');
  await statesFails(t, { evidence: e => editState(e, 'not-found', x => { x.regions[0].buttons = []; }, 'light|1440') }, 'missing Go to Home');
  await statesFails(t, { evidence: e => editState(e, 'write-task-complete', x => { x.regions[0].buttons = [{ name: 'Try again', tag: 'button', recovery: 'try-again', visible: true, box: { x: 0, y: 0, width: 96, height: 32 } }]; }, 'dark|1440') }, 'undeclared Try again');
  await statesFails(t, { evidence: e => editState(e, 'header-progress-failing', x => { x.regions[0].buttons = [{ name: 'Retry refresh', tag: 'button', recovery: null, visible: true, box: { x: 0, y: 0, width: 96, height: 32 } }]; }, 'dark|1440') }, 'undeclared Retry refresh');
  await statesFails(t, { evidence: e => editState(e, 'todos-failing', x => { x.regions[0].buttons[0].box.height = 20; }, 'dark|1440') }, 'small Try again');
  await statesFails(t, { evidence: e => editState(e, 'todos-failing', x => { x.regions[0].buttons[0].box.height = 40; }, 'light|375') }, 'small touch Try again');
  const pass = await statesSheet(t, { evidence: e => editState(e, 'header-progress-failing', x => { x.regions[0].buttons = [{ name: 'Retry', tag: 'button', recovery: null, visible: true, box: { x: 0, y: 0, width: 96, height: 32 } }]; }) });
  assert.equal(pass.result.status, 0, 'the header history Retry is not a recovery control: ' + pass.report);
});

test('profile 78 gates loading rows and pending rows', async t => {
  await statesFails(t, { evidence: e => editState(e, 'sidebar-loading', x => { x.regions[0].loading = []; }, 'dark|1440') }, 'no loading line');
  await statesFails(t, { evidence: e => editState(e, 'kitchen-loading', x => { x.regions[0].loading[0].busy = false; }, 'light|375') }, 'not busy');
  await statesFails(t, { evidence: e => editState(e, 'kitchen-loading', x => { x.regions[0].loading[0].visible = false; }, 'dark|375') }, 'hidden loading line');
  await statesFails(t, { evidence: e => { e.rows.find(r => r.kind === 'pending').text = null; } }, 'pending row without text');
  await statesFails(t, { evidence: e => editState(e, 'header-progress-pending', x => { x.regions[0].text = 'No tasks to measure'; }, 'dark|1440') }, 'pending text not shown');
});

test('profile 78 gates the injected reason, raw-reason patterns and Details', async t => {
  await statesFails(t, { evidence: e => editState(e, 'todos-failing', x => { x.reasonVisible = true; }, 'dark|1440') }, 'reason visible');
  await statesFails(t, { evidence: e => editState(e, 'todos-failing', x => { x.reasonVisible = null; }, 'dark|1440') }, 'reason unmeasured');
  await statesFails(t, { evidence: e => editState(e, 'dashboard-real-ai', x => { x.rawReasonHits = [{ pattern: '/answered \\d{3}/g', match: 'answered 500', text: 'The prototype host answered 500' }]; }, 'light|375') }, 'raw reason');
  await statesFails(t, { evidence: e => editState(e, 'write-quick-add', x => { x.detailsOpen = undefined; }, 'dark|1440') }, 'Details never opened');
  await statesFails(t, { evidence: e => editState(e, 'write-quick-add', x => { x.detailsOpen[0].details[0].text = 'Details'; }, 'dark|1440') }, 'Details without the reason');
  await statesFails(t, { evidence: e => editState(e, 'write-quick-add', x => { x.detailsOpen[0].details[0].open = false; }, 'dark|1440') }, 'Details did not open');
  await statesFails(t, { evidence: e => editState(e, 'not-found', x => { x.regions[0].details = [{ open: false, visible: true, summary: 'Details', text: 'Details' }]; }, 'dark|1440') }, 'Details on a details:false row');
  await statesFails(t, { evidence: e => { const r = e.rows.find(r => r.context === 'todos-failing'); r.details = false; } }, 'details:false row that shows Details');
});

test('profile 78 keeps failures inside their section frame', async t => {
  await statesFails(t, { evidence: e => editState(e, 'kitchen-bodies-failing', x => { x.regions[0].failures[0].box.y = 20; }, 'dark|1440') }, 'failure above the frame');
});

test('profile 78 gates must-not-change cells at 1 px and exempts only the four named matrix cells', async t => {
  assert.equal((await statesSheet(t, { move: 1 })).result.status, 0);
  await statesFails(t, { move: 2 }, 'populated project moved 2 px');
  await statesFails(t, { move: 2, cellId: 'kitchen-loading-dark-1440', route: '/projects/project-kitchen' }, 'kitchen-loading moved 2 px');
  for (const id of ['kitchen-error-dark-1440', 'kitchen-refused-light-375', 'kitchen-archived-dark-1440', 'not-a-route-light-1440']) {
    const s = await statesSheet(t, { move: 20, cellId: id, route: id.startsWith('not-a-route') ? '/not-a-route' : '/projects/project-kitchen' });
    assert.equal(s.result.status, 0, id + ' ' + s.report);
    assert.ok(JSON.parse(s.report).geometryReport.some(r => r.cell === id), id + ' movement is reported');
  }
});

/**
 * Open question 9: one project cell with a reflection composer. `after` carries Q7's "Reflection"
 * label (27.5 px, the same block as the composer's "Prompt" label) and the reflow it causes.
 * `edit` changes the after layout before it is written.
 */
async function reflowSheet(t, { cellId = 'busy-week-project-dark-1440', width = 1440, state = null, edit = () => {} } = {}) {
  const s = await statesSheet(t, { layouts: () => {} });
  const h = width === 375 ? 44 : 40, L = 27.5;
  const cell = { ...s.f.cell, id: cellId, route: '/projects/project-kitchen', viewport: { width, height: 812 }, ...(state ? { state } : {}) };
  const control = (text, tag, y, more = {}) => ({ text, id: '', tag, type: null, role: null, class: tag === 'button' ? 'button' : tag === 'select' ? 'select' : 'field', scope: 'product', x: 20, y, width: 300, height: h, ...more });
  const frame = (index, y, height) => ({ selector: 'app-project-section-frame', index, x: 0, y, width, height });
  const title = 1189, prompt = title + h + 35.5, body = prompt + h + 8;
  const layout = shift => ({
    viewport: width, document: width, sectionContents: [], immutable: state ? [{ id: 'toast:0', x: 16, y: 600, width: 343, height: 128 }] : [],
    planes: [{ selector: 'app-top-bar', index: 0, x: 0, y: 0, width, height: 64 }, frame(0, 1000, 700 + shift), frame(1, 1720 + shift, 400)],
    controls: [
      control('Rename Reflections', 'button', 1017),
      control('', 'input', title),
      control('No prompt', 'select', prompt, { id: 'reflection-composer-1-prompt' }),
      control('', 'textarea', body + shift, { id: shift ? 'reflection-composer-1-body' : '', height: 96 }),
      control('Add reflection', 'button', body + 104 + shift),
      control('Resize Reflections', 'div', 1328 + shift / 2, { class: '', width: 24, height: 44 }),
      control('Rename Timeline', 'button', 1737 + shift),
    ],
    scrollRegions: [
      { tag: 'MAIN', class: 'workspace', width, scrollWidth: width, height: 764, scrollHeight: 2200 + Math.round(shift) },
      { tag: 'DIV', class: 'project-workspace__main', width, scrollWidth: width, height: 2200 + Math.round(shift), scrollHeight: 2200 + Math.round(shift) },
    ],
  });
  const after = layout(L);
  edit(after, L);
  for (const phase of [0, 1]) await s.f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [cell] });
  await s.f.json(0, 'layout.json', layout(0));
  await s.f.json(1, 'layout.json', after);
  const result = s.run();
  const report = JSON.parse(await readFile(join(s.dirs[2], 'report.json'), 'utf8').catch(() => 'null'));
  return { result, report, why: JSON.stringify(report?.geometryFailures ?? result.stderr).slice(0, 1200) };
}
const byText = (layout, text) => layout.controls.find(c => c.text === text);

test('profile 78 lets content at or below the reflection body move by exactly the label it gained (Open question 9)', async t => {
  for (const width of [1440, 375]) {
    const s = await reflowSheet(t, { width, cellId: `busy-week-project-dark-${width}` });
    assert.equal(s.result.status, 0, width + ' ' + s.why);
    assert.ok(s.report.intentionalLabChanges.some(e => /Reflection label/.test(e.reason) && e.shift === 27.5), 'the reflow is listed with its measured height');
  }
  // Q5's taller touch toast adds exactly its 4rem of clearance, only on the 375 toast-open screen.
  const toast = await reflowSheet(t, { width: 375, cellId: 'kitchen-remove-feedback-dark-375', state: 'remove-feedback', edit: l => { l.scrollRegions[0].scrollHeight += 64; } });
  assert.equal(toast.result.status, 0, 'touch toast clearance ' + toast.why);
});

test('profile 78 still fails any other movement beside the reflection label (Open question 9)', async t => {
  const fails = async (label, options) => {
    const s = await reflowSheet(t, options);
    assert.equal(s.result.status, 1, label + ' passed the gate');
    assert.ok(s.report?.geometryFailures?.length, label + ': the gate did not run to a report');
  };
  await fails('a control above the body moved by the label height', { edit: l => { byText(l, 'Rename Reflections').y += 27.5; } });
  await fails('a control above the body moved by 3 px', { edit: l => { byText(l, 'Rename Reflections').y += 3; } });
  await fails('the frame below moved more than the label', { edit: (l, L) => { l.planes[2].y += 5; byText(l, 'Rename Timeline').y += 5; } });
  await fails('a control below moved more than the label', { edit: l => { byText(l, 'Add reflection').y += 4; } });
  await fails('the centred control moved the whole label height', { edit: (l, L) => { byText(l, 'Resize Reflections').y += L / 2; } });
  await fails('the containing frame grew more than the label', { edit: l => { l.planes[1].height += 6; } });
  await fails('a scroll region grew more than the label', { edit: l => { l.scrollRegions[1].height += 10; } });
  await fails('a label taller than the Prompt label', { edit: l => {
    for (const c of l.controls.filter(c => ['', 'Add reflection', 'Rename Timeline'].includes(c.text) && c.tag !== 'input')) c.y += 12;
    l.planes[1].height += 12; l.planes[2].y += 12; byText(l, 'Resize Reflections').y += 6;
    for (const r of l.scrollRegions) { r.scrollHeight += 12; } l.scrollRegions[1].height += 12;
  } });
  await fails('the reflow without the labelled body', { edit: l => { l.controls.find(c => c.tag === 'textarea').id = ''; } });
  await fails('toast clearance at 1440', { width: 1440, cellId: 'kitchen-remove-feedback-dark-1440', state: 'remove-feedback', edit: l => { l.scrollRegions[0].scrollHeight += 64; } });
  await fails('toast clearance on a 375 screen without the toast', { width: 375, cellId: 'busy-week-project-dark-375', edit: l => { l.scrollRegions[0].scrollHeight += 64; } });
  await fails('more than the toast clearance', { width: 375, cellId: 'kitchen-remove-feedback-dark-375', state: 'remove-feedback', edit: l => { l.scrollRegions[0].scrollHeight += 74; } });
});

test('profile 78 keeps only the breadcrumb census exception', async t => {
  await statesFails(t, { controls: [{ scope: 'product', class: 'task-row__title', text: 'Task', width: 80, height: 20 }] }, 'task row title exception');
  const s = await statesSheet(t, { controls: [{ scope: 'product', class: 'project-nav__breadcrumb', text: 'Home', width: 80, height: 16 }] });
  assert.equal(s.result.status, 0, s.report);
  await statesFails(t, { evidence: e => editState(e, 'todos-failing', x => { x.controls = [{ scope: 'product', class: 'button button--sm', text: 'Try again', width: 80, height: 20 }]; }, 'dark|1440') }, 'small runtime control');
  await statesFails(t, { axe: [{ id: 'nested-interactive', nodes: [{ target: ['.new'] }] }] }, 'new matrix axe node');
  await statesFails(t, { evidence: e => editState(e, 'todos-failing', x => { x.axe = { violations: [{ id: 'aria-allowed-role', nodes: [{ target: ['.pin'] }] }], incomplete: [] }; }, 'dark|1440') }, 'new runtime axe node');
});

test('profile 78 gates the Lab panel-relative, with only the named panels changing', async t => {
  for (const [panel, expected] of [['state-messages', 0], ['states', 0], ['task-row', 0], ['navigation', 0], ['section-states', 0], ['controls', 1], ['buttons', 1]]) {
    const s = await statesSheet(t, { route: '/prototype/design', cellId: 'prototype-design-dark-1440', layouts: f => {} });
    const base = JSON.parse(await readFile(join(s.dirs[0], 'layout.json'), 'utf8'));
    const control = { tag: 'button', text: 'Primary · Rest', panel, scope: 'prototype', class: 'button', x: 20, y: 100, width: 80, height: 32 };
    await writeFile(join(s.dirs[0], 'layout.json'), JSON.stringify({ ...base, controls: [control] }));
    await writeFile(join(s.dirs[1], 'layout.json'), JSON.stringify({ ...base, controls: [{ ...control, width: 82 }] }));
    assert.equal(s.run().status, expected, panel);
  }
  // An unchanged panel that moves with the panels above it is compared in its own frame.
  const moved = await statesSheet(t, { route: '/prototype/design', cellId: 'prototype-design-dark-1440', layouts: f => {}, evidence: e => editState(e, 'lab', x => { x.panels = x.panels.map(p => p.id === 'buttons' ? { ...p, y: p.y + 40 } : p); }) });
  const base = JSON.parse(await readFile(join(moved.dirs[0], 'layout.json'), 'utf8'));
  const control = { tag: 'button', text: 'Primary · Rest', panel: 'buttons', scope: 'prototype', class: 'button', x: 20, y: 2500, width: 80, height: 32 };
  await writeFile(join(moved.dirs[0], 'layout.json'), JSON.stringify({ ...base, controls: [control] }));
  await writeFile(join(moved.dirs[1], 'layout.json'), JSON.stringify({ ...base, controls: [{ ...control, y: 2540 }] }));
  const translated = moved.run();
  assert.equal(translated.status, 0, 'panel translation ' + await readFile(join(moved.dirs[2], 'report.json'), 'utf8').then(r => JSON.stringify(JSON.parse(r).geometryFailures)).catch(() => translated.stderr));
  await statesFails(t, { route: '/prototype/design', cellId: 'prototype-design-dark-1440', evidence: e => editState(e, 'lab', x => { delete x.panels; }, 'dark|1440') }, 'missing after Lab panels');
  await statesFails(t, { before: e => editState(e, 'lab', x => { x.panels = []; }, 'light|375') }, 'missing before Lab panels');
  await statesFails(t, { evidence: e => editState(e, 'lab', x => { x.panels = x.panels.map(p => p.id === 'controls' ? { ...p, height: p.height + 4 } : p); }, 'dark|1440') }, 'resized unchanged panel');
});

test('profile 78 attributes a Lab plane to the panel that holds it, not the box it starts in', async t => {
  // A specimen that overflows its panel (or whose box is scroll-adjusted) still belongs to it.
  for (const [panel, expected] of [['navigation', 0], ['controls', 1]]) {
    const s = await statesSheet(t, { route: '/prototype/design', cellId: 'prototype-design-dark-1440', layouts: f => {} });
    const base = { ...JSON.parse(await readFile(join(s.dirs[0], 'layout.json'), 'utf8')), controls: [{ tag: 'button', text: 'Primary · Rest', panel: 'controls', scope: 'prototype', class: 'button', x: 40, y: 150, width: 80, height: 32 }] };
    const inside = { selector: 'app-sidebar', index: 1, x: 40, y: 1750, width: 240, height: 300, panel: 'navigation' };
    await writeFile(join(s.dirs[0], 'layout.json'), JSON.stringify({ ...base, planes: [...base.planes, inside] }));
    await writeFile(join(s.dirs[1], 'layout.json'), JSON.stringify({ ...base, planes: [...base.planes, inside, { ...inside, index: 2, y: 5000, panel }] }));
    const result = s.run();
    assert.equal(result.status, expected, panel + ' ' + await readFile(join(s.dirs[2], 'report.json'), 'utf8').then(r => JSON.stringify(JSON.parse(r).geometryFailures)).catch(() => result.stderr));
  }
});

test('profile 78 gates core task costs and T12', async t => {
  await statesFails(t, { evidence: e => { e.tasks.find(x => x.id === 'T04').clicks = 3; } }, 'T04 regressed');
  await statesFails(t, { evidence: e => { e.tasks = e.tasks.filter(x => x.id !== 'T11'); } }, 'T11 missing');
  await statesFails(t, { evidence: e => { Object.assign(e.tasks.find(x => x.id === 'T12'), { status: 'blocked', deadEnds: 1 }); } }, 'T12 still a dead end');
  await statesFails(t, { evidence: e => { e.tasks.find(x => x.id === 'T12').clicks = 2; } }, 'T12 costs two clicks');
  await statesFails(t, { before: e => { Object.assign(e.tasks.find(x => x.id === 'T12'), { status: 'completed', deadEnds: 0, clicks: 1 }); } }, 'T12 before not a dead end');
  await statesFails(t, { evidence: e => { e.tasks = null; } }, 'no tasks');
});

test('profile 78 requires every visual acceptance pair', async t => {
  await statesFails(t, { before: e => editState(e, 'pin-todos-below', x => { delete x.screenshot; }, 'light|375') }, 'missing before pin pair');
  await statesFails(t, { evidence: e => editState(e, 'header-progress-legacy', x => { x.error = 'Timeout'; }, 'light|1440') }, 'errored after pair');
});

test('profile 78 pin gate accepts valid pins and rejects each way a pin can be wrong', async t => {
  const g = stateGeometry(1440), dark = 'dark|1440';
  const pinned = (context, fn, view = dark) => ({ evidence: e => editState(e, context, fn, view) });
  for (const [label, change] of [
    ['missing pin', pinned('pin-todos-below', x => { x.pins = []; })],
    ['two pins on the edge', pinned('pin-todos-below', x => { x.pins = [x.pins[0], { ...x.pins[0] }]; })],
    ['wrong edge', pinned('pin-todos-below', x => { x.pins[0].edge = 'top'; })],
    ['wrong indicator', pinned('pin-section-collapse', x => { x.pins[0].indicator = '↓'; })],
    ['pin for a visible sentence anchor', pinned('pin-shortcut-collapse', x => { x.regions[0].anchors[0].box.y = 400; })],
    ['one of two anchors visible', pinned('pin-shortcut-collapse', x => { x.regions[0].anchors.push({ ...x.regions[0].anchors[0], box: { ...x.regions[0].anchors[0].box, y: 400 } }); })],
    ['pin outside the scroll port', pinned('pin-section-collapse', x => { x.pins[0].box.y = g.port.y - 10; })],
    ['pin outside the content track', pinned('pin-section-collapse', x => { x.pins[0].box.x = g.track.x - 20; })],
    ['pin in the middle of the port', pinned('pin-section-collapse', x => { x.pins[0].box.y = 450; })],
    ['pin under the stuck quick-add', pinned('pin-tasklist-above', x => { x.pins[0].box.y = g.port.y + 20; })],
    ['pin under the open toast', pinned('pin-todos-below', x => { x.pins[0].box.y = x.toast.y - 20; })],
    ['toast not open', pinned('pin-todos-below', x => { x.toast = null; })],
    ['quick-add not stuck', pinned('pin-tasklist-above', x => { x.sticky[0].box.y = 300; })],
    ['missing anchor geometry', pinned('pin-tall-tasklist-banner', x => { x.regions[0].anchors = []; })],
    ['anchor without a box', pinned('pin-tall-tasklist-banner', x => { delete x.regions[0].anchors[0].box; })],
    ['missing sticky geometry', pinned('pin-section-collapse', x => { delete x.sticky; })],
    ['missing toast geometry', pinned('pin-section-collapse', x => { delete x.toast; })],
    ['missing scroll port', pinned('pin-section-collapse', x => { delete x.scrollPort.client; })],
    ['missing track', pinned('pin-section-collapse', x => { delete x.track; })],
    ['small pin on touch', pinned('pin-section-collapse', x => { x.pins[0].show.height = 40; }, 'light|375')],
    ['small close button', pinned('pin-section-collapse', x => { x.pins[0].dismiss.width = 20; })],
    ['press not recorded', pinned('pin-todos-below', x => { delete x.afterPinPress; })],
    ['pin left after the press', pinned('pin-todos-below', x => { x.afterPinPress.pins = [x.pins[0]]; })],
    ['sentence still hidden after the press', pinned('pin-todos-below', x => { x.afterPinPress.regions[0].anchors[0].box.y = 2000; })],
    ['focus outside the owner after the press', pinned('pin-todos-below', x => { x.afterPinPress.focus.inRegion = false; })],
    ['focus not on the described control after the press', pinned('pin-todos-below', x => { x.afterPinPress.focus = { inRegion: true, describes: false, isAnchor: false }; })],
    ['pin in a context with no pinned row', pinned('write-task-complete', x => { x.pins = [{ edge: 'top', indicator: '↑', box: { x: 600, y: 60, width: 400, height: 52 }, show: { x: 600, y: 60, width: 300, height: 44 }, dismiss: { x: 950, y: 60, width: 44, height: 44 } }]; })],
  ]) await statesFails(t, change, label);
  const focusSentence = await statesSheet(t, pinned('pin-tall-tasklist-banner', x => { x.afterPinPress.focus = { inRegion: true, describes: false, isAnchor: true }; }));
  assert.equal(focusSentence.result.status, 0, 'focusing the sentence when no control describes it: ' + focusSentence.report);
});

test('profile 78 re-anchors the sidebar projects list its own region wrapper moved, and nothing else', async t => {
  const before = { id: 'list', nodes: [{ target: ['.projects'], stableAnchor: '|data-beasties-container=|data-theme=dark|HTML|BODY:1|APP-ROOT:0|APP-SHELL:0|DIV:0|DIV:1|DIV:1|APP-SIDEBAR:0|NAV:0|DIV:1|UL:2|UL||' }] };
  for (const [anchor, expected] of [['|data-projects-region=|DIV|UL:1|UL||', 0], ['|data-other-region=|DIV|UL:1|UL||', 1]]) {
    const s = await statesSheet(t, { axe: [{ id: 'list', nodes: [{ target: ['.projects'], stableAnchor: anchor }] }], layouts: () => {} });
    await writeFile(join(s.dirs[0], 'axe.json'), JSON.stringify({ violations: [before], incomplete: [] }));
    assert.equal(s.run().status, expected, anchor);
  }
});

test('profile 78 compares a state\'s runtime axe nodes with every before state at the same view', async t => {
  const node = { target: ['li[data-work-project-id="project-kitchen"]'], stableAnchor: '|data-work-project-id=project-kitchen|LI|LI||' };
  const after = e => editState(e, 'header-progress-pending', x => { x.axe = { violations: [{ id: 'listitem', nodes: [node] }], incomplete: [] }; }, 'dark|1440');
  const elsewhere = view => e => editState(e, 'todos-failing', x => { x.axe = { violations: [{ id: 'listitem', nodes: [node] }], incomplete: [] }; }, view);
  assert.equal((await statesSheet(t, { evidence: after, before: elsewhere('dark|1440') })).result.status, 0, 'known at the same view');
  await statesFails(t, { evidence: after, before: elsewhere('dark|375') }, 'known only at another width');
});

test('profile 78 knows a state\'s own before nodes when a generated id moves its route', async t => {
  // A project the rig creates gets a new id each run, so its route and its own row differ by that id.
  const node = id => ({ target: [`li[data-project-id="${id}"]`], stableAnchor: `|data-project-id=${id}|LI|LI||` });
  const state = (route, id) => e => editState(e, 'header-progress-empty-project', x => { x.route = route; x.axe = { violations: [{ id: 'listitem', nodes: [node('project-launch'), node(id)] }], incomplete: [] }; }, 'dark|1440');
  const before = state('/projects/project-d48ac000', 'project-d48ac000');
  const known = await statesSheet(t, { before, evidence: state('/projects/project-7e4757d5', 'project-7e4757d5') });
  assert.equal(known.result.status, 0, 'the same nodes under a regenerated id: ' + known.report);
  await statesFails(t, { before, evidence: state('/projects/project-7e4757d5', 'project-0000beef') }, 'a node for an id the route does not show');
});

test('the profile 78 fixture table is the rig\'s ROWS, so a changed row fails here first', async () => {
  const source = await readFile(new URL('../../../../apps/e2e/ux/states-verification.ts', import.meta.url), 'utf8');
  const constants = ['const section =', 'const TASKS_R =', 'const SHORTCUT_R ='].map(start => source.split('\n').find(line => line.startsWith(start)));
  assert.ok(constants.every(Boolean), 'the rig\'s region constants moved');
  const body = source.match(/export const ROWS: Row\[\] = \[\n([\s\S]*?)\n\];/)?.[1];
  assert.ok(body, 'the rig\'s ROWS table moved');
  const rows = new Function('row', `${constants.join('\n').replace(/\((\w+): string\)/g, '($1)')}\nreturn [${body}];`)(stateRow);
  assert.deepEqual(rows, stateRows());
});

test('profile 78 censuses Details summaries, refuses stray pins and canvas-level failures beside section rows', async t => {
  await statesFails(t, { evidence: e => editState(e, 'todos-failing', x => { x.regions[0].buttons.push({ name: 'Details', tag: 'summary', recovery: null, visible: true, box: { x: 0, y: 0, width: 60, height: 12 } }); }, 'dark|1440') }, 'small Details summary');
  await statesFails(t, { evidence: e => editState(e, 'todos-failing', x => { x.regions[0].buttons.push({ name: 'Details', tag: 'summary', recovery: null, visible: true, box: { x: 0, y: 0, width: 60, height: 30 } }); }, 'light|375') }, 'small touch Details summary');
  await statesFails(t, { evidence: e => editState(e, 'pin-todos-below', x => { x.pins.push({ ...x.pins[0], edge: 'top', indicator: '↑' }); }, 'dark|1440') }, 'stray top pin');
  await statesFails(t, { evidence: e => editState(e, 'pin-todos-below', x => { x.afterPinPress.pins = [{ ...x.pins[0], edge: 'top', indicator: '↑' }]; }, 'dark|1440') }, 'press swaps the pin to the other edge');
  await statesFails(t, { evidence: e => editState(e, 'kitchen-bodies-failing', x => { x.canvasFailures = [{ text: 'Couldn’t load tasks.', box: { x: 300, y: 80, width: 400, height: 20 } }]; }, 'dark|1440') }, 'duplicate canvas-level failure');
  await statesFails(t, { evidence: e => editState(e, 'markdown-save-failing', x => { delete x.canvasFailures; }, 'dark|1440') }, 'canvas failures not recorded');
  const sectionsRead = await statesSheet(t, { evidence: e => editState(e, 'kitchen-sections-failing', x => { x.canvasFailures = [{ text: 'Couldn’t load this canvas.', box: { x: 300, y: 80, width: 400, height: 20 } }]; }) });
  assert.equal(sectionsRead.result.status, 0, 'a canvas row owns its canvas-level failure: ' + sectionsRead.report);
});

test('profile 78 reads a state\'s known axe nodes only from before states on the same route and view, and T12 costs exactly one click', async t => {
  const node = { target: ['li[data-work-project-id="project-kitchen"]'], stableAnchor: '|data-work-project-id=project-kitchen|LI|LI||' };
  const after = e => editState(e, 'header-progress-pending', x => { x.route = '/projects/project-kitchen'; x.axe = { violations: [{ id: 'listitem', nodes: [node] }], incomplete: [] }; }, 'dark|1440');
  const elsewhere = route => e => editState(e, 'todos-failing', x => { x.route = route; x.axe = { violations: [{ id: 'listitem', nodes: [node] }], incomplete: [] }; }, 'dark|1440');
  assert.equal((await statesSheet(t, { evidence: after, before: elsewhere('/projects/project-kitchen') })).result.status, 0, 'known on the same route');
  await statesFails(t, { evidence: after, before: elsewhere('/projects/project-renovation/pages/todos') }, 'known only on another route');
  await statesFails(t, { evidence: e => { e.tasks.find(x => x.id === 'T12').clicks = 0; } }, 'T12 costs no clicks');
});

// Profile 79: slice 79's empty, archived and editing gate. The fixture table is the rig's ROWS
// (pinned below); every fixture entry passes its rows' rules, so each test breaks exactly one.
const eaSection = (project, id) => `[data-section-id="section-${project}-${id}"]`;
const EA_KITCHEN_TASKS = eaSection('project-kitchen', 'tasks'), EA_KITCHEN_BRIEF = eaSection('project-kitchen', 'brief');
const EA_DENSE_TASKS = eaSection('project-work-manager', 'tasks');
const EA_SHORTCUT_R = '[data-shortcut-id="shortcut-renovation-kitchen-tasks"]';
const EA_DIGEST_R = '[data-dashboard-tile][data-widget-type="daily_digest"]';
const EA_CONFIRM_R = '[data-project-archive-confirm]';
const EA_ARCHIVE_ROW = '[data-archived-item][data-archived-id="project-legacy"]';
const EA_SETTINGS_ROW = '[data-archived-project][data-project-id="project-legacy"]';
const eaRow = (context, region, kind, more = {}) => ({ context, region, kind, hidden: null, snapshot: null, links: null, ...more });
const eaRows = () => [
  eaRow('first-run-demo', 'app-dashboard-page', 'first-run'),
  eaRow('first-run-alex', 'app-dashboard-page', 'first-run'),
  eaRow('first-run-sam', 'app-dashboard-page', 'first-run'),
  eaRow('first-run-create', 'app-sidebar', 'create-focused'),
  eaRow('archived-only-home', 'app-sidebar', 'archived-only-sidebar'),
  eaRow('archived-only-home', 'app-dashboard-page', 'not-first-run'),
  eaRow('archived-only-canvas', 'main', 'read-only'),
  eaRow('archived-only-todos', 'app-todos-page', 'read-only', { hidden: 'todos' }),
  eaRow('archived-only-reflections', 'app-reflections-page', 'read-only', { hidden: 'reflections' }),
  eaRow('legacy-attic', 'main', 'read-only'),
  eaRow('legacy-shelving', 'main', 'read-only'),
  eaRow('renovation-archived-home', 'main', 'read-only'),
  eaRow('renovation-archived-todos', 'app-todos-page', 'read-only', { hidden: 'todos' }),
  eaRow('renovation-archived-reflections', 'app-reflections-page', 'read-only', { hidden: 'reflections' }),
  eaRow('renovation-archived-archive', 'main', 'read-only'),
  eaRow('renovation-archived-kitchen', 'main', 'read-only'),
  eaRow('legacy-attic-restore', 'main', 'restored', { snapshot: 'restored' }),
  eaRow('legacy-attic-restore', 'main', 'undo-refused'),
  eaRow('legacy-shelving-restore', 'main', 'restored'),
  eaRow('renovation-restore-undo', 'main', 'restored', { snapshot: 'restored' }),
  eaRow('renovation-restore-undo', 'main', 'read-only'),
  eaRow('banner-restore-failing', 'main', 'restore-failure'),
  eaRow('kitchen-archive-blocked', EA_CONFIRM_R, 'blocked-confirm', { links: ['Cabinets'] }),
  eaRow('renovation-archive-blocked', EA_CONFIRM_R, 'blocked-confirm', { links: ['Kitchen', 'Garden'] }),
  eaRow('cabinets-archive-commit', EA_CONFIRM_R, 'commit-confirm'),
  eaRow('cabinets-late-refusal', 'app-project-header', 'late-refusal'),
  eaRow('archive-restore-choice', EA_ARCHIVE_ROW, 'restore-choice'),
  eaRow('settings-restore-choice', EA_SETTINGS_ROW, 'restore-choice'),
  eaRow('digest-overdue-chaos', EA_DIGEST_R, 'digest'),
  eaRow('digest-busy-week', EA_DIGEST_R, 'digest'),
  eaRow('digest-sam', EA_DIGEST_R, 'digest'),
  eaRow('digest-owner-section', 'main', 'owner-section'),
  eaRow('markdown-draft', EA_KITCHEN_BRIEF, 'draft'),
  eaRow('markdown-cancel-edit', EA_KITCHEN_BRIEF, 'draft'),
  eaRow('markdown-navigate-back', EA_KITCHEN_BRIEF, 'draft'),
  eaRow('markdown-discard', EA_KITCHEN_BRIEF, 'discarded'),
  eaRow('markdown-preview', EA_KITCHEN_BRIEF, 'preview'),
  eaRow('count-kitchen', EA_KITCHEN_TASKS, 'count'),
  eaRow('count-dense', EA_DENSE_TASKS, 'count'),
  eaRow('count-shortcut', EA_SHORTCUT_R, 'count'),
  eaRow('drag-start', EA_KITCHEN_TASKS, 'drag'),
  eaRow('todos-pending', 'app-todos-page', 'todos-pending'),
];
const EA_WRITE_CONTROLS = [
  '[data-canvas-add]', '[data-empty-canvas-add]', 'app-insertion-point', '[data-insertion-point-button]',
  'app-section-resize-handle', '[data-section-drag-handle]', '[data-section-remove]', '[data-section-config]',
  '[data-section-title-edit]', '[data-shortcut-drag-handle]', '[data-shortcut-remove]',
  '[data-unknown-section-drag-handle]', '[data-unknown-section-remove]', '[data-quick-create]',
  '[data-task-complete]', '[data-task-delete]', '[data-markdown-edit]', '[data-reflection-create]',
  '[data-reflection-edit]', '.progress-section__controls', '[data-todo-toggle]', '[data-todo-complete]',
  '[data-todo-delete]', 'app-task-row.cdk-drag', 'button[aria-label$=", open details"]',
];
const EA_ALL_VIEWS = [['dark', 1440], ['dark', 375], ['light', 1440], ['light', 375]];
const eaViews = context => ({ 'archived-only-todos': [['light', 1440]], 'archived-only-reflections': [['light', 1440]], 'todos-pending': [['light', 1440]], 'drag-start': [['dark', 1440], ['light', 1440]] })[context] ?? EA_ALL_VIEWS;
/** The slice-78 after counts (Acceptance item 5), clicks / keystrokes. */
const EA_LIMITS = { T01: [2, 16], T02: [3, 19], T03: [10, 38], T04: [1, 0], T05: [2, 0], T06: [2, 16], T07: [3, 0], T08: [3, 0], T09: [1, 0], T11: [1, 0], T12: [1, 0] };
const EA_HIDDEN = { 'archived-only-todos': 0, 'archived-only-reflections': 0, 'renovation-archived-todos': 6, 'renovation-archived-reflections': 3 };
const EA_ORDINARY = { todos: 'There is no work under this project yet — no tasks, and no workstreams.', reflections: 'No reflections yet.' };
const EA_DIGEST = { 'digest-overdue-chaos': 4, 'digest-busy-week': 1, 'digest-sam': 1 };
const EA_DRAFT = '# Audit draft\n\nTyped, then left unsaved.', EA_SAVED = '# Brief\n\nThe saved text.';
const eaHiddenSentence = (hidden, n) => n ? `Restore to view ${n} hidden ${hidden === 'todos' ? 'todo' : 'reflection'}${n === 1 ? '' : 's'}.` : EA_ORDINARY[hidden];
const eaControl = (name, more = {}) => ({ name, tag: 'button', hooks: [], visible: true, box: { x: 500, y: 300, width: 96, height: 44 }, href: null, disabled: false, ariaDisabled: false, primary: false, background: 'rgba(0, 0, 0, 0)', ...more });
const eaSelect = value => ({ name: 'Restore as', hooks: ['data-archived-status'], visible: true, value, selectedText: { active: 'Active', on_hold: 'On hold' }[value], options: [['planning', 'Planning'], ['active', 'Active'], ['on_hold', 'On hold'], ['completed', 'Completed']].map(([value, text]) => ({ value, text })), disabled: false, box: { x: 600, y: 300, width: 146, height: 40 } });
const eaFrame = (rows, more = {}) => ({ section: 'section-project-kitchen-tasks', shortcut: null, type: 'task-list', header: rows ? `Tasks ${rows} task${rows === 1 ? '' : 's'}` : 'Tasks', rows, ...more });
/** One row's region as the probe records it, passing that row's rule. */
function eaRegion(r, e) {
  const reg = { region: r.region, present: true, box: { x: 480, y: 200, width: 960, height: 600 }, text: '', controls: [], selects: [], writeControls: [], emptyHooks: [], frames: [], sources: [], failures: [], details: [], digestOverdue: [], ariaBusyWithin: false };
  const back = ['markdown-cancel-edit', 'markdown-navigate-back'].includes(r.context);
  ({
    'first-run': () => reg.controls.push(eaControl('New project', { hooks: ['data-first-run-create'] })),
    'archived-only-sidebar': () => { reg.text = 'Home\nPROJECTS\nNo active projects.\nView archives'; reg.controls.push(eaControl('View archives', { tag: 'a', href: '/settings/archived-projects' })); },
    'read-only': () => { reg.text = { 'renovation-archived-archive': 'Archive\nRestore “Home renovation” above to bring its archived work back.', 'archived-only-canvas': 'This page has no sections.' }[r.context] ?? reg.text; if (r.hidden) { const s = eaHiddenSentence(r.hidden, EA_HIDDEN[r.context]); reg.text = s; reg.emptyHooks.push({ hook: `data-${r.hidden}-empty`, text: s }); } },
    'blocked-confirm': () => { reg.text = 'Archive them first.'; reg.controls.push(eaControl('Close'), ...r.links.map(name => eaControl(`${name} Active`, { tag: 'a', href: '/projects/project-' + name.toLowerCase() }))); },
    'commit-confirm': () => reg.controls.push(eaControl('Archive it', { hooks: ['data-project-archive-confirm-yes'] }), eaControl('Cancel', { hooks: ['data-project-archive-cancel'] })),
    'late-refusal': () => { reg.text = '“Cabinets” still has live workstreams. Archive them first.\nDetails'; reg.details.push({ open: false, summary: 'Details', text: 'Details ' + e.reason }); },
    'restore-choice': () => { reg.selects.push(eaSelect('active')); reg.controls.push(eaControl('Restore')); },
    digest: () => { reg.digestOverdue = Array.from({ length: Math.min(EA_DIGEST[r.context], 5) }, (_, i) => ({ text: `Overdue task ${i + 1}`, href: `/projects/project-launch#section-section-project-launch-tasks`, linkBox: { x: 500, y: 300 + i * 40, width: 200, height: 24 } })); },
    draft: () => { reg.sources.push({ hooks: ['data-markdown-source'], name: 'Markdown source for Brief', value: EA_DRAFT }); if (back) { reg.text = 'Your unsaved draft is back.'; reg.controls.push(eaControl('Discard draft')); } },
    discarded: () => reg.sources.push({ hooks: ['data-markdown-source'], name: 'Markdown source for Brief', value: EA_SAVED }),
    preview: () => { reg.text = 'Unsaved preview\n# Audit draft'; },
    count: () => reg.frames.push(eaFrame(2)),
    'todos-pending': () => reg.controls.push(eaControl('Complete Kitchen', { hooks: ['data-todo-complete'], ariaDisabled: true }), eaControl('Delete task Confirm tile samples', { hooks: ['data-todo-delete'], ariaDisabled: true })),
  })[r.kind]?.();
  return reg;
}
/** Each read-only context's banner sentence, as the plan words it. */
const EA_BANNER_FIXTURE = {
  ...Object.fromEntries(['archived-only-canvas', 'archived-only-todos', 'archived-only-reflections'].map(c => [c, '“Archived only” is archived.'])),
  ...Object.fromEntries(['renovation-archived-home', 'renovation-archived-todos', 'renovation-archived-reflections', 'renovation-archived-archive', 'renovation-restore-undo'].map(c => [c, '“Home renovation” is archived.'])),
  'legacy-attic': '“Legacy attic” is archived.', 'legacy-shelving': '“Legacy shelving” is inside “Legacy attic”, which is archived.',
  'renovation-archived-kitchen': '“Kitchen” is archived, and so is “Home renovation”, which holds it.',
};
const EA_HEADER = { box: { x: 480, y: 48, width: 960, height: 120 }, text: 'Kitchen', controls: [eaControl('More project actions', { hooks: ['data-project-more'] }), eaControl('Edit details…', { hooks: ['data-project-edit-details'], visible: false })] };
/** One page as the probe records it (the main capture or a named snapshot), for the rows it serves. */
function eaPage(rows, e) {
  const banner = rows.some(r => r.kind === 'read-only' || r.kind === 'restore-failure')
    ? { text: rows.some(r => r.kind === 'restore-failure') ? 'Couldn’t restore “Legacy attic”. Try again.\nDetails' : EA_BANNER_FIXTURE[e.context] + ' Restore as Active Restore', box: { x: 480, y: 176, width: 960, height: 56 }, controls: [eaControl('Restore', { hooks: [] })], selects: [eaSelect('active')] }
    : null;
  const kinds = rows.map(r => r.kind);
  const focus = kinds.includes('create-focused') ? { ...eaControl('Project name', { tag: 'input', hooks: ['data-create-project-name'] }), focusVisible: true, inRegion: 0 }
    : kinds.includes('restored') ? { ...eaControl('Kitchen', { tag: 'h1', hooks: ['data-project-name', 'data-recovery-focus'] }), focusVisible: false, inRegion: 0 }
    : kinds.includes('todos-pending') ? { ...eaControl('Complete Kitchen', { hooks: ['data-todo-complete'], ariaDisabled: true }), focusVisible: true, inRegion: 0 } : null;
  const owner = kinds.includes('owner-section');
  return { url: owner ? '/projects/project-launch#section-section-project-launch-tasks' : '/app', regions: rows.map(r => eaRegion(r, e)), banner,
    firstFrame: { x: 480, y: 260, width: 960, height: 300 }, hashTarget: owner ? { id: 'section-section-project-launch-tasks', box: { x: 480, y: 200, width: 960, height: 300 }, visible: true } : null,
    header: structuredClone(EA_HEADER), toast: null, dialogs: [], focus };
}
function eaEntry(context, theme, width, rows) {
  const mine = rows.filter(r => r.context === context);
  const e = { context, theme, width, route: '/projects/project-kitchen', screenshot: `empty-archived-${context}-${theme}-${width}.png`, reason: null, consoleErrors: [], controls: [], axe: { violations: [], incomplete: [] }, aria: '- main' };
  if (context === 'lab') return { ...e, route: '/prototype/design', panels: stateLabPanels().map(p => p.id === 'states' ? { ...p, id: 'section-frame' } : p) };
  if (['banner-restore-failing', 'cabinets-late-refusal'].includes(context)) e.reason = `Audit: ${context}`;
  Object.assign(e, eaPage(mine.filter(r => !r.snapshot), e));
  for (const r of mine.filter(r => r.snapshot)) e[r.snapshot] = eaPage(mine.filter(x => x.snapshot === r.snapshot), e);
  if (context in EA_HIDDEN) e.hiddenItemCount = EA_HIDDEN[context];
  if (context === 'first-run-create') e.pressed = 'main';
  if (['legacy-attic-restore', 'legacy-shelving-restore', 'renovation-restore-undo', 'banner-restore-failing'].includes(context)) e.bannerPresent = true;
  if (context === 'legacy-attic-restore') e.undoRefused = true;
  // The header's Undo refused by the existing transition refusal, in the toast, naming the live child.
  // Slice 79 Q9: the toast says it short, and its View details opens the reason naming the child.
  if (context === 'legacy-attic-restore') {
    e.toast = { text: 'Couldn’t undo.\n\nView details\nDismiss', controls: [eaControl('View details', { hooks: ['data-toast-details-open'] }), eaControl('Dismiss', { hooks: ['data-toast-dismiss'] })] };
    e.refusalDetails = { heading: 'Couldn’t undo.', text: 'Couldn’t undo. “Reactivated “Legacy attic”” can’t be undone: something it changed has changed since. Legacy shelving [project-legacy-child]: Restore or move the new dependent, then try Undo again. Close',
      focus: ['data-toast-details-close'], closedFocus: ['data-toast-details-open'], toastOpenAfterClose: true, axe: { violations: [] } };
    e.refusalDetailsScreenshot = `empty-archived-${context}-${theme}-${width}-refusal-details.png`;
  }
  // An ancestor's restore is a cross-owner write: the existing toast offers Undo and Open owner.
  if (context === 'legacy-shelving-restore') e.toast = { text: 'Restored Legacy attic as Active.', controls: [eaControl('Undo', { hooks: ['data-toast-undo'] }), eaControl('Open Legacy attic', { tag: 'a', hooks: ['data-toast-open'], href: '/projects/project-legacy' }), eaControl('Dismiss', { hooks: ['data-toast-dismiss'] })] };
  if (context === 'renovation-restore-undo') e.bannerBack = true;
  if (context === 'digest-owner-section') { e.overdueLinkPresent = true; e.followed = { text: 'Overdue task 1', href: '/projects/project-launch#section-section-project-launch-tasks' }; }
  if (context.startsWith('markdown-')) { e.typedDraft = EA_DRAFT; e.savedSource = EA_SAVED; }
  if (context === 'markdown-discard') e.discardPresent = true;
  if (context === 'drag-start') e.drag = { firstRowTopBefore: 661, firstRowTopDuring: 661.5, dragging: true };
  if (context.endsWith('-restore-choice')) e.chosen = { ...eaPage(mine, e), regions: mine.map(r => ({ ...eaRegion(r, e), selects: [eaSelect('on_hold')] })) };
  if (e.reason) {
    const scope = context === 'banner-restore-failing' ? 'app-archived-banner' : 'app-project-header';
    e.detailsOpen = { ...eaPage(mine, e), regions: [{ ...eaRegion({ region: scope, kind: null }, e), details: [{ open: true, summary: 'Details', text: 'Details ' + e.reason }] }] };
  }
  return e;
}
const eaTasks = () => Object.entries(EA_LIMITS).map(([id, [clicks, keystrokes]]) => ({ id, status: 'completed', clicks, keystrokes, deadEnds: 0 }));
const eaEvidence = phase => {
  const rows = eaRows();
  const contexts = [...new Set(rows.map(r => r.context)), 'lab'];
  return { commit: phase ? 'after' : 'before', complete: true, writeControls: [...EA_WRITE_CONTROLS], rows, entries: contexts.flatMap(context => eaViews(context).map(([theme, width]) => eaEntry(context, theme, width, rows))), tasks: eaTasks() };
};
async function eaSheet(t, change = {}) {
  const f = await fixture(t);
  f.layout.immutable = [];
  if (change.route) f.cell.route = change.route;
  if (change.cellId) f.cell.id = change.cellId;
  const evidence = [eaEvidence(0), eaEvidence(1)];
  for (const phase of [0, 1]) {
    await f.json(phase, 'index.json', { commit: phase ? 'after' : 'before', cells: [f.cell] });
    await f.json(phase, 'layout.json', { ...f.layout, controls: change.controlsByPhase?.[phase] ?? change.controls ?? [] });
    change[phase ? 'evidence' : 'before']?.(evidence[phase]);
    await f.json(phase, 'empty-archived-verification.json', evidence[phase]);
    for (const entry of evidence[phase].entries) for (const field of ['screenshot', 'refusalDetailsScreenshot']) if (entry[field]) await writeFile(join(f.dirs[phase], entry[field]), 'empty-archived image');
  }
  if (change.missing !== undefined) await rm(join(f.dirs[change.missing], 'empty-archived-verification.json'));
  if (change.planes) await f.json(0, 'layout.json', { ...f.layout, planes: [...f.layout.planes, ...change.planes], controls: change.controlsByPhase?.[0] ?? change.controls ?? [] });
  await f.json(1, 'layout.json', { ...f.layout, planes: [{ ...f.layout.planes[0], y: change.move ?? 0 }, ...(change.planes ?? [])], controls: change.controlsByPhase?.[1] ?? change.controls ?? [] });
  if (change.axe) await f.json(1, 'axe.json', { violations: change.axe, incomplete: [] });
  if (change.corrupt) await f.json(1, 'layout.json', { ...f.layout, planes: [{ ...f.layout.planes[0], y: null }] });
  change.layouts?.(f);
  const run = () => spawnSync(process.execPath, [builder, ...f.dirs, '--profile', '79'], { encoding: 'utf8', env: { ...process.env, ...change.env } });
  const result = change.layouts ? null : run();
  return { f, run, result, dirs: f.dirs, report: result ? await readFile(join(f.dirs[2], 'report.json'), 'utf8').catch(() => result.stderr) : null };
}
/** A refusal counts only when the gate ran to its report and listed a failure matching `reason`. */
const eaFails = async (t, change, label, reason) => {
  const s = await eaSheet(t, change);
  assert.equal(s.result.status, 1, `${label} passed the gate`);
  const report = JSON.parse(await readFile(join(s.dirs[2], 'report.json'), 'utf8').catch(() => 'null'));
  assert.ok(report?.geometryFailures?.length, `${label}: the gate did not run to a report: ${s.result.stderr.slice(0, 400)}`);
  if (reason) assert.ok(report.geometryFailures.some(f => reason.test(JSON.stringify(f))), `${label}: no failure matched ${reason}: ${JSON.stringify(report.geometryFailures).slice(0, 600)}`);
  return s;
};
/** Applies `fn` to one context's entries: every view, or only `view` (`'dark|1440'`). */
const editEa = (evidence, context, fn, view = null) => { for (const e of evidence.entries) if (e.context === context && (!view || view === `${e.theme}|${e.width}`)) fn(e); return evidence; };
const eaRegionOf = (e, region, page = e) => page.regions.find(r => r.region === region);

test('profile 79 accepts complete evidence and emits its Gate 2 sheet', async t => {
  const s = await eaSheet(t);
  assert.equal(s.result.status, 0, s.report);
  const html = await readFile(join(s.dirs[2], 'index.html'), 'utf8');
  assert.match(html, /<title>Slice 79 · Empty, archived and editing · Gate 2<\/title>/);
  // The refused Undo's open View details is on the sheet beside its toast, at both widths and themes (Q9).
  for (const view of ['dark-1440', 'light-1440', 'dark-375', 'light-375']) assert.match(html, new RegExp(`after-empty-archived-legacy-attic-restore-${view}-refusal-details\\.png`));
  assert.match(html, /after · View details open/);
  assert.match(html, /Core task costs/);
  assert.match(html, /T12/);
  const report = JSON.parse(s.report);
  assert.equal(report.profile, '79');
  assert.equal(report.emptyArchivedPairs.filter(p => p.status !== 'paired').length, 0);
  assert.ok(report.emptyArchivedChecks.length > 140, 'every context view is checked');
  assert.equal(await readFile(join(s.dirs[2], 'after-empty-archived-legacy-attic-light-1440.png'), 'utf8'), 'empty-archived image');
  assert.ok(JSON.parse(await readFile(join(s.dirs[2], 'empty-archived-verification.json'), 'utf8')).after.entries.length);
});

test('profile 79 fails on missing or incomplete evidence', async t => {
  await eaFails(t, { missing: 1 }, 'missing after evidence', /missing or incomplete/);
  await eaFails(t, { missing: 0 }, 'missing before evidence', /missing or incomplete/);
  await eaFails(t, { evidence: e => { e.complete = false; } }, 'incomplete after evidence', /missing or incomplete/);
});

test('profile 79 holds the context table to the plan: a dropped, changed or extra row fails, as does an uncaptured view', async t => {
  await eaFails(t, { evidence: e => { e.rows = e.rows.filter(r => r.context !== 'legacy-shelving'); } }, 'dropped row', /context table row missing/);
  await eaFails(t, { evidence: e => { e.rows = e.rows.filter(r => !(r.context === 'archived-only-home' && r.kind === 'not-first-run')); } }, 'one of two rows dropped', /context table row missing/);
  await eaFails(t, { evidence: e => { e.rows.find(r => r.context === 'renovation-archived-todos').hidden = null; } }, 'hidden dropped', /context table row missing/);
  await eaFails(t, { evidence: e => { e.rows.find(r => r.context === 'kitchen-archive-blocked').links = []; } }, 'links dropped', /context table row missing/);
  await eaFails(t, { evidence: e => { e.rows.push(eaRow('legacy-attic', 'main', 'preview')); } }, 'extra row', /row the plan does not list/);
  await eaFails(t, { evidence: e => { e.rows.find(r => r.context === 'legacy-attic').region = 42; } }, 'invalid region', /invalid context table row/);
  await eaFails(t, { evidence: e => { e.rows.find(r => r.context === 'legacy-shelving').region = 'app-archived-banner'; } }, 'narrowed region', /context table row missing/);
  await eaFails(t, { evidence: e => { e.entries = e.entries.filter(x => !(x.context === 'legacy-attic' && x.theme === 'dark' && x.width === 375)); } }, 'missing view', /context not captured/);
  await eaFails(t, { before: e => { e.entries = e.entries.filter(x => !(x.context === 'drag-start' && x.theme === 'light')); } }, 'missing before view', /context not captured/);
  await eaFails(t, { evidence: e => editEa(e, 'count-dense', x => { x.error = 'Timeout'; }, 'light|375') }, 'errored view', /context not captured/);
});

test('profile 79 pins the write-control list to the rig and to the web source', async t => {
  await eaFails(t, { evidence: e => { e.writeControls = e.writeControls.filter(s => s !== '[data-section-remove]'); } }, 'list shortened in the rig', /write-control list/);
  await eaFails(t, { evidence: e => { e.writeControls[0] = '[data-canvas-add-renamed]'; } }, 'list renamed in the rig', /write-control list/);
  const web = await mkdtemp(join(tmpdir(), 'slice79-web-'));
  t.after(() => rm(web, { recursive: true, force: true }));
  await writeFile(join(web, 'a.html'), '<div data-canvas-add></div>');
  await eaFails(t, { env: { UX_WEB_SRC: web } }, 'hooks missing from the web source', /not found in the web source.*data-empty-canvas-add/);
});

test('profile 79 fails a read-only row that shows any write control, lacks the banner or loses rename and Parent', async t => {
  for (const selector of ['[data-empty-canvas-add]', 'app-task-row.cdk-drag', 'button[aria-label$=", open details"]', '[data-todo-toggle]'])
    await eaFails(t, { evidence: e => editEa(e, 'legacy-attic', x => { eaRegionOf(x, 'main').writeControls = [{ selector, visible: 1 }]; }, 'light|375') }, selector, /write control visible/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-shelving', x => { delete eaRegionOf(x, 'main').writeControls; }, 'dark|1440') }, 'write controls not recorded', /write control evidence missing/);
  await eaFails(t, { evidence: e => editEa(e, 'renovation-archived-kitchen', x => { x.banner = null; }, 'dark|1440') }, 'no banner', /without the banner/);
  await eaFails(t, { evidence: e => editEa(e, 'renovation-restore-undo', x => { x.banner = null; }, 'dark|1440') }, 'no banner back after Undo', /without the banner/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic', x => { x.banner.box.y = 300; }, 'dark|1440') }, 'banner over the first section', /banner over the first section|banner not under the header/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic', x => { x.banner.box.y = 20; }, 'dark|1440') }, 'banner above the header', /banner not under the header/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic', x => { x.header.controls = x.header.controls.filter(c => !c.hooks.includes('data-project-edit-details')); }, 'dark|1440') }, 'rename and Parent gone', /rename and Parent/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic', x => { x.header = null; }, 'dark|1440') }, 'no header', /rename and Parent/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-shelving', x => { x.banner.box.x = 0; }, 'light|1440') }, 'banner out of the workspace', /banner outside the workspace/);
  await eaFails(t, { evidence: e => editEa(e, 'renovation-archived-kitchen', x => { x.banner.text = '“Kitchen” is archived.'; }, 'dark|375') }, 'archived twice named once', /archived-twice/);
  await eaFails(t, { evidence: e => editEa(e, 'renovation-archived-kitchen', x => { x.banner.text = '“Kitchen” is archived, and so is “Garden”, which holds it. Restore as Active Restore'; }, 'light|1440') }, 'archived twice naming the wrong owner', /banner sentence/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-shelving', x => { x.banner.text = '“Legacy shelving” is archived. Restore as Active Restore'; }, 'dark|1440') }, 'live child under an archived owner said as archived', /banner sentence/);
  await eaFails(t, { evidence: e => editEa(e, 'renovation-archived-todos', x => { x.banner.text = '“Kitchen” is archived.'; }) }, 'banner naming another project', /banner sentence/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic', x => { x.banner.selects = [{ ...eaSelect('active'), value: 'planning', selectedText: 'Planning' }]; }, 'light|375') }, 'banner choice not defaulting to Active', /banner restore choice/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-shelving', x => { x.banner.selects[0].options = x.banner.selects[0].options.map(o => ({ ...o, text: o.text.toLowerCase() })); }, 'dark|1440') }, 'banner choice in another casing', /banner restore choice/);
  await eaFails(t, { evidence: e => editEa(e, 'renovation-archived-home', x => { delete x.banner.selects; }, 'dark|1440') }, 'banner choice not recorded', /banner restore choice/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic', x => { x.header.controls.find(c => c.hooks.includes('data-project-edit-details')).ariaDisabled = true; }, 'dark|1440') }, 'Edit details disabled on a read-only project', /rename and Parent/);
  await eaFails(t, { evidence: e => editEa(e, 'renovation-archived-archive', x => { x.regions[0].text = 'The root is archived. Open Settings → Archived projects…'; }, 'dark|1440') }, 'root Archive note not reworded', /Archive note/);
  await eaFails(t, { evidence: e => editEa(e, 'archived-only-canvas', x => { x.regions[0].text = 'Add a section to start.'; }, 'light|375') }, 'archived empty canvas sentence', /no sections/);
  // A page with no section frames (Todos, Reflections) has no first frame to clear.
  const s = await eaSheet(t, { evidence: e => editEa(e, 'renovation-archived-todos', x => { x.firstFrame = null; }) });
  assert.equal(s.result.status, 0, s.report);
});

test('profile 79 gates the hidden-count sentence on read-only Todos and Reflections rows (Q7, as amended)', async t => {
  const hook = (x, hidden) => eaRegionOf(x, hidden === 'todos' ? 'app-todos-page' : 'app-reflections-page').emptyHooks;
  const set = (context, hidden, text, n) => e => editEa(e, context, x => { if (n !== undefined) x.hiddenItemCount = n; hook(x, hidden)[0].text = text; eaRegionOf(x, hidden === 'todos' ? 'app-todos-page' : 'app-reflections-page').text = text; });
  await eaFails(t, { evidence: e => editEa(e, 'renovation-archived-todos', x => { x.hiddenItemCount = null; }, 'dark|1440') }, 'count not recorded', /no recorded hiddenItemCount/);
  await eaFails(t, { evidence: e => editEa(e, 'archived-only-reflections', x => { delete x.hiddenItemCount; }) }, 'count absent is never 0', /no recorded hiddenItemCount/);
  await eaFails(t, { evidence: set('renovation-archived-todos', 'todos', 'Restore to view 5 hidden todos.') }, 'wrong N', /hidden-count sentence/);
  await eaFails(t, { evidence: set('renovation-archived-todos', 'todos', 'Restore to view 15 hidden todos.', 15) }, 'host and page agree on a miscount', /Stage 0/);
  await eaFails(t, { evidence: set('renovation-archived-todos', 'todos', EA_ORDINARY.todos) }, 'ordinary sentence over hidden work', /hidden-count sentence/);
  await eaFails(t, { evidence: set('renovation-archived-reflections', 'reflections', 'Restore to view 1 hidden reflections.', 1) }, 'plural for one', /Stage 0/);
  await eaFails(t, { evidence: set('renovation-archived-reflections', 'reflections', 'Restore to view 1 hidden reflection.', 1) }, 'singular sentence, but not the Stage 0 number', /Stage 0/);
  await eaFails(t, { evidence: set('archived-only-todos', 'todos', 'Restore to view 0 hidden todos.') }, 'restore sentence with nothing hidden', /hidden-count sentence/);
  await eaFails(t, { evidence: e => editEa(e, 'archived-only-reflections', x => { hook(x, 'reflections').length = 0; }) }, 'no empty hook at zero', /hidden-count sentence/);
  await eaFails(t, { evidence: e => editEa(e, 'renovation-archived-todos', x => { eaRegionOf(x, 'app-todos-page').text += '\n' + EA_ORDINARY.todos; }, 'dark|375') }, 'ordinary sentence beside the count', /ordinary sentence/);
});

test('profile 79 gates first run, the creation focus and the archived-only sidebar', async t => {
  await eaFails(t, { evidence: e => editEa(e, 'first-run-sam', x => { eaRegionOf(x, 'app-dashboard-page').controls = []; }, 'dark|375') }, 'no main-column New project', /first-run row without/);
  await eaFails(t, { evidence: e => editEa(e, 'first-run-alex', x => { eaRegionOf(x, 'app-dashboard-page').controls[0].visible = false; }, 'light|1440') }, 'hidden main-column New project', /first-run row without/);
  await eaFails(t, { evidence: e => editEa(e, 'archived-only-home', x => { eaRegionOf(x, 'app-dashboard-page').controls.push(eaControl('New project', { hooks: ['data-first-run-create'] })); }, 'dark|1440') }, 'first run beside an archived project', /first-run block/);
  // The absence rule on not-first-run reads the same hook as the presence rule, so a renamed hook fails there.
  await eaFails(t, { evidence: e => { for (const c of ['first-run-demo', 'first-run-alex', 'first-run-sam']) editEa(e, c, x => { for (const k of eaRegionOf(x, 'app-dashboard-page').controls) k.hooks = ['data-first-run-new']; }); } }, 'renamed first-run hook', /first-run row without/);
  await eaFails(t, { evidence: e => editEa(e, 'first-run-create', x => { x.pressed = 'sidebar'; }, 'light|375') }, 'sidebar pressed', /pressed the sidebar/);
  await eaFails(t, { evidence: e => editEa(e, 'first-run-create', x => { x.focus = null; }, 'dark|1440') }, 'nothing focused', /name field not focused/);
  await eaFails(t, { evidence: e => editEa(e, 'archived-only-home', x => { eaRegionOf(x, 'app-sidebar').text = 'Home\nPROJECTS\nNo projects yet'; }, 'light|375') }, 'No projects yet', /archived-only sidebar/);
  await eaFails(t, { evidence: e => editEa(e, 'archived-only-home', x => { eaRegionOf(x, 'app-sidebar').controls = []; }, 'dark|1440') }, 'no Settings link', /archived-only sidebar/);
  await eaFails(t, { evidence: e => editEa(e, 'archived-only-home', x => { eaRegionOf(x, 'app-sidebar').controls[0].name = 'Archived projects are in Settings.'; }, 'light|1440') }, 'the old link wording', /archived-only sidebar/);
});

test('profile 79 gates the banner restore, the Undo refusal and a failing restore', async t => {
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic-restore', x => { x.restored.banner = x.banner = { text: 'still', box: { x: 480, y: 176, width: 960, height: 56 }, controls: [] }; }, 'dark|1440') }, 'banner still shown', /restored row/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-shelving-restore', x => { x.focus = null; }, 'dark|1440') }, 'focus lost', /restored row/);
  await eaFails(t, { evidence: e => editEa(e, 'renovation-restore-undo', x => { delete x.restored; }, 'dark|1440') }, 'snapshot missing', /row region missing|snapshot/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-shelving-restore', x => { x.bannerPresent = false; }, 'dark|1440') }, 'no banner to restore from', /restored row/);
  // A Restore that did nothing keeps the banner, and focus stays on its own button.
  await eaFails(t, { evidence: e => editEa(e, 'legacy-shelving-restore', x => { x.banner = { text: '“Legacy attic” is archived.', box: { x: 480, y: 176, width: 960, height: 56 }, controls: [eaControl('Restore')] }; x.focus = { ...eaControl('Restore'), focusVisible: true, inRegion: 0 }; }, 'dark|1440') }, 'no-op restore', /restored row/);
  await eaFails(t, { evidence: e => editEa(e, 'renovation-restore-undo', x => { x.restored.focus = { ...eaControl('Home renovation', { tag: 'h2' }), focusVisible: false, inRegion: 0 }; }, 'light|375') }, 'focus on another heading', /restored row/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic-restore', x => { x.banner = { text: 'back', box: { x: 480, y: 176, width: 960, height: 56 }, controls: [] }; }, 'dark|1440') }, 'banner back after a refused Undo', /undo-refused/);
  await eaFails(t, { evidence: e => editEa(e, 'banner-restore-failing', x => { x.bannerPresent = false; }, 'dark|375') }, 'no banner to fail in', /restore failure/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic-restore', x => { x.undoRefused = false; }, 'light|375') }, 'Undo not refused', /undo-refused/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic-restore', x => { x.toast.text = 'Undo may not have completed. Check the page before trying again.'; }, 'dark|1440') }, 'a failure that is not the refusal', /undo-refused/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic-restore', x => { x.refusalDetails.text = 'Couldn’t undo. “Reactivated “Legacy attic”” can’t be undone: something it changed has changed since. Close'; }, 'dark|375') }, 'refusal that does not name the live child', /undo-refused/);
  // Slice 79 Q9 (user decision): a toast says one short message; the reason is in its View details view.
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic-restore', x => { x.toast.text = 'Couldn’t undo. Legacy shelving [project-legacy-child]: Restore or move the new dependent, then try Undo again.'; }, 'light|1440') }, 'the reason inside the toast', /undo-refused/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic-restore', x => { x.toast.controls = x.toast.controls.filter(c => c.name !== 'View details'); }, 'dark|1440') }, 'no View details', /undo-refused/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic-restore', x => { delete x.refusalDetails; }, 'light|375') }, 'details view not recorded', /undo-refused/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic-restore', x => { x.refusalDetails.focus = ['data-toast-dismiss']; }, 'dark|375') }, 'focus not moved into the view', /undo-refused/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic-restore', x => { x.refusalDetails.closedFocus = []; }, 'dark|1440') }, 'focus not returned to View details', /undo-refused/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic-restore', x => { x.refusalDetails.toastOpenAfterClose = false; }, 'light|1440') }, 'Escape closed the toast too', /undo-refused/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic-restore', x => { x.refusalDetails.axe.violations = [{ id: 'color-contrast', impact: 'serious', nodes: [{ target: ['dialog p'] }] }]; }, 'light|375') }, 'an axe violation in the open view', /undo-refused/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic-restore', x => { x.header.text = `Legacy attic\n${x.toast.text}`; x.toast = null; }, 'dark|1440') }, 'the refusal only in the header, with no toast', /undo-refused/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-shelving-restore', x => { x.toast = null; }, 'dark|1440') }, 'ancestor restore without its toast', /cross-owner toast/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-shelving-restore', x => { x.toast.controls = x.toast.controls.filter(c => c.name !== 'Undo'); }, 'light|375') }, 'toast without Undo', /cross-owner toast/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-shelving-restore', x => { x.toast.controls.find(c => c.tag === 'a').href = '/projects/project-legacy-child'; }, 'light|1440') }, 'Open owner to the wrong page', /cross-owner toast/);
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic-restore', x => { x.restored.toast = { text: 'Restored Legacy attic as Active.', controls: [] }; }, 'dark|1440') }, 'own restore with a toast', /own restore with a toast/);
  await eaFails(t, { evidence: e => editEa(e, 'banner-restore-failing', x => { x.banner.text = '“Legacy attic” is archived.'; }, 'dark|1440') }, 'failure not in the banner', /restore failure/);
  await eaFails(t, { evidence: e => editEa(e, 'banner-restore-failing', x => { x.header = { ...x.header, text: 'Couldn’t restore “Legacy attic”. Try again.' }; }, 'dark|1440') }, 'failure in the header', /restore failure/);
  await eaFails(t, { evidence: e => editEa(e, 'banner-restore-failing', x => { x.banner.text += ' ' + x.reason; }, 'dark|1440') }, 'reason outside Details', /reason visible/);
  await eaFails(t, { evidence: e => editEa(e, 'banner-restore-failing', x => { delete x.detailsOpen; }, 'dark|1440') }, 'no Details', /Details does not reveal/);
});

test('profile 79 gates the blocked and commit confirmations and the late refusal', async t => {
  await eaFails(t, { evidence: e => editEa(e, 'kitchen-archive-blocked', x => { x.regions[0].controls.push(eaControl('Archive it', { hooks: ['data-project-archive-confirm-yes'] })); }, 'dark|1440') }, 'commit beside live children', /commit button/);
  await eaFails(t, { evidence: e => editEa(e, 'renovation-archive-blocked', x => { x.regions[0].controls.push(eaControl('Archive project')); }, 'light|375') }, 'unhooked commit', /commit button/);
  await eaFails(t, { evidence: e => editEa(e, 'renovation-archive-blocked', x => { x.regions[0].controls = x.regions[0].controls.filter(c => !c.name.startsWith('Garden')); }, 'dark|1440') }, 'child without a link', /child without a link/);
  await eaFails(t, { evidence: e => editEa(e, 'kitchen-archive-blocked', x => { x.regions[0].controls.find(c => c.name.startsWith('Cabinets')).tag = 'button'; }, 'dark|1440') }, 'child as a button', /child without a link/);
  await eaFails(t, { evidence: e => editEa(e, 'kitchen-archive-blocked', x => { x.regions[0].controls.find(c => c.name.startsWith('Cabinets')).href = '/projects/project-kitchen'; }, 'light|375') }, 'link to the wrong page', /child without a link/);
  await eaFails(t, { evidence: e => editEa(e, 'kitchen-archive-blocked', x => { x.regions[0].controls.push(eaControl('Cancel')); }, 'dark|375') }, 'a second button', /Close only/);
  await eaFails(t, { evidence: e => editEa(e, 'renovation-archive-blocked', x => { x.regions[0].controls = x.regions[0].controls.filter(c => c.name !== 'Close'); }, 'light|1440') }, 'no Close', /Close only/);
  await eaFails(t, { evidence: e => editEa(e, 'cabinets-archive-commit', x => { x.regions[0].controls = []; }, 'dark|1440') }, 'no commit', /commit-confirm/);
  await eaFails(t, { evidence: e => editEa(e, 'cabinets-late-refusal', x => { x.regions[0].text = 'Couldn’t archive “Cabinets”. Try again.'; }, 'light|1440') }, 'old sentence', /late refusal/);
  await eaFails(t, { evidence: e => editEa(e, 'cabinets-late-refusal', x => { x.regions[0].text += ' ' + x.reason; }, 'light|1440') }, 'reason outside Details', /reason visible/);
  await eaFails(t, { evidence: e => editEa(e, 'cabinets-late-refusal', x => { x.detailsOpen.regions[0].details = []; }, 'light|1440') }, 'no Details', /Details does not reveal/);
});

test('profile 79 holds both restore choices to one option list with a visible Active default', async t => {
  await eaFails(t, { evidence: e => editEa(e, 'archive-restore-choice', x => { x.regions[0].selects[0].options = x.regions[0].selects[0].options.map(o => ({ ...o, text: o.text.toLowerCase() })); }, 'light|1440') }, 'lowercase labels', /restore choice/);
  await eaFails(t, { evidence: e => editEa(e, 'settings-restore-choice', x => { x.regions[0].selects[0].options.unshift({ value: '', text: 'Choose status' }); }, 'light|1440') }, 'placeholder option', /restore choice/);
  await eaFails(t, { evidence: e => editEa(e, 'settings-restore-choice', x => { Object.assign(x.regions[0].selects[0], { value: 'planning', selectedText: 'Planning' }); }, 'dark|375') }, 'default not Active', /restore choice/);
  await eaFails(t, { evidence: e => editEa(e, 'archive-restore-choice', x => { x.regions[0].selects[0].visible = false; }, 'dark|1440') }, 'invisible default', /restore choice/);
  await eaFails(t, { evidence: e => editEa(e, 'archive-restore-choice', x => { x.regions[0].selects = []; }, 'dark|1440') }, 'no choice', /restore choice/);
  await eaFails(t, { evidence: e => editEa(e, 'archive-restore-choice', x => { x.chosen.regions[0].selects[0] = eaSelect('active'); }, 'dark|1440') }, 'choosing changed nothing', /restore choice/);
  await eaFails(t, { evidence: e => { for (const c of ['archive-restore-choice', 'settings-restore-choice']) editEa(e, c, x => { eaRegionOf(x, x.regions[0].region).selects[0].options.push({ value: 'archived', text: 'Archived' }); }); } }, 'both places offer Archived', /restore choice/);
  await eaFails(t, { evidence: e => editEa(e, 'settings-restore-choice', x => { x.regions[0].selects[0].options.splice(3, 1); x.chosen.regions[0].selects[0].options.splice(3, 1); }, 'light|1440') }, 'option lists differ', /restore choices differ/);
});

test('profile 79 gates the digest overdue links and the section they reach', async t => {
  await eaFails(t, { evidence: e => editEa(e, 'digest-overdue-chaos', x => { x.regions[0].digestOverdue.pop(); }, 'dark|1440') }, 'one overdue task unlisted', /digest/);
  await eaFails(t, { evidence: e => editEa(e, 'digest-sam', x => { x.regions[0].digestOverdue = []; }, 'light|375') }, 'Sam sees no link', /digest/);
  await eaFails(t, { evidence: e => editEa(e, 'digest-busy-week', x => { x.regions[0].digestOverdue[0].href = null; }, 'dark|1440') }, 'row without a link', /digest/);
  await eaFails(t, { evidence: e => editEa(e, 'digest-busy-week', x => { x.regions[0].digestOverdue[0].href = '/projects/project-launch'; }, 'dark|1440') }, 'link without the section', /digest/);
  await eaFails(t, { evidence: e => editEa(e, 'digest-owner-section', x => { x.overdueLinkPresent = false; }, 'dark|1440') }, 'no link followed', /owner section/);
  await eaFails(t, { evidence: e => editEa(e, 'digest-owner-section', x => { x.url = '/app'; }, 'dark|1440') }, 'did not land', /owner section/);
  await eaFails(t, { evidence: e => editEa(e, 'digest-owner-section', x => { x.hashTarget = null; }, 'dark|1440') }, 'no section at the hash', /owner section/);
});

test('profile 79 gates the Markdown draft, Discard draft and the Preview caption', async t => {
  await eaFails(t, { evidence: e => editEa(e, 'markdown-cancel-edit', x => { x.regions[0].sources[0].value = EA_SAVED; }, 'light|1440') }, 'saved text after Cancel', /draft row/);
  await eaFails(t, { evidence: e => editEa(e, 'markdown-navigate-back', x => { x.regions[0].controls = []; }, 'dark|1440') }, 'no Discard draft', /draft row/);
  await eaFails(t, { evidence: e => editEa(e, 'markdown-cancel-edit', x => { x.regions[0].text = ''; }, 'dark|1440') }, 'no draft-back note', /draft row/);
  await eaFails(t, { evidence: e => editEa(e, 'markdown-draft', x => { x.regions[0].sources = []; }, 'dark|1440') }, 'no editor', /draft row/);
  await eaFails(t, { evidence: e => editEa(e, 'markdown-discard', x => { x.regions[0].sources[0].value = EA_DRAFT; }, 'dark|1440') }, 'draft kept after Discard', /discarded row/);
  await eaFails(t, { evidence: e => editEa(e, 'markdown-discard', x => { x.discardPresent = false; }, 'dark|1440') }, 'Discard absent', /discarded row/);
  await eaFails(t, { evidence: e => editEa(e, 'markdown-preview', x => { x.regions[0].text = '# Audit draft'; }, 'dark|375') }, 'no caption', /Unsaved preview/);
});

test('profile 79 gates the Task List count, the drag start and the pending Todos controls', async t => {
  await eaFails(t, { evidence: e => editEa(e, 'count-dense', x => { x.regions[0].frames[0].rows = 30; }, 'light|1440') }, 'count differs from rows', /count/);
  await eaFails(t, { evidence: e => editEa(e, 'count-kitchen', x => { x.regions[0].frames[0].header = 'Tasks'; }, 'dark|375') }, 'no count', /count/);
  await eaFails(t, { evidence: e => editEa(e, 'count-shortcut', x => { x.regions[0].frames[0] = eaFrame(1, { header: 'Task List (Kitchen) 1 tasks' }); }, 'dark|375') }, 'plural for one', /count/);
  await eaFails(t, { evidence: e => editEa(e, 'count-shortcut', x => { x.regions[0].frames = []; }, 'dark|1440') }, 'no frame', /count/);
  await eaFails(t, { evidence: e => editEa(e, 'count-kitchen', x => { x.regions[0].frames[0] = eaFrame(0, { header: 'Tasks 0 tasks' }); }, 'dark|1440') }, 'count at zero', /count/);
  await eaFails(t, { evidence: e => editEa(e, 'drag-start', x => { x.drag.firstRowTopDuring = 699.5; }, 'dark|1440') }, 'first row dropped', /drag/);
  await eaFails(t, { evidence: e => editEa(e, 'drag-start', x => { x.drag.dragging = false; }, 'light|1440') }, 'no drag', /drag/);
  await eaFails(t, { evidence: e => editEa(e, 'todos-pending', x => { x.regions[0].controls[1].disabled = true; }) }, 'native disabled', /todos pending/);
  await eaFails(t, { evidence: e => editEa(e, 'todos-pending', x => { x.regions[0].controls[0].ariaDisabled = false; }) }, 'no aria-disabled', /todos pending/);
  await eaFails(t, { evidence: e => editEa(e, 'todos-pending', x => { x.regions[0].controls = []; }) }, 'no controls', /todos pending/);
  await eaFails(t, { evidence: e => editEa(e, 'todos-pending', x => { x.focus = { ...eaControl('Confirm renovation budget', { tag: 'a', hooks: ['data-todo-link'] }), focusVisible: true, inRegion: 0 }; }) }, 'focus skipped Complete', /todos pending/);
});

test('profile 79 gates core task costs against the slice-78 after counts, T10 excluded', async t => {
  assert.equal((await eaSheet(t, { evidence: e => { e.tasks.push({ id: 'T10', status: 'blocked', clicks: 99, keystrokes: 99, deadEnds: 3 }); } })).result.status, 0, 'T10 is not gated');
  for (const [id, [clicks, keystrokes]] of Object.entries(EA_LIMITS)) {
    await eaFails(t, { evidence: e => { e.tasks.find(x => x.id === id).clicks = clicks + 1; } }, id + ' clicks', new RegExp(`"id":"${id}"`));
    await eaFails(t, { evidence: e => { e.tasks.find(x => x.id === id).keystrokes = keystrokes + 1; } }, id + ' keystrokes', new RegExp(`"id":"${id}"`));
  }
  await eaFails(t, { evidence: e => { e.tasks.find(x => x.id === 'T09').deadEnds = 1; } }, 'dead end', /core task/);
  await eaFails(t, { evidence: e => { e.tasks = e.tasks.filter(x => x.id !== 'T12'); } }, 'T12 missing', /core task/);
  await eaFails(t, { evidence: e => { e.tasks = null; } }, 'no tasks', /core task/);
});

test('profile 79 requires every visual acceptance pair', async t => {
  await eaFails(t, { before: e => editEa(e, 'todos-pending', x => { delete x.screenshot; }) }, 'missing before pair', /visual acceptance pair missing/);
  await eaFails(t, { evidence: e => editEa(e, 'digest-sam', x => { delete x.screenshot; }, 'light|375') }, 'missing after pair', /visual acceptance pair missing/);
});

test('profile 79 gates must-not-change cells at 1 px and exempts only its named matrix cells', async t => {
  assert.equal((await eaSheet(t, { move: 1 })).result.status, 0);
  await eaFails(t, { move: 2 }, 'populated project moved 2 px');
  await eaFails(t, { move: 2, cellId: 'nested-projects-dashboard-dark-1440', route: '/app' }, 'nested-projects dashboard (no overdue task) moved');
  await eaFails(t, { move: 2, cellId: 'settings-archived-projects-dark-1440', route: '/settings/archived-projects' }, 'agent-heavy Settings moved');
  await eaFails(t, { move: 2, cellId: 'kitchen-archived-extra-dark-1440' }, 'a cell that only shares a prefix');
  for (const id of ['empty-dashboard-dark-1024', 'kitchen-archived-light-375', 'kitchen-archive-confirm-dark-1440', 'archive-light-1440', 'busy-week-dashboard-dark-1024', 'overdue-chaos-dashboard-light-375', 'agent-heavy-dashboard-dark-1440']) {
    const s = await eaSheet(t, { move: 20, cellId: id, route: id.startsWith('archive-') ? '/projects/project-renovation/pages/archive' : id.includes('dashboard') ? '/app' : '/projects/project-kitchen' });
    assert.equal(s.result.status, 0, id + ' ' + s.report);
    assert.ok(JSON.parse(s.report).geometryReport.some(r => r.cell === id), id + ' movement is reported');
  }
});

test('profile 79 fails evidence recorded from another build than the matrix', async t => {
  await eaFails(t, { before: e => { e.commit = 'after'; } }, 'before evidence from the after build', /evidence commit/);
  await eaFails(t, { evidence: e => { e.commit = 'stale'; } }, 'after evidence from another build', /evidence commit/);
});

test('profile 79 still fails corrupt geometry in a changing cell', async t => {
  await eaFails(t, { corrupt: true, cellId: 'kitchen-archived-dark-1440' }, 'corrupt exempt cell', /missing numeric geometry/);
});

test('profile 79 knows a rig-made project\'s before axe nodes on its Todos page, whose id sits mid-route', async t => {
  const node = id => ({ target: [`li[data-project-id="${id}"]`], stableAnchor: `|data-project-id=${id}|LI|LI||` });
  const state = (id, shown = id) => e => editEa(e, 'archived-only-todos', x => { x.route = `/projects/${id}/pages/todos`; x.axe = { violations: [{ id: 'listitem', nodes: [node(shown)] }], incomplete: [] }; });
  assert.equal((await eaSheet(t, { before: state('project-d48ac000'), evidence: state('project-7e4757d5') })).result.status, 0, 'the same node under a regenerated id');
  await eaFails(t, { before: state('project-d48ac000'), evidence: state('project-7e4757d5', 'project-0000beef') }, 'a node for an id the route does not show', /runtime new axe node/);
});

test('profile 79 lets a Task List cell change only its header count text', async t => {
  const title = (text, more = {}) => ({ tag: 'button', text, scope: 'product', class: 'section-frame__title-button', x: 500, y: 300, width: 200, height: 32, ...more });
  const planes = [{ selector: 'app-project-section-frame', index: 0, x: 480, y: 280, width: 960, height: 400 }];
  const counted = await eaSheet(t, { planes, controlsByPhase: [[title('Tasks')], [title('Tasks 12 tasks')]] });
  assert.equal(counted.result.status, 0, counted.report);
  assert.ok(JSON.parse(counted.report).intentionalLabChanges.some(c => /Task List header count/.test(c.reason)), 'the count is reported');
  assert.equal((await eaSheet(t, { planes, controlsByPhase: [[title('Tasks')], [title('Tasks1 task')]] })).result.status, 0, 'one task, no space');
  await eaFails(t, { controlsByPhase: [[title('Tasks')], [title('Tasks 12 tasks')]] }, 'a count outside every frame', /control identity/);
  await eaFails(t, { controlsByPhase: [[title('Tasks')], [title('Tasks renamed')]] }, 'other text change', /control identity/);
  await eaFails(t, { controlsByPhase: [[title('Tasks')], [title('Tasks 12 tasks 3 tasks')]] }, 'two counts');
  await eaFails(t, { controlsByPhase: [[title('Tasks')], [title('Tasks 12 tasks', { width: 240 })]] }, 'count that resizes its control');
});

test('profile 79 gates the Lab panel-relative, with only state-messages and section-frame changing', async t => {
  for (const [panel, expected] of [['state-messages', 0], ['section-frame', 0], ['controls', 1], ['task-row', 1], ['navigation', 1]]) {
    const s = await eaSheet(t, { route: '/prototype/design', cellId: 'prototype-design-dark-1440', layouts: () => {} });
    const base = JSON.parse(await readFile(join(s.dirs[0], 'layout.json'), 'utf8'));
    const control = { tag: 'button', text: 'Primary · Rest', panel, scope: 'prototype', class: 'button', x: 20, y: 100, width: 80, height: 32 };
    await writeFile(join(s.dirs[0], 'layout.json'), JSON.stringify({ ...base, controls: [control] }));
    await writeFile(join(s.dirs[1], 'layout.json'), JSON.stringify({ ...base, controls: [{ ...control, width: 82 }] }));
    assert.equal(s.run().status, expected, panel);
  }
  await eaFails(t, { evidence: e => editEa(e, 'lab', x => { delete x.panels; }, 'dark|1440') }, 'missing after Lab panels', /Lab panel evidence missing/);
  await eaFails(t, { evidence: e => editEa(e, 'lab', x => { x.panels = x.panels.map(p => p.id === 'controls' ? { ...p, height: p.height + 4 } : p); }, 'light|375') }, 'resized unchanged panel', /Lab unchanged specimen panel/);
});

test('profile 79 numbers a Lab plane within its own panel, so frames added to section-frame renumber nothing below', async t => {
  const frame = (panel, index, y) => ({ selector: 'app-project-section-frame', index, panel, x: 40, y, width: 500, height: 120 });
  const controls = [{ tag: 'button', text: 'Primary · Rest', panel: 'controls', scope: 'prototype', class: 'button', x: 20, y: 100, width: 80, height: 32 }];
  const lab = async after => {
    const s = await eaSheet(t, { route: '/prototype/design', cellId: 'prototype-design-dark-1440', layouts: () => {} });
    const base = JSON.parse(await readFile(join(s.dirs[0], 'layout.json'), 'utf8'));
    await writeFile(join(s.dirs[0], 'layout.json'), JSON.stringify({ ...base, planes: [frame('section-frame', 0, 920), frame('section-states', 1, 2120)], controls }));
    await writeFile(join(s.dirs[1], 'layout.json'), JSON.stringify({ ...base, planes: after, controls }));
    return s.run().status;
  };
  // Section-frame's added specimen takes document index 1; section-states' frame becomes index 2.
  assert.equal(await lab([frame('section-frame', 0, 920), frame('section-frame', 1, 1060), frame('section-states', 2, 2120)]), 0, 'renumbered below an added specimen');
  assert.equal(await lab([frame('section-frame', 0, 920), frame('section-frame', 1, 1060)]), 1, 'an unchanged panel\'s frame removed');
  assert.equal(await lab([frame('section-frame', 0, 920), frame('section-frame', 1, 1060), { ...frame('section-states', 2, 2120), selector: 'app-shortcut-frame' }]), 1, 'an unchanged panel\'s frame replaced');
});

test('profile 79 keeps only the breadcrumb census exception and gates runtime controls and new axe nodes', async t => {
  await eaFails(t, { controls: [{ scope: 'product', class: 'task-row__title', text: 'Task', width: 80, height: 20 }] }, 'task row title exception');
  assert.equal((await eaSheet(t, { controls: [{ scope: 'product', class: 'project-nav__breadcrumb', text: 'Home', width: 80, height: 16 }] })).result.status, 0);
  await eaFails(t, { evidence: e => editEa(e, 'markdown-cancel-edit', x => { x.controls = [{ scope: 'product', class: 'button button--sm', text: 'Discard draft', width: 80, height: 20 }]; }, 'light|1440') }, 'small Discard draft');
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic', x => { x.controls = [{ scope: 'product', class: 'button', text: 'Restore', width: 96, height: 32 }]; }, 'dark|375') }, 'small touch banner Restore');
  await eaFails(t, { axe: [{ id: 'nested-interactive', nodes: [{ target: ['.new'] }] }] }, 'new matrix axe node');
  await eaFails(t, { evidence: e => editEa(e, 'legacy-attic', x => { x.axe = { violations: [{ id: 'aria-allowed-role', nodes: [{ target: ['.banner'] }] }], incomplete: [] }; }, 'dark|1440') }, 'new runtime axe node', /runtime new axe node/);
  const known = e => editEa(e, 'legacy-attic', x => { x.axe = { violations: [{ id: 'aria-allowed-role', nodes: [{ target: ['.banner'] }] }], incomplete: [] }; }, 'dark|1440');
  assert.equal((await eaSheet(t, { before: known, evidence: known })).result.status, 0, 'a node the before had');
});

test('the profile 79 fixture tables are the rig\'s ROWS and WRITE_CONTROLS, so a changed row fails here first', async () => {
  const source = await readFile(new URL('../../../../apps/e2e/ux/empty-archived-verification.ts', import.meta.url), 'utf8');
  const starts = ['const section =', 'const KITCHEN_TASKS =', 'const DENSE_TASKS =', 'const SHORTCUT_R =', 'const DIGEST_R =', 'const CONFIRM_R =', 'const ARCHIVE_ROW =', 'const SETTINGS_ROW ='];
  const constants = starts.map(start => source.split('\n').find(line => line.startsWith(start)));
  assert.ok(constants.every(Boolean), 'the rig\'s region constants moved');
  const body = source.match(/export const ROWS: Row\[\] = \[\n([\s\S]*?)\n\];/)?.[1];
  assert.ok(body, 'the rig\'s ROWS table moved');
  const rows = new Function('row', `${constants.join('\n').replace(/\((\w+): string, (\w+): string\)/g, '($1, $2)')}\nreturn [${body}];`)(eaRow);
  assert.deepEqual(rows, eaRows());
  const list = source.match(/export const WRITE_CONTROLS = \[\n([\s\S]*?)\n\] as const;/)?.[1];
  assert.ok(list, 'the rig\'s WRITE_CONTROLS moved');
  assert.deepEqual(new Function(`return [${list}];`)(), EA_WRITE_CONTROLS);
});
