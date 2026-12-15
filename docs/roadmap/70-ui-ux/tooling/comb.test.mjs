// Schema and consistency tests for the comb files (docs/roadmap/70-ui-ux/comb-82/ and comb-85/).
// Run by hand at each comb step and in the Acceptance check, not in `pnpm test` (Slice 82 plan Q7 (a)):
//   node --test docs/roadmap/70-ui-ux/tooling/comb.test.mjs
// For each comb: every check accepts the fixture good set and rejects its own bad files; then every
// check runs over the real folder, skipped while that check's inputs do not exist yet. The C85 part
// (Slice 85, step 0a) adds the multi-source ledger, live re-checks, Q5 (b)'s counting rule, Q6 (a)'s
// "mostly S3", the T08/T10/T11/T12 task rules, the three axe sets and the stop-rule verdicts. The close-out part
// (Slice 85.3, step 0a) covers `--axe` and `--close-out`: the routed list, the live re-check, the owner's routing
// answers, the ledger state of the 15 prior records, and the close-out tally.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { CHECKS, checkEvidence, computeTally, loadComb, priorIds, runChecks } from './build-comb.mjs';
import * as tooling from './build-comb.mjs';
import { BY_DECISION, CLOSE_OUT_FIXTURE_TOTALS, FIXES_LEDGER_IDS, FIXES_OUTCOME, badCloseOut, badCloseOutFixes, badFiles, badFiles85, goodCloseOut, goodCloseOutFixes, goodFiles, goodFiles85 } from './comb-fixtures.mjs';

const REPO = resolve(import.meta.dirname, '..', '..', '..', '..');
const COMB = resolve(import.meta.dirname, '..', 'comb-82');
const GATE1 = resolve(import.meta.dirname, '..', 'reproduction.json');

function writeComb(files) {
  const dir = mkdtempSync(join(tmpdir(), 'comb82-'));
  for (const [path, body] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), typeof body === 'string' ? body : JSON.stringify(body, null, 2));
  }
  return dir;
}

/** The good set with its tally generated, so the tally check has something consistent to compare. */
function good() {
  const files = goodFiles();
  const dir = writeComb(files);
  try { files['tally.json'] = computeTally(loadComb(dir, { gate1: join(dir, 'gate1/reproduction.json'), repo: REPO })); }
  finally { rmSync(dir, { recursive: true, force: true }); }
  return files;
}

