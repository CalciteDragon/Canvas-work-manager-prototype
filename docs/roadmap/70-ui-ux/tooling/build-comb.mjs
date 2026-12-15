// Validates a protocol §8 comb's files and generates its stop-rule tally: Slice 82's comb-82/ and
// Slice 85's comb-85/ (docs/roadmap/70-ui-ux/). Disposable comb tooling (each plan's § File-level change
// list); comb.test.mjs runs every check below against fixtures and against the real folders, by hand
// (Slice 82 plan Q7 (a)).
//
//   node docs/roadmap/70-ui-ux/tooling/build-comb.mjs [--comb 82|85]           validate; write tally.json once
//                                                                               themes.json exists (no flag: 82)
//   node docs/roadmap/70-ui-ux/tooling/build-comb.mjs [--comb 82|85] --check   validate only
//   node docs/roadmap/70-ui-ux/tooling/build-comb.mjs [--comb 82|85] --evidence  list evidence paths that do not
//                                       resolve on this machine (ux-output/ is git-ignored; step 4a, not the test)
//
// Slice 85.3's targeted close-out adds two modes, which never write into comb-82/ or comb-85/ (both frozen):
//   node docs/roadmap/70-ui-ux/tooling/build-comb.mjs --axe <commit> --out <dir> [--ux-output <dir>]
//                                       write <dir>/axe.json, the three axe sets' digest at <commit>, from the raw
//                                       artifacts under apps/e2e/ux-output (refuses without --out, or into a comb folder)
//   node docs/roadmap/70-ui-ux/tooling/build-comb.mjs --close-out [--check | --evidence] [--dir <dir>]
//                                       validate close-out-85/ against comb-85/; once recheck.json exists, write its
//                                       ledger.json (the 15 open-routed prior records re-decided) and tally.json
//                                       (four computed stop-rule verdicts, "mostly S3" carried from C85)
//   close-out-85/: routed.json { records: [{ id, slice, severity, from }] }; recheck.json { commit, records: { <id>:
//   { verdict: gone|partly|holds|regressed, method, evidence: [path], c85Reading?, cxReading? } } };
//   answers.json { answers: [{ id, route: 85.4, source: <path>.md:<line> }] }; findings.json { findings: [CO85-nnn] };
//   core-tasks.json (C85's shape plus rewalks: [{ task: T07, inputMode: keyboard, viewport, theme, deadEnds }]); axe.json.
//
// Slice 85.4's close-out fixes add a third, which never writes into comb-82/, comb-85/ or close-out-85/:
//   node docs/roadmap/70-ui-ux/tooling/build-comb.mjs --close-out-fixes [--check | --evidence] [--dir <dir>] [--repo <dir>]
//                                       validate close-out-85-4/; --check reports the tally over a dry-run ledger and
//                                       writes nothing; without it, once recheck.json exists, write ledger.json
//                                       (close-out-85/ledger.json with the routed ledger ids re-decided) and tally.json
//                                       (open S2 at CY against 0; openS1, coreTasks, axe and mostlyS3 carried from CX)
//   close-out-85-4/: routed.json { records: [{ id, group: A-D, severity, joins? }] }; recheck.json { commit, records:
//   { <id>: { verdict, method, evidence } }, guards: { axe: [{ cell, theme, width, serious, critical, evidence }],
//   t05: { status, clicks, baselineClicks, evidence }, t07: [{ theme, viewport, deadEnds, evidence }] } };
//   findings.json { findings: [CO854-nnn, guard?] }.
//
// Each comb is described in COMBS: its folder, id prefix, comb-list size, prior record sets and capture commit.
// C82's prior set is Gate 1; C85's are Gate 1, C82's admitted verdicts and C82's comb-list records. C85's tally
// adds Slice 85's rules: Q5 (b) (a still-open match to an open-by-decision record joins it), Q6 (a) ("mostly S3"),
// the T08, T10 and T11/T12 task rules, three axe sets, and a stopRule verdict per criterion.
//
// Files it reads (each optional until the step that writes it):
//   findings/{w1..w4,l1..l7}.json  { auditor, attestation, findings: [record], contrastTable? (l5) }
//   walkthroughs/{w1..w4}.json     Gate 1 walkthrough shape: { auditor, inputMode, viewport, theme, personas, tasks }
//   reproduction.json              { method, verdicts: { <id>: { status, severity, note?, classification?, matches? } } }
//   ledger.json                    { entries: [{ id, status, source, basis? }] }  (basis: outcome | answer)
//   comb-list.json                 { items: [{ item, status, note, record }], records: [record] }
//   themes.json                    { themes: [{ id, title, status, priority, openGate1Ids (C82) | openPriorIds (C85), combIds }] }
//   core-tasks.json                { tasks: [{ id, clicks, keystrokes, deadEnds, baselineClicks, slice81Clicks }] }
//                                  (C85: { commit, tasks: [{ id, status, clicks, deadEnds, baselineClicks, slice811Clicks }] })
//   axe.json                       C82 matrix counts from raw axe JSON, with per-theme counts and any serious/critical cells
//                                  (C85: { matrix, w320, surfaces }, each that shape)
//   ledger entries may carry       reverified: { verdict: holds | regressed | gone, method, evidence } (C85, Q4 (b));
//                                  a gone entry is open, or closed on an accepted Gate 3 answer (basis answer)
//   briefs/decisions.md            the stripped decision list; one decision per line, `- <title> — `<path>``.
//                                  A `decisionReopened` must equal one title or one path exactly.
// and the Gate 1 verdicts (`../reproduction.json`) for the ledger and the classification. Extra keys are allowed and
// not checked (the ledger's severity, theme, slice, route and note; the comb list's noteId, evidence, verifiedAt, method).
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const GATE1_FIELDS = ['id', 'surface', 'inventoryRow', 'seed', 'theme', 'viewport', 'state', 'persona', 'evidence', 'repro', 'expected', 'actual', 'lens', 'heuristic', 'severity', 'confidence', 'decisionReopened'];
export const LENSES = ['hierarchy', 'consistency', 'affordance', 'states', 'accessibility', 'copy', 'ia'];
export const VERDICTS = ['reproduced', 'reproduced-partly', 'not-reproduced', 'not-reached', 'unverified'];
export const ADMITTED = ['reproduced', 'reproduced-partly'];
export const CLASSIFICATIONS = ['new', 'still-open', 'regression', 'introduced'];
export const LEDGER_STATUSES = ['closed', 'partly-closed', 'advanced', 'open-routed', 'open-by-decision', 'open-unrouted'];
/** Ledger statuses a *still open* finding may match; *regression* matches closed or partly-closed. */
export const LEDGER_OPEN = ['advanced', 'open-routed', 'open-by-decision', 'open-unrouted'];
export const COMB_LIST_STATUSES = ['closed', 'partly-closed', 'open'];
export const TALLY_CRITERIA = ['openS1', 'openS2ByTheme', 'coreTasks', 'axe', 'contrastIncomplete', 'measuredContrast', 'combSeverity'];
export const TALLY_CRITERIA_85 = [...TALLY_CRITERIA, 'openS2', 'mostlyS3', 'stopRule'];
const TASKS = Array.from({ length: 12 }, (_, i) => `T${String(i + 1).padStart(2, '0')}`);
const FIX_KEY = /^(fix|fixes|proposedFix|suggestion|suggestions|recommendation|recommendations)$/i;

/**
 * The combs this tool knows. `priors` names the record sets a comb's ledger reconciles; `themeOpen` is the
 * themes.json field holding ledger-open prior ids; `rules` switches on Slice 85's tally rules.
 */
export const COMBS = {
  82: { id: '82', folder: 'comb-82', prefix: 'C82', combListSize: 22, priors: ['gate1'], themeOpen: 'openGate1Ids', captureCommit: '37dd16e2303e7d8968905de74767710d6b02b85c', rules: null },
  85: {
    id: '85', folder: 'comb-85', prefix: 'C85', combListSize: 2, priors: ['gate1', 'c82', 'c82CombList'], themeOpen: 'openPriorIds',
    captureCommit: null, // C85: read from core-tasks.json's `commit` (it cannot name itself)
    rules: {
      s2Limit: 15,
      q5: 'Q5 (b): a still-open match to a record the ledger marks open-by-decision joins it and is not counted again (docs/decisions/2026-11-overhaul-s2-stop-threshold.md, Amended, 2026-12-05)',
      q6: 'Q6 (a): more than half of admitted comb findings are S3, comb-list records excluded',
      t08: { accepted: 4, decision: 'docs/decisions/2026-11-t08-baseline-exception.md' },
      t10: { baseline: 3, decision: 'docs/decisions/2026-12-t10-baseline-is-the-connect-path.md' },
    },
  },
};
export const REVERIFIED = ['holds', 'regressed', 'gone'];
const PRIOR_NAMES = { gate1: 'Gate 1', c82: 'C82', c82CombList: 'C82-CL' };

const readJson = path => (existsSync(path) ? JSON.parse(readFileSync(path, 'utf8')) : null);
const readFolder = dir => (existsSync(dir) ? Object.fromEntries(readdirSync(dir).filter(f => f.endsWith('.json')).sort().map(f => [f.replace(/\.json$/, ''), readJson(join(dir, f))])) : {});

/**
 * Reads a comb folder. `gate1` is the Gate 1 reproduction file; `repo` resolves ledger sources; `comb` picks the
 * description (default 82); `priors` overrides the C82 prior files (default `../comb-82/` beside the folder).
 */
export function loadComb(dir, { gate1, repo, comb = '82', priors = {} }) {
  const decisions = join(dir, 'briefs', 'decisions.md');
  const desc = COMBS[comb];
  if (!desc) throw new Error(`unknown comb ${comb} (known: ${Object.keys(COMBS).join(', ')})`);
  const c82 = resolve(dir, '..', 'comb-82');
  return {
    dir, repo, comb: desc,
    ...(desc.priors.includes('c82') ? { c82: readJson(priors.c82 ?? join(c82, 'reproduction.json')), c82CombList: readJson(priors.c82CombList ?? join(c82, 'comb-list.json')) } : {}),
    findings: readFolder(join(dir, 'findings')),
    walkthroughs: readFolder(join(dir, 'walkthroughs')),
    reproduction: readJson(join(dir, 'reproduction.json')),
    ledger: readJson(join(dir, 'ledger.json')),
    combList: readJson(join(dir, 'comb-list.json')),
    themes: readJson(join(dir, 'themes.json')),
    tally: readJson(join(dir, 'tally.json')),
    coreTasks: readJson(join(dir, 'core-tasks.json')),
    axe: readJson(join(dir, 'axe.json')),
    decisions: existsSync(decisions) ? parseDecisions(readFileSync(decisions, 'utf8')) : null,
    gate1: readJson(gate1),
  };
}

