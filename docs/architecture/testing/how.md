# How testing works

For Slice 45's integrated closure, run every gate — `pnpm docs:api`, `pnpm test`,
`pnpm docs:check`, `pnpm lint`, `pnpm build`, `pnpm storybook:build`, `pnpm e2e` and the four host
acceptance scripts — then use `nested-projects`, `personal-workspace` and `agent-heavy` in isolated
data. Inspect exact archive markers and IDs before and after each owner Restore; a listing is only
a current read, so a race is verified against the canonical write refusal too.

## Runtime flow

Slice 82.1 uses `ux/slice82-1.config.ts` on Slices 80 and 81's ports (web 4257, host 4357; never with another
rig), `.prototype/ux-slice82-1.json` (copied from `prototype/seeds/empty.json` before the run) and the `f162eba`
baseline in `apps/e2e/ux-output/slice82-1-baseline-web/browser` under `UX_BEFORE=f162eba`; its host runs through
`tsx` directly. `ux/comb-fixes-verification.ts` captures the four runtime contexts (`task-arrival`,
`task-arrival-missing`, `task-arrival-read-only`, `due-date-partial`; light at 1440 and dark at 375, viewport
screenshots, since where the row lands against the fold is the evidence) into `comb-fixes-contexts.json`, and runs
the core tasks. `UX_FIX` selects `contexts` or `tasks`, `UX_FIX_MATCH` reruns a subset. The rig sets
`UX_BEFORE_TREE=1`: `ux/capture.ts` and `ux/tasks.ts` otherwise read any `UX_BEFORE` as Slice 81's pre-tree
navigation, and the `f162eba` baseline already has the tree. The matrix runs through `capture.ts` (`-g "capture
matrix"`) under the same config.
Slice 82.2 uses `ux/slice82-2.config.ts` on the same ports and rules, `.prototype/ux-slice82-2.json` and the `4c40ff2` baseline in `apps/e2e/ux-output/slice82-2-baseline-web/browser` under `UX_BEFORE=4c40ff2`. `ux/comb-fixes-2-verification.ts` captures six runtime contexts (`skip-link-focused`, `progress-focused`, `row-failure`, `task-list-partial`, `history-pending`, `archive-confirm-changed`; light at 1440 and dark at 375) into `comb-fixes-2-contexts.json` and runs the core tasks into `comb-fixes-2-verification.json`, with the same `UX_FIX` and `UX_FIX_MATCH` switches. Its journeys are `apps/e2e/comb-fixes-2.spec.ts` (J1–J18; J3 and J7 measure the skip link's opacity and selected against focus, forced colours included).
Slice 82.3 uses `ux/slice82-3.config.ts` on the same ports and rules, `.prototype/ux-slice82-3.json` and the `a131e37` baseline in `apps/e2e/ux-output/slice82-3-baseline-web/browser` under `UX_BEFORE=a131e37`. `ux/comb-fixes-3-verification.ts` captures nine runtime contexts (`shortcut-source-off`, `undo-refusal-details`, `settings-restore-toast`, `cascade-restore-toast`, `marked-banner`, `archived-todos`, `late-refusal`, `legacy-attic-tree` at 1440 only, `workstream-archive-url`; light at 1440 and dark at 375) into `comb-fixes-3-contexts.json` and runs the core tasks into `comb-fixes-3-verification.json`, with the same `UX_FIX` and `UX_FIX_MATCH` switches. Its journeys are `apps/e2e/comb-fixes-3.spec.ts` (J1–J3: Archive origins, a switched-off shortcut source and the fallback notice, the root's one name; J4–J8: the Undo refusal, restore toasts, status casing and the banner, archived Todos and the count, the late refusal; J12–J14: a finished row's edge, Home's gutter, the phone header; J10: the current item's own workstreams and Legacy shelving coming back with its attic; J11: Archive and Settings' cross-links; J15: the shortcut choice); J9 is in `mcp.spec.ts`. The `nested-projects` seed's Legacy shelving is archived with Legacy attic since Slice 82.3, so J4 and the Slice 79 journeys create the workstream that blocks Undo through the host API.
Slice 83 uses `ux/slice83.config.ts` on its own ports (web 4259, host 4359; never 4200 or 4310, never beside another rig), `.prototype/ux-slice83.json` (copied from `prototype/seeds/empty.json` before the run) and the `ca5af95` baseline in `apps/e2e/ux-output/slice83-baseline-web/browser` under `UX_BEFORE=ca5af95`. `ux/agent-connections-verification.ts` captures the agents page's runtime contexts (`settings-agents`, `agent-connect-dialog` and `agent-setup` after only, `agent-revoke-confirm`, `agent-revoked-card`, `agent-saved`, `agents-empty-alex` as Alex; light at 1440 and dark at 375) into `agent-connections-contexts.json`, with each card's box, grant, Revoke style and status lines, and runs the core tasks into `agent-connections-verification.json` (T10 may be blocked at the baseline only), with the same `UX_FIX` and `UX_FIX_MATCH` switches. In the cloud, a local untracked config that spreads it and sets `launchOptions.executablePath` runs it. Its journeys are `apps/e2e/agent-connections.spec.ts` (J1: Demo connects, copies the setup, and the token calls `list_projects` and `create_task` on `/mcp`; J2: the keyboard path, the blank and taken names; J3: Alex at 375 touch, whose token reads only Alex's projects). T10 in `ux/tasks.ts` now connects "Zed" (named by `T10_SCRIPT`) and checks that the token answers `initialize` on the host's `/mcp`.
Slice 84 uses `ux/slice84.config.ts` on its own ports (web 4260, host 4360; never 4200 or 4310, never beside another rig), `.prototype/ux-slice84.json` (copied from `prototype/seeds/empty.json` before the run) and the `417912b` baseline in `apps/e2e/ux-output/slice84-baseline-web/browser` under `UX_BEFORE=417912b`. `ux/vocabulary-verification.ts` captures the vocabulary runtime contexts (`vocab-timeline-kitchen`, `vocab-activity-added` after adding a Task List named Lighting jobs, `vocab-progress`, `vocab-drawer-alex` as Alex on a Task List and overdue task the host API adds, `vocab-task-archive-action` with the row's removal action focused, `agent-revoked-once`; light at 1440 and dark at 375) into `vocabulary-contexts.json`, with the words each record names (Timeline rows, activity lines, Progress controls, the drawer's text and priority options, the revoked card's sentences, and whether `main` prints an ISO date), and runs the core tasks into `vocabulary-verification.json`, with the same `UX_FIX` and `UX_FIX_MATCH` switches. Its journeys are `apps/e2e/vocabulary.spec.ts`.
Slice 81.1 uses `ux/slice81-1.config.ts` on its own ports (web 4261, host 4361; never 4200 or 4310, never beside another rig), `.prototype/ux-slice81-1.json` (copied from `prototype/seeds/empty.json` before the run) and the `48fc14f` baseline (Slice 84's last UI commit, before PR #14's stacked rows) in `apps/e2e/ux-output/slice81-1-baseline-web/browser` under `UX_BEFORE=48fc14f8a182a6e2bb263d2ed690a8dcded73dca`, whose matrix is Slice 84's after capture. `ux/layouts-verification.ts` writes `layouts-contexts.json`: `record-rows` (no screenshot; for each routed record's own row, at its seed and width, the breaks inside a word that `apps/e2e/text-breaks.ts` counts and the title's narrowest share of its row), `archive-320` and `dashboard-320` (light 320×640), `markdown-edit-short` (Kitchen, dark 375×600, after tapping Edit) and `archive-1440-restore-focused` (light 1440, the Markdown row's Restore focused), each with the rows' boxes, the gutters, the editor's reach and sideways overflow; and it runs the core tasks into `layouts-verification.json`, with the same `UX_FIX` and `UX_FIX_MATCH` switches. Its journeys are `apps/e2e/narrow-layouts.spec.ts` (J1: the dashboard records' rows and every Home row whole at 375, 1024 and 1440; J2: one gutter on Home and Archive; J3: Archive rows at 320 to 1440 and T09's Restore; J4: no sideways scroll at 320; J5: the Markdown editor in view at 375×600, 375×812 and 1440; J6: the project header's name on its own row, whole, at 320 and 375), with the counter's three controls (a 40-letter word counts, a break after a hyphen does not, and the sweep counts a break under a `display: contents` box but not in a 1 px box); profile `81.1` in `build-sheet.mjs` reads the evidence. Since Gate 2, `ux/capture.ts` writes `wordBreaks` into every cell's `layout.json`: `collectWordBreaks()` in `text-breaks.ts` walks every visible text node (not inputs, text areas or boxes under 2 px; a `display: contents` box, which has no box of its own, is looked through since Step 7's real use, so a Task List row's title is swept) and lists each element whose text breaks inside a word, with its owner; `UX_WIDTH=320` re-captures the light 375 cells at 320×640 into `ux-output/<commit>-w320`. Profile `81.1` fails a cell with any hit or with no sweep, in the after matrix and in that 320 run, and fails a missing 320 run.
Slice 85.1 uses `ux/slice85-1.config.ts` on its own ports (web 4263, host 4363; never 4200 or 4310, never beside another rig), `.prototype/ux-slice85-1.json` (copied from `prototype/seeds/empty.json` before the run) and the `ed85f86` baseline (the accepted plan; its code is `f8550b6`'s) in `apps/e2e/ux-output/slice85-1-baseline-web/browser` under `UX_BEFORE=ed85f86`; `UX_CHROMIUM` names the browser where Playwright's pinned headless shell is missing, and `UX_WIDTH=320` takes the 320 run. `ux/comb-fixes-85-verification.ts` writes `comb-fixes-85-contexts.json` (`shortcut-picker-tab`: four Tabs from the first source's Add, light 1440 and dark 375; `page-settings-dismissed`: the first frame's top with Pages closed and open, then a tap outside it, 375 touch; `sticky-add-stuck`: the Today arrival on `overdue-chaos` at 375 and a scroll on `agent-heavy` at 1440, with the bar's stuck state and plate; `header-320`; `more-320` and `pencil-320`: each menu's and item's box at 0 and 500 ms on a live 320×640 page), `comb-fixes-85-contrast.json` (`UX_FIX=contrast`: a section tool's icon contrast at rest on paint, its strongest pixel against the same pixel with the icon hidden, at 1440 in both themes) and the core tasks into `comb-fixes-85-verification.json`, with the same `UX_FIX` and `UX_FIX_MATCH` switches. Its journeys are `apps/e2e/comb-fixes-85.spec.ts`. Since R8, `page-settings-dismissed` also taps a frame's Section button when that is the control outside Pages, and records `sectionMenuOpened`; `sticky-add-stuck` records the arrived row (`arrivedRows`, `arrivedUnderBar`). Profile `85.1` in `build-sheet.mjs` reads the evidence: each context's check (no Section in the Tab walk, no canvas move and nothing acted on by the closing tap, a marked solid bar with the arrived row whole below it, the h1 within the header's first 72 px, both 320 menus inside the viewport with no clipped label), the rest contrast at 3:1 or more in both themes, the dashboards, Pages and the removal toast as Must change cells that must move, every other cell over Home or a project and the Lab as May change, and the rest held.
Slice 85.2 uses `ux/slice85-2.config.ts` on its own ports (web 4264, host 4364; never 4200 or 4310, never beside another rig), `.prototype/ux-slice85-2.json` (copied from `prototype/seeds/empty.json` before the run) and the `c1b969f` baseline (the accepted plan; its code is `4ead111`'s) in `apps/e2e/ux-output/slice85-2-baseline-web/browser` under `UX_BEFORE=c1b969f`; `UX_CHROMIUM` and `UX_WIDTH=320` as for 85.1. Since its step 0 the matrix's `refused` state answers the section POST with a `rule_violation` 409 (Open question 3 (b): the host's `conflict` is transient). `ux/comb-fixes-85-2-verification.ts` writes `comb-fixes-85-2-contexts.json` (`tree-at-depth`: Level 1 to Level 5 created under Cabinets, each tree row's depth, text x and trailing marks; `undo-removal-feedback`: the toast after a section's removal and after its Undo; `project-failed-from-tree`: Kitchen's read failing after a click in Home renovation's tree, at 1440 in both themes, with the heading, the parent line (`within`), the sidebar's level and rows; `task-arrival`: 82.1's arrival from Today; `agent-modify-without-read`: Cursor holding Modify tasks without Read tasks; `refused-conflict` and `refused-rule-violation`: L4-003's section refusal with each code; light at 1440 and dark at 375 unless named) and the core tasks into `comb-fixes-85-2-verification.json`, with the same `UX_FIX` and `UX_FIX_MATCH` switches. Profile `85.2` in `build-sheet.mjs` reads the evidence: each context's check (every tree level stepping right of its parent with one text column and one trailing edge; the Undo saying what is back; the failed project named with its parent line, its root kept and Kitchen current; "Opened from link" with no row control under the bar; the without-Read-tasks sentence; `conflict` ending "Try again." and `rule_violation` saying it was refused without the host's words), the project-level sidebar at 1440 and 1024 and the plan's named states as Must change (the archive, both drawers and `busy-week-project` must move), T02, T04 and T08 at their measured paths (2, 1 click and 11 keys, 3), and no serious or critical axe node in the after matrix or its 320 run (`<after>-w320`). In a held 375 project cell the closed drawer's tree controls, which the census still measures, are set aside and reported, and R22's hidden native date picker (1 px, `tabindex="-1"`, `aria-hidden`) is a census exception. Its journeys are `apps/e2e/comb-fixes-85-2.spec.ts`.
Its functional proof is two Playwright specs: `apps/e2e/date-entry.spec.ts` (D1–D6) counts the task writes a typed
date sends, and `apps/e2e/task-arrival.spec.ts` (A1–A9) follows every task-link site to its row, including stale,
failed-read and read-only arrivals. Both pin `locale: 'en-US'` and `timezoneId: 'UTC'`.

Slice 82 (the protocol §8 comb) uses `ux/slice82.config.ts` on its own ports (web 4258, host 4358) and
`.prototype/ux-slice82.json` (copied from `prototype/seeds/empty.json` before the run), one build and no
`UX_BEFORE`; its host runs through `tsx` directly so stopping the run releases 4358. `testMatch` is `capture.ts`
(the matrix, run in four `UX_MATCH` ranges) and `ux/comb-verification.ts`, which `UX_COMB` selects: `tasks` runs
the core tasks (only T10's known dead end is allowed), `surfaces` (or `surfaces:<group>`, one of `feedback`,
`placement`, `states`, `archive`, `navigation`) captures the post-Gate 1 runtime surfaces (`SURFACES`, light at 1440
and dark at 375) into `ux-output/<HEAD>/comb/` with a screenshot, an axe JSON (violations and `incomplete`) and an
ARIA snapshot per frame, merged into `comb/surfaces.json` so a group can be rerun alone.

Slice 85 (the second §8 comb) uses `ux/slice85.config.ts` on its own ports (web 4262, host 4362) and
`.prototype/ux-slice85.json` (copied from `prototype/seeds/empty.json` before the run), the same `testMatch`, one
build and no `UX_BEFORE`; in a container without Playwright's pinned headless shell it runs through a git-ignored
`ux/.local-slice85.config.ts` (above). `comb-verification.ts` adds the `agents` group: Slice 83's connect setup
step with its token (`agent-setup`) and the Revoke confirmation (`agent-revoke-confirm`). Its comb-82 surfaces ran
unchanged after Slice 84's vocabulary. Each capture command runs under `timeout -k 20 590`.

Slice 85.3 (the targeted close-out) uses `ux/slice85-3.config.ts`: Slice 85's rig on its own ports (web 4265, host
4365; never 4200 or 4310, never beside another rig), `.prototype/ux-slice85-3.json` (copied from
`prototype/seeds/empty.json` before the run) and `ux-output/slice85-3-capture-results`, one build and no `UX_BEFORE`.
It reads `UX_CHROMIUM` inline, as 85.1's and 85.2's rigs do, so it needs no `.local-` wrapper; `UX_WIDTH=320` takes
the 320 run. Two surfaces changed for it in `comb-verification.ts`: since Slice 85.1 R8 a touch frame's tools sit
behind its Section button, so `toast-undo-section-removal` removes the section through that menu at 375; and Slice
85.2 R16 removed the tree's pencil menu, so `edit-project-menu-open` is replaced by `choose-pages-open`, the Pages lift
that the tree's **Choose pages…** opens (in the drawer behind Menu at 375), whose `surfaces.json` entries carry
`replaces: "edit-project-menu-open"`. The count stays at ten surfaces and 24 frames.

Slice 85.5 (the container layout pass) uses `ux/slice85-5.config.ts`: Slice 85.4's rig on its own ports (web 4267,
host 4371; never 4200 or 4310, never beside another rig), `.prototype/ux-slice85-5.json` (copied from
`prototype/seeds/empty.json` before each capture) and `ux-output/slice85-5-capture-results`, one build, reading
`UX_CHROMIUM` inline; its `testMatch` is `capture.ts` and `container-layout-verification.ts` (the design review set and
the frame strips, added at step 1). The motion checks K1–K6 are helpers in `ux/motion.ts` that read the page and return
plain numbers: `readBoxes` and `diffBoxes`/`unexpectedShifts` (the box diff, 0.5 px tolerance), `startMotionRecorders`
and `readMotionRecorders` (Long Animation Frame entries where the browser has them, `requestAnimationFrame` intervals
otherwise, and an advisory `layout-shift` sum), `animationCensus`/`movingAnimations` (every running animation with its
properties and view-transition pseudo-element), `computedTransitions`, `boxesOnNextFrame`, `settle`,
`inlineMotionStyles`/`leftoverStyles`, `tokenDurationMs` (a token resolved through a probe's `transition-duration`,
since a custom property computes to its unresolved text) and `literalDurations` (the K6 grep). `ux/motion.check.ts`,
run by `ux/motion.config.ts` with no server (`npx playwright test -c ux/motion.config.ts` from `apps/e2e`), proves each
one on a page of its own: a deliberate shift, a long frame, a moving animation and a View Transition with and without
reduced motion, a leftover inline transform, an interrupted transition and literal durations. Step 0's spike,
`ux/spike/canvas-motion-spike.mjs`, ran against a throwaway build made from `ux/spike/canvas-motion-spike.patch`; its
reading is `docs/roadmap/70-ui-ux/container-layout-85-5/motion-spike.json`. Since step 5 `readMotionRecorders` also reports
`longestBlocking` (the longest LoAF `blockingDuration`): a View Transition's capture frame is long on the rig's
software renderer while the main thread is free, so `container-layout.spec.ts`'s K2 gate for a switch reads it, and the
journeys' `watchMotion` wraps `document.startViewTransition` to read each transition's pseudo-element animations when
it is `ready`. `check-design-tokens.mjs` fails a literal duration in a `transition` or `animation` value (K6,
`literal-duration`). Since step 6a `watchMotion` also records the grid sort's plate animations (`plate`, keyed by
their wrapper) and a CSS transition's property, and the pointer-move journeys (J5, J6) drive `dragGrip` (press, 60
steps, release or hold), read `dragState` mid-drag (the preview's box, the plate's scale, the slot's dashed edge and
span, and the order as shown, since flow's sort moves the slot by transform) and compare K1's boxes at the scroll the
drag began at (a drag near the workspace's edge autoscrolls it). Since step 6b `watchMotion` also records the resize's end-edge
chrome (`edge`: a handle's bar or the span badge), `settleCanvas` waits for the bars' slides, the K3 census
(`movingAnimations`) counts a `clip-path` animation as movement, and the pointer-resize journeys drive `pressResize`
(a held press on the end handle, moved in steps by the mouse or, at 1024 touch, by CDP touch events) and read
`snapsOf` (plate slides, reveals, edge slides, any wrapper transform, any View Transition).

Slice 85.4 (the close-out fixes) uses `ux/slice85-4.config.ts`: Slice 85.3's rig on its own ports (web 4266, host
4368; never 4200 or 4310, never beside another rig), `.prototype/ux-slice85-4.json` (copied from
`prototype/seeds/empty.json` before each capture) and `ux-output/slice85-4-capture-results`, one build and no
`UX_BEFORE`: its "before" is `CX`'s capture (`ux-output/cb37f55…` and `…-w320`). It reads `UX_CHROMIUM` inline;
`UX_WIDTH=320` takes the 320 run. `comb-verification.ts` gains `task-remove-feedback` (a task removal's toast with Undo,
Open archive and Dismiss, on `nested-projects` Kitchen, light and dark at 375 and 320, from the surface's own `panels`),
outside `MATRIX`, so the matrix stays 194 cells and the 320 run 42; `UX_COMB=surfaces:<id>` runs one surface. Its
before was captured on the rig at `<plan-accept>` (`ux-output/49f9f7b…/comb/`). Profile `85.4` in `build-sheet.mjs`
gates the sheet: the project cells at 375 with a step to undo (`kitchen-remove-feedback`, `kitchen-collapsed`,
`kitchen-grid`), the Lab at 375 and the Calendar and Search pages are Must change and must move; the phone menu and New
project at 375 (the open drawer) and the workspace-level sidebar cells at 1440 and 1024 are May change; the rest is
held, including project cells at 375 with nothing to undo, and a held workspace-level cell sets aside only its closed
drawer's tree controls (reported). The whole after matrix and the 320 run are swept for in-word breaks; the Lab's 375
cells and the whole 320 run are in the sideways-scroll census; the 320 run has no serious or critical axe node; and the
`task-remove-feedback` pairs read the before named by `--context-before` (default the before directory). Since 85.4,
`capture.ts` waits for the history row to settle after a state's write ("saving a change…"), because `networkidle` is
already reached when the write begins.

Slice 81 uses `ux/slice81.config.ts` on the same ports (web 4257, host 4357; never with another rig),
`.prototype/ux-slice81.json` and the `1a0fb0d` baseline in `apps/e2e/ux-output/slice81-baseline-web/browser`,
built in a temporary worktree. Its `testMatch` is `capture.ts` and `ux/navigation-tree-verification.ts`, which
runs the core tasks under `UX_OBJECTS=1`. The navigation controls the tasks and states name come from
`navLocators` in `ux/tasks.ts`, keyed on `UX_BEFORE` itself, since `legacyBefore` is always false under
`UX_OBJECTS=1`; T02 skips choosing Kitchen as parent when the dialog already shows it. The "after" page-settings control
is the tree's **Choose pages…** (Slice 85.2 R16; `treeActions` finds it, or + Workstream, on the page), drawn while
the project shell's handlers are registered; the "before" name is the deleted column's gear.
The same file holds the Capture scope's runtime contexts (`CONTEXTS`, light at 1440 and dark at 375;
`afterOnly` ones skip the baseline) into `navigation-tree-contexts.json`; `UX_NAV_MATCH` reruns a subset.
`build-sheet.mjs <before> <after> <sheet> --profile 81` is the gate: it reads each cell's ARIA snapshot,
requires the navigation region (where rendered) and every project header to change, compares the content
below the header as a census of roles, names and text with the plan's listed differences (`NAV81_EXPECTED`),
checks each context, and holds the core tasks to step 0's counts with T08's accepted +1.

Slice 80 uses `ux/slice80.config.ts` on Slice 79's ports (web 4257, host 4357; the two rigs never run
together), `.prototype/ux-slice80.json` and the `bfff1c6` baseline in
`apps/e2e/ux-output/slice80-baseline-web/browser`. `ux/cascading-archive-verification.ts` holds its
runtime contexts; one marked `afterOnly` cannot exist at the baseline and the before run skips it.
`build-sheet.mjs <before> <after> <sheet> <after> --profile 80` is its gate. Its journeys are
`apps/e2e/cascading-archive.spec.ts`, on the ordinary suite's servers: all with a mouse, and Acceptance
item 4's named ones again by touch at 375 and by keyboard alone.

Slice 79 uses `ux/slice79.config.ts` on web 4257, host 4357 and `.prototype/ux-slice79.json`,
with the `44e7e9e` baseline in `apps/e2e/ux-output/slice79-baseline-web/browser`; `UX_MATCH`,
`UX_STATES_MATCH` and `UX_STATES_SKIP_TASKS` work as for slice 78. `build-sheet.mjs <before> <after> <sheet> <after> --profile 79` reads `empty-archived-verification.json` from both builds.
The gate holds the plan's tables itself: the context rows (the rig owns only each row's region),
each context's views, the write-control list with the source tokens that pin it (`UX_WEB_SRC`
points the pin at another tree, for its tests), the visual pairs, the digest's overdue counts and
the slice-78 after costs for T01–T09, T11 and T12. A row dropped from the rig, a renamed hook or a
missing `hiddenItemCount` fails rather than passing. Both evidence files must carry the commits the matrix's `index.json`
files name. The matrix keeps profile 78's general rules
(the full census with only the breadcrumb exception, new axe nodes, 1 px on must-not-change cells,
the panel-relative Lab gate with `state-messages` and `section-frame` changing). Its one allowance
outside the seven named changing cells is a control whose text gains exactly one "N tasks" count,
with its geometry still compared. Rules read only the after evidence, so a before-against-before run
fails every after-only rule and nothing in the matrix: that is how its wiring is proved.

Slice 79's journeys are `apps/e2e/empty-archived-editing.spec.ts`, on the ordinary suite's
servers and fixtures made through the host API: first run on `empty` at 1440 and 375 touch, then
archiving that project to reach the archived-only sidebar; Legacy attic, Legacy shelving and
Home renovation archived with nothing live (canvas, Todos, Reflections, Kitchen) read only, each by the rig's
`WRITE_CONTROLS` list, the banner sentence and Edit details still in More; a banner restore with
focus on the heading, Undo refused as `history_conflict`: a toast saying only "Couldn’t undo." whose View details opens
the reason naming the workstream added since the restore, focus on Close, Escape and Close returning it (Slice 79 Q9), an ancestor's
restore toast, an archived-twice page whose next owner's choice takes focus (keyboard only), the
header's Undo bringing the banner back and an injected 500 shown inside the banner; Kitchen's
blocked confirmation and its Cabinets link, an injected late `rule_violation`, one restore control
on Archive and Settings; the digest's overdue link landing on its section; a Markdown draft
through Preview, Cancel and Back, then Discard draft by Shift+Tab; and the Task List count and a
drag start that moves no row. The drag grabs Kitchen's open task by its title: grabbed the same
way, the completed row showed no drag preview (observed in Slice 79's step 12, not explained).

Slice 78 uses `ux/slice78.config.ts` on web 4256, host 4356 and `.prototype/ux-slice78.json`, with
the `0c19170` baseline in `apps/e2e/ux-output/slice78-baseline-web/browser` (`UX_BEFORE` for the
before). `UX_STATES_MATCH` selects `context|theme|width` entries of `states-verification.ts` and
merges them into the current commit's file, and `UX_STATES_SKIP_TASKS` reuses recorded tasks; run
one theme and width per foreground command, the last without the skip. `UX_MATCH` does the same
for the matrix. The rig waits for a failure through `failureProbe`, which also counts the shared
`[data-failure-sentence]` and a reason under a closed Details. The trap: a summary under the
phone menu cannot take a pointer click, so the rig opens it from the DOM and records
`detailsForced`. A `settled` row is a correct non-failure answer ("No tasks to measure"): it
declares no recovery and no Details and is not held to the empty rule. Each region records
`emptyHookFrames`, the section or shortcut frame holding each shown empty hook, so a canvas row
ignores a truly empty section that has a row of its own, and nothing else. The one movement the
matrix gate accepts in a gated cell is the reflection body's "Reflection" label: it measures the
label as the growth of the prompt-to-body gap, which must equal the "Prompt" label's own gap.
Boxes at or below the body may move by exactly that height. A box holding the body may grow by it,
and a control centred in that box moves by half. On the 375 toast-open screen, the workspace's
scroll height may also gain Q5's 64 px of toast clearance. Any other movement still fails.

Slice 77 uses `ux/slice77.config.ts` on web 4254, host 4354 and
`.prototype/ux-slice77.json`. Its genuine `e0e1467` baseline source is exported outside
`apps/e2e/`; the output is `apps/e2e/ux-output/slice77-baseline-web/browser`. Set
`UX_BEFORE=e0e1467` for before and unset it for after. The config enables `UX_OBJECTS`,
which keeps Slice 76's current Add a section labels on the baseline and leaves frozen
earlier runtime journeys alone. `objects-verification.ts` records Timeline/Todos title
columns, unchanged chrome relative to each frame, all named visual pairs, the dashboard
seeds/personas/widths, and T01–T09/T11. `UX_OBJECTS_MATCH` optionally selects
`row|theme|width` contexts while preserving earlier entries; a partial run is incomplete.

For Slice 77 only, shell-plane coordinates include ancestor scroll offsets, so opening a
picker after scrolling does not confuse a scroll change with a geometry change. Frame
headers/tools remain relative to their frame; drawers, dialog chrome and toasts retain
viewport/local coordinates. Matrix layouts carry `immutable` boxes for those open surfaces
and for every section/shortcut frame header and its tools, and every runtime context carries the same control census and axe violations/incomplete
results as the matrix. Passing axe-node trees are not duplicated in runtime records.

`build-sheet.mjs <before> <after> <sheet> <after> --profile 77` requires complete
`objects-verification.json` from both builds and every visual pair. It gates task costs,
Timeline/Todos alignment within 1 px, unchanged regions within 1 px, every new axe node
except reported-only contrast, and the full control census. Axe nodes match by the
structural `axeNodeIdentity`; a bare selector stands in only for a baseline node recorded
without one. Each named screenshot target's recorded box must lie 95% inside the viewport. Only the breadcrumb census
exception remains; Task List and widget title exceptions end here. Lab cards/object rows
and the live task-row, widget-frame and activity panels change; other controls retain
their geometry. The sheet is evidence for Gate 2, not an automatic visual acceptance.

Slice 76 uses `apps/e2e/ux/slice76.config.ts` for before/after capture and
`slice76-behavior.config.ts` for browser journeys, on web 4253, host 4353 and
`.prototype/ux-slice76.json`. Its `e4ec0cb` baseline is exported to
`apps/e2e/ux-output/slice76-baseline-web/browser`. `ux/chrome-verification.ts` records plus
hit maps, per-section Tab walks, names, effective opacity/contrast, header/content alignment,
resize midlines and delayed collapse timings. `section-chrome.spec.ts` asserts those paths;
WebKit remains unverified.

Sheet profile 76 runs the control census (including `[role=slider]`) without insertion/title
exceptions, keeps the remaining slice-72 exceptions, gates content left edge/width within
1 px and new canvas axe nodes matched by stable anchors, reports contrast, and requires
complete `chrome-verification.json`. Earlier slices' runtime scripts remain frozen.

1. `pnpm test` first runs `node --test scripts/roadmap.test.mjs scripts/check-docs.test.mjs` for roadmap and documentation guards,
   then `pnpm -r --if-present test`: `vitest run` in each package and the
   host, `ng test --no-watch` in the web app. No browser or external network is needed;
   transport and persistence tests use isolated localhost servers and temporary files.
   The web app's specs run non-isolated (the builder's default), so files in one worker share
   jsdom storage; `apps/web/src/test-setup.ts`, registered as `setupFiles` in `angular.json`,
   clears `sessionStorage` and `localStorage` before every test so no spec inherits another's
   §47 flags ([decision](../../decisions/2026-09-web-specs-start-with-empty-storage.md)).
   Slice 42's unavailable-route retry after a failed history-summary read is covered by
   `apps/web/src/app/features/projects/project-workspace-shell.spec.ts`.
2. `pnpm lint` runs each workspace's `lint` — `tsc --noEmit` plus the import, date and
   token lints where they apply — and then `node scripts/check-docs.mjs`.
3. `pnpm build` builds the web app (with the bundle budgets) and type-checks the rest. Slice 31
   keeps project routes eager and uses conditional Angular `@defer` boundaries for the canvas
   dialogs, recovery notice (the Undo notice until Slice 41) and Archive list; the production initial bundle measured 994.27 kB at Slice 33
   against the original 1 MB error ceiling; Slice 36's contracts moved the measured initial bundle
   to 1.01 MB, so the watched hard ceiling became 1050 kB while the 850 kB warning remains reported.
   Slice 41's eager header controls measured 1024.97 kB.
   After Slice 73 closed at 1,049,943 bytes, the user raised the hard ceiling to 1100 kB.
   Slice 77 raises it to 1150 kB; its production initial bundle measures 1101.98 kB. Slice 79
   makes Calendar and Settings › Agents lazy routes and defers its archived banner and first-run
   block, measuring 1,149.35 kB at its review. Slice 80 makes Settings › Archived projects lazy too
   (every other feature route stays eager), measuring 1,138.63 kB before its own additions.
   Slice 81's bundle audit (2026-11-13) found every Zod locale in the initial bundle through
   `import { z } from 'zod'`; the namespace import, guarded by `scripts/check-zod-imports.mjs` in
   the contracts and web lints, took it from 1,149.73 kB to 917.04 kB
   ([audit](../../roadmap/70-ui-ux/bundle-audit-2026-11.md)).
4. `pnpm --filter @cwm/prototype-host <acceptance|agent-acceptance|mcp-acceptance|live-acceptance>`
   starts a second host on a temp file and walks a slice's *done when*. Since Slice 30,
   `acceptance` removes `personal-workspace`'s first Home placement, undoes it through
   `POST /api/history/:historyId/transition` and checks it returns first, that a replay refuses
   `history_revision_stale` with a summary showing it landed, and that Redo and Undo repeat it;
   since Slice 35 it also runs Stage A's A → B → Undo → Undo → Redo → Redo chain on one title with
   `GET /api/projects/:id/history` as the observer, and branch invalidation (a no-op and a refusal
   keep Redo; a new write discards it from the file). Slice 37 adds a duplicate/Restore/placement
   chain: the copy's identity through Undo and Redo, a Restore receipt and its null-receipt retry,
   and a shortcut added, collapsed, moved and removed then stepped back and forward — with the
   no-op update and no-op move proving they record nothing. Slice 38 adds an optional-page journey
   on a root it creates so the enable is genuinely a **first** enable: `page.add` undone to an absent
   record and redone to the same id and `createdAt`, a `null`-receipt no-op, the boolean reversed and
   replayed, and a host restart that reads the exact page and the three persisted actions back off
   the file. `mcp-acceptance` grants `projects.write` to
   the token's connection **in its copied temp files** (the seed is unchanged), cascades the middle
   `agent-heavy` task list away with `remove_section`, restores it with `undo_operation` over both
   transports, and checks the file. Slice 31 extends both: HTTP and MCP acceptance delete a
   disposable Progress section, repeat the removal to recover the exact receipt, undo it, and
   inspect persisted recreation. MCP acceptance also runs add (with Redo), update (including an
   unchanged `operation: null`), the same-field chain through `get_operation_history`,
   `undo_operation` and `redo_operation` (refusing an out-of-order `history_not_next:`), and move
   over both transports, and a fresh connection after restart sees its own persisted history. Connection revocation after a receipt is
   issued is pinned in `apps/prototype-host/mcp/handler.test.ts`. Slice 33 originally exercised
    reassign and cascade with exact row and section ids; Slice 43 retires new reassign requests and
    now checks, per transport, that their refusal leaves business/history/activity state unchanged,
    an independent `update_task` remains Undoable/Redoable, and an ID-only removal cascades with
    the Archive projection. A second
    connection (`prototype-user-a-readonly`, granted `projects.write` in the temp file) refused
    as not-found, then removal of `projects.write` from the primary `agent-claude` connection and
    revocation of the second (`agent-cursor`), plus Progress, Timeline and Recent Activity removal
    absent from `get_project_archive` and a repeated Undo that adds nothing,
    each refused with the file's business collections byte-identical. HTTP changes grants through
    `PATCH /api/agent-connections/:id` and `POST …/revoke`; stdio edits its own temp file between
    completed calls, which its per-call reload sees. Slice 39 adds, per transport, an existing-project
    block on two roots it creates: `update_project`, `archive_project` and `restore_project` receipts
    and `null` no-ops, the action persisted in the sub-project's own history, a cross-root reparent
    undone and redone, the sub-project's own archive undone while archived, another connection's
    not-found, and each unrelated grant refused before `projects.write` alone reverses the
    reactivation and redoes it while archived. Slice 42 creates a root, undoes its `project.add`,
    verifies the absent project and canonical page, restarts from the same JSON document, and redoes
    the same ids. It also advances a second creation past the 24-hour receipt window, restarts again,
    and confirms the lifecycle Activity remains while Redo stays unavailable. Slice 45 adds, on
    both transports, the task add → complete → rename → Delete chain with exact fields and cascade
    markers, reflection Undo and Add Redo, layout/progress Undo/Redo with a same-value null receipt,
    two transitions at one revision (one lands, one is stale) and a Restore refused under an
    archived container; the acceptance script's clock-driven Archive Restore after a removal's
    history expired runs on Streamable HTTP. `mcp/stdio.test.ts` independently proves the stdio
    expiry, Restore and same-file restart through an SDK client with an injected test clock.
    Slice 65 adds a shortcut on a created workstream's Work canvas, recorded and undone in that
    workstream's history, to `acceptance`; `mcp-acceptance` places an ancestor section on a
    workstream's Work canvas (page id read with `list_project_pages`), lists and undoes it, and
    proves a forward cross-root `update_project` is refused naming a placement it would split, then
    succeeds once the placement is removed — on both transports. Slice 67 reads updated and Undone
    Markdown source back through `list_sections` and disk, and reopens a descendant task with
    owner-history isolation and exact `completedAt` Undo/Redo on both transports. Slice 68 checks
    that the forward refusal describes the placement's Work page and source, removes it by the id
    parsed from that text, and has the second connection place a new-root section on the mover's
    Work canvas so the agent's Undo of the move is refused with the same description, writes
    nothing, and succeeds once the placement is gone — on both transports.
5. `pnpm e2e` (dev servers stopped, Chromium installed once) first takes the scratch file's owner
   record and copies the current empty seed over it — refused with `data_file_in_use:` if a
   leftover e2e host still owns `.prototype/e2e-data.json`, reclaimed if a hard-killed one left a
   record — then starts both processes,
    seeds before each spec, and runs the web, canvas editing, section edit/removal Undo, row history,
   MCP, Todos, Archive and Reflections specs, including keyboard/touch geometry and receipt recovery.
   Slice 39's project history is exercised by `web.spec.ts` (header rename and archive each record a
   project action the history route reverses, with the header following the frame), `todos.spec.ts`
   (a cross-root reparent and its Undo/Redo leaving and re-entering the open chronology it left) and
   `archive.spec.ts` (an archived sub-project's move and its own archive reversed while archived,
   against the open Archive it moved from). Slice 41's `project-history.spec.ts` walks the header's
   Undo and Redo: controls on every page, every family undone and redone with each transition's
   revision checked, reload and navigation under a delayed summary read, cross-owner guidance, an
   archive that stays on its project, pending state through a held write, a gated second tab refused
   `history_revision_stale`, an agent's conflicting edit, and expiry after a clock move. The older
   journeys that clicked the notice's Undo now go through `history-controls.ts`.
   `work-navigation.spec.ts` checks Choose pages… and + Workstream (`choosePages`, `addWorkstreamButton`) in both themes, live parent loss,
   create refusal, archived-root blocking and a second tab's Work/Todos refresh. The touch
   path and dialog containment are in `phone-layout.spec.ts`. Slice 67 adds the literal six-type
   picker in `canvas-editing.spec.ts` and Markdown rendering, exact touch source save, code scrolling
   and containment at 375 px and desktop span-4 Grid in both themes.
   Slice 42's `project-creation-history.spec.ts` creates from the sidebar and Add workstream,
   Undoes and Redoes the same ids, reloads the creator's recovery route, and confirms another actor
   sees *This project isn’t available*. A nested-project journey checks the root Work tree, Todos, Archive
   and the parent's workstreams in the tree after create, Undo and Redo, then verifies the expired
   creation route has no stale recovery offer.
   Slice 81's `navigation-tree.spec.ts` drives the one tree: journeys J1–J12 at 1440 by mouse,
   J1 and J4–J8 at 375 by touch, and J3, J5, J6 and J9 by keyboard. It asserts no "Show project
   navigation" control exists.
