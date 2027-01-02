# How the projects feature works

## Todos and Journal sections

Slice 89's `ProjectViewSection` reads the root Home page from the workspace store at every
depth. Its Todos and Journal renderers each provide their own live store, draft and error state.
A shortcut mounts the same view read-only. Removing a view leaves its source records intact.
Todos uses the original owner for task writes and history, and passes Open archive through
the section frame. Journal reads the full tree and writes to Home's first Reflections
container. When Home has none, Add Reflections to Home creates it explicitly.
The subject picker and failure messages use per-instance IDs so two views can coexist.

## Canvas insertion

The persistent end action uses a static `InsertionPoint` host after the drop list, projecting
the labelled ghost button. Its end identity remains available to existing browser journeys;
only before/gap points paint insertion overlays.

On touch (Slice 82.2) a before point stands in the flow above its section and shows "Add section"; a
gap point keeps its grid space and shows the same word. Since Slice 85.1 R8 a
section or shortcut on touch renders one Section button and menu (`SectionToolsMenu`) in place of its
tool row, and the insertion lines take the muted ink; the `.tool__word` rule in `_controls.scss` now
serves the Design Lab's specimen. `ProjectPageStore.removalPaintedAt` changes when a section or shortcut removal
paints; `ProjectCanvas` then sets `data-removal-settling`, which takes the pointer from every removal
control until the pointer moves 8 px from its last `pointerdown` or 700 ms pass.

