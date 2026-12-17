# How the tasks feature works

## Runtime flow

1. `TaskListSection` (in [projects](../projects/overview.md)) provides a `TaskListStore`
   for its container and tells it which `sectionId` it owns; the store lists the rows
   through `tasks.list({ sectionId })`.
2. Each row renders as `TaskRow` with the task and its flags; the section wires the row's
   callbacks to store methods. Title or background clicks select idempotently and open
   `TaskDetailDrawer`; title Enter/Space are the keyboard path. On desktop, clicking blank canvas or pane space clears the selection through the existing close path, including draft flush and focus recovery. Controls and the narrow modal keep their existing behavior. A moved mouse/pen gesture or a
   new background text selection does not select. Checkbox, Remove task and a failure's Details
   (`summary, details` in the guard) never select. Since slice 72
   the checkbox is the shared `.checkbox` primitive over the native input, the Remove task the quiet
   trash `.tool`, and the details drawer's Close an `.icon-button` that keeps its "Close task
   details" name; the drawer's fields use `.field` and `.select`.
3. A quick create paints `pendingCreate` synchronously, then posts `{ projectId, sectionId, title }`
   and unwraps `result.task` without changing selection or opening a drawer; keyboard quick-add
   keeps focus in the add field. `create()` resolves an outcome (`added`, `refused`, `failed`,
   `unconfirmed` or `stale`). A failure owes one list read, and a same-title task whose id was
   absent at submit counts as committed. `error()` is the list read's `Failure` ("this task
   list"), shown in the section banner with Try again (`retry()`) instead of the empty sentence
   (over rows added since, `TaskListSection.bannerFailure` says "Your new tasks are saved. The
   rest of this list didn’t load."; Slice 82.2);
   quick-add stays enabled under it. `receiveError()` is a drag-receive's failure ("Couldn’t
   move the task into this list. Try again."), in the same banner with no Try again, and the
   only banner pinned off screen (`TaskListSection` binds `[appPinnedFailure]` on its root; row
   failures pin from `TaskRow` itself; see [web / how](../how.md)); a read never clears it, nor a
   failed add, row or field write, and loading another section clears them all. A successful add or receive after a failed read starts a quiet full
   read (`refresh()`, which waits for writes in flight) that clears the failure (Slice 78,
   L4-027). The trap: clear the field only when the pending entry
   is this submit's, or a refused second submit loses its draft. A completion
   paints first, posts second and reconciles from the same strict envelope, guarded as drawn in
   [what](what.md). Reopen uses `tasks.update(id, { status: 'todo' })`, clears `completedAt`
   optimistically and restores the exact saved fields on failure. Both toggle answers are
   guarded by the load generation, so a late answer cannot paint another section.
   `TaskListSection.summary` is the frame header's count (Slice 79): `tasks().length`, open and
   done, as "N tasks" or "1 task", and `null` while `loading()`, under `error()` or at zero, so the
   loading line, the banner or the empty sentence speaks instead. A pending quick-add is not
   counted until it lands. An effect hands it to
   `reportSummary`, and destroy reports `null`. The drag hint (`[data-task-drag-hint]`) is inside
   the quick-add form, absolutely positioned over it on the solid sheet: it takes no flow space,
   so the first row holds still when a drag starts, and the form's own controls turn
   `visibility: hidden` beneath it so nothing shows round its corners. Under `readOnly` (an
   archived project or ancestor, Slice 79) the section has no quick-add, its rows are static
   `TaskRow`s with no drawer or drag, and its empty sentence is "No tasks."; see
   [projects / how](../projects/how.md).
   Field edits (`updateFields`) claim, paint and raise `pendingMutations` at call time, and a
   failure restores `confirmedFields`, never an older optimistic value.
   Status and Description are drawer fields (Slice 85.2 R19), under the title, with the same
   Saving…/Saved and revert. `updateStatus` sends `tasks.update({ status })`; Done through it is a
   completion in the domain, as the checkbox's. A change that enters or leaves Done holds the row's
   `completingIds` lock for its life (the row is `aria-busy` and `complete`/`reopen` stand down);
   one between To do, In progress and Blocked takes none; nothing is sent while the checkbox's own
   write runs, and the select is `aria-busy` then. Cancelled is not offered; a cancelled task shows
   it as a disabled selected option. A successful status save calls `onProjectDataChange`, so
   Progress re-reads. `updateDescription` trims and clears an empty one; the drawer commits it on
   blur once, and Escape on a dirty description restores it. Overdue sits beside Status, in the
   select's description; the foot keeps only the owner fact.
   The drawer says product words (Slice 84 R1): Status by `taskStatusLabel`, the Priority options
   by `taskPriorityLabel` (each option's value stays the stored one), the owner fact from its
   optional `owner` input (`TaskOwner`, the kind and name; `TaskListSection` supplies it from the
   optional `ProjectWorkspaceStore` when that project owns the list, otherwise no fact is drawn,
   never the id), and "Estimate (points)" with a hint joined to the field's `aria-describedby`.
   Todos and the Reflections page use `taskStatusLabel` too; it and `taskPriorityLabel` in
   `task-meta.ts` are the only maps.
   The drawer's Title commits on Enter/blur, refuses blank text and keeps dirty drafts through
   live refreshes. Dirty compares against its last synced base title. Escape discards a dirty
   draft before blur; otherwise it closes. Blur after Enter does not send a second PATCH;
   explicit Enter retries a failed write.
   The Due date is `DateField` (Slice 85.2 R22): a text field reading "18 Sep 2026", parsed day
   first by `parseDayFirst`, with a calendar button (outside the label, so the name stays "Due
   date") that opens a visually hidden native date input's picker. Typing marks the field dirty
   and keeps its text through live frames ("Not saved yet" beside the label); blur, Enter,
   `flushDueDate()` (called first by `TaskListSection.closeDrawer`, for closes that never blur)
   and a task switch commit once, or nothing when the date equals the saved one; a picked date
   commits at once. A partial or out-of-range entry is refused with "Enter a full date, such as 4
   Sep 2026." (blur and Enter only; a flush drops it). Escape on a dirty or refused field restores
   the saved date and keeps the drawer open.
   The Description commits on blur once; `flushDescription()` (beside `flushDueDate()` in
   `closeDrawer`) and a task switch send a dirty one too, for the task it was typed on. A failed
   save reverts the task but keeps the draft it failed on, dirty, as Title's refused draft does,
   so the next blur retries it (Slice 85.2, step 11's review).
   Every write failure is a `Failure` (Slice 78): `rowErrors` ("Couldn’t complete “X”.", reopen
   and delete alike, each with its verb in `rowRetryVerbs`, which the row's Try again repeats
   through `retryRow`; Slice 82.2), `createError` (a refused add, the uncertain-commit
   sentence, or a validation refusal with no reason; only `invalidInput()`'s empty title is
   `invalid`, and only that sets `aria-invalid`) and a failed field save
   (`{ state: 'failed', failure }`, "Not saved. Try again."). Each keeps its slice-75 place and
   `aria-describedby` link to the sentence alone; the reason is a closed Details beside it —
   `FailureMessage` on the row and quick-add, and in the drawer a `[data-field-details]` outside
   the field's label, so it is neither the field's name nor its description.
4. Live frames naming a task the store holds trigger a quiet re-read unless a write is in
   flight, in which case the re-read waits. `pendingMutations` coalesces those reads;
   `loadGeneration` rejects answers crossing a container switch, and a read crossed by a
   mutation is queued again. Per-field revisions keep an old write from reverting a newer edit.
   A successful refresh clears the selected id when the task is absent.
5. TaskRow's **Remove task** (Slice 84 R6.1; the `data-task-delete` hook and `deleteRequested` keep their names)
   emits the task id to the section, which calls `tasks.archive`; the toast says `Removed “X”.`
   (`taskRemovedFeedback`) and the activity feed says Removed for `task.archived` (and "Task removal undone" or
   "redone" for its Undo and Redo, found in Step 7's real use). The
   section captures the title before the write and confirms the committed archive in a toast
   with receipt Undo and Open archive. The report is marked `feedback: 'own'` so cross-owner
   reporting opens no second toast. A failed write announces no success; a successful write
   remains acknowledged when only its quiet follow-up read fails. The toast closes on navigation,
   reload or a newer write. Focus enters it only from body or the vanished Remove task control, and
   dismissal returns to quick-add or another surviving control. Root Archive restores through
   the same gateway.
6. `TaskDetailDrawer` renders one native `<dialog>`. On desktop, `popover="manual"` and
   `showPopover()` place its `.lift--side` surface in the top layer, with `aria-modal="false"`.
   Under core's `SHELL_NARROW_QUERY`, `showModal()` opens `.lift--sheet` with
   `aria-modal="true"`. Switching between these widths closes and clears the selection.
   The section has no drawer column or named size container. The shell reserves the desktop
   width for its header and canvas ([mechanism](../../../decisions/2026-10-lifts-use-the-top-layer.md)).
   `contained` mode opens the Lab specimen in flow without entering the top layer.
7. Every explicit title or background selection focuses the drawer's `tabindex="-1"` heading
   after rendering; the next Tab reaches Title. The visually header-positioned Close control
   follows the fields in DOM order. `LiftFocus` records the row title and restores it, or
   quick-create when it vanished, only while focus still belongs to the drawer or body. A selected
   task disappearing on refresh uses the same fallback; section removal leaves focus to the
   canvas. Dirty Title Escape prevents native dismissal and discards the draft; another Escape
   closes. `closedby="none"` keeps native cancellation from bypassing that rule.
   The optionally injected `TaskDrawerCoordinator` is provided by `ProjectWorkspaceShell`.
   A selection claims both the coordinator and shared `LiftStack`; another list or lift closes
   it and clears its selection, so the same row can reopen. Destruction releases registrations
   without scheduling a competing focus handoff.
8. Todos does not render `TaskRow`: `TodosPageStore` serializes task complete, reopen and Remove task
   writes on one slot. Task toggles reset synchronously from the optimistic store value, before
   awaiting the request. Workstreams keep their one-way Complete button; cancelled tasks have
   no toggle. Both surfaces use `aria-disabled` for pending toggles and refuse intents without
   losing keyboard focus.

## Key symbols

| Symbol | Kind | Role | Reference |
|---|---|---|---|
| `TaskRow` | component | The row | [API](../../../api/components/TaskRow.html) |
| `PendingTaskRow` | component | The "Adding…" row of a quick-add in flight | [API](../../../api/components/PendingTaskRow.html) |
| `isOverdue` | function | §4's overdue rule, shared by the row and the drawer | [API](../../../api/miscellaneous/variables.html#isOverdue) |
| `TaskDetailDrawer` | component | The drawer | [API](../../../api/components/TaskDetailDrawer.html) |
| `TaskListStore` | injectable | One container's rows and writes | [API](../../../api/injectables/TaskListStore.html) |
| `TaskDrawerCoordinator` | injectable | The shell's selected Task List and open state | [API](../../../api/injectables/TaskDrawerCoordinator.html) |
| `TaskGateway` | interface (core) | The seven task operations | [API](../../../api/interfaces/TaskGateway.html) |

## Dependencies

**Depends on**

- [core](../core/overview.md) — `WORK_MANAGER_GATEWAY.tasks`, `LIVE_UPDATES`,
  `OPERATION_HISTORY_REPORTER` and `reportedWrite` (never the projects feature, which implements
  the reporter).
- [contracts](../../contracts/overview.md) — `Task`, `CreateTaskInput`, `UpdateTaskInput`,
  `TaskStatus`, `TaskPriority`.
- Shared `LiftFocus` and `LiftStack` ([web](../overview.md)) provide focus restoration and
  one-lift ownership to the Task List section. The section reads core's `SHELL_NARROW_QUERY`.

**Depended on by**

- [dashboard](../dashboard/overview.md) — task widgets share the pure `taskMeta` formatter.

- [projects](../projects/overview.md) — the shell provides the coordinator and reserves desktop
  drawer width, the Task List section provides the store; the
  Todos page owns its own row and store.
- [prototype-tooling](../prototype-tooling/overview.md) — the Design Lab's live panels
  render the six variants from fixtures.
- [testing](../../testing/overview.md) — the `TaskRow` story set and the web e2e journey.

## Invariants and lints

- **Optimistic writes are guarded and revert visibly** — `task-list-store.spec.ts`,
  including a delayed response and a failed one.
- **A stale read never paints** — TaskListStore's pending-mutation/load-generation cases;
  TodosPageStore separately uses a write epoch for its projected chronology.
- **Six variants, pinned by stories and `task-row.spec.ts`.** The arrived mark is a story too.
- **A link's arrival is answered once per key** — `task-list-section.spec.ts`: `found` marks,
  centres and focuses the title (the read-only span is `tabindex="-1"`) only when `arrivalMayMove`
  allows; `missing` and `unavailable` report without marking; a click, Tab out of the row or a
  selection clears the mark. `apps/e2e/task-arrival.spec.ts` (A1–A9) is the browser proof.
- **The row's width decides its layout** (Slice 85.5 step 6b): `TaskRow`'s host is an inline-size container, and a
  row narrower than `$row-stack` (32rem, `styles/_breakpoints.scss`) stacks its meta and Remove under the title, as
  `_controls.scss` does for every object row below `$compact`. Beside them, a Task List in a 4- or 6-column card left
  the title a letter wide (one letter per line at 1024 on touch, where the control is 44 px).
- **Tokens only** in `task-row.scss` and `task-detail-drawer.scss`.
- **Native top-layer behavior is browser-tested** — `task-lifts.spec.ts` covers viewport
  placement, phone inertness, heading-to-Title focus, forced closes, live removal and breakpoint
  changes in both themes. Unit specs stub native calls and check component decisions.
- **Quick create never selects** — `task-list-store.spec.ts`; **one drawer belongs to the
  shell** — `task-drawer-coordinator.spec.ts`, with standalone sections covered by the section spec.

## Commands

```bash
pnpm --filter web test -- tasks
pnpm storybook                       # TaskRow's six variants with the theme toolbar
pnpm --filter @cwm/e2e e2e task-lifts.spec.ts
```

Manual check the store's tests cannot replace: set Network Delay to 3 s in the panel,
tick a task, watch it stay complete while the request waits; set Failure Rate to 100 %,
tick another, watch it revert with the error and no `completedAt` in `data.json`.

## Changing it

- **A new row interaction:** the callback on `TaskRow`, the store method with its
  optimistic paint inside the guard, the gateway member if new, and a spec for the
  failure path first.
- **Subtasks (Slice 20):** the `subtasks` flag already exists in `PrototypeSettings`;
  `parentTaskId` already exists on the contract; the host already follows a parent's
  section.
- **The trap:** a `[checked]` binding alone cannot undo a refused native toggle. TaskRow resets
  immediately after emitting to its model's value; Todos resets after the store's synchronous
  optimistic prefix and before awaiting, then reads the current row again after settlement to
  handle an immediate refusal that skips an optimistic render. A late reset from a captured item
  can paint stale status onto a settled box.


Slice 77 adds [taskMeta](../../../api/miscellaneous/variables.html#taskMeta), the pure status/priority/date/overdue formatter shared by TaskRow, Todos and dashboard widgets. TaskRow's optional link input renders its title as a RouterLink and refuses selection. Its two-level editable title ancestry, toggle reset and Remove behavior remain intact. The row body uses display: contents to retain the DOM hooks on the global object-row grid. Since Slice 81.1's real use, below 40rem the title spans the row after the checkbox and Remove task sits under it beside the metadata (at 320 "Approve the cabinet measurements" had 107 px and broke inside its last word; it now has 159 px and wraps only at spaces).

**Slice 82.2.** The drawer's region also says "Saving &lt;field&gt;…" while the latest save is pending. A
typed date's status reads "Not saved yet" while the date field is dirty; Tab leaves the field and commits it
(Slice 85.2 R22). Quick-add refocuses its field after a submit and after the empty
title's refusal. A cancelled row is `object-row--finished` and keeps "Complete". An arrived row's
title shows the focus ring on script focus.

**Slice 85.1 (R4, R7, R18).** The Task List's quick-add bar stays sticky, but its stuck state no longer comes from a `scroll-state(stuck: top)` container query. A zero-height `[data-quick-create-sentinel]` sits before the form; `TaskListSection.watchStuck()` (after the first render) watches it with an `IntersectionObserver` rooted at the shell's `main.workspace` and sets `data-stuck` on `.quick-create` while the sentinel is above the scroll port (its `rootMargin` reaches far below the scroller, so a jump from below to above, such as a removal's scroll hold, still crosses an edge; the watcher is an effect on the sentinel's `viewChild`, so a bar that renders after the list's read is watched too), and `.quick-create[data-stuck] .quick-create__plate` paints `--plane-sheet-solid` with a hairline under it. A `ResizeObserver` publishes the bar's measured block size as `--quick-create-block-size` on the host, and `[data-task-row]` takes `scroll-margin-block-start: calc(var(--quick-create-block-size, 0rem) + var(--space-2))`, so `scrollIntoView` and focus scrolls stop below the bar. Step 0 found Chromium's query did match; the script keeps the plate right where the query is not supported and gives rows their clearance. Only overdue now colours a row's start edge: the four dashboard widgets, Todos (`TodosPage.overdue(task)`, `isOverdue` against now) and the Task List mark the edge with `object-row--overdue` and the word with `.object-row__overdue`; high priority keeps its "High priority" word from `taskMeta` and no class. `button.object-row__title` is underlined at rest (`_controls.scss`). Covered by `task-list-section.spec.ts`, `task-row.spec.ts`, `todos-page.spec.ts`, `dashboard-page.spec.ts`, `daily-digest-widget.spec.ts` and `apps/e2e/comb-fixes-85.spec.ts` J4, J7 and J18.

**Slice 85.2 (K4).** A task link's arrival still centres its row, then `TaskListSection.clearStickyEdge` makes the stuck bar's lower edge fall between rows: `passUnderBar` (`sections/tasks/sticky-edge.ts`, pure) scrolls on so the row the edge cuts passes wholly under the bar, or, when that would put the arrived row under the bar or the page has no room left, scrolls back so the cut row comes wholly out. A row control left partly under the bar was the dark 375 baseline's serious axe `target-size`. Covered by `sticky-edge.spec.ts` and `apps/e2e/task-arrival.spec.ts` K4 (ten heights at 375).