/** Titles and paths from `- <title> — \`<path>\`` lines. */
export function parseDecisions(text) {
  const names = new Set();
  for (const line of text.split('\n')) {
    const match = /^- (.+?) — `([^`]+)`\s*$/.exec(line.trim());
    if (match) { names.add(match[1].trim()); names.add(match[2].trim()); names.add(match[2].trim().replace(/^docs\/decisions\//, '')); }
  }
  return names;
}

const hasFindings = c => Object.keys(c.findings).length > 0;
/** Every filed record with the findings file it came from (comb-list records under `comb-list`). */
function records(c, { combList = true } = {}) {
  const out = Object.entries(c.findings).flatMap(([file, body]) => (body?.findings ?? []).map(record => ({ file, record })));
  if (combList && c.combList) out.push(...(c.combList.records ?? []).map(record => ({ file: 'comb-list', record })));
  return out;
}
const filedIds = c => records(c, { combList: false }).map(({ record }) => record.id);
const admittedIds = c => Object.entries(c.reproduction?.verdicts ?? {}).filter(([, v]) => ADMITTED.includes(v.status)).map(([id]) => id);
/** Every prior record id a comb's ledger must hold, with its severity. */
export function priorRecords(c) {
  const out = new Map();
  for (const set of c.comb?.priors ?? ['gate1']) {
    if (set === 'gate1') for (const [id, v] of Object.entries(c.gate1?.verdicts ?? {})) { if (ADMITTED.includes(v.status)) out.set(id, v.severity); }
    if (set === 'c82') for (const [id, v] of Object.entries(c.c82?.verdicts ?? {})) { if (ADMITTED.includes(v.status)) out.set(id, v.severity); }
    if (set === 'c82CombList') for (const r of c.c82CombList?.records ?? []) out.set(r.id, r.severity);
  }
  return out;
}
export const priorIds = c => [...priorRecords(c).keys()];
const desc = c => c.comb ?? COMBS[82];
const where = (file, record) => `${file}:${record?.id ?? '(no id)'}`;

function collect(fn) { const errors = []; fn(message => errors.push(message)); return errors; }

/** Each check returns null (inputs not written yet, skipped) or a list of errors. */
export const CHECKS = {
  'findings-format': c => (!hasFindings(c) && !c.combList ? null : collect(err => {
    for (const [file, body] of Object.entries(c.findings)) if (!Array.isArray(body?.findings)) err(`${file}: no findings array`);
    for (const { file, record } of records(c)) {
      for (const field of [...GATE1_FIELDS, 'auditor']) if (!(field in record)) err(`${where(file, record)}: missing ${field}`);
      for (const field of ['evidence', 'repro']) if (field in record && (!Array.isArray(record[field]) || record[field].length === 0)) err(`${where(file, record)}: ${field} must be a non-empty list`);
      for (const field of GATE1_FIELDS.filter(f => !['evidence', 'repro', 'decisionReopened'].includes(f))) if (field in record && (typeof record[field] !== 'string' || !record[field].trim())) err(`${where(file, record)}: ${field} must be a non-empty string`);
      if (file !== 'comb-list' && c.findings[file].auditor !== file) err(`${file}: file auditor ${c.findings[file].auditor} is not ${file}`);
      if (file !== 'comb-list' && record.auditor !== c.findings[file].auditor) err(`${where(file, record)}: auditor ${record.auditor} is not the file's ${c.findings[file].auditor}`);
    }
  })),
  'findings-id': c => (!hasFindings(c) && !c.combList ? null : collect(err => {
    for (const { file, record } of records(c)) {
      const { prefix } = desc(c);
      const want = file === 'comb-list' ? new RegExp(`^${prefix}-CL-\\d{2}$`) : new RegExp(`^${prefix}-${file.toUpperCase()}-\\d{3}$`);
      if (!want.test(String(record.id))) err(`${where(file, record)}: id should match ${want}`);
    }
  })),
  'findings-severity': c => (!hasFindings(c) && !c.combList ? null : collect(err => {
    for (const { file, record } of records(c)) if (!['S1', 'S2', 'S3'].includes(record.severity)) err(`${where(file, record)}: severity ${record.severity}`);
  })),
  'findings-lens': c => (!hasFindings(c) && !c.combList ? null : collect(err => {
    for (const { file, record } of records(c)) if (!LENSES.includes(record.lens) && !/^task:T(0[1-9]|1[0-2])(-equiv)?$/.test(String(record.lens))) err(`${where(file, record)}: lens ${record.lens}`);
  })),
  'findings-no-fix': c => (!hasFindings(c) && !c.combList ? null : collect(err => {
    const walk = (value, path, file, record) => {
      if (value && typeof value === 'object') for (const [key, inner] of Object.entries(value)) {
        if (FIX_KEY.test(key)) err(`${where(file, record)}: ${path}${key} proposes a fix (protocol §4.3)`);
        walk(inner, `${path}${key}.`, file, record);
      }
    };
    for (const { file, record } of records(c)) walk(record, '', file, record);
  })),
  'decision-reopened': c => (!hasFindings(c) && !c.combList ? null : collect(err => {
    for (const { file, record } of records(c)) {
      const value = record.decisionReopened;
      if (value === null) continue;
      if (typeof value !== 'string' || !value.trim()) err(`${where(file, record)}: decisionReopened must be null or a decision title or path`);
      else if (c.decisions === null) err(`${where(file, record)}: briefs/decisions.md is missing, so "${value}" cannot be checked`);
      else if (!c.decisions.has(value.trim())) err(`${where(file, record)}: "${value}" is not a title or path in briefs/decisions.md`);
    }
  })),
  'attestation': c => (!hasFindings(c) ? null : collect(err => {
    for (const [file, body] of Object.entries(c.findings)) if (typeof body?.attestation !== 'string' || !body.attestation.trim()) err(`${file}: empty attestation`);
  })),
  'contrast-table': c => (!c.findings.l5 ? null : collect(err => {
    const table = c.findings.l5.contrastTable;
    if (!Array.isArray(table) || table.length === 0) return err('l5: no contrastTable');
    for (const [i, row] of table.entries()) {
      for (const field of ['element', 'theme', 'fg', 'bg', 'required']) if (typeof row[field] !== 'string' || !row[field]) err(`l5 contrastTable[${i}]: missing ${field}`);
      if (typeof row.ratio !== 'number') err(`l5 contrastTable[${i}]: ratio must be a number`);
    }
    for (const theme of ['light', 'dark']) if (!table.some(row => row.theme === theme)) err(`l5 contrastTable: no ${theme} rows (both themes are measured)`);
  })),
  'unique-ids': c => (!hasFindings(c) && !c.combList ? null : collect(err => {
    const seen = new Map();
    for (const { file, record } of records(c)) {
      if (seen.has(record.id)) err(`${record.id}: filed in ${seen.get(record.id)} and ${file}`);
      else seen.set(record.id, file);
    }
  })),
  'verdicts': c => (!c.reproduction ? null : collect(err => {
    const verdicts = c.reproduction.verdicts;
    if (!verdicts || typeof verdicts !== 'object' || Array.isArray(verdicts)) return err('reproduction.json: verdicts must be an object keyed by id');
    const filed = new Set(filedIds(c));
    for (const id of filed) if (!(id in verdicts)) err(`${id}: filed but has no verdict`);
    for (const id of Object.keys(verdicts)) if (!filed.has(id)) err(`${id}: has a verdict but was never filed`);
  })),
  'verdict-status': c => (!c.reproduction ? null : collect(err => {
    for (const [id, verdict] of Object.entries(c.reproduction.verdicts ?? {})) {
      if (!VERDICTS.includes(verdict?.status)) err(`${id}: status ${verdict?.status} is not one of ${VERDICTS.join(', ')}`);
      if (verdict?.status === 'reproduced-partly' && !String(verdict.note ?? '').trim()) err(`${id}: reproduced-partly needs a note`);
      if (!['S1', 'S2', 'S3'].includes(verdict?.severity)) err(`${id}: verdict severity ${verdict?.severity}`);
    }
  })),
  'classification': c => (!c.themes || !c.reproduction ? null : collect(err => {
    const multi = desc(c).priors.length > 1;
    const prior = new Set(multi ? priorIds(c) : Object.keys(c.gate1?.verdicts ?? {}));
    const named = multi ? `a prior id (${desc(c).priors.map(p => PRIOR_NAMES[p]).join(', ')})` : 'a Gate 1 id';
    for (const id of admittedIds(c)) {
      const { classification, matches } = c.reproduction.verdicts[id];
      if (!CLASSIFICATIONS.includes(classification)) err(`${id}: classification ${classification}`);
      else if (!['new', 'introduced'].includes(classification) && !prior.has(matches)) err(`${id}: ${classification} must name ${named} in matches (got ${matches})`);
    }
  })),
  'classification-ledger': c => (!c.themes || !c.reproduction || !c.ledger ? null : collect(err => {
    const status = new Map((c.ledger.entries ?? []).map(e => [e.id, e.status]));
    for (const id of admittedIds(c)) {
      const { classification, matches } = c.reproduction.verdicts[id];
      const want = classification === 'regression' ? ['closed', 'partly-closed'] : classification === 'still-open' ? LEDGER_OPEN : null;
      if (want && !want.includes(status.get(matches))) err(`${id}: ${classification} matches ${matches}, which the ledger marks ${status.get(matches) ?? 'nothing'}`);
    }
  })),
  'ledger-vocabulary': c => (!c.ledger ? null : collect(err => {
    for (const entry of c.ledger.entries ?? []) {
      if (!LEDGER_STATUSES.includes(entry.status)) err(`${entry.id}: ledger status ${entry.status}`);
      if (typeof entry.source !== 'string' || !entry.source.trim()) err(`${entry.id}: no source`);
      if (entry.reverified !== undefined) {
        const r = entry.reverified ?? {};
        if (!REVERIFIED.includes(r.verdict)) err(`${entry.id}: reverified verdict ${r.verdict} is not one of ${REVERIFIED.join(', ')}`);
        for (const field of ['method', 'evidence']) if (typeof r[field] !== 'string' || !r[field].trim()) err(`${entry.id}: reverified needs ${field}`);
        if (r.verdict === 'regressed' && entry.status !== 'open-unrouted') err(`${entry.id}: reverified regressed must be open-unrouted, not ${entry.status}`);
        // A re-check never closes a record on its own: gone keeps an open status until the owner closes it at Gate 3
        // (C85 Gate 3 answer 4), and then the closure rests on that answer line (basis answer), never on an Outcome.
        if (r.verdict === 'gone' && (entry.status === 'partly-closed' || (entry.status === 'closed' && entry.basis !== 'answer'))) err(`${entry.id}: reverified gone on a closed entry (${entry.status}); gone keeps an open status and goes to gate3.md until an accepted answer closes it`);
        if (r.verdict === 'regressed') continue; // its source is the re-check's evidence, not an Outcome line
      }
      if (!['closed', 'partly-closed'].includes(entry.status)) continue;
      if (!['outcome', 'answer'].includes(entry.basis)) { err(`${entry.id}: ${entry.status} must rest on a record's Outcome or an accepted answer (basis outcome|answer), not ${entry.basis}`); continue; }
      const match = /^(.+\.md):(\d+)$/.exec(String(entry.source));
      if (!match) { err(`${entry.id}: source must be <path>.md:<line>`); continue; }
      const path = resolve(c.repo, match[1]);
      if (!existsSync(path)) { err(`${entry.id}: ${match[1]} does not exist`); continue; }
      const lines = readFileSync(path, 'utf8').split('\n'), line = Number(match[2]);
      if (line < 1 || line > lines.length) { err(`${entry.id}: ${entry.source} is past the end of the file`); continue; }
      const outcome = lines.findIndex(l => /^## Outcome/.test(l)) + 1;
      if (entry.basis === 'outcome' && (outcome === 0 || line <= outcome)) err(`${entry.id}: ${entry.source} is not inside the record's Outcome`);
      if (entry.basis === 'answer' && !/answer/i.test(lines[line - 1])) err(`${entry.id}: ${entry.source} is not an answer line`);
    }
  })),
  'ledger-complete': c => (!c.ledger ? null : collect(err => {
    const want = priorIds(c), multi = desc(c).priors.length > 1;
    const count = new Map();
    for (const entry of c.ledger.entries ?? []) count.set(entry.id, (count.get(entry.id) ?? 0) + 1);
    for (const id of want) if (count.get(id) !== 1) err(`${id}: appears ${count.get(id) ?? 0} times in the ledger (want 1)`);
    for (const id of count.keys()) if (!want.includes(id)) err(`${id}: in the ledger but not ${multi ? 'a prior record' : 'a Gate 1 admitted id'}`);
  })),
  'themes': c => (!c.themes || !c.reproduction ? null : collect(err => {
    const themes = c.themes.themes ?? [];
    for (let i = 1; i <= 15; i++) { const id = `TH${String(i).padStart(2, '0')}`; if (!themes.some(t => t.id === id)) err(`${id}: missing from themes.json`); }
    for (const theme of themes) for (const field of ['status', 'priority']) if (theme[field] === undefined || theme[field] === null || theme[field] === '') err(`${theme.id}: no ${field}`);
    const admitted = new Set(admittedIds(c)), placed = new Map();
    for (const theme of themes) for (const id of theme.combIds ?? []) {
      if (!admitted.has(id)) err(`${theme.id}: ${id} is not an admitted comb id`);
      placed.set(id, [...(placed.get(id) ?? []), theme.id]);
    }
    if (c.ledger) {
      const field = desc(c).themeOpen;
      const open = (c.ledger.entries ?? []).filter(e => LEDGER_OPEN.includes(e.status)).map(e => e.id), held = new Map();
      for (const theme of themes) for (const id of theme[field] ?? []) held.set(id, (held.get(id) ?? 0) + 1);
      for (const id of open) if (held.get(id) !== 1) err(`${id}: open in the ledger but in ${held.get(id) ?? 0} themes' ${field} (want 1)`);
      for (const id of held.keys()) if (!open.includes(id)) err(`${id}: listed as open in a theme but the ledger does not mark it open`);
    }
    for (const id of admitted) if ((placed.get(id) ?? []).length !== 1) err(`${id}: in ${(placed.get(id) ?? []).length} themes (want 1: ${(placed.get(id) ?? []).join(', ') || 'none'})`);
  })),
  'comb-list': c => (!c.combList ? null : collect(err => {
    const items = c.combList.items ?? [], records = new Set((c.combList.records ?? []).map(r => r.id));
    const { prefix, combListSize: size } = desc(c);
    for (let n = 1; n <= size; n++) {
      const found = items.filter(item => item.item === n);
      if (found.length !== 1) { err(`comb item ${n}: ${found.length} entries (want 1)`); continue; }
      const [item] = found, id = `${prefix}-CL-${String(n).padStart(2, '0')}`;
      if (!COMB_LIST_STATUSES.includes(item.status)) err(`comb item ${n}: status ${item.status}`);
      if (item.status !== 'closed' && (item.record !== id || !records.has(id))) err(`comb item ${n}: ${item.status} but no ${id} record`);
    }
    for (const item of items) if (!(item.item >= 1 && item.item <= size)) err(`comb item ${item.item}: outside 1–${size}`);
  })),
  'tally': c => (!c.tally && !c.themes ? null : collect(err => {
    if (!c.tally) return err('themes.json exists but tally.json does not; run build-comb.mjs');
    const want = computeTally(c);
    for (const key of new Set([...Object.keys(want), ...Object.keys(c.tally)])) if (canonical(want[key]) !== canonical(c.tally[key])) err(`tally.json ${key} differs from what build-comb.mjs computes; regenerate it, never hand-edit`);
  })),
  'walkthroughs': c => (Object.keys(c.walkthroughs).length === 0 ? null : collect(err => {
    for (const [file, w] of Object.entries(c.walkthroughs)) {
      if (!['mouse', 'touch', 'keyboard'].includes(w.inputMode)) err(`${file}: inputMode ${w.inputMode}`);
      if (file === 'w2' && (w.viewport !== '375x812' || w.inputMode !== 'touch')) err('w2: must be viewport 375x812 with inputMode touch');
      if (file === 'w3' && w.inputMode !== 'keyboard') err('w3: must be inputMode keyboard');
      if (!Array.isArray(w.personas) || w.personas.length === 0) { err(`${file}: no personas`); continue; }
      for (const persona of w.personas) for (const t of TASKS) {
        const runs = (w.tasks ?? []).filter(run => run.persona === persona && (run.task === t || run.task === `${t}-equiv`));
        if (runs.length !== 1) { err(`${file}: ${persona} has ${runs.length} runs of ${t} (want 1)`); continue; }
        const [run] = runs;
        for (const field of ['outcome', 'discoverability']) if (typeof run[field] !== 'string' || !run[field].trim()) err(`${file}: ${persona} ${t} has no ${field}`);
        for (const field of ['clicks', 'keystrokes', 'deadEnds']) if (typeof run[field] !== 'number') err(`${file}: ${persona} ${t} ${field} must be a number`);
        if (!Array.isArray(run.surfaces)) err(`${file}: ${persona} ${t} has no surfaces list`);
      }
    }
  })),
  'tally-criteria': c => (!c.tally && !c.themes ? null : collect(err => {
    if (!c.tally) return err('themes.json exists but tally.json does not; run build-comb.mjs');
    for (const key of desc(c).rules ? TALLY_CRITERIA_85 : TALLY_CRITERIA) if (c.tally[key] === undefined || c.tally[key] === null) err(`tally.json: no ${key} line (an input file is missing)`);
  })),
};

