# Decision log

§78's log: one small entry per answered question, in the shape **Question / Options tested
/ What we learned / Current decision / Confidence / Revisit when**. This index groups every
entry by the system it shapes, so a reader of a system's [`why.md`](../architecture/overview.md)
and a reader of this page arrive at the same list. `pnpm docs:check` fails when an entry is
missing from here.

**How to add one:** copy [`docs/templates/decision.md`](../templates/decision.md) to
`YYYY-MM-<slug>.md`, list it below under its system, link it from that system's `why.md`.
**How to change one:** never rewrite. Append a dated `**Amended, YYYY-MM-DD**` paragraph or
put a `> **Superseded by …**` banner under the title, and mark it here.

Status column: **current** unless marked. *amended* — a later dated note inside the entry
corrects part of it. *extended* — later entries add rules on top without contradicting it.
*open experiment* — the entry deliberately does not choose yet.

## Whole prototype

- [Comb routes and priority after Gate 3](2026-11-comb-routes-and-priority.md) — Slice 82 Gate 3, current.
- [The overhaul stops below 15 open S2 records](2026-11-overhaul-s2-stop-threshold.md) — Slice 82 Gate 3, *amended* 2026-12-05 (Slice 85 plan acceptance: a fresh finding that matches a record open by decision joins it and is not counted again) 2026-12-07 (Slice 85 Gate 3: 9 open by decision, the count is 35) and 2026-12-12 (Slice 85.3: 11 open S2, the ceiling held; the owner routes all 11 to Slice 85.4 to be fixed, so the overhaul ends at 0) and 2026-12-15 (Slice 85.4 close: 0 open S2 at `CY`; the umbrella closes).
- [T08 keeps its four-click page-settings path](2026-11-t08-baseline-exception.md) — Slice 82 Gate 3, *amended* 2026-12-07 (Slice 85.1 plan acceptance: the exception lapses when Slice 85.2 makes T08 3 clicks).
- [T10's baseline is Slice 83's connect path: three clicks and three typed characters](2026-12-t10-baseline-is-the-connect-path.md) — Slice 83 Gate 2, current.
- [The second comb routes its S2 records to Slice 85.1, W3-006 first](2026-12-second-comb-routes-to-85-1.md) — Slice 85 Gate 3, *amended* 2026-12-07 (Slice 85.1 splits; 85.2 takes navigation, words and states).
- [A targeted close-out follows Slice 85.1, not a third full comb](2026-12-targeted-close-out-after-85-1.md) — Slice 85 Gate 3, *amended* 2026-12-07 (the close-out follows Slice 85.2's Gate 2), 2026-12-09 (it closes the 15 routed prior records in a ledger state of its own) 2026-12-11 (Slice 85.3 plan acceptance: a failure routes to Slice 85.4; the close does not wait for a real phone) and 2026-12-12 (the result: all five criteria hold; the owner routes the 11 open S2 to Slice 85.4, and the umbrella closes after it; then the Slice 85.4 plan acceptance: only open S2 is re-measured, and a second ledger state, `close-out-85-4/`, closes the 9) and 2026-12-15 (Slice 85.4's re-measure: 0 open S2, the guards hold, the umbrella closes).

[Section chrome is quiet at rest on every device](2026-10-section-chrome-is-quiet-at-rest.md)
— Slice 76: plain section headings, one toolbar stop, persistent insertion, full plus hit
areas and optimistic collapse with frame-level failure. The canvas-chrome and section-name
decisions carry 2026-10-20 amendments. The user accepted Slice 76 Gate 2 on 2026-10-21. *Amended 2026-11-26:* visible insertion labels and readable tool identification on touch. *Amended 2026-12-07:* the at-rest tool icon meets 3:1; Slice 85.1 raises its opacity in the product and the Design Lab. *Amended 2026-12-07 (Slice 85.1 R8):* on touch the tools are one labelled Section menu, and the insertion lines step back. *Amended 2026-12-30 (Calva chunk 1):* the end Add section button shows at rest on every pointer.

[Pending, saved and failed feedback stays on the object](2026-10-feedback-stays-on-the-object.md)
— Slice 75: pending vocabulary, the saved cue, failures on their row, field or card, new items
in view with focus, and the canvas scroll hold. It amends the one-toast entry (no toast for a
task create), creation defaults, checkbox reopen, task Delete feedback and the phone drawer on
2026-10-20. The user accepted Slice 75 Gate 2 the same day; the entry records it. A Slice 78
amendment (2026-10-30) moves each failure's reason under Details and pins an off-screen failure
to the workspace's edge, scrolling only when pressed. *Amended 2026-12-07 (Slice 85.1):* the stuck
add-task plate is set by script, and rows keep clear of the bar.

[Feedback is one toast with receipt-specific Undo](2026-10-feedback-is-one-toast-with-undo.md)
(amended 2026-12-02 (Slice 82.3): every restore toast offers Go to it and Undo)
and [Archive is always visitable](2026-10-archive-is-always-visitable.md) — current Slice 74
product rules (Archive amended 2026-10-18 to keep its short page-settings label, and 2026-12-02 (Slice 82.3) to name its toggle "Show Archive in navigation", superseded by Slice 101 on 2026-12-31: root Archive is a single recovery dialog, not a page); the twelve earlier recovery, optional-page and history decisions carry dated
2026-10-17 amendments. The user accepted Slice 74 Gate 2 on 2026-10-18, after the short
Archive-label revision; both entries record acceptance.

[Markdown source and rendering](2026-10-markdown-source-and-rendering.md) — source ownership, safe rendering and explicit authoring; amended after the approved bundle remedy, for the C2 conversion, and in Slice 64 (unreadable config shows no prose).

