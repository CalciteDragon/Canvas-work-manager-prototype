# Rows open their canonical owner

**Question**

Should a task change shape and navigation behavior on each surface that lists it (§21, §24,
§27, §34, §38)?

**Options tested**

The accepted Slice 77 plan compared shared component rendering with a shared row anatomy.
Todos keeps its own template because its serialized writes, cancelled-task rule and checkbox
reset differ from Task Lists. Dashboard rows need server-derived overdue state and date options.
Whole-row link overlays would put controls inside another interactive target.

**What we learned**

The same control/title/meta/tools anatomy can be applied without sharing each surface's store.
Canonical page and section identity already supplies the arrival behavior used by Todos:
the canvas targets the section, focuses its heading and expands it transiently without a write.
Timeline's selected detail repeated the status; its reversed-date warning can be shown inline.

**Current decision**

Rows outside their owner open that owner's section through the title link. Within a Task List,
the title selects the task and opens its drawer. Workstream Timeline titles open their project.
Project and milestone Timeline rows are static. There is no task fragment or whole-row overlay.
Checkboxes, Delete and history links remain siblings. Preview content stays in its disclosure
and receives no source navigation link. Task Lists disable sorting within one list and explain
cross-list movement while dragging; task reordering remains Slice 20.

The shared `.object-row` primitive owns the container and slots; the pure `taskMeta` formatter
orders status, high priority, date and Overdue. Only high priority and overdue use an accent edge.

**Confidence**

High in ownership and interaction consistency under the accepted plan and behavioral tests.
Visual acceptance and real-use findings remain subject to Slice 77 Gate 2.

**Revisit when**

Real use shows a section landing is insufficient, or task reordering reaches Slice 20.

**Amended, 2026-10-25 — Gate 2 accepted.** The user accepted Slice 77's before/after sheet. The
visual treatment and the real-use findings above stand as current; the drag explanation's layout
shift (`note-2026-10-22-002`) is a known follow-up, not a reversal.

**Amended, 2026-11-04 — Slice 79.** The drag explanation no longer takes a line above the list: it
covers the quick-add row while a drag lasts, so the rows hold still under the pointer. Its wording
is unchanged ([decision](2026-11-task-list-shows-its-count.md)).

**Amended, 2026-11-26 — Gate 3 accepted.** Task-title links must reveal and identify the exact task at its canonical owner and provide a keyboard arrival target. Slice 82.1 verifies arrival with intact and missing destinations. See [Gate 3](../roadmap/70-ui-ux/comb-82/gate3.md#gate-3-answers).

**Amended, 2026-11-30 — Slice 82.1.** A task-title link now names its task: every site builds it with
`taskOwnerLink` (`apps/web/src/app/shared/projects/task-link.ts`), which adds `?task=<id>` to the owner route
and section fragment. The canvas hands the arrival to that section's Task List, which waits for its own
read: when the task is there, the row is marked "Linked", centred and its title focused; the drawer stays
closed (Open question 2 (a)). When the task has left the list, the section says "The task this link points
at isn’t in this list any more." and focus goes to the heading, with no search for it (Open question 3 (a)).
A failed read focuses the heading as before and marks the row on a later successful read. If the person
scrolls or moves focus elsewhere while the read is pending, the mark still appears but nothing moves. The
mark clears on the next click, Tab out of the row, or selection. Covered by `apps/e2e/task-arrival.spec.ts`
(A1–A9). Spec §24, §34 and §38 carry dated notes. See [Slice 82.1](../roadmap/completed/82.1-comb-fixes.md).

**Amended, 2026-12-07 — Slice 85.1 R7.** Only overdue uses an accent edge. High priority is its "High priority" word and draws no coloured edge, so the two no longer read as the same red (C85-L1-005, W1-010). Every row that shows "Overdue" (Task List, Todos and the dashboard widgets) draws it in `--color-danger` from one class, `.object-row__overdue`; under forced colours the double edge is for overdue only. See [Slice 85.1](../roadmap/completed/85.1-comb-fixes-2.md).

**Amended, 2026-12-09 — Slice 85.2 C2 (W1-016, W2-010, W3-004, W4-002).** The arrived row's pill reads "Opened from link", and the read-only title's hidden prefix "Opened from link:", so the mark says why it is there. Its release rules are unchanged. See [Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md).
