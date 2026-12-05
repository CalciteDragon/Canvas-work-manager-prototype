# Home's rows put the title on its own line, above the meta, at every width

**Question**

At Slice 84's Gate 2 the user saw Home's Today titles wrap inside words at 1024 px ("Export legacy record s",
`note-2026-12-04-005`; comb record C82-L1-001). A widget row set the title beside its meta, and the meta's `auto`
column took its whole one-line width ("In progress High priority Due 18 Aug 2026 Overdue"), so a 400 px tile left
the title 50 px. Recent Progress (C82-L2-006 and its five duplicates) and Recent Agent Activity (C82-L1-009) did
the same. How should a row in a narrow tile lay out? (§21, §24.)

**Options tested**

- *(a) Title above the meta, at every width*: the user's suggestion ("probably just put the titles above the
  info"). Chosen.
- *(b) Stack only when space is tight* (a container query or a breakpoint): rejected; a tile is a fraction of the
  page at every width (about 400 px at 1024, 540 px at 1440), so the one-line arrangement only ever fitted a short
  meta, and two layouts for one row would read as two kinds of row.
- *(c) Cap the meta column and let it wrap beside the title*: rejected; the title still shares its line and
  shrinks with every added fragment.

**What we learned**

Measured on all five populated seeds at 375, 1024 and 1440: every squeezed title was in a Home tile (Today,
Upcoming, Recent Progress, Active Projects, Recent Agent Activity); Task List, Todos and Timeline rows on project
pages kept a one-line title wider than a third of the row at every width, so they keep the shared one-line
arrangement. The digest's overdue list already stacked its meta for this reason (Slice 79), as its own rule.

**Current decision**

- `.widget-row` (Today, Upcoming, Recent Progress, Active Projects, the digest's overdue list), in
  `features/dashboard/widgets/widget-content.scss`: one column; the title on row 1, the meta on row 2, the project or
  ancestors on row 3. The digest's own stacking rule is gone. `.object-row--no-control` still drops the control
  column.
- `.activity__row` (the activity feed, on Home's Recent Agent Activity and a project's Recent activity section), in
  `features/activity/activity-feed.scss`: the event's words on row 1 across the row; the actor badge and the time
  share row 2.
- The shared `.object-row` primitive and every row with a control are unchanged.

**Confidence**

Medium: the user's suggestion, a component spec per row kind, and `apps/e2e/widget-rows.spec.ts` at 375, 1024 and
1440; the next comb re-captures the C82 records.

**Revisit when**

Slice 81.1 lays out the dashboard and Archive, or a row with a control is seen squeezing its title the same way.

**Amended, 2026-12-04 — Slice 81.1: Archive rows follow (Open question 1 (a), on its recommendation; Gate 2
confirms).** An Archive item (`.archived-region__entry`, in `features/projects/archived-region/archived-region.scss`)
is one column at every width: the name on row 1 across the row, the facts (kind, origin, history link, cause and
recovery lines) on row 2, the restore control on row 3 at the row's start, whether it is a Restore button or a
workstream's restore choice. Beside the control's one-line `auto` column the section item's name was 1 px wide at 375
("Markdown" one letter per line beside "Restore saved content"; C82-L1-002 and four duplicates, C82-W2-001), with the
primitive's empty control column before it; at 320 "Old permit copy" broke "perm|it" (Gate 1 L1-018, W2-028). Stacked,
the three names are one line at 320, 375, 1024 and 1440, and the order on screen is the Tab order (at desktop width
Restore used to sit beside the name yet be reached after the history link). Rejected: stacking only at ≤ 40rem (two
layouts for one row again, and the order mismatch kept at desktop) and a `12ch` minimum beside the control (it still
stacks on a phone, and a long word or label defeats it). The rules are scoped to the row's own children; the shared
`.object-row` primitive is unchanged. The thirteen Home records this entry answered (C82-L1-001, the six Recent
Progress and six Recent Agent Activity records) are confirmed by Slice 81.1's evidence: at `48fc14f`, before this
entry, each record's row broke a word or left its title under half its row, and at `98c6647` none did.

**Amended, 2026-12-05 (Slice 81.1 Gate 2 and real use).** The user passed Gate 2 on the sheet built on Open question 1 (a), which accepts Archive rows stacked at every width (the question's own card was never answered; the pass on that sheet is the answer) and confirms the thirteen Home records closed. Real use restored by mouse, tap and keyboard at 320 to 1440: one Tab from an item's history link reaches its Restore. Real use also found one row with a control squeezed the same way: at 320 Kitchen's Task List title "Approve the cabinet measurements" had 107 px between its checkbox and Remove task and broke "measurement|s". So, after the gate, the shared `.object-row` primitive follows below 40rem: the title takes the row's width after the control, and the tools move under it to the row's end, beside the meta (`styles/_controls.scss`; Task List, Todos and every row with a tool). The control stays beside the title. At 320 that title is 159 px and breaks no word, and the rows are 23–25 px shorter ([Slice 81.1](../roadmap/completed/81.1-dashboard-and-archive-layouts.md), `note-2026-12-05-003`).
