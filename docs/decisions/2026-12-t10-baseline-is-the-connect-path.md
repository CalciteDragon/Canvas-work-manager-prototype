# T10's baseline is Slice 83's connect path: three clicks and three typed characters

**Question**

The protocol §8 stop rule asks for every core task at or below its baseline click count, with no
dead ends. T10 (inspect permissions and connect an agent) had no path at Gate 0: its baseline in
`baseline.json` is "blocked at 0 clicks". Any completed T10 is therefore above its baseline as
written, the same kind of conflict T08 had
([T08 keeps its four-click page-settings path](2026-11-t08-baseline-exception.md)).
[Slice 83](../roadmap/completed/83-agent-connections.md) built the path (Open question 3).

**Options tested**

- *This slice's measured path becomes T10's baseline*: chosen. It keeps a number to regress against.
- *Judge T10 on "no dead end" only*, with no click budget: rejected; a later slice could add clicks
  unnoticed.
- *Keep the rule as written*: rejected; T10 would always report over baseline and the stop rule
  could never pass.

**What we learned**

The scripted path is the shortest the design allows: Connect agent, type the name, Connect (the four
read grants are preset), with Done outside the task. The Slice 83 sheet measured T10 at 3 clicks and 3
typed characters ("Zed") with no dead end, and every other core task at its step 0 count
(0 gate failures, 194 pairs).

**Current decision**

User decision, 2026-12-04, at [Slice 83](../roadmap/completed/83-agent-connections.md) Gate 2
(Open question 3 (a)).

T10's baseline is **3 clicks and 3 typed characters**, as `apps/e2e/ux/tasks.ts` scripts it. A later
slice or comb holds T10 to that count, with no dead end. `baseline.json` keeps the Gate 0 record
("blocked at 0 clicks") as history; the protocol §8 note and the tally read T10 against this entry.
T08's exception is unchanged.

**Confidence**

High. It is the user's call, and the count is measured, not estimated.

**Revisit when**

The connect dialog's preset grants or its steps change, or a later gate revisits the baseline.
