# Task checkboxes reopen, task titles select, and editing lives in the drawer

**Question**

Should a done task be reversible where it was completed, and should a Task List title select
the task or immediately become an editor? Slice 61 implements Stage B of the requested
interaction change in Slice 59.

**Options tested**

- Keep one-way checkboxes and the separate Details button: this leaves the simplest recovery
  unavailable at the control that caused it.
- Remember a task's status before completion: rejected because the model has no such field.
- Toggle selection off on a repeated title click: rejected because selection names the current
  task; the drawer already has Close.
- Natively disable a pending checkbox: rejected because a focused disabled control loses focus,
  preventing a second Space from reversing the first toggle.
- Keep direct inline title editing: replaced with a title field in the existing drawer, so
  title and background clicks have the same selection intent.

**What we learned**

The domain already reopens through `update({ status: 'todo' })`, clears `completedAt`, keeps
linked reflections, and records `task.updated` in Activity. HTTP and MCP evidence tests fail
when the timestamp clear is temporarily removed and pass with it restored. The browser owns
native checkbox state before Angular responds, so refusing an intent must explicitly reset it.
Drawer drafts need a remembered base title: comparing against the newest task title would turn
an agent rename into an apparent local edit and send stale text back on blur.

**Current decision**

Task List and Todos task checkboxes complete and reopen to `todo`, with no remembered status,
new endpoint, tool or confirmation. Reopen retains the existing `Updated "…"` history label.
Todos cancelled tasks have no toggle; Task Lists retain their existing cancelled-to-done behavior.
Workstream completion remains one-way on Todos and reopens from its header.

Task List titles are native buttons named `<title>, open details`. Title or background click
selects idempotently; Enter and Space on the title do the same. Nested controls never select.
Mouse or pen gestures moving more than 4 px and background gestures creating a text selection
do not select; touch taps permit ordinary finger slop. Read-only shortcut rows have no actions.

The drawer edits a trimmed title on Enter or blur, refuses blanks, suppresses the duplicate blur
after Enter, and preserves dirty drafts through refreshes and failures. Explicit Enter retries.
Escape discards a dirty title draft first; otherwise Escape closes. Close returns focus to the
selected title, or quick-create after the row disappears, when focus came from the drawer.
Opening keeps focus where it was: the stacked phone drawer remains unscrolled, retaining the
[known narrow-drawer trade-off](2026-09-phone-navigation-drawer.md).

Pending toggles use `aria-disabled` and refuse/reset intents while keeping keyboard focus.
Stores optimistically clear completion time, revert the exact saved fields on failure, defer
live re-reads behind writes and discard answers after changing containers. The existing owner
receipt reporter refreshes history and progress. This corrects spec §34 and its Todos paragraph,
and updates the component-test wording in §4/§69 in the same change.

**Confidence**

High for the existing domain rule and transport evidence. The selection and phone-drawer choices
remain prototype defaults to evaluate through real use, rather than a claim about sustained use.

**Revisit when**

Real use shows accidental selection, a need to scroll the stacked drawer into view, or confusion
between an `Updated` history label and a reopened checkbox. Record that evidence in §79 notes.

**Dated 2026-10-01 — Slice 61.** The filename follows the active plan's existing link target.

**Amended, 2026-10-01 (real-use evidence).** On isolated nested-projects data, Space completed
and reopened from both surfaces while retaining focus. Title selection, drawer rename and
focus return worked; moving a task between lists and selecting text did not open details.
Keep idempotent selection as the current default. A real HTTP MCP client reopened through
`update_task`, and the live browser reflected its cleared completion time. At a measured
375 px the drawer's lower fields remained below the fold; Close worked with no document
overflow. This retains the known phone discoverability question and the possible `Updated`
label wording question for sustained use, recorded in [§79 notes](../../.prototype/notes.json)
as `note-2026-10-01-002`.

**Amended, 2026-10-16 — Slice 73.** Opening details now moves focus to the drawer heading;
the next Tab reaches Title. Desktop details are a non-modal top-layer side lift with workspace
width reserved, and below 48rem they are a modal sheet. Explicit Close and closing Escape return
to the selected title, or quick-add if that row vanished, while preserving focus moved outside.
Dirty-title Escape still discards the draft before a second Escape closes. Quick-add preserves
the current selection and never opens details. This replaces the opening-focus and stacked-phone
choices above; checkbox, pointer guards and commit rules stay as recorded. Spec §34 is corrected
with this implementation ([lifts](2026-10-lifts-use-the-top-layer.md),
[creation defaults](2026-10-creation-defaults-follow-the-open-work.md)).

**Amended, 2026-10-20 (Slice 75).** A refused complete or reopen is said on its row, beside the
checkbox that moved back, as "Couldn’t complete “X”. Try again." (or reopen) with the reason, and
not as a section banner. The drawer's field edits are optimistic, show Saving… and Saved beside
the field, and revert to the last server-confirmed value on failure. A blank title says "Enter
a task title.". See [feedback stays on the object](2026-10-feedback-stays-on-the-object.md).

**Amended, 2026-12-01 (Slice 82.2, Open question 2 (a)).** A cancelled task is finished on both
surfaces, struck through in its Task List as in Todos, and both keep a checkbox named "Complete
&lt;title&gt;" that marks it done; Todos gains the checkbox it withheld.

**Amended, 2026-12-07 — the drawer edits description and status (Slice 85.1, Open question 5 (a)).** Owner decision (Tyler), 2026-12-07 08:54Z, "go with recommended", on the [Slice 85.1 plan](../roadmap/completed/85.1-comb-fixes-2.md#open-questions). The second comb found the drawer's "No description yet." and "Status: To do" read as fields that do nothing (C85-L3-011, C85-L6-006). The drawer gains a Description field and a Status select (To do, In progress, Blocked, Done) under the title, with the drawer's field-save rule; Done through the select completes the task as the checkbox does, in one history step. [Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md) builds it (R19).

**Amended, 2026-12-07 — Slice 85.1 R3.** A non-modal drawer draws no scrim. The desktop drawer stays non-modal, as Slice 73 decided, so the page beside it is drawn at full contrast; only a modal dialog (the phone sheet, every `showModal()` lift) dims what is behind it. This closes C85-L5-001 by the record's other condition: nothing that is not modal dims the page. See [Slice 85.1](../roadmap/completed/85.1-comb-fixes-2.md).

**Note, 2026-12-07 — Slice 85.1 R18.** The title is visibly the way into details: a title button that opens the drawer carries the link underline at rest, in the muted text colour (1 px, offset `--space-1`; the plan named `--color-border-strong`, which the token set does not have), darkening to the text colour on hover and focus. A finished row's strike-through replaces it. Behaviour is unchanged (C85-L3-010).

**Amended, 2026-12-09 — built (Slice 85.2 R19).** The drawer's Status select and Description field sit under the title and save on their own (Saving… and Saved beside the label, a revert on failure). Done through the select is `tasks.update({ status: 'done' })`, a completion in one history step; leaving Done clears `completedAt`. A status change that enters or leaves Done takes the row's completion lock for its life, so the row is busy and the checkbox's complete and reopen stand down instead of racing it; a change between To do, In progress and Blocked takes no lock, and the select sends nothing while the checkbox's own write runs. A successful status save refreshes Progress. The description commits on blur once, and Escape on a dirty one restores it. The Overdue flag sits beside Status; the foot keeps only the owner. See [Slice 85.2](../roadmap/completed/85.2-comb-fixes-navigation-words-states.md).
