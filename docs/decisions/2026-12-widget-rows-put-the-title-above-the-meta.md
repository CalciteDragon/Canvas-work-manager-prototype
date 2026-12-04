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
