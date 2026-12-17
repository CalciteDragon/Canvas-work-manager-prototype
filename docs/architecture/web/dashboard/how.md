# How the dashboard works

## Runtime flow

1. `/app` activates `DashboardPage`, which provides `DashboardStore`.
2. The store reads the persona's widget list from `IDENTITY_PROVIDER`, looks each
   visible type up in `DASHBOARD_WIDGET_REGISTRY`, and merges every definition's
   `queryFrom(config)` into one query (for example `upcomingDays`).
3. One call to `dashboard.load(query)` returns §24's content; each widget renders its
   slice of it inside `DashboardWidgetFrame` at the size the layout names.
4. A failed read is a `Failure` by `readFailure`'s code rule ("Couldn’t load Home.", or the unreachable sentence) rendered as the page's one alert with
   Try again, which calls `load()` and keeps the failure, busy, until it answers. A definition's
   `failureOf(dashboard)` lets the frame render a widget's own failure in its place without
   mounting the widget; only the digest has one. Its Try again emits `retry`, and the page calls
   `retryDigest()`, a quiet re-read with `digestPending` for the frame's `pending`.
5. On a live frame the store re-reads quietly (every type but `agent_connection.*`, so
   `digest.written` refreshes the digest, Slice 88); on `prototype.reloaded` the tab reloads. The Recent
   Agent Activity widget reuses `ActivityFeed`, so a removed row displays its captured historical
   label supplied by the host rather than disappearing.
6. In an empty workspace (Slice 79) the page's optional `SHELL_COMMANDS` says
   `workspaceEmpty()`, and its `@defer (when shell?.workspaceEmpty())` loads `FirstRunBlock`. Since
   Slice 85.1 R6 the block renders alone while the workspace is empty: the page's failure, loading
   and widget grid sit under `@if (!shell?.workspaceEmpty())`, so the block's "Start your first
   project" heading is the first after the h1, with New project and "or connect an agent"
   (`data-first-run-agents`, to `/settings/agents`). New project calls `requestCreate()`: the shell opens its sidebar form, through the
   Menu when narrow. A `when` trigger loads once and never unloads, so the block itself hides
   when the first project arrives. Outside `AppShell` (stories, specs) the token is absent and
   there is no first run.

   Tile widths (Slice 85.1 R5): `DashboardPage.spans` is `tileSpans(sizes)` from `tile-spans.ts`,
   which packs tiles into rows of twelve in order, closes a row when the next tile does not fit, and
   stretches each row's last tile to its edge. Each tile sets `--tile-span`, and `.dashboard__tile`
   takes `grid-column: span var(--tile-span)`; below `$workspace-narrow` every tile spans twelve.
7. The digest renders its prose, then up to five of `today.overdue` as `data-digest-overdue`
   rows linking through `taskOwnerLink` (`shared/projects/task-link.ts`), then "and N more overdue" when there are more
   (Slice 79). Like every widget row, it stacks its title, meta and project on their own lines. A `null` digest never mounts the widget, so the failure shows alone.
   Its source line is `authorLine` for `source: 'agent'` — "Written by &lt;author&gt;, &lt;instant&gt;", the
   shared `instant` format in UTC — and otherwise the provider line, plus
   `data-widget-digest-hint` "Ask your agent to write today’s digest." under the built-in one
   (Slice 88). The overdue rows stay beneath either.
8. Switching persona reloads the page; the new persona's list and query produce a
   different dashboard with nothing in this feature knowing why.

## Key symbols

