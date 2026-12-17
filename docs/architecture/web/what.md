# What the web app is made of

## Components

Two views of the same set, because one diagram of all nine components crosses its own
edges. First the shell — what composes the app, and the only parts that speak to the host:

```mermaid
C4Component
  title web — the shell and its edges
  Container_Boundary(web, "web (Angular 22, :4200)") {
    Component(app, "App + app.config.ts", "composition root", "Provides the four adapters; mounts the dev panel shell globally, deferring controls on opening")
    Component(core, "core/", "boundary and shell", "gateway, identity, live, config, shell, theme")
    Component(proto, "prototype/", "tooling", "dev panel, state inspector, design lab, control port")
  }
  System_Ext(host, "prototype-host", "/api, /prototype, SSE")
  Rel(app, core, "provides adapters for")
  Rel(proto, core, "PrototypeSettings, ThemeService")
  Rel(core, host, "fetch + EventSource")
  Rel(proto, host, "PrototypeHttpControl → /prototype/*")
  UpdateRelStyle(app, core, $offsetX="0", $offsetY="-70")
  UpdateRelStyle(proto, core, $offsetX="0", $offsetY="-70")
  UpdateRelStyle(core, host, $offsetX="-60", $offsetY="-30")
  UpdateRelStyle(proto, host, $offsetX="60", $offsetY="-30")
```

`core/` never depends on `prototype/`: the dev panel hangs off `App`, the view's
composition root, which is the one place a development surface may attach to a
production-shaped shell.

The hosted build (Slice 87) replaces the top of that picture and leaves the rest alone:

```mermaid
flowchart LR
  main["main.hosted.ts"] --> happ["HostedApp<br/>AppShell, no dev panel"]
  main --> hcfg["hostedAppConfig"]
  hcfg --> hid["HostedIdentityProvider<br/>/api/me, 401 → SIGN_IN"]
  hcfg --> hgw["withSignInOnUnauthorized<br/>(PrototypeWorkManagerGateway)"]
  hcfg --> hlive["HostedLiveUpdates<br/>same-origin EventSource"]
  hcfg --> hroutes["hostedRoutes<br/>routes without prototype/*"]
  hid --> signin["/auth/sign-in"]
  hgw --> signin
  hlive --> signin
```


Then the features. None of them reaches the host directly — every one goes through the
adapters `core/` provides:

```mermaid
C4Component
  title web — features over core
  Container_Boundary(web, "web (Angular 22, :4200)") {
    Component(projects, "features/projects", "project workspace", "shell, page settings, pages, canvas, sections, shortcuts")
    Component(core, "core/", "boundary and shell", "gateway, identity, live, config, shell, theme")
    Component(dashboard, "features/dashboard", "/app", "widget registry over one read")
    Component(tasks, "features/tasks", "task UI", "TaskRow, drawer, per-section store")
    Component(activity, "features/activity", "feed", "ActivityFeed, ActivityStore")
    Component(settings, "features/settings", "workspace settings", "agent grants, archived-project recovery")
  }
  UpdateLayoutConfig($c4ShapeInRow="3")
  Rel(projects, core, "gateway, live, identity")
  Rel(dashboard, core, "gateway, identity, live")
  Rel(tasks, core, "gateway, live")
  Rel(projects, tasks, "Task List section")
  Rel(projects, activity, "Recent Activity section")
  Rel(dashboard, activity, "Recent Agent Activity widget")
  UpdateRelStyle(projects, core, $offsetX="0", $offsetY="-70")
  UpdateRelStyle(dashboard, core, $offsetX="0", $offsetY="-70")
  UpdateRelStyle(tasks, core, $offsetX="160", $offsetY="0")
```

## The route map (§68)

| Route | Component | Notes |
|---|---|---|
| `/` | redirect → `/app` | `pathMatch: 'full'`, or it swallows every URL |
| `/app` | `DashboardPage` | |
| `/projects/:projectId/pages/:pageKind` | `ProjectWorkspaceShell` | Declared before the shorter route or it would never match |
| `/projects/:projectId` | `ProjectWorkspaceShell` | A root opens on Home; a subproject on its work canvas |
| `/calendar` | `CalendarPage` (lazy) | Not built yet (Slice 18): `UnavailablePage` with Go to Home, not in the sidebar, marks nothing current (Slice 85.4 RP); lazy since Slice 79 (Q8 (a)) |
| `/search` | `SearchPage` (lazy) | Not built yet (Slice 21): as `/calendar` (Slice 85.4 RP); lazy since Slice 81 (Q12 (a)) |
| `/settings` | `SettingsPage` (lazy) | Lazy since Slice 81 (Q12 (a)); an Account group with Sign out where `SIGN_OUT` is provided (hosted, Slice 87) |
| `/settings/agents` | `AgentConnectionsPage` (lazy) | §53; lazy since Slice 79 (Q8 (a)) |
| `/settings/archived-projects` | `ArchivedProjectsPage` (lazy) | Workspace recovery, independent of optional Archive pages; lazy since Slice 80 (Q1 (a)); its intro says sections and tasks are only in a project’s Archive (Slice 82.3 R4.3) |
| `/prototype/design` | `DesignLabPage` (lazy) | §67 |
| `/prototype/state` | `StateInspectorPage` (lazy) | §46, §68 |
| `**` | `NotFoundPage` | §68 — "This page doesn’t exist", Go to Home |

