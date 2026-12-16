# Dashboard

`apps/web/src/app/features/dashboard` is `/app` (§24–§25): a widget surface answering
"what should I do today?", built from the persona's own widget list over one derived
read, `GET /api/dashboard`. Seven widgets exist — Today, Upcoming, Active Projects,
Recent Progress, Daily Digest, Fun Fact, Recent Agent Activity — each its own folder and
one line in `DASHBOARD_WIDGET_REGISTRY`, rendered in preset sizes inside a common
`DashboardWidgetFrame`.

**Code:** `apps/web/src/app/features/dashboard` and `widgets/` · **Tests:**
`dashboard-page.spec.ts`, `dashboard-store.spec.ts`, `widgets/registry.spec.ts` ·
**Parent:** [web](../overview.md)

## Responsibilities

- `DashboardStore`: join the **layout** (widgets and their config from
  `IdentityProvider`, since §25 puts them on `UserPreferences`) with the **content**
  (one gateway call whose query is merged from each visible widget's `queryFrom`).
- `DashboardPage`: render the registry's component for each visible widget in its
  `small | medium | wide | full` size; an unregistered type renders an honest note.
- Every widget has a real empty state; the digest says who wrote it: "Written by &lt;connection's
  name&gt;, &lt;instant&gt;" for one an agent wrote in the last 24 hours (Slice 88), otherwise that it is
  prototype-composed, with the hint "Ask your agent to write today’s digest." A failed
  dashboard read is one alert with Try again; a `null` digest fails only the digest's place,
  "Couldn’t write today’s digest." with Try again, and the other widgets stay (Slice 78).
- The digest lists up to five overdue tasks under its prose, each linking to its owner section,
  then a muted "and N more overdue" (Slice 79).
- Re-read on live frames, so an agent's completion moves Today and Recent Progress, and its
  `digest.written` replaces the digest; only `agent_connection.*` frames are skipped.
- `FirstRunBlock`: in a workspace with no projects at all, Home says what the product is for
  and offers New project (Slice 79); since Slice 85.1 it renders alone, headed "Start your first
  project", with a link to connect an agent, and the widgets wait for the first project.
- Tiles fill their rows: §25's sizes are minimum spans and each row's last tile stretches to the
  grid's edge (`tileSpans`, Slice 85.1). New project opens the shell's one creation form, the sidebar's.

## Not responsible for

- Deriving the content: `DashboardService` in the [domain](../../domain/overview.md)
  computes today, upcoming, active projects, recent progress, the digest and the
  clock-keyed Fun Fact in one read, from one clock reading.
- Configuring widgets from the UI — Slice 23, a planned candidate.
- Knowing whether the workspace is empty, or creating the project: both are the
  [shell's](../core/overview.md), read and asked through `SHELL_COMMANDS`.
- The activity feed component the agent-activity widget reuses — `features/activity`.

## Read next

- [Why it exists and is shaped this way](why.md)
- [What it is made of](what.md)
- [How it works and how to change it](how.md)

The common widget frame paints the shared Depth sheet plane without per-widget blur.


Task widgets expose title links to the owning section using the returned origin. Active Projects shows ancestor names; decorative project emoji are hidden from accessibility names. All listed rows use the shared object-row anatomy.
