# Goals

What the prototype is for, which milestones it has reached, and what is being pursued now.
This is the living, high-level plan; slices are its units of work and live in the folders
beside this file. When the direction changes, this file changes — nothing else records
direction.

## Purpose

The prototype exists to answer one question (spec §1):

> What should this application actually feel like, and how should its concepts behave?

It optimises for **time to change an idea**, never time to production (§3, §84): real
product behaviour over fake infrastructure. Its output is not the code but the answers —
the [decision log](../decisions/README.md) is the raw material for the MVP specification
(§78), and §2 and §83 list the questions it must answer before that specification is
written.

## Milestones

### Done — First Prototype Milestone (§81)

Closed 2026-08-31 by [Slice 17](completed/17-design-lab-storybook-and-e2e.md). Every §81
bullet is demonstrable by a numbered step in the
[milestone walkthrough](../guides/first-milestone-walkthrough.md); both §69 end-to-end
tests pass from a clean checkout. Slices 1–17 are the build.

### Done — Friction-chosen phases

Three phases chosen the way §82 asks — by what using the prototype exposed, not by slice
order — closed between 2026-09-01 and 2026-09-04: container sections own their rows, a
section has a name, and archive keeps its promise. Records `U1`–`U3` on the
[board](progress.md).

### Done — Multi-page projects (Slices 25.0–25.8)

A **user-requested direction**, not a finding from use (§82 says so, deliberately): a root
project is a workspace with Home, Todos, Archive and Reflections pages; a subproject is a
single-canvas unit of work; Home can hold read-only shortcuts to sections elsewhere in its
tree. Closed 2026-09-08 by
[Slice 25.8](completed/25.8-integrated-acceptance-and-documentation-closure.md), whose
integrated browser and MCP journeys are the evidence that the model is *evaluable* and the
ownership seams hold. It is **not yet evidence from sustained use** that the full set
belongs in the MVP. Decision:
[project workspaces and subproject work units](../decisions/2026-09-project-workspaces-and-subproject-work-units.md).

### Done — Markdown and work navigation (Slices 59–67)

A **user-requested direction** (2026-09-30), planned in the
[Slice 59 umbrella](completed/59-markdown-and-work-navigation.md): Markdown source and safe
rendering in place of Rich Text, task checkbox reopening and click selection, the page-settings
gear beside the root name, the Work creation plus, **workstream** as the user-facing noun, and
section shortcuts on Work canvases in place of the Sub-Projects section view. Closed 2026-10-09 by
[Slice 67](completed/67-markdown-and-work-navigation-closure.md), whose evidence ledger names a
passing unit, browser and SDK/real-HTTP assertion for every acceptance row, with all 109 browser
journeys green. The umbrella's same-file conversion evidence was superseded by the
[disposable-data decision](../decisions/2026-10-prototype-data-is-disposable.md), not proven.
Like the multi-page direction, this is evidence the model is evaluable, **not yet evidence from
sustained use**. The child records:

[Slice 60](completed/60-workstream-navigation-controls.md) completed Stage A: the
**workstream** vocabulary, the page-settings gear beside the root name and the Work plus with an
explicit parent. Three independent reviewers' diff findings are resolved, all 95 integrated
browser tests passed, and the final 40 targeted checks passed after review repairs.
[Slice 61](completed/61-task-reopen-and-selection.md) completed Stage B: reversible task
checkboxes in Task Lists and Todos, title or row click selection, and title editing in the
task drawer. Independent correctness/spec and boundaries/documentation review findings are
resolved; 2,870 offline tests and all 102 browser tests passed, with real browser and MCP use
recorded. Stage C (Markdown) is split in two:
[Slice 62](completed/62-markdown-section.md) completed C1: Markdown source authoring and safe lazy
rendering beside Rich Text. Independent review findings are resolved; 2,913 offline tests, all
104 browser tests and actual browser/HTTP MCP use passed. The approved panel-control deferral
keeps the initial bundle at 1,032,388 bytes under the unchanged ceiling.
[Slice 63](completed/63-rich-text-to-markdown-conversion.md) completed C2: every Rich Text section and
history copy converted to Markdown at schema v6 by an exactly reversible escape-everything rule,
with Undo/Redo, labels and Archive recovery intact, and Rich Text refused on create and load.
Independent review findings are resolved; 3,056 offline tests, all 104 browser tests and the four
host acceptance scripts passed, the developer's data file was converted in real use, and the
initial bundle is about 1,028 kB under the unchanged ceiling. Stage C is complete.
[Slice 64](completed/64-section-config-validation.md) validated every section config exactly
on write, refusing malformed Markdown and other configs before anything is stored.
[Slice 65](completed/65-work-canvas-shortcuts.md) completed Stage D: a workstream's Work canvas takes
same-root shortcuts recorded in its own history, and a cross-root move refuses any placement with
exactly one end in the moving subtree. Independent review findings are resolved; 3,111 offline
tests, the targeted browser journey and both acceptance scripts passed, with real browser and HTTP
MCP use recorded. [Slice 66](completed/66-retire-sub-projects-section.md) completed Stage E on
2026-10-09: the Sub-Projects type is refused on create and load and
removed from the seeds. Because [local prototype data is now disposable](../decisions/2026-10-prototype-data-is-disposable.md),
there is no converter: old files are reset, and the v2→v6 upgrade pipeline is removed. The rewritten
plan and independent diff reviews are closed. All 2,957 offline tests, all 106 browser journeys,
the four host acceptance scripts and the required build/documentation gates passed. All six seeds
were served by the host, and real browser/MCP use recorded the accepted loss of Work-row details.
[Slice 67](completed/67-markdown-and-work-navigation-closure.md) completed Stage F: four missing
proofs (reopen over both MCP transports, MCP Markdown read-back, themed phone and narrow-Grid
Markdown, the browser picker) each seen to fail under a reverted fault, real touch and SDK use,
all nine child friction notes triaged and the documentation audited for drift.