/** Runs the named checks (default all): `{ name: null | errors[] }`. */
export function runChecks(c, names = Object.keys(CHECKS)) {
  return Object.fromEntries(names.map(name => [name, CHECKS[name](c)]));
}

function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(',')}]`;
  if (value && typeof value === 'object') return `{${Object.keys(value).sort().map(k => `${JSON.stringify(k)}:${canonical(value[k])}`).join(',')}}`;
  return JSON.stringify(value ?? null);
}

const ratio = required => Number(String(required).split(':')[0]);

/** The stop-rule tally, one line per protocol §8 criterion, computed only from the comb files. */
export function computeTally(c) {
  if (desc(c).rules) return computeTally85(c);
  const verdicts = c.reproduction?.verdicts ?? {}, gate1 = c.gate1?.verdicts ?? {};
  const admitted = admittedIds(c).sort();
  const recordById = new Map(records(c).map(({ record }) => [record.id, record]));
  const severity = id => verdicts[id]?.severity ?? recordById.get(id)?.severity;
  const ledgerOpen = new Set((c.ledger?.entries ?? []).filter(e => LEDGER_OPEN.includes(e.status)).map(e => e.id));
  const combListOpen = (c.combList?.items ?? []).filter(item => item.status !== 'closed').map(item => item.record).filter(Boolean);
  const openS2ByTheme = {};
  for (const theme of c.themes?.themes ?? []) {
    const gate1S2 = (theme.openGate1Ids ?? []).filter(id => ledgerOpen.has(id) && gate1[id]?.severity === 'S2').length;
    const combS2 = (theme.combIds ?? []).filter(id => admitted.includes(id) && severity(id) === 'S2').length;
    openS2ByTheme[theme.id] = { gate1: gate1S2, comb: combS2, total: gate1S2 + combS2, ...(theme.id === 'TH12' ? { openByDecision: true } : {}) };
  }
  const tasks = c.coreTasks?.tasks ?? null;
  const table = c.findings.l5?.contrastTable ?? null;
  const colourThemes = Object.entries(c.axe?.perTheme ?? {});
  const belowRequired = row => row.ratio < ratio(row.required);
  const combListRecords = combListOpen.map(id => recordById.get(id)).filter(Boolean);
  openS2ByTheme['comb-list'] = { gate1: 0, comb: combListRecords.filter(r => r.severity === 'S2').length, total: combListRecords.filter(r => r.severity === 'S2').length };
  const combSeverity = {};
  for (const s of ['S1', 'S2', 'S3']) {
    combSeverity[s] = Object.fromEntries([...CLASSIFICATIONS, 'unclassified'].map(k => [k, 0]));
    combSeverity[s].combListOpen = combListRecords.filter(r => r.severity === s).length;
    for (const id of admitted.filter(id => severity(id) === s)) combSeverity[s][CLASSIFICATIONS.includes(verdicts[id].classification) ? verdicts[id].classification : 'unclassified']++;
  }
  return {
    generatedBy: 'docs/roadmap/70-ui-ux/tooling/build-comb.mjs',
    openS1: {
      comb: admitted.filter(id => severity(id) === 'S1'),
      gate1: [...ledgerOpen].filter(id => gate1[id]?.severity === 'S1').sort(),
      combList: combListOpen.filter(id => recordById.get(id)?.severity === 'S1').sort(),
    },
    openS2ByTheme,
    coreTasks: tasks && {
      tasks,
      overBaseline: tasks.filter(t => typeof t.baselineClicks === 'number' && t.clicks > t.baselineClicks).map(t => t.id),
      overSlice81: tasks.filter(t => typeof t.slice81Clicks === 'number' && t.clicks > t.slice81Clicks).map(t => t.id),
      withDeadEnds: tasks.filter(t => t.deadEnds > 0).map(t => t.id),
    },
    axe: c.axe && {
      cells: c.axe.cells,
      perTheme: Object.fromEntries(colourThemes.map(([theme, { cells, serious, critical }]) =>
        [theme, { cells, serious, critical }])),
      cellsWithSeriousOrCritical: c.axe.cellsWithSeriousOrCritical,
    },
    contrastIncomplete: c.axe && {
      cells: c.axe.colorContrastIncomplete,
      of: c.axe.cells,
      perTheme: Object.fromEntries(colourThemes.map(([theme, stats]) =>
        [theme, { cells: stats.colorContrastIncomplete, of: stats.cells }])),
      outsideStopRule: true,
    },
    measuredContrast: table && {
      rows: table.length,
      failures: table.filter(belowRequired).map(row => `${row.element} (${row.theme}) ${row.ratio}:1 < ${row.required}`),
      perTheme: Object.fromEntries(['light', 'dark'].map(theme => {
        const rows = table.filter(row => row.theme === theme);
        const lowest = rows.reduce((min, row) => !min || row.ratio < min.ratio ? row : min, null);
        return [theme, { rows: rows.length, failures: rows.filter(belowRequired).length, lowest }];
      })),
      outsideStopRule: true,
    },
    combSeverity,
  };
}

const AXE_SETS = ['matrix', 'w320', 'surfaces'];
const verdict = ok => (ok === null ? 'not-measured' : ok ? 'holds' : 'fails');

/**
 * Slice 85's tally. Prior records are Gate 1's, C82's and C82's comb list; each criterion gets a line and a
 * `stopRule` verdict. Contrast (axe's incomplete count, L5's table) is reported and never moves a verdict
 * (Slice 82 Q8 (a)).
 */
function computeTally85(c) {
  const rules = desc(c).rules;
  const verdicts = c.reproduction?.verdicts ?? {}, prior = priorRecords(c);
  const admitted = admittedIds(c).sort();
  const recordById = new Map(records(c).map(({ record }) => [record.id, record]));
  const severity = id => verdicts[id]?.severity ?? recordById.get(id)?.severity;
  const ledger = new Map((c.ledger?.entries ?? []).map(e => [e.id, e]));
  const ledgerOpen = new Set([...ledger.values()].filter(e => LEDGER_OPEN.includes(e.status)).map(e => e.id));
  const gone = id => ledger.get(id)?.reverified?.verdict === 'gone';
  const joins = id => verdicts[id]?.classification === 'still-open' && ledger.get(verdicts[id].matches)?.status === 'open-by-decision';
  const combListOpen = (c.combList?.items ?? []).filter(item => item.status !== 'closed').map(item => item.record).filter(Boolean);
  const combListRecords = combListOpen.map(id => recordById.get(id)).filter(Boolean);
  const field = desc(c).themeOpen;

  const openS2ByTheme = {};
  for (const theme of c.themes?.themes ?? []) {
    const priorS2 = (theme[field] ?? []).filter(id => ledgerOpen.has(id) && prior.get(id) === 'S2');
    const combS2 = (theme.combIds ?? []).filter(id => admitted.includes(id) && severity(id) === 'S2');
    const joined = combS2.filter(joins).length;
    openS2ByTheme[theme.id] = { prior: priorS2.length, comb: combS2.length - joined, joined, total: priorS2.length + combS2.length - joined, gone: priorS2.filter(gone).length };
  }
  const listS2 = combListRecords.filter(r => r.severity === 'S2').length;
  openS2ByTheme['comb-list'] = { prior: 0, comb: listS2, joined: 0, total: listS2, gone: 0 };
  const themeRows = Object.values(openS2ByTheme);
  const total = themeRows.reduce((n, row) => n + row.total, 0);
  const joinedIds = admitted.filter(id => severity(id) === 'S2' && joins(id));
  const openS2 = c.themes ? {
    total, withoutQ5Rule: total + joinedIds.length, limit: rules.s2Limit, joinedOpenByDecision: joinedIds,
    goneOnRecheck: themeRows.reduce((n, row) => n + row.gone, 0), rule: rules.q5,
  } : null;

  const openS1 = {
    comb: admitted.filter(id => severity(id) === 'S1'),
    prior: [...ledgerOpen].filter(id => prior.get(id) === 'S1').sort(),
    combList: combListOpen.filter(id => recordById.get(id)?.severity === 'S1').sort(),
  };

  const tasks = c.coreTasks?.tasks ?? null;
  // Step 5: the walkers' own dead ends weigh on "zero dead ends" beside the scripted core-task run.
  const walkDeadEnds = Object.entries(c.walkthroughs ?? {}).flatMap(([auditor, w]) => (w?.tasks ?? [])
    .filter(run => run.deadEnds > 0)
    .map(run => ({ auditor, persona: run.persona, task: run.task, deadEnds: run.deadEnds, findings: run.findings ?? [] })));
  const baseline = t => (t.id === 'T10' ? rules.t10.baseline : t.baselineClicks);
  const coreTasks = tasks && (() => {
    const rows = tasks.map(t => ({ ...t, effectiveBaselineClicks: typeof baseline(t) === 'number' ? baseline(t) : null }));
    const over = rows.filter(t => t.effectiveBaselineClicks !== null && t.clicks > t.effectiveBaselineClicks);
    const accepted = over.filter(t => t.id === 'T08' && t.clicks <= rules.t08.accepted).map(t => t.id);
    return {
      tasks: rows,
      overBaseline: over.map(t => t.id).filter(id => !accepted.includes(id)),
      acceptedException: accepted,
      noBaselineRegressions: rows.filter(t => t.effectiveBaselineClicks === null && typeof t.slice811Clicks === 'number' && t.clicks > t.slice811Clicks).map(t => t.id),
      overSlice811: rows.filter(t => typeof t.slice811Clicks === 'number' && t.clicks > t.slice811Clicks).map(t => t.id),
      withDeadEnds: rows.filter(t => t.deadEnds > 0).map(t => t.id),
      walkDeadEnds,
      notCompleted: rows.filter(t => t.status !== 'completed').map(t => t.id),
      rules: { T08: rules.t08.decision, T10: rules.t10.decision, 'T11/T12': 'no Gate 0 baseline: judged on completion and dead ends; above Slice 81.1 is a regression for Gate 3', walks: 'a dead end a walker recorded (walkthroughs/*.json) fails "zero dead ends" beside the scripted run (Slice 85 step 5)' },
    };
  })();

  const axeSet = set => set && {
    cells: set.cells,
    perTheme: Object.fromEntries(Object.entries(set.perTheme ?? {}).map(([theme, { cells, serious, critical }]) => [theme, { cells, serious, critical }])),
    cellsWithSeriousOrCritical: set.cellsWithSeriousOrCritical,
  };
  const axeComplete = c.axe && AXE_SETS.every(set => c.axe[set]);
  const axe = c.axe && Object.fromEntries(AXE_SETS.map(set => [set, axeSet(c.axe[set])]));
  const contrastIncomplete = c.axe && {
    ...Object.fromEntries(AXE_SETS.map(set => [set, c.axe[set] && {
      cells: c.axe[set].colorContrastIncomplete, of: c.axe[set].cells,
      perTheme: Object.fromEntries(Object.entries(c.axe[set].perTheme ?? {}).map(([theme, stats]) => [theme, { cells: stats.colorContrastIncomplete, of: stats.cells }])),
    }])),
    outsideStopRule: true,
  };
  const table = c.findings.l5?.contrastTable ?? null;
  const belowRequired = row => row.ratio < ratio(row.required);
  const measuredContrast = table && {
    rows: table.length,
    failures: table.filter(belowRequired).map(row => `${row.element} (${row.theme}) ${row.ratio}:1 < ${row.required}`),
    outsideStopRule: true,
  };

  const combSeverity = {};
  for (const s of ['S1', 'S2', 'S3']) {
    combSeverity[s] = Object.fromEntries([...CLASSIFICATIONS, 'unclassified'].map(k => [k, 0]));
    combSeverity[s].combListOpen = combListRecords.filter(r => r.severity === s).length;
    for (const id of admitted.filter(id => severity(id) === s)) combSeverity[s][CLASSIFICATIONS.includes(verdicts[id].classification) ? verdicts[id].classification : 'unclassified']++;
  }
  const s3 = ids => ids.filter(id => severity(id) === 'S3').length;
  const notJoined = admitted.filter(id => !joins(id));
  const mostlyS3 = c.reproduction ? {
    measure: rules.q6, s3: s3(admitted), admitted: admitted.length, holds: s3(admitted) * 2 > admitted.length,
    optionB: { s3: s3(notJoined), admitted: notJoined.length, holds: s3(notJoined) * 2 > notJoined.length, note: 'Q6 (b), reported only' },
  } : null;

  const stopRule = {
    openS1: verdict(c.themes ? openS1.comb.length + openS1.prior.length + openS1.combList.length === 0 : null),
    openS2: verdict(openS2 ? openS2.total < rules.s2Limit : null),
    coreTasks: verdict(coreTasks ? coreTasks.overBaseline.length + coreTasks.withDeadEnds.length + coreTasks.walkDeadEnds.length + coreTasks.notCompleted.length === 0 : null),
    axe: verdict(axeComplete ? AXE_SETS.every(set => Object.values(c.axe[set].perTheme ?? {}).every(t => !t.serious && !t.critical)) : null),
    mostlyS3: verdict(mostlyS3 ? mostlyS3.holds : null),
  };
  return {
    generatedBy: 'docs/roadmap/70-ui-ux/tooling/build-comb.mjs --comb 85',
    openS1, openS2ByTheme, openS2, coreTasks, axe, contrastIncomplete, measuredContrast, combSeverity, mostlyS3, stopRule,
  };
}

const EVIDENCE_PATH = /(?:apps\/e2e\/ux-output\/[^\s:()'",;]+|(?<![\w/.-])[\w.-]+\.(?:png|json|yml))/g;
/**
 * Resolves the file paths cited in evidence (free text without a path is allowed, briefs § 6). A repo-relative
 * path must exist; a bare file name is looked up in the auditor's walk folder, then in the capture folder `c82`.
 * Returns `{ checked, missing: [{ id, path }], bare: [{ id, path, resolved }] }`.
 */
export function checkEvidence(c, repo, { c82 = null } = {}) {
  const out = { checked: 0, missing: [], bare: [] };
  const walk = file => join('apps/e2e/ux-output/walk', file === 'comb-list' ? 'repro' : file);
  for (const { file, record } of records(c)) for (const text of record.evidence ?? []) for (const [path] of String(text).matchAll(EVIDENCE_PATH)) {
    const clean = path.replace(/[.]+$/, '');
    out.checked++;
    if (clean.includes('/')) { if (!existsSync(resolve(repo, clean))) out.missing.push({ id: record.id, path: clean }); continue; }
    const dirs = [walk(file), ...(c82 ? [join('apps/e2e/ux-output', c82), join('apps/e2e/ux-output', c82, 'comb')] : [])];
    const hit = dirs.map(d => join(d, clean)).find(candidate => existsSync(resolve(repo, candidate)));
    if (hit) out.bare.push({ id: record.id, path: clean, resolved: hit }); else out.missing.push({ id: record.id, path: clean });
  }
  return out;
}

// ── --axe (Slice 85.3, step 0a) ──────────────────────────────────────────────────────────────────

const nodeCount = nodes => (Array.isArray(nodes) ? nodes.length : Number(nodes ?? 0));
/** One set's digest from `[{ cell, theme, scan: { violations, incomplete } }]`, in C85's axe.json shape. */
function axeDigest(source, rows) {
  const perTheme = {}, cellsWithSeriousOrCritical = [], moderateOrMinorByRule = {};
  let colorContrastIncomplete = 0;
  for (const { cell, theme, scan } of rows) {
    const stats = perTheme[theme] ??= { cells: 0, serious: 0, critical: 0, colorContrastIncomplete: 0 };
    stats.cells++;
    const contrast = (scan.incomplete ?? []).some(v => v.id === 'color-contrast');
    if (contrast) { stats.colorContrastIncomplete++; colorContrastIncomplete++; }
    const heavy = [];
    for (const v of scan.violations ?? []) {
      if (v.impact === 'serious' || v.impact === 'critical') { stats[v.impact]++; heavy.push({ id: v.id, impact: v.impact, nodes: nodeCount(v.nodes) }); }
      else { const key = `${v.id}:${v.impact}`; moderateOrMinorByRule[key] = (moderateOrMinorByRule[key] ?? 0) + 1; }
    }
    if (heavy.length) cellsWithSeriousOrCritical.push({ cell, theme, violations: heavy });
  }
  const sorted = Object.fromEntries(Object.keys(perTheme).sort().map(theme => [theme, perTheme[theme]]));
  return { source, cells: rows.length, perTheme: sorted, cellsWithSeriousOrCritical, colorContrastIncomplete, moderateOrMinorByRule };
}

/**
 * `build-comb.mjs --axe <commit> --out <dir>`: counts serious and critical axe violations per colour theme over the
 * three sets captured at `<commit>` under `uxOutput` (the matrix's and the 320 run's captured cells, read from each
 * cell's raw `*.axe.json`; every runtime-surface frame in `comb/surfaces.json`). A cell counts once per serious or
 * critical rule it violates; minor and moderate rules are listed by rule and never counted. C85's axe.json was
 * counted by hand to this method (Slice 85 step 5); Slice 85.3 generates it.
 */
export function computeAxe(uxOutput, commit) {
  const need = path => { if (!existsSync(path)) throw new Error(`--axe: ${path} does not exist`); return JSON.parse(readFileSync(path, 'utf8')); };
  const logical = path => `apps/e2e/ux-output/${path}`;
  const cells = folder => {
    const index = need(join(uxOutput, folder, 'index.json'));
    return axeDigest(logical(`${folder}/index.json`), (index.cells ?? []).filter(cell => cell.status === 'captured' && cell.artifacts?.axe)
      .map(cell => ({ cell: cell.id, theme: cell.theme, scan: need(join(uxOutput, folder, cell.artifacts.axe)) })));
  };
  const surfaces = need(join(uxOutput, commit, 'comb', 'surfaces.json'));
  const frames = (surfaces.entries ?? []).flatMap(entry => (entry.frames ?? []).map(frame => ({
    cell: `${entry.surface}-${entry.theme}-${entry.width}${frame.name === 'main' ? '' : `:${frame.name}`}`, theme: entry.theme, scan: frame.axe ?? {},
  })));
  return {
    method: 'Generated by build-comb.mjs --axe (Slice 85.3), C85\'s method: each serious or critical axe rule violation per cell (or runtime-surface frame), and each cell or frame with color-contrast in incomplete, from the raw artifacts: every captured cell\'s *.axe.json listed in the matrix and 320 index.json files, and every frame\'s axe in comb/surfaces.json. A cell counts in perTheme once per serious or critical rule it violates; minor and moderate rules are listed by rule (cells) and never counted. "cells" for surfaces counts frames.',
    commit,
    matrix: cells(commit),
    w320: cells(`${commit}-w320`),
    surfaces: axeDigest(logical(`${commit}/comb/surfaces.json`), frames),
  };
}

// ── --close-out (Slice 85.3, step 0a) ────────────────────────────────────────────────────────────

/**
 * The targeted close-out's rules (docs/roadmap/completed/85.3-targeted-close-out.md). `totals` is what routed.json must
 * hold (85.1's and 85.2's Findings closed); `outcome` is the one Outcome that names the 15 routed prior records.
 */
export const CLOSE_OUT = {
  folder: 'close-out-85',
  totals: { S2: 26, S3: 63, combList: 1, friction: ['C85-N-01'] },
  slices: ['85.1', '85.2'],
  route: '85.4',
  outcome: 'docs/roadmap/completed/85.2-comb-fixes-navigation-words-states.md',
  recheck: 'docs/roadmap/70-ui-ux/close-out-85/recheck.json',
  s2Limit: 15,
  t10: { clicks: 3, characters: 3, decision: 'docs/decisions/2026-12-t10-baseline-is-the-connect-path.md' },
  t08: 'docs/decisions/2026-11-t08-baseline-exception.md (lapsed at Slice 85.2: T08 is judged at its baseline of 3)',
  joinRule: 'a still-open match to a record the ledger marks open-by-decision joins it and is not counted again (docs/decisions/2026-11-overhaul-s2-stop-threshold.md, Amended, 2026-12-05)',
  rewalks: [{ theme: 'dark', viewport: '1440x900' }, { theme: 'light', viewport: '375x812' }],
};
export const RECHECK_VERDICTS = ['gone', 'partly', 'holds', 'regressed'];

/**
 * Reads the close-out folder and the frozen comb-85/ beside it (`comb85` overrides). `repo` resolves answer and
 * Outcome lines; `totals` overrides routed.json's expected totals (fixtures only).
 */
export function loadCloseOut(dir, { repo, comb85 = resolve(dir, '..', 'comb-85'), totals = CLOSE_OUT.totals }) {
  return {
    dir, repo, totals,
    comb85: {
      ledger: readJson(join(comb85, 'ledger.json')),
      reproduction: readJson(join(comb85, 'reproduction.json')),
      combList: readJson(join(comb85, 'comb-list.json')),
      tally: readJson(join(comb85, 'tally.json')),
    },
    routed: readJson(join(dir, 'routed.json')),
    recheck: readJson(join(dir, 'recheck.json')),
    findings: readJson(join(dir, 'findings.json')),
    answers: readJson(join(dir, 'answers.json')),
    coreTasks: readJson(join(dir, 'core-tasks.json')),
    axe: readJson(join(dir, 'axe.json')),
    ledger: readJson(join(dir, 'ledger.json')),
    tally: readJson(join(dir, 'tally.json')),
  };
}

const c85Verdicts = c => c.comb85.reproduction?.verdicts ?? {};
const frictionRecords = c => new Map((c.comb85.reproduction?.friction ?? []).filter(f => f.classification?.record).map(f => [f.classification.record, f.classification.severity]));
const combListSeverity = c => new Map((c.comb85.combList?.records ?? []).map(r => [r.id, r.severity]));
const recheckOf = (c, id) => c.recheck?.records?.[id];
const co85Records = c => c.findings?.findings ?? [];
/** The prior records comb-85's ledger marks open-routed, each with its carriers (C85 records classified still-open that match it). */
export function closeOutCarriers(c) {
  const out = {};
  for (const e of c.comb85.ledger?.entries ?? []) if (e.status === 'open-routed') out[e.id] = [];
  for (const [id, v] of Object.entries(c85Verdicts(c))) if (ADMITTED.includes(v.status) && v.classification === 'still-open' && v.matches in out) out[v.matches].push(id);
  return out;
}
const namesId = (line, id) => new RegExp(`(?<![\\w-])${id.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w-])`).test(line);
function readLines(c, path) { const file = resolve(c.repo, path); return existsSync(file) ? readFileSync(file, 'utf8').split('\n') : null; }
/** The `<outcome>.md:<line>` of the first line inside 85.2's Outcome naming `id`, or null. */
function outcomeLine(c, id) {
  const lines = readLines(c, CLOSE_OUT.outcome);
  if (!lines) return null;
  const start = lines.findIndex(l => /^## Outcome/.test(l));
  if (start === -1) return null;
  const at = lines.findIndex((l, i) => i > start && namesId(l, id));
  return at === -1 ? null : `${CLOSE_OUT.outcome}:${at + 1}`;
}
/** Resolves `<path>.md:<line>` to its text, or an error string. */
function sourceLine(c, source) {
  const match = /^(.+\.md):(\d+)$/.exec(String(source ?? ''));
  if (!match) return { error: 'source must be <path>.md:<line>' };
  const lines = readLines(c, match[1]);
  if (!lines) return { error: `${match[1]} does not exist` };
  const n = Number(match[2]);
  if (n < 1 || n > lines.length) return { error: `${source} is past the end of the file` };
  return { path: match[1], line: n, text: lines[n - 1], lines };
}

/**
 * The close-out ledger state: comb-85/ledger.json with only its open-routed prior records re-decided from their
 * carriers' re-check verdicts (and the owner's routing answers); every other entry is copied unchanged. Null until
 * recheck.json exists.
 */
export function computeCloseOutLedger(c) {
  if (!c.recheck || !c.comb85.ledger) return null;
  const carriers = closeOutCarriers(c), commit = c.recheck.commit;
  const answers = new Map((c.answers?.answers ?? []).map(a => [a.id, a]));
  const entries = c.comb85.ledger.entries.map(e => {
    if (!(e.id in carriers)) return e;
    const ids = carriers[e.id];
    const verdicts = Object.fromEntries(ids.map(id => [id, recheckOf(c, id)?.verdict ?? 'missing']));
    const { route, basis, ...rest } = e;
    const recheck = { file: CLOSE_OUT.recheck, commit, carriers: verdicts };
    const earlier = `Earlier: ${e.note ?? ''}`.trim();
    const regressed = ids.filter(id => verdicts[id] === 'regressed');
    if (regressed.length) {
      return { ...rest, status: 'open-unrouted', source: recheckOf(c, regressed[0]).evidence?.[0] ?? CLOSE_OUT.recheck, recheck,
        note: `Regressed at the targeted close-out (Slice 85.3) at ${commit}: ${regressed.map(id => `${id} regressed`).join(', ')}. ${earlier}` };
    }
    const open = ids.filter(id => verdicts[id] !== 'gone');
    if (ids.length && open.length === 0) {
      return { ...rest, status: 'closed', basis: 'close-out', source: outcomeLine(c, e.id), recheck,
        note: `Closed by the targeted close-out (Slice 85.3): every carrier is gone at ${commit} (${ids.join(', ')}). ${earlier}` };
    }
    const reading = open.map(id => `${id} ${verdicts[id]}`).join(', ');
    if (open.length && open.every(id => answers.get(id)?.route === CLOSE_OUT.route)) {
      return { ...rest, status: 'open-routed', route: CLOSE_OUT.route, basis: 'answer', source: answers.get(open[0]).source, recheck,
        note: `Routed to Slice ${CLOSE_OUT.route} by the owner's answer at the close-out sheet: ${reading} at ${commit}. ${earlier}` };
    }
    return { ...rest, status: 'open-unrouted', source: `${CLOSE_OUT.recheck} (${reading})`, recheck,
      note: `Still open at the targeted close-out (Slice 85.3): ${reading || 'no carrier'} at ${commit}; not routed. ${earlier}` };
  });
  const counts = {};
  for (const e of entries) counts[e.status] = (counts[e.status] ?? 0) + 1;
  return {
    rule: 'Generated by build-comb.mjs --close-out (Slice 85.3). comb-85/ledger.json with only its open-routed prior records re-decided from their carriers\' live re-check at the close-out commit: every carrier gone closes the record (basis close-out, source the 85.2 Outcome line that names it); a carrier that holds or is partly fixed leaves it open-unrouted, or open-routed to 85.4 on the owner\'s recorded answer (basis answer); a regressed carrier leaves it open-unrouted with the re-check evidence as source. Every other entry is copied unchanged.',
    from: 'docs/roadmap/70-ui-ux/comb-85/ledger.json',
    commit,
    changed: Object.keys(carriers),
    counts,
    entries,
  };
}

