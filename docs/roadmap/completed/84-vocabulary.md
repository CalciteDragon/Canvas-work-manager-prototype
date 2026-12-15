<!-- completed-record id="84" closed="2026-12-04" summary="Redesign slice 9 (TH14): statuses, priorities, owners, kinds of work, removals and activity lines read as product words; every date reads 4 Sep 2026 (native inputs excepted); Remove task says Removed while agents read Archived; Progress says what it measures; closes Gate 3's 24 TH14 S2 records; Gate 2 passed" -->
# Slice 84 — Vocabulary

**State (2026-12-04):** **Closed. Gate 2 passed; real use done (one defect fixed); see the Outcome.** Gate 2: the user said "everything else looks good though so this gate passes" on 2026-12-04, on the sheet built from `417912b` against `48fc14f` (194 pairs, 0 gate failures). Passing confirms the five items put to the user: dates as "4 Sep 2026" (native pickers excepted); Undo saying "Removed" for a task removal while an agent still reads Archived; the new estimate hint; the date refusal's example "such as 4 Sep 2026"; and the feed's summary rule covering page-toggle and shortcut events. Open questions 1 (a) and 2 (b) were the user's answers; 3 and 4 went on their recommendation (a). The user also noted, outside this slice, that the Home dashboard's Today titles wrap badly at 1024 px; it is backlogged as the next item (Deferred). Step 7: real use on `nested-projects`, `busy-week`, `overdue-chaos` and `agent-heavy` at 1440 mouse, 1440 keyboard and 375 touch, and an MCP client, found one defect: the feed said "Task archive undone" and "Task archive redone" after a Removed task's Undo and Redo (fixed, `a8253dc`). Earlier: **Steps 0–6 done; waiting on Gate 2.** The user answered Open question 1 **(a)** and Open
question 2 **(b)** on 2026-12-04; 3 and 4 stand on their recommendation (a). Note for the record: two e2e assertions
went stale in Steps 1–3 (an ISO due date and "Todo" in `reflections.spec.ts` and `web.spec.ts`, missed by Step 1's
sweep) and stayed broken until Step 4's `d37762a`. Step 6: four review passes over `git diff 950a67a..HEAD`
(correctness against R1–R8, accessibility, tokens, tests that assert the wrong thing, docs drift, surfaces still
printing ids, ISO dates or enum casing); no subagent tool, so each pass was a fresh full read. *Pass 1* (`f9fa78d`):
Undo after Remove task read "Undone: Archived “X”." and the header "Undo: Archived "X"" — the web now says a
`task.archive` entry's stored label as Removed (`spokenLabel` in `history-feedback.ts`: the names, the transition
toasts and refusals; the domain label an agent reads stays `Archived "X"`, and no other label changes), and
`project-history`, `row-history` and `todos` e2e follow; a failed removal said "Couldn’t delete “X”." (now "Couldn’t
remove", Task List rows and Todos); a page toggle or shortcut event's feed line quoted the project ("Page enabled
“Kitchen”") — R5.1's summary branch now covers `project.page_` and `project.shortcut_` too; the estimate hint named
"Weighted", the formula R7 renamed (now "Progress by Estimate points adds these up. A task without one counts as 1.",
R1.4 and J1 follow); the Design Lab's static specimens still said Count/Weighted/Manual, "2026-09-30" and "Delete a
task"; docs drift in the tasks folder. *Pass 2* (`48fc14f`): the date refusal "Enter a full date, such as
2026-09-04." was the last ISO date printed as text and matched no browser's native field; it reads "such as 4 Sep
2026." (the 82.1 decision, the dates decision and the spec note follow). *Pass 3* (`2a611e4`): docs only — the tasks
and projects folders still called the row action Delete, and the walkthrough named count/weighted/manual. *Pass 4*
re-read the fixes and the rest of the diff (the feed's regex, `spokenLabel`'s reach, the hint's `aria-describedby`,
tokens in the two new rules, the gateway boundary) and found nothing material. Verified: web 1876/1876, `pnpm lint`
(with `docs:check`), `build-sheet` 127/127, and on the cloud config `vocabulary`, `date-entry`, `row-history`, `todos`,
`project-history` and `comb-fixes-2` (80 tests). Step 5: profile `84` in `build-sheet.mjs` (with tests): every cell is
Must or May change except the seven held (`calendar`, `search`, `settings`, `settings-agents`,
`settings-archived-projects`, `prototype-state`, `not-a-route`); the six contexts are before/after pairs checked for the
words Visual acceptance names; every core task, T10 included, at its step 0 count. The rig's activity context matched two
frames once the feed named the section, so it takes the first. After matrix, contexts and core tasks at `48fc14f` (the
last UI change; initial bundle 962.33 kB). Sheet: `apps/e2e/ux-output/slice84-sheet/index.html` (run from
`apps/e2e/ux-output`: `node ../../../docs/roadmap/70-ui-ux/tooling/build-sheet.mjs 417912b 48fc14f… slice84-sheet
--profile 84`): 194 matrix pairs (166 Must or May change, 140 of them moved or reworded; 28 held and unchanged), 12
context checks all passing, every core task at its step 0 count (T10 at 3 and 3), **0 gate failures**. For Gate 2:
Open questions 1 (a) and 2 (b) as built, the `spokenLabel` choice, the reworded estimate hint and date refusal, and the
feed's widened summary branch. Earlier: **Steps 0–4 done.** Step 4 (R3, on the user's
answer (a)): `shared/dates/date-words.ts` (`calendarDate`, `instant`, `dateRange`, `dateRangeParts`) and its pipes; every
surface in R3.2 says "4 Sep 2026" or "24 Aug 2026, 15:32", and the digest "on 27 Aug 2026" by a string helper in
`prototype-ai-provider.ts`; the [decision](../../decisions/2026-12-dates-read-one-way.md); §38, §39 and §57 notes.
Deviations: the words are composed from UTC parts, not `Intl` (en-GB says "Sept"); the Timeline's date had no
`datetime`, so each end is now its own `<time datetime>`. J3 passes. The must-stay-green list passed in the cloud (233
of 236 in one batch; the three failures were stale assertions of "Todo" and an ISO due date in `reflections.spec.ts` and
`web.spec.ts`, two of them broken since Step 1's status words and missed by its sweep, fixed here and re-run green).
`pnpm lint` and `pnpm docs:check` pass; the initial bundle is 962.15 kB, under the 1,150 kB ceiling. R6.1 landed on the user's
answer (b), in its own commit: "Remove task" on Task List and Todos rows, the "Removed “X”." toast, and Removed in the
activity feed for `task.archived`; the §34 correction, the §26 toast note and the decision's amendment record it. The
domain's history label stays `Archived "X"`, so Undo's toast reads "Undone: Archived “X”." (history labels are a
non-goal); Gate 2 should judge that pairing. J6's row half passes with `canvas-editing`, `todos`, `row-history` and
`feedback`. Earlier in Step 3: a section event's feed line is its summary; a retained removal's summary says "Removed the …
section"; Archive's intro and "Archived on its own"; the revoked card's one sentence (`REVOKED_SENTENCE`, announced in
the status line, drawn statically only while that line is empty). J5, J6's Archive half and J8 pass, with
`agent-connections`, `archive` and `removal-undo` (`archive.spec.ts` has no text locator on its fixture title "Archived
on its own", so nothing needed scoping). Step 2 (R4, R7): Kitchen's own Timeline item is a
workstream; the digest's `noun` and the no-target line; Active Projects' "Workstream in …"; the header's More, menu,
details dialog and refusal on a workstream; Recent Activity's default empty sentence; Progress's Tasks done, Estimate
points, Percentage %, Use percentage. The locator sweep uses `/^More (project|workstream) actions$/` in the e2e specs,
`ux/capture.ts` and the `ux/*-verification.ts` scripts (the dialog is found by its data hook, so no "Project details"
locator changed). J2's kind half, J4 and J7 pass, with `canvas-editing`, `comb-fixes-2`, `project-history`,
`date-entry`, `cascading-archive`, `comb-fixes-3` and `empty-archived-editing` (comb-fixes-2's J2 "after 700 ms" timing
test failed once in the batch and passed alone). Step 1 (R1, R2): `taskPriorityLabel`; the drawer says
status and priority words, its owner by kind and name (`TaskListSection` from the workspace) and "Estimate (points)"
with its hint; Timeline statuses by kind; Todos and the Reflections page use `taskStatusLabel`; the page toggle records
"Enabled the Reflections page" (`pageWord` moved to `page-history.ts`). Deviation: the MCP contract suite asserts that
label (`packages/mcp-tools/src/contract.test.ts:133`), so it changes with intent, though the plan listed it as
untouched. J1 and J2's status half pass in `apps/e2e/vocabulary.spec.ts`; `project-history.spec.ts` passes. Step 0
recorded: The user answered Open question 1 **(a)** and Open question 2
**(b)** ("Remove task"); 3 and 4 proceed on their recommendation (a). Step 0: `CURRENT_SLICE = 84`; the rig
(`apps/e2e/ux/slice84.config.ts`, ports 4260 and 4360, `.prototype/ux-slice84.json`); the baseline build of `417912b`
(the accepted plan, whose code is `950a67a`'s; initial 957.89 kB) under `apps/e2e/ux-output/slice84-baseline-web/`;
and the before evidence under `apps/e2e/ux-output/417912b/`: all 194 matrix cells captured, and the six runtime
contexts from `apps/e2e/ux/vocabulary-verification.ts`, light 1440 and dark 375, axe clean and no console errors in
all. Core tasks, all completed: T01 2 clicks, T02 3, T03 10, T04 1, T05 2, T06 2, T07 3, T08 4, T09 1, T10 3, T11 1,
T12 1. Re-confirmed in the captures: Kitchen's own Timeline row says "Project" and its rows `todo`/`upcoming`/`active`
with ISO dates; adding Lighting jobs reads "Section added “Kitchen” Kitchen 24 Aug, 16:00"; Progress says Count,
Weighted, Manual, Use manual; Alex's drawer says `low`/`medium`/`high`, "todo · Overdue" and `project-alex-private`
(the seed gives Alex private plan no Task List, so the context adds one and an overdue task through the host API, as
Alex); the row action is "Delete task …"; the revoked card holds two "Revoked." sentences; busy-week's digest says
"The Launch communications project … on 2026-08-27" and its Active Projects row shows the bare "Website launch";
Archive says "independently archived work" and "Archived directly"; reflections print `2026-08-24T17:00:00.000Z`;
Kitchen's More is "More project actions" and its dialog "Project details". The partly stale halves stand as planned
(More, the header chip and the restore choice already say status words; no "Work" heading). The Reflections page's
"In Progress" has no seeded subject that shows it (every seeded subject is done), so that half rests on the code
read (`reflections-page.ts:18`). The plan is written from the code at `950a67a`; planning verified every routed
record (Findings closed).

## Goal

Every word the product shows for a stored value — a status, a priority, an owner, a date, a kind of work, a removal
and an activity line — is the word a person uses, the same on every surface, so nothing reads as an id, an enum or a
machine timestamp.

## Spec sections

- **§33** (task model) and **§34** (task interactions): the five task statuses and three priorities as words; the
  estimate's unit; §34 names the row action **Delete**, which Open question 2 may correct.
- **§38** (Timeline): its statuses and kinds; **§39** (Progress): what each formula measures.
- **§36** (Reflections): when an entry was written.
- **§24** (dashboard) and **§43** (prototype AI): the Daily Digest's sentence and Active Projects' rows.
- **§26** (project page): the header's names on a workstream; the restore toast and the Archive page's words
  (§26 and §31's "Where archived work is found").
- **§57** (activity events): "The UI should clearly distinguish" actions, and the card names what was acted on.
- **§45** (time abstraction): every timestamp is UTC, so displayed dates are UTC days.
- **§53** (permission UI): "Last used: 4 minutes ago" stays; the revoked card's words.
- **§77** (verify in real use) and **§78** (decisions recorded).
- The [overhaul protocol §6–§8](../../guides/ui-ux-overhaul-protocol.md#6-phase-3--slice-plan), the
  [Gate 3 answers](../70-ui-ux/comb-82/gate3.md#gate-3-answers) and the umbrella's
  [proposed slice sequence](../completed/70-ui-ux-overhaul.md#proposed-slice-sequence-layer-order-re-confirm-at-planning) item 9,
  the brief: "Product words for IDs, enums, dates and casing. Gate 3 routed 24 S2 records."

## Build

A web slice with four small domain changes, all to words: the Timeline's own item kind for a workstream
(`timeline-service.ts`), the retained section removal's activity summary (`section-service.ts`), the Daily Digest's
noun and date (`prototype-ai-provider.ts`, `dashboard-service.ts`, `ai-provider.ts`), and the page-toggle history label
(`project-page-service.ts`). No contract (unless Open question 3 (b)), schema, seed, route, tool name or stored value
changes: the
[workstream decision](../../decisions/2026-09-workstream-user-terminology.md) keeps identifiers, and this slice keeps
every enum value and id as stored and changes only how it is said. MCP tool schemas and descriptions are unchanged;
an agent reads the new digest sentence, section summary and page label as prose.

**Since Slice 82.4**, live work under an archived project is refused at commit. This slice writes no archived project
state. **Since PR #12** (`4775920`), project pages have no layout card, so the before build is `950a67a` or later and
the card's removal never shows as a pair.

### Routed records

| Group | Records | Rule |
|---|---|---|
| The task drawer prints ids, enum values and a unitless estimate | C82-L2-004, C82-L6-001, C82-L6-003, C82-W1-006, C82-W2-007, C82-W3-004, C82-W4-003; Gate 1 L6-004 (drawer half) | R1 |
| Statuses read as enum values off the rows | C82-L6-004; Gate 1 L2-004, L6-004 (Timeline half) | R2 |
| Dates read five ways, instants verbatim | C82-L6-005; Gate 1 L2-003, L6-005 | R3 (Open question 1) |
| Nested work called a project | C82-L6-015, C82-L6-017; Gate 1 L6-007, L7-016 | R4 |
| A section's activity line names its project | C82-L6-019, C82-W1-005, C82-W2-009; Gate 1 W1-025 | R5 (Open question 3) |
| Remove, Delete and Archive for one operation; Archive's provenance words | Gate 1 L6-011; C82-L6-010 | R6 (Open question 2) |
| Progress formulas without meaning or unit | C82-L6-012 | R7 |
| Carried by earlier slices | the page-toggle history label (Slice 74), the revoked card's doubled sentence (Slice 83) | R2.4, R8 |

### R1 — The task drawer speaks product words

- **R1.1 Status.** The Status fact says `taskStatusLabel(task.status)`: "To do", "In progress", "Blocked", "Done",
  "Cancelled", with " · Overdue" after it when overdue (`task-detail-drawer.html:140` prints `task().status`).
- **R1.2 Priority.** The Priority select's options read "Low", "Medium", "High" from a new `taskPriorityLabel` beside
  `taskStatusLabel` in `features/tasks/task-meta.ts`; each option's `value` stays `low`/`medium`/`high`, so the write
  and `data-task-priority` are unchanged (`task-detail-drawer.html:74-76`).
- **R1.3 Owner (Open question 4 (a)).** The drawer gains an optional `owner` input, `{ kind: 'Project' |
  'Workstream'; name: string } | null`. Its fact is labelled with the kind and shows the name: "Project · Client
  migration" on a root's task, "Workstream · Kitchen" on a workstream's. `TaskListSection` supplies it from
  `inject(ProjectWorkspaceStore, { optional: true })` (as `project-canvas.ts:115` does): the workspace's `project()`
  when its id is the section's `projectId`, its kind from `isSubproject`. With no workspace or no match (the Design
  Lab), `owner` is `null` and the fact is not drawn; the id never prints (`task-detail-drawer.html:142-145`).
- **R1.4 Estimate unit.** The field is labelled "Estimate (points)", with a hint under it, tied by
  `aria-describedby`: "Progress by Estimate points adds these up. A task without one counts as 1." (Step 6 pass 1: it
  said "Weighted progress counts these points", naming the formula R7 renames). Both halves are what
  `progress-service.ts:47-53` does (`estimate ?? 1`, "estimate points"). The hint joins the field's existing
  failure id in `aria-describedby`, never replaces it.

### R2 — Statuses and kinds read as words everywhere

- **R2.1 One map per value set.** `taskStatusLabel` and `taskPriorityLabel` (`task-meta.ts`) and `projectStatusLabel`
  (`shared/projects/project-status-label.ts`) are the only maps. Todos' private `TASK_STATUS_LABELS`
  (`todos-page.ts:29-35`) goes in favour of `taskStatusLabel`; the Reflections page's `statusLabel`
  (`reflections-page.ts:18`), which title-cases ("In Progress"), goes and a task subject says `taskStatusLabel`'s
  "In progress".
- **R2.2 Timeline statuses.** Each Timeline row's status is said by its kind: a task by `taskStatusLabel`, a project
  or workstream by `projectStatusLabel`, a milestone by a local map (Upcoming, Achieved, Missed, from
  `MilestoneStatusSchema`). `TimelineItem.status` is `z.string()` (`timeline.ts:15`), so a value outside its kind's
  set prints nothing rather than the raw string (`timeline-section.html:19` prints `item.status`).
- **R2.3 Stale halves.** More's status items, the header chip, the archive confirmation and the restore choice already
  say `projectStatusLabel`'s words (Slice 82.3, `project-status-label.ts:4-15`, `restore-status-choice.html:12-13`),
  and Todos' task rows say them through `taskMeta`. Nothing to do; Step 0's captures re-confirm.
- **R2.4 The page-toggle label (carried from Slice 74).** Enabling or disabling an optional page records "Enabled the
  Reflections page" / "Disabled the Archive page": the page's name, capitalised, as `project-history.ts:552`'s
  `pageWord` already says it, in place of the raw kind (`project-page-service.ts:191` and `:218`). The fake gateway
  (`fake-gateway.ts:434`) follows. The header's Undo and Redo name it.

### R3 — Dates read one way (Open question 1)

Under (a):
- **R3.1 One helper.** `apps/web/src/app/shared/dates/date-words.ts` exports `calendarDate('2026-09-04')` → "4 Sep
  2026", `instant('2026-08-24T15:32:00.000Z')` → "24 Aug 2026, 15:32", and `dateRange(start, end)` → "1 Sep → 5 Sep
  2026" in one year, "28 Dec 2026 → 3 Jan 2027" across two. `Intl.DateTimeFormat('en-GB', { timeZone: 'UTC' })` as
  the activity feed already does (`activity-feed.ts:77-91`, which moves here); an unparseable value prints as stored,
  as the feed does today. Every `<time>` keeps its ISO `datetime` attribute.
- **R3.2 Where.** Task meta's "Due …" and "Completed …" (`task-meta.ts:39`, `:42-43`), so Task List rows, Todos, the
  Today, Upcoming, Recent Progress and Daily Digest rows; Todos' due line (`todos-page.ts:149-151`); Timeline's
  dates (`timeline-section.html:22`); the header's target date and Completed (`project-header.html:84`, `:94`; Completed
  is an instant, shown as its UTC day); the dashboard's date (`dashboard-page.html:8`), Upcoming's "through" and
  Recent Progress's "Since" (`upcoming-widget.html:3`, `recent-progress-widget.html:3`); reflections' written and
  edited times in the section and on the page (`reflections-section.html:6`, `reflections-page.html:109`, `:131`); the
  activity feed (now with the year); the Daily Digest's "on 27 Aug 2026" (`prototype-ai-provider.ts:33-34`, by a pure
  string helper in that file: the domain has no `Date` and needs none for `YYYY-MM-DD`).
- **R3.3 Unchanged.** Distances stay words of distance: Active Projects' "in 4 days" / "3 days overdue"
  (`active-projects-widget.ts:18-24`) and §53's "Last used: 4 minutes ago" (`agent-connections-page.ts:99-111`). A
  task due today keeps "Due 15:00" in the Today group. The native date inputs (the drawer, project details, the dev
  panel) show the browser's locale; that is the one named exception, since a custom picker is out of scope.

Under (b), R3.1 adds the year only when it is not the year of the page's clock reading. Under (c), only the instants
change (reflections and the header's Completed take the feed's form), and L2-003 stays open.

### R4 — Nested work is a workstream wherever it is named

- **R4.1 Timeline.** The timeline's own item is `kind: 'sub-project'` when its project is a workstream, so Kitchen's
  Timeline calls Kitchen "Workstream" (`timeline-service.ts:62-69` always says `'project'`; `timeline-section.ts:35-37`
  turns that into "Project"). A root's own item stays `'project'`. The item has no `link`, so `linkOf` still draws it
  static (`timeline-section.ts:41-42`). The Timeline is not an MCP read (`packages/mcp-tools` has no timeline tool).
- **R4.2 Daily Digest.** `nearestDeadline` gains `noun: 'project' | 'workstream'` (`ai-provider.ts:22`), set by
  `dashboard-service.ts:159-163` from the summarised project's `breadcrumb` (non-empty for a workstream,
  `dashboard.ts:72`). The sentence reads "The Launch communications workstream has the closest deadline — due in 3 days,
  on 27 Aug 2026." The no-target line (`prototype-ai-provider.ts:37`) counts workstreams too
  (`dashboard-service.ts:127-128`), so it reads "None of your active projects or workstreams has a target date."
- **R4.3 Active Projects.** A workstream row's context line reads "Workstream in Website launch" (ancestors joined by
  " / " after "Workstream in"), not the bare path (`active-projects-widget.html:15`). The widget keeps §24's title and
  its one list.
- **R4.4 The header on a workstream.** More's button is "More workstream actions" and its menu "Workstream actions"
  (`project-header.html:28`, `:107`); the details dialog is "Workstream details" (`project-details-dialog.html:3`) and
  its blank-name refusal "A workstream name is required." (`project-details-dialog.ts:110`). A root keeps "More
  project actions", "Project actions", "Project details". `isWorkUnit` is already on both components.
- **R4.5 Recent Activity's empty sentence** is the feed's default, "Nothing has happened here yet."
  (`recent-activity-section.html:5` overrides it with "in this project").
- **R4.6 Stale halves.** L7-016's "Work" column heading went with the project column (Slice 81: no "Work" heading
  remains in `core/` or `features/`). The sidebar's "Projects" (`sidebar.html:72`) labels the top level, whose items are
  roots, which are projects; it stays. Navigation, Todos (`todos-page.ts:134-136`) and More's "Archive workstream…"
  already say Workstream.

