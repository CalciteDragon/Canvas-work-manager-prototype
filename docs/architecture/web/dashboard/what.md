# What the dashboard is made of

## Structure

```mermaid
flowchart LR
  id["IdentityProvider<br/>UserPreferences.dashboardWidgets"] -->|layout| store["DashboardStore"]
  reg["DASHBOARD_WIDGET_REGISTRY<br/>type → component, queryFrom, failureOf"] --> store
  live["LIVE_UPDATES"] -->|frame| store
  store --> page["DashboardPage"]
  shell["SHELL_COMMANDS<br/>workspaceEmpty, requestCreate"] -.->|"@defer (when empty)"| first["FirstRunBlock"]
  page --> first
  page --> frame["DashboardWidgetFrame<br/>small · medium · wide · full"]
  subgraph widgets["One component per registered type"]
    w1["TodayWidget"]
    w2["UpcomingWidget"]
    w3["ActiveProjectsWidget"]
    w4["RecentProgressWidget"]
    w5["DailyDigestWidget"]
    w6["FunFactWidget"]
    w7["RecentAgentActivityWidget → ActivityFeed"]
  end
  frame --> w1
  frame --> w2
  frame --> w3
  frame --> w4
  frame --> w5
  frame --> w6
  frame --> w7
  subgraph read["One read per load"]
    gw["DashboardGateway.load"] --> host["GET /api/dashboard<br/>(DashboardService, one clock reading)"]
  end
  store -->|merged query| gw
```

## Inventory

| Part | Path | Role |
|---|---|---|
| `DashboardPage` | `dashboard-page.ts` | Renders each visible widget at its packed span; honest note for an unregistered type; a `section` labelled by its `h1`, inside the shell's one `main` (Slice 81, L5-011); no padding of its own, so the workspace's is Home's one gutter (Slice 81.1 R2.1) |
| `FirstRunBlock` | `first-run-block.ts` | Home's first run (Slice 79): the sentence and New project (`data-first-run-create`, calling `requestCreate()`); behind `@defer (when shell?.workspaceEmpty())`; alone on the page while the workspace is empty, with the "Start your first project" heading and "or connect an agent" (Slice 85.1 R6), and hides itself once the workspace stops being empty |
| `tileSpans`, `DASHBOARD_COLUMNS` | `tile-spans.ts` | Packs the tiles into rows of twelve in order; the last tile of every row fills it (Slice 85.1 R5); the page sets each tile's `--tile-span` |
| `DashboardStore` | `dashboard-store.ts` | Joins layout and content; re-reads on frames; its read failure is a `Failure`; `retryDigest` re-reads quietly with `digestPending` |
| `DASHBOARD_WIDGET_REGISTRY`, `DashboardWidgetDefinition`, `DashboardWidgetComponent`, `DashboardWidgetInputs` | `widgets/registry.ts`, `widgets/widget-contract.ts` | The list and the contract every widget implements; each definition's `icon` is an `IconName` from the shared SVG set, rendered by the widget frame; an optional `failureOf` (the digest's `dailyDigestFailure`) makes the frame render a `FailureMessage` with Try again instead of the widget |
| `DashboardWidgetFrame` | `widgets/widget-frame/` | The common chrome and size classes; renders a definition's failure in the widget's place, with `pending` and a `retry` output |
| `taskOwnerLink` | `shared/projects/task-link.ts` | A task's owner link (Slice 79's rule, Slice 82.1's query): the route (`/projects/:id` for a work unit, `/projects/:id/pages/:kind` otherwise), `section-:id` and `?task=:id`; used by Today, the digest's overdue list, Upcoming and Recent Progress |
| Seven widgets | `widgets/{today,upcoming,active-projects,recent-progress,daily-digest,fun-fact,recent-agent-activity}/` | One folder each; shared `widget-content.scss`, and the digest's own `daily-digest-widget.scss` for its overdue list; the digest's `authorLine` names an agent's digest (Slice 88), and an Updated pill with a machine-readable `<time>` leads every digest (Calva chunk 1) |

The common widget frame also owns the sheet-plane paint; every widget inherits the same token treatment.


Task widgets compose RouterLink, the global object-row slots and tasks/task-meta.ts. Their gateway/store read path is unchanged. Active Projects adds an ancestor context line to the same row anatomy, and its percentage is the project's own, naming a non-count measure from `DashboardProject.formula` (Slice 85.2 R14).
