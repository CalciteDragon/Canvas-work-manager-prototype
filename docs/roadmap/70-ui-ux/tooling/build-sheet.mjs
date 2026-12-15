// Opt-in evidence report. Run with before/after capture directories and an output directory.
import { readFile, writeFile, mkdir, copyFile, readdir } from 'node:fs/promises';
import { resolve, join } from 'node:path';
import { pathToFileURL } from 'node:url';
// An optional fourth directory supplies the runtime verification run when it was re-run at a
// later commit than the after matrix; its own commit is shown on the sheet.
// `--profile 71` (the default) gates Depth's paint-only change on geometry; `--profile 72` lets
// geometry move, reports it, and gates on slice 72's control census and accessibility names.
const args = process.argv.slice(2);
const flag = name => { const at = args.indexOf(name); return at === -1 ? null : args[at + 1]; };
const profile = flag('--profile') ?? '71';
if (!['71', '72', '73', '74', '75', '76', '77', '78', '79', '80', '81', '82.1', '82.2', '82.3', '83', '84', '81.1', '85.1', '85.2', '85.4', '85.5'].includes(profile)) throw new Error(`Unknown profile ${profile}`);
// Profile 75's slice-73 pair has its own "before": the pre-73 build's placement run.
const pre73Dir = flag('--pre73') === null ? null : resolve(flag('--pre73'));
const positional = args.filter((arg, index) => !arg.startsWith('--') && !args[index - 1]?.startsWith('--'));
const [beforeDir, afterDir, output, verificationDir = afterDir] = positional.map(p => resolve(p));
if (!output) throw new Error('Usage: node build-sheet.mjs <before> <after> <output> [verification] [--profile 71|72|73|74|75|76|77|78|79|80|81|82.1|82.2|82.3|83|84|81.1|85.1|85.2|85.4|85.5] [--context-before <dir>] [--pre73 <dir>]');
const liftCell = cell => ['more', 'project-details', 'archive-confirm', 'page-settings', 'task-drawer', 'task-drawer-scrolled', 'section-create', 'work-create'].includes(cell.state) || cell.route === '/prototype/design';
/** Slice 74's one listed closed-state change: the project header exactly 12 px shorter at the same top. */
const FEEDBACK_ROW = 12;
const removedFeedbackRow = (bl, al) => {
  const [was, now] = [bl, al].map(layout => layout.planes?.find(plane => plane.selector === 'app-project-header'));
  if (!was || !now || Math.abs(was.y - now.y) > 1 || Math.abs(was.height - now.height - FEEDBACK_ROW) > 0.5) return null;
  return { top: now.y, bottom: now.y + now.height, left: now.x, right: now.x + now.width, shift: was.height - now.height };
};
/** Undoes only that row: the header's height, the boxes below it, and containers that shrank by exactly it. */
const restoreFeedbackRow = (box, was, { top, bottom, left, right, shift }, family) => {
  if (box.selector === 'app-project-header') return { ...box, height: box.height + shift };
  // Only the header's own column moves; the sidebar and project column beside it do not.
  const besideHeader = typeof box.x === 'number' && (box.x + box.width <= left + 0.5 || box.x >= right - 0.5);
  if (besideHeader) return box;
  // Controls in an anchored lift (More, a dialog) stay where they were; page content moves.
  if (box.y >= bottom - 0.5) return family === 'controls' && Math.abs(was?.y - box.y) <= 0.5 ? box : { ...box, y: box.y + shift };
  if (box.y > top || box.y + box.height < bottom - 0.5 || !was) return box;
  const restored = { ...box };
  for (const field of ['height', 'scrollHeight']) {
    if (typeof box[field] === 'number' && Math.abs(was[field] - box[field] - shift) <= 0.5) restored[field] = box[field] + shift;
  }
  return restored;
};
const feedbackCell = cell => ['remove-feedback', 'page-settings'].includes(cell.state) || cell.route === '/prototype/design';
/** Slice 75's "must change" cells: the drawer's autosave line, the dialog that now reveals, and the Lab. */
/**
 * Slice 75's listed closed-state change: the canvas live region, styled by the new `.visually-hidden`,
 * no longer takes a grid row, so what follows rises by exactly the canvas gap. Any other movement fails.
 */
const LIVE_REGION_GAP = 24;
const liveRegionRise = changes => changes.length > 0 && changes.every(change => ['y', 'height', 'scrollHeight'].includes(change.field) && Math.abs(change.after - change.before + LIVE_REGION_GAP) <= 0.5);
const placementCell = cell => ['task-drawer', 'task-drawer-scrolled', 'section-create'].includes(cell.state) || cell.route === '/prototype/design';
/**
 * Slice 72's pre-listed census exceptions, each owned by a later slice. A matching control is
 * reported on the sheet, never silently passed; anything else that is too small fails.
 */
const CENSUS_EXCEPTIONS = [
  { owner: 'slice 5, TH08: canvas insertion points', classes: ['insertion-point'], test: c => /^Insert (before |at the end)/.test(c.text ?? '') },
  { owner: 'slice 5, L6-009: section title button', classes: ['section-frame__title-button'], test: c => /\bsection-frame__title-button\b/.test(c.class ?? '') },
  { owner: 'slice 6, TH09: task row title', classes: ['task-row__title'], test: c => /\btask-row__title\b/.test(c.class ?? '') },
  { owner: 'slice 7: project navigation breadcrumbs (listed after the after census; see the plan)', classes: ['project-nav__breadcrumb'], test: c => /\bproject-nav__breadcrumb\b/.test(c.class ?? '') },
  // Slice 81, Q14 (a): Archive's origin path is content, inline under WCAG 2.5.8's exception. Profile 81 (step 13) activates it.
  { owner: 'slice 7 (81), Q14 (a): Archive origin path links, inline in the sentence', classes: ['link--inline'], test: c => /\blink--inline\b/.test(c.class ?? '') },
  { owner: 'slice 6: dashboard widget row links', classes: ['widget-row__title'], test: c => /\bwidget-row__title\b/.test(c.class ?? '') },
  // Profile 82.1 only: Today's titles squeezed beside their metadata at 1024, identical at the f162eba baseline.
  { owner: 'slice 82.2, C82-L1-001: dashboard row titles squeezed at 1024 (carried from the baseline)', classes: ['object-row__title'], test: c => c.tag === 'a' && /\bobject-row__title\b/.test(c.class ?? '') && c.height > 44 },
];
// Profile 81 retires slice 7's column breadcrumb exception (the column is gone) and activates Q14 (a)'s inline origin links.
// Profile 81.1 closes the squeezed Home titles, so only the inline origin links stay excepted.
const activeExceptions = profile === '81.1' ? CENSUS_EXCEPTIONS.filter(e => e.classes.includes('link--inline')) : ['82.1', '82.2', '82.3', '83', '84', '85.1', '85.2', '85.4', '85.5'].includes(profile) ? CENSUS_EXCEPTIONS.filter(e => e.classes.includes('link--inline') || e.owner.startsWith('slice 82.2')) : profile === '81' ? CENSUS_EXCEPTIONS.filter(e => e.classes.includes('link--inline')) : ['77', '78', '79', '80'].includes(profile) ? CENSUS_EXCEPTIONS.filter(e => e.classes.includes('project-nav__breadcrumb')) : profile === '76' ? CENSUS_EXCEPTIONS.slice(2).filter(e => !e.owner.startsWith('slice 82.2')) : CENSUS_EXCEPTIONS.filter(e => !e.owner.startsWith('slice 82.2'));
const exceptionFor = c => activeExceptions.find(e => e.test(c));
const objectCell = cell => cell.route === '/app' || cell.route?.startsWith('/projects/') || cell.route === '/settings/archived-projects';
// A selector may stand in for an axe node only when its baseline predates the structural identity (`axeNodeIdentity`).
const structuralAnchor = node => /^(drag-preview|dragging)?\|/.test(node.stableAnchor ?? '');
/**
 * Profiles 78 and 79: Slice 78 wrapped the sidebar's projects list in `div[data-projects-region]`,
 * so the list's pre-existing axe nodes gained a new structural anchor. Both forms name one
 * identity; every other anchor is compared as recorded.
 */
/**
 * Profile 81: "Skip to content" is now the shell's first child, so the top bar's and `main`'s sibling
 * indices rose by one; a carried node keeps its identity across that shift.
 */
const skipShift = anchor => profile === '81' && typeof anchor === 'string' ? anchor.replace(/\|APP-SHELL:0\|DIV:0\|(APP-TOP-BAR|MAIN):\d+\|/, '|APP-SHELL:0|DIV:0|$1:*|') : anchor;
/**
 * Profile 85.1: F1 marks the dev panel (and the header's history group) `data-light-dismiss-passes`, so a
 * carried node's anchor gains that attribute; it is the same identity.
 */
const passShift = anchor => profile === '85.1' && typeof anchor === 'string' ? anchor.replace(/\|data-light-dismiss-passes=/g, '') : anchor;
const anchorOf = node => passShift(skipShift(anchorOf80(node)));
/**
 * Profile 82.2's Must change cells (Capture scope): the touch canvas's words, the four dialogs'
 * footers, the phone drawer's Close, the Reflections composer and the cancelled task's rows. Their
 * movement is reported for the sheet; corrupt evidence still fails. Every other cell must hold.
 */
