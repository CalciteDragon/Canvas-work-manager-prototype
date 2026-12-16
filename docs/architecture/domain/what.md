# What the domain is made of

`src/restore-eligibility.ts` is a pure structural predicate over current projects, sections and
tasks. `src/project-archive-service.ts` applies it inside one root; `src/archived-projects-service.ts`
uses the project predicate for a workspace list. These are derived reads over canonical records,
not a stored Archive collection.

## Structure

```mermaid
flowchart TB
  subgraph support["Support"]
    actor["actor.ts<br/>ActorContext, assertPermitted"]
    clock["clock.ts<br/>Clock, PrototypeClock, SimulatedClock"]
    ids["ids.ts<br/>IdGenerator, PrototypeIdGenerator"]
    errors["errors.ts<br/>DomainRuleError, EntityNotFoundError, PermissionDeniedError"]
    live["live-events.ts<br/>LivePublication, LiveEventPublisher"]
    vis["project-visibility.ts<br/>liveSubtree, assertProjectWritable"]
    inst["instants.ts / calendar.ts / task-windows.ts / page-placements.ts"]
  end
  subgraph writers["Writing services"]
    project[ProjectService]
    page[ProjectPageService]
    section[SectionService]
    shortcut[SectionShortcutService]
    task[TaskService]
    reflection[ReflectionService]
    agent[AgentConnectionService]
    digest[DailyDigestService]
    history[OperationHistoryService]
    activity[ActivityService]
  end
  subgraph undoable["History seam"]
    recorder["operation-recorder.ts<br/>OperationRecorder, RepositoryOperationRecorder"]
    machine["operation-history.ts<br/>pure cursor state machine"]
    inverse["section-removal-undo.ts, section-edit-undo.ts, section-restore-history.ts, shortcut-history.ts, page-history.ts, project-history.ts, task-history.ts, reflection-history.ts, owned-rows.ts<br/>capture, revert and reapply functions"]
  end
  subgraph readers["Derived read services"]
    dashboard[DashboardService]
    progress[ProgressService]
    timeline[TimelineService]
    workspace[WorkspaceService]
    todos[ProjectTodosService]
    archive[ProjectArchiveService]
    journal[ProjectJournalService]
  end
  subgraph ai["AI seam"]
    aiport["ai-provider.ts<br/>AIProvider"]
    mock[PrototypeAIProvider]
  end
  task --> section
  reflection --> section
  project & page & section & shortcut & task & reflection & agent & digest & history --> activity
  section & shortcut & page & project & task & reflection --> recorder
  recorder --> machine
  history --> machine
  section -. captures through .-> inverse
  history -. executes through .-> inverse
  activity --> live
  dashboard --> aiport
  mock -. implements .-> aiport
  writers --> support
  readers --> support
```

Writing services own one entity each and record activity; the two arrows into
`SectionService` resolve which container a row lands in. Writing services also compose
`ActivityService` to record events; these service edges are acyclic. Section, shortcut, page, project, task and reflection services record
each supported operation through the `OperationRecorder` interface, and
`OperationHistoryService` reverts or reapplies it through the same package-internal function
modules — neither composes the other, and `OperationHistoryService` composes no section, task or
reflection service. Derived read services
compose no other services: each reads
repositories directly, asserts every grant its result needs, and computes from canonical
records. `project-visibility.ts` is pure functions shared by both groups: what a group
archive names and how work comes down and back, and the write freeze on archived work.

## A write, and where the rules sit

```mermaid
sequenceDiagram
  participant C as Caller (route or tool)
  participant T as TaskService
  participant S as SectionService
  participant R as Repositories (unit of work)
  participant O as OperationRecorder
  participant A as ActivityService
  C->>T: create(actor, input)
  T->>T: assertPermitted(actor, 'tasks.write')
  T->>R: runUnitOfWork
  T->>T: assert project visible for actor.workspaceId
  T->>S: resolveContainer(project, page?, section?, 'task')
  S-->>T: section plus optional created-container footprint
  T->>R: tasks.insert({ …, createdAt: clock.now() })
  T->>O: record(task.add payload)
  T->>A: record('task.created', actor, target)
  A->>R: activity.insert
  R-->>T: commit (integrity validated, persisted, frame released)
  T-->>C: { task, operation }
```

