# What the projects feature is made of

The shared section inputs include nullable source navigation. Canonical frames and picker
Previews pass no source link; shortcut frames pass the owner's route and section fragment.
`ShortcutPicker` groups source identities by project/page location and mounts a single registry
content component on demand in its read-only Preview disclosure. Its content reads and errors
stay with that component; Preview does not create a second gateway or copy source rows.

## Structure

```mermaid
flowchart TB
  shell["ProjectWorkspaceShell<br/>both project routes; header once; page resolution;<br/>publishes place, registers handlers"]
  navctx["NavigationContext (core)<br/>place for the tree; openPageSettings · openAddWorkstream"]
  wstore["ProjectWorkspaceStore<br/>record, progress, writes, work tree"]
  settings["PageSettingsPopover<br/>optional-page toggles, anchored to the request's source"]
  workcreate["WorkCreateDialog<br/>Name, live Parent, awaited create"]
  header["ProjectHeader → ProjectMoreMenu<br/>native menu, immediate status"]
  details["ProjectDetailsDialog · ProjectArchiveConfirm<br/>deferred native modal lifts"]
  drawer["TaskDrawerCoordinator<br/>shell selection + desktop width reservation"]
  focus["ArchiveFocusRequest<br/>root-lived Archive URL"]
  hist["ProjectHistoryStore<br/>summary, pending, transitions; OPERATION_HISTORY_REPORTER + RECEIPT_UNDO"]
  controls["ProjectHistoryControls<br/>projected into the header"]
  reg["PROJECT_PAGE_REGISTRY<br/>home · todos · archive · reflections → renderer"]
  subgraph renderers["Page renderers (ProjectPageRenderer, callback inputs)"]
    canvas["ProjectCanvas<br/>Home and work pages"]
    todos["TodosPage"]
    archive["ArchivePage → ArchivedRegion"]
    refl["ReflectionsPage"]
  end
  pstore["ProjectPageStore<br/>one page's sections + placements"]
  tstore["TodosPageStore"]
  astore["ArchivePageStore"]
  rstore["ReflectionsPageStore"]
  frame["ProjectSectionFrame<br/>chrome: drag, inline title, collapse, settings, remove"]
  sreg["SECTION_REGISTRY"]
  subgraph sections["Section contents (SectionContentComponent)"]
    md["MarkdownSection → deferred MarkdownSectionBody<br/>MarkdownSourceEditor + shared MarkdownRenderer<br/>MarkdownDraftStore (root, session drafts)"]
    tl["TaskListSection → TaskListStore (tasks)"]
    pg["ProgressSection → ProgressStore"]
    rf["ReflectionsSection → ReflectionsStore, ReflectionComposer"]
    tm["TimelineSection → TimelineStore"]
    ra["RecentActivitySection → ActivityStore (activity)"]
  end
  sc["ShortcutFrame (read-only source) · ShortcutPicker · ShortcutStore"]
  notice["ReceiptToast → shared Toast<br/>receipt Undo, Archive and retries"]
  create["SectionCreateDialog · InsertionPoint · SectionResizeHandle"]
  shell --> wstore
  shell -. "publish · register" .-> navctx
  header -. "More: tree actions" .-> navctx
  navctx -. "handlers" .-> shell
  shell --> settings
  shell --> workcreate
  workcreate -. "create callback" .-> wstore
  shell --> drawer & focus
  header --> details
  shell --> header
  shell --> hist
  header --> controls --> hist
  pstore -. "begin / committed / end" .-> hist
  tstore -. reports .-> hist
  astore -. reports .-> hist
  rstore -. reports .-> hist
  wstore -. reports .-> hist
  shell --> reg --> renderers
  canvas --> pstore
  todos --> tstore
  archive --> astore
  refl --> rstore
  canvas --> frame --> sreg --> sections
  canvas --> sc
  canvas --> notice
  canvas --> create
```

## Opening a root's Home