### R5 — An activity line names the section (Open question 3)

- **R5.1 The feed (under (a)).** For an action that starts `project.section_`, the line is the event's `summary`
  ("Added the Lighting jobs section"), with no quoted target; the project name still follows it
  (`activity-feed.html:13-16`). Today the line is `verb “target”`, where the target is `entityTitle`, the project's
  name, because section events record against the project (`activity-feed.ts:58-62`, `section-service.ts:912-927`),
  so it reads "Section added “Kitchen” Kitchen". Every other action keeps its composed line.
- **R5.2 One verb for a removal.** A retained section removal's summary says "Removed the Markdown section", as the
  toast does (`history-feedback.ts:37`), not "Archived the …" (`section-service.ts:687-692`). The actions
  (`project.section_archived`, `project.section_removed`) are unchanged.

### R6 — Removal and Archive say one thing

- **R6.1 The task row's word (Open question 2, answered (b); its own commit).** The Task List and Todos row action is
  "Remove task X" (`aria-label` and `title`), keeping the `remove` icon, in place of "Delete task X"
  (`task-row.html:74-82`, `todos-page.html:110-111`), as a section's "Remove section" is. Its toast says "Removed “X”."
  (`taskRemovedFeedback`, in place of `taskArchivedFeedback`'s "Archived “X”.") and the activity feed says Removed for
  `task.archived`. The data hooks (`data-task-delete`, `data-todo-delete`), the write and the stored action stay, and
  the toast keeps Open archive. Projects keep "Archive project…" / "Archive workstream…". The domain's history label
  stays `Archived "X"`, so Undo's toast reads "Undone: Archived “X”." (history labels are a non-goal).
- **R6.2 Archive's provenance.** The intro (`archive-page.html:7-10`) reads: "Archived work from this project.
  Restoring an item brings back everything archived with it; anything archived on its own stays here until you restore
  it too. Archived whole projects, and workstreams too, are also in Settings › Archived projects." (the link kept).
  An item's own cause reads "Archived on its own", not "Archived directly" (`archived-region.ts:146-147`); the other
  three causes keep their words, which already pair with it ("Archived with its section", "… with its task",
  "Hidden by an archived project").

### R7 — Progress says what it measures

The formula group (`progress-section.html:17-22`) keeps its `aria-label`, and its controls read: **Tasks done**
(count), **Estimate points** (weighted), a field labelled **Percentage** with a visible "%" after it (min 0, max 100,
as now), and **Use percentage**. The explanations under the bar already name the unit ("3 of 5 tasks complete",
"4 of 7 estimate points complete", "40% entered manually", `progress-service.ts:31`, `:60`) and stay. The formula
values stored on the project are unchanged.

### R8 — The revoked card says it once (carried from Slice 83's real use)

Right after Revoke, the card shows R4's sentence ("Revoked. It can’t make calls, and none of its permissions
apply.", `agent-connections-page.html:37`) and the status line ("Revoked. Cursor can’t make calls any more.",
`agent-connections-store.ts:87`, which no timer clears) together until reload. The store's revoke announcement
becomes R4's sentence itself, still in the card's `role="status"` line, and the static sentence is drawn only while
that line is empty (on load). One sentence shows at any time, and it is the same sentence before and after a reload.
Slice 83's assertions of the old status text change with intent (`apps/e2e/agent-connections.spec.ts:202`,
`agent-connections-page.spec.ts:139`, `agent-connections-store.spec.ts:55`); its assertions of R4's sentence
(`agent-connections.spec.ts:201`, `:215`, `agent-connections-page.spec.ts:147`) hold, the first two through the status
line.

