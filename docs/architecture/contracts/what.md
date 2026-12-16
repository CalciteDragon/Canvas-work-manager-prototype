# What contracts are made of

Slice 89 registers `todos` and `journal` as project-wide views with no owned rows.
Removing either leaves tasks and reflections in their original containers.

`src/archived-projects.ts` defines the workspace result as archived project records with
breadcrumbs. `src/project-archive.ts` validates ready-only root Archive items; a blocked or
live item cannot cross the result contract. Both schemas are re-exported from `src/index.ts`.

## Structure

```mermaid
flowchart TB
  subgraph base["Base"]
    ids["ids.ts<br/>branded id schemas"]
    common["common.ts<br/>IsoDateTimeSchema and shared scalars"]
  end
  subgraph entities["Entities"]
    user["user.ts / workspace.ts"]
    project["project.ts<br/>Project = root | subproject"]
    page["project-page.ts<br/>ProjectPage, NAVIGABLE_PAGE_KINDS"]
    section["section.ts<br/>ProjectSection, SECTION_CAPABILITIES, nameOf"]
    shortcut["section-shortcut.ts<br/>SectionShortcut, shortcutNameOf"]
    task["task.ts"]
    milestone["milestone.ts"]
    reflection["reflection.ts"]
    activity["activity.ts<br/>ActivityEvent, ActivityAction"]
    agent["agent.ts<br/>AgentConnection, AgentPermission"]
  end
  subgraph derived["Derived read models"]
    dashboard["dashboard.ts"]
    progress["progress.ts"]
    timeline["timeline.ts"]
    todos["project-todos.ts"]
    archive["project-archive.ts"]
    journal["project-journal.ts"]
  end
  subgraph boundary["Boundary shapes"]
    inputs["inputs.ts<br/>Create*/Update* inputs, queries"]
    live["live.ts<br/>LiveEvent"]
    prototype["prototype.ts<br/>/prototype/* state and commands"]
    document["document.ts<br/>SCHEMA_VERSION, PrototypeDocumentSchema"]
    undo["undo.ts<br/>Undo operation, record, receipt, result, refusals"]
  end
  undo --> section
  undo --> activity
  document --> undo
  entities --> base
  derived --> entities
  inputs --> entities
  live --> activity
  document --> entities
```

