// Small fixtures for comb.test.mjs (Slice 82, step 0a). `goodFiles()` is one complete, consistent
// comb-82 folder in miniature; `badFiles[check]` breaks exactly one file of it so that one check
// is seen rejecting it. Paths are relative to the comb folder; `gate1/reproduction.json` stands in
// for the Gate 1 verdicts (`docs/roadmap/70-ui-ux/reproduction.json`) and `briefs/decisions.md`
// for the stripped decision list. Disposable, like the rest of the comb tooling.

const TASKS = Array.from({ length: 12 }, (_, i) => `T${String(i + 1).padStart(2, '0')}`);

const finding = (id, auditor, extra = {}) => ({
  id, auditor, surface: 'Project page › section frame', inventoryRow: 'Project workspace', seed: 'busy-week',
  theme: 'light', viewport: '375x812', state: 'populated', persona: 'user-demo',
  evidence: ['ux-output/walk/w2/001-kitchen.png'], repro: ['1. seed busy-week', '2. open /projects/project-launch'],
  expected: 'The section title reads at a glance.', actual: 'The title wraps under the menu.',
  lens: 'task:T03', heuristic: 'Nielsen #4 Consistency and standards', severity: 'S2', confidence: 'observed',
  decisionReopened: null, ...extra,
});

const task = (id, persona) => ({
  task: id, persona, outcome: 'completed', clicks: 3, keystrokes: 0, surfaces: ['Dashboard'], deadEnds: 0,
  firstCorrectActionFoundImmediately: true, discoverability: 'The action is the first thing in view.', steps: [],
});

const walkthrough = (auditor, inputMode, viewport, personas, equiv = false) => ({
  auditor, inputMode, viewport, theme: 'light', personas, notes: '',
  tasks: personas.flatMap(p => TASKS.map(t => task(equiv ? `${t}-equiv` : t, p))),
});

const combItem = n => ({ item: n, status: n === 2 ? 'open' : 'closed', note: `item ${n} at C82`, record: n === 2 ? 'C82-CL-02' : null });

export function goodFiles() {
  return {
    'briefs/decisions.md': '# Decisions\n\n- Section chrome is quiet at rest on every device — `docs/decisions/2026-10-section-chrome-is-quiet-at-rest.md`\n',
    'gate1/reproduction.json': {
      method: 'fixture', verdicts: {
        'W1-001': { status: 'reproduced', severity: 'S1' },
        'L2-003': { status: 'reproduced-partly', severity: 'S2' },
        'L3-004': { status: 'not-reproduced', severity: 'S3' },
      },
    },
    'findings/w2.json': {
      auditor: 'w2', attestation: 'I read only my brief files, the shared brief files and the permitted rig files.',
      findings: [finding('C82-W2-001', 'w2'), finding('C82-W2-002', 'w2', { severity: 'S3', lens: 'copy', decisionReopened: 'Section chrome is quiet at rest on every device' })],
    },
    'findings/l5.json': {
      auditor: 'l5', attestation: 'I read only my brief files and the C82 captures.',
      contrastTable: [
        { element: 'Body text', theme: 'light', fg: '#111111', bg: '#ffffff', ratio: 18.9, required: '4.5:1' },
        { element: 'Muted text', theme: 'dark', fg: '#777777', bg: '#222222', ratio: 3.1, required: '4.5:1' },
      ],
      findings: [finding('C82-L5-001', 'l5', { lens: 'accessibility', severity: 'S1', viewport: '1440x900' })],
    },
    'walkthroughs/w2.json': walkthrough('w2', 'touch', '375x812', ['user-demo']),
    'walkthroughs/w4.json': walkthrough('w4', 'mouse', '1440x900', ['user-alex'], true),
    'reproduction.json': {
      method: 'fixture', verdicts: {
        'C82-W2-001': { status: 'reproduced', severity: 'S2', classification: 'still-open', matches: 'L2-003' },
        'C82-W2-002': { status: 'not-reproduced', severity: 'S3' },
        'C82-L5-001': { status: 'reproduced-partly', severity: 'S1', note: 'only in dark', classification: 'regression', matches: 'W1-001' },
      },
    },
    'ledger.json': {
      entries: [
        { id: 'W1-001', status: 'closed', basis: 'outcome', source: 'docs/roadmap/completed/81-one-navigation-tree.md:1870' },
        { id: 'L2-003', status: 'open-unrouted', theme: 'TH03', source: 'docs/roadmap/70-ui-ux/themes.json (TH03; no record names it)' },
      ],
    },
    'comb-list.json': {
      items: Array.from({ length: 22 }, (_, i) => combItem(i + 1)),
      records: [finding('C82-CL-02', 'orchestrator', { lens: 'copy', severity: 'S3' })],
    },
    'themes.json': {
      themes: Array.from({ length: 15 }, (_, i) => {
        const id = `TH${String(i + 1).padStart(2, '0')}`;
        return { id, title: `Theme ${i + 1}`, status: 'open', priority: i + 1, openGate1Ids: id === 'TH03' ? ['L2-003'] : [], combIds: id === 'TH03' ? ['C82-W2-001'] : id === 'TH05' ? ['C82-L5-001'] : [] };
      }),
    },
    'core-tasks.json': {
      tasks: TASKS.map(id => ({ id, clicks: id === 'T08' ? 4 : 2, keystrokes: 0, deadEnds: id === 'T10' ? 1 : 0, baselineClicks: id === 'T11' || id === 'T12' ? null : 3, slice81Clicks: id === 'T08' ? 4 : 2 })),
    },
    'axe.json': {
      cells: 2, perTheme: {
        light: { cells: 1, serious: 0, critical: 0, colorContrastIncomplete: 1 },
        dark: { cells: 1, serious: 1, critical: 0, colorContrastIncomplete: 1 },
      },
      cellsWithSeriousOrCritical: ['busy-week-dashboard-dark-1440'], colorContrastIncomplete: 2,
    },
    // tally.json is added by the test from computeTally(), so the good set stays consistent by construction.
  };
}

/**
 * Each check's bad files: one change each, and the error message that change must produce, so a
 * check is seen rejecting a file for its own reason and every sub-rule is exercised.
 */
