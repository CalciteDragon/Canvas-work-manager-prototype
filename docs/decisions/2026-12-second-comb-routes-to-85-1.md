# The second comb routes its S2 records to Slice 85.1, W3-006 first

**Question**

The second protocol §8 comb ([Slice 85](../roadmap/completed/85-overhaul-comb-2.md)) admitted 216
findings at `C85` (`7488a64`): 28 S2 records describing 23 defects, and 188 S3. Two of the S2 records
joined records already open by decision (Q5 (b)). Its comb list kept one item open as C85-CL-01. Where
should these go, which S3 records travel with them, should split severities be aligned, and what
happens to the 320 More menu that no auditor filed (`note-2026-12-06-001`)? These were Gate 3
decisions 1, 2, 3 and 5 in the [Gate 3 digest](../roadmap/70-ui-ux/comb-85/gate3.md).

**Options tested**

- *Routing:* one follow-on, Slice 85.1 (chosen); the same split in two slices (layout and navigation,
  then copy and states); or moving named ids elsewhere.
- *S3 ride-alongs:* the table's siblings plus five clusters introduced since C82 (chosen); the siblings
  only; or none.
- *Severity:* keep it as filed (chosen); raise each split cluster to S2; or lower each to S3.
- *The 320 More menu:* 85.1 checks it alongside the phone header row (chosen), or it stays in the
  friction log.

**What we learned**

Only one finding stands behind a core-task dead end: C85-W3-006, where Tab and Shift+Tab leave the
shortcut list's sources for Section and Cancel in T07. Most of the S3 siblings share their S2's fix,
and the five clusters each concern something built since C82. Lowering every split cluster to S3 would
still leave about 30 open S2 records, so alignment would not change the verdict.

**Current decision**

Owner decision (Tyler), 2026-12-07, "go with recommended", at
[Slice 85 Gate 3](../roadmap/70-ui-ux/comb-85/gate3.md#gate-3-answers).

- **Slice 85.1** takes the 26 C85 S2 records (22 defects) and C85-CL-01, with C85-W3-006 first. The
  routing table in the digest names every record.
- **Ride-alongs.** The table's S3 siblings and five clusters go with them: the Section-mode help line,
  the "Linked" chip, the agent setup copy (TH16), the toast covering controls and the "Undone:
  Removed…" wording. That is 62 S3 records. C85-L5-002 joins them under
  [section chrome's 2026-12-07 amendment](2026-10-section-chrome-is-quiet-at-rest.md). Every other S3
  stays in the ledger.
- **Severity** stays as each auditor filed it.
- **Open by decision.** C85-L6-001 and C85-L7-004 stay open by decision with C82-L6-016 and C82-L7-005,
  which they joined.
- **The 320 More menu.** 85.1 checks `note-2026-12-06-001` alongside the phone header row (routing row
  9). A finding and its severity are recorded only once that slice verifies it.
- **Ledger.** Prior records that a routed C85 record still matches are marked `open-routed` to 85.1 in
  [`comb-85/ledger.json`](../roadmap/70-ui-ux/comb-85/ledger.json).

**Confidence**

High. The owner approved it at Gate 3, and every routed record was reproduced at step 4b.

**Revisit when**

Slice 85.1's scope check finds the routes too large for one review sheet, or the targeted close-out
([A targeted close-out follows Slice 85.1](2026-12-targeted-close-out-after-85-1.md)) finds a routed
record still open.

**Amended, 2026-12-07 — Slice 85.1 splits (its Open question 1 (a)).** Owner decision (Tyler), 2026-12-07 08:54Z, "go with recommended", on the [Slice 85.1 plan](../roadmap/completed/85.1-comb-fixes-2.md#open-questions). Slice 85.1 keeps the canvas, overlay and layout records: 12 S2 records (W3-006 first), 21 S3 records and `note-2026-12-06-001`. The navigation, words and states records move to [Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md): 14 S2 records, C85-CL-01 and 42 S3 records, among them the clusters for the Section-mode help line, the "Linked" chip, the agent setup copy and the "Undone: Removed…" wording. Each slice takes its own Gate 2. The ledger's prior records follow their C85 record's slice (`route` 85.1 or 85.2), and comb item 1 is routed to 85.2.