| Symbol | Kind | Role | Reference |
|---|---|---|---|
| `DashboardPage` | component | The page | [API](../../../api/components/DashboardPage.html) |
| `DashboardStore` | injectable | Layout ⋈ content | [API](../../../api/injectables/DashboardStore.html) |
| `FirstRunBlock` | component | Home's first run, deferred | [API](../../../api/components/FirstRunBlock.html) |
| `tileSpans` | function | Packs §25's minimum spans into full rows (Slice 85.1) | [API](../../../api/miscellaneous/functions.html#tileSpans) |
| `DASHBOARD_WIDGET_REGISTRY` | const | Type → component, `queryFrom` and `failureOf` | [API](../../../api/miscellaneous/variables.html#DASHBOARD_WIDGET_REGISTRY) |
| `DashboardWidgetDefinition`, `DashboardWidgetComponent`, `DashboardWidgetInputs` | interfaces | The widget contract | [API](../../../api/interfaces/DashboardWidgetDefinition.html) |
| `taskOwnerLink` | const | A task's owner link naming the task, shared by every widget's task rows (Slice 82.1) | [API](../../../api/miscellaneous/variables.html#taskOwnerLink) |
| `DashboardWidgetFrame` | component | Chrome and sizes | [API](../../../api/components/DashboardWidgetFrame.html) |
| `TodayWidget`, `UpcomingWidget`, `ActiveProjectsWidget`, `RecentProgressWidget`, `DailyDigestWidget`, `FunFactWidget`, `RecentAgentActivityWidget` | components | The seven widgets | [API](../../../api/components/TodayWidget.html) |

## Dependencies

**Depends on**

- [core](../core/overview.md) — `IDENTITY_PROVIDER` for the layout,
  `WORK_MANAGER_GATEWAY.dashboard` for the content, `LIVE_UPDATES`, and `SHELL_COMMANDS`
  (optional) for first run.
- `features/activity` — `ActivityFeed` inside the agent-activity widget; the page mounts tiles
  only once loaded, so a first load never fades and only later rows do (Slice 75).
- [contracts](../../contracts/overview.md) — `dashboard.ts` and `DashboardWidgetType`.
- [tasks](../tasks/overview.md) — the pure `taskMeta` formatter shared by Today, Upcoming and Recent Progress.

**Depended on by**

- [testing](../../testing/overview.md) — the web e2e journey ends on the dashboard.

## Invariants and lints

- **One read per load** — `dashboard-store.spec.ts`.
- **The registry list is pinned** — `widgets/registry.spec.ts`.
- **Config is read only inside the widget that owns it** — through `queryFrom`.
- **Widgets take data only**: a failed part of the dashboard is rendered by the frame from the
  definition's `failureOf` — `dashboard-widget-frame.spec.ts`, `daily-digest-widget.spec.ts`.
- **Every widget has an empty state**, verified in the browser against `empty`.
- **First run is markup in its own component**, never in `dashboard-page.html`: only a deferred
  block's dependencies load lazily, so markup left in the page would stay in the initial
  bundle — `dashboard-page.spec.ts`'s first-run cases.
- **Overdue rows print the date, not the time** — a defect only the browser showed,
  now a test.

## Commands

```bash
pnpm --filter web test -- dashboard
pnpm prototype:seed overdue-chaos && pnpm dev:host   # then move the date in the panel and watch /app re-derive
```

## Changing it

- **A new widget:** a folder under `widgets/`, a component implementing
  `DashboardWidgetComponent`, one registry line with `queryFrom` if it needs a query,
  and the registry spec's expectation. Widget types 8–9 of §24 already exist in the
  contract.
- **New content:** `DashboardService` and the `dashboard.ts` contract first; the widget
  reads its slice.
- **The trap:** deriving anything from `new Date()` in a widget. The host's one clock
  reading is what keeps the digest and Today in agreement; format on the client, never
  compute.

DashboardWidgetFrame uses --plane-sheet-background/filter, with solid fallbacks resolved centrally in the token stylesheet; its size and padding remain unchanged.


Today, Upcoming, Recent Progress and the digest's overdue list build owner URLs from DashboardTask.origin through `taskOwnerLink`: /projects/:id for work and /projects/:id/pages/:kind otherwise, plus section-:id and `?task=:id` (Slice 82.1), so the owner page can mark and focus the row. They render taskMeta from the tasks feature, passing the server's overdue flag, Today time-of-day and Recent Progress completed-date options. No browser clock derives the accent. Active Projects renders a workstream's ancestors as "Workstream in Website launch" (Slice 84 R4.3) and a root with no context line; its meta is one string from `meta()`, the project's own percentage followed by its measure when the formula is not count ("20% · by estimate points · 2 open · in 4 days", "entered by hand"; Slice 85.2 R14); project emoji use aria-hidden.

*Slice 82.2 (R5.3).* Home's Try again goes through `DashboardPage.retry()`: after `store.load()` answers with no error, it awaits the shell's `refreshProjects()` (optional `SHELL_COMMANDS`, a quiet re-read that never rejects), so the sidebar recovers with Home. A failed retry asks nothing of the shell.

*Slice 82.3 (R5.2, C82-CL-09).* Home's widget rows (Today, Upcoming, Recent Progress, the digest's overdue list
and Active projects) carry `.object-row--no-control` from `styles/_controls.scss`: they have no checkbox, so
the grid is remapped to title, meta and tools with the context spanning, and the title starts on the row's
padding edge.

*2026-12-04 (the user, at Slice 84's Gate 2).* A tile is narrow at every width, so `.widget-row` in
`widget-content.scss` stacks every widget row in one column: the title on row 1, the meta on row 2, the project
or ancestors on row 3. Beside the meta's `auto` column a 1024 px Today title was 50 px wide and broke inside words
(`note-2026-12-04-005`, C82-L1-001). The digest's own meta rule went with it. Recent Agent Activity's rows come from
the activity feed, which stacks the same way in `activity-feed.scss`
([decision](../../../decisions/2026-12-widget-rows-put-the-title-above-the-meta.md)).

*Slice 81.1 (R2.1).* `.dashboard` sets no padding: the shell's workspace padding is Home's one gutter, so at 375
the grid is the workspace's content width (327 px from x=24, not 263 px from x=56) and at 1440 Home's heading starts
where a project page's header card does ([decision](../../../decisions/2026-12-pages-keep-one-gutter.md)).

The Upcoming widget mixes upcoming task links with dated root projects and work items in one chronological list. It uses the same UTC calendar window as the task projection and excludes plain pages, archived and completed projects. Older dashboard responses without project deadlines still render their task rows.
