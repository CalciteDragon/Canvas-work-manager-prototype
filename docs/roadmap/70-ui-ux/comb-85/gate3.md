# Slice 85 Gate 3

The owner passed Gate 3 on 2026-12-07 and took every recommendation (see [Gate 3 answers](#gate-3-answers)).
The digest below is unchanged from the gate. Everything below was measured at `C85`
(`7488a644c91976dc9d4a0780c28496c2f14cbe09`). Under `apps/e2e`, the contact sheet is
`ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/contact-sheet.html`, and the 320 run's index is
`ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09-w320/index.html`. Its heading still says "Gate 0"
because that is the reporter's heading. Both folders are git-ignored, so they exist only in this
container. The machine-checked files are [core tasks](core-tasks.json), [themes](themes.json),
[stop-rule tally](tally.json), [axe digest](axe.json), [ledger](ledger.json),
[comb list](comb-list.json) and [reproduction verdicts](reproduction.json), which also carries the
classifications. `build-comb.mjs --comb 85` regenerates `tally.json` from them.

**The stop rule does not hold.** Three of the five criteria fail: open S2, core tasks (a walker's
dead end in T07) and axe (the Design Lab). "No S1" and "mostly S3" hold.

## Findings digest

Eleven new auditors filed 216 findings. Every one was admitted at step 4b: 215 reproduced, and one
(C85-W3-007) reproduced partly. There are no S1 findings. Severity is as each auditor filed it. Each
finding is classified against the ledger:

- *still open*: it matches a prior record the ledger marks open;
- *regression*: it matches a closed prior record, and its `classificationNote` says which part
  stands;
- *introduced*: the surface or behaviour did not exist at C82;
- *new*: no prior record covers it.

| Admitted | New | Still open | Regression | Introduced | Total |
|---|---:|---:|---:|---:|---:|
| S1 | 0 | 0 | 0 | 0 | 0 |
| S2 | 15 | 8 | 3 | 2 | 28 |
| S3 | 91 | 66 | 8 | 23 | 188 |
| All | 106 | 74 | 11 | 25 | 216 |

- **The S2 records.** The 28 S2 records describe 23 distinct defects. Five pairs are one defect
  each: L2-001/L6-004, L3-011/L6-006, L1-014/L7-001, W1-014/W2-007 and L6-001/L7-004 (all
  `C85-`).
- **Records that join an open-by-decision record (Q5 (b)).** Two of the S2 records match records
  that are open by decision: C85-L6-001 joins C82-L6-016, and C85-L7-004 joins C82-L7-005 (the
  Calendar and Search placeholders). Neither is counted again.
- **Regressions.** Most of the 11 regressions are the part of a closed record that its closing slice
  left standing, not a fix that came undone:
  - L3-004's Undo still hides what it will reverse (C85-L3-001);
  - L1-023's toast still covers section controls;
  - L4-020's empty dashboard still shows seven empty widgets under the new prompt;
  - L1-014's phone header puts the h1 fourth again, after 81.1 reworked the header;
  - L7-016 and L7-009 each have a residue.

  The step 4a live re-checks found no closed S1/S2 record regressed.
- **What was introduced since C82.** The *introduced* findings cluster on surfaces added since then:
  - Slice 83's agent setup step;
  - 82.1's exact-task arrival, with its "Linked" chip;
  - the visible Section/Shortcut choice;
  - the touch tool labels required by the C82 Gate 3 section-chrome answer;
  - 82.2's busy names on the history buttons;
  - 81.1's Archive and phone rows.
- **Auditor attestations.** No auditor had memory content in its context, and none called a memory
  tool. The memory spot check was not needed for any of them.

## Re-prioritised themes

Each theme's priority is the highest open severity among its open prior records and its C85
findings. The open S2 total counts open prior S2 records plus C85 S2 records, without the two joined
records.

| Theme | Priority | C85 S2 | C85 S3 | Open prior | Open S2 |
|---|---|---:|---:|---:|---:|
| TH01 Surfaces, spacing and alignment have no system | S2 | 1 | 10 | 10 | 1 |
| TH02 Colour alone carries state, and states collide | S2 | 2 | 12 | 9 | 2 |
| TH03 The token set stops short | none | 0 | 0 | 0 | 0 |
| TH04 No shared control primitives (reopened: two Edit sizes, two secondary styles, two dialog title sizes, filled vs outline remove glyphs) | S3 | 0 | 5 | 0 | 0 |
| TH05 No action hierarchy | S2 | 1 | 10 | 5 | 1 |
| TH06 Overlays and focus do not follow the user | S2 | 4 | 9 | 5 | 4 |
| TH07 Feedback is detached from the action | S3 | 0 | 8 | 0 | 0 |
| TH08 Section chrome is hidden yet heavy | S2 | 1 | 6 | 5 | 1 |
| TH09 The same object takes many shapes | S3 | 0 | 27 | 6 | 0 |
| TH10 Empty, loading, error and archived states are accidental | S2 | 4 | 7 | 5 | 4 |
| TH11 Two navigation trees and no single "you are here" | S2 | 4 | 6 | 8 | 4 |
| TH12 Prototype scaffolding inside the product | S2 | 2 | 13 | 31 | 12 |
| TH13 Narrow and touch layouts are squeezed desktop | S2 | 2 | 6 | 1 | 2 |
| TH14 System vocabulary leaks into the interface | S2 | 1 | 48 | 43 | 1 |
| TH15 Task-flow defaults work against the user | S2 | 3 | 9 | 7 | 3 |
| TH16 Agent connection copy speaks to developers and contradicts its own layout (new) | S3 | 0 | 9 | 0 | 0 |
| TH17 Progress says two different numbers (new) | S2 | 3 | 3 | 0 | 3 |

TH12's 12 open S2 records are the 12 open by decision. Three of them were found `gone` on a live
re-check (Decision 4).

## Proposed routing

The routing follows Q7 (a): every admitted S2 and the open comb-list record go to one follow-on,
**Slice 85.1**. The two joined records stay open by decision. W3-006 goes first because it is the
only finding behind a core-task dead end. The S3 records in the last column are siblings that share
the fix. They ride along only if the owner picks them (Decision 2).

| # | Defect | S2 records (`C85-`) | S3 siblings (`C85-`) |
|---:|---|---|---|
| 1 | Shortcut list: Tab and Shift+Tab leave the sources for Section and Cancel (T07 dead end) | W3-006 | W3-007 |
| 2 | Closing the Pages popover by clicking or tapping outside also acts on what lies beneath; the canvas jumps 24 px | W1-014, W2-007 | W2-008, L3-016, W4-009, L5-006 |
| 3 | The task drawer dims the page but is not modal at desktop width | L5-001 | none |
| 4 | The sticky add-task bar covers the first row | W2-004 | L1-021, L2-028 |
| 5 | The dashboard grid is a ragged left column | L1-001 | L1-002 |
| 6 | The empty dashboard is a page of empty widgets | L1-004 | L4-013 |
| 7 | High-priority and overdue row edges are the same red | L1-005 | W1-010 |
| 8 | Phone section chrome (labelled tools, blue Add section) outweighs content. This came from the C82 Gate 3 touch rule, so the fix must keep a readable way to identify the tools | L1-006 | W2-012, L2-031, W2-011 |
| 9 | Phone header: the h1 is the fourth row | L1-007 | L6-030 |
| 10 | Archive items are flat stacks with no hierarchy | L1-013 | L5-004, L2-026 |
| 11 | Tree indentation stops after Level 2 | L1-014, L7-001 | L1-015 |
| 12 | The unlabelled "All projects" chevron swaps the sidebar | L7-002 | L3-004 |
| 13 | Reflections lives in two places, and the journal mislabels where entries live | L7-003 | L6-021 |
| 14 | Home's progress disagrees with the project's own figure | L2-001, L6-004 | none |
| 15 | Progress formula controls: two numbers at rest, a weak selected state | L3-013 | L1-011, L4-008, L6-023 |
| 16 | The sidebar pencil means "Rename" elsewhere | L2-008 | W1-005, L3-003, L6-032, L7-006 |
| 17 | Undo hides what it reverses (only an icon on a phone) | L3-001 | L3-002, L5-007, L6-028 |
| 18 | The task title does not look tappable | L3-010 | none |
| 19 | The drawer's description and status read as editable but are not | L3-011, L6-006 | L1-025 |
| 20 | Project load failure names nothing and loses the place | L4-001 | L4-002, L2-025 |
| 21 | A refusal reads as a transient failure | L4-003 | none |
| 22 | Date fields read month first beside "18 Sep 2026" | L6-005 | W1-009, W2-006, W3-003, L1-023, L2-005 |
| CL | Comb list item 1: the Reflections page pads 12 px inside the track (Q7 (a), settled) | C85-CL-01 (S3) | L1-012, L2-019 |

Two records stay **open by decision**: C85-L6-001 and C85-L7-004, which joined C82-L6-016 and
C82-L7-005. Neither is routed unless the owner reopens the scaffolding decision.

## §8 stop-rule results

| Criterion | C85 result |
|---|---|
| No S1 | **Holds.** No admitted S1, no open prior S1 and no comb-list S1. |
| Fewer than 15 open S2 | **Fails: 38.** That is the 12 open by decision plus 26 C85 S2 records. Under Q5 (b) the two records that joined an open-by-decision record are not counted again; without that rule the count is 40. Three of the 12 open by decision were `gone` on re-check. Closing them (Decision 4) gives 35, which still fails. |
| Every task at or below baseline, zero dead ends | **Fails, on one walk dead end.** The scripted core-task run holds: every task equals Slice 81.1's count, T08's 4 against 3 is the accepted exception, T10 is at its decided 3 clicks, and T11 and T12 are at 1 (no regression). But W3's keyboard walk recorded a dead end in T07 (C85-W3-006, reproduced), so the tally's new `walkDeadEnds` line fails the criterion. |
| Zero serious or critical axe, all three sets, both themes | **Fails, on the Design Lab only.** In the matrix, `prototype-design-light-375` and `prototype-design-dark-375` each have one serious `color-contrast` violation (26 nodes of `.tool__word` at 3.64:1 and 3.56:1). In the 320 run, `prototype-design-light-320` has the same. The runtime surfaces have 0 serious or critical results in 24 frames. The same nodes were already in Slice 81.1's capture. |
| Fresh comb mostly S3 (Q6 (a)) | **Holds: 188 of 216 (87.0%).** Q6 (b)'s number, without the 12 records that joined an open-by-decision record, is 178 of 204. |

Under Slice 82's Q8 (a), contrast evidence is reported outside the stop rule:

- **Axe could not decide colour contrast everywhere.** Axe left `color-contrast` incomplete on
  194/194 matrix cells, 42/42 cells in the 320 run and 24/24 surface frames.
- **L5's measurements.** L5 measured 210 pairs in both themes. Only two fail, both non-text: the
  section tool icon at rest, at 2.48:1 and 2.59:1 against 3:1 (C85-L5-002, still open as
  C82-W2-003).
- **Lesser axe violations.** Outside the Design Lab, the moderate and minor axe violations are all on
  scaffolding pages: landmarks, heading order and `aria-allowed-role`.

### Core tasks

| Task | Title | Clicks | Keys | Gate 0 baseline | Slice 81.1 | Dead ends (scripted) |
|---|---|---:|---:|---:|---:|---:|
| T01 | Create a root project | 2 | 16 | 3 | 2 | 0 |
| T02 | Create a workstream under Kitchen | 3 | 19 | 3 | 3 | 0 |
| T03 | Add a Task List and complete two tasks | 10 | 38 | 10 | 10 | 0 |
| T04 | Find an overdue task and reschedule it | 1 | 0 | 1 | 1 | 0 |
| T05 | Remove a section and undo removal | 2 | 0 | 2 | 2 | 0 |
| T06 | Edit and save Markdown | 2 | 16 | 2 | 2 | 0 |
| T07 | Place a shortcut on Work | 3 | 0 | 3 | 3 | 0 (W3's walk: 1) |
| T08 | Hide and re-enable Reflections | 4 | 0 | 3 (4 accepted) | 4 | 0 |
| T09 | Restore an archived item | 1 | 0 | 1 | 1 | 0 |
| T10 | Inspect permissions and connect an agent | 3 | 3 | 3 (decided) | 3 | 0 |
| T11 | Open an overdue task from the dashboard | 1 | 0 | none | 1 | 0 |
| T12 | Recover a section after a failed read | 1 | 0 | none | 1 | 0 |

Neither T11 nor T12 is above its Slice 81.1 count, so there is no regression to route.

## Ledger and comb list since C82

The ledger holds 462 prior records: 296 from Gate 1, 145 from C82 and C82-CL-02…22.

- **Status at C85.** 327 are closed, 102 open-unrouted (all S3), 31 open by decision (12 of them
  S2) and 2 advanced.
- **Live re-checks (Q4 (b)).** 128 records were re-checked live: 125 hold, none regressed and 3 are
  `gone`. The three gone records are all open by decision and S2: **L6-001** and **L7-013** (the
  canvas layout banner, removed by PR #12) and **L6-023** (the agents page's seed advice, gone since
  Slice 83).
- **Two caveats on holds.** C82-CL-02's refusal no longer arises on its recorded path. The skip link
  of C82-L1-004 and C82-L5-001 is near-opaque.
- **Comb list.** Item 1 is **open** as C85-CL-01 (S3): the Reflections page pads 12 px inside the
  project track. Item 2 is **closed**: phone rows with a tool hold at 375 and 320.
- **Friction note.** `note-2026-12-06-001`: at 320 the header More menu opens at x 235 and is 288 px
  wide, so its items are cut mid-word ("Edit detai", "Open arc"). It fits at 375. No auditor filed
  it (Decision 5).

## Decisions for the owner

1. **Route the S2s to Slice 85.1?**
   - (a) Approve the routing table: 26 S2 records (22 defects) plus C85-CL-01 go to 85.1, with
     W3-006 first.
   - (b) As (a), but split 85.1 into two slices: layout and navigation, then copy and states.
   - (c) Move named ids elsewhere.

   *Recommend (a).*
2. **Which S3s ride along?**
   - (a) The S3 siblings in the table, plus five clusters introduced since C82:
     - the Section-mode help line (W1-006, L1-022, L3-014, L4-004, L6-015);
     - the "Linked" chip (W1-016, W2-010, W3-004, W4-002);
     - agent setup copy, TH16 (W1-015, W3-008, W4-006, L6-035, L3-023, L4-012, W4-011, L3-019,
       L6-034);
     - the toast covering controls (L1-026, L3-020, L4-011);
     - the "Undone: Removed…" wording (W1-011, W4-003).
   - (b) The table's siblings only.
   - (c) None: every S3 stays in the ledger.

   *Recommend (a).* These are cheap, and each one is a fix to something recent.
3. **Align severity where auditors split on one defect?** The splits are on dates (L6-005 S2, six
   S3), phone section chrome (L1-006 S2, W2-012 and L2-031 S3), row edges (L1-005 S2, W1-010 S3),
   the empty dashboard (L1-004 S2, L4-013 S3), progress (L3-013 S2, L1-011 and L4-008 S3), the
   placeholders (L6-001 and L7-004 S2, three S3), the pencil (L2-008 S2, four S3) and failure
   wording (L4-001 and L4-003 S2, L2-025 and L4-002 S3).
   - (a) Keep severities as filed, and route the S3 siblings with their S2 (as Decision 2).
   - (b) Raise each cluster to S2.
   - (c) Lower each cluster to S3.

   *Recommend (a).* The plan keeps auditor severity. Lowering everything (c) would still leave about
   30 open S2, so the verdict does not change.
4. **Close the three `gone` records open by decision (L6-001, L7-013, L6-023)?**
   - (a) Close them now, citing step 4a's live evidence. The count becomes 35, and 9 stay open by
     decision.
   - (b) Keep them open until 85.1 re-verifies them.

   *Recommend (a).*
5. **The 320 More menu (`note-2026-12-06-001`)?**
   - (a) 85.1 checks it alongside row 9. A finding and its severity are only recorded once that
     slice verifies it.
   - (b) Leave it in the friction log.

   *Recommend (a).*
6. **The Design Lab axe violation fails the axe criterion. What now?**
   - (a) 85.1 raises the at-rest section tool opacity, in the product (C85-L5-002, 2.48:1) and in
     the Lab's specimen together, so the scaffolding stays in scope and passes.
   - (b) Amend the stop rule so that `/prototype/*` scaffolding is outside the axe criterion
     (a dated amendment).
   - (c) Leave it failing until the scaffolding is removed.

   *Recommend (a).* The specimen reproduces a real product treatment, and fixing both closes a
   measured contrast failure.
7. **Open question 8: how Gate 3 is held.**
   - (a) Local files only.
   - (b) Held after step 5, and also published as a private page.
   - (c) Held only on failure.

   *Recommend (b).* This sheet is that page.
8. **Open question 9: what follows the tally.** The tally fails, but the comb is mostly S3 (87%).
   - (a) Run another full fresh comb after 85.1.
   - (b) Run a targeted close-out after 85.1's Gate 2: re-capture, the core tasks, the axe tally and
     a live re-check of the routed records. This comb's severity mix stands. Close the umbrella if
     the rest holds.
   - (c) Decide later.

   *Recommend (b)*, as the plan recommends for a mostly-S3 comb. Under (b) the close-out passes the
   S2 criterion only if 85.1 closes almost every routed S2: the 9 to 12 records open by decision
   leave room for at most 2 to 5 others.

## Gate 3 answers

The owner (Tyler) passed Gate 3 on 2026-12-07 at 05:21Z with "go with recommended", which takes the
recommended option of all eight decisions. The digest above stays as it was put to the owner.

1. Answer (a): the routing table is approved. Slice 85.1 takes the 26 C85 S2 records (22 defects) and C85-CL-01, with C85-W3-006, the T07 dead end, first. C85-L6-001 and C85-L7-004 stay open by decision with the records they joined. [The second comb routes its S2 records to Slice 85.1](../../../decisions/2026-12-second-comb-routes-to-85-1.md).
2. Answer (a): the table's S3 siblings and the five clusters introduced since C82 ride along with 85.1: the Section-mode help line, the "Linked" chip, the agent setup copy (TH16), the toast covering controls and the "Undone: Removed…" wording. That is 62 S3 records; every other S3 stays in the ledger. Same entry.
3. Answer (a): severities are kept as filed. The S3 siblings travel with their S2 (answer 2). Same entry.
4. Answer (a): the three `gone` records open by decision, Gate 1 L6-001, L7-013 and L6-023, are closed on step 4a's live evidence. The open S2 count becomes 35 (9 open by decision and 26 C85 S2), and 9 records stay open by decision. [Prototype scaffolding stays visible](../../../decisions/2026-10-prototype-scaffolding-stays-for-now.md), amended 2026-12-07.
5. Answer (a): Slice 85.1 checks the 320 More menu (`note-2026-12-06-001`) alongside row 9. A finding and its severity are recorded only once that slice verifies it. [The second comb routes its S2 records to Slice 85.1](../../../decisions/2026-12-second-comb-routes-to-85-1.md).
6. Answer (a): Slice 85.1 raises the at-rest opacity of the section tools in the product (C85-L5-002, 2.48:1 against 3:1) and in the Design Lab's specimen together, so the scaffolding stays inside the axe criterion and passes. C85-L5-002 rides along with 85.1. [Section chrome is quiet at rest](../../../decisions/2026-10-section-chrome-is-quiet-at-rest.md), amended 2026-12-07.
7. Answer (b) to Open question 8: Gate 3 is held after step 5, `gate3.md` is committed, and the digest, tally and crops are also shown to the owner as a private page. [A targeted close-out follows Slice 85.1](../../../decisions/2026-12-targeted-close-out-after-85-1.md).
8. Answer (b) to Open question 9: after Slice 85.1's Gate 2 a targeted close-out runs instead of a third full comb: a re-capture, the core tasks, the axe tally and a live re-check of the routed records. This comb's severity mix (188 of 216 S3) stands for "mostly S3". The umbrella closes if the rest holds. [A targeted close-out follows Slice 85.1](../../../decisions/2026-12-targeted-close-out-after-85-1.md); protocol §8 carries a dated note.

The [ledger](ledger.json) and the [comb list](comb-list.json) carry these answers: the three records are
closed on answer 4, the prior records that routed C85 records match are `open-routed` to 85.1, and comb
item 1 is routed to 85.1. [`tally.json`](tally.json), regenerated, gives open S2 **35**; the stop rule
still fails on open S2, core tasks and axe until 85.1 and the close-out.

**Amended, 2026-12-07 — Slice 85.1 splits.** The owner (Tyler) answered the Slice 85.1 plan's Open question 1 (a) on
2026-12-07 at 08:54Z ("go with recommended"): Slice 85.1 keeps the canvas, overlay and layout records, and
[Slice 85.2](../../completed/85.2-comb-fixes-navigation-words-states.md) takes navigation, words and states (14 S2
records, C85-CL-01 and 42 S3 records). The ledger's prior records follow their C85 record (`route` 85.2 for nine of
them), comb item 1 is routed to 85.2, and the targeted close-out follows 85.2's Gate 2
([routing](../../../decisions/2026-12-second-comb-routes-to-85-1.md),
[close-out](../../../decisions/2026-12-targeted-close-out-after-85-1.md), both amended). The answers above are
unchanged.

**Note, 2026-12-09 — where the prior records close.** The `open-routed` prior records above close in the targeted
close-out's own ledger state, not in this folder's `ledger.json`, which stays at C85
([close-out](../../../decisions/2026-12-targeted-close-out-after-85-1.md), amended 2026-12-09).

## Evidence crops

The crop paths are relative to `apps/e2e`, and each S2 record has one. The source frame keeps the
context. Pairs share a crop. The private Gate 3 sheet shows each routed defect with one or two
crops.

| Record | Severity | Crop | Source frame |
|---|---|---|---|
| C85-L1-001 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L1-001.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/busy-week-dashboard-light-1440.png` |
| C85-L1-004 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L1-004.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/empty-dashboard-light-1440.png` |
| C85-L1-005 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L1-005.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/busy-week-project-light-1440.png` |
| C85-L1-006 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L1-006.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/busy-week-project-light-375.png` |
| C85-L1-007 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L1-007.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/kitchen-collapsed-light-375.png` |
| C85-L1-013 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L1-013.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/archive-light-1440.png` |
| C85-L1-014 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L1-014.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/comb/tree-at-depth-light-1440.png` |
| C85-L2-001 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L2-001.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/busy-week-dashboard-light-1440.scroll-0-2.png` |
| C85-L2-008 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L2-008.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/comb/edit-project-menu-open-light-1440.png` |
| C85-L3-001 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L3-001.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/kitchen-remove-feedback-light-1440.png` |
| C85-L3-010 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L3-010.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/kitchen-collapsed-light-375.png` |
| C85-L3-011 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L3-011.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/comb/drawer-saving-saved-light-1440.png` |
| C85-L3-013 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L3-013.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/kitchen-collapsed-light-1440.png` |
| C85-L4-001 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L4-001.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/kitchen-error-light-1440.png` |
| C85-L4-003 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L4-003.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/kitchen-refused-light-1440.png` |
| C85-L5-001 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L5-001.png` | `ux-output/walk/c85-l5/003-drawer-tab-escapes.png` |
| C85-L6-001 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L6-001.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/calendar-light-1440.png` |
| C85-L6-004 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L6-004.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/busy-week-dashboard-light-1440.scroll-0-2.png` |
| C85-L6-005 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L6-005.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/kitchen-task-drawer-light-1440.png` |
| C85-L6-006 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L6-006.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/comb/drawer-saving-saved-light-1440.png` |
| C85-L7-001 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L7-001.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/comb/tree-at-depth-light-1440.png` |
| C85-L7-002 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L7-002.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/nested-projects-project-light-1440.png` |
| C85-L7-003 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L7-003.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/reflections-light-1440.png` |
| C85-L7-004 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L7-004.png` | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/calendar-light-1440.png` |
| C85-W1-014 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-W1-014.png` | `ux-output/walk/c85-w1/045-t08-02-pages.png` |
| C85-W2-004 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-W2-004.png` | `ux-output/walk/c85-w2/024-t04-open.png` |
| C85-W2-007 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-W2-007.png` | `ux-output/walk/c85-w2/044-t08-repro-open.png` |
| C85-W3-006 | S2 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-W3-006.png` | `ux-output/walk/c85-w3/041-t07-02-shortcut.png` |
