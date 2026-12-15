# Progress formulas are selectable per project

**Question**

How should §39's count-based, estimate-weighted, and manual formulas behave in the prototype?

**Options tested**

- Count: completed unarchived tasks divided by all unarchived tasks.
- Weighted: completed estimate points divided by all estimate points, with a neutral weight
  of one for an unestimated task.
- Manual: an explicitly entered bounded percentage from 0 through 100.

**What we learned**

On `busy-week`, count communicates throughput (`1 of 3`) while weighted communicates effort
(`2 of 10`). Manual is useful when task data is not the project's source of truth, but needs
an explicit explanation so it is not mistaken for a derivation. Formula controls belong in
the Progress section, while the selected value belongs to the project so every presentation
stays coherent.

**Current decision**

All three formulas remain switchable per project. Count is the default. Estimates must be
positive; missing estimates weigh one. Manual selection requires a bounded value. No history
or descendant roll-up is recorded.

**Confidence**

Medium. The differences are legible in the seeded scenarios, but this is still prototype
evidence rather than user evidence.

**Revisit when**

Task estimates prove confusing, project roll-ups are introduced, or user testing favors one
formula strongly enough to remove the experiment.

**Amended, 2026-12-07 — Home quotes the project's own figure (Slice 85.1, Open question 3 (a)).** Owner decision (Tyler), 2026-12-07 08:54Z, "go with recommended", on the [Slice 85.1 plan](../roadmap/completed/85.1-comb-fixes-2.md#open-questions). The second comb found Home's count-based percentage disagreeing with a project that uses another formula (C85-L2-001, C85-L6-004). Every presentation now uses the project's selected formula: Home's Active Projects shows the project's figure and names a non-count measure ("20% · by estimate points"). The arithmetic becomes one pure domain function both services call, and the dashboard contract carries the formula. [Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md) builds it (R14).

**Amended, 2026-12-09 — the formula is a setting reached on demand (Slice 85.2 R15).** The second comb found the
section showing two numbers at rest (the figure and a Percentage field holding 0) and a weak selected state
(C85-L3-013, L1-011, L4-008). The section now shows one figure and the line "Measured by … · Change"; Change
discloses the three formulas as one choice group (the shared F2 control), Tasks done and Estimate points write at
once, and Percentage asks for its value, prefilled with the current figure, before it writes. The formulas, their
stored values and their history are unchanged ([Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md)).

**Amended, 2026-12-09 — built (Slice 85.2 R14).** The arithmetic is `progressOf` in
`packages/domain/src/progress-formula.ts`; `ProgressService` and `DashboardService` both call it, over the same
set (every live task of the project), so Home's percentage is the header's. `DashboardProjectSchema` carries
`formula`; Active Projects reads "20% · by estimate points", "50% · entered by hand", or the figure alone for count.
Its open and completed counts still list routable tasks only, as every other widget does
([Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md)).