Every file is one topic; `index.ts` re-exports all of them, and that is the package's
only entrypoint. Entities are what the document stores; derived read models are what a
service computes for one page or tool (§54's combined reads); boundary shapes are what
crosses a transport.

## The ownership chain

```mermaid
flowchart LR
  W[Workspace] --> R["Project (root)"]
  R --> S["Project (subproject)"]
  S --> S
  R --> P["ProjectPage<br/>home · todos · archive · reflections"]
  S --> PW["ProjectPage (work)"]
  P --> Sec[ProjectSection]
  PW --> Sec
  P --> SC["SectionShortcut (Home or Work: the canonical page)"]
  PW --> SC
  Sec -- "container types" --> T[Task]
  Sec -- "container types" --> Rf[Reflection]
  T --> T
```

`project → page → section → row` does not branch (§27): every section names a page,
every task and reflection names a section, and a subproject's single `work` page is a
record like any other so that no reader needs an "unless" clause. Shortcuts are
placements on a project's canonical page — a root's Home or a workstream's Work canvas — that
reference a section elsewhere in the same tree.

## Inventory

| Part | Path | Role |
|---|---|---|
| `SCHEMA_VERSION`, `PrototypeDocumentSchema` | `src/document.ts` | The `data.json` shape and its version (`6`) |
| `ProjectSchema`, `isRootProject` | `src/project.ts` | Discriminated union on `kind`; status and `progressFormula`; a subproject's `archivedWithProject` marker (Slice 80) |
| `ProjectPageSchema`, `NAVIGABLE_PAGE_KINDS` | `src/project-page.ts` | Four root kinds plus `work`; which are tabs |
| `ProjectSectionSchema`, `SECTION_CAPABILITIES`, `SECTION_CONFIG_SCHEMAS`, `MarkdownConfigSchema`, `sectionConfigRefusal`, `RETIRED_SECTION_TYPES`, `isRetiredSectionType`, `retiredSectionReplacement`, `SECTION_OWNERSHIP`, `ownedKindOf`, `nameOf` | `src/section.ts` | Sections, per-type capabilities with the declared prose key for config recovery, retired types and replacement guidance, the container/view split, display names, grid presets |
| `SectionShortcutSchema`, `shortcutNameOf` | `src/section-shortcut.ts` | Placements on a canonical page (Home or Work) referencing a source section, and their shared display naming rule |
| `TaskSchema` | `src/task.ts` | §33's task; `archivedAt`, `archivedWithSectionId`, `archivedWithTaskId` |
| `ReflectionSchema` | `src/reflection.ts` | Body, optional title/prompt, optional subject, archive markers |
| `ActivityEventSchema`, `ActivityActionSchema` | `src/activity.ts` | Actor-attributed events; open `entity.verb` action |
| `AgentConnectionSchema`, `AgentPermissionSchema` | `src/agent.ts` | Connections and the eight grants, `digest.write` among them (Slice 88) |
| `WriteDailyDigestInputSchema`, `DailyDigestSchema` | `src/digest.ts` | Slice 88: `write_daily_digest`'s one to six trimmed lines of 1–300 characters, and the stored digest (`workspaceId`, `lines`, `writtenAt`, `agentConnectionId`); one per workspace in `PrototypeDocument.dailyDigests`, which defaults to `[]` so older files load with no version bump |
| `CreateAgentConnectionInputSchema`, `AgentConnectionSetupSchema` | `src/agent.ts` | Slice 83: a new connection's trimmed 1–60 character name and grant set; the connection, its `mcpUrl` and `auth` that `POST /api/agent-connections` answers. `auth` is a discriminated union (Slice 87): `{ kind: 'bearer', token }` locally, `{ kind: 'oauth' }` hosted, where `mcpUrl` is the connection's own `/mcp/c/<id>` |
| `Create*Input`, `Update*Input`, `*Query` | `src/inputs.ts` | Write inputs and query shapes |
| `LiveEventSchema`, `PROJECT_RECORD_EVENT_TYPES`, `isProjectRecordEvent` | `src/live.ts` | `type`, `entityId`, `entityType`, `projectId`, `rootProjectId`; which frames announce a project record change |
| Dashboard, progress, timeline, todos, archive, journal schemas | `src/dashboard.ts` … `src/project-journal.ts` | Derived read models; Archive section entries add `recovery` metadata; the Todos and journal results carry an optional `hiddenItemCount` for an archived root only (Slice 79) |
| Prototype state and commands | `src/prototype.ts` | What the dev panel and `/prototype/*` agree on |
| `UndoOperationSchema`, section operation schemas, `UndoResultSchema`, `RedoResultSchema`, `UndoConflictSchema` | `src/undo.ts` | The twenty-three-operation union, section payloads, discriminated transition results and typed conflicts including the `page` and `project` entity kinds |
| `SectionRestoreOperationSchema` and its directional results | `src/section-restore-history.ts` | The exact footprint of one Archive Restore: markers, generation, old position, committed placement and the rows it revived |
| Shortcut operation and transition schemas | `src/shortcut-history.ts` | Four strict placement payloads that capture the destination project and never the source's content |
| Task/reflection operation and transition schemas | `src/row-history.ts` | Strict row payloads: complete creation snapshots, changed fields, structural effects and optional implicit containers |
| `TaskAddResultSchema`, `TaskWriteResultSchema`, `ReflectionAddResultSchema`, `ReflectionWriteResultSchema` | `src/row-write-result.ts` | Lightweight `{ task|reflection, operation }` transport envelopes without executable payload imports |
| `SectionShortcutAddResultSchema`, `SectionShortcutWriteResultSchema`, `SectionShortcutRemovalResultSchema` | `src/shortcut-write-result.ts` | The placement write envelopes, with the removal naming ids and a required receipt |
| `PageAddOperationSchema`, `PageUpdateOperationSchema`, `OPTIONAL_PAGE_KINDS` and their directional results | `src/page-history.ts` | Two strict optional-page payloads confined to todos/archive/reflections, with an absent-page Undo Add result |
| `ProjectPageWriteResultSchema` | `src/page-write-result.ts` | The one `{ page, operation }` toggle envelope, with a `null` receipt for a no-op |
| `ProjectAddOperationSchema`, `ProjectAddUndoResultSchema`, `ProjectAddRedoResultSchema`, existing-project operation schemas and directional results | `src/project-history.ts` | Creation captures the project and canonical page; Undo reports absence and Redo reports both recreated records; update footprints record changed fields |
| `ProjectWriteResultSchema` | `src/project-write-result.ts` | The strict `{ project, operation, cascaded? }` envelope; creation always has a receipt and existing-project writes may return `null` for a no-op; `cascaded` is the workstreams a group archive or restore moved |
| `ProjectStateRecordSchema`, `ProjectRestoreStatusSchema` | `src/project.ts` | A project and the state it was in before a group archive: a workstream's `archivedWithProject` marker, and an action's `workstreams` entry |
| `OperationReceiptSchema`, `OperationKindSchema`, `OperationFamilySchema` | `src/operation-receipt.ts` | Payload-free receipts and the operation kind/family vocabulary |
| Public history summary and input schemas | `src/operation-history-public.ts` | Snapshot-free cursor shapes imported by browser and transport consumers |
| `OperationHistorySchema`, `OperationActionSchema`, `OperationHistoryTransitionResultSchema`, `OperationHistoryRefusalDetailsSchema` | `src/operation-history.ts` | Stored per-actor/project cursor and actions, transition results and the refusal union |
| `ToolPermissionSchema`, `OPERATION_FAMILY_PERMISSION` | `src/tool-permissions.ts` | Static versus stored-family discovery declarations shared by registry and host |
| Branded ids | `src/ids.ts` | `UserId`, `WorkspaceId`, `ProjectId`, `SectionId`, `TaskId`, `OperationHistoryId`, `OperationActionId`, … |

Shared placement shapes live in `src/history-placement.ts`; `src/activity.ts` includes durable
historical identity on events and feed entries.


Slice 77 read models: dashboard.ts imports TodoTaskOriginSchema from project-todos.ts; timeline.ts adds optional link identity; section-shortcut.ts adds ProjectSectionSchema to ShortcutSourceSchema. workspace.ts continues to reuse DashboardTaskSchema.

Slice 78: `DashboardResultSchema.dailyDigest` is nullable — `null` means the AI provider failed. No reason travels with it.

Slice 85.2 R14: `DashboardProjectSchema` carries `formula` (the existing `ProgressFormulaSchema`), and its `percentage` is the project's own figure by that formula — the number its header shows — not a task count.

Slice 88: the dashboard digest's `source` gains `agent`, with an optional `author` (the writing connection's name).