`ArchivePageStore` passes the root's ready-only projection to `ArchivedRegion`. The component
words the supplied origin, cause and recovery counts without determining eligibility. Each item is an
`article` named by its `h2` (Slice 85.2 R10): a wrapping flex head holds the name at its own width and the restore
control (a full-size `.button`, or a workstream's whole `RestoreStatusChoice`) at the row's end, which wraps under a
name with no room beside it, so the name is never squeezed and the screen order is the Tab order; the facts follow as
two muted lines (what it is, where from, its history link and how it was archived; then what comes back and where),
parts joined by a decorative `·`, and a hairline divides items
([decision](../../../decisions/2026-10-archive-is-always-visitable.md)). The `.archive-page` list
adds no padding of its own inside the native dialog. Todos and Reflections fill the project track
([gutter decision](../../../decisions/2026-12-pages-keep-one-gutter.md)). Restore
uses the canonical project, section, task or reflection write and then re-reads; independent
archived children become visible only once their owner has returned. `ArchivePageStore.error()` is
an `ArchiveError` (a `Failure` with a `kind`), one of four states in precedence: a committed
restore whose re-read failed ("Restored “X”, but Archive couldn’t refresh.", Retry refresh), a
refused restore ("Couldn’t restore “X”. The archive may have changed.", or for `unreachable`
"Couldn’t reach your workspace, so “X” may not have been restored.", Try again), `stale` (a failed
read over a list on screen: "This archive may be out of date.", polite) and `load` (a failed read
with nothing on screen, `readFailure(…, 'this archive')`). Any of them pauses every Restore
(`restorePaused`, distinct from the archived-project `restoreBlocked` note) until a read of the
same root succeeds, so a stale row is never written twice. A failed read never displaces a held
write state, except that Try again hands a refusal over to its own read, which turns stale if it
fails. One `FailureMessage` renders all four, so its button keeps focus as the state changes; it is
busy (`retryPending()`) while Try again reads. A quiet live re-read and Try again (quiet when a
list is on screen) keep the message visible; a reconnect reads non-quietly and
shows "Loading archive…" while Restore stays paused; a prototype reload clears the list and error, even
with a Restore pending, and its read supersedes that Restore's refresh. A workstream row restores through the shared
`RestoreStatusChoice` (Slice 79: one option list, Active preselected, Restore at the select's height
on its bottom edge; its hooks are
`data-restore-status` and `data-restore-action`, while other rows keep `data-archived-restore`); its
chosen status is keyed by id and survives the replacement projection. The restoring row's choice is
`aria-disabled` and keeps focus, and dismissal focus looks for either Restore hook.

## Runtime flow

Section content receives `sourceLink` alongside `readOnly`: canonical frames pass `null`,
shortcut frames pass the source route and `#section-<id>` fragment, and Task List shortcut rows
use it for title navigation. Shortcut headings explain that editing happens at the source.
The picker groups identities by owner and page. Opening Preview mounts that source's registry
component with read-only inputs, stable no-op callbacks and `sourceLink: null`; content reads use
the viewer's gateway grants and failures remain inside the disclosure while Add stays available.
Only the open Preview mounts content, so source discovery never reads owned rows. A failed discovery
read is `ShortcutStore.error()`, a `Failure` ("Couldn’t load the list of sections.") rendered by
a region `FailureMessage` (`data-shortcut-picker-error`) with Try again (`retry()`) busy on
`loading()`; a re-read of the same page keeps it until it answers, another page clears it. The
picker's `createError` is its own: the failed Add's `Failure` ("Couldn’t add a shortcut to “X”. Try
again.") as an inline `FailureMessage` (`data-shortcut-picker-create-error`) with the reason under
Details, and only that source's Add is described by the sentence.

`ShortcutFrame.name` and the shortcut branch of `ProjectCanvas.placementName` call contracts'
`shortcutNameOf(source, sourceProjectName)`. Untitled sources gain their owning project in
parentheses, while a title override stays alone. The same name reaches frame controls, resize
handles, insertion labels and keyboard move announcements. Local sections still use `nameOf`.
The frame follows current resolved identity; the header displays the server's captured history
label, so an owner rename does not rewrite older steps. The frame's source line and the picker's
groups and Add names come from one helper, `shortcutSourceLocation`: the path alone on a root's
first page, "path · Page" otherwise (Slice 82.3 R2.2). `ProjectCanvas` optionally injects
`ProjectWorkspaceStore` and hands each frame `sourcePageOff`, the source page's label when that optional
root page is switched off or absent (worked out only once the context has loaded, so a reset's empty
`pages()` never reads as off); the frame then says "The Reflections page is switched off, so its source
can’t be opened. The content is read-only here." as a `role="status"` line, draws no Open source, and
still renders the content (R1.2).

The shell registers `openAddPage` on the navigation context. A request while loading waits
for the same project. The sidebar plus opens `WorkCreateDialog` with the active root fixed.
The dialog accepts a name, retains refused drafts and returns focus to the opener on cancel.
The header sends promotion through `ProjectWorkspaceStore.makeWorkstream`. After the write
the shell refreshes the sidebar and leaves the same canvas mounted.
`ProjectWorkspaceStore.createPage` trims and validates the draft, guards a single flight per
load generation, reports the child's creation receipt (`feedback: 'own'`) and requests a quiet context read only in
the generation that started it. It resolves the create's `OperationWriteReport` or a `Failure`: a refusal before sending is a
sentence with no reason, a refused write "Couldn’t add “X”. Try again." with the reason, which the
dialog shows as an inline `FailureMessage` (`data-create-work-error`) that describes the name field. On success the shell's `createPage` closes the dialog, awaits `ShellCommands.refreshProjects()`
(a failed re-read still navigates) and lands on the new workstream through the root-scoped `ProjectLandingRequest` (leaving a page URL
re-creates the shell, so a field would be lost): after it renders, `focusLanding`
(in `afterEveryRender`) focuses its `h1` and shows "Created Pantry under Kitchen." with Undo. The
toast's Undo (`undoToast`) of that create, when the result is `committed`, pushes to the parent,
focuses its `h1` and shows "Open Pantry to redo"; a stale or refused Undo, or one answering after the
route moved, stays put. A create answering after the person left moves nothing; the check reads
`Router.url`, because the shell that started it may already be destroyed (Slice 81, Q13 (b),
[decision](../../../decisions/2026-11-undoing-a-new-workstream-returns-to-its-parent.md)). Trap: in
the shell spec a held history transition keeps a pending task, so navigate and answer it before
`settle()`. The user-facing `subproject` noun is Workstream; stored identifiers stay intact.
Both lifts stay out of the initial bundle, which is measured against its ceiling in the
[Slice 81 plan](../../../roadmap/completed/81-one-navigation-tree.md). The workspace is one grid
track: header, notice, renderer.

Todos task checkboxes complete or reopen to `todo` through the canonical task gateway. Reopen
clears `completedAt` optimistically and failure restores the exact item; generation/disposal
guards discard late responses, and a queued live read runs after the shared write slot settles.
Pending toggles use `aria-disabled` and the handler resets native checked state from the store
before its first await, then reconciles again from the current row after settlement so an immediate
refusal cannot leave the browser's own state changed. Cancelled tasks retain their Complete checkbox.
Work items link to their own page and show status without an inline completion button. A failed complete or reopen is said on its row
(`rowErrors`, `[data-todo-row-error]`, linked from the control by `aria-describedby`) as
"Couldn’t complete “X”. Try again."; that row's next attempt or a load clears it. Only a failed
Remove task uses the page alert `[data-todo-write-error]` (Slice 75), "Couldn’t remove “X”. Try
again." (Slice 84 R6.1). Both are `Failure`s rendered by `FailureMessage`, the reason under Details (Slice 78).

Todos captures the task title and owner before optimistic Remove task removes the row. A committed
answer opens its own “Removed …” toast (Slice 84) with receipt Undo and Open archive, even after the final
row leaves. A failed write
retains the existing error/focus path. Receipt feedback closes on a later write, navigation or
prototype generation change. Focus enters the toast only when the acted control or body owned
focus, and dismissal falls back to a surviving row control or the heading.

1. `ProjectWorkspaceShell` reads `projectId` and optional `pageKind` from the route,
   provides `ProjectWorkspaceStore`, and loads the project, its pages, progress and work
   tree. The page renders once the context answers; the header's progress fact
   ([`ProgressFact`](../../../api/miscellaneous/typealiases.html#ProgressFact)) says a muted
   "Measuring…" until its own read answers, then the percentage, "No tasks to measure" when the
   domain counts nothing (live or archived), or "Couldn’t load" when no value has been read for
   this project — a failed re-read keeps the last value. It resolves the page positively; a non-resolvable URL redirects to the canonical
   page carrying a notice in navigation state. The notice is read when the resolved page changes, and also once
   per navigation that carries one (keyed by the router's `navigationId`, Slice 82.3 R1.3), so a fallback onto the
   page already shown still says why; a focus that redirect drops to `body` lands on the page heading. A rerun
   within the same navigation (an optimistic write's fresh resolution) and a navigation with no notice (a
   `?task=`, a fragment) leave a shown or dismissed notice as it is. A workstream's `/pages/archive` notice adds
   where Archive is ("Archive is Home renovation’s: choose Open archive under More."), from the `rootName` the
   shell passes `resolveProjectPage`.
2. It renders `ProjectHeader` once, publishes its place to `NavigationContext` for the tree,
   then mounts the registry's renderer for the page through `NgComponentOutlet` with a
   `computed()` inputs record whose callbacks are class-property arrows. A §68 redirect of a
   tree link moves no focus: it stays on the pressed link.
3. `ProjectCanvas` provides `ProjectPageStore`, which loads the page's sections and
   shortcut placements as one combined order, renders each section inside
   `ProjectSectionFrame` with the registry's content component, and each shortcut inside
   `ShortcutFrame`. Container sections provide their own row stores. The shell sets
   `shortcutsAllowed` for the rendered project's canonical page — a root's Home or, since
   Slice 65, a workstream's Work canvas — and passes the tree's root as the `rootProjectId`
   renderer input, which the canvas hands to `ProjectPageStore.load`. Every renderer declares
   `rootProjectId` because `NgComponentOutlet` sets every key; the derived pages ignore it. The
   store's shortcut live filter compares a frame's `rootProjectId` with that root, not with the
   canvas's project — on a Work canvas the two differ, and comparing the project silently missed
   every same-root change ([why](../../../decisions/2026-10-work-canvas-shortcut-destinations.md)).
   The content contract no longer carries a hierarchy-change callback. The canvas retains the
   page renderer's callback input but does not call it; pages still use theirs. Timeline receives
   `projectHierarchyRevision` to refresh its dated hierarchy after project writes.
4. Canvas controls are available without a mode: grip drag and keyboard movement reorder
   placements, inline title edits report write results to the frame, resize handles snap
   to supported widths, and insertion points open `SectionCreateDialog`. The canvas keeps
   a placement ID as the insertion anchor and resolves its current position at submit;
   `ProjectPageStore.orderComplete` withholds insertion points and blocks move writes
   when a canonical page's combined section/shortcut order could not be fully read. Writes go through
   the gateway behind the store's in-flight guards. One remove action sends only the section id;
   the domain cascades live owned rows and the canvas has no policy dialog. Every canvas write — section add, move,
   update and removal, and every shortcut placement write — runs through `reportedWrite`, which
   tells core's `OPERATION_HISTORY_REPORTER` the write began, what it committed (the response's own
   project and receipt) and that it ended. The canvas keeps the removal report for its
   component-owned `ReceiptToast`. Both listed and unlisted removals confirm; only a listed
   removal offers Open archive. An exact-actor repeated-removal receipt is reported and can offer
   Undo. A failed follow-up read offers read-only Retry refresh; an uncertain removal retains its
   exact id for explicit Retry remove with an exempt write handle. Live reads never repeat writes.
   Undo begins as an aria-disabled saving action until its owed summary read settles. Focus moves
   into the toast only from body or the removed control, and Undo morphs it in place before a
   bounded restored-heading handoff. New writes, navigation and reloads close it. Angular `@defer`
   loads the creation dialog; Archive loads `ArchivedRegion` after its read completes.
5. **Undo and Redo** (Slice 41). The shell provides `ProjectHistoryStore` and binds
   `OPERATION_HISTORY_REPORTER` to it in `providers` (not `viewProviders`), so the page store, a
   task list inside a shortcut and the Todos, Archive and Reflections stores mounted through
   `NgComponentOutlet` all report to it; `project-workspace-shell.spec.ts` asserts that binding,
   because the core token's inert default would hide a wiring mistake. The shell calls
   `load(projectId)` from its project effect; Home ↔ other root pages cross route shapes and
   re-create the shell, so every such navigation starts in `loading`. The store:
   - reads the summary coalesced (one in flight, one queued), drops a read from an earlier
     generation (navigation, `prototype.reloaded`, destruction) and a lower `revision` of the held
     history, and moves to `unavailable` when a read fails — with a read-only Retry, except after
     a `not_found` answer, which a second read cannot change;
   - re-reads on a frame naming the displayed project, any `isProjectRecordEvent` frame,
     `prototype.reloaded` (a new generation) and reconnect;
   - hands each write a handle bound to the generation it began in (a commit or end from before a
     navigation is ignored); a handle's `committed(report)` with a receipt from the held history, or
     while nothing is held, **owes a read requested after it** that reaches the receipt's revision
     (re-reading at most three times for it);
     a receipt naming another known history, or a fresh read that still names another, opens a
     cross-owner toast with Undo and Open owner unless the report has `feedback: 'own'`. Its name
     comes from the report or `projects.get`. An uncommitted handle owes a read too because a
     transport error or 5xx may have committed. Both controls stay unavailable through owed reads;
   - runs one transition at a time with the held entry's `actionId` and the held `revision`,
     adopts the result's or a refusal's summary, words it through `history-feedback.ts`, and
     re-reads after a 404, a transport failure or `history_expired`. Content is reconciled by the
     transition's live frame; a late result after destruction (undoing the displayed page's enable
     sends the shell to Home) is dropped.
   `ProjectHistoryControls` renders two icon buttons with `aria-disabled` and a guarded click (never
   `disabled`), named by `historyControl`, projected into the header's actions cell — which moves to
   its own row below 40rem so the project name keeps its width, and there both that row and the
   Undo/Redo pair wrap, so at 375 px the controls stay inside the header box instead of
   overflowing (Slice 45). Since Slice 58 the global sidebar is a drawer there, so the header has
   the full width.
   The accessible `Undo: …` and `Redo: …` names use the server summary's captured action label;
   section rename, Markdown source, collapse and resize now name their edit without a browser mapper;
   labels stored before version 6 keep their Rich Text wording. One label is said otherwise:
   `spokenLabel` says a `task.archive` entry's stored `Archived "X"` as `Removed "X"` in the names,
   the transition toasts and the refusals, as the row's Remove task and its toast do (Slice 84 R6.1).
   Transition results and refusals flow into the shell's `ReceiptToast`; project archive confirms
   “Archived {name}.” with receipt Undo after the modal closes. The More menu does not offer
   Archive on an archived project.
   The shell also binds `RECEIPT_UNDO` to this store. Same-history receipt Undo uses the held
   revision; cross-owner Undo reads and validates the owner's next step, then transitions with
   that read's revision without adopting its summary. Both paths share the header's transition
   guard and return feedback to the acting toast without setting shell feedback. Cross-owner
   failures distinguish stale/blocked, denied permission, missing action and uncertain response.
   Public `writeSequence` and `generation` signals withdraw stale toasts; Retry remove's exempt
   handle leaves the sequence unchanged. The canvas withdraws Retry remove, and refuses a removal,
   once `readOnly` is true, since a failed removal's toast can outlive an archive made elsewhere.
6. Live frames: progress re-reads on any frame naming the project; the record on
   `project.*`; sections through `refreshSections()` unless a write is in flight. A page action or
   transition frame is a `project.*` frame, so it reaches project-context refresh and page
   resolution with no new case: undoing the enable that created a displayed page, or disabling it,
   returns to Home with the existing explanation — without the re-enable offer, because there is no
   record left to switch on — while enabling or recreating a displayable page restores its tab and forces
   no navigation. Legacy Archive page records do not affect the modal. Task/reflection
   Add and Add Undo/Redo frames also re-resolve section existence because the row operation may
   own an implicit container; the
   tree on `rootProjectId`. Root pages re-read their projection on the same frames. Since Slice 39
   the tree, Todos, Archive and Reflections **also** re-read on a project-record frame
   (`isProjectRecordEvent` from contracts) from any root: a cross-root reparent, or its Undo or Redo,
   publishes one frame naming the sub-project's new root, and the root it left would otherwise keep
   showing it. Archive's live re-read keeps its list on screen rather than flashing "Loading archive…".
   Every `projects.update` caller — the header's rename, status, date and archive, Todos completion,
   Archive reactivation, the progress setting — reads `project` from the `{ project, operation }`
   answer and reports the receipt to the header's history.
7. Following a Todos or Archive link to `#section-<id>` scrolls to the loaded frame,
   focuses its heading, and transiently expands a collapsed container. A task link also carries
   `?task=<id>` (Slice 82.1): when the target's type is `arrival: true`, `ProjectCanvas` neither
   scrolls nor focuses but hands the frame a keyed `TaskArrival`, and the Task List answers through
   `reportArrival` once its own read settles. `found` marks the row (`data-task-arrived`, an "Opened from link"
   pill, Slice 85.2 C2), centres it and focuses its title; `missing` shows the frame's arrival note ("The task this
   link points at isn’t in this list any more.") and focuses the heading; `unavailable` focuses the
   heading and leaves the arrival waiting for Try again or a live refresh, which mark the row without
   moving anything. Before any delayed move the list asks `arrivalMayMove`, which is false once the
   person has scrolled (wheel, touch, scroll keys) or moved focus outside the section. A key is
   answered once, so a re-render or live refresh never replays it. The drawer never opens.
8. A descendant row on root Todos or Archive derives the owner route and name from its
   projection, separate from its content link and Restore. `#history-controls` reaches the
   existing header group. The shell checks the current route fragment and loaded project after
   each render until that group exists, then scrolls and focuses it once for that URL. Leaving
   the fragment resets the arrival guard, so a later `#section-…` cannot regain history focus.
   `ProjectHistoryStore` still reads only the displayed project's actor-scoped summary.

Creation recovery uses the same project route. A not-found project read clears the record and sets
`missing`; the caller's history summary shows the recovery section only when its next Redo is
`project.add`. The section uses the normal history controls and feedback. Creation Undo/Redo frames
reload project context once per history revision, so a root tree updates after the project is
removed or restored without another history read. An actor without that anchored summary continues
to see *This project isn’t available*. If the history summary itself is unavailable, that state offers a
generic Retry for the summary read; it does not expose an Undo/Redo entry until the read confirms it
([decision](../../../decisions/2026-09-project-creation-history.md)).

`ProjectWorkspaceStore.error()` is the project read's `Failure`
([decision](../../../decisions/2026-10-failures-speak-product-words.md)). Not-found renders the
shared [`UnavailablePage`](../../../api/components/UnavailablePage.html) (`data-project-unavailable`):
"This project isn’t available", "It may have been removed, or it isn’t shared with you." and Go to
Home, with the history Retry projected beside it when the summary read failed. It has no Try again,
no Details and no id, so another persona's project reads the same as a removed one (W4-024). The
Any other failure replaces the
page with the route-focus h1 "Couldn’t load Kitchen" — the project's name and, under it, "In Home
renovation", from `ShellCommands.projectNamed` (Slice 85.2 R20); "Couldn’t load this project" when the
shell's read does not list it — over a `FailureMessage` whose sentence (`headedReadFailure`) says only
what the heading does not: "Its sections and tasks didn’t load.", or "Couldn’t reach your workspace."; Try again (the shell's `retryProject()`, which
re-reads the project and, when its read failed too, the history, so no bare header Retry is left
behind) and the reason under Details.
A re-read of the same project keeps the failure on screen, its Try again busy, until the read
answers; loading another project clears it at once.

`ProjectPageStore` keeps its two reads' failures apart from its writes' (§19). `error()` is the
sections read's `Failure` ("Couldn’t load this page.", Try again through `retry()`, kept busy
while the same page re-reads). `shortcutsError()` is the shortcuts read's: "Couldn’t load all of
this page’s sections, so adding and moving are paused.", with Try again through
`retryShortcuts()` (`shortcutsRetryPending()` while it runs). Only a successful shortcuts read
clears it; `sectionError()` holds write failures only, so an unrelated write cannot. Writes and
drag stay gated by `orderComplete()`. Each `sectionError()` write names its placement in slice
75's frame — "Couldn’t move “X”. Try again.", resize, rename, save (settings), change and remove
for shortcuts, and the section removal's own sentence — with the reason under Details; the
removal guard ("Retry or dismiss the unresolved removal…") is a sentence alone. "Loading canvas…" is a `.state-message--loading` line with
`aria-busy`; nothing else says the order is incomplete. A failed removal's `FailedSectionRemoval`
carries a `Failure`, and the canvas toast binds its reason as `detail`, opened from the toast's View details (slice 79).
A history refusal over conflicts says "Couldn’t undo." / "Couldn’t redo."; `transitionRefusalFeedback`
puts the full sentence in `reason` and each conflict's repair in `lines`, both in that view.

Section bodies say their own read failures the same way, in place of their empty sentence, with
Try again kept busy while the same section re-reads, and cleared by the next successful read,
quiet or loud: `TimelineStore` ("this timeline"), `ActivityStore` ("recent activity"),
`ProgressStore` ("progress") and `ReflectionsStore` ("this journal"); the Task List's is in
[tasks](../tasks/how.md). Each keeps its read failure apart from its writes (§19).
`ProgressStore.writeError()` is the formula write's ("Couldn’t change how progress is measured.
Try again.", beside the controls, the result kept); `stale()` is a failed re-read after a write
("This progress may be out of date.") whose Try again, `retryStale()`, is quiet.
`ReflectionsStore.createError()` ("Couldn’t add your reflection. Try again.") shows on the
composer, whose body names the sentence by `aria-describedby`, and `editError()` ("Couldn’t save
your changes to this reflection. Try again.") beside the edit form, each with Details; a
successful write after a failed read re-reads the whole journal quietly (`sync()`), so a second
failure keeps what was saved on screen. A shortcut
frame's body is its source section's component, so it inherits these.

The Todos and Reflections pages do the same for their reads (`readFailure(…, 'this list')`;
the Reflections page's journal, completed work and container reads each with their own Try
again). A failed quiet re-read over content on screen is the polite stale notice, "This list may be
out of date." or "This journal may be out of date.", in a `role="status"` region mounted always,
with a quiet Try again (`retryRefresh()`, busy as `refreshPending()`; on the Reflections page it
re-reads the journal, completed work and container in turn, as any of the three can make it stale). On Todos a held load failure
is never covered by a stale notice. On the Reflections page a save whose re-read failed is
`savedUnrefreshed()`, "Saved, but this journal couldn’t refresh." with Retry refresh; it outranks
stale, and a later failed quiet read keeps it. The container add's failure is
`addContainerError()` ("Couldn’t add a Reflections container. Try again."), apart from the
container read's `containerError()`; the composer's `writeError()` is the section's sentence.

MarkdownSection is an eager shell with a deferred body and escaped source placeholder.
`placeholderTextOf` simplifies the placeholder for converted prose: it drops a backslash before
ASCII punctuation or a line break and the `&#32;`/`&#9;`/`&#13;` references the conversion writes,
so the escapes do not flash before the body renders. It is display-only, not a decoder.
The frame supplies a stable `saveConfig(id, config, guard?): Promise<ConfigSaveFailure | null>` callback through
`SectionContentInputs`; the canvas delegates to `ProjectPageStore.updateConfig`, which writes
through `mutate`'s `onFailure` so the canvas-level `sectionError` is neither cleared nor set: the
failure goes back to the section alone (L4-018). Before the first read it answers "The page is
still loading. Try again in a moment." Shortcuts pass a no-op that answers `READ_ONLY_CONFIG`. The
body mounts a fresh `MarkdownSourceEditor` for each Edit. Slice 102 requests a guarded
config save after one second of idle input, not per keystroke or during IME composition, while
keeping the editor and focus mounted. The optional `SectionConfigWriteGuard` travels through
the same awaited frame callback and gateway update; the host compares its observed section
identity and config inside the mutation's unit of work. Explicit Save writes immediately and
closes only after acknowledgement, or closes without a write when unchanged. When another
source is observed, autosave pauses until an explicit decision, even if that source later returns to its old value; intentional Save can replace that observed source, but
its own guard prevents overwriting a further unseen change. A recognized guard refusal queues
a quiet refresh of the affected canvas. Other section-config callers still use unguarded writes.
A failed save keeps the draft and shows the returned `Failure` once, on the editor
(`data-markdown-failed`, an inline alert with reason under Details). Automatic saves are serialized,
with entry typing and Preview available while a snapshot is pending; Save and Close wait for it.
An acknowledgement advances the base for just the sent snapshot and renders a truthful status;
newer text remains unsaved and queues its own idle save. While the canvas still echoes pre-save text, the acknowledged base—not that stale input—controls unchanged Save and retained-draft checks. Failure pauses automatic retry. Read-only,
unreadable, changed-identity and detected external-source changes block autosave; explicit
Save remains blocked for read-only, unreadable or a different incarnation.
`MarkdownConfigSchema` comes from contracts, where the domain enforces it on every write, so only a hand edit, or Undo/Redo replaying state recorded before Slice 64,
can store an unreadable config
([decision](../../../decisions/2026-10-section-config-validated-on-write.md)).
The editor's `ready` calls `reveal()` (Slice 81.1 R4.1, W2-022): it focuses the
source with `preventScroll` and asks its host to `scrollIntoView({ block: 'nearest' })`, so
the textarea and Save open inside the scrollport and nothing moves when the editor already
is; Preview's return to the source calls only `focusSource()`. Successful explicit Save and
Close restore focus to Edit; automatic saves do not close or shift focus. Preview renders only
the local draft, with `aria-pressed`, under a visible "Unsaved preview" caption while it differs
from the acknowledged base (Slice 79; Slice 102).

Since Slice 79 (L3-012), a changed draft outlives its editor for the app session.
`MarkdownDraftStore` holds `{ draft, base }` by section id in memory, with a unique editor owner.
Close and navigation/collapse/removal cancel unsent idle work and retain only unsaved text
(including a revert typed while an older save is in flight). Already acknowledged edits stay
in the section and retain normal Undo history. Edit `take`s a kept draft and offers it back,
saying "Your unsaved draft is back." with **Discard draft**. It does not autosave a recovered
draft until new input, and external change still announces replacement. A kept draft that now
equals stored source is dropped. Discard draft resets the editor from saved source, while
a successful acknowledgement after destruction removes its own matching kept snapshot or
rebases its own newer text, never removing another session or seed generation's draft.
The store clears on `prototype.reloaded`, and a timer from a prior generation cannot start
a write. Browser reload/reseed/persona switch still forgets unsaved drafts: wait for Saved,
or explicitly Save, before reloading. Already-sent requests are not cancelled. A synthetic
reseed recreating an identical section incarnation and config is not distinguishable by a
server-side seed epoch; the local generation only protects unsent timers and stale draft
acknowledgements. Hosted mode does not expose prototype reseed routes
([decision](../../../decisions/2026-10-markdown-source-and-rendering.md)).
The trap: `take` removes, so the store holds a draft only while no editor has it open. A section
shown twice (its canonical frame and a shortcut) shares one slot; shortcuts are read-only.

**Accessible names and state.** Progress's formula controls say what each measures (Slice 84 R7): Tasks done
(`count`), Estimate points (`weighted`) and Percentage (`manual`); the stored formula values are unchanged. Since
Slice 85.2 R15 they sit behind the measure line's **Change** (`aria-expanded`, `data-progress-change`) as an F2
`.choice-group`: Tasks done and Estimate points write at once and close, Percentage shows its field (prefilled with
the current figure, a visible `aria-hidden` "%") and its own Save, and Escape anywhere in the section closes the
choice onto Change. The Add a section dialog's help line follows its Section/Shortcut choice (C1). Recent Activity uses the feed's default empty sentence,
"Nothing has happened here yet." Timeline uses `.object-row` over shared subgrid columns.
Task titles link to their owning section and workstream titles to their project; project and
milestone rows are static. Each row's status is said in its kind's words (Slice 84 R2.2): a task's by
`taskStatusLabel`, a project's or workstream's by `projectStatusLabel`, a milestone's by the section's own map; a
value outside its kind's set says nothing. Reversed source dates are explained inline. There is no selection
or expanded detail. A read-only picker Preview has `sourceLink: null` and suppresses navigation;
a shortcut retains the item links. A Progress bar is named from what its frame displays: each frame provides
`SECTION_FRAME_NAME` (`nameOf` or `shortcutNameOf`) in its own `providers`, and outlet content
inherits it. The bar appends "progress" unless the name already says it, never uses the frame's
heading's interactive state, and is described by its own summary through a per-instance id. The Reflections composer's prompt select and the
Reflections page's subject picker carry visible `.control-label`s ("Prompt", per-instance id;
"Subject"), and so does the composer's body ("Reflection", Slice 78), so its failure's
`aria-describedby` never leaves it named by a placeholder alone; the title stays named by its
placeholder. Each shortcut picker Add is named by
its row's identity ("Add {name}, {breadcrumb} · {page}"), because a source carries no title for
`shortcutNameOf`.

## Key symbols

**Section chrome (slice 76).** Plain `[data-section-title]` and `[data-shortcut-title]`
headings name their regions and remain the create/reveal focus targets. The section's Rename
tool opens a selected current name; unchanged saves write nothing. A title click requires a
preceding mouse or pen pointerdown. `toolbarKeydown` handles Left/Right/Home/End;
`toolbarFocusin` makes any focused tool the one Tab stop. Move uses Up/Down only, and the
canvas restores its focus after successful and refused keyboard moves.

The canvas supplies rest opacity to tools and end resize, with start resize hidden until
item hover/focus. Insertion marks own a full-plus button box and show a line only on their own
hover/focus. Add a section is a sibling after the drop list; `sorting` suspends it and the
marks. End resize reaches `--space-4 / 2` into the gap and `--space-4` into frame padding;
start keeps its original straddle. Narrow layouts still hide gap marks and resize handles. On a fine-pointer canvas the width handle is visually hidden until hovering the card or its edge target, focusing the handle, or resizing; its hit area remains available. Hoverless screens keep existing touch affordances.
*Superseded in Slice 85.5 (step 4):* there is no start-edge handle; see "Slice 85.5 (step 4)" below.

`ProjectPageStore` reapplies pending `collapsed` and `columnSpan` fields in `setCanvas`,
including every `replaceSection` and `replaceShortcut`. Collapse records history normally,
but paints before the response. `collapsePending` and `collapseErrors` are keyed by placement
id and passed to frames as `Failure`s ("Couldn’t collapse “X”. Try again.", the reason under
Details). Refusals restore the confirmed field. The gateway codes
`unreachable`, `internal_error` and `invalid_response` also owe one quiet read. A read clears
an error only if it confirms the requested collapse value; the next toggle, load or generation
clears it too. The frame's alert describes Collapse.

| Symbol | Kind | Role | Reference |
|---|---|---|---|
| `ProjectWorkspaceShell` | component | Both routes, header, page resolution | [API](../../../api/components/ProjectWorkspaceShell.html) |
| `ProjectWorkspaceStore` | injectable | Project-level state and writes | [API](../../../api/injectables/ProjectWorkspaceStore.html) |
| `WorkCreateDialog` | component | Named page draft, fixed root, pending/refusal and modal focus | [API](../../../api/components/WorkCreateDialog.html) |
| `ProjectHeader`, `ProjectMoreMenu` | components | Header and its menu | [API](../../../api/components/ProjectHeader.html) |
| `ArchivedBanner` | component | A read-only project's banner: the owner sentence, its restore choice and failure (Slice 79) | [API](../../../api/components/ArchivedBanner.html) |
| `PROJECT_PAGE_REGISTRY` | const | Navigable kinds → renderers | [API](../../../api/miscellaneous/variables.html#PROJECT_PAGE_REGISTRY) |
| `ProjectPageRenderer`, `ProjectPageRendererInputs` | interfaces | Renderer contract | [API](../../../api/interfaces/ProjectPageRenderer.html) |
| `ProjectCanvas` | component | One page's canvas, contextual editing and stable callback inputs | [API](../../../api/components/ProjectCanvas.html) |
| `ProjectPageStore` | injectable | Sections and placements of one page | [API](../../../api/injectables/ProjectPageStore.html) |
| `ProjectHistoryStore` | injectable | The displayed project's summary, pending state, transitions and feedback; the reporter | [API](../../../api/injectables/ProjectHistoryStore.html) |
| `ProjectHistoryControls` | component | Header Undo/Redo icons; results go to the shell toast | [API](../../../api/components/ProjectHistoryControls.html) |
| `historyControl`, `transitionRefusalFeedback` | functions | Control names and refusal wording | [API](../../../api/miscellaneous/variables.html#historyControl) |
| `SectionRecoveryNoticeState` | interface | Removal report and recovery state consumed by the canvas toast | [API](../../../api/interfaces/SectionRecoveryNoticeState.html) |
| `SECTION_REGISTRY`, `SectionDefinition` | const / interface | §29 | [API](../../../api/miscellaneous/variables.html#SECTION_REGISTRY) |
| `SectionContentComponent`, `SectionContentInputs` | interfaces | Content contract | [API](../../../api/interfaces/SectionContentComponent.html) |
| `ProjectSectionFrame` | component | §31's chrome | [API](../../../api/components/ProjectSectionFrame.html) |
| `SectionCreateDialog` | component | Section and shortcut creation; owns pending/error state | [API](../../../api/components/SectionCreateDialog.html) |
| `InsertionPoint`, `SectionResizeHandle`, `ResizeGuide`, `WidthMenu` | components | Canvas insertion and resize controls, the column guide during a resize, and the Width menu; their marks come from the shared `Icon` | [API](../../../api/components/InsertionPoint.html) |
| `toolbarKeydown`, `toolbarFocusin` | functions | Roving toolbar movement and active tool on any focus entry | [API](../../../api/miscellaneous/functions.html#toolbarKeydown) |
| `gridInsertionGaps` | function | Sparse grid gaps that can fit a supported width | [API](../../../api/miscellaneous/variables.html#gridInsertionGaps) |
| `CanvasWriteResult` | type | Success, or the canvas create's `Failure` for its popup | [API](../../../api/miscellaneous/typealiases.html#CanvasWriteResult) |
| `TaskListSection`, `ProgressSection`, `ReflectionsSection`, `TimelineSection`, `RecentActivitySection` | components | The original five registered types beside Markdown | [API](../../../api/components/TaskListSection.html) |
| `MarkdownSection`, `MarkdownSectionBody` | components | Eager shell, deferred source rendering and awaited authoring | [API](../../../api/components/MarkdownSection.html) |
| `placeholderTextOf` | function | Display-only simplification of escaped source for the eager placeholder | [API](../../../api/miscellaneous/variables.html#placeholderTextOf) |
| `MarkdownSourceEditor` | component | Presentational draft, Preview, edit/IME events and Save/Close requests | [API](../../../api/components/MarkdownSourceEditor.html) |
| `MarkdownDraftStore`, `MarkdownDraft` | injectable, interface | Session-only kept drafts by section id: `keep`, `take`, `forget` | [API](../../../api/injectables/MarkdownDraftStore.html) |
| `ProgressStore`, `ReflectionsStore`, `TimelineStore` | injectables | Per-section stores | [API](../../../api/injectables/ProgressStore.html) |
| `TodosPage`, `ArchivePage`, `ReflectionsPage` | components | Root derived pages and modal recovery projection | [API](../../../api/components/TodosPage.html) |
| `TodosPageStore`, `ArchivePageStore`, `ReflectionsPageStore` | injectables | Their stores | [API](../../../api/injectables/TodosPageStore.html) |
| `ArchivedRegion` | component | Presentational archive list; labels domain-supplied recovery metadata, two-step guidance and the placement Restore actually produces | [API](../../../api/components/ArchivedRegion.html) |
| `ShortcutFrame`, `ShortcutPicker`, `ShortcutStore` | components / injectable | Shortcuts on Home and Work canvases | [API](../../../api/components/ShortcutFrame.html) |

## Dependencies

**Depends on**

- [core](../core/overview.md) — `WORK_MANAGER_GATEWAY` (`projects`, `projectPages`,
  `sections`, `sectionShortcuts`, `history`, `progress`, `todos`, `archive`, `journal`,
  `reflections`, `timeline`), `LIVE_UPDATES`, `OPERATION_HISTORY_REPORTER`, `RECEIPT_UNDO`,
  `ReceiptToast` and `reportedWrite`,
  `PrototypeSettings` for the layout flags and `SHELL_NARROW_QUERY` for task sheet selection.
- [tasks](../tasks/overview.md) — `TaskListStore`, `TaskRow`, `TaskDetailDrawer` inside
  the Task List section; `TaskDrawerCoordinator` provides shell-scoped selection ownership.
  Todos owns its separate task row and store.
- `shared/lifts` — `LiftFocus`, `LiftStack`, `menuKeys`, `wrapTab` (the create dialogs) and
  `guardLightDismiss` (More, Pages, the Section menu; since Slice 85.2 K1 a keyboard's click, `detail` 0, goes through) for focus, one-open ownership
  and menu keyboard movement; no transport or domain dependency.
- `shared/feedback` — presentational `Toast` and root `ToastSlot` for one confirmation, timer,
  navigation dismissal and modal suppression; no feature or core-store dependency.
- `features/activity` — `ActivityFeed` and `ActivityStore` in the Recent Activity section. A row
  that arrives later fades in; its growth above a working Task List is what `ScrollHold` holds.
- [contracts](../../contracts/overview.md) — `nameOf`, `shortcutNameOf`, `SECTION_OWNERSHIP` (through the
  registry's `kind`), `NAVIGABLE_PAGE_KINDS`, `isRootProject`, and every shape.
- `@angular/cdk/drag-drop`.

**Depended on by**

- `ShellStore` in [core](../core/overview.md) shares the `project.*` frames but does not
  import this feature.
- [prototype-tooling](../prototype-tooling/overview.md) — the Design Lab's live panels
  render `ProjectSectionFrame` and the canvas with fixtures; its inspector's layout list writes
  `projectLayoutMode` as rigging (the product switch is the canvas's `LayoutPicker`, Slice 85.5).
- [testing](../../testing/overview.md) — the web, todos, archive and reflections e2e
  journeys, plus direct canvas editing.

## Invariants and lints

- **Registry lists are pinned** — `sections/registry.spec.ts` and
  `project-page-registry.spec.ts`; `registry.spec.ts` also fails when a type incurs the
  display-name cost without a `SECTION_DISPLAY_NAMES` entry, or when a registered type has no
  `SECTION_CAPABILITIES` declaration, or when `summary: true` and a declared `reportSummary`
  input disagree.
- **Only an `arrival: true` type is given `arrival`, `reportArrival` and `arrivalMayMove`**
  (Slice 82.1), for the same NG0303 reason; the canvas passes stable callbacks and a frame that
  is not the target gets `null`. Task List is the only arrival type.
- **Only a `summary: true` type is given `reportSummary`** (Slice 79). `NgComponentOutlet` sets
  every key of the content inputs, and an input the component does not declare raises NG0303, so
  both frames add the callback (a stable class property) only for a marked definition. Task List
  reports "N tasks" ("1 task"), open and done, and `null` while loading, after a failed read, at
  zero and on destroy; the frames show nothing while collapsed. The text sits after the heading,
  not in it, so the section's name is unchanged. The canonical heading and its count wrap as one
  `.section-frame__name-row`, as the shortcut's title row does, so the header still wraps where it
  did before the count (the tools on their own line at 375) and a long name truncates beside the
  count ([why](../../../decisions/2026-11-task-list-shows-its-count.md)).
- **Archive lists what the domain projected.** `ArchivePageStore.items` passes the projection
  through unchanged; `ArchivedRegion` only words its `recovery` metadata, plus the one fact about
  the *operation* a row's button performs — that Restore appends to the end of the page.
- **Callback inputs have stable identity** — class-property arrows, `computed()` records.
- **Stores are guarded** on project, page and generation, and defer re-reads behind
  `pendingWrites`; a stale response after navigation is discarded.
- **The UI never decides a rule.** Where a write lands, whether a page accepts a kind,
  whether a removal is safe — the host answers; a refusal is shown, never softened.
- **Receipt Undo cites exactly the reported step.** The toast removes Undo when the held step
  changes or becomes blocked. Cross-owner transitions never adopt a foreign summary. Header and
  receipt transitions exclude each other. An explicit Retry remove uses the saved id after an
  uncertain response.
- **Every browser write reports**, through `reportedWrite` or `begin`/`committed`/end, with the
  project named by its **response**. A new write site that forgets leaves the header offering a stale
  step until the next frame.
- **No `#section-<id>` selector interpolation** — the canvas matches ids it loaded.
- **Tokens only** in every `.scss` here — the token lint.

## Commands

```bash
pnpm --filter web test -- projects      # the feature's specs
pnpm storybook                          # ProjectCanvas, ProjectHistoryControls, Toast, SectionCreateDialog, navigation, pages, shortcuts, archive list
pnpm e2e                                # project-history (header Undo/Redo), web, canvas editing, removal and section edit Undo, MCP, todos, archive, reflections
```

## Changing it

- **A dialog that keeps Tab inside itself:** call `wrapTab(surface, event)` from its `keydown`, with the focusable
  surface (the `tabindex="-1"` section), not the component host; never write another focusable selector. A source's
  Preview `summary` is a stop, so Tab and Shift+Tab walk every source (Slice 85.1 R1, C85-W3-006).
- **A new section type:** copy `sections/markdown/` (a view) or `sections/tasks/` (a
  container). Implement `SectionContentComponent`; add one line to `SECTION_REGISTRY`;
  declare its recovery capability in contracts (and `proseKey` for config prose); a spec and, if it renders states worth seeing, a
  story. A view that needs data provides its own store at the content boundary.
- **A new root page kind:** the contract's `ProjectPage` kinds, a renderer implementing
  `ProjectPageRenderer`, one line in `PROJECT_PAGE_REGISTRY`, the host's derived read.
  There is no generic page builder (§80).
- **A new canvas write:** `ProjectPageStore` method with an optimistic paint inside the
  `pendingWrites` guard, the gateway member wrapped in `reportedWrite` with the response's own
  project, and specs that a live frame during the write does not overwrite the paint and that the
  write reports begin, commit and end.
- **A popup or frame that must preserve input on failure:** return a `CanvasWriteResult`
  from the store; its failure is a `Failure` ("Couldn’t add the Markdown section. Try again.", the
  reason for Details), and the canvas's own refusals before sending (no insertion point, the page
  still loading, the shortcuts read failed) are reason-less `Failure`s. `SectionCreateDialog` shows
  it as an inline `FailureMessage` (`data-create-section-error`) that describes the name field. `ShortcutPicker` reports
  its pending state to `SectionCreateDialog`, which blocks Back, Cancel and Escape until a
  shortcut write settles; success closes the dialog and refusal keeps the picker error visible.
  A successful create resolves `{ ok: true, placementId }`, and closing the dialog scrolls that
  section or shortcut to its top and focuses its heading (`[data-section-title]` or
  `[data-shortcut-title]`, both `tabindex="-1"`) instead of returning focus to the insertion
  point (Slice 75). A cancel, or a create that landed after the page changed and so names no
  placement, returns focus to the opener as before.
  On entering shortcut mode, focus the persistent mode-switch control while sources load; the
  dialog's Tab trap recovers focus to an in-dialog control if the active element is not present.
- **Layout that moves the scroll:** `ScrollHold` (`canvas-chrome/scroll-hold.ts`) is the one
  mechanism. It keeps the working placement (the one holding focus, or the last one pressed) still
  while placements above it change height, or anything else above the canvas in its scroller does (the header's
  history row while a write is in flight; `attachScrollHold` observes the earlier siblings of the host and of each
  ancestor up to the scroller, Slice 85.5 round 3c), lets any scroll since its last check stand as the new
  baseline the moment its `scroll` event fires (except the browser's clamp to the scroller's new end, which is not the
  person's scroll), and holds nothing at offset 0, off screen or mid-drag. The canvas host sets
  `overflow-anchor: none` so native anchoring never corrects the same growth too. A reveal that
  scrolls (a quick-added row, a created placement) is a scroll like any other and is not undone.
- **Browser geometry:** add the assertion to `apps/e2e/canvas-editing.spec.ts`; unit
  specs cannot prove pointer hit-testing, touch behavior or the absence of layout shift.
- **The trap:** a page-scoped read that answers project-wide. Every read here names its
  page; the canvas once drew another page's container because one did not.
- **The re-created shell:** `/projects/:projectId` and `/projects/:projectId/pages/:pageKind`
  are two route configs, so a link between them makes the router replace the shell, and a shell
  field is gone with the old instance. That is why the transient legacy Archive landing request is
  root-scoped, the place is keyed rather than cleared, and the handler disposer removes only its own
  shell's handlers.

Plane containers use --plane-pane-background/filter or --plane-sheet-background/filter. Global token fallbacks resolve solid surfaces, and shared focus tokens draw every focus-visible outline. No spacing or layout rules change for Depth.

## Native project lifts and Archive landing

ProjectHeader owns the native More popover and defers ProjectDetailsDialog and
ProjectArchiveConfirm until requested. ProjectMoreMenu supplies menu/radio semantics and
shared keyboard movement. Status commits immediately; Edit details opens a four-field draft
with one Save. ProjectWorkspaceStore.saveDetails uses its existing optimistic project write,
sending only changed name/description/date/icon fields in one PATCH. Clean fields follow refreshes;
dirty fields retain their base. Unchanged Save closes without writing, blank name refuses,
dirty dismissal asks Discard changes, and a failed Save keeps the draft and one dialog alert
(`data-project-details-error`, an inline `FailureMessage`: the blank-name refusal describes the
name field, a failed save describes Save and keeps its reason under Details).
Slice 103's `ProjectEmojiPicker` is a draft-only child of Details: a local categorized and searchable
palette, bounded responsive scroll, labelled native buttons, default clearing (`null`), and a custom
input validated as one standardized RGI emoji string (listed choices only on older engines).
The child emits a string or null; Details holds the draft and `saveDetails` paints the existing icon
field optimistically via its normal guarded write/history path. No API, contract or storage change.
Existing icon values outside the palette remain untouched unless explicitly replaced. The inline
picker returns focus to its opener and intercepts Escape before the Details modal; search/custom
Enter cannot submit the outer form and composing Escape/Enter do not dismiss or select.

Discard clears that error before the header returns. Archive confirmation uses the existing
archive callback, keeps header Undo and returns focus to More, including refusal.

**What comes down is listed, and the press names it (Slice 80).** `ProjectArchiveConfirm` computes
the live subtree itself, with `liveDescendantsOf` (`live-descendants.ts`) over the shell's
`WORKSPACE_TREE` (`workspace-tree.ts`, provided `useExisting: ProjectWorkspaceStore`), or from its
`workstreams` input when one is given (stories, tests). Non-empty, it renders the count in the
heading and each one as static text with its status in nested `<ul>`s inside a named, focusable
region (`data-project-archive-list`, `data-project-archive-row`) that scrolls by itself; the commit
says Archive all. Empty, the words are the ones it always had and the domain decides. Both forms
share the same two buttons, with focus starting on Cancel. The list is live: a frame that changes the
tree while the dialog is open updates the list and the ids together, and one that empties it moves
focus to Cancel. `archive` receives **the ids on screen at the press**. **The trap is the bundle:** the header and the store are
initial code, so neither carries the list; the token has no runtime dependency, because importing
the store class into the deferred chunk re-splits the store's dependencies into extra initial
chunks (about 0.5 kB measured). The late refusal is the store's: `projectWriteSentence` takes the
failure code and the archived owner, an archive's `rule_violation` reads "Nothing was archived: the
workstreams under “X” changed since the list was shown. Choose Archive again to see the current
list." (Slice 82.3 R3.7), or "Restore “Owner” first." under an
archived owner, where no tree holds what is live and the first sentence would loop. Any
`rule_violation` on a project write queues `refreshContext`. The stores' `archiveCascadeCount` and
`restoredCascadeCount` come from the response, so an `operation: null` retry invents no count.

A refused project write is the store's `writeError()`, a `Failure` named by what it was for
("Couldn’t rename “X”. Try again.", change the status, description, layout or date of, archive, or save
the details of): `[data-project-write-error]` in the header, or the details dialog's alert while
it is open, each with the reason under Details (Slice 78). A page toggle's failure is
`pageWriteError()` in the page settings: "Couldn’t turn on the Todos page. Try again.", or, when
the toggle committed but navigation's read failed, "Turned on the Todos page, but navigation
couldn’t refresh." with Retry refresh (`[data-recovery="retry-refresh"]`, which re-reads only).

The store also says whether the project is read-only (Slice 79). `archivedOwner()` is the
**outermost** archived project among the breadcrumbs and the project itself, `null` on live work,
and `readOnly()` is its being set: an archived workstream and an archived root both count. Work
under an archived ancestor is archived itself (an integrity invariant since Slice 82.4), so the
banner names its owner when it came down with one, or says both are archived. Being computed from the context,
it follows every context read, live frames included; a failed quiet refresh keeps the last one.
`restoreOwner(ownerId, status)` restores that owner, which may be an ancestor, so it is not
`writeProject`: it paints nothing, holds the project-write count (so `restoreBlocked` and the
header hold still, and `restorePending()` is set), runs inside `whileWriting`, and on success
replaces the owner's record in the breadcrumbs (or the project itself), moves the context epoch
and re-reads the tree. It reports the owner's id and name; another owner's restore is reported
with `feedback: 'own'`, because the shell shows its toast (Slice 82.3 R3.4). It refuses, without a request, a stale owner, a load in progress and any
project write already running, header writes included. Its failure is `restoreFailure()`, an `OwnerRestoreFailure` naming the owner,
never `writeError()`: "Couldn’t restore “X”. Try again.", or, without Try again (`retryable`
false) and with a queued context refresh, "…Something above it may have been archived." for a
`rule_violation` and "…It may have changed elsewhere." for a `not_found`.

The shell shows that state as `ArchivedBanner` (`app-archived-banner`), the archived variant of
`.state-message`, at the top of the main track under the header, on every page of a read-only
project and on none of a live one. It is mounted behind `@defer (when store.readOnly())` with an
empty placeholder, so it and its chunk stay out of the initial bundle (Slice 79, Open question 6
(a)); the canvas moves down once, when the chunk arrives. Its sentence names the owner: "“X” is
archived." or, when both are archived, "“X” is archived, and so is “Y”, which holds it.". Since Slice 80 a project archived with its owner reads "“X” was
archived with “Y”. Restoring “Y” brings it back.", and an owner with a group adds "Restoring it
brings back N workstreams as they were.": the banner reads `projects.archived()` itself for that
count, keyed on the owner so a later owner reads again and an older answer is dropped, because the
store holds no archived descendants, and no answer leaves the plain sentence. `restoreOwner` applies
the response's `cascaded`, or a marked page would briefly find itself the next owner. Its `RestoreStatusChoice` starts on Active for each owner, is
pending with `restorePending()` (the banner is `aria-busy`) and natively disabled while another
project write runs; `restoreFailure()` for the current owner renders inside it, inline, with
Details, and with Try again (repeating the last status) only when `retryable`. The shell's
`restoreFromBanner` calls `restoreOwner` and, once it resolves a result, moves focus to
`h1[data-page-heading]` when no owner is left (the own project adds no toast; another owner gets
`restoredProjectFeedback` with Go to it and Undo, Slice 82.3 R3.4), or to the banner's status select
when the next owner takes its place.
`readOnly` is also a renderer input (`ProjectPageRendererInputs.readOnly`), declared by every page.
`ProjectCanvas` reads it as `layoutEditable()` (`orderComplete() && !readOnly()`): with it false
there are no insertion marks, no end or empty-canvas add (an archived empty canvas says "This page
has no sections."), no resize handles, drag is disabled, and the inline unknown-section frame drops
its toolbar. It passes `readOnly` to `ProjectSectionFrame` and `ShortcutFrame`. The section frame
drops Rename (and title-click rename), Move, Settings and Remove, closes an open settings panel and
a rename when it turns read-only (a rename already saving closes when its answer arrives), and hands `readOnly: true` to its content, whose config
writes answer `READ_ONLY_CONFIG`; the shortcut frame drops Move and Remove and keeps Open source.
Both keep collapse as the toolbar's tab stop (the shortcut frame resets a roved-away `tabindex`)
and toggle a local `linkedSignal` view instead of emitting `collapseToggled`. Its source is a `computed` key
(id, stored `collapsed`, `readOnly`), so another record, a changed stored state or `readOnly`
changing resets it to the stored state while a quiet re-read of the same state keeps it,
and the section frame's local view overrides `transientlyExpanded`. The canonical Task List's
read-only rows are static `TaskRow`s (`link` null: a plain title, no drawer, no drag) and its
empty sentence is "No tasks."; a shortcut's rows keep their source link and "The source has no
tasks yet." Todos drops its task checkbox and Remove task under `readOnly`
(links stay); while a write is pending, the other rows' Complete and Remove task are `aria-disabled`
with a guarded click, never `disabled`, so focus stays put. The Reflections page folds `readOnly`
into `pageWritesBlocked`, so neither writing region (the composer with Add reflections container,
and the completed-work subject picker) renders; the journal stays. The domain
answers an archived root's two reads with no rows and `hiddenItemCount`; each store exposes it as
`hiddenCount()` (0 when absent, and after a failed read), and each page's empty element says
`hiddenCountSentence` (`pages/hidden-count.ts`): "Restore to view N hidden todos." (or
reflections, singular for one) above 0, else its ordinary sentence. One string helper rather than
template branches, for the bundle ceiling. Going read-only closes an open task drawer through
`TaskDrawerCoordinator.close()`. Rename and Parent (More › Edit details…) stay in the header. An
archived root's Archive dialog tells the person to close it and restore the root from the banner or
Settings; recovery remains blocked while the root is archived. Its choice keeps a picked status through
a refreshed record of the same owner; a restore that lands after the route moved to another project
moves no focus.

All surfaces register with shared LiftStack; custom work/section creation dialogs retain
their existing CDK traps and adopt the lift paint. The canvas releases section creation's
registration on page/context changes and destruction, without scheduling focus into the old
view. The shell provides TaskDrawerCoordinator
and reserves --layout-drawer-width while desktop details are open. Task List sections own
native opening and focus; no feature writes bypass the gateway.

`openArchive(returnTo)` opens the header-owned `ProjectArchiveDialog` without navigating or writing.
The dialog uses `ArchivePage` with the root ID and a null page ID, retaining the root's read-only and
pending-write guard. Only that modal renders recovery. A legacy root `/pages/archive` request replaces
its URL with `/pages/home` and records a transient target in root-lived `ArchiveFocusRequest.archiveUrl`;
a matching successful landing consumes it once, and a competing navigation or cancellation clears it.
Legacy workstream Archive URLs still fall back to their canvas with guidance. Ordinary close restores
focus to the opener or the header More button if it vanished; navigation, including ignored same-URL
navigation, closes the modal without stealing the destination's focus.

Archive restore toasts name the returned item's breadcrumb and page, with canonical Go to it and
receipt Undo. A switched-off origin page gets explanatory copy and no Go to it. Project restore
links to its own route. Settings recovery offers Go to it and Undo through a history store it provides
itself (Slice 82.3). The archived banner's restore of another owner shows the same toast from the shell, with
`restoreOwner`'s report and count; the page's own project stays toast-free. Restore focus observes the native toast action until it has a nonzero layout box,
inside the existing pending task. It moves focus only while the removed control or body still
owns it at that point. Closing the toast, a newer Restore or component destruction cancels and
settles the observation; dismissal falls back to a surviving Restore (in Settings, the restore
choice of the row now at the restored row's place) or the heading.

| Symbol | Kind | Role | Reference |
|---|---|---|---|
| ProjectDetailsDialog | component | Single-commit project draft | [API](../../../api/components/ProjectDetailsDialog.html) |
| ProjectArchiveConfirm | component | Modal archive confirmation; lists live workstreams and names them at the press | [API](../../../api/components/ProjectArchiveConfirm.html) |
| ArchiveFocusRequest | injectable | Transient legacy root Archive URL landing request | [API](../../../api/injectables/ArchiveFocusRequest.html) |
| ProjectArchiveDialog | component | Root-wide native recovery modal, shared by every opener | [API](../../../api/components/ProjectArchiveDialog.html) |
| ProjectLandingRequest | injectable | Cross-shell landing of a new workstream and its toast Undo (Slice 81) | [API](../../../api/injectables/ProjectLandingRequest.html) |


Task Lists disable CDK sorting within a list. The dragged list announces cross-list movement and clears that hint on drag end; dropTask still calls receive only for a different container. Read-only Task Lists pass sourceLink into TaskRow and distinguish an empty source. Todos uses the same object-row anatomy and taskMeta while retaining its own write store and exact status hooks. ArchivedRegion renders static object rows with separate Restore controls. Progress emphasises the pressed formula, without a lone primary. Settings archived-project cards show ancestor names only or Top-level project.

*Slice 82.2 (step 5).* `ProjectCanvas` injects `ProjectHistoryStore` optionally and, when its store's `error()` goes from a failure to `null` while history's `readState` is `unavailable`, calls `retry()` once (R5.4); the header's button reads "Retry history". `ProjectArchiveConfirm` keys the ids it opened with and shows its `[data-project-archive-changed]` status line when a frame changes them (R6.4). Every dialog footer is `.lift__actions` from `styles/_lifts.scss`, Cancel first and the commit last; the shortcut picker's Back takes `.lift__actions-start` (R6.2). The Reflections page projects its subject picker into `ReflectionComposer`'s `<ng-content>` before the submit button (R6.1). `MarkdownSourceEditor` shows "Unsaved preview" only while `draft() !== initialSource()` (R6.5).

*Slice 82.3 (step 3).* `SectionCreateDialog` shows a `role="group"` named "What to add" with Section and Shortcut
`aria-pressed` buttons (`data-create-section-mode`, `data-create-shortcut-mode`) and a help line naming the root
(its `rootName` input, from `ProjectCanvas`'s optional workspace) wherever shortcuts are allowed; a press keeps
focus, the footer's Back lands on the type select, and the pair is `aria-disabled` while busy (R6). The archived
banner sets `RestoreStatusChoice`'s `showSubject` when its owner is not the page's project, so the button reads
"Restore Home renovation" (R3.5). `restoreOwner` resolves `{ report, cascaded }` or `null` (R3.4). In shortcut mode the dialog is a flex column in which only `app-shortcut-picker` shrinks and scrolls,
so the help line keeps its height above a long source list (Step 8, real use).

*Slice 82.3 (step 5).* `ProjectHeader` sets `project-header--has-path` when it has a breadcrumb and renders the
Details toggle (one `ng-template`) right after the breadcrumb, both in `.project-header__path-row`, a flex row
whose breadcrumb takes the rest of the width; below 48rem the toggle shows at the row's end, aligned with the path's
last line, and the header loses the toggle's own row. At 375 a path beside it wraps once more, so the header is
about 24 px shorter rather than the 40 the plan hoped for. With no path the toggle keeps its
row after the name row (R5.3). `.object-row--finished` draws the plain inline-start edge, in forced colours too
(R5.1).

*Slice 81.1 (Gate 2).* Below 48rem `project-header.scss` puts the icon and the actions on one row
(`'icon . actions'`, the icon centred on the actions' height) and the name on its own row across the header
(`'name name name'`), with or without a path, so the name never shares its line with Undo, Redo and More. At 320
the name had about 120 px beside them and broke inside words; now no header name breaks inside a word at 320 or
375 on Home renovation, Kitchen, Archive, Reflections and Legacy attic (`narrow-layouts.spec.ts` J6), and the
phone header is one name line taller. The DOM order is unchanged (icon, name, actions), so the Tab order still
runs path, actions; only the route focus on the `h1` sits below the actions it precedes in the DOM.

**Slice 85.1 (R9, R17): the phone header's rows and the labelled history.** `ProjectHeader`'s DOM is read in the phone's order: path row, icon, `h1`, More (`.project-header__actions`), the facts line (`[data-project-summary]`, drawn only below 48rem: the status pill, the due or target date and the Details toggle), the details region (whose Status and date facts, `.project-header__fact--summarised`, are hidden below 48rem because the facts line shows them) and the history slot (`.project-header__history`, holding the projected `[projectHistoryControls]`). Above 48rem the grid areas put history on the name row before More, its column `minmax(0, max-content)` beside a name column of at least 12rem, and `reading-flow: grid-rows` keeps Tab in the seen order. `Breadcrumb`'s `parentOnlyNarrow` input adds `breadcrumb--parent-narrow`, which below 48rem draws only the second-to-last step, "‹ Parent", on one line. `ProjectHistoryControls` renders each control's name as `.history-control__label` (aria-hidden; the button's `aria-label` is the same string) and at 48rem and up the labels shrink to an ellipsis rather than wrap. Below 48rem (Slice 85.4 RU, C85-L3-001) the step is never cut: each control is `block-size: auto` with `min-block-size: var(--size-hit-target)`, and its label wraps between words (`white-space: normal`, no `text-overflow`, no line limit). `.history-controls` wraps, and Redo is `flex: 1 1 0` between `min-content` and `max-content`, each capped at the row with `calc-size()` (a long unbroken word, such as a URL title, is otherwise Redo's min-content and pushed it past the row; Slice 85.4 step 6), so the line break is decided by Undo's whole name beside Redo's narrowest: with nothing to undo the row is one 44 px row as before, and a step too long for that takes the row while Redo moves under it at its own width. That is the plan's stacked fallback, taken only where needed, because beside Redo a long task title's step took four lines at 320 and 375; on its own row it takes three. It lives in the component's stylesheet, not `project-header.scss`, because the flex container is the component's own; the recovery page's controls wrap the same way. The top bar's product name is a visually hidden full name plus two aria-hidden forms, the short "Canvas" drawn below `breakpoints.$product-name-short` (22rem). Covered by `project-header.spec.ts` ("phone rows"), `top-bar.spec.ts`, `project-history-controls.spec.ts`, `history-feedback.spec.ts`, `apps/e2e/comb-fixes-85.spec.ts` J9 and J17, and `apps/e2e/close-out-fixes.spec.ts` JU.

**Section chrome (December 16 update).** The section and shortcut headers use a direct icon toolbar in both wide and narrow cards. Icons wrap in tight cards and retain accessible names. The drag grip works with mouse and touch, and supports keyboard movement. Touch targets stay 44 px. The Project archive button is on the root project home only; the existing More and Details actions still open the root archive from child pages.

**Slice 85.2 K2.** The touch Section menu's items may carry `describedBy` and `takesFocus`: Collapse is described by `section-collapse-error-<id>` (a shortcut's by `shortcut-collapse-error-<id>`) while that error shows, and Settings reads "Hide settings" while its panel is open; choosing it to open moves focus to the panel's first field, and closing returns it to the menu's opener. The header's name column reads `--layout-header-name-min` (K3).

**Slice 85.5 (step 3): the layout picker.** `ProjectCanvas` renders `[data-canvas-bar]` before the drop list (and
before the empty canvas) while `showLayoutPicker()`: the `gridProjectLayout` flag on and the viewport not flow-only
(`flowOnly`, below; it was "wider than 48rem" until the post-Gate-2 change). The bar holds `LayoutPicker` at the inline end, `[mode]` the
`projectLayoutMode` input (the stored choice, not `layoutMode()`, which the flag or a flow-only viewport forces to flow) and `[disabled]` the
`readOnly` input; it is **not** gated on `layoutEditable()`, because a layout write names no placement. A choice calls
the `onLayoutModeChange` callback input, which the shell builds as a stable class-property arrow over
`ProjectWorkspaceStore.setLayoutMode`. That write is not `writeProject`: it paints only `projectLayoutMode` at once,
so `rendererInputs` hands the canvas the new mode in the same frame, and takes a sequence number. Only the latest
choice's reply speaks on screen; any success newer than the confirmed one advances `layoutConfirmed`; the latest's
failure restores the confirmed mode with "Couldn’t change the layout of “X”."; a stale success after the latest failed
repaints the confirmed mode. The confirmed mode and the writes out belong to one load (`layoutWrites.generation`), so a
choice still in flight on the project left behind lends nothing to the next project's rollback; and `writeProject`
(a rename, a status) keeps the screen's `projectLayoutMode` in its reply and its rollback once a layout choice was made
while it was out, since it sends no layout (step 9 review). It shares the project-write count, `whileWriting` and
`reportedWrite`. **The trap:** a
second path for the same field — the old development-panel control is deleted, and `/prototype/state`'s list is rigging
that the store hears about only through the live frame's refresh. The picker's tip sits on its start side in the bar's
empty band; `keydown` marks keyboard modality, because `:focus-visible` is not reported for script focus everywhere.
Step 5 animates the switch (below); the thumb's slide is a CSS transition.

**Slice 85.5 (step 4): the controls.** `InsertionPoint` draws design A: `kind="before"` is a 24 px target centred in
the canvas's `--canvas-row-gap` holding a hairline (`[data-insertion-rule]`) and a chip (`[data-insertion-chip]`, a
plus and the aria-hidden word "Add section"), the chip scaling in with `--shadow-sm` on hover or `:focus-visible`;
`kind="gap"` is a dashed ghost cell (`--canvas-ghost-edge`) on hover or focus only. Under the touch query the canvas
sets `--canvas-row-gap` to `--size-hit-target` and pads its top by the same, the before point is that 44 px row with
the rule always drawn and a 32 px pill, and `insertionGaps()` returns none (no grid-gap controls on touch). The end
button and the empty canvas say "Add section".
`SectionResizeHandle` has no `edge` input: it is the end edge only (`data-edge="end"`), always a `slider` in the tab
order with `aria-valuetext` from `spanValueText` (flow "Half", grid "6 of 12 columns") and described by
`RESIZE_KEYBOARD_HINT`. Its `started` output fires on pointerdown and on a draft's first key; the canvas's
`startResize` sets `activeResize`, which adds `section-canvas--resizing` (other handles `visibility: hidden`,
insertion transparent) and `section-canvas__item--resizing` (`--canvas-chrome-opacity: 0` fades the frame's tools and
the touch Section button), shows `ResizeGuide` as the drop list's first child (`isolation: isolate` on the canvas and
`--z-behind` put it beneath the cards; grid columns lit from `gridStartColumns`, which replays grid auto-placement)
and the `[data-span-badge]` glass chip with `spanLabel`. `commitResize` and `cancelResize` clear it; the canvas's
`announce()` sets the live region to `''`, flushes, then sets the sentence (`spanAnnouncement`, "Resize cancelled."),
so a repeat is read again. The bar's ink is `--canvas-handle-ink`, which the item sets to the control ink on hover or
`:focus-within` over `--canvas-handle-rest-ink` at rest. The tip (`[data-resize-tip]`) opens on `:focus-visible` or a
key, closes on focusout and on Escape (a document listener; the handle's own Escape cancels a draft first and stops
there), and has a `::before` bridge so it stays while hovered. On touch the host widens to
`--canvas-handle-touch-reach` (44 px; on `section-canvas__item--at-end`, which `atCanvasEnd` marks, the 24 px gutter
plus a 4 px end margin on the editable canvas and its bar keep the 44 px inside the workspace, round 3b). The frame
in which a drag ends (release or Escape) the handle is `.is-settling`, which drops the bar's transitions so it rests at
once.
`WidthMenu` (`canvas-chrome/width-menu.ts`) is a `role="menu"` popover of four `menuitemradio`s (`spanLabel`,
the current one checked); `open()` focuses the checked one, `chosen` emits only a different span, `closed` says why
(`chosen`, `back`, `tab`, `dismiss`). The frames render it behind a Width tool after Move (outside the toolbar, so its
radios are not toolbar stops) and, on touch, `SectionToolsMenu` nests it as a submenu after Move down (Right, Enter
or Space open it, Left or Escape return). Both emit `widthChosen`, which the canvas's `chooseWidth` sends through
`commitResize`, so it is one resize in history. The frames get `widthMode` only when the layout is editable and wide.

**Slice 85.5 (step 5): canvas motion.** `ProjectCanvas` renders its layout from `displayedLayout` (mode, order and each
span, keyed by a context of project, page and `canvasRevision`), not from the store: the template's placements
(`displayedPlacements()`, the store's current placements in the displayed order), `displayedMode()`, `displayedSpan()`
(a resize preview over the displayed span), `insertionGaps()`, `atCanvasEnd()`, `resizeGuide()` and `widthMode()` read
it; writes, `resolvePosition`, `layoutEditable()` and announcements read the store. `watchLayoutChanges()`'s effect hands
every change of `targetLayout` to `present()`, which classifies it and calls `CanvasMotion.run`:
- *instant* for a first render, a context change, an add or a remove (`sameMembers`), or a change the canvas announced
  as a `gesture` (`drop()`, `commitResize()`);
- *discrete* (a View Transition) for a change the canvas announced as `own` (`chooseLayout()`, `moveWithKeyboard()`,
  `chooseWidth()`) or one that lands while the header's Undo or Redo is in flight or within `HISTORY_STEP_MS` of it;
- *elsewhere* (FLIP) for anything else.

`expectChange(kind, pace)` announces the next change and resolves when it is in the DOM (or after `EXPECTED_CHANGE_MS`);
`moveWithKeyboard` awaits it before restoring focus. A switch is paced `slow`, sets `switching` (the cards' tools fade)
and holds the canvas's `min-height` at its old height until the run finishes. Keyboard resize steps and a keyboard
draft's Escape run as discrete changes on the resize preview (`runDiscrete`), dropped if the resize ended first.
`attachScrollHold` returns its disposer with `check`, which the update callback calls (`rendered`) so the working
placement's group does not slide. The View Transition CSS is global (`styles/_canvas-motion.scss`) and hangs off
`html[data-canvas-motion]`, which `CanvasMotion` sets to the pace only while its transition runs.
**The traps:** a placement name must never be fixed (CDK's preview and placeholder are clones), so it is
`match-element` under the attribute only; a press during a View Transition is lost, so nothing that arrives on its own
may start one; and a change must never reach the template around the entry, or it renders without motion and the
displayed copy goes stale (`displayedPlacements()` falls back to the store's order only for a membership change, which
the entry lands at once).

**Slice 85.5 (step 6a): pointer move.** While a gesture runs (`motion.gestureActive()`: a CDK drag between
`dragStarted()` and `dragEnded()`, a pointer resize from `startResize(…, 'pointer')` to its commit or cancel),
`CanvasMotion.run` holds an `elsewhere` change (only the latest; a `discrete` one lands at once, so a key move's or
Undo's focus finds the new DOM) and `endGesture()` plays it by FLIP after the next render, unless an instant run (the drop's or the release's own result, which `drop()` and `commitResize()`
write right after the gesture ends) supersedes it first. Each wrapper holds one plate, the frame host or the unknown
section, classed `section-canvas__plate`. Grid captures wrapper rows and columns at pickup. The fixed targets
follow canvas scroll and use an 8 px buffer at shared boundaries; the slot's own reflow never feeds back into
hit-testing. Grid disables CDK sorting and temporarily changes CSS order for the placeholder and its siblings.
`slidePlates` animates the sibling plates, not the hit targets. Release outside returns the preview to the pickup slot
without a write; inside, the preview's index is the drop index. `dragEnded()` clears the temporary layout.
Flow keeps CDK's vertical sorting and wrapper transforms. The drag's CSS is global (`styles/_canvas-motion.scss`):
the CDK preview plate lifts and then settles onto the dashed placeholder. `[cdkDragBoundary]` is `dragBounds`, a
detached `div` whose rect is the canvas's inline extent and unbounded in the block axis (a real node, because CDK asks
the scrolled element whether it `contains` the boundary on every scroll of a drag; step 9 review); `[cdkDragLockAxis]` is `y` in
flow. `drop()` writes nothing for a drop where it started, and announces "Moved X to position n of m." after a move.
Drop indices count the displayed order, which a change from elsewhere held during the drag leaves behind the store's,
so `storePositionOfDrop` keeps the neighbour the drop showed (moved down, after the card now before it; moved up,
before the card now after it); with nothing held it is `currentIndex` (step 9 review).
`moveWithKeyboard` does nothing while `sorting()` (a drag, through its drop's settle: CDK holds the dragged wrapper out
of the list until `dragEnded`).
In grid each frame's grip is described by `MoveHint` (`canvas-chrome/move-hint.ts`, "Up and Down move in reading
order."), placed right after the grip and shown with its `:focus-visible` until Escape (`moveHintDismissed`).
**The traps:** CDK sorts by the boundary-clamped point, so a block bound makes slots unreachable; flow's sort moves
the slot with transforms (the DOM order does not change until the drop) while grid's moves DOM nodes; a FLIP of a grid
wrapper feeds its motion back into CDK's `elementFromPoint` sort; and a scaled preview is wider than the canvas.

**Slice 85.5 (step 6b): pointer resize.** `startResize(…, 'pointer')` begins the gesture and `commitResize` or
`cancelResize` ends it. Each pointer preview goes through `snapResize(id, 'fast', apply)`, which hands
`CanvasMotion.snap` the change and every wrapper with its plate and its end-edge chrome (each handle's `.mark`, never
its target, which stays at its layout place so a press there lands mid-slide, and the resized one's
`[data-span-badge]`), the resized one marked; the snap applies the preview and calls
`detectChanges()` at once (a snap is the gesture, so it is neither held nor run in a View Transition), then animates
plates and chrome only. `cancelResize` of a pointer resize rolls back through the same path on `'base'`; a keyboard
draft's Escape stays a discrete change. The release (`commitResize`) clears the preview and writes the span as a
`gesture` change, which lands at once and leaves a running snap to settle (`snap`'s animations are not `skip()`'s:
only a new gesture finishes them). **The traps:** a snap's FLIP must not move the wrappers (they hold the layout
boxes the next snap and the grid read); a width FLIP of the resized plate would rewrap its text every frame and shift
the rows below mid-slide, so its growth is a reveal instead (a `clip-path` in step 6b, a soft-edged `mask` since round 3).

**Slice 85.5 (step 7, design review round 3).** `snap` slides only a card that stays in its row (rows by the cards'
distinct tops); one whose row changes fades in at its new place on `--duration-fast`, its edge chrome with it, so no
glass card passes under another. The reveal is a two-layer `mask` (end edge and bottom) with a 40 px feather over
the old edge and 64 px of outset (`mask-clip: no-clip`, so the shadow stays), so no row's meta shows cut mid-word; a
second snap reads the shown size back from the running `mask-size`. A narrower card's
edge chrome is not animated. `snap` returns a promise that settles when its animations end: `raisedResize` (the
`section-canvas__item--raised` class, which now holds the resize's `z-index` apart from `--resizing`) stays on the card
until the last snap or rollback has finished. A pointer's `cancelResize` ends the resize inside the rollback's `apply`,
so the rollback renders without the guide and badge, and the handle's drag look keys on `.is-dragging` only (the held
button keeps `:active`). In a View Transition `CanvasMotion` marks each item that moves up `data-motion-rising` (a lower
group layer), and a switch renders the cards solid (keyed on `html[data-canvas-motion]` since round 3b); the grid grip's hint hides under
`html[data-canvas-motion]`. `moveWithKeyboard` queues a move key pressed while that placement's move is pending
(`queuedMoves`) and runs the net move once the pending one has landed; the frames no longer swallow keys while
`movePending`, and the flow grip is described by "Up and Down move it one place.". `chooseLayout` says a pointer's
choice ("Layout set to grid."), and the canvas bar fades during a resize (`canvas-bar--resizing`). A grid item is
`align-self: start`, so its handle is as tall as its card. The section and shortcut frames are `canvas-card` inline-size
containers (the Section button goes icon-only under `$card-icon-only`), and Timeline stacks its rows under
`$row-stack` as `TaskRow` does.

**Slice 85.5 (step 7, design review round 3b).** `.section-canvas--grid` is `align-content: start`, so the switch's
height hold (`holdCanvasHeight`) no longer stretches the rows in the transition's new image. `snap` fades only a card
whose row and inline place both change (its wrapper `data-motion-fading`, stacked above the rest); a card that only
moves vertically slides. Every wrapper whose plate a snap animates is `data-motion-solid` until that snap's animations
end (a later snap or `beginGesture` clears them first), and `styles/_canvas-motion.scss` paints those plates, and every
plate while `html[data-canvas-motion]` is set, on `--plane-sheet-solid` with no backdrop blur; the frames'
`background-color` transitions back to glass on `--duration-fast`. The reveal's feather ends at the old edge and its
last keyframe sits a feather past the new one. The frames' toolbars (`.section-frame__controls`,
`.shortcut-frame__controls`) are `flex: 0 1 auto`, wrap, and keep the line's end (`margin-inline-start: auto`), so a
toolbar wrapped under the name ends at the card's content edge, and in a card too narrow for it wraps its own tools;
the grip's `MoveHint` is capped at `100cqi` of the `canvas-card` container.

**Slice 85.5 (step 7, design review round 3c).** In `snap`, a fading card's opacity animation (and its edge chrome's)
waits (`delay`, `fill: backwards`) until every sliding card's box, interpolated from where it showed to where it lands,
has left the fading card's new box (`clearsAt`), turned into time on the easing's curve (`timeForProgress`), capped at
`--duration-fast`. The reveal's end-edge mask ends at the card's moving edge (its last keyframe at the new edge; the
bottom still ends a feather past). While `html[data-canvas-motion]` is set the open toast (`[data-toast]:popover-open`)
is the `canvas-toast` group on `--z-canvas-motion-toast`, unanimated. The frames render their `SectionToolsMenu` on a
fine pointer too, outside the toolbar (`.section-frame__folded-tools`, `.shortcut-frame__folded-tools`); it is
`display: none` until the `canvas-card` container is under `$card-tools-menu` (11.5rem of content, a card about
218 px), where the toolbar (`--foldable`, editable only) hides every tool but the grip, the menu shows as its icon,
and the grip's `MoveHint` is offset past the button so it still ends at the content edge; `toolbarKeydown` roves over
the tools that show. `ReflectionsSection`'s host is an inline-size container: under `$row-stack` a reflection's header
stacks its date under the title, and its text wraps anywhere. `.project-header` is the `project-header` inline-size
container; above 48rem, under `$header-history-icons` (35rem of content) `ProjectHistoryControls` shows Undo and Redo
as 44 px icons, the label hidden (the name stays in `aria-label` and `title`).

**Slice 85.5 (step 7, design review round 3d).** A folded card's tools are in the DOM but `display: none` (the
container query), so `focus()` on one does nothing and the browser leaves focus on the body. Every focus return to a
card's tools goes through `focusFirstShown(root, anchor)` (`canvas-chrome/shown-focus.ts`): the first match, in document
order, that `checkVisibility()` says shows (anything, where the browser cannot say). `RENAME_ANCHOR` (Rename tool,
then Section button) is `finishRename`'s; `WIDTH_ANCHOR` (Width tool, then Section button) is the canvas's after a
width write that began with focus in the card: once `expectChange` resolves and the next render is done,
`keepFocusShown` moves focus only if it was lost (on the body, or on a control in the card that no longer shows).
`moveBy` notes whether focus was on the card's Section button (the menu closes back to it before it emits the move); if
so focus returns to the moved card's Section button, otherwise `MOVE_ANCHOR` (the grip, then the Section button on
touch). The fold is not in jsdom, so unit cases stub `checkVisibility` (`canvas-chrome/testing/check-visibility.ts`:
hidden where an inline `display: none` is on the element or an ancestor). On a fine pointer the folded menu's host
(`.section-tools--folded`) draws its opener as a 32 px tool.

**Slice 85.5 (after Gate 2): flow only on mobile.** `canvas-chrome/display-mode.ts` holds the rule. `FLOW_ONLY_QUERY` is
`(max-width: 48rem), (pointer: coarse) and (orientation: portrait), (pointer: coarse) and (max-height: 30rem)`. The
width comes from `SHELL_NARROW_BREAKPOINT`. The height comes from `PHONE_LANDSCAPE_MAX_HEIGHT` (a phone held sideways;
`$phone-landscape-height`, kept in agreement by the token lint).
`flowOnlyViewport()` is `mediaMatches` over it (false without `matchMedia`). `canvasDisplayMode(stored, { gridEnabled,
flowOnly })` is the stored mode, or `flow` with the flag off or on a flow-only viewport.
- `ProjectCanvas.layoutMode()` is that display mode, so `targetLayout`, `displayedMode()`, the gaps, the guide and the
  drag's orientation all read flow there. The `projectLayoutMode` input (the stored choice) and every span are left
  alone, and nothing is written.
- `flowOnly` replaces the old `narrowViewport()` in `showLayoutPicker()` and `widthMode()`, so the picker, the Width
  tool and the Section menu's Width item go with it.
- The drop list carries `section-canvas--flow-only`. Under that class `project-canvas.scss` draws every item at full
  width and hides the resize handles and the gap controls. It used to be a `max-width: 48rem` media query; the class
  means the CSS and the signal change in the same render.
- `CanvasLayout` carries `flowOnly`. A change of it (a rotation, or a window resized across the rule) is presented as
  `instant`: no View Transition or FLIP, as the viewport itself jumps.
- `watchFlowOnly`'s effect runs before the template takes the change, so it still sees where focus is. If focus is in
  the canvas bar or in a card, then after the next render, where focus was lost (the body, or a control that no longer
  shows), it goes to the card's `WIDTH_ANCHOR` or else `MOVE_ANCHOR`, or, from the picker, the first card's
  `MOVE_ANCHOR` or else the canvas.
- Unit cases mock `matchMedia` for `FLOW_ONLY_QUERY` exactly. The two touch cases that predate it answer the touch
  query only, as a landscape tablet would.
- `canvas-editing.spec.ts`'s coarse-pointer journey and `comb-fixes-2.spec.ts`'s "J1 at … touch, grid" now hold the
  tablet in landscape (1366 × 1024), since upright it shows flow.

Standalone canvas previews may mount the view sections without a routed workspace.
In that case they show the Home-unavailable message and cannot submit a write.

**Canvas controls (December 16 update).** On a mouse, moving near the centered Add section label reveals it; hovering directly over the label animates the divider from the center. Touch and keyboard retain an obvious entry point. More sits at the page header’s top right and offers Add section on editable canvases. Undo and Redo sit immediately before the layout picker and keep their accessible names without visible action text.

**Disclosure motion and typography.** Section and shortcut bodies, section settings, progress settings and mobile Details open and close in document flow. Native detail previews retain their summary behavior. Reduced motion skips the transitions. Pane titles are 34 px desktop / 28 px narrow, and descriptions are 17 px at default scale.

**Flow and Grid.** Flow always shows each card at full width and exposes no width controls. It never rewrites saved grid spans. Grid restores those spans and keeps its keyboard-operable edge resize handle; the former Width menu is removed. Section removal uses the shared trash mark. With a mouse, card action icons reveal over the card or near its toolbar; keyboard focus and touch keep the actions available. A pointer hover softly fades the card edge without changing its dimensions.

**Activity feeds.** The shared list used by Home and Recent Activity shows up to 500 px at first. If older entries are clipped, See more raises the cap by 100 px and enables scrolling inside the list; See less returns it to the top.

**Route handoff.** When moving between projects, the router reads the destination context before replacing the outgoing pane. That one result is applied by the workspace store; direct loads and secondary canvas reads use a still, themed loading surface. Load failures still reach the existing error and retry views.

**Page pane tools.** The global top bar displays the current breadcrumb; the routed page pane no longer repeats it. The lower right holds Undo, Redo and, on eligible canvases, Grid/Flow. The lower left holds the archive shortcut on project Home only. The shell keeps history and mounts the canvas-owned picker template in the header; it does not duplicate layout state.

**Work items.** Add page defaults to a plain named canvas. Check Make this a work item to create it with status and progress immediately, or use Make work item later. Existing work items keep their data and URLs. Work-item panes show a chip; all project/page headers share a 250 px minimum height.
