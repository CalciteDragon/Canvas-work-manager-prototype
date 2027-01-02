# Projects

Root Archive's native dialog presents only the domain's currently restorable archived items, highest
ready owner first. Restoring an owner can reveal independently archived children; blocked descendants
are absent from the list. Archived-root recovery is in workspace Settings or the archived banner.
Archive recovery uses the root's status and the pending write guard even when opened from
an archived child. The confirmation lists and counts base pages separately from workstreams.
After a write the projection reports only a total, shown as items. Archive, Settings and the
archived banner restore a base page as active without a status selector.

Root Todos and Archive rows owned by descendants link to that owner's existing header history;
the displayed project's controls retain full-history Undo and Redo. A committed write's toast
also offers Undo of its exact receipt, including a descendant-owned write.

`apps/web/src/app/features/projects` is the project workspace (§23, §26–§32): the shell
that serves both project routes and registers the navigation tree's Add page handler, the header rendered once per project with its Undo and Redo, the page renderers — a section canvas for Home and
for a subproject's work page, and the Todos and Reflections projections for a root — the section
registry and its canvas types, shortcuts on Home and Work canvases, and the root-wide Archive
recovery dialog. It is the largest feature and where most of the product learning happens.

**Code:** `apps/web/src/app/features/projects` and its `history/`, `pages/`, `sections/`,
`shortcuts/`, `archived-region/` · **Tests:** `*.spec.ts` beside each file; stories for
the canvas, frame, pages, shortcuts and archive list · **Parent:**
[web](../overview.md)

Markdown renders and edits source through a deferred body and presentational source editor, and
is the first type in the picker. A changed draft left by Close or navigation comes back on the
next Edit, for the app session, with Discard draft (Slice 79). Slice 102 saves idle edits after one
second; an acknowledged save remains on the canvas, and a conditional write pauses on an externally
changed source rather than replacing it automatically. A Task List's frame header says
"N tasks" after its name, and its drag hint covers quick-add instead of moving the rows (Slice 79). Rich Text is retired and absent from the registry. Live and
recreating history copies are refused on load with reset or reseed guidance; the historical
schema-version-6 converter was removed in Slice 66.

## Responsibilities

- `ProjectWorkspaceShell`: both §68 project routes; resolves the page positively (root,
  navigable kind, renderable and enabled) and falls back with a notice that survives the redirect.
  A subproject opens its work canvas; a legacy root Archive URL redirects to Home and opens recovery.
  It publishes its place to core's `NavigationContext` and registers `openAddPage` while mounted. The workspace is one grid track: header, notice,
  renderer. After project
  creation Undo it renders creator-only recovery at the original project URL; if the history read
  fails while that project is missing, the unavailable state offers a generic Retry — but not
  for a `not_found` history, which is what everyone but the creator receives.
- A project that is missing or not shared shows the shared unavailable layout, "This project
  isn’t available" with Go to Home and no id; any other failed project read is headed
  "Couldn’t load this project" with Try again and its reason under Details (Slice 78).
- The shell provides `TaskDrawerCoordinator`, reserves desktop drawer width and keeps a transient
  root-lived `ArchiveFocusRequest` to open the dialog once after a legacy root Archive URL redirects to Home.
- `ProjectWorkspaceStore`: the project record, §39's progress, §26's writes, the `missing` state
  used by creation recovery, and the root's work tree — the things that describe the *project*
  rather than one page.
- `ProjectHistoryStore` + `ProjectHistoryControls` (`history/`):
  the header's Undo and Redo of the **displayed project's** history (Slice 41). The store is
  provided by the shell and bound to core's `OPERATION_HISTORY_REPORTER`, so every writer
  inside the workspace reports its receipts to it; it holds the server summary, the pending
  state that covers each write's owed re-read and a shared transition guard. It implements
  `RECEIPT_UNDO` for the component-owned toast; pure `history-feedback.ts` words every confirmation.
