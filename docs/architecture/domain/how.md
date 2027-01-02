# How the domain works

[`restoreEligibility`](../../api/miscellaneous/variables.html#restoreEligibility) checks archived
ancestors and owner containers for the two projections. [`ArchivedProjectsService`](../../api/classes/ArchivedProjectsService.html)
requires `projects.read`, queries the actor's workspace and returns archived roots or children
whose ancestors are live. `ProjectArchiveService` applies content recovery and structural readiness
before returning a root's archived items. Each canonical Restore validates again during its write.

## Runtime flow

1. A caller — a host route, an MCP tool, or a test — constructs an `ActorContext`
   (`{ workspaceId, userId }`, plus `connectionId` and `permissions` for an agent) and
   calls a public service method with it. The domain trusts the pair it is handed.
2. The method asserts its grant with `assertPermitted` (agents only; a user actor passes),
   then opens a unit of work through the `UnitOfWork` interface.
3. Inside the unit it reads through repository interfaces, applies the rule, writes, and
   records an `ActivityEvent` through `ActivityService.record`, which also hands a
   `LivePublication` to the `LiveEventPublisher` — held by the store until commit.
4. On commit the store validates the whole document and persists it; on any throw the
   provisional state is discarded and the caller sees one of the three errors.
5. A supported section, task, reflection, shortcut, optional-page or project write applies its normalized change, records one typed
   action through `OperationRecorder.record`, and returns a receipt from the same unit; automatic
   container resolution joins the row action instead of recording a separate section action. The recorder finds or creates the actor's history
   for the subject's project, appends the action (discarding the redo branch), prunes by expiry and
   the 50-action cap, and returns the receipt at the new revision. Removal archives each live owned
   row with `archivedWithSectionId`, leaves independently archived rows unchanged, bumps
   `archiveGeneration` and decides whether recovery or an integrity reference requires
   retention; Archive Restore renumbers the combined order before capturing its appended placement,
   so a hand-edited sparse page still appends, and leaves `archiveGeneration` alone. A move — of a
   section or of a placement — compares the combined index before writing, so a clamped no-op
   normalizes nothing and records nothing. Receipts never carry payload data. `OperationHistoryService.transition` later runs one
   step in one unit of its own: find the caller's history (not found otherwise), compare the
   stored action family grant before disclosing revision or conflicts, select the next action in that direction, check expiry and archived ancestors (for a project archive's Undo, a reactivation's Redo or an archived-throughout edit, ancestors only — the subject's own status is exempt), run the
   family's revert or reapply function (conflicts collected before any write), flip the action's
   state, move the cursor, record one `*_undone` or `*_redone` event. A permanent conflict instead
   commits only a retirement and refuses after the unit resolves. A repeated removal can read back
   only the exact actor's applied, unexpired removal through `outstandingRemovalFor`, without
   writing.
6. Derived read services skip step 3's writes: they read the repositories, scope by the
   actor's visible projects, drop archived projects by their own `status`, and compute.

`SectionService.update` passes its normalized changed fields and before/after section to
`sectionUpdateLabel` when it records the action. A lone title, config prose, collapse or width
change gets a specific stored label; combined and other config changes keep general wording.
History summaries reuse the stored label through either transition and after reload. The separate
Activity summary still uses its existing verb. A config edit is prose only when the type declares
`config` recovery and its `proseKey` is the sole changed config key. The key chooses the noun:
`markdown` says `Markdown`, and any other prose key falls back to `prose`. Labels stored before
version 6 keep their Rich Text wording. The domain reads no Markdown or HTML syntax.

`projectWriteLabel` and the project activity summary say `Restored "X"` (with the group's size) for a
reactivation, the word every toast uses (Slice 82.3); the operation type stays `project.reactivate`. The
project refusals say restore too: `assertProjectWritable` answers "is archived; restore it first", or for work
archived with its owner "was archived with X; restore X to bring it back" (work under an archived project is always
archived itself since Slice 82.4); its marked message stays ids only, since a `tasks.write` agent need not
hold `projects.read`. `ProjectService.update`'s marked refusal, on the `restore_project` path, names both projects
by name and id, and the archive refusal says "still has live workstreams".

`SectionService.add` refuses a retired type (`isRetiredSectionType` from contracts — today
`rich-text` and `sub-projects`) with a `DomainRuleError` after the actor and grant checks and before any lookup, so
browser, HTTP and MCP get the same refusal and it confirms nothing about the project
([decision](../../decisions/2026-10-schema-version-6-markdown-conversion.md)).
Replacement guidance comes from `retiredSectionReplacement`: Markdown for Rich Text and creating
a workstream under the project for Sub-Projects.

`add` and `update` also refuse a config that does not fit its type (`sectionConfigRefusal` from
contracts). Today only Markdown is checked, and it takes `{}` or exactly `{ markdown }`. `add`
checks right after the retired-type refusal. `update` checks after the not-found, archived-section
and archived-project refusals, whenever a config is sent, including one equal to what is stored.
A conditional `update` can carry a `configGuard` with observed source and identity
(section, owner/page, creation timestamp and removal generation). The service checks it in
the same serialized unit after permission/live/writable checks and before mutation/history;
a guard with no config is refused, or a mismatch returns typed `section_config_changed`
details. A rename, collapse or width change does not invalidate the source guard. It is not
persisted and old unguarded calls keep the existing semantics.
Undo, Redo, Restore and Duplicate reproduce existing state and are not checked
([decision](../../decisions/2026-10-section-config-validated-on-write.md)).

## Key symbols

| Symbol | Kind | Role | Reference |
|---|---|---|---|
| `ActorContext` | type | Who acts; the agent variant carries grants | [API](../../api/miscellaneous/typealiases.html#ActorContext) |
| `assertPermitted` | function | Throws `PermissionDeniedError` naming the missing grant | [API](../../api/miscellaneous/variables.html#assertPermitted) |
| `Clock` | interface | `now()`; the only source of time | [API](../../api/interfaces/Clock.html) |
| `SimulatedClock` | class | Host clock: real time plus a settable offset | [API](../../api/classes/SimulatedClock.html) |
| `PrototypeClock` | class | Frozen clock for tests | [API](../../api/classes/PrototypeClock.html) |
| `DomainRuleError` | class | A refused operation; optional typed `details` | [API](../../api/classes/DomainRuleError.html) |
| `EntityNotFoundError` | class | An id that does not resolve for this actor | [API](../../api/classes/EntityNotFoundError.html) |
| `PermissionDeniedError` | class | A missing grant | [API](../../api/classes/PermissionDeniedError.html) |
| `ActivityService` | class | Records events and publishes live frames | [API](../../api/classes/ActivityService.html) |
| `ProjectService` | class | Project rules | [API](../../api/classes/ProjectService.html) |
| `ProjectPageService` | class | Page listing and optional-page toggles, each changed toggle recorded in the owning root's history | [API](../../api/classes/ProjectPageService.html) |
| `SectionService` | class | Section lifecycle and container resolution; explicit add/update/move and removal return typed Undo results | [API](../../api/classes/SectionService.html) |
| `OperationRecorder` | interface | Records one history action and recovers a still-outstanding removal receipt inside the caller's unit | [API](../../api/interfaces/OperationRecorder.html) |
| `RepositoryOperationRecorder` | class | Finds or creates the actor's history, appends, discards the redo branch, prunes, returns the receipt | [API](../../api/classes/RepositoryOperationRecorder.html) |
| `shortcutWriteLabel`, `projectWriteLabel` | functions | History labels receiving the shortcut's display name and naming the project edit | [API](../../api/miscellaneous/variables.html#shortcutWriteLabel) |
| `sectionUpdateLabel` | function | Captures an update's history wording from its normalized field footprint | [API](../../api/miscellaneous/variables.html#sectionUpdateLabel) |
| `OperationHistoryService` | class | The caller's summary under `projects.read`; one transition under its stored family’s write grant | [API](../../api/classes/OperationHistoryService.html) |
| `captureTaskAdd`, `revertTaskAdd`, `reapplyTaskAdd` | functions | Representative task capture and both-direction row executors; update/archive/restore follow the same seam | [API](../../api/miscellaneous/variables.html#captureTaskAdd) |
| `captureReflectionAdd`, `revertReflectionAdd`, `reapplyReflectionAdd` | functions | Representative reflection capture and both-direction row executors | [API](../../api/miscellaneous/variables.html#captureReflectionAdd) |
| `nextOperationAction`, `recordOperationAction`, `transitionOperationHistory`, `retireOperationAction`, `pruneOperationHistory` | functions | The pure cursor state machine | [API](../../api/miscellaneous/variables.html#nextOperationAction) |
| `SectionShortcutService` | class | Shortcut placements on a canonical page (Home or Work) | [API](../../api/classes/SectionShortcutService.html) |
| `TaskService` | class | Task lifecycle | [API](../../api/classes/TaskService.html) |
| `ReflectionService` | class | Reflection lifecycle | [API](../../api/classes/ReflectionService.html) |
| `AgentConnectionService` | class | Create (Slice 83), permissions, revocation, `lastUsedAt` | [API](../../api/classes/AgentConnectionService.html) |
| `DashboardService` | class | §24's derived read | [API](../../api/classes/DashboardService.html) |
| `DailyDigestService` | class | An agent writes the workspace's one digest (Slice 88) | [API](../../api/classes/DailyDigestService.html) |
| `AGENT_DIGEST_TTL_MS` | const | How long an agent's digest wins on Home: a rolling 24 hours | [API](../../api/miscellaneous/variables.html#AGENT_DIGEST_TTL_MS) |
| `ProgressService` | class | §39's three formulas | [API](../../api/classes/ProgressService.html) |
| `progressOf` | function | §39's arithmetic, pure: the project header and Home's Active Projects quote it (Slice 85.2 R14) | [API](../../api/miscellaneous/variables.html#progressOf) |
| `TimelineService` | class | §38's derived ranges | [API](../../api/classes/TimelineService.html) |
| `taskOrigin` | function | Pure canonical task container and root-first owner path for derived reads | [API](../../api/miscellaneous/variables.html#taskOrigin) |
| `WorkspaceService` | class | Search and upcoming work under one grant | [API](../../api/classes/WorkspaceService.html) |
| `ProjectTodosService` | class | Root-wide chronology | [API](../../api/classes/ProjectTodosService.html) |
| `ProjectArchiveService` | class | Root-wide archive projection; section entries filtered and annotated by the internal pure `sectionRecoveryOf` | [API](../../api/classes/ProjectArchiveService.html) |
| `ArchivedProjectsService` | class | Workspace-scoped ready project recovery under `projects.read` | [API](../../api/classes/ArchivedProjectsService.html) |
| `restoreEligibility` | function | Shared structural readiness for Archive and workspace recovery reads | [API](../../api/miscellaneous/variables.html#restoreEligibility) |
| `ProjectJournalService` | class | Root-wide reflection feed and completed-work picker | [API](../../api/classes/ProjectJournalService.html) |
| `AIProvider` | interface | §42's two methods | [API](../../api/interfaces/AIProvider.html) |
| `PrototypeAIProvider` | class | §43's deterministic composer | [API](../../api/classes/PrototypeAIProvider.html) |
| `LiveEventPublisher` | interface | The port the host's hub implements | [API](../../api/interfaces/LiveEventPublisher.html) |

## Dependencies

`taskOrigin` resolves a task against canonical projects, sections and pages without reading a
repository or a clock. Todos, dashboard, upcoming work and Timeline use the same resolution.
Base pages retain task origins and dated tasks on both ancestor and local timelines. Until
promotion, they contribute no project row to Timeline or Active Projects and no deadline
or project count to the generated digest, even when restored as Active.
Dashboard and upcoming work omit unresolved tasks before selecting buckets or counting their
digest; every returned task therefore has a usable origin. `DashboardService` catches only the
`AIProvider` digest rejection, answering `dailyDigest: null` with no reason; a repository failure
still rejects the read. Before the provider, it reads the workspace's `DailyDigestRepository` row
and, when it is younger than `AGENT_DIGEST_TTL_MS`, answers it with `source: 'agent'` and the
author from `AgentConnectionRepository` (revoked connections still name it), without calling
the provider (Slice 88). An Active Projects percentage is the project's own: `progressOf` over every
live task of the project (the set `ProgressService` reads), with its `formula`; only the open and
completed counts keep to routable tasks (Slice 85.2 R14). Dashboard project breadcrumbs contain
ancestors only, root first. Timeline task links name the section, workstream links name the Work
canvas, and project and milestone rows have no link. These services depend directly on section
and page repository interfaces; their asserted grants remain `workspace.read` for dashboard and
upcoming work, and `projects.read` for Timeline. The workspace aggregate now includes page and
section identity. Shortcut discovery likewise returns the canonical section, including config,
under `projects.read`, while owned rows are read separately by the viewer's content component.

**Depends on**

- [contracts](../contracts/overview.md) — every entity, input and read-model schema.
- [repositories](../repositories/overview.md) — the **interfaces** only: `UnitOfWork`,
  the `*Repository` interfaces, and nothing named `Json*` or `DataStore`. The allowlist in
  `scripts/check-package-imports.mjs` is the definition of "only".

**Depended on by**

- [mcp-tools](../mcp-tools/overview.md) — every tool calls a service.
- [prototype-host](../prototype-host/overview.md) — `createApi` wires the services;
  routes call them; the authenticator builds actors for them.
- Tests in `packages/mcp-tools` and `apps/prototype-host` construct services over an
  `InMemoryDataStore` seeded from `@cwm/prototype-data`.

## Invariants and lints

- **Imports:** only `@cwm/contracts` and repository interfaces —
  `pnpm --filter @cwm/domain lint` runs `check-package-imports.mjs`; `import-lint.test.ts`
  proves the lint itself catches the three bypasses it was rewritten for.
- **Time:** no `new Date()` outside `clock.ts` — `scripts/check-no-direct-date.mjs` and
  `time-lint.test.ts`.
- **Every public method asserts its grant**, and success is tested under the *minimal*
  grant — the MCP contract suite runs each tool with exactly `tool.permission` and
  `additionalPermissions`, which is what proves a grant sufficient, not only necessary.
- **The service graph is acyclic**: `TaskService` and `ReflectionService` compose
  `SectionService` for container resolution; writing services compose `ActivityService`
  for event recording; the section, shortcut, task, reflection, page and project services record supported
  writes through an `OperationRecorder` (an interface over two repositories that never opens a unit).
  `OperationHistoryService` composes only `ActivityService` — no section, shortcut, task, reflection
  or page service — and shares the payloads with those writes through function modules
  (`operation-execution.ts`, `owned-rows.ts`, `section-removal-undo.ts`, `section-edit-undo.ts`,
  `section-restore-history.ts`, `shortcut-history.ts`, `page-history.ts`, `project-history.ts`, `task-history.ts`,
  `reflection-history.ts`, `page-placements.ts`, `project-visibility.ts`).
  `SectionShortcutService`, `ProjectPageService` and `ProjectService` hold an
  `OperationRecorder` for the same reason `SectionService` does, and `shortcut-history.ts`,
  `page-history.ts` and `project-history.ts` each declare their own narrower repository type — no task
  or reflection repository, and for an existing-project inverse only the project repository written.
  `ProjectAddHistoryRepositories` extends that narrow read shape for `project.add` preflight with
  task, reflection, milestone and history reads; the creation executor removes only the project and
  canonical page. A page's dependency preflight stops at the **section** level for that reason: §27's
  ownership chain runs `project → page → section → row`, so a page with no section has no row. A new edge is an AGENTS.md boundary
  change and needs saying so.
- **Neither direction overwrites a later write.** Each executor compares the state the *other*
  direction left: a removal's section archive state, page and `archiveGeneration`, each recorded
  row's section, parent and archive markers, and unrecorded dependents; an update's recorded fields
  (`after` for Undo, `before` for Redo); a move's surviving recorded neighbours, never its index; an
  add's substance and references; a Restore's archived marker, generation and recorded rows, plus
  any live row Undo would hide or newly marked row Redo would absorb; a placement's page, source and
  substantive fields, with a source **content** edit deliberately not a conflict. A task update
  also checks its row's current section and, when it differs, the recorded target section: an
  archived one is `archived-subject` with restore guidance, listed once after the row's own
  conflicts, current first. A missing or archived target is listed alongside a structural conflict
  rather than hidden by it
  ([decision](../../decisions/2026-09-task-history-under-archived-sections.md)). Entering `done`
  on an archived task adds a task conflict after field and structural conflicts, before sections;
  a section-cascaded row gets only the section conflict, while an independently archived row may
  need both Restores ([decision](../../decisions/2026-09-archived-task-completion-history.md)).
  Ordinary subtask reparent checks an inherited destination section before its page, including
  when both rows are archived ([decision](../../decisions/2026-09-task-reparent-archived-section.md)). Any difference
  refuses with `history_conflict` before a write,
  and untouched fields and disjoint edits survive. Only the next action is ever executable, so a
  caller's own later change is `history_not_next`, not a conflict. Redo replays captured values
  verbatim and stamps only `updatedAt`. The permanently unsatisfiable conflicts retire the action
  ([decision](../../decisions/2026-09-operation-history-retired-actions.md)). Every refusal message
  starts with its reason token (`history_conflict: …`), because MCP carries message text only.
  The shared conflict formatter, `conflictListText` in `operation-execution.ts`, appends words from
  each typed `nextStep` and suppresses retry advice for a retiring list
  ([decision](../../decisions/2026-09-mcp-history-conflict-guidance.md)); `refuseOnConflicts` uses it
  for every executor.
- **A project step is reversed under today's tree.** `project-history.ts` compares every recorded
  field against the value the other direction left (a parent mismatch reads `reparented`), then
  re-runs `ProjectService.update`'s rules for the resulting change: a destination parent in the
  workspace, not beneath the subject and with no archived ancestry (`archive-state-changed` names the
  archived one); `planBringBack` or `planTakeDown` for the action's recorded group, all or nothing
  (Slice 80: no live workstream unrecorded when the direction archives, `new-dependent`; a group
  that no longer matches, `field-changed`; a recorded workstream that no longer exists is skipped); no manual formula
  without its value; and, for a move to another root, no placement with exactly one end — its
  canvas or its source — in the subject's subtree (`shortcut-reference`): since Slice 65 a
  workstream's Work canvas can hold placements, so both ends count, and a placement with both ends
  inside travels with the subtree. Commit-time integrity would reject a split one otherwise.
  `ProjectHistoryRepositories` therefore also reads pages, sections and placements, and writes only
  projects. That last check is one exported function, `shortcutsCarriedAcrossRoots`, which
  `ProjectService.update` runs too: after the parent is known usable and before `commit` (afterwards
  both roots read the same and it would pass), a forward move refuses with a `DomainRuleError` naming
  each placement to remove, so the host answers 409 rather than a 500 from integrity. It returns
  `CarriedShortcut`s — each placement with the page and source section it read, and their projects —
  and `carriedShortcutsSentence` turns them into the one sentence both paths use: every id, the first
  three described by page and source (Slice 68). The history executor still emits one typed
  `shortcut-reference` conflict per placement, unchanged; its text puts the sentence in place of their
  generic entries and lists any other conflict after it with `conflictListText`. `ProjectService`
  reads `SectionRepository` and `SectionShortcutRepository` for it — repositories, not a new service
  edge ([decision](../../decisions/2026-09-forward-reparent-refuses-cross-root-shortcut.md)). `completedAt` is written back verbatim. The archived-subject exception lives
  only in `OperationHistoryService.transitionBlocker` and only for the three steps
  `mayRunWhileSubjectArchived` names, and only for the project the history belongs to
  ([decision](../../decisions/2026-09-project-update-operation-history.md)).
- **Creation has a distinct absence lifecycle.** `project.add` captures the project and canonical
  page. Before Undo records Activity, its read-only preflight checks exact state, every project
  dependency and permanent other-actor histories; then one unit records `project.creation_undone`
  and removes both records. Redo restores the same ids and `createdAt` values, with `updatedAt`
  stamped at the new write time. Only the creator can read the summary while
  the project is absent; its Activity and history anchors are validated independently by the
  repository ([decision](../../decisions/2026-09-project-creation-history.md)).
- **A removal refusal does not disclose a deleted id.** For a missing section, `SectionService`
  consults `outstandingRemovalFor` only after `projects.write` and workspace visibility checks,
  and only across the exact actor's own histories; it returns a receipt only when that actor's
  newest action for the section is an applied, unexpired removal whose generation is still the
  section's.
- **A history's order is its cursor and orders, never a timestamp.** Timestamps can repeat or go
  backwards under the settable clock, and ids are random; `revision` advances on every committed
  history mutation and never on pruning
  ([decision](../../decisions/2026-09-operation-history-retention.md)).
- **Every state change records exactly one event** through `ActivityService.record`; a
  no-op write records nothing and therefore announces nothing. The service captures and validates
  target label and owning project/root before a row can be removed, then resolves current names
  when the target remains and captured names when it does not.
- **New section removals cascade live rows; stored history preserves its old executor.**
  `SectionService.remove` has no policy or target input: it archives only live owned rows with
  the section, and preserves independently archived rows and their markers. Ordinary task moves
  use `TaskService.update` and have their own receipts. `section-removal-undo.ts` retains the
  reassign branch solely for historical actions already stored with that policy. After settlement,
  `sectionRecoveryOf` decides whether
  content must remain recoverable. Canonical task/reflection references and shortcut sources
  independently prevent deletion. New disposable sections with no such reference are deleted;
  historical tombstones are never purged. Archive projects retained content only and never
  decides deletion eligibility by itself. For `config` recovery it reads the capability's
  declared `proseKey`: an empty config or blank string holds nothing; a sole non-blank string
  is recoverable config; any extra, foreign or non-string value is kept as unknown content.
- **Section and shortcut creation positions** are optional zero-based indexes in the page's
  combined placement order. Each service resolves and validates its target (and, for a shortcut,
  its source) before insertion, clamps a position past the end, inserts and calls
  `renumberPlacements` within the same unit of work, then records only the creation event.
  Without a position it appends. Refused writes leave sibling positions untouched.
- **Renumbering is not editing.** `renumberPlacements` changes `updatedAt` only on the
  placement a move names as its subject; siblings shifted by an insert, move or removal keep
  the `updatedAt` of their last real edit. Undo's restore uses the same rule: only the restored
  section's `updatedAt` moves. Its index comes from `resolveRestoreIndex` — after the surviving
  previous neighbour, else before the next, else the clamped original index.
- **Reads drop archived work by its own `status`.** No live project sits under an archived one: a
  group archive takes the whole live subtree, and since Slice 82.4 the integrity check refuses the
  state at commit and a load repairs it. So no read walks ancestors to hide work, and a write guard
  reads the project or parent it names. Only `findHighestWriteBlocker` walks, to name the
  *highest* archived project for history's `blockedBy`.
- **An archived root's Todos and journal answer a count, not rows** (Slice 79). Each runs its
  ordinary derivation over `asRestored(projects, rootId)` — the same records with the root read as
  live, in memory — and answers `items: []` with `hiddenItemCount`. Do not count by hand: the view
  is what keeps the count equal to what a restore would show.

## Commands

```bash
pnpm --filter @cwm/domain test    # vitest over InMemoryDataStore
pnpm --filter @cwm/domain lint    # tsc, the date lint, the import allowlist
```

## Changing it

- **A new rule:** write the failing test in the service's `*.test.ts` first, using
  `test/test-support.ts` to build a store, a clock and an actor. Put the rule in the
  service that owns the entity; if a second service needs it, prefer a pure function in a
  shared file (the `project-visibility.ts` pattern) over a new service edge.
- **A new operation:** assert the grant; open the unit of work; look the target up with
  the service's private unchecked lookup, not `get` (or a `tasks.write`-only agent cannot
  use it); record one event with the verb §57's feed should show.
- **A new derived read:** its own service, repository reads only, every grant it returns
  asserted up front, canonical records in the result. Copy `ProjectTodosService`.
- **The trap:** `ActorContext` is trusted. HTTP callers cannot forge it, but an in-process
  caller can; a mismatched workspace is caught only at commit by document integrity.

Slice 89 uses the existing project unit of work for named pages. Promotion clears the
child's basePage marker in place after a live-page check. The same canvas and task owners
survive Undo and Redo. Todos includes the tasks on a base page but skips the page itself.