### Done — UI/UX overhaul (Slices 70–85.5)

**User-requested — UI/UX overhaul (2026-10-12).** [Slice 70](completed/70-ui-ux-overhaul.md) starts the [overhaul protocol](../guides/ui-ux-overhaul-protocol.md): a real redesign toward a coherent frosted-glass system, calm layering, purposeful motion and clear action hierarchy. This session covers baseline, independent audits and alternatives through Gate 1 only. AA contrast in both themes over busy backing content, reduced motion/transparency, solid fallback, restrained blur on long canvases and touch, and token-based live tuning are constraints. The user chooses direction and alternatives before any redesign slices are planned. **Gate 1 answered (2026-10-14):** the user chose Depth, held to the eight principles and AA. They also decided that connecting an agent becomes a product surface, that the theme follows the device and persists, that navigation becomes one tree, and that the two creation defaults change. Split accents and the prototype scaffolding stay ([decisions](../decisions/README.md)). Next: plan redesign slices in layer order. **Slice 71 completed (2026-10-14):** [Depth tokens and theme](completed/71-depth-tokens-and-theme.md) put Depth's V2 planes (blurred panes, unblurred sheets), one focus ring and the device-following theme in place; the user accepted it at Gate 2. **Slice 72 completed (2026-10-15):** [Primitives](completed/72-primitives.md) gave every product control one token-built primitive and app-owned marks one SVG set; the user accepted it at Gate 2. **Slice 73 completed (2026-10-17):** [Lifts and focus](completed/73-lifts-and-focus.md) made the task drawer, More and page settings native top-layer lifts that take and return focus, and landed lost focus on the page heading after navigation; the user accepted it at Gate 2. Quick-add no longer opens details; scroll-into-view and feedback remain with redesign slice 4. It closed 57 bytes under the 1050 kB bundle ceiling; the user then raised the ceiling to 1100 kB ([decision](../decisions/2026-08-initial-bundle-budget.md)).


**Slice 74 completed — Gate 2 accepted (2026-10-18).** [Feedback toast and Undo](completed/74-feedback-toast-and-undo.md)
delivers the confirmation half of TH07: one toast in the content track, Undo of the write's
own receipt, and Archive visits that record no change. The accepted revision keeps the short
Archive label. Its record contains final review and evidence. [Slice 75](completed/75-feedback-pending-and-placement.md) keeps pending/saved cues
and new-item placement; it has not started.

**Slice 75 completed — Gate 2 accepted (2026-10-20).** [Feedback: pending, saved and new items in view](completed/75-feedback-pending-and-placement.md)
completes TH07. Writes show pending at once and failures stay on the object they concern; new
items come into view with focus; the canvas holds the working list still.

**Slice 76 completed — Gate 2 accepted (2026-10-21).** [Section chrome](completed/76-section-chrome.md)
delivers quiet visible tools, plain named headings, fewer Tab stops, full insertion targets,
a persistent Add and immediate collapse. The accepted sheet has 194 pairs and zero gate
failures. Initial bundle headroom is 1.13 kB. Redesign slice 6, Objects and states, is next;
inert shortcut rows, the project-header edge and default names retain their later owners.

