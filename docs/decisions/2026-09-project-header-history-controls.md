# The project header offers Undo and Redo of the displayed project's history, and nothing else does

**Question**

Slices 35–40 made every explicit write reversible through a per-actor, per-project history, but
the browser offered Undo only through a canvas-local notice that held one receipt — for sections
on the canvas and the Reflections container, not for shortcuts, rows, pages or the project itself
(`note-2026-09-20-001`: a removed section offered Undo while a removed shortcut directly beneath it
did not). Slice 34 planned persistent header controls. Five things had to be decided: which history
a page's header shows, how a control knows a step is available, whether the notice keeps its Undo,
who reconciles content after a transition, and where a header archive leaves the person (§§26, 31,
54, 61–63).

**Options tested**

- *Header shows the displayed project's history*: kept. A root's pages all show the root's; a
  sub-project's work page shows the sub-project's. It matches the server key (exact actor + owning
  project, [scope](2026-09-operation-history-scope.md)) with no client merging.
- *A merged root-tree view on root pages*: rejected. It would make one control step through several
  histories, changing cursor ownership and revision semantics that the server defines per history.
- *Disable a control whenever the summary's `blockedBy` is set*: rejected. `blockedBy` describes the
  project; an archive's own Undo, a reactivation's Redo and an archived-throughout edit are allowed
  while their subject is archived ([project history](2026-09-project-update-operation-history.md)), so
  the header of an archived project could never undo its archive.
- *Each summary entry carries its own `blockedBy`*: kept. `summaryOf` computes it with the same
  `transitionBlocker` a transition runs, so the summary and the execution cannot disagree.
- *Keep the notice's Undo beside the header*: rejected. Two buttons for one step compete, and the
  notice only ever held the last receipt of one surface.
- *The header reconciles content after a transition*: rejected. Every open surface already re-reads
  on the transition's live frame (verified again in `project-history.spec.ts`), and reconnect
  re-reads what a dropped stream missed.
- *Archive navigates to the dashboard, as before*: rejected. The dashboard has no header, so the
  archive's Undo would be reachable only by typing a URL.

**What we learned**

- Ownership is not guessable at the write site — a task list inside a Home shortcut writes a row
  its source sub-project owns, a reactivation from root Archive records in the reactivated project,
  Open archive from a nested route records a `page.add` in the root — so the store decides from the
  receipt's `historyId`, and a writer only supplies the owning project from the response, which is
  used to word the cross-owner sentence and its link.
- Pending has to cover the re-read a write owes, not only the request: in the window between a
  write's `finally` and its summary read the controls would otherwise offer the pre-write step, and
  a click would earn a stale-revision refusal worded as if someone else had changed the history. A
  read already in flight before the report does not count.
- `aria-disabled` with a guarded click keeps an unavailable control focusable and its reason
  readable; the native `disabled` attribute would drop both from the keyboard.

**Current decision**

- `ProjectHeader` shows two always-present icon buttons, Undo and Redo, for the **displayed
  project's** history. `ProjectHistoryStore`, provided by `ProjectWorkspaceShell`, holds the summary;
  it is `loading`, `ready` or `unavailable` (Retry), drops reads from an earlier generation and older
  revisions of the held history, and re-reads on this project's frames, any project-record frame,
  `prototype.reloaded` and reconnect.
- A control is enabled only when the store is ready, no transition or write (including its owed
  re-read) is pending, the summary offers a step in that direction, and **that entry's** `blockedBy`
  is `null`. Its accessible name and `title` are one string: `Undo: <label>`, `Nothing to undo`,
  `Undoing…`, `Saving a change…`, `Loading history…`, `History unavailable`, or
  `Undo unavailable while <title> is archived`.
- Browser writers report through the core `OPERATION_HISTORY_REPORTER` token: `begin()` hands out a
  handle for that one write, with `committed` and `end`, so a response from before a navigation is
  ignored and a write that ends uncommitted is known to be that write; a write recorded in another history shows "… was recorded in Kitchen's history." with an Open
  link. The dev panel's writers are outside the shell and reach the header by frame.
- Summary entries carry `blockedBy`; the top-level `blockedBy` stays project-level.
- The canvas notice becomes `SectionRecoveryNotice`: Open Archive after a removal Archive lists,
  Retry remove, Retry refresh. It offers no Undo, and a removal notice withdraws itself once its
  section is back on the canvas (real use found it still saying "Removed …" over a section the
  header had just restored). The Reflections page has no notice.
- A header archive stays on the archived project with "X is archived. Undo is available here.",
  and the More menu does not offer Archive on an archived project.
- Transition results, refusals and content are reconciled by the server's summary and live frames;
  the header holds no rows or receipts.

**Confidence**

Medium-high for the scope, the per-step blocker and header-only Undo: each is backed by the
acceptance journey and matches the server's model. Medium for the cross-owner sentence as the only
guidance: real use may want a way to reach a descendant's step without leaving the root.

**Revisit when**

Real use shows a person hunting for a descendant's step from a root page often enough to want a
combined view; project **creation** joins history (the next Stage C phase) and needs its
missing-project recovery route; keyboard shortcuts or a history list are asked for; or a surface is
found stale after a header click that its frame did not reconcile.

**Amended, 2026-09-23 — Slice 42.** The creation recovery question is answered. At the original
project URL, the creator sees a recovery section when the project's history has Redo `project.add`;
it uses the same header history controls and feedback, while other actors still see *Project
unavailable*. A landed creation Undo or Redo frame triggers one context reload for that history
revision, which refreshes the former root's tree too ([project creation history](2026-09-project-creation-history.md)).