export const badFiles = {
  'findings-format': [
    { break: f => { delete f['findings/w2.json'].findings[0].heuristic; }, expect: /missing heuristic/ },
    { break: f => { f['findings/w2.json'].findings[0].evidence = []; }, expect: /evidence must be a non-empty list/ },
    { break: f => { f['findings/l5.json'].auditor = 'l4'; }, expect: /file auditor l4 is not l5/ },
  ],
  'findings-id': [{ break: f => { f['findings/w2.json'].findings[0].id = 'W2-001'; }, expect: /id should match/ }],
  'findings-severity': [{ break: f => { f['findings/w2.json'].findings[0].severity = 'S4'; }, expect: /severity S4/ }],
  'findings-lens': [
    { break: f => { f['findings/w2.json'].findings[0].lens = 'vibes'; }, expect: /lens vibes/ },
    { break: f => { f['findings/w2.json'].findings[0].lens = 'task:T13'; }, expect: /lens task:T13/ },
  ],
  'findings-no-fix': [{ break: f => { f['findings/l5.json'].findings[0].suggestion = 'Make the text darker.'; }, expect: /suggestion proposes a fix/ }],
  'decision-reopened': [
    { break: f => { f['findings/w2.json'].findings[1].decisionReopened = 'A decision nobody wrote'; }, expect: /is not a title or path/ },
    { break: f => { f['findings/w2.json'].findings[1].decisionReopened = 'Section chrome'; }, expect: /is not a title or path/ },
  ],
  'attestation': [{ break: f => { f['findings/l5.json'].attestation = ' '; }, expect: /empty attestation/ }],
  'contrast-table': [{ break: f => { f['findings/l5.json'].contrastTable = f['findings/l5.json'].contrastTable.filter(r => r.theme === 'light'); }, expect: /no dark rows/ }],
  'unique-ids': [{ break: f => { f['findings/w2.json'].findings[1].id = 'C82-W2-001'; }, expect: /C82-W2-001: filed in w2 and w2/ }],
  'verdicts': [
    { break: f => { delete f['reproduction.json'].verdicts['C82-W2-002']; }, expect: /C82-W2-002: filed but has no verdict/ },
    { break: f => { f['reproduction.json'].verdicts['C82-W9-001'] = { status: 'reproduced', severity: 'S3' }; }, expect: /C82-W9-001: has a verdict but was never filed/ },
  ],
  'verdict-status': [
    { break: f => { f['reproduction.json'].verdicts['C82-W2-002'].status = 'maybe'; }, expect: /status maybe/ },
    { break: f => { delete f['reproduction.json'].verdicts['C82-L5-001'].note; }, expect: /reproduced-partly needs a note/ },
    { break: f => { f['reproduction.json'].verdicts['C82-W2-002'].severity = 's2'; }, expect: /verdict severity s2/ },
  ],
  'classification': [
    { break: f => { delete f['reproduction.json'].verdicts['C82-W2-001'].matches; }, expect: /must name a Gate 1 id/ },
    { break: f => { f['reproduction.json'].verdicts['C82-W2-001'].classification = 'old'; }, expect: /classification old/ },
  ],
  'classification-ledger': [{ break: f => { f['reproduction.json'].verdicts['C82-L5-001'].classification = 'still-open'; }, expect: /still-open matches W1-001, which the ledger marks closed/ }],
  'ledger-vocabulary': [
    { break: f => { f['ledger.json'].entries[1].status = 'kinda-open'; }, expect: /ledger status kinda-open/ },
    { break: f => { f['ledger.json'].entries[0].basis = 'table'; }, expect: /must rest on a record's Outcome/ },
    { break: f => { f['ledger.json'].entries[0].source = 'docs/roadmap/completed/81-one-navigation-tree.md:10'; }, expect: /is not inside the record's Outcome/ },
    { break: f => { Object.assign(f['ledger.json'].entries[0], { basis: 'answer', source: 'docs/roadmap/completed/81-one-navigation-tree.md:1870' }); }, expect: /is not an answer line/ },
  ],
  'ledger-complete': [{ break: f => { f['ledger.json'].entries.pop(); }, expect: /L2-003: appears 0 times/ }],
  'themes': [
    { break: f => { f['themes.json'].themes[2].combIds.push('C82-W2-002'); }, expect: /C82-W2-002 is not an admitted comb id/ },
    { break: f => { f['themes.json'].themes[4].combIds.push('C82-W2-001'); }, expect: /C82-W2-001: in 2 themes/ },
    { break: f => { f['themes.json'].themes[2].openGate1Ids = []; }, expect: /L2-003: open in the ledger but in 0 themes/ },
  ],
  'comb-list': [
    { break: f => { f['comb-list.json'].items.pop(); }, expect: /comb item 22: 0 entries/ },
    { break: f => { f['comb-list.json'].records = []; }, expect: /comb item 2: open but no C82-CL-02 record/ },
  ],
  'tally': [
    { break: f => { f['tally.json'].openS1.comb = []; }, expect: /openS1 differs/ },
    { break: f => { delete f['tally.json']; }, expect: /tally.json does not/ },
  ],
  'walkthroughs': [
    { break: f => { f['walkthroughs/w2.json'].inputMode = 'mouse'; }, expect: /w2: must be viewport 375x812 with inputMode touch/ },
    { break: f => { f['walkthroughs/w4.json'].tasks.pop(); }, expect: /user-alex has 0 runs of T12/ },
    { break: f => { f['walkthroughs/w3.json'] = { ...f['walkthroughs/w2.json'], auditor: 'w3', viewport: '1440x900', inputMode: 'mouse' }; }, expect: /w3: must be inputMode keyboard/ },
  ],
  'tally-criteria': [
    { break: f => { delete f['tally.json'].contrastIncomplete; }, expect: /no contrastIncomplete line/ },
    { break: f => { f['tally.json'].axe = null; }, expect: /no axe line/ },
  ],
};

// ── C85 (Slice 85, step 0a) ──────────────────────────────────────────────────────────────────────
// The second comb's good set: prior records come from Gate 1 (`gate1/reproduction.json`), C82's
// verdicts (`c82/reproduction.json`) and C82's comb list (`c82/comb-list.json`). It holds a
// still-open S2 that matches a record the ledger marks open by decision (Q5 (b): it joins that
// record and is not counted again), and live re-checks (`reverified`) in all three verdicts.

const slice811 = { T01: 2, T02: 3, T03: 10, T04: 1, T05: 2, T06: 2, T07: 2, T08: 4, T09: 2, T10: 3, T11: 1, T12: 1 };
const axeSet = cells => ({
  cells: cells * 2, perTheme: {
    light: { cells, serious: 0, critical: 0, colorContrastIncomplete: cells },
    dark: { cells, serious: 0, critical: 0, colorContrastIncomplete: 1 },
  },
  cellsWithSeriousOrCritical: [], colorContrastIncomplete: cells + 1,
});

export function goodFiles85() {
  return {
    'briefs/decisions.md': '# Decisions\n\n- Section chrome is quiet at rest on every device — `docs/decisions/2026-10-section-chrome-is-quiet-at-rest.md`\n',
    'gate1/reproduction.json': {
      method: 'fixture', verdicts: {
        'W1-001': { status: 'reproduced', severity: 'S1' },
        'L2-003': { status: 'reproduced-partly', severity: 'S2' },
        'L3-004': { status: 'not-reproduced', severity: 'S3' },
      },
    },
    'c82/reproduction.json': {
      method: 'fixture', verdicts: {
        'C82-W2-001': { status: 'reproduced', severity: 'S2', classification: 'new' },
        'C82-L5-001': { status: 'reproduced', severity: 'S2', classification: 'new' },
        'C82-W2-002': { status: 'not-reproduced', severity: 'S3' },
      },
    },
    'c82/comb-list.json': {
      items: [{ item: 1, status: 'closed', note: '', record: null }, { item: 2, status: 'open', note: '', record: 'C82-CL-02' }, { item: 3, status: 'open', note: '', record: 'C82-CL-03' }],
      records: [finding('C82-CL-02', 'orchestrator', { lens: 'copy', severity: 'S3' }), finding('C82-CL-03', 'orchestrator', { lens: 'copy', severity: 'S2' })],
    },
    'findings/w1.json': {
      auditor: 'w1', attestation: 'I read only my brief files; no memory tool was called; no memory content was in my context.',
      findings: [
        finding('C85-W1-001', 'w1'),
        finding('C85-W1-002', 'w1', { severity: 'S3', lens: 'task:T05' }),
        finding('C85-W1-003', 'w1', { severity: 'S3', lens: 'copy', decisionReopened: 'Section chrome is quiet at rest on every device' }),
      ],
    },
    'findings/l5.json': {
      auditor: 'l5', attestation: 'I read only my brief files and the C85 captures; no memory tool was called.',
      contrastTable: [
        { element: 'Body text', theme: 'light', fg: '#111111', bg: '#ffffff', ratio: 18.9, required: '4.5:1' },
        { element: 'Muted text', theme: 'dark', fg: '#777777', bg: '#222222', ratio: 3.1, required: '4.5:1' },
      ],
      findings: [
        finding('C85-L5-001', 'l5', { lens: 'accessibility', severity: 'S3', viewport: '1440x900' }),
        finding('C85-L5-002', 'l5', { lens: 'accessibility', severity: 'S2', viewport: '1440x900' }),
      ],
    },
    'walkthroughs/w1.json': walkthrough('w1', 'mouse', '1440x900', ['user-demo']),
    'reproduction.json': {
      method: 'fixture', verdicts: {
        'C85-W1-001': { status: 'reproduced', severity: 'S2', classification: 'still-open', matches: 'C82-L5-001' },
        'C85-W1-002': { status: 'reproduced', severity: 'S3', classification: 'regression', matches: 'W1-001' },
        'C85-W1-003': { status: 'not-reproduced', severity: 'S3' },
        'C85-L5-001': { status: 'reproduced', severity: 'S3', classification: 'new' },
        'C85-L5-002': { status: 'reproduced-partly', severity: 'S2', note: 'only in dark', classification: 'still-open', matches: 'L2-003' },
      },
    },
    'ledger.json': {
      entries: [
        { id: 'W1-001', status: 'closed', basis: 'outcome', source: 'docs/roadmap/completed/81-one-navigation-tree.md:1870', reverified: { verdict: 'holds', method: 'fixture script', evidence: 'r.png' } },
        { id: 'L2-003', status: 'open-unrouted', source: 'docs/roadmap/70-ui-ux/themes.json (TH03; no record names it)' },
        { id: 'C82-W2-001', status: 'open-unrouted', source: 'fixture re-check', reverified: { verdict: 'regressed', method: 'fixture script', evidence: 'w2.png' } },
        { id: 'C82-L5-001', status: 'open-by-decision', source: 'docs/decisions/2026-10-prototype-scaffolding-stays-for-now.md', reverified: { verdict: 'gone', method: 'fixture script', evidence: 'l5.png' } },
        { id: 'C82-CL-02', status: 'closed', basis: 'outcome', source: 'docs/roadmap/completed/81-one-navigation-tree.md:1870' },
        { id: 'C82-CL-03', status: 'open-routed', source: 'fixture route' },
      ],
    },
    'comb-list.json': {
      items: [{ item: 1, status: 'open', note: 'item 1 at C85', record: 'C85-CL-01' }, { item: 2, status: 'closed', note: 'item 2 at C85', record: null }],
      records: [finding('C85-CL-01', 'orchestrator', { lens: 'consistency', severity: 'S2' })],
    },
    'themes.json': {
      themes: Array.from({ length: 16 }, (_, i) => {
        const id = `TH${String(i + 1).padStart(2, '0')}`;
        const open = { TH03: ['L2-003', 'C82-W2-001'], TH04: ['C82-CL-03'], TH12: ['C82-L5-001'] }[id] ?? [];
        const comb = { TH03: ['C85-L5-002'], TH05: ['C85-W1-002'], TH12: ['C85-W1-001'], TH16: ['C85-L5-001'] }[id] ?? [];
        return { id, title: `Theme ${i + 1}`, status: 'open', priority: i + 1, openPriorIds: open, combIds: comb };
      }),
    },
    'core-tasks.json': {
      commit: '0123456789abcdef0123456789abcdef01234567',
      tasks: TASKS.map(id => ({
        id, status: 'completed', clicks: slice811[id], keystrokes: 0, deadEnds: 0,
        baselineClicks: id === 'T11' || id === 'T12' ? null : id === 'T10' ? 0 : id === 'T08' ? 3 : slice811[id], slice811Clicks: slice811[id],
      })),
    },
    'axe.json': { matrix: axeSet(97), w320: axeSet(40), surfaces: axeSet(10) },
    // tally.json is added by the test from computeTally().
  };
}

/** The C85 rules' bad files: one change each, run under `--comb 85`. */
export const badFiles85 = {
  'findings-id': [
    { break: f => { f['findings/w1.json'].findings[0].id = 'C82-W1-001'; }, expect: /id should match/ },
    { break: f => { f['comb-list.json'].records[0].id = 'C82-CL-01'; }, expect: /id should match/ },
  ],
  'classification': [
    { break: f => { f['reproduction.json'].verdicts['C85-W1-001'].matches = 'C85-L5-001'; }, expect: /must name a prior id/ },
  ],
  'classification-ledger': [
    { break: f => { f['reproduction.json'].verdicts['C85-W1-002'].matches = 'C82-CL-03'; }, expect: /regression matches C82-CL-03, which the ledger marks open-routed/ },
  ],
  'ledger-complete': [
    { break: f => { f['ledger.json'].entries = f['ledger.json'].entries.filter(e => e.id !== 'C82-W2-001'); }, expect: /C82-W2-001: appears 0 times/ },
    { break: f => { f['ledger.json'].entries = f['ledger.json'].entries.filter(e => e.id !== 'C82-CL-03'); }, expect: /C82-CL-03: appears 0 times/ },
    { break: f => { f['ledger.json'].entries.push({ id: 'L3-004', status: 'open-unrouted', source: 'x' }); }, expect: /L3-004: in the ledger but not a prior record/ },
    { break: f => { f['ledger.json'].entries.push({ ...f['ledger.json'].entries[1] }); }, expect: /L2-003: appears 2 times/ },
  ],
  'ledger-vocabulary': [
    { break: f => { f['ledger.json'].entries[2].status = 'open-routed'; }, expect: /regressed must be open-unrouted/ },
    { break: f => { Object.assign(f['ledger.json'].entries[0], { reverified: { verdict: 'gone', method: 'm', evidence: 'e' } }); }, expect: /gone on a closed entry/ },
    { break: f => { f['ledger.json'].entries[0].reverified.verdict = 'fine'; }, expect: /reverified verdict fine/ },
    { break: f => { f['ledger.json'].entries[0].reverified.evidence = ''; }, expect: /reverified needs evidence/ },
  ],
  'themes': [
    { break: f => { f['themes.json'].themes[3].openPriorIds = []; }, expect: /C82-CL-03: open in the ledger but in 0 themes' openPriorIds/ },
    { break: f => { f['themes.json'].themes[15].openPriorIds = ['C82-CL-02']; }, expect: /C82-CL-02: listed as open in a theme but the ledger does not mark it open/ },
  ],
  'comb-list': [
    { break: f => { f['comb-list.json'].items.pop(); }, expect: /comb item 2: 0 entries/ },
    { break: f => { f['comb-list.json'].records = []; }, expect: /comb item 1: open but no C85-CL-01 record/ },
    { break: f => { f['comb-list.json'].items.push({ item: 3, status: 'closed', note: '', record: null }); }, expect: /comb item 3: outside 1–2/ },
  ],
  'tally': [{ break: f => { f['tally.json'].stopRule.openS2 = 'holds?'; }, expect: /stopRule differs/ }],
  'tally-criteria': [
    { break: f => { delete f['tally.json'].stopRule; }, expect: /no stopRule line/ },
    { break: f => { delete f['tally.json'].mostlyS3; }, expect: /no mostlyS3 line/ },
  ],
};

// ── Close-out (Slice 85.3, step 0a) ──────────────────────────────────────────────────────────────
// One fixture root in miniature: `comb-85/` (the frozen C85 inputs the close-out reads), `close-out-85/`
// (its own inputs) and a stand-in for 85.2's Outcome at its real path, since the closed entries' sources
// are resolved against the root. Two prior records are `open-routed` (one carrier and two carriers); nine
// S2 records are open by decision; C85-L6-001 joins one of them. routed.json's totals are the fixture's
// own (`CLOSE_OUT_FIXTURE_TOTALS`), not the real 26 / 1 / 63 / C85-N-01.

export const CLOSE_OUT_FIXTURE_TOTALS = { S2: 2, S3: 2, combList: 1, friction: ['C85-N-01'] };
export const BY_DECISION = ['L1-024', 'L7-011', 'C82-L1-003', 'C82-L2-010', 'C82-L3-006', 'C82-L4-007', 'C82-L5-011', 'C82-L7-005', 'C82-L7-008'];
const OUTCOME_852 = 'docs/roadmap/completed/85.2-comb-fixes-navigation-words-states.md';
const verdict85 = (severity, classification, matches) => ({ status: 'reproduced', severity, auditor: 'l1', method: 'fixture', classification, ...(matches ? { matches } : {}) });
const gone = id => ({ verdict: 'gone', method: `fixture re-check of ${id}`, evidence: [`apps/e2e/ux-output/walk/c853/${id}.png`] });
const closeOutSet = cells => ({
  source: 'fixture', cells: cells * 2, perTheme: {
    dark: { cells, serious: 0, critical: 0, colorContrastIncomplete: cells },
    light: { cells, serious: 0, critical: 0, colorContrastIncomplete: cells },
  },
  cellsWithSeriousOrCritical: [], colorContrastIncomplete: cells * 2, moderateOrMinorByRule: {},
});

export function goodCloseOut() {
  const routed = [
    { id: 'C85-L1-001', slice: '85.1', severity: 'S2' },
    { id: 'C85-L3-001', slice: '85.1', severity: 'S3' },
    { id: 'C85-N-01', slice: '85.1', severity: 'S2' },
    { id: 'C85-L2-008', slice: '85.2', severity: 'S2' },
    { id: 'C85-W1-005', slice: '85.2', severity: 'S3' },
    { id: 'C85-CL-01', slice: '85.2', severity: 'S3' },
  ];
  return {
    'comb-85/ledger.json': {
      rule: 'fixture', counts: {},
      entries: [
        { id: 'L1-001', severity: 'S3', status: 'open-routed', source: 'docs/roadmap/70-ui-ux/comb-85/gate3.md:258', note: 'Routed to Slice 85.1, carried by C85-L1-001.', route: '85.1' },
        { id: 'C82-W1-009', severity: 'S3', status: 'open-routed', source: 'docs/roadmap/70-ui-ux/comb-85/gate3.md:258', note: 'Routed to Slice 85.2, carried by C85-L2-008, C85-W1-005.', route: '85.2' },
        ...BY_DECISION.map(id => ({ id, severity: 'S2', status: 'open-by-decision', source: 'docs/decisions/2026-10-prototype-scaffolding-stays-for-now.md' })),
        { id: 'W1-002', severity: 'S3', status: 'closed', basis: 'outcome', source: 'docs/roadmap/completed/81-one-navigation-tree.md:1870' },
        { id: 'L2-003', severity: 'S3', status: 'open-unrouted', source: 'docs/roadmap/70-ui-ux/themes.json (TH03)' },
      ],
    },
    'comb-85/reproduction.json': {
      method: 'fixture',
      friction: [{ noteId: 'note-2026-12-06-001', classification: { record: 'C85-N-01', severity: 'S2', verdict: 'reproduced' } }],
      verdicts: {
        'C85-L1-001': verdict85('S2', 'still-open', 'L1-001'),
        'C85-L2-008': verdict85('S2', 'still-open', 'C82-W1-009'),
        'C85-W1-005': verdict85('S3', 'still-open', 'C82-W1-009'),
        'C85-L6-001': verdict85('S2', 'still-open', 'L1-024'),
        'C85-L3-001': verdict85('S3', 'new'),
        'C85-L4-009': verdict85('S3', 'new'),
      },
    },
    'comb-85/comb-list.json': { items: [{ item: 1, status: 'open', record: 'C85-CL-01' }], records: [{ id: 'C85-CL-01', severity: 'S3' }] },
    'comb-85/tally.json': { mostlyS3: { measure: 'Q6 (a): fixture', s3: 188, admitted: 216, holds: true } },
    [OUTCOME_852]: [
      '# Slice 85.2 (fixture)', '', 'C85-L1-001 and L1-001 are named before the Outcome.', '', '## Outcome', '',
      '**Ledger ids for the targeted close-out.**',
      '- 1 routed to 85.2: C82-W1-009.',
      '- 1 left by 85.1: L1-001.', '',
    ].join('\n'),
    'close-out-85/routed.json': { records: routed },
    'close-out-85/recheck.json': { commit: 'abcdef0', records: Object.fromEntries(routed.map(r => [r.id, gone(r.id)])) },
    'close-out-85/findings.json': {
      findings: [finding('CO85-001', 'orchestrator', { severity: 'S3', lens: 'copy' })],
    },
    'close-out-85/answers.json': { answers: [] },
    'close-out-85/core-tasks.json': {
      commit: 'abcdef0',
      tasks: TASKS.map(id => ({
        id, status: 'completed', clicks: slice811[id], keystrokes: id === 'T10' ? 3 : 0, deadEnds: 0,
        baselineClicks: id === 'T11' || id === 'T12' ? null : id === 'T10' ? 0 : id === 'T08' ? 3 : slice811[id], slice811Clicks: slice811[id],
      })).map(t => (t.id === 'T08' ? { ...t, clicks: 3 } : t)),
      rewalks: [
        { task: 'T07', inputMode: 'keyboard', viewport: '1440x900', theme: 'dark', outcome: 'completed', deadEnds: 0 },
        { task: 'T07', inputMode: 'keyboard', viewport: '375x812', theme: 'light', outcome: 'completed', deadEnds: 0 },
      ],
    },
    'close-out-85/axe.json': { method: 'fixture', commit: 'abcdef0', matrix: closeOutSet(97), w320: { ...closeOutSet(21) }, surfaces: closeOutSet(12) },
    // ledger.json and tally.json are added by the test from computeCloseOutLedger() and computeCloseOutTally().
  };
}

/** The close-out's bad files: one change each, and the error its check must give. */
export const badCloseOut = {
  'routed': [
    { break: f => { f['close-out-85/routed.json'].records.pop(); }, expect: /comb-list records: 0 \(want 1\)/ },
    { break: f => { f['close-out-85/routed.json'].records[1].severity = 'S2'; }, expect: /C85-L3-001: severity S2, but comb-85 has S3/ },
    { break: f => { f['close-out-85/routed.json'].records = f['close-out-85/routed.json'].records.filter(r => r.id !== 'C85-N-01'); }, expect: /friction records: \[\] \(want \["C85-N-01"\]\)/ },
    { break: f => { f['close-out-85/routed.json'].records[0].slice = '85.3'; }, expect: /C85-L1-001: slice 85.3/ },
    { break: f => { f['close-out-85/routed.json'].records.push({ ...f['close-out-85/routed.json'].records[1] }); }, expect: /C85-L3-001: listed 2 times/ },
  ],
  'recheck': [
    { break: f => { delete f['close-out-85/recheck.json'].records['C85-W1-005']; }, expect: /C85-W1-005: routed but has no re-check verdict/ },
    { break: f => { f['close-out-85/recheck.json'].records['C85-L4-009'] = { verdict: 'gone', method: 'm', evidence: ['e'] }; }, expect: /C85-L4-009: has a verdict but was not routed/ },
    { break: f => { f['close-out-85/recheck.json'].records['C85-L3-001'].verdict = 'fixed'; }, expect: /C85-L3-001: verdict fixed/ },
    { break: f => { f['close-out-85/recheck.json'].records['C85-L3-001'].method = ' '; }, expect: /C85-L3-001: no method/ },
    { break: f => { f['close-out-85/recheck.json'].records['C85-L3-001'].evidence = []; }, expect: /C85-L3-001: no evidence/ },
    { break: f => { Object.assign(f['close-out-85/recheck.json'].records['C85-L3-001'], { verdict: 'regressed', c85Reading: 'x' }); }, expect: /C85-L3-001: regressed needs a C85 reading and a CX reading/ },
  ],
  'carriers': [
    { break: f => { f['close-out-85/routed.json'].records = f['close-out-85/routed.json'].records.filter(r => r.id !== 'C85-W1-005'); delete f['close-out-85/recheck.json'].records['C85-W1-005']; }, expect: /C85-W1-005 carries C82-W1-009 but has no re-check verdict/ },
  ],
  'answers': [
    { break: f => { f['close-out-85/recheck.json'].records['C85-L1-001'] = { verdict: 'holds', method: 'm', evidence: ['e'] }; f['close-out-85/answers.json'] = { answers: [{ id: 'C85-L1-001', route: '85.4', source: `${OUTCOME_852}:8` }] }; }, expect: /C85-L1-001: .*:8 is not an answer line/ },
    { break: f => { f['close-out-85/answers.json'] = { answers: [{ id: 'C85-L1-001', route: '85.4', source: 'close-out-85/sheet.md:1' }] }; f['close-out-85/sheet.md'] = '**Answer 1:** route C85-L1-001 to 85.4.\n'; }, expect: /C85-L1-001: answered, but its re-check verdict is gone/ },
    { break: f => { f['close-out-85/recheck.json'].records['C85-L1-001'] = { verdict: 'holds', method: 'm', evidence: ['e'] }; f['close-out-85/answers.json'] = { answers: [{ id: 'C85-L1-001', route: '85.2', source: 'close-out-85/sheet.md:1' }] }; f['close-out-85/sheet.md'] = '**Answer 1:** route C85-L1-001.\n'; }, expect: /C85-L1-001: route 85.2/ },
  ],
  'findings': [
    { break: f => { f['close-out-85/findings.json'].findings[0].id = 'C85-X-001'; }, expect: /C85-X-001: id should match CO85-nnn/ },
    { break: f => { f['close-out-85/findings.json'].findings[0].severity = 'S4'; }, expect: /CO85-001: severity S4/ },
    { break: f => { delete f['close-out-85/findings.json'].findings[0].repro; }, expect: /CO85-001: missing repro/ },
  ],
  'core-tasks': [
    { break: f => { f['close-out-85/core-tasks.json'].tasks.pop(); }, expect: /T12: 0 rows \(want 1\)/ },
    { break: f => { f['close-out-85/core-tasks.json'].rewalks.pop(); }, expect: /no T07 keyboard re-walk in light at 375x812/ },
    { break: f => { delete f['close-out-85/core-tasks.json'].commit; }, expect: /core-tasks.json: no commit/ },
  ],
  'axe': [
    { break: f => { delete f['close-out-85/axe.json'].w320; }, expect: /axe.json: no w320 set/ },
    { break: f => { f['close-out-85/axe.json'].commit = 'fedcba9'; }, expect: /axe.json commit fedcba9 is not core-tasks.json's abcdef0/ },
  ],
  'ledger-generated': [
    { break: f => { f['close-out-85/ledger.json'].entries[0].status = 'closed?'; }, expect: /ledger.json differs from what build-comb.mjs --close-out computes/ },
    { break: f => { delete f['close-out-85/ledger.json']; }, expect: /recheck.json exists but ledger.json does not/ },
  ],
  'ledger-state': [
    { break: f => { f['close-out-85/ledger.json'].entries[0].source = `${OUTCOME_852}:3`; }, expect: /L1-001: .*:3 is not inside the 85.2 Outcome/ },
    { break: f => { f['close-out-85/ledger.json'].entries[0].source = `${OUTCOME_852}:8`; }, expect: /L1-001: .*:8 does not name L1-001/ },
    { break: f => { f[OUTCOME_852] = f[OUTCOME_852].replace('- 1 left by 85.1: L1-001.', ''); f['close-out-85/ledger.json'].entries[0].source = null; }, expect: /L1-001: no source/ },
    { break: f => { f['close-out-85/ledger.json'].entries[0] = { ...f['close-out-85/ledger.json'].entries[0], status: 'open-routed', route: '85.1' }; }, expect: /L1-001: open-routed to 85.1, a completed slice/ },
    { break: f => { f['close-out-85/ledger.json'].entries[12].note = 'edited'; }, expect: /L2-003: differs from comb-85\/ledger.json but is not one of the open-routed prior records/ },
    { break: f => { f['close-out-85/recheck.json'].records['C85-L1-001'].verdict = 'holds'; }, expect: /L1-001: closed, but carrier C85-L1-001 is holds in recheck.json/ },
  ],
  'tally': [
    { break: f => { f['close-out-85/tally.json'].stopRule.openS2 = 'holds?'; }, expect: /tally.json stopRule differs/ },
  ],
};

// ── Close-out fixes (Slice 85.4, step 1) ─────────────────────────────────────────────────────────
// One fixture root: the frozen inputs the mode reads (`close-out-85/`'s ledger, tally and findings, `comb-85/` and
// `comb-82/`'s verdicts, Gate 1's `reproduction.json`), `close-out-85-4/`'s own inputs, and stand-ins for the 85.4
// record at its completed path (an Outcome naming the ten ledger ids) and at its active path (the same lines, which a
// source must not use). The 14 routed ids are the real ones (`CLOSE_OUT_FIXES.routed`); every verdict is gone.

export const FIXES_LEDGER_IDS = ['L1-024', 'C82-L1-003', 'C82-L2-010', 'C82-L3-006', 'C82-L4-007', 'C82-L5-011', 'C82-L7-008', 'L7-011', 'C82-L7-005', 'C82-L6-016'];
export const FIXES_OUTCOME = 'docs/roadmap/completed/85.4-close-out-fixes.md';
const FIXES_ACTIVE = 'docs/roadmap/active/85.4-close-out-fixes.md';
const fixesRouted = [
  { id: 'C85-L3-001', group: 'A', severity: 'S2' },
  { id: 'CO85-001', group: 'B', severity: 'S2' },
  ...['L1-024', 'C82-L1-003', 'C82-L2-010', 'C82-L3-006', 'C82-L4-007', 'C82-L5-011', 'C82-L7-008'].map(id => ({ id, group: 'C', severity: 'S2' })),
  { id: 'L7-011', group: 'D', severity: 'S2' },
  { id: 'C82-L7-005', group: 'D', severity: 'S2' },
  { id: 'C85-L7-004', group: 'D', severity: 'S2', joins: 'C82-L7-005' },
  { id: 'C85-L6-001', group: 'D', severity: 'S2', joins: 'C82-L6-016' },
  { id: 'C82-L6-016', group: 'D', severity: 'S3' },
];
const fixesGone = id => ({ verdict: 'gone', method: `fixture re-check of ${id} at CY`, evidence: [`apps/e2e/ux-output/walk/c854/${id}.png`] });
const fixesOutcome = () => [
  '# Slice 85.4 (fixture)', '', 'L1-024 and C82-L6-016 are named before the Outcome.', '', '## Outcome', '',
  '**Ledger ids closed by the live re-check at CY.**',
  '- The Design Lab at phone width: L1-024, C82-L1-003, C82-L2-010, C82-L3-006, C82-L4-007, C82-L5-011, C82-L7-008.',
  '- Calendar and Search: L7-011, C82-L7-005.',
  '- The anchor of C85-L6-001: C82-L6-016.', '',
].join('\n');

export function goodCloseOutFixes() {
  const byDecision = id => ({ id, severity: id === 'C82-L6-016' ? 'S3' : 'S2', theme: 'TH12', status: 'open-by-decision', source: 'docs/roadmap/completed/81.1-dashboard-and-archive-layouts.md:803', slice: '81.1', note: `${id} open by decision (fixture)` });
  return {
    'reproduction.json': { method: 'fixture', verdicts: { 'L1-024': { status: 'reproduced', severity: 'S2' }, 'L7-011': { status: 'reproduced', severity: 'S2' } } },
    'comb-82/reproduction.json': { method: 'fixture', verdicts: Object.fromEntries(['C82-L1-003', 'C82-L2-010', 'C82-L3-006', 'C82-L4-007', 'C82-L5-011', 'C82-L7-008', 'C82-L7-005', 'C82-L6-016'].map(id => [id, { status: 'reproduced', severity: id === 'C82-L6-016' ? 'S3' : 'S2' }])) },
    'comb-85/reproduction.json': {
      method: 'fixture',
      verdicts: {
        'C85-L3-001': verdict85('S2', 'new'),
        'C85-L7-004': verdict85('S2', 'still-open', 'C82-L7-005'),
        'C85-L6-001': verdict85('S2', 'still-open', 'C82-L6-016'),
        'C85-L4-009': verdict85('S3', 'new'),
      },
    },
    'close-out-85/ledger.json': {
      rule: 'fixture', from: 'fixture', commit: 'cb37f55', changed: [], counts: {},
      entries: [
        { id: 'W1-002', severity: 'S3', status: 'closed', basis: 'outcome', source: 'docs/roadmap/completed/81-one-navigation-tree.md:1870' },
        ...FIXES_LEDGER_IDS.map(byDecision),
        { id: 'L4-021', severity: 'S3', theme: 'TH12', status: 'open-by-decision', source: 'docs/roadmap/70-ui-ux/comb-82/gate3.md:178' },
        { id: 'L2-003', severity: 'S3', status: 'open-unrouted', source: 'docs/roadmap/70-ui-ux/themes.json (TH03)' },
      ],
    },
    'close-out-85/tally.json': {
      generatedBy: 'fixture', commit: 'cb37f55',
      openS1: { c85: [], co85: [], prior: [] },
      openS2: { total: 11, limit: 15, unroutedC85: [] },
      coreTasks: { commit: 'cb37f55', overBaseline: [], withDeadEnds: [], notCompleted: [], rewalkDeadEnds: [] },
      axe: { matrix: { cells: 194, cellsWithSeriousOrCritical: [] } },
      mostlyS3: { carried: true, from: 'docs/roadmap/70-ui-ux/comb-85/tally.json', s3: 188, admitted: 216, holds: true },
      stopRule: { openS1: 'holds', openS2: 'holds', coreTasks: 'holds', axe: 'holds', mostlyS3: 'holds' },
    },
    'close-out-85/findings.json': { findings: [finding('CO85-001', 'orchestrator', { severity: 'S2', lens: 'copy' }), finding('CO85-002', 'orchestrator', { severity: 'S3', lens: 'copy' })] },
    [FIXES_OUTCOME]: fixesOutcome(),
    [FIXES_ACTIVE]: fixesOutcome(),
    'close-out-85-4/routed.json': { records: fixesRouted.map(r => ({ ...r })) },
    'close-out-85-4/recheck.json': {
      commit: 'c0ffee0',
      records: Object.fromEntries(fixesRouted.map(r => [r.id, fixesGone(r.id)])),
      guards: {
        axe: [
          { cell: 'kitchen-remove-feedback', theme: 'light', width: 320, serious: 0, critical: 0, evidence: ['apps/e2e/ux-output/walk/c854-guards/axe-kitchen-remove-feedback-light-320.json'] },
          { cell: 'calendar', theme: 'dark', width: 1440, serious: 0, critical: 0, evidence: ['apps/e2e/ux-output/walk/c854-guards/axe-calendar-dark-1440.json'] },
        ],
        t05: { status: 'completed', clicks: 2, baselineClicks: 2, evidence: ['apps/e2e/ux-output/walk/c854-guards/t05.json'] },
        t07: [
          { theme: 'dark', viewport: '1440x900', deadEnds: 0, evidence: ['apps/e2e/ux-output/walk/c854-guards/t07-dark-1440.json'] },
          { theme: 'light', viewport: '375x812', deadEnds: 0, evidence: ['apps/e2e/ux-output/walk/c854-guards/t07-light-375.json'] },
        ],
      },
    },
    // The real findings.json is written only if something is found; here it is empty, so its check runs.
    'close-out-85-4/findings.json': { findings: [] },
    // ledger.json and tally.json are generated by the test.
  };
}

/** The close-out fixes' bad files: one change each, and the error its check must give. */
export const badCloseOutFixes = {
  'routed': [
    { break: f => { f['close-out-85-4/routed.json'].records.pop(); }, expect: /C82-L6-016: routed by the plan but missing from routed.json/ },
    { break: f => { f['close-out-85-4/routed.json'].records.push({ id: 'C85-L4-009', group: 'A', severity: 'S3' }); }, expect: /C85-L4-009: not one of the 14 routed ids/ },
    { break: f => { f['close-out-85-4/routed.json'].records[2].severity = 'S3'; }, expect: /L1-024: severity S3, but Gate 1 has S2/ },
    { break: f => { f['close-out-85-4/routed.json'].records[3].severity = 'S3'; }, expect: /C82-L1-003: severity S3, but C82 has S2/ },
    { break: f => { f['close-out-85-4/routed.json'].records[0].severity = 'S3'; }, expect: /C85-L3-001: severity S3, but C85 has S2/ },
    { break: f => { f['close-out-85-4/routed.json'].records[1].severity = 'S3'; }, expect: /CO85-001: severity S3, but close-out-85 has S2/ },
    { break: f => { f['close-out-85-4/routed.json'].records[11].joins = 'L7-011'; }, expect: /C85-L7-004: joins L7-011, but comb-85 matches it to C82-L7-005/ },
    { break: f => { delete f['close-out-85-4/routed.json'].records[12].joins; }, expect: /C85-L6-001: joins nothing, but comb-85 matches it to C82-L6-016/ },
    { break: f => { f['close-out-85-4/routed.json'].records[0].group = 'E'; }, expect: /C85-L3-001: group E/ },
    { break: f => { f['close-out-85-4/routed.json'].records.push({ ...f['close-out-85-4/routed.json'].records[0] }); }, expect: /C85-L3-001: listed 2 times/ },
  ],
  'recheck': [
    { break: f => { delete f['close-out-85-4/recheck.json'].records['C82-L6-016']; }, expect: /C82-L6-016: routed but has no re-check verdict/ },
    { break: f => { f['close-out-85-4/recheck.json'].records['C85-L4-009'] = fixesGone('C85-L4-009'); }, expect: /C85-L4-009: has a verdict but was not routed/ },
    { break: f => { f['close-out-85-4/recheck.json'].records['L1-024'].verdict = 'fixed'; }, expect: /L1-024: verdict fixed is not one of gone, partly, holds, regressed/ },
    { break: f => { f['close-out-85-4/recheck.json'].records['L1-024'].method = ' '; }, expect: /L1-024: no method/ },
    { break: f => { f['close-out-85-4/recheck.json'].records['L1-024'].evidence = []; }, expect: /L1-024: no evidence/ },
    { break: f => { delete f['close-out-85-4/recheck.json'].commit; }, expect: /recheck.json: no commit/ },
  ],
  'guards': [
    { break: f => { delete f['close-out-85-4/recheck.json'].guards; }, expect: /recheck.json: no guards/ },
    { break: f => { f['close-out-85-4/recheck.json'].guards.axe = []; }, expect: /guards.axe: no cells/ },
    { break: f => { f['close-out-85-4/recheck.json'].guards.t07.pop(); }, expect: /guards.t07: no T07 keyboard re-walk in light at 375x812/ },
    { break: f => { delete f['close-out-85-4/recheck.json'].guards.t05.evidence; }, expect: /guards.t05: no evidence/ },
    { break: f => { f['close-out-85-4/recheck.json'].guards.axe[1].serious = 1; }, expect: /failed guard axe:calendar:dark:1440 has no CO854 record/ },
    { break: f => { f['close-out-85-4/recheck.json'].guards.t05.clicks = 3; }, expect: /failed guard t05 has no CO854 record/ },
    { break: f => { f['close-out-85-4/recheck.json'].guards.t07[0].deadEnds = 1; }, expect: /failed guard t07:dark:1440x900 has no CO854 record/ },
  ],
  'findings': [
    { break: f => { f['close-out-85-4/findings.json'] = { findings: [finding('CO85-005', 'orchestrator', { severity: 'S3', lens: 'copy' })] }; }, expect: /CO85-005: id should match CO854-nnn/ },
    { break: f => { f['close-out-85-4/findings.json'] = { findings: [finding('CO854-001', 'orchestrator', { severity: 'S4', lens: 'copy' })] }; }, expect: /CO854-001: severity S4/ },
    { break: f => { const r = finding('CO854-001', 'orchestrator', { severity: 'S2', lens: 'copy' }); delete r.repro; f['close-out-85-4/findings.json'] = { findings: [r] }; }, expect: /CO854-001: missing repro/ },
    { break: f => { f['close-out-85-4/findings.json'] = { findings: [finding('CO854-001', 'orchestrator', { severity: 'S2', lens: 'copy', guard: 't05' })] }; }, expect: /CO854-001: guard t05 did not fail/ },
  ],
  'ledger-generated': [
    { break: f => { f['close-out-85-4/ledger.json'].entries[1].status = 'closed?'; }, expect: /ledger.json differs from what build-comb.mjs --close-out-fixes computes/ },
  ],
  'ledger-state': [
    { break: f => { f['close-out-85-4/ledger.json'].entries[1].source = `${FIXES_OUTCOME}:3`; }, expect: /L1-024: .*:3 is not inside the 85.4 Outcome/ },
    { break: f => { f['close-out-85-4/ledger.json'].entries[1].source = `${FIXES_OUTCOME}:9`; }, expect: /L1-024: .*:9 does not name L1-024/ },
    { break: f => { f['close-out-85-4/ledger.json'].entries[1].source = `${FIXES_ACTIVE}:8`; }, expect: /L1-024: .*active.* is not in docs\/roadmap\/completed\/85.4-close-out-fixes.md/ },
    { break: f => { f['close-out-85-4/ledger.json'].entries[1].source = 'docs/roadmap/completed/nowhere.md:8'; }, expect: /L1-024: docs\/roadmap\/completed\/nowhere.md does not exist/ },
    { break: f => { f['close-out-85-4/ledger.json'].entries[1].source = 'the Outcome'; }, expect: /L1-024: source must be <path>.md:<line>/ },
    { break: f => { f['close-out-85-4/ledger.json'].entries[1].source = null; }, expect: /L1-024: no source/ },
    { break: f => { f['close-out-85-4/ledger.json'].entries[1].status = 'open-by-decision'; }, expect: /L1-024: open-by-decision, but the decision no longer covers a routed record/ },
    { break: f => { f['close-out-85-4/ledger.json'].entries[1].basis = 'outcome'; }, expect: /L1-024: closed without basis fix-recheck/ },
    { break: f => { f['close-out-85-4/ledger.json'].entries[0].note = 'edited'; }, expect: /W1-002: differs from close-out-85\/ledger.json but is not a routed ledger id/ },
    { break: f => { f['close-out-85-4/recheck.json'].records['L1-024'].verdict = 'partly'; }, expect: /L1-024: closed, but its re-check verdict is partly/ },
  ],
  'tally': [
    { break: f => { f['close-out-85-4/tally.json'].openS2.total = 1; }, expect: /tally.json openS2 differs from what build-comb.mjs --close-out-fixes computes/ },
  ],
};
