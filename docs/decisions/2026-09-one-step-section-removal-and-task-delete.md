# Section removal is one cascade gesture, and task Delete is reversible

**Question**

Should removing a task or reflection container ask the person to choose what happens to live
rows, or should the existing cascade happen in one action? How should task archiving read in the
canvas and the root Todos projection? The former prompt was exposed on every non-empty removal,
and §34 describes a reversible archive operation rather than a hard-delete action.

**Options tested**

- *Keep the policy and destination prompt*: preserve a removal-time reassign branch for new
  requests. Rejected because it duplicates task movement and turns a routine remove into a second
  decision; callers must also reason about independently archived descendants and destinations.
- *Use one cascade for live owned rows*: remove the section and archive its live rows with it in a
  single receipt. Kept; tasks can still move independently through their own update operation.
- *Make task Delete a hard purge*: remove task records. Rejected because Archive Restore and Undo
  already provide the reversible behavior §34 expects.

**What we learned**

The cascade's `archivedWithSectionId` marker already makes the section and its live rows one
reversible operation. Rows archived before section removal need to keep their existing markers and
separate restore step. New task moves already have a typed `task.update` receipt and do not need a
removal-specific move variant. The stored version-1 removal union has real schema-v5 histories
using `reassign`, so retiring the request shape does not justify rewriting data or bumping schema.

**Current decision**

`remove_section` accepts only `sectionId`; HTTP rejects any query fields, and the shared MCP
contract rejects `policy` and `reassignToSectionId`. One successful removal archives every live
task or reflection still owned by its section, stamps the rows with that section id, and leaves
independently archived rows untouched. Undo, Redo and Archive Restore keep their current exact
footprints. Ordinary task movement uses `update_task`/`TaskService.update` and remains independently
undoable.

Task List and Todos task rows label their icon-only soft-archive action **Delete**, including for
finished tasks. Delete uses the existing task archive write and keeps its task and descendant
recovery behavior; there is no hard-delete task action. New requests no longer produce reassign
actions, but stored version-1 reassign actions remain parseable and executable. Schema version 5
does not change.

**Confidence**

High on the recovery semantics: the existing cascade marker and history executor define the exact
footprint, and contract, domain and transport tests cover the boundary. Medium on the Delete label's
fit in both row surfaces; revisit after using it in the integrated prototype.

**Revisit when**

Real use shows that moving a task as part of removing its container is a common, distinct intention
that ordinary task movement cannot make clear, or people mistake reversible **Delete** for a
permanent purge. Any reconsideration must preserve exact-actor history and Archive recovery.

**Amended, 2026-10-14 (Slice 70 Gate 1).** One-step removal stands. Under principle 6 of the [Depth direction](2026-10-frosted-glass-depth-direction.md), the removal's confirmation and Undo appear beside the removed section, not only in the header (W1-036, L4-026).

**Amended, 2026-10-17 (Slice 74).** The one-step write stands. Its confirmation and receipt Undo use one toast docked in the content track, reachable from the acted region through local Tab order and guarded focus entry. See [one toast with Undo](2026-10-feedback-is-one-toast-with-undo.md) and [always-visitable Archive](2026-10-archive-is-always-visitable.md).

**Amended, 2026-12-04 (Slice 84, R6.1; Gate 1 L6-011; the user's answer to Open question 2: (b)).** This entry's
revisit condition was met: one reversible archive was "Delete" on a task, "Remove" on a section and "Archive" on a
project, while the task's toast, activity line and Archive page said "archived". The task-row action in Task Lists
and Todos is now **Remove task** (`aria-label` and `title`), with the same icon, as a section's Remove is; the toast
says `Removed “X”.` and the activity feed says Removed for `task.archived`. The write, the stored action, the data
hooks (`data-task-delete`, `data-todo-delete`) and Archive recovery are unchanged; projects keep Archive. The domain's
history label for the write stays `Archived "X"` (history labels are outside Slice 84, and an agent reads it). At the
slice's review (Step 6) the web says that one label as Removed (`spokenLabel` in `history-feedback.ts`, for a
`task.archive` entry only): the header's Undo and Redo read "Undo: Removed "X"", their toasts "Undone: Removed “X”.",
and a failed removal "Couldn’t remove “X”.", so the person never sees Archived right after Removed. Every other history
label is said as stored.

**Amended, 2026-12-04 (Slice 84 Gate 2 and real use).** The user passed Gate 2, which confirms Remove task, the Removed toast and feed line, and the header's Undo and Redo saying Removed while an agent still reads `Archived "X"` (real use read it through `archive_task`, `get_operation_history` and `undo_operation`). Real use found the feed still said "Task archive undone “X”" and "Task archive redone “X”" after those transitions; it now says "Task removal undone" and "Task removal redone", and the stored actions are unchanged ([Slice 84](../roadmap/completed/84-vocabulary.md), `a8253dc`). Gate 1 L6-011 is closed.