**Amended, 2026-10-17 (Slice 74).** Header Undo and Redo remain the full-history controls. They report into the single toast instead of a header row. Local confirmations also offer one receipt-specific Undo; the header is no longer the only browser Undo surface. See [one toast with Undo](2026-10-feedback-is-one-toast-with-undo.md) and [always-visitable Archive](2026-10-archive-is-always-visitable.md).

**Amended, 2026-11-14 (Slice 81, Q10 (a)).** Below 48rem the header's Undo, Redo and More stay on
the name row instead of moving to a row of their own, and the description and facts fold behind a
"Details" disclosure, so the header ends inside a quarter of a 375 × 812 screen (L1-014). Above
48rem nothing changes. The path to the place (a breadcrumb) now sits above the name on a workstream
and on a root's other pages; the header's inline padding is a section frame's, so its first column
starts on the content's edge (L1-006). See [one navigation tree](2026-10-one-navigation-tree.md).

**Amended, 2026-12-01 (Slice 82.2, R2.4 and R2.5).** An available control draws the secondary edge,
so it reads as a button; an unavailable one keeps the shared dimming with no edge (Gate 1 L3-004).
While its own transition is in flight a control is `aria-busy` and pulses (`history-pending`; held
still under reduced motion). At 48rem and up a visible "Undo" or "Redo" sits beside the icon while the
name begins with that word, never otherwise. A transition started from a control that the
"Creation undone" swap then destroys hands focus to the same control in the branch that rendered,
or to the recovery heading (C82-CL-20).

**Amended, 2026-12-01 (Slice 82.2, R5.4).** The header's Retry is named "Retry history", apart from a
canvas's own Try again. History re-reads by itself when the canvas's read recovers with no write: an
effect in `ProjectCanvas` (which can inject the shell's `ProjectHistoryStore`, optionally) calls
`retry()` once when the page store's error clears while history is unavailable (C82-CL-06).

**Amended, 2026-12-02 (Slice 82.3, R5.3).** On a phone, Undo and Redo stay on the name row; with a path, the
Details toggle now precedes them in the DOM, at the end of the path row
([one navigation tree](2026-10-one-navigation-tree.md)).

**Amended, 2026-12-04 (Slice 81.1, Gate 2).** Below 48rem the name takes a row of its own, across the
header, under the icon and Undo, Redo and More, which stay on one row. Beside the actions at 320 the name
had about 120 px and broke inside its words ("Reflect|ions", "Archiv|e", "Home renova|tion"); the user's
Gate 2 review saw it. The phone header grows by the name's line (Slice 81's accepted height plus one line);
the actions, the path row and Details do not move. `overflow-wrap: anywhere` stays only for one word
longer than the header. Above 48rem nothing changes.

**Amended, 2026-12-05 (Slice 81.1 Gate 2).** The user passed Gate 2, which accepts the phone header's name row and its 27 px of extra height. Real use at 320 on ten projects found every name whole on its own row, and a three-line name after a rename; Undo, Redo and More work from the actions row ([Slice 81.1](../roadmap/completed/81.1-dashboard-and-archive-layouts.md), `note-2026-12-05-003`).

**Amended, 2026-12-07 — Slice 85.1 R17 and R9 (C85-L3-001, L3-002, L5-007, L6-028).** Undo and Redo show what they would do, on every device: the visible label is the control's name itself, "Undo: Removed the Markdown section", one line and cut with an ellipsis at `--layout-history-label` (16rem), so the accessible name is exactly the visible text (WCAG 2.5.3). Unavailable, the label is the reason ("Nothing to undo"), muted. While another write is pending the names are "Undo: saving a change…" and "Redo: saving a change…", so the two never share a name. Below 48rem the controls are the header's last row, after the facts line, where the labels have the width; above it they sit on the name row before More, and the name keeps at least 12rem beside them (the labels shrink first). The header's grid sets `reading-flow: grid-rows`, so Tab follows that order where the browser supports it. A press on Undo or Redo that also closes an open lift acts (`data-light-dismiss-passes`, Slice 85.1 F1). See [Slice 85.1](../roadmap/completed/85.1-comb-fixes-2.md).

**Amended, 2026-12-12 — Slice 85.4 RU (C85-L3-001).** On the phone the step is never cut. Below 48rem the label wraps between words, with no line limit and no ellipsis, and each control grows with its label from the hit target (`block-size: auto; min-block-size: var(--size-hit-target)`). The history row wraps: beside Redo, Undo had about 230 px at 375 and 180 px at 320, and a long task title's step ("Undo: Removed “Confirm the delivery window for the appliance order with the supplier”") took four lines at both, past the plan's three-line bound, so the plan's stacked fallback was taken, only where it is needed. The wrap is decided by Undo's whole name beside Redo at its narrowest: with nothing to undo the row stays one 44 px row as before (at 320 "Nothing to redo" wraps inside its button); a step too long for that takes the row (293 px at 375, 238 px at 320) and Redo moves under it at its own width. Then that long step takes three lines, and "Undo: Removed the Markdown section" one line at 375 and two at 320; the history row is one 44 px control taller while there is a step. At 48rem and up nothing changes: one line, cut with an ellipsis at `--layout-history-label`. See [Slice 85.4](../roadmap/completed/85.4-close-out-fixes.md).

**Amended, 2026-12-12 — Slice 85.4 step 6 (review).** Below 48rem Redo's narrowest and widest are capped at the row (`calc-size()`, since `min()` takes no intrinsic keyword): a long unbroken word in its step (a URL as a task title) had made Redo's min-content wider than the row, so Redo ran past it (its end at 378 px beside a row ending at 280 px at 320) and the page scrolled sideways. The word now breaks inside Redo's label. Nothing else moves. JU in `close-out-fixes.spec.ts` pins it at 375 and 320. See [Slice 85.4](../roadmap/completed/85.4-close-out-fixes.md).
