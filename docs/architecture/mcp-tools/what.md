# What the tool registry is made of

## Structure

```mermaid
flowchart LR
  subgraph registry["registry.ts"]
    names["SPEC_TOOL_NAMES<br/>the stable order"]
    create["createToolRegistry(services)"]
    reg["ToolRegistry<br/>list() · get(name) · call(name, input, context)"]
  end
  subgraph defs["src/tools/"]
    projects["projects.ts — 7"]
    tasks["tasks.ts — 7"]
    reflections["reflections.ts — 4"]
    sections["sections.ts — 6"]
    undo["undo.ts — 1"]
    shortcuts["shortcuts.ts — 3"]
    workspace["workspace.ts — 3"]
    pages["project-pages.ts — 5"]
  end
  tool["tool.ts<br/>WorkManagerTool · ToolContext · WorkManagerServices"]
  errors["errors.ts<br/>UnknownToolError"]
  create --> defs
  defs --> tool
  reg --> errors
  tool -. "execute(input, context)" .-> domain["@cwm/domain services"]
```

Each file in `src/tools/` exports the definitions for one entity group; the registry
concatenates them in `SPEC_TOOL_NAMES` order and exposes `list`, `get` and `call`.

## The thirty-nine tools

| Group | Tools | Grant(s) |
|---|---|---|
| Projects | `list_projects`, `list_archived_projects`, `get_project`, `create_project` (`{ project, operation }`), `update_project`, `archive_project`, `restore_project` | `projects.read` / `projects.write`; the archived-project list is read-only |
| Tasks | `list_tasks`, `get_task`, `create_task`, `update_task`, `complete_task`, `archive_task`, `restore_task` | `tasks.read` / `tasks.write` |
| Reflections | `list_reflections`, `add_reflection`, `archive_reflection`, `restore_reflection` | `reflections.read` / `reflections.write` |
| Sections | `list_sections`, `create_section`, `move_section`, `update_section`, `remove_section` (ID-only cascade), `restore_section` | `projects.read` / `projects.write` |
| History | `get_operation_history` — the connection's own next Undo and Redo in a project | `projects.read` |
| | `undo_operation`, `redo_operation` — run the next action of the connection's history in that direction | stored family: `projects.write`, `tasks.write` or `reflections.write` |
| Shortcuts | `list_section_shortcuts`, `add_section_shortcut`, `remove_section_shortcut` | `projects.read` / `projects.write` |
| Workspace | `search_workspace`, `get_upcoming_work`, `get_dashboard_context` | `workspace.read` |
| Daily digest | `write_daily_digest` — one to six lines that replace the workspace's digest on Home (Slice 88) | `digest.write` |
| Pages | `list_project_pages`, `set_project_page_enabled`, `get_project_todos`, `get_project_archive`, `get_project_journal` | `projects.*`; the toggle answers `{ page, operation }` with a `null` receipt for a no-op; the three derived pages add `tasks.read` and, for Archive and journal, `reflections.read`; for an archived root, Todos and journal answer no rows and `hiddenItemCount` (Slice 79) |

The registry's order is the order `tools/list` returns; §54 names the shortcut tools
without ordering them, so their position is the slice's choice.

`create_project` records `project.add` in the created project's history. Its Undo removes only an
unchanged project and canonical page with no dependents; its Redo recreates both with the same ids.
The tool count is thirty-nine. `list_archived_projects` returns the current workspace's
archived roots and subprojects with live ancestors; restoring one still calls the existing
`restore_project` tool with an explicit non-archived status.

## A call

```mermaid
sequenceDiagram
  participant H as Host handler
  participant R as ToolRegistry
  participant T as WorkManagerTool
  participant S as Domain service
  H->>R: call(name, input, { actor })
  R->>R: get(name) or UnknownToolError
  R->>T: inputSchema.parse(input)
  T->>S: service method(actor, parsed)
  S-->>T: result or DomainRuleError / EntityNotFoundError / PermissionDeniedError
  T-->>R: structured content
  R-->>H: result, or a tool error naming the missing grant
```

## Inventory

| Part | Path | Role |
|---|---|---|
| `WorkManagerTool`, `ToolContext`, `WorkManagerServices` | `src/tool.ts` | The definition shape; what `execute` may reach |
| `SPEC_TOOL_NAMES`, `createToolRegistry`, `ToolRegistry` | `src/registry.ts` | The list, the factory, the runtime surface |
| `UnknownToolError` | `src/errors.ts` | A name not in the registry |
| Tool definitions | `src/tools/*.ts` | One file per group, as tabled above |
| `contract.test.ts` | `src/contract.test.ts` | One case per tool: success under minimal grants, denial per declared grant, store assertion |
| `registry.test.ts`, `activity.test.ts`, `errors.test.ts` | `src/` | Order and metadata; activity attribution; error mapping |
| Harness | `test/harness.ts` | Builds services over an `InMemoryDataStore` seeded from `agent-heavy`, counts persists, injects a foreign-workspace project |


Slice 77: get_dashboard_context and get_upcoming_work return each task’s canonical origin under workspace.read. Discovery exposes canonical section records for picker Preview, never task/reflection rows. Handlers continue to call domain services.

Slice 85.2 R14: each `activeProjects` row of get_dashboard_context carries the project's `formula`, and its `percentage` is the project's own figure by that formula, the same as the header; it arrives through the shared `DashboardProjectSchema`, so no handler changed. `contract.test.ts` and `stdio.test.ts` parse the result through `DashboardResultSchema`, and no acceptance script reads the tool.

Slice 78: get_dashboard_context's description says `dailyDigest` is null when the AI provider failed; `contract.test.ts` asserts the null digest and that no provider text reaches the result, and the harness takes an `ai` provider for it.

Slice 88: `write_daily_digest` lives in `tools/workspace.ts` and calls `WorkManagerServices.digest` (`DailyDigestService`). `get_dashboard_context`'s description says a digest with `source: "agent"` was written by a connected agent in the last 24 hours, possibly the caller.
