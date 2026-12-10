# What the tasks feature is made of

## Structure

```mermaid
flowchart TB
  live["LIVE_UPDATES task.*"] --> store
  subgraph owners["Who provides the store"]
    tls["TaskListSection<br/>(projects/sections/tasks); committed Remove cue"]
    todos["TodosPage<br/>(own row + store; canonical writes)"]
    lab["Design Lab live panels<br/>(fixtures)"]
    shell["ProjectWorkspaceShell<br/>desktop width reservation"]
  end
  store["TaskListStore<br/>one container's rows; pendingMutations; loadGeneration; fieldRevisions"]
  row["TaskRow<br/>six variants; complete/reopen, select, Remove → archive"]
  drawer["TaskDetailDrawer<br/>desktop manual popover / phone modal / contained Lab"]
  coordinator["TaskDrawerCoordinator<br/>optional shell-scoped selection owner"]
  lifts["LiftFocus + LiftStack<br/>shared focus and lift ownership"]
  gw["TaskGateway<br/>list · get · create · update · complete · archive · restore"]
  tls --> store
  store --> gw
  tls --> row
  tls --> drawer
  shell --> coordinator
  tls --> coordinator
  tls --> lifts
  lab --> row
  lab --> drawer
  row -->|intent| store
  drawer -->|intent| store
```

## Optimistic completion toggles

```mermaid
sequenceDiagram
  participant R as TaskRow
  participant S as TaskListStore
  participant G as TaskGateway
  participant L as LIVE_UPDATES
  R->>S: complete(id) or reopen(id), reset native checkbox
  S->>S: claim field revisions, paint done or todo, clear reopen time, pendingMutations++
  S->>G: tasks.complete(id) or tasks.update(id, status todo)
  L-->>S: task.completed or task.updated frame (host flushed at commit)
  S->>S: deferred — a write is in flight
  G-->>S: { task, operation } (or GatewayError)
  alt success
    S->>S: reconcile current field claims and load generation, pendingMutations--, re-read
  else failure
    S->>S: revert current field claims and exact completion time, set rowErrors[id], pendingMutations--
  end
```

## Inventory

| Part | Path | Role |
|---|---|---|
| `TaskRow` | `task-row.ts`, `.html`, `.scss`, `.stories.ts` | The Task List row and six §4 variants, plus the `arrived` mark (`data-task-arrived`, an "Opened from link" pill that describes the title; Slice 82.1, worded by Slice 85.2 C2); the completion control is the shared `.checkbox` (still a native input) and Remove task the quiet trash `.tool` (slice 72; Delete before Slice 84); it emits intent and shows the archive write pending state |
| `PendingTaskRow` | `pending-task-row.ts`, `.stories.ts` | The "Adding…" row, `aria-busy`, no controls, sharing `task-row.scss` |
| `TaskDetailDrawer` | `task-detail-drawer.ts`, `.html`, `.scss` | Native side lift or modal sheet editing, with contained Lab mode, dirty-title Escape protection, Status and Description fields (Slice 85.2 R19; `flushDescription`, and a failed description save keeps its draft), a typed day-first Due date that commits once (`DateField`, `flushDueDate`, the refusal line; Slice 85.2 R22), the autosave line and per-field save status; status, priority, owner and estimate in product words (Slice 84) |
| Write state | `task-write-state.ts`, `task-overdue.ts` | `PendingTaskCreate`, `TaskCreateOutcome`, `TaskFieldSaves`; the shared overdue rule |
| `TaskListStore` | `task-list-store.ts` | One container's rows; optimistic writes; quiet live re-reads; create preserves selection and refresh clears vanished selections; `readAnswer` says when a read settled and whether it succeeded (Slice 82.1's arrival waits on it) |
| `TaskDrawerCoordinator` | `task-drawer-coordinator.ts` | Shell-scoped optional selection ownership and drawer-open signal; stale releases cannot clear a newer owner; `close()` closes the open selection, which the shell calls when its project turns read-only (Slice 79) |
| `LiftFocus`, `LiftStack` | `shared/lifts/` | Shared opener restoration and one-open-lift registration, used by the projects Task List section |


TaskRow renders the global object-row primitive; task-meta.ts formats ordered fragments independently of stores. object-row.stories.ts and the Lab expose primitive variants before page adoption.

*Slice 82.2.* A cancelled task is finished on both surfaces: struck through, with a "Complete &lt;title&gt;" checkbox in its Task List and in Todos. `Failure.invalid` (set only by `invalidInput()`) is what makes a field `aria-invalid`; a connection failure describes the field without marking it. A row's failure carries its own Try again (`rowRetryVerbs`), and a list whose read failed but holds new rows says so.