6. `pnpm acceptance:hosted` (Slice 87) runs `ng build --configuration production,hosted`, then
   `@cwm/e2e`'s `e2e:hosted`: `hosted/prepare.ts` clears `.prototype/e2e-hosted/` so every run is
   a first boot, and Playwright starts the fake AuthKit (`hosted/fake-issuer-server.ts`, wrapping
   `apps/prototype-host/test/fake-issuer.ts`, on 4601) and the host with `CWM_MODE=hosted` on
   4312, both bound to `127.0.0.1` with a `http://localhost` origin. `hosted.spec.ts` checks that a
   logged-out visit goes to sign-in, that a non-owner gets the private page, and that the owner
   signs in to an empty Home under their profile name, with no dev panel. It then connects an
   agent by address with no token shown, and the official SDK client completes its own OAuth flow
   (CIMD client id, PKCE), lists 39 tools, creates a project, and creates a task that appears live. Revoke makes the next call fail. The rig routes,
   a `prototype-…` Bearer on `/api/me` and on `/mcp/c/<id>` are all refused, and a session that is gone (cookies cleared)
   sends the next in-app action to sign-in. Settings › Account's Sign out lands on
   `/auth/signed-out` and ends the session. `playwright.config.ts` ignores `hosted/`, so
   `pnpm e2e` never runs it.
