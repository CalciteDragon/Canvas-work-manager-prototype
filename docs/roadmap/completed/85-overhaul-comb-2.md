<!-- completed-record id="85" closed="2026-12-07" summary="Completed the second protocol §8 comb at C85 (216 admitted, mostly S3; the stop rule fails on open S2, a T07 dead end and Design Lab axe) and recorded Gate 3: routes to Slice 85.1, then a targeted close-out" -->
# Slice 85 — Protocol §8 comb, second pass

**State (2026-12-07):** **Gate 3 passed (the owner, Tyler, 2026-12-07 05:21Z, "go with recommended", owner
decision) and step 7 recorded; the slice is complete.** Every Gate 3 answer, Open questions 8 and 9 included, is
recorded below and in [`gate3.md`](../70-ui-ux/comb-85/gate3.md#gate-3-answers). The **plan was accepted by the owner
(Tyler, 2026-12-05 21:29Z, "all recommended", owner decision)** after two self-review rounds and three cold subagent review rounds (round 3, eleven findings; round 4,
eight; round 5, four; all fixed; see Revisions). Open questions 1–7 resolved as recommended: Q1 (a), Q2 (a), Q3 (a),
Q4 (b), Q5 (b), Q6 (a), Q7 (a). Q8 and Q9 stayed open until Gate 3, which answered them on 2026-12-07: Q8 (b) and
Q9 (b). The owner was also told that the re-capture runs in this cloud container, not on the Mac mini
(§ Capture scope, *One machine*), and did not object, so that departure is accepted. Q5 (b) amends the stop-threshold
decision and adds a dated note under protocol §8 in the same commit (Acceptance 0). **`<plan-accept>` = the acceptance
commit, subject "docs(slice 85): plan taken up by the owner; answers recorded (§8, §77, §78)"; its hash:
`31a8229`** (`31a8229f64cdb2c7cc7bac6b46f4644dbe4313b6`, recorded by the follow-up docs commit, since a commit
cannot name its own hash).

**Step 0a done (2026-12-05): rig, tooling and tests** (the `test(slice 85): step 0a …` commit that records this
paragraph). Tests first, each seen failing for its own reason before the code: 49 new `comb.test.mjs` cases and one
`harness.test.mjs` case. `build-comb.mjs` takes `--comb 82|85` (no flag means 82; `--comb 84` exits 2 with "unknown
comb 84"), with a per-comb description in `COMBS` (folder, prefix, comb-list size, prior sets, capture commit; C85's
is read from `core-tasks.json`'s `commit`). C85's prior sets are Gate 1, C82's admitted verdicts and C82's comb-list
records; ledger entries may carry `reverified` (`holds` | `regressed` → `open-unrouted` | `gone` never on a closed
entry); themes hold `openPriorIds`; the tally adds `openS2` (Q5 (b), its `rule` naming the stop-threshold
amendment, with `withoutQ5Rule` and `goneOnRecheck` beside it), `mostlyS3` (Q6 (a), (b) reported), the T08/T10/T11–T12
task rules, three axe sets and `stopRule`. **Acceptance 1 passed:** `harness.test.mjs` 11/11 (the new case proves
`walkd.mjs` and `report.ts` launch the binary `UX_CHROMIUM` names; unset, both launch as before); `comb.test.mjs`
130 tests, 129 pass and 1 skipped (`comb-85/` checks, no files yet), every one of the 81 earlier tests still passing,
every `comb-82:` check included; `build-comb.mjs` with no flag left `git diff -- docs/roadmap/70-ui-ux/comb-82`
empty; the detached lifecycle (Q3 (a)) with `UX_CHROMIUM=/opt/pw-browsers/chromium` exported: `static.mjs` on 4201,
probes `c85-probe` (4322/5322) and `c85-probe2` (4323/5323); `seed nested-projects`, `goto
/projects/project-kitchen`, `shot kitchen` and `axe kitchen` succeeded on both (0 violations); after probe 1's `quit`
and group kill probe 2 still answered; afterwards `lsof` and the `node` probe showed nothing on 4201, 4322, 4323, 5322
or 5323. `comb-85/briefs/t12-setup.js` (its usage comment names its own path; Acceptance 4's grep finds nothing in it
or in `walk/*.mjs` and `env.sh`) was written now rather than at 0c, at the session's instruction, and proven once on
`c85-probe2` (busy-week, `/projects/project-launch`: `ready: true`, one Task List frame showing "Couldn't load this
task list." with Try again). `testing/how.md` replaces `ss` with `lsof` (and the `node` probe), and documents
`UX_CHROMIUM`, the `.local-` wrapper and `--comb`. `CURRENT_SLICE = 85` (`dev-panel-store.spec.ts` 11/11). **Trap
met:** in a one-shot shell, `cd … && export … && setsid … &` backgrounds the whole `&&` chain, so the variables and
the `cd` never reach the next line; start daemons from a script file.

**Step 0b done (2026-12-05): recapture at `C85` = `7488a64`** (`7488a644c91976dc9d4a0780c28496c2f14cbe09`, "test(slice
85): step 0b rig: slice85.config.ts on 4262/4362 and the agents surfaces; this commit is C85"). Dry run first, on the
uncommitted rig at `01caea1` (its output folder is not evidence), all green: `UX_SMOKE=1` capture 3/3; `UX_COMB=tasks`
T01–T12 completed; the eight comb-82 surfaces captured **unchanged** (no control Slice 84 renamed broke one, so
`comb-verification.ts` keeps every comb-82 selector); the new `agents` group (`agent-setup`, `agent-revoke-confirm`,
borrowed from `agent-connections-verification.ts`) captured. At `C85`: `pnpm --filter web build` succeeded, **initial
bundle 966.68 kB** (unchanged from 81.1's close); 54 GB free before and after. Every command ran through
`ux/.local-slice85.config.ts` under `timeout -k 20 590`, and before each one `git rev-parse HEAD` was `C85` and `git
status --porcelain` listed nothing at all (logged per command): ranges `^[a-d]` 93 s, `^[e-k]` 190 s, `^[l-o]` 94 s,
`^[p-z]` 126 s, the `UX_WIDTH=320` run 104 s, `UX_COMB=tasks` 22 s, `UX_COMB=surfaces` 57 s; none needed splitting,
nothing was committed or pushed between `C85` and the last of them. **Counts.** `ux-output/<C85>/index.json`: commit
`C85`, `capturedWorkingTree: true`, **194/194 `captured`**, `gaps` = the three in `matrix.ts`, a `wordBreaks` list in
all 194 `layout.json` (0 hits). `ux-output/<C85>-w320/`: **42/42 light cells `captured`**, `wordBreaks` in all 42 (0
hits). `tasks/tasks.json`: T01–T12 all `completed`. `comb/surfaces.json`: commit `C85`, **10 surfaces × light 1440 and
dark 375 = 20 entries, 24 frames, 0 errors**, each frame with a PNG, ARIA and axe. `report.ts` with `UX_CHROMIUM`
exited 0 over `<C85>` (194 captures, 38 inventory rows, 12 task results: `index.html`, `contact-sheet.html`,
`contact-sheet.png`, `axe-summary.json`, `coverage.json`) and over `<C85>-w320` (`index.html`). **Raw axe** (serious or
critical; the tally is step 5's): matrix light 1 of 97 cells, dark 1 of 97, both `prototype-design-*-375` (the Design
Lab, `color-contrast`, 26 nodes of `.tool__word` at 3.64:1 and 3.56:1); the 320 run 1 of 42 (`prototype-design-light-320`,
the same); surfaces 0 of 24 frames; `color-contrast` incomplete on every cell and frame (outside the stop rule). The
same 26 nodes were already in 81.1's `0928181` capture, so this is not new at `C85`. **Core tasks**
(`comb-85/core-tasks.json`): every task equals Slice 81.1's step 0 count (T01 2/16, T02 3/19, T03 10/38, T04 1, T05 2,
T06 2/16, T07 3, T08 4, T09 1, T10 3/3, T11 1, T12 1); none over its baseline but T08's accepted 4 against 3; T10 at
its decided 3; no dead end; no regression. **Deviation, recorded not fixed:** Acceptance 2 says `tasks/tasks.json`
records `commit`, but `runCoreTasks` writes a bare array (as at C82); its commit is its folder name, which
`comb-verification.ts` takes from `git rev-parse HEAD`, and `core-tasks.json` records it. `build-comb.mjs --comb 85
--check` passes and `comb.test.mjs` is 130/130 with `core-tasks.json` present. All rig ports (4262, 4362, 4201,
4320–4327, 5320–5327) were free at the end. **Next: step 0c** (briefs), from HEAD at or after this commit, with the
product tree equal to `C85` (`git diff --quiet 7488a64 -- apps/web packages apps/prototype-host prototype`) and
`apps/web/dist/web/browser` the `C85` build (never rebuilt); `comb-85/briefs/t12-setup.js` already exists and is
proven (step 0a).

**Step 0c done (2026-12-05): briefs** (the `docs(slice 85): step 0c …` commit that records this paragraph). At the
start, HEAD `4bc8ea6`, `git diff --quiet 7488a64 -- apps/web packages apps/prototype-host prototype` exited 0, and
`apps/web/dist/web/browser/index.html` was the build written at 21:44:27Z, ten seconds after `C85` (not rebuilt).
`comb-85/briefs/` now holds `common.md`, `inventory.md`, `decisions.md`, `w1.md`–`w4.md`, `l1.md`–`l7.md` and the
step 0a `t12-setup.js`, re-issued from the earlier comb's briefs with § Auditor isolation's changes: `C85` and its
capture folders (`<C85>/` and `<C85>-w320/`, `tasks/` and both `index.html` forbidden); ids `C85-…`; daemon names
`c85-…` on the plan's ports (W1–W4 4322–4325/5322–5325, L3 and L5 4326/5326, L4 and L7 4327/5327); the `lsof`
check, with the `node` probe as fallback, in place of `ss`; `UX_CHROMIUM=/opt/pw-browsers/chromium` exported by
`common.md` § 4's start command, the only start command in the briefs; `--comb 85 --check`; the ten runtime
surfaces; and the traps (absolute paths or `shot`, never `unrouteAll`, `out` is a parameter, walk files written
after every task, and a resized desktop page is no touch daemon). **Forbidden reading** is worded by kind and by
what is allowed (every other `docs/roadmap/` folder and file, the rest of `comb-85/`, `docs/decisions/` entries,
`docs/architecture/`, `docs/guides/`, `.prototype/`, git history, `apps/e2e/` but `ux/walk/*.mjs` and `env.sh`
(not `repro/`), `ux-output/` but the two capture folders and the auditor's own `walk/c85-<name>/` and
`walk-env/c85-<name>*`, source comments, and the memory folders); `common.md` § 0 forbids the memory tools and tells
the auditor to set aside memory content already in its context, and § 8's attestation names both. `decisions.md` is
regenerated from the 153 entries in `docs/decisions/`, less the three process entries (no new one since `<plan-accept>`):
**150 titles**, its header giving only that count; `parseDecisions` reads all 150. `inventory.md` is the umbrella's
Surface inventory, byte for byte, under the same preamble with `C85`. **Two corrections beyond a rename**, both
checked against `<C85>/index.json`: `common.md` no longer says every cell id reads `<seed>-<view>-…` (`archive-…`,
`kitchen-more-…` carry no seed), and L5's contrast cells are named by their real ids (`kitchen-task-drawer`,
`kitchen-more`, `archive`, `settings-agents`, `prototype-design`, `phone-menu`); evidence must be full paths, since
`--evidence` resolves bare names in `walk/<file>/`, not `walk/c85-<file>/`. The lens briefs add the 320 run to every
lens's scope (L5's target sizes at 375 and 320), and drop the old "being settled separately" line: a lens holds a
browser only when its launch message says so. **Acceptance 4 passed:** the grep over `comb-85/briefs`,
`apps/e2e/ux/walk/*.mjs` and `apps/e2e/ux/walk/env.sh` finds nothing (exit 1); the one start command exports
`UX_CHROMIUM`; `common.md` forbids the memory tools and says to set memory content aside. **Proof of the briefs'
commands** (not a walk): with 4201 served from the `C85` dist, `common.md` § 4's start block verbatim as `c85-probe`
on 4322/5322 came up in 3 s; § 10's T12 start (`seed busy-week`, `goto /projects/project-launch`, `run -f
comb-85/briefs/t12-setup.js`) replied `ready: true` with one Task List frame reading "Couldn't load this task list."
with Try again; § 4's stop block printed "ports 4322 5322 released", and after 4201 stopped the port check and the
`node` probe found nothing on 4200, 4201, 4310, 4262, 4362, 4320–4329 or 5320–5329, and no rig process was left.
`.prototype/notes.json` 1730 lines before and after. `build-comb.mjs --comb 85 --check` valid; `comb.test.mjs`
130/130; `build-comb.mjs` with no flag leaves `comb-82/` unchanged. **The launch sheet for steps 1–3** is
[`comb-85/launch.md`](../70-ui-ux/comb-85/launch.md) (the orchestrator's; outside `briefs/`, so forbidden to every
auditor): the batch order (1: W1 ∥ W2; 2: W3 ∥ W4; 3A: L1 ∥ L2 ∥ L3 ∥ L4; 3B: L5 ∥ L6 ∥ L7; two browsers at
most), each auditor's daemon and ports, its prompt text, and the checks before and after each step. **Next: step 1**
(W1 and W2), from that sheet, in a fresh usage window.
**Step 1 done (2026-12-05): W1 and W2.** Two cold walkers, launched as new subagents from the launch sheet's prompt
text, against the `C85` build on 4201. **W1** (`c85-w1`, mouse 1440, T01–T06 light, T07–T12 dark): 17 findings,
S1 0 · S2 1 · S3 16; T01–T12 all completed, no dead ends. **W2** (`c85-w2`, 375×812 touch, light): 12 findings,
S1 0 · S2 2 · S3 10; T01–T12 all completed, no dead ends. Attestations: AGENTS.md §1 only (both note a tool showed
the whole file, unused beyond §1); folder listings showed comb-85 file names, none opened; no memory content
present, no memory tool called, no friction note; daemons stopped and ports released. Memory spot check: not
needed (no memory content present). After the step: ports 4200/4201/4310/4320–4327/5320–5327 free, no rig
process; `.prototype/notes.json` 1730 lines (unchanged); `git status` lists only `comb-85/findings/` and
`comb-85/walkthroughs/`; `--check` valid, `--evidence` 58 paths, 0 missing; `comb.test.mjs` 130/130; Acceptance 4's
grep still empty; the product tree still equals `C85`. **Next: step 2** (W3 and W4).
**Step 2 done (2026-12-05): W3 and W4.** **W3** (`c85-w3`, keyboard only, 1440 dark): 9 findings, S1 0 · S2 1 ·
S3 8; T01–T12 all completed; **T07 records one dead end** (Tab from a Preview disclosure in Add a shortcut wraps to
the dialog's first control and Shift+Tab reaches Cancel, which closed the dialog; C85-W3-006, S2), which the step 5
no-dead-ends tally must weigh. **W4** (`c85-w4`, Alex and Sam, light): 11 findings, all S3; 24 task runs (T01 as
written, T02–T12 `-equiv`), all completed, no dead ends; no cross-persona leakage. Attestations as at step 1 (a tool
showed the whole AGENTS.md, used §1 only; listings showed sibling file names, none opened; no memory content, no
memory tool, no friction note; daemons stopped, ports released). Memory spot check: not needed. After the step:
ports free, no rig process; notes 1730 (unchanged); `git status` lists only the step's comb-85 files; `--check`
valid, `--evidence` 100 paths, 0 missing; `comb.test.mjs` 130/130; Acceptance 4's grep empty; product tree equals
`C85`. Walks total: 49 findings (S1 0 · S2 4 · S3 45). **Next: step 3A** (L1–L4).
**Step 3A done (2026-12-06): L1–L4.** All four were cut off once by the 5-hour usage limit before writing
anything; after the reset (02:50Z) each was resumed in its own context (the session had restarted, so 4201 was
restarted and L3/L4 restarted their own daemons). **L1** (hierarchy, captures only): 28 findings, S2 7 · S3 21.
**L2** (consistency, captures only): 35, S2 2 · S3 33. **L3** (affordance, `c85-l3`): 23, S2 4 · S3 19. **L4**
(states, `c85-l4`): 13, S2 2 · S3 11. Attestations: a tool hook showed the whole AGENTS.md (used §1 only); no memory
content, no memory tool, no friction note; daemons stopped, ports released (L1, L2 none). L2's first scratch file
briefly landed in the session scratchpad before it moved it. **Recorded for step 4a, not filed:** L1–L4 each note
capture-timing gaps where a cell's `.aria.yml` has a dialog, form or editor that its first-screen PNG lacks
(`kitchen-section-create-light-1440`, `kitchen-archive-confirm-light-1440`, `kitchen-markdown-edit-light-1440`,
`new-project-*`, `overdue-chaos-task-drawer-*`); L2, L3 and L4 note the `comb/drawer-saving-saved` surface shows a
task due 18 Sep 2026 as Overdue, which the pinned clock does not, so the surfaces run may not pin the clock; L2
notes `kitchen-more-light-320` shows the More menu clipped though its layout puts it in view. After the step: ports
free, no rig process; notes 1730; only the step's findings files untracked; `--check` valid; `--evidence` 495
paths, 7 bare names resolved, **4 missing** (C85-L2-007, -019, -028, C85-L3-002: partial paths; 4b attaches them);
`comb.test.mjs` 130/130; Acceptance 4's grep empty; product tree equals `C85`. Running total: 148 findings (S1 0 ·
S2 19 · S3 129). **Next: step 3B** (L5–L7).
**Step 3B done (2026-12-06): L5–L7.** **L5** (accessibility, `c85-l5`, restarted once with `--touch`): 12
findings, S2 1 · S3 11; `contrastTable` 210 rows in both themes; the only failing pairs are section tool icons at
rest (2.48:1 light 1440) and the Design Lab's specimen words (the known axe violation). **L6** (copy, captures
only): 38, S2 4 · S3 34. **L7** (IA, `c85-l7`): 18, S2 4 · S3 14; it started its daemon without the brief's
`rm -rf` of its walk folder, so two earlier crops stayed (no effect on others). Attestations as at 3A (whole
AGENTS.md shown by a hook, §1 used; L5 listed `findings/` once after writing and opened nothing; no memory content,
no memory tool, no friction note; daemons stopped, ports released). L6 again notes the `new-project` and
`kitchen-archive-confirm` first-screen capture gap (for 4a). After the step: ports free, no rig process; notes
1730; only the step's findings files untracked; `--check` valid; `--evidence` 754 paths, 4 missing (the four from
3A); `comb.test.mjs` 130/130; Acceptance 4's grep empty; product tree equals `C85`. **The comb's raw total: 216
findings from eleven auditors, S1 0 · S2 28 · S3 188**, before deduplication and admission. Memory spot check: not
needed for any auditor (none had memory content). **Next: step 4a.**
**Step 4a done (2026-12-06): ledger and comb list** (checkpoint `cbc709d`, then the `docs(slice 85): step 4a …`
commit that records this paragraph). At the start of each browser session `git diff --quiet 7488a64 -- apps/web
packages apps/prototype-host prototype` exited 0, and 4201 served `apps/web/dist/web/browser` as built at `C85`
(never rebuilt); the work ran on 4201 and 4320/5320 only, from the scratchpad's start scripts, and after each
session `lsof` showed nothing on 4200, 4201, 4310, 4320–4327 or 5320–5327 and no rig process was left;
`.prototype/notes.json` 1730 lines before and after (no friction note: nothing new met). **`comb-85/ledger.json`:
462 entries** (296 Gate 1, 145 C82, C82-CL-02…22), **closed 327, open-unrouted 102, open-by-decision 31,
advanced 2** (no open-routed, partly-closed: every Gate 3 route is taken). Closures cite each slice's Outcome
(82.1, 82.2, 82.3, 83, 84, 81.1; 82.4 closed none), never a Findings closed table alone; Gate 1 L1-019, L3-022
and W1-020, which 82.3 found stale, cite its browser-proof line. The S2 records open are exactly the 12 open by
decision. Not re-verified, by record: the TH14 S3 records routed to slice 9, which Slice 84 did not take, become
open-unrouted (its "Do not", line 289); L1-027 (S3) stays open-unrouted (83 built R6.1, its Outcome names no
closure); C82's other S3 records stay open-unrouted (C82 Gate 3, `comb-82/gate3.md:178`), its TH12 S3 records
open-by-decision. **Q4 (b) live re-verification: 128 records** (116 S1/S2 whose status changed since C82, 115
closed by a route or by Slice 83's Gate 2 answer, plus L6-003, partly-closed at C82 and closed by Slice 83; and the 12 open by decision), in
scripted batches `apps/e2e/ux/walk/repro/c85-4a-*.js` run by `c85-4a-run.mjs` on host 4320 (a 1440 light
desktop daemon `c85-repro`, then a 375×812 touch daemon `c85-repro-touch`; evidence under
`apps/e2e/ux-output/walk/c85-repro/` and `c85-repro-touch/`): **holds 125, regressed 0, gone 3**. Gone, all open
by decision and kept so for Gate 3 to close: **L6-001 and L7-013** (the canvas's layout banner, removed by PR #12;
the scaffolding decision's 2026-12-04 amendment says its TH12 findings close with it but names none) and
**L6-023** (the agents page's seed advice, gone since Slice 83's product-words empty state). Two holds carry a
caveat: C82-CL-02's refusal no longer arises on its recorded path (Undo of the restore now succeeds), and C82-L1-004
and -L5-001's skip link is near-opaque (alpha 0.87 at 1440, 0.95 at 375) with nothing showing through. **Comb list
(`comb-85/comb-list.json`), re-verified at 375 and 320 on the touch daemon:** item 1 **open, `C85-CL-01` (S3)**:
the Reflections page still pads 12 px inside the project track (its first block at x 36 under a header card at
x 24, where Archive and Todos start at 24); item 2 **closed**: phone rows with a tool in Task Lists and Todos keep
the title at the row's width, Remove task inside the row on row 2 (44×44), no in-word break and no sideways scroll,
and taps open, complete and remove the right task. **The capture notes, looked into without recapturing:** (1)
*first-screen PNGs without their dialog*: `capture.ts` takes the full-page PNG first, then axe, the ARIA tree and
the scroll frames; in `kitchen-section-create-light-1440` the dialog is absent from the PNG but present in
`.scroll-0-1.png` and the `.aria.yml`, so the first PNG precedes the dialog's paint (a rig timing gap; the later
frames and the tree are the evidence for those cells); (2) *the surfaces clock*: only `drawer-saving` (and its
`-saved` frames) runs with `clock: false` in `comb-verification.ts`, on purpose (Slice 75's delayed save needs real
timers), so its page reads the real date and shows the 18 Sep 2026 task as Overdue; every other surface pins
`SEED_NOW`; (3) *`kitchen-more-light-320`*: not a capture artifact. Live on the touch daemon at 320 the More menu
opens at x 235 and is 288 px wide (right edge 523), the same after 500 ms (`c85-4a-more-320.js`); at 375 it fits.
The cell's `layout.json` puts the items at x 25, which disagrees with both the PNG and the live page. No auditor
filed it; step 4b should weigh it with L2's unfiled note. After the step: `build-comb.mjs --comb 85 --check` valid
(ledger and comb-list checks included); `--evidence` 756 paths, the same 4 missing (4b attaches them);
`comb.test.mjs` 130/130; the product tree equals `C85`. **Next: step 4b** (reproduce each of the 216 filed
findings, starting from these scripts' helpers).
**Step 4b done (2026-12-06): reproduction** (checkpoints `529ea1d` and `34c2663`, then the `docs(slice 85): step 4b …`
commit that records this paragraph). Before the browser work `git diff --quiet 7488a64 -- apps/web packages
apps/prototype-host prototype` exited 0 and 4201 served `apps/web/dist/web/browser` as built at `C85` (never
rebuilt); the reproduction host ran on 4320/5320 only, as `c85-repro4b` (1440×900 light; dark by `emulateMedia` for
one finding) and then `c85-repro4b-touch` (375×812 touch; 320×640 for one finding), from the scratchpad's start
scripts with `UX_CHROMIUM` exported. [`reproduction.json`](../70-ui-ux/comb-85/reproduction.json): a verdict for each
of the **216** filed ids and no other: **reproduced 215, reproduced-partly 1, not-reproduced 0, not-reached 0,
unverified 0**; severity is the auditor's, unchanged (S2 28, all reproduced; S3 188). The partly reproduced one:
**C85-W3-007** (after a keyboard creation the new frame scrolls flush to the top bar, frame top 48 = bar bottom 48,
as W3's own screenshot shows; its border and padding were not hidden under the bar). **Method:** live batches
[`repro/c85-4b-*.js`](../../../apps/e2e/ux/walk/repro/c85-4b-shell.js) (shell, dash-drawer, work, work2, t12,
touch) run by 4a's `c85-4a-run.mjs` with `c85-4a-lib.js` prepended, a fresh seed per block and the host clock
pinned; the one persona switch (Alex, C85-W4-001) is reset at the end; T12's failure from `briefs/t12-setup.js`.
Screenshots under the git-ignored `ux-output/walk/c85-repro4b/` and `c85-repro4b-touch/`. Capture-backed lens
findings were checked against `<C85>/` and `<C85>-w320/` (`.aria.yml`, `.layout.json` and `.axe.json` text, and
full-resolution crops of the PNGs). Notes where the reproduction differs from the wording but the defect holds:
C85-L3-020's toast was still shown at 28 s (the record says gone by about 27 s); C85-L3-002's counts read 96 and
108 matrix cells (112 and 136 with `comb/`), not 108 and 126. **The four partial evidence paths** (step 3A) are
attached in the verdicts' `evidenceAttached`, not in the findings files: C85-L2-007 →
`prototype-design-light-1440.layout.json`, C85-L2-019 → `not-a-route-light-1440.layout.json`, C85-L2-028 →
`busy-week-project-light-1440.scroll-0-2.png`, C85-L3-002 → `kitchen-more-light-1440.aria.yml` and
`kitchen-collapsed-dark-375.aria.yml`, all present; `--evidence` reads the findings only, so it still lists the same
4 as missing. **Decision citations** (`decisionCitation`): 20 auditor citations **confirmed**; 56 **attached**
under 20 titles, every value a `briefs/decisions.md` title (e.g. *Feedback is one toast with receipt-specific Undo*
for the "Undone: Removed…" toast and the silent project creation and status change; *The digest's overdue line leads
to the tasks* for the Digest's repeated cards; *Task checkboxes reopen, task titles select, and editing lives in the
drawer* for the plain title, the description and status no one can edit, and the cancelled row's checkbox); 140
none. **The 320 More menu** (`kitchen-more-light-320`, confirmed live at 4a, unfiled by any auditor) is
orchestrator-found, so, as C82's `note-2026-11-26-001` was, it is a friction note, **`note-2026-12-06-001`**, for
step 5 and Gate 3, not a comb record; `.prototype/notes.json` 1730 → 1738 lines. Same facts, several records (for
step 5's themes): of the 28 S2, five pairs are one defect each (C85-L2-001/-L6-004, -L3-011/-L6-006, -L1-014/-L7-001,
-L6-001/-L7-004, -W1-014/-W2-007), so 23 distinct S2 defects; W3's T07 dead end (C85-W3-006) reproduces. Afterwards
nothing listened on 4200, 4201, 4310, 4320–4329 or 5320–5329 and no rig process was left; the product tree equals
`C85`. `build-comb.mjs --comb 85 --check` valid; `comb.test.mjs` 130/130. **Next: step 5** (classify each admitted
verdict against `ledger.json`, cluster into `themes.json`, write `axe.json`, generate `tally.json`, write
`gate3.md`).
**Step 5 done (2026-12-06): synthesis and the Gate 3 artifact; awaiting Gate 3** (checkpoint `043f6e6`, then the
`docs(slice 85): step 5 …` commit that records this paragraph). The product tree equals `C85`.

*Classification.* Each of the 216 admitted verdicts in [`reproduction.json`](../70-ui-ux/comb-85/reproduction.json)
now has a `classification`, and a `matches` field where the class needs one, set against `ledger.json`: new 106,
still open 74, regression 11, introduced 25. By severity, S2 is 15/8/3/2 and S3 is 91/66/8/23. *Introduced*
means a surface or behaviour that did not exist at C82. Each regression carries a `classificationNote`; most of
them are the part of a closed record that its closing slice left standing.

*Q5 (b).* C85-L6-001 joins C82-L6-016 and C85-L7-004 joins C82-L7-005 (the Calendar and Search placeholders).

*Themes.* [`themes.json`](../70-ui-ux/comb-85/themes.json) holds TH01–TH17. Two themes are new: TH16 (agent
connection copy) and TH17 (progress says two numbers). TH04 reopens on four S3 primitive inconsistencies. Every
admitted id and every one of the 135 ledger-open prior ids sits in exactly one theme.

*Axe.* [`axe.json`](../70-ui-ux/comb-85/axe.json) counts three sets from the raw artifacts:

- matrix: 194 cells, 1 serious in light and 1 in dark;
- the 320 run: 42 cells, 1 serious;
- surfaces: 24 frames, 0 serious.

Every serious result is a `prototype-design-*` `color-contrast` violation.

*Tooling.* `build-comb.mjs` gained one step-5 rule, written test first (the `comb.test.mjs` case was seen
failing before the code): a dead end that a walker recorded in `walkthroughs/*.json` is listed under
`coreTasks.walkDeadEnds`, and it fails "zero dead ends" beside the scripted run.

*Tally.* [`tally.json`](../70-ui-ux/comb-85/tally.json) gives these results:

| Criterion | Result |
|---|---|
| open S1 | **holds** (0) |
| open S2 | **fails**: 38 against fewer than 15. That is 12 open by decision plus 26 C85 S2. Without the Q5 rule it is 40; with the 3 `gone` records closed it would be 35. |
| core tasks | **fails**. The scripted run equals Slice 81.1's counts, T08 is the accepted exception and T10 is at 3. W3's T07 dead end (C85-W3-006) fails the criterion. |
| axe | **fails** (the Design Lab) |
| mostly S3 | **holds**: 188/216, and Q6 (b) gives 178/204 |

The stop rule does not hold.

*Gate 3 file.* [`comb-85/gate3.md`](../70-ui-ux/comb-85/gate3.md) has eight decisions:

1. route 26 S2 records (22 defects) and C85-CL-01 to Slice 85.1, with W3-006 first;
2. which S3 clusters ride along;
3. severity alignment where auditors split;
4. close the gone records L6-001, L7-013 and L6-023;
5. `note-2026-12-06-001`;
6. the Design Lab axe;
7. Q8;
8. Q9.

Crops for the 28 S2 records are in the git-ignored `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/`.
A self-contained Gate 3 sheet (HTML, light and dark) was built in the session scratchpad for publishing as a
private page (Q8 (b)).

*Checks.* `build-comb.mjs --comb 85 --check` reports the files valid, and `build-comb.mjs --comb 85` regenerates
`tally.json` with no diff. `comb.test.mjs` passes 131/131. `build-comb.mjs` with no flag leaves `comb-82/`
unchanged.

**Next: step 6, Gate 3 (the owner).** CHAIN: STOP.
**Step 6 done (2026-12-07): Gate 3.** The owner (Tyler) answered all eight decisions at 05:21Z with "go with
recommended", which takes each recommended option: 1 (a), 2 (a), 3 (a), 4 (a), 5 (a), 6 (a), 7 = Open question 8 (b)
and 8 = Open question 9 (b).
**Step 7 done (2026-12-07): record and close** (the `docs(slice 85): …` commit that records this paragraph). No product
file changed.

- *Answers.* [`gate3.md`](../70-ui-ux/comb-85/gate3.md#gate-3-answers) records them, and its opening line now says
  the gate passed.
- *Decision log (§78).* Two new entries:
  [The second comb routes its S2 records to Slice 85.1](../../decisions/2026-12-second-comb-routes-to-85-1.md)
  (answers 1, 2, 3 and 5) and
  [A targeted close-out follows Slice 85.1](../../decisions/2026-12-targeted-close-out-after-85-1.md) (answers 7
  and 8). Three dated amendments of 2026-12-07:
  [prototype scaffolding](../../decisions/2026-10-prototype-scaffolding-stays-for-now.md) (answer 4: L6-001, L7-013
  and L6-023 closed, 9 stay open by decision),
  [the S2 stop threshold](../../decisions/2026-11-overhaul-s2-stop-threshold.md) (the count is 35) and
  [section chrome is quiet at rest](../../decisions/2026-10-section-chrome-is-quiet-at-rest.md) (answer 6: the
  at-rest icon meets 3:1). The index, `web/why.md` and a dated protocol §8 note link them.
- *Ledger and comb list.* In [`ledger.json`](../70-ui-ux/comb-85/ledger.json) the three gone records are `closed`
  on answer 4 (basis `answer`). The 15 open-unrouted prior records that a routed C85 record still matches are
  `open-routed` to 85.1. Counts: closed 330, open-routed 15, open-unrouted 87, open by decision 28, advanced 2.
  `themes.json` drops the three from TH12. Comb item 1 (C85-CL-01) is routed to 85.1. `build-comb.mjs` gained one
  rule, test first (the new `comb.test.mjs` case was seen failing on the old rule): a `gone` record may be
  `closed` when its basis is an accepted answer, and never on an Outcome alone.
- *Tally.* [`tally.json`](../70-ui-ux/comb-85/tally.json), regenerated, gives open S2 **35** (37 without the Q5
  rule, 0 gone left). The stop rule still fails on open S2, core tasks and axe; that is for 85.1 and the
  close-out.
- *Not created here.* Slice 85.1 is not created as a `planned/` file. That departs from § Severity and routing
  rule ("created at step 7 with `roadmap.mjs new`"): on the orchestrator's instruction, its planning brief is in
  the [umbrella](../completed/70-ui-ux-overhaul.md#slice-851-comb-fixes--planning-brief), and the session that plans 85.1
  creates it.

The owner asked for this pass on 2026-12-05 ("start the overhaul review sweep").
It is the fresh comb the [umbrella](../completed/70-ui-ux-overhaul.md) names as **Next**. Its model is
[Slice 82](../completed/82-overhaul-comb.md), and it reuses that slice's rig, briefs and tooling.

## Goal

Run protocol §8 a second time, after slices 82.1–82.4, 83, 84, PR #14 and 81.1. Re-capture the full matrix and the
core tasks at one commit. Run a fresh comb with new cold auditors, and admit only reproduced findings. Reconcile
every earlier record (Gate 1's and the C82 comb's) against the current build. Then compute the stop-rule tally and
put it to the owner at Gate 3. This slice records and does not fix.

## Spec sections

- **§77** design-first use: the comb is the prototype judging itself; findings are evidence, not tasks.
- **§78** decision log: Gate 3 answers become decision entries or dated amendments, never rewrites.
- **§79** friction notes: what the orchestrator meets while reproducing goes to `.prototype/notes.json`.
- **§21, §22, §26, §67–§69** (the umbrella's sections): the capture matrix and the lenses examine them. This slice
  changes none of them.
- **Protocol** ([guide](../../guides/ui-ux-overhaul-protocol.md)) §4: task walks, the seven lenses, the finding
  format, no fixes, and citing a reopened decision. §8: re-run the matrix and the core tasks, a fresh comb on the
  changed surfaces with new auditors, re-prioritised themes, and Gate 3. §8 also sets the stop rule, as amended at
  Slice 82's Gate 3: fewer than 15 open S2 records, including records open by
  [decision](../../decisions/2026-11-overhaul-s2-stop-threshold.md); T08 is the sole
  [baseline exception](../../decisions/2026-11-t08-baseline-exception.md); and T10's
  [baseline is the connect path](../../decisions/2026-12-t10-baseline-is-the-connect-path.md). The Appendix covers
  full-resolution crops, text tools for facts, cold briefs, and never trusting a finding unverified.

## Build

The pass runs in steps 0a–7, each sized for one fresh session. Steps 1–3 are cold auditors. Steps 0 and 4–7 belong
to the orchestrator, because protocol §2 never delegates synthesis. Step 6 is Gate 3, the owner's.

**What changed since C82, and what is reused.**

| Since `C82` (`37dd16e`, 2026-11-24) | What it means for this pass |
|---|---|
| 82.1–82.3 comb fixes (canvas, focus, forms, links, archive, names, a visible Shortcut choice) | Their 51 S2 records, and the 21 comb-list records, are *closed by record*. Under Q4 (b) step 4a re-checks the S1/S2 among them live. |
| 82.4 repair-on-load is an integrity invariant | Nothing visible changed, and it closed no comb record. It is a source only if a record cites it. |
| 83 agent connections (Settings › AI & Agents, a setup step, Revoke confirmed) | T10 now completes. Its baseline is 3 clicks and 3 typed characters. Two new runtime surfaces are added: the setup step and the Revoke confirmation. |
| 84 vocabulary (product words, "4 Sep 2026" dates, Remove task) | Copy changed on nearly every surface. The rig's runtime surfaces and the walk briefs are checked against today's words at 0b and 0c. |
| PR #14 (Home widget rows: the title above the meta) and 81.1 (Archive rows, one gutter, the Markdown editor in view, the phone header's name row, and `a62c4e3`'s phone rows) | Nearly every dashboard, Archive and phone cell moved. `capture.ts` now sweeps every cell for in-word breaks, and `UX_WIDTH=320` re-captures the light 375 cells at 320 (`62de803`). This pass keeps both. |

What this pass reuses unchanged:

- the walk rig (`walk/env.sh`, `walkd.mjs`, `walk.mjs`, `static.mjs`), including its Linux path fix and the
  detached lifecycle proven at Slice 82's 0a, with one change (below: the browser binary);
- `capture.ts`, `matrix.ts` (194 cells, three known gaps) and `tasks.ts`, and `report.ts` with the same one change;
- `comb-82/briefs/` as the template for every brief, and `t12-setup.js` with one change: its usage comment names
  its own path, so the copy names `comb-85/briefs/t12-setup.js` (Acceptance 4's grep reads the file);
- `build-comb.mjs`, `comb.test.mjs` and `comb-fixtures.mjs`, generalised (not copied) so one validator serves both
  combs.

What is new:

- a slice config on fresh ports, and its git-ignored cloud wrapper;
- `UX_CHROMIUM`: in this container Playwright 1.62.1's pinned headless shell is missing, so a bare
  `chromium.launch()` fails ("Executable doesn't exist at /opt/pw-browsers/chromium_headless_shell-1234/…", checked
  2026-12-05). Slices 83, 84 and 81.1 ran their configs through a git-ignored `.local-*.config.ts` that sets
  `launchOptions.executablePath: '/opt/pw-browsers/chromium'`, but `walkd.mjs` and `report.ts` launch Chromium
  themselves and have no such hook. Both now pass `executablePath` when `UX_CHROMIUM` is set, and change nothing
  when it is not;
- two runtime surfaces;
- a ledger that covers Gate 1's records **and** C82's records;
- a counting rule for records already open by decision (Q5 (b));
- the two items on the umbrella's §8 comb list.

**The steps.**

- **Rig and tooling (0a).** `build-comb.mjs` takes `--comb 82|85`. Each comb is described by its folder, its id
  prefix, its comb-list size and its *prior record sets*. C82's prior set is Gate 1. C85's prior sets are Gate 1,
  plus C82's admitted findings, plus C82's comb-list records. With no flag the script still means 82, and
  `comb-82/tally.json` must regenerate with no diff.
  - This container has no `ss`, which the briefs and `testing/how.md` use to confirm a port was released. Step 0a
    replaces it with a portable check: `lsof -nP -iTCP:<port> -sTCP:LISTEN`, with a `node` connect probe to both
    `127.0.0.1` and `localhost` if `lsof` is missing (`static.mjs` listens on `localhost`, which resolves to `[::1]`
    here).
  - `walkd.mjs` and `report.ts` read `UX_CHROMIUM` (above). Every daemon start and every `report.ts` run in this
    container exports `UX_CHROMIUM=/opt/pw-browsers/chromium`.
  - Step 0a proves the detached lifecycle again on this machine (Acceptance 1), and sets `CURRENT_SLICE = 85`.
- **Recapture at one commit (0b).** `slice85.config.ts` runs on **4262/4362** (no other rig uses that pair), with
  `.prototype/ux-slice85.json` and `UX_OBJECTS=1`, through the git-ignored `.local-slice85.config.ts`. Before `C85`
  is committed, a dry run on the uncommitted rig (`UX_SMOKE=1` capture, `UX_COMB=tasks`, `UX_COMB=surfaces`) must
  be green, because a rig fix after `C85` would force a new commit and a full re-capture; the dry run's output
  folder (the pre-`C85` HEAD) is not evidence. From `C85` to the last capture command nothing is committed, not even
  a State header handoff: `capture.ts` and `comb-verification.ts` both name their folder by `git rev-parse HEAD`, and
  `UX_BEFORE` is no override (it switches `capture.ts` to its pre-tree path). A session that must hand off inside
  that window leaves its State edit uncommitted; the next one confirms HEAD is still `C85` and finishes, or else
  re-captures everything at a new `C85`. HEAD alone is not enough: `capture.ts` photographs the working tree (its
  `index.json` says `capturedWorkingTree: true`), so before every capture command, and on resuming, `git status
  --porcelain` lists nothing but this plan file, and `apps/web/dist/` is the build made at `C85`. It captures:
  - all 194 cells at `C85`, the commit that adds the rig files (nothing else is committed between the first
    capture command and the last);
  - the `UX_WIDTH=320` run of the light 375 cells;
  - T01–T12;
  - C82's eight runtime surfaces, plus Slice 83's setup step and Revoke confirmation.

  `report.ts` then builds the contact sheet and axe summary for `<C85>`, and `index.html` for `<C85>-w320` (its
  contact sheet's fixed overview ids are 1440 and 375 cells, so the 320 run is shown through `index.html`, which
  lists every cell). The bundle is recorded. Nothing here can change it.
- **A fresh comb (1–3).** Four task walks: W1 mouse 1440, W2 touch 375, W3 keyboard, W4 the personas Alex and Sam.
  Then seven lenses, L1–L7. Each auditor is a new cold subagent, and none has seen any earlier finding, theme,
  comb list or slice record (§ Auditor isolation). At most two browser jobs run at once. Q2 (a)
  keeps the count at eleven.
- **Ledger (4a).** `comb-85/ledger.json` gives every prior record a status at `C85`, using C82's six-value
  vocabulary and its rule: a `closed` status cites a record's Outcome or an accepted answer line. The prior records
  are:
  - Gate 1's 296 admitted ids, starting from `comb-82/ledger.json`;
  - C82's 145 admitted ids;
  - C82-CL-02…22.

  The sources are the Outcomes and Gate 2 answers of 82.1–82.4, 83, 84 and 81.1. The records PR #14 answered
  close on 81.1's Gate 2 answer, which accepted them. Under Q4 (b), the orchestrator also re-verifies live, at `C85`, every
  prior S1/S2 record whose status changed since `C82`, and the 12 open by decision. Each re-checked entry gets
  `reverified: { verdict, method, evidence }`, where `verdict` is `holds` (the status stands), `regressed` (a
  `closed` or `partly-closed` record's defect is back) or `gone` (an open record's defect no longer reproduces). A
  `regressed` record becomes `open-unrouted`, with the evidence as its source. A `gone` record keeps its status, and
  so its count, because `closed` must cite an Outcome or an answer; `gate3.md` lists it for the owner to close.
- **Admission (4b).** The orchestrator reproduces every filed finding, on a fresh seed or from the captures, and
  gives it a verdict in Gate 1's vocabulary. It also confirms or attaches the decision a finding would reopen.
- **The §8 comb list (4a).** The orchestrator re-verifies the two items on the umbrella's list at `C85` and files
  them as `C85-CL-01` and `-02` (Q7 (a)):
  1. the Reflections page's own padding inside the project track (`reflections-page.scss:11`; no record names it);
  2. phone rows with a tool, whose tools moved under the title after 81.1's gate (`a62c4e3`), at 375 and 320.
- **Synthesis (5).** Each admitted finding is classified as *new*, *still open*, *regression* or *introduced*. A
  `matches` field names a Gate 1, C82 or C82-CL id. Findings join themes TH01–TH15, or new themes from TH16, in a
  new file, `comb-85/themes.json`. `build-comb.mjs --comb 85` generates `comb-85/tally.json`, with one line per §8
  criterion:
  - open S1;
  - open S2 by theme, with the open-by-decision records counted under Q5 (b)'s rule, and beside the total
    how many of those records a live re-check found `gone` (they still count; Gate 3 may close them);
  - the core tasks against the baseline, with T08's exception named and T10 measured against 3. T11 and T12 have
    no Gate 0 baseline (`baseline.json` holds T01–T10; C82's Gate 3 said so), so their click count cannot fail
    the criterion: they are judged on completion and dead ends, and a count above Slice 81.1's (1 and 1) is listed
    in `gate3.md` as a regression for the owner to route;
  - serious and critical axe results per colour theme, over the 194 matrix cells, the 320 run and the ten runtime
    surfaces, each set reported on its own line (C82's `axe.json` counted the matrix only). The criterion holds
    only if all three are zero. `axe.json` counts each set from its raw artifacts: the cells' `*.axe.json` in
    `<C85>/` and in `<C85>-w320/`, and every frame's `axe` in `<C85>/comb/surfaces.json`;
  - axe's `color-contrast` incomplete count and L5's measured contrast, both **outside the stop rule** (Slice 82
    Q8 (a), unchanged);
  - "mostly S3" by Q6 (a)'s measure: more than half of the admitted C85 findings are S3, comb-list records
    excluded, as C82 read it; the digest also reports (b)'s number.

  It also gives a one-line verdict per criterion: holds or fails.
- **Gate 3 (6)** is always held after step 5 (Open question 8). The owner routes every open S1 and S2, answers
  any direction amendment, and decides what follows (Open question 9).
- **Closing (7).** Gate 3 answers become decision entries or dated amendments. The umbrella gets its routed id
  lists or its closing Outcome. Any follow-on slice is created as a `planned/` candidate. No product code changes.

## Done when

- The full matrix (194 cells), its 320 run, the ten runtime surfaces and T01–T12 are captured at one recorded
  commit.
- The eleven auditors (Q2 (a)) are cold, and have filed in the protocol format.
- Every filed finding has a verdict, and every prior record and both comb-list items have a status at that commit.
- `comb-85/themes.json` re-prioritises the themes, and `comb-85/tally.json` says, criterion by criterion, whether
  the stop rule holds.
- The owner has held Gate 3, and every answer is recorded.
- The routed fixes are a `planned/` candidate, or the umbrella is closed, as Gate 3 decides.
- No file under `apps/web/`, `packages/`, `apps/prototype-host/` or `prototype/` has changed since the plan's
  acceptance, except `CURRENT_SLICE`.

## Do not

- Fix anything in the product: no web, domain, contracts, host, seed or MCP change. Every finding, an S1
  included, is recorded and routed at Gate 3 (Q7 (a)).
- Show an auditor any earlier finding, theme, ledger, comb list, slice record or earlier auditor's output, or
  anything that quotes them (§ Auditor isolation).
- Reuse a Slice 82 auditor's context, or brief an auditor with anything a Slice 82 auditor wrote.
- Propose fixes inside findings (protocol §4.3).
- Use ports 4200 or 4310 as listeners, `route.continue()`, `context.unrouteAll()`, more than two browser jobs, or
  `run_in_background`. The one exception, re-approved by Q3 (a), is Slice 82's detached-daemon
  lifecycle on its terms:
  - it covers the orchestrator's `static.mjs` on 4201, step 0a's probes, the walkers' and lens browsers' `env.sh`
    daemons, and the reproduction host;
  - each starts with `setsid … >log 2>&1 </dev/null &`;
  - each stops with `walk.mjs … quit` plus a kill of its process group, and its ports are confirmed released before
    the auditor or the step reports.
- Change `matrix.ts`: it is the denominator every sheet uses.
- Edit or re-run `build-ledger.mjs`.
- Rewrite anything under `comb-82/`, the Gate 1 files, or a decision entry. Amend, and add files.
- Raise the bundle ceiling, claim the stop rule holds before Gate 3, or pass Gate 3 for the owner.
- Let an auditor save a friction note: the host writes to the real `.prototype/notes.json`.
- Commit `.local-slice85.config.ts` (it is git-ignored, as `.local-*.config.ts` are), or hard-code the browser path in
  tracked rig code (`walkd.mjs`, `report.ts`, `slice85.config.ts`). The briefs, this plan and `testing/how.md` name it
  only as this container's value for `UX_CHROMIUM`.

## Scope check

Under Q1 (a), the comb covers every surface the matrix reaches, plus the 320 run and the runtime
surfaces. The changes since `C82` are cross-cutting. Slice 84 rewrote copy on every route, and PR #14 and 81.1
moved the dashboard, the Archive and every phone row (81.1's sheet: 110 of 194 cells moved). So "the changed
surfaces" (§8) is nearly the whole matrix anyway, and only the whole matrix can find a regression on a surface no
slice listed. `/prototype/*` is reached by the lenses only, as at C82.

This pass **records**. The fixes it finds are routed at Gate 3. It also closes the umbrella if Gate 3 finds that
the stop rule holds (Open question 9).

## Acceptance check

Commands run from the repository root unless they say `(in apps/e2e)`.

- `<plan-accept>` is the docs-only commit recording the owner's answers ("docs(slice 85): plan taken up by the
  owner; answers recorded"). The State header records its hash.
- `C85` is the commit that adds the rig files at step 0b.

0. **Plan acceptance.** Q5 was answered (b), so the `<plan-accept>` commit adds a dated amendment to
   `docs/decisions/2026-11-overhaul-s2-stop-threshold.md` saying how this comb counts, and a dated note under
   protocol §8 beside the Slice 70 and Slice 83 ones, linking it; the entry's line in `docs/decisions/README.md`
   is marked *amended* with the date. Q6 was answered (a), so "mostly S3" needs no amendment. (Step 0a's
   `computeTally` cites that amendment in its Q5 rule, checked under Acceptance 1.)
1. **Rig (0a).**
   - `node --test apps/e2e/ux/harness.test.mjs` passes.
   - The orchestrator starts `static.mjs apps/web/dist/web/browser 4201` and two probes,
     `env.sh c85-probe 4322 5322` and `env.sh c85-probe2 4323 5323`, detached, with
     `UX_CHROMIUM=/opt/pw-browsers/chromium` exported.
   - `walk.mjs <ctl> seed nested-projects`, `goto /projects/project-kitchen`, `shot kitchen` and `axe kitchen` all
     succeed on both probes.
   - Stopping one probe leaves the other answering.
   - Afterwards the portable port check shows nothing listening on 4201, 4322, 4323, 5322 or 5323.
   - `node --test docs/roadmap/70-ui-ux/tooling/comb.test.mjs` passes. Every test that passes today (81) still
     passes, every `comb-82:` check included.
   - `node docs/roadmap/70-ui-ux/tooling/build-comb.mjs` (no flag) leaves `git diff -- docs/roadmap/70-ui-ux/comb-82`
     empty.
   - Under Q5 (b), `computeTally`'s rule for it names the stop-threshold amendment (Acceptance 0).
2. **Capture (0b).**
   - `pnpm --filter web build` succeeds, and the initial bundle is recorded (966.68 kB at 81.1's close).
   - (in apps/e2e) `UX_MATCH=<range> timeout -k 20 590 ./node_modules/.bin/playwright test --config
     ux/.local-slice85.config.ts capture.ts` runs in the ranges `'^[a-d]'`, `'^[e-k]'`, `'^[l-o]'` and `'^[p-z]'`. A range
     that runs long is split again.
   - Together they leave `ux-output/<C85>/index.json` with **194/194** cells `captured`, `gaps` equal to the three
     entries in `matrix.ts`, and a `wordBreaks` list in every `layout.json`.
   - (in apps/e2e) `UX_WIDTH=320 timeout -k 20 590 ./node_modules/.bin/playwright test --config
     ux/.local-slice85.config.ts capture.ts` (it takes every light 375 cell and ignores `UX_MATCH`) leaves
     `ux-output/<C85>-w320/` with every cell `captured` and a `wordBreaks` list in each `layout.json`.
   - Both `index.json` files, `tasks/tasks.json` and `comb/surfaces.json` record `commit` = `<C85>`, and the State
     header records that `git status --porcelain` listed nothing but this plan file before each capture command.
3. **Core tasks and runtime surfaces (0b).**
   - (in apps/e2e) `UX_COMB=tasks timeout -k 20 590 ./node_modules/.bin/playwright test --config
     ux/.local-slice85.config.ts comb-verification.ts` writes `tasks/tasks.json` with T01–T12.
   - The same command with `UX_COMB=surfaces[:group]` writes the ten surfaces to `comb/`, each in light 1440 and dark 375, each with a
     PNG, ARIA and axe.
   - `comb-85/core-tasks.json` compares each task with `baseline.json`, T10 with its 3-click baseline, and every
     task with Slice 81.1's step 0 counts (81.1 record line 85: T01 2/16 … T12 1). It names every task that is over
     its baseline, other than T08's accepted 4, or that has a dead end.
   - (in apps/e2e) `UX_CHROMIUM=/opt/pw-browsers/chromium node --import tsx ux/report.ts ux-output/<C85>` runs
     alone, exits 0 and writes `index.html`, `contact-sheet.html`, `contact-sheet.png`, `axe-summary.json` and
     `coverage.json`; the same command over `ux-output/<C85>-w320` writes that run's `index.html`.
4. **Briefs (0c).**
   - `comb-85/briefs/` holds `common.md`, `inventory.md`, `decisions.md` (every entry title but those about the
     overhaul's own process, 150 of 153 today, § Auditor isolation), `t12-setup.js` and the auditor briefs.
   - `grep -rEn '(^|[^-0-9A-Z])([WL][0-9]-[0-9]{3}|TH[0-9]{2})|C82|[Ss]lice 82|note-20[0-9-]+|37dd16e|comb-82|comb-routes|stop-threshold|archive-fallback'
     docs/roadmap/70-ui-ux/comb-85/briefs apps/e2e/ux/walk/*.mjs apps/e2e/ux/walk/env.sh` finds nothing. This checks
     for no Gate 1 id, no C82 id or name, no note id, no pointer to the earlier comb's captures or folder, and none
     of the three process entries, in the briefs (`t12-setup.js` included) and in the rig files an auditor may read,
     which 0a edits.
   - Every start command in the briefs exports `UX_CHROMIUM`, and `common.md` forbids the memory tools and tells the
     auditor to set aside any memory content already in its context.
5. **Comb filed (1–3).**
   - `comb-85/findings/` holds one file per auditor, and `comb-85/walkthroughs/` one per walker.
   - All pass `build-comb.mjs --comb 85 --check` and `comb.test.mjs`.
   - Each walkthrough names T01–T12 for each persona. W2 says `375x812` and `touch`, W3 says `keyboard`.
   - L5's file has a `contrastTable` measured in both themes.
   - Every attestation says the auditor read no forbidden file, called no memory tool, and whether any memory
     content was already in its context (and that it was set aside).
   - `wc -l .prototype/notes.json` is the same before and after each auditor step.
6. **Admission (4).**
   - `comb-85/ledger.json` has a status and a source for every prior record (296 + 145 + 21 ids).
   - `comb-85/comb-list.json` has a status for items 1–2.
   - `comb-85/reproduction.json` has a verdict for every filed id and no other.
   - Under Q4 (b), every re-verified ledger entry carries `reverified` (`verdict`: `holds`, `regressed`
     or `gone`; `method`; `evidence`), every `regressed` entry is `open-unrouted`, no `gone` entry is `closed` or
     `partly-closed`, and `gate3.md` lists every `gone` entry.
7. **Synthesis (5).**
   - Every admitted verdict has a `classification`, and a `matches` field unless it is *new* or *introduced*.
   - `node docs/roadmap/70-ui-ux/tooling/build-comb.mjs --comb 85` regenerates `comb-85/tally.json` with no diff.
   - Every admitted comb id, and every ledger-open prior id, sits in exactly one theme in `comb-85/themes.json`.
   - `git diff <plan-accept> -- docs/roadmap/70-ui-ux/comb-82 docs/roadmap/70-ui-ux/themes.json
     docs/roadmap/70-ui-ux/reproduction.json docs/roadmap/70-ui-ux/findings` is empty.
8. **Gate 3 artifact (5).** `comb-85/gate3.md` names:
   - `ux-output/<C85>/contact-sheet.html` and `ux-output/<C85>-w320/index.html`, as code spans;
   - one crop per admitted S1/S2;
   - `core-tasks.json`;
   - the tally with each criterion's verdict;
   - every decision the owner must make, with options and a recommendation, T11 or T12 above Slice 81.1's count
     included.
9. **Closing (7).**
   - Every Gate 3 answer is a decision entry or a dated amendment, indexed in `docs/decisions/README.md`.
   - Either the routed ids are a `planned/` candidate and the umbrella's handoff says so, or the umbrella has an
     Outcome linking the baseline and final contact sheets.
   - `git diff --stat <plan-accept>..HEAD -- apps/web packages apps/prototype-host prototype` lists at most
     `dev-panel-store.ts`.
   - `pnpm test`, then `pnpm lint`, are green.

## Capture scope

- **Rig.** `apps/e2e/ux/slice85.config.ts` is a copy of `slice82.config.ts` with these differences:
  - host **4362** (`.prototype/ux-slice85.json`, copied from `prototype/seeds/empty.json`), static **4262**;
  - `outputDir: ../ux-output/slice85-capture-results`;
  - `testMatch: ['capture.ts', 'comb-verification.ts']`;
  - no `UX_BEFORE`.

  In this container it runs through `apps/e2e/ux/.local-slice85.config.ts`, git-ignored, which spreads it and sets
  `launchOptions.executablePath: '/opt/pw-browsers/chromium'`, as Slices 83, 84 and 81.1 did. Every step runs here,
  on the same Chromium the walkers, lenses and reproduction use; each 0b command is under ten minutes (C82's ranges
  took 1.6–2.2 minutes).
- **One machine.** `ux-output/` is git-ignored, so the captures exist only in this container, and steps 0b to 5 all
  read them. Every one of those steps runs in this container, which has kept `ux-output/` across sessions since
  2026-12-01. The owner accepted this with the plan (2026-12-05: told the re-capture runs here, he did not object).
  This departs from the owner's standing choice to send matrix captures to the Mac mini over Remote
  Control: captures there would not reach the auditors here, and would be taken on a different Chromium. If the
  captures are lost before step 5, step 0b runs again at a new `C85`, and every step after it reruns.
- **Live steps after `C85`.** Steps 0c–4b walk and reproduce on a live build after HEAD has moved past `C85`
  (`core-tasks.json`, the briefs and the findings are committed). They stand for `C85` only because the product
  tree has not changed: each of those steps begins with `git diff --quiet <C85> -- apps/web packages
  apps/prototype-host prototype` (the host runs from source) and serves `apps/web/dist/web/browser` as built at
  `C85`, never rebuilt from a later tree. A merge into this branch that touches the product tree stops the pass
  for the owner.
- **`comb-verification.ts`** is reused. Step 0b first runs it unchanged. Any surface whose control was renamed
  since `C82` (Slice 84's words) is updated to today's accessible name, borrowing from that slice's verification
  file, and the change is named in the State header. Two surfaces are added under `UX_COMB=surfaces:agents`,
  borrowing `agent-connections-verification.ts`:
  - the connect setup step with its token;
  - the Revoke confirmation.

  No new product selectors.
- **The matrix:** all 194 cells, both themes, 1440/1024/375 as `matrix.ts` assigns them, all six seeds. Then the
  320 run of the light 375 cells, which 81.1 added and its sheet gates on.
- **Walk rig ports.**
  - The static build is on **4201** (walkd's fixed origin). It is started and stopped by the orchestrator around
    each browser step.
  - Walkers: 4322–4325 / 5322–5325.
  - Lens browsers: 4326–4327 / 5326–5327 (L3 and L5 take 4326, L4 and L7 take 4327; the batches never overlap).
  - Reproduction host: 4320 / 5320.
  - Every daemon name starts `c85-`. The briefs' start command (`common.md` § 4) begins with
    `rm -rf apps/e2e/ux-output/walk/<name>` (`env.sh` itself clears nothing), and C82 used bare `w1`…`l7`.
- **No pairs.** No product code changes, so there is no before/after sheet. The `C85` contact sheet stands alone.
  The C82 captures are not on this machine (`ux-output` holds 4.4 GB of 81.1-era folders). Nothing is pruned.
- **Disk.** 54 GB free. Step 0b records the free space and stops if it falls under 3 GB.

## Visual acceptance

There are no before/after pairs. At Gate 3 the owner looks at:

- `comb-85/gate3.md`. It gives:
  - the counts (filed; admitted by severity; new, still open, regression and introduced);
  - the stop-rule tally, criterion by criterion, with holds or fails;
  - the re-prioritised themes;
  - each open S1 and S2 with its proposed route;
  - the comb-list and ledger changes since `C82`, including every re-verified record found `regressed` or `gone`;
  - the core-task table;
  - any direction amendment;
  - each decision, with options and a recommendation.
- The `C85` contact sheet, the 320 run's `index.html`, and one crop per admitted S1/S2. Under Open question 8 (b), these
  are also published as a private page.

## Behaviour vs. appearance

Neither changes. The only product-tree change is `CURRENT_SLICE = 85`. Everything else is disposable rig and tooling
under `apps/e2e/ux/` and `docs/roadmap/70-ui-ux/tooling/`, plus evidence under `comb-85/`. Every existing test stays
green untouched.

## Auditor isolation and method

- **New auditors.** Each auditor is a new subagent started cold, with no context from this session or any other.
  The orchestrator does not pass on what Slice 82's auditors found, and the launch message says only which brief
  to read.
- **Cold briefs.** These are Slice 82's briefs, re-issued under `comb-85/briefs/` with these changes:
  - `C85` replaces `C82`;
  - ids are `C85-…`, and daemon names `c85-…`;
  - the portable port check replaces `ss`;
  - `decisions.md` is regenerated at 0c from the entries then in `docs/decisions/` (153 today; their first headings
    carry no id), less those about the overhaul's own process (three today, so 150 titles; any added by then, such
    as a new entry recording an answer to this plan, is left out the same way), whose titles name the earlier comb, its gate or its follow-on slice and which no
    finding could reopen: `2026-11-comb-routes-and-priority.md`, `2026-11-overhaul-s2-stop-threshold.md` and
    `2026-11-check-workstream-archive-fallback.md`. The stop threshold also tells an auditor that its S2 count
    decides whether the work ends, which could bias severity. T08's and T10's baseline entries stay, because a
    walk can contradict them; T10's title names Slice 83, which is accepted;
  - every start command exports `UX_CHROMIUM=/opt/pw-browsers/chromium`;
  - `inventory.md` is the umbrella's Surface inventory, verbatim, with the same preamble;
  - the slice-82 traps are written into the briefs: absolute evidence paths or `shot`, never `unrouteAll`, `out`
    is a parameter, walk files checkpointed after every task, and a desktop page resized to 375 does not stand
    in for the touch daemon.
- **Forbidden reading** is Slice 82's list, widened:
  - all of `docs/roadmap/`, except the auditor's own brief files and outputs; in particular `comb-82/`, the
    Gate 1 files, and every slice record;
  - `docs/decisions/` entries, `docs/architecture/` and `docs/guides/`;
  - `.prototype/`;
  - git history;
  - all of `apps/e2e/`, except `ux/walk/*.mjs` and `ux/walk/env.sh` (**not** `ux/walk/repro/`, whose scripts
    name C82 ids);
  - all of `apps/e2e/ux-output/`, except `<C85>/`, `<C85>-w320/`, and the auditor's own `walk/c85-<name>/` and
    `walk-env/c85-<name>*`;
  - source comments: `apps/web/src/**/*.ts` and `.html`;
  - the session's memory folders (the memory tools). Subagents here can read the project's memory, which holds
    notes on earlier defects and slices. The brief forbids the tools, and the attestation says none was called.
    Memory can also arrive without a call, as a snapshot placed in a subagent's context at start, which no brief
    can prevent: the brief tells the auditor to set any such content aside, and the attestation says whether any
    was there. The orchestrator's spot check is the remaining guard, and `gate3.md` names any auditor that saw
    some.

  The briefs word this list by what is allowed and by kind ("every other folder under `docs/roadmap/`"), never by
  the earlier comb's folder, commit, ids or entry names, so they say nothing an auditor could follow and Acceptance
  4's grep stays clean. `decisions.md`'s header gives only the count of titles listed. Every brief opens by
  overriding AGENTS.md's start-up reading. Each findings file carries an `attestation`. The orchestrator
  spot-checks any finding that echoes an earlier record's wording, or a defect the project's memory describes,
  when that auditor's attestation says memory content was in its context.
- **Walkthroughs (W1–W4)** use C82's task table, T01–T12 unchanged, so the walk counts compare. T10 now completes,
  and the walker narrates it as any other task. T12 starts from `t12-setup.js`. W4 walks Alex and Sam with
  `Tnn-equiv` tasks on their own content. Walkers checkpoint their two files after every task, and are launched
  explicitly in the **foreground**. Each walk should start in a fresh usage window: C82's W3 and W4 hit the 5-hour
  limit twice.
- **Lenses (L1–L7)** read the `C85` captures and the 320 run at full resolution. L3, L4, L5 and L7 may hold one
  walk-rig browser each, two at a time, when the launch message says so. L5 measures contrast itself (computed
  colours plus backdrop pixel sampling) and files a `contrastTable`.
- **Ids.** `C85-W1-001` …, `C85-L3-004` …, and `C85-CL-01`/`-02`. Records carry Gate 1's fields plus `auditor`, and
  no fix.

## Severity and routing rule

This slice fixes nothing (Q7 (a)). Auditors set severity, and the orchestrator keeps it as filed. Gate 3
proposals follow C82's rule:

- a new S1 that blocks a core task goes first in any follow-on;
- open-by-decision records stay so unless the owner reopens them;
- every other S1 and S2, and both comb-list items whatever their severity, go to one follow-on candidate (Slice
  85.1), created at step 7 with `roadmap.mjs new`, unless Gate 3 orders otherwise;
- S3 stays in the ledger, listed in the digest, and is routed only if the owner picks it.

## File-level change list

### Code (the only allowed product-tree file)

| File | Change | Responsibility |
|---|---|---|
| `apps/web/src/app/prototype/dev-panel/dev-panel-store.ts` | modify (0a) | `CURRENT_SLICE = 85`. `dev-panel-store.spec.ts` pins the constant and stays green. |

### Rig (disposable, `apps/e2e/ux/`)

| File | Change | Responsibility |
|---|---|---|
| `apps/e2e/ux/slice85.config.ts` | create (0b) | Capture config on 4262/4362, `.prototype/ux-slice85.json`, `UX_OBJECTS=1` |
| `apps/e2e/ux/comb-verification.ts` | modify (0b) | Today's control names where Slice 84 renamed them; the `agents` group (setup step, Revoke confirmation) |
| `apps/e2e/ux/walk/walkd.mjs`, `apps/e2e/ux/report.ts` | modify (0a) | Launch Chromium with `executablePath: process.env.UX_CHROMIUM` when it is set; unchanged otherwise |
| `apps/e2e/ux/.local-slice85.config.ts` | create (0b), git-ignored, never committed | The cloud wrapper: spreads `slice85.config.ts` and sets `launchOptions.executablePath` |
| `apps/e2e/ux/walk/repro/c85-*.js`, `c85-*.mjs` | create (4a–4b) | The orchestrator's reproduction and re-verification scripts |

### Evidence and tooling (`docs/roadmap/70-ui-ux/`)

| File | Change | Responsibility |
|---|---|---|
| `tooling/build-comb.mjs` | modify (0a, 5) | Takes `--comb 82\|85`, with a per-comb description (folder, prefix, comb-list size, prior record sets, capture commit for `--evidence`). Builds the multi-source ledger and classification, the open-by-decision counting rule (Q5), the "mostly S3" line (Q6), the T08 and T10 task rules, and a `stopRule` verdict line. With no flag it means 82, and its output is unchanged. |
| `tooling/comb.test.mjs` | modify (0a, test first) | Runs the fixture checks for both comb shapes, and the real-folder checks over `comb-82/` and `comb-85/` |
| `tooling/comb-fixtures.mjs` | modify (0a) | A C85 good set (prior records from Gate 1, C82 and C82-CL; a still-open match to an open-by-decision record), with one bad file per new check |
| `comb-85/core-tasks.json` | create (0b) | T01–T12 at `C85`, against the baseline and 81.1's step 0 counts |
| `comb-85/briefs/*.md`, `briefs/t12-setup.js` | create (0c) | Slice 82's briefs re-issued for `C85` |
| `comb-85/launch.md` | create (0c) | The orchestrator's launch sheet for steps 1–3: batch order, daemons and ports, prompt text, checks around each step; no auditor reads it |
| `comb-85/findings/*.json`, `comb-85/walkthroughs/*.json` | create (1–3) | Filed findings and task runs |
| `comb-85/ledger.json` | create (4a) | Every prior record's status at `C85`, with its source, and `reverified` where re-checked live |
| `comb-85/comb-list.json` | create (4a) | Items 1–2 and their `C85-CL` records |
| `comb-85/reproduction.json` | create (4b; classification at 5) | One verdict per filed id |
| `comb-85/themes.json`, `axe.json`, `tally.json` (generated), `gate3.md` | create (5) | Themes; the axe digest, with `matrix`, `w320` and `surfaces` sets, each counted per colour theme from its raw artifacts; the tally; and the Gate 3 digest |

### Documentation

| File | Change | Responsibility |
|---|---|---|
| `docs/roadmap/active/85-overhaul-comb-2.md` | modify | This plan: the State header each session, Revisions, Outcome |
| `docs/roadmap/completed/70-ui-ux-overhaul.md` | modify | Plan session: **Next** says Slice 85 is active. Step 7: the result, and the routed ids or the umbrella's Outcome. The §8 comb list becomes a pointer to `comb-85/comb-list.json`. |
| `docs/roadmap/goals.md` | modify | **Now**: Slice 85 active. Step 7: what is next. |
| `docs/roadmap/70-ui-ux/direction.md` | modify (7, only if Gate 3 amends it) | A dated amendment |
| `docs/decisions/2026-11-overhaul-s2-stop-threshold.md`, `docs/decisions/README.md` | amend (`<plan-accept>`, under Q5 (b)) | A dated amendment saying how this comb counts a re-found open-by-decision record; the tally's rule rests on it |
| `docs/decisions/*.md`, `docs/decisions/README.md` | create / amend (7) | One entry per Gate 3 answer, plus amendments |
| `docs/roadmap/planned/85.1-*.md`, `planned/README.md` | create / modify (7, if routed) | The follow-on candidate, and the README's file count |
| `docs/architecture/testing/how.md`, `what.md` | modify (0a, 0b) | The portable port check, `UX_CHROMIUM` and the `.local-` wrapper, the slice 85 ports, and `build-comb.mjs --comb` |
| `docs/guides/ui-ux-overhaul-protocol.md` | modify (`<plan-accept>`, under Q5 (b); 7, if Gate 3 changes a protocol rule) | A dated note under §8 linking the stop-threshold amendment, as Slice 70's and Slice 83's notes do |
| `.prototype/notes.json` | append (4) | Friction the orchestrator meets (§79) |

## Implementation sequence

Each step is one fresh session. Each ends with a State header update and a commit (`test(slice 85): …` or
`docs(slice 85): …`). A step that cannot finish hands off at a green point.

- **0a. Rig and tooling.**
  1. Write the C85 fixtures and the new `comb.test.mjs` cases first, and see them fail.
  2. Generalise `build-comb.mjs`, keeping 82's output byte-identical.
  3. Set `CURRENT_SLICE = 85`.
  4. Add `UX_CHROMIUM` to `walkd.mjs` and `report.ts`.
  5. Replace `ss` in `testing/how.md` with the portable check, and document `UX_CHROMIUM`.
  6. Prove Acceptance 1.
- **0b. Recapture.**
  1. Write `slice85.config.ts`, its `.local-` wrapper, and the `comb-verification.ts` changes. Build, then dry-run
     `UX_SMOKE=1` capture, the tasks and every surface group on the uncommitted rig until all are green.
  2. Commit the rig (this commit is `C85`). Build again, record the bundle, and check the disk.
  3. Run the four ranges, the 320 run, the tasks and the surfaces.
  4. Run `report.ts` alone, over `<C85>` and then `<C85>-w320`.
  5. Write and commit `core-tasks.json`.
- **0c. Briefs.** Re-issue the briefs, prove `t12-setup.js` once on a `c85-` probe, and check Acceptance 4.
- **1. W1 and W2. 2. W3 and W4.** Two cold foreground subagents per step. The orchestrator serves 4201 around each
  step, counts the notes lines, and checks each file with `--check`. It does not edit findings.
- **3. Lenses L1–L7,** in two batches (L1–L4, then L5–L7), with at most two lens browsers at a time.
- **4a. Ledger and comb list.**
  1. Build `ledger.json` from `comb-82/ledger.json`, C82's verdicts and comb list, and the Outcomes and answers of
     82.1–84 and 81.1.
  2. Under Q4 (b), re-verify live every S1/S2 whose status changed since `C82`, and the 12 open by decision, with
     scripted batches on host 4320. That is about 120 records; C82's step 4b reproduced 145 in one session.
  3. Re-verify comb items 1–2 at 375 and 320 on a touch daemon.
- **4b. Reproduction.** Give each filed finding a verdict, confirm its decision citations, and note friction.
- **5. Synthesis and the Gate 3 artifact.** Classify, cluster, write `themes.json` and `axe.json`, generate
  `tally.json`, and write `gate3.md`. The State header then says it is awaiting Gate 3. End with `CHAIN: STOP`.
- **6. Gate 3** (the owner).
- **7. Record and close,** as Gate 3 and Open question 9 decide.

## Test plan — tests first

No product behaviour changes, so no product test is written or changed. These tooling tests come first (0a), against
fixtures:

| Test | Proves |
|---|---|
| `comb.test.mjs`: every existing check still accepts the C82 good set and rejects its bad files; every `comb-82:` real-folder check still passes | The generalisation did not change C82's rules |
| `comb.test.mjs`: `build-comb.mjs` with no flag reproduces `comb-82/tally.json` exactly | C82's tally is untouched |
| `comb.test.mjs`: under `--comb 85`, ids must be `C85-<AUDITOR>-nnn` or `C85-CL-0[12]`, and a `C82-` id is rejected | Prefixes cannot cross combs |
| `comb.test.mjs`: the C85 ledger holds every Gate 1 admitted id, every C82 admitted id and C82-CL-02…22 exactly once, and nothing else | The reconciliation covers both earlier record sets |
| `comb.test.mjs`: a ledger entry with `reverified.verdict: "regressed"` must be `open-unrouted`; a `gone` entry must have an open status (a `gone` on a `closed` or `partly-closed` entry is rejected); any other `verdict` is rejected | A live re-check outranks a record line, and never closes a record on its own |
| `comb.test.mjs`: `matches` may name a Gate 1, C82 or C82-CL id. *Still open* must match a ledger-open id, and *regression* a closed one. | The classification agrees with the multi-source ledger |
| `comb.test.mjs`: every ledger-open prior id is in exactly one theme's `openPriorIds` | Clustering is total |
| `comb.test.mjs`: under Q5 (b), a *still open* C85 S2 whose `matches` the ledger marks `open-by-decision` does not add to `openS2` (fixture); any other S2 does. The rule reads the ledger status, not the theme (the 12 are not all TH12 by id). | The counting rule is the one the owner chose |
| `comb.test.mjs`: the tally's `mostlyS3` is Q6 (a)'s measure (with (b)'s number reported beside it), and `stopRule` reports holds or fails per criterion | The four §8 conditions are each computed, not judged by hand |
| `comb.test.mjs`: T08 at 4 against 3 is listed as the accepted exception and not as over baseline; T10 is judged against 3; T11 or T12 above its Slice 81.1 count is listed as a regression and does not fail the baseline criterion; a dead end, or a status other than `completed`, in any task fails it | The task rules match the two decisions and the no-baseline rule |
| `comb.test.mjs`: the axe criterion fails on one serious result in the matrix, the 320 run or a runtime surface, and `contrastIncomplete` and `measuredContrast` never change a `stopRule` verdict | The axe criterion covers all three sets, and contrast stays outside the rule |
| `comb.test.mjs`: `--comb 84` (an unknown comb) exits non-zero with a message | The flag cannot silently fall back to 82 |
| `comb.test.mjs`: the comb list has items 1–2, and an open item has its `C85-CL` record | The §8 comb list is accounted for |

`comb.test.mjs` runs by hand at each step and in the Acceptance check, not in `pnpm test` (Slice 82 Q7 (a), kept).

## Boundaries touched

- **No architecture boundary** is near: no product code changes.
- **Ports and data isolation:** never 4200 or 4310 as listeners, scratch data under `ux-output/walk-env/`, and no
  notes saved by auditors.
- **Decision log (§78):** answers are new entries or dated amendments.
- **Never build (§80):** not approached.

## Explicit non-goals

- Fixing any finding, the comb list or an S1.
- Re-opening the S2 number (fewer than 15), the T08 exception, T10's baseline or contrast outside the stop rule
  (Slice 82 Q8 (a)), unless Gate 3 asks.
- Storybook capture, drag frames, race and fault fixtures (the matrix's known gaps).
- New matrix cells. `matrix.ts` stays as it is; only the two runtime surfaces are added.
- Recovering the C82 captures, or comparing against them visually.
- Pruning `ux-output`.

## Open questions

All nine are the owner's. Questions 1–7 were resolved by the owner on 2026-12-05 ("all recommended"), each as
recommended; the options are kept as written, each resolved question carries its answer, and the plan above reads the
answers as settled. Questions 8 and 9 stayed open until Gate 3, where the owner answered both on 2026-12-07 ("go with
recommended"): Q8 (b) and Q9 (b).

Accepting the plan also accepted one departure from a standing choice: the matrix captures run in this container,
not on the Mac mini (§ Capture scope, *One machine*). The owner was told so with the questions and did not object.

1. **Resolved (owner decision, 2026-12-05): (a).** **Scope: changed surfaces or everything?** *Context:* §8 says "a fresh comb on the changed surfaces". Since `C82`,
   vocabulary changed copy everywhere, and PR #14 and 81.1 moved the dashboard, the Archive and every phone row.
   *Options:*
   - **(a)** The whole matrix (194 cells, six seeds, both themes, three widths), the 320 run, and the ten runtime
     surfaces. `/prototype/*` is reached by the lenses only.
   - **(b)** Only the cells and surfaces that slices 82.1–84 and 81.1 listed as Must or May change.
   - **(c)** As (a), but the lenses spend their depth on the changed surfaces and only skim the rest.

   *Recommendation:* (a). Only (a) can find a regression on a surface no slice listed, and the stop rule needs a
   comb that saw everything. It costs about the same auditor time as C82.

   *Answer (owner decision, 2026-12-05, "all recommended"):* **(a)**: the whole matrix (194 cells, six seeds, both themes, three widths), the 320 run and the ten runtime surfaces; `/prototype/*` is reached by the lenses only.
2. **Resolved (owner decision, 2026-12-05): (a).** **Auditor count and lenses.** *Context:* C82 used eleven auditors, matching Gate 1. Two walks were cut off by the
   5-hour usage limit.
   *Options:*
   - **(a)** Eleven: W1 mouse 1440, W2 touch 375, W3 keyboard, W4 the personas Alex and Sam, and the seven lenses
     L1–L7.
   - **(b)** Twelve: (a) plus W5, a touch walk at 320×568 through T01–T12.
   - **(c)** Seven: one mouse-and-keyboard walk, the touch walk, the personas walk, and four merged lenses
     (hierarchy with consistency, affordance with states, accessibility, copy with IA).

   *Recommendation:* (a). It keeps the severity mix comparable with C82's for "mostly S3", and the 320 run already
   puts 320 in front of every lens. (b) adds one session. (c) halves the cost but merges lenses, and protocol §2
   says an auditor that sees another lens converges on it.

   *Answer (owner decision, 2026-12-05, "all recommended"):* **(a)**: eleven auditors: W1–W4 and the seven lenses L1–L7.
3. **Resolved (owner decision, 2026-12-05): (a).** **Re-approve the detached daemons.** *Context:* the exception to the foreground-only rule was approved for Slice
   82 (its Q6 (a) and Q9 (a)). It covered the orchestrator's 4201, the walkers', the lens browsers' and the
   reproduction host's `env.sh` daemons. Each starts with `setsid`, stops with `quit` plus a process-group kill, and
   has its ports confirmed released before it reports.
   *Options:*
   - **(a)** The same exception, on the same terms, for this slice.
   - **(b)** No daemons: write a `session.mjs` replay driver that runs each walker step file in one foreground
     process, from a fresh seed.

   *Recommendation:* (a). It is proven, and Acceptance 1 re-proves it here. (b) loses the walker's live page between
   steps.

   *Answer (owner decision, 2026-12-05, "all recommended"):* **(a)**: Slice 82's detached-daemon exception, on the same terms, for this slice.
4. **Resolved (owner decision, 2026-12-05): (b).** **Tally: how a prior record's status is established.** *Context:* the C82 tally counted 117 open S2. Since then,
   slices closed all but the 12 open by decision, each on its Gate 2 sheet. Those closures have not been re-checked
   since, and later slices could have undone one.
   *Options:*
   - **(a)** By record, as at C82: the status comes from the closing slice's Outcome or Gate 2 answer, and a
     regression surfaces only if a fresh auditor happens to re-find it.
   - **(b)** As (a), but the orchestrator also re-verifies live at `C85` every S1/S2 record whose status changed
     since `C82` (about 120), and the 12 open by decision. S3s and older closures stay by record.
   - **(c)** Re-verify every prior S1/S2 record, Gate 1's included, whenever it closed.

   *Recommendation:* (b). This is the comb that may end the overhaul, so the count it rests on should be measured,
   not inherited. It costs about one orchestrator session, like C82's step 4b. (c) roughly doubles that, for
   closures that two combs' worth of auditors have already walked past.

   *Answer (owner decision, 2026-12-05, "all recommended"):* **(b)**: prior records keep their status by record, and the orchestrator also re-verifies live at `C85` every S1/S2 record whose status changed since `C82`, and the 12 open by decision.
5. **Resolved (owner decision, 2026-12-05): (b).** **Tally: does a fresh finding of an already-accepted defect count again?** *Context:* the stop-rule decision
   counts "records", including the 12 open by decision (the prototype scaffolding, TH12). C82 counted a fresh
   finding and the older record it matched as two records, so a fresh auditor who re-finds the development
   panel's scaffolding adds a record. With 12 already open, three such findings break "fewer than 15" on their
   own.
   *Options:*
   - **(a)** Count records exactly as C82 did. A still-open match to an open-by-decision record adds to the count.
   - **(b)** A fresh finding whose admitted match is a record **open by decision** joins that record and is not
     counted again. Every other admitted S2 counts as at C82, regression and still-open matches included.
   - **(c)** Count distinct defects throughout. Any still-open match joins its older record.

   *Recommendation:* (b). The owner has already accepted those defects by decision, and re-finding them is not new
   evidence against the stop rule. Every other count keeps C82's method. The digest shows the (a) number beside
   it, so nothing is hidden. (b) and (c) change how the stop-threshold decision counts, so either becomes a dated
   amendment to that entry in the `<plan-accept>` commit, with a dated note under protocol §8, not only a line in
   this plan.

   *Answer (owner decision, 2026-12-05, "all recommended"):* **(b)**: a fresh finding whose admitted match is a record open by decision joins that record and is not counted again; every other admitted S2 counts as at C82. Recorded as a dated amendment to the stop-threshold decision and a dated note under protocol §8 in `<plan-accept>`.
6. **Resolved (owner decision, 2026-12-05): (a).** **Tally: what "mostly S3" means.** *Context:* §8 asks that "a fresh comb produces mostly S3". C82 read it as more
   than half of the admitted comb findings: 60 of 145 (41.4%), so it failed.
   *Options:*
   - **(a)** More than half of admitted C85 findings are S3, comb-list records excluded, as C82 read it.
   - **(b)** As (a), but findings that join an open-by-decision record (Q5 (b)) are left out of the denominator.
   - **(c)** A stricter share the owner names, such as two thirds.

   *Recommendation:* (a). It is C82's reading, and it is simple to check. The digest also reports (b)'s number.
   (b) or (c) would be a dated amendment to the stop-threshold entry, as in Q5.

   *Answer (owner decision, 2026-12-05, "all recommended"):* **(a)**: more than half of the admitted C85 findings are S3, comb-list records excluded, as C82 read it; the digest also reports (b)'s number.
7. **Resolved (owner decision, 2026-12-05): (a).** **Fix policy and the comb list.** *Context:* C82 fixed nothing and routed everything at Gate 3 (its Q2 (c) and
   Q3 (b)). The umbrella's §8 comb list holds two items: the Reflections page's padding, and phone rows with a tool
   after `a62c4e3`.
   *Options:*
   - **(a)** Record only. The orchestrator re-verifies the two items and files them as `C85-CL-01`/`-02`, and Gate 3
     routes them, with every new S1 and S2, to one follow-on (Slice 85.1).
   - **(b)** As (a), but fix a new core-task S1 inside this slice before Gate 3.
   - **(c)** Give the two items to the auditors to look at. This breaks their isolation: the items describe an
     earlier finding.

   *Recommendation:* (a). The evidence stays at one commit, and Gate 3 orders all the fixes together. Any new S1
   that blocks a core task goes first in 85.1.

   *Answer (owner decision, 2026-12-05, "all recommended"):* **(a)**: record only; the two comb-list items are re-verified and filed as `C85-CL-01`/`-02`, and Gate 3 routes them with every new S1 and S2 to one follow-on (Slice 85.1).
8. **Resolved (owner decision, 2026-12-07, at Gate 3): (b).** **Gate 3: when and in what form.** *Context:* §8 holds Gate 3 "if the direction needs amending". Routing and the
   stop-rule verdict need the owner anyway. C82's Gate 3 was local files (`gate3.md` plus a contact sheet under the
   git-ignored `ux-output/`), which this cloud container cannot show the owner directly.
   *Options:*
   - **(a)** Always held after step 5, as local files only, as at C82.
   - **(b)** Always held after step 5. `gate3.md` is committed, and the digest, the tally, the contact sheet and the
     S1/S2 crops are also published as a private page.
   - **(c)** Held only if the stop rule fails or a direction amendment is proposed.

   *Recommendation:* (b). The owner can open it from anywhere, and the page stays private. (c) would close the
   overhaul without the owner looking.

   *Answer (owner decision, 2026-12-07, Gate 3 decision 7, "go with recommended"):* **(b)**: Gate 3 was held after step 5, `gate3.md` is committed, and the digest, tally and crops were also shown to the owner as a private page ([A targeted close-out follows Slice 85.1](../../decisions/2026-12-targeted-close-out-after-85-1.md)).
9. **Resolved (owner decision, 2026-12-07, at Gate 3): (b).** **What follows the tally.** It blocks nothing before step 5. *Context:* if the tally holds all four conditions,
   protocol §8 closes the umbrella with an Outcome linking the baseline and final contact sheets. The Gate 0
   baseline is the private ChatGPT Site, which can be linked but only edited from Codex. If the tally fails (likely:
   with 12 open by decision, three new S2s are enough), Gate 3 routes the failures.
   *Options:*
   - **(a)** **Holds:** step 7 writes the umbrella's Outcome and completes it. **Fails:** route to Slice 85.1, then
     run another full fresh comb after 85.1.
   - **(b)** **Holds:** as (a). **Fails:** route to 85.1. After 85.1's Gate 2, run a *targeted* close-out: re-capture,
     the core tasks, the axe tally, and live re-verification of the routed records. This comb's severity mix
     stands for "mostly S3" if it held here. Close the umbrella if the rest holds.
   - **(c)** Decide at Gate 3, with the numbers in hand.

   *Recommendation:* (b) if this comb is mostly S3, and (a) if it is not. A third full comb finding mostly S3 again
   adds little, while a comb that still finds mostly S2 shows the overhaul is not done.

   *Answer (owner decision, 2026-12-07, Gate 3 decision 8, "go with recommended"):* **(b)**: the tally failed and the comb is mostly S3 (188 of 216), so the failures go to Slice 85.1, and after its Gate 2 a targeted close-out runs (a re-capture, the core tasks, the axe tally and a live re-check of the routed records); this comb's severity mix stands, and the umbrella closes if the rest holds ([A targeted close-out follows Slice 85.1](../../decisions/2026-12-targeted-close-out-after-85-1.md)).

## Revisions

- **Draft (2026-12-05):** first draft, modelled on Slice 82's plan and fitted to slices 82.1–84, PR #14 and 81.1.
- **Round 1 (2026-12-05), a self-review, not a subagent review.** The planning worker had no tool to start a fresh
  reviewer subagent, so it reviewed the plan itself against AGENTS.md §3 Step 2's list. It checked each cited fact
  against the repository: `capture.ts:25-29,174` (the 320 run and `wordBreaks`); `agent-connections-verification.ts:42,56`
  (the setup and Revoke surfaces exist to borrow); `build-comb.mjs:280` (open by decision is keyed on TH12); the
  rig ports in use (4241–4261 and 4341–4361, so 4262/4362 is free); `ss` missing and `lsof` present in this container;
  the C82 captures absent here; 153 decision headings with no id; and `comb.test.mjs` at 81 passing. It found 4
  substantive problems, all fixed:
  - The Q5 counting rule was keyed on "open by decision" loosely. The test now reads the ledger status
    `open-by-decision`, because the tooling's TH12 flag does not identify the 12 records (five are Gate 1 ids).
  - 82.4 was said to have records in the ledger. It closed none.
  - "PR #14's thirteen records" disagreed with 81.1's own count of 14. The plan now cites 81.1's Gate 2 acceptance.
  - Acceptance 1 pinned "81 pass", which the new tests would change. It now says every test that passes today
    still passes.
- **Round 2 (2026-12-05), self-review:** re-read the whole plan against the same list and the Slice 82 record. It
  found **no substantive findings**. Minor points were kept as they are:
  - the decision titles in `decisions.md` can hint at a fixed defect, as at C82, and the attestation and spot check
    remain the guard;
  - a `closed` ledger entry resting on a Gate 2 answer in a State header needs the word "answer" on the cited line,
    as `build-comb.mjs` checks today, and step 4a picks lines that carry it.

  **Disclosed limit:** neither round was a fresh-context subagent, which AGENTS.md §3 Step 2 asks for. Before the
  owner accepts the plan, one cold subagent review round should run from a session that can start one.
- **Round 3 (2026-12-05), a cold subagent review** (fresh context; read AGENTS.md §3, protocol §7, §8 and the
  Appendix, the umbrella, Slice 82's record, the `comb-82/` briefs and tooling, and `apps/e2e/ux/`). It ran
  `harness.test.mjs` (10/10) and `comb.test.mjs` (81/81), listed every listening port (none of 4201, 4262, 4320–4327,
  4362 or 5320–5327 is taken, and no rig file names 4262 or 4362), and launched Chromium the way `walkd.mjs` does.
  It found 11 substantive problems, all fixed:
  - *Cannot work as written:* a bare `chromium.launch()` fails in this container (the pinned headless shell
    `-1234` is missing; `/opt/pw-browsers` holds `-1243`), so every probe, walker, lens browser and the reproduction
    host would fail at 0a, `report.ts` would exit non-zero, and `playwright test --config ux/slice85.config.ts`
    fails the same way. Added `UX_CHROMIUM` to `walkd.mjs` and `report.ts`, the git-ignored
    `.local-slice85.config.ts` wrapper, the exports in Acceptance 1 and the briefs, and the concrete commands.
  - *Isolation leak:* `decisions.md` with all 153 titles would name the earlier comb ("Comb routes and priority
    after Gate 3"), its follow-on ("… in Slice 82.1") and the stop threshold, and Acceptance 4's grep (`C82-`,
    `comb-82`) caught none of them. The three process entries are now left out (150 titles), and the grep also
    checks bare `C82`, `Slice 82` and the three file names.
  - *Isolation leak:* subagents here can read the project's memory, which holds notes on earlier defects. The memory
    tools are now forbidden reading, and every attestation says none was called.
  - *Wrong claim:* `env.sh` does not begin with `rm -rf`; the briefs' start command does (`comb-82/briefs/common.md`
    § 4). Reworded.
  - *Cannot work as written:* "the `C85` contact sheet and its 320 companion": `report.ts`'s overview ids are 1440
    and 375 cells, so a 320 contact sheet would be empty. The 320 run is shown through its `index.html`, and
    Acceptance 3 and 8 name it.
  - *§8 stop condition (core tasks):* T11 and T12 have no Gate 0 baseline, and the plan gave no rule for their
    verdict. They are now judged on completion and dead ends, and a count above Slice 81.1's goes to Gate 3 as a
    regression. A test row covers it.
  - *§8 stop condition (axe):* C82's `axe.json` counted the matrix only. The criterion now covers the matrix, the
    320 run and the ten surfaces, each on its own line; a test row covers it, and that contrast never moves a verdict.
  - *Decision log:* Q5 (b) or (c), and Q6 (b) or (c), change how an existing decision counts, but the change list
    wrote decisions only at step 7. They now amend the stop-threshold entry in the `<plan-accept>` commit.
  - *Sequencing:* `C85` is committed before any capture, so a surface or task that breaks afterwards would force a
    new commit and a full re-capture. Step 0b now dry-runs a smoke capture, the tasks and every surface group on the
    uncommitted rig first.
  - *Concrete commands:* the 320 run, the tasks and the surfaces had no command; Acceptance 2 and 3 now give them,
    and `--comb 84` must fail rather than fall back to 82.
  - *Ports:* the lens browsers' pairs are now assigned (L3 and L5 on 4326, L4 and L7 on 4327), and the fallback port
    probe tries `localhost` as well, since `static.mjs` listens on `[::1]`.

  Minor, also fixed: "Gate 3 sits between steps 5 and 6" now says step 6 is Gate 3, and the Build list puts 4a before
  4b. **Open questions:** lettering and recommendations unchanged; Q5 and Q6 say that a non-(a) answer amends the
  stop-threshold entry. The reviewer considered and kept as they are: T08's and T10's baseline titles in
  `decisions.md` (a walk can contradict them; T10's title names Slice 83); `index.html` in `<C85>/` showing the Gate 0
  task table to lenses, as at C82; and the plan's choice to run step 0b in the cloud, since each command is under
  ten minutes and the walkers use the same Chromium.
- **Round 4 (2026-12-05), a cold subagent review** (fresh context; read AGENTS.md §3, protocol §7, §8 and the
  Appendix, the umbrella, Slice 82's record, `git diff 849be04 5a9a5af`, the `comb-82/` briefs and tooling, `walkd.mjs`,
  `walk.mjs`, `env.sh`, `report.ts`, `capture.ts`, `comb-verification.ts` and the existing `.local-*.config.ts`
  wrappers). It ran round 3's isolation grep over today's 153 decision titles (only the three process entries hit)
  and over `comb-82/briefs/`, and checked `/opt/pw-browsers`, `lsof`, the `ux-output/` folders and the repro scripts
  (none launches Chromium itself). It confirmed the round 3 changes it was asked about: the `.local-` wrapper matches
  Slices 83 and 84 (81.1's was `.local-rig.config.ts`) and keeps `slice85.config.ts`'s env side effects; the lens
  pairs never overlap (L3 and L4 in the first batch, L5 and L7 in the second); T11 and T12 have no Gate 0 entry and
  81.1 record line 85 gives 1 and 1; the dry run's output lands in the pre-`C85` folder as stated. It found 8
  substantive problems, all fixed:
  - *Cannot work as written:* `t12-setup.js` is not path-free. Its usage comment names
    `comb-82/briefs/t12-setup.js`, so an unchanged copy fails Acceptance 4's grep. The copy now names its own path.
  - *Isolation:* the plan's forbidden-reading list names `comb-82/`; a brief that copied it would fail the grep and
    point the auditor at the earlier comb. The briefs now word the list by what is allowed and by kind, and
    `decisions.md`'s header gives only a count. The grep also covers `walk/*.mjs` and `env.sh`, which auditors may
    read and step 0a edits.
  - *Isolation:* forbidding the memory tools does not stop memory placed in a subagent's context at start (the
    project's memory index mentions an earlier wrapping defect). The brief now tells the auditor to set such content
    aside, the attestation says whether any was there, and this is disclosed as a limit the spot check guards.
  - *Contradiction:* the Do-not line forbade the browser path in any tracked file, while the briefs, this plan and
    `testing/how.md` must name it. It now covers tracked rig code only.
  - *Wrong rule:* "a record that no longer holds becomes `open-unrouted`" would reopen an open-by-decision record
    whose defect had gone, and Acceptance 6 (`verdict`) and the test (`reverified.status`) disagreed on the field.
    `reverified.verdict` is now `holds`, `regressed` or `gone`: only `regressed` reopens; `gone` keeps the status,
    since `closed` must cite an Outcome or answer, and goes to `gate3.md`. The test row and Acceptance 6 match.
  - *Sequencing:* the step protocol hands off with a commit, but any commit between `C85` and the last capture moves
    the output folder (`git rev-parse HEAD` in `capture.ts` and `comb-verification.ts`; `UX_BEFORE` is not a safe
    override, because it switches `capture.ts` to its pre-tree path). A 0b handoff now commits nothing in that window.
  - *Unstated dependency:* `ux-output/` is git-ignored and local, and steps 0b–5 read it. The plan now says every
    one of those steps runs in this container, why that departs from the owner's standing choice to send matrix
    captures to the Mac mini, and what happens if the captures are lost.
  - *Decision log:* the stop rule's earlier amendments (Slice 70 Gate 3, Slice 83 Gate 2) each added a dated note
    under protocol §8, but a Q5 or Q6 amendment changed only the decision entry. The `<plan-accept>` commit now adds
    the note too, and a new Acceptance 0 checks both.

  Minor, also fixed: `decisions.md` is generated from the entries present at 0c, so a process entry added by then is
  left out the same way; `axe.json`'s three sets name their raw sources (`comb/surfaces.json` frames for the
  surfaces); `build-comb.mjs`'s per-comb description carries the capture commit `--evidence` needs; and a task that
  does not complete fails the core-task criterion, in the test row. **Open questions:** lettering and
  recommendations unchanged; Q5 now names the §8 note beside the amendment.
- **Round 5 (2026-12-05), a cold subagent review** (fresh context; read AGENTS.md §3, protocol §8 and the
  Appendix, the plan, and `git diff 5a9a5af 7af29a8`, then checked round 4's changes against `build-comb.mjs`
  (`LEDGER_STATUSES`, `ledger-vocabulary`, `computeTally`), `capture.ts`, `comb-verification.ts`,
  `slice82.config.ts`, `static.mjs`, `docs/decisions/README.md`, the `ux-output/` folder dates, free disk, and the
  project's memory note on long runs). It ran Acceptance 4's grep over today's `walk/*.mjs` and `env.sh` (clean) and
  over `comb-82/briefs/` (every hit is a path, commit or id the re-issue replaces). It confirmed: the three
  `verdict` values fit the six-status ledger, and only `regressed` moves the count; `capture.ts` and
  `comb-verification.ts` name their folder by `git rev-parse HEAD`; `ux-output/` holds folders from 2026-12-01 on and
  54 GB is free; Acceptance 0's note matches how Slices 70 and 83 amended §8; the walk files carry no forbidden name.
  It found 4 substantive problems, all fixed:
  - *Check too weak:* the HEAD check does not catch a dirty tree, and `capture.ts` photographs the working tree
    (`capturedWorkingTree: true`). Before each capture command and on resuming, `git status --porcelain` must list
    only this plan file, and the dist must be the `C85` build. Acceptance 2 now checks every output's `commit` and
    records the clean-tree check.
  - *Unstated assumption:* steps 0c–4b walk and reproduce live "at `C85`" after HEAD has moved (core tasks, briefs and
    findings are committed). A new *Live steps after `C85`* rule makes each begin with a product-tree diff against
    `C85` (the host runs from source) and serve the `C85` dist, never a rebuild.
  - *Unverifiable at that point:* Acceptance 0 checked `computeTally`'s citation at `<plan-accept>`, before step 0a
    writes `computeTally`. The citation check moves to Acceptance 1, and Acceptance 0 adds the README's *amended*
    mark, as `docs/decisions/README.md` asks of an amendment.
  - *Rule mismatch:* the prose made a `regressed` entry `open-unrouted`, but the test and Acceptance 6 allowed any
    open status, and nothing rejected `gone` on a closed entry. Both now say `open-unrouted` and reject that `gone`.

  Minor, also fixed: the tally shows beside each open S2 total how many of its records a re-check found `gone`, since
  they still count; the spot check also covers findings that echo a defect the project's memory describes, for an
  auditor whose attestation says memory was in its context; and the Open questions preamble now puts the Mac mini
  departure in front of the owner, since memory records matrix captures among the runs the owner sends to the Mac.
  **Open questions:** lettering and recommendations unchanged; no question added.
- **Acceptance (2026-12-05):** the owner (Tyler) answered "all recommended" at 21:29Z. Q1 (a), Q2 (a), Q3 (a),
  Q4 (b), Q5 (b), Q6 (a) and Q7 (a) are resolved; Q8 and Q9 stay open until Gate 3 at the latest; the cloud
  re-capture is accepted (told, no objection). Places changed: the State header; § Build (what changed, what is
  new, the ledger, the comb list and the tally lines cite the answers); § Done when; § Do not (Q3 (a)); § Scope
  check (Q1 (a)); Acceptance 0, 1 and 6 (Q5 (b), Q4 (b)); § Capture scope (*One machine* accepted); § Severity and
  routing rule (Q7 (a)); the decision and protocol rows of the change list; the test row for Q6. Under Q5 (b) the same
  commit amends [the stop-threshold decision](../../decisions/2026-11-overhaul-s2-stop-threshold.md), marks it
  *amended* in the decision index, and adds a dated note under protocol §8. Outside the plan: the umbrella's
  handoff line and `goals.md`'s "Now" line.
- **Step 7 (2026-12-07):** recorded the owner's eight Gate 3 answers ("go with recommended", 05:21Z): the routing to
  Slice 85.1 with W3-006 first, the S3 siblings and five clusters riding along, severities as filed, the three gone
  records closed, the 320 More menu checked in 85.1, the section tool opacity raised in the product and the Design
  Lab, Q8 (b) and Q9 (b). Added two indexed decisions and three dated amendments, a protocol §8 note, and the
  `build-comb.mjs` rule that lets an accepted answer close a gone record (test first). Updated the ledger, themes,
  comb list and tally (open S2 35), the umbrella's handoff and 85.1 planning brief, and goals.

<!-- ───────────── Written before roadmap.mjs complete ───────────── -->

## Outcome

The second protocol §8 comb recaptured the build at `C85` (`7488a644c91976dc9d4a0780c28496c2f14cbe09`): 194/194
matrix cells, the 42-cell 320 run, ten runtime surfaces (24 frames) and T01–T12, all at one commit. Eleven cold
auditors (four walks and seven lenses) filed 216 findings. All were admitted: 215 reproduced and one reproduced
partly. There were no S1s, 28 S2s (23 distinct defects) and 188 S3s. Classified against the ledger of 462 prior
records, they are 106 new, 74 still open, 11 regressions and 25 introduced since C82. The live re-check of 128 prior
records found none regressed and three gone. The [Gate 3 digest](../70-ui-ux/comb-85/gate3.md) holds the themes
(TH01–TH17, two new), the routing and the evidence crops.

The stop rule does not hold. No S1 and mostly S3 (188 of 216, 87%) hold. Three criteria fail:

- **Open S2.** 38 at the gate, 35 after Gate 3 closed the three gone records, against fewer than 15.
- **Core tasks.** The scripted run equals Slice 81.1's counts, but W3's keyboard walk met a dead end in T07
  (C85-W3-006).
- **Axe.** One serious `color-contrast` result in the Design Lab's specimen, in both themes at 375 and in light at
  320. The runtime surfaces have none.

The owner (Tyler) passed Gate 3 on 2026-12-07 with "go with recommended". Slice 85.1 takes the 26 C85 S2 records
(22 defects) and C85-CL-01, with W3-006 first. Sixty-two S3 siblings and recent-cluster records ride along, and
C85-L5-002 joins them. Severities stay as filed. L6-001, L7-013 and L6-023 are closed, which leaves 9 records open by
decision. 85.1 also checks the 320 More menu (`note-2026-12-06-001`). It raises the at-rest section tool opacity in
the product and in the Lab's specimen. After 85.1's Gate 2, a targeted close-out replaces a third full comb (Q9 (b)).
It covers a re-capture, the core tasks, the axe tally and a live re-check of the routed records. This comb's
severity mix stands, and the umbrella closes if the rest holds. Gate 3 was held as `gate3.md` plus a private page
(Q8 (b)).

The decision log has two new entries,
[the second comb's routes](../../decisions/2026-12-second-comb-routes-to-85-1.md) and
[the targeted close-out](../../decisions/2026-12-targeted-close-out-after-85-1.md). It also has dated amendments to
[prototype scaffolding](../../decisions/2026-10-prototype-scaffolding-stays-for-now.md),
[the S2 stop threshold](../../decisions/2026-11-overhaul-s2-stop-threshold.md) and
[section chrome is quiet at rest](../../decisions/2026-10-section-chrome-is-quiet-at-rest.md). The protocol §8 guide
has a dated note. The 85.1 planning brief is in the
[umbrella](../completed/70-ui-ux-overhaul.md#slice-851-comb-fixes--planning-brief). No `planned/` file was created,
on the orchestrator's instruction.

Operating notes for the next comb or close-out:

- The 5-hour usage limit cut off L1–L4 once, and each was resumed in its own context.
- Every daemon ran under the detached lifecycle, and its ports were confirmed released after each step.
- No auditor had memory content in its context or called a memory tool.
- In this container every browser job needs `UX_CHROMIUM=/opt/pw-browsers/chromium`. Daemons start from a script
  file, since a one-shot `&&` chain backgrounded with `&` loses its `cd` and variables.

The step-by-step evidence is in the State record above. The only product-tree change since the plan's acceptance
is `CURRENT_SLICE = 85`. The initial bundle measured at `C85` is 966.68 kB, under the unchanged 1,150 kB ceiling.