## Inventory

| Part | Path | Role |
|---|---|---|
| `ActorContext`, `assertPermitted` | `src/actor.ts` | Who acts, in which workspace, with which grants |
| `Clock`, `PrototypeClock`, `SimulatedClock` | `src/clock.ts` | Frozen clock for tests; offset clock for the host (§45) |
| `IdGenerator`, `PrototypeIdGenerator` | `src/ids.ts` | Id minting, injectable for determinism |
| `DomainRuleError`, `EntityNotFoundError`, `PermissionDeniedError` | `src/errors.ts` | The three caller-caused failures; `DomainRuleError.details` carries a typed refusal |
| `LivePublication`, `LiveEventPublisher` | `src/live-events.ts` | A §62 frame addressed to a workspace, and the port that delivers it |
| `assertProjectWritable`, `findHighestWriteBlocker` | `src/project-visibility.ts` | The write freeze on archived work, and the highest archived project that blocks a history step |
| `liveSubtree`, `markArchivedWith`, `reviveFromMarker`, `cascadeCountOf` | `src/project-visibility.ts` | A group archive: what it must name, how a workstream comes down and back, and how many a restore returns |
| `Instant` | `src/instants.ts` | Lossless ordering of ISO instants as text |
| `calendar.ts`, `task-windows.ts`, `page-placements.ts` | `src/` | UTC date arithmetic; the open/overdue/upcoming questions; the combined section+shortcut order |
| `taskOrigin` | `src/task-origin.ts` | Pure canonical owner, page, section and root-first breadcrumb resolution shared by Todos, dashboard, upcoming work and Timeline |
| `ProjectService` | `src/project-service.ts` | Kinds, nesting, status, archive with the named live subtree marked with its owner, a restore that brings back exactly the marked, a marked project that does not leave alone, reactivation guard, no reparent to another root that would split a shortcut's canvas and source; `create` records `project.add` in the created project's history and, like `update`/`archive`, answers `{ project, operation }`, with `cascaded` when a group moved |
| `ProjectPageService` | `src/project-page-service.ts` | A project's pages; enable/disable a root's optional three, recording one action per changed toggle, labelled by the page's name ("Enabled the Reflections page", `pageWord` in `page-history.ts`) |
| `SectionService` | `src/section-service.ts` | Add, rename, move, resize, collapse, settle and remove by content/reference policy, Archive Restore; container resolution |
| `OperationRecorder`, `RepositoryOperationRecorder`, `OPERATION_ACTION_LIFETIME_MS` | `src/operation-recorder.ts` | Records into the exact actor's per-project history; 24-hour lifetime; recovers an outstanding removal receipt |
| Cursor state machine, `OPERATION_HISTORY_LIMIT` | `src/operation-history.ts` | Pure next-action selection, record, transition, retire and contiguous pruning; 50 actions per history |
| `OperationHistoryService` | `src/operation-history-service.ts` | Caller-scoped summary and one transition per call, with typed refusals and retirement |
| Execution seam | `src/operation-execution.ts` | `OperationExecutionRefused`, the permanent flag, `generationFloor` |
| Section capture, revert and reapply | `src/section-removal-undo.ts`, `src/section-edit-undo.ts`, `src/section-restore-history.ts`, `src/owned-rows.ts` | Package-internal section footprints, applied-state conflict collection and both directions |
| Placement capture, revert and reapply | `src/shortcut-history.ts` | The four shortcut inverses on a canonical page (Home or Work), over a repository type with no row access in it |
| Page capture, revert and reapply | `src/page-history.ts` | The two optional-page inverses: exact removal of a created page after a section/placement preflight, and the boolean written back |
| Project capture, revert and reapply | `src/project-history.ts` | `project.add` captures project plus canonical page and preflights deletion/recreation; Redo preserves ids and `createdAt` while stamping `updatedAt` at the new write time; existing-project writes capture changed fields under the forward hierarchy and archive rules, with `mayRunWhileSubjectArchived` |
| Task capture, revert and reapply | `src/task-history.ts` | Add/update/archive/restore footprints and preflighted row executors, including subtree and implicit-container effects |
| Reflection capture, revert and reapply | `src/reflection-history.ts` | Add/update/archive/restore footprints and preflighted row executors, including historical subjects and implicit containers |
| `snapshotPlacement`, `resolveRestoreIndex`, `findHighestWriteBlocker` | `src/page-placements.ts`, `src/project-visibility.ts` | Neighbour snapshot and restore index; the highest archived project blocking a write |
| `SectionShortcutService` | `src/section-shortcut-service.ts` | Placements on a canonical page (Home or Work); identity, canonical section config and availability, never owned rows; records each placement write in the destination project |
| `TaskService` | `src/task-service.ts` | Create, update, complete, archive (cascading to subtasks), restore, move within a project |
| `ReflectionService` | `src/reflection-service.ts` | Write, edit, archive, restore; optional subject |
| `AgentConnectionService` | `src/agent-connection-service.ts` | `create` (Slice 83: trimmed name, a blank or live-duplicate name refused with `{ field: 'name' }`, `IdGenerator`'s `agent-` id, `agent_connection.created`), permissions and revocation — user actors only; throttled `lastUsedAt` |
| `DailyDigestService` | `src/daily-digest-service.ts` | Slice 88: `write` for agent actors only (a person or the system is a `DomainRuleError`) under `digest.write`; replaces the workspace's one digest and records `digest.written` on the connection, "Wrote the daily digest", in the same unit of work |
| `ActivityService` | `src/activity-service.ts` | Captures durable target identity, records events and publishes one post-commit frame |
| `DashboardService` | `src/dashboard-service.ts` | §24's one derived read, including task origins, project ancestor paths, the digest and Fun Fact; unresolved task containers are excluded before counting, but an Active Projects percentage is the project's own `progressOf` figure over all its live tasks, with its `formula` (Slice 85.2 R14); a digest an agent wrote within `AGENT_DIGEST_TTL_MS` (a rolling 24 hours) wins with `source: 'agent'` and the connection's current name as `author`, and the provider is not called (Slice 88); a provider rejection gives a `null` digest; the digest's nearest deadline carries `noun` (`workstream` for a project with ancestors, Slice 84 R4.2), and the prototype provider says its date in words ("on 27 Aug 2026") by string alone, and a passed date reads "is overdue: its date was 21 Aug 2026, 3 days ago" (Slice 85.2) |
| `progressOf` | `src/progress-formula.ts` | Pure §39 arithmetic over a project's formula and its live tasks; `ProgressService` and `DashboardService` both quote it, so a project's progress is one number (Slice 85.2 R14) |
| `ProgressService`, `TimelineService` | `src/progress-service.ts`, `src/timeline-service.ts` | §39 formulas through `progressOf`; §38 derived ranges with canonical task-section and workstream links; the timeline's own item is `sub-project` when its project is a workstream (Slice 84 R4.1) |
| `WorkspaceService` | `src/workspace-service.ts` | `search_workspace`, `get_upcoming_work` under `workspace.read` |
| `ProjectTodosService`, `ProjectArchiveService`, `ProjectJournalService` | `src/project-*-service.ts` | The three root-wide projections (§34, §31, §36); for an archived root, Todos and journal answer no rows and `hiddenItemCount`, the rows a restore would bring back (`asRestored`, Slice 79) |
| `sectionRecoveryOf` | `src/section-recovery-policy.ts` | Package-internal pure policy: which section entries Archive lists, with recovery metadata |
| `AIProvider`, `PrototypeAIProvider` | `src/ai-provider.ts`, `src/prototype-ai-provider.ts` | §42's interface; §43's deterministic implementation |