function check(files, name) {
  const dir = writeComb(files);
  try { return runChecks(loadComb(dir, { gate1: join(dir, 'gate1/reproduction.json'), repo: REPO }), [name])[name]; }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

test('every test-plan check is implemented and has a bad fixture', () => {
  assert.deepEqual(Object.keys(badFiles).sort(), Object.keys(CHECKS).sort());
});

for (const [name, variants] of Object.entries(badFiles)) {
  test(`fixture: ${name} accepts the good set`, () => assert.deepEqual(check(good(), name), []));
  for (const [i, { break: breakFile, expect }] of variants.entries()) {
    test(`fixture: ${name} rejects bad file ${i + 1} (${expect.source})`, () => {
      const files = good();
      breakFile(files);
      const errors = check(files, name) ?? [];
      assert.ok(errors.some(e => expect.test(e)), `want an error matching ${expect}; got ${JSON.stringify(errors)}`);
    });
  }
}

// Evidence paths (step 4a): resolved on this machine by `build-comb.mjs --evidence`, never against the real
// git-ignored captures here; this proves only the resolver, on a temporary tree.
test('evidence: a cited path resolves from the repo or by bare name in the auditor\'s walk folder', () => {
  const root = mkdtempSync(join(tmpdir(), 'comb82-ev-'));
  try {
    const shots = join(root, 'apps/e2e/ux-output/walk/w1');
    mkdirSync(shots, { recursive: true });
    writeFileSync(join(shots, 'a.png'), '');
    writeFileSync(join(shots, 'b.png'), '');
    const comb = { findings: { w1: { auditor: 'w1', findings: [{ id: 'C82-W1-001', evidence: [
      'apps/e2e/ux-output/walk/w1/a.png (seen)', 'as in b.png, the drawer', 'apps/e2e/ux-output/walk/w1/gone.png: lost', 'free text, no path',
    ] }] } }, combList: null };
    const result = checkEvidence(comb, root);
    assert.equal(result.checked, 3);
    assert.deepEqual(result.missing, [{ id: 'C82-W1-001', path: 'apps/e2e/ux-output/walk/w1/gone.png' }]);
    assert.deepEqual(result.bare, [{ id: 'C82-W1-001', path: 'b.png', resolved: 'apps/e2e/ux-output/walk/w1/b.png' }]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// The real comb folder. A check reports null (skipped) while its inputs are absent.
const real = existsSync(COMB) ? loadComb(COMB, { gate1: GATE1, repo: REPO }) : null;
for (const name of Object.keys(CHECKS)) {
  test(`comb-82: ${name}`, t => {
    if (!real) return t.skip('comb-82/ does not exist yet');
    const errors = runChecks(real, [name])[name];
    if (errors === null) return t.skip('inputs not written yet');
    assert.deepEqual(errors, []);
  });
}

test('tally preserves the task comparison and reports contrast gaps by colour theme outside the stop rule', () => {
  const files = goodFiles();
  const dir = writeComb(files);
  try {
    const tally = computeTally(loadComb(dir, { gate1: join(dir, 'gate1/reproduction.json'), repo: REPO }));
    assert.equal(tally.coreTasks.tasks.length, 12);
    assert.deepEqual(tally.coreTasks.overBaseline, ['T08']);
    assert.deepEqual(tally.coreTasks.withDeadEnds, ['T10']);
    assert.deepEqual(tally.contrastIncomplete.perTheme, {
      light: { cells: 1, of: 1 },
      dark: { cells: 1, of: 1 },
    });
    assert.equal(tally.contrastIncomplete.outsideStopRule, true);
    assert.equal(tally.measuredContrast.outsideStopRule, true);
  } finally { rmSync(dir, { recursive: true, force: true }); }
});

// ── C85 (Slice 85, step 0a) ──────────────────────────────────────────────────────────────────────

const COMB85 = resolve(import.meta.dirname, '..', 'comb-85');
const BUILD = resolve(import.meta.dirname, 'build-comb.mjs');
const load85 = dir => loadComb(dir, { comb: '85', gate1: join(dir, 'gate1/reproduction.json'), repo: REPO, priors: { c82: join(dir, 'c82/reproduction.json'), c82CombList: join(dir, 'c82/comb-list.json') } });

function good85() {
  const files = goodFiles85();
  const dir = writeComb(files);
  try { files['tally.json'] = computeTally(load85(dir)); }
  finally { rmSync(dir, { recursive: true, force: true }); }
  return files;
}
function check85(files, name) {
  const dir = writeComb(files);
  try { return runChecks(load85(dir), [name])[name]; }
  finally { rmSync(dir, { recursive: true, force: true }); }
}
function tally85(edit = () => {}) {
  const files = goodFiles85();
  edit(files);
  const dir = writeComb(files);
  try { return computeTally(load85(dir)); }
  finally { rmSync(dir, { recursive: true, force: true }); }
}

for (const name of Object.keys(CHECKS)) {
  test(`c85 fixture: ${name} accepts the good set`, () => assert.deepEqual(check85(good85(), name), []));
}
for (const [name, variants] of Object.entries(badFiles85)) {
  for (const [i, { break: breakFile, expect }] of variants.entries()) {
    test(`c85 fixture: ${name} rejects bad file ${i + 1} (${expect.source})`, () => {
      const files = good85();
      breakFile(files);
      const errors = check85(files, name) ?? [];
      assert.ok(errors.some(e => expect.test(e)), `want an error matching ${expect}; got ${JSON.stringify(errors)}`);
    });
  }
}

test('c85: the ledger must hold every Gate 1, C82 and C82-CL prior id exactly once (the prior sets)', () => {
  const dir = writeComb(good85());
  try { assert.deepEqual(priorIds(load85(dir)).sort(), ['C82-CL-02', 'C82-CL-03', 'C82-L5-001', 'C82-W2-001', 'L2-003', 'W1-001']); }
  finally { rmSync(dir, { recursive: true, force: true }); }
});

test('c85: a gone record an accepted answer closes is valid and leaves the open count; gone on an Outcome closure is not', () => {
  const closeGone = basis => f => {
    Object.assign(f['ledger.json'].entries[3], { status: 'closed', basis, source: basis === 'answer' ? 'docs/roadmap/70-ui-ux/comb-85/gate3.md:261' : 'docs/roadmap/completed/81-one-navigation-tree.md:1870' });
    f['themes.json'].themes[11].openPriorIds = [];
    f['reproduction.json'].verdicts['C85-W1-001'].classification = 'new';
    delete f['reproduction.json'].verdicts['C85-W1-001'].matches;
  };
  const byAnswer = good85(); closeGone('answer')(byAnswer);
  assert.deepEqual(check85(byAnswer, 'ledger-vocabulary'), []);
  const t = tally85(closeGone('answer'));
  assert.equal(t.openS2.goneOnRecheck, 0);
  assert.equal(t.openS2.total, 6);
  const byOutcome = good85(); closeGone('outcome')(byOutcome);
  assert.ok(check85(byOutcome, 'ledger-vocabulary').some(e => /gone on a closed entry/.test(e)));
});

test('c85 tally: Q5 (b), a still-open S2 matching an open-by-decision record joins it; every other S2 counts', () => {
  const t = tally85();
  assert.equal(t.openS2.total, 6);
  assert.equal(t.openS2.withoutQ5Rule, 7);
  assert.deepEqual(t.openS2.joinedOpenByDecision, ['C85-W1-001']);
  assert.equal(t.openS2.goneOnRecheck, 1);
  assert.match(t.openS2.rule, /2026-11-overhaul-s2-stop-threshold\.md/);
  assert.deepEqual(t.openS2ByTheme.TH12, { prior: 1, comb: 0, joined: 1, total: 1, gone: 1 });
  // The rule reads the ledger status, not the theme: the same finding matching an open-unrouted record counts.
  const moved = tally85(f => { f['reproduction.json'].verdicts['C85-W1-001'].matches = 'C82-W2-001'; });
  assert.equal(moved.openS2.total, 7);
  assert.deepEqual(moved.openS2.joinedOpenByDecision, []);
});

test('c85 tally: mostly S3 is Q6 (a), with (b) reported beside it', () => {
  const t = tally85();
  assert.deepEqual(t.mostlyS3.measure, 'Q6 (a): more than half of admitted comb findings are S3, comb-list records excluded');
  assert.deepEqual([t.mostlyS3.s3, t.mostlyS3.admitted, t.mostlyS3.holds], [2, 4, false]);
  assert.deepEqual([t.mostlyS3.optionB.s3, t.mostlyS3.optionB.admitted], [2, 3]);
  assert.equal(t.stopRule.mostlyS3, 'fails');
  assert.deepEqual(t.stopRule, { openS1: 'holds', openS2: 'holds', coreTasks: 'holds', axe: 'holds', mostlyS3: 'fails' });
});

test('c85 tally: T08 at 4 is the accepted exception, T10 is judged against 3, T11/T12 above 81.1 are regressions only', () => {
  const t = tally85();
  assert.deepEqual(t.coreTasks.overBaseline, []);
  assert.deepEqual(t.coreTasks.acceptedException, ['T08']);
  assert.equal(t.coreTasks.tasks.find(x => x.id === 'T10').effectiveBaselineClicks, 3);
  const slow = tally85(f => { for (const x of f['core-tasks.json'].tasks) if (x.id === 'T10') x.clicks = 4; if (true) for (const x of f['core-tasks.json'].tasks) if (x.id === 'T12') x.clicks = 2; });
  assert.deepEqual(slow.coreTasks.overBaseline, ['T10']);
  assert.deepEqual(slow.coreTasks.noBaselineRegressions, ['T12']);
  assert.equal(slow.stopRule.coreTasks, 'fails');
  const t12only = tally85(f => { for (const x of f['core-tasks.json'].tasks) if (x.id === 'T12') x.clicks = 2; });
  assert.equal(t12only.stopRule.coreTasks, 'holds');
  const t08five = tally85(f => { for (const x of f['core-tasks.json'].tasks) if (x.id === 'T08') x.clicks = 5; });
  assert.deepEqual(t08five.coreTasks.overBaseline, ['T08']);
  const dead = tally85(f => { f['core-tasks.json'].tasks[0].deadEnds = 1; });
  assert.equal(dead.stopRule.coreTasks, 'fails');
  const blocked = tally85(f => { f['core-tasks.json'].tasks[3].status = 'blocked'; });
  assert.deepEqual(blocked.coreTasks.notCompleted, ['T04']);
  assert.equal(blocked.stopRule.coreTasks, 'fails');
});

test('c85 tally (step 5): a dead end a walker recorded fails the core-task criterion beside the scripted run', () => {
  assert.deepEqual(tally85().coreTasks.walkDeadEnds, []);
  const walked = tally85(f => { f['walkthroughs/w1.json'].tasks[6].deadEnds = 1; f['walkthroughs/w1.json'].tasks[6].findings = ['C85-W1-002']; });
  assert.deepEqual(walked.coreTasks.walkDeadEnds, [{ auditor: 'w1', persona: 'user-demo', task: 'T07', deadEnds: 1, findings: ['C85-W1-002'] }]);
  assert.deepEqual(walked.coreTasks.withDeadEnds, []);
  assert.equal(walked.stopRule.coreTasks, 'fails');
});

test('c85 tally: one serious axe result in any of the three sets fails the axe criterion; contrast never moves a verdict', () => {
  for (const set of ['matrix', 'w320', 'surfaces']) {
    const t = tally85(f => { f['axe.json'][set].perTheme.dark.serious = 1; });
    assert.equal(t.stopRule.axe, 'fails', set);
    assert.equal(t.axe[set].perTheme.dark.serious, 1);
  }
  const contrast = tally85(f => {
    f['findings/l5.json'].contrastTable.push({ element: 'Faint', theme: 'light', fg: '#eee', bg: '#fff', ratio: 1.1, required: '4.5:1' });
    for (const set of ['matrix', 'w320', 'surfaces']) f['axe.json'][set].colorContrastIncomplete = 999;
  });
  assert.deepEqual(contrast.stopRule, tally85().stopRule);
  assert.equal(contrast.contrastIncomplete.outsideStopRule, true);
  assert.equal(contrast.measuredContrast.outsideStopRule, true);
});

test('c85 tally: an open S1 anywhere, or 15 open S2, fails its criterion', () => {
  assert.equal(tally85(f => { f['reproduction.json'].verdicts['C85-L5-001'].severity = 'S1'; }).stopRule.openS1, 'fails');
  assert.equal(tally85(f => { f['ledger.json'].entries[0] = { id: 'W1-001', status: 'open-routed', source: 'x' }; f['themes.json'].themes[0].openPriorIds = ['W1-001']; }).stopRule.openS1, 'fails');
  const many = tally85(f => { f['comb-list.json'].records[0].severity = 'S2'; for (let i = 3; i <= 11; i++) { const id = `C85-L5-${String(i).padStart(3, '0')}`; f['findings/l5.json'].findings.push(finding85(id)); f['reproduction.json'].verdicts[id] = { status: 'reproduced', severity: 'S2', classification: 'new' }; f['themes.json'].themes[15].combIds.push(id); } });
  assert.equal(many.openS2.total, 15);
  assert.equal(many.stopRule.openS2, 'fails');
});
const finding85 = id => ({ ...goodFiles85()['findings/l5.json'].findings[1], id });

test('c85: the real comb-85 checks (skipped while each input is absent)', t => {
  if (!existsSync(COMB85)) return t.skip('comb-85/ does not exist yet');
  const real85 = loadComb(COMB85, { comb: '85', gate1: GATE1, repo: REPO });
  for (const [name, errors] of Object.entries(runChecks(real85))) if (errors) assert.deepEqual(errors, [], name);
});

test('comb-82: computeTally reproduces comb-82/tally.json byte for byte', () => {
  if (!real?.themes) return;
  assert.equal(`${JSON.stringify(computeTally(real), null, 2)}\n`, readFileSync(join(COMB, 'tally.json'), 'utf8'));
});

test('cli: --comb 84 exits non-zero with a message; --comb 82 --check and --comb 85 --check run', () => {
  const bad = spawnSync(process.execPath, [BUILD, '--comb', '84', '--check'], { encoding: 'utf8' });
  assert.notEqual(bad.status, 0);
  assert.match(bad.stderr, /unknown comb 84/);
  assert.equal(spawnSync(process.execPath, [BUILD, '--comb', '82', '--check'], { encoding: 'utf8' }).status, 0);
  const c85 = spawnSync(process.execPath, [BUILD, '--comb', '85', '--check'], { encoding: 'utf8' });
  assert.equal(c85.status, 0, c85.stderr);
});


// ── Close-out (Slice 85.3, step 0a) ──────────────────────────────────────────────────────────────

const CLOSE_OUT = resolve(import.meta.dirname, '..', 'close-out-85');
const OUTCOME_852 = 'docs/roadmap/completed/85.2-comb-fixes-navigation-words-states.md';
const loadOut = root => tooling.loadCloseOut(join(root, 'close-out-85'), { repo: root, totals: CLOSE_OUT_FIXTURE_TOTALS });

/** The close-out good set with its ledger and tally generated (edit runs first, so both follow it). */
function goodOut(edit = () => {}) {
  const files = goodCloseOut();
  edit(files);
  const root = writeComb(files);
  try {
    const c = loadOut(root);
    files['close-out-85/ledger.json'] = tooling.computeCloseOutLedger(c);
    files['close-out-85/tally.json'] = tooling.computeCloseOutTally(c);
  } finally { rmSync(root, { recursive: true, force: true }); }
  return files;
}
function checkOut(files, name) {
  const root = writeComb(files);
  try { return tooling.runCloseOutChecks(loadOut(root), [name])[name]; }
  finally { rmSync(root, { recursive: true, force: true }); }
}
function computeOut(edit = () => {}) {
  const files = goodCloseOut();
  edit(files);
  const root = writeComb(files);
  try { const c = loadOut(root); return { ledger: tooling.computeCloseOutLedger(c), tally: tooling.computeCloseOutTally(c) }; }
  finally { rmSync(root, { recursive: true, force: true }); }
}
const entry = (ledger, id) => ledger.entries.find(e => e.id === id);
const setVerdict = (id, verdict, extra = {}) => f => { f['close-out-85/recheck.json'].records[id] = { verdict, method: `fixture ${verdict}`, evidence: [`apps/e2e/ux-output/walk/c853/${id}-${verdict}.png`], ...extra }; };
const co85 = (n, severity, extra = {}) => ({ ...goodCloseOut()['close-out-85/findings.json'].findings[0], id: `CO85-${String(n).padStart(3, '0')}`, severity, ...extra });

test('close-out: every check is implemented and has a bad fixture', () => {
  assert.ok(tooling.CLOSE_OUT_CHECKS, 'CLOSE_OUT_CHECKS is exported');
  assert.deepEqual(Object.keys(badCloseOut).sort(), Object.keys(tooling.CLOSE_OUT_CHECKS).sort());
});

for (const [name, variants] of Object.entries(badCloseOut)) {
  test(`close-out fixture: ${name} accepts the good set`, () => assert.deepEqual(checkOut(goodOut(), name), []));
  for (const [i, { break: breakFile, expect }] of variants.entries()) {
    test(`close-out fixture: ${name} rejects bad file ${i + 1} (${expect.source})`, () => {
      const files = goodOut();
      breakFile(files);
      const errors = checkOut(files, name) ?? [];
      assert.ok(errors.some(e => expect.test(e)), `want an error matching ${expect}; got ${JSON.stringify(errors)}`);
    });
  }
}

test('close-out ledger: a prior record closes only when every carrier is gone, on the 85.2 Outcome line that names it', () => {
  const { ledger } = computeOut();
  assert.deepEqual(entry(ledger, 'L1-001'), {
    id: 'L1-001', severity: 'S3', status: 'closed', basis: 'close-out', source: `${OUTCOME_852}:9`,
    recheck: { file: 'docs/roadmap/70-ui-ux/close-out-85/recheck.json', commit: 'abcdef0', carriers: { 'C85-L1-001': 'gone' } },
    note: 'Closed by the targeted close-out (Slice 85.3): every carrier is gone at abcdef0 (C85-L1-001). Earlier: Routed to Slice 85.1, carried by C85-L1-001.',
  });
  assert.equal(entry(ledger, 'C82-W1-009').source, `${OUTCOME_852}:8`);
  assert.deepEqual(entry(ledger, 'C82-W1-009').recheck.carriers, { 'C85-L2-008': 'gone', 'C85-W1-005': 'gone' });
  assert.deepEqual(ledger.changed, ['L1-001', 'C82-W1-009']);
});

test('close-out ledger: a holds or partly carrier makes the record open-unrouted with a note, never open-routed', () => {
  const held = computeOut(setVerdict('C85-L1-001', 'holds')).ledger;
  const l1 = entry(held, 'L1-001');
  assert.equal(l1.status, 'open-unrouted');
  assert.equal(l1.route, undefined);
  assert.match(l1.note, /C85-L1-001 holds/);
  const partly = computeOut(setVerdict('C85-W1-005', 'partly')).ledger;
  const w1 = entry(partly, 'C82-W1-009');
  assert.equal(w1.status, 'open-unrouted');
  assert.match(w1.note, /C85-W1-005 partly/);
  assert.ok(!partly.entries.some(e => e.status === 'open-routed' && ['85.1', '85.2'].includes(e.route)));
});

test('close-out ledger: a regressed carrier makes the record open-unrouted with the re-check evidence as its source', () => {
  const { ledger } = computeOut(setVerdict('C85-L1-001', 'regressed', { c85Reading: 'at C85: x', cxReading: 'at CX: worse', contradicts: 'J5' }));
  const l1 = entry(ledger, 'L1-001');
  assert.equal(l1.status, 'open-unrouted');
  assert.equal(l1.source, 'apps/e2e/ux-output/walk/c853/C85-L1-001-regressed.png');
  assert.equal(l1.recheck.carriers['C85-L1-001'], 'regressed');
});

test('close-out ledger: no entry outside the open-routed prior records changes', () => {
  const files = goodCloseOut();
  const { ledger } = computeOut(setVerdict('C85-L1-001', 'holds'));
  const before = files['comb-85/ledger.json'].entries.filter(e => !['L1-001', 'C82-W1-009'].includes(e.id));
  assert.deepEqual(ledger.entries.filter(e => !['L1-001', 'C82-W1-009'].includes(e.id)), before);
  assert.deepEqual(ledger.entries.map(e => e.id), files['comb-85/ledger.json'].entries.map(e => e.id));
});

test('close-out ledger: a carrier answered in answers.json routes its prior record to 85.4; without the answer it stays open-unrouted', () => {
  const answered = f => {
    setVerdict('C85-L1-001', 'holds')(f);
    f['close-out-85/sheet.md'] = '# Sheet\n\n**Answer 1 (owner):** route C85-L1-001 to Slice 85.4.\n';
    f['close-out-85/answers.json'] = { answers: [{ id: 'C85-L1-001', route: '85.4', source: 'close-out-85/sheet.md:3' }] };
  };
  const l1 = entry(computeOut(answered).ledger, 'L1-001');
  assert.deepEqual([l1.status, l1.route, l1.basis, l1.source], ['open-routed', '85.4', 'answer', 'close-out-85/sheet.md:3']);
  assert.equal(entry(computeOut(setVerdict('C85-L1-001', 'holds')).ledger, 'L1-001').status, 'open-unrouted');
  // Routed 85.4 is a valid ledger state; the generated ledger passes its own checks.
  assert.deepEqual(checkOut(goodOut(answered), 'ledger-state'), []);
  assert.deepEqual(checkOut(goodOut(answered), 'answers'), []);
});

test('close-out tally, S2: a routed S2 that holds adds 1, a CO85 S2 adds 1, a joined open-by-decision record does not', () => {
  const base = computeOut().tally;
  assert.deepEqual(base.openS2.byDecision, BY_DECISION);
  assert.equal(base.openS2.total, 9);
  assert.deepEqual(base.openS2.joined, ['C85-L6-001']);
  assert.equal(base.openS2.withoutJoinRule, 10);
  assert.equal(base.stopRule.openS2, 'holds');
  const held = computeOut(setVerdict('C85-L1-001', 'holds')).tally;
  assert.equal(held.openS2.total, 10);
  assert.deepEqual(held.openS2.routedNotGone, [{ id: 'C85-L1-001', verdict: 'holds' }]);
  const filed = computeOut(f => { f['close-out-85/findings.json'].findings.push(co85(2, 'S2')); }).tally;
  assert.equal(filed.openS2.total, 10);
  assert.deepEqual(filed.openS2.co85, ['CO85-002']);
  // A re-found open-by-decision record joins it.
  const refound = computeOut(f => { f['close-out-85/findings.json'].findings.push(co85(2, 'S2', { matches: 'L7-011' })); }).tally;
  assert.equal(refound.openS2.total, 9);
  assert.deepEqual(refound.openS2.joined, ['C85-L6-001', 'CO85-002']);
});

test('close-out tally, S2: 9 by decision plus 6 others fails; plus 5 holds', () => {
  const others = n => f => {
    for (const id of ['C85-L1-001', 'C85-L2-008', 'C85-N-01']) setVerdict(id, 'partly')(f);
    for (let i = 0; i < n - 3; i++) f['close-out-85/findings.json'].findings.push(co85(i + 2, 'S2'));
  };
  const six = computeOut(others(6)).tally;
  assert.equal(six.openS2.total, 15);
  assert.equal(six.stopRule.openS2, 'fails');
  const five = computeOut(others(5)).tally;
  assert.equal(five.openS2.total, 14);
  assert.equal(five.stopRule.openS2, 'holds');
});

test('close-out tally, tasks: T08 at 4 fails, T10 at 3 and 3 holds, a re-walk dead end fails, T11 over 81.1 is reported only', () => {
  const task = (id, edit) => f => { edit(f['close-out-85/core-tasks.json'].tasks.find(t => t.id === id)); };
  const base = computeOut().tally;
  assert.equal(base.stopRule.coreTasks, 'holds');
  assert.equal(base.coreTasks.tasks.find(t => t.id === 'T10').effectiveBaselineClicks, 3);
  assert.equal(computeOut(task('T08', t => { t.clicks = 4; })).tally.stopRule.coreTasks, 'fails');
  assert.deepEqual(computeOut(task('T08', t => { t.clicks = 4; })).tally.coreTasks.overBaseline, ['T08']);
  assert.equal(computeOut(task('T10', t => { t.clicks = 4; })).tally.stopRule.coreTasks, 'fails');
  assert.equal(computeOut(task('T10', t => { t.keystrokes = 4; })).tally.stopRule.coreTasks, 'fails');
  const rewalk = computeOut(f => { f['close-out-85/core-tasks.json'].rewalks[0].deadEnds = 1; }).tally;
  assert.equal(rewalk.stopRule.coreTasks, 'fails');
  assert.deepEqual(rewalk.coreTasks.rewalkDeadEnds, [{ task: 'T07', inputMode: 'keyboard', viewport: '1440x900', theme: 'dark', deadEnds: 1 }]);
  const blocked = computeOut(task('T04', t => { t.status = 'blocked'; })).tally;
  assert.deepEqual(blocked.coreTasks.notCompleted, ['T04']);
  assert.equal(blocked.stopRule.coreTasks, 'fails');
  const t11 = computeOut(task('T11', t => { t.clicks = 2; })).tally;
  assert.deepEqual(t11.coreTasks.overSlice811, ['T11']);
  assert.equal(t11.stopRule.coreTasks, 'holds');
});

test('close-out tally: one serious axe result in any set or theme fails axe; mostlyS3 is carried; an S1 anywhere fails openS1', () => {
  for (const set of ['matrix', 'w320', 'surfaces']) for (const theme of ['light', 'dark']) {
    const t = computeOut(f => { f['close-out-85/axe.json'][set].perTheme[theme].serious = 1; }).tally;
    assert.equal(t.stopRule.axe, 'fails', `${set} ${theme}`);
  }
  assert.equal(computeOut(f => { f['close-out-85/axe.json'].surfaces.perTheme.dark.critical = 1; }).tally.stopRule.axe, 'fails');
  const base = computeOut().tally;
  assert.equal(base.stopRule.axe, 'holds');
  assert.deepEqual(base.mostlyS3, { carried: true, from: 'docs/roadmap/70-ui-ux/comb-85/tally.json', measure: 'Q6 (a): fixture', s3: 188, admitted: 216, holds: true });
  assert.equal(base.stopRule.mostlyS3, 'holds');
  assert.equal(computeOut(f => { f['comb-85/tally.json'].mostlyS3.holds = false; }).tally.stopRule.mostlyS3, 'fails');
  assert.equal(base.stopRule.openS1, 'holds');
  assert.equal(computeOut(f => { f['close-out-85/findings.json'].findings[0].severity = 'S1'; }).tally.stopRule.openS1, 'fails');
  assert.equal(computeOut(f => { f['comb-85/reproduction.json'].verdicts['C85-L4-009'].severity = 'S1'; }).tally.stopRule.openS1, 'fails');
  assert.equal(computeOut(f => { f['comb-85/ledger.json'].entries[12].severity = 'S1'; }).tally.stopRule.openS1, 'fails');
  assert.deepEqual(base.stopRule, { openS1: 'holds', openS2: 'holds', coreTasks: 'holds', axe: 'holds', mostlyS3: 'holds' });
});

test('close-out tally: a criterion whose inputs are not written is not-measured', () => {
  const { tally } = computeOut(f => { delete f['close-out-85/axe.json']; delete f['close-out-85/core-tasks.json']; });
  assert.equal(tally.stopRule.axe, 'not-measured');
  assert.equal(tally.stopRule.coreTasks, 'not-measured');
});

// --axe: the digest from raw artifacts, in C85's axe.json shape.
function axeFixture() {
  const root = mkdtempSync(join(tmpdir(), 'comb-axe-'));
  const commit = 'feedfacefeedfacefeedfacefeedfacefeedface';
  const scan = violations => ({ violations: violations.map(([id, impact, nodes]) => ({ id, impact, nodes: Array.from({ length: nodes }, () => ({})) })), incomplete: [{ id: 'color-contrast', nodes: [{}] }] });
  const cell = (id, theme) => ({ id, theme, status: 'captured', artifacts: { axe: `${id}.axe.json` } });
  const files = {
    [`${commit}/index.json`]: { commit, cells: [cell('a-dark-1440', 'dark'), cell('a-light-1440', 'light'), { id: 'gap-light-1440', theme: 'light', status: 'gap' }] },
    [`${commit}/a-dark-1440.axe.json`]: scan([['color-contrast', 'serious', 3], ['nested-interactive', 'serious', 1], ['heading-order', 'moderate', 2], ['aria-allowed-role', 'minor', 1]]),
    [`${commit}/a-light-1440.axe.json`]: { violations: [{ id: 'landmark-unique', impact: 'moderate', nodes: [{}] }], incomplete: [] },
    [`${commit}-w320/index.json`]: { commit, cells: [cell('a-light-320', 'light')] },
    [`${commit}-w320/a-light-320.axe.json`]: scan([]),
    [`${commit}/comb/surfaces.json`]: { commit, entries: [
      { surface: 's', theme: 'light', width: 1440, frames: [{ name: 'main', axe: { violations: [], incomplete: [{ id: 'color-contrast', nodes: 4 }] } }] },
      { surface: 's', theme: 'dark', width: 375, frames: [{ name: 'after', axe: { violations: [{ id: 'button-name', impact: 'critical', nodes: 1 }], incomplete: [] } }] },
    ] },
  };
  for (const [path, body] of Object.entries(files)) { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), JSON.stringify(body)); }
  return { root, commit };
}

test('--axe: per-theme serious and critical counts from raw artifacts; two serious rules on one cell count twice; minor and moderate are listed, never counted', () => {
  const { root, commit } = axeFixture();
  try {
    const axe = tooling.computeAxe(root, commit);
    assert.equal(axe.commit, commit);
    assert.equal(axe.matrix.cells, 2);
    assert.deepEqual(axe.matrix.perTheme, {
      dark: { cells: 1, serious: 2, critical: 0, colorContrastIncomplete: 1 },
      light: { cells: 1, serious: 0, critical: 0, colorContrastIncomplete: 0 },
    });
    assert.deepEqual(axe.matrix.cellsWithSeriousOrCritical, [{ cell: 'a-dark-1440', theme: 'dark', violations: [{ id: 'color-contrast', impact: 'serious', nodes: 3 }, { id: 'nested-interactive', impact: 'serious', nodes: 1 }] }]);
    assert.deepEqual(axe.matrix.moderateOrMinorByRule, { 'heading-order:moderate': 1, 'aria-allowed-role:minor': 1, 'landmark-unique:moderate': 1 });
    assert.equal(axe.matrix.colorContrastIncomplete, 1);
    assert.deepEqual(axe.w320.perTheme, { light: { cells: 1, serious: 0, critical: 0, colorContrastIncomplete: 1 } });
    assert.equal(axe.surfaces.cells, 2);
    assert.deepEqual(axe.surfaces.perTheme.dark, { cells: 1, serious: 0, critical: 1, colorContrastIncomplete: 0 });
    assert.deepEqual(axe.surfaces.cellsWithSeriousOrCritical, [{ cell: 's-dark-375:after', theme: 'dark', violations: [{ id: 'button-name', impact: 'critical', nodes: 1 }] }]);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('--axe cli: writes only <out>/axe.json; refuses without --out and refuses a frozen comb folder', () => {
  const { root, commit } = axeFixture();
  const out = mkdtempSync(join(tmpdir(), 'comb-axe-out-'));
  try {
    const none = spawnSync(process.execPath, [BUILD, '--axe', commit, '--ux-output', root], { encoding: 'utf8' });
    assert.notEqual(none.status, 0);
    assert.match(none.stderr, /--axe needs --out/);
    for (const frozen of [COMB85, COMB]) {
      const refused = spawnSync(process.execPath, [BUILD, '--axe', commit, '--ux-output', root, '--out', frozen], { encoding: 'utf8' });
      assert.notEqual(refused.status, 0);
      assert.match(refused.stderr, /frozen/);
    }
    const ok = spawnSync(process.execPath, [BUILD, '--axe', commit, '--ux-output', root, '--out', out], { encoding: 'utf8' });
    assert.equal(ok.status, 0, ok.stderr);
    assert.equal(JSON.parse(readFileSync(join(out, 'axe.json'), 'utf8')).matrix.perTheme.dark.serious, 2);
  } finally { rmSync(root, { recursive: true, force: true }); rmSync(out, { recursive: true, force: true }); }
});

test('--axe reproduces comb-85/axe.json\'s counts from the C85 capture (skipped when the git-ignored capture is absent)', t => {
  const c85 = JSON.parse(readFileSync(join(COMB85, 'axe.json'), 'utf8'));
  const ux = join(REPO, 'apps/e2e/ux-output');
  if (!existsSync(join(ux, c85.commit, 'index.json'))) return t.skip(`ux-output/${c85.commit} is absent on this machine`);
  const axe = tooling.computeAxe(ux, c85.commit);
  const counts = set => ({ cells: set.cells, perTheme: set.perTheme, colorContrastIncomplete: set.colorContrastIncomplete, cellsWithSeriousOrCritical: set.cellsWithSeriousOrCritical, moderateOrMinorByRule: set.moderateOrMinorByRule });
  for (const set of ['matrix', 'w320', 'surfaces']) assert.deepEqual(counts(axe[set]), counts(c85[set]), set);
});

test('--close-out --evidence: one existing and one missing path reports one missing and exits non-zero', () => {
  const files = goodCloseOut();
  for (const r of Object.values(files['close-out-85/recheck.json'].records)) r.evidence = ['AGENTS.md'];
  files['close-out-85/recheck.json'].records['C85-L3-001'].evidence = ['AGENTS.md', 'apps/e2e/ux-output/walk/c853/nowhere.png (the live reading)'];
  files['close-out-85/findings.json'].findings[0].evidence = ['AGENTS.md'];
  const root = writeComb(files);
  try {
    const result = tooling.checkCloseOutEvidence(loadOut(root), REPO);
    assert.deepEqual(result.missing, [{ id: 'C85-L3-001', path: 'apps/e2e/ux-output/walk/c853/nowhere.png' }]);
    const cli = spawnSync(process.execPath, [BUILD, '--close-out', '--evidence', '--dir', join(root, 'close-out-85')], { encoding: 'utf8' });
    assert.notEqual(cli.status, 0);
    assert.match(cli.stderr, /missing: C85-L3-001 apps\/e2e\/ux-output\/walk\/c853\/nowhere\.png/);
    assert.match(cli.stdout, /1 missing/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// The real close-out folder. A check reports null (skipped) while its inputs are absent.
test('close-out-85: the real checks (skipped while each input is absent)', t => {
  if (!existsSync(CLOSE_OUT)) return t.skip('close-out-85/ does not exist yet');
  const real = tooling.loadCloseOut(CLOSE_OUT, { repo: REPO });
  for (const [name, errors] of Object.entries(tooling.runCloseOutChecks(real))) if (errors) assert.deepEqual(errors, [], name);
});

test('close-out-85: routed.json holds 26 S2, C85-CL-01, 63 S3 and C85-N-01, and carries every prior record\'s carriers', t => {
  if (!existsSync(join(CLOSE_OUT, 'routed.json'))) return t.skip('routed.json not written yet');
  const real = tooling.loadCloseOut(CLOSE_OUT, { repo: REPO });
  assert.deepEqual(tooling.CLOSE_OUT.totals, { S2: 26, S3: 63, combList: 1, friction: ['C85-N-01'] });
  const ids = real.routed.records.map(r => r.id);
  assert.equal(ids.length, 91);
  for (const carriers of Object.values(tooling.closeOutCarriers(real))) for (const id of carriers) assert.ok(ids.includes(id), `${id} is routed`);
  assert.equal(Object.keys(tooling.closeOutCarriers(real)).length, 15);
});

test('cli: --close-out --check runs over the real folder', () => {
  const run = spawnSync(process.execPath, [BUILD, '--close-out', '--check'], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /close-out files valid/);
});


// ── Close-out fixes (Slice 85.4, step 1) ─────────────────────────────────────────────────────────

const FIXES = resolve(import.meta.dirname, '..', 'close-out-85-4');
const FIXES_FROZEN = ['comb-82', 'comb-85', 'close-out-85'];
const loadFixes = root => tooling.loadCloseOutFixes(join(root, 'close-out-85-4'), { repo: root });

/** The close-out fixes' good set with its ledger and tally generated (edit runs first, so both follow it). */
function goodFixes(edit = () => {}) {
  const files = goodCloseOutFixes();
  edit(files);
  const root = writeComb(files);
  try {
    const c = loadFixes(root);
    files['close-out-85-4/ledger.json'] = tooling.computeFixesLedger(c);
    files['close-out-85-4/tally.json'] = tooling.computeFixesTally(c);
  } finally { rmSync(root, { recursive: true, force: true }); }
  return files;
}
function checkFixes(files, name) {
  const root = writeComb(files);
  try { return tooling.runFixesChecks(loadFixes(root), [name])[name]; }
  finally { rmSync(root, { recursive: true, force: true }); }
}
function computeFixes(edit = () => {}, options = {}) {
  const files = goodCloseOutFixes();
  edit(files);
  const root = writeComb(files);
  try { const c = loadFixes(root); return { ledger: tooling.computeFixesLedger(c, options), tally: tooling.computeFixesTally(c, options) }; }
  finally { rmSync(root, { recursive: true, force: true }); }
}
const fixesVerdict = (id, verdict) => f => { f['close-out-85-4/recheck.json'].records[id] = { verdict, method: `fixture ${verdict}`, evidence: [`apps/e2e/ux-output/walk/c854/${id}-${verdict}.png`] }; };
const co854 = (n, severity, extra = {}) => ({ ...goodCloseOut()['close-out-85/findings.json'].findings[0], id: `CO854-${String(n).padStart(3, '0')}`, severity, ...extra });

test('close-out fixes: every check is implemented and has a bad fixture', () => {
  assert.ok(tooling.FIXES_CHECKS, 'FIXES_CHECKS is exported');
  assert.deepEqual(Object.keys(badCloseOutFixes).sort(), Object.keys(tooling.FIXES_CHECKS).sort());
  assert.deepEqual(tooling.CLOSE_OUT_FIXES.routed.map(r => r.id).length, 14);
});

for (const [name, variants] of Object.entries(badCloseOutFixes)) {
  test(`close-out fixes fixture: ${name} accepts the good set`, () => assert.deepEqual(checkFixes(goodFixes(), name), []));
  for (const [i, { break: breakFile, expect }] of variants.entries()) {
    test(`close-out fixes fixture: ${name} rejects bad file ${i + 1} (${expect.source})`, () => {
      const files = goodFixes();
      breakFile(files);
      const errors = checkFixes(files, name) ?? [];
      assert.ok(errors.some(e => expect.test(e)), `want an error matching ${expect}; got ${JSON.stringify(errors)}`);
    });
  }
}

test('close-out fixes ledger: a gone verdict closes a routed ledger entry on the completed 85.4 Outcome line that names it (basis fix-recheck)', () => {
  const { ledger } = computeFixes();
  const l1 = entry(ledger, 'L1-024');
  assert.deepEqual([l1.status, l1.basis, l1.source], ['closed', 'fix-recheck', `${FIXES_OUTCOME}:8`]);
  assert.deepEqual(l1.recheck, { file: 'docs/roadmap/70-ui-ux/close-out-85-4/recheck.json', commit: 'c0ffee0', verdict: 'gone' });
  assert.match(l1.note, /^Closed by the close-out fixes \(Slice 85\.4\): gone at c0ffee0\. Earlier: L1-024 open by decision \(fixture\)$/);
  assert.equal(entry(ledger, 'C82-L7-005').source, `${FIXES_OUTCOME}:9`);
  assert.equal(entry(ledger, 'C82-L6-016').source, `${FIXES_OUTCOME}:10`);
  assert.deepEqual(ledger.changed, FIXES_LEDGER_IDS);
  assert.deepEqual(ledger.counts, { closed: 11, 'open-by-decision': 1, 'open-unrouted': 1 });
});

test('close-out fixes ledger: partly, holds or regressed leaves the entry open-unrouted with its reading, never open-by-decision', () => {
  for (const verdict of ['partly', 'holds', 'regressed']) {
    const { ledger } = computeFixes(fixesVerdict('C82-L3-006', verdict));
    const e = entry(ledger, 'C82-L3-006');
    assert.equal(e.status, 'open-unrouted', verdict);
    assert.equal(e.basis, undefined);
    assert.match(e.note, new RegExp(`Still open after the close-out fixes \\(Slice 85\\.4\\): ${verdict} at c0ffee0`));
    assert.ok(!ledger.entries.some(x => FIXES_LEDGER_IDS.includes(x.id) && x.status === 'open-by-decision'));
  }
});

test('close-out fixes ledger: no entry outside routed.json\'s ledger ids changes', () => {
  const files = goodCloseOutFixes();
  const { ledger } = computeFixes(fixesVerdict('L7-011', 'holds'));
  const outside = list => list.filter(e => !FIXES_LEDGER_IDS.includes(e.id));
  assert.deepEqual(outside(ledger.entries), outside(files['close-out-85/ledger.json'].entries));
  assert.deepEqual(ledger.entries.map(e => e.id), files['close-out-85/ledger.json'].entries.map(e => e.id));
  // The open-by-decision S3 outside the routing (L4-021) stays open by decision.
  assert.equal(entry(ledger, 'L4-021').status, 'open-by-decision');
});

test('close-out fixes ledger: the dry run (step 7b) leaves every source unresolved and writes nothing', () => {
  const { ledger, tally } = computeFixes(() => {}, { dryRun: true });
  for (const id of FIXES_LEDGER_IDS) assert.equal(entry(ledger, id).source, null, id);
  assert.equal(tally.openS2.total, 0);
  // Before the Outcome exists the closed entries have no source, which the ledger-state check would refuse.
  const early = computeFixes(f => { delete f[FIXES_OUTCOME]; }).ledger;
  assert.equal(entry(early, 'L1-024').source, null);
});

test('close-out fixes tally: all gone gives 0 and closesUmbrella; each not-gone record or CO854 S2 adds 1', () => {
  const base = computeFixes().tally;
  assert.equal(base.openS2.total, 0);
  assert.equal(base.openS2.target, 0);
  assert.equal(base.openS2.closesUmbrella, true);
  assert.equal(base.stopRule.openS2, 'holds');
  const lab = computeFixes(fixesVerdict('C82-L2-010', 'partly')).tally;
  assert.deepEqual([lab.openS2.total, lab.openS2.closesUmbrella], [1, false]);
  assert.deepEqual(lab.openS2.byDecisionNotClosed, ['C82-L2-010']);
  for (const id of ['C85-L3-001', 'CO85-001']) {
    const t = computeFixes(fixesVerdict(id, 'holds')).tally;
    assert.equal(t.openS2.total, 1, id);
    assert.deepEqual(t.openS2.routedNotGone, [{ id, verdict: 'holds' }]);
  }
  // A joined record counts on its own once its anchor is no longer open by decision (closed here).
  const joined = computeFixes(fixesVerdict('C85-L7-004', 'partly')).tally;
  assert.equal(joined.openS2.total, 1);
  assert.deepEqual(joined.openS2.joinedNotGone, [{ id: 'C85-L7-004', joins: 'C82-L7-005', verdict: 'partly' }]);
  // The S3 anchor does not count.
  assert.equal(computeFixes(fixesVerdict('C82-L6-016', 'holds')).tally.openS2.total, 0);
  const filed = computeFixes(f => { f['close-out-85-4/findings.json'] = { findings: [co854(1, 'S2'), co854(2, 'S3')] }; }).tally;
  assert.deepEqual([filed.openS2.total, filed.openS2.co854], [1, ['CO854-001']]);
  const s1 = computeFixes(f => { f['close-out-85-4/findings.json'] = { findings: [co854(1, 'S1')] }; }).tally;
  assert.deepEqual(s1.openS1.co854, ['CO854-001']);
  assert.equal(s1.stopRule.openS1, 'fails');
});

test('close-out fixes tally: openS1, coreTasks, axe and mostlyS3 are close-out-85/tally.json\'s, marked carried; guards sit outside the stop rule', () => {
  const files = goodCloseOutFixes(), from = files['close-out-85/tally.json'];
  const { tally } = computeFixes();
  for (const key of ['coreTasks', 'axe', 'mostlyS3']) assert.deepEqual(tally[key], { carried: true, from: 'docs/roadmap/70-ui-ux/close-out-85/tally.json', commit: 'cb37f55', value: from[key] }, key);
  assert.deepEqual(tally.openS1.carried, { from: 'docs/roadmap/70-ui-ux/close-out-85/tally.json', commit: 'cb37f55', value: from.openS1 });
  assert.deepEqual(tally.stopRule, { openS1: 'holds', openS2: 'holds', coreTasks: 'holds', axe: 'holds', mostlyS3: 'holds' });
  assert.deepEqual(tally.guards.failed, []);
  assert.equal(tally.guards.axe.cells, 2);
  assert.equal(tally.commit, 'c0ffee0');
  assert.deepEqual(tally.recheck, { routed: 14, verdicts: { gone: 14 } });
});

test('close-out fixes tally: a failed guard with its CO854 record passes the guards check, and its S2 counts', () => {
  const failing = f => {
    f['close-out-85-4/recheck.json'].guards.t05.clicks = 3;
    f['close-out-85-4/findings.json'] = { findings: [co854(1, 'S2', { guard: 't05' })] };
  };
  assert.deepEqual(checkFixes(goodFixes(failing), 'guards'), []);
  const { tally } = computeFixes(failing);
  assert.deepEqual(tally.guards.failed, ['t05']);
  assert.equal(tally.openS2.total, 1);
});

test('--close-out-fixes --evidence: one missing path among records, guards and findings reports and exits non-zero', () => {
  const files = goodCloseOutFixes(), recheck = files['close-out-85-4/recheck.json'];
  for (const r of Object.values(recheck.records)) r.evidence = ['AGENTS.md'];
  for (const g of [...recheck.guards.axe, recheck.guards.t05, ...recheck.guards.t07]) g.evidence = ['AGENTS.md'];
  recheck.guards.t07[1].evidence = ['AGENTS.md', 'apps/e2e/ux-output/walk/c854-guards/nowhere.json (the light re-walk)'];
  const root = writeComb(files);
  try {
    const result = tooling.checkFixesEvidence(loadFixes(root), REPO);
    assert.deepEqual(result.missing, [{ id: 'guards.t07:light:375x812', path: 'apps/e2e/ux-output/walk/c854-guards/nowhere.json' }]);
    const cli = spawnSync(process.execPath, [BUILD, '--close-out-fixes', '--evidence', '--dir', join(root, 'close-out-85-4')], { encoding: 'utf8' });
    assert.notEqual(cli.status, 0);
    assert.match(cli.stderr, /missing: guards\.t07:light:375x812 apps\/e2e\/ux-output\/walk\/c854-guards\/nowhere\.json/);
    assert.match(cli.stdout, /1 missing/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('--close-out-fixes cli: --check writes nothing and reports the dry-run tally; a run writes ledger.json and tally.json only; close-out-85/ is never written', () => {
  const files = goodCloseOutFixes();
  const root = writeComb(files);
  const snapshot = () => Object.fromEntries(FIXES_FROZEN.flatMap(d => existsSync(join(root, d)) ? [[d, JSON.stringify(readFileSync(join(root, d, d === 'close-out-85' ? 'ledger.json' : 'reproduction.json'), 'utf8'))]] : []));
  try {
    const before = snapshot();
    const dir = join(root, 'close-out-85-4');
    const check = spawnSync(process.execPath, [BUILD, '--close-out-fixes', '--check', '--dir', dir, '--repo', root], { encoding: 'utf8' });
    assert.equal(check.status, 0, check.stderr);
    assert.match(check.stdout, /dry run: openS2\.total 0/);
    assert.ok(!existsSync(join(dir, 'ledger.json')) && !existsSync(join(dir, 'tally.json')));
    const run = spawnSync(process.execPath, [BUILD, '--close-out-fixes', '--dir', dir, '--repo', root], { encoding: 'utf8' });
    assert.equal(run.status, 0, run.stderr);
    assert.match(run.stdout, /close-out fixes files valid/);
    assert.ok(existsSync(join(dir, 'ledger.json')) && existsSync(join(dir, 'tally.json')));
    assert.deepEqual(snapshot(), before);
    const again = spawnSync(process.execPath, [BUILD, '--close-out-fixes', '--check', '--dir', dir, '--repo', root], { encoding: 'utf8' });
    assert.equal(again.status, 0, again.stderr);
    for (const frozen of FIXES_FROZEN) {
      const refused = spawnSync(process.execPath, [BUILD, '--close-out-fixes', '--dir', join(import.meta.dirname, '..', frozen)], { encoding: 'utf8' });
      assert.equal(refused.status, 2, frozen);
      assert.match(refused.stderr, new RegExp(`${frozen}/ is frozen`));
    }
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// The real close-out-85-4 folder. A check reports null (skipped) while its inputs are absent.
test('close-out-85-4: the real checks (skipped while each input is absent)', t => {
  if (!existsSync(FIXES)) return t.skip('close-out-85-4/ does not exist yet');
  const real = tooling.loadCloseOutFixes(FIXES, { repo: REPO });
  for (const [name, errors] of Object.entries(tooling.runFixesChecks(real))) if (errors) assert.deepEqual(errors, [], name);
});

test('close-out-85-4: routed.json holds the 14 routed ids, 13 S2 and the S3 anchor, two of them joined', t => {
  if (!existsSync(join(FIXES, 'routed.json'))) return t.skip('routed.json not written yet');
  const real = tooling.loadCloseOutFixes(FIXES, { repo: REPO });
  assert.equal(real.routed.records.length, 14);
  assert.deepEqual(real.routed.records.filter(r => r.severity === 'S3').map(r => r.id), ['C82-L6-016']);
  assert.deepEqual(real.routed.records.filter(r => r.joins).map(r => [r.id, r.joins]), [['C85-L7-004', 'C82-L7-005'], ['C85-L6-001', 'C82-L6-016']]);
  assert.deepEqual(tooling.fixesLedgerIds(real), FIXES_LEDGER_IDS);
});

test('cli: --close-out-fixes --check runs over the real folder', () => {
  const run = spawnSync(process.execPath, [BUILD, '--close-out-fixes', '--check'], { encoding: 'utf8' });
  assert.equal(run.status, 0, run.stderr);
  assert.match(run.stdout, /close-out fixes files valid/);
});