const MUST_822 = new Set(['kitchen-section-create', 'kitchen-work-create', 'kitchen-project-details', 'kitchen-archive-confirm', 'phone-menu', 'reflections', 'nested-projects-project', 'todos']);
const mustChange822 = cell => {
  if (profile !== '82.2') return false;
  const base = cell.id.replace(/-(light|dark)-\d+$/, '');
  const width = cell.viewport?.width ?? Number(cell.id.split('-').at(-1));
  // At 375 the matrix runs with touch, so every canvas (and the Lab's section specimens) shows its
  // words (R1); the new-project form sits in the open drawer, which now shows Close (R2.2).
  const touchCanvas = width === 375 && (/^\/projects\//.test(cell.route ?? '') || cell.route === '/prototype/design' || base === 'new-project');
  return MUST_822.has(base) || touchCanvas;
};
/**
 * Profile 82.3's Must change cells (Capture scope): the page settings, the shortcut picker and Add a
 * section (R1.5, R2, R6), More's status casing (R3.3), Legacy attic (R4.2), Archive's and Settings'
 * intros (R4.3), the finished row's edge on busy-week's project (R5.1), every cell over Home's
 * dashboard at every width (R5.2 drops the control gutter at every width, and the dev panel, the
 * new-project form and the phone menu sit over the dashboard), every Kitchen cell at 1440 and 1024
 * (R4.1: Cabinets in the tree), and every project and Lab cell at 375 with a path (R5.3). Their
 * movement is reported; corrupt evidence still fails.
 */
const MUST_823 = new Set(['kitchen-page-settings', 'kitchen-shortcut-picker', 'kitchen-section-create', 'kitchen-more', 'kitchen-archived', 'archive', 'settings-archived-projects', 'busy-week-project']);
const mustChange823 = cell => {
  if (profile !== '82.3') return false;
  const base = cell.id.replace(/-(light|dark)-\d+$/, '');
  const width = cell.viewport?.width ?? Number(cell.id.split('-').at(-1));
  const wide = [1440, 1024].includes(width);
  const pathAt375 = width === 375 && (base.startsWith('kitchen-') || ['todos', 'reflections', 'archive'].includes(base) || cell.route === '/prototype/design');
  return MUST_823.has(base) || cell.route === '/app' || (wide && base.startsWith('kitchen-')) || pathAt375;
};
/**
 * Profile 83's Must change cells (Capture scope): the agents page at every width and theme (Connect
 * agent, grouped permissions, the revoked card, the intro) and Settings (the AI & Agents line). Their
 * movement is reported; corrupt evidence still fails. Every other cell is held.
 */
const mustChange83 = cell => profile === '83' && ['settings-agents', 'settings'].includes(cell.id.replace(/-(light|dark)-\d+$/, ''));
/**
 * Profile 84's cells (Capture scope): under Open question 1 (a) the dates change the text of most
 * populated cells, so every cell is Must change or May change (both reported; corrupt evidence still
 * fails) except the seven the plan holds, which show no stored value.
 */
const HELD_84 = new Set(['calendar', 'search', 'settings', 'settings-agents', 'settings-archived-projects', 'prototype-state', 'not-a-route']);
const mustChange84 = cell => profile === '84' && !HELD_84.has(cell.id.replace(/-(light|dark)-\d+$/, ''));
/**
 * Profile 81.1's cells (Capture scope): every dashboard cell (the gutter, and PR #14's rows on the populated ones)
 * and the Archive at every width are Must change, and must move; the cells with a Recent activity section, every
 * Kitchen state, the Lab and the three states over Home are May change. Both are reported; every other cell is held.
 */
const MAY_811 = new Set(['nested-projects-project', 'agent-heavy-project', 'prototype-design', 'dev-panel', 'new-project', 'phone-menu']);
const base811 = cell => cell.id.replace(/-(light|dark)-\d+$/, '');
const mustMove811 = cell => profile === '81.1' && (/-dashboard$/.test(base811(cell)) || base811(cell) === 'archive');
// Tyler's Gate 2 feedback: below 48rem the project header gives the name its own row, so a phone project cell may move.
const header811 = cell => /-375$/.test(cell.id) && (cell.route ?? '').startsWith('/projects/');
const mustChange811 = cell => profile === '81.1' && (mustMove811(cell) || MAY_811.has(base811(cell)) || base811(cell).startsWith('kitchen-') || header811(cell));
/**
 * Profile 85.1's cells (Capture scope): the dashboards (R5, R6, R7), Pages (R2) and the removal toast (C4, R17)
 * are Must change and must move; every other cell over Home or a project (R7, R8, R9, R17, R18, RX, and the
 * states over Home), and the Lab (RX), is May change. Both are reported; corrupt evidence still fails. Search,
 * Calendar, Settings, the agents and archived-projects pages, the state page and the unknown route are held.
 */
const base851 = cell => cell.id.replace(/-(light|dark)-\d+$/, '');
const MOVE_851 = new Set(['busy-week-dashboard', 'empty-dashboard', 'kitchen-page-settings', 'kitchen-remove-feedback']);
const mustMove851 = cell => profile === '85.1' && MOVE_851.has(base851(cell));
const mustChange851 = cell => profile === '85.1' && (mustMove851(cell) || /-dashboard$/.test(base851(cell)) || ['dev-panel', 'new-project', 'phone-menu', 'prototype-design'].includes(base851(cell))
  || (cell.route ?? '').startsWith('/projects/') || (cell.route ?? '') === '/app');
/**
 * Profile 85.2's cells (Capture scope). Must change: the sidebar of every project-level cell at 1440 and 1024 (R11,
 * R12, R16), the pages R10, R13, RCL and C3 change, Home's R14 and digest rows, every cell with a Progress section
 * (R15, step 0's list), and the named states (R19, R20, R21, R22, C1, F2, R16's anchor). The archive (R10), the two
 * drawers (R19) and a Progress section (R15) must move. Everything else is held: search, calendar, settings,
 * archived projects, the state page, the dev panel, New project, the phone menu, the other dashboards, and the
 * project cells at 375 outside those states (the sidebar is closed there).
 */
const base852 = cell => cell.id.replace(/-(light|dark)-\d+$/, '');
const MUST_852 = new Set(['archive', 'reflections', 'todos', 'not-a-route', 'settings-agents', 'busy-week-dashboard', 'overdue-chaos-dashboard',
  'busy-week-project', 'nested-projects-project', 'kitchen-task-drawer', 'overdue-chaos-task-drawer', 'kitchen-project-details', 'kitchen-error',
  'kitchen-refused', 'kitchen-section-create', 'kitchen-shortcut-picker', 'kitchen-page-settings', 'kitchen-work-create', 'prototype-design',
  'kitchen-archive-confirm', 'kitchen-collapsed', 'kitchen-grid', 'kitchen-markdown-edit', 'kitchen-more', 'kitchen-remove-feedback']);
const MOVE_852 = new Set(['archive', 'kitchen-task-drawer', 'overdue-chaos-task-drawer', 'busy-week-project']);
const mustMove852 = cell => profile === '85.2' && MOVE_852.has(base852(cell));
const mustChange852 = cell => profile === '85.2' && (MUST_852.has(base852(cell))
  || ((cell.route ?? '').startsWith('/projects/') && !/-375$/.test(cell.id)));
/**
 * Profile 85.4's cells (Capture scope). Its "before" is `CX`'s capture. Must change, and each must move: RU's and RT's
 * `kitchen-remove-feedback` and RU's other project cells at 375 with a step to undo (`kitchen-collapsed`, "Undo:
 * Collapsed the Markdown section", and `kitchen-grid`, "Undo: Changed the layout…": below 48rem the history row wraps
 * only while a step exists), RL's Lab at 375, and RP's two pages at 1440 and 375. May change: the phone menu and New
 * project at 375 (the open drawer, RP), and the sidebar of every workspace-level cell at 1440 and 1024 (the dashboards
 * at both; Calendar, Search, Settings, the agents and archived-projects pages, the two `/prototype` pages, the unknown
 * route, the development panel and New project at 1440). Both are reported; corrupt evidence still fails. Every other
 * cell is held: project cells at 1440 and 1024, project cells at 375 with nothing to undo, and the rest at 375 and 1024,
 * where a held workspace-level cell sets aside only its closed drawer's tree controls (reported; RP removes two rows).
 */
const base854 = cell => cell.id.replace(/-(light|dark)-\d+$/, '');
const MOVE_854 = new Set(['kitchen-remove-feedback', 'kitchen-collapsed', 'kitchen-grid', 'prototype-design', 'calendar', 'search']);
const SIDEBAR_854 = new Set(['calendar', 'search', 'settings', 'settings-agents', 'settings-archived-projects', 'prototype-design', 'prototype-state', 'not-a-route', 'dev-panel', 'new-project']);
const mustMove854 = cell => profile === '85.4' && MOVE_854.has(base854(cell)) && (/-375$/.test(cell.id) || ['calendar', 'search'].includes(base854(cell)));
const mustChange854 = cell => profile === '85.4' && (mustMove854(cell)
  || (/-375$/.test(cell.id) && ['phone-menu', 'new-project'].includes(base854(cell)))
  || (/-(1440|1024)$/.test(cell.id) && /-dashboard$/.test(base854(cell)))
  || (/-1440$/.test(cell.id) && SIDEBAR_854.has(base854(cell))));
/**
 * Profile 85.5's cells (Capture scope). Its "before" is `e56c93a`'s matrix. Must change, and each must move: every canvas
 * cell (a project route other than Todos, Reflections and Archive, that is not loading or failed) at 1440 and 1024, where
 * the canvas bar now sits above the first placement. May change: the same cells at 375 (the touch controls; no bar below
 * 48rem), Kitchen's loading and error states, the Lab (its canvas specimen) and the development panel (its layout
 * switch is gone). Both are reported; a dialog, drawer, toast or form region over a canvas still never moves
 * (`lift855`). Every other cell is held: the dashboards, Todos, Reflections, Archive, Settings, Calendar, Search, the
 * state page, the unknown route, New project and the phone menu.
 */
const base855 = cell => cell.id.replace(/-(light|dark)-\d+$/, '');
const PAGES_855 = new Set(['todos', 'reflections', 'archive']);
const canvas855 = cell => (cell.route ?? '').startsWith('/projects/') && !PAGES_855.has(base855(cell));
const mustMove855 = cell => profile === '85.5' && canvas855(cell) && /-(1440|1024)$/.test(cell.id) && !['kitchen-loading', 'kitchen-error'].includes(base855(cell));
const PANEL_855 = new Set(['dev-panel', 'prototype-state']);
const mustChange855 = cell => profile === '85.5' && (canvas855(cell) || base855(cell) === 'prototype-design' || PANEL_855.has(base855(cell)));
const lift855 = box => /^(dialog|drawer|toast|project-form):/.test(box.id ?? '');
/** The end "Add section" is as tall as the picker's track (36 px, design review rounds 1–3), beside 32 and 40 px buttons. */
const endAdd855 = c => profile === '85.5' && c.text === 'Add section' && /(^|\s)button(\s|$)/.test(c.class ?? '') && Math.abs(c.height - 36) <= 0.5;
const mustChange = cell => mustChange822(cell) || mustChange823(cell) || mustChange83(cell) || mustChange84(cell) || mustChange811(cell) || mustChange851(cell) || mustChange852(cell) || mustChange854(cell) || mustChange855(cell);
/** Profile 82.3's renames (R1.5, R2.1, R3.3, R6): reported, not failed, wherever they appear in a held cell. */
const rename823 = (before, after) => profile === '82.3' && ((before === 'Show Archive page' && after === 'Show Archive in navigation')
  || (before === 'Home is required' && after === 'Home renovation is required')
  || (before === 'Add shortcut' && after === 'Shortcut') || (before === 'Add a section' && after === 'Section')
  || (/^on hold$/i.test(before) && after === 'On hold' && before !== after));
/** Profile 82.2's renames (R1.1, R2.2, R6.6): reported, not failed, wherever they appear. */
const rename822 = (before, after) => profile === '82.2' && ((before === 'Edit project' && after === 'Pages and workstreams')
  || (/^Insert (before|after) /.test(before) && after === before.replace(/^Insert/, 'Add section'))
  || (before === 'Close navigation' && after === ''));
/**
 * Profile 82.2's desktop paint that moves a box: the Undo or Redo word at 48rem and up (R2.4), and
 * the selected edge on a pressed button (R3.1), which shifts it and its row by at most 2 px.
 */
/** Profile 82.2's Gate 2 reorder: a section's Rename, Collapse or Expand, and Move trade places in its toolbar. */
const reorder822 = (before, after) => {
  if (profile !== '82.2') return false;
  const tool = /^(Rename|Collapse|Expand|Move) (.+)$/;
  const [, verbBefore, nameBefore] = tool.exec(before) ?? [];
  const [, verbAfter, nameAfter] = tool.exec(after) ?? [];
  return Boolean(verbBefore && verbAfter && nameBefore === nameAfter && verbBefore !== verbAfter);
};
const shift822 = (box, other, field) => profile === '82.2' && ['x', 'width'].includes(field)
  && (/history-control/.test(String(box.class ?? '') + ' ' + String(other.class ?? '')) || Math.abs(box[field] - other[field]) <= 2);
const anchorOf80 = node => ['78', '79', '80', '81', '82.1', '82.2', '82.3', '83', '84', '81.1', '85.1', '85.2', '85.4', '85.5'].includes(profile) && (/\|APP-SIDEBAR:\d+\|NAV:0\|DIV:1\|UL:\d+\|UL\|\|$/.test(node.stableAnchor ?? '') || /^\|data-projects-region=\|DIV\|UL:\d+\|UL\|\|$/.test(node.stableAnchor ?? '')) ? 'sidebar projects list' : node.stableAnchor;
const objectPanels = new Set(['cards', 'object-rows', 'primitives', 'task-row', 'widget-frame', 'activity']);
const chromeCell = cell => cell.route?.startsWith('/projects/') && !/\/(todos|archive|reflections)(?:$|\?)/.test(cell.route);
const censusFailures = [], censusExceptions = [], intendedChanges = [], geometryReport = [];
const read = async p => JSON.parse(await readFile(p, 'utf8'));
const before = await read(join(beforeDir, 'index.json'));
const after = await read(join(afterDir, 'index.json'));
const objectEvidence=profile==='77'?await read(join(verificationDir,'objects-verification.json')).catch(e=>{if(e.code==='ENOENT')return null;throw e;}):null;
const objectBaseline=profile==='77'?await read(join(beforeDir,'objects-verification.json')).catch(e=>{if(e.code==='ENOENT')return null;throw e;}):null;
/**
 * Slice 78's states gate. `states-verification.json`'s context table is its only source of
 * exemptions; the Capture scope list, the four changing matrix cells and the changing Lab panels
 * below are the plan's, so a row or context dropped from the evidence fails instead of passing.
 */
const stateEvidence=profile==='78'?await read(join(verificationDir,'states-verification.json')).catch(e=>{if(e.code==='ENOENT')return null;throw e;}):null;
const stateBaseline=profile==='78'?await read(join(beforeDir,'states-verification.json')).catch(e=>{if(e.code==='ENOENT')return null;throw e;}):null;
const STATE_EXEMPT_CELLS = ['kitchen-error', 'kitchen-refused', 'kitchen-archived', 'not-a-route'];
const stateExempt = cell => STATE_EXEMPT_CELLS.some(id => cell.id.startsWith(id + '-'));
/** The new state specimens panel (which replaces `states`) and the three panels whose specimens change. */
const STATE_LAB_PANELS = new Set(['state-messages', 'states', 'task-row', 'navigation', 'section-states']);
/**
 * Slice 79's empty, archived and editing gate. The plan's tables below (rows, views, changing
 * cells and panels, pairs, costs) are the gate's; the evidence's own table must match them, so a
 * row or context dropped from the rig fails instead of passing.
 */
const eaEvidence=profile==='79'?await read(join(verificationDir,'empty-archived-verification.json')).catch(e=>{if(e.code==='ENOENT')return null;throw e;}):null;
const eaBaseline=profile==='79'?await read(join(beforeDir,'empty-archived-verification.json')).catch(e=>{if(e.code==='ENOENT')return null;throw e;}):null;
/** Acceptance item 4's changing matrix cells; the overdue dashboards are Stage 0's list. */
const EA_EXEMPT_CELLS = ['empty-dashboard', 'kitchen-archived', 'kitchen-archive-confirm', 'archive', 'busy-week-dashboard', 'overdue-chaos-dashboard', 'agent-heavy-dashboard'];
const eaExempt = cell => EA_EXEMPT_CELLS.some(id => new RegExp(`^${id}-(dark|light)-\\d+$`).test(cell.id));
/** Slice 80's one changing matrix cell: Kitchen's confirmation, now a commit with its list. */
const cascadeExempt = cell => /^kitchen-archive-confirm-(dark|light)-\d+$/.test(cell.id);
/** The empty and archived specimens, and the header count specimen. */
const EA_LAB_PANELS = new Set(['state-messages', 'section-frame']);
const labPanels = profile === '78' ? STATE_LAB_PANELS : profile === '79' ? EA_LAB_PANELS : objectPanels;
const [labAfter, labBefore] = profile === '78' ? [stateEvidence, stateBaseline] : profile === '79' ? [eaEvidence, eaBaseline] : [objectEvidence, objectBaseline];
const labEntry = (evidence, theme, width) => evidence?.entries?.find(e => (e.row === 'lab' || e.context === 'lab') && e.theme === theme && e.width === width);
/**
 * Profile 78, Open question 9 (user decision, 2026-10-30): Q7 gave the reflection composer's body
 * a visible "Reflection" label. Its height is measured, not declared: the growth of the gap between
 * the prompt and the body, which must now equal the gap the "Prompt" label already holds above the
 * prompt. Returns `null` unless a cell has exactly that one change.
 */
const reflectionLabel = (bl, al) => {
  const i = al.controls?.findIndex(c => c.tag === 'textarea' && /^reflection-composer-.+-body$/.test(c.id ?? ''));
  if (!(i >= 2) || al.controls.filter(c => /^reflection-composer-.+-body$/.test(c.id ?? '')).length !== 1) return null;
  const was = bl.controls?.[i], prompt = al.controls[i - 1];
  if (was?.tag !== 'textarea' || bl.controls[i - 1]?.tag !== 'select' || prompt.tag !== 'select' || !/^reflection-composer-.+-prompt$/.test(prompt.id ?? '')) return null;
  const gap = (controls, from, to) => controls[to].y - (controls[from].y + controls[from].height);
  const [promptBefore, bodyBefore, promptAfter, bodyAfter] = [gap(bl.controls, i - 2, i - 1), gap(bl.controls, i - 1, i), gap(al.controls, i - 2, i - 1), gap(al.controls, i - 1, i)];
  const height = bodyAfter - bodyBefore;
  if (height <= 1 || Math.abs(promptAfter - promptBefore) > 0.5 || Math.abs(bodyAfter - promptAfter) > 0.5) return null;
  return { height, top: was.y };
};
/**
 * Profile 79: a Task List frame header gains its "N tasks" count (L4-023). A control whose text
 * differs only by one such count (the recorded text is cut at 80 characters) is the one allowance;
 * its geometry is still compared.
 */
const countOnly = (was, now) => {
  if (typeof was !== 'string' || typeof now !== 'string' || (now.match(/\d+ tasks?\b/g) ?? []).length !== 1 || /\d+ tasks?\b/.test(was)) return false;
  const stripped = now.replace(/\s*\d+ tasks?\b/, '');
  return stripped === was || (now.length >= 80 && stripped.length < was.length && was.startsWith(stripped));
};
/** Whether a control sits inside a section or shortcut frame's box: where a Task List header is. */
const inFrame = (c, planes) => (planes ?? []).some(p => ['app-project-section-frame', 'app-shortcut-frame'].includes(p.selector) && [c.x, c.y, c.width, c.height, p.x, p.y, p.width, p.height].every(Number.isFinite) && c.x >= p.x - 1 && c.y >= p.y - 1 && c.x + c.width <= p.x + p.width + 1 && c.y + c.height <= p.y + p.height + 1);
/** Q5 raised `--toast-max-block-size` on touch from 12rem to 16rem; the shell's toast clearance follows it. */
const TOUCH_TOAST_CLEARANCE_RISE = 64;
/**
 * Profile 81 (Slice 81, one navigation tree): Capture scope's region rules, read from each cell's ARIA
 * snapshot. The navigation region (the sidebar's "Workspace" landmark, also the drawer) must change
 * wherever it is rendered; the header region must change on every project cell; the content below
 * the header keeps its census of roles, names and text, compared as a multiset so the freed width's
 * reflow and a removed wrapper do not count, except the plan's listed differences. The header is
 * `main`'s leading run of header children; the before build's project column is in that run.
 */
const nav81Blocks = (lines, indent = 0) => { const out = []; for (const line of lines) { if (line.startsWith(' '.repeat(indent) + '- ')) out.push([line]); else if (out.length) out.at(-1).push(line); } return out; };
const NAV81_HEADER_END = /^- (group "Project history"|button "More project actions"|button "Details"|term:|definition|button "Show project navigation"|navigation "Project navigation for |navigation "Breadcrumb")/;
const NAV81_COLUMN = /^- navigation "Project navigation for /;
const NAV81_LAB_PANEL = /^- heading ".+ (live component|shared|not yet a shared component)" \[level=3\]$/;
const NAV81_LAB_CHANGED = /^- heading "(Navigation|Breadcrumb) live component" \[level=3\]$/;
const nav81Parts = (aria, lab = false) => {
  const top = nav81Blocks(aria.split('\n'));
  // The sidebar's landmark, top-level or inside the open drawer's `dialog "Navigation"`; the first in document order.
  const lines = aria.split('\n'), at = lines.findIndex(line => /^\s*- navigation "Workspace"/.test(line));
  const depth = at < 0 ? 0 : lines[at].search(/\S/), nav = [];
  if (at >= 0) for (let i = at; i < lines.length && (i === at || lines[i].search(/\S/) > depth); i++) nav.push(lines[i].slice(depth));
  const main = top.find(block => /^- main/.test(block[0]));
  const kids = main ? nav81Blocks(main.slice(1).map(line => line.slice(2))) : [];
  let last = -1;
  kids.forEach((kid, i) => { if (i < 14 && NAV81_HEADER_END.test(kid[0])) last = i; });
  const header = kids.slice(0, last + 1), column = header.filter(kid => NAV81_COLUMN.test(kid[0])).flat();
  let rest = kids.slice(last + 1), skipping = false;
  // The Design Lab's navigation and breadcrumb panels change on purpose; every other panel is content.
  if (lab) rest = rest.filter(kid => { if (NAV81_LAB_PANEL.test(kid[0])) skipping = NAV81_LAB_CHANGED.test(kid[0]); return !skipping; });
  return { nav, header: header.filter(kid => !NAV81_COLUMN.test(kid[0])).flat(), column, content: rest.flat() };
};
const nav81Lines = lines => lines.map(line => line.trim()).filter(line => line && !/^- \/(url|placeholder):/.test(line));
const nav81Diff = (was, now) => {
  const counts = new Map();
  for (const line of was) counts.set(line, (counts.get(line) ?? 0) + 1);
  for (const line of now) counts.set(line, (counts.get(line) ?? 0) - 1);
  return [...counts].filter(([, n]) => n).map(([line, n]) => ({ line, change: n > 0 ? 'removed' : 'added', count: Math.abs(n) }));
};
/** The plan's expected census differences (Capture scope, "Must not change … except"). Anything else fails. */
const NAV81_EXPECTED = [
  { reason: 'dashboard main → section (R3, Q6)', cell: c => c.route === '/app', line: /^- (main:|region "Home":)$/ },
  { reason: 'Archive: one heading, no nested region, the origin path (Q6 (i), Q14 (a), Q5 (d))', cell: c => /\/pages\/archive$/.test(c.route ?? ''),
    line: /^- (region "Archive":|heading "Archive" \[level=2\]|text: "?(Workstream|Section|Task|Shortcut) Origin:.*|link "(Home|Home renovation|Legacy attic|Kitchen|Cabinets|Work canvas)":|text: Work canvas)$/ },
  { reason: 'Todos named once: “What is coming up” becomes the page (L7-018, Q6 (i))', cell: c => /\/pages\/todos$/.test(c.route ?? ''), line: /^- (region "What is coming up":|heading "What is coming up" \[level=2\]|region "Todos":)$/ },
  { reason: 'Reflections: the page heading is the header’s h1; its h3s become h2s (Q6 (i))', cell: c => /\/pages\/reflections$/.test(c.route ?? ''), line: /^- heading "(Reflections|Write a reflection|About completed work|Journal)" \[level=[23]\]$/ },
  { reason: 'More mirrors the pencil’s two items (decision 3)', cell: c => c.state === 'more', line: /^- menuitem "(Pages of .+…|Add workstream)"$/ },
  { reason: 'Add workstream’s Parent defaults to the open workstream (Q15 (a))', cell: c => c.state === 'work-create', line: /^- (option "[^"]+"( \[selected\])?|paragraph: Inside .+)$/, paired: true },
];
const nav81Compare = (cell, beforeAria, afterAria) => {
  const lab = cell.route === '/prototype/design';
  const [b, a] = [nav81Parts(beforeAria, lab), nav81Parts(afterAria, lab)];
  const out = { failures: [], expected: [], notes: [] };
  const width = cell.viewport?.width ?? Number(cell.id.split('-').at(-1));
  if (!a.nav.length && width === 375 && cell.state !== 'phone-menu') out.notes.push('navigation not rendered (the closed drawer)');
  else if (!a.nav.length) out.failures.push({ cell: cell.id, reason: 'navigation region missing' });
  else if (a.nav.join('\n') === b.nav.join('\n')) out.failures.push({ cell: cell.id, reason: 'navigation region unchanged' });
  if (cell.route?.startsWith('/projects/')) {
    if (!a.header.length) out.notes.push('no project header in this state');
    else if (a.header.join('\n') === b.header.join('\n')) out.failures.push({ cell: cell.id, reason: 'project header unchanged' });
  }
  // The before column's own lift (page settings) now opens outside it: its lines may reappear in the content.
  const moved = new Map(); for (const line of nav81Lines(b.column)) moved.set(line, (moved.get(line) ?? 0) + 1);
  const unexpected = [];
  const diffs = nav81Diff(nav81Lines(b.content), nav81Lines(a.content));
  for (const d of diffs) {
    // A paired rule only moves `[selected]`: the same option must appear with the opposite change.
    const toggled = all => all.some(o => o.change !== d.change && o.count === d.count && o.line.replace(' [selected]', '') === d.line.replace(' [selected]', '') && o.line !== d.line);
    const rule = NAV81_EXPECTED.find(r => r.cell(cell) && r.line.test(d.line) && (!r.paired || !d.line.startsWith('- option ') || toggled(diffs)));
    if (rule) { out.expected.push({ cell: cell.id, reason: rule.reason, ...d }); continue; }
    if (cell.state === 'page-settings' && d.change === 'added' && (moved.get(d.line) ?? 0) >= d.count) { moved.set(d.line, moved.get(d.line) - d.count); out.expected.push({ cell: cell.id, reason: 'the project column’s page settings now open from the pencil', ...d }); continue; }
    unexpected.push(d);
  }
  if (unexpected.length) out.failures.push({ cell: cell.id, reason: 'content census changed', changes: unexpected.slice(0, 40) });
  return out;
};
const nav81Report = [], nav81Census = [], nav81Evidence = [];
/** Applies the region rules to one matrix cell; a missing snapshot is a failure, not a pass. */
const nav81Regions = async (a, b) => {
  if (!a.artifacts.tree || !b.artifacts.tree) { failures.push({ cell: a.id, reason: 'ARIA snapshot missing' }); return; }
  const [was, now] = await Promise.all([readFile(join(beforeDir, b.artifacts.tree), 'utf8'), readFile(join(afterDir, a.artifacts.tree), 'utf8')]);
  const result = nav81Compare(a, was, now);
  failures.push(...result.failures); nav81Census.push(...result.expected);
  if (result.notes.length) nav81Report.push({ cell: a.id, notes: result.notes });
};
await mkdir(output, { recursive: true });
const esc = s => String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('"', '&quot;');
const failures = [], exceptions = [], pairs = [], contrast = [];
if (!before.cells.length || !after.cells.length) failures.push({ reason: 'empty capture matrix' });
for (const side of [before,after]) {
  if (new Set(side.cells.map(c => c.id)).size !== side.cells.length) failures.push({ reason: 'duplicate capture ids', commit:side.commit });
}
// Profile 81.1: no visible text breaks inside a word, in any after cell or in the 320 run captured beside the matrix.
const wordBreaks811 = { cells: 0, after: [], before: [] };
const sweep811 = (cell, layout, was) => {
  wordBreaks811.cells++;
  if (!Array.isArray(layout?.wordBreaks)) return failures.push({ cell: cell.id, reason: 'in-word break sweep missing' });
  for (const hit of layout.wordBreaks) { wordBreaks811.after.push({ cell: cell.id, ...hit }); failures.push({ cell: cell.id, reason: 'in-word break', hit }); }
  for (const hit of was?.wordBreaks ?? []) wordBreaks811.before.push({ cell: cell.id, ...hit });
};
for (const b of before.cells) if (!after.cells.some(a => a.id === b.id)) failures.push({ cell:b.id, reason:'missing after cell' });
for (const a of after.cells) {
  const b = before.cells.find(b => b.id === a.id);
  if (!b || a.status !== 'captured' || b.status !== 'captured') { failures.push({ cell: a.id, reason: 'missing or incomplete evidence' }); continue; }
  const [bl, al] = await Promise.all([read(join(beforeDir, b.artifacts.layout)), read(join(afterDir, a.artifacts.layout))]);
  // Profiles 85.4 and 85.5 sweep the after matrix as well as its 320 run (no in-word break anywhere after RT).
  if (profile === '81.1' || profile === '85.4' || profile === '85.5') sweep811(a, al, bl);
  if((profile==='77' && objectCell(a)) || (profile==='78' && objectCell(a) && !stateExempt(a)) || (profile==='79' && objectCell(a) && !eaExempt(a)) || (profile==='80' && objectCell(a) && !cascadeExempt(a)) || (['82.1','82.2','82.3','83','84','81.1','85.1', '85.2', '85.4', '85.5'].includes(profile) && objectCell(a))) {
    for(const box of bl.planes??[])if(['app-top-bar','app-sidebar','app-project-page-navigation','app-project-header'].includes(box.selector)) {
      const now=al.planes?.find(e=>e.selector===box.selector && e.index===box.index);
      if(!now || ['x','y','width','height'].some(field=>!Number.isFinite(box[field]) || !Number.isFinite(now[field]) || Math.abs(box[field]-now[field])>1))(mustChange(a)&&now?geometryReport:failures).push({cell:a.id,reason:'objects fixed shell plane missing or moved more than 1 px',before:box,after:now});
    }
    if(!Array.isArray(bl.immutable) || !Array.isArray(al.immutable))failures.push({cell:a.id,reason:'objects matrix unchanged-region collector missing'});
    const required=a.state?.startsWith('task-drawer')?'drawer:':a.state==='new-project'?'project-form:':['work-create','section-create','shortcut-picker','page-settings','project-details','archive-confirm','refused'].includes(a.state)?'dialog:':a.state==='remove-feedback'?'toast:':null;
    for(const [phase,layout] of [['before',bl],['after',al]])if(required && !layout.immutable?.some(box=>box.id.startsWith(required)))failures.push({cell:a.id,phase,reason:'objects matrix expected unchanged region missing: '+required});
    for(const box of bl.immutable??[]) {
      const now=al.immutable?.find(e=>e.id===box.id);
      // Profile 85.1 R8: on touch (the 375 cells) a frame's tool row folds into its Section menu.
      if(profile==='85.1' && !now && /^frame:\d+:tool:/.test(box.id) && (a.viewport?.width ?? Number(a.id.split('-').at(-1)))===375 && mustChange(a)) { geometryReport.push({cell:a.id,reason:'touch tool folded into the Section menu (R8)',before:box}); continue; }
      // Profile 85.4: in a May change cell (the open drawer, the sidebar's New project form) a region that went with
      // Calendar's and Search's rows is reported too.
      const shifted=!now || ['x','y','width','height'].some(field=>!Number.isFinite(box[field]) || !Number.isFinite(now[field]) || Math.abs(box[field]-now[field])>1);
      // Profile 85.5: the canvas bar moves the canvas, never a dialog, drawer, toast or form over it.
      if(shifted && profile==='85.5' && lift855(box) && !PANEL_855.has(base855(a))) { failures.push({cell:a.id,reason:'dialog, drawer, toast or form region moved',before:box,after:now}); continue; }
      if(shifted)(mustChange(a)&&(now||profile==='85.4')?geometryReport:failures).push({cell:a.id,reason:'objects matrix unchanged region moved more than 1 px',before:box,after:now});
    }
  }
  if (profile === '81') await nav81Regions(a, b);
  const removedRow = profile === '74' ? removedFeedbackRow(bl, al) : null;
  const label = profile === '78' && objectCell(a) && !stateExempt(a) ? reflectionLabel(bl, al) : null;
  for (const family of ['planes', 'controls', 'scrollRegions']) {
    let old = bl[family], next = al[family];
    if (!old || !next) { failures.push({ cell: a.id, family, reason: 'collector missing' }); continue; }
    // Profile 85.2: at 375 the closed drawer's tree is still in the DOM, so the census measures its controls, and R11,
    // R12 and R16 change exactly those. A held phone cell sets them aside (reported); every other control is gated.
    if (profile === '85.2' && family === 'controls' && !mustChange(a) && /-375$/.test(a.id) && (a.route ?? '').startsWith('/projects/')) {
      const tree = c => /\b(nav-action|tree-link|tree-disclosure)\b/.test(c.class ?? '');
      const [was, now] = [old.filter(tree), next.filter(tree)];
      if (was.length || now.length) exceptions.push({ cell: a.id, family, reason: 'the closed drawer’s tree controls (R11, R12, R16)', before: was.map(c => c.text).join(' · '), after: now.map(c => c.text).join(' · ') });
      old = old.filter(c => !tree(c)); next = next.filter(c => !tree(c));
    }
    // Profile 85.4 (RP): a held workspace-level cell's sidebar, or its closed drawer at 375, loses Calendar and Search,
    // so its tree controls are set aside (reported); every other control is gated.
    if (profile === '85.4' && family === 'controls' && !mustChange(a) && !(a.route ?? '').startsWith('/projects/')) {
      const tree = c => /\b(nav-action|tree-link|tree-disclosure)\b/.test(c.class ?? '');
      const [was, now] = [old.filter(tree), next.filter(tree)];
      if (was.length || now.length) exceptions.push({ cell: a.id, family, reason: 'the closed drawer’s tree controls (RP)', before: was.map(c => c.text).join(' · '), after: now.map(c => c.text).join(' · ') });
      old = old.filter(c => !tree(c)); next = next.filter(c => !tree(c));
    }
    if (removedRow) {
      // The user accepted this on 2026-10-17: the deleted wrapper was never hidden by its `:empty`
      // rule, so the baseline carried a blank row and its grid gap. Put the row back, then gate.
      if (family === 'planes') exceptions.push({ cell: a.id, reason: 'empty header feedback row removed', shift: removedRow.shift });
      next = next.map((box, index) => restoreFeedbackRow(box, old[index], removedRow, family));
    }
    if (profile === '71' && a.route === '/prototype/design' && family === 'controls') {
      // Keep all original controls: shell, header, seven knobs and the live catalogue.
      // This slice inserts eleven knobs and two toggles after the original seven, then
      // appends one Play motion specimen. Any other control addition/removal still fails.
      const headerEnd = old.findIndex(box => box.text === 'Copy CSS') + 2;
      const insertion = headerEnd + 7;
      if (headerEnd < 2 || next.length !== old.length + 14 || next.at(-1)?.text !== 'Play motion') {
        failures.push({ cell:a.id, reason:'Lab control additions differ from the planned eleven knobs, two toggles and motion specimen' });
        continue;
      }
      exceptions.push({ cell:a.id, family, reason:'eleven added Lab knobs, two toggles and Play motion specimen', before:old.length, after:next.length });
      next = [...next.slice(0,insertion), ...next.slice(insertion+13,-1)];
      // The rail hint lost its stale "session-only, like the theme" clause, one line shorter.
      // Only a single uniform y shift of the original seven knobs is accepted for that.
      const shifts = old.slice(headerEnd, insertion).map((box, i) => next[headerEnd + i]?.y - box.y);
      if (shifts.length === 7 && shifts[0] !== 0 && shifts.every(s => Math.abs(s - shifts[0]) <= 0.5)) {
        exceptions.push({ cell:a.id, family, reason:'rail hint shortened by one line; original seven knobs shift uniformly', shift:shifts[0] });
        next = next.map((box, i) => i >= headerEnd && i < insertion ? { ...box, y: box.y - shifts[0] } : box);
      }
    }
    if (['77','78','79'].includes(profile) && a.route==='/prototype/design' && family==='controls') {
      old=old.filter(c=>!labPanels.has(c.panel));next=next.filter(c=>!labPanels.has(c.panel));
      const width=a.viewport?.width??Number(a.id.split('-').at(-1));
      const was=labEntry(labBefore,a.theme,width),now=labEntry(labAfter,a.theme,width);
      next=next.map(c=>{
        const b=was?.panels?.find(p=>p.id===c.panel),n=now?.panels?.find(p=>p.id===c.panel);
        return b&&n?{...c,y:c.y-(n.y-b.y)}:c;
      });
    }
    if(['77','78','79'].includes(profile) && a.route==='/prototype/design' && family==='planes') {
      const width=a.viewport?.width??Number(a.id.split('-').at(-1));
      const was=labEntry(labBefore,a.theme,width),now=labEntry(labAfter,a.theme,width);
      // A plane that names its panel belongs to it; older evidence is placed by where it starts.
      const containing=(box,panels)=>box.panel?panels?.find(p=>p.id===box.panel):panels?.find(p=>['x','y','width','height'].every(field=>Number.isFinite(p[field])) && box.x>=p.x-1 && box.y>=p.y-1 && box.x<p.x+p.width && box.y<p.y+p.height);
      const local=(boxes,evidence)=>boxes.flatMap(box=>{
        const panel=containing(box,evidence?.panels);
        if(!panel)return [box];
        if(labPanels.has(panel.id))return [];
        return [{...box,x:box.x-panel.x,y:box.y-panel.y}];
      });
      for(const box of old) {
        const panel=containing(box,was?.panels);if(!panel || labPanels.has(panel.id))continue;
        const current=now?.panels?.find(p=>p.id===panel.id);
        if(!current || ['x','y','width','height'].some(field=>!Number.isFinite(current[field])) || ['width','height'].some(field=>Math.abs(current[field]-panel[field])>1))failures.push({cell:a.id,reason:'Lab unchanged specimen panel missing or resized',panel:panel.id});
      }
      old=local(old,was);next=local(next,now);
      // Profile 79 adds specimens to section-frame, so a plane's identity is its place in its own
      // panel; a document-wide index would renumber every unchanged panel below it.
      if(profile==='79'){
        const own=boxes=>{const seen=new Map();return boxes.map(box=>{const key=box.selector+'|'+(box.panel??'');const index=seen.get(key)??0;seen.set(key,index+1);return {...box,index};});};
        old=own(old);next=own(next);
      }
    }
    if (profile==='76' && a.route==='/prototype/design' && family==='controls') {
      const isFrame=c=>/^(Move |Collapse |Expand |Rename |Remove section )/.test(c.text??'') || c.panel==='section-frame';
      const knob=next.find(c=>c.id==='design-lab-canvasChromeRestOpacity');
      old=old.filter(c=>!isFrame(c));next=next.filter(c=>!isFrame(c) && c!==knob);
      // Frame headers are intentionally shorter. Only their measured total height change
      // may translate the catalogue below them; control size, x and paint still gate.
      const frames=bl.planes.filter(p=>p.selector==='app-project-section-frame');
      const afterFrames=al.planes.filter(p=>p.selector==='app-project-section-frame');
      if(frames.length && frames.length===afterFrames.length) {
        const delta=afterFrames.reduce((sum,p)=>sum+p.height,0)-frames.reduce((sum,p)=>sum+p.height,0);
        const beforeEnd=Math.max(...frames.map(p=>p.y+p.height));
        const afterEnd=Math.max(...afterFrames.map(p=>p.y+p.height));
        next=next.map((c,i)=>old[i]?.y>=beforeEnd && c.y>=afterEnd ? {...c,y:c.y-delta}:c);
        if(delta)exceptions.push({cell:a.id,family,reason:'catalogue translates by measured section-frame height change',shift:delta});
      }
      // Only the rail rows below the inserted knob shift; catalogue controls retain their boxes.
      if(knob)next=next.map((c,i)=>c.x<knob.x+knob.width && c.y>knob.y && old[i]?.tag===c.tag && old[i]?.text===c.text ? {...c,y:old[i].y}:c);
    }
    if (label) {
      // Content at or below the body moves by exactly the label; a box holding the body grows by it,
      // and a control centred in that box moves by half. The 375 toast-open screen's workspace also
      // keeps Q5's added clearance. Anything else is compared unchanged.
      const by = (was, now, field, shift) => typeof was?.[field] === 'number' && typeof now?.[field] === 'number' && Math.abs(now[field] - was[field] - shift) <= 1;
      const holds = box => box.y < label.top - 1 && box.y + box.height > label.top + 1;
      const grown = (bl.planes ?? []).filter((box, i) => holds(box) && by(box, al.planes?.[i], 'height', label.height));
      const toast = a.state === 'remove-feedback' && (a.viewport?.width ?? Number(a.id.split('-').at(-1))) === 375;
      let moved = 0;
      next = next.map((box, i) => {
        const was = old[i], copy = { ...box };
        if (!was) return box;
        if (family === 'scrollRegions') {
          for (const field of ['height', 'scrollHeight']) {
            const rise = label.height + (toast && field === 'scrollHeight' && was.class === 'workspace' && !by(was, box, field, label.height) ? TOUCH_TOAST_CLEARANCE_RISE : 0);
            if (was.scrollHeight > label.top && by(was, box, field, rise)) { copy[field] -= rise; moved++; }
          }
          return copy;
        }
        const centred = family === 'controls' && grown.some(p => Math.abs(was.y + was.height / 2 - (p.y + p.height / 2)) <= 1);
        if (centred) { if (by(was, box, 'y', label.height / 2)) { copy.y -= label.height / 2; moved++; } }
        else if (was.y >= label.top - 1 && by(was, box, 'y', label.height)) { copy.y -= label.height; moved++; }
        else if (family === 'planes' && holds(was) && by(was, box, 'height', label.height)) { copy.height -= label.height; moved++; }
        return copy;
      });
      if (moved) exceptions.push({ cell: a.id, family, reason: 'Reflection label reflow (Open question 9)', shift: label.height, boxes: moved, ...(toast && family === 'scrollRegions' ? { toastClearance: TOUCH_TOAST_CLEARANCE_RISE } : {}) });
    }
    const changes = [];
    if (old.length !== next.length) changes.push({ reason: 'count', before: old.length, after: next.length });
    old.forEach((box, index) => {
      const other = next[index];
      if (!other) return;
      if (family === 'planes' && (box.selector !== other.selector || box.index !== other.index)) changes.push({ index, reason: 'plane identity' });
      if (profile==='76' && a.route==='/prototype/design' && family==='controls' && ['color','background','border'].some(field=>box[field]!==other[field])) changes.push({index,reason:'Lab control paint changed',text:box.text});
      if (family === 'controls' && box.text !== other.text) {
        if (profile === '79' && !eaExempt(a) && countOnly(box.text, other.text) && inFrame(other, al.planes)) exceptions.push({ cell: a.id, family, reason: 'Task List header count', before: box.text, after: other.text });
        else if (rename822(box.text, other.text)) exceptions.push({ cell: a.id, family, reason: 'Slice 82.2 rename', before: box.text, after: other.text });
        else if (reorder822(box.text, other.text)) exceptions.push({ cell: a.id, family, reason: 'Slice 82.2 tool order (Gate 2)', before: box.text, after: other.text });
        else if (rename823(box.text, other.text)) exceptions.push({ cell: a.id, family, reason: 'Slice 82.3 rename', before: box.text, after: other.text });
        else changes.push({ index, reason: 'control identity', before: box.text, after: other.text });
      }
      for (const field of ['x', 'y', 'width', 'height', 'scrollWidth', 'scrollHeight']) {
        if (typeof box[field] !== 'number') continue;
        if (typeof other[field] !== 'number') { changes.push({ index,field,reason:'missing numeric geometry' }); continue; }
        if (Math.abs(box[field] - other[field]) > 1) {
          const change = { index, field, before: box[field], after: other[field] };
          if (a.route === '/prototype/design' && family === 'scrollRegions' && field === 'scrollHeight' && box.class.includes('workspace')) exceptions.push({ cell:a.id, family, change });
          else if (family === 'controls' && shift822(box, other, field)) exceptions.push({ cell: a.id, family, reason: 'Slice 82.2 history word or selected edge', text: box.text, change });
          else changes.push(change);
        }
      }
    });
    if (profile === '72') {
      // Geometry may move in this slice, but corrupt evidence and a changed set of planes still fail.
      const integrity = changes.filter(change => ['plane identity', 'missing numeric geometry'].includes(change.reason) || (family === 'planes' && change.reason === 'count'));
      if (integrity.length) failures.push({ cell: a.id, family, changes: integrity });
      const intended = changes.filter(change => family === 'controls' && ['control identity', 'count'].includes(change.reason));
      if (intended.length) intendedChanges.push({ cell: a.id, changes: intended });
      const moved = changes.filter(change => !intended.includes(change) && !integrity.includes(change));
      if (moved.length) geometryReport.push({ cell: a.id, family, changes: moved });
    } else if (profile === '77' && objectCell(a)) {
      const fixedPlanes=new Set(['app-top-bar','app-sidebar','app-project-page-navigation','app-project-header']);
      const fixed=family==='planes' ? changes.filter(change=>fixedPlanes.has(old[change.index]?.selector) || change.reason==='missing numeric geometry') : [];
      if(fixed.length)failures.push({cell:a.id,family,changes:fixed});
      if(changes.length>fixed.length)geometryReport.push({cell:a.id,family,changes:changes.filter(c=>!fixed.includes(c))});
    } else if ((profile === '78' && stateExempt(a)) || (profile === '79' && eaExempt(a)) || (profile === '80' && cascadeExempt(a)) || profile === '81' || mustChange(a)) {
      // The matrix cells the slice changes on purpose: movement is reported; corrupt evidence still fails.
      const corrupt = changes.filter(change => change.reason === 'missing numeric geometry');
      if (corrupt.length) failures.push({ cell: a.id, family, changes: corrupt });
      if (changes.length) geometryReport.push({ cell: a.id, family, changes });
    } else if ( (profile === '76' && (chromeCell(a) || (a.route === '/prototype/design' && family !== 'controls'))) || (profile === '73' && liftCell(a)) || (profile === '74' && feedbackCell(a)) || (profile === '75' && placementCell(a))) {
      const corrupt = changes.filter(change => change.reason === 'missing numeric geometry');
      if (corrupt.length) failures.push({ cell: a.id, family, changes: corrupt });
      if (changes.length) geometryReport.push({ cell: a.id, family, changes });
    } else if (profile === '75' && liveRegionRise(changes)) {
      exceptions.push({ cell: a.id, family, reason: 'canvas live region left the grid; content below rises 24 px', changes: changes.length });
    } else if (changes.length) failures.push({ cell: a.id, family, changes });
  }
  if (['73', '74', '75'].includes(profile)) {
    const touch = a.viewport?.width === 375;
    if (touch && al.document > al.viewport + 1) failures.push({ cell: a.id, reason: 'scrolls sideways', document: al.document, viewport: al.viewport });
    for (const [index, region] of (touch ? al.scrollRegions ?? [] : []).entries()) {
      if (region.scrollWidth <= region.width + 1) continue;
      const baseline = bl.scrollRegions?.[index];
      const knownLab = a.route === '/prototype/design' && region.tag === 'MAIN' && region.class === 'workspace'
        && baseline?.tag === region.tag && baseline.class === region.class
        && baseline.width === region.width && region.scrollWidth <= baseline.scrollWidth
        && baseline.scrollWidth > baseline.width + 1;
      if (knownLab) exceptions.push({ cell: a.id, reason: 'Lab workspace phone overflow no wider than the genuine baseline; Lab has no phone layout', baselineScrollWidth: baseline.scrollWidth, region: region.class, width: region.width, scrollWidth: region.scrollWidth });
      else failures.push({ cell: a.id, reason: 'scroll region scrolls sideways', region: region.class, width: region.width, scrollWidth: region.scrollWidth, baseline });
    }
    if (liftCell(a)) {
      const axe = await read(join(afterDir, a.artifacts.axe));
      for (const violation of axe.violations ?? []) {
        if ((['74', '75'].includes(profile) ? ['aria-allowed-role', 'region', 'nested-interactive'] : ['aria-allowed-role', 'aria-required-children', 'aria-dialog-name', 'nested-interactive']).includes(violation.id)) failures.push({ cell: a.id, reason: `axe ${violation.id}`, nodes: violation.nodes.map(node => node.target) });
      }
    }
  }
  if (['72', '76', '77', '78', '79', '80', '81', '82.1', '82.2', '82.3', '83', '84', '81.1', '85.1', '85.2', '85.4', '85.5'].includes(profile)) {
    const touch = (a.viewport?.width ?? Number(a.id.split('-').at(-1))) === 375;
    // Profile 81: the skip link and the drawer's "Close navigation" are visually hidden (1 px) until focused;
    // their focused sizes are the skip-link-focused and drawer-dismiss-focused contexts' (and J3, J7).
    // Profiles 85.2 and 85.4, R22: the date field's native picker is a 1 px input with `tabindex="-1"` and `aria-hidden`, opened only
    // by its "Choose due date" button; it is no target. Each is listed as a census exception, not measured.
    const picker852 = c => ['85.2', '85.4', '85.5'].includes(profile) && /\bdate-field__picker\b/.test(c.class ?? '') && (c.target ?? c).height <= 1 && (c.target ?? c).width <= 1;
    for (const c of al.controls.filter(picker852)) censusExceptions.push({ cell: a.id, reason: 'hidden native date picker', text: c.text, class: c.class, owner: 'slice 85.2 R22 (tabindex -1, aria-hidden; opened by Choose due date)' });
    const product = al.controls.filter(c => c.scope === 'product' && !picker852(c) && !(['81', '82.1', '82.2', '82.3', '83', '84', '81.1', '85.1', '85.2', '85.4', '85.5'].includes(profile) && /\b(skip-link|drawer__dismiss)\b/.test(c.class ?? '') && (c.target ?? c).height <= 1));
    for (const c of product) {
      const box = c.target ?? c;
      const small = touch ? box.height < 44 || box.width < 24 : box.height < 24 || box.width < 24;
      if (!small) continue;
      const entry = { cell: a.id, reason: touch ? 'touch target under 44 px' : 'target under 24 px', text: c.text, class: c.class, width: box.width, height: box.height };
      const exception = exceptionFor(c);
      if (exception) censusExceptions.push({ ...entry, owner: exception.owner });
      else censusFailures.push(entry);
    }
    const distinct = heights => heights.sort((x, y) => x - y).filter((h, i, all) => i === 0 || h - all[i - 1] > 0.5);
    if (!touch) {
      for (const c of product.filter(endAdd855)) censusExceptions.push({ cell: a.id, reason: 'the end Add section matches the picker’s 36 px track', text: c.text, height: c.height, owner: 'slice 85.5: add section A (design review rounds 1–3)' });
      const buttons = distinct(product.filter(c => /(^|\s)button(\s|$)/.test(c.class ?? '') && !/\bbutton--row\b/.test(c.class ?? '') && !endAdd855(c)).map(c => c.height));
      if (buttons.length > 2) censusFailures.push({ cell: a.id, reason: 'more than two button heights', heights: buttons });
      const fields = distinct(product.filter(c => (c.tag === 'select' || (c.tag === 'input' && !['checkbox', 'radio', 'hidden', 'range', 'color', 'file'].includes(c.type))) && /\b(field|select)\b/.test(c.class ?? '')).map(c => c.height));
      if (fields.length > 1) censusFailures.push({ cell: a.id, reason: 'more than one field height', heights: fields });
    }
    if (touch && al.document > al.viewport) censusFailures.push({ cell: a.id, reason: 'scrolls sideways', document: al.document, viewport: al.viewport });
    // The shell scrolls inside its own regions, so the document can fit while a region overflows.
    // Profile 85.4 (RL): the Lab reads at phone width, so its cells join the census; the state page stays exempt.
    for (const region of touch && (!a.route.startsWith('/prototype/') || (['85.4', '85.5'].includes(profile) && a.route === '/prototype/design')) ? al.scrollRegions ?? [] : []) {
      if (region.scrollWidth > region.width + 1) censusFailures.push({ cell: a.id, reason: 'scroll region scrolls sideways', region: region.class, width: region.width, scrollWidth: region.scrollWidth });
    }
    if (a.route === '/prototype/design' && !al.controls.some(c => c.text === 'Primary · Rest')) censusFailures.push({ cell: a.id, reason: 'Lab Controls panel missing' });
    const axe = await read(join(afterDir, a.artifacts.axe));
    for (const v of axe.violations ?? []) {
      if (['select-name', 'aria-progressbar-name', 'button-name'].includes(v.id)) censusFailures.push({ cell: a.id, reason: `axe ${v.id}`, nodes: v.nodes.map(n => n.target) });
      if (v.id === 'target-size') {
        const unlisted = v.nodes.filter(n => !activeExceptions.some(e => e.classes.some(name => n.target.join(' ').includes(name))));
        if (unlisted.length) censusFailures.push({ cell: a.id, reason: 'axe target-size', nodes: unlisted.map(n => n.target) });
      }
    }
  }
  if (profile === '76' && chromeCell(a)) {
    for (const content of bl.sectionContents ?? []) {
      const next = al.sectionContents?.find(c => c.id === content.id);
      if (!next || ['x', 'width'].some(field => Math.abs(next[field] - content[field]) > 1)) failures.push({ cell: a.id, reason: 'section content geometry', before: content, after: next });
    }
    if (!Array.isArray(bl.sectionContents) || !Array.isArray(al.sectionContents)) failures.push({ cell: a.id, reason: 'section content collector missing' });
  }
  if ((profile === '76' && chromeCell(a)) || ['77', '78', '79', '80', '81', '82.1', '82.2', '82.3', '83', '84', '81.1', '85.1', '85.2', '85.4', '85.5'].includes(profile)) {
    const [was, now] = await Promise.all([read(join(beforeDir, b.artifacts.axe)), read(join(afterDir, a.artifacts.axe))]);
    const key = (v, n) => v.id + ':' + (anchorOf(n) ?? n.target?.join(' '));
    const known = new Set((was.violations ?? []).flatMap(v => v.nodes.flatMap(n => [key(v,n), ...(!['77', '78', '79', '80', '81', '82.1', '82.2', '82.3', '83', '84', '81.1', '85.1', '85.2', '85.4', '85.5'].includes(profile) || !structuralAnchor(n) ? [v.id + ':' + n.target?.join(' ')] : [])])));
    for (const violation of now.violations ?? []) if (violation.id !== 'color-contrast') for (const node of violation.nodes) {
      // Profile 81: the Lab's navigation, drawer and breadcrumb specimens repeat the product's labelled landmarks.
      if (profile === '81' && a.route === '/prototype/design' && violation.id === 'landmark-unique' && /\[aria-label="(Workspace|Breadcrumb)"\]/.test(node.target?.join(' ') ?? '')) { exceptions.push({ cell: a.id, reason: 'Lab specimen repeats a product landmark label', target: node.target }); continue; }
      if (!known.has(key(violation,node)) && !known.has(violation.id + ':' + node.target?.join(' '))) failures.push({ cell: a.id, reason: 'new axe node ' + violation.id, target: node.target });
    }
  }
  for (const [phase, dir, cell] of [['before', beforeDir, b], ['after', afterDir, a]]) {
    const axe = await read(join(dir, cell.artifacts.axe));
    contrast.push({ cell: a.id, theme: a.theme, phase,
      violations: axe.violations.filter(v => v.id === 'color-contrast').reduce((n,v) => n + v.nodes.length, 0),
      incomplete: axe.incomplete.filter(v => v.id === 'color-contrast').reduce((n,v) => n + v.nodes.length, 0),
      acceptedExceptions: axe.violations.filter(v => ['serious', 'critical'].includes(v.impact)).map(v => ({ id:v.id, impact:v.impact, nodes:v.nodes.map(n => ({ target:n.target, summary:n.failureSummary })) })),
    });
    await copyFile(join(dir, cell.artifacts.screenshot), join(output, `${phase}-${a.id}.png`));
  }
  pairs.push({ id: a.id, theme: a.theme });
}
if (profile === '81.1') {
  const narrow = afterDir + '-w320';
  const narrowIndex = await read(join(narrow, 'index.json')).catch(() => null);
  if (!narrowIndex?.cells?.length) failures.push({ reason: '320 in-word break sweep missing', dir: narrow });
  const beforeNarrow = await read(join(beforeDir + '-w320', 'index.json')).catch(() => null);
  for (const cell of narrowIndex?.cells ?? []) {
    const was = beforeNarrow?.cells?.find(c => c.id === cell.id);
    sweep811(cell, cell.status === 'captured' ? await read(join(narrow, cell.artifacts.layout)).catch(() => null) : null, was?.status === 'captured' ? await read(join(beforeDir + '-w320', was.artifacts.layout)).catch(() => null) : null);
  }
}
// Profile 81.1: a Must change cell that holds still means the slice's change never reached it.
if (profile === '81.1') for (const p of pairs) if (mustMove811({ id: p.id }) && !geometryReport.some(r => r.cell === p.id)) failures.push({ cell: p.id, reason: 'Must change cell did not move' });
// Profile 85.1: the same for its four moving cells.
if (profile === '85.1') for (const p of pairs) if (mustMove851({ id: p.id }) && !geometryReport.some(r => r.cell === p.id)) failures.push({ cell: p.id, reason: 'Must change cell did not move' });
// Profile 85.2: the same for its moving cells, and Acceptance check 7: no serious or critical axe node in the after
// matrix or in its 320 run (`<after>-w320`, captured beside the matrix).
const axe852 = { matrix: { before: 0, after: 0 }, narrow: { before: 0, after: 0, cells: 0 } };
if (profile === '85.2') {
  for (const p of pairs) if (mustMove852({ id: p.id }) && !geometryReport.some(r => r.cell === p.id)) failures.push({ cell: p.id, reason: 'Must change cell did not move' });
  const grave = axe => (axe?.violations ?? []).filter(v => ['serious', 'critical'].includes(v.impact));
  for (const c of contrast) axe852.matrix[c.phase] += c.acceptedExceptions.reduce((n, v) => n + v.nodes.length, 0);
  for (const c of contrast) if (c.phase === 'after') for (const v of c.acceptedExceptions) failures.push({ cell: c.cell, reason: 'serious or critical axe ' + v.id, nodes: v.nodes.map(n => n.target) });
  for (const [phase, dir] of [['before', beforeDir + '-w320'], ['after', afterDir + '-w320']]) {
    const index = await read(join(dir, 'index.json')).catch(() => null);
    if (!index?.cells?.length) { if (phase === 'after') failures.push({ reason: '320 run missing', dir }); continue; }
    for (const cell of index.cells) {
      if (cell.status !== 'captured') { if (phase === 'after') failures.push({ cell: cell.id, reason: '320 run cell not captured' }); continue; }
      const found = grave(await read(join(dir, cell.artifacts.axe)).catch(() => null));
      axe852.narrow[phase] += found.reduce((n, v) => n + v.nodes.length, 0);
      if (phase === 'after') { axe852.narrow.cells++; for (const v of found) failures.push({ cell: cell.id, reason: '320 run: serious or critical axe ' + v.id, nodes: v.nodes.map(n => n.target) }); }
    }
  }
}
// Profile 85.4: its moving cells must move; the 320 run (`<after>-w320`) is swept for in-word breaks (0 hits, RT), does
// not scroll sideways (RL) and has no serious or critical axe node; and the `task-remove-feedback` surface (`comb/surfaces.json`, RT) pairs with its
// before, which sits in the rig's capture at `<plan-accept>` (`--context-before`, default the before directory).
const surfaces854 = [];
if (profile === '85.4') {
  for (const p of pairs) if (mustMove854({ id: p.id }) && !geometryReport.some(r => r.cell === p.id)) failures.push({ cell: p.id, reason: 'Must change cell did not move' });
  const narrow = afterDir + '-w320', narrowBefore = beforeDir + '-w320';
  const [narrowIndex, beforeNarrow] = await Promise.all([read(join(narrow, 'index.json')).catch(() => null), read(join(narrowBefore, 'index.json')).catch(() => null)]);
  if (!narrowIndex?.cells?.length) failures.push({ reason: '320 run missing', dir: narrow });
  for (const cell of narrowIndex?.cells ?? []) {
    if (cell.status !== 'captured') { failures.push({ cell: cell.id, reason: '320 run cell not captured' }); continue; }
    const was = beforeNarrow?.cells?.find(c => c.id === cell.id);
    const layout = await read(join(narrow, cell.artifacts.layout)).catch(() => null);
    sweep811(cell, layout, was?.status === 'captured' ? await read(join(narrowBefore, was.artifacts.layout)).catch(() => null) : null);
    // The 320 run joins the sideways-scroll census: the page and every scroll region fit 320 px (RL's Lab included).
    if (!(layout?.document <= layout?.viewport)) failures.push({ cell: cell.id, reason: '320 run: scrolls sideways', document: layout?.document, viewport: layout?.viewport });
    for (const region of layout?.scrollRegions ?? []) if (region.scrollWidth > region.width + 1) failures.push({ cell: cell.id, reason: '320 run: scrolls sideways', region: region.class, width: region.width, scrollWidth: region.scrollWidth });
    const axe = await read(join(narrow, cell.artifacts.axe)).catch(() => null);
    for (const v of (axe?.violations ?? []).filter(v => ['serious', 'critical'].includes(v.impact))) failures.push({ cell: cell.id, reason: '320 run: serious or critical axe ' + v.id, nodes: v.nodes.map(n => n.target) });
  }
  const contextBeforeDir = flag('--context-before') === null ? beforeDir : resolve(flag('--context-before'));
  const [now, was] = await Promise.all([join(verificationDir, 'comb/surfaces.json'), join(contextBeforeDir, 'comb/surfaces.json')].map(file => read(file).catch(() => null)));
  if (!now) failures.push({ reason: 'comb/surfaces.json missing', dir: verificationDir });
  if (!was) failures.push({ reason: 'before comb/surfaces.json missing', dir: contextBeforeDir });
  for (const [theme, width] of [['light', 375], ['dark', 375], ['light', 320], ['dark', 320]]) {
    const find = evidence => evidence?.entries?.find(e => e.surface === 'task-remove-feedback' && e.theme === theme && e.width === width);
    const [entry, before] = [find(now), find(was)], cell = `task-remove-feedback|${theme}|${width}`;
    const row = { surface: 'task-remove-feedback', theme, width, before: before?.frames?.[0]?.screenshot ?? null, after: entry?.frames?.[0]?.screenshot ?? null, beforeDir: contextBeforeDir, passed: false };
    surfaces854.push(row);
    if (was && (!before || before.error || !row.before)) failures.push({ cell, reason: 'before surface missing or errored', error: before?.error });
    if (!now) continue;
    if (!entry || entry.error || !row.after) { failures.push({ cell, reason: 'surface missing or errored', error: entry?.error }); continue; }
    const frame = entry.frames[0];
    if (frame.overflow?.document > frame.overflow?.viewport) { failures.push({ cell, reason: 'scrolls sideways', ...frame.overflow }); continue; }
    if (entry.consoleErrors?.length) { failures.push({ cell, reason: 'console errors', consoleErrors: entry.consoleErrors }); continue; }
    const grave = (frame.axe?.violations ?? []).filter(v => ['serious', 'critical'].includes(v.impact));
    if (grave.length) { failures.push({ cell, reason: 'serious or critical axe on the surface', violations: grave.map(v => v.id) }); continue; }
    row.passed = true;
  }
}
// Profile 85.5: its canvas cells at 1440 and 1024 must move; the 320 run is swept for in-word breaks, sideways scroll
// and serious or critical axe, as 85.4's; and the container layout capture (the review stills and the frame strips,
// `container-layout-verification.ts`) is complete with no errored still or strip.
const capture855 = { stills: 0, strips: 0, entries: [], motion: [] };
if (profile === '85.5') {
  for (const p of pairs) if (mustMove855({ id: p.id, route: after.cells.find(c => c.id === p.id)?.route }) && !geometryReport.some(r => r.cell === p.id)) failures.push({ cell: p.id, reason: 'Must change cell did not move' });
  const narrow = afterDir + '-w320', narrowBefore = beforeDir + '-w320';
  const [narrowIndex, beforeNarrow] = await Promise.all([read(join(narrow, 'index.json')).catch(() => null), read(join(narrowBefore, 'index.json')).catch(() => null)]);
  if (!narrowIndex?.cells?.length) failures.push({ reason: '320 run missing', dir: narrow });
  for (const cell of narrowIndex?.cells ?? []) {
    if (cell.status !== 'captured') { failures.push({ cell: cell.id, reason: '320 run cell not captured' }); continue; }
    const was = beforeNarrow?.cells?.find(c => c.id === cell.id);
    const layout = await read(join(narrow, cell.artifacts.layout)).catch(() => null);
    sweep811(cell, layout, was?.status === 'captured' ? await read(join(narrowBefore, was.artifacts.layout)).catch(() => null) : null);
    if (!(layout?.document <= layout?.viewport)) failures.push({ cell: cell.id, reason: '320 run: scrolls sideways', document: layout?.document, viewport: layout?.viewport });
    for (const region of layout?.scrollRegions ?? []) if (region.scrollWidth > region.width + 1) failures.push({ cell: cell.id, reason: '320 run: scrolls sideways', region: region.class, width: region.width, scrollWidth: region.scrollWidth });
    const axe = await read(join(narrow, cell.artifacts.axe)).catch(() => null);
    for (const v of (axe?.violations ?? []).filter(v => ['serious', 'critical'].includes(v.impact))) failures.push({ cell: cell.id, reason: '320 run: serious or critical axe ' + v.id, nodes: v.nodes.map(n => n.target) });
  }
  const stills = await read(join(verificationDir, 'container-layout', 'container-layout.json')).catch(() => null);
  if (!stills) failures.push({ reason: 'container-layout.json missing', dir: join(verificationDir, 'container-layout') });
  else {
    if (stills.complete !== true) failures.push({ reason: 'container layout capture incomplete' });
    capture855.entries = stills.entries ?? [];
    capture855.stills = capture855.entries.length;
    for (const entry of capture855.entries) if (entry.error) failures.push({ reason: 'container layout still errored', file: entry.file, error: entry.error });
  }
  const motion = await read(join(verificationDir, 'container-layout', 'frames', 'strips.json')).catch(() => null);
  if (!motion) failures.push({ reason: 'strips.json missing', dir: join(verificationDir, 'container-layout', 'frames') });
  else {
    capture855.motion = motion.strips ?? [];
    capture855.strips = capture855.motion.length;
    if (!capture855.strips) failures.push({ reason: 'no frame strips' });
    for (const strip of capture855.motion) if (strip.error || (strip.frames?.length ?? 0) < 2) failures.push({ reason: 'strip errored or empty', strip: `${strip.name}-${strip.device?.id}-${strip.theme}`, error: strip.error });
  }
}
// Section chrome owns its runtime evidence; the frozen Depth journey uses retired labels.
const verification = ['76', '77', '78', '79', '80', '81', '82.1', '82.2', '82.3', '83', '84', '81.1', '85.1', '85.2', '85.4', '85.5'].includes(profile) ? { tokens: {} } : await read(join(verificationDir, 'depth-verification.json'));
const optional = path => read(path).catch(error => { if (error.code === 'ENOENT') return null; throw error; });
const lifts = profile === '73' ? await optional(join(verificationDir, 'lifts-verification.json')) : null;
const liftBaseline = profile === '73' ? await optional(join(beforeDir, 'lift-baseline.json')) : null;
const captureProvenance = profile === '73' ? await optional(join(afterDir, 'production-build.json')) : null;
const finalBuild = profile === '73' ? await optional(join(afterDir, 'final-production-build.json')) : null;
const tasks = ['73', '74', '75', '76'].includes(profile) ? await optional(join(afterDir, 'tasks/tasks.json')) : null;
const feedback = profile === '74' ? await optional(join(verificationDir, 'feedback-verification.json')) : null;
const baselineFeedback = profile === '74' ? await optional(join(beforeDir, 'feedback-verification.json')) : null;
const feedbackGroups = [
  { rows: ['remove-listed'], ids: ['W1-036', 'L4-026', 'L6-016', 'W1-037', 'W2-021', 'L1-023'], proof: 'Removal confirms with Undo in the content track.' },
  { rows: ['remove-unlisted'], ids: ['L3-010'], proof: 'Progress removal confirms with Undo.' },
  { rows: ['task-delete'], ids: ['L3-009'], proof: 'Task Delete offers Undo and Open archive.' },
  { rows: ['header-transition'], ids: ['L3-005', 'L6-015'], proof: 'Undo confirms in the toast; timer, replacement and navigation are browser-tested.' },
  { rows: ['cross-owner'], ids: ['W1-013', 'W4-007'], proof: 'Creation names the workstream and offers Undo through its owner history.' },
  { rows: ['todos-complete'], ids: ['L3-020'], proof: 'Complete offers Undo and Open Kitchen.' },
  { rows: ['archive-restore'], ids: ['W1-047', 'W2-029', 'L3-021', 'W4-021'], proof: 'Restore names the destination and offers Go to it.' },
  { rows: ['settings-restore'], ids: ['L4-010'], proof: 'Settings restore names the project and offers Open it.' },
  { rows: ['archive-restore', 'settings-restore'], ids: ['W3-004'], proof: 'Focus logs and browser tests prove first-action focus after Restore.' },
  { rows: ['hidden-archive'], ids: ['W4-020'], proof: 'Hidden Archive remains routable; browser tests verify that opening it writes nothing.' },
];
const feedbackFindings = profile === '74' ? feedbackGroups.flatMap(group => group.ids.map(id => ({ id, rows: group.rows, proof: group.proof }))) : [];
const feedbackVisualPairs = [];
if (profile === '74') {
  const required = [
    ...['dark', 'light'].flatMap(theme => [1440, 375].map(width => ['remove-listed', theme, width, `kitchen-remove-feedback-${theme}-${width}`])),
    ['remove-unlisted', 'dark', 1440], ['task-delete', 'light', 1440],
    ...['dark', 'light'].map(theme => ['header-transition', theme, 1440]),
    ['cross-owner', 'light', 1440], ['todos-complete', 'dark', 1440],
    ...[1440, 375].map(width => ['archive-restore', 'dark', width]),
    ['settings-restore', 'light', 1440], ['hidden-archive', 'light', 1440],
    ...['dark', 'light'].map(theme => ['drawer-toast', theme, 1440]),
  ];
  for (const [row, theme, width, cell] of required) {
    const pairedCell = cell && pairs.some(pair => pair.id === cell);
    const matches = entry => entry.row === row && entry.theme === theme && entry.width === width && entry.screenshot;
    const beforeShot = [...baselineFeedback?.visualFocus ?? [], ...baselineFeedback?.focus ?? []].find(matches)?.screenshot;
    const afterShot = [...feedback?.visualFocus ?? [], ...feedback?.focus ?? []].find(matches)?.screenshot;
    feedbackVisualPairs.push({ row, theme, width, cell: cell ?? null,
      before: pairedCell ? `before-${cell}.png` : beforeShot ? `before-${beforeShot}` : null,
      after: pairedCell ? `after-${cell}.png` : afterShot ?? null,
      status: pairedCell || (beforeShot && afterShot) ? 'paired' : afterShot ? 'after only' : beforeShot ? 'before only' : 'missing before and after' });
  }
}
if (profile === '74') {
  for (const [id, clicks] of [['T05', 2], ['T09', 1]]) {
    const task = tasks?.find(task => task.id === id);
    if (!task || task.status !== 'completed' || task.deadEnds !== 0 || !Number.isFinite(task.clicks) || task.clicks > clicks || task.keystrokes !== 0) failures.push({ reason: 'core task regression', id, task, budget: { clicks, keystrokes: 0 } });
  }
  if (!feedback?.complete) failures.push({ reason: 'feedback-verification.json missing or incomplete; run UX_FEEDBACK=1' });
  for (const theme of ['dark', 'light']) for (const width of [1440, 375]) {
    const entry = feedback?.entries?.find(entry => entry.theme === theme && entry.width === width);
    if (!entry) { failures.push({ reason: 'feedback geometry evidence missing', theme, width }); continue; }
    if (!Number.isFinite(entry.inlineClearance) || entry.inlineClearance < -1 || entry.drawerIntersection !== false || entry.focusedIntersection !== false) failures.push({ reason: 'toast clearance', theme, width, entry });
    if (!Number.isFinite(entry.transient) || entry.transient > 1) failures.push({ reason: 'toast blur budget', theme, width, entry });
    for (const mode of ['forced-colors', 'reduced-transparency']) {
      if (!entry.fallbacks?.some(fallback => fallback.mode === mode && fallback.backdropFilter === 'none')) failures.push({ reason: 'toast solid fallback missing', theme, width, mode });
    }
    if (width === 375 && (!entry.suppression?.hidden || !entry.suppression?.returned)) failures.push({ reason: 'toast phone suppression missing', theme });
  }
  for (const row of ['remove-listed', 'remove-unlisted', 'task-delete', 'project-archive', 'header-transition', 'cross-owner', 'archive-restore', 'todos-complete']) {
    if (!feedback?.focus?.some(entry => entry.row === row && entry.passed)) failures.push({ reason: 'feedback focus evidence missing', row });
  }
}
const placement = profile === '75' ? await optional(join(verificationDir, 'placement-verification.json')) : null;
const baselinePlacement = profile === '75' ? await optional(join(beforeDir, 'placement-verification.json')) : null;
const pre73Placement = profile === '75' && pre73Dir ? await optional(join(pre73Dir, 'placement-verification.json')) : null;
/** Visual acceptance rows: each names its findings; the slice-73 pair takes its "before" from the pre-73 build. */
const placementRows = [
  { row: 'section-create', views: [['dark', 1440], ['light', 375]], findings: 'W1-024, W2-008' },
  { row: 'shortcut-create', views: [['dark', 1440]], findings: 'W3-016, W1-043' },
  { row: 'quick-add-pending', views: [['dark', 1440], ['light', 375]], findings: 'L3-007, L4-004' },
  { row: 'long-list', views: [['dark', 1440]], findings: 'L4-023' },
  { row: 'drawer-save', views: [['dark', 1440]], findings: 'L3-008 (0.15 s after the change)' },
  { row: 'drawer-saved', views: [['dark', 1440]], findings: 'L3-008 (after the response)' },
  { row: 'phone-due-date', views: [['light', 375]], findings: 'W2-018' },
  { row: 'row-failures', views: [['dark', 1440]], findings: 'L4-005' },
  { row: 'permission-failure', views: [['dark', 1440]], findings: 'L4-005' },
  { row: 'empty-project-name', views: [['dark', 1440]], findings: 'L4-024' },
  { row: 'empty-work-name', views: [['dark', 1440]], findings: 'L4-024' },
  { row: 'hold-before', views: [['dark', 1440], ['light', 375]], findings: 'W1-030, W2-010 (first frame)' },
  { row: 'hold-after', views: [['dark', 1440], ['light', 375]], findings: 'W1-030, W2-010 (after two completions)' },
  { row: 'three-quick-adds', views: [['dark', 1440], ['light', 375]], findings: 'W1-026, W3-012, W2-009, W4-008', pre73: true },
];
const placementEntry = (source, row, theme, width) => source?.entries?.find(entry => entry.row === row && entry.theme === theme && entry.width === width);
const placementPairs = profile === '75' ? placementRows.flatMap(({ row, views, findings, pre73 }) => views.map(([theme, width]) => {
  const after = placementEntry(placement, row, theme, width);
  const before = placementEntry(pre73 ? pre73Placement : baselinePlacement, row, theme, width);
  return { row, theme, width, findings, beforeSource: pre73 ? 'pre-73 build' : 'baseline build', beforeDir: pre73 ? pre73Dir : beforeDir, after, before,
    status: after?.screenshot && before?.screenshot ? 'paired' : after?.screenshot ? 'after only' : before?.screenshot ? 'before only' : 'missing before and after' };
})) : [];
if (profile === '75') {
  const task = tasks?.find(task => task.id === 'T03');
  if (!task || task.status !== 'completed' || task.deadEnds !== 0 || !Number.isFinite(task.clicks) || !Number.isFinite(task.keystrokes) || task.clicks > 10 || task.keystrokes > 38) failures.push({ reason: 'core task regression', id: 'T03', task, budget: { clicks: 10, keystrokes: 38 } });
  if (!placement?.complete) failures.push({ reason: 'placement-verification.json missing or incomplete; run UX_PLACEMENT=1' });
  const need = (row, theme, width, test, reason) => {
    const entry = placementEntry(placement, row, theme, width);
    if (!entry) failures.push({ reason: 'placement evidence missing', row, theme, width });
    else if (entry.error || !test(entry)) failures.push({ reason, row, theme, width, entry });
  };
  for (const [theme, width] of [['dark', 1440], ['light', 375]]) {
    need('section-create', theme, width, e => e.focus?.heading && e.focus?.inView, 'created section not revealed with its heading focused');
    need('quick-add-pending', theme, width, e => Number.isFinite(e.worstMs) && e.worstMs < 100, 'pending row later than 100 ms');
    need('hold-before', theme, width, e => Array.isArray(e.deltas) && e.deltas.length === 2 && e.deltas.every(delta => Math.abs(delta) <= 1) && e.scrollTop > 0, 'working list moved more than 1 px');
    need('three-quick-adds', theme, width, e => e.drawerOpen === false && e.fieldFocused === true, 'quick-adds opened the drawer or lost the field');
  }
  need('shortcut-create', 'dark', 1440, e => e.focus?.heading && e.focus?.inView, 'created shortcut not revealed with its heading focused');
  need('long-list', 'dark', 1440, e => e.rowInView && e.fieldInView && e.fieldFocused, 'long-list add lost the row or the field');
  need('drawer-save', 'dark', 1440, e => Number.isFinite(e.savingMs) && e.savingMs < 100 && Number.isFinite(e.rowMs) && e.rowMs < 100, 'drawer edit not shown within 100 ms');
  need('drawer-saved', 'dark', 1440, e => e.statusAfter?.trim() === 'Saved', 'drawer did not say Saved');
  need('phone-due-date', 'light', 375, e => !/Overdue/.test(e.statusAfter ?? 'Overdue') && e.fieldStatus?.trim() === 'Saved', 'due-date edit still Overdue or unsaved');
  need('row-failures', 'dark', 1440, e => e.rowErrors === 2 && e.sectionBanner === 0, 'row failures not on their rows');
  need('permission-failure', 'dark', 1440, e => e.inCard === 1 && e.pageAlert === 0, 'permission failure not in its card');
  for (const row of ['empty-project-name', 'empty-work-name']) need(row, 'dark', 1440, e => e.message?.trim() === 'Enter a name.', 'blank name not refused on the field');
}
if (profile === '73') {
  for (const [id, clicks, keystrokes] of [['T03', 10, 38], ['T04', 1, 0], ['T08', 3, 0]]) {
    const task = tasks?.find(task => task.id === id);
    if (!task || task.status !== 'completed' || task.deadEnds !== 0 || !Number.isFinite(task.clicks) || !Number.isFinite(task.keystrokes) || task.clicks > clicks || task.keystrokes > keystrokes) failures.push({ reason: 'core task regression', id, task, budget: { clicks, keystrokes } });
  }
}
if (profile === '73' && !lifts) failures.push({ reason: 'lifts-verification.json missing; run UX_LIFTS=1' });
if (profile === '73' && lifts) {
  if (!liftBaseline?.complete || liftBaseline.commit !== before.commit) failures.push({ reason: 'genuine before persistent-blur evidence missing' });
  if (!lifts.complete) failures.push({ reason: 'incomplete lift evidence' });
  for (const theme of ['dark', 'light']) for (const finding of ['W3-003', 'W3-005', 'W3-006', 'L5-009', 'L5-010']) {
    if (!lifts.focus?.some(entry => entry.theme === theme && entry.passed && entry.findings?.includes(finding))) failures.push({ reason: 'focus evidence missing', theme, finding });
  }
  for (const theme of ['dark', 'light']) for (const kind of ['side', 'sheet', 'menu', 'popover', 'details', 'confirm']) {
    const entry = lifts.lifts?.find(entry => entry.theme === theme && entry.kind === kind);
    if (!entry) { failures.push({ reason: 'incomplete lift evidence', theme, kind }); continue; }
    const baseline = liftBaseline?.layers?.find(layer => layer.theme === theme && layer.width === (kind === 'sheet' ? 375 : 1440));
    if (!baseline || !Number.isFinite(baseline.persistent) || entry.persistentBefore > baseline.persistent || entry.persistent > baseline.persistent) failures.push({ reason: 'persistent blur exceeds genuine before or baseline measurement is missing', theme, kind, baseline, closedAfter: entry.persistentBefore, openAfter: entry.persistent });
    if (!Number.isFinite(entry.transient) || !Number.isFinite(entry.persistent) || !Number.isFinite(entry.persistentBefore) || entry.transient > 1 || entry.persistent > entry.persistentBefore) failures.push({ reason: 'lift adds blur layers or its measurement is missing', theme, kind });
    for (const mode of ['forced-colors', 'reduced-transparency']) {
      const fallback = entry.fallbacks?.find(fallback => fallback.mode === mode);
      if (!fallback || fallback.backdropFilter !== 'none') failures.push({ reason: 'lift solid fallback missing', theme, kind, mode });
    }
  }
}
const chrome = profile === '76' ? await optional(join(verificationDir, 'chrome-verification.json')) : null;
const chromeBefore = profile === '76' ? await optional(join(beforeDir, 'chrome-verification.json')) : null;
if(profile==='76') {
  if(!chromeBefore?.complete || chromeBefore.entries?.length!==12)failures.push({reason:'chrome baseline runtime missing or incomplete'});
  for(const entry of chromeBefore?.entries??[]) {
    const fields=['screenshot','hitScreenshot','restHitScreenshot'];if(entry.project==='project-kitchen'&&entry.layout!=='grid')fields.push('pendingScreenshot');
    if(entry.error || fields.some(field=>typeof entry[field]!=='string') || !entry.tabWalk?.length || !entry.rest?.frames?.length || ['restHitMap','activeHitMap'].some(field=>!entry[field]?.length || entry[field].some(mark=>mark.points?.length!==9)))failures.push({reason:'chrome baseline measurement or visual incomplete',project:entry.project,theme:entry.theme,width:entry.width});
  }
}
if (profile === '76' && (!chrome?.complete || !chrome.entries?.length || chrome.entries.some(e => e.error || !e.rest || !e.tabWalk))) failures.push({ reason: 'chrome-verification.json missing or incomplete' });
if (profile === '76' && chrome?.complete) {
  for (const project of ['project-kitchen','project-client-migration','project-renovation/pages/home']) for(const [theme,width] of [['dark',1440],['light',1440],['light',375]]) {
    const entry=chrome.entries?.find(e=>e.project===project && e.theme===theme && e.width===width && e.layout!=='grid');
    if(!entry)failures.push({reason:'chrome runtime context missing',project,theme,width});
  }
  for(const [theme,width] of [['dark',1440],['light',1440],['light',375]]) {
    if(!chrome.entries?.some(e=>e.project==='project-kitchen' && e.layout==='grid' && e.theme===theme && e.width===width))failures.push({reason:'chrome grid runtime context missing',theme,width});
  }
  for(const entry of chrome.entries??[]) {
    const fail=reason=>failures.push({reason,project:entry.project,theme:entry.theme,width:entry.width,layout:entry.layout});
    for(const field of ['screenshot','hitScreenshot','restHitScreenshot'])if(typeof entry[field]!=='string')fail('chrome visual evidence missing '+field);
    if(typeof entry.aria!=='string' || !entry.aria.trim())fail('chrome ARIA snapshot missing');
    const rest=entry.rest, token=Number(rest?.restToken);
    if(!Number.isFinite(token)||token<=0||token>=1||!rest?.frames?.length||!rest?.marks?.length||!rest?.add?.length)fail('chrome rest measurement incomplete');
    if((rest?.marks??[]).some(mark=>!Number.isFinite(mark.opacity)||Math.abs(mark.opacity-token)>.001))fail('chrome rest mark opacity');
    for(const frame of rest?.frames??[]) {
      if(!frame.heading || frame.headingButton!==null)fail('chrome heading name');
      if(frame.titleOffset!==null && (!Number.isFinite(frame.titleOffset)||Math.abs(frame.titleOffset)>1))fail('chrome title alignment');
      if(!frame.tools?.length || frame.tools.some(t=>!Number.isFinite(t.opacity)||Math.abs(t.opacity-token)>.001))fail('chrome rest tool opacity');
    }
    for(const state of ['restHitMap','activeHitMap']) {
      if(!entry[state]?.length || entry[state].some(mark=>mark.points?.length!==9 || mark.points.some(p=>p.hit!==true)))fail('chrome insertion hit map '+state);
    }
    if(!entry.tabWalk?.length)fail('chrome Tab walk missing');
    for(const id of new Set((entry.tabWalk??[]).map(stop=>stop.section).filter(Boolean))) {
      const stops=entry.tabWalk.filter(stop=>stop.section===id && stop.kind!=='gap'),first=stops.findIndex(stop=>stop.content);
      if(stops.filter(stop=>!stop.content).length>3 || (first>=0 && stops.slice(0,first).filter(stop=>!stop.content).length>2))fail('chrome Tab stop budget');
    }
    if(entry.project==='project-kitchen' && entry.layout!=='grid') {
      if(typeof entry.pendingScreenshot!=='string')fail('chrome collapse100ms visual missing');
      if(entry.collapse?.runs?.length!==5 || !Number.isFinite(entry.collapse.worstMs) || entry.collapse.worstMs>=100 || entry.collapse.runs.some(n=>!Number.isFinite(n)||n>=100))fail('chrome collapse latency missing or over100ms');
    }
    if(entry.layout==='grid' && entry.width===1440 && (!entry.resize || entry.resize.width<24 || entry.resize.inside?.length!==4 || !entry.resize.inside.every(Boolean) || !entry.resize.gap?.length || !entry.resize.gap.every(Boolean)))fail('chrome resize midline measurement');
  }
}
if (profile === '76') for (const [id,clicks,keystrokes] of [['T03',10,38],['T05',2,0],['T06',2,16]]) {
  const task=tasks?.find(t=>t.id===id);
  if (!task || task.status!=='completed' || !Number.isFinite(task.clicks) || !Number.isFinite(task.keystrokes) || task.deadEnds!==0 || task.clicks>clicks || task.keystrokes>keystrokes) failures.push({reason:'chrome core task cost or completion',id,task});
}

// Slice 77 measures each list independently; missing groups are missing evidence, not zero spread.
const objects = objectEvidence;
const objectsBefore = objectBaseline;
const objectVisualRows=['timeline','timeline-busy','todos','task-list','shortcut','shortcut-empty','picker-preview','drag','archived-projects','archived-projects-root','progress','reflections','lab','dashboard-owner',...['overdue-chaos','busy-week','nested-projects','agent-heavy'].flatMap(seed=>['user-demo','user-alex','user-sam'].map(persona=>'dashboard-'+seed+'-'+persona))];
const objectVisualPairs=profile==='77'?objectVisualRows.flatMap(row=>['dark','light'].flatMap(theme=>(row.startsWith('dashboard-')&&row!=='dashboard-owner'?[1440,1024,375]:[1440,375]).map(width=>{
  const before=objectsBefore?.entries?.find(e=>e.row===row&&e.theme===theme&&e.width===width), after=objects?.entries?.find(e=>e.row===row&&e.theme===theme&&e.width===width);
  const present=e=>e && !e.error && e.screenshot && e.aria;
  return {row,theme,width,status:present(before)&&present(after)?'paired':present(before)?'before only':present(after)?'after only':'missing before and after'};
}))):[];
if (profile === '77') {
  for(const pair of objectVisualPairs)if(pair.status!=='paired')failures.push({reason:'objects visual evidence missing',...pair});
  for(const entry of objects?.entries??[]) {
    const was=objectsBefore?.entries?.find(e=>e.row===entry.row && e.theme===entry.theme && e.width===entry.width);
    const fail=reason=>failures.push({reason,row:entry.row,theme:entry.theme,width:entry.width});
    if(!Array.isArray(was?.controls) || !Array.isArray(entry.controls))fail('objects runtime control collector missing');
    if(!Array.isArray(was?.axe?.violations) || !Array.isArray(entry.axe?.violations))fail('objects runtime axe collector missing');
    const touch=entry.width===375,product=(entry.controls??[]).filter(c=>c.scope==='product');
    for(const c of product) {
      const box=c.target??c;
      if(!(touch ? box.height<44 || box.width<24 : box.height<24 || box.width<24))continue;
      const detail={cell:'objects:'+entry.row,theme:entry.theme,width:entry.width,reason:touch?'touch target under 44 px':'target under 24 px',text:c.text,class:c.class,targetWidth:box.width,targetHeight:box.height};
      const exception=exceptionFor(c);
      if(exception)censusExceptions.push({...detail,owner:exception.owner});else censusFailures.push(detail);
    }
    if(!touch) {
      const distinct=heights=>heights.sort((a,b)=>a-b).filter((h,i,all)=>i===0 || h-all[i-1]>0.5);
      const buttons=distinct(product.filter(c=>/(^|\s)button(\s|$)/.test(c.class??'') && !/\bbutton--row\b/.test(c.class??'')).map(c=>c.height));
      if(buttons.length>2)fail('objects runtime more than two button heights');
      const fields=distinct(product.filter(c=>(c.tag==='select' || (c.tag==='input' && !['checkbox','radio','hidden','range','color','file'].includes(c.type))) && /\b(field|select)\b/.test(c.class??'')).map(c=>c.height));
      if(fields.length>1)fail('objects runtime more than one field height');
    }
    const nodeKey=(v,n)=>v.id+':'+(n.stableAnchor??n.target?.join(' '));
    const known=new Set((was?.axe?.violations??[]).flatMap(v=>v.nodes.flatMap(n=>[nodeKey(v,n),...(structuralAnchor(n)?[]:[v.id+':'+n.target?.join(' ')])])));
    for(const violation of entry.axe?.violations??[]) {
      if(['select-name','aria-progressbar-name','button-name'].includes(violation.id))fail('objects runtime axe '+violation.id);
      if(violation.id==='target-size' && violation.nodes.some(n=>!activeExceptions.some(e=>e.classes.some(name=>n.target.join(' ').includes(name)))))fail('objects runtime axe target-size');
      if(violation.id!=='color-contrast')for(const node of violation.nodes)if(!known.has(nodeKey(violation,node)) && !known.has(violation.id+':'+node.target?.join(' ')))fail('objects runtime new axe node '+violation.id);
    }
    if(!was?.immutable?.length || !entry.immutable?.length)fail('objects unchanged-region evidence missing');
    // Dashboard-owner deliberately navigates to another route only after implementation.
    if(entry.row!=='dashboard-owner')for(const box of was?.immutable??[]) {
      let previous=box,now=entry.immutable?.find(n=>n.id===box.id);
      // The Lab embeds live sidebars and a contained drawer below changing row panels.
      // Their observed containing panel may translate; their local geometry still gates.
      if(entry.row==='lab' && (/^app-sidebar:[1-9]\d*$/.test(box.id) || box.id.startsWith('[data-task-drawer]:'))) {
        const panel=was.panels?.find(p=>['x','y','width','height'].every(field=>Number.isFinite(p[field])) && box.x>=p.x-1 && box.y>=p.y-1 && box.x<p.x+p.width && box.y<p.y+p.height);
        if(panel) {
          const current=entry.panels?.find(p=>p.id===panel.id);
          if(!current || ['x','y','width','height'].some(field=>!Number.isFinite(current[field])) || ['width','height'].some(field=>Math.abs(current[field]-panel[field])>1))fail('objects Lab specimen panel missing or resized: '+panel.id);
          else {
            previous={...box,x:box.x-panel.x,y:box.y-panel.y};
            if(now)now={...now,x:now.x-current.x,y:now.y-current.y};
          }
        }
      }
      if(!now || ['x','y','width','height'].some(field=>!Number.isFinite(previous[field]) || !Number.isFinite(now[field]) || Math.abs(previous[field]-now[field])>1))fail('objects unchanged region moved more than 1 px: '+box.id);
    }
    if(entry.row==='dashboard-owner' && (entry.ownerAvailable!==true || entry.ownerFocused!==true))fail('objects dashboard owner target missing');
    if(entry.row==='drag' && entry.width===1440 && entry.dragging!==true)fail('objects drag visual is not mid-drag');
  }
  for (const [phase, evidence] of [['before', objectsBefore], ['after', objects]]) {
    if (!evidence?.complete || !evidence.entries?.length) failures.push({reason:'objects-verification.json missing or incomplete',phase});
    for(const entry of evidence?.entries??[])if(['timeline','timeline-busy','task-list','shortcut','progress','reflections'].includes(entry.row)) {
      const target=entry.screenshotTarget;
      if(target?.visible!==true || !target.selector || !target.box || ['x','y','width','height'].some(field=>!Number.isFinite(target.box[field])) || target.box.width<=0 || target.box.height<=0)failures.push({reason:'objects screenshot target visibility evidence missing',phase,row:entry.row,theme:entry.theme,width:entry.width});
      else {
        // The collector asserts 95% in view; the gate rechecks the recorded box against the capture viewport.
        const {x,y,width,height}=target.box, viewportHeight=entry.width===375?812:900;
        const inside=Math.max(0,Math.min(x+width,entry.width)-Math.max(x,0))*Math.max(0,Math.min(y+height,viewportHeight)-Math.max(y,0));
        if(inside<width*height*0.95)failures.push({reason:'objects screenshot target outside the viewport',phase,row:entry.row,theme:entry.theme,width:entry.width,box:target.box});
      }
    }
    for(const entry of evidence?.entries??[])if(entry.row==='dashboard-owner' && (!entry.hoverScreenshot || !entry.focusScreenshot))failures.push({reason:'objects dashboard hover/focus visual missing',phase,theme:entry.theme,width:entry.width});
    for (const row of ['timeline','timeline-busy','todos']) for (const theme of ['dark','light']) for (const width of [1440,375]) {
      const entry=evidence?.entries?.find(e=>e.row===row && e.theme===theme && e.width===width);
      if (!entry || entry.error || !entry.groups?.length || !entry.screenshot || !entry.aria) { failures.push({reason:'objects title evidence missing',phase,row,theme,width});continue; }
      for (const group of entry.groups) {
        if (!group.titles?.length || group.titles.some(x=>!Number.isFinite(x))) failures.push({reason:'objects title measurement missing',phase,row,theme,width});
        else if (phase==='after' && Math.max(...group.titles)-Math.min(...group.titles)>1) failures.push({reason:'objects title alignment exceeds 1 px',row,theme,width,group});
      }
    }
  }
  for (const id of [...Array.from({length:9},(_,i)=>'T'+String(i+1).padStart(2,'0')),'T11']) {
    const was=objectsBefore?.tasks?.find(t=>t.id===id), now=objects?.tasks?.find(t=>t.id===id);
    const complete=t=>t && t.status==='completed' && t.deadEnds===0 && Number.isFinite(t.clicks) && Number.isFinite(t.keystrokes);
    const deadBefore=was?.status==='blocked' && Number.isFinite(was.deadEnds) && was.deadEnds>0 && Number.isFinite(was.clicks) && Number.isFinite(was.keystrokes);
    if (!was || !complete(now) || (id==='T11' && !complete(was) && !deadBefore) || (id!=='T11' && !complete(was)) || (complete(was) && (now.clicks>was.clicks || now.keystrokes>was.keystrokes)) || (id==='T11' && complete(was) && now.clicks>=was.clicks)) failures.push({reason:'objects core task regression or missing evidence',id,before:was,after:now});
  }
}

// Slice 78: every Done when rule against every row of the context table, in every captured view.
const STATE_CAPTURE_SCOPE = ['dashboard-me-failing', 'dashboard-real-ai', 'sidebar-loading', 'sidebar-failed', 'project-read-failing', 'project-unavailable-alex',
  'kitchen-sections-failing', 'kitchen-shortcuts-failing', 'kitchen-bodies-failing', 'kitchen-reflection-create-failing', 'kitchen-reflection-edit-failing',
  'kitchen-section-create-failing', 'kitchen-tasks-lifted', 'todos-failing', 'reflections-page-failing', 'archive-failing', 'archived-projects-failing',
  'agents-failing', 'picker-discovery-failing', 'todos-stale', 'archive-restore-failing', 'archive-restore-unrefreshed', 'archive-stale',
  'archived-projects-stale', 'kitchen-progress-formula-failing', 'write-task-complete', 'write-drawer-field', 'write-quick-add',
  'write-section-removal-toast', 'markdown-save-failing', 'pin-todos-below', 'pin-tasklist-above', 'pin-section-collapse', 'pin-shortcut-collapse',
  'pin-tall-tasklist-banner', 'header-progress-empty-project', 'header-progress-failing', 'header-progress-legacy', 'not-found', 'kitchen-loading',
  'header-progress-pending'];
const STATE_VIEWS = [['dark', 1440], ['dark', 375], ['light', 1440], ['light', 375]];
const RECOVERY_NAMES = { 'try-again': 'Try again', 'go-home': 'Go to Home', 'retry-refresh': 'Retry refresh', reload: 'Reload page' };
/** What each pinned context must have on screen for its pin to prove clearance (Capture scope). */
const PIN_CLEARANCE = { 'pin-todos-below': 'toast', 'pin-tasklist-above': 'sticky' };
/** The plan's Visual acceptance table, one pair per row and view. */
const STATE_VISUAL_PAIRS = [
  ['sidebar-loading', 'dark', 1440, 'L4-001'], ['sidebar-loading', 'light', 375, 'L4-001'], ['dashboard-me-failing', 'dark', 1440, 'L4-002'],
  ['kitchen-bodies-failing', 'dark', 1440, 'L4-002, L4-003'], ['kitchen-bodies-failing', 'light', 375, 'L4-002, L4-003'], ['kitchen-shortcuts-failing', 'light', 1440, 'L4-002'],
  ['kitchen-tasks-lifted', 'light', 1440, 'L4-027'], ['dashboard-real-ai', 'dark', 1440, 'L4-022'], ['dashboard-real-ai', 'light', 375, 'L4-022'],
  ['project-unavailable-alex', 'light', 1440, 'W4-024, L4-014'], ['not-found', 'light', 1440, 'L4-014'], ['not-found', 'dark', 375, 'L4-014'],
  ['lab', 'dark', 1440, 'L4-018, L6-003'], ['markdown-save-failing', 'dark', 1440, 'L4-018'], ['write-task-complete', 'light', 1440, 'L6-003'],
  ['write-section-removal-toast', 'light', 1440, 'L6-003'], ['pin-todos-below', 'dark', 1440, "slice 75's open question"], ['pin-todos-below', 'light', 375, "slice 75's open question"],
  ['header-progress-empty-project', 'dark', 1440, 'L4-017'], ['header-progress-failing', 'dark', 1440, 'L4-017'], ['header-progress-legacy', 'light', 1440, 'L4-017'],
  ['archive-failing', 'light', 1440, 'L4-002'], ['archived-projects-failing', 'light', 1440, 'L4-002'], ['agents-failing', 'light', 1440, 'L4-002'],
];
const isBox = b => !!b && ['x', 'y', 'width', 'height'].every(k => Number.isFinite(b[k]));
const within = (b, o, tol = 1) => b.x >= o.x - tol && b.y >= o.y - tol && b.x + b.width <= o.x + o.width + tol && b.y + b.height <= o.y + o.height + tol;
const overlaps = (a, b) => a.x < b.x + b.width && b.x < a.x + a.width && a.y < b.y + b.height && b.y < a.y + a.height;
const targetOk = (b, touch) => isBox(b) && b.width >= 24 && b.height >= (touch ? 44 : 24);
/**
 * The clear port, recomputed from raw geometry rather than trusted from the app: the scroll port's
 * client box, below any stuck `[data-pin-clearance]` control and above an open toast. Null when
 * any of that geometry is missing, which fails rather than passes.
 */
function clearPort(frame) {
  const port = frame?.scrollPort?.client;
  if (!isBox(port) || !isBox(frame.track) || !Array.isArray(frame.sticky) || frame.sticky.some(s => !isBox(s?.box)) || !('toast' in frame) || (frame.toast !== null && !isBox(frame.toast))) return null;
  const stuck = frame.sticky.map(s => s.box).filter(b => b.height > 0 && b.y <= port.y + 1 && b.y + b.height > port.y);
  const top = Math.max(port.y, ...stuck.map(b => b.y + b.height));
  const toast = frame.toast && frame.toast.height > 0 && frame.toast.y < port.y + port.height && frame.toast.y + frame.toast.height > port.y ? frame.toast : null;
  return { port, track: frame.track, top, bottom: toast ? Math.min(port.y + port.height, toast.y) : port.y + port.height, stuck, toast };
}
/**
 * The full census and the new-axe-node rule on one runtime entry, as profile 77 runs them on its
 * runtime entries. `was` is the context's own before entry; `baseline` is the before evidence.
 */
function runtimeGate(e, was, baseline, at, fail, label, { idAnywhere = false } = {}) {
  const { context, theme, width } = at, touch = width === 375;
  // A state's before often rendered the same route another way (a whole-page loading line, a false
  // empty), so a node is new only when no before state on this route, theme and width had it.
  // The state's own before is always known. When the rig created the project it shows, the two
  // routes differ only by that generated id, which the after's node keys are read back through.
  const view = (baseline?.entries ?? []).filter(x => x.theme === theme && x.width === width && (x.route === e.route || x === was));
  // Profile 79's rig-made project also shows under `/pages/…`, so its id is read from anywhere in the route.
  const idOf = route => typeof route !== 'string' ? null : idAnywhere ? route.match(/project-[0-9a-f]{8}(?![\w-])/)?.[0] ?? route.split('/').at(-1) : route.split('/').at(-1);
  const [nowId, wasId] = [e.route, was?.route].map(idOf);
  const regenerated = was && nowId && wasId && nowId !== wasId && /^project-[0-9a-f]{8}$/.test(nowId) && /^project-[0-9a-f]{8}$/.test(wasId);
  const asBefore = key => regenerated ? key.replaceAll(nowId, wasId) : key;
  // The full census and the new-axe-node rule, as profile 77 runs them on its runtime entries.
  if (!Array.isArray(e.controls) || !Array.isArray(e.axe?.violations) || !Array.isArray(was?.axe?.violations)) fail('runtime control or axe collector missing', at);
  for (const c of (e.controls ?? []).filter(c => c.scope === 'product')) {
    const box = c.target ?? c;
    if (!(touch ? box.height < 44 || box.width < 24 : box.height < 24 || box.width < 24)) continue;
    const detail = { cell: label + ':' + context, theme, width, reason: touch ? 'touch target under 44 px' : 'target under 24 px', text: c.text, class: c.class, targetWidth: box.width, targetHeight: box.height };
    const exception = exceptionFor(c);
    if (exception) censusExceptions.push({ ...detail, owner: exception.owner }); else censusFailures.push(detail);
  }
  const nodeKey = (v, n) => v.id + ':' + (anchorOf(n) ?? n.target?.join(' '));
  const known = new Set(view.flatMap(x => x.axe?.violations ?? []).flatMap(v => v.nodes.flatMap(n => [nodeKey(v, n), ...(structuralAnchor(n) ? [] : [v.id + ':' + n.target?.join(' ')])])));
  for (const violation of e.axe?.violations ?? []) {
    if (['select-name', 'aria-progressbar-name', 'button-name'].includes(violation.id)) fail('runtime axe ' + violation.id, at);
    if (violation.id !== 'color-contrast') for (const node of violation.nodes) if (!known.has(asBefore(nodeKey(violation, node))) && !known.has(asBefore(violation.id + ':' + node.target?.join(' ')))) fail('runtime new axe node ' + violation.id, { ...at, target: node.target });
  }
}
const stateChecks = [];
let stateHooks = null;
async function webHook(hook) {
  if (!stateHooks) {
    // `UX_WEB_SRC` points the pin at another tree; the tests use it to prove a missing hook fails.
    const root = process.env.UX_WEB_SRC ? pathToFileURL(resolve(process.env.UX_WEB_SRC) + '/') : new URL('../../../../apps/web/src/', import.meta.url);
    const files = (await readdir(root, { recursive: true })).filter(f => /\.(html|ts)$/.test(f) && !/\.(spec|stories)\.ts$/.test(f));
    stateHooks = (await Promise.all(files.map(f => readFile(new URL(f, root), 'utf8')))).join('\n');
  }
  return new RegExp(`(?<![\\w-])${hook.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(stateHooks);
}
const stateVisualPairs = profile === '78' ? STATE_VISUAL_PAIRS.map(([context, theme, width, findings]) => {
  const find = evidence => evidence?.entries?.find(e => e.context === context && e.theme === theme && e.width === width);
  const present = e => e && !e.error && e.screenshot;
  const [was, now] = [find(stateBaseline), find(stateEvidence)];
  return { context, theme, width, findings, before: was?.screenshot ?? null, after: now?.screenshot ?? null, status: present(was) && present(now) ? 'paired' : present(was) ? 'before only' : present(now) ? 'after only' : 'missing before and after' };
}) : [];
if (profile === '78') {
  const fail = (reason, detail = {}) => failures.push({ reason: 'states: ' + reason, ...detail });
  for (const [phase, evidence] of [['before', stateBaseline], ['after', stateEvidence]]) if (!evidence?.complete || !evidence.entries?.length) fail('states-verification.json missing or incomplete', { phase });
  for (const pair of stateVisualPairs) if (pair.status !== 'paired') fail('visual acceptance pair missing', pair);
  const rows = Array.isArray(stateEvidence?.rows) ? stateEvidence.rows : [];
  for (const context of STATE_CAPTURE_SCOPE) if (!rows.some(r => r.context === context)) fail('Capture scope context has no table row', { context });
  for (const r of rows) {
    if (!['read', 'write', 'stale', 'loading', 'pending', 'settled'].includes(r.kind) || !Object.keys(RECOVERY_NAMES).concat('none').includes(r.recovery) || typeof r.details !== 'boolean' || ![null, 'top', 'bottom'].includes(r.pinned ?? null) || typeof r.region !== 'string')
      fail('invalid context table row', { row: r });
    if (r.emptyHook != null && (!/^data-[\w-]+-empty$|^data-empty-canvas$/.test(r.emptyHook) || !await webHook(r.emptyHook))) fail('row empty hook not found in the web source', { context: r.context, emptyHook: r.emptyHook });
    if (r.kind === 'pending' && !r.text) fail('pending row without its declared text', { context: r.context });
    // A settled row is a correct non-failure answer ("No tasks to measure"): no recovery, no Details.
    if (r.kind === 'settled' && (r.recovery !== 'none' || r.details)) fail('settled row declaring a recovery or Details', { row: r });
  }
  // Section and shortcut frames with rows of their own: their empty hooks are theirs to judge.
  const ownedFrames = new Set(rows.map(r => r.region).filter(region => /^\[data-(section|shortcut)-id=/.test(region)));
  for (const context of [...STATE_CAPTURE_SCOPE, 'lab']) for (const [theme, width] of STATE_VIEWS) {
    const e = stateEvidence?.entries?.find(x => x.context === context && x.theme === theme && x.width === width);
    const at = { context, theme, width }, touch = width === 375;
    if (!e || e.error) { fail('context not captured', { ...at, error: e?.error ?? null }); continue; }
    const was = stateBaseline?.entries?.find(x => x.context === context && x.theme === theme && x.width === width);
    runtimeGate(e, was, stateBaseline, at, fail, 'states');
    if (context === 'lab') {
      // The panel-relative Lab gate reads these boxes; an unchanged panel may move, never resize.
      const valid = panels => Array.isArray(panels) && panels.length > 0 && panels.every(p => p.id && isBox(p));
      if (!valid(e.panels) || !valid(was?.panels)) { fail('Lab panel evidence missing', at); continue; }
      for (const panel of was.panels) if (!labPanels.has(panel.id)) {
        const now = e.panels.find(p => p.id === panel.id);
        if (!now || ['width', 'height'].some(k => Math.abs(now[k] - panel[k]) > 1)) fail('Lab unchanged specimen panel missing or resized', { ...at, panel: panel.id });
      }
      continue;
    }
    const mine = rows.filter(r => r.context === context);
    const checked = [];
    const check = (r, reason, detail = {}) => { checked.push(reason); fail(reason, { ...at, region: r?.region ?? null, ...detail }); };
    if (e.reason && e.reasonVisible !== false) check(null, 'injected reason visible outside a closed Details', { reasonVisible: e.reasonVisible ?? null });
    if (!Array.isArray(e.rawReasonHits) || e.rawReasonHits.length) check(null, 'raw reason text visible', { hits: e.rawReasonHits ?? null });
    if (!mine.some(r => r.pinned) && (!Array.isArray(e.pins) || e.pins.length)) check(null, 'pinned copy shown while no row is pinned', { pins: e.pins ?? null });
    // A section's failure belongs in its frame: beside a section row, nothing fails at canvas level
    // outside every frame (the canvas rows own their own canvas-level failure).
    if (mine.some(r => /^\[data-(section|shortcut)-id=/.test(r.region)) && !mine.some(r => r.region === 'app-project-canvas') && (!Array.isArray(e.canvasFailures) || e.canvasFailures.length))
      check(null, 'failure outside every section frame on the canvas', { canvasFailures: e.canvasFailures ?? null });
    for (const r of mine) {
      const reg = e.regions?.find(x => x.region === r.region);
      if (!reg?.present) { check(r, 'row region missing'); continue; }
      if (r.kind === 'settled' && e.reason) check(r, 'settled row in a context with an injected failure');
      if (r.kind === 'read') {
        // A canvas row ignores a truly empty section that its own row owns (Open question 8); every
        // visible hook must be placed, and a hook outside every owned frame still fails.
        const hooks = reg.visibleEmptyHooks, frames = reg.emptyHookFrames;
        const placed = Array.isArray(hooks) && Array.isArray(frames) && hooks.every(h => frames.some(f => f.hook === h));
        const unowned = r.region === 'app-project-canvas' && placed ? [...new Set(frames.filter(f => !ownedFrames.has(f.frame)).map(f => f.hook))] : hooks;
        if (!Array.isArray(unowned) || unowned.length) check(r, 'empty hook visible in a failed read', { hooks: hooks ?? null, frames: frames ?? null });
      }
      if (!Array.isArray(reg.buttons)) check(r, 'region control evidence missing');
      const recoveries = (reg.buttons ?? []).filter(b => b.visible === true && (Object.values(RECOVERY_NAMES).includes(b.name?.trim()) || Object.hasOwn(RECOVERY_NAMES, b.recovery ?? '')));
      if (r.recovery === 'none') { if (recoveries.length) check(r, 'undeclared recovery control', { controls: recoveries.map(b => b.name) }); }
      else {
        const own = recoveries.filter(b => b.name?.trim() === RECOVERY_NAMES[r.recovery] || b.recovery === r.recovery);
        if (!own.length) check(r, 'declared recovery control missing', { recovery: r.recovery, controls: recoveries.map(b => b.name) });
        for (const b of own) if (!targetOk(b.box, touch)) check(r, 'recovery control under target size', { box: b.box ?? null });
      }
      for (const b of (reg.buttons ?? []).filter(b => b.tag === 'summary' && b.visible === true)) if (!targetOk(b.box, touch)) check(r, 'Details summary under target size', { box: b.box ?? null });
      const opened = e.detailsOpen?.find(x => x.region === r.region);
      if (r.details) {
        if (!e.reason) check(r, 'details row with no injected reason');
        else if (!opened?.details?.some(d => d.open === true && d.visible !== false && d.text?.includes(e.reason))) check(r, 'Details does not reveal the injected reason');
      } else if (!Array.isArray(reg.details) || [...reg.details, ...(opened?.details ?? [])].some(d => d.visible !== false)) check(r, 'Details shown on a details:false row');
      if (r.kind === 'loading' && !(reg.loading ?? []).some(l => l.visible === true && l.busy === true)) check(r, 'loading row without a busy loading line');
      if (r.kind === 'pending' && (!r.text || !reg.text?.includes(r.text))) check(r, 'pending row without its declared text', { text: r.text ?? null });
      if (/^\[data-(section|shortcut)-id=/.test(r.region)) for (const f of reg.failures ?? []) if (isBox(f.box) && (!isBox(reg.box) || !within(f.box, reg.box))) check(r, 'failure outside its section frame', { box: f.box });
      if (!r.pinned) continue;
      // The pin gate: every input is raw geometry, and any missing input fails.
      const clear = clearPort(e), anchors = reg.anchors, top = r.pinned === 'top';
      if (!clear) { check(r, 'pin clearance geometry missing'); continue; }
      if (!Array.isArray(anchors) || !anchors.length || anchors.some(x => !isBox(x.box))) { check(r, 'pin sentence anchor geometry missing'); continue; }
      if (!Array.isArray(e.pins)) { check(r, 'pin evidence missing'); continue; }
      if (!anchors.every(x => top ? x.box.y + x.box.height <= clear.top + 0.5 : x.box.y >= clear.bottom - 0.5)) check(r, 'pinned while its sentence anchor is in view');
      if (PIN_CLEARANCE[context] === 'toast' && !clear.toast) check(r, 'the toast is not open over the bottom edge');
      if (PIN_CLEARANCE[context] === 'sticky' && !clear.stuck.length) check(r, 'the quick-add is not stuck at the top edge');
      const onEdge = e.pins.filter(p => p.edge === r.pinned);
      if (onEdge.length !== 1 || e.pins.length !== 1) check(r, `${onEdge.length} pinned copies at the ${r.pinned} edge, ${e.pins.length} in all`, { pins: e.pins });
      for (const p of onEdge) {
        if (p.indicator !== (top ? '↑' : '↓')) check(r, 'pin indicator does not point to its reference', { indicator: p.indicator ?? null });
        if (![p.box, p.show, p.dismiss].every(isBox)) { check(r, 'pin geometry missing'); continue; }
        if (!within(p.box, { x: clear.port.x, y: clear.top, width: clear.port.width, height: clear.bottom - clear.top }, 0.5)) check(r, 'pin outside the clear scroll port', { box: p.box, clear: { top: clear.top, bottom: clear.bottom } });
        if (p.box.x < clear.track.x - 0.5 || p.box.x + p.box.width > clear.track.x + clear.track.width + 0.5) check(r, 'pin outside the content track', { box: p.box, track: clear.track });
        if ([...clear.stuck, ...(clear.toast ? [clear.toast] : [])].some(b => overlaps(p.box, b))) check(r, 'pin overlaps the stuck quick-add or the open toast', { box: p.box });
        const centre = p.box.y + p.box.height / 2, middle = (clear.top + clear.bottom) / 2;
        if (top ? centre > middle : centre < middle) check(r, 'pin not at its edge', { box: p.box });
        if (!targetOk(p.show, touch)) check(r, 'pin under target size', { box: p.show });
        if (!targetOk(p.dismiss, touch)) check(r, 'pin close button under target size', { box: p.dismiss });
      }
      const pressed = e.afterPinPress;
      if (!pressed) { check(r, 'pin press not recorded'); continue; }
      const after = clearPort(pressed), revealed = pressed.regions?.find(x => x.region === r.region)?.anchors;
      if (!after || !Array.isArray(pressed.pins) || !Array.isArray(revealed) || !revealed.length || revealed.some(x => !isBox(x.box))) check(r, 'pin press geometry missing');
      else {
        if (pressed.pins.length) check(r, 'a pin is still shown after the press', { pins: pressed.pins });
        if (!revealed.some(x => x.box.y >= after.top - 0.5 && x.box.y + x.box.height <= after.bottom + 0.5)) check(r, 'pin press did not reveal its sentence anchor');
      }
      if (!(pressed.focus?.inRegion === true && (pressed.focus.describes === true || pressed.focus.isAnchor === true))) check(r, 'pin press did not focus the control its sentence describes', { focus: pressed.focus ?? null });
    }
    stateChecks.push({ context, theme, width, failures: checked.length, checks: checked });
  }
  const ids = [...Array.from({ length: 9 }, (_, i) => 'T' + String(i + 1).padStart(2, '0')), 'T11'];
  const complete = t => t && t.status === 'completed' && t.deadEnds === 0 && Number.isFinite(t.clicks) && Number.isFinite(t.keystrokes);
  const task = (evidence, id) => Array.isArray(evidence?.tasks) ? evidence.tasks.find(t => t.id === id) : undefined;
  for (const id of ids) {
    const was = task(stateBaseline, id), now = task(stateEvidence, id);
    if (!complete(was) || !complete(now) || now.clicks > was.clicks || now.keystrokes > was.keystrokes) fail('core task regression or missing evidence', { id, before: was ?? null, after: now ?? null });
  }
  const was12 = task(stateBaseline, 'T12'), now12 = task(stateEvidence, 'T12');
  // Before is a dead end; after costs one click.
  if (!was12 || was12.status === 'completed' || !(was12.deadEnds > 0) || !complete(now12) || now12.clicks !== 1 || now12.keystrokes > 0) fail('T12 is not a dead end before and one click after', { before: was12 ?? null, after: now12 ?? null });
}

// Slice 79: every row of the plan's context table against its after entry, in every captured view.
/** Each row's region, a selector both builds share; `main` unless listed. A narrowed region fails. */
const eaSection = (project, id) => `[data-section-id="section-${project}-${id}"]`;
const EA_REGIONS = {
  'first-run-demo': 'app-dashboard-page', 'first-run-alex': 'app-dashboard-page', 'first-run-sam': 'app-dashboard-page', 'first-run-create': 'app-sidebar',
  'archived-only-todos': 'app-todos-page', 'archived-only-reflections': 'app-reflections-page', 'renovation-archived-todos': 'app-todos-page', 'renovation-archived-reflections': 'app-reflections-page',
  'kitchen-archive-blocked': '[data-project-archive-confirm]', 'renovation-archive-blocked': '[data-project-archive-confirm]', 'cabinets-archive-commit': '[data-project-archive-confirm]',
  'cabinets-late-refusal': 'app-project-header', 'archive-restore-choice': '[data-archived-item][data-archived-id="project-legacy"]', 'settings-restore-choice': '[data-archived-project][data-project-id="project-legacy"]',
  ...Object.fromEntries(['digest-overdue-chaos', 'digest-busy-week', 'digest-sam'].map(c => [c, '[data-dashboard-tile][data-widget-type="daily_digest"]'])),
  ...Object.fromEntries(['markdown-draft', 'markdown-cancel-edit', 'markdown-navigate-back', 'markdown-discard', 'markdown-preview'].map(c => [c, eaSection('project-kitchen', 'brief')])),
  'count-kitchen': eaSection('project-kitchen', 'tasks'), 'count-dense': eaSection('project-work-manager', 'tasks'), 'count-shortcut': '[data-shortcut-id="shortcut-renovation-kitchen-tasks"]',
  'drag-start': eaSection('project-kitchen', 'tasks'), 'todos-pending': 'app-todos-page',
};
/** The plan's context table: the evidence's rows must be exactly these. `archived-only-home` has two regions, set below. */
const EA_ROWS = [
  ['first-run-demo', 'first-run'], ['first-run-alex', 'first-run'], ['first-run-sam', 'first-run'], ['first-run-create', 'create-focused'],
  ['archived-only-home', 'archived-only-sidebar', { region: 'app-sidebar' }], ['archived-only-home', 'not-first-run', { region: 'app-dashboard-page' }], ['archived-only-canvas', 'read-only'],
  ['archived-only-todos', 'read-only', { hidden: 'todos' }], ['archived-only-reflections', 'read-only', { hidden: 'reflections' }],
  ['legacy-attic', 'read-only'], ['legacy-shelving', 'read-only'], ['renovation-archived-home', 'read-only'],
  ['renovation-archived-todos', 'read-only', { hidden: 'todos' }], ['renovation-archived-reflections', 'read-only', { hidden: 'reflections' }],
  ['renovation-archived-archive', 'read-only'], ['renovation-archived-kitchen', 'read-only'],
  ['legacy-attic-restore', 'restored', { snapshot: 'restored' }], ['legacy-attic-restore', 'undo-refused'], ['legacy-shelving-restore', 'restored'],
  ['renovation-restore-undo', 'restored', { snapshot: 'restored' }], ['renovation-restore-undo', 'read-only'], ['banner-restore-failing', 'restore-failure'],
  ['kitchen-archive-blocked', 'blocked-confirm', { links: ['Cabinets'] }], ['renovation-archive-blocked', 'blocked-confirm', { links: ['Kitchen', 'Garden'] }],
  ['cabinets-archive-commit', 'commit-confirm'], ['cabinets-late-refusal', 'late-refusal'],
  ['archive-restore-choice', 'restore-choice'], ['settings-restore-choice', 'restore-choice'],
  ['digest-overdue-chaos', 'digest'], ['digest-busy-week', 'digest'], ['digest-sam', 'digest'], ['digest-owner-section', 'owner-section'],
  ['markdown-draft', 'draft'], ['markdown-cancel-edit', 'draft'], ['markdown-navigate-back', 'draft'], ['markdown-discard', 'discarded'], ['markdown-preview', 'preview'],
  ['count-kitchen', 'count'], ['count-dense', 'count'], ['count-shortcut', 'count'], ['drag-start', 'drag'], ['todos-pending', 'todos-pending'],
].map(([context, kind, more = {}]) => ({ context, region: EA_REGIONS[context] ?? 'main', kind, hidden: null, snapshot: null, links: null, ...more }));
const eaRowKey = r => JSON.stringify([r.context, r.region, r.kind, r.hidden ?? null, r.snapshot ?? null, r.links ?? null]);
const EA_ALL_VIEWS = [['dark', 1440], ['dark', 375], ['light', 1440], ['light', 375]];
/** Capture scope's narrower contexts; every other context, and the Lab, is captured in all four views. */
const EA_VIEWS = { 'archived-only-todos': [['light', 1440]], 'archived-only-reflections': [['light', 1440]], 'todos-pending': [['light', 1440]], 'drag-start': [['dark', 1440], ['light', 1440]] };
const eaContexts = [...new Set(EA_ROWS.map(r => r.context)), 'lab'];
/**
 * The write controls a read-only region must not show (Test plan), each with the source tokens
 * that pin it to the web source, so a renamed hook fails rather than passing silently. Collapse is
 * not listed: it stays (Open question 4 (a)). The absence rules for hooks that later steps add (the
 * first-run block, the banner) need no pin: the same evidence's presence rules read the same hook.
 */
const EA_WRITE_CONTROLS = [
  ['[data-canvas-add]', 'data-canvas-add'], ['[data-empty-canvas-add]', 'data-empty-canvas-add'], ['app-insertion-point', 'app-insertion-point'],
  ['[data-insertion-point-button]', 'data-insertion-point-button'], ['app-section-resize-handle', 'app-section-resize-handle'],
  ['[data-section-drag-handle]', 'data-section-drag-handle'], ['[data-section-remove]', 'data-section-remove'], ['[data-section-config]', 'data-section-config'],
  ['[data-section-title-edit]', 'data-section-title-edit'], ['[data-shortcut-drag-handle]', 'data-shortcut-drag-handle'], ['[data-shortcut-remove]', 'data-shortcut-remove'],
  ['[data-unknown-section-drag-handle]', 'data-unknown-section-drag-handle'], ['[data-unknown-section-remove]', 'data-unknown-section-remove'],
  ['[data-quick-create]', 'data-quick-create'], ['[data-task-complete]', 'data-task-complete'], ['[data-task-delete]', 'data-task-delete'],
  ['[data-markdown-edit]', 'data-markdown-edit'], ['[data-reflection-create]', 'data-reflection-create'], ['[data-reflection-edit]', 'data-reflection-edit'],
  ['.progress-section__controls', 'progress-section__controls'], ['[data-todo-toggle]', 'data-todo-toggle'], ['[data-todo-complete]', 'data-todo-complete'],
  ['[data-todo-delete]', 'data-todo-delete'], ['app-task-row.cdk-drag', 'app-task-row', 'cdkDrag'], ['button[aria-label$=", open details"]', ', open details'],
];
/** Hooks the rules read whose absence would otherwise pass: rename and Parent, the commit, the editor, the toast. */
const EA_RULE_HOOKS = ['data-project-name', 'data-project-more', 'data-project-edit-details', 'data-project-archive-confirm-yes', 'data-markdown-source', 'data-create-project-name', 'data-todos-empty', 'data-reflections-empty', 'data-toast-undo', 'data-toast-open'];
/** Stage 0's hidden numbers: what each archived root's Todos and journal must report (Q7). */
const EA_HIDDEN_COUNTS = { 'archived-only-todos': 0, 'archived-only-reflections': 0, 'renovation-archived-todos': 6, 'renovation-archived-reflections': 3 };
/** The shared restore choice's one option list in one casing (L4-012), everywhere: Archive, Settings and the banner. */
const EA_RESTORE_OPTIONS = JSON.stringify([['planning', 'Planning'], ['active', 'Active'], ['on_hold', 'On hold'], ['completed', 'Completed']].map(([value, text]) => ({ value, text })));
/** Each read-only context's banner sentence, as the plan words it: archived, inside an archived owner, or archived twice. */
const EA_BANNER = {
  ...Object.fromEntries(['archived-only-canvas', 'archived-only-todos', 'archived-only-reflections'].map(c => [c, '“Archived only” is archived.'])),
  ...Object.fromEntries(['renovation-archived-home', 'renovation-archived-todos', 'renovation-archived-reflections', 'renovation-archived-archive', 'renovation-restore-undo'].map(c => [c, '“Home renovation” is archived.'])),
  'legacy-attic': '“Legacy attic” is archived.', 'legacy-shelving': '“Legacy shelving” is inside “Legacy attic”, which is archived.',
  'renovation-archived-kitchen': '“Kitchen” is archived, and so is “Home renovation”, which holds it.',
};
/** Sentences a read-only region must show: the root Archive's reworded note and the archived empty canvas. */
const EA_READ_ONLY_TEXT = { 'renovation-archived-archive': ['Archive note', 'Restore “Home renovation” above to bring its archived work back.'], 'archived-only-canvas': ['no sections sentence', 'This page has no sections.'] };
/** Each blocked confirmation's live child and the page its link must open. */
/** The restore contexts whose project is an ancestor of the page: the owner its toast must open. */
const EA_ANCESTOR_RESTORE = { 'legacy-shelving-restore': { name: 'Legacy attic', href: '/projects/project-legacy' } };
const EA_CHILD_ROUTES = { Cabinets: '/projects/project-cabinets', Kitchen: '/projects/project-kitchen', Garden: '/projects/project-garden' };
/** Stage 0: each digest context's `today.overdue` count at `SEED_NOW`. */
const EA_DIGEST_OVERDUE = { 'digest-overdue-chaos': 4, 'digest-busy-week': 1, 'digest-sam': 1 };
/** The contexts whose editor reopens an offered draft: "Your unsaved draft is back." and Discard draft. */
const EA_DRAFT_BACK = new Set(['markdown-cancel-edit', 'markdown-navigate-back']);
const EA_ORDINARY = { todos: 'There is no work under this project yet — no tasks, and no workstreams.', reflections: 'No reflections yet.' };
/**
 * The slice-78 after counts (Acceptance item 5), clicks / keystrokes, held here because the
 * evidence they came from is git-ignored. T10 is excluded, as in profile 78.
 */
const EA_TASK_LIMITS = { T01: [2, 16], T02: [3, 19], T03: [10, 38], T04: [1, 0], T05: [2, 0], T06: [2, 16], T07: [3, 0], T08: [3, 0], T09: [1, 0], T11: [1, 0], T12: [1, 0] };
/** The plan's Visual acceptance table, one pair per row and view. */
const EA_VISUAL_PAIRS = [
  ['first-run-demo', 'light', 1440, 'W1-001, W4-001, L4-020'], ['first-run-demo', 'dark', 375, 'W1-001, W4-001, L4-020'], ['first-run-alex', 'light', 1440, 'W1-001, W4-001, L4-020'], ['first-run-sam', 'dark', 375, 'W1-001, W4-001, L4-020'],
  ['first-run-create', 'dark', 1440, 'W1-001'], ['first-run-create', 'light', 375, 'W1-001'], ['archived-only-home', 'dark', 1440, 'W4-034'], ['archived-only-home', 'light', 375, 'W4-034'],
  ['legacy-attic', 'light', 1440, 'L1-028, L4-007'], ['legacy-attic', 'dark', 375, 'L1-028, L4-007'],
  ['renovation-archived-home', 'dark', 1440, 'L4-007'], ['renovation-archived-todos', 'dark', 1440, 'L4-007 (Q7)'], ['renovation-archived-reflections', 'dark', 1440, 'L4-007 (Q7)'],
  ['legacy-shelving', 'light', 1440, 'L4-007'], ['renovation-restore-undo', 'dark', 1440, 'L4-007'], ['legacy-attic-restore', 'dark', 1440, 'L4-007, Q9'],
  ['legacy-attic-restore', 'light', 1440, 'Q9'], ['legacy-attic-restore', 'dark', 375, 'Q9'], ['legacy-attic-restore', 'light', 375, 'Q9'],
  ['todos-pending', 'light', 1440, 'carried (slice 75)'], ['kitchen-archive-blocked', 'dark', 1440, 'L4-008'], ['kitchen-archive-blocked', 'light', 375, 'L4-008'],
  ['cabinets-late-refusal', 'light', 1440, 'L4-008'], ['archive-restore-choice', 'light', 1440, 'L4-012'], ['settings-restore-choice', 'light', 1440, 'L4-012'],
  ['digest-sam', 'dark', 1440, 'W4-028'], ['digest-sam', 'light', 375, 'W4-028'], ['markdown-cancel-edit', 'light', 1440, 'L3-012'], ['markdown-navigate-back', 'dark', 1440, 'L3-012'],
  ['markdown-preview', 'light', 1440, 'W4-031'], ['markdown-preview', 'dark', 375, 'W4-031'], ['count-dense', 'light', 1440, 'L4-023'], ['count-kitchen', 'dark', 375, 'L4-023'],
  ['drag-start', 'dark', 1440, 'carried (note-2026-10-22-002)'],
];
/**
 * Slice 80's gate. This table is the plan's Capture scope, so a context dropped from the rig fails
 * rather than passing: each view must exist with no error, say what the plan's copy table says, stay
 * inside the phone's width, and add no axe violation beyond contrast (reported, never gated).
 */
const FOUR_VIEWS = [['dark', 1440], ['dark', 375], ['light', 1440], ['light', 375]], TWO_PANELS = [['light', 1440], ['dark', 375]];
const CASCADE_ROWS = [
  ['renovation-archive-confirm', FOUR_VIEWS, 'region', 'Archive “Home renovation” and its 3 workstreams?'],
  ['kitchen-archived-with-group', TWO_PANELS, 'banner', '“Kitchen” is archived. Restoring it brings back 1 workstream as it was.'],
  ['cabinets-archived-with-kitchen', TWO_PANELS, 'banner', '“Cabinets” was archived with “Kitchen”. Restoring “Kitchen” brings it back.'],
  ['renovation-archive-row', TWO_PANELS, 'region', 'Comes back with 1 workstream'],
  ['settings-archived-row', TWO_PANELS, 'region', 'Comes back with 1 workstream'],
  ['archive-toast-group', TWO_PANELS, 'toast', 'Archived Kitchen and 1 workstream.'],
  ['restore-toast-group', TWO_PANELS, 'toast', 'Restored Kitchen as Active. 1 workstream came back as it was.'],
  ['late-refusal', TWO_PANELS, 'region', 'The workstreams under “Kitchen” changed. Choose Archive again to confirm the current list.'],
];
const cascadeEvidence = profile === '80' ? await read(join(verificationDir, 'cascading-archive-verification.json')).catch(e => { if (e.code === 'ENOENT') return null; throw e; }) : null;
const cascadeBaseline = profile === '80' ? await read(join(beforeDir, 'cascading-archive-verification.json')).catch(e => { if (e.code === 'ENOENT') return null; throw e; }) : null;
if (profile === '80') {
  if (!cascadeEvidence) failures.push({ reason: 'cascading-archive-verification.json missing' });
  else if (cascadeEvidence.commit !== after.commit) failures.push({ reason: 'cascading evidence is from another commit', evidence: cascadeEvidence.commit, matrix: after.commit });
  if (!cascadeBaseline?.entries?.some(e => e.context === 'renovation-archive-confirm')) failures.push({ reason: 'before capture lacks renovation-archive-confirm' });
  for (const [context, views, field, text] of CASCADE_ROWS) for (const [theme, width] of views) {
    const entry = cascadeEvidence?.entries?.find(e => e.context === context && e.theme === theme && e.width === width);
    const cell = `${context}|${theme}|${width}`;
    if (!entry || entry.error) { failures.push({ cell, reason: 'context missing or errored', error: entry?.error }); continue; }
    const shown = field === 'region' ? entry.region?.text : entry[field];
    if (!String(shown ?? '').includes(text)) failures.push({ cell, reason: 'copy table', expected: text, shown });
    if (entry.overflow?.document > entry.overflow?.viewport) failures.push({ cell, reason: 'scrolls sideways', ...entry.overflow });
    // `.archive-page` is a labelled section beside its region: the baseline's `archive-*` cells already
    // have this node, so it is carried, not this slice's. Every other node fails.
    for (const violation of entry.axe?.violations ?? []) {
      if (violation.id === 'color-contrast') continue;
      const nodes = violation.nodes.filter(node => !(violation.id === 'landmark-unique' && node.join(' ') === '.archive-page'));
      if (nodes.length) failures.push({ cell, reason: 'axe ' + violation.id, nodes });
    }
    const consoleErrors = (entry.consoleErrors ?? []).filter(line => !(context === 'late-refusal' && /net::ERR_FAILED|status of 409/.test(line)));
    if (consoleErrors.length) failures.push({ cell, reason: 'console errors', consoleErrors });
  }
  for (const a of after.cells.filter(cascadeExempt)) {
    const tree = await readFile(join(afterDir, a.artifacts.tree), 'utf8');
    if (!tree.includes('Archive “Kitchen” and its 1 workstream?') || !tree.includes('Cabinets · Active')) failures.push({ cell: a.id, reason: 'the confirmation does not list Cabinets' });
  }
}
/**
 * Profile 81's runtime contexts (Capture scope) and core tasks (Acceptance item 6). The checks are the
 * plan's: what each context exists to show. Step 0 recorded the baseline counts; the before run must
 * equal them (a difference is a rig fault), and no after task may rise, except T08's accepted +1.
 */
const NAV81_P = [['light', 1440], ['dark', 375]];
const nav81Has = (field, text) => e => String(e[field]?.text ?? '').includes(text);
const nav81Current = name => e => String(e.current?.name ?? '').startsWith(name);
const NAV81_CONTEXTS = [
  ['kitchen', NAV81_P, false, 'Kitchen current; the root’s pages labelled (L7-002, L7-020)', nav81Current('Kitchen')],
  ['cabinets', NAV81_P, false, 'the breadcrumb ends at Cabinets above the h1 (L7-004)', e => nav81Current('Cabinets')(e) && nav81Has('header', 'Kitchen')(e)],
  ['kitchen-menu-open', [['dark', 375]], false, 'one pattern: the drawer shows Kitchen current (L7-005, L7-006)', e => e.navigation?.visible && nav81Current('Kitchen')(e)],
  ['add-workstream-kitchen', NAV81_P, false, 'Parent “Kitchen” (W1-008, Q15 (a))', nav81Has('lift', 'Inside Kitchen')],
  ['page-settings-open', NAV81_P, false, 'the page settings, opened from the pencil (W1-044, W2-026)', e => nav81Has('lift', 'Pages')(e) && nav81Has('lift', 'Reflections')(e)],
  ['legacy-shelving', NAV81_P, false, 'Legacy shelving under Legacy attic, archived (Q11 (a), L7-008)', e => nav81Current('Legacy shelving')(e) && (nav81Has('navigation', 'Legacy attic')(e) || nav81Has('header', 'Legacy attic')(e))],
  ['forced-colours-kitchen', NAV81_P, false, 'the current item keeps a drawn edge under forced colours (L5-008, L5-017)', e => nav81Current('Kitchen')(e) && (e.current.border !== 'none' || e.current.outline !== 'none')],
  ['deep-tree', NAV81_P, true, 'five levels under Cabinets: the deepest current, the breadcrumb names its ancestors', e => nav81Current('Level 5')(e) && nav81Has('header', 'Level 4')(e)],
  ['skip-link-focused', NAV81_P, true, 'the skip link on focus (L5-014)', e => e.focus === 'Skip to content'],
  ['edit-project-menu-open', NAV81_P, true, 'chevron and pencil on one row; the menu’s two items (decision 3)', e => e.focus === 'Pages of Home renovation…' && nav81Has('lift', 'Add workstream')(e)],
  ['all-projects-level', NAV81_P, true, 'the top level inside a project, the root marked as location (B)', e => e.location === 'Home renovation' && !e.current],
  ['drawer-dismiss-focused', [['dark', 375]], true, 'the drawer without Close; its focus-visible dismiss (decision 4)', e => e.focus === 'Close navigation'],
];
const NAV81_STEP0 = { T01: [2, 16], T02: [3, 19], T03: [10, 38], T04: [1, 0], T05: [2, 0], T06: [2, 16], T07: [3, 0], T08: [3, 0], T09: [1, 0], T11: [1, 0], T12: [1, 0] };
const NAV81_ACCEPTED = { T08: 1 };
/** Tree, drawer, header and breadcrumb nodes: new in this slice, so any axe node there fails, contrast included (J8). */
const NAV81_OWN = /app-sidebar|#shell-navigation|app-project-header|app-breadcrumb|\[data-edit-project|\[data-shell-drawer/;
const nav81Checks = [], nav81TaskRows = [];
if (profile === '81') {
  const optional81 = file => read(file).catch(e => { if (e.code === 'ENOENT') return null; throw e; });
  const [contexts, contextsBefore, tasks81, tasksBefore] = await Promise.all([optional81(join(verificationDir, 'navigation-tree-contexts.json')), optional81(join(beforeDir, 'navigation-tree-contexts.json')), optional81(join(verificationDir, 'navigation-tree-verification.json')), optional81(join(beforeDir, 'navigation-tree-verification.json'))]);
  nav81Evidence.push(contexts, contextsBefore);
  if (!contexts) failures.push({ reason: 'navigation-tree-contexts.json missing' });
  if (!tasks81) failures.push({ reason: 'navigation-tree-verification.json missing' });
  if (contexts && tasks81 && contexts.commit !== tasks81.commit) failures.push({ reason: 'runtime contexts and core tasks are from different commits', contexts: contexts.commit, tasks: tasks81.commit });
  if (verificationDir === afterDir && contexts && contexts.commit !== after.commit) failures.push({ reason: 'navigation evidence is from another commit', evidence: contexts.commit, matrix: after.commit });
  for (const [context, views, afterOnly, shows, check] of NAV81_CONTEXTS) for (const [theme, width] of views) {
    const find = evidence => evidence?.entries?.find(e => e.context === context && e.theme === theme && e.width === width);
    const entry = find(contexts), cell = `${context}|${theme}|${width}`;
    const row = { context, theme, width, shows, afterOnly, before: find(contextsBefore)?.screenshot ?? null, after: entry?.screenshot ?? null, passed: false };
    nav81Checks.push(row);
    if (!afterOnly && (!find(contextsBefore)?.screenshot || find(contextsBefore).error)) failures.push({ cell, reason: 'before context missing' });
    if (!entry || entry.error) { if (contexts) failures.push({ cell, reason: 'context missing or errored', error: entry?.error }); continue; }
    if (!check(entry)) { failures.push({ cell, reason: 'context check failed: ' + shows, current: entry.current, location: entry.location, focus: entry.focus }); continue; }
    if (entry.overflow?.document > entry.overflow?.viewport) { failures.push({ cell, reason: 'scrolls sideways', ...entry.overflow }); continue; }
    if (entry.consoleErrors?.length) { failures.push({ cell, reason: 'console errors', consoleErrors: entry.consoleErrors }); continue; }
    const own = (entry.axe?.violations ?? []).map(v => ({ id: v.id, nodes: v.nodes.filter(n => NAV81_OWN.test(n.join(' '))) })).filter(v => v.nodes.length);
    if (own.length) { for (const v of own) failures.push({ cell, reason: 'axe ' + v.id + ' in the navigation, header or breadcrumb', nodes: v.nodes }); continue; }
    row.passed = true;
  }
  if (!tasksBefore) failures.push({ reason: 'before navigation-tree-verification.json missing' });
  for (const [id, [clicks, keystrokes]] of Object.entries(NAV81_STEP0)) {
    const was = tasksBefore?.tasks?.find(t => t.id === id), now = tasks81?.tasks?.find(t => t.id === id);
    const limit = clicks + (NAV81_ACCEPTED[id] ?? 0);
    nav81TaskRows.push({ id, step0: [clicks, keystrokes], before: was ? [was.clicks, was.keystrokes] : null, after: now ? [now.clicks, now.keystrokes] : null, status: now?.status ?? 'missing', accepted: NAV81_ACCEPTED[id] && now?.clicks === limit ? `+${NAV81_ACCEPTED[id]} accepted with the pick` : null });
    if (tasksBefore && (!was || was.clicks !== clicks || was.keystrokes !== keystrokes)) failures.push({ reason: `${id}: the before run differs from step 0 (a rig fault)`, step0: [clicks, keystrokes], before: was && [was.clicks, was.keystrokes] });
    if (!tasks81) continue;
    if (now?.status !== 'completed') failures.push({ reason: `${id} did not complete`, status: now?.status });
    else if (now.clicks > limit) failures.push({ reason: `${id} is above its baseline`, baseline: clicks, limit, after: now.clicks });
  }
  const t10 = tasks81?.tasks?.find(t => t.id === 'T10');
  if (tasks81 && (t10?.status !== 'blocked' || t10.steps?.filter(s => s.status === 'blocked').map(s => s.action).join() !== 'Find Connect agent control')) failures.push({ reason: 'T10 differs from its known dead end (slice 8)', status: t10?.status });
}
/**
 * Profile 82.1's runtime contexts (Capture scope) and core tasks. Every matrix cell must not change;
 * the four contexts are before/after pairs, and each after shows what the plan's Visual acceptance
 * names. Step 0 recorded the baseline task counts; no after task may rise.
 */
const COMB_P = [['light', 1440], ['dark', 375]];
const COMB_GONE = 'The task this link points at isn’t in this list any more.';
const combFocus = (name, tag) => e => e.focus?.tag === tag && String(e.focus?.name ?? '').includes(name);
const combMarked = name => e => String(e.arrived?.name ?? '').includes(name) && e.arrived?.box?.inView === true && /[?&]task=/.test(e.url ?? '');
const COMB_CONTEXTS = [
  ['task-arrival', 'Today › Notify stakeholders: the row centred, focused and marked “Linked”; no drawer',
    e => combMarked('Notify stakeholders')(e) && combFocus('Notify stakeholders', 'BUTTON')(e)],
  ['task-arrival-missing', 'an archived task’s stale link: the list says so, the heading has focus, no row marked',
    e => !e.arrived && (e.status ?? []).some(text => text.includes(COMB_GONE)) && combFocus('Task List', 'H2')(e)],
  ['task-arrival-read-only', 'an archived project’s stale link: the read-only row marked and its title span focused',
    e => combMarked('Choose appliance finishes')(e) && combFocus('Choose appliance finishes', 'SPAN')(e)],
  ['due-date-partial', 'a half-typed year is refused in the field, not saved',
    e => e.dueDate?.invalid === 'true' && Boolean(e.dueDate?.describedBy) && (e.rows ?? []).some(row => row.includes('Review rejected rows') && row.includes('Due 2026-08-20'))],
];
/**
 * Profile 82.2's six runtime contexts (Capture scope), each light at 1440 and dark at 375. The checks
 * read what the plan's Visual acceptance names; the step 0 task counts are the same as 82.1's.
 */
/** The alpha of a computed colour: `rgb()` and alpha-less `color()` are 1. */
const colourAlpha = colour => {
  const slash = /\/\s*([\d.]+)\s*\)$/.exec(colour);
  if (slash) return Number(slash[1]);
  const rgba = /^rgba\([^,]+,[^,]+,[^,]+,\s*([\d.]+)\s*\)$/.exec(colour);
  if (rgba) return Number(rgba[1]);
  return colour === '' || colour === 'transparent' ? 0 : 1;
};
const COMB2_CONTEXTS = [
  ['skip-link-focused', 'the focused skip link is solid',
    e => e.focus?.tag === 'A' && e.focus?.name === 'Skip to content' && colourAlpha(e.skipLink?.background ?? '') === 1 && e.skipLink?.opacity === 1],
  ['progress-focused', 'Count pressed with a neutral selected edge, Weighted focused',
    e => e.focus?.name === 'Weighted' && e.pressed?.some(p => p.name === 'Count' && !p.focused && p.paint?.boxShadow !== 'none')],
  ['row-failure', 'the row’s sentence and its own Try again',
    e => e.failures?.some(f => f.sentence === 'Couldn’t complete “Run launch QA”.' && f.buttons.includes('Try again'))],
  ['task-list-partial', 'the partial sentence beside the new row',
    e => e.failures?.some(f => f.sentence === 'Your new tasks are saved. The rest of this list didn’t load.' && f.buttons.includes('Try again')) && (e.rows ?? []).some(r => r.includes('Quote deadline'))],
  ['history-pending', 'Undo busy while its transition runs',
    e => e.undo?.some(u => u.busy === 'true')],
  ['archive-confirm-changed', 'the status line, then Cancel before Archive all with a gap',
    e => e.confirm?.status?.includes('This list changed while it was open. It now has 2 workstreams.')
      && e.confirm.buttons.map(b => b.name).join('|') === 'Cancel|Archive all'
      && (e.confirm.buttons[1].box.top >= e.confirm.buttons[0].box.bottom || e.confirm.buttons[1].box.left - e.confirm.buttons[0].box.right >= 8)],
];
/**
 * Profile 82.3's nine runtime contexts (Capture scope): light at 1440 and dark at 375, except
 * `legacy-attic-tree`, at 1440 only (the tree is in the drawer at 375). Each check reads what the
 * plan's Visual acceptance names, from the after evidence.
 */
const COMB3_CONTEXTS = [
  ['shortcut-source-off', 'a shortcut to a switched-off page says so and offers no Open source',
    e => (e.shortcuts ?? []).some(f => (f.status ?? []).some(t => String(t).startsWith('The Reflections page is switched off')) && (f.openSource ?? []).length === 0 && !f.readOnly)],
  ['undo-refusal-details', 'one quote pair, names only, the real repair',
    e => /Restored “Legacy attic” and 1 workstream\. It can’t be undone/.test(e.details?.text ?? '') && !/\[project-/.test(e.details?.text ?? '')
      && (e.details?.items ?? []).some(t => /^Old boxes is live inside it, so it can’t go back to archived\. Archive or move Old boxes, then try Undo again\.$/.test(t ?? ''))],
  ['settings-restore-toast', '“Go to it” and Undo',
    e => e.toast?.message === 'Restored Garden as Active.' && e.toast.actions.includes('Go to it') && e.toast.actions.some(a => /^Undo/.test(a ?? ''))],
  ['cascade-restore-toast', 'a one-sentence headline, the count behind View details',
    e => e.toast?.message === 'Restored Kitchen as Active.' && e.toast.actions.includes('View details')],
  ['marked-banner', 'the banner’s button names the project it restores',
    e => (e.banner?.buttons ?? []).some(b => b.text === 'Restore Home renovation')],
  ['archived-todos', 'the hidden count alone, no “Open a row”',
    e => String(e.todos ?? '').includes('Restore to view') && !String(e.todos ?? '').includes('Open a row')],
  ['late-refusal', 'nothing was archived, and why',
    e => String(e.writeError ?? '').includes('Nothing was archived: the workstreams under “Kitchen” changed since the list was shown.')],
  ['legacy-attic-tree', 'Legacy shelving, restored with its attic, drawn live under it',
    e => (e.tree ?? []).some(t => t.name === 'Legacy shelving'), [1440]],
  ['workstream-archive-url', 'the notice says where Archive is',
    e => String(e.notice ?? '').includes('Archive is Home renovation’s')],
];
/**
 * Profile 83's seven runtime contexts (Capture scope), light at 1440 and dark at 375. The connect
 * dialog and the setup step are new (`after`: the baseline has no control that opens them), so they
 * have no before. Each check reads what the plan's Visual acceptance names, from the after evidence.
 */
const card83 = (e, id) => (e.cards ?? []).find(c => c.id === id);
const AGENT83_CONTEXTS = [
  ['settings-agents', 'Connect agent in the header, the new intro, live cards with Connection setup',
    e => (e.mainButtons ?? []).some(b => b.name === 'Connect agent') && String(e.intro ?? '').startsWith('Connect an agent and choose what it may do.')
      && (e.cards ?? []).filter(c => !c.revoked).every(c => c.checkboxes.length === 7 && String(c.text ?? '').includes('Connection setup'))],
  ['agent-connect-dialog', 'Name, the grouped grants, Cancel then Connect',
    e => e.dialog?.name === 'Connect an agent' && (e.dialog.buttons ?? []).slice(-2).join('|') === 'Cancel|Connect' && /Name/.test(e.dialog.text ?? '') && /Workspace overview/.test(e.dialog.text ?? ''), null, true],
  ['agent-setup', 'the token, the HTTP settings and the stdio line, each with Copy, and Done',
    e => e.dialog?.name === 'Set up Zed' && ['Copy token', 'Copy settings', 'Copy command', 'Done'].every(b => (e.dialog.buttons ?? []).includes(b))
      && /CWM_MCP_TOKEN=prototype-agent-/.test(e.dialog.text ?? '') && /http:\/\/127\.0\.0\.1:\d+\/mcp/.test(e.dialog.text ?? ''), null, true],
  ['agent-revoke-confirm', 'a danger dialog that says it can’t be undone, Revoke last',
    e => e.dialog?.name === 'Revoke “Cursor”?' && /This can’t be undone/.test(e.dialog.text ?? '') && (e.dialog.buttons ?? []).join('|') === 'Cancel|Revoke'
      && card83(e, 'agent-cursor')?.revoked === false],
  ['agent-revoked-card', 'the Revoked pill and one sentence, no grant and no Revoke',
    e => { const c = card83(e, 'agent-old'); return Boolean(c?.revoked) && c.checkboxes.length === 0 && c.revoke === null && String(c.text ?? '').includes('Revoked. It can’t make calls, and none of its permissions apply.'); }],
  ['agent-saved', '“Saving…” in the saving card, and the other cards still operable',
    e => (card83(e, 'agent-claude')?.status ?? []).includes('Saving…')
      && (card83(e, 'agent-cursor')?.checkboxes ?? []).length === 7 && card83(e, 'agent-cursor').checkboxes.every(b => !b.disabled && b.ariaDisabled === null)],
  ['agents-empty-alex', 'Connect agent and the product sentence, no seed hint',
    e => (e.mainButtons ?? []).some(b => b.name === 'Connect agent') && String(e.empty ?? '').startsWith('No agent is connected to this workspace yet.') && !/agent-heavy/.test(e.empty ?? '')],
];
/**
 * Profile 84's six runtime contexts (Capture scope), light at 1440 and dark at 375, each a before/after
 * pair. Each check reads the words the plan's Visual acceptance names, from the after evidence.
 */
const VOCAB84_STORED = /_|\d{4}-\d{2}-\d{2}|\b(todo|active|upcoming|in progress)\b/;
const VOCAB84_CONTEXTS = [
  ['vocab-timeline-kitchen', 'Kitchen’s own row says Workstream; statuses and dates in words',
    e => (e.timeline ?? []).some(r => /^Kitchen\s*Workstream/.test(r ?? '')) && (e.timeline ?? []).length > 1 && (e.timeline ?? []).every(r => !VOCAB84_STORED.test(r ?? '')) && e.isoText === false],
  ['vocab-activity-added', 'the line names the Lighting jobs section, never “Kitchen” in quotes',
    e => String(e.activity?.[0] ?? '').includes('Added the Lighting jobs section') && (e.activity ?? []).every(r => !String(r).includes('“Kitchen”')) && e.isoText === false],
  ['vocab-progress', 'Tasks done, Estimate points, Percentage %, Use percentage',
    e => ['Tasks done', 'Estimate points', 'Use percentage'].every(n => (e.progressControls ?? []).includes(n)) && (e.progressControls ?? []).some(n => /^Percentage/.test(n ?? ''))],
  ['vocab-drawer-alex', 'To do · Overdue, Low/Medium/High, “Project · Alex private plan”, Estimate (points) and its hint',
    e => /Alex private plan/.test(e.drawer?.text ?? '') && /To do/.test(e.drawer?.text ?? '') && /Estimate \(points\)/.test(e.drawer?.text ?? '') && /Progress by Estimate points adds these up/.test(e.drawer?.text ?? '')
      && !/project-|_|\btodo\b/.test(e.drawer?.text ?? '') && (e.drawer?.priorities ?? []).map(p => p.text).join('|') === 'Low|Medium|High' && e.isoText === false],
  ['vocab-task-archive-action', 'the row action is Remove task, by name and title',
    e => /^Remove task /.test(e.focus?.name ?? '') && e.focus?.tag === 'BUTTON'],
  ['agent-revoked-once', 'one “Revoked.” sentence on the revoked card',
    e => e.revokedCard?.revokedSentences === 1],
];
/**
 * Profile 81.1's five runtime contexts (Capture scope), each at the theme and size the plan names (the sixth
 * element), and `record-rows` with no screenshot (the seventh). Each check reads the after evidence; record-rows
 * also reads the before: every routed record's row shows its defect there (a break inside a word, or a title
 * under half its row, as C82-L6-018 at `48fc14f`) and none after (R3.2).
 */
const near811 = (a, b) => Number.isFinite(a) && Number.isFinite(b) && Math.abs(a - b) <= 1;
const stacked811 = r => r.breaks === 0 && r.lines === 1 && r.pastRow === 0 && near811(r.nameBox?.left, r.rowContentLeft)
  && r.facts?.top >= r.nameBox?.bottom - 1 && r.control?.top >= r.facts?.bottom - 1 && near811(r.control?.left, r.nameBox?.left);
const LAYOUT811_CONTEXTS = [
  ['record-rows', 'each record’s row: a break or a squeezed title before, whole words at least half the row after',
    (e, was) => (e.rows ?? []).length === 7 && (was?.rows ?? []).length === 7 && e.rows.every(r => r.rows > 0 && r.breaks === 0 && r.share >= 0.5)
      && was.rows.every(r => r.rows > 0 && (r.breaks > 0 || r.share < 0.5)), null, false, [['light', 0]], true],
  ['archive-320', 'whole names, name · facts · restore control at the name’s edge, one gutter, More and the count in view',
    e => (e.archived ?? []).length === 3 && e.archived.every(stacked811) && e.overflow?.workspace <= 1 && e.header?.more?.right <= e.width && e.header?.count?.right <= e.width
      && near811(e.gutter?.archivedRegion?.left, e.gutter?.trackContentLeft), null, false, [['light', 320]]],
  ['dashboard-320', 'no Home row breaks a word or runs past its edge, no sideways scroll, one gutter',
    e => (e.widgetRows ?? []).length > 0 && e.widgetRows.every(r => r.breaks === 0 && r.pastRow === 0) && e.overflow?.workspace <= 1
      && near811(e.gutter?.dashboardGrid?.left, e.gutter?.workspaceContentLeft), null, false, [['light', 320]]],
  ['markdown-edit-short', 'the focused textarea and Save inside the workspace’s visible box; Save the one primary',
    e => e.editor?.focused === true && e.editor.textarea?.top >= e.editor.visible?.top - 1 && e.editor.save?.bottom <= e.editor.visible?.bottom + 1
      && (e.editor.primaries ?? []).join('|') === 'Save', null, false, [['dark', 375]]],
  ['archive-1440-restore-focused', 'the Markdown row’s Restore focused under its facts, at the name’s edge',
    e => e.focus?.name === 'Restore saved content for Markdown' && (e.archived ?? []).length === 3 && e.archived.every(stacked811), null, false, [['light', 1440]]],
];
/**
 * Profile 85.1's seven runtime contexts (Capture scope), each at the theme and size the plan names. Each check
 * reads the after evidence for the record's expected outcome.
 */
const opaque851 = color => typeof color === 'string' && /^rgb\(/.test(color);
const fits851 = m => m?.menu && m.menu.x >= 0 && m.menu.y >= 0 && m.menu.right <= m.viewport.width && m.menu.bottom <= m.viewport.height
  && (m.items ?? []).length > 0 && m.items.every(i => !i.clipped && i.x >= 0 && i.right <= m.viewport.width);
const COMB851_CONTEXTS = [
  ['shortcut-picker-tab', 'four Tabs from the first source’s Add reach the third source’s Add, never Section (W3-006)',
    e => (e.walk ?? []).length === 5 && e.walk.every(n => /^(Add|Preview) /.test(n ?? '')) && /^Add /.test(e.walk[4]), null, false, [['light', 1440], ['dark', 375]]],
  ['page-settings-dismissed', 'Pages opens without moving the canvas; the tap that closes it acts on nothing beneath (W1-014, W2-007)',
    e => Math.abs((e.firstFrameTop?.open ?? NaN) - (e.firstFrameTop?.closed ?? NaN)) <= 1 && e.tapped != null && e.popoverOpen === false && e.dialogOpened === false
      && e.collapsedAfter === 0 && (e.sectionMenuOpened ?? 0) === 0 && (e.checked === undefined || e.checked.after === e.checked.before), null, false, [['light', 375]]],
  ['sticky-add-stuck', 'the stuck bar is marked and solid; the arrived row is whole below it (W2-004)',
    e => e.stuck === true && e.dataStuck === true && opaque851(e.plate) && (e.width !== 375 || (e.arrivedRows > 0 && e.arrivedUnderBar === 0)), null, false, [['light', 375], ['dark', 1440]]],
  ['header-320', 'the h1 within the header’s first 72 px (L1-007)', e => Number.isFinite(e.h1FromHeader) && e.h1FromHeader <= 72, null, false, [['light', 320]]],
  ['more-320', 'More inside the viewport, at once and after 500 ms, no label clipped (note-2026-12-06-001)', e => fits851(e.t0) && fits851(e.t500), null, false, [['light', 320]]],
  ['pencil-320', 'the sidebar pencil menu inside the viewport, at once and after 500 ms, no label clipped', e => fits851(e.t0) && fits851(e.t500), null, false, [['light', 320]]],
];
/** Nodes this slice adds. */
const COMB851_OWN = /data-section-menu|section-tools|data-first-run-agents|data-project-summary|history-control__label|toast__details-link|lift--toast-narrow|product__short|breadcrumb--parent-narrow|data-page-settings-done/;
const contrast851 = { before: null, after: null };
/**
 * Profile 85.2's seven runtime contexts (Capture scope), light 1440 and dark 375 unless named. Each check reads the
 * after evidence for the record's expected outcome.
 */
const deeper852 = rows => {
  const work = (rows ?? []).filter(r => r.kind === 'work' && Number.isFinite(r.textX));
  const levels = [...new Set(work.map(r => r.depth))].sort((x, y) => x - y);
  const xs = levels.map(d => work.find(r => r.depth === d).textX);
  return levels.length >= 6 && xs.every((x, i) => i === 0 || x > xs[i - 1]);
};
const column852 = rows => {
  const at1 = (rows ?? []).filter(r => r.depth === 1 && Number.isFinite(r.textX));
  return at1.some(r => r.kind === 'page') && at1.some(r => r.kind === 'work') && Math.max(...at1.map(r => r.textX)) - Math.min(...at1.map(r => r.textX)) <= 1;
};
const trailing852 = rows => {
  const marks = (rows ?? []).flatMap(r => [r.doneRight, r.disclosureRight]).filter(Number.isFinite);
  return marks.length === 0 || Math.max(...marks) - Math.min(...marks) <= 1;
};
const COMB852_CONTEXTS = [
  ['tree-at-depth', 'every level steps right of its parent, pages and workstreams share a text x, done marks and disclosures share an edge (L1-014, L7-001, L1-015)',
    e => deeper852(e.rows) && column852(e.rows) && trailing852(e.rows)],
  ['undo-removal-feedback', 'the Undo says what is back, not “Undone: Removed …” (W1-011, W4-003)',
    e => /^Removed /.test(e.removed ?? '') && /is back\.$/.test(e.undone ?? '') && !/Undone|Removed/.test(e.undone ?? '')],
  ['project-failed-from-tree', 'the failure names Kitchen and its parent; the tree keeps the root with Kitchen current (L4-001)',
    e => /^\/projects\/project-kitchen/.test(e.url ?? '') && /Couldn’t load Kitchen/.test(e.heading ?? '') && e.within === 'In Home renovation'
      && e.rootLevel > 0 && (e.rows ?? []).some(r => r.name === 'Kitchen' && r.current) && !(e.actions ?? []).some(a => /Add workstream|Choose pages/.test(a)),
    null, false, [['light', 1440], ['dark', 1440]]],
  ['task-arrival', 'the arrived row reads “Opened from link”, and no row’s control sits under the bar (C2, K4)',
    e => e.arrived === 1 && /Opened from link/.test(e.row ?? '') && !/Linked/.test(e.row ?? '') && (e.obscured ?? []).length === 0
      && !(e.axe?.violations ?? []).some(v => v.id === 'target-size')],
  ['agent-modify-without-read', 'Modify tasks without Read tasks says what the agent can and can’t do (W4-011, L3-019)',
    e => /Without Read tasks it can add tasks and change one whose id it has, but it can’t list or look up tasks\./.test(e.card ?? '')],
  ['refused-conflict', 'a `conflict` stays transient: the sentence ends “Try again.” (Open question 3 (b))',
    e => e.code === 'conflict' && /^Couldn’t add the Markdown section\. Try again\.$/.test(e.alert ?? '')],
  ['refused-rule-violation', 'a refusal says so and why, offers no retry, and never quotes the host (L4-003, R21)',
    e => e.code === 'rule_violation' && /so trying again won’t change it\.$/.test(e.alert ?? '') && !/Try again|Audit refusal/.test(e.alert ?? '')],
];
/** Nodes this slice adds. */
const COMB852_OWN = /data-nav-add-workstream|data-nav-choose-pages|choice-group|tree-done|tree-icon|data-archived-line|data-task-overdue|date-field|data-project-failure-within|agents__note|data-agent-tasks-without-read|data-task-status|data-task-description/;
/** Profile 85.2's measured paths after R16 and R22: T02 and T08 lose the pencil's click; T04 counts its typed date (1 click, 11 keys). */
const COMB852_AFTER = { T02: [2, 19], T04: [1, 11], T08: [3, 0] };
/** Nodes whose layout this slice changes. */
const LAYOUT811_OWN = /data-archived|archived-region|archive-page|dashboard__|markdown-source/;
/** Nodes this slice adds or rewords. */
const VOCAB84_OWN = /data-task-owner|data-task-estimate-hint|data-progress-percent-unit|progress-section__percentage|timeline__date|data-agent-revoked-sentence|data-agent-status|data-task-delete|data-todo-delete/;
/** Nodes this slice adds. */
const AGENT83_OWN = /data-agent-connect|data-agent-setup|data-agent-revoke-confirm|data-agent-status|data-agent-permission-group|data-agent-revoked-sentence|permission-groups/;
/** T10's measured path (R7; Open question 3 (a), pending Gate 2): 3 clicks and 3 typed characters. */
const AGENT83_T10 = [3, 3];
/** Nodes this slice adds. */
const COMB3_OWN = /data-shortcut-source-off|data-page-archive-note|data-archive-settings-link|data-create-section-mode|data-create-shortcut-mode|data-create-shortcut-help|data-project-details-toggle|data-restore-undo|data-restore-open/;
/** Nodes this slice adds or renames. */
const COMB2_OWN = /data-project-archive-changed|data-history-retry|insertion-point__word|tool__word|history-control__word|data-nav-back|lift__actions/;
const COMB_STEP0 = { T01: [2, 16], T02: [3, 19], T03: [10, 38], T04: [1, 0], T05: [2, 0], T06: [2, 16], T07: [3, 0], T08: [4, 0], T09: [1, 0], T11: [1, 0], T12: [1, 0] };
/** Nodes this slice adds: the row mark, the arrival note and the date refusal. */
const COMB_OWN = /data-task-arrived|data-task-linked|data-section-arrival-note|data-due-date-error|data-task-due-date/;
const combChecks = [], combTaskRows = [], combEvidence = [];
const combStem = profile === '85.2' ? 'comb-fixes-85-2' : profile === '85.1' ? 'comb-fixes-85' : profile === '81.1' ? 'layouts' : profile === '84' ? 'vocabulary' : profile === '83' ? 'agent-connections' : profile === '82.3' ? 'comb-fixes-3' : profile === '82.2' ? 'comb-fixes-2' : 'comb-fixes';
if (['82.1', '82.2', '82.3', '83', '84', '81.1', '85.1', '85.2'].includes(profile)) {
  const optional821 = file => read(file).catch(e => { if (e.code === 'ENOENT') return null; throw e; });
  const [contexts, contextsBefore, tasks821, tasksBefore] = await Promise.all([optional821(join(verificationDir, combStem + '-contexts.json')), optional821(join(beforeDir, combStem + '-contexts.json')), optional821(join(verificationDir, combStem + '-verification.json')), optional821(join(beforeDir, combStem + '-verification.json'))]);
  combEvidence.push(contexts, contextsBefore);
  if (!contexts) failures.push({ reason: combStem + '-contexts.json missing' });
  if (!tasks821) failures.push({ reason: combStem + '-verification.json missing' });
  if (contexts && tasks821 && contexts.commit !== tasks821.commit) failures.push({ reason: 'runtime contexts and core tasks are from different commits', contexts: contexts.commit, tasks: tasks821.commit });
  if (verificationDir === afterDir && contexts && contexts.commit !== after.commit) failures.push({ reason: 'comb evidence is from another commit', evidence: contexts.commit, matrix: after.commit });
  const ownNodes = profile === '85.2' ? COMB852_OWN : profile === '85.1' ? COMB851_OWN : profile === '81.1' ? LAYOUT811_OWN : profile === '84' ? VOCAB84_OWN : profile === '83' ? AGENT83_OWN : profile === '82.3' ? COMB3_OWN : profile === '82.2' ? COMB2_OWN : COMB_OWN;
  for (const [context, shows, check, widths, afterOnly, panels, noShot] of profile === '85.2' ? COMB852_CONTEXTS : profile === '85.1' ? COMB851_CONTEXTS : profile === '81.1' ? LAYOUT811_CONTEXTS : profile === '84' ? VOCAB84_CONTEXTS : profile === '83' ? AGENT83_CONTEXTS : profile === '82.3' ? COMB3_CONTEXTS : profile === '82.2' ? COMB2_CONTEXTS : COMB_CONTEXTS) for (const [theme, width] of panels ?? COMB_P) {
    if (widths && !widths.includes(width)) continue;
    const find = evidence => evidence?.entries?.find(e => e.context === context && e.theme === theme && e.width === width);
    const entry = find(contexts), was = find(contextsBefore), cell = `${context}|${theme}|${width}`;
    const row = { context, theme, width, shows, before: was?.screenshot ?? null, after: entry?.screenshot ?? null, passed: false };
    combChecks.push(row);
    if (afterOnly ? was : (!was || was.error || (!noShot && !was.screenshot))) failures.push({ cell, reason: afterOnly ? 'a before for a context the baseline cannot open' : 'before context missing' });
    if (!entry || entry.error) { if (contexts) failures.push({ cell, reason: 'context missing or errored', error: entry?.error }); continue; }
    if (!check(entry, was)) { failures.push({ cell, reason: 'context check failed: ' + shows, focus: entry.focus, arrived: entry.arrived, status: entry.status, dueDate: entry.dueDate, failures: entry.failures, confirm: entry.confirm, undo: entry.undo }); continue; }
    if (entry.overflow?.document > entry.overflow?.viewport) { failures.push({ cell, reason: 'scrolls sideways', ...entry.overflow }); continue; }
    // 82.2's row-failure and task-list-partial contexts inject 500s; the browser logs each one. 82.3's
    // Undo and late-archive refusals are the host's own 409s, and late-refusal aborts the live events.
    const injected = profile === '82.2' && ['row-failure', 'task-list-partial'].includes(context);
    const refused = profile === '82.3' && ['undo-refusal-details', 'late-refusal'].includes(context);
    const aborted = profile === '82.3' && context === 'late-refusal';
    // 85.2's refusal contexts answer a faked 409, and the failed-project context a faked 500.
    const refused852 = profile === '85.2' && /^refused-/.test(context);
    const injected852 = profile === '85.2' && context === 'project-failed-from-tree';
    const consoleErrors = (entry.consoleErrors ?? []).filter(m => !((injected || injected852) && /^Failed to load resource: the server responded with a status of 500\b/.test(m))
      && !((refused || refused852) && /^Failed to load resource: the server responded with a status of 409\b/.test(m))
      && !(aborted && m === 'Failed to load resource: net::ERR_FAILED'));
    if (consoleErrors.length) { failures.push({ cell, reason: 'console errors', consoleErrors }); continue; }
    const own = (entry.axe?.violations ?? []).map(v => ({ id: v.id, nodes: v.nodes.filter(n => ownNodes.test(n.join(' '))) })).filter(v => v.nodes.length);
    if (own.length) { for (const v of own) failures.push({ cell, reason: 'axe ' + v.id + ' on this slice’s nodes', nodes: v.nodes }); continue; }
    const carried = new Set((was?.axe?.violations ?? []).flatMap(v => v.nodes.map(n => v.id + ':' + n.join(' '))));
    const fresh = (entry.axe?.violations ?? []).flatMap(v => v.id === 'color-contrast' ? [] : v.nodes.filter(n => !carried.has(v.id + ':' + n.join(' '))).map(n => ({ id: v.id, node: n })));
    if (fresh.length) { failures.push({ cell, reason: 'new axe nodes against the before context', nodes: fresh }); continue; }
    row.passed = true;
  }
  if (!tasksBefore) failures.push({ reason: 'before comb-fixes-verification.json missing' });
  for (const [id, [clicks, keystrokes]] of Object.entries(['84', '81.1', '85.1', '85.2'].includes(profile) ? { ...COMB_STEP0, T10: AGENT83_T10 } : profile === '83' ? { ...COMB_STEP0, T10: AGENT83_T10 } : COMB_STEP0)) {
    if (profile === '83' && id === 'T10') {
      // The baseline's T10 is the known dead end; after R1 it completes within the measured path.
      const was = tasksBefore?.tasks?.find(t => t.id === id), now = tasks821?.tasks?.find(t => t.id === id);
      combTaskRows.push({ id, step0: [clicks, keystrokes], before: was ? [was.clicks, was.keystrokes] : null, after: now ? [now.clicks, now.keystrokes] : null, status: now?.status ?? 'missing' });
      if (tasksBefore && (was?.status !== 'blocked' || was.steps?.filter(s => s.status === 'blocked').map(s => s.action).join() !== 'Find Connect agent control')) failures.push({ reason: 'T10: the before run is not the known dead end (a rig fault)', status: was?.status });
      if (!tasks821) continue;
      if (now?.status !== 'completed') failures.push({ reason: 'T10 did not complete', status: now?.status });
      else if (now.clicks > clicks || now.keystrokes > keystrokes) failures.push({ reason: 'T10 is above its measured path', baseline: [clicks, keystrokes], after: [now.clicks, now.keystrokes] });
      continue;
    }
    const was = tasksBefore?.tasks?.find(t => t.id === id), now = tasks821?.tasks?.find(t => t.id === id);
    const [limitClicks, limitKeys] = (profile === '85.2' && COMB852_AFTER[id]) || [clicks, keystrokes];
    combTaskRows.push({ id, step0: [clicks, keystrokes], ...(limitClicks !== clicks || limitKeys !== keystrokes ? { limit: [limitClicks, limitKeys] } : {}), before: was ? [was.clicks, was.keystrokes] : null, after: now ? [now.clicks, now.keystrokes] : null, status: now?.status ?? 'missing' });
    if (tasksBefore && (!was || was.clicks !== clicks || was.keystrokes !== keystrokes)) failures.push({ reason: `${id}: the before run differs from step 0 (a rig fault)`, step0: [clicks, keystrokes], before: was && [was.clicks, was.keystrokes] });
    if (!tasks821) continue;
    if (now?.status !== 'completed') failures.push({ reason: `${id} did not complete`, status: now?.status });
    else if (now.clicks > limitClicks || now.keystrokes > limitKeys) failures.push({ reason: `${id} is above its baseline`, baseline: [limitClicks, limitKeys], after: [now.clicks, now.keystrokes] });
  }
  // Profile 85.1, RX: every section tool at rest paints at least 3:1 in both themes.
  if (profile === '85.1') {
    [contrast851.after, contrast851.before] = await Promise.all([optional821(join(verificationDir, 'comb-fixes-85-contrast.json')), optional821(join(beforeDir, 'comb-fixes-85-contrast.json'))]);
    if (!contrast851.after) failures.push({ reason: 'comb-fixes-85-contrast.json missing' });
    else {
      if (contexts && contrast851.after.commit !== contexts.commit) failures.push({ reason: 'rest contrast and runtime contexts are from different commits', contrast: contrast851.after.commit, contexts: contexts.commit });
      for (const theme of ['light', 'dark']) {
        const painted = contrast851.after.results?.find(r => r.theme === theme)?.painted;
        if (!(painted >= 3)) failures.push({ reason: 'rest contrast below 3:1', theme, painted: painted ?? null });
      }
    }
  }
  const t10 = tasks821?.tasks?.find(t => t.id === 'T10');
  // Profiles 84's and 81.1's baselines already have Slice 83's connect path, so T10 is held to its step 0 count above.
  if (!['83', '84', '81.1', '85.1', '85.2'].includes(profile) && tasks821 && (t10?.status !== 'blocked' || t10.steps?.filter(s => s.status === 'blocked').map(s => s.action).join() !== 'Find Connect agent control')) failures.push({ reason: 'T10 differs from its known dead end (slice 8)', status: t10?.status });
}
const emptyArchivedChecks = [];
const eaPairs = profile === '79' ? EA_VISUAL_PAIRS.map(([context, theme, width, findings]) => {
  const find = evidence => evidence?.entries?.find(e => e.context === context && e.theme === theme && e.width === width);
  const present = e => e && !e.error && e.screenshot;
  const [was, now] = [find(eaBaseline), find(eaEvidence)];
  return { context, theme, width, findings, before: was?.screenshot ?? null, after: now?.screenshot ?? null, status: present(was) && present(now) ? 'paired' : present(was) ? 'before only' : present(now) ? 'after only' : 'missing before and after' };
}) : [];
if (profile === '79') {
  const fail = (reason, detail = {}) => failures.push({ reason: 'empty-archived: ' + reason, ...detail });
  for (const [phase, evidence] of [['before', eaBaseline], ['after', eaEvidence]]) if (!evidence?.complete || !evidence.entries?.length) fail('empty-archived-verification.json missing or incomplete', { phase });
  // The evidence must come from the builds the matrix compares, or a swapped or stale folder would pass.
  for (const [phase, evidence, matrix] of [['before', eaBaseline, before], ['after', eaEvidence, after]]) if (evidence && evidence.commit !== matrix.commit) fail('evidence commit differs from the matrix\'s', { phase, evidence: evidence.commit ?? null, matrix: matrix.commit ?? null });
  for (const pair of eaPairs) if (pair.status !== 'paired') fail('visual acceptance pair missing', pair);
  // The rig's table must be the plan's, row for row; the rig owns only each row's region.
  const rows = Array.isArray(eaEvidence?.rows) ? eaEvidence.rows : [];
  const keys = rows.map(eaRowKey);
  for (const r of EA_ROWS) if (!keys.includes(eaRowKey(r))) fail('context table row missing', { row: r });
  for (const r of rows) {
    if (!EA_ROWS.some(x => eaRowKey(x) === eaRowKey(r))) fail('context table row the plan does not list', { row: r });
    if (typeof r.region !== 'string' || !r.region) fail('invalid context table row', { row: r });
  }
  if (new Set(keys).size !== keys.length) fail('duplicate context table rows');
  // The probe looked for exactly the gate's list, and every entry of it still exists in the web source.
  if (JSON.stringify(eaEvidence?.writeControls ?? null) !== JSON.stringify(EA_WRITE_CONTROLS.map(([selector]) => selector))) fail('write-control list differs from the plan\'s', { recorded: eaEvidence?.writeControls ?? null });
  const missingHooks = [];
  for (const [selector, ...tokens] of EA_WRITE_CONTROLS) for (const token of tokens) if (!await webHook(token)) missingHooks.push({ selector, token });
  for (const token of EA_RULE_HOOKS) if (!await webHook(token)) missingHooks.push({ selector: null, token });
  if (missingHooks.length) fail('write-control or rule hooks not found in the web source: ' + missingHooks.map(h => h.token).join(', '), { missing: missingHooks });
  const visible = list => (list ?? []).filter(c => c.visible === true);
  const hooked = (list, hook) => visible(list).filter(c => c.hooks?.includes(hook));
  const norm = text => typeof text === 'string' ? text.replace(/\s+/g, ' ').trim() : '';
  const choices = new Map();
  for (const context of eaContexts) for (const [theme, width] of EA_VIEWS[context] ?? EA_ALL_VIEWS) {
    const at = { context, theme, width }, touch = width === 375;
    const find = evidence => evidence?.entries?.find(x => x.context === context && x.theme === theme && x.width === width);
    const e = find(eaEvidence), was = find(eaBaseline);
    if (!e || e.error) { fail('context not captured', { ...at, phase: 'after', error: e?.error ?? null }); continue; }
    if (!was || was.error) { fail('context not captured', { ...at, phase: 'before', error: was?.error ?? null }); continue; }
    runtimeGate(e, was, eaBaseline, at, fail, 'empty-archived', { idAnywhere: true });
    if (context === 'lab') {
      // The panel-relative Lab gate reads these boxes; an unchanged panel may move, never resize.
      const valid = panels => Array.isArray(panels) && panels.length > 0 && panels.every(p => p.id && isBox(p));
      if (!valid(e.panels) || !valid(was.panels)) { fail('Lab panel evidence missing', at); continue; }
      for (const panel of was.panels) if (!labPanels.has(panel.id)) {
        const now = e.panels.find(p => p.id === panel.id);
        if (!now || ['width', 'height'].some(k => Math.abs(now[k] - panel[k]) > 1)) fail('Lab unchanged specimen panel missing or resized', { ...at, panel: panel.id });
      }
      continue;
    }
    const checked = [];
    const check = (r, reason, detail = {}) => { checked.push(reason); fail(reason, { ...at, kind: r?.kind ?? null, region: r?.region ?? null, ...detail }); };
    // A failure's reason belongs inside a closed Details: never in the region's text, and revealed when opened.
    const reasonHidden = (r, text) => {
      if (!e.reason) { check(r, 'failure row with no injected reason'); return; }
      if (norm(text).includes(e.reason)) check(r, 'injected reason visible outside a closed Details');
      const scope = r.kind === 'restore-failure' ? 'app-archived-banner' : r.region;
      if (!e.detailsOpen?.regions?.find(x => x.region === scope)?.details?.some(d => d.open === true && d.text?.includes(e.reason))) check(r, 'Details does not reveal the injected reason');
    };
    for (const r of rows.filter(x => x.context === context)) {
      const page = r.snapshot ? e[r.snapshot] : e;
      const reg = page?.regions?.find(x => x.region === r.region);
      if (!reg?.present) { check(r, r.snapshot && !page ? 'snapshot missing: ' + r.snapshot : 'row region missing'); continue; }
      const text = norm(reg.text);
      if (r.kind === 'first-run' && !hooked(reg.controls, 'data-first-run-create').length) check(r, 'first-run row without the main-column New project');
      if (r.kind === 'not-first-run' && hooked(reg.controls, 'data-first-run-create').length) check(r, 'first-run block on a workspace that has a project');
      if (r.kind === 'create-focused') {
        if (e.pressed !== 'main') check(r, 'first run pressed the sidebar\'s New project, not the main column\'s', { pressed: e.pressed ?? null });
        if (!(page.focus?.visible === true && page.focus.hooks?.includes('data-create-project-name'))) check(r, 'creation form name field not focused', { focus: page.focus ?? null });
      }
      if (r.kind === 'archived-only-sidebar' && (!text.includes('No active projects.') || text.includes('No projects yet') || !visible(reg.controls).some(c => c.tag === 'a' && c.name === 'View archives' && c.href === '/settings/archived-projects')))
        check(r, 'archived-only sidebar without "No active projects." and its View archives link, or saying "No projects yet"', { text: text.slice(0, 200) });
      if (r.kind === 'read-only') {
        if (!Array.isArray(reg.writeControls)) check(r, 'write control evidence missing');
        else if (reg.writeControls.length) check(r, 'write control visible in a read-only region', { controls: reg.writeControls });
        const banner = page.banner;
        if (!banner || !isBox(banner.box)) check(r, 'read-only row without the banner');
        else {
          if (!isBox(page.header?.box) || banner.box.y < page.header.box.y + page.header.box.height - 1) check(r, 'banner not under the header', { banner: banner.box, header: page.header?.box ?? null });
          if (isBox(page.firstFrame) && banner.box.y + banner.box.height > page.firstFrame.y + 1) check(r, 'banner over the first section', { banner: banner.box, firstFrame: page.firstFrame });
          if (r.region === 'main' && (!isBox(reg.box) || banner.box.x < reg.box.x - 1 || banner.box.x + banner.box.width > reg.box.x + reg.box.width + 1)) check(r, 'banner outside the workspace', { banner: banner.box, main: reg.box ?? null });
          // Archived twice: Kitchen under an archived Home renovation names both.
          if (context === 'renovation-archived-kitchen' && !norm(banner.text).includes('archived, and so is')) check(r, 'archived-twice banner does not name both owners', { text: banner.text ?? null });
          if (!norm(banner.text).includes(EA_BANNER[context] ?? '\0')) check(r, 'banner sentence differs from the plan\'s', { expected: EA_BANNER[context] ?? null, text: banner.text ?? null });
          // The shared choice, Active preselected and visible, in the one option list (Open question 2 (a)).
          const [select, ...extra] = visible(banner.selects);
          if (!select || extra.length || select.value !== 'active' || select.selectedText !== 'Active' || JSON.stringify(select.options ?? null) !== EA_RESTORE_OPTIONS) check(r, 'banner restore choice is not one visible choice defaulting to Active in the shared list', { selects: banner.selects ?? null });
        }
        // Rename and Parent live in Edit details…, under More: both stay on a read-only project.
        const header = page.header?.controls ?? [];
        const usable = c => c.disabled !== true && c.ariaDisabled !== true;
        if (!header.some(c => c.hooks?.includes('data-project-more') && c.visible === true && usable(c)) || !header.some(c => c.hooks?.includes('data-project-edit-details') && usable(c))) check(r, 'read-only row without header rename and Parent (More › Edit details…)');
        const [what, sentence] = EA_READ_ONLY_TEXT[context] ?? [];
        if (sentence && !text.includes(sentence)) check(r, `read-only ${what} missing`, { expected: sentence, text: text.slice(0, 200) });
        if (r.hidden) {
          // Q7 as amended, on after rows only: a missing count fails; it is never read as 0.
          const n = e.hiddenItemCount, hook = `data-${r.hidden}-empty`;
          if (!Number.isInteger(n) || n < 0) check(r, 'read-only row with no recorded hiddenItemCount', { hiddenItemCount: n ?? null });
          else if (n !== EA_HIDDEN_COUNTS[context]) check(r, 'hiddenItemCount differs from Stage 0\'s number', { hiddenItemCount: n, expected: EA_HIDDEN_COUNTS[context] ?? null });
          else {
            const noun = r.hidden === 'todos' ? 'todo' : 'reflection';
            const want = n > 0 ? `Restore to view ${n} hidden ${noun}${n === 1 ? '' : 's'}.` : EA_ORDINARY[r.hidden];
            const shown = (reg.emptyHooks ?? []).filter(h => h.hook === hook);
            if (shown.length !== 1 || norm(shown[0].text) !== want) check(r, 'hidden-count sentence wrong', { hiddenItemCount: n, expected: want, shown });
            if (n > 0 && Object.values(EA_ORDINARY).some(s => text.includes(s))) check(r, 'ordinary sentence shown over hidden work', { hiddenItemCount: n });
          }
        }
      }
      if (r.kind === 'restored') {
        // None of the captured restores is the archived-twice case, so each ends with no banner and focus
        // on the project name heading; a Restore that did nothing keeps the banner and its own focus.
        const focus = page.focus;
        if (e.bannerPresent !== true || page.banner !== null || focus?.tag !== 'h1' || !focus.hooks?.includes('data-project-name')) check(r, 'restored row: banner left, or focus not on the project name heading', { bannerPresent: e.bannerPresent ?? null, banner: page.banner ?? null, focus: focus ?? null });
        // An own-project restore adds no toast; an ancestor's is a cross-owner write whose existing toast offers Undo and Open owner.
        const owner = EA_ANCESTOR_RESTORE[context];
        if (!owner && page.toast) check(r, 'own restore with a toast', { toast: page.toast });
        const toast = visible(page.toast?.controls);
        if (owner && !(toast.some(c => c.hooks?.includes('data-toast-undo') && c.name === 'Undo') && toast.some(c => c.tag === 'a' && c.hooks?.includes('data-toast-open') && c.name === `Open ${owner.name}` && c.href === owner.href)))
          check(r, 'ancestor restore without its cross-owner toast (Undo and Open owner)', { toast: page.toast ?? null, owner });
      }
      // The existing transition refusal (`history_conflict`), in the toast the header's Undo raises, naming the live child; not any failure.
      // Slice 79 Q9 (user decision): the toast says only "Couldn’t undo."; its View details opens a view naming the
      // child, focus on Close, Escape giving focus back to View details with the toast still open, and no axe violation.
      if (r.kind === 'undo-refused') {
        const details = e.refusalDetails ?? null, dt = norm(details?.text);
        const viewDetails = visible(page.toast?.controls).some(c => c.name === 'View details' && c.hooks?.includes('data-toast-details-open'));
        if (e.undoRefused !== true || page.banner !== null || !norm(page.toast?.text).startsWith('Couldn’t undo.') || /Legacy shelving|changed since/.test(norm(page.toast?.text)) || !viewDetails || !details || details.heading !== 'Couldn’t undo.'
          || !dt.includes('something it changed has changed since') || !dt.includes('Legacy shelving') || !details.focus?.includes('data-toast-details-close')
          || !details.closedFocus?.includes('data-toast-details-open') || details.toastOpenAfterClose !== true || (details.axe?.violations ?? [null]).length !== 0)
          check(r, 'undo-refused row without the short refusal toast and its View details naming Legacy shelving, or with the banner back', { undoRefused: e.undoRefused ?? null, toast: norm(page.toast?.text).slice(0, 300) || null, viewDetails, details: details ? { ...details, text: dt.slice(0, 300) } : null });
      }
      if (r.kind === 'restore-failure') {
        const banner = norm(page.banner?.text);
        if (e.bannerPresent !== true || !banner.includes('Couldn’t restore') || norm(page.header?.text).includes('Couldn’t restore')) check(r, 'restore failure not shown in the banner', { banner: banner || null });
        reasonHidden(r, banner);
      }
      if (r.kind === 'blocked-confirm') {
        if (hooked(reg.controls, 'data-project-archive-confirm-yes').length || visible(reg.controls).some(c => c.tag === 'button' && /^Archive\b/i.test(c.name ?? ''))) check(r, 'blocked confirmation with a commit button');
        const buttons = visible(reg.controls).filter(c => c.tag === 'button').map(c => c.name);
        if (JSON.stringify(buttons) !== '["Close"]') check(r, 'blocked confirmation does not offer Close only', { buttons });
        for (const child of r.links ?? []) if (!visible(reg.controls).some(c => c.tag === 'a' && c.href === EA_CHILD_ROUTES[child] && (c.name ?? '').startsWith(child))) check(r, 'blocked confirmation child without a link to its page', { child, route: EA_CHILD_ROUTES[child] ?? null });
      }
      if (r.kind === 'commit-confirm' && !hooked(reg.controls, 'data-project-archive-confirm-yes').length) check(r, 'commit-confirm row without its commit button');
      if (r.kind === 'late-refusal') {
        if (!text.includes('still has live workstreams. Archive them first.')) check(r, 'late refusal does not say what to do', { text: text.slice(0, 200) });
        reasonHidden(r, text);
      }
      if (r.kind === 'restore-choice') {
        // One visible choice, Active preselected; choosing changes it; option labels in sentence case, no placeholder.
        const [select, ...extra] = visible(reg.selects);
        const chosen = visible(e.chosen?.regions?.find(x => x.region === r.region)?.selects)[0];
        const options = select?.options ?? [];
        if (!select || extra.length || select.value !== 'active' || select.selectedText !== 'Active' || !options.length || options.some(o => !o.value || !/^[A-Z][a-z ]*$/.test(o.text ?? '')) || JSON.stringify(options) !== EA_RESTORE_OPTIONS || chosen?.value !== 'on_hold')
          check(r, 'restore choice is not one visible choice defaulting to Active in one casing', { select: select ?? null, extra: extra.length, chosen: chosen?.value ?? null });
        const view = theme + '|' + width;
        choices.set(view, [...(choices.get(view) ?? []), { context, options: JSON.stringify(options) }]);
      }
      if (r.kind === 'digest') {
        const listed = reg.digestOverdue, expected = Math.min(EA_DIGEST_OVERDUE[context] ?? 0, 5);
        if (!Array.isArray(listed) || listed.length !== expected || listed.some(x => !/^\/projects\/[^#]+#section-/.test(x.href ?? '') || !isBox(x.linkBox))) check(r, 'digest overdue rows do not each link to their owner section', { expected, listed: listed ?? null });
      }
      if (r.kind === 'owner-section') {
        const href = e.followed?.href, hash = typeof href === 'string' ? href.slice(href.indexOf('#') + 1) : null;
        if (e.overdueLinkPresent !== true || !href || page.url !== href || page.hashTarget?.visible !== true || page.hashTarget.id !== hash) check(r, 'overdue link did not land on its owner section', { followed: e.followed ?? null, url: page.url ?? null, hashTarget: page.hashTarget ?? null });
      }
      const source = (reg.sources ?? []).find(x => x.hooks?.includes('data-markdown-source'));
      if (r.kind === 'draft') {
        if (!e.typedDraft || source?.value !== e.typedDraft) check(r, 'draft row whose source is not the typed draft');
        if (EA_DRAFT_BACK.has(context) && (!text.includes('Your unsaved draft is back.') || !visible(reg.controls).some(c => c.name === 'Discard draft'))) check(r, 'draft row without "Your unsaved draft is back." and Discard draft');
      }
      if (r.kind === 'discarded' && (e.discardPresent !== true || typeof e.savedSource !== 'string' || source?.value !== e.savedSource)) check(r, 'discarded row whose source is not the saved text', { discardPresent: e.discardPresent ?? null });
      if (r.kind === 'preview' && !text.includes('Unsaved preview')) check(r, 'preview without the "Unsaved preview" caption');
      if (r.kind === 'count') {
        const frames = reg.frames ?? [];
        if (!frames.length) check(r, 'count row without a Task List frame');
        for (const f of frames) {
          const counts = [...(f.header ?? '').matchAll(/(\d+) tasks?\b/g)];
          const want = f.rows > 0 ? `${f.rows} task${f.rows === 1 ? '' : 's'}` : null;
          if (!Number.isInteger(f.rows) || (want ? counts.length !== 1 || counts[0][0] !== want : counts.length)) check(r, 'Task List count differs from its rendered rows', { header: f.header ?? null, rows: f.rows ?? null });
        }
      }
      if (r.kind === 'drag') {
        const d = e.drag;
        if (d?.dragging !== true || !Number.isFinite(d.firstRowTopBefore) || !Number.isFinite(d.firstRowTopDuring) || Math.abs(d.firstRowTopDuring - d.firstRowTopBefore) > 1) check(r, 'drag start moved the first row more than 1 px', { drag: d ?? null });
      }
      if (r.kind === 'todos-pending') {
        // The pending row's own Complete is gone (optimistic); every other row's Complete and Delete stays focusable.
        const writes = (reg.controls ?? []).filter(c => c.hooks?.some(h => h === 'data-todo-complete' || h === 'data-todo-delete'));
        const bad = writes.filter(c => c.disabled || c.ariaDisabled !== true);
        const focus = page.focus;
        if (!writes.some(c => c.hooks.includes('data-todo-complete')) || bad.length || !(focus?.hooks?.includes('data-todo-complete') && focus.ariaDisabled === true && focus.focusVisible === true))
          check(r, 'todos pending: a Complete or Delete is natively disabled, lacks aria-disabled, or focus skipped it', { bad: bad.map(c => c.name), focus: focus ?? null });
      }
    }
    emptyArchivedChecks.push({ context, theme, width, failures: checked.length, checks: checked });
  }
  for (const [view, list] of choices) if (list.length !== 2 || list[0].options !== list[1].options) fail('restore choices differ between Archive and Settings', { view, choices: list });
  const complete = t => t && t.status === 'completed' && t.deadEnds === 0 && Number.isFinite(t.clicks) && Number.isFinite(t.keystrokes);
  for (const [id, [clicks, keystrokes]] of Object.entries(EA_TASK_LIMITS)) {
    const now = Array.isArray(eaEvidence?.tasks) ? eaEvidence.tasks.find(t => t.id === id) : undefined;
    if (!complete(now) || now.clicks > clicks || now.keystrokes > keystrokes) fail('core task above the slice-78 after count or missing', { id, limit: { clicks, keystrokes }, after: now ?? null });
  }
}
const primitives = profile === '72' ? await optional(join(verificationDir, 'primitives-verification.json')) : null;
const primitivesLab = profile === '72' ? await optional(join(verificationDir, 'primitives-lab.json')) : null;
const baselinePrimitives = profile === '72' ? await optional(join(beforeDir, 'primitives-verification.json')) : null;
if (profile === '72' && !primitives) failures.push({ reason: 'primitives-verification.json missing; run the after capture with UX_PRIMITIVES=1' });
const baselineVerification = await read(join(beforeDir, 'depth-verification.json')).catch(error => {
  if (error.code === 'ENOENT') return null;
  throw error;
});
const rgb = hex => [1,3,5].map(i => parseInt(hex.slice(i,i+2),16));
const lum = color => color.map(v => v / 255).map(v => v <= .03928 ? v / 12.92 : ((v + .055) / 1.055) ** 2.4).reduce((s,v,i) => s + v * [.2126,.7152,.0722][i],0);
const ratio = (a,b) => (Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
// Each plane is measured over what really sits behind it. Panes and sheets rest on the ground:
// its solid colour and each art glow at full strength. Lifts float over page content, so they
// also keep the solid sheet and text-coloured busy content as backings.
const rgba = value => {
  const m = /^rgba?\(\s*([\d.]+)[\s,]+([\d.]+)[\s,]+([\d.]+)(?:\s*[/,]\s*([\d.]+)(%?))?\s*\)$/.exec(value ?? '');
  if (!m) return null;
  return { color: [m[1],m[2],m[3]].map(Number), alpha: m[4] === undefined ? 1 : Number(m[4]) / (m[5] ? 100 : 1) };
};
const composites = Object.entries(verification.tokens).map(([theme,t]) => {
  const get = key => t[`--${key}`];
  const ground = rgb(get('plane-ground-solid'));
  const strength = parseFloat(get('ground-art-strength')) / 100;
  const art = ['art-warm','art-cool','art-teal'].map(k => rgba(get(k)));
  if (art.some(a => !a) || !Number.isFinite(strength)) failures.push({ theme, reason:'ground-art tokens missing from depth-verification.json; composite contrast needs them' });
  const groundBackings = [ground, ...art.filter(Boolean).map(a => a.color.map((v,i) => v*a.alpha*strength + ground[i]*(1-a.alpha*strength)))];
  const backingsFor = plane => plane === 'lift' ? [...groundBackings, rgb(get('color-text')), rgb(get('plane-sheet-solid'))] : groundBackings;
  return { theme, rows: ['pane','sheet','lift'].map(plane => {
    const backings = backingsFor(plane);
    const tint = rgb(get(`plane-${plane}-tint`)), alpha = parseFloat(get(`plane-${plane}-alpha`))/100;
    const surfaces = backings.map(b => tint.map((v,i) => v*alpha+b[i]*(1-alpha)));
    return { plane, text: Math.min(...surfaces.map(b => ratio(rgb(get('color-text')),b))), muted: Math.min(...surfaces.map(b => ratio(rgb(get('color-text-muted')),b))), accentIndicator: Math.min(...surfaces.map(b => ratio(rgb(get('color-accent')),b))), focusIndicator: Math.min(...surfaces.map(b => ratio(rgb(get('focus-ring-color')),b))) };
  }), accentTextOnFill: ratio(rgb(get('color-accent-contrast')),rgb(get('color-accent'))) };
});
failures.push(...censusFailures);
const report = { objects, objectsBefore, objectVisualPairs, chrome, chromeBefore, placement, baselinePlacement, pre73Placement, placementPairs: placementPairs.map(({ before, after, beforeDir: _dir, ...pair }) => ({ ...pair, before: before?.screenshot ?? null, after: after?.screenshot ?? null })), profile, before: before.commit, after: after.commit, recaptures: after.recaptures ?? [], pairs: pairs.length, geometryFailures: failures, censusFailures, censusExceptions, intendedChanges, geometryReport, intentionalLabChanges: exceptions, contrast, composites, verification, baselineVerification, primitives, baselinePrimitives, lifts, liftBaseline, tasks, captureProvenance, finalBuild, feedback, feedbackFindings, feedbackVisualPairs, statesVisualPairs: stateVisualPairs, stateChecks, statesTasks: profile === '78' ? { before: stateBaseline?.tasks ?? null, after: stateEvidence?.tasks ?? null } : null, emptyArchivedPairs: eaPairs, emptyArchivedChecks, emptyArchivedTasks: profile === '79' ? { limits: EA_TASK_LIMITS, before: eaBaseline?.tasks ?? null, after: eaEvidence?.tasks ?? null } : null, navigationTree: profile === '81' ? { regions: nav81Report, census: nav81Census, tasks: nav81TaskRows, contexts: nav81Checks } : null, combFixes: ['82.1', '82.2', '82.3', '83', '84', '81.1', '85.1', '85.2'].includes(profile) ? { tasks: combTaskRows, contexts: combChecks, ...(profile === '85.1' ? { restContrast: { before: contrast851.before?.results ?? null, after: contrast851.after?.results ?? null } } : {}) } : null };
await writeFile(join(output, 'report.json'), JSON.stringify(report, null, 2));
const figure = (file, caption) => `<figure><figcaption>${esc(caption)}</figcaption><a href="${esc(file)}"><img loading="lazy" src="${esc(file)}" alt="${esc(caption)}"></a></figure>`;
// Profile 73's "Visual acceptance pairs" table: which findings each core cell demonstrates.
const shows = profile === '73' ? {
  'overdue-chaos-task-drawer-dark-1440': 'W1-032, W3-014', 'overdue-chaos-task-drawer-light-375': 'W2-016',
  'kitchen-more-dark-1440': 'W1-045, W2-027, W4-018', 'kitchen-more-light-375': 'W1-045, W2-027, W4-018',
  'kitchen-project-details-dark-1440': 'L3-025, L1-021, L2-006', 'kitchen-project-details-light-375': 'L3-025, L1-021, L2-006',
  'kitchen-archive-confirm-dark-1440': 'L2-006 (danger apart)', 'kitchen-page-settings-light-1440': 'L5-010',
  'kitchen-page-settings-light-375': 'L5-010', 'kitchen-section-create-light-1440': 'creation dialog lift paint only',
  'prototype-design-dark-1440': 'Lab lift foundations', 'prototype-design-light-1440': 'Lab lift foundations',
} : {};
const phoneExceptions = exceptions.filter(e => e.reason?.includes('Lab workspace phone overflow'));
const card = p => `<article><h3>${esc(p.id)}</h3>${shows[p.id] ? `<p>Shows ${esc(shows[p.id])}</p>` : ''}<div class="pair">${['before','after'].map(phase => figure(`${phase}-${p.id}.png`, phase)).join('')}</div></article>`;
const coreIds = profile === '75'
  ? ['kitchen-task-drawer-dark-1440', 'overdue-chaos-task-drawer-light-375', 'kitchen-section-create-light-1440', 'prototype-design-dark-1440', 'prototype-design-light-1440']
  : profile === '74'
  ? ['kitchen-remove-feedback-dark-1440', 'kitchen-remove-feedback-dark-375', 'kitchen-remove-feedback-light-1440', 'kitchen-remove-feedback-light-375', 'kitchen-page-settings-dark-1440', 'kitchen-page-settings-light-375', 'prototype-design-dark-1440', 'prototype-design-light-1440']
  : profile === '73'
  ? ['overdue-chaos-task-drawer-dark-1440', 'overdue-chaos-task-drawer-light-375', 'kitchen-more-dark-1440', 'kitchen-more-light-375', 'kitchen-project-details-dark-1440', 'kitchen-project-details-light-375', 'kitchen-archive-confirm-dark-1440', 'kitchen-page-settings-light-1440', 'kitchen-page-settings-light-375', 'kitchen-section-create-light-1440', 'prototype-design-dark-1440', 'prototype-design-light-1440']
  : profile === '72'
  ? ['busy-week-project-dark-1440', 'nested-projects-project-dark-1440', 'kitchen-section-create-light-1440', 'kitchen-more-dark-1440', 'archive-dark-1440', 'todos-light-1440', 'settings-agents-dark-1440', 'settings-light-1440', 'settings-archived-projects-light-1440', 'new-project-dark-1440', 'new-project-light-375', 'nested-projects-project-light-1440', 'kitchen-task-drawer-dark-1440', 'kitchen-more-light-375', 'kitchen-page-settings-light-375', 'archive-light-375', 'settings-agents-light-375', 'prototype-design-dark-1440', 'prototype-design-light-1440']
  : ['busy-week-project-dark-1440', 'busy-week-project-light-1440', 'agent-heavy-dashboard-dark-1440', 'kitchen-grid-light-375', 'prototype-design-dark-1440', 'prototype-design-light-1440'];
const core = coreIds.map(id => pairs.find(p => p.id === id)).filter(Boolean);
const extras = pairs.filter(p => !coreIds.includes(p.id));
const contrastTable = `<table><thead><tr><th>Theme</th><th>Before violations</th><th>Before incomplete</th><th>After violations</th><th>After incomplete</th></tr></thead><tbody>${['dark','light'].map(theme => {
  const count = (phase, field) => contrast.filter(c => c.theme === theme && c.phase === phase).reduce((sum,c) => sum+c[field],0);
  return `<tr><th>${theme}</th><td>${count('before','violations')}</td><td>${count('before','incomplete')}</td><td>${count('after','violations')}</td><td>${count('after','incomplete')}</td></tr>`;
}).join('')}</tbody></table>`;
const fmt = number => Number.isFinite(number) ? number.toFixed(2)+':1' : 'unavailable';
const compositeTable = `<table id="composite-contrast"><thead><tr><th>Theme</th><th>Plane</th><th>Text</th><th>Muted</th><th>Accent indicator</th><th>Focus indicator</th></tr></thead><tbody>${composites.flatMap(theme => theme.rows.map(row => `<tr><th>${esc(theme.theme)}</th><td>${row.plane}</td>${['text','muted','accentIndicator','focusIndicator'].map(key => `<td>${fmt(row[key])}</td>`).join('')}</tr>`)).join('')}</tbody></table><p>Accent text on fill: ${composites.map(theme => `${esc(theme.theme)} ${fmt(theme.accentTextOnFill)}`).join(' · ')}. Reference levels: text 4.5:1; indicators 3:1. Measurements are reported, not gated.</p>`;
const remaining = contrast.filter(c => c.phase === 'after').flatMap(c => c.acceptedExceptions.map(exception => ({ cell:c.cell, theme:c.theme, ...exception })));
const summary = new Map();
for (const result of remaining) {
  const key = result.theme+' '+result.id;
  summary.set(key,(summary.get(key) ?? 0)+result.nodes.length);
}
const serious = `<h3>Remaining serious exceptions</h3><p>${remaining.length ? [...summary].map(([key,count]) => `${esc(key)}: ${count} affected node assessments`).join(' · ') : 'No serious or critical axe violations remain in the captured cells.'}</p><p>Contrast exceptions are recorded under the October 14 contrast amendment. Every remaining serious result is listed below with its cell, selector and failure summary.</p><details><summary>All remaining serious and critical results (${remaining.length})</summary><pre>${esc(JSON.stringify(remaining,null,2))}</pre></details>`;
const auxiliary = [];
for (const group of verification.focus ?? []) {
  for (const ring of group.rings) {
    const baseline = baselineVerification?.focus?.find(focus => focus.theme === group.theme)?.rings.find(old => old.target === ring.target);
    auxiliary.push({ file:ring.screenshot, caption:`${group.theme} focus · ${ring.target} · ${ring.outline}`, baseline: baseline && { file:baseline.screenshot, caption:`before · ${baseline.outline}` } });
  }
}
for (const fallback of verification.fallbacks ?? []) {
  const baseline = baselineVerification?.fallbacks?.find(old => old.theme === fallback.theme && old.mode === fallback.mode);
  auxiliary.push({ file:fallback.screenshot, caption:`${fallback.theme} · ${fallback.mode}${fallback.simulated ? ' (simulated)' : ' (real emulation)'}`, baseline: baseline && { file:baseline.screenshot, caption:baseline.baselineSolidStyling ? 'before · baseline solid styling; no Depth fallback rule' : 'before' } });
}
if (verification.deviceTheme?.screenshot) auxiliary.push({ file:verification.deviceTheme.screenshot, caption:'Light device · explicit dark choice after reload' });
for (const forced of primitives?.forcedColors ?? []) {
  const baseline = baselinePrimitives?.forcedColors?.find(old => old.surface === forced.surface && old.theme === forced.theme);
  auxiliary.push({ file:forced.screenshot, caption:`forced colours · ${forced.surface} · ${forced.theme}`, baseline: baseline && { file:baseline.screenshot, caption:'before' } });
}
for (const lab of primitivesLab?.lab ?? []) auxiliary.push({ file:lab.screenshot, caption:`Lab Controls · ${lab.theme} · ${lab.width}` });
if (verification.lab?.screenshot) auxiliary.push({ file:verification.lab.screenshot, caption:'Light Lab · reset after live knob and reduced-motion checks' });
for (const item of auxiliary) {
  await copyFile(join(verificationDir,item.file),join(output,item.file));
  if (item.baseline) await copyFile(join(beforeDir,item.baseline.file),join(output,'before-'+item.baseline.file));
}
let verificationSection = `<section><h2>Runtime verification captures</h2><p>Verification run at ${esc(String(verification.commit ?? after.commit).slice(0,8))}. ${baselineVerification ? 'Keyboard and fallback captures pair genuine baseline and after evidence.' : 'Only after verification was supplied; baseline keyboard and fallback captures are unavailable.'} Keyboard focus after implementation uses the same computed outline on More, sidebar, navigation and dialog fields in both themes. Fallback captures show solid planes with no backdrop filter; the no-filter browser case is explicitly simulated. Device persistence and Lab reset are shown separately.</p><div class="verification">${auxiliary.map(item => `<article><h3>${esc(item.caption)}</h3><div class="pair">${item.baseline ? figure('before-'+item.baseline.file,item.baseline.caption) : ''}${figure(item.file,'after')}</div></article>`).join('')}</div></section>`;
if (profile === '73') {
  const source = await readFile(new URL('../../../../apps/e2e/lifts.spec.ts', import.meta.url), 'utf8').catch(error => { if (error.code === 'ENOENT') return null; throw error; });
  if (source) {
    await writeFile(join(output, 'lifts.spec.ts.txt'), source);
    const names = [...source.matchAll(/test\('([^']+)'/g)].map(match => match[1]);
    verificationSection += `<section><h2>Behaviour journeys</h2><p><a href="lifts.spec.ts.txt">Browser acceptance source</a>. These tests are defined for both themes at desktop and touch widths; the focus log above records the separate runtime observations.</p><ul>${names.map(name => `<li>${esc(name)}</li>`).join('')}</ul></section>`;
  }
  const liftImages = (lifts?.lifts ?? []).flatMap(entry => [{ file: entry.screenshot, caption: `${entry.theme} ${entry.kind}` }, ...(entry.fallbacks ?? []).map(fallback => ({ file: fallback.screenshot, caption: `${entry.theme} ${entry.kind} ${fallback.mode}` }))]).filter(entry => entry.file);
  for (const entry of liftImages) await copyFile(join(verificationDir, entry.file), join(output, entry.file));
  await writeFile(join(output, 'lifts-verification.json'), JSON.stringify(lifts, null, 2));
  await writeFile(join(output, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Slice 73 · Lifts and focus · Gate 2</title><style>:root{color-scheme:dark}body{font:16px/1.5 system-ui;background:#11151f;color:#f2f4fa;margin:24px}a{color:#ffad7f}.overview,.verification{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:20px}.overview{grid-template-columns:repeat(3,minmax(0,1fr));gap:12px}.overview h3{font-size:12px;overflow-wrap:anywhere;margin:0 0 4px}.overview img{height:130px}.overview figcaption{font-size:11px}.overview article{min-width:0}.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}img{width:100%;max-height:70vh;object-fit:contain;object-position:top}figure{margin:0}pre{white-space:pre-wrap;overflow-wrap:anywhere}td,th{padding:8px;border-bottom:1px solid #455}section{margin-block:30px}@media(max-width:700px){.overview,.verification,.pair{grid-template-columns:1fr}}</style><h1>Lifts and focus / Slice 73</h1>${captureProvenance ? `<p>Capture provenance: ${esc(captureProvenance.note)} ${finalBuild ? esc(finalBuild.note) : "Final rebuild evidence pending."} Asset hashes and byte counts are in the full report.</p>` : ""}<p>Gate 2 · awaiting visual acceptance. Before ${esc(before.commit.slice(0,8))} → after ${esc(after.commit.slice(0,8))}. ${pairs.length} paired cells · ${failures.length} gate failures. Closed-state boxes stay within 1 px. Open lifts and Lab changes are reported. All phone cells are checked for overflow${phoneExceptions.length ? ` (listed exception: ${esc(phoneExceptions.map(e => `${e.cell} ${e.region} ${e.scrollWidth}/${e.width} px, baseline ${e.baselineScrollWidth} px`).join("; "))} — the Lab has no phone layout and its overflow may not grow)` : ""}; open lifts are checked for named dialogs, valid roles and nested controls.</p><p><a href="report.json">Full gate report</a> · <a href="lifts-verification.json">Focus log and computed lift evidence</a>. Keyboard and touch journeys: apps/e2e/lifts.spec.ts (More, details, confirm, page settings, one lift, route focus, anchoring, canvas lift release) and apps/e2e/task-lifts.spec.ts (W3-014 drawer focus, below-fold drawer, sheet, forced close and reopen). The task drawer still displays the raw projectId fact, deferred to slice 9. Muted contrast is reported, without a gate.</p><section><h2>Visual acceptance</h2><div class="overview">${core.map(card).join('')}</div></section><details><summary>All ${pairs.length} pairs</summary>${[...core,...extras].map(card).join('')}</details><section><h2>Focus and layers</h2><p>Persistent layers are compared with each closed page. Transient blur is at most one. Focus logs cover W3-003, W3-005, W3-006, L5-009 and L5-010.</p><pre>${esc(JSON.stringify(lifts?.focus ?? [], null, 2))}</pre><div class="verification">${liftImages.map(entry => figure(entry.file, entry.caption)).join('')}</div></section><section><h2>Gate failures</h2><pre>${esc(JSON.stringify(failures, null, 2))}</pre><details><summary>Intended geometry movement</summary><pre>${esc(JSON.stringify(geometryReport, null, 2))}</pre></details></section><section><h2>Contrast</h2>${contrastTable}${compositeTable}${serious}</section>${verificationSection}</html>`);
}
if (profile === '74') {
  const shots = [...feedback?.visualFocus ?? [], ...feedback?.focus ?? []].filter(entry => entry.screenshot);
  for (const entry of shots) await copyFile(join(verificationDir, entry.screenshot), join(output, entry.screenshot));
  for (const entry of [...baselineFeedback?.visualFocus ?? [], ...baselineFeedback?.focus ?? []]) if (entry.screenshot) await copyFile(join(beforeDir, entry.screenshot), join(output, 'before-' + entry.screenshot));
  await writeFile(join(output, 'feedback-verification.json'), JSON.stringify(feedback, null, 2));
  const gaps = feedbackVisualPairs.filter(pair => pair.status !== 'paired');
  const mapping = `<table><thead><tr><th>Finding</th><th>Evidence</th><th>What to inspect</th></tr></thead><tbody>${feedbackFindings.map(finding => `<tr><th>${esc(finding.id)}</th><td>${finding.rows.map(row => `<a href="#feedback-${row}">${esc(row)}</a>`).join(', ')}</td><td>${esc(finding.proof)}</td></tr>`).join('')}</tbody></table>`;
  const gallery = feedbackGroups.map(group => group.rows).flat().concat('drawer-toast').filter((row, index, rows) => rows.indexOf(row) === index).map(row => {
    const entries = shots.filter(entry => entry.row === row);
    return `<section id="feedback-${row}"><h3>${esc(row)}</h3>${entries.length ? entries.map(entry => {
      const supplemental = feedback?.visualFocus?.some(other => other.row === row && other.theme === entry.theme && other.width === entry.width);
      const beforeShot = (!supplemental || entry.visualSupplement) && [...baselineFeedback?.visualFocus ?? [], ...baselineFeedback?.focus ?? []].find(old => old.row === row && old.theme === entry.theme && old.width === entry.width)?.screenshot;
      return `<article><h4>${esc(entry.theme)} · ${entry.width} · ${entry.visualSupplement ? 'supplemental visual capture' : 'measured runtime capture'}</h4><p>${beforeShot ? 'Genuine before / after pair.' : 'After only; baseline capture unavailable.'} Focus: ${esc(entry.active?.text ?? 'unavailable')}; intersects acted region: ${esc(entry.intersectsActedRegion ?? 'unavailable')}.</p><div class="pair">${beforeShot ? figure('before-' + beforeShot, 'before') : ''}${figure(entry.screenshot, 'after')}</div></article>`;
    }).join('') : '<p>No runtime screenshot supplied. See visual evidence gaps.</p>'}</section>`;
  }).join('');
  const visualAudit = `<table><thead><tr><th>Required pair</th><th>Status</th><th>Before</th><th>After</th></tr></thead><tbody>${feedbackVisualPairs.map(pair => `<tr><th>${esc(`${pair.row} · ${pair.theme} · ${pair.width}`)}</th><td>${esc(pair.status)}</td><td>${pair.before ? `<a href="${esc(pair.before)}">before</a>` : 'missing'}</td><td>${pair.after ? `<a href="${esc(pair.after)}">after</a>` : 'missing'}</td></tr>`).join('')}</tbody></table>`;
  await writeFile(join(output, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Slice 74 · Feedback · Gate 2</title><style>:root{color-scheme:dark}body{font:16px/1.5 system-ui;background:#11151f;color:#f2f4fa;margin:24px}a{color:#ffad7f}section{margin-block:28px}.overview{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}figure{margin:0;min-width:0}img{width:100%;max-height:80vh;object-fit:contain;object-position:top}th,td{text-align:left;padding:8px;border-bottom:1px solid #455}pre{white-space:pre-wrap;overflow-wrap:anywhere}@media(max-width:700px){.overview,.pair{grid-template-columns:1fr}}</style><h1>Feedback / Slice 74</h1><p>Gate 2 · awaiting visual acceptance. Matrix labels: before ${esc(before.commit)} → after ${esc(after.commit)}. Runtime verification label: ${esc(feedback?.commit ?? 'unavailable')}. Supplemental after source: ${esc(feedback?.visualProvenance?.sourceCommit ?? 'unavailable')} (working changes and build hash are in the full report).</p><p>${pairs.length} paired matrix cells · ${failures.length} gate failures. Closed-state boxes stay within 1 px except the listed removed 12 px header row. Toast and Lab movement is reported. <a href="report.json">Full gate report</a> · <a href="feedback-verification.json">Focus, clearance, blur and fallback evidence</a>.</p><section><h2>Visual evidence gaps</h2><p>${gaps.length} of ${feedbackVisualPairs.length} required visual acceptance pairs remain incomplete. Zero gate failures does not close these visual requirements or imply user acceptance. The Archive and Settings rows use dark and light respectively where the plan leaves theme open.</p>${visualAudit}</section><section><h2>Twenty findings and their evidence</h2><p>These map each finding to evidence to inspect. Behaviour assertions remain in feedback.spec.ts; screenshots alone do not prove focus, timing or a write-free route.</p>${mapping}</section><section><h2>Matrix before / after</h2><div class="overview">${core.map(card).join('')}</div></section><section><h2>Feedback runtime gallery</h2>${gallery}</section><details><summary>All ${pairs.length} matrix pairs</summary>${[...core,...extras].map(card).join('')}</details><section><h2>Gate failures</h2><pre>${esc(JSON.stringify(failures,null,2))}</pre><details><summary>Intended geometry changes</summary><pre>${esc(JSON.stringify(geometryReport,null,2))}</pre></details></section><section><h2>Contrast</h2><p>Contrast is reported only. Feedback-specific muted ratios, solid fallback measurements, suppression and blur counts are in the runtime evidence.</p>${contrastTable}${compositeTable}${serious}</section>${verificationSection}</html>`);
}
if (profile === '75') {
  const copied = new Set();
  for (const pair of placementPairs) {
    for (const [phase, entry, dir] of [['after', pair.after, verificationDir], ['before', pair.before, pair.beforeDir]]) {
      if (!entry?.screenshot || !dir) continue;
      const name = `${phase}-${pair.beforeSource === 'pre-73 build' && phase === 'before' ? 'pre73-' : ''}${entry.screenshot}`;
      if (!copied.has(name)) { await copyFile(join(dir, entry.screenshot), join(output, name)); copied.add(name); }
      pair[`${phase}File`] = name;
    }
  }
  await writeFile(join(output, 'placement-verification.json'), JSON.stringify({ after: placement, before: baselinePlacement, pre73: pre73Placement }, null, 2));
  const gaps = placementPairs.filter(pair => pair.status !== 'paired');
  const facts = entry => entry ? esc(JSON.stringify(Object.fromEntries(Object.entries(entry).filter(([key]) => !['row', 'theme', 'width', 'screenshot'].includes(key))))) : 'no entry';
  const anchor = pair => `placement-${esc(pair.row)}-${pair.theme}-${pair.width}`;
  const gallery = placementPairs.map(pair => `<article id="${anchor(pair)}"><h3>${esc(pair.row)} · ${pair.theme} · ${pair.width}</h3><p>${esc(pair.findings)} · before from the ${esc(pair.beforeSource)} · ${esc(pair.status)}</p><div class="pair">${pair.beforeFile ? figure(pair.beforeFile, 'before') : '<p>No before capture.</p>'}${pair.afterFile ? figure(pair.afterFile, 'after') : '<p>No after capture.</p>'}</div><details><summary>Measurements</summary><p>Before: <code>${facts(pair.before)}</code></p><p>After: <code>${facts(pair.after)}</code></p></details></article>`).join('');
  const audit = `<table><thead><tr><th>Pair</th><th>Status</th></tr></thead><tbody>${placementPairs.map(pair => `<tr><th><a href="#${anchor(pair)}">${esc(`${pair.row} · ${pair.theme} · ${pair.width}`)}</a></th><td>${esc(pair.status)}</td></tr>`).join('')}</tbody></table>`;
  await writeFile(join(output, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Slice 75 · Pending and placement · Gate 2</title><style>:root{color-scheme:dark}body{font:16px/1.5 system-ui;background:#11151f;color:#f2f4fa;margin:24px}a{color:#ffad7f}section{margin-block:28px}.overview{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:24px}.pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}figure{margin:0;min-width:0}img{width:100%;max-height:80vh;object-fit:contain;object-position:top}code,pre{white-space:pre-wrap;overflow-wrap:anywhere}th,td{text-align:left;padding:8px;border-bottom:1px solid #455}@media(max-width:700px){body{margin:12px}.overview,.pair{grid-template-columns:1fr}}</style><h1>Pending and placement / Slice 75</h1><p>Gate 2 · awaiting visual acceptance. Matrix: before ${esc(before.commit)} → after ${esc(after.commit)}. Placement runtime evidence: after ${esc(placement?.commit ?? 'unavailable')}, before ${esc(baselinePlacement?.commit ?? 'unavailable')}, pre-73 ${esc(pre73Placement?.commit ?? 'unavailable')}.</p><p>${pairs.length} paired matrix cells · ${failures.length} gate failures. Closed-state boxes stay within 1 px; the task drawer, the creation dialog and the Lab are reported. Gated runtime facts: pending row under 100 ms, drawer cue and row under 100 ms, reveal with heading focus, the long-list row and field in view, the list held within 1 px, failures on their objects, blank names refused on the field, and T03 at most 10 clicks and 38 keystrokes. Behaviour assertions also run in apps/e2e/placement.spec.ts. <a href="report.json">Full gate report</a> · <a href="placement-verification.json">Runtime measurements</a>.</p><section><h2>Visual evidence gaps</h2><p>${gaps.length} of ${placementPairs.length} visual acceptance pairs are incomplete. Zero gate failures does not mean user acceptance.</p>${audit}</section><section><h2>Visual acceptance</h2>${gallery}</section><section><h2>Matrix before / after</h2><div class="overview">${core.map(card).join('')}</div></section><details><summary>All ${pairs.length} matrix pairs</summary>${[...core, ...extras].map(card).join('')}</details><section><h2>Gate failures</h2><pre>${esc(JSON.stringify(failures, null, 2))}</pre><details><summary>Reported geometry movement</summary><pre>${esc(JSON.stringify(geometryReport, null, 2))}</pre></details></section><section><h2>Contrast</h2><p>Reported only.</p>${contrastTable}${compositeTable}${serious}</section>${verificationSection}</html>`);
}
if (!['73', '74', '75', '76'].includes(profile))
await writeFile(join(output, 'index.html'), `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${profile === '72' ? 'Slice 72 · Primitives' : 'Slice 71 · Depth'} · Gate 2</title><style>:root{color-scheme:dark}
body{font:16px/1.5 system-ui;background:#11151f;color:#f2f4fa;margin:24px}h1{margin-bottom:0}h2{font-size:21px}h3{font-size:15px;overflow-wrap:anywhere}p{max-width:110ch}a{color:#ffad7f}section,details{margin-block:24px}.overview{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px}.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}figure{margin:0;min-width:0}img{width:100%;max-height:75vh;object-fit:contain;object-position:top;background:#20253a}.overview img{height:190px}.verification{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:20px}.verification img{height:220px}figcaption{font-size:13px}pre{white-space:pre-wrap;overflow-wrap:anywhere}table{border-collapse:collapse;font-variant-numeric:tabular-nums}th,td{text-align:left;padding:8px 14px;border-bottom:1px solid #394156}summary{cursor:pointer}article{margin-bottom:24px}@media(max-width:900px){.overview,.verification{grid-template-columns:repeat(2,minmax(0,1fr))}}@media(max-width:600px){body{margin:12px}.overview,.verification,.pair{grid-template-columns:1fr}table{font-size:12px}th,td{padding:5px}}
</style><h1>${profile === '72' ? 'Primitives / Slice 72' : 'Depth / Slice 71'}</h1><p>Gate 2 · awaiting visual acceptance. Before ${esc(before.commit.slice(0,8))} → after ${esc(after.commit.slice(0,8))}. ${profile === '72' ? 'Shared control primitives adopted on every product surface.' : 'V2: blurred panes, translucent sheets without blur.'}</p><p>${pairs.length} paired cells · ${failures.length} ${profile === '72' ? 'gate failures (census, axe names, overflow) · ' + censusExceptions.length + ' listed census exceptions · ' + intendedChanges.length + ' cells with intended control renames · ' + geometryReport.length + ' cell families with reported geometry movement. Geometry is reported, not gated, in this slice.' : 'geometry failures · ' + exceptions.length + ' intentional Lab additions. All other recorded boxes must stay within 1px.'} Click any image for full resolution. <a href="report.json">Full geometry and axe report</a></p><section><h2>Visual acceptance</h2><div class="overview">${core.map(card).join('')}</div></section><details><summary>All ${pairs.length} before / after pairs</summary>${[...core,...extras].map(card).join('')}</details>${profile === '72' ? `<section><h2>Control census</h2><p>Gated: product-scope controls are at least 24 px with a pointer and 44 px tall on touch, buttons use at most two heights and fields one, no 375 cell scrolls sideways, and axe reports no select-name, aria-progressbar-name or button-name violation.</p><h3>Failures (${censusFailures.length})</h3><pre>${esc(JSON.stringify(censusFailures,null,2))}</pre><details><summary>Listed exceptions and their owners (${censusExceptions.length})</summary><pre>${esc(JSON.stringify(censusExceptions,null,2))}</pre></details><details><summary>Intended control renames and count changes (${intendedChanges.length} cells)</summary><pre>${esc(JSON.stringify(intendedChanges,null,2))}</pre></details><details><summary>Reported geometry movement (${geometryReport.length})</summary><pre>${esc(JSON.stringify(geometryReport,null,2))}</pre></details></section>` : ''}<section><h2>Contrast report</h2><p>Axe counts are affected-node assessments summed across captured cells in each theme. Incomplete translucent-background assessments are included; the same node may be assessed on several surfaces.</p>${contrastTable}<h3>Worst-case composite contrast</h3><p>Backings are what really sits behind each plane. Panes and sheets sit on the ground: its solid colour and each art glow at full strength. Lifts float over page content, so they are also measured over the solid sheet and text-coloured busy content. Values below use the after tokens.</p>${compositeTable}${serious}<details><summary>Per-cell before / after axe counts and all accepted exceptions</summary><pre>${esc(JSON.stringify(contrast,null,2))}</pre></details></section>${verificationSection}</html>`);
if (profile === '76') {
  const baselineChrome = chromeBefore;
  const gallery = [];
  for(const entry of chrome?.entries??[]) {
    const baseline=baselineChrome?.entries?.find(old=>old.project===entry.project && (old.layout??'flow')===(entry.layout??'flow') && old.theme===entry.theme && old.width===entry.width);
    for(const field of ['screenshot','restHitScreenshot','hitScreenshot','pendingScreenshot']) {
      if(!entry[field] && !baseline?.[field])continue;
      const pictures=[];
      for(const [phase,item,dir] of [['before',baseline,beforeDir],['after',entry,verificationDir]])if(item?.[field]) {
        const file=phase+'-'+item[field];await copyFile(join(dir,item[field]),join(output,file));pictures.push(figure(file,phase));
      }
      gallery.push('<article><h3>'+esc(entry.project+' '+(entry.layout??'flow')+' '+entry.theme+' '+entry.width+' '+({screenshot:'at rest',restHitScreenshot:'rest hit map',hitScreenshot:'active hit map',pendingScreenshot:'100ms after Collapse'})[field])+'</h3><div class="pair">'+pictures.join('')+'</div></article>');
    }
  }
  const measured='<table><tr><th>Context</th><th>Rest hits before → after</th><th>Move opacity</th><th>Title offset px</th><th>Worst collapse ms</th></tr>'+(chrome?.entries??[]).map(entry=>{
    const was=baselineChrome?.entries?.find(old=>old.project===entry.project && (old.layout??'flow')===(entry.layout??'flow') && old.theme===entry.theme && old.width===entry.width);
    const hits=e=>{const points=(e?.restHitMap??[]).flatMap(mark=>mark.points);return points.filter(point=>point.hit).length+'/'+points.length;};
    const move=e=>e?.rest?.frames?.[0]?.tools?.find(tool=>/^Move /.test(tool.name??''))?.opacity??'—';
    return '<tr><td>'+esc(entry.project+' '+(entry.layout??'flow')+' '+entry.theme+' '+entry.width)+'</td><td>'+hits(was)+' → '+hits(entry)+'</td><td>'+move(was)+' → '+move(entry)+'</td><td>'+esc(was?.rest?.frames?.[0]?.titleOffset??'—')+' → '+esc(entry.rest?.frames?.[0]?.titleOffset??'—')+'</td><td>'+esc(was?.collapse?.worstMs?.toFixed(1)??'—')+' → '+esc(entry.collapse?.worstMs?.toFixed(1)??'—')+'</td></tr>';
  }).join('')+'</table>';
  const findings='<table><tr><th>Finding</th><th>Evidence</th></tr>'+[
    ['W1-017, L3-001','Persistent Add and faint insertion marks: rest pairs'],['W1-018','Rest and active hit-map pairs and all nine probes per mark'],['L3-002','Quiet tools and end resize handle: rest pairs and resize measurement'],['W1-029, L1-006 (part)','Title icon aligns with content; project header edge deferred to slice7'],['L1-015','375 touch pairs: no rest line or danger ink'],['W3-011','Flow and grid Tab walks, gap stops separate'],['L6-009, W1-021, W2-006, L5-002, W4-025','ARIA names and browser heading assertions'],['L3-003','Visible Rename tool, prefilled selection and no-op saves in unit/browser checks'],['L3-018 (part)','Shortcut read-only cue and unlink mark; inert rows deferred to slice6'],['L3-016','100ms-after-click pair, five delayed PATCH timings, refusal and owed-read browser paths']
  ].map(([id,proof])=>'<tr><th>'+esc(id)+'</th><td>'+esc(proof)+'</td></tr>').join('')+'</table><p>L6-010 and W1-028 are handed to slice9 and are not claimed here.</p>';
  await writeFile(join(output, 'chrome-verification.json'), JSON.stringify(chrome, null, 2));
  await writeFile(join(output, 'index.html'), '<!doctype html><html><meta charset="utf-8"><title>Slice 76 · Section chrome · Gate 2</title><style>body{font:16px system-ui;margin:24px;background:#11151f;color:#f2f4fa}img{width:100%;max-height:650px;object-fit:contain}.pair{display:grid;grid-template-columns:1fr 1fr}pre{white-space:pre-wrap}a{color:#ffad7f}</style><h1>Section chrome / Slice 76</h1><p>Gate 2 · awaiting visual acceptance. '+pairs.length+' paired cells · '+failures.length+' gate failures.</p><nav><a href="#measurements">Measurements</a> · <a href="#runtime">Runtime pairs</a> · <a href="#checks">Checks</a> · <a href="report.json">Full gate report</a></nav><h2 id="measurements">Measured chrome</h2>'+measured+'<h2>Findings</h2>'+findings+'<h2 id="runtime">Runtime before / after</h2>'+gallery.join('')+'<details><summary>All '+pairs.length+' matrix before / after pairs</summary>'+pairs.map(card).join('')+'</details><details><summary>Full runtime observations</summary><pre>'+esc(JSON.stringify(chrome,null,2))+'</pre></details><h2 id="checks">Checks and gate failures</h2><p><a href="checks.md">Complete check list and every e2e journey</a></p><pre>'+esc(JSON.stringify(failures,null,2))+'</pre><h2>Contrast (reported only)</h2>'+contrastTable+'</html>');
}
if (profile === '77') {
  const gallery=[],featured=[];
  const specimenShot=after.cells.find(cell=>cell.id==='prototype-design-dark-1440')?.artifacts?.scrolls?.find(file=>file.endsWith('.scroll-0-6.png'));
  if(specimenShot) {
    const file='after-'+specimenShot;await copyFile(join(afterDir,specimenShot),join(output,file));
    featured.push('<article><h3>After only: six Object rows states</h3><p>The new primitive specimens appear together in this existing Lab scroll capture. The baseline has no corresponding six-state panel.</p>'+figure(file,'After · link, static, high priority, overdue, finished and read-only')+'</article>');
  }
  const selected=new Set(['timeline-busy|dark|1440','task-list|light|1440','task-list|dark|375','todos|light|1440','todos|dark|375','dashboard-overdue-chaos-user-demo|dark|1440','dashboard-overdue-chaos-user-demo|light|375','dashboard-owner|dark|1440','dashboard-nested-projects-user-demo|light|1440','dashboard-agent-heavy-user-demo|dark|1440','timeline|dark|1440','timeline|light|375','shortcut|dark|1440','shortcut|light|375','shortcut-empty|dark|1440','shortcut-empty|light|375','picker-preview|dark|1440','picker-preview|light|375','drag|dark|1440','archived-projects|light|1440','archived-projects-root|light|1440','progress|dark|1440','progress|light|1440','reflections|dark|1440','lab|dark|1440']);
  for (const entry of objects?.entries??[]) {
    const was=objectsBefore?.entries?.find(e=>e.row===entry.row && e.theme===entry.theme && e.width===entry.width);
    const pictures=[];
    for(const [phase,item,dir] of [['before',was,beforeDir],['after',entry,verificationDir]]) if(item?.screenshot) {
      const file=phase+'-'+item.screenshot;await copyFile(join(dir,item.screenshot),join(output,file));pictures.push(figure(file,phase));
    }
    const visual='<article><h3>'+esc(entry.row+' '+entry.theme+' '+entry.width)+'</h3><div class="pair">'+pictures.join('')+'</div></article>';
    gallery.push(visual);if(selected.has([entry.row,entry.theme,entry.width].join('|')))featured.push(visual);
    if(entry.row==='dashboard-owner')for(const field of ['hoverScreenshot','focusScreenshot']) {
      const pictures=[];
      for(const [phase,item,dir] of [['before',was,beforeDir],['after',entry,verificationDir]])if(item?.[field]) {
        const file=phase+'-'+item[field];await copyFile(join(dir,item[field]),join(output,file));pictures.push(figure(file,phase+(phase==='before'&&field==='focusScreenshot'?' · inert title cannot receive focus':'')));
      }
      const visual='<article><h3>'+esc(field==='hoverScreenshot'?'Overdue dashboard title · hover':'Overdue dashboard title · keyboard focus')+' '+esc(entry.theme+' '+entry.width)+'</h3><div class="pair">'+pictures.join('')+'</div></article>';
      gallery.push(visual);if((entry.theme==='dark'&&entry.width===1440)||(entry.theme==='light'&&entry.width===375))featured.push(visual);
    }
  }
  const costs='<table><tr><th>Task</th><th>Before clicks / keys</th><th>After clicks / keys</th><th>Before → after</th></tr>'+(objects?.tasks??[]).map(task=>{
    const was=objectsBefore?.tasks?.find(t=>t.id===task.id);
    return '<tr><th>'+esc(task.id)+'</th><td>'+esc(was?.clicks)+' / '+esc(was?.keystrokes)+'</td><td>'+esc(task.clicks)+' / '+esc(task.keystrokes)+'</td><td>'+esc(was?.status)+' → '+esc(task.status)+'</td></tr>';
  }).join('')+'</table>';
  const aria=(objects?.entries??[]).filter(e=>e.row==='dashboard-agent-heavy-user-demo'&&e.width===1440).map(entry=>{
    const was=objectsBefore?.entries?.find(e=>e.row===entry.row&&e.theme===entry.theme&&e.width===entry.width);
    return '<details><summary>ARIA snapshots: agent-heavy '+esc(entry.theme)+' 1440 (L5-023)</summary><div class="pair"><pre>'+esc(was?.aria??'Missing before')+'</pre><pre>'+esc(entry.aria??'Missing after')+'</pre></div></details>';
  }).join('');
  await writeFile(join(output,'objects-verification.json'),JSON.stringify(objects,null,2));
  await writeFile(join(output,'index.html'),'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Slice 77 · Objects · Gate 2</title><style>body{font:16px system-ui;margin:24px;background:#11151f;color:#f2f4fa}img{width:100%;max-height:650px;object-fit:contain}.pair{display:grid;grid-template-columns:1fr 1fr}pre{white-space:pre-wrap}a{color:#ffad7f}@media(max-width:700px){.pair{grid-template-columns:1fr}}</style><h1>Objects / Slice 77</h1><p>Gate 2 · awaiting visual acceptance. '+pairs.length+' paired matrix cells · '+failures.length+' gate failures.</p><p><a href="report.json">Full gate report</a> · <a href="objects-verification.json">Title alignment and core tasks</a></p><h2>Core task costs</h2>'+costs+aria+'<h2>Visual acceptance before / after</h2>'+featured.join('')+'<details><summary>All runtime pairs</summary>'+gallery.join('')+'</details>'+'<h2>Visual acceptance inventory</h2><pre>'+esc(JSON.stringify(objectVisualPairs,null,2))+'</pre><h2>Findings</h2><p>L2-014: shared row treatments and Reflections accent. L2-015, L1-016, L3-019, W2-023: Task List and Todos anatomy and wrapping. W1-031, W2-014, W3-013, W4-012, L3-024: overdue dashboard owner. L5-023: agent-heavy ARIA snapshot. L7-017: Active Projects ancestor path. L1-010, L3-015, note-002: Timeline columns. L3-018, L4-016, W1-042, W2-025: shortcut source rows. W1-040, W2-024: grouped picker Preview. L3-017: mid-drag cue. W4-035: Archived projects ancestors. note-003: active Progress formula.</p><h2>Matrix before / after</h2>'+pairs.map(card).join('')+'<h2>Checks and gate failures</h2><pre>'+esc(JSON.stringify(failures,null,2))+'</pre><h2>Contrast (reported only)</h2>'+contrastTable+'</html>');
}
if (profile === '78') {
  const copied = new Set();
  const copy = async (phase, dir, file) => {
    if (!file) return null;
    const name = phase + '-' + file;
    if (!copied.has(name)) { await copyFile(join(dir, file), join(output, name)); copied.add(name); }
    return name;
  };
  const find = (evidence, context, theme, width) => evidence?.entries?.find(e => e.context === context && e.theme === theme && e.width === width);
  const extras = [['detailsOpenScreenshot', 'Details open'], ['afterPinPressScreenshot', 'after pressing the pin'], ['afterRetryScreenshot', 'after Try again'], ['afterCancelScreenshot', 'after Cancel']];
  const featured = [];
  for (const pair of stateVisualPairs) {
    const was = find(stateBaseline, pair.context, pair.theme, pair.width), now = find(stateEvidence, pair.context, pair.theme, pair.width);
    const pictures = [];
    for (const [phase, item, dir] of [['before', was, beforeDir], ['after', now, verificationDir]]) if (item?.screenshot && !item.error) pictures.push(figure(await copy(phase, dir, item.screenshot), phase));
    // The workspace scrolls inside the page, so a full-page shot is the viewport: the rig's focus shot is scrolled to the region.
    const focused = [];
    for (const [phase, item, dir] of [['before', was, beforeDir], ['after', now, verificationDir]]) if (item?.focusScreenshot && !item.error) focused.push(figure(await copy(phase, dir, item.focusScreenshot), phase + ' · scrolled to the region'));
    const more = [];
    for (const [field, caption] of extras) if (now?.[field]) more.push(figure(await copy('after', verificationDir, now[field]), 'after · ' + caption));
    featured.push(`<article id="pair-${esc(pair.context)}-${pair.theme}-${pair.width}"><h3>${esc(`${pair.context} · ${pair.theme} · ${pair.width}`)}</h3><p>${esc(pair.findings)} · ${esc(pair.status)}</p><div class="pair">${pictures.join('')}</div>${focused.length ? `<div class="pair">${focused.join('')}</div>` : ''}${more.length ? `<div class="pair">${more.join('')}</div>` : ''}</article>`);
  }
  const costs = '<table><tr><th>Task</th><th>Before clicks / keys</th><th>After clicks / keys</th><th>Before → after</th></tr>' + [...Array.from({ length: 9 }, (_, i) => 'T' + String(i + 1).padStart(2, '0')), 'T11', 'T12'].map(id => {
    const was = stateBaseline?.tasks?.find?.(t => t.id === id), now = stateEvidence?.tasks?.find?.(t => t.id === id);
    return `<tr><th>${esc(id)}</th><td>${esc(was?.clicks ?? '—')} / ${esc(was?.keystrokes ?? '—')}</td><td>${esc(now?.clicks ?? '—')} / ${esc(now?.keystrokes ?? '—')}</td><td>${esc(was?.status ?? 'missing')} → ${esc(now?.status ?? 'missing')}</td></tr>`;
  }).join('') + '</table>';
  const table = '<table><tr><th>Context</th><th>Region</th><th>Kind</th><th>Recovery</th><th>Details</th><th>Empty hook</th><th>Pinned</th><th>Failed checks (all views)</th></tr>' + (stateEvidence?.rows ?? []).map(r => {
    const failed = stateChecks.filter(c => c.context === r.context).reduce((n, c) => n + c.failures, 0);
    return `<tr><td>${esc(r.context)}</td><td><code>${esc(r.region)}</code></td><td>${esc(r.kind)}</td><td>${esc(r.recovery)}</td><td>${r.details ? 'yes' : 'no'}</td><td>${esc(r.emptyHook ?? '—')}</td><td>${esc(r.pinned ?? '—')}</td><td>${failed}</td></tr>`;
  }).join('') + '</table>';
  const gaps = stateVisualPairs.filter(pair => pair.status !== 'paired');
  await writeFile(join(output, 'states-verification.json'), JSON.stringify({ after: stateEvidence, before: stateBaseline }, null, 2));
  await writeFile(join(output, 'index.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Slice 78 · States · Gate 2</title><style>body{font:16px/1.5 system-ui;margin:24px;background:#11151f;color:#f2f4fa}img{width:100%;max-height:650px;object-fit:contain;object-position:top}.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}figure{margin:0;min-width:0}pre,code{white-space:pre-wrap;overflow-wrap:anywhere}a{color:#ffad7f}th,td{text-align:left;padding:6px 10px;border-bottom:1px solid #394156}@media(max-width:700px){body{margin:12px}.pair{grid-template-columns:1fr}}</style><h1>States: failures and loading / Slice 78</h1><p>Gate 2 · awaiting visual acceptance. Matrix: before ' + esc(before.commit) + ' → after ' + esc(after.commit) + '. States evidence: before ' + esc(stateBaseline?.commit ?? 'unavailable') + ' → after ' + esc(stateEvidence?.commit ?? 'unavailable') + '.</p><p>' + pairs.length + ' paired matrix cells · ' + failures.length + ' gate failures · ' + gaps.length + ' of ' + stateVisualPairs.length + ' visual acceptance pairs incomplete. Zero gate failures does not mean user acceptance.</p><p><a href="report.json">Full gate report</a> · <a href="states-verification.json">States evidence, before and after</a></p><h2>Core task costs</h2>' + costs + '<h2>Visual acceptance before / after</h2>' + featured.join('') + '<h2>Context table</h2><p>Every exemption comes from this table. Each row is checked in both themes at 1440 and 375.</p>' + table + '<h2>Matrix before / after</h2><details><summary>All ' + pairs.length + ' matrix pairs</summary>' + pairs.map(card).join('') + '</details><h2>Checks and gate failures</h2><pre>' + esc(JSON.stringify(failures, null, 2)) + '</pre><details><summary>Reported movement in the four changing cells</summary><pre>' + esc(JSON.stringify(geometryReport, null, 2)) + '</pre></details><h2>Contrast (reported only)</h2>' + contrastTable + '</html>');
}
console.log(JSON.stringify({ pairs: pairs.length, geometryFailures: failures.length, intentionalLabChanges: exceptions.length, composites, output }));
if (profile === '80') {
  const copied = new Set();
  const copy = async (phase, dir, file) => {
    const name = phase + '-' + file;
    if (!copied.has(name)) { await copyFile(join(dir, file), join(output, name)); copied.add(name); }
    return name;
  };
  const find = (evidence, context, theme, width) => evidence?.entries?.find(e => e.context === context && e.theme === theme && e.width === width);
  const panels = [];
  for (const [context, views, , text] of CASCADE_ROWS) for (const [theme, width] of views) {
    const was = find(cascadeBaseline, context, theme, width), now = find(cascadeEvidence, context, theme, width);
    const pictures = [];
    if (was?.screenshot && !was.error) pictures.push(figure(await copy('before', beforeDir, was.screenshot), 'before'));
    if (now?.screenshot && !now.error) pictures.push(figure(await copy('after', verificationDir, now.screenshot), 'after'));
    panels.push(`<article><h3>${esc(`${context} · ${theme} · ${width}`)}</h3><p>${esc(text)}</p><div class="pair">${pictures.join('')}</div></article>`);
  }
  const matrix = pairs.filter(pair => cascadeExempt(pair));
  await writeFile(join(output, 'cascading-archive-verification.json'), JSON.stringify({ after: cascadeEvidence, before: cascadeBaseline }, null, 2));
  await writeFile(join(output, 'index.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Slice 80 · Cascading archive · Gate 2</title><style>body{font:16px/1.5 system-ui;margin:24px;background:#11151f;color:#f2f4fa}img{width:100%;max-height:650px;object-fit:contain;object-position:top}.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}figure{margin:0;min-width:0}pre,code{white-space:pre-wrap;overflow-wrap:anywhere}a{color:#ffad7f}@media(max-width:700px){body{margin:12px}.pair{grid-template-columns:1fr}}</style><h1>Cascading project archive / Slice 80</h1><p>Gate 2 · awaiting visual acceptance. Matrix: before ' + esc(before.commit) + ' → after ' + esc(after.commit) + '.</p><p>' + pairs.length + ' paired matrix cells · ' + failures.length + ' gate failures. Zero gate failures does not mean user acceptance.</p><p><a href="report.json">Full gate report</a></p><h2>What changed</h2>' + panels.join('') + '<h2>Kitchen’s confirmation, before / after</h2>' + matrix.map(card).join('') + '<h2>All matrix pairs</h2><details><summary>All ' + pairs.length + ' pairs, every other one required not to move</summary>' + pairs.map(card).join('') + '</details><h2>Checks and gate failures</h2><pre>' + esc(JSON.stringify(failures, null, 2)) + '</pre></html>');
}
if (profile === '81') {
  const copied = new Set();
  const copy = async (phase, dir, file) => { const name = phase + '-' + file; if (!copied.has(name)) { await copyFile(join(dir, file), join(output, name)); copied.add(name); } return name; };
  // Visual acceptance: matrix pairs by cell id; runtime contexts by `context|theme|width`.
  const VISUAL = [
    ['Two trees → one, with the root’s pages; header edge (L7-001, L1-006)', ['nested-projects-project-light-1440']],
    ['Kitchen marked; root-page scope labelled (L7-002, L7-020)', ['kitchen|light|1440']],
    ['Breadcrumb ending at Cabinets above the h1 (L7-004)', ['cabinets|light|1440']],
    ['The page named once (L7-018)', ['todos-light-1440']],
    ['One Archive heading; origin path readable (W1-049, W2-030)', ['archive-light-1440', 'archive-dark-375']],
    ['Content takes most of the width; first section in view (L7-007, L1-013)', ['nested-projects-project-light-1024']],
    ['One pattern; current place visible closed (L7-005, L7-006)', ['kitchen|dark|375', 'kitchen-menu-open|dark|375', 'phone-menu-dark-375']],
    ['Header within a quarter of the screen (L1-014)', ['nested-projects-project-dark-375']],
    ['Settings child marked, breadcrumb back (L7-010)', ['settings-agents-light-1440']],
    ['Q11’s archived cases (L7-008)', ['kitchen-archived-light-1440', 'legacy-shelving|light|1440', 'legacy-shelving|dark|375']],
    ['“Home” per Q5; the same marker in both themes (L7-003, L2-012)', ['nested-projects-dashboard-light-1440', 'nested-projects-dashboard-dark-1440']],
    ['Current item distinct under forced colours (L5-008, L5-017)', ['forced-colours-kitchen|light|1440', 'forced-colours-kitchen|dark|375']],
    ['Parent “Kitchen” (W1-008)', ['add-workstream-kitchen|light|1440', 'add-workstream-kitchen|dark|375', 'kitchen-work-create-light-1440']],
    ['Labelled control naming the root (W1-044, W2-026)', ['page-settings-open|light|1440', 'page-settings-open|dark|375', 'kitchen-page-settings-light-1440']],
    ['The skip link on focus (L5-014)', ['skip-link-focused|light|1440']],
    ['Chevron and pencil on one row; the menu’s two items (decision 3)', ['edit-project-menu-open|light|1440', 'edit-project-menu-open|dark|375']],
    ['The top level inside a project, the root marked as location (B)', ['all-projects-level|light|1440']],
    ['The drawer without Close; its focus-visible dismiss (decision 4)', ['drawer-dismiss-focused|dark|375']],
    ['Five levels under Cabinets', ['deep-tree|light|1440']],
  ];
  const [contexts, contextsBefore] = nav81Evidence;
  const find = (evidence, key) => evidence?.entries?.find(e => [e.context, e.theme, e.width].join('|') === key);
  const panels = [], gaps81 = [];
  for (const [shows, keys] of VISUAL) {
    const pictures = [];
    for (const key of keys) {
      if (key.includes('|')) {
        const was = find(contextsBefore, key), now = find(contexts, key);
        if (was?.screenshot && !was.error) pictures.push(figure(await copy('before', beforeDir, was.screenshot), key + ' · before'));
        if (now?.screenshot && !now.error) pictures.push(figure(await copy('after', verificationDir, now.screenshot), key + ' · after' + (was ? '' : ' (after only)')));
        else gaps81.push(key);
      } else if (pairs.some(p => p.id === key)) pictures.push(...['before', 'after'].map(phase => figure(`${phase}-${key}.png`, key + ' · ' + phase)));
      else gaps81.push(key);
    }
    panels.push(`<article><h3>${esc(shows)}</h3><div class="pair">${pictures.join('')}</div></article>`);
  }
  const tasks = '<table><tr><th>Task</th><th>Step 0 clicks / keys</th><th>Before</th><th>After</th><th>Status</th><th>Note</th></tr>' + nav81TaskRows.map(r => `<tr><th>${esc(r.id)}</th><td>${r.step0.join(' / ')}</td><td>${esc(r.before?.join(' / ') ?? '—')}</td><td>${esc(r.after?.join(' / ') ?? '—')}</td><td>${esc(r.status)}</td><td>${esc(r.accepted ?? '')}</td></tr>`).join('') + '</table>';
  const census = '<table><tr><th>Cell</th><th>Expected difference</th><th>Line</th></tr>' + nav81Census.map(c => `<tr><td>${esc(c.cell)}</td><td>${esc(c.reason)}</td><td><code>${esc(c.change + ' ×' + c.count + ' ' + c.line)}</code></td></tr>`).join('') + '</table>';
  const checks = '<table><tr><th>Context</th><th>Shows</th><th>Passed</th></tr>' + nav81Checks.map(c => `<tr><td>${esc([c.context, c.theme, c.width].join(' · '))}</td><td>${esc(c.shows)}</td><td>${c.passed ? 'yes' : 'no'}</td></tr>`).join('') + '</table>';
  const exceptionList = '<ul>' + censusExceptions.map(e => `<li>${esc(e.cell)} · ${esc(e.text ?? '')} · ${esc(e.owner)}</li>`).join('') + '</ul>';
  await writeFile(join(output, 'index.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Slice 81 · One navigation tree · Gate 2</title><style>body{font:16px/1.5 system-ui;margin:24px;background:#11151f;color:#f2f4fa}img{width:100%;max-height:650px;object-fit:contain;object-position:top}.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px}figure{margin:0;min-width:0}table{border-collapse:collapse}td,th{border:1px solid #3a4250;padding:4px 8px;text-align:left;vertical-align:top}pre,code{white-space:pre-wrap;overflow-wrap:anywhere}a{color:#ffad7f}@media(max-width:700px){body{margin:12px}}</style><h1>One navigation tree / Slice 81</h1><p>Gate 2 · awaiting visual acceptance. Matrix: before ' + esc(before.commit) + ' → after ' + esc(after.commit) + (contexts ? ' · runtime contexts ' + esc(contexts.commit) : '') + '.</p><p>' + pairs.length + ' paired matrix cells · ' + failures.length + ' gate failures. Zero gate failures does not mean user acceptance.</p><p><a href="report.json">Full gate report</a></p><h2>Visual acceptance</h2>' + panels.join('') + (gaps81.length ? '<p>Visual pairs without evidence: ' + esc(gaps81.join(', ')) + '</p>' : '') + '<h2>Core tasks (Acceptance item 6)</h2>' + tasks + '<h2>Runtime context checks</h2>' + checks + '<h2>Expected content census differences</h2><p>Every other content line of every cell kept its role, name and text.</p>' + census + '<h2>Census exceptions (reported, not failed)</h2>' + exceptionList + '<h2>All matrix pairs</h2><details><summary>All ' + pairs.length + ' pairs</summary>' + pairs.map(card).join('') + '</details><h2>Gate failures</h2><pre>' + esc(JSON.stringify(failures, null, 2)) + '</pre></html>');
}
if (['82.1', '82.2', '82.3', '83', '84', '81.1', '85.1', '85.2'].includes(profile)) {
  const copied = new Set();
  const copy = async (phase, dir, file) => { const name = phase + '-' + file; if (!copied.has(name)) { await copyFile(join(dir, file), join(output, name)); copied.add(name); } return name; };
  const [contexts, contextsBefore] = combEvidence;
  const find = (evidence, context, theme, width) => evidence?.entries?.find(e => e.context === context && e.theme === theme && e.width === width);
  const VISUAL = profile === '85.2' ? [
    ['tree-at-depth', 'Level 2 to Level 5 at one x, pages at 36 against workstreams at 62.7 → every level steps right, one text column (R11)'],
    ['project-failed-from-tree', '“Couldn’t load this project” and the workspace level → “Couldn’t load Kitchen”, In Home renovation, the root kept with Kitchen current (R20)', null, false, [['light', 1440], ['dark', 1440]]],
    ['refused-rule-violation', '“Couldn’t add the Markdown section. Try again.” → says it was refused and why, no retry (R21)'],
    ['refused-conflict', '“Try again.” before and after: a conflict stays transient (Open question 3 (b))'],
    ['undo-removal-feedback', '“Undone: Removed the Markdown section.” → “The Markdown section is back.” (C5)'],
    ['task-arrival', '“Linked” → “Opened from link”; no row’s control under the bar (C2, K4)'],
    ['agent-modify-without-read', 'Silent on the missing Read tasks → says it can add tasks but can’t list them (C3)'],
  ] : profile === '85.1' ? [
    ['shortcut-picker-tab', 'Focus back on Section after the first source → on the third source’s Add (W3-006)', null, false, [['light', 1440], ['dark', 375]]],
    ['page-settings-dismissed', 'The canvas 24 px lower and Collapse Task List collapsed by the closing tap → the canvas in place and nothing acted on (W1-014, W2-007)', null, false, [['light', 375]]],
    ['sticky-add-stuck', 'Row text under the bar → a marked, solid bar with the arrived row whole beneath it (W2-004)', null, false, [['light', 375], ['dark', 1440]]],
    ['header-320', 'The h1 137 px down, “Canvas Work Ma…” → the h1 on the second row, “Canvas” (L1-007, L6-030)', null, false, [['light', 320]]],
    ['more-320', 'More off the screen at x 235 → between the gutters, every item in view (note-2026-12-06-001)', null, false, [['light', 320]]],
    ['pencil-320', 'The sidebar pencil menu fits before and after', null, false, [['light', 320]]],
  ] : profile === '81.1' ? [
    ['archive-320', '“Markdown” collapsed, “perm|it”, the empty column, the x=48 inset → whole names; name, facts, then Restore; one gutter (L1-018, W2-028, L5-018)', null, false, [['light', 320]]],
    ['dashboard-320', 'No sideways scroll before and after; words broken beside the meta → stacked rows in the workspace’s width (L5-018)', null, false, [['light', 320]]],
    ['markdown-edit-short', 'Save below the fold → the editor and Save in view (W2-022)', null, false, [['dark', 375]]],
    ['archive-1440-restore-focused', 'Restore at the row’s end, reached after the history link → under the facts, where focus goes next (Open question 1 (a))', null, false, [['light', 1440]]],
  ] : profile === '84' ? [
    ['vocab-timeline-kitchen', 'Kitchen as “Project”, `active`, `todo`, ISO dates → “Workstream”, Active, To do, “4 Sep 2026”'],
    ['vocab-activity-added', '“Section added “Kitchen” Kitchen” → “Added the Lighting jobs section · Kitchen”, with the year'],
    ['vocab-progress', 'Count, Weighted, Manual, Use manual → Tasks done, Estimate points, Percentage %, Use percentage'],
    ['vocab-drawer-alex', '`todo`, low/medium/high, `project-alex-private`, “Estimate” → To do, Low/Medium/High, “Project · Alex private plan”, “Estimate (points)” and its hint'],
    ['vocab-task-archive-action', '“Delete task …” → “Remove task …” (Open question 2 (b))'],
    ['agent-revoked-once', 'Two “Revoked.” sentences → one'],
  ] : profile === '83' ? [
    ['settings-agents', 'No connect action, flat seven-row grids → Connect agent in the header, four grouped rows, cards sized to content'],
    ['agent-connect-dialog', '(new) Name, grouped grants with the reads preset, Cancel then Connect', null, true],
    ['agent-setup', '(new) Token, settings block and stdio line, each with Copy; Done', null, true],
    ['agent-revoke-confirm', 'One click revokes → a dialog that says it is permanent'],
    ['agent-revoked-card', '“Revoked” over a checked, disabled grant → the pill and one sentence'],
    ['agent-saved', 'Nothing while saving → “Saving…” in the card'],
    ['agents-empty-alex', 'An empty sentence only → Connect agent and product words'],
  ] : profile === '82.3' ? [
    ['shortcut-source-off', 'Open source to a switched-off page → a status sentence and no link'],
    ['undo-refusal-details', 'Nested quotes, a record id, “new dependent” → one quote pair, names only, the real repair'],
    ['settings-restore-toast', '“Open it”, no Undo → “Go to it” and Undo'],
    ['cascade-restore-toast', 'Two sentences in one line → a headline with View details'],
    ['marked-banner', '“Restore” → “Restore Home renovation”'],
    ['archived-todos', '“Open a row…” over no rows → the hidden count alone'],
    ['late-refusal', '“Choose Archive again to confirm” → “Nothing was archived…”'],
    ['legacy-attic-tree', 'Nothing under the attic, Legacy shelving stranded → restored with the attic and drawn under it', [1440]],
    ['workstream-archive-url', 'A workstream’s Archive URL → the notice says where Archive is'],
  ] : profile === '82.2' ? [
    ['skip-link-focused', 'Title showing through the label → a solid label'],
    ['progress-focused', 'Two accent rings → one focus ring and a neutral selected edge'],
    ['row-failure', '“… Try again.” as text → a sentence and a Try again button'],
    ['task-list-partial', 'Unqualified read failure beside a new row → the partial sentence'],
    ['history-pending', 'Dimmed icons only → busy Undo with its word'],
    ['archive-confirm-changed', 'Silent rewrite → the status line, Cancel then Archive all'],
  ] : [
    ['task-arrival', 'Heading focus with the row below the fold → the row centred, focused and wearing “Linked”'],
    ['task-arrival-missing', 'The section with the new sentence, no row marked'],
    ['task-arrival-read-only', 'The mark on a read-only row'],
    ['due-date-partial', 'A saved year 0202 → the field’s refusal'],
  ];
  const panels = [], gaps = [];
  for (const [context, shows, widths, afterOnly, panelSet] of VISUAL) for (const [theme, width] of panelSet ?? COMB_P) {
    if (widths && !widths.includes(width)) continue;
    const was = find(contextsBefore, context, theme, width), now = find(contexts, context, theme, width);
    const pictures = [];
    for (const [phase, item, dir] of [['before', was, beforeDir], ['after', now, verificationDir]]) {
      if (afterOnly && phase === 'before') continue;
      if (item?.screenshot && !item.error) pictures.push(figure(await copy(phase, dir, item.screenshot), phase));
      else gaps.push(`${context}|${theme}|${width} ${phase}`);
    }
    panels.push(`<article><h3>${esc(`${context} · ${theme} · ${width}`)}</h3><p>${esc(shows)}</p><div class="pair">${pictures.join('')}</div></article>`);
  }
  const tasks = '<table><tr><th>Task</th><th>Step 0 clicks / keys</th><th>Before</th><th>After</th><th>Status</th></tr>' + combTaskRows.map(r => `<tr><th>${esc(r.id)}</th><td>${r.step0.join(' / ')}${r.limit ? ` (after at most ${r.limit.join(' / ')})` : ''}</td><td>${esc(r.before?.join(' / ') ?? '—')}</td><td>${esc(r.after?.join(' / ') ?? '—')}</td><td>${esc(r.status)}</td></tr>`).join('') + '</table>';
  const checks = '<table><tr><th>Context</th><th>Shows</th><th>Passed</th></tr>' + combChecks.map(c => `<tr><td>${esc([c.context, c.theme, c.width].join(' · '))}</td><td>${esc(c.shows)}</td><td>${c.passed ? 'yes' : 'no'}</td></tr>`).join('') + '</table>';
  const exceptionList = '<ul>' + censusExceptions.map(e => `<li>${esc(e.cell)} · ${esc(e.text ?? '')} · ${esc(e.owner)}</li>`).join('') + '</ul>';
  await writeFile(join(output, combStem + '-contexts.json'), JSON.stringify({ after: contexts, before: contextsBefore }, null, 2));
  // Profile 81.1: the plan's matrix pairs (Visual acceptance), shown first when the run has them, and the record rows.
  const MATRIX_811 = profile === '85.2' ? [
    ['kitchen-page-settings-light-1440', 'The pencil and its menu → “+ Workstream” and “Choose pages…” in the tree, Workspace named (R16, R12)'],
    ['nested-projects-project-light-1440', 'The tree’s indent and the empty Reflections line → every level indented; where the reflections are (R11, R13)'],
    ['archive-light-1440', 'Archived items run together → each item one unit with its restore control (R10, RCL)'],
    ['reflections-light-1440', 'Bare origins → each entry names its page (R13, RCL)'],
    ['busy-week-dashboard-light-1440', 'Website launch’s figure against its project header → one number and its measure (R14)'],
    ['busy-week-project-light-1440', 'The Progress section’s figures → one number, “Measured by … · Change” (R15)'],
    ['kitchen-task-drawer-light-1440', 'Status and Description as text → fields; the date day first (R19, R22)'],
    ['kitchen-project-details-light-1440', 'The target date’s ISO field → day first (R22)'],
    ['kitchen-error-light-1440', '“Couldn’t load this project” at the workspace level → Kitchen named, its root kept (R20)'],
    ['kitchen-refused-light-1440', '“Try again.” for a refusal → refused and why (R21)'],
    ['kitchen-section-create-light-1440', 'The help line and the mode pair → the choice group and its help (C1, F2)'],
    ['overdue-chaos-dashboard-light-1440', '“has the closest deadline — due 3 days ago” → “is overdue: its date was …” (Open question 2 (a))'],
    ['settings-agents-light-1440', 'Setup words and the layout → the person’s words in the cards’ width (C3, RCL)'],
    ['prototype-design-light-1440', 'The choice group specimen (F2)'],
  ].filter(([id]) => pairs.some(p => p.id === id)) : profile === '85.1' ? [
    ['busy-week-dashboard-light-1440', 'Tiles leave the grid’s end empty → each row meets the grid’s edge; the fun fact small and last (L1-001)'],
    ['empty-dashboard-light-1440', 'Widgets beside the first-run block → the block alone: Start your first project (L1-004)'],
    ['busy-week-project-light-1440', 'Overdue and high priority both red → high priority marked apart; the title underlined as the way in (L1-005, R18)'],
    ['busy-week-project-dark-375', 'Five labelled tools per section and accent insertion lines → one Section button and quiet lines (L1-006)'],
    ['kitchen-collapsed-light-375', 'The h1 fourth, behind the path → the name second, the facts line, then history (L1-007, L3-010)'],
    ['kitchen-remove-feedback-light-1440', 'The toast over the Task List → at the track’s corner; Undo says what it reverses (C4, L3-001)'],
    ['kitchen-page-settings-light-1440', 'The canvas 24 px lower under Pages → in place; Done shown (W1-014)'],
    ['kitchen-task-drawer-light-1440', 'A scrim over the page beside the drawer → no scrim (L5-001)'],
    ['prototype-design-light-1440', 'Section tools at rest 2.30:1 → 3:1 or more (RX)'],
  ].filter(([id]) => pairs.some(p => p.id === id)) : profile === '81.1' ? [
    ['overdue-chaos-dashboard-light-1024', '“Export legacy records” in fragments beside its meta → one line above it (C82-L1-001)'],
    ['busy-week-dashboard-dark-1024', 'Recent Progress titles one letter per line → one line (C82-L2-006, C82-L5-009)'],
    ['agent-heavy-dashboard-light-1024', 'Recent Progress titles one letter per line → one line (C82-L3-009, C82-L4-005, C82-L7-009)'],
    ['nested-projects-dashboard-light-1024', '“Approve the lighting plan” squeezed to four lines → one line (C82-L6-018)'],
    ['agent-heavy-dashboard-dark-375', 'Activity words broken beside the time → above the badge and time; 56 px gutters → 24 (C82-L1-009 group, L1-004)'],
    ['overdue-chaos-dashboard-light-375', 'Dates past the card edge and 263 px cards → stacked rows in 327 px cards (W2-015)'],
    ['archive-light-375', '“Markdown” one letter per line beside Restore, the empty column, the double inset → name, facts, then Restore, one gutter (the six Markdown records, C82-W2-001, L1-018, W2-028)'],
    ['archive-light-1440', 'Restore at the row’s end → under the facts (Open question 1 (a))'],
  ].filter(([id]) => pairs.some(p => p.id === id)) : [];
  const matrix811 = MATRIX_811.map(([id, shows]) => `<article><h3>${esc(id)}</h3><p>${esc(shows)}</p><div class="pair">${['before', 'after'].map(phase => figure(`${phase}-${id}.png`, phase)).join('')}</div></article>`).join('');
  const hitRows = hits => hits.map(h => `<tr><td>${esc(h.cell)}</td><td><code>${esc(h.element)}</code></td><td>${esc(h.owner ?? '')}</td><td>${esc(h.text)}</td><td>${esc(h.breaks)}</td></tr>`).join('');
  const hitTable = (label, hits) => hits.length ? `<details><summary>${label}: ${hits.length}</summary><table><tr><th>Cell</th><th>Element</th><th>Owner</th><th>Text</th><th>Breaks</th></tr>${hitRows(hits)}</table></details>` : '';
  const wordBreakSection = profile === '81.1' ? `<h2>In-word breaks</h2><p>Every visible text node in ${wordBreaks811.cells} swept cells (the after matrix and its 320 run) · ${wordBreaks811.after.length} in-word breaks after · ${wordBreaks811.before.length} before.</p>${hitTable('Before', wordBreaks811.before)}${hitTable('After', wordBreaks811.after)}` : '';
  const axeRows = profile === '85.2' ? `<h2>Serious and critical axe nodes (Acceptance check 7)</h2><table><tr><th>Run</th><th>Before</th><th>After</th></tr><tr><th>Matrix (${pairs.length} cells)</th><td>${axe852.matrix.before}</td><td>${axe852.matrix.after}</td></tr><tr><th>320 run (${axe852.narrow.cells} cells)</th><td>${axe852.narrow.before}</td><td>${axe852.narrow.after}</td></tr></table>` : '';
  const contrastRows = profile === '85.1' ? '<h2>Rest contrast (RX)</h2><p>The section tool’s strongest painted pixel against its backing, at rest, 1440 mouse on Kitchen.</p><table><tr><th>Theme</th><th>Before</th><th>After</th></tr>'
    + ['light', 'dark'].map(theme => `<tr><th>${theme}</th><td>${esc(contrast851.before?.results?.find(r => r.theme === theme)?.painted ?? '—')}</td><td>${esc(contrast851.after?.results?.find(r => r.theme === theme)?.painted ?? '—')}</td></tr>`).join('') + '</table>' : '';
  const recordRows = profile === '81.1' ? (() => {
    const rows = entries => (entries ?? []).find(e => e.context === 'record-rows')?.rows ?? [];
    const [was, now] = [rows(contextsBefore?.entries), rows(contexts?.entries)];
    const cell = r => r ? `${r.breaks} / ${Number(r.share).toFixed(2)}` : '—';
    return '<h2>Record rows (R3.2)</h2><p>Breaks inside a word / the title’s narrowest share of its row, in each record’s own row at its seed and width.</p><table><tr><th>Records</th><th>Seed · width</th><th>Before</th><th>After</th></tr>'
      + now.map((r, i) => `<tr><td>${esc((r.records ?? []).join(', '))}</td><td>${esc([r.seed, r.width].filter(Boolean).join(' · '))}</td><td>${cell(was[i])}</td><td>${cell(r)}</td></tr>`).join('') + '</table>';
  })() : '';
  const sheetTitle = profile === '85.2' ? 'Slice 85.2 · Comb fixes: navigation, words and states · Gate 2' : profile === '85.1' ? 'Slice 85.1 · Comb fixes: canvas, overlays and layout · Gate 2' : profile === '81.1' ? 'Slice 81.1 · Dashboard and Archive layouts · Gate 2' : profile === '84' ? 'Slice 84 · Vocabulary · Gate 2' : profile === '83' ? 'Slice 83 · Agent connections · Gate 2' : profile === '82.3' ? 'Slice 82.3 · Comb fixes: links, archive and names · Gate 2' : profile === '82.2' ? 'Slice 82.2 · Comb fixes: canvas, focus and forms · Gate 2' : 'Slice 82.1 · Comb fixes · Gate 2';
  const sheetHeading = profile === '85.2' ? 'Comb fixes: navigation, words and states / Slice 85.2' : profile === '85.1' ? 'Comb fixes: canvas, overlays and layout / Slice 85.1' : profile === '81.1' ? 'Dashboard and Archive layouts / Slice 81.1' : profile === '84' ? 'Vocabulary / Slice 84' : profile === '83' ? 'Agent connections / Slice 83' : profile === '82.3' ? 'Comb fixes: links, archive and names / Slice 82.3' : profile === '82.2' ? 'Comb fixes: canvas, focus and forms / Slice 82.2' : 'Comb fixes: date Undo and exact task arrival / Slice 82.1';
  const grouped822 = new Map();
  for (const e of exceptions) { const key = (e.reason ?? 'other') + (e.before !== undefined ? ': “' + e.before + '” → “' + e.after + '”' : e.text !== undefined ? ': ' + e.text : ''); grouped822.set(key, (grouped822.get(key) ?? 0) + 1); }
  const expected822 = '<table><tr><th>Difference</th><th>Occurrences</th></tr>' + [...grouped822].map(([key, count]) => `<tr><td>${esc(key)}</td><td>${count}</td></tr>`).join('') + '</table>';
  const mustPairs = pairs.filter(p => mustChange(after.cells.find(c => c.id === p.id) ?? { id: p.id }));
  const mustProfile = ['82.2', '82.3', '83', '84', '81.1', '85.1', '85.2'].includes(profile);
  const mustHeading = ['81.1', '85.1', '85.2'].includes(profile) ? 'Must change and May change matrix cells' : 'Must change matrix cells';
  await writeFile(join(output, 'index.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>' + esc(sheetTitle) + '</title><style>body{font:16px/1.5 system-ui;margin:24px;background:#11151f;color:#f2f4fa}img{width:100%;max-height:650px;object-fit:contain;object-position:top}.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(320px,1fr));gap:12px}figure{margin:0;min-width:0}table{border-collapse:collapse}td,th{border:1px solid #3a4250;padding:4px 8px;text-align:left;vertical-align:top}pre,code{white-space:pre-wrap;overflow-wrap:anywhere}a{color:#ffad7f}@media(max-width:700px){body{margin:12px}}</style><h1>' + esc(sheetHeading) + '</h1><p>Gate 2 · awaiting visual acceptance. Matrix: before ' + esc(before.commit) + ' → after ' + esc(after.commit) + (contexts ? ' · runtime contexts ' + esc(contexts.commit) : '') + '.</p><p>' + pairs.length + ' paired matrix cells' + (mustProfile ? ', ' + mustPairs.length + ' of them ' + (['81.1', '85.1', '85.2'].includes(profile) ? 'Must or May change' : 'Must change') + ' cells (movement reported below), the rest held to no change' : ', every one held to no change') + ' · ' + failures.length + ' gate failures. Zero gate failures does not mean user acceptance.</p><p><a href="report.json">Full gate report</a></p><h2>Visual acceptance</h2>' + matrix811 + panels.join('') + (gaps.length ? '<p>Missing evidence: ' + esc(gaps.join(', ')) + '</p>' : '') + recordRows + wordBreakSection + contrastRows + axeRows + (mustProfile ? '<h2>' + mustHeading + '</h2>' + mustPairs.map(card).join('') + '<h2>Reported movement in Must change cells</h2><details><summary>' + geometryReport.length + ' entries</summary><pre>' + esc(JSON.stringify(geometryReport, null, 2)) + '</pre></details><h2>Expected differences in held cells (reported, not failed)</h2>' + expected822 + '<details><summary>All ' + exceptions.length + '</summary><pre>' + esc(JSON.stringify(exceptions, null, 2)) + '</pre></details>' : '') + '<h2>Runtime context checks</h2>' + checks + '<h2>Core tasks</h2>' + tasks + '<h2>Census exceptions (reported, not failed)</h2>' + exceptionList + '<h2>All matrix pairs</h2><details><summary>All ' + pairs.length + ' pairs</summary>' + pairs.map(card).join('') + '</details><h2>Gate failures</h2><pre>' + esc(JSON.stringify(failures, null, 2)) + '</pre></html>');
}
if (profile === '79') {
  const copied = new Set();
  const copy = async (phase, dir, file) => {
    const name = phase + '-' + file;
    if (!copied.has(name)) { await copyFile(join(dir, file), join(output, name)); copied.add(name); }
    return name;
  };
  const find = (evidence, context, theme, width) => evidence?.entries?.find(e => e.context === context && e.theme === theme && e.width === width);
  const extras = [['restoredScreenshot', 'after Restore'], ['chosenScreenshot', 'after choosing'], ['detailsOpenScreenshot', 'Details open'], ['refusalDetailsScreenshot', 'View details open']];
  const featured = [];
  for (const pair of eaPairs) {
    const was = find(eaBaseline, pair.context, pair.theme, pair.width), now = find(eaEvidence, pair.context, pair.theme, pair.width);
    const pictures = [];
    for (const [phase, item, dir] of [['before', was, beforeDir], ['after', now, verificationDir]]) if (item?.screenshot && !item.error) pictures.push(figure(await copy(phase, dir, item.screenshot), phase));
    const more = [];
    for (const [field, caption] of extras) for (const [phase, item, dir] of [['before', was, beforeDir], ['after', now, verificationDir]]) if (item?.[field] && !item.error) more.push(figure(await copy(phase, dir, item[field]), phase + ' · ' + caption));
    featured.push(`<article id="pair-${esc(pair.context)}-${pair.theme}-${pair.width}"><h3>${esc(`${pair.context} · ${pair.theme} · ${pair.width}`)}</h3><p>${esc(pair.findings)} · ${esc(pair.status)}</p><div class="pair">${pictures.join('')}</div>${more.length ? `<div class="pair">${more.join('')}</div>` : ''}</article>`);
  }
  const costs = '<table><tr><th>Task</th><th>Slice-78 after (limit)</th><th>Before clicks / keys</th><th>After clicks / keys</th><th>Before → after</th></tr>' + Object.entries(EA_TASK_LIMITS).map(([id, [clicks, keystrokes]]) => {
    const was = eaBaseline?.tasks?.find?.(t => t.id === id), now = eaEvidence?.tasks?.find?.(t => t.id === id);
    return `<tr><th>${esc(id)}</th><td>${clicks} / ${keystrokes}</td><td>${esc(was?.clicks ?? '—')} / ${esc(was?.keystrokes ?? '—')}</td><td>${esc(now?.clicks ?? '—')} / ${esc(now?.keystrokes ?? '—')}</td><td>${esc(was?.status ?? 'missing')} → ${esc(now?.status ?? 'missing')}</td></tr>`;
  }).join('') + '</table>';
  const table = '<table><tr><th>Context</th><th>Region</th><th>Kind</th><th>Hidden</th><th>Snapshot</th><th>Links</th><th>Failed checks (all views)</th></tr>' + (eaEvidence?.rows ?? []).map(r => {
    const failed = emptyArchivedChecks.filter(c => c.context === r.context).reduce((n, c) => n + c.failures, 0);
    return `<tr><td>${esc(r.context)}</td><td><code>${esc(r.region)}</code></td><td>${esc(r.kind)}</td><td>${esc(r.hidden ?? '—')}</td><td>${esc(r.snapshot ?? '—')}</td><td>${esc((r.links ?? []).join(', ') || '—')}</td><td>${failed}</td></tr>`;
  }).join('') + '</table>';
  const gaps = eaPairs.filter(pair => pair.status !== 'paired');
  await writeFile(join(output, 'empty-archived-verification.json'), JSON.stringify({ after: eaEvidence, before: eaBaseline }, null, 2));
  await writeFile(join(output, 'index.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Slice 79 · Empty, archived and editing · Gate 2</title><style>body{font:16px/1.5 system-ui;margin:24px;background:#11151f;color:#f2f4fa}img{width:100%;max-height:650px;object-fit:contain;object-position:top}.pair{display:grid;grid-template-columns:1fr 1fr;gap:12px}figure{margin:0;min-width:0}pre,code{white-space:pre-wrap;overflow-wrap:anywhere}a{color:#ffad7f}th,td{text-align:left;padding:6px 10px;border-bottom:1px solid #394156}@media(max-width:700px){body{margin:12px}.pair{grid-template-columns:1fr}}</style><h1>States: empty, archived and editing / Slice 79</h1><p>Gate 2 · awaiting visual acceptance. Matrix: before ' + esc(before.commit) + ' → after ' + esc(after.commit) + '. Evidence: before ' + esc(eaBaseline?.commit ?? 'unavailable') + ' → after ' + esc(eaEvidence?.commit ?? 'unavailable') + '.</p><p>' + pairs.length + ' paired matrix cells · ' + failures.length + ' gate failures · ' + gaps.length + ' of ' + eaPairs.length + ' visual acceptance pairs incomplete. Zero gate failures does not mean user acceptance.</p><p><a href="report.json">Full gate report</a> · <a href="empty-archived-verification.json">Evidence, before and after</a></p><h2>Core task costs</h2>' + costs + '<h2>Visual acceptance before / after</h2>' + featured.join('') + '<h2>Context table</h2><p>Each row is the plan\'s; the gate checks each in its captured views.</p>' + table + '<h2>Matrix before / after</h2><details><summary>All ' + pairs.length + ' matrix pairs</summary>' + pairs.map(card).join('') + '</details><h2>Checks and gate failures</h2><pre>' + esc(JSON.stringify(failures, null, 2)) + '</pre><details><summary>Reported movement in the changing cells</summary><pre>' + esc(JSON.stringify(geometryReport, null, 2)) + '</pre></details><h2>Contrast (reported only)</h2>' + contrastTable + '</html>');
}
if (profile === '85.4') {
  // The Gate 2 sheet (Visual acceptance): RT's toast at 320, RU's history row at 375 and 320, RL's Lab at 375, RP's
  // sidebar and the two pages, then the task-remove-feedback surface, the Must and May cells and the 320 sweep.
  const VISUAL_854 = [
    ['kitchen-remove-feedback-light-320', 'w320', 'RT: the removal toast at 320 breaks “Removed the Markdown section.” inside words beside Undo, Open archive and Dismiss → the actions wrap under a whole message (CO85-001); RU: the history row (C85-L3-001)'],
    ['kitchen-remove-feedback-light-375', '', 'RU: “Undo: Removed the Ma…” → the whole step, wrapped (C85-L3-001)'],
    ['prototype-design-light-375', '', 'RL: two columns, main scrolls sideways → Go to specimens, the rail, then the catalogue (L1-024, C82-L1-003, C82-L2-010, C82-L3-006, C82-L4-007, C82-L5-011, C82-L7-008)'],
    ['nested-projects-dashboard-light-1440', '', 'RP: Calendar and Search leave the sidebar’s top level (L7-011, C82-L7-005, C85-L7-004)'],
    ['calendar-light-1440', '', 'RP: the slice and § note → plain words with Go to Home; no item current (C85-L6-001, C82-L6-016)'],
    ['search-dark-375', '', 'RP: the same for Search'],
  ];
  const visual = [];
  for (const [id, run, shows] of VISUAL_854) {
    const pictures = [];
    for (const [phase, dir] of [['before', beforeDir], ['after', afterDir]]) {
      if (!run) { if (pairs.some(p => p.id === id)) pictures.push(figure(`${phase}-${id}.png`, phase)); continue; }
      const index = await read(join(dir + '-w320', 'index.json')).catch(() => null), cell = index?.cells?.find(c => c.id === id);
      if (cell?.status === 'captured') { const name = `${phase}-${id}.png`; await copyFile(join(dir + '-w320', cell.artifacts.screenshot), join(output, name)); pictures.push(figure(name, phase)); }
    }
    visual.push(`<article><h3>${esc(id)}</h3><p>${esc(shows)}</p><div class="pair">${pictures.join('') || '<p>Missing evidence</p>'}</div></article>`);
  }
  const surfaceRows = [];
  for (const row of surfaces854) {
    const pictures = [];
    for (const [phase, dir, file] of [['before', row.beforeDir, row.before], ['after', verificationDir, row.after]]) if (file) { const name = `${phase}-task-remove-feedback-${row.theme}-${row.width}.png`; await copyFile(join(dir, file), join(output, name)); pictures.push(figure(name, phase)); }
    surfaceRows.push(`<article><h3>${esc(`task-remove-feedback · ${row.theme} · ${row.width}`)}</h3><p>A task removal’s toast: Undo, Open archive and Dismiss (RT) · ${row.passed ? 'passed' : 'failed'}</p><div class="pair">${pictures.join('') || '<p>Missing evidence</p>'}</div></article>`);
  }
  const mustPairs = pairs.filter(p => mustChange(after.cells.find(c => c.id === p.id) ?? { id: p.id }));
  const failureList = failures.length ? '<ul>' + failures.map(f => `<li>${esc(JSON.stringify(f))}</li>`).join('') + '</ul>' : '';
  await writeFile(join(output, 'index.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Slice 85.4 · Close-out fixes · Gate 2</title><style>body{font:16px/1.5 system-ui;margin:24px;background:#11151f;color:#f2f4fa}img{width:100%;max-height:650px;object-fit:contain;object-position:top}.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px}figure{margin:0}a{color:#9cc3ff}table{border-collapse:collapse}td,th{border:1px solid #445;padding:4px 8px;text-align:left}</style>'
    + `<h1>Close-out fixes / Slice 85.4</h1><p>${pairs.length} matrix pairs · ${failures.length} gate failures · before: ${esc(before.commit)} · after: ${esc(after.commit)}</p>${failureList}`
    + `<h2>Visual acceptance</h2>${visual.join('')}<h2>New context: task-remove-feedback</h2>${surfaceRows.join('')}`
    + `<h2>In-word breaks in the matrix and the 320 run</h2><p>${wordBreaks811.cells} cells swept · ${wordBreaks811.after.length} after · ${wordBreaks811.before.length} before.</p>`
    + `<h2>Must change and May change matrix cells</h2><ul>${mustPairs.map(p => `<li><a href="after-${esc(p.id)}.png">${esc(p.id)}</a></li>`).join('')}</ul></html>`);
}
if (profile === '85.5') {
  // The gate's own page: the counts, the failures, the canvas cells at 1440 (before and after), the container layout
  // capture's stills and strips, the 320 sweep and the Must and May cells. The owner's sheet is built from it.
  const featured = pairs.filter(p => mustMove855({ id: p.id, route: after.cells.find(c => c.id === p.id)?.route }) && /-1440$/.test(p.id));
  const mustPairs = pairs.filter(p => mustChange(after.cells.find(c => c.id === p.id) ?? { id: p.id }));
  const failureList = failures.length ? '<ul>' + failures.map(f => `<li>${esc(JSON.stringify(f))}</li>`).join('') + '</ul>' : '';
  await writeFile(join(output, 'index.html'), '<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Slice 85.5 · Container layout pass · Gate 2</title><style>body{font:16px/1.5 system-ui;margin:24px;background:#11151f;color:#f2f4fa}img{width:100%;max-height:650px;object-fit:contain;object-position:top}.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(280px,1fr));gap:16px}figure{margin:0}a{color:#9cc3ff}</style>'
    + `<h1>Container layout pass / Slice 85.5</h1><p>${pairs.length} matrix pairs · ${failures.length} gate failures · before: ${esc(before.commit)} · after: ${esc(after.commit)}</p>${failureList}`
    + `<h2>Canvas cells at 1440</h2>${featured.map(p => `<article><h3>${esc(p.id)}</h3><div class="pair">${figure(`before-${p.id}.png`, 'before')}${figure(`after-${p.id}.png`, 'after')}</div></article>`).join('')}`
    + `<h2>Container layout capture</h2><p>${capture855.stills} stills · ${capture855.strips} strips (in <code>container-layout/</code> beside the after matrix).</p>`
    + `<h2>In-word breaks in the matrix and the 320 run</h2><p>${wordBreaks811.cells} cells swept · ${wordBreaks811.after.length} after · ${wordBreaks811.before.length} before.</p>`
    + `<h2>Must change and May change matrix cells</h2><ul>${mustPairs.map(p => `<li><a href="after-${esc(p.id)}.png">${esc(p.id)}</a></li>`).join('')}</ul></html>`);
}
if (failures.length) process.exitCode = 1;
