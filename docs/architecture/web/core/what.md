# What core is made of

## Structure

```mermaid
flowchart LR
  subgraph ports["Interfaces (what the app depends on)"]
    id["IdentityProvider<br/>IDENTITY_PROVIDER"]
    lu["LiveUpdates<br/>LIVE_UPDATES (inert default)"]
    rep["OperationHistoryReporter<br/>OPERATION_HISTORY_REPORTER (inert default), reportedWrite"]
    undo["ReceiptUndo<br/>RECEIPT_UNDO (inert default)"]
    gw["WorkManagerGateway + 15 sub-interfaces<br/>WORK_MANAGER_GATEWAY"]
    err["GatewayError"]
  end
  subgraph adapters["Prototype adapters (the only transport-aware files)"]
    pid["PrototypeIdentityProvider<br/>GET /api/me"]
    pgw["PrototypeWorkManagerGateway<br/>fetch, URLs, envelope → GatewayError, delay/failure injection"]
    cfg["PROTOTYPE_API_BASE_URL"]
    plu["PrototypeLiveUpdates<br/>EventSource, exponential reconnect"]
  end
  subgraph settings["Settings and theme"]
    th["ThemeService<br/>device + saved browser choice → data-theme"]
    ps["PrototypeSettings<br/>flags, delay, failure — sessionStorage"]
  end
  routeFocus["RouteFocus<br/>trusted input + later NavigationEnd → lost-focus landing"]
  toast["ReceiptToast<br/>receipt availability, replacement, Undo feedback and focus"]
  slot["shared/feedback<br/>ToastSlot + Toast"]
  subgraph shell["Shell"]
    as["AppShell"]
    ss["ShellStore<br/>project tree, hasArchived, workspaceEmpty, createProject"]
    sc["SHELL_COMMANDS<br/>workspaceEmpty, requestCreate"]
    nc["NavigationContext<br/>project place; handlers the project shell registers (root-provided)"]
    sb["Sidebar → ProjectTreeItem<br/>B's top or root level; inline, or the drawer below 48rem"]
    tb["TopBar<br/>Menu below 48rem"]
  end
  subgraph hosted["Hosted adapters (src/app/hosted, hosted build only)"]
    hid["HostedIdentityProvider<br/>GET /api/me, 401 → SIGN_IN"]
    hgw["withSignInOnUnauthorized<br/>proxy, unauthorized → SIGN_IN"]
    hlu["HostedLiveUpdates<br/>same-origin EventSource, CLOSED → /api/me"]
  end
  hid -. implements .-> id
  hgw -. wraps .-> pgw
  hlu -. implements .-> lu
  pgw -. implements .-> gw
  pid -. implements .-> id
  plu -. implements .-> lu
  pgw --> cfg
  pgw --> ps
  as --> ss --> gw
  ss --> lu
  as --> sb & tb
  as --> nc
  as -. provides .-> sc
  th --> id
  toast --> undo & slot
```

## Sub-interfaces of `WorkManagerGateway`

`tasks`, `projects`, `dashboard`, `progress`, `timeline`, `todos`, `archive`, `journal`,
`reflections`, `projectPages`, `sections`, `sectionShortcuts`, `agents`, `activity`, `history` — each
a small interface in `work-manager-gateway.ts`, each with a fake in `gateway/testing`.
A member exists only when an implementation and a caller exist.

The section gateway returns shared contracts rather than bare entities: create returns
`SectionAddResult`, update and move return `SectionWriteResult`, `history.summary` returns the
caller's `OperationHistorySummary`, and `history.transition` returns
`OperationHistoryTransitionResult`. The adapter validates those envelopes at the HTTP boundary, so
no component imports a transport type or reconstructs a receipt. The fake gateway keeps a one-history
stand-in that runs each write's Undo by action id, plus scripted per-project summaries
(`historySummaries`) and queued transition answers (`transitionAnswers`) for the header's specs;
ordering and conflicts are the host's rules, proved there.