**Slice 77 completed — Gate 2 accepted (2026-10-25).** [Objects: one row shape, openable rows](completed/77-objects-one-row-shape.md)
completes TH09. A task takes one row anatomy wherever it is listed, and rows that look openable
open their canonical owner; MCP dashboard and upcoming-work tasks carry their origin. The
accepted sheet has 194 pairs and zero gate failures. Redesign slice 6b, States, is next.

**Slice 78 completed — Gate 2 accepted (2026-11-01).** [States: failures and loading](completed/78-failures-and-loading.md),
redesign slice 6b-1 (TH10). A failed read now shows one failure message, in product words, with
Try again, and never claims the content is empty. When the read recovers, focus moves to the
section's heading. The digest can fail without taking the rest of Home with it, and not-found and
no-access pages lead back to Home. The accepted sheet has 194 pairs and zero gate failures.

**Slice 79 completed — Gate 2 accepted (2026-11-05).** [States: empty, archived and editing](completed/79-empty-archived-and-editing.md),
redesign slice 6b-2 (TH10). An empty workspace's Home offers the first project. Archived pages are
read-only, with Restore in place, and an archived root counts what it hides. An archive that would be
refused says so before the commit. The digest lists overdue tasks, Markdown drafts survive Cancel and
navigation, and a long reason in a toast opens from View details. The accepted sheet has 194 pairs and
zero gate failures. The initial bundle is 1,149.69 kB, 0.31 kB under the ceiling. Redesign slice 6b is
done. Five wording points the user left for later are on the umbrella's
[§8 comb list](completed/70-ui-ux-overhaul.md#8-comb-list).

**Slice 80 completed — Gate 2 accepted (2026-11-09).** [Cascading project archive](completed/80-cascading-project-archive.md)
(a user decision of 2026-11-05) reverses the no-cascade rule of Slice 25.0 and §31. Archiving a project
with live workstreams is now one confirmed "Archive X and its N workstreams". The caller names the
workstreams, in the web by confirming the list and through MCP by passing their ids. They come down marked
with their statuses. Every restore, Undo and Redo moves exactly that group. The initial bundle is
1,139.37 kB, under an unchanged 1,150 kB ceiling, because `/settings/archived-projects` became lazy. Real
use through the web and MCP found no defect. Its wording points join the umbrella's
[§8 comb list](completed/70-ui-ux-overhaul.md#8-comb-list) as items 10–17.

**Slice 81 completed — Gate 2 accepted (2026-11-24).** [One navigation tree](completed/81-one-navigation-tree.md)
(redesign slice 7) replaces the project column with one sidebar tree. The tree has one current item, a back-chevron
and a pencil menu for page settings and Add workstream. The phone gets one Menu and a drawer with no Close. Headers
have breadcrumbs, and pages have titles, a skip link and one `h1`. The initial bundle is 932.25 kB under the
unchanged 1,150 kB ceiling. Real use across both seeds, three input modes and MCP found one defect, fixed in the
slice. What else it surfaced joins the [§8 comb list](completed/70-ui-ux-overhaul.md#8-comb-list) as items 18–22.
**Slice 82 completed — Gate 3 passed (2026-11-26).** The [protocol §8 comb](completed/82-overhaul-comb.md)
recaptured the matrix, repeated the core tasks and routed the verified findings. [Slice 82.1 — Comb fixes](completed/82.1-comb-fixes.md) completed on 2026-12-01 (Gate 2 passed): a typed due
date saves once, and a task link lands on its row, marked and focused. [Slice 82.2 — Comb fixes: canvas, focus and
forms](completed/82.2-comb-fixes-continued.md) completed on 2026-12-02 (Gate 2 passed, with the user's tool order
Collapse, Move, Rename, Settings, Remove): touch chrome says what it does, selection differs from focus, and failures
offer their retry. [Slice 82.3 — Comb fixes: links, archive and names](completed/82.3-comb-fixes-links-and-names.md)
completed on 2026-12-02 (Gate 2 passed): links lead where they say, archive and restore say one thing one way,
invalid states are repaired on load, and archived work's two homes link each other. [Slice 82.4 — Repair-on-load
comb](completed/82.4-repair-on-load-comb.md) completed on 2026-12-03: a state the repair fixes is also refused at
commit, so the domain and web code that handled live work under an archived project was deleted. [Slice 83 — Agent
connections](completed/83-agent-connections.md) (redesign slice 8) completed on 2026-12-04 (Gate 2 passed): a person
connects an agent in Settings › AI & Agents and is shown how to point an MCP client at it, Revoke is confirmed and
permanent, and T10 completes in 3 clicks and 3 typed characters, now its baseline. It closes every open S1.
[Slice 84 — Vocabulary](completed/84-vocabulary.md) (redesign slice 9) completed on 2026-12-04 (Gate 2 passed):
statuses, owners, kinds of work, removals and activity lines read as product words, every date reads "4 Sep 2026",
and removing a task is Remove task; it closes Gate 3's 24 TH14 records. The small follow-up the user asked for at that
gate is done (2026-12-04): Home's Today titles wrapped inside words at 1024 px, and Home's widget and activity rows now put
the title on its own line above the meta at every width
([decision](../decisions/2026-12-widget-rows-put-the-title-above-the-meta.md)). [Slice 81.1 — Dashboard and Archive
layouts](completed/81.1-dashboard-and-archive-layouts.md) completed on 2026-12-05 (Gate 2 passed): Archive rows put
the name above the facts and the restore control, Home and the Archive page keep one gutter, the Markdown editor opens
in view, and the phone project header gives the name its own row; it closes its 25 routed records and was the last
routed slice. [Slice 85 — Protocol §8 comb, second pass](completed/85-overhaul-comb-2.md) completed on 2026-12-07 (Gate 3 passed,
the owner's "go with recommended"): a fresh comb at one commit admitted 216 findings, mostly S3 (188), and the stop
rule fails on 35 open S2 records, a keyboard dead end in T07 and the Design Lab's axe contrast. **Closed 2026-12-09: [Slice
85.1 — Comb fixes](completed/85.1-comb-fixes-2.md)** (Gate 2 passed), accepted on 2026-12-07 with the owner's split (Open question 1 (a)):
85.1 builds the canvas, overlay and layout records, the T07 dead end (C85-W3-006) first, and then
[Slice 85.2](completed/85.2-comb-fixes-navigation-words-states.md) builds navigation, words and states; together they take
the 26 routed S2 records, C85-CL-01 and 63 S3 records that ride along, each with its own Gate 2. **Closed 2026-12-10:
[Slice 85.2 — Comb fixes: navigation, words and states](completed/85.2-comb-fixes-navigation-words-states.md)** (Gate 2 passed; real use recorded).
**Closed 2026-12-12: the targeted close-out, [Slice 85.3](completed/85.3-targeted-close-out.md).** It measured the §8
stop rule at one commit, and all five criteria hold: no S1, 11 open S2 against fewer than 15, the core tasks at or
below baseline with no dead end, 0 serious or critical axe results, and "mostly S3" carried
([decision](../decisions/2026-12-targeted-close-out-after-85-1.md), amended). The owner answered its sheet "just keep
going until you fix all the serious issues". **Closed 2026-12-15: [Slice 85.5 — Container layout
pass](completed/85.5-container-layout-pass.md)** (Gate 2 passed, with the owner's one change, flow only on mobile),
which the owner asked for before 85.4's real use: a flow and grid picker on the canvas, the reviewed add-section and
resize controls, and animated moving and resizing. **Closed 2026-12-15: [Slice 85.4 — Close-out
fixes](completed/85.4-close-out-fixes.md)** (Gate 2 passed; real use combined with 85.5's): it fixed all 11 open S2,
including the 9 that were open by decision (the Design Lab at phone width and the Calendar and Search placeholders),
and its re-measure at `CY` (`69ef4c5`) counts **0 open S2**. **The overhaul is done:** the umbrella closed the same day
with an Outcome that links the Gate 0 baseline, the final contact sheet and the two last Gate 2 sheets
([Slice 70](completed/70-ui-ux-overhaul.md)). [Slice 86](planned/86-touch-and-real-device-follow-up.md) holds the
deferred touch and real-device work.

### Candidate — Second Prototype Milestone (§82)

Not a plan. A list of things that become slices **only when observed use justifies them**.
The candidates are in [`planned/`](progress.md#planned), each with the spec sections it
would implement and the scope guards it inherits.

## Now

**The UI/UX overhaul closed on 2026-12-15** at 0 open S2 (see Done above). No slice is active; the owner chooses
what comes next from the candidates in [`planned/`](progress.md#planned), with
[Slice 86 — Touch and real-device follow-up](planned/86-touch-and-real-device-follow-up.md) holding the overhaul's
deferred touch work.


**Done — two shortcut friction notes.** On 2026-10-09 the user promoted two Slice 65 notes
after the Markdown and work navigation direction; both are now resolved:
- [Slice 68 — cross-root move refusal names each placement](completed/68-cross-root-refusal-names-placements.md),
  completed 2026-10-09: the refusal now describes each placement's page and source
  (`note-2026-10-03-002`);
- [Slice 69 — distinguishable names for untitled shortcut sources](completed/69-distinguishable-shortcut-names.md),
  completed 2026-10-09: untitled shortcut frames, controls and new history labels include the
  source owner, with independent diff reviews and real browser/MCP use (`note-2026-10-03-001`).
  That direction is closed; Slice 70 above is the current user-requested work.

**2026-09-30 roadmap close-out.** [Slice 46](completed/46-slice-34-closeout-follow-up.md) and the
[Slice 34 umbrella](completed/34-undo-redo-and-archive.md) are complete. Slices 47–58 closed
the review findings after Stage E; Slice 46 links each finding to current tests, browser and
MCP journeys, records all required green gates, and corrects the six-family and bundle-budget
documentation. No Slice 34 follow-up remains active. The historical Stage E notes below remain
the evidence and limits recorded on 2026-09-27; later repairs and proofs are linked from
Slice 46. Recovery-focus friction remains a candidate for a later UX phase.

[Slice 47 — Archive recovery state and focus](completed/47-archive-recovery-state-and-focus.md) closed Slice 46 findings 1–2: a stale root Archive row stays paused until a current read, and Settings Restore/Retry hand focus to a usable control. It left recovery-focus friction for the later recovery UX work (focus after a root Archive Restore or successful Retry, and a live frame removing a focused Settings Retry). [Slice 48 — Task history under archived sections](completed/48-task-history-under-archived-sections.md) closed finding 3. A task edit, completion, reopen, move or reparent now refuses Undo and Redo while the row's current or target section is archived, and recovers after the section is restored. The Delete, Restore and Add inverses and the project-only exception are unchanged. It left two history/service divergences for the umbrella to route: archived-row completion, and an archived row's reparent into an archived section. It also left MCP refusal-wording friction.

[Slice 49 — Task history, service and MCP refusal repairs](completed/49-task-history-service-and-mcp-repairs.md) closed those three Slice 48 findings. Ordinary reparent and completion history now agree with archive rules, and text-only MCP clients receive each conflict's repair in words. [Slice 50 — Fault sensitivity for reflection grant and task no-op receipt](completed/50-fault-sensitivity-evidence.md) closed finding 4: deliberate, reverted faults turned both of Slice 45's unproven assertions red. [Slice 51 — Web spec storage isolation and remaining no-op assertion sensitivity](completed/51-web-storage-isolation-and-no-op-sensitivity.md) traced Slice 50's presumed web flake to a storage leak between spec files and fixed it, then proved the two no-op assertions Slice 50 left unclaimed.

[Slice 52 — MCP transport failure and lost-response evidence](completed/52-mcp-transport-failure-evidence.md) closed Slice 46 finding 5. Both SDK transports now prove failed task and Undo commits leave the canonical file, history and Activity unchanged; a committed Undo with a lost response remains one transition after a same-file reconnect and stale-revision retry. Streamable HTTP also proves zero frames on failure and one frame after a successful commit.

[Slice 53 — Stdio expiry and durable Archive recovery](completed/53-stdio-expiry-and-durable-recovery.md) closes finding 6 with an injected-clock SDK stdio journey through expired Undo, same-content Archive Restore, ActivityService reads and two same-file restarts.

[Slice 54 — One writer per data file](completed/54-data-file-ownership.md) closed finding 7. An advisory owner file sits beside each canonical JSON file. The HTTP host holds it for its lifetime, stdio takes it per call, and seed, reset, upgrade and e2e preparation take it while they write. A concurrent writer therefore waits its turn or is refused with `data_file_in_use:`, instead of losing data. A dead owner's record is reclaimed under a nonce-checked guard; a live one is never stolen.

[Slice 55 — Section history labels](completed/55-section-history-labels.md) closed finding 8. Newly recorded section rename, Rich Text prose, collapse/expand and resize actions now carry domain-generated labels into the header; browser evidence covers Undo, Redo and reload. [Slice 56 — Descendant history discovery](completed/56-descendant-history-discovery.md) closed finding 9: root Todos and Archive now route descendant rows to their owner's existing header history, with click, keyboard, reload, separate-cursor and actor-isolation evidence. [Slice 57 — Task Delete recovery feedback](completed/57-task-delete-recovery-feedback.md) closed finding 10: a committed Delete leaves an archive/recovery cue on Task Lists and Todos, with owner guidance and existing header/Archive routes. [Slice 58 — Phone navigation layout](completed/58-phone-navigation-layout.md) closed finding 11: below 48rem the global sidebar is an accessible modal drawer behind a Menu, a narrow project-column choice re-collapses the column and focuses its toggle across reloads, and a narrow Task List stacks its details drawer below the rows; browser evidence covers touch, keyboard, both themes, overflow and resize. [Slice 46](completed/46-slice-34-closeout-follow-up.md) closed findings 12–14.

**Delivered direction — Project Undo/Redo and simpler Archive (historical stage notes).**
The user requested [the detailed development plan in Slice 34](completed/34-undo-redo-and-archive.md)
on 2026-09-16: always-present project Undo/Redo icons, history for committed content and layout
changes, task delete icons, immediate container cascade removal, Settings access to archived
projects, and Archive entries limited to structurally restorable content. The user confirmed
that only removal-time reassignment goes away; independent task moves remain supported.
The plan proposes five dependency-ordered implementation stages, architecture/contract changes,
decision gates and acceptance evidence. **Stage A shipped as
[Slice 35](completed/35-operation-history-foundation.md)**, and **Stage B shipped as Slice 36**:
section, task and reflection writes now undo *and redo* through a per-actor, per-project operation
history over HTTP and both MCP transports. Task/reflection writes return their row plus a receipt;
transitions require the stored action family's one write grant. Activity keeps captured row identity
after Undo Add, and the document is schema version 5 with an explicit v4 conversion. **Stage C's first
bounded phase shipped as [Slice 37](completed/37-section-and-shortcut-history.md)**: section
duplication records the add its copy is, Archive Restore records a `section.restore` of its own
while staying durable — no receipt to invoke, no expiry — and the four Home shortcut placement
writes record a fourth `shortcut` family in the **destination** root's history. The browser
still offers only its transient section Undo notice, which deliberately does not carry shortcut
or Restore receipts. **[Slice 38 — optional-page history](completed/38-optional-page-history.md) shipped
Stage C2**: a first enable records `page.add`, whose Undo removes the created page only when
nothing refers to it and whose Redo recreates the same id; later toggles record `page.update`,
which moves one boolean and never touches content. `page` is a fifth family on `projects.write`.
**[Slice 39 — project update and lifecycle history](completed/39-project-update-history.md) shipped
Stage C3**: every changed update, archive or reactivation of an existing project — edits,
completion, reparenting, layout and progress settings — records one action in that project's **own**
history, and PATCH plus the three project-update tools answer `{ project, operation }`. `project` is
a sixth family on `projects.write`. An archive's Undo, a reactivation's Redo and an edit made while
archived may run while their own subject is archived; an archived ancestor still blocks. Open root
projections re-read on project-record frames from any root, so a cross-root move refreshes the root it
left. **[Slice 41 — project header Undo/Redo controls](completed/41-header-history-controls.md)
shipped Stage C4**: every project page's header offers always-present Undo and Redo of the displayed
project's history, driven by the server summary with per-step `blockedBy`, and they are the only
browser Undo surface. Every browser writer reports its receipt through a core reporter token. Shortcut
and project labels name the edit, and a header archive stays on its project with Undo enabled. The
canvas keeps only recovery (Open Archive, Retry remove, Retry refresh). **[Slice 42 — project creation
history and recovery state](completed/42-project-creation-history.md) closed Stage C on 2026-09-23**:
creation records a `project.add` in the created project's history, and Undo removes an untouched
project while the same URL offers creator-only recovery and same-id Redo. Its durable absence anchor
is Activity, bound to the exact actor that created the project; no tombstone or schema bump is needed.
The transition retry cache was retired by dated amendment instead of being built. Real use leaves two
follow-up questions: whether section labels should name the edit too, and whether root pages need a way
to reach a descendant's steps. **[Slice 43 — one-step removal and task Delete](completed/43-one-step-removal-and-task-delete.md)
shipped Stage D1 on 2026-09-25**: removing a task or reflection container archives its live rows in
one gesture with no policy dialog, HTTP and MCP refuse the retired `policy`/`reassignToSectionId`
inputs, stored version-1 reassign actions stay executable, and Task List and Todos rows offer a
reversible **Delete** icon over the existing task archive. Real use asks whether the optimistic row
disappearance needs an "Archived" cue so Delete does not read as permanent. **[Slice 44 — actionable
Archive and archived-project recovery](completed/44-actionable-archive-and-archived-projects.md)
shipped Stage D2 on 2026-09-27**: root Archive now lists ready owners first, and workspace
Settings restores archived roots and ready subprojects with an explicit status. **[Slice 45 —
Undo/Redo and Archive integrated closure](completed/45-undo-redo-archive-integrated-closure.md)
closed Stage E, and with it this direction, on 2026-09-27**: every coverage row and acceptance step
has a named domain assertion plus browser or MCP evidence. The pass repaired two defects. The
header Undo was unreachable at 375 px, and stdio MCP let two concurrent transitions at one revision
both land. Its recorded limits are that faults are injected at the host commit boundary rather than
inside a transport, and that stdio has no simulated clock for expiry. The open questions for a
friction-chosen next phase are whether section labels should name the edit, whether root pages need
a way to reach a descendant's steps, and whether Delete needs an "Archived" cue. The global sidebar
still does not collapse at phone width. The paragraphs below describe the earlier shipped system
and its choices.

**Shipped direction — Archive, removal and Undo.** The user requested a branch, an imported
[proposed specification](../specifications/README.md), and a development plan on 2026-09-13.
Slice 28 records that planning work; Slices 29–33 then implemented and closed the direction,
so the behavior below is current rather than proposed. The proposal's remaining open product
choices — Redo, a standalone `ArchiveItem` aggregate — were deliberately not taken. The
dependency order it ran in was:

1. [29 — Recovery policy and Archive](completed/29-recovery-policy-and-archive.md) (done): one
   capability source and meaningful-content projection over retained state.
2. [30 — Atomic removal Undo](completed/30-atomic-section-removal-undo.md) (done): typed
   inverse storage, scoped execution and neighbor-aware placement, before hard deletion.
3. [31 — Disposable removal and Undo UI](completed/31-disposable-removal-and-undo-ui.md) (done):
   safe deletion plus a receipt-driven browser recovery action.
4. [32 — Other section operations](completed/32-section-edit-undo.md): add, movement and
   settings Undo, without a generic command framework.
5. [33 — Integrated acceptance](completed/33-recovery-undo-integrated-acceptance.md) (done):
   the Refactor §26 browser/MCP evidence and documentation reconciliation.

Each candidate stays in the template's five-section form until started. At activation,
read the current code and both specs, expand the concrete file list and tests, settle its
decision gates, then run iterative plan review and TDD under AGENTS.md §3. Re-review later
candidates against preceding outcomes. Preserve one active slice and small green commits.

The order deliberately moves Refactor §23's Undo and placement work ahead of hard deletion,
following Refactor §27.8. Redo and a standalone ArchiveItem aggregate remain optional future
work (Refactor §23 phases 6–7), with no implementation commitment. Each slice makes its adopted
behavior current through a §78 decision, dated amendments to conflicting decisions, and updates
to the main spec and affected architecture folders. Slices 29–33 now record those shipped rules;
planned candidates remain proposals only. No production infrastructure, event sourcing or global
store.

**Slice 29 closed on 2026-09-14.** [Slice 29 — Recovery policy and Archive](completed/29-recovery-policy-and-archive.md)
makes Archive project recoverable content through one contracts capability source and a pure
domain policy, with browser, MCP and real-use evidence. Its friction notes (indistinguishable
Notes entries, no way back for a removed view until Undo) point to Slice 30 as the next start.
**Slice 30 closed on 2026-09-14.** [Slice 30 — Atomic removal Undo](completed/30-atomic-section-removal-undo.md)
makes every section removal return a receipt that undoes it once, for the same actor, within 24
hours, back between its old neighbours — over HTTP and MCP, not yet in the browser
([decision](../decisions/2026-09-section-removal-undo-records.md)). Its real-use notes
(`note-2026-09-14-005`, `-006`: a lost receipt cannot be recovered; conflict text names ids
without a next step) fed Slice 31, the next start. [Slice 28 — Archive, removal and Undo planning](completed/28-archive-removal-undo-planning.md)
closed the documentation-only planning work on 2026-09-13. **Slice 31 closed on 2026-09-14.**
[Disposable removal and Undo UI](completed/31-disposable-removal-and-undo-ui.md) now safely
deletes unreferenced disposable views and restores them through a canvas-local receipt action;
retained content, exact-owner receipt recovery, browser journeys and both MCP transports are
verified. **Slice 32 closed on 2026-09-15.** [Section edit Undo](completed/32-section-edit-undo.md)
extends the same receipt to explicit add, move and settings writes, adds `move_section`, and
shares the floating notice with the Reflections page; its deferred test cases and the notice's
size and copy remain recorded friction. **Slice 33 closed on 2026-09-15.**
[Integrated acceptance](completed/33-recovery-undo-integrated-acceptance.md) records passing
evidence for all twelve Refactor §26 criteria across the domain, host, browser and both MCP
transports without a production change, which closes the Archive, removal and Undo direction.
Redo and an `ArchiveItem` aggregate stay optional. Three of its real-use notes are now answered in
place: `note-2026-09-15-005`, `-006` and `-007` — person-facing conflict copy when an agent
superseded the change, Open Archive offered with nothing to restore, and Restore landing at the
page end without warning — are closed by
[a recovery route is offered only when it leads somewhere](../decisions/2026-09-recovery-routes-name-what-is-actually-there.md).
`note-2026-09-15-008` (the same-page-only reassign dialog, and failure-injection copy that does not
say the change is still undoable) joins Slice 32's notice friction as a candidate for the next
friction-chosen phase.
The latest runtime change is [Slice 32 — Section edit Undo](completed/32-section-edit-undo.md),
closed 2026-09-15; Slice 33 closed the direction on acceptance evidence alone and changed no
production code. The canvas interaction model it builds on comes from
[Slice 27 — Direct canvas editing and navigation cleanup](completed/27-direct-canvas-editing.md),
closed 2026-09-13, which establishes direct canvas editing, contextual positioned creation,
width resizing, and the navigation changes; its
[direction decision](../decisions/2026-09-direct-canvas-editing-direction.md) records the
adopted behavior and when to revisit it.

**Use the prototype.** The standing instruction since Slice 17, restated after 25.8: load a
realistic seed, do real work in it, drive it through a real MCP client, and write the
friction down in `.prototype/notes.json` (§79). The next slice is chosen from that friction.

Signals worth watching for, because §83 needs them answered:

- Whether nesting and the root/subproject split are used, and at what depth it stops
  helping (§83 *Project model*).
- Which of flow and grid survives contact with heterogeneous sections; whether resizing is
  ever wanted (§83 *Project layout*; the
  [layout decision](../decisions/2026-08-flow-vs-grid-layout-experiment.md) is still open).
- Whether `blocked` and `cancelled` are ever chosen for a task (§83 *Tasks*).
- Which MCP tools agents reach for, which they misuse, and whether combined reads such as
  `get_project_todos` pay for their multi-grant cost (§2 *MCP*, §56).
- When a named page should become a workstream and whether Todos and Journal need a narrower scope than the whole project (Slice 89).

Known friction not yet promoted to a slice, carried in `.prototype/notes.json`:

- Status still changes through More; Slice 73 replaces its three forms with a menu and one
  details dialog ([entry](../decisions/2026-08-project-create-edit-archive-surface.md)).
  Sustained use must test whether the explicit menu/dialog commit model feels clear.
- Slice 73 replaces the below-fold stacked Task List details (`note-2026-09-29-005`,
  `note-2026-10-01-002`) with a modal phone sheet. Its Gate 2 evidence and real use remain
  the acceptance check for that replacement.
- A task reopen's generic Updated history label is less explicit than Reopened
  (`note-2026-10-01-002`).
- Markdown Preview retains the same label when pressed, obscuring the return to source
  (`note-2026-10-02-001`).
- Retiring the hierarchy section leaves Work rows without its dates/status detail; sustained
  use must decide whether richer rows are needed (`note-2026-10-09-001`).
- Untitled shortcuts owned by different projects are distinguished by
  [Slice 69](completed/69-distinguishable-shortcut-names.md) (`note-2026-10-03-001`), and placement-only
  move refusals were resolved by [Slice 68](completed/68-cross-root-refusal-names-placements.md)
  (`note-2026-10-03-002`). Two untitled sources owned by one project can still share a name;
  the naming decision leaves page qualifiers for further use.
- §46's failure-rate injection applies to reads as well as writes (`note-2026-09-06-009`).
- Storybook is limited to a handful of story sets; the Design Lab's *primitive* panels are
  the evidence for a shared component library that has not been extracted.

## How a candidate becomes a slice

1. A friction note, a §83 question or a user direction names the need. Write it down where
   it came from (a note, a decision entry, or this file's **Now**).
2. `node scripts/roadmap.mjs new <id> <slug> --title … --summary …` creates the short
   candidate in `planned/` — or reuse the existing candidate file.
3. When it is chosen, `roadmap.mjs start` moves it to `active/`, and the phase runs under
   [AGENTS.md](../../AGENTS.md) §3: full plan, reviewed to closure, tests first, reviewed
   diff, used in the real app, closed with an **Outcome**.
4. `roadmap.mjs complete` freezes the record. This file's **Now** is updated if the
   direction moved.

Numbering: slices 1–17 and 25.x are historical; new slices take the next free integer
(18–24 are reserved by the candidates that already carry those numbers). Unnumbered,
friction-chosen phases were recorded as `U1`–`U3`; new ones should take an integer instead.

## Standing constraints

These do not change per slice and are not restated in plans:

- The architectural boundaries and the *never build* list in [AGENTS.md](../../AGENTS.md).
- Every slice ends with `pnpm test` and `pnpm lint` green and the app starting.
- After every slice: load a seed and use it; try it through MCP; write the friction down;
  record any answered question as a decision entry; when intent changes, change the test,
  the implementation and the doc together (§77).