/** The close-out stop-rule tally: four computed verdicts and "mostly S3" carried from comb-85/tally.json. */
export function computeCloseOutTally(c) {
  const ledger = computeCloseOutLedger(c);
  const verdicts = c85Verdicts(c), routed = c.routed?.records ?? [];
  const routedIds = new Set(routed.map(r => r.id));
  const ledgerById = new Map((ledger?.entries ?? c.comb85.ledger?.entries ?? []).map(e => [e.id, e]));
  const byDecision = [...ledgerById.values()].filter(e => e.status === 'open-by-decision' && e.severity === 'S2').map(e => e.id);
  const joins = matches => ledgerById.get(matches)?.status === 'open-by-decision';
  const notGone = id => recheckOf(c, id)?.verdict !== 'gone';
  const measured = Boolean(c.recheck);

  const c85S1 = Object.entries(verdicts).filter(([id, v]) => ADMITTED.includes(v.status) && v.severity === 'S1' && notGone(id)).map(([id]) => id);
  const openS1 = {
    c85: c85S1,
    co85: co85Records(c).filter(r => r.severity === 'S1').map(r => r.id),
    prior: [...ledgerById.values()].filter(e => LEDGER_OPEN.includes(e.status) && e.severity === 'S1').map(e => e.id),
  };

  const routedNotGone = routed.filter(r => r.severity === 'S2' && notGone(r.id)).map(r => ({ id: r.id, verdict: recheckOf(c, r.id)?.verdict ?? 'missing' }));
  const joinedC85 = Object.entries(verdicts).filter(([id, v]) => ADMITTED.includes(v.status) && v.severity === 'S2' && !routedIds.has(id) && v.classification === 'still-open' && joins(v.matches)).map(([id]) => id);
  const unroutedC85 = Object.entries(verdicts).filter(([id, v]) => ADMITTED.includes(v.status) && v.severity === 'S2' && !routedIds.has(id) && !joinedC85.includes(id)).map(([id]) => id);
  const co85S2 = co85Records(c).filter(r => r.severity === 'S2');
  const joinedCo85 = co85S2.filter(r => joins(r.matches)).map(r => r.id);
  const co85 = co85S2.filter(r => !joins(r.matches)).map(r => r.id);
  const priorOpen = [...ledgerById.values()].filter(e => ['advanced', 'open-routed', 'open-unrouted'].includes(e.status) && e.severity === 'S2').map(e => e.id);
  const joined = [...joinedC85, ...joinedCo85];
  const total = byDecision.length + routedNotGone.length + unroutedC85.length + co85.length + priorOpen.length;
  const openS2 = { total, limit: CLOSE_OUT.s2Limit, byDecision, routedNotGone, unroutedC85, co85, priorOpen, joined, withoutJoinRule: total + joined.length, rule: CLOSE_OUT.joinRule };

  const tasks = c.coreTasks?.tasks ?? null;
  const coreTasks = tasks && (() => {
    const rows = tasks.map(t => ({ ...t, effectiveBaselineClicks: t.id === 'T10' ? CLOSE_OUT.t10.clicks : typeof t.baselineClicks === 'number' ? t.baselineClicks : null }));
    const over = rows.filter(t => t.effectiveBaselineClicks !== null && (t.clicks > t.effectiveBaselineClicks || (t.id === 'T10' && t.keystrokes > CLOSE_OUT.t10.characters)));
    const rewalkDeadEnds = (c.coreTasks.rewalks ?? []).filter(w => w.deadEnds > 0).map(({ task, inputMode, viewport, theme, deadEnds }) => ({ task, inputMode, viewport, theme, deadEnds }));
    return {
      commit: c.coreTasks.commit,
      tasks: rows,
      overBaseline: over.map(t => t.id),
      withDeadEnds: rows.filter(t => t.deadEnds > 0).map(t => t.id),
      notCompleted: rows.filter(t => t.status !== 'completed').map(t => t.id),
      rewalks: c.coreTasks.rewalks ?? [],
      rewalkDeadEnds,
      overSlice811: rows.filter(t => typeof t.slice811Clicks === 'number' && t.clicks > t.slice811Clicks).map(t => t.id),
      rules: { T08: CLOSE_OUT.t08, T10: `${CLOSE_OUT.t10.clicks} clicks and ${CLOSE_OUT.t10.characters} characters (${CLOSE_OUT.t10.decision})`, 'T11/T12': 'no Gate 0 baseline: judged on completion and dead ends; overSlice811 is reported for the sheet, never a verdict', rewalks: 'a dead end in either T07 keyboard re-walk fails' },
    };
  })();

  const axeComplete = c.axe && AXE_SETS.every(set => c.axe[set]);
  const axe = c.axe && Object.fromEntries(AXE_SETS.map(set => [set, c.axe[set] && {
    cells: c.axe[set].cells,
    perTheme: Object.fromEntries(Object.entries(c.axe[set].perTheme ?? {}).map(([theme, { cells, serious, critical }]) => [theme, { cells, serious, critical }])),
    cellsWithSeriousOrCritical: c.axe[set].cellsWithSeriousOrCritical,
  }]));
  const carried = c.comb85.tally?.mostlyS3;
  const mostlyS3 = carried ? { carried: true, from: 'docs/roadmap/70-ui-ux/comb-85/tally.json', measure: carried.measure, s3: carried.s3, admitted: carried.admitted, holds: carried.holds } : null;
  const counts = {};
  for (const r of Object.values(c.recheck?.records ?? {})) counts[r.verdict] = (counts[r.verdict] ?? 0) + 1;
  const status = s => (ledger?.entries ?? []).filter(e => ledger.changed.includes(e.id) && e.status === s).map(e => e.id);

  return {
    generatedBy: 'docs/roadmap/70-ui-ux/tooling/build-comb.mjs --close-out',
    commit: c.coreTasks?.commit ?? c.recheck?.commit ?? null,
    openS1, openS2, coreTasks, axe, mostlyS3,
    recheck: measured ? { routed: routed.length, verdicts: counts } : null,
    ledgerState: ledger ? { closed: status('closed'), openRouted: status('open-routed'), openUnrouted: status('open-unrouted') } : null,
    stopRule: {
      openS1: verdict(measured ? openS1.c85.length + openS1.co85.length + openS1.prior.length === 0 : null),
      openS2: verdict(measured ? total < CLOSE_OUT.s2Limit : null),
      coreTasks: verdict(coreTasks ? coreTasks.overBaseline.length + coreTasks.withDeadEnds.length + coreTasks.notCompleted.length + coreTasks.rewalkDeadEnds.length === 0 : null),
      axe: verdict(axeComplete ? AXE_SETS.every(set => Object.values(c.axe[set].perTheme ?? {}).every(t => !t.serious && !t.critical)) : null),
      mostlyS3: verdict(mostlyS3 ? mostlyS3.holds : null),
    },
  };
}

