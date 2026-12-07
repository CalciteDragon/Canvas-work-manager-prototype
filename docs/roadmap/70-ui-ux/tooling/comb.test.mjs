// Schema and consistency tests for the comb files (docs/roadmap/70-ui-ux/comb-82/ and comb-85/).
// Run by hand at each comb step and in the Acceptance check, not in `pnpm test` (Slice 82 plan Q7 (a)):
//   node --test docs/roadmap/70-ui-ux/tooling/comb.test.mjs
// For each comb: every check accepts the fixture good set and rejects its own bad files; then every
// check runs over the real folder, skipped while that check's inputs do not exist yet. The C85 part
// (Slice 85, step 0a) adds the multi-source ledger, live re-checks, Q5 (b)'s counting rule, Q6 (a)'s
// "mostly S3", the T08/T10/T11/T12 task rules, the three axe sets and the stop-rule verdicts.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { CHECKS, checkEvidence, computeTally, loadComb, priorIds, runChecks } from './build-comb.mjs';
import { badFiles, badFiles85, goodFiles, goodFiles85 } from './comb-fixtures.mjs';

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