| Entry | Settled | Status |
|---|---|---|
| [A failure speaks product words, keeps its reason under Details, and offers Try again for a read](2026-10-failures-speak-product-words.md) | One `Failure` shape and sentence by code; reason under Details; Try again repeats only the read, kept busy while it runs; read and write failures apart; no false empty; the polite sidebar; the digest fails alone | amended; Slice 79 adds the empty and archived variants and the late archive refusal's sentence, and moves a toast's Details behind View details; Slice 80 rewords the late archive refusal; Slice 82.3 says nothing was archived, restore not reactivate, live workstreams; 2026-12-09 (Slice 85.2) a refusal says it was refused and why, and `conflict` stays transient |
| [Connecting an agent becomes a product surface in Settings › AI & Agents](2026-10-agent-connections-are-a-product-surface.md) | The five S1 findings; its own cross-system slice within §80 | amended; built in Slice 83 |
| [Prototype scaffolding stays visible during the redesign](2026-10-prototype-scaffolding-stays-for-now.md) | TH12 is restyled, not removed; its findings stay open | amended; Slice 83 gives the agents empty state product words (Open question 5 (b), confirmed at Gate 2), closing W4-022 and C82-W4-011; Slice 85 Gate 3 closes L6-001, L7-013 and L6-023, gone on re-check (9 stay open by decision); the Slice 85.3 close-out sheet (2026-12-12) routes those 9 to Slice 85.4 to be fixed; the Slice 85.4 plan acceptance (2026-12-12) stacks the Design Lab at phone width, takes Calendar and Search out of the navigation, and closes C82-L6-016 with them; *built* 2026-12-12 (85.4 RP): Calendar and Search out of the sidebar, their pages plain words over the unavailable page, §23 corrected; *amended* 2026-12-14 (Slice 85.5: the panel's layout switch is deleted, the switch is on the canvas) and 2026-12-15 (Slice 85.4 close: the 9 and C82-L6-016 closed, gone on re-check) |
| [Prototype data is disposable until further notice; working seeds are what must survive](2026-10-prototype-data-is-disposable.md) | No converters for local data; update seeds and refuse old files with a reset hint | amended; Slice 66 |
| [The web app and the host start separately](2026-08-web-and-host-start-separately.md) | `pnpm dev` prints two commands and exits; `concurrently` hung `tsx watch` | current |
| [The host's port variable is `CWM_HOST_PORT`, not `PORT`](2026-08-host-port-is-not-the-generic-port.md) | The host ignores the generic `PORT` entirely | current |
| [On-demand loading: what may leave the initial bundle, and how it is prefetched](2026-11-on-demand-loading-and-prefetch.md) | Zod imported as a namespace (every locale was initial, −232.69 kB); eager = first paint and first keypress; deferred pieces prefetch; a deferral that can still make someone wait goes to the user | current (Slice 81, Open question 19) |
| [The initial bundle budget is set deliberately at 850 kB](2026-08-initial-bundle-budget.md) | Warning and error ceilings, with measured lazy boundaries | amended; Slice 36 set a 1050 kB hard ceiling; Slice 41 adds the eager header controls; Slice 58 fits the phone drawer at 1048.5 kB; Slice 62 deferred panel controls to reach 1,032,388 bytes; after Slice 73 (1,049,943 bytes) the user raised the hard ceiling to 1100 kB; Slice 77 raised it to 1150 kB; Slice 79 lazy-loads Calendar and Settings › Agents to hold it; Slice 80 makes Settings › Archived projects lazy, 1,138.63 kB; Slice 81's audit fixes the Zod import, 917.04 kB |

## Contracts

| Entry | Settled | Status |
|---|---|---|
| [Untitled shortcut sources name their owner](2026-10-untitled-shortcut-sources-name-their-owner.md) | Shared `shortcutNameOf` qualifies untitled sources on frames, controls and new labels; historical labels stay frozen | current (Slice 69) |
| [Persona contract fields](2026-08-persona-contract-fields.md) | `id`/`workspaceId` spelling and the preference shape | current |
| [Project statuses, milestone statuses, task priorities](2026-08-status-and-priority-value-sets.md) | The starting value sets, flagged as guesses (§83) | current; Slice 82.3 one display casing; *amended* 2026-12-07 (the drawer offers four task statuses) |
| [A date-only task due date is stored at UTC end-of-day](2026-08-task-date-only-due-time.md) | How a date-only due date becomes an instant | current |
| [A section config is an object at rest, replaced whole on write](2026-08-section-config-ownership.md) | Config keys belong to the section definition; no partial writes | amended; recovery inspection landed in Slice 29; Slice 62 declares proseKey; Slice 64 puts Markdown's schema in contracts |
| [A Markdown section's config is validated on every write](2026-10-section-config-validated-on-write.md) | `{}` or exactly `{ markdown }`, refused in `SectionService` for every caller; other types stay open | current (Slice 64) |
| [What an `Identity` is, and where it comes from](2026-08-identity-contract-and-me-route.md) | The `Identity` contract and `GET /api/me` | current |
| [What `ActivityEvent.summary` is for, and what it is not](2026-08-activity-summary-ownership.md) | `summary` is a log line the domain writes; the UI composes its own | amended; Slice 36 adds captured historical context |
| [Activity captures target identity so an audit line outlives its row](2026-09-historical-activity-identity.md) | Required event context survives creation Undo without row tombstones | amended; Slice 66 |

## Domain

- [Nested project work is called a workstream](2026-09-workstream-user-terminology.md) — current; prose changes, identifiers stay intact.
- [Page settings and work creation live beside their navigation](2026-09-project-navigation-gear-and-work-create.md) — amended (Slice 70 Gate 1: Parent defaults to the open workstream; gear moves with one tree; Slice 81: gear and plus replaced by the tree's pencil menu and More); root-name gear and explicit-parent Work plus.

| Entry | Settled | Status |
|---|---|---|
| [Actionable Archive and archived-project recovery](2026-09-actionable-archive-and-archived-projects.md) | Ready-only parent-first root Archive; workspace Settings recovers archived roots and live-ancestor subprojects | amended; Slice 47 keeps a stale list paused until a current read and moves Settings focus to a usable control; Slice 80 adds what a restore brings back to both surfaces; Slice 82.3 gives Settings Go to it and Undo |
| [A project archive can take its named workstreams down with it](2026-11-cascading-project-archive.md) | The caller names the whole live subtree; a marker records each one's state; every restore of the owner brings back exactly the marked | current; Slice 82.3 "Restored" labels and refusal wording, and the load repair marks live work an archive left behind |
| [Project nesting rules and what archiving a parent does](2026-08-project-nesting-and-archive-rules.md) | Same workspace, no cycles, no depth limit; an archive names its live workstreams (Slice 80) | extended; amended (Slice 79: the blocked confirmation says it first); Slice 80 lists and commits rather than blocks |
| [Task status transitions, `completedAt`, and how a task is archived](2026-08-task-status-transitions-and-archive.md) | Archive is `archivedAt`, not a status; `done` stamps `completedAt` | amended; Slice 49 applies the archived-completion rule to history; Slice 61 exposes checkbox reopen |
| [Workspace scoping, and why a foreign id is 404 rather than 409](2026-08-workspace-scoping-and-not-found.md) | Every read and write is scoped by the actor's workspace | current |
| [Where the agent permission model is enforced](2026-08-permissions-live-on-the-actor.md) | The domain asserts capability on the actor; no `agents.*` permission | current |
| [How §53's "Last used" is recorded](2026-08-last-used-is-a-throttled-write.md) | A throttled write on distance, not elapsed time | current |
| [Why `workspace.read` needed a service of its own](2026-08-workspace-tools-need-their-own-service.md) | `WorkspaceService` asserts one grant and reads repositories | current |
| [Project progress has one canonical formula, and "no tasks" is not "0%"](2026-08-project-progress-count-based.md) | `progressFormula` per project; count is the default | *amended* 2026-12-07 (Home quotes the project's own figure) |
| [Progress formulas are selectable per project](2026-08-progress-formula-experiment.md) | Count, weighted and manual all remain switchable | open experiment; *amended* 2026-12-07 (Home quotes the project's own figure) |
| [Timeline derives ranges without inventing a project start date](2026-08-timeline-range-semantics.md) | How timeline ranges are derived | current |
| [Reflections use reverse chronology and optional prompts](2026-08-reflection-chronology-and-prompts.md) | Body required; prompts are suggestions | current |
| [What counts as AI in the prototype](2026-08-prototype-ai-scope-and-fun-fact.md) | Fun Fact is a fixture rotation, not `AIProvider` | current; *amended* 2026-12-16 (Slice 88: an agent's digest wins over the provider's) |
| [A section's activity event names its project, not the section](2026-08-section-activity-targets-the-project.md) | Section removal targets the project; disposable deletion emits `project.section_removed` | amended (Slice 35 transitions keep it) |
| [Where a live event is emitted, and when it is delivered](2026-08-live-events-ride-the-activity-record.md) | One post-commit frame per operation; removal action reflects retained or deleted disposition | amended (Slices 30–31, 35–36) |
| [Container sections own their rows; view sections own nothing](2026-09-sections-own-their-data.md) | Every row keeps a live section reference; Slice 31 adds reference-checked deletion for disposable sections | amended; Slice 66 |
| [A section has a name, and the default is derived rather than stored](2026-09-a-section-has-a-name.md) | `nameOf` over `type`, optional `title` override | amended; Slices 66, 69 |
| [What undo means for an archived row](2026-09-what-undo-means-for-an-archived-row.md) | Archive Restore remains durable; safe disposable removal can delete after a reference audit | amended; content projection in Slice 29; operation Undo in Slices 30–31; history retirement in Slice 35; section Restore records in Slice 37; Slice 43 cascades live owned rows |
| [Content-oriented Archive policy](2026-09-content-oriented-archive-policy.md) | Meaningful content, conservative unknowns and owner-container recovery | amended; projection in Slice 29, deletion boundary in Slice 31; Slice 43 changes new removal settlement; Slice 44 adds structural readiness; Slice 62 adds Markdown prose; Slice 63 retires Rich Text prose |
| [A root project is a workspace with pages; a subproject is a unit of work](2026-09-project-workspaces-and-subproject-work-units.md) | The 25.x model: kinds, pages, v3 converter, Archive and Todos semantics | amended; Slice 66; Slice 80 supersedes "gains no cascade"; Slice 81: the tree replaces the column |
| [A root's optional pages are created on first enable](2026-09-optional-pages-are-created-on-first-enable.md) | First enable creates the page; enabling escapes the archive freeze | amended; Slice 38 gives the creation a restricted inverse |
| [A disabled page refuses new content and keeps everything already on it](2026-09-a-disabled-page-hides-navigation-not-data.md) | Disabled is navigation state, not data loss | amended; Slice 36 history may restore captured content; Slice 43 removes removal-time reassign |
| [Reassigning a container's rows may cross pages within a project](2026-09-reassign-may-cross-pages.md) | §31 constrains the type, not the page | amended; exercised with Undo in Slice 33; new reassign requests retired in Slice 43 |
| [Section removal is one cascade gesture, and task Delete is reversible](2026-09-one-step-section-removal-and-task-delete.md) | ID-only cascade for live owned rows; keep legacy reassign history; expose soft archive as task Delete | amended; Undo beside the change (Slice 70 Gate 1); Slice 84 names the task action Remove task (Open question 2 (b), confirmed at Gate 2) |
| [Live work under an archived ancestor is hidden, and cannot be newly created](2026-09-reactivating-under-an-archived-ancestor.md) | The archived-ancestor rule and its transition check | amended; Slice 66; Slice 80 narrows the escape hatch for a marked project; stays as written in Slice 81; Slice 82.3 repairs the state on load |
| [A shortcut resolves source identity, not source content](2026-09-a-shortcut-resolves-identity-not-content.md) | `SectionShortcutService` never reads rows | amended; Slice 37 placement inverses; Slice 65 Work canvases; Slice 77 section identity for Preview; Slice 82.3 a source on a switched-off page |
| [Home orders sections and shortcuts together](2026-09-home-orders-sections-and-shortcuts-together.md) | One combined placement sequence per page | amended (Undo restores by neighbours, Slice 30; Work canvases, Slice 65) |
| [Contextual insertion remembers its target and creates in one positioned write](2026-09-contextual-insertion-names-its-position.md) | Optional domain `position`; UI resolves stable anchors; Grid gaps are transient targets; renumbering leaves shifted siblings' `updatedAt` amended | amended |
| [What the Todos page decides for itself](2026-09-todos-chronology-and-canonical-navigation.md) | Instants compared as text; no tab required; task checkbox completion reversible | amended; Slice 61 adds task reopen; Slice 77 extends canonical navigation |
| [Reflection subjects and the root journal feed](2026-09-reflection-subjects-and-the-journal-feed.md) | Optional subject id; journal resolves current state | amended; Slice 36 restores historical links by identity |
| [Root Archive recovery guidance](2026-09-root-archive-recovery-guidance.md) | Root Archive and its More-menu entry | amended; Slice 44 makes rows ready-only and adds Settings recovery; Slice 79 points an archived root's note at its banner; Slice 80 adds the row's count |
| [A section removal commits one scoped, expiring Undo record](2026-09-section-removal-undo-records.md) | Removal footprint, exact-actor scope, structural conflicts, neighbor placement | amended; Slice 31 deletion disposition and repeat-receipt recovery; Slice 32 operation union; Slice 35 records become history actions; Slice 43 captures only new cascades |
| [Disposable removal and immediate canvas Undo](2026-09-disposable-removal-and-immediate-undo.md) | Reference-safe deletion, own-receipt recovery and actionable refusals; the canvas Undo is retired for the header | amended (Slice 32: notice serves every explicit operation; Slice 35: history transitions; Slice 41: header controls; Slice 43: ID-only one-step removal) |
| [Explicit section edits reverse only their operation's changes](2026-09-section-edit-undo-boundaries.md) | Explicit action boundaries, safe add, changed-field inverses | amended (Slice 35: cursor order and applied-state checks; Slice 37: duplication is an add; Slice 41: no forward-write notice) |
| [A section update's history label names its recorded edit](2026-09-section-update-history-labels.md) | Single-field title, Markdown prose, collapse and width labels; combined updates keep general wording | amended; Slice 62 adds Markdown via proseKey; Slice 63 retires the Rich Text noun |
| [Undo and Redo follow one history per exact actor, per owning project](2026-09-operation-history-scope.md) | History key, caller-only summaries, family-dependent write grants, acyclic service | amended; Slice 36 adds row families; Slice 41 presents the displayed project's history; Slice 42 records creation and permits only its creator's anchored absent-project summary |
| [One explicit write is one history action, kept for 24 hours and at most 50 per history](2026-09-operation-history-retention.md) | Cursor movement, branch clearing, revision rule, contiguous lazy pruning | amended; Slice 36 adds row actions; Slice 42 confirms there is no retention exception and an absent project's history cannot be pruned by writes elsewhere |
| [Applied-state checks and an archive generation replace supersession; unrepairable actions retire](2026-09-operation-history-retired-actions.md) | Per-family checks, `archiveGeneration`, verbatim reapply, the permanent-conflict list | amended; Slice 37 narrows the Restore retirement and widens the generation floor; Slice 42 adds other-actor project history as a permanent creation conflict |
| [Stage A defers historical activity identity and the retry cache, and uses one transition route](2026-09-history-stage-a-deferrals.md) | Route shape and retry-cache deferral remain; Activity and grants advanced in Stage B | amended; Slice 36 captures Activity identity and adds family grants; Slice 42 retires the transition retry cache after creator-only summaries provide recovery |
| [Task and reflection writes record one reversible row action](2026-09-row-operation-history.md) | Row footprints, compound containers, envelopes and durable row Restore history | amended; Slice 49 adds the archived-completion rule |
| [A task step's Undo and Redo refuse while its section is archived](2026-09-task-history-under-archived-sections.md) | `task.update` transitions check the row's current section and a differing target | amended; Slice 49 closes the service gap and archived-completion divergence |
| [A task cannot follow its parent into an archived section](2026-09-task-reparent-archived-section.md) | Inherited destination section must be live before reparent | current (Slice 49) |
| [Completion history respects an archived task](2026-09-archived-task-completion-history.md) | Entering `done` reports the archived task, except when section Restore is the single repair | current (Slice 49) |
| [MCP history conflicts explain their repair in words](2026-09-mcp-history-conflict-guidance.md) | Shared refusal text states the typed repair and avoids retry advice for retired actions | current (Slice 49) |
| [A recorded Restore is a new action, and a shortcut action owns only its placement](2026-09-section-restore-and-shortcut-history.md) | Duplication as an add, exact Restore footprints, destination-owned placement history | amended (Slice 41: labels name the source; Slice 65: Work destinations; Slice 69: untitled shortcut labels name the owner) |
| [Undoing a first enable deletes the page it created; undoing a toggle moves one boolean](2026-09-optional-page-operation-history.md) | Exact creation inverse after a dependency preflight, nondestructive toggle history, and the freeze distinction | amended (Slice 41: offered in the header) |
| [An existing project's writes are one action family, and its own archive can be undone while archived](2026-09-project-update-operation-history.md) | Subject-owned project history, changed-field footprints, hierarchy rechecks and the narrow archived-subject exception | amended (Slice 41: per-step `blockedBy`, edit-naming labels; Slice 42: create result and first history action); Slice 80: a step moves exactly its recorded group |
| [Project creation belongs to the created project's history and can be recovered at its URL](2026-09-project-creation-history.md) | `project.add`, durable absence anchors, preflight and creator-only recovery | amended; Slice 81: a new workstream's toast Undo returns to the parent |
| [A forward reparent refuses a Home shortcut it would carry across roots](2026-09-forward-reparent-refuses-cross-root-shortcut.md) | `ProjectService.update` shares the history executor's cross-root placement check; 409 naming each placement | amended; Slice 65 refuses a placement with exactly one end in the moving subtree; Slice 68 describes each placement's page and source |
| [A workstream's Work canvas takes shortcuts the way a root's Home does](2026-10-work-canvas-shortcut-destinations.md) | Canonical-page destinations, same-root sources at any depth, destination-owned history, the one-end-inside reparent rule | amended; Slices 66 and 68 |

## Repositories

| Entry | Settled | Status |
|---|---|---|
| [How repository queries combine and compare values](2026-08-repository-query-semantics.md) | Query filters AND together; empty arrays match nothing | current |
| [One writer per data file](2026-09-one-writer-per-data-file.md) | An advisory owner record: the host holds it for life, stdio per call, the CLIs refuse; nonce-guarded reclaim | amended; Slice 66 |
| [A document is repaired on load where an invalid state has one right valid form](2026-12-invalid-states-are-repaired-on-load.md) | Pure, idempotent, named rules run on load only, before the integrity check; not written back until the next commit; first rule: live work under an archived ancestor is archived with it, marked | current (Slice 82.3) |

## MCP tools

| Entry | Settled | Status |
|---|---|---|
| [What the tool registry knows about MCP](2026-08-tool-registry-is-transport-free.md) | Nothing: the registry is transport-free; the host mounts it | current |
| [MCP tools advertise their required permission in namespaced metadata](2026-08-mcp-tool-permission-metadata.md) | Static tools use singular/plural metadata; history transitions use a family map | amended; Slice 36 adds conditional grants |
| [A history transition requires the stored operation family's write grant](2026-09-operation-family-permissions.md) | One family grant per action, declared as a family metadata map | amended; Slices 37–39 add the `shortcut`, `page` and `project` families |

## Prototype data

| Entry | Settled | Status |
|---|---|---|
| [The Sub-Projects section is retired; Work is the hierarchy surface](2026-10-retiring-the-sub-projects-section.md) | Six types; Work navigation/creation; unreadable local files reset or reseed | current; Slice 66 |
| [Persona workspace topology in seeds](2026-08-persona-workspace-topology.md) | Three personas with separately owned workspaces in every seed | current |
| [Where §51's bearer tokens live](2026-08-agent-tokens-are-fixtures-not-records.md) | Tokens are fixtures beside the seeds, not a contract field | amended; Slice 83 derives a token; Slice 87 makes them local only |
| [Schema version 4 converts explicitly, retires version-3 receipts, and chains two named steps](2026-09-schema-version-4-conversion.md) | Frozen v2 → v3 and v3 → v4 steps; only v3 receipts retire | amended; Slice 66 |
| [Schema version 5 backfills durable Activity identity without changing history](2026-09-schema-version-5-conversion.md) | Validated v4 → v5 Activity-context backfill preserves operation history | amended; Slice 66 |
| [Schema version 6 converts Rich Text to Markdown and retires it](2026-10-schema-version-6-markdown-conversion.md) | Historical escape-everything v5 → v6 cutover; converter removed in Slice 66, Rich Text still refused on create and load | historical / amended; Slice 66 |

## Prototype host

| Entry | Settled | Status |
|---|---|---|
| [CORS on the host, not a dev-server proxy](2026-08-host-cors-over-dev-proxy.md) | The preflight is load-bearing; the host answers it | amended; local only (Slice 87) |
| [Stdio uses an environment token and reloads identity per call](2026-08-stdio-token-and-live-auth.md) | `CWM_MCP_TOKEN`; stdio re-reads the file every call | amended; Slice 54 enforces the concurrency rule; local only (Slice 87) |
| [Live updates reach the browser over HTTP, and not over stdio](2026-08-live-updates-are-http-only.md) | A stdio process owns a separate store | amended; Slice 54 refuses stdio while the host owns the file |
| [Latency and failure injection live in the client, not the host](2026-08-latency-and-failure-live-in-the-client.md) | The gateway injects; the host has no delay endpoint | current |
| [Hosted mode lifts §80's "production OAuth" for one origin](2026-12-hosted-mode-lifts-production-oauth.md) | `CWM_MODE=hosted`; WorkOS AuthKit as the authorization server; one owner; Render | current (Slice 87) |
| [Hosted agents connect to a per-connection address](2026-12-agents-connect-to-a-per-connection-url.md) | `/mcp/c/<id>`, the token's `aud` binds the connection; plain `/mcp` is local only | current (Slice 87) |
| [The hosted browser session is a signed cookie](2026-12-browser-session-is-a-signed-cookie.md) | HMAC-signed `cwm_session`, 30 days, same-origin writes | current (Slice 87) |
| [A connected agent writes the daily digest](2026-12-agents-write-the-daily-digest.md) | `write_daily_digest` behind "Write daily digest"; one per workspace; fresh for a rolling 24 hours; else the built-in summary and a hint | current (Slice 88, Open questions 1 and 2 (a)) |

## Web app

- [Verify the workstream Archive fallback in Slice 82.1](2026-11-check-workstream-archive-fallback.md) — Slice 82 Gate 3; verified in Slice 82.3 (partly stands, S3).

| Decision | What it decides | Status |
|---|---|---|
| [A page keeps one gutter: the workspace's](2026-12-pages-keep-one-gutter.md) | Home and the Archive page add no padding of their own; the workspace's (or a project track's) is the one gutter | current (Slice 81.1, Open question 2 (a); confirmed at Gate 2) |
| [Home's rows put the title on its own line, above the meta, at every width](2026-12-widget-rows-put-the-title-above-the-meta.md) | Widget rows stack title, meta and project; an activity row puts its words above its badge and time; rows with a control unchanged; amended 2026-12-04 (Slice 81.1): an Archive item stacks name, facts and restore control; below 40rem a row's tools sit under its title (Slice 81.1 real use) | current (the user's request at Slice 84 Gate 2; the Archive amendment on Slice 81.1's Open question 1 (a), confirmed at Gate 2) |
| [Dates read one way: day, short month and year](2026-12-dates-read-one-way.md) | "4 Sep 2026" and "24 Aug 2026, 15:32" from one helper, UTC, with the year always; distances and native date inputs excepted | *amended* 2026-12-07 (Slice 85.1 plan: the date-input exception ends with a day-first field) |
| [Revoking an agent is confirmed, and said to be permanent](2026-12-revoking-an-agent-is-confirmed-and-permanent.md) | Revoke opens a danger dialog that says it can’t be undone; a failure stays in it; a revoked card draws no grant; no Undo | current (Slice 83, Open question 4 (a)) |
| [Dialog actions end with the commit](2026-11-dialog-actions-end-with-the-commit.md) | One shared `.lift__actions` footer: Cancel, then the committing action last; Back keeps the start edge; inline forms excluded | current (Slice 82.2, Open question 4 (a)) |
| [Rows open their canonical owner](2026-10-rows-open-their-canonical-owner.md) | Shared row anatomy; title navigation outside the owner, selection inside; Preview stays contained | amended 2026-11-30 (Slice 82.1: `?task=` arrival marks and focuses the row; the drawer stays closed); 2026-12-07 (Slice 85.1: only overdue uses an accent edge) |
| [Archived pages are read-only, with a banner that restores in place](2026-11-archived-pages-are-read-only.md) | Outermost archived owner; absent canvas and section write controls; local, unsaved collapse (Q4 (a)); static Task List rows with no drawer (Q5 (a)); what stays in the header | current (Slice 79); amended (Slice 80: two banner sentences, status buttons absent on a marked project) |
| [A typed date saves once](2026-11-a-typed-date-saves-once.md) | The drawer's Due date commits on blur, Enter or a close, never per typed part; the picker saves at once; partial or out-of-range years are refused with a sentence; Project details refuses them at Save; no contract change | current (Slice 82.1) |
| [The digest's overdue line leads to the tasks](2026-11-digest-overdue-line-leads-to-the-tasks.md) | Up to five overdue tasks under the digest's prose, each linking to its owner section through `taskOwnerLink` (`shared/projects/task-link.ts`), naming the task since Slice 82.1, then a muted "and N more overdue" (Q1 (a)); web only | current (Slice 79); amended 2026-11-30 (Slice 82.1) |
| [A Task List shows its count in the frame header](2026-11-task-list-shows-its-count.md) | "N tasks" after the frame's name, reported only by `summary: true` types (NG0303); none while loading, failed, empty or collapsed; the drag hint covers quick-add | current (Slice 79) |
| [An empty workspace offers the first project](2026-11-empty-workspace-offers-the-first-project.md) | First run above the widgets (Q3 (a)), said only after a read answered; `SHELL_COMMANDS` and the one creation form; the sidebar's archived-only "No active projects." | current (Slice 79); stays as written in Slice 81; *amended* 2026-12-07 (the widgets wait for the first project; built in Slice 85.1) |
| [A toast says one short message; a longer reason opens from "View details"](2026-11-toasts-say-it-short-with-view-details.md) | Short message only; `reason`, `lines` and a raw `detail` open in a modal view from View details, focus in and back, Escape closes the view; "Couldn’t undo." refusals; announcement keeps the full text (Slice 79 Q9, user decision) | current (Slice 79; amended Slice 82.3: one quote level, no ids; restore counts and page refusals under View details; amended 2026-12-07, Slice 85.1: the corner on desktop, one row on a phone; amended 2026-12-12, Slice 85.4 RT: the narrow toast's actions wrap under a whole-word message, and step 6: a message that scrolls is a tab stop) |

- [Lifts use the browser's top layer](2026-10-lifts-use-the-top-layer.md) — current; Slice 73 native modes and one transient lift; *amended* 2026-12-07 (Slice 85.1: a light dismiss never acts beneath, one Tab rule, the narrow More menu).
- [Route focus lands lost focus after user navigation](2026-10-route-focus-lands-lost-focus.md) — current; Slice 73 bounded heading/main landing; amended in Slice 81 (column hand-off gone; the header `h1` is the landing, Skip to content).
- [Focus after a successful Try again goes to the recovered region's heading](2026-11-focus-after-try-again-goes-to-the-heading.md) — current; Slice 78 Open question 11 (user decision, 2026-11-01).
- [More is a menu with a single-commit details dialog](2026-10-more-is-a-menu-with-a-details-dialog.md) — current; Slice 73 status radios and one details PATCH.

| Entry | Settled | Status |
|---|---|---|
| [The redesign follows direction B, Depth, held to the eight principles and the glass constraints](2026-10-frosted-glass-depth-direction.md) | Depth aesthetic; principles and AA win where they conflict; blur budget settled by a spike | current (built in Slice 81) |
| [Depth blurs panes and leaves translucent sheets unblurred](2026-10-depth-blur-budget.md) | V2 chosen after the 90-run spike; pane blur, no per-sheet blur | current (Slice 71 checkpoint) |
| [The theme follows the device preference, and an explicit choice persists](2026-10-theme-follows-device-and-persists.md) | prefers-color-scheme by default; explicit choice in localStorage; Match device in Settings and panel; no persona seeding | amended (Slice 71) |
| [The accent stays orange in dark and blue in light](2026-10-accents-stay-split-per-theme.md) | Split accents kept; state cues by shape (principle 4) | current (built in Slice 81) |
| [Navigation condenses into one tree](2026-10-one-navigation-tree.md) | One hierarchy with root pages and workstreams; one current marker; shell-layer slice | current (built in Slice 81; amended Slice 82.3: phone Details on the path row; *amended* 2026-12-07: the phone facts line, history row and tree action words; *amended* 2026-12-12 (Slice 85.4 RP): Calendar and Search listed only once built, and a place the tree does not hold marks no item current; *amended* 2026-12-30 (Calva chunk 1): no disclosure buttons, selection opens and closes, and the path ends at the active section) |
| [The navigation tree reads project place from a context the project route publishes](2026-11-navigation-reads-project-place-from-a-context.md) | `NavigationContext` keyed, not cleared; handlers, not signals; `nestedProjects` off hides work under roots | current (Slice 81); amended at step 6: the project shell registers handlers |
| [Titles name the place most specific first, the h1 names the current page, and a skip link leads into main](2026-11-document-titles-and-skip-link.md) | "Todos · Home renovation · Canvas Work Manager"; header `h1` names the page (§26 corrected); Skip to content; one `main` | current (Slice 81, Q6 (a), (i)) |
| [A root's first page is named by its project, never "Home"](2026-11-a-root-first-page-is-named-by-its-project.md) | No Home row; notices, origin paths, restore toasts, shortcut sources and page settings use the project's name | current (Slice 81, Q5 (d); amended Slice 82.3) |
| [Add workstream defaults to the open workstream, and adding a task does not open its details](2026-10-creation-defaults-follow-the-open-work.md) | Parent = open workstream; add keeps focus in the field | amended; task-add selection implemented in Slice 73; workstream default and opening implemented in Slice 81 |
| [A new workstream opens, and its toast's Undo returns to the parent](2026-11-undoing-a-new-workstream-returns-to-its-parent.md) | Create → refresh → navigate → focus; "Created Pantry under Kitchen."; a committed toast Undo pushes to the parent with "Open Pantry to redo" | current (Slice 81, Q13 (b)) |
| [Below 48rem the global sidebar is a modal drawer, and a chosen link hands focus to what it opened](2026-09-phone-navigation-drawer.md) | Phone drawer semantics, focus after route choice and resize, project-column re-collapse, task details breakpoint | amended; Slice 73 replaces task-detail stacking with lifts; Slice 81 deletes the project column and its hand-off, and the drawer has no visible Close; *amended* 2026-12-07 (Slice 85.1: the phone header's four rows) |
| [Task Delete names its existing recovery routes](2026-09-task-delete-recovery-feedback.md) | Committed Task List and Todos Delete show archive status and point to root Archive and the owner's header history | amended; feedback at the point of action (Slice 70 Gate 1) |
| [Descendant rows link to their owner's existing header history](2026-09-descendant-history-discovery.md) | Root Todos and Archive offer a named owner route to the existing header; focus and actor scope stay there | current (Slice 56) |
| [Direct canvas editing is the next development direction](2026-09-direct-canvas-editing-direction.md) | Approved direction, implemented in Slice 27 | implemented in Slice 27 |
| [Canvas chrome is revealed in place, not gated by an editing mode](2026-09-canvas-chrome-is-revealed-not-moded.md) | Contextual reveal, keyboard and touch behavior, optimistic resize; pending shortcut writes, complete-order movement guards and browser-review reveal and handle fixes, slider handle and script-fitted Rich Text amended | amended; at-rest emphasis reopened (Slice 70 Gate 1) |
| [Add a section offers Section or Shortcut as a visible choice](2026-12-add-a-section-offers-a-shortcut-choice.md) | A "What to add" pressed pair and a help line; focus stays on the pressed button; Back lands on the type select | current (Slice 82.3, R6; Gate 1 W4-016) |
| [A recovery route is offered only when it leads somewhere](2026-09-recovery-routes-name-what-is-actually-there.md) | Archive offered on the removal's own verdict, Archive rows state the append | amended (Slice 35 removes `supersededBy`; Slice 41 moves Open Archive to the recovery notice; Slice 44 adds Settings recovery) |
| [The project header offers Undo and Redo of the displayed project's history, and nothing else does](2026-09-project-header-history-controls.md) | Displayed-project scope, per-step `blockedBy`, header-only action surface, cross-owner guidance, frames reconcile content, archive stays on the project | amended; Slice 42 adds creator recovery at an absent project's URL; Slice 81 keeps phone history on the name row; Slice 82.3 puts Details before it on the path row; Slice 81.1 gives the phone name its own row (Gate 2); *amended* 2026-12-07 (Slice 85.1: labelled Undo and Redo, their own row on a phone); *amended* 2026-12-12 (Slice 85.4 RU: the phone label wraps between words, never cut; step 6: Redo capped at the row) |
| [The gateway interface grows with its implementations](2026-08-gateway-surface-grows-with-implementations.md) | No stubbed gateway members | current |
| [A theme change lasts the session, not the persona](2026-08-theme-selection-is-session-only.md) | `ThemeService` owns `data-theme`; nothing persists it | superseded (Slice 70 Gate 1) |
| [How live reconnects recover derived project views](2026-08-live-recovery-invalidates-derived-views.md) | Reconnect invalidates derived reads quietly | current |
| [The activity feed composes its line; `summary` stays a log line](2026-08-activity-feed-composes-from-parts.md) | The feed renders live names or captured historical fallback labels | amended; Slice 36 handles removed targets; Slice 42 uses a captured project-target label only for that absent project; Slice 84 renders the summary for section, page and shortcut events and says a task removal as Removed |
| [The dashboard splits layout from content](2026-08-dashboard-layout-and-content-split.md) | Widgets from `IdentityProvider`, content from one read | current; *amended* 2026-12-07 (Slice 85.1: a row's last tile fills the row) |
| [Where dashboard widgets live](2026-08-dashboard-widget-ownership.md) | One folder per widget, one registry line | current |
| [Flow and grid both remain prototype layout candidates](2026-08-flow-vs-grid-layout-experiment.md) | Both modes persist per project; no freeform canvas | open experiment; *amended* 2026-12-14 (Slice 85.5: switched from a picker on the canvas) |
| [The layout switch is a picker on the canvas, not a development-panel control](2026-12-layout-picker-on-the-canvas.md) | Two `aria-pressed` icon buttons at the canvas's top right; absent below 48rem and with the flag off; disabled with its reason when read-only; last write wins; the panel's control deleted; §28 corrected | current (Slice 85.5, Open questions 1–4, 7, 8 (a)) |
| [Canvas motion: View Transitions for one's own discrete changes, FLIP for the rest](2026-12-canvas-motion.md) | `CanvasMotion` and the canvas's state-keyed entry: one's own switch, moves, Width and keyboard resize steps (and their Undo and Redo) in a View Transition; changes from elsewhere by FLIP; gestures' results at once; nothing moves under reduced motion; durations are tokens | current (Slice 85.5, step 5; Open question 6 (a)) |
| [View Mode shows work; Edit Layout Mode shows canvas chrome](2026-08-view-mode-section-chrome.md) | Earlier mode-based visibility rules | superseded |
| [The project header's Quick Add adds a section](2026-08-project-header-quick-add.md) | Quick Add's former meaning and placement | amended |
| [The smallest surface that makes §81's project verbs demonstrable](2026-08-project-create-edit-archive-surface.md) | Sidebar create; More menu for rename, status, date, archive | amended; Slice 39 records each edit in history; Slice 41 keeps the archived project on screen; Slice 42 records create and keeps its recovery at the project URL; Slice 61 retires the inline-task-edit comparison; Slice 73 replaces edit forms with a menu and details dialog |
| [Task checkboxes reopen and task titles select](2026-09-task-checkbox-reopen-and-selection.md) | Reopen to todo on both task surfaces; idempotent selection, drawer title editing, focus and pointer guards | amended; Slice 73 moves focus into native details lifts; 2026-12-07: the drawer edits description and status, and a non-modal drawer draws no scrim; the title is underlined at rest (Slice 85.1) |
| [§4's *Agent Modified* task row has no data behind it](2026-08-agent-modified-has-no-data-behind-it.md) | Six of seven `TaskRow` variants; the seventh is a §58 question | current |
| [Where the project navigation column lives, and what moved with it](2026-09-where-the-project-navigation-column-lives.md) | In the projects feature; height and recovery entry amended in Slice 27 | amended; reopened by one navigation tree (Slice 70 Gate 1); column deleted in Slice 81 |
| [Optional page management lives in project navigation](2026-09-optional-page-management-lives-in-project-navigation.md) | The page toggles sit in the navigation column | amended; moves with one navigation tree (Slice 70 Gate 1); opens from the pencil and More (Slice 81); Done and no canvas jump (Slice 85.1) |
| [The development panel is an overlay and a route, sharing one control set](2026-08-development-panel-surface.md) | `DevPanelControls` is the one implementation of every control | amended; Slice 62 defers controls inside the eager modal |
| [What §46's Agent Connection control is](2026-08-agent-connection-panel-control-is-a-roster.md) | A read-only roster with copyable tokens | amended; Slice 83 lists every connection |
| [The Design Lab is a route with live knobs, not a third theme](2026-08-design-lab-tokens-are-session-knobs.md) | Seven inline custom properties, session-only | extended; glass and motion knobs (Slice 70 Gate 1) |

| [Breakpoints live beside the design tokens](2026-10-breakpoints-beside-the-tokens.md) | CSS-free Sass thresholds and checked TS agreement | current (Slice 71) |
| [Control primitives are global classes over native elements](2026-10-control-primitives-are-global-classes.md) | `_controls.scss` classes; components position, never paint, a control | current (Slice 72 planning) |
| [App-owned icons are one monochrome SVG set; user emoji stay content](2026-10-app-icons-are-one-svg-set.md) | Registry marks become `IconName`s; project and workstream emoji and their fallbacks stay | current (Slice 72 planning) |
| [Ghost buttons have a faint edge at rest](2026-10-ghost-buttons-have-a-faint-resting-edge.md) | `.button--ghost` takes `--control-ghost-edge`; icon buttons and tools stay borderless; a named exception to principle 2 | current (Slice 72.1) |

## Testing

| Entry | Settled | Status |
|---|---|---|
| [The end-to-end suite starts its own servers and writes its own data file](2026-08-e2e-owns-its-servers-and-its-data.md) | Playwright owns both processes and `.prototype/e2e-data.json` | current |
| [Storybook runs on the Vite framework, not the webpack one](2026-08-storybook-runs-on-the-vite-framework.md) | `@storybook/angular-vite`, zoneless, `@angular/build` | current |
| [Web specs start from empty browser storage](2026-09-web-specs-start-with-empty-storage.md) | One `setupFiles` hook clears both storages before every web test; `isolate` stays off | current |


## Workspace changes in Slice 89

- [Named pages in one project tree](2026-12-named-project-pages.md)
- [Account, appearance and explicit sign-in](2026-12-workspace-account-access.md)