## Page → Store → Gateway (§19)

```mermaid
flowchart LR
  page["Page / section component"] -->|intent| store["Feature store (signals)<br/>provided at the owning component"]
  store -->|calls| gw["WorkManagerGateway<br/>(interface, injected by token)"]
  gw -.->|implemented by| adapter["PrototypeWorkManagerGateway<br/>fetch, URLs, GatewayError"]
  adapter --> host["host /api/*"]
  live["LiveUpdates (interface)"] -->|frame| store
  store -->|signals| page
```

Writes cross the same seam as strict shared envelopes. For example,
`tasks.complete(id)` returns `{ task, operation }`; the adapter validates both fields and the
store paints `task` and reports the receipt through `OPERATION_HISTORY_REPORTER` to the project
header's history (Slice 41).

## Inventory

| Part | Path | Role |
|---|---|---|
| `App`, `appConfig`, `routes` | `src/app/app.ts`, `app.config.ts`, `app.routes.ts` | Bootstrap, adapters, route map |
| `HostedApp`, `hostedAppConfig`, `hostedRoutes` | `src/main.hosted.ts`, `src/app/app.hosted.ts`, `app.config.hosted.ts`, `app.routes.hosted.ts` | The hosted build's bootstrap, adapters and routes (Slice 87) |
| Hosted adapters | `src/app/hosted/` | `HostedIdentityProvider`, `HostedLiveUpdates`, `withSignInOnUnauthorized`, `SIGN_IN` — [core](core/overview.md) describes how they fit the ports |
| Core | `src/app/core/` | [core](core/overview.md) |
| Projects | `src/app/features/projects/` | [projects](projects/overview.md) |
| Dashboard | `src/app/features/dashboard/` | [dashboard](dashboard/overview.md) |
| Tasks | `src/app/features/tasks/` | [tasks](tasks/overview.md) |
| Prototype tooling | `src/app/prototype/` | [prototype-tooling](prototype-tooling/overview.md) |
| Activity | `src/app/features/activity/` | `ActivityFeed`, `ActivityStore`; current-name display with captured-label fallback supplied by the host; a `project.section_*`, `project.page_*` or `project.shortcut_*` event's line is its write-time `summary` ("Added the Lighting jobs section", "Enabled the Reflections page"), since it records against its project (Slice 84 R5.1), and so is a `digest.*` event's ("Wrote the daily digest"), which records against the agent's connection (Slice 88); each actor is a `.pill` with an `IconName` mark and a **User**, **Agent**, or **System** label based on the recorded actor, never inferred from the display name; rows that arrive after the feed's first render fade in with opacity only (`activity__row--arriving`), and both hosts mount it only after their read lands; a row puts the event's words on their own line above the badge and the time, at every width ([decision](../../decisions/2026-12-widget-rows-put-the-title-above-the-meta.md)) |
| Settings | `src/app/features/settings/` | `SettingsPage`; `agents/AgentConnectionsPage` (Connect agent in the header opens `AgentConnectDialog`, a name and `AgentPermissionGroups` with the four reads preset and the grants sent in the groups' order, then a setup step built by `agentClientSettings` from the setup's `auth` — a token with HTTP and stdio snippets for `bearer`, a connector address and a `claude mcp add --transport http` command for `oauth` — with focus on the token or the address; Done focuses the new card's heading; each live card's Connection setup (named "Connection setup for X", as Revoke is named by its agent) reopens the same step from `agents.setup`, with Try again on a failed read, and closing it focuses that button; each agent's permissions a fieldset under its name; a failed change said in that card as "Couldn’t change &lt;permission&gt; for &lt;agent&gt;." and `writeFailure`'s ending (Try again, or why a refusal was refused), linked from the box, the reason under Details; Revoke named by its agent; a failed list read is a `FailureMessage` with Try again; Revoke opens `AgentRevokeConfirm`, which keeps a failure in itself (after a refusal Cancel alone stays), and a revoked card draws one sentence after its Revoked pill ("It can’t make calls, and none of its permissions apply.", Slice 85.2 C3) and no grant, Revoke or Connection setup; with Modify tasks and not Read tasks a live card says what that allows (`data-agent-tasks-without-read`, C3); each card has a `role="status"` line: "Saving…", then "Saved. X’s next call uses it." for `TOAST_DISMISS_MS`, or, after Revoke, the revoked card's one sentence (`REVOKED_SENTENCE`), drawn statically instead only while that line is empty (Slice 84 R8); the grant is `AgentPermissionGroups`' five groups (eight grants; the fifth, Daily digest, is Write daily digest, Slice 88), two columns from 48rem, in a card capped at `--layout-reading-width`; busy is per card, `aria-disabled` with the saving card's clicks prevented, so other cards stay operable), `AgentConnectionsStore`; `archived-projects/ArchivedProjectsPage`, `ArchivedProjectsStore`; Appearance is a group of shared `.radio`s |
| Places not built yet, not found | `src/app/features/calendar/`, `features/search/`, `shared/components/placeholder-page/` | `CalendarPage`, `SearchPage` (Slice 85.4 RP: plain words over `UnavailablePage`, no slice or §), `NotFoundPage`; the `placeholder-page/` folder holds only `NotFoundPage` since `PlaceholderPage` was deleted (85.4) |
| Unavailable page | `src/app/shared/components/unavailable-page/` | `UnavailablePage` — the shared layout of an unavailable project, the `**` page and the two places not built yet (`/calendar`, `/search`): route-focus heading, one sentence, Go to Home, no Try again or Details; a caller may project one more control |
| Markdown renderer | `src/app/shared/components/markdown-renderer/` | `renderMarkdown` and `MarkdownRenderer`, loaded with the section body |
| Breadcrumb | `src/app/shared/components/breadcrumb/` | `Breadcrumb`, `BreadcrumbItem`: `nav aria-label="Breadcrumb"` over an `ol`, ancestors as themed pill links (no underline, 44 px on touch with wrapped rows `--space-1` apart, a `ButtonBorder` under forced colours), the current item last as text with `aria-current="page"`; the `inline` variant has no landmark and nothing current, its links `.link--inline` (Slice 81); `parentOnlyNarrow` draws only "‹ Parent" below 48rem (Slice 85.1 R9) |
| Icons | `src/app/shared/components/icon/` | `Icon` and `ICON_NAMES`: the one monochrome SVG set for app-owned marks; the owning control or text carries the accessible name |
| Tokens and base styles | `src/styles/_tokens.scss`, `_base.scss` | §21's custom properties, both themes, the knob layer |
| Control primitives | `src/styles/_controls.scss`, `_control-states.scss` | Slice 72's global control classes and their shared state mixins; `.state-message` in its loading, failed, empty and archived variants (slices 78, 79); `.choice-group`, the F2 joined row of `aria-pressed` buttons whose pressed segment carries a check (Slice 85.2) |
| Date words | `src/app/shared/dates/` | `calendarDate`, `instant`, `dateRange`, `dateRangeParts` and the `calendarDate`, `instant` and `dateRange` pipes (Slice 84): every displayed date as "4 Sep 2026" and instant as "24 Aug 2026, 15:32", UTC, the year always; unparseable values print as stored ([decision](../../decisions/2026-12-dates-read-one-way.md)) |
| Date field | `src/app/shared/controls/date-field.ts`, `.html`, `.scss` | `DateField` (`app-date-field`), `parseDayFirst` and the refusal sentence (Slice 85.2 R22, replacing 82.1's `date-entry.ts`): a text field that reads "18 Sep 2026" and parses day first ("18 Sep 2026", "18 9 2026", "18/9/2026", "2026-09-18"), with a calendar button that opens a visually hidden native date input's picker; a typed date commits once on blur, Enter or a flush, `''` clears, and a partial entry or a year outside 1000–9999 is refused. The drawer's Due date and Project details' date use it; the dev panel's simulated day stays native |
| Task owner link | `src/app/shared/projects/task-link.ts` | `taskOwnerLink`, `OwnerLink` (Slice 82.1): route, `section-` fragment and `?task=` for every task title outside its list |
| Project status label | `src/app/shared/projects/project-status-label.ts` | `projectStatusLabel`, `PROJECT_STATUS_LABELS` (Slice 82.3): one display casing per project status ("On hold") for the header's chip, More, the archive confirmation, Todos, Reflections' workstream subjects, the restore choice and the restore toast |
| Restore choice | `src/app/shared/projects/` | `RestoreStatusChoice` (slice 79): one option list in one casing, Active preselected and visible, emits the status; Archive's workstream rows and Settings › Archived projects render it |
| Lift primitives | `src/styles/_lifts.scss`, `src/app/shared/lifts/` | Native lift paint, opener/fallback focus, single transient owner, menu keys, the dialogs' Tab wrap (`focus-wrap`) and the light-dismiss guard (`dismiss-guard`) |
| Storybook | `.storybook/` | `@storybook/angular-vite`; stories beside components |
| Lints | `scripts/check-design-tokens.mjs`, `scripts/expect-failure.mjs` | The token lint and its self-test |


The styling layer consists of `_tokens.scss` (theme bases, derived planes, focus, motion and shared constants), `_breakpoints.scss` (CSS-free reflow thresholds), `_base.scss` (ground and shared focus-visible ring), `_controls.scss` (the control primitives, imported after base) and `_lifts.scss` (native lift/menu classes imported after controls), plus `_control-states.scss` (no-output state mixins shared by the primitives, the base focus ring and the Lab).


Slice 77 adds object-row to the global control primitives, applied by task rows, Todos, dashboard lists, Timeline, ActivityFeed and ArchivedRegion. The title is the interactive target; checkbox, metadata, context and tools remain separate slots. Below 40rem (Slice 81.1, after Gate 2) the title takes the row's width after the control and the tools sit under it at the row's end, beside the metadata, so no tool squeezes a title into breaking inside a word. Reflections stays prose without an accent rule.