`ProjectGateway.create` and `ProjectGateway.update` both return the shared `ProjectWriteResult`;
create always carries the `project.add` receipt, while an existing-project no-op may carry
`operation: null`. Callers unwrap `project` only after the adapter validates the envelope.

`ProjectGateway.archived()` returns `ArchivedProjectsResult`; the prototype adapter requests
`GET /api/archived-projects`, and the fake gateway can supply the same result to Settings specs.

## A store's three connections

```mermaid
sequenceDiagram
  participant P as Page component
  participant S as Feature store
  participant G as WORK_MANAGER_GATEWAY
  participant L as LIVE_UPDATES
  P->>S: provided at the page, load()
  S->>G: tasks.list(query)
  G-->>S: Task[] or GatewayError
  S->>L: subscribe(listener)
  L-->>S: frame { type, projectId, rootProjectId }
  S->>S: route, if pendingWrites > 0 defer, else quiet re-read
  S->>G: tasks.list(query)
```

## Inventory

| Part | Path | Role |
|---|---|---|
| `WorkManagerGateway`, sub-interfaces, `WORK_MANAGER_GATEWAY` | `core/gateway/work-manager-gateway.ts` | §9's shape as the app sees it |
| `GatewayError` | `core/gateway/gateway-error.ts` | The one failure type; `details` preserved |
| `PrototypeWorkManagerGateway` | `core/gateway/prototype-work-manager-gateway.ts` | §10's adapter |
| Fakes | `core/gateway/testing/`, `core/live/testing/` | What every component and store spec injects |
| `IdentityProvider`, `IDENTITY_PROVIDER`, `PrototypeIdentityProvider` | `core/identity/` | §18 |
| `LiveUpdates`, `LIVE_UPDATES`, `PrototypeLiveUpdates` | `core/live/` | §62 client side |
| `HostedIdentityProvider`, `HostedLiveUpdates`, `withSignInOnUnauthorized`, `SIGN_IN` | `src/app/hosted/` (outside core) | Slice 87's hosted implementations of these ports, provided by `app.config.hosted.ts` only |
| `OperationHistoryReporter`, `OperationWriteHandle`, `OperationWriteReport`, `OPERATION_HISTORY_REPORTER`, `reportedWrite` | `core/history/operation-history-reporter.ts` | The write-reporting port; `RecordingReporter` in `core/history/testing/` for writer specs |
| `ReceiptUndo`, `ReceiptUndoResult`, `RECEIPT_UNDO` | `core/history/receipt-undo.ts` | Receipt-specific Undo port with an inert default; public write and generation signals |
| `ReceiptToast` | `core/history/receipt-toast.ts` | Component-owned feedback controller over the receipt port and shared toast slot |
| `PROTOTYPE_API_BASE_URL` | `core/config/prototype-config.ts` | Where the host is |
| `PrototypeSettings`, `PrototypeFlags`, `StoredSettings` | `core/config/prototype-settings.ts` | §47 flags; delay; failure rate |
| `RouteFocus` | `core/a11y/route-focus.ts` | Initializer-backed body-focus recovery after trusted-input navigation; page/header heading then bounded main fallback |
| `ThemeService` | `core/theme/theme-service.ts` | §22 |
| `AppShell`, `ShellStore`, `ProjectTreeNode`, `SHELL_NARROW_QUERY` | `core/shell/` | §23 layout and the project tree; the first Tab stop, "Skip to content" (`data-skip-link`), focuses `main#main-content` (Slice 81, L5-014) and is solid when focused (Slice 82.2); on touch the drawer shows its Close navigation and the backdrop is `aria-hidden` (Slice 82.2); `Sidebar` focuses its current item when the tree flips to a root's level with focus in it, and offers "Back to &lt;root&gt;" up a level (Slice 82.2); the phone drawer's open state, focus moves and resize reset are `AppShell`'s; `toPlace` hands the tree's two requests (+ Workstream and Choose pages…, Slice 85.2 R16; the pencil's before) to `NavigationContext` (Slice 81) |
| `SHELL_COMMANDS`, `ShellCommands` | `core/shell/shell-commands.ts` | What a routed page may ask of the shell (Slice 79): `workspaceEmpty`, `requestCreate()`, `refreshProjects()`, and `projectNamed(id)` (Slice 85.2 R20: a failed project page names itself); `AppShell` provides it as itself |
| `DocumentTitle` | `core/shell/document-title.ts` | Slice 81, Q6 (a): the `TitleStrategy`; a static route's `title` from `app.routes.ts`, a project route's from the published ready place ("Todos · Home renovation · Canvas Work Manager"), rebuilt on a live rename; the context is read lazily (an eager inject is a Router cycle) |
| `NavigationContext`, `ProjectPlace`, `rootLevelOf` | `core/shell/`, `core/shell/sidebar/tree-model.ts` | Slice 81: the project route's place (keyed, not cleared; a not-found `missing` marks nothing, a failed one keeps the rows, Slice 85.2 R20) and its handlers; the tree's root level derived from the place over the projects read, with `treePathOf` and `RootLevel.currentPath` |
| `Sidebar`, `ProjectTreeItem`, `TopBar` | `core/shell/sidebar/`, `core/shell/top-bar/` | Presentational; the tree has two levels (Slice 81, B): outside a project Home (Calendar and Search return when Slices 18 and 21 build them, Slice 85.4 RP), the Projects label with New project and the live roots as links, and Settings with AI & Agents and Archived projects; inside one an action row (the Workspace (the chevron with its word, named "Workspace: Home, projects and Settings", Slice 85.2 R12), which goes up with focus on the current root's row, and, only while a project shell has registered handlers, + Workstream at its end: a ghost button with the plus and its word, named "Add workstream", described "in &lt;root&gt;" or, `aria-disabled`, by an archived root's reason (Slice 85.2 R16, which removed the pencil and its menu)), then the root's row, its enabled pages ending, under the same condition, in the quiet row Choose pages…, and its workstreams, each with children carrying a disclosure ("Show/Hide &lt;name&gt;’s workstreams", `aria-expanded`; the current item's ancestors and the current item itself open (Slice 82.3, R4.1), keyed by place so a refresh keeps one the person closed, the person's choices kept within a root; indentation at every level, `--space-4` to the fourth and `--space-2` deeper, with a hairline guide per nested list, pages and workstreams sharing a text column and the done mark the disclosure's trailing column (Slice 85.2 R11); long names wrap between words, the "Archived" mark inside the name's text so it wraps with them; archived rows muted by a contrast-passing token colour); icon-only controls marked `data-tooltip` show their `aria-label` as a themed tooltip on hover and keyboard focus, which Escape hides without leaving the control; nothing in the tree is underlined (`showTopLevel()` goes up without navigating and marks the current root `aria-current="location"`, drawn there marked Archived if the read left it out; any place change or plain link activation resets it); exactly one current item, drawn by the global `.tree-link` row's bar and weight, except on a place the tree does not hold (not found, `/calendar`, `/search`), which marks none (Slice 85.4 RP); `TopBar` renders the Menu and reports it, `Sidebar` says "Loading projects…" until a read answers, with an empty tree "No projects yet", or with `hasArchived` "No active projects." and a link to Settings › Archived projects (Slice 79), renders a failed read through `FailureMessage` politely with Try again (Slice 78), focuses its visibly labelled "Project name" field when New project opens the form and again after a failed create, whose `ShellStore.createError()` `Failure` ("Couldn’t create “X”. Try again.", the reason under Details) shows beside the form as an inline alert that describes the field (Slice 78); a blank name is refused in the `novalidate` form with "Enter a name." beside the field, which keeps focus |