- `ProjectHeader`, `ProjectMoreMenu`, `ProjectDetailsDialog`, `ProjectArchiveConfirm`: the
  path above the name (the shell's `headerPath`: a workstream's ancestors, or the root and the page on
  a root's other pages, none on its first page); below 48rem the path shows only its parent step, the
  name row holds only More, a facts line shows the status, the date and "Details" (which folds the
  description and progress), and Undo and Redo, labelled, take the last row; above 48rem history sits
  on the name row before More (Slice 81, Q10 (a); Slice 85.1 R9, R17); the
  native menu, single-commit details draft and archive confirmation, with focus returned to More.
  Slice 103 adds `ProjectEmojiPicker` inside the Details draft for root projects, user-created
  base pages and work items, using the existing optional project icon field.
  Base pages offer Make workstream in More. Status, progress and dates appear after promotion.
  The facts, More, edit dialog and removal toasts open `ProjectArchiveDialog`, a native modal that
  renders `ArchivePage` against the root ID, including from a child. Opening does not navigate or
  write; closing keeps underlying drafts intact and returns focus to its opener or header More.
  Over live workstreams the confirmation lists them, nested, and a press names what it shows (Slice 80).
- The Add page dialog accepts a name for a new base page, with draft retention
  on refusal. The form is `novalidate`: a blank name is refused beside the field with "Enter a
  name." and focus kept there, before anything is sent. The shell supplies the callback; the workspace store uses the existing project create.
- `ProjectCanvas` + `ProjectPageStore`: one page's sections and shortcut placements in
  flow or grid, direct drag, contextual insertion, snapped resizing, inline naming and
  one-gesture removal (live rows cascade with their owner), removal feedback with Undo, plus canonical navigation to
  `#section-<id>`. Every canvas write reports its receipt to the header's history; the canvas
  retains the removal report for its receipt-specific toast Undo.
  A canvas bar above the first placement holds the layout picker (`LayoutPicker`, Slice 85.5): "Flow layout" and
  "Grid layout" as two `aria-pressed` icon buttons in a "Layout" group at the canvas's top right, absent with the
  `gridProjectLayout` flag off and on a flow-only viewport, `aria-disabled` with its reason on a read-only page; a choice goes
  through the shell's `onLayoutModeChange` to `ProjectWorkspaceStore.setLayoutMode`.
  On a phone (upright or sideways) or a touch device held upright (at or below 48rem, a coarse primary pointer in
  portrait, or one at most 30rem tall) the canvas
  always shows flow at full width, whatever the project stores, and turning the device switches it at once, writing
  nothing (Slice 85.5, after Gate 2; [decision](../../../decisions/2026-12-layout-picker-on-the-canvas.md)).
  A placement resizes from its end edge only, with a column guide beneath the cards and a span badge in the layout's
  words while it runs, or through a Width menu (a tool on a fine pointer, a Section menu submenu on touch); adding a
  section is a hairline and chip between rows, a ghost cell in a grid gap and an "Add section" button at the end
  (Slice 85.5, step 4).
  The canvas animates its layout through `CanvasMotion` (Slice 85.5, step 5): one's own switch, keyboard and menu
  moves, Width choices and keyboard resize steps (and their Undo and Redo) in a View Transition, changes from elsewhere
  by FLIP, a gesture's result at once, and nothing under reduced motion
  ([decision](../../../decisions/2026-12-canvas-motion.md)). A pointer move (step 6a) lifts the card within the
  canvas's width (flow: vertical only), shows a dashed slot at its width, slides the others (flow on CDK's transforms,
  grid by FLIP of each card's plate), autoscrolls the workspace, settles on release and holds a change from elsewhere
  until it ends; in grid the grip's hint says Up and Down move in reading order. A pointer resize (step 6b) shows each
  snap at once and animates it on each card's plate (what stays in its row slides, a card that changes rows fades in
  at its new place, a card that grows is revealed from its old edge with rounded corners, the handles and badge follow
  the edges), rolls back the same way on Escape or a cancelled touch with the resized card kept on top until it
  settles, and holds a change from elsewhere until the release (design review round 3, step 7).
  Section headings name their regions, tools form one roving toolbar on a fine pointer and one labelled Section menu on touch
  (with Move up and Move down, Slice 85.1 R8), and a persistent Add a
  section follows the drop list. Collapse and width are optimistic placement fields; collapse
  failures are reported on their own frame.
- `SECTION_REGISTRY` and the section types: Markdown, Task List,
  Progress, Reflections, Timeline, Recent Activity — each its own folder inside
  `ProjectSectionFrame`.
- `TodosPage` and `ReflectionsPage` are the root's derived read pages. `ArchivePage` is the
  root-wide recovery projection mounted only inside `ProjectArchiveDialog`. Todos owns its own
  task rows and Remove task writes; Todos and Archive link descendant owners to their header
  controls. After a committed Remove task, Todos confirms with receipt Undo and root Archive
  access in its own toast; workstream Complete and Archive Restore use the same shared feedback slot.
- Shortcuts on a canonical page (Home or a workstream's Work): `ShortcutFrame` (read-only source content), `ShortcutPicker`,
  `ShortcutStore`.
- The canvas's `ReceiptToast`: removal acknowledgement and Undo, Open archive for a listed
  removal, Retry remove after an uncertain removal and Retry refresh after a committed write's
  read failed. The toast is docked in the content track with reserved space; shared `ToastSlot`
  keeps all confirmation surfaces mutually exclusive.

## Not responsible for

- Task rows and the task detail drawer — [tasks](../tasks/overview.md), used by the Task List
  section. Todos renders its own rows and store because it has a different projection and write
  lifecycle.
- The activity feed component — `features/activity`, reused by the Recent Activity
  section.
- Rules: which page accepts which section, where a write lands, what removal does —
  all refused or resolved by the host; the UI shows the answer
  ([domain](../../domain/overview.md)).

## Read next

- [Why it exists and is shaped this way](why.md)
- [What it is made of](what.md)
- [How it works and how to change it](how.md)

The project header, section frames and shortcut frames paint the same unblurred sheet plane.
