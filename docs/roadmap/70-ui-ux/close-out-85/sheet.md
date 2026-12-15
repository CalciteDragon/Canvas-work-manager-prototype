# Slice 85.3 close-out sheet

**The stop rule holds: all five criteria hold at `CX`.** This is the owner's sheet for the UI/UX overhaul's targeted
close-out ([plan](../../completed/85.3-targeted-close-out.md), Build 5). Everything below was measured at one commit,
`CX` = `cb37f558033e4cb5c1921e097ee061eb9573b713`, with no product change after it. The close-out records and does
not fix. A failure would be routed to a Slice 85.4 under Open question 1 (a); nothing failed, so nothing must be
routed. The sheet asks the owner to confirm the judgements below and to answer the [decisions](#decisions-for-the-owner).

- **Pages.** This sheet is published as a private page, and so is the final contact sheet:
  `apps/e2e/ux-output/cb37f558033e4cb5c1921e097ee061eb9573b713/contact-sheet.html` with the 320 run's
  `apps/e2e/ux-output/cb37f558033e4cb5c1921e097ee061eb9573b713-w320/index.html` (both git-ignored, so they exist only
  in this container). Final contact-sheet page: https://claude.ai/artifact/NAawNbhPSjuUAqZv3DWcvh. The reporter's heading on it still reads "Gate 0",
  because that is the reporter's heading.
- **Baseline.** The Gate 0 baseline contact sheet:
  [canvas-ux-baseline-oct12](https://canvas-ux-baseline-oct12.wholecup17.chatgpt.site) (owner-private, 2026-10-13).
- **Machine-checked files** (in `docs/roadmap/70-ui-ux/close-out-85/`): [tally](tally.json), [ledger state](ledger.json),
  [re-check verdicts](recheck.json), [new findings](findings.json), [core tasks](core-tasks.json), [axe digest](axe.json)
  and [routed ids](routed.json). `build-comb.mjs --close-out` regenerates `ledger.json` and `tally.json` from them.

## Stop-rule tally

| Criterion | Value at `CX` | Verdict |
|---|---|---|
| No open S1 | No S1 among C85's admitted records, the `CO85` records or the ledger's open prior records | **holds** |
| Fewer than 15 open S2 | **11**: the 9 open by decision, C85-L3-001 (`partly`) and CO85-001. C85-L6-001 and C85-L7-004 join their open-by-decision records and are not counted again; without that join rule the count is 13 | **holds** |
| Core tasks at or below baseline, no dead end | T01–T12 all completed, none over baseline, 0 dead ends; T08 at 3 against 3 (its exception lapsed); T10 at 3 clicks and 3 characters; both T07 keyboard re-walks 0 dead ends | **holds** |
| Zero serious or critical axe | 0 serious and 0 critical, in both themes, over the matrix (194 cells), the 320 run (42) and the surfaces (24 frames) | **holds** |
| Mostly S3 | 188 of 216, carried from C85's tally by decision (not re-judged) | **holds** (carried) |

The open S2 records by decision are L1-024, L7-011, C82-L1-003, C82-L2-010, C82-L3-006, C82-L4-007, C82-L5-011,
C82-L7-005 and C82-L7-008. No prior S2 is held open outside them, so the
rule allows 3 more S2 records than are open.

### Core tasks

| Task | Title | Clicks | Keys | Gate 0 baseline | Slice 81.1 | C85 | Dead ends |
|---|---|---:|---:|---:|---:|---:|---:|
| T01 | Create a root project | 2 | 16 | 3 | 2 | 2 | 0 |
| T02 | Create a workstream under Kitchen | 2 | 19 | 3 | 3 | 3 | 0 |
| T03 | Add a Task List and complete two tasks | 10 | 38 | 10 | 10 | 10 | 0 |
| T04 | Find an overdue task and reschedule it | 1 | 11 | 1 | 1 | 1 | 0 |
| T05 | Remove a section and undo removal | 2 | 0 | 2 | 2 | 2 | 0 |
| T06 | Edit and save Markdown | 2 | 16 | 2 | 2 | 2 | 0 |
| T07 | Place a shortcut on Work | 3 | 0 | 3 | 3 | 3 | 0 |
| T08 | Hide and re-enable Reflections | 3 | 0 | 3 | 4 | 4 | 0 |
| T09 | Restore an archived item | 1 | 0 | 1 | 1 | 1 | 0 |
| T10 | Inspect permissions and connect an agent | 3 | 3 | 3 and 3 (decided) | 3 | 3 | 0 |
| T11 | Open an overdue task from the dashboard | 1 | 0 | none | 1 | 1 | 0 |
| T12 | Recover a section after a failed read | 1 | 0 | none | 1 | 1 | 0 |

- **Against Slice 81.1** (`overSlice811`): none. T11 and T12 have no Gate 0 baseline. Both are at 1, as at Slice 81.1
  and C85.
- **Changes since C85.** T02 is down from 3 to 2 (85.2 R16's "+ Workstream" in the tree). T08 is down from 4 to 3, so
  its exception is no longer needed. T04 now types 11 characters: 85.2 R22's typed date, where C85 counted the native
  date input as 0.
- **T07 keyboard re-walks** (C85's failure was W3's keyboard dead end). The dark re-walk at 1440×900 took 107 keys and
  the light one at 375×812 took 92. Each had 0 dead ends. Shift+Tab from a Preview returns to its Add, and all 9
  sources are reachable both ways.
- **Bundle.** The initial bundle at `CX` is 999.87 kB, against a budget of 1,150 kB (the same as at 85.2's close).

### Axe

| Set | Cells | Serious (light / dark) | Critical (light / dark) |
|---|---:|---|---|
| Matrix | 194 | 0 / 0 | 0 / 0 |
| 320 run | 42 (light) | 0 | 0 |
| Surfaces | 24 (12 per theme) | 0 / 0 | 0 / 0 |

- **C85's failure is gone.** It was the Design Lab's `color-contrast` failure at 375 and 320. Axe still leaves
  `color-contrast` incomplete on every cell, which is outside the stop rule (Slice 82 Q8 (a)).
- **The surfaces count one replaced frame.** `choose-pages-open` stands in for C85's `edit-project-menu-open`, because
  85.2 R16 removed the tree's pencil menu. **Its content differs from C85's.** It captures the Pages lift that the
  tree's **Choose pages…** opens (in the drawer at 375): a list of pages, not a menu of tree actions. So its axe
  counts measure a different surface in the same slot. The count stays at 10 surfaces and 24 frames, and
  `surfaces.json` records the replacement (`replaces: "edit-project-menu-open"`).

## Re-check of the routed records

85.1 and 85.2 were routed 91 records: 27 S2 (`C85-N-01` among them), C85-CL-01 and 63 S3. Each was re-checked live
at `CX` from its own repro, on walk daemons over the static build of `CX`. Each verdict compares the reading with
the record's `expected` and with its C85 reading.

| Severity | gone | partly | holds | regressed |
|---|---:|---:|---:|---:|
| S2 (27) | 26 | 1 | 0 | 0 |
| S3 (64, C85-CL-01 included) | 57 | 5 | 0 | 2 |

The two journey specs, `comb-fixes-85.spec.ts` and `comb-fixes-85-2.spec.ts`, ran at `CX` under the default config,
alone: 53 passed. They are supporting evidence only, and no verdict rests on them.

### The S2 that is not gone: C85-L3-001, `partly`

The history row's Undo now names its step: "Undo: Removed the Markdown section" at 1440, in full. On the phone the
row is shared with Redo, and the label is cut with an ellipsis: "Undo: Removed the Ma…" at 375 and "Undo: Removed t…"
at 320. At 320 the label no longer says which change it will reverse. At C85 it was "Undo" at 1440 and an icon only
on the phone. So the defect is gone at 1440, smaller at 375, and remains at 320. It counts as 1 of the 11.

### New S2: CO85-001, the removal toast at 320 (judged S2; the owner may overturn it)

At 320, a removal toast carries three actions: Undo, Open archive and an icon Dismiss. With all three, the message
gets a 26 px column. "Removed the Markdown section." breaks inside "Removed", "Markdown" and "section.", over seven
lines, and the toast grows to 202 px, a third of the screen. A task removal breaks all four of its words and grows to
256 px. A toast with one action, such as Progress's (Undo, Dismiss), fits in 70 px. It is the same in both themes.

- **Where it came from.** 85.1 C4 made the toast one row. JC4 checked it by removing Progress, whose toast has no
  Open archive, so it missed this case. 85.1's own 320 captures already carry the word-break hit.
- **Its C85 record.** C85-L4-011 (S3) is `regressed` for the same reason.
- **Why S2.** The overhaul has filed words broken inside themselves at phone width as S2 seven times: C82-L2-008,
  C82-L3-009, C82-L4-006, C82-L6-009, C82-L7-009, C82-L7-010 and C82-W2-001. This toast is the feedback for every
  removal on a 320 phone, at the moment the person decides whether to undo.
- **If the owner overturns it to S3,** the open S2 count is 10. The stop rule holds either way.

### Regressed and partly fixed S3 records

None of these moves the stop rule.

- **C85-L2-019, `regressed`.** 85.2 RCL put the Reflections page and the not-found route on the gutter. But it also
  removed the shared unavailable page's padding, and the project route gives that component no gutter of its own. So
  "This project isn’t available" now starts at main's edge: x 240 at 1440, 24 px outside the gutter, and x 0 at 375
  and 320, flush with the screen edge. The Design Lab stays inset, by decision. The new defect is filed as
  **CO85-002** (S3). This carrier keeps the prior record **L1-005** open.
- **C85-L4-011, `regressed`.** The 320 removal toast is taller than at C85, and its message breaks inside words. It
  is the same defect as CO85-001, above.
- **C85-L3-002, `partly`.** "Nothing to undo" and "Nothing to redo" are words now. At 320 at rest they read
  "Nothing to …", and so does 375 after a write. This carrier keeps the prior record **W1-007** open.
- **C85-L1-026 and C85-L3-020, `partly`.** The toast moved to the corner and no longer covers the Task List. At 1440
  it still covers the tools of the section under it, and with the pointer away it stays over 28 s (its timing is
  unchanged, by decision).
- **C85-L2-028, `partly`.** The stuck add bar is opaque now. Only the Task List's add bar sticks, and the
  Reflections composer scrolls; 85.1 R4 kept that difference by decision.
- **C85-L2-025, `partly`.** Page and section failures now share one look and name the thing that failed. The Add a
  section dialog's refusal is still plain red text, so two looks remain where C85 had three.

### A judgement to confirm: C85-L2-005's development panel

C85-L2-005 is `gone` on its own repro: the drawer's Due date and the row agree ("18 Sep 2026"), and so do Project
details. The record's surface also names the development panel's **Simulated day**. That date field stays a native
input, by the [dates decision](../../../decisions/2026-12-dates-read-one-way.md) (amended 2026-12-09: "only the dev
panel's simulated day stays a native input"; §71, disposable). So it is not counted among the product's date fields.
C85-L2-005 is one of C82-W1-018's carriers, so this judgement is part of why that prior record closes.

### All 91 verdicts

| Record | Routed to | Severity | Verdict at `CX` | Surface |
|---|---|---|---|---|
| C85-L4-011 | 85.1 | S3 | **regressed** | project workspace › section removal toast at phone width |
| C85-L2-019 | 85.2 | S3 | **regressed** | Reflections page, not-found page and Design Lab › content left edge |
| C85-L3-001 | 85.1 | S2 | **partly** | project workspace › project header › history controls › Undo |
| C85-L1-026 | 85.1 | S3 | **partly** | section removal toast › position |
| C85-L2-028 | 85.1 | S3 | **partly** | Task List › add-task bar stays pinned over rows; Reflections composer does not |
| C85-L3-002 | 85.1 | S3 | **partly** | project workspace › project header › history controls (disabled) |
| C85-L3-020 | 85.1 | S3 | **partly** | project workspace › toast over the canvas |
| C85-L2-025 | 85.2 | S3 | **partly** | failure feedback › dialog refusal vs row, section and page failures |
| C85-L1-001 | 85.1 | S2 | gone | dashboard › widget grid |
| C85-L1-004 | 85.1 | S2 | gone | dashboard › empty workspace › first-project call to action |
| C85-L1-005 | 85.1 | S2 | gone | task row › left edge marker |
| C85-L1-006 | 85.1 | S2 | gone | project workspace › section chrome (phone) |
| C85-L1-007 | 85.1 | S2 | gone | project workspace › project header (phone) |
| C85-L3-010 | 85.1 | S2 | gone | project workspace › Task List section › task row › title |
| C85-L5-001 | 85.1 | S2 | gone | project workspace › Work canvas › Task detail drawer (desktop) |
| C85-N-01 | 85.1 | S2 | gone | project workspace › header › More menu at 320 (85.1 RN) |
| C85-W1-014 | 85.1 | S2 | gone | project workspace › Page settings popover (Pages of Home renovation) › opening and closing |
| C85-W2-004 | 85.1 | S2 | gone | project workspace › Home canvas › Task List › sticky Add a task bar |
| C85-W2-007 | 85.1 | S2 | gone | project workspace › project header › More menu and Pages popover › tap outside to close |
| C85-W3-006 | 85.1 | S2 | gone | project workspace › Add a section dialog › Shortcut mode › source list › Preview disclosure |
| C85-L1-013 | 85.2 | S2 | gone | Archive page › archived items |
| C85-L1-014 | 85.2 | S2 | gone | navigation tree › depth |
| C85-L2-001 | 85.2 | S2 | gone | dashboard › Active Projects widget › project row vs project workspace › header › Progress |
| C85-L2-008 | 85.2 | S2 | gone | navigation tree › pencil button vs section toolbar › pencil (Rename) |
| C85-L3-011 | 85.2 | S2 | gone | project workspace › task detail drawer › description and status |
| C85-L3-013 | 85.2 | S2 | gone | project workspace › Progress section › formula controls |
| C85-L4-001 | 85.2 | S2 | gone | project workspace › project load failure |
| C85-L4-003 | 85.2 | S2 | gone | project workspace › Add a section dialog › creation refused |
| C85-L6-004 | 85.2 | S2 | gone | Home › Active Projects widget vs project header › progress percentage |
| C85-L6-005 | 85.2 | S2 | gone | task detail drawer and Workstream details dialog › Due date field |
| C85-L6-006 | 85.2 | S2 | gone | task detail drawer › description line |
| C85-L7-001 | 85.2 | S2 | gone | global shell › sidebar › project navigation tree › nested workstream rows |
| C85-L7-002 | 85.2 | S2 | gone | global shell › sidebar › project level › "All projects" back chevron |
| C85-L7-003 | 85.2 | S2 | gone | project workspace › Reflections section (first page) and Reflections page › Journal › origin link |
| C85-L1-002 | 85.1 | S3 | gone | dashboard › Fun Fact widget |
| C85-L1-021 | 85.1 | S3 | gone | Task List › add-task field over rows while scrolled |
| C85-L2-031 | 85.1 | S3 | gone | canvas › section chrome at phone width vs desktop |
| C85-L3-016 | 85.1 | S3 | gone | project workspace › page settings popover |
| C85-L4-013 | 85.1 | S3 | gone | dashboard › empty workspace widgets |
| C85-L5-002 | 85.1 | S3 | gone | project workspace › Work canvas › section frame › tool row (Collapse, Move, Rename, Remove) at rest |
| C85-L5-006 | 85.1 | S3 | gone | project workspace › More › "Pages of Home renovation…" › page settings popover |
| C85-L5-007 | 85.1 | S3 | gone | project workspace › project header › Project history (Undo, Redo) while a change saves |
| C85-L6-028 | 85.1 | S3 | gone | project history controls › while saving |
| C85-L6-030 | 85.1 | S3 | gone | top bar › product name at 320 |
| C85-W1-010 | 85.1 | S3 | gone | project workspace › Task List section › task row › left edge |
| C85-W2-008 | 85.1 | S3 | gone | project workspace › page settings popover |
| C85-W2-011 | 85.1 | S3 | gone | project workspace › Work canvas › section chrome › Move tool |
| C85-W2-012 | 85.1 | S3 | gone | project workspace › Work canvas › every section frame › tool row |
| C85-W3-007 | 85.1 | S3 | gone | project workspace › Work canvas › section frame after creation (focus scroll) |
| C85-W4-009 | 85.1 | S3 | gone | project workspace › Home canvas › position while the Pages (page settings) popover is open |
| C85-CL-01 | 85.2 | S3 | gone | project workspace › Reflections page › page inset |
| C85-L1-011 | 85.2 | S3 | gone | Progress section › formula controls |
| C85-L1-012 | 85.2 | S3 | gone | project pages › content column and gutter |
| C85-L1-015 | 85.2 | S3 | gone | navigation tree › item alignment |
| C85-L1-022 | 85.2 | S3 | gone | section creation dialog › mode toggle and helper |
| C85-L1-023 | 85.2 | S3 | gone | date fields in drawer and dialogs |
| C85-L1-025 | 85.2 | S3 | gone | task detail drawer › status placement |
| C85-L2-005 | 85.2 | S3 | gone | task detail drawer › Due date; Workstream details dialog › Due date; development panel › Simulated day |
| C85-L2-026 | 85.2 | S3 | gone | project Archive page › item card and Restore controls vs archived page banner |
| C85-L3-003 | 85.2 | S3 | gone | global shell › project navigation › pencil button |
| C85-L3-004 | 85.2 | S3 | gone | global shell › project navigation › chevron-left button |
| C85-L3-014 | 85.2 | S3 | gone | project workspace › Add a section dialog › Section / Shortcut choice |
| C85-L3-019 | 85.2 | S3 | gone | settings › AI & Agents › connection card › permission checkboxes |
| C85-L3-023 | 85.2 | S3 | gone | settings › AI & Agents › Set up dialog › HTTP settings and stdio command |
| C85-L4-002 | 85.2 | S3 | gone | read failures across surfaces › failure message |
| C85-L4-004 | 85.2 | S3 | gone | project workspace › Add a section dialog › Section mode description |
| C85-L4-008 | 85.2 | S3 | gone | project workspace › Progress section › manual percentage |
| C85-L4-012 | 85.2 | S3 | gone | settings › AI & Agents › revoked connection card |
| C85-L5-004 | 85.2 | S3 | gone | project workspace › Archive page › archived item list |
| C85-L6-015 | 85.2 | S3 | gone | Add a section dialog › Section mode helper text |
| C85-L6-021 | 85.2 | S3 | gone | Reflections page › composer and journal headings |
| C85-L6-023 | 85.2 | S3 | gone | task drawer and Progress section › estimate wording |
| C85-L6-032 | 85.2 | S3 | gone | navigation pane › pencil button |
| C85-L6-034 | 85.2 | S3 | gone | Settings › AI & Agents › permission labels |
| C85-L6-035 | 85.2 | S3 | gone | Settings › AI & Agents › Set up dialog |
| C85-L7-006 | 85.2 | S3 | gone | project workspace › sidebar pencil menu and header More menu |
| C85-W1-005 | 85.2 | S3 | gone | project workspace › project navigation tree › pencil button (Add workstream) |
| C85-W1-006 | 85.2 | S3 | gone | project workspace › Work canvas › Add a section dialog › explanatory line |
| C85-W1-009 | 85.2 | S3 | gone | project workspace › Task detail drawer › Due date field |
| C85-W1-011 | 85.2 | S3 | gone | project workspace › toast after Undo of a section removal |
| C85-W1-015 | 85.2 | S3 | gone | settings › AI & Agents › Set up dialog › Stdio clients note |
| C85-W1-016 | 85.2 | S3 | gone | project workspace › Task List section › task row › 'Linked' chip |
| C85-W2-006 | 85.2 | S3 | gone | project workspace › Task detail drawer › Due date field |
| C85-W2-010 | 85.2 | S3 | gone | project workspace › Home canvas › Task List › row › 'Linked' tag |
| C85-W3-003 | 85.2 | S3 | gone | project workspace › Task detail drawer › Due date field |
| C85-W3-004 | 85.2 | S3 | gone | project workspace › Work canvas › Task List › row › 'Linked' chip |
| C85-W3-008 | 85.2 | S3 | gone | settings › AI & Agents › Set up &lt;agent&gt; dialog › Stdio clients note |
| C85-W4-002 | 85.2 | S3 | gone | project workspace › Work canvas › Task List › row reached from the dashboard › 'Linked' pill |
| C85-W4-003 | 85.2 | S3 | gone | project workspace › toast after Undo of a section removal |
| C85-W4-006 | 85.2 | S3 | gone | settings › AI & Agents › 'Set up &lt;agent&gt;' dialog › Stdio clients note |
| C85-W4-011 | 85.2 | S3 | gone | settings › AI & Agents › agent connection card › Tasks Read / Modify checkboxes |

## New findings (`CO85`)

| Id | Severity | What | Where it goes |
|---|---|---|---|
| CO85-001 | **S2** (judged; owner may overturn) | The 320 removal toast breaks its message inside words (above) | Counts in open S2 (11). Decision 2 |
| CO85-002 | S3 | The unavailable project page starts at main's edge, flush with the screen on the phone (C85-L2-019's regression) | Ledger S3, open. Decision 5 |
| CO85-003 | S3 | The 320 More menu shows that it scrolls only by a cut last item (`note-2026-12-09-002`) | The touch and real-device follow-up (candidate 86), as the plan says |
| CO85-004 | S3 | After a refused add, Create stays enabled and repeats the refusal (`note-2026-12-10-003`) | Ledger S3, open. Decision 5 |

## Ledger state: the 15 prior records

`close-out-85/ledger.json` is `comb-85/ledger.json` with only these 15 re-decided. The other 447 entries are
identical. **13 close** (every carrier `gone`; the source is the 85.2 Outcome line that names them). **2 become
`open-unrouted`.** L1-005 stays open on C85-L2-019, which `regressed`; W1-007 stays open on C85-L3-002, which is
`partly`. None stays routed to a completed slice. All 15 are S3, so none moves the S2 count.

| Prior record | Routed to (C85) | Carriers and verdicts at `CX` | Close-out status | Source |
|---|---|---|---|---|
| L1-001 | 85.1 | C85-L1-001 gone | closed (basis `close-out`) | `docs/roadmap/completed/85.2-comb-fixes-navigation-words-states.md:1638` |
| L1-002 | 85.1 | C85-L1-002 gone | closed (basis `close-out`) | `docs/roadmap/completed/85.2-comb-fixes-navigation-words-states.md:1638` |
| W1-007 | 85.1 | C85-L3-002 **partly** | **open-unrouted** | `docs/roadmap/70-ui-ux/close-out-85/recheck.json (C85-L3-002 partly)` |
| C82-W1-011 | 85.1 | C85-W1-014 gone, C85-W4-009 gone | closed (basis `close-out`) | `docs/roadmap/completed/85.2-comb-fixes-navigation-words-states.md:1638` |
| C82-W2-003 | 85.1 | C85-L5-002 gone | closed (basis `close-out`) | `docs/roadmap/completed/85.2-comb-fixes-navigation-words-states.md:1638` |
| C82-L3-004 | 85.1 | C85-L3-010 gone | closed (basis `close-out`) | `docs/roadmap/completed/85.2-comb-fixes-navigation-words-states.md:1638` |
| L1-005 | 85.2 | C85-L1-012 gone, C85-L2-019 **regressed** | **open-unrouted** | `apps/e2e/ux-output/walk/c853-re-desk/c853-2b-desk2.json` |
| L6-018 | 85.2 | C85-L6-021 gone | closed (basis `close-out`) | `docs/roadmap/completed/85.2-comb-fixes-navigation-words-states.md:1637` |
| L6-026 | 85.2 | C85-L6-023 gone | closed (basis `close-out`) | `docs/roadmap/completed/85.2-comb-fixes-navigation-words-states.md:1637` |
| L6-027 | 85.2 | C85-L6-034 gone | closed (basis `close-out`) | `docs/roadmap/completed/85.2-comb-fixes-navigation-words-states.md:1637` |
| C82-W1-009 | 85.2 | C85-W1-005 gone, C85-L2-008 gone, C85-L3-003 gone, C85-L6-032 gone, C85-L7-006 gone | closed (basis `close-out`) | `docs/roadmap/completed/85.2-comb-fixes-navigation-words-states.md:1637` |
| C82-W1-015 | 85.2 | C85-L2-026 gone | closed (basis `close-out`) | `docs/roadmap/completed/85.2-comb-fixes-navigation-words-states.md:1637` |
| C82-W1-017 | 85.2 | C85-L3-004 gone, C85-L7-002 gone | closed (basis `close-out`) | `docs/roadmap/completed/85.2-comb-fixes-navigation-words-states.md:1637` |
| C82-W1-018 | 85.2 | C85-W1-009 gone, C85-W2-006 gone, C85-W3-003 gone, C85-L1-023 gone, C85-L2-005 gone, C85-L6-005 gone | closed (basis `close-out`) | `docs/roadmap/completed/85.2-comb-fixes-navigation-words-states.md:1637` |
| C82-W2-018 | 85.2 | C85-W1-011 gone, C85-W4-003 gone | closed (basis `close-out`) | `docs/roadmap/completed/85.2-comb-fixes-navigation-words-states.md:1637` |

**What routing the two open ones would mean.** If the owner routes a carrier (C85-L2-019 or C85-L3-002), step 5
writes `close-out-85/answers.json` (`route: "85.4"`, the answer line as source). `--close-out` then makes the prior
record `open-routed` to 85.4, with basis `answer`. A Slice 85.4 would have to exist to take it: a small fix slice with
its own Gate 2. Left unrouted, both stay `open-unrouted` S3 records, like the S3 records C85 left in the ledger.
Neither affects the stop rule.

## Friction judgements

| Note | Reproduces | Judgement |
|---|---|---|
| `note-2026-12-09-002`: the 320 More menu's scroll cue | yes | S3, filed as **CO85-003**. The menu is 439 px tall and scrolls (466 px of content). Its last item, "Archive workstream…", is cut by 22 px, and nothing else shows that it scrolls. The fix belongs to candidate 86 |
| `note-2026-12-09-003`: the digest's overdue sentence | no | Gone. It now reads "The Client migration project is overdue: its date was 21 Aug 2026, 3 days ago." (85.2 Open question 2 (a)) |
| `note-2026-12-10-001`: lifts caught mid-fade in screenshots | no | No product friction. `capture.ts` disables animations, and the re-check batches wait for lifts to settle |
| `note-2026-12-10-002`: no figure for a workstream with no tasks | yes | Not a defect, not filed. A workstream with no tasks has nothing to measure. A figure would be an invented 0%, and "0 open" says what is true |
| `note-2026-12-10-003`: Create stays enabled after a refusal | yes | S3, filed as **CO85-004** |

## 85.1 deviations 1 and 9 (emulation at 375, touch)

Both are deviations that 85.1's Gate 2 accepted, not records, so they are outside the stop rule. There is no real phone
in this container. By Open question 2 (a), the umbrella's close does not wait for one: the real-device check goes to
the touch and real-device follow-up (candidate 86), which step 5 creates.

- **Deviation 1: a Section tap while More is open.** With More open on Kitchen at 375, a tap on the Markdown, Task
  List or Progress frame's Section button closes More and opens that frame's Section menu. It was read at 150 ms and
  again at 850 ms (three frames). A second tap closes the Section menu. This is what deviation 1 describes: the press
  on a lift's opener passes through. 85.1's real-use reading, "the tap closed More and nothing else opened", did not
  recur.
- **Deviation 9: the first tap after a touch resize.** The screen was resized six times, alternating 375×812 and
  812×375, then More was tapped after 100, 400 and 1500 ms. More opened on all six first taps, so the lost first tap
  did not reproduce in emulation.

**Optional check on your own phone** (Open question 2 (b), offered as optional; about two minutes). Open Kitchen on
the phone, open More, and tap a Section button: does the Section menu open? Then rotate the phone and tap More at
once: does it open on the first tap? Either answer goes to candidate 86. The umbrella does not wait for it.

## The decision's revisit trigger: not met

The [close-out decision](../../../decisions/2026-12-targeted-close-out-after-85-1.md) is to be revisited if 85.1's real
use or Gate 2 finds new S1 or S2 problems on surfaces the close-out does not re-check, or if the close-out fails
again. Neither happened:

- real use in 85.1 and 85.2 filed only S3 friction;
- the close-out's one new S2, CO85-001, is on a surface it re-checks (the removal toast, C85-L4-011);
- no criterion fails.

## Decisions for the owner

1. **CO85-001's severity.**
   - (a) Keep it S2. Open S2 is 11.
   - (b) Overturn it to S3. Open S2 is 10.

   The stop rule holds either way. *Recommend (a)*, by the overhaul's precedent for words broken inside themselves at
   phone width.
2. **The two open S2 records (C85-L3-001 `partly`, CO85-001)** under Open question 1's by-decision choice, offered
   for any single S2.
   - (a) Leave each open by decision, counted toward the 15 as the 9 are, with a decision entry. Name both in
     candidate 86, since both are phone-width text at 320.
   - (b) Route either one to a Slice 85.4 fix slice, with its own Gate 2.

   *Recommend (a)* for both: the rule holds with room to spare, and the fix belongs with the other phone-width work.
3. **C85-L2-005's development panel.**
   - (a) Accept `gone`: the Simulated day is outside the product's date fields, by the dates decision.
   - (b) Judge it `partly`. Then C82-W1-018 becomes `open-unrouted` instead of closed. It is S3, so the tally is
     unchanged.

   *Recommend (a).*
4. **The replaced surface frame.** Accept `choose-pages-open`, which has different content, in
   `edit-project-menu-open`'s slot for the surfaces' axe counts. *Recommend accept.*
5. **The S3 records left open:** C85-L2-019 (`regressed`), so L1-005 stays `open-unrouted`; C85-L3-002 (`partly`), so
   W1-007 stays `open-unrouted`; and CO85-002 and CO85-004.
   - (a) Leave them open and unrouted in the ledger, outside the stop rule.
   - (b) Route named carriers to Slice 85.4 through `answers.json` (above).

   *Recommend (a).* CO85-003 goes to candidate 86 either way, as planned.
6. **Deviations 1 and 9.** Accept the emulated readings, with the real-device check in candidate 86 (Open question
   2 (a), already answered). The phone check above is optional. *Recommend accept.*
7. **Close the umbrella.** All five criteria hold, so step 5 closes Slice 85.3 and then the UI/UX overhaul. The
   umbrella's Outcome links the Gate 0 baseline and the final contact-sheet page. Step 5 also creates candidate 86 and
   adds the two decision amendments. *Recommend yes.*

## Owner's answers

The owner (Tyler) answered the sheet on 2026-12-12 at 00:47Z, owner decision: "just keep going until you fix all the
serious issues, and go with recommended otherwise". The serious issues are the open S2 records the tally counts, so
answer 2 covers all 11, not only the two the sheet named. Every other decision takes its recommendation, except
decision 7, which the answer to 2 changes.

1. Answer (a): CO85-001 stays S2, so the open S2 count is 11.
2. Answer (b), for all 11 open S2 records: they are routed to Slice 85.4, a fix slice with its own Gate 2, to be fixed.
3. Answer (a): C85-L2-005 is `gone`. The Simulated day stays outside the product's date fields, so C82-W1-018 stays
   closed.
4. Answer: accepted. `choose-pages-open` stands in `edit-project-menu-open`'s slot for the surfaces' axe counts.
5. Answer (a): C85-L2-019, C85-L3-002, CO85-002 and CO85-004 stay open and unrouted in the ledger, outside the stop
   rule. L1-005 and W1-007 stay `open-unrouted`. No carrier is routed. CO85-003 goes to candidate 86, as planned.
6. Answer: accepted. The emulated readings stand, and the real-device check goes to candidate 86. The optional phone
   check was not done.
7. Answer: not now. The umbrella stays open until Slice 85.4 has fixed the routed S2 records.

**What answer 2 routes.** Under Open question 1 (a), this is the routing of the serious issues to Slice 85.4:
- **The two the sheet named.** C85-L3-001 (`partly`) is the phone Undo label cut at 375 and 320. CO85-001 is the 320
  removal toast that breaks its message inside words. Both are in
  [`answers.json`](answers.json) with `route: "85.4"`. Neither is a prior record, so the generated ledger does not
  change.
- **The 9 open by decision.** They are L1-024, L7-011, C82-L1-003, C82-L2-010, C82-L3-006, C82-L4-007, C82-L5-011,
  C82-L7-005 and C82-L7-008. They were left open under
  [Prototype scaffolding stays visible during the redesign](../../../decisions/2026-10-prototype-scaffolding-stays-for-now.md)
  (Slice 70 Gate 1, kept at C82 Gate 3 and C85 Gate 3). This answer supersedes that choice for these 9. They are no
  longer open by decision but routed to be fixed.
  - Seven are the Design Lab at phone width.
  - Two are the Calendar and Search placeholders.
  - C85-L6-001 and C85-L7-004 go with them. They are the placeholders' C85 records, joined to C82-L6-016 and
    C82-L7-005.
- **The ledger.** The close-out ledger state re-decides only the 15 routed prior records (Acceptance check 6). So
  `ledger.json` still shows the 9 as `open-by-decision`, as measured at `CX`, and `answers.json` cannot name them,
  because they are not routed or `CO85` records. Their routing is recorded here, in the decisions'
  2026-12-12 amendments and in
  [Slice 85.4's candidate](../../completed/85.4-close-out-fixes.md).

**What follows.**
- **Re-measure.** 85.4's close re-measures only the affected criterion, open S2, and re-checks the records routed to
  it, as Open question 1 (a) says. The other four verdicts carry from `CX`.
- **Closing the umbrella.** When 85.4, and any slice it splits into, leaves 0 open S2, the umbrella closes. Its Outcome
  links the final contact sheet beside the Gate 0 baseline.

## Evidence crops

The crop paths are relative to `apps/e2e`. The crops are under
`ux-output/cb37f558033e4cb5c1921e097ee061eb9573b713/close-out-crops/` (git-ignored), and the private page shows each
one.

| Crop | Record | Source frame |
|---|---|---|
| `C85-L3-001-1440.png` | C85-L3-001 | `ux-output/walk/c853-re-desk/c853-2a-l3001-after-remove-1440.png` |
| `C85-L3-001-375.png` | C85-L3-001 | `ux-output/walk/c853-re-touch/c853-2a-remove-markdown-375.png` |
| `C85-L3-001-320.png` | C85-L3-001 | `ux-output/walk/c853-re-touch/c853-2a-remove-markdown-320.png` |
| `C85-L3-001-c85.png` | C85-L3-001 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/gate3-crops/C85-L3-001.png` |
| `CO85-001-cx-320.png` | CO85-001 | `ux-output/cb37f558033e4cb5c1921e097ee061eb9573b713-w320/kitchen-remove-feedback-light-320.png` |
| `CO85-001-c85-320.png` | CO85-001 | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09-w320/kitchen-remove-feedback-light-320.png` |
| `CO85-001-task-320.png` | CO85-001 | `ux-output/walk/c853-re-touch/c853-2a-co85-001-task-320.png` |
| `CO85-001-dark-320.png` | CO85-001 | `ux-output/walk/c853-re-touch/c853-2a-co85-001-section-320-dark.png` |
| `CO85-001-progress-320.png` | CO85-001 | `ux-output/walk/c853-re-touch/c853-2a-remove-progress-320.png` |
| `CO85-002-1440.png` | C85-L2-019, CO85-002 | `ux-output/walk/c853-re-desk/c853-2b-not-found-project-1440.png` |
| `CO85-002-route-1440.png` | C85-L2-019, CO85-002 | `ux-output/walk/c853-re-desk/c853-2b-not-found-route-1440.png` |
| `CO85-002-375.png` | C85-L2-019, CO85-002 | `ux-output/walk/c853-re-touch/c853-2b-unavailable-project-375.png` |
| `CO85-002-320.png` | C85-L2-019, CO85-002 | `ux-output/walk/c853-re-touch/c853-2b-unavailable-project-320.png` |
| `CO85-003-320.png` | CO85-003 | `ux-output/walk/c853-re-touch/c853-2b-more-320.png` |
| `CO85-004-1440.png` | CO85-004 | `ux-output/walk/c853-re-desk/c853-2b-refused-1440.png` |
| `C85-L1-026-1440.png` | C85-L1-026, C85-L3-020 | `ux-output/walk/c853-re-desk/c853-2a-toast-1440.png` |
| `C85-L2-025-section-1440.png` | C85-L2-025 | `ux-output/walk/c853-re-desk/c853-2b-section-failure-1440.png` |
| `C85-L2-028-1440.png` | C85-L2-028 | `ux-output/walk/c853-re-desk/c853-2a-l1021-stuck-1440.png` |
| `dev1-frame0-375.png` | Deviation 1 | `ux-output/walk/c853-re-touch/c853-2b-deviation1-frame0-375.png` |
| `dev1-frame1-375.png` | Deviation 1 | `ux-output/walk/c853-re-touch/c853-2b-deviation1-frame1-375.png` |
| `dev1-frame2-375.png` | Deviation 1 | `ux-output/walk/c853-re-touch/c853-2b-deviation1-frame2-375.png` |
| `dev9-375.png` | Deviation 9 | `ux-output/walk/c853-re-touch/c853-2b-deviation9-375.png` |
| `choose-pages-open-light-1440.png` | choose-pages-open | `ux-output/cb37f558033e4cb5c1921e097ee061eb9573b713/comb/choose-pages-open-light-1440.png` |
| `choose-pages-open-dark-375.png` | choose-pages-open | `ux-output/cb37f558033e4cb5c1921e097ee061eb9573b713/comb/choose-pages-open-dark-375.png` |
| `edit-project-menu-open-c85-1440.png` | choose-pages-open | `ux-output/7488a644c91976dc9d4a0780c28496c2f14cbe09/comb/edit-project-menu-open-light-1440.png` |
| `friction-active-projects-1440.png` | note-2026-12-10-002 | `ux-output/walk/c853-re-desk/c853-2b-active-projects-1440.png` |
| `friction-digest-1440.png` | note-2026-12-09-003 | `ux-output/walk/c853-re-desk/c853-2b-digest-1440.png` |