## Done when

- Every routed record is verified and classified at the plan's base (done at planning; Step 0 re-confirms in the
  before captures).
- No product surface (TH12 scaffolding aside) prints a stored id, an enum value (`in_progress`, `todo`, `medium`,
  `project-…`) or an ISO date or instant as text, apart from the native date inputs Open question 1 names.
- A workstream is called a workstream on every surface the records name; an activity line names the section it is
  about; removing a task says Remove, as a section's removal does, and its toast and activity line say Removed (Open
  question 2 (b)).
- The sheet has zero gate failures, the user passes Gate 2, and real use is recorded under slice 84.
- The initial bundle stays under the 1,150 kB ceiling, with the ceiling unchanged.

## Do not

- Rename a stored value, enum, id, route, page kind, tool or MCP description, or change a seed or (unless Open
  question 3 (b) is chosen) a contract.
- Touch TH12 scaffolding: the development panel's roster (its raw permission keys) and hint, the dev panel's date
  control, or the Design Lab beyond its static sample strings.
- Take the TH14 S3 records (Gate 3 left S3 observations in the ledger), including the default section names (L6-010,
  W1-028, handed here by Slice 76).
- Take Slice 81.1's dashboard and Archive layouts, or change any layout beyond the words' own length.
- Build a custom date picker, a relative-date ("yesterday") scheme or a locale setting.
- Raise the bundle ceiling.

<!-- ───────────── Written when the slice starts ───────────── -->

## Scope check