```mermaid
sequenceDiagram
  participant R as Router
  participant S as ProjectWorkspaceShell
  participant W as ProjectWorkspaceStore
  participant N as NavigationContext
  participant C as ProjectCanvas
  participant P as ProjectPageStore
  R->>S: /projects/:id (or /pages/:kind)
  S->>W: load(projectId): record, pages, progress, tree
  S->>S: resolve root Archive regardless of record, other pages require enabled renderer
  S->>N: publish place (root, pages, path), register handlers
  S->>C: mount renderer via NgComponentOutlet with ProjectPageRendererInputs
  C->>P: load(projectId, pageId): sections + shortcut placements, one combined order
  P-->>C: placements → frames (sections) and ShortcutFrames
  Note over W,P: live — progress on any frame for this project, record on project.*, sections via refreshSections(), tree on rootProjectId
```

## Inventory

| Part | Path | Role |
|---|---|---|
| `ProjectWorkspaceShell` | `project-workspace-shell.ts` | Both routes; header and `#history-controls` focus after render; page resolution and fallback notice; the header's `headerPath` (a workstream's ancestors, or a root's other page under its project; none on a root's first page) and `pageHeading`; publishes the place to `NavigationContext` and registers the tree's handlers (Slice 81); creator recovery at a missing project's URL, with a generic Retry when the summary read is unavailable for any reason but `not_found` |
| `ProjectWorkspaceStore`, `WorkTreeNode`, `OwnerRestoreFailure` | `project-workspace-store.ts` | Project-level state and writes; authoritative `missing` state after a not-found read; the archived owner, `readOnly` and the owner's restore (Slice 79) |
| `ArchivedBanner` | `archived-banner.ts` | Deferred banner on every page of a read-only project: names the archived owner (own, ancestor, or both), restores it through `RestoreStatusChoice`, and shows its restore failure (Slice 79); since Slice 80 says what its restore brings back, reading that count itself, or names the owner a marked project came down with |
| `PageSettingsPopover` | `page-settings-popover.ts` | A root's optional-page toggles (Slice 81): rendered by the shell for a `ProjectPlaceRequest`, opens itself with `showPopover({ source })` and `position-anchor: auto`, or as the `page-settings--sheet` with no source; registers with `LiftStack`; Escape and navigation return focus to `returnFocus`, a light dismiss leaves it; `closed` once. Since Slice 85.1 R2 a non-modal `role="dialog"` named "Pages", its host `display: contents`, ending with Done (as Escape), its closing press swallowed by `guardLightDismiss` |
| `ArchiveFocusRequest` | `project-workspace-shell.ts` | Root-scoped: Open archive's URL until the Archive heading can take focus, across shell re-creation |
| `ProjectLandingRequest` | `project-workspace-shell.ts` | Root-scoped: a new workstream's (or its toast Undo's) landing until the project's `h1` takes focus and the toast shows, across shell re-creation; ended by a navigation elsewhere (Slice 81) |
| `ProjectHeader`, `ProjectMoreMenu`, `ProgressFact` | `project-header.ts`, `project-more-menu.ts` | The breadcrumb above the `h1` (`breadcrumb`, from the shell's `headerPath`, Slice 81); the `h1` (`data-page-heading`, always the route's landing) names the current page: `heading`, the shell's `pageHeading` ("Todos", "Archive", "Reflections" on a root's other pages, which then draw no heading of their own), or else the project's name, then also `data-project-name` (Q6 (i)); below 48rem the header is four rows since Slice 85.1 R9: the path showing only its parent step (`Breadcrumb.parentOnlyNarrow`), the icon and `h1` with only More beside it, the facts line (`data-project-summary`: the status pill, the date and the "Details" disclosure that folds the description and progress), and the history row (`.project-header__history`); above 48rem history sits on the name row before More, with `reading-flow: grid-rows`; name, status, progress (a `ProgressFact`: muted "Measuring…", the percentage, "No tasks to measure" or "Couldn’t load"), target date; a projection slot for the history controls; rename/status/date/archive (Archive not offered on an archived project). More is an auto-popover menu with immediate status radios, Edit details, Open archive set apart from the status radios by a separator, then "Pages of &lt;root&gt;…" and Add workstream (described "in &lt;root&gt;", or the archived reason as a focusable no-op), read from `NavigationContext.place()`; `ProjectHeader.requestTreeAction` closes More and calls the context with More as source and return (Slice 81); and a separated danger Archive item; below 48rem More spans the gutters with a bounded height and scrolls, its first item its one tab stop (Slice 85.1 RN); deferred details and confirm dialogs return focus to More. On a workstream More is "More workstream actions", its menu "Workstream actions" and the dialog "Workstream details" (Slice 84 R4.4) |
| `ProjectDetailsDialog`, `ProjectArchiveConfirm` | `project-details-dialog.ts`, `project-archive-confirm.ts` | Native modal lifts: one draft Save and dirty-dismissal handling; separate archive confirmation, which over live workstreams lists them nested with their statuses in a scrolling region and names exactly that list at the press (Slice 80) |
| `liveDescendantsOf`, `liveDescendantIds`, `WORKSPACE_TREE` | `live-descendants.ts`, `workspace-tree.ts` | The project's live subtree as nested nodes, read by the deferred archive confirmation from the shell's store through a dependency-free token (Slices 79, 80) |
| `ProjectHistoryStore` | `history/project-history-store.ts` | The displayed project's summary, public generation/write sequence, coalesced owed reads and one transition guard; implements `OperationHistoryReporter` and `ReceiptUndo` without adopting cross-owner summaries |
| `ProjectHistoryControls` | `history/project-history-controls.ts` | Two `aria-disabled` icon buttons named by their step or reason; an available one draws the secondary edge, its own transition is `aria-busy` with the `history-pending` pulse (`HistoryControlView.pending`), and on every device the visible label is the name itself, the step or the muted reason, at 48rem and up one line cut at `--layout-history-label` (Slice 85.1 R17), or the icon alone in a project header under `$header-history-icons` (Slice 85.5 round 3c: at 800 the label showed "U…"), below it whole, wrapped between words, growing from the hit target, and a step too long to sit beside Redo takes the row with Redo under it (Slice 85.4 RU; pending names "Undo: saving a change…" and "Redo: saving a change…"); the group is `data-light-dismiss-passes`, so a press on it that closes a lift still acts (F1); "Retry history" when unreadable (R5.4); results go to the shell's toast. The shell keeps a control's focus across the creation swap, or lands on the recovery heading (R2.5) |
| `ProjectCreationRecovery` | `project-creation-recovery.stories.ts` | Storybook coverage for available Redo, pending and archived-parent blocked recovery states |
| `historyControl`, `transitionResultFeedback`, `transitionRefusalFeedback`, `crossOwnerFeedback`, `archivedHereFeedback`, `nextStepCopy` | `history/history-feedback.ts` | Pure confirmation and transition copy, exhaustive over the contract unions; a removal's Undo says it is back, any other Undo "Undid:", Redo "Redone:" (Slice 85.2 C5) |
| `PROJECT_PAGE_REGISTRY`, `ProjectPageDefinition` | `project-page-registry.ts` | Navigable kinds → renderer, label and `IconName` mark |
| `ProjectPageRenderer`, `ProjectPageRendererInputs` | `project-page-contract.ts` | What every renderer receives, `onLayoutModeChange` included (Todos, Archive and Reflections declare it and never call it) |
| `ProjectCanvas` | `project-canvas.ts` | One page's canvas: contextual insertion that reveals and focuses what it created, drag-drop, snapped resize, explicit edit receipts, one-gesture cascade removal and arrival at `#section-<id>`; read-only (no layout writes) under an archived project or ancestor |
| `ProjectPageStore`, `CanvasWriteResult`, `SectionRecoveryNoticeState` | `project-page-store.ts` | Sections and placements of one page; positioned creation that names the created placement, ID-only removal/retry, write reporting and recovery-notice state |
| `ReceiptToast`, `Toast` | `core/history/receipt-toast.ts`, `shared/feedback/toast.ts` | One docked confirmation with receipt Undo, Open archive when listed, explicit removal retry or read-only refresh retry |
| `SectionCreateDialog` | `section-create-dialog.ts` | Section or shortcut creation at the selected canvas position; the Section/Shortcut choice is an F2 choice group and its help line follows it (Slice 85.2 C1) |
| `InsertionPoint`, `SectionResizeHandle`, `ResizeGuide`, `WidthMenu`, `gridInsertionGaps`, `gridStartColumns`, `spanLabel`, `moveDirectionFor`, `ScrollHold`, `focusFirstShown` | `canvas-chrome/` | Insertion overlays, snapped end-edge resize with its column guide and span wording (Slice 85.5), the Width menu, sparse-grid gap targets and replayed grid start columns, grip move keys, the hold that keeps the working placement still while placements, or the header, above it grow, and the focus return to a card's control that shows (a folded card's tools do not, round 3d) |
| `CanvasMotion`, `MotionChange`, `MotionRun`, `MotionKind`, `MotionPace`, `MotionTechnique`, `SortedPlacement`, `SnapPlacement`, `SnapChange` | `canvas-chrome/canvas-motion.ts` | Every canvas animation (Slice 85.5, steps 5 to 6b): `run(change)` applies a change in a View Transition (`discrete`, no gesture running), by FLIP of the placement wrappers (`elsewhere`, or a discrete change without View Transitions) or at once (`instant`, or any change under reduced motion); during a gesture it holds a change from elsewhere (a discrete one lands at once) and `endGesture` plays it by FLIP after the next render unless an instant change supersedes it; `trackSort`/`slidePlates`/`endSort` slide the grid sort's plates; `snap(change)` renders a pointer resize's snap or rollback at once and slides the moved plates, reveals the resized plate's growth by a clip and slides the end-edge chrome (step 6b); `beginGesture` and `skip`; durations from the `--duration-*` tokens through a probe; provided by `ProjectCanvas` |
| `MoveHint`, `GRID_MOVE_HINT` | `canvas-chrome/move-hint.ts` | The grid grip's hint (Slice 85.5, step 6a): "Up and Down move in reading order.", the grip's description, shown with its keyboard focus until Escape |
| `FLOW_ONLY_QUERY`, `canvasDisplayMode`, `flowOnlyViewport` | `canvas-chrome/display-mode.ts` | Flow only on mobile (Slice 85.5, after Gate 2): the query `(max-width: 48rem), (pointer: coarse) and (orientation: portrait), (pointer: coarse) and (max-height: 30rem)`, the displayed mode (the stored one, or flow with the flag off or on a flow-only viewport), and a live signal of the query. A display rule: nothing is written |
| `LayoutPicker`, `LAYOUT_READ_ONLY_REASON` | `canvas-chrome/layout-picker.ts` | The canvas's layout picker (Slice 85.5): an inset track whose pressed segment sits on a raised thumb that slides; two `aria-pressed` buttons, "Flow layout" and "Grid layout", in a "Layout" group with one Tab stop (`toolbarKeydown`, `toolbarFocusin`), Enter or Space choose, the pressed one emits nothing; one tip on its start side on fine-pointer hover and keyboard focus, hidden by Escape anywhere and hoverable (WCAG 1.4.13); read-only: focusable, `aria-disabled`, described by "This project is archived, so its layout can’t change.", which a tap shows on touch |
| `SectionToolsMenu`, `SectionToolItem`, `coarsePointer` | `canvas-chrome/` | The touch Section menu: every tool in words, Move up and Move down through the keyboard move, an unavailable item focusable with its reason; `coarsePointer` is the touch query as a signal (Slice 85.1 R8) |
| `TodosPage`, `TodosPageStore` | `pages/todos-page*.ts` | §34's chronology with task complete/reopen checkboxes, one-way workstream Complete, serialized writes and Remove task, canonical content links, descendant owner-history links and committed Remove/Complete toasts; read-only: no checkbox, Complete or Remove task, and the hidden-count sentence (Slice 79) |
| `ArchivePage`, `ArchivePageStore`, `ArchivedRegion` | `pages/archive-page*.ts`, `archived-region/` | §31's ready-only root projection, owner-first recovery copy, each row's origin as a linked path written with the breadcrumb's inline variant (`originPaths`, Slice 81; a fragment only to a live section on a canvas, and a Reflections origin links its page, Slice 82.3 R1.1), Restore toasts and descendant owner-history links; a workstream row restores through the shared `RestoreStatusChoice` and says "Comes back with N workstreams" when it has a group (Slice 80); the intro links Settings › Archived projects (Slice 82.3 R4.3) and says that anything archived on its own stays until restored, which is what an item's own cause says ("Archived on its own", Slice 84 R6.2); an item is an `article` named by its `h2`, the name and its restore control (a full-size Restore) on its first row, the control wrapping under the name when there is no room, then two muted lines of facts, a hairline between items (Slice 85.2 R10); the page adds no padding of its own and is at most the reading width (Slice 81.1 R2.2, Slice 85.2 RCL) |
| `ReflectionsPage`, `ReflectionsPageStore` | `pages/reflections-page*.ts` | §36's page, the completed-work picker, the journal; the explicit Add container and reflection writes report to the header's history; read-only: no composer or Add container, and the hidden-count sentence (Slice 79); each entry's origin names its page: "Reflections page", "&lt;root&gt; · &lt;section&gt;" on the root's first page, named by its project (§23), "&lt;workstream&gt; · &lt;section&gt;" (Slice 85.2 R13); "Reflections", "All of this project’s reflections, newest first.", "3 reflections" and "Write a reflection on this page" (L6-021); with more than one Reflections container the composer names the one it writes into, "Writing into &lt;container&gt;" (§36, step 11's review); no gutter of its own, in the reading-width column (RCL). An empty `ReflectionsSection` on a root's first page says "No reflections here yet." and, when the Reflections page is on, "N more on the Reflections page" as a link; `ReflectionsStore.elsewhereCount` reads the root's journal only then, quietly (R13) |
| `SECTION_REGISTRY`, `SectionDefinition` | `sections/registry.ts` | §29; each type's `icon` is an `IconName`, never shared with a page kind except Reflections; `summary: true` (Task List only) asks for `reportSummary` (Slice 79); `arrival: true` (Task List only) asks for the arrival members (Slice 82.1) |
| `SectionContentComponent`, `SectionContentInputs` | `sections/section-contract.ts` | What every content component receives; `reportSummary` only a `summary: true` type does, and `arrival`, `reportArrival` and `arrivalMayMove` (with `TaskArrival` and `ArrivalOutcome`) only an `arrival: true` type does |
| `ProjectSectionFrame` | `sections/section-frame/` | Plain named heading, the reported summary after it ("12 tasks", Slice 79), roving Collapse/Move/Rename/Settings/Remove toolbar on one line on a fine pointer, on touch one labelled Section button and menu (`SectionToolsMenu`, Slice 85.1 R8), inline name draft, frame collapse alert; read-only: collapse alone, toggled locally |
| Six section types | `sections/{markdown,tasks,progress,reflections,timeline,activity}/` | Content components and their stores |
| `ShortcutFrame`, `ShortcutPicker`, `ShortcutStore`, `shortcutSourceLocation` | `shortcuts/` | §27's shortcuts, on Home or a workstream's Work canvas; one wording for a source's location; a source on a switched-off page says so with no Open source (Slice 82.3) |

The header, section and shortcut frames consume shared plane tokens; their ownership and component composition stay unchanged.

`canvas-chrome/toolbar-keys.ts` owns roving keyboard and focus-entry behavior. The canvas
hosts the persistent "Add section" button outside its drop list and suspends insertion during sorting.
`ProjectPageStore` holds pending collapse/span intent and per-placement collapse errors;
shortcut frames show the same toolbar behavior with a Read-only source cue and unlink Remove.

*Slice 85.2 R15.* Progress shows one figure and the line "Measured by … · Change"; Change discloses the formulas as an F2 choice group. *Slice 82.2.* Progress's formula buttons sit in a `role="group"` and show their pressed state with the shared selected edge (`--control-selected-edge`, R3.1), apart from focus. `ProjectArchiveConfirm` shows its changed-list status line; dialog footers are `.lift__actions` ([decision](../../../decisions/2026-11-dialog-actions-end-with-the-commit.md)).