7. `pnpm storybook` serves the story sets with the theme toolbar; `pnpm storybook:build`
   produces a static build the 25.x closeouts used as a check.
8. After every slice, §77: seed, use, try it through MCP, write the friction down.

## Key symbols

| Symbol | Kind | Role | Reference |
|---|---|---|---|
| `InMemoryDataStore` | class | The store every suite below the browser uses | [API](../../api/classes/InMemoryDataStore.html) |
| `PrototypeClock` | class | Frozen time for tests | [API](../../api/classes/PrototypeClock.html) |
| `PrototypeIdGenerator` | class | Deterministic ids where a test needs them | [API](../../api/classes/PrototypeIdGenerator.html) |
| `createApi` | function | A whole host in-process for route and MCP tests | [API](../../api/miscellaneous/variables.html#createApi) |
| `createToolRegistry` | function | What the contract suite iterates | [API](../../api/miscellaneous/variables.html#createToolRegistry) |

The harness and fakes are test-support files, excluded from the API reference; their
paths are in [what](what.md).

## Dependencies

**Depends on**

- Every system, by construction. Test-only dependencies: `vitest`, `@playwright/test`,
  `@modelcontextprotocol/client`, `storybook`, `@storybook/angular-vite`,
  `@storybook/addon-themes` and `jsdom`.
- [prototype-data](../prototype-data/overview.md) — seeds for every suite and script.
- [prototype-runtime](../prototype-host/prototype-runtime/overview.md) — `/prototype/seed`
  for the e2e specs.

**Depended on by**

- The development protocol in [AGENTS.md](../../../AGENTS.md): a phase is not done until
  `pnpm test` and `pnpm lint` are green and the acceptance check has been run.

## Invariants and lints

| Rule | Check |
|---|---|
| Domain imports only contracts and repository interfaces | `check-package-imports.mjs` in `@cwm/domain`'s lint; `import-lint.test.ts` |
| Tools import only contracts, domain, zod | same script, `--allow`, in `@cwm/mcp-tools`'s lint |
| No `new Date()` in domain code | `check-no-direct-date.mjs`; `time-lint.test.ts` |
| No design literals outside `_tokens.scss` | `check-design-tokens.mjs`; `expect-failure.mjs` self-test |
| Every tool has a contract case, tested under minimal grants | `contract.test.ts` |
| Every registry list is pinned | `registry.spec.ts` ×3 (sections, widgets, pages) |
| Every seed parses and matches its snapshot | `seeds.test.ts` |
| `LIVE_UPDATES` is provided | `app.spec.ts`; `app.hosted.spec.ts` for the hosted root |
| Hosted mode builds no local credential, and every `/api` route needs a session | `hosted-host.test.ts` |
| `pnpm e2e` collects no hosted spec | `testIgnore` in `apps/e2e/playwright.config.ts` |
| Documentation structure and links | `check-docs.mjs` |
| `pnpm test` needs no browser or external network | Host transport tests use ephemeral localhost ports; e2e and acceptance commands are separate |

## Commands

```bash
pnpm test                                             # everything offline
pnpm lint                                             # type-checks, boundary lints, token lint, docs check
pnpm build
pnpm --filter @cwm/domain test -- task-service         # one suite
pnpm --filter web test                                # ng test --no-watch
pnpm --filter @cwm/prototype-host acceptance          # and agent-acceptance, mcp-acceptance, live-acceptance
pnpm exec playwright install chromium                 # once
pnpm e2e                                              # stop dev:web and dev:host first
pnpm acceptance:hosted                                # hosted build + host + fake AuthKit; ports 4312 and 4601
pnpm storybook                                        # :6006
```

## Changing it

- **A new rule:** a failing domain test first (AGENTS.md step 3), named for what it
  proves. Tests protect intentional behaviour: when intent changes, change the test
  *and* the implementation *and* the doc, never preserve a behaviour because a test
  asserts it (§77).
- **A new tool:** the contract suite tells you the case is missing.
- **A new boundary rule:** a lint with a self-test, not a comment. Copy the shape of
  `check-package-imports.mjs` + `import-lint.test.ts`.
- **A new e2e journey:** seed in `seed.ts`, spec beside the others, and an assertion that
  cannot pass vacuously — 25.5's review found one that could.
- **Archive acceptance** lives in `archive.spec.ts`: the original cascade/subproject journey,
  and Slice 29's content journey over `nested-projects` — created-id assertions that removed
  views, blank prose and independently moved empty sources are absent while prose, cascaded and
  pre-archived-only containers are present with recovery metadata; reload; append after an
  interposed Home shortcut; retry idempotency; the disabled tab reopened from a nested route;
  and the same projection and canonical restores through a real MCP client. Slice 47 adds a
  committed Restore whose re-read fails: a held quiet frame and a keyboard Retry keep the row
  paused, and only the released current read re-enables it after one write.
- **Descendant history discovery** lives in `todos.spec.ts`: the `nested-projects` journey
  follows owner links from root Todos and Archive, checks focus after click, reload and Enter,
  takes a child Undo/Redo without advancing the root revision, and checks another browser
  persona's unavailable route and a same-workspace MCP agent's separate summary. The component
  specs cover task and unit-of-work rows, all four Archive item kinds and root-owned omission.
- **Task Delete recovery feedback** lives in `row-history.spec.ts` and `todos.spec.ts`:
  a Task List and the root chronology raise the shared toast after the row leaves; the
  journeys check its local Undo and the Undo morph ("… is back.", Slice 85.2 C5), Open archive and Restore,
  keyboard/touch activation, failure and 375 px themes. The focused web component specs drive pending, refusal, final-row
  and route-generation boundaries before those browser journeys.
- **Task interaction** lives in `task-interaction.spec.ts`: isolated `nested-projects` scratch
  roots exercise both task checkbox surfaces, reload, progress and reflection projections, exact
  owner Undo/Redo timestamps, routed/injected refusals, repeated Space with retained focus,
  title/background selection and drawer title validation/commit/Escape. Shortcut rows remain
  read-only. `canvas-editing.spec.ts` proves a title drag opens no drawer, sends no task PATCH
  and does not move a section. HTTP and MCP reopen cases in `api/routes.test.ts` and
  `contract.test.ts` were proved sensitive by temporarily preserving `completedAt`, then
  immediately restoring the domain line and rerunning green.
- **Phone layout** lives in `phone-layout.spec.ts`. Isolated `nested-projects` data, 375 × 812
  with `hasTouch`/`isMobile` in both `colorScheme` values (the browser theme follows the device
  until explicitly chosen with the toggle), plus a separate non-mobile context for resize, because `isMobile` emulation does
  not resize faithfully. Overflow is asserted on the document, on `main.workspace` and on the
  project main track: the shell's `100vh` `<main>` scrolls internally, so a document check alone
  misses content that overflows inside it. Every journey waits for the persona before creating
  workspace data; identity loading does not change the theme. `row-history.spec.ts` taps Delete with the details drawer open. Title taps open
  the stacked Task List drawer, Close returns focus to that title, and a done task reopens by
  touch with API and reload evidence. Tap slop is proved in TaskRow's unit test, because
  Playwright's `tap()` has no movement. Opening intentionally does not scroll the drawer into view.
- **Removal Undo acceptance** lives in `removal-undo.spec.ts`: disposable views leave both
  the canvas and Archive and return with their saved config/order; live task and reflection rows
  cascade in one gesture; independently archived rows keep their markers; an independent task
  move keeps its own Undo/Redo; old HTTP reassign fields are refused without a write; reload
  preserves Archive and section state.
- **Section edit Undo acceptance** lives in `section-edit-undo.spec.ts`: explicit HTTP
  add/update/move Undo, disjoint and overlapping agent edits over MCP, canvas contextual add,
  rename, a Markdown Edit → Save, collapse, keyboard resize and keyboard move Undo with reload, and
  the Reflections-page container add, Undo and refusal once a reflection is authored.
- **Markdown acceptance** lives in `canvas-editing.spec.ts`: `markdown section saves source,
  renders safely and undoes` creates from the picker, previews a heading and list, saves exact
  source, then reloads to check links, fenced code and escaped script text without a script
  element. Cancel after typing and unchanged Save send no PATCH; an awaited changed Save
  settles both gestures before the recorded PATCH list is asserted to contain only that write.
  Header Undo/Redo are checked against exact API source. `markdown shortcut renders read-only`
  projects a child canvas's source onto Home with no Edit control. The HTTP round-trip case in
  `api/routes.test.ts` and the `create_section` / `update_section` cases in `contract.test.ts`
  preserve source and replace config whole; `get_project_archive` checks non-blank Markdown's
  `config` recovery. Temporary source-dropping faults in tool and PATCH forwarding were
  reverted after those source assertions failed.
- **Optional-page history** lives in `page-history.spec.ts`: a first enable through the page
  manager, undone to an absent record and redone to the same page id with a second tab watching the
  live frames and a reload proving persistence; Open archive from More navigating without a write,
  a toggle from a nested work route still belonging to the root's history, and a viewer of the
  displayed Archive page staying there when Undo removes its first-enable record; and an agent's Reflections container
  and row blocking the first-enable Undo, with the root's whole business and history state read back
  unchanged after the refusal.
- **Duplication, Restore and placement history** live in `canvas-history.spec.ts`: a shortcut
  added, collapsed and removed through the real canvas controls, reversed and replayed through the
  same user's history endpoint with a second tab watching; an Archive Restore that records its own
  action, is undone back into Archive and redone, with the removal beneath it still its own step;
  and duplication, which stays an HTTP action because the frame has no Duplicate control yet.
- **Untitled shortcut names (Slice 69)** are checked in `canvas-editing.spec.ts` with
  `toHaveAccessibleName` on `[data-shortcut-frame]`: Kitchen's local `Rename Markdown` tool
  sits beside `Markdown (Garden)`, and the seeded Home distinguishes `Reflections (Kitchen)`
  from `Reflections (Home renovation)`. `project-history.spec.ts` checks the qualified Progress
  shortcut's captured labels. Both MCP transports check the untitled Work Manager source's
  receipt and following history label. The `ShortcutFrame` story's play function finds
  `Remove shortcut to Markdown (Website launch)`; `pnpm test` does not execute that play function,
  so run its Interactions in Storybook separately.
- **Integrated recovery acceptance (Slice 33)** is a matrix, not one journey. The Refactor §26
  ledger in [the Slice 33 record](../../roadmap/completed/33-recovery-undo-integrated-acceptance.md)
  names each assertion. To rerun the failure and reopen evidence: `recovery-undo-acceptance.test.ts`
  writes current seeds to temp files through `writeSeedFile` and reopens with `loadPersistence`
  each time; old-file conversion cases were removed in Slice 66;
  `live-updates.test.ts` swaps `store.persist` or `operationActions.insert` for a throwing function,
  checks the bytes on disk are unchanged and no frame was delivered, then restores the original
  and retries once. `section-edit-undo.spec.ts` sets the dev panel's failure rate to 100% only
  after reads settle and back to 0% before re-reading.
- **Integrated Undo/Redo and Archive acceptance (Slice 45)** is likewise a ledger: the
  [Slice 45 record](../../roadmap/completed/45-undo-redo-archive-integrated-closure.md) names a
  domain assertion and browser or MCP evidence for every Slice 34 coverage row. Its known limits:
  persistence and recorder faults were originally injected at the host commit boundary the MCP
  tools share (`live-updates.test.ts`); Slice 52 adds SDK transport faults in both HTTP and stdio.
  The Slice 45 acceptance script's expiry check runs on Streamable HTTP, whose host exposes
  `/prototype/clock`; Slice 53 covers the same boundary over SDK stdio with a test-child clock.
  The browser has no
  reflection Delete or section Duplicate control, so those families' browser evidence is HTTP or
  MCP driven. A size check is not a reachability check: at 375 px assert that a control lies inside
  its container and the viewport, then tap it.
- **Stdio timeouts grow with child processes (Slice 72.1).** Each `stdio.test.ts` case passes
  `budget(children)`, `CASE_BASE + children × CHILD_BUDGET` (15 s each), for the `tsx` children it
  starts. A timeout there guards against a hang; a new case counts its children, never a flat
  number. `packages/domain/src/import-lint.test.ts`, which starts a Node scanner per check, allows
  15 s for the same reason: one case exceeded vitest's 5 s default under a full `pnpm test`.
- **MCP transport failure evidence (Slice 52)** lives in `mcp/handler.test.ts` and
  `mcp/stdio.test.ts`. Each SDK case owns a temporary `agent-heavy` JSON file. Warm the
  authenticated connection, prove a second authentication leaves bytes unchanged, then fail one
  persist for task Add or Undo and compare the whole document and bytes. HTTP watches the hub at
  delivery and reopens the file; stdio has no hub. For a lost Undo response, the HTTP fetch gate
  withholds an already-produced response and the stdio child exits after registry commit but
  before serialization. Reconnect to the same file, retry the original expected revision, and
  read `get_operation_history` separately to see the next Redo action. The client must not retry
  with a fresh revision just because delivery was uncertain.
- **Stdio expiry and durable recovery (Slice 53)** lives in `mcp/stdio.test.ts` with
  `mcp/test/clock-stdio.ts`. The SDK client writes the exact removal receipt expiry to a
  sidecar, reads Undo before the child advances, then reads no Undo and a typed expiry
  refusal without a business or byte change after auth settles. It checks retained prose
  in Archive, reads the old removal through `ActivityService` after closing each child,
  restarts sequentially on the same file, restores once and reopens again to check the
  section, new action and events. The test never exposes clock control as a public tool.
- **One writer per data file (Slice 54)** has two layers. `packages/repositories/src/
  data-file-ownership.test.ts` drives the primitive in `mkdtemp` directories with an injected
  `isAlive`, a counting `sleep` (the deadline is the sum of the sleeps, so no timers) and an
  injected `fs` that produces Windows codes and holds one reclaimer at a gate while another
  reclaims. `apps/prototype-host/data-file-ownership.test.ts` spawns the real host, SDK stdio
  clients and `test/owner-child.ts` — a child that holds a given kind, optionally writing a seed
  under it on `seed`, until told to `release` or killed. Sequence on printed lines (`owned`, the waiting lines, `listening`),
  never on sleeps. On Windows `child.kill()` runs no handler, so assert a dead-pid record there
  and a removed file on POSIX. The SDK probes stdio on a sibling whose stderr is discarded; a test
  that must read start-up stderr uses a `StdioClientTransport` subclass, which probes in place.
- **The trap:** a test that passes before the implementation, or fails on a typo. Watch
  it fail for the right reason first. When a new acceptance assertion passes against code that
  already works, inject a temporary targeted fault, watch it fail, and revert the fault.

The Compodoc fragment regression runs when generated API output exists; otherwise Node
reports it skipped. Run `pnpm docs:api` before `pnpm test` to exercise it.

## Opt-in UI evidence (Slice 70)

Slice 71's standalone `node apps/e2e/ux/spike/blur-spike.mjs` measures injected glass
variants against the static production build on 4201 and one scratch-data host on 4321.
Build with `pnpm --filter web build` first. Never run the spike alongside `ux:capture`.
It owns its servers and runs one Chromium browser at a time; no developer data is read.
Results are written to `docs/roadmap/70-ui-ux/blur-spike.json`; traces and paired captures
stay in git-ignored `apps/e2e/ux-output/spike/`. This is a measurement outside every test
command, with a baseline sanity gate and explicit emulation limits.

`pnpm --filter @cwm/e2e ux:capture` runs the selected matrix and ten scripted core-task
paths outside `pnpm test` and `pnpm e2e`. It reuses the e2e server definitions and
ownership-guarded `prepare-data.ts`, with a static production web build at 4201 and a scratch host at 4321. Build with `pnpm --filter web build` first. Browser routing
preserves the app's original origin for CORS while forwarding every request to those
servers; it never reuses the developer's host. `seed.ts` accepts `CWM_E2E_HOST` only for
this test process; normal e2e retains 4310.

Outputs live in git-ignored `apps/e2e/ux-output/<HEAD>/`: index/contact sheet, PNGs, axe
JSON, console errors, ARIA snapshots and layout measurements. Plane-container boxes carry selector/index keys alongside controls and scroll regions, so paint-only slices can compare geometry. The index discloses the
working-tree capture and coverage gaps. `SEED_NOW` fixes host/browser time; animation is
disabled. A held loading read is explicitly exempt from network-idle waiting. Partial
artifact failures remain incomplete and fail the capture assertion. Task completion and
blocked outcomes are recorded separately from novice discoverability, which requires
independent walkthroughs. Run `node --test apps/e2e/ux/harness.test.mjs` and
`pnpm --filter @cwm/e2e exec node --import tsx --test ux/tasks.test.ts ux/matrix.test.ts ux/coverage.test.ts` for the helper checks.

This harness is an evidence collector, not an accessibility or performance certification.
Its selected matrix and unresolved coverage are recorded in the
[umbrella](../../roadmap/completed/70-ui-ux-overhaul.md).

### Interactive audit rig (Slice 70 Phase 1)

Independent walkthrough and lens auditors need a browser that persists between their single
narrated steps, and each needs its own host. `apps/e2e/ux/walk/` provides that, outside every
test command:

- `static.mjs <dist> 4201` serves a production web build.
- `env.sh <name> <hostPort> <ctlPort> [--touch] [--theme light]` starts a host on its own port with
  its own data file, copied from the empty seed. It also starts `walkd.mjs`, a headless Chromium
  page that forwards `localhost:4200` to 4201 (or the port `--static <port>` names, so a daemon can
  use a rig's own static build, as Slice 85.4's re-check on 4202 and 85.5's real use on 4267 did) and
  `:4310` to that host. Its `axe` command takes axe-core `options` in its body (the guards pass
  `target-size`, as `capture.ts` does). It runs on Linux as well
  as Git Bash (`pwd -W` falls back to `pwd`); `env.sh --print-paths <name> …` prints the data and
  log paths, all under `apps/e2e/ux-output/walk-env/`, and exits (a `harness.test.mjs` case).
- `walk.mjs <ctlPort> seed|goto|run|shot|aria|axe|console|quit` drives the page.

Data, logs and screenshots go to git-ignored `apps/e2e/ux-output/walk*`. Use ports 4320 and
up, so no auditor shares a host with another or touches the developer's 4200/4310.

A session whose commands must all run in the foreground starts the static server and each `env.sh`
detached, recording the process group from inside, and stops each with `quit` plus a group kill
(Slice 82 step 0a proved two daemons side by side this way, and every port released):

```bash
setsid bash -c 'echo $$ > w1.pgid; exec bash apps/e2e/ux/walk/env.sh w1 4322 5322' >w1.log 2>&1 </dev/null &
node apps/e2e/ux/walk/walk.mjs 5322 seed nested-projects   # … goto, shot, axe, run -f
node apps/e2e/ux/walk/walk.mjs 5322 quit; kill -TERM -- -"$(cat w1.pgid)"
lsof -nP -iTCP:4322 -iTCP:5322 -sTCP:LISTEN                # prints nothing once released
```

The port check is `lsof` because some containers have no `ss`. Where `lsof` is missing too, a
`node` connect probe to both `127.0.0.1` and `localhost` stands in (`static.mjs` listens on
`localhost`, which can resolve to `[::1]`); a refused connection on both means the port is free:

```bash
node -e 'const net=require("net");let n=0;for(const h of ["127.0.0.1","localhost"])net.connect(+process.argv[1],h).on("connect",()=>{console.log(`${h} LISTENING`);process.exit(1)}).on("error",()=>{if(++n===2)console.log("released")})' 4322
```

`walkd.mjs` and `report.ts` launch Chromium themselves. Where Playwright's pinned headless shell
is missing (a bare `chromium.launch()` then fails with "Executable doesn't exist"), export
`UX_CHROMIUM` with the binary to use, for example `UX_CHROMIUM=/opt/pw-browsers/chromium` in the
cloud container, before starting `env.sh` or running `report.ts`; unset, both launch Playwright's
own browser as before (Slice 85, a `harness.test.mjs` case). A `playwright test` config gets the
same binary from a git-ignored `ux/.local-<name>.config.ts` that spreads the slice config and sets
`use.launchOptions.executablePath`; `.local-*.config.ts` is never committed.

Two traps, both met there. `$!` after `setsid … &` is not the group to kill, because `setsid` may
fork; record `$$` before `exec`, as above. And `env.sh` starts the host through `tsx` directly,
not `pnpm --filter … start`: pnpm does not pass a kill on to its child, so a host started that way
outlived the script and kept its port.

The trap: a `page.route` handler must call `route.fallback()`, never `route.continue()`.
`continue()` bypasses the forwarding route, and a handler that delays and then falls back
loses the host override, so delayed writes fail. Observe pending states during the delay
only. `repro/r1–r10.js` are the orchestrator's reproduction scripts. Run them with
`walk.mjs <ctl> run -f`.

After a capture, run the report generator with node --import tsx ux/report.ts ux-output/&lt;HEAD&gt; from apps/e2e. It creates the contact sheet, a raw axe summary and the explicit inventory denominator. UX_MATCH selects a subset for recapture and merges its cells into an existing index. Scroll frames expose nested scroll regions on long canvases; their presence is recorded per cell.

Slice 71 capture preparation uses its own ownership-guarded `.prototype/ux-data.json` (`prepare-data.ts --capture`), independent of an existing e2e host. The opt-in `UX_DEPTH=1` verification collects forced-color, reduced-transparency and simulated unsupported-filter captures, built CSS fallback equality, keyboard focus rings, live Lab controls and device-theme reload evidence. `docs/roadmap/70-ui-ux/tooling/build-sheet.mjs` compares commit-keyed boxes and reports axe violations and incomplete counts plus composite contrast.

Slice 72 moves the control collector into `ux/layout.mjs` as `collectControls`, where `harness.test.mjs` exercises it (`node --test apps/e2e/ux/harness.test.mjs`; `pnpm test` does not run it). Each control record carries tag, type, role, class, computed border and a `scope`: `prototype` on a `/prototype/` route or inside the dev panel, `prose` inside rendered Markdown, otherwise `product`, the only scope the census gates. A checkbox or radio also records `target`, the larger of its own box and its label's, as WCAG 2.5.8 measures it. The capture enables axe's `target-size` rule, which axe-core 4.13 ships disabled. The opt-in `UX_PRIMITIVES=1` run (`ux/primitives-verification.ts`) captures Kitchen and Settings in both themes under forced colours and writes `primitives-verification.json`, keyed by surface and theme. The same run captures the Design Lab's Controls panel at 1440 in both themes and at 375 on touch (`primitives-lab.json`), releasing the shell's scroll region so the whole panel paints and, at 375 only, stacking the Lab's fixed rail, which has no phone layout. `-g "Lab Controls checkpoint"` runs just those. Build the web app first: the capture serves `apps/web/dist/web/browser`.

### Lifts and focus (Slice 73)

`lifts.spec.ts` drives the native top layer with keyboard and touch, including route landings,
focus return, dirty dialog dismissal, one-lift ownership and the phone task sheet. The component
specs stub `showPopover`, `hidePopover`, `showModal` and `close`; they prove application state and
permission/failure rules rather than browser inertness, light dismiss or native restoration.

The matrix includes Project details, archive confirmation and a task opened after scrolling the
overdue list. `UX_BEFORE=<commit>` labels baseline output. Only Slice 73's baseline,
`e56c7d7`, maps the details/confirmation states to their former inline More surface; later
baselines already have the native lifts and open them normally. The baseline web build must match that commit;
the environment variable does not check out or build it. `UX_MATCH` still selects and merges cells.

`UX_LIFTS=1` enables `ux/lifts-verification.ts`: six lift kinds in both themes, closed/open
persistent blur counts, at most one transient blur, forced-colour and reduced-transparency
fallback captures, focus logs and a reported muted-text composite ratio over sheet/text backings.
Run it with the capture config after building the web app. `ux/slice73.config.ts` provides separate
ports 4241/4341 and `.prototype/ux-slice73.json` when the usual capture file is owned. Initialize
that new scratch file from `prototype/seeds/empty.json` before its first run. Its baseline mode
serves the preserved `ux-output/slice73-baseline-web` build; normal mode serves the current dist.
`UX_STATIC_ORIGIN` is the browser forwarding override, defaulting to the ordinary 4201 server.
After the ordinary capture run releases those ports, run
`UX_BEFORE=<commit> pnpm --filter @cwm/e2e exec playwright test --config ux/slice73.config.ts -g 'Genuine before lift layer budget'`
against the preserved baseline build. This supplemental collector writes `lift-baseline.json`
without overwriting the matrix; profile 73 compares both after counts with that genuine-before
budget and requires matching baseline provenance. In PowerShell, set the environment variable
with `$env:UX_BEFORE='<commit>'` before the command and remove it for after runs.

`node docs/roadmap/70-ui-ux/tooling/build-sheet.mjs <before> <after> <sheet> --profile 73`
gates closed-state boxes at 1 px, required lift roles/names and nested-interactive axe rules,
phone document overflow and product scroll-region overflow, complete lift/focus/fallback evidence
and the T03/T04/T08 baseline budgets. Only the known Design Lab `main.workspace` phone overflow
is listed as an exception, with the baseline client width (375 px) and a scroll width no wider
than the baseline's (625 px); new or increased overflow, including on `/prototype/state`, fails.
Open-lift and Lab geometry is listed as intended movement. Contrast stays reported-only. Run
`node --test docs/roadmap/70-ui-ux/tooling/build-sheet.test.mjs` for its fixture-based gates.

The protocol §8 combs have their own validator, `docs/roadmap/70-ui-ux/tooling/build-comb.mjs`,
over `docs/roadmap/70-ui-ux/comb-82/` or, with `--comb 85`, `comb-85/` (findings, walkthroughs,
verdicts, the ledger of prior records, the comb list, themes). With no flag it means 82; an unknown
comb exits non-zero. Each comb names its prior record sets: Gate 1 for C82; Gate 1, C82's admitted
verdicts and C82's comb list for C85, whose ledger entries may carry a live re-check
(`reverified`), and whose tally adds the open-by-decision counting rule, "mostly S3", the T08,
T10 and T11/T12 task rules, three axe sets and a `stopRule` verdict per criterion. It also
generates the comb's `tally.json`, the stop-rule tally, once `themes.json` exists (`--check` validates only; `--evidence` lists cited evidence paths that do not resolve on this
machine, resolving a bare file name in the auditor's `ux-output/walk/<name>/`, since `ux-output/` is
git-ignored and no test can see it). `node --test docs/roadmap/70-ui-ux/tooling/comb.test.mjs` runs
every check against `comb-fixtures.mjs` (a good set per comb, one bad file per check or C85 rule)
and then over the real folders, skipping a check while its inputs are not written. Like `build-sheet.test.mjs` it is
run by hand at each comb step, never by `pnpm test`.

Slice 85.3's targeted close-out adds two modes that never write into the frozen `comb-82/` or `comb-85/`.
`--axe <commit> --out <dir>` writes `<dir>/axe.json`, the serious and critical axe counts per colour theme over the
three sets captured at that commit (the matrix's and the 320 run's cells, from each cell's raw `*.axe.json`, and the
runtime-surface frames in `comb/surfaces.json`), in C85's shape; it refuses to run without `--out` or into a comb
folder. Run over `ux-output/7488a64…` it reproduces `comb-85/axe.json`'s hand-counted figures, which `comb.test.mjs`
checks when that git-ignored capture is on the machine. `--close-out` validates `close-out-85/` against `comb-85/`:
`routed.json` (the 91 records 85.1 and 85.2 took, by count and severity), `recheck.json` (one live verdict per routed
record: `gone`, `partly`, `holds` or `regressed`, with a method and evidence), the owner's routing `answers.json`,
`CO85` findings, the core tasks with their two T07 keyboard re-walks, and `axe.json`. Once `recheck.json` exists it
writes `ledger.json` (`comb-85/ledger.json` with only the 15 `open-routed` prior records re-decided from their
carriers' verdicts; a closure cites the 85.2 Outcome line that names it) and `tally.json` (the stop rule's four
computed verdicts and "mostly S3" carried from C85). `--check` validates without writing; `--evidence` lists the
re-check's and the `CO85` records' evidence paths that do not exist on this machine.

Slice 85.4's close-out fixes add `--close-out-fixes` (with `--check`, `--evidence`, `--dir` and, for fixtures,
`--repo`), which never writes into `comb-82/`, `comb-85/` or `close-out-85/` and refuses a `--dir` naming one. It
validates `close-out-85-4/`: `routed.json` (exactly the 14 routed ids, each with its group A to D, its severity as
C85, `close-out-85`'s findings, C82 or Gate 1 records it, and, for C85-L7-004 and C85-L6-001, the open-by-decision
record it `joins`, as `comb-85` matches it); `recheck.json` (one live verdict per routed id at `CY`, with a method and
evidence, and its `guards`: axe over the touched cells, T05 and both T07 keyboard re-walks); and `CO854` findings,
where a failed guard must have a record whose `guard` names it. `--check` writes nothing and prints the tally over a
dry-run ledger built in memory (step 7b). Without it, once `recheck.json` exists, it writes `ledger.json`
(`close-out-85/ledger.json` with only the routed ledger ids re-decided: `gone` closes the entry with basis
`fix-recheck` and the completed 85.4 Outcome line naming it as its source; any other verdict leaves it
`open-unrouted`, never `open-by-decision`) and `tally.json` (`openS2` at `CY` against a target of 0, with
`closesUmbrella`; openS1, coreTasks, axe and mostlyS3 carried from `close-out-85/tally.json`; the guards beside them,
outside the stop rule). `--evidence` lists the records', guards' and `CO854` records' evidence paths that do not exist.

### Feedback toast (Slice 74)

`feedback.spec.ts` drives the shared toast at 1440 with the keyboard and at 375 on touch:
removal Undo first, the Undo morph ("… is back.") and restored-heading focus, the paused timer,
replacement by a newer write, closing on navigation, an Open archive visit that writes
nothing, hidden-Archive direct routes for Alex and Sam, a stale cross-owner receipt refused
without replacing the displayed history, and a long task title that keeps Undo and Dismiss
inside the phone toast. It runs in the ordinary suite, and against the production build with
`--config ux/slice74-behavior.config.ts`. The ordinary config ignores `ux-output/`, which
can hold an archived baseline checkout with its own test files.

`UX_PLACEMENT=1` enables `ux/placement-verification.ts` (Slice 75), which writes
`placement-verification.json`. It records the keydown-to-pending time over five held POSTs, the
drawer's Saving… and row times, focus and rect after a section or shortcut create, the long-list
row and field, the held list's top across two completions, and the failure and refusal
placements, each with a screenshot. It runs unchanged on the before build and records what it
observed instead of asserting. `ux/slice75.config.ts` owns ports 4252/4352 and
`.prototype/ux-slice75.json`. `UX_BEFORE` serves `ux-output/slice75-baseline-web`, and `UX_PRE73`
serves `ux-output/slice73-baseline-web` for the slice-73 pair. Labels come from `UX_BEFORE` or HEAD.
`build-sheet.mjs --profile 75 [--pre73 <dir>]` gates those facts and T03 (≤10 clicks, ≤38
keystrokes). It reports, without gating, the task drawer, creation dialog and Lab cells, gates every
other cell at 1 px, and lists each visual pair's status. Its one listed closed-state change is an
exact 24 px rise below the canvas live region, which now leaves the grid. `ux/slice75-behavior.config.ts` runs
`placement.spec.ts` on the same rig.

`UX_FEEDBACK=1` enables `ux/feedback-verification.ts`, which writes
`feedback-verification.json`: content-track clearance, focus logs for each starred row,
whether the toast covers the acted region (reported), blur counts with the toast alone and with
the task drawer, More or a dialog open (at most one transient layer), forced-colour and
reduced-transparency fallbacks, phone drawer suppression and a reported muted-text contrast
ratio, in both themes at 1440 and 375. `ux/slice74.config.ts` owns ports
4242/4342 and `.prototype/ux-slice74.json`; with `UX_BEFORE` it serves the archived
`ux-output/slice74-baseline-source` build. Build the web app first.
`build-sheet.mjs --profile 74` gates that file, closed-state geometry, phone overflow and the
T05/T09 task costs, and fails when the verification is missing or incomplete.
The profile-74 HTML includes the runtime screenshot gallery, an explicit mapping of all twenty
findings and a visual-pair inventory separate from its mechanical gates. Supplemental baseline
screenshots use `feedback-verification.json` in the before directory with `visualFocus` entries keyed
by `row`, `theme` and `width`, matching the runtime collector. The sheet copies each supplied image
and labels after-only evidence; missing visual pairs remain visible even when all gates pass.
Run `node apps/e2e/ux/feedback-visual-pairs.mjs` from the repository root against the isolated
Slice 74 servers to supplement the after evidence, then serve the preserved baseline build on
the same web port and run it with `--before`. This opt-in script reseeds the scratch host for each
case; run it only after other captures release that host. `--host`, `--web-origin`, `--build-dir`
and `--output` override the server and evidence paths. It records the served build's index hash
and prepares the same Kitchen task for both Restore captures. Rebuild the profile-74 sheet after
both runs; these screenshots supplement rather than replace the runtime measurement gates.
The supplemental records and `feedback-visual-*` images remain separate from the original
runtime `focus` records and images; the gallery identifies each source and pairs only matching
supplemental fixtures when both sources exist. Earlier baseline visual-only `focus` records
are also supported.