**This is a redesign slice under the overhaul protocol** (redesign slice 9, the content layer's TH14), so the protocol
§6 extras, a before/after sheet and Gate 2 apply.

**Size.** 24 routed S2 records (16 from the comb, 8 from Gate 1) and two carried items, in seven rules. Most are a
word in one template; the reach is wide only for dates (Open question 1), which change the text of most populated
matrix cells but no layout. The sheet reads as a text diff per pair, so it fits one review screen. No split; under
Open question 1 (c) the date pairs shrink to three surfaces.

**What is not taken, and where it belongs.**

| Item | From | Why not here |
|---|---|---|
| Default section names ("Markdown", L6-010, W1-028, both S3) | Slice 76 | S3; Gate 3 kept S3 observations in the ledger; renaming reaches `displayNameOf`, MCP refusals, history and §30 (Slice 76's Open question 5). A candidate for the next comb. |
| "Work canvas" and "Home" as page names in Archive's origin and the shortcut source line | Slice 82.3 | No record names them; the root's first page decision already named that page by its project. |
| Raw permission keys in the development panel's roster | Slice 83 | TH12 scaffolding, open by decision. |
| "Last used" wording | Slice 83 | §53's own words; R3.3 keeps distances as distances. |
| The two Restore labels (W1-050) | Slice 72 | Deliberately different: a removed section restores its saved content (`archived-region.ts:231-236`). |
| `conflictSubject`'s bracketed id; the page ids in two receipts; status casing in More, Todos and receipts | Slices 74, 78, 79 | Stale: none remains at `950a67a` (`history-feedback.ts:101-105`; Slice 82.3's `projectStatusLabel`). |
| The AI project summary's "The project is on hold…" for a workstream | — | MCP-only prose (`summarize_project`); no record names it. |

**Stop-rule arithmetic.** `tally.json` still counts 117 open S2 records (TH14: 24). If every record routed since
Gate 3 closes (51 to the 82.x fixes, 3 and 2 by decision at Slice 83, these 24, then 81.1's 25), 12 remain, all open by
decision (fewer if the layout card's TH12 records count as closed by PR #12, whose amendment names none). Under Open
question 2 (c), L6-011 stays open, making 13. Either is under 15. The Outcome reports `tally.json`, not this paragraph.

## Findings closed

**24 routed S2 records: 21 stand, 3 stand in part.** Verified by reading the code at `950a67a`. Each has a journey
(J*n*, Acceptance item 4), a component or domain test (T) and, where visible, a pair (P).

| Record | At `950a67a` | Evidence |
|---|---|---|
| C82-L2-004 | stands: the drawer's Project fact prints `task().projectId` (`task-detail-drawer.html:144`), while Todos' trail names Kitchen | R1.3; J1; T drawer; P `kitchen-task-drawer` |
| C82-L6-001 | stands: as C82-L2-004 | R1.3; J1; P `overdue-chaos-task-drawer` |
| C82-L6-003 | stands: the label is "Estimate" alone (`:121`); Progress calls the values "estimate points" (`progress-service.ts:53`) | R1.4; J1; T drawer |
| C82-W1-006 | stands: Status prints the raw value (`:140`) and the options print `{{ priority }}` (`:75`) | R1.1, R1.2, R1.3; J1 |
| C82-W2-007 | stands: as C82-W1-006, at 375 | R1; J1 (375 touch) |
| C82-W3-004 | stands: as C82-W1-006 (`in_progress`) | R1; J1 |
| C82-W4-003 | stands: as Alex, `project-alex-private` and "todo · Overdue" | R1; J1 (Alex) |
| C82-L6-004 | stands: Timeline prints `item.status` (`timeline-section.html:19`) | R2.2; J2; T timeline; P `busy-week-project` |
| C82-L6-005 | stands: reflections print `createdAt` verbatim (`reflections-section.html:6`, `reflections-page.html:109`) | R3; J3; P `reflections` |
| C82-L6-010 | stands: "independently archived work" (`archive-page.html:8`) and "Archived directly" (`archived-region.ts:147`) | R6.2; J6; P `archive` |
| C82-L6-012 | stands: "Count", "Weighted", "Manual", "Use manual", no unit (`progress-section.html:18-21`) | R7; J7; P `vocab-progress` |
| C82-L6-015 | stands: the timeline's own item is always `'project'` (`timeline-service.ts:64`) → "Project" (`timeline-section.ts:35-37`) | R4.1; J2; T domain |
| C82-L6-017 | stands: "The … project has the closest deadline" (`prototype-ai-provider.ts:35`) over a list that includes workstreams (`dashboard-service.ts:127-128`) | R4.2, R4.3; J4; P `busy-week-dashboard` |
| C82-L6-019 | stands: the line is `verb “target”` with the project as target (`activity-feed.html:13`, `activity-feed.ts:62`) | R5; J5; T feed |
| C82-W1-005 | stands: as C82-L6-019 (section added) | R5.1; J5 |
| C82-W2-009 | stands: as C82-L6-019 (section removed) | R5.1; J5 |
| Gate 1 L2-003 | stands: ISO dates (`task-meta.ts:39`, `:43`; `project-header.html:84`; `timeline-section.html:22`; `dashboard-page.html:8`), ISO instants (reflections; the header's Completed, `project-header.html:94`), "24 Aug, 15:32" (`activity-feed.ts:77-84`), distances, native inputs | R3; J3 |
| Gate 1 L2-004 | **partly**: More, the header chip, the archive confirmation and the restore choice say words since Slice 82.3; the Timeline, the drawer and the Reflections page's "In Progress" (`reflections-page.ts:18`) stand | R1, R2; J1, J2 |
| Gate 1 L6-004 | stands: the drawer's `project-kitchen` and `todo`; the Timeline's `in_progress` | R1, R2.2; J1, J2 |
| Gate 1 L6-005 | stands: as C82-L6-005 | R3; J3 |
| Gate 1 L6-007 | **partly**: navigation, Todos and More say Workstream; the digest, Kitchen's own Timeline row, the header's control names (`project-header.html:28`, `:107`) and the activity empty sentence (`recent-activity-section.html:5`) stand; Active Projects shows a bare path (`active-projects-widget.html:15`) | R4; J2, J4 |
| Gate 1 L6-011 | stands: "Delete task" (`task-row.html:78-79`, `todos-page.html:110-111`) whose toast says "Archived" (`history-feedback.ts:46`); "Remove section" (`project-section-frame.html:108-109`); "Archive project…" (`project-more-menu.html:22`) | R6.1 under Open question 2 (b): Remove task, Removed; J6 |
| Gate 1 L7-016 | **partly**: the "Work" column heading is gone (Slice 81); the sidebar's "Projects" labels roots; the digest and Active Projects stand | R4.2, R4.3; J4 |
| Gate 1 W1-025 | stands: as C82-W1-005 | R5.1; J5 |

| Carried item | At `950a67a` | Evidence |
|---|---|---|
| Page-toggle label (Slice 74) | stands: "Enabled the reflections page" (`project-page-service.ts:191`, `:218`) | R2.4; T domain, host |
| The revoked card's doubled sentence (Slice 83 real use) | stands: `agent-connections-page.html:37` and `:47` both drawn after Revoke | R8; J8; T page |

## Acceptance check

Run on the slice's final commit. "Sees" means a running app or a passing test named here.

1. `pnpm test` and `pnpm lint` are green. `pnpm docs:check` runs after the root docs tests, never at the same time.
2. `pnpm --filter web build`: initial total under 1,150 kB; `git diff 950a67a -- apps/web/angular.json` is empty.
3. `pnpm --filter @cwm/e2e exec playwright test vocabulary.spec.ts canvas-editing.spec.ts todos.spec.ts comb-fixes-2.spec.ts project-history.spec.ts date-entry.spec.ts cascading-archive.spec.ts comb-fixes-3.spec.ts empty-archived-editing.spec.ts archive.spec.ts removal-undo.spec.ts agent-connections.spec.ts objects.spec.ts feedback.spec.ts web.spec.ts phone-layout.spec.ts`
   passes. The full `pnpm e2e` runs once, on the user's Mac mini, and the Outcome says if any part was not re-run after
   a later fix.
4. **Journeys**, in a new `apps/e2e/vocabulary.spec.ts`. Each seeds first and sets the clock to `SEED_NOW`; 1440 with
   a mouse unless named; "375 touch" uses `hasTouch` and `isMobile`. Dates are asserted under Open question 1 (a)
   and follow its answer.
   - **J1 (the drawer).** `overdue-chaos`, Client migration: open the first task whose seeded status is
     `in_progress` (found from the seed, not hard-coded): Status reads "In progress"; the Priority select's option
     texts are exactly Low, Medium, High and the selected option's value is the task's stored priority; the owner fact
     reads "Project" and "Client migration"; "Estimate (points)" names the field and its description includes
     "Progress by Estimate points adds these up". No text in the drawer matches `/project-|_|\btodo\b/`. The same at 375
     touch. `nested-projects` as Alex: a task in Alex private plan shows "Project", "Alex private plan" and "To do ·
     Overdue". On Kitchen, a task's drawer shows "Workstream" and "Kitchen".
   - **J2 (Timeline).** `busy-week`, Website launch: the Timeline row "Run launch QA" says "In progress", and no
     Timeline row's text contains `_`. `nested-projects`, Kitchen: the row titled Kitchen says "Workstream", Cabinets
     says "Workstream"; Home renovation's own row on its Timeline says "Project".
   - **J3 (dates).** `nested-projects`: the reflection "A clear decision" shows "24 Aug 2026, 17:00"; on Home
     renovation's canvas, Todos, Reflections and Archive pages, Kitchen's canvas and the dashboard, the text of `main`
     matches neither `/\d{4}-\d{2}-\d{2}/` nor `/T\d{2}:\d{2}/`, and every `time` element keeps an ISO `datetime`.
     `busy-week` and `overdue-chaos` dashboards and project pages: the same. A task row's due text reads "Due " and a
     date like "27 Aug 2026".
   - **J4 (workstream).** `busy-week` dashboard: the digest says "Launch communications workstream has the closest
     deadline"; Active Projects' Launch communications row's context says "Workstream in Website launch". Kitchen:
     the More button's name is "More workstream actions", Edit details opens "Workstream details", and clearing the
     name and saving says "A workstream name is required."; Home renovation's is "More project actions".
   - **J5 (activity).** `nested-projects`, Kitchen: add a Task List named "Lighting jobs"; Recent Activity's first
     line reads "Added the Lighting jobs section" and its project "Kitchen"; remove the Markdown section; the first line
     reads "Removed the Markdown section"; no activity line contains “Kitchen” in quotes.
   - **J6 (removal words).** `nested-projects`, Kitchen: a task row's action is named "Remove task &lt;title&gt;" (Open
     question 2 (b)); pressing it toasts "Removed “&lt;title&gt;”." and Recent Activity's first line says "Removed “&lt;title&gt;”";
     Todos' row is the same. Home renovation › Archive: the
     intro says "anything archived on its own stays here"; an item archived by itself says "Archived on its own"; no
     text says "Archived directly" or "independently".
   - **J7 (Progress).** Kitchen's Progress: buttons Tasks done and Estimate points, a field named Percentage with
     "%" beside it, and Use percentage; pressing Estimate points marks it pressed and the explanation ends "estimate
     points complete".
   - **J8 (revoked once).** `agent-heavy`, Settings › AI & Agents: revoke Cursor; its card contains exactly one
     sentence beginning "Revoked." until and after a reload.
5. `packages/domain` tests: R2.4's label, R4.1's kind, R4.2's sentence and R5.2's summary (Test plan).
6. `pnpm --filter @cwm/prototype-host test` and its acceptance scripts pass, with `page-history-acceptance.test.ts`
   and `routes.test.ts:1362` expecting "Enabled the Reflections page".
7. The sheet (profile `84`) has zero gate failures, and the user passes Gate 2.

## Capture scope

Rig: `apps/e2e/ux/slice84.config.ts` on ports 4260 and 4360 (free; never 4200 or 4310, and never beside another rig),
its own data file `.prototype/ux-slice84.json`, a baseline build at this plan's accepted commit (`950a67a` or later, so
PR #12's card removal is in the before) under `apps/e2e/ux-output/slice84-baseline-web/`,
`apps/e2e/ux/vocabulary-verification.ts` for the runtime contexts and core tasks, and `build-sheet.mjs --profile 84`,
modelled on profiles `83` and `82.3`. At most two browser jobs at once, and `route.fallback()` in routes.

**Must change (matrix cells), under Open question 1 (a):** every populated `*-dashboard` cell and `empty-dashboard`
(the date); every `*-project` cell (row dates, Timeline); `todos`, `reflections`, `archive`; `kitchen-task-drawer`,
`overdue-chaos-task-drawer` (R1); `kitchen-project-details` (R4.4); `prototype-design` (the live row, drawer and feed).
Under (c), only `reflections`, `kitchen-*` cells that show the header's Completed, and the feed's cells.

**May change:** the other `kitchen-*` cells and `dev-panel`, `new-project` and `phone-menu` (dates behind a lift).

**Must not change:** `calendar`, `search`, `settings`, `settings-agents`, `settings-archived-projects`,
`prototype-state`, `not-a-route`.

**Runtime contexts (light 1440, dark 375; before and after):** `vocab-timeline-kitchen` (J2), `vocab-activity-added`
(J5, after adding Lighting jobs), `vocab-progress` (J7), `vocab-drawer-alex` (J1), `vocab-task-archive-action` (J6, the
row's action focused with its name shown in the sheet's notes), `agent-revoked-once` (J8; before: the doubled sentence).

**Core tasks:** all twelve at their Step 0 counts; none uses a word this slice changes as a locator (`ux/tasks.ts`
names no "Delete task", "More project actions", "Project details" or formula button).

## Visual acceptance

| Pair | What it shows |
|---|---|
| `overdue-chaos-task-drawer` | `todo`, lowercase priorities, `project-client-migration`, "Estimate" → words, "Project · Client migration", "Estimate (points)" and its hint |
| `vocab-timeline-kitchen` | `in_progress`, Kitchen as "Project", ISO dates → "In progress", "Workstream", "1 Sep 2026" |
| `reflections` | `2026-08-24T17:00:00.000Z` → "24 Aug 2026, 17:00" |
| `busy-week-dashboard` | "The Launch communications project…", a bare path, ISO dates → "workstream", "Workstream in Website launch", date words |
| `vocab-activity-added` | "Section added “Kitchen” Kitchen" → "Added the Lighting jobs section · Kitchen" |
| `archive` | "independently archived work", "Archived directly" → the new intro and "Archived on its own" |
| `vocab-progress` | Count, Weighted, Manual, Use manual → Tasks done, Estimate points, Percentage %, Use percentage |
| `kitchen-project-details` | "Project details" → "Workstream details" |
| `agent-revoked-once` | Two "Revoked." sentences → one |

## Behaviour vs. appearance

**Mostly appearance; four behaviour changes**, each an intent change under §77 with tests, code and docs together:
the Timeline's own item kind for a workstream (R4.1), the digest sentence (R4.2), the retained removal's summary
(R5.2) and the page-toggle label (R2.4). These reach an agent through MCP as prose only.

**Tests that change with intent:**
- `task-detail-drawer.spec.ts` (status, priority texts, owner, estimate); `task-list-section.spec.ts` (the owner).
- `timeline-section.spec.ts`, `packages/domain/src/timeline-service.test.ts` (a workstream's own kind).
- `activity-feed.spec.ts` (section lines; instants with the year); `recent-activity-section.spec.ts:107` (the empty
  sentence).
- `packages/domain/src/section-service.test.ts:826`, `:841`, `:857` ("Archived the … section" → "Removed …").
- `packages/domain/src/prototype-ai-provider.test.ts`, `dashboard-service.test.ts` (noun, date).
- `project-page-service.test.ts`, `apps/prototype-host/api/routes.test.ts:1362`,
  `apps/prototype-host/page-history-acceptance.test.ts:149-150`, `apps/e2e/project-history.spec.ts:264`, `:267`,
  `core/gateway/testing/fake-gateway.ts:434` (R2.4).
- `task-meta.spec.ts`, `todos-page.spec.ts`, `reflections-page.spec.ts`, `reflections-section.spec.ts`,
  `project-header.spec.ts`, `active-projects-widget.spec.ts`, and any spec asserting a row's ISO "Due" text
  (`apps/e2e/date-entry.spec.ts`).
- Under Open question 2 (b): `task-row.spec.ts`, `todos-page.spec.ts`, `task-list-section.spec.ts`,
  `history-feedback.spec.ts`, `activity-feed.spec.ts`, `apps/e2e/canvas-editing.spec.ts`, `apps/e2e/todos.spec.ts`,
  `apps/e2e/row-history.spec.ts` and `apps/e2e/feedback.spec.ts` (the "Delete task" name and the "Archived “X”." toast;
  the data hooks are kept).
- `progress-section.spec.ts`, `project-canvas.spec.ts:1179`, `:1191`, `apps/e2e/canvas-editing.spec.ts:910-911`,
  `apps/e2e/comb-fixes-2.spec.ts:52-53`, `apps/e2e/project-history.spec.ts:609`,
  `apps/e2e/ux/comb-fixes-2-verification.ts:50` (R7's names).
- `archive-page.spec.ts:265`, `archived-region.spec.ts` (R6.2).
- R4.4: every e2e or verification locator that opens More on a workstream by "More project actions"
  (`cascading-archive.spec.ts`, `comb-fixes-3.spec.ts`, `date-entry.spec.ts`, `empty-archived-editing.spec.ts`,
  `ux/capture.ts` and the `ux/*-verification.ts` scripts that name it) or finds its dialog by "Project details"
  (`comb-fixes-2.spec.ts`, `date-entry.spec.ts`), found by grep in Step 2; locators on a root stay. The
  `ux/walk/repro/` scripts are frozen evidence and stay as they are.
- R8: `apps/e2e/agent-connections.spec.ts:202`, `agent-connections-page.spec.ts:139`,
  `agent-connections-store.spec.ts:55` (the revoke announcement's text).
- `apps/e2e/archive.spec.ts:227` names a fixture task "Archived on its own", which R6.2's cause label now also says;
  any `getByText` on that title in the spec is scoped to the row's title before Step 3 lands.

**Tests that must stay green untouched:** the MCP contract suite (`packages/mcp-tools/src/contract.test.ts`), the
contracts suite (its history labels are fixture strings), `mcp.spec.ts`, `placement.spec.ts`, the four acceptance
scripts' other steps, every core task.

## File-level change list

### R1, R2 — The drawer, statuses and the page label

| File | Change | Responsibility |
|---|---|---|
| `apps/web/src/app/features/tasks/task-meta.ts`, `.spec.ts` | modify | `taskPriorityLabel` beside `taskStatusLabel` |
| `apps/web/src/app/features/tasks/task-detail-drawer.ts`, `.html`, `.scss`, `.spec.ts` | modify | Status and priority words, the `owner` input and fact, the estimate label and hint |
| `apps/web/src/app/features/projects/sections/tasks/task-list-section.ts`, `.html`, `.spec.ts` | modify | Pass `owner` from the workspace store |
| `apps/web/src/app/features/projects/sections/timeline/timeline-section.ts`, `.html`, `.spec.ts` | modify | Statuses by kind |
| `apps/web/src/app/features/projects/pages/todos-page.ts`, `.spec.ts` | modify | `taskStatusLabel` in place of its own map |
| `apps/web/src/app/features/projects/pages/reflections-page.ts`, `.spec.ts` | modify | `taskStatusLabel` for a task subject |
| `packages/domain/src/project-page-service.ts`, `.test.ts`, `project-history.ts` | modify | The page-toggle label by `pageWord` (exported or moved) |
| `apps/web/src/app/core/gateway/testing/fake-gateway.ts` | modify | The fake's label follows |
| `apps/prototype-host/api/routes.test.ts`, `page-history-acceptance.test.ts`, `apps/e2e/project-history.spec.ts` | modify | The new label |

### R3 — Dates

| File | Change | Responsibility |
|---|---|---|
| `apps/web/src/app/shared/dates/date-words.ts`, `.spec.ts` | create | `calendarDate`, `instant`, `dateRange` |
| `apps/web/src/app/features/activity/activity-feed.ts`, `.spec.ts` | modify | Use `instant`; its `FORMAT` moves out |
| `apps/web/src/app/features/tasks/task-meta.ts`, `.spec.ts` | modify | Due and Completed by `calendarDate` |
| `apps/web/src/app/features/projects/pages/todos-page.ts` | modify | `dueOf` by `calendarDate` |
| `apps/web/src/app/features/projects/sections/timeline/timeline-section.*` | modify | `dateRange` |
| `apps/web/src/app/features/projects/project-header.ts`, `.html`, `.spec.ts` | modify | Target date and Completed |
| `apps/web/src/app/features/dashboard/dashboard-page.*`, `widgets/upcoming/*`, `widgets/recent-progress/*` | modify | The date, "through", "Since" |
| `apps/web/src/app/features/projects/sections/reflections/reflections-section.*`, `pages/reflections-page.*` | modify | Written and edited times |
| `packages/domain/src/prototype-ai-provider.ts`, `.test.ts` | modify | The digest's date in words (pure string helper) |
| `apps/web/src/app/prototype/design-lab/panels/primitive-panels.ts`, `features/tasks/object-row.stories.ts` | modify | Static sample strings say the new form |
| `apps/e2e/date-entry.spec.ts` | modify | Row due text |

### R4 — Workstream

| File | Change | Responsibility |
|---|---|---|
| `packages/domain/src/timeline-service.ts`, `.test.ts` | modify | A workstream's own item is `sub-project` |
| `packages/domain/src/ai-provider.ts`, `dashboard-service.ts`, `.test.ts`, `prototype-ai-provider.ts`, `.test.ts` | modify | `nearestDeadline.noun`; the two digest sentences |
| `apps/web/src/app/features/dashboard/widgets/active-projects/active-projects-widget.*` | modify | "Workstream in …" |
| `apps/web/src/app/features/projects/project-header.html`, `.spec.ts`, `project-details-dialog.html`, `.ts`, `.spec.ts` | modify | Workstream names |
| `apps/web/src/app/features/projects/sections/activity/recent-activity-section.html`, `.spec.ts` | modify | The feed's default empty sentence |
| The e2e and `ux/` locators listed under Behaviour vs. appearance | modify | "More workstream actions" on workstreams |

### R5–R8 — Activity, removal, Archive, Progress, the revoked card

| File | Change | Responsibility |
|---|---|---|
| `apps/web/src/app/features/activity/activity-feed.ts`, `.html`, `.spec.ts` | modify | Section events render their summary (Open question 3 (a)) |
| `packages/domain/src/section-service.ts`, `.test.ts` | modify | "Removed the … section" for a retained removal |
| `apps/web/src/app/features/tasks/task-row.html`, `.spec.ts`, `features/projects/pages/todos-page.html`, `.spec.ts`, `features/projects/history/history-feedback.ts`, `features/activity/activity-feed.ts` | modify | "Remove task", the "Removed “X”." toast and the Removed activity verb (Open question 2 (b); own commit) |
| `apps/e2e/canvas-editing.spec.ts`, `apps/e2e/todos.spec.ts` | modify | The row action's name |
| `apps/web/src/app/features/projects/pages/archive-page.html`, `.spec.ts`, `archived-region/archived-region.ts`, `.spec.ts` | modify | The intro and "Archived on its own" |
| `apps/web/src/app/features/projects/sections/progress/progress-section.html`, `.scss`, `.spec.ts`, `project-canvas.spec.ts` | modify | R7's names and the % suffix |
| `apps/e2e/canvas-editing.spec.ts`, `comb-fixes-2.spec.ts`, `project-history.spec.ts`, `ux/comb-fixes-2-verification.ts` | modify | R7's names |
| `apps/web/src/app/features/settings/agents/agent-connections-page.html`, `.spec.ts`, `agent-connections-store.ts`, `.spec.ts`, `apps/e2e/agent-connections.spec.ts` | modify | One revoked sentence (R8) |

### E2E and evidence

| File | Change | Responsibility |
|---|---|---|
| `apps/e2e/vocabulary.spec.ts` | create | J1–J8 |
| `apps/e2e/ux/slice84.config.ts`, `vocabulary-verification.ts` | create | The rig and the runtime contexts |
| `docs/roadmap/70-ui-ux/tooling/build-sheet.mjs` and its test | modify | Profile `84` |
| `apps/web/src/app/prototype/dev-panel/dev-panel-store.ts` | modify | `CURRENT_SLICE = 84` |
| `.prototype/notes.json` | modify | Real use (Step 7) |

### Documentation

| File | Change |
|---|---|
| `docs/decisions/2026-12-dates-read-one-way.md` | New: Open question 1's answer, the native-input exception, distances kept |
| `docs/decisions/2026-08-status-and-priority-value-sets.md` | Dated amendment: task status, priority and milestone words; one map per set |
| `docs/decisions/2026-09-workstream-user-terminology.md` | Dated amendment: the Timeline's own item, the digest, Active Projects, the header; the "Work" column heading is gone |
| `docs/decisions/2026-08-activity-feed-composes-from-parts.md`, `2026-08-section-activity-targets-the-project.md` | Dated amendments: Open question 3's answer; a removal's summary says Removed |
| `docs/decisions/2026-09-one-step-section-removal-and-task-delete.md` | Dated amendment: Open question 2's answer (its revisit condition) |
| `docs/decisions/README.md` | Index the new entry |
| Spec §34 (and §26's toast note at its "committed task Delete" line), §38, §39, §57 | Dated notes: the row action's word (Open question 2), Timeline words, formula names, the card's line for a section and its date |
| `docs/architecture/web/tasks/what.md`, `how.md` | The drawer's facts, `taskPriorityLabel`, the row action |
| `docs/architecture/web/projects/what.md`, `how.md` | Timeline, Archive words, Progress, header names, activity section |
| `docs/architecture/web/dashboard/what.md`, `how.md` | Active Projects' context line |
| `docs/architecture/web/what.md`, `how.md` | `shared/dates/` |
| `docs/architecture/domain/what.md`, `how.md` | The four domain word changes |
| `docs/roadmap/completed/70-ui-ux-overhaul.md`, `docs/roadmap/goals.md` | Hand-off at close (Slice 81.1 next) |

## Implementation sequence

Each step fits one fresh session, ends green, and updates the State header.

- **Step 0 — Rig and before.** `CURRENT_SLICE = 84`; the rig; the baseline build at the accepted plan's commit; the
  before matrix and runtime contexts; all twelve core tasks recorded. Re-confirm each Findings closed verdict in the
  captures, including the three partly stale halves.
- **Step 1 — Statuses, priorities and the drawer (R1, R2).** Label maps, the drawer, the owner, Timeline statuses,
  Todos and Reflections' maps, the page-toggle label; J1, J2's status half.
- **Step 2 — Workstream and Progress (R4, R7).** The Timeline kind, the digest, Active Projects, the header names
  (with the locator sweep), the empty sentence, the Progress names; J2's kind half, J4, J7.
- **Step 3 — Activity, Archive and the revoked card (R5, R6.2, R8), then R6.1.** The feed's section lines and the
  summary verb, Archive's words, the revoked card; J5, J6's Archive half, J8. R6.1 lands last, in its own commit, on
  Open question 2's answer (or its recommendation, revertible alone, if unanswered), with J6's row half.
- **Step 4 — Dates (R3).** The helper, every surface in R3.2, the digest's date; J3. Lands in its own commits on Open
  question 1's answer (or its recommendation, revertible alone, if unanswered).
- **Step 5 — Sheet.** Profile `84`, the after matrix and contexts, the sheet and triage.
- **Step 6 — Review.** AGENTS.md step 4's five passes on the diff; fixes; re-capture. **Stops for Gate 2.**
- **Step 7 — After Gate 2.** Real use at 1440 mouse, 1440 keyboard and 375 touch on `nested-projects`, `busy-week` and
  `overdue-chaos`, and an MCP client reading the digest and activity; Outcome; `roadmap.mjs complete`; the umbrella
  and goals hand off to Slice 81.1 (queued) and the fresh comb the stop rule needs.

**Before any answer:** Steps 0–2 proceed. Open questions 3 and 4 are answered by this plan unless the user overrides
them before Steps 3 and 1. Open questions 1 and 2 are the user's; their steps land on the recommendation in commits
that revert alone if the user has not answered by then, and Gate 2 confirms them.

## Test plan — tests first

| Test | Proves |
|---|---|
| `task-meta.spec.ts: taskPriorityLabel says Low, Medium, High; taskStatusLabel unchanged` | R1.2, R2.1 |
| `task-detail-drawer.spec.ts: Status says To do · Overdue; option texts are Low, Medium, High with stored values; owner draws "Project"/"Workstream" and the name, and no fact when null; never the id; "Estimate (points)" with its hint in aria-describedby beside a failure id` | R1 |
| `task-list-section.spec.ts: the drawer's owner is the workspace project's name and kind; null without a workspace` | R1.3 |
| `timeline-section.spec.ts: a task, a workstream, a project and a milestone each show their status words; an unknown status shows nothing; no underscore in any row` | R2.2 |
| `todos-page.spec.ts`, `reflections-page.spec.ts: a task status says In progress (not In Progress)` | R2.1 |
| `project-page-service.test.ts: enabling Reflections records "Enabled the Reflections page"; disabling Archive "Disabled the Archive page"` | R2.4 |
| `date-words.spec.ts: calendarDate, instant and dateRange in one year and across two; a 23:30Z instant stays on its UTC day; an unparseable value prints as given` | R3.1 |
| `task-meta.spec.ts`, `project-header.spec.ts`, `reflections-section.spec.ts`, `activity-feed.spec.ts: each prints date words, keeps the ISO datetime, and no ISO text` | R3.2 |
| `prototype-ai-provider.test.ts: the digest's deadline date in words; the workstream noun; the no-target sentence` | R3.2, R4.2 |
| `timeline-service.test.ts: a workstream's own item is sub-project with no link; a root's is project` | R4.1 |
| `dashboard-service.test.ts: nearestDeadline.noun is workstream for a nested project, project for a root` | R4.2 |
| `active-projects-widget.spec.ts: a workstream row's context says Workstream in <path>; a root has none` | R4.3 |
| `project-header.spec.ts`, `project-details-dialog.spec.ts: a workstream's More, menu, dialog title and refusal; a root's unchanged` | R4.4 |
| `recent-activity-section.spec.ts: the empty sentence is "Nothing has happened here yet."` | R4.5 |
| `activity-feed.spec.ts: a project.section_added event's line is its summary with no quoted target and its project after; a task event keeps verb and title` | R5.1 |
| `section-service.test.ts: a retained removal's summary is "Removed the … section"; a disposable one's too` | R5.2 |
| `task-row.spec.ts`, `todos-page.spec.ts: the action is named Remove task <title>`; `history-feedback.spec.ts`: the toast says Removed; `activity-feed.spec.ts`: `task.archived` says Removed | R6.1 |
| `archive-page.spec.ts`, `archived-region.spec.ts: the intro's words; an own cause says Archived on its own` | R6.2 |
| `progress-section.spec.ts: Tasks done, Estimate points, Percentage with %, Use percentage; pressed states follow the formula` | R7 |
| `agent-connections-store.spec.ts: the revoke announcement is R4's sentence`; `agent-connections-page.spec.ts: after Revoke the card holds that sentence once, in its status line; on load, once, as the static sentence` | R8 |
| `vocabulary.spec.ts: J1–J8` | Acceptance item 4 |

## Boundaries touched

- **Gateway boundary (§8).** The drawer's owner comes from `ProjectWorkspaceStore`, already in the section's injector
  tree, never a gateway call of its own; no component gains a transport.
- **Domain depends on abstractions only; no `new Date()`.** The digest's date is a string transformation of a
  `YYYY-MM-DD`; nothing in the domain gains a clock or a formatter.
- **Contracts once.** No schema changes; `nearestDeadline` is a domain type (`ai-provider.ts`), and the web maps over
  the contracts' enums (`TaskPrioritySchema`, `MilestoneStatusSchema`) rather than redeclaring them.
- **MCP tools call domain services.** No tool changes; the digest, summaries and labels an agent reads change as prose.
- **Tokens only (§21).** The estimate hint and the "%" suffix use existing type and spacing tokens.
- **`core/` never depends on `prototype/`.** `shared/dates/` sits in `shared/`; the dev panel is untouched.

## Explicit non-goals

- Renaming a stored value, an id, a route, a page kind or a tool, or a contract or seed change.
- The development panel's roster, hint and date control, and other TH12 scaffolding.
- The TH14 S3 records, including default section names.
- A custom date picker, relative dates ("yesterday"), locale or time-zone settings.
- The MCP-only project summary's wording; history labels other than the page toggle.
- Slice 81.1's dashboard and Archive layouts.

## Open questions

Open questions 1 and 2 are **the user's alone**: 1 sets how every date in the product reads, and 2 changes the word on
every task row and reverses §34's named action. 3 and 4 proceed on their recommendation unless the user answers
otherwise before the step that builds each.

**1. How does a date read? (Step 4; the user's alone)**
- *Context.* L2-003 counts five forms: ISO dates on rows, the header, the Timeline and the dashboard; ISO instants on
  reflections and the header's Completed; "24 Aug, 15:32" in the feed; distances ("in 4 days", "4 minutes ago");
  and the native date inputs in the browser's locale. Every timestamp is UTC (§45). The seeds all sit in 2026.
- *Options.* (a) **Day, short month and year everywhere:** "4 Sep 2026"; an instant "24 Aug 2026, 15:32"; distances
  stay distances; native inputs are the named exception. (b) **As (a), with the year only when it is not the current
  year:** "4 Sep", but a "current year" needs the page's clock, which differs between the host's simulated date and
  the browser (Slice 83's J1 trap), so two surfaces could disagree on the same day. (c) **Instants only:** reflections
  and the header's Completed take the feed's form; ISO calendar dates stay; L2-003 stays open.
- *Recommendation.* (a). One rule with no clock, readable in rows, and the same length as an ISO date.
- **Answer (the user, 2026-12-04): (a)**, "4 Sep 2026", always with the year. R3 is built as written.
- *Impact.* (a): R3 as written; most populated cells change text. (b): one more input to the helper and its
  clock source. (c): three surfaces change, and one S2 record stays open.

**2. What is removing a task called? (Step 3; the user's alone)**
- *Context.* L6-011: the same reversible archive is "Delete" for a task, "Remove" for a section and "Archive" for a
  project, and the task's toast, activity line and Archive page all say "archived". §34 names the action Delete, and
  [its decision](../../decisions/2026-09-one-step-section-removal-and-task-delete.md) says to revisit "if people
  mistake reversible Delete for a permanent purge", which is this record. A section's Remove is not always an
  archive: a view section (Progress, Timeline, Recent Activity) is deleted.
- *Options.* (a) **Archive task**, with the archive icon; the toast, activity and Archive already agree; sections keep
  Remove, projects keep Archive. (b) **Remove task**, as sections; the toast becomes "Removed “X”." and the task's
  activity line says Removed; projects keep Archive. (c) **Keep Delete**; L6-011 stays open by decision.
- *Recommendation.* (a). It is the smallest change that makes the button agree with everything that follows it, and
  "Archive" is what the person finds afterwards.
- **Answer (the user, 2026-12-04): (b)**, "Remove task", as for sections. The toast says "Removed “X”." and the
  task's activity line says Removed; R6.1 is built on (b) in its own commit.
- *Impact.* (a): R6.1, a §34 note and an amendment. (b): R6.1 plus the toast, the history feedback and an activity
  verb. (c): no change; one more S2 open by decision.

**3. How does an activity line name a section? (Step 3)**
- *Context.* Section events record against their project ([decision](../../decisions/2026-08-section-activity-targets-the-project.md)),
  so the event holds no section id; its `summary` names the section at write time ("Added the Lighting jobs section",
  `section-service.ts:925`). The feed composes lines from parts and reads no `summary`
  ([decision](../../decisions/2026-08-activity-feed-composes-from-parts.md)), so it quotes the project.
- *Options.* (a) **The feed renders `summary` for `project.section_*` events.** Web only; the name is the one at write
  time, which is honest history for a section that may since be removed. (b) **The event gains an optional section
  subject** (id and label) in contracts, resolved live by `ActivityService.list`; a contract, domain and docs change,
  and agents see it too.
- *Recommendation.* (a). It closes all four records with one branch and no contract change; a renamed section's
  older lines keep the old name, as history labels already do.
- *Impact.* (a): R5.1 and two decision amendments. (b): a schema field, a domain resolution and tests.

**4. What does the drawer say about the task's project? (Step 1)**
- *Context.* The drawer opens only from a Task List on its own canvas, whose header and breadcrumb already name the
  place; the records ask for the name in place of the id.
- *Options.* (a) **Name it** with its kind (R1.3). (b) **Drop the fact.**
- *Recommendation.* (a). At 375 the drawer is a sheet over the header, so the fact is the only place the owner shows.
- *Impact.* (a): one input and a lookup. (b): one deleted row.

## Revisions

Step 2's rounds below were run in a session with no subagent tool, so each "cold" round was a fresh full re-read by
the planning session of this plan against the code at `950a67a`, with the brief's checklist: wrong code claims,
unverified records, missing requirements, untestable acceptance, sequencing, and conflicts with Slices 82.4 and 83 and
with PR #12's layout-card removal. They are not independent reviews, and Step 6's diff review should weigh that.

- **Review round 3 (2026-12-04):** nothing material. A full re-read after round 2, re-checking every line citation
  against `950a67a` and the matrix and context names against `apps/e2e/ux/matrix.ts`. Minor fixes: C82-L6-012's pair
  named a context that Capture scope calls `vocab-progress`; the core-task line now says why no core task's locator
  changes (`ux/tasks.ts` names none of the changed words); Build and Do not say a contract changes only under Open
  question 3 (b). Also checked: no other template or TypeScript string prints a date (Archive, Settings › Archived
  projects and the shortcut frame print none), and no domain history label carries one. Step 2 stops here.
- **Review round 2 (2026-12-04):**
  - *Untestable acceptance (material).* Done when said removing a task, a section and a project "each have one word",
    which Open question 2 (c) cannot meet; it now follows that answer and says L6-011 stays open by decision under (c).
  - *Verified:* the Timeline has no MCP tool (`packages/mcp-tools/src/tools/` names none; the web reads
    `GET /api/projects/:id/timeline`), so R4.1 changes no agent read; the seeds give J2 what it needs (Home renovation
    has a target date and a Timeline, Kitchen a target date, a Timeline, a Progress, a Markdown brief and Recent
    Activity, `seeds.ts:439-445`, `:519-524`).
  - *Smaller.* Step 7's hand-off names Slice 81.1 and the fresh comb the stop rule needs; R4.5's test is cited at
    `recent-activity-section.spec.ts:107`.
- **Review round 1 (2026-12-04):**
  - *Conflict with Slice 83 (material).* The first R8 hid R4's static sentence while the status line held "Revoked.
    Cursor can’t make calls any more.", which would break Slice 83's J4 (`agent-connections.spec.ts:201` asserts the
    static sentence right after Revoke) and leave two wordings across a reload. R8 now makes the announcement R4's
    sentence itself, in the status line, and lists the three assertions of the old text that change with intent.
  - *Missing tests (material).* R4.4's locator sweep named only "More project actions"; "Project details" is also a
    locator (`comb-fixes-2.spec.ts`, `date-entry.spec.ts`). Both are now in the sweep. `archive.spec.ts:227` names a
    fixture task "Archived on its own", R6.2's new cause label, so its text locators are scoped first.
  - *Wrong citations.* `progress-section.html` controls are `:18-21` in a group at `:17-22`; `dashboard.ts:72`;
    `prototype-ai-provider.ts:33-34`; Archive's intro `:7-10`; `progress-service.ts:47-53`.
  - *Scope.* Done when now sets TH12 scaffolding aside, as Do not does.
  - *Slices 82.4 and PR #12:* no conflict; no step writes archived project state, and the before build is `950a67a` or
    later so the layout card's removal is never a pair.
- **First draft (2026-12-04):** written from the code at `950a67a`, the umbrella's brief (item 9) and handoff, the
  Gate 3 answers and tally, the C82 and Gate 1 records (`comb-82/findings/*.json`, `findings/*.json`), the decisions
  each record reopens, the earlier slices' hand-offs to slice 9 (72, 74, 76, 78, 79, 81, 82.3, 83), and §24, §26, §33,
  §34, §36, §38, §39, §43, §45, §53 and §57. The slice number follows the umbrella's: redesign slices 1–7 are 71–81,
  the comb 82–82.4, slice 8 is 83, so slice 9 is 84.

<!-- ───────────── Written before roadmap.mjs complete ───────────── -->

## Outcome

**Deliverables.** Every word the product shows for a stored value is a word a person uses. The task drawer says the
status and priority as words, names its owner by kind and name ("Workstream · Kitchen", never `project-kitchen`) and
labels "Estimate (points)" with the hint "Progress by Estimate points adds these up. A task without one counts as 1."
([`task-detail-drawer.ts`](../../../apps/web/src/app/features/tasks/task-detail-drawer.ts),
[`task-meta.ts`](../../../apps/web/src/app/features/tasks/task-meta.ts)'s `taskPriorityLabel` beside
`taskStatusLabel`, the owner from
[`task-list-section.ts`](../../../apps/web/src/app/features/projects/sections/tasks/task-list-section.ts)). The
Timeline says each row's status by its kind and calls a workstream's own row Workstream
([`timeline-section.ts`](../../../apps/web/src/app/features/projects/sections/timeline/timeline-section.ts),
[`timeline-service.ts`](../../../packages/domain/src/timeline-service.ts)); Todos and the Reflections page use the
one status map. Dates read one way, "4 Sep 2026" and "24 Aug 2026, 15:32", in UTC, from one helper and its pipes
([`date-words.ts`](../../../apps/web/src/app/shared/dates/date-words.ts)) on task meta, Todos, the Timeline, the header,
the dashboard, Upcoming, Recent Progress, reflections and the activity feed, and in the Daily Digest's "on 27 Aug 2026"
([`prototype-ai-provider.ts`](../../../packages/domain/src/prototype-ai-provider.ts)); every `<time>` keeps its ISO
`datetime`. A workstream is a workstream in the digest, Active Projects ("Workstream in Website launch"), the header's
More and its menu, the details dialog and its refusal. An activity line about a section, a page toggle or a shortcut is
its write-time summary ([`activity-feed.ts`](../../../apps/web/src/app/features/activity/activity-feed.ts)); a retained
section removal's summary says Removed ([`section-service.ts`](../../../packages/domain/src/section-service.ts)); a
page toggle records "Enabled the Reflections page" ([`page-history.ts`](../../../packages/domain/src/page-history.ts)).
Removing a task is **Remove task** on Task List and Todos rows; its toast, its feed line, a failed removal, the
header's Undo and Redo and their toasts say Removed (`spokenLabel` in
[`history-feedback.ts`](../../../apps/web/src/app/features/projects/history/history-feedback.ts)), while the stored
action and the history label an agent reads stay `task.archived` and `Archived "X"`. Archive's intro says what
restoring brings back and an item's own cause reads "Archived on its own"
([`archive-page.html`](../../../apps/web/src/app/features/projects/pages/archive-page.html),
[`archived-region.ts`](../../../apps/web/src/app/features/projects/archived-region/archived-region.ts)). Progress's
controls are Tasks done, Estimate points, Percentage % and Use percentage
([`progress-section.html`](../../../apps/web/src/app/features/projects/sections/progress/progress-section.html)). A
revoked agent card says "Revoked. It can’t make calls, and none of its permissions apply." once, before and after a
reload ([`agent-connections-store.ts`](../../../apps/web/src/app/features/settings/agents/agent-connections-store.ts)).
No stored value, enum, id, route, page kind, tool, MCP description, seed or contract changed. Browser proof:
[`vocabulary.spec.ts`](../../../apps/e2e/vocabulary.spec.ts) (J1–J8). Gate 2 sheet (profile `84`, `417912b` against
`48fc14f`): 194 matrix pairs (166 Must or May change, 140 of them moved or reworded; 28 held and unchanged), 12
context checks passing, every core task at its step 0 count (T10 at 3 clicks and 3 typed characters), 0 gate
failures. At Step 6: web 1876/1876, `build-sheet` 127/127. Bundle 962.45 kB initial at close (957.89 kB at the
baseline; over the 850 kB budget as before, under the unchanged 1,150 kB ceiling; `angular.json` unchanged).

**Deliberate choices.** Open question 1 (a), the user's: always the year, "4 Sep 2026", with no clock in the rule;
distances ("in 4 days", "Last used: 4 minutes ago") and the native date inputs are the named exceptions
([decision](../../decisions/2026-12-dates-read-one-way.md)). The words are composed from UTC parts with a fixed month
list, not `Intl` (en-GB says "Sept"). Open question 2 (b), the user's: **Remove task**, as a section's Remove, with
the toast and feed saying Removed; projects keep Archive
([amendment](../../decisions/2026-09-one-step-section-removal-and-task-delete.md)). The domain's history label stays
`Archived "X"`, so an agent reads what it always did; the web says that one label as Removed (`spokenLabel`, Step 6),
so a person never sees Archived right after Removed. Gate 2 confirmed that pairing. Open question 3 (a), on its
recommendation: the feed renders a section event's stored summary rather than a new contract field, widened at Step 6
to page-toggle and shortcut events, which record against their project for the same reason
([feed amendment](../../decisions/2026-08-activity-feed-composes-from-parts.md),
[section activity](../../decisions/2026-08-section-activity-targets-the-project.md)). Open question 4 (a), on its
recommendation: the drawer names its owner by kind and name, and draws no fact when there is no workspace (the
Design Lab). One display map per value set ([amendment](../../decisions/2026-08-status-and-priority-value-sets.md));
a workstream is named a workstream wherever it is named, identifiers kept
([amendment](../../decisions/2026-09-workstream-user-terminology.md)). The date refusal's example reads "such as 4 Sep
2026" ([amendment](../../decisions/2026-11-a-typed-date-saves-once.md)). Gate 2 passed all five items put to the user.

**Deviations from the plan.** The MCP contract suite asserts the page-toggle label
(`packages/mcp-tools/src/contract.test.ts:133`), so it changed with intent, though the plan listed it as untouched.
Two e2e assertions (an ISO due date and "Todo" in `reflections.spec.ts` and `web.spec.ts`) went stale in Steps 1–3,
missed by Step 1's sweep, and stayed broken until Step 4's `d37762a`. The Timeline's dates had no `datetime`, so each
end became its own `<time>`. Step 6's review widened three rules beyond the plan's text (State header): the history
label of a `task.archive` entry is said as Removed in the web's Undo, Redo and failure sentences, where the plan
expected "Undone: Archived “X”."; the feed's summary branch covers `project.page_` and `project.shortcut_`; the
estimate hint and the date refusal were reworded. The rig's activity context takes the first of two matching frames
once the feed named the section. Step 2's plan reviews and Step 6's passes ran without a subagent tool, so each was
a fresh full read by the slice's own session, not an independent review. Real use found one defect: after a Removed
task's Undo and Redo, Recent Activity said "Task archive undone “X”" and "Task archive redone “X”"; it now says "Task
removal undone" and "Task removal redone" (`a8253dc`, test first in `activity-feed.spec.ts`; stored actions
unchanged). No Gate 2 cell shows that line, so the sheet is unaffected.

**Real use** (2026-12-04, the host on 4310 with a scratch data file and the web build on 4200, driven by Playwright;
`note-2026-12-04-003`, `-004`, `-005`). **`nested-projects`, 1440 mouse:** Kitchen's drawer said "To do · Overdue",
Low/Medium/High (choosing High read High), "Workstream · Kitchen" and "Estimate (points)" with its hint; the Timeline
said "Kitchen Workstream Active 4 Sep 2026", "Task To do 8 Sep → 18 Sep 2026", "Milestone Upcoming 2 Oct 2026";
Progress's Tasks done, Estimate points and Use percentage each explained in their unit. Adding Lighting jobs, a shortcut
to Markdown (Garden) and removing Markdown read "Added the Lighting jobs section", "Added a shortcut to Markdown
(Garden)", "Removed the Markdown section", each with Kitchen after it; disabling Home renovation's Reflections page
read "Disabled the Reflections page" in its feed and header. Remove task: name and title "Remove task Choose appliance
finishes", toast "Removed “…”.", feed "Removed “…”", header "Undo: Removed "…"", "Undone: Removed “…”." and "Redone:
Removed “…”." (and the feed's "Task archive undone", the defect above). Workstream details refused a blank name with
"A workstream name is required."; the date refusal said "Enter a full date, such as 4 Sep 2026."; Home renovation's
canvas, Todos, Reflections ("24 Aug 2026, 17:00"), Archive (the new intro, "Archived on its own") and the dashboard
("24 Aug 2026") printed no ISO text. **1440 keyboard:** Enter on Remove task, then Enter on the toast's Undo, brought
the row back with "Undone: Removed “…”."; Space pressed Estimate points. **`busy-week`:** "The Launch communications
workstream has the closest deadline — due in 3 days, on 27 Aug 2026.", "Workstream in Website launch", Today's "Due 23
Aug 2026" and "Due 22:00", Website launch's Timeline and "Target date 28 Aug 2026". **`overdue-chaos`, 375 touch:** "In
progress · Overdue", "Project · Client migration", the estimate field in view, no horizontal overflow; Remove task
toasted Removed. **`agent-heavy`:** revoking Cursor left one "Revoked." sentence before and after a reload. **MCP**
(Claude's fixture token on `nested-projects`): `archive_task`'s receipt, `get_operation_history`'s undo and
`undo_operation`'s redo all read `Archived "Choose appliance finishes"` (`task.archive`), so an agent still reads
Archived; `get_dashboard_context`'s digest said "The Kitchen workstream has the closest deadline — due in 11 days, on 4
Sep 2026."; the person's feed showed the agent's removal as Removed. No console error.
**Full e2e (cloud; the Mac mini did not connect):** at `df220ab` on 2026-12-04, 422 passed and 3 failed in 12.4 min. `task-interaction.spec.ts:89` (dark and light) still asserted "About A · Todo", a Step 1 rename it missed; it now asserts "To do" and passes. `comb-fixes-2.spec.ts:576` (J12, partial list) timed out clicking Try again on a detaching banner; it is pre-existing, failing 3 of 8 at the base `950a67a` and passing 8 of 8 here, so it is left for a later comb.

**Open S2 after this slice.** `tally.json` (unchanged; it changes only when a comb re-captures the records) still
counts 117 open S2 records. This slice closes the 24 routed TH14 S2 records (21 as they stood, 3 that stood in part;
Findings closed) and the two carried items (the page-toggle label, the revoked card's doubled sentence). What stays
open is Slice 81.1's 25 routed records and the 12 open by decision; once 81.1 closes, the 12 meet the stop rule (fewer
than 15), which is judged at the next comb.

**Deferred.** The user's Gate 2 note, outside this slice: at 1024 px the Home dashboard's Today rows squeeze the task
title beside the meta line, so titles wrap inside words ("Export legacy record s"; `note-2026-12-04-005`). It is
backlogged as its own follow-up, **next after this slice and before Slice 81.1**: a clean fix, probably the title
above the meta line. Its plan should say which of 81.1's dashboard task layout records it touches. Default section
names (S3, L6-010, W1-028) go to the next comb. "Work canvas" and "Home" as page names in Archive's origin and the
shortcut source line, the raw permission keys in the development panel's roster (TH12), the MCP-only project
summary's "The project is on hold…" for a workstream, and history labels other than the page toggle stay as they
are (Scope check). A custom date picker, relative dates and a locale setting stay out. Slice 81.1's dashboard and
Archive layouts stay queued.

**Open questions.** None for this slice. The Today-title follow-up takes a slice number when it starts.

**Documentation updated.** Decisions: the new [dates](../../decisions/2026-12-dates-read-one-way.md) entry;
amendments to status-and-priority-value-sets, workstream-user-terminology, activity-feed-composes-from-parts,
section-activity-targets-the-project, one-step-section-removal-and-task-delete and a-typed-date-saves-once, with Gate 2
amendments at close; the index. Spec notes for §26 and §34 (Remove task), §38, §39, §57 and the date refusal.
`domain/what.md`, `testing/how.md`, `web/{how,what}.md`, `web/dashboard/how.md`, `web/projects/{how,overview,what}.md`,
`web/tasks/{how,overview,what}.md` and the first-milestone walkthrough. Gate 3's dated note. Tooling: profile `84` in
`build-sheet.mjs` with tests; the rig `apps/e2e/ux/slice84.config.ts` and `ux/vocabulary-verification.ts`.
