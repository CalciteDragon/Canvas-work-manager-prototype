# T08 keeps its four-click page-settings path

**Question**

Does T08 need to recover the extra click to meet protocol §8?

**Options tested**

Retain the four-click path as an explicit exception, or recover a click in a later slice.

**What we learned**

Slice 81 accepted the four-click design. The comb still measures four clicks against the three-click baseline.

**Current decision**

User decision, 2026-11-26, [Slice 82 Gate 3](../roadmap/70-ui-ux/comb-82/gate3.md#gate-3-answers).

Keep the four-click T08 page-settings path as a narrow exception to the protocol §8 three-click baseline. The tally keeps the observed 4 vs 3.

**Confidence**

The user approved this decision at Gate 3. The comb measurements remain the evidence for that gate.

**Revisit when**

The page-settings entry path changes or a later gate revisits this exception.

**Amended, 2026-12-07 — the exception lapses when the path is 3 clicks (Slice 85.1, Open question 7 (a)).** Owner decision (Tyler), 2026-12-07 08:54Z, "go with recommended", on the [Slice 85.1 plan](../roadmap/completed/85.1-comb-fixes-2.md#open-questions). [Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md) (R16) replaces the tree's pencil menu with a "Choose pages…" row that opens page settings directly, so T08 becomes 3 clicks, at its baseline. Once that ships and the core tasks measure it, this exception no longer applies and the tally compares 3 against 3. Until then it stands.

**Built, 2026-12-09 — the exception lapses (Slice 85.2 R16).** Choose pages… opens page settings from the tree in
one click, so T08 measures 3 clicks (Choose pages…, hide, re-enable) against its 3-click baseline, and T02 2 clicks
(+ Workstream, Create) against 3. The core-task script reads the path from the page, so a baseline build with the
pencil still measures its 4. No task now stands as an exception to its baseline
([Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md)).