/** Each close-out check returns null (inputs not written yet, skipped) or a list of errors. */
export const CLOSE_OUT_CHECKS = {
  'routed': c => (!c.routed ? null : collect(err => {
    const records = c.routed.records ?? [], verdicts = c85Verdicts(c), friction = frictionRecords(c), list = combListSeverity(c);
    const seen = new Map();
    for (const r of records) seen.set(r.id, (seen.get(r.id) ?? 0) + 1);
    for (const [id, n] of seen) if (n > 1) err(`${id}: listed ${n} times`);
    for (const r of records) {
      if (!CLOSE_OUT.slices.includes(r.slice)) err(`${r.id}: slice ${r.slice} (want ${CLOSE_OUT.slices.join(' or ')})`);
      const want = friction.has(r.id) ? friction.get(r.id) : list.has(r.id) ? list.get(r.id) : ADMITTED.includes(verdicts[r.id]?.status) ? verdicts[r.id].severity : null;
      if (want === null) err(`${r.id}: not an admitted C85 record, a comb-list record or a friction record in comb-85`);
      else if (r.severity !== want) err(`${r.id}: severity ${r.severity}, but comb-85 has ${want}`);
    }
    const kind = r => (friction.has(r.id) ? 'friction' : list.has(r.id) ? 'combList' : r.severity);
    const got = { S2: 0, S3: 0, combList: 0 };
    for (const r of records) if (kind(r) in got) got[kind(r)]++;
    for (const [k, label] of [['S2', 'S2 records'], ['S3', 'S3 records'], ['combList', 'comb-list records']]) if (got[k] !== c.totals[k]) err(`${label}: ${got[k]} (want ${c.totals[k]})`);
    const fr = records.filter(r => friction.has(r.id)).map(r => r.id).sort();
    if (canonical(fr) !== canonical([...c.totals.friction].sort())) err(`friction records: ${JSON.stringify(fr)} (want ${JSON.stringify(c.totals.friction)})`);
  })),
  'recheck': c => (!c.recheck || !c.routed ? null : collect(err => {
    const routed = new Set((c.routed.records ?? []).map(r => r.id)), records = c.recheck.records ?? {};
    if (!c.recheck.commit) err('recheck.json: no commit');
    for (const id of routed) if (!(id in records)) err(`${id}: routed but has no re-check verdict`);
    for (const [id, r] of Object.entries(records)) {
      if (!routed.has(id)) { err(`${id}: has a verdict but was not routed`); continue; }
      if (!RECHECK_VERDICTS.includes(r?.verdict)) err(`${id}: verdict ${r?.verdict} is not one of ${RECHECK_VERDICTS.join(', ')}`);
      if (typeof r?.method !== 'string' || !r.method.trim()) err(`${id}: no method`);
      if (!Array.isArray(r?.evidence) || r.evidence.length === 0 || r.evidence.some(e => typeof e !== 'string' || !e.trim())) err(`${id}: no evidence (a non-empty list of paths)`);
      if (r?.verdict === 'regressed' && [r.c85Reading, r.cxReading].some(x => typeof x !== 'string' || !x.trim())) err(`${id}: regressed needs a C85 reading and a CX reading (c85Reading, cxReading)`);
    }
  })),
  'carriers': c => (!c.recheck || !c.comb85.ledger ? null : collect(err => {
    for (const [prior, ids] of Object.entries(closeOutCarriers(c))) {
      if (ids.length === 0) err(`${prior}: open-routed in comb-85 but no C85 record carries it`);
      for (const id of ids) if (!recheckOf(c, id)) err(`${id} carries ${prior} but has no re-check verdict`);
    }
  })),
  'answers': c => (!c.answers ? null : collect(err => {
    const known = new Set([...(c.routed?.records ?? []).map(r => r.id), ...co85Records(c).map(r => r.id)]);
    for (const a of c.answers.answers ?? []) {
      if (!known.has(a.id)) { err(`${a.id}: not a routed or CO85 record`); continue; }
      if (a.route !== CLOSE_OUT.route) err(`${a.id}: route ${a.route} (an answer routes to ${CLOSE_OUT.route})`);
      if (recheckOf(c, a.id)?.verdict === 'gone') err(`${a.id}: answered, but its re-check verdict is gone`);
      const line = sourceLine(c, a.source);
      if (line.error) err(`${a.id}: ${line.error}`);
      else if (!/answer/i.test(line.text)) err(`${a.id}: ${a.source} is not an answer line`);
    }
  })),
  'findings': c => (!c.findings ? null : collect(err => {
    if (!Array.isArray(c.findings.findings)) return err('findings.json: no findings array');
    const seen = new Set();
    for (const r of c.findings.findings) {
      if (!/^CO85-\d{3}$/.test(String(r.id))) err(`${r.id}: id should match CO85-nnn`);
      if (seen.has(r.id)) err(`${r.id}: filed twice`); seen.add(r.id);
      for (const field of GATE1_FIELDS) if (!(field in r)) err(`${r.id}: missing ${field}`);
      for (const field of ['evidence', 'repro']) if (field in r && (!Array.isArray(r[field]) || r[field].length === 0)) err(`${r.id}: ${field} must be a non-empty list`);
      if (!['S1', 'S2', 'S3'].includes(r.severity)) err(`${r.id}: severity ${r.severity}`);
    }
  })),
  'core-tasks': c => (!c.coreTasks ? null : collect(err => {
    if (!c.coreTasks.commit) err('core-tasks.json: no commit');
    for (const t of TASKS) { const n = (c.coreTasks.tasks ?? []).filter(x => x.id === t).length; if (n !== 1) err(`${t}: ${n} rows (want 1)`); }
    for (const t of c.coreTasks.tasks ?? []) for (const field of ['clicks', 'keystrokes', 'deadEnds']) if (typeof t[field] !== 'number') err(`${t.id}: ${field} must be a number`);
    for (const { theme, viewport } of CLOSE_OUT.rewalks) {
      const n = (c.coreTasks.rewalks ?? []).filter(w => w.task === 'T07' && w.inputMode === 'keyboard' && w.theme === theme && w.viewport === viewport && typeof w.deadEnds === 'number').length;
      if (n !== 1) err(`${n ? `${n} T07 keyboard re-walks` : 'no T07 keyboard re-walk'} in ${theme} at ${viewport} (want 1, with deadEnds)`);
    }
  })),
  'axe': c => (!c.axe ? null : collect(err => {
    for (const set of AXE_SETS) if (!c.axe[set]) err(`axe.json: no ${set} set`);
    if (c.coreTasks?.commit && c.axe.commit !== c.coreTasks.commit) err(`axe.json commit ${c.axe.commit} is not core-tasks.json's ${c.coreTasks.commit}`);
  })),
  'ledger-generated': c => (!c.recheck && !c.ledger ? null : collect(err => {
    if (!c.ledger) return err('recheck.json exists but ledger.json does not; run build-comb.mjs --close-out');
    if (canonical(computeCloseOutLedger(c)) !== canonical(c.ledger)) err('ledger.json differs from what build-comb.mjs --close-out computes; regenerate it, never hand-edit');
  })),
  'ledger-state': c => (!c.ledger || !c.comb85.ledger ? null : collect(err => {
    const carriers = closeOutCarriers(c);
    const before = new Map(c.comb85.ledger.entries.map(e => [e.id, e]));
    const ids = (c.ledger.entries ?? []).map(e => e.id);
    if (canonical(ids) !== canonical([...before.keys()])) err('ledger.json does not hold comb-85/ledger.json\'s ids in its order');
    for (const e of c.ledger.entries ?? []) {
      if (!(e.id in carriers)) { if (canonical(e) !== canonical(before.get(e.id))) err(`${e.id}: differs from comb-85/ledger.json but is not one of the open-routed prior records`); continue; }
      if (e.status === 'open-routed' && e.route !== CLOSE_OUT.route) err(`${e.id}: open-routed to ${e.route}, a completed slice (only ${CLOSE_OUT.route}, on an answer)`);
      if (e.status === 'open-routed' && e.basis !== 'answer') err(`${e.id}: open-routed without basis answer`);
      if (e.status !== 'closed') continue;
      for (const id of carriers[e.id]) if (recheckOf(c, id)?.verdict !== 'gone') err(`${e.id}: closed, but carrier ${id} is ${recheckOf(c, id)?.verdict ?? 'missing'} in recheck.json`);
      if (e.source === null || e.source === undefined) { err(`${e.id}: no source (no line in the 85.2 Outcome names it)`); continue; }
      const line = sourceLine(c, e.source);
      if (line.error) { err(`${e.id}: ${line.error}`); continue; }
      if (line.path !== CLOSE_OUT.outcome) { err(`${e.id}: ${e.source} is not in ${CLOSE_OUT.outcome}`); continue; }
      const start = line.lines.findIndex(l => /^## Outcome/.test(l)) + 1;
      if (start === 0 || line.line <= start) err(`${e.id}: ${e.source} is not inside the 85.2 Outcome`);
      else if (!namesId(line.text, e.id)) err(`${e.id}: ${e.source} does not name ${e.id}`);
    }
  })),
  'tally': c => (!c.recheck && !c.tally ? null : collect(err => {
    if (!c.tally) return err('recheck.json exists but tally.json does not; run build-comb.mjs --close-out');
    const want = computeCloseOutTally(c);
    for (const key of new Set([...Object.keys(want), ...Object.keys(c.tally)])) if (canonical(want[key]) !== canonical(c.tally[key])) err(`tally.json ${key} differs from what build-comb.mjs --close-out computes; regenerate it, never hand-edit`);
  })),
};

/** Runs the named close-out checks (default all): `{ name: null | errors[] }`. */
export function runCloseOutChecks(c, names = Object.keys(CLOSE_OUT_CHECKS)) {
  return Object.fromEntries(names.map(name => [name, CLOSE_OUT_CHECKS[name](c)]));
}

/**
 * `--close-out --evidence`: every evidence path in recheck.json and findings.json must exist under `repo`. An
 * evidence item is a repo-relative path, optionally followed by a space and a comment.
 */
export function checkCloseOutEvidence(c, repo) {
  const out = { checked: 0, missing: [] };
  const items = [
    ...Object.entries(c.recheck?.records ?? {}).flatMap(([id, r]) => (r.evidence ?? []).map(e => [id, e])),
    ...co85Records(c).flatMap(r => (r.evidence ?? []).map(e => [r.id, e])),
  ];
  for (const [id, item] of items) {
    const path = String(item).trim().split(/\s/)[0];
    out.checked++;
    if (!existsSync(resolve(repo, path))) out.missing.push({ id, path });
  }
  return out;
}

// ── --close-out-fixes (Slice 85.4, step 1) ───────────────────────────────────────────────────────

/**
 * The close-out fixes' rules (docs/roadmap/active/85.4-close-out-fixes.md, "The ledger" and "The re-measure"): the 14
 * routed ids with their group, severity and, for a joined record, the open-by-decision record it joins; the completed
 * record whose Outcome sources each closure; and the target, 0 open S2 (the S2 threshold decision's 2026-12-12
 * amendment). close-out-85/ is read and never written.
 */
export const CLOSE_OUT_FIXES = {
  folder: 'close-out-85-4',
  from: 'docs/roadmap/70-ui-ux/close-out-85',
  outcome: 'docs/roadmap/completed/85.4-close-out-fixes.md',
  recheck: 'docs/roadmap/70-ui-ux/close-out-85-4/recheck.json',
  target: 0,
  s2Limit: 15,
  groups: ['A', 'B', 'C', 'D'],
  routed: [
    { id: 'C85-L3-001', group: 'A' },
    { id: 'CO85-001', group: 'B' },
    ...['L1-024', 'C82-L1-003', 'C82-L2-010', 'C82-L3-006', 'C82-L4-007', 'C82-L5-011', 'C82-L7-008'].map(id => ({ id, group: 'C' })),
    { id: 'L7-011', group: 'D' },
    { id: 'C82-L7-005', group: 'D' },
    { id: 'C85-L7-004', group: 'D' },
    { id: 'C85-L6-001', group: 'D' },
    { id: 'C82-L6-016', group: 'D' },
  ],
  carried: ['coreTasks', 'axe', 'mostlyS3'],
  rewalks: CLOSE_OUT.rewalks,
  frozen: ['comb-82', 'comb-85', 'close-out-85'],
};

/**
 * Reads close-out-85-4/ and the frozen records it builds on: close-out-85/'s ledger, tally and findings, and the
 * severities' sources (comb-85/ and comb-82/'s verdicts, Gate 1's reproduction.json). `repo` resolves Outcome lines.
 */
export function loadCloseOutFixes(dir, { repo, from = resolve(dir, '..', 'close-out-85'), comb85 = resolve(dir, '..', 'comb-85'), comb82 = resolve(dir, '..', 'comb-82'), gate1 = resolve(dir, '..', 'reproduction.json') }) {
  return {
    dir, repo,
    from: { ledger: readJson(join(from, 'ledger.json')), tally: readJson(join(from, 'tally.json')), findings: readJson(join(from, 'findings.json')) },
    sources: { c85: readJson(join(comb85, 'reproduction.json')), c82: readJson(join(comb82, 'reproduction.json')), gate1: readJson(gate1) },
    routed: readJson(join(dir, 'routed.json')),
    recheck: readJson(join(dir, 'recheck.json')),
    findings: readJson(join(dir, 'findings.json')),
    ledger: readJson(join(dir, 'ledger.json')),
    tally: readJson(join(dir, 'tally.json')),
  };
}

const fixesRecheck = (c, id) => c.recheck?.records?.[id];
const co854Records = c => c.findings?.findings ?? [];
/** The routed ids that are close-out-85 ledger entries (the 9 open-by-decision S2 and C82-L6-016), in routed order. */
export const fixesLedgerIds = c => { const known = new Set((c.from.ledger?.entries ?? []).map(e => e.id)); return (c.routed?.records ?? []).map(r => r.id).filter(id => known.has(id)); };
/** Where a routed id's severity is recorded: C85's verdicts, close-out-85's CO85 findings, C82's verdicts, or Gate 1's. */
function fixesSeverity(c, id) {
  if (/^CO85-/.test(id)) return ['close-out-85', (c.from.findings?.findings ?? []).find(r => r.id === id)?.severity ?? null];
  const [name, set] = /^C85-/.test(id) ? ['C85', c.sources.c85] : /^C82-/.test(id) ? ['C82', c.sources.c82] : ['Gate 1', c.sources.gate1];
  const v = set?.verdicts?.[id];
  return [name, v && ADMITTED.includes(v.status) ? v.severity : null];
}
/** The `<outcome>.md:<line>` of the first line inside the completed 85.4 Outcome naming `id`, or null. */
function fixesOutcomeLine(c, id) {
  const lines = readLines(c, CLOSE_OUT_FIXES.outcome);
  if (!lines) return null;
  const start = lines.findIndex(l => /^## Outcome/.test(l));
  if (start === -1) return null;
  const at = lines.findIndex((l, i) => i > start && namesId(l, id));
  return at === -1 ? null : `${CLOSE_OUT_FIXES.outcome}:${at + 1}`;
}
/** The guards that failed, by key: `axe:<cell>:<theme>:<width>`, `t05`, `t07:<theme>:<viewport>`. */
export function fixesGuardFailures(c) {
  const g = c.recheck?.guards;
  if (!g) return [];
  return [
    ...(g.axe ?? []).filter(a => (a.serious ?? 0) + (a.critical ?? 0) > 0).map(a => `axe:${a.cell}:${a.theme}:${a.width}`),
    ...(g.t05 && (g.t05.status !== 'completed' || g.t05.clicks > g.t05.baselineClicks) ? ['t05'] : []),
    ...(g.t07 ?? []).filter(w => w.deadEnds > 0).map(w => `t07:${w.theme}:${w.viewport}`),
  ];
}

/**
 * The second close-out ledger state: close-out-85/ledger.json with only routed.json's ledger ids re-decided by their
 * live verdict at `CY`. Gone closes the entry (basis fix-recheck, source the completed 85.4 Outcome line naming it, or
 * null in the dry run); any other verdict leaves it open-unrouted, never open-by-decision. Null until recheck.json exists.
 */
export function computeFixesLedger(c, { dryRun = false } = {}) {
  if (!c.recheck || !c.from.ledger) return null;
  const ids = new Set(fixesLedgerIds(c)), commit = c.recheck.commit;
  const entries = c.from.ledger.entries.map(e => {
    if (!ids.has(e.id)) return e;
    const verdict = fixesRecheck(c, e.id)?.verdict ?? 'missing';
    const { route, basis, ...rest } = e;
    const recheck = { file: CLOSE_OUT_FIXES.recheck, commit, verdict };
    const earlier = `Earlier: ${e.note ?? ''}`.trim();
    if (verdict === 'gone') return { ...rest, status: 'closed', basis: 'fix-recheck', source: dryRun ? null : fixesOutcomeLine(c, e.id), recheck, note: `Closed by the close-out fixes (Slice 85.4): gone at ${commit}. ${earlier}` };
    return { ...rest, status: 'open-unrouted', source: `${CLOSE_OUT_FIXES.recheck} (${e.id} ${verdict})`, recheck, note: `Still open after the close-out fixes (Slice 85.4): ${verdict} at ${commit}; the scaffolding decision no longer covers it. ${earlier}` };
  });
  const counts = {};
  for (const e of entries) counts[e.status] = (counts[e.status] ?? 0) + 1;
  return {
    rule: 'Generated by build-comb.mjs --close-out-fixes (Slice 85.4). close-out-85/ledger.json with only the routed ledger ids re-decided by their live re-check at CY: gone closes the entry (basis fix-recheck, source the completed 85.4 Outcome line that names it); partly, holds or regressed leaves it open-unrouted, never open-by-decision. Every other entry is copied unchanged.',
    from: `${CLOSE_OUT_FIXES.from}/ledger.json`,
    commit,
    changed: [...ids],
    counts,
    entries,
  };
}

/**
 * The close-out fixes' tally: open S2 re-measured at `CY` against the target of 0; openS1, coreTasks, axe and mostlyS3
 * carried from close-out-85/tally.json (CX); the guards reported beside them, outside the stop rule.
 */
export function computeFixesTally(c, options = {}) {
  const ledger = computeFixesLedger(c, options);
  const fromFile = `${CLOSE_OUT_FIXES.from}/tally.json`, fromTally = c.from.tally ?? {}, cx = fromTally.commit ?? null;
  const byId = new Map((ledger?.entries ?? c.from.ledger?.entries ?? []).map(e => [e.id, e]));
  const routed = c.routed?.records ?? [], ledgerIds = new Set(fixesLedgerIds(c)), routedIds = new Set(routed.map(r => r.id));
  const verdictOf = id => fixesRecheck(c, id)?.verdict ?? 'missing';
  const notGone = id => verdictOf(id) !== 'gone';
  const byDecisionNotClosed = routed.filter(r => ledgerIds.has(r.id) && r.severity === 'S2' && byId.get(r.id)?.status !== 'closed').map(r => r.id);
  const routedNotGone = routed.filter(r => !ledgerIds.has(r.id) && !r.joins && r.severity === 'S2' && notGone(r.id)).map(r => ({ id: r.id, verdict: verdictOf(r.id) }));
  const joinedNotGone = routed.filter(r => r.joins && r.severity === 'S2' && notGone(r.id) && byId.get(r.joins)?.status !== 'open-by-decision').map(r => ({ id: r.id, joins: r.joins, verdict: verdictOf(r.id) }));
  const co854 = co854Records(c).filter(r => r.severity === 'S2').map(r => r.id);
  const otherOpen = [
    ...[...byId.values()].filter(e => !routedIds.has(e.id) && LEDGER_OPEN.includes(e.status) && e.severity === 'S2').map(e => e.id),
    ...(fromTally.openS2?.unroutedC85 ?? []),
    ...(c.from.findings?.findings ?? []).filter(r => r.severity === 'S2' && !routedIds.has(r.id)).map(r => r.id),
  ];
  const total = byDecisionNotClosed.length + routedNotGone.length + joinedNotGone.length + co854.length + otherOpen.length;
  const measured = Boolean(c.recheck);
  const carry = key => ({ carried: true, from: fromFile, commit: cx, value: fromTally[key] ?? null });
  const s1 = co854Records(c).filter(r => r.severity === 'S1').map(r => r.id);
  const g = c.recheck?.guards;
  const counts = {};
  for (const r of Object.values(c.recheck?.records ?? {})) counts[r.verdict] = (counts[r.verdict] ?? 0) + 1;
  const status = s => (ledger?.entries ?? []).filter(e => ledger.changed.includes(e.id) && e.status === s).map(e => e.id);
  return {
    generatedBy: 'docs/roadmap/70-ui-ux/tooling/build-comb.mjs --close-out-fixes',
    commit: c.recheck?.commit ?? null,
    openS2: { total, target: CLOSE_OUT_FIXES.target, limit: CLOSE_OUT_FIXES.s2Limit, closesUmbrella: measured && total === CLOSE_OUT_FIXES.target, byDecisionNotClosed, routedNotGone, joinedNotGone, co854, otherOpen,
      rule: 'each of the 9 not closed; C85-L3-001 or CO85-001 not gone; a joined record not gone once its anchor is no longer open by decision; each CO854 S2; any other S2 the ledger holds open' },
    openS1: { carried: { from: fromFile, commit: cx, value: fromTally.openS1 ?? null }, co854: s1 },
    ...Object.fromEntries(CLOSE_OUT_FIXES.carried.map(key => [key, carry(key)])),
    guards: g ? {
      axe: { cells: (g.axe ?? []).length, serious: (g.axe ?? []).reduce((n, a) => n + (a.serious ?? 0), 0), critical: (g.axe ?? []).reduce((n, a) => n + (a.critical ?? 0), 0) },
      t05: { status: g.t05?.status ?? null, clicks: g.t05?.clicks ?? null, baselineClicks: g.t05?.baselineClicks ?? null },
      t07: (g.t07 ?? []).map(({ theme, viewport, deadEnds }) => ({ theme, viewport, deadEnds })),
      failed: fixesGuardFailures(c),
    } : null,
    recheck: measured ? { routed: routed.length, verdicts: counts } : null,
    ledgerState: ledger ? { closed: status('closed'), openUnrouted: status('open-unrouted') } : null,
    stopRule: {
      openS1: s1.length ? 'fails' : fromTally.stopRule?.openS1 ?? 'not-measured',
      openS2: verdict(measured ? total < CLOSE_OUT_FIXES.s2Limit : null),
      ...Object.fromEntries(CLOSE_OUT_FIXES.carried.map(key => [key, fromTally.stopRule?.[key] ?? 'not-measured'])),
    },
  };
}

const evidenceList = v => Array.isArray(v) && v.length > 0 && v.every(e => typeof e === 'string' && e.trim());

/** Each close-out fixes check returns null (inputs not written yet, skipped) or a list of errors. */
export const FIXES_CHECKS = {
  'routed': c => (!c.routed ? null : collect(err => {
    const records = c.routed.records ?? [], want = new Map(CLOSE_OUT_FIXES.routed.map(r => [r.id, r]));
    const seen = new Map();
    for (const r of records) seen.set(r.id, (seen.get(r.id) ?? 0) + 1);
    for (const [id, n] of seen) if (n > 1) err(`${id}: listed ${n} times`);
    for (const id of want.keys()) if (!seen.has(id)) err(`${id}: routed by the plan but missing from routed.json`);
    const byDecision = new Set((c.from.ledger?.entries ?? []).filter(e => e.status === 'open-by-decision').map(e => e.id));
    for (const r of records) {
      if (!want.has(r.id)) { err(`${r.id}: not one of the 14 routed ids`); continue; }
      if (r.group !== want.get(r.id).group) err(`${r.id}: group ${r.group} (want ${want.get(r.id).group})`);
      const [source, severity] = fixesSeverity(c, r.id);
      if (severity === null) err(`${r.id}: no admitted severity in ${source}`);
      else if (r.severity !== severity) err(`${r.id}: severity ${r.severity}, but ${source} has ${severity}`);
      if (!/^C85-/.test(r.id)) { if (r.joins) err(`${r.id}: only a C85 record joins`); continue; }
      const v = c.sources.c85?.verdicts?.[r.id], matches = v?.classification === 'still-open' && byDecision.has(v.matches) ? v.matches : null;
      if ((r.joins ?? null) !== matches) err(`${r.id}: joins ${r.joins ?? 'nothing'}, but comb-85 matches it to ${matches ?? 'no open-by-decision record'}`);
      else if (matches && !seen.has(matches)) err(`${r.id}: joins ${matches}, which is not routed`);
    }
  })),
  'recheck': c => (!c.recheck || !c.routed ? null : collect(err => {
    const routed = new Set((c.routed.records ?? []).map(r => r.id)), records = c.recheck.records ?? {};
    if (!c.recheck.commit) err('recheck.json: no commit');
    for (const id of routed) if (!(id in records)) err(`${id}: routed but has no re-check verdict`);
    for (const [id, r] of Object.entries(records)) {
      if (!routed.has(id)) { err(`${id}: has a verdict but was not routed`); continue; }
      if (!RECHECK_VERDICTS.includes(r?.verdict)) err(`${id}: verdict ${r?.verdict} is not one of ${RECHECK_VERDICTS.join(', ')}`);
      if (typeof r?.method !== 'string' || !r.method.trim()) err(`${id}: no method`);
      if (!evidenceList(r?.evidence)) err(`${id}: no evidence (a non-empty list of paths)`);
    }
  })),
  'guards': c => (!c.recheck ? null : collect(err => {
    const g = c.recheck.guards;
    if (!g) return err('recheck.json: no guards (axe over the touched cells, T05 and both T07 re-walks)');
    if (!Array.isArray(g.axe) || g.axe.length === 0) err('guards.axe: no cells');
    for (const a of g.axe ?? []) {
      for (const field of ['cell', 'theme']) if (typeof a[field] !== 'string') err(`guards.axe: a cell without ${field}`);
      for (const field of ['width', 'serious', 'critical']) if (typeof a[field] !== 'number') err(`guards.axe ${a.cell}: ${field} must be a number`);
      if (!evidenceList(a.evidence)) err(`guards.axe ${a.cell}: no evidence`);
    }
    if (!g.t05) err('guards.t05: missing');
    else {
      if (typeof g.t05.status !== 'string') err('guards.t05: no status');
      for (const field of ['clicks', 'baselineClicks']) if (typeof g.t05[field] !== 'number') err(`guards.t05: ${field} must be a number`);
      if (!evidenceList(g.t05.evidence)) err('guards.t05: no evidence');
    }
    for (const { theme, viewport } of CLOSE_OUT_FIXES.rewalks) {
      const rows = (g.t07 ?? []).filter(w => w.theme === theme && w.viewport === viewport);
      if (rows.length !== 1 || typeof rows[0].deadEnds !== 'number') err(`guards.t07: ${rows.length ? `${rows.length} rows` : 'no T07 keyboard re-walk'} in ${theme} at ${viewport} (want 1, with deadEnds)`);
      else if (!evidenceList(rows[0].evidence)) err(`guards.t07 ${theme} ${viewport}: no evidence`);
    }
    const filed = new Set(co854Records(c).map(r => r.guard).filter(Boolean));
    for (const key of fixesGuardFailures(c)) if (!filed.has(key)) err(`failed guard ${key} has no CO854 record (filed in findings.json with guard: "${key}")`);
  })),
  'findings': c => (!c.findings ? null : collect(err => {
    if (!Array.isArray(c.findings.findings)) return err('findings.json: no findings array');
    const seen = new Set(), failed = new Set(fixesGuardFailures(c));
    for (const r of c.findings.findings) {
      if (!/^CO854-\d{3}$/.test(String(r.id))) err(`${r.id}: id should match CO854-nnn`);
      if (seen.has(r.id)) err(`${r.id}: filed twice`); seen.add(r.id);
      for (const field of GATE1_FIELDS) if (!(field in r)) err(`${r.id}: missing ${field}`);
      for (const field of ['evidence', 'repro']) if (field in r && (!Array.isArray(r[field]) || r[field].length === 0)) err(`${r.id}: ${field} must be a non-empty list`);
      if (!['S1', 'S2', 'S3'].includes(r.severity)) err(`${r.id}: severity ${r.severity}`);
      if (r.guard && !failed.has(r.guard)) err(`${r.id}: guard ${r.guard} did not fail in recheck.json`);
    }
  })),
  'ledger-generated': c => (!c.ledger ? null : collect(err => {
    if (canonical(computeFixesLedger(c)) !== canonical(c.ledger)) err('ledger.json differs from what build-comb.mjs --close-out-fixes computes; regenerate it, never hand-edit');
  })),
  'ledger-state': c => (!c.ledger || !c.from.ledger ? null : collect(err => {
    const ids = new Set(fixesLedgerIds(c));
    const before = new Map(c.from.ledger.entries.map(e => [e.id, e]));
    if (canonical((c.ledger.entries ?? []).map(e => e.id)) !== canonical([...before.keys()])) err('ledger.json does not hold close-out-85/ledger.json\'s ids in its order');
    for (const e of c.ledger.entries ?? []) {
      if (!ids.has(e.id)) { if (canonical(e) !== canonical(before.get(e.id))) err(`${e.id}: differs from close-out-85/ledger.json but is not a routed ledger id`); continue; }
      if (e.status === 'open-by-decision') { err(`${e.id}: open-by-decision, but the decision no longer covers a routed record (closed or open-unrouted)`); continue; }
      if (e.status !== 'closed') { if (e.status !== 'open-unrouted') err(`${e.id}: status ${e.status} (closed or open-unrouted)`); continue; }
      if (fixesRecheck(c, e.id)?.verdict !== 'gone') err(`${e.id}: closed, but its re-check verdict is ${fixesRecheck(c, e.id)?.verdict ?? 'missing'}`);
      if (e.basis !== 'fix-recheck') err(`${e.id}: closed without basis fix-recheck`);
      if (e.source === null || e.source === undefined) { err(`${e.id}: no source (no line in the completed 85.4 Outcome names it)`); continue; }
      const line = sourceLine(c, e.source);
      if (line.error) { err(`${e.id}: ${line.error}`); continue; }
      if (line.path !== CLOSE_OUT_FIXES.outcome) { err(`${e.id}: ${e.source} is not in ${CLOSE_OUT_FIXES.outcome}`); continue; }
      const start = line.lines.findIndex(l => /^## Outcome/.test(l)) + 1;
      if (start === 0 || line.line <= start) err(`${e.id}: ${e.source} is not inside the 85.4 Outcome`);
      else if (!namesId(line.text, e.id)) err(`${e.id}: ${e.source} does not name ${e.id}`);
    }
  })),
  'tally': c => (!c.tally ? null : collect(err => {
    const want = computeFixesTally(c);
    for (const key of new Set([...Object.keys(want), ...Object.keys(c.tally)])) if (canonical(want[key]) !== canonical(c.tally[key])) err(`tally.json ${key} differs from what build-comb.mjs --close-out-fixes computes; regenerate it, never hand-edit`);
  })),
};

/** Runs the named close-out fixes checks (default all): `{ name: null | errors[] }`. */
export function runFixesChecks(c, names = Object.keys(FIXES_CHECKS)) {
  return Object.fromEntries(names.map(name => [name, FIXES_CHECKS[name](c)]));
}

/** `--close-out-fixes --evidence`: every evidence path in recheck.json's records and guards and in findings.json. */
export function checkFixesEvidence(c, repo) {
  const out = { checked: 0, missing: [] };
  const g = c.recheck?.guards ?? {};
  const items = [
    ...Object.entries(c.recheck?.records ?? {}).flatMap(([id, r]) => (r.evidence ?? []).map(e => [id, e])),
    ...(g.axe ?? []).flatMap(a => (a.evidence ?? []).map(e => [`guards.axe:${a.cell}:${a.theme}:${a.width}`, e])),
    ...(g.t05?.evidence ?? []).map(e => ['guards.t05', e]),
    ...(g.t07 ?? []).flatMap(w => (w.evidence ?? []).map(e => [`guards.t07:${w.theme}:${w.viewport}`, e])),
    ...co854Records(c).flatMap(r => (r.evidence ?? []).map(e => [r.id, e])),
  ];
  for (const [id, item] of items) {
    const path = String(item).trim().split(/\s/)[0];
    out.checked++;
    if (!existsSync(resolve(repo, path))) out.missing.push({ id, path });
  }
  return out;
}

const argValue = name => { const at = process.argv.indexOf(name); return at === -1 ? null : process.argv[at + 1] ?? null; };

function runAxeCli(here, repo) {
  const commit = argValue('--axe'), out = argValue('--out');
  if (!commit) { console.error('--axe needs a commit'); process.exit(2); }
  if (!out) { console.error('--axe needs --out <dir>; it never writes anywhere else'); process.exit(2); }
  const target = resolve(out);
  for (const frozen of ['comb-82', 'comb-85']) if (target === resolve(here, '..', frozen)) { console.error(`--out ${out}: ${frozen}/ is frozen; --axe never writes into it`); process.exit(2); }
  const axe = computeAxe(resolve(argValue('--ux-output') ?? join(repo, 'apps/e2e/ux-output')), commit);
  mkdirSync(target, { recursive: true });
  writeFileSync(join(target, 'axe.json'), `${JSON.stringify(axe, null, 2)}\n`);
  for (const set of AXE_SETS) console.log(`${set}: ${axe[set].cells} cells, ${Object.entries(axe[set].perTheme).map(([t, s]) => `${t} ${s.serious} serious ${s.critical} critical`).join(', ')}`);
  console.log(`wrote ${join(out, 'axe.json')}`);
}

function runCloseOutCli(here, repo) {
  const dir = resolve(argValue('--dir') ?? resolve(here, '..', CLOSE_OUT.folder));
  const load = () => loadCloseOut(dir, { repo });
  if (process.argv.includes('--evidence')) {
    const result = checkCloseOutEvidence(load(), repo);
    for (const { id, path } of result.missing) console.error(`missing: ${id} ${path}`);
    console.log(`evidence: ${result.checked} paths checked, ${result.missing.length} missing`);
    process.exit(result.missing.length ? 1 : 0);
  }
  const generated = ['ledger-generated', 'ledger-state', 'tally'];
  const loaded = load();
  const results = runCloseOutChecks(loaded, Object.keys(CLOSE_OUT_CHECKS).filter(name => !generated.includes(name)));
  const report = res => {
    for (const [name, errors] of Object.entries(res)) for (const e of errors ?? []) console.error(`${name}: ${e}`);
    for (const [name, errors] of Object.entries(res)) if (errors === null) console.log(`${name}: skipped (inputs not written yet)`);
    return Object.values(res).some(errors => errors?.length);
  };
  if (report(results)) process.exit(1);
  if (!process.argv.includes('--check') && loaded.recheck) {
    writeFileSync(join(dir, 'ledger.json'), `${JSON.stringify(computeCloseOutLedger(loaded), null, 2)}\n`);
    writeFileSync(join(dir, 'tally.json'), `${JSON.stringify(computeCloseOutTally(loaded), null, 2)}\n`);
    console.log(`wrote ${CLOSE_OUT.folder}/ledger.json and tally.json`);
  }
  if (report(runCloseOutChecks(load(), generated))) process.exit(1);
  console.log('close-out files valid');
}

function runFixesCli(here, repoRoot) {
  // `--repo` resolves Outcome lines and evidence against another root (fixtures); the default is this repository.
  const repo = resolve(argValue('--repo') ?? repoRoot);
  const dir = resolve(argValue('--dir') ?? resolve(here, '..', CLOSE_OUT_FIXES.folder));
  for (const frozen of CLOSE_OUT_FIXES.frozen) if (dir === resolve(here, '..', frozen)) { console.error(`--dir ${dir}: ${frozen}/ is frozen; --close-out-fixes never writes into it`); process.exit(2); }
  const load = () => loadCloseOutFixes(dir, { repo });
  if (process.argv.includes('--evidence')) {
    const result = checkFixesEvidence(load(), repo);
    for (const { id, path } of result.missing) console.error(`missing: ${id} ${path}`);
    console.log(`evidence: ${result.checked} paths checked, ${result.missing.length} missing`);
    process.exit(result.missing.length ? 1 : 0);
  }
  const generated = ['ledger-generated', 'ledger-state', 'tally'];
  const report = res => {
    for (const [name, errors] of Object.entries(res)) for (const e of errors ?? []) console.error(`${name}: ${e}`);
    for (const [name, errors] of Object.entries(res)) if (errors === null) console.log(`${name}: skipped (inputs not written yet)`);
    return Object.values(res).some(errors => errors?.length);
  };
  const loaded = load();
  if (report(runFixesChecks(loaded, Object.keys(FIXES_CHECKS).filter(name => !generated.includes(name))))) process.exit(1);
  // Step 7b: --check writes nothing; it reports the tally over a dry-run ledger built in memory (sources unresolved).
  if (process.argv.includes('--check') && loaded.recheck) {
    const dry = computeFixesTally(loaded, { dryRun: true });
    console.log(`dry run: openS2.total ${dry.openS2.total} (target ${dry.openS2.target}), closesUmbrella ${dry.openS2.closesUmbrella}, guards failed ${dry.guards?.failed.length ?? 'n/a'}`);
  }
  if (!process.argv.includes('--check') && loaded.recheck) {
    writeFileSync(join(dir, 'ledger.json'), `${JSON.stringify(computeFixesLedger(loaded), null, 2)}\n`);
    writeFileSync(join(dir, 'tally.json'), `${JSON.stringify(computeFixesTally(loaded), null, 2)}\n`);
    console.log(`wrote ${CLOSE_OUT_FIXES.folder}/ledger.json and tally.json`);
  }
  if (report(runFixesChecks(load(), generated))) process.exit(1);
  console.log('close-out fixes files valid');
}

if (process.argv[1] && fileURLToPath(import.meta.url) === resolve(process.argv[1])) {
  const toolDir = import.meta.dirname, repoRoot = resolve(toolDir, '..', '..', '..', '..');
  if (process.argv.includes('--axe')) { runAxeCli(toolDir, repoRoot); process.exit(0); }
  if (process.argv.includes('--close-out-fixes')) { runFixesCli(toolDir, repoRoot); process.exit(0); }
  if (process.argv.includes('--close-out')) { runCloseOutCli(toolDir, repoRoot); process.exit(0); }
  const at = process.argv.indexOf('--comb');
  const which = at === -1 ? '82' : process.argv[at + 1];
  const comb = COMBS[which];
  if (!comb) { console.error(`unknown comb ${which ?? '(none)'}: --comb takes ${Object.keys(COMBS).join(' or ')}`); process.exit(2); }
  const here = import.meta.dirname, dir = resolve(here, '..', comb.folder), repo = resolve(here, '..', '..', '..', '..');
  const load = () => loadComb(dir, { comb: comb.id, gate1: resolve(here, '..', 'reproduction.json'), repo });
  if (process.argv.includes('--evidence')) {
    const loaded = load();
    const capture = comb.captureCommit ?? loaded.coreTasks?.commit ?? null;
    const result = checkEvidence(loaded, repo, { c82: capture });
    for (const { id, path, resolved } of result.bare) console.log(`bare: ${id} ${path} -> ${resolved}`);
    for (const { id, path } of result.missing) console.error(`missing: ${id} ${path}`);
    console.log(`evidence: ${result.checked} paths checked, ${result.bare.length} bare names resolved, ${result.missing.length} missing`);
    process.exit(result.missing.length ? 1 : 0);
  }
  const loaded = load();
  // The tally checks run after regeneration, so a stale tally never blocks its own rewrite.
  const results = runChecks(loaded, Object.keys(CHECKS).filter(name => !name.startsWith('tally')));
  const failed = Object.entries(results).filter(([, errors]) => errors?.length);
  for (const [name, errors] of failed) for (const e of errors) console.error(`${name}: ${e}`);
  for (const [name, errors] of Object.entries(results)) if (errors === null) console.log(`${name}: skipped (inputs not written yet)`);
  if (failed.length) process.exit(1);
  if (!process.argv.includes('--check') && loaded.themes) {
    writeFileSync(join(dir, 'tally.json'), `${JSON.stringify(computeTally(loaded), null, 2)}\n`);
    console.log(`wrote ${comb.folder}/tally.json`);
  }
  const tally = runChecks(load(), ['tally', 'tally-criteria']);
  for (const [name, errors] of Object.entries(tally)) for (const e of errors ?? []) console.error(`${name}: ${e}`);
  if (Object.values(tally).some(errors => errors?.length)) process.exit(1);
  console.log('comb files valid');
}
