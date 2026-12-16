# Web

Workspace Settings now links to `/settings/archived-projects`. Its page reads the actor's
archived roots and currently restorable subprojects through `projects.archived()` and restores
through the shared `RestoreStatusChoice` (Active preselected and shown) with the existing project
gateway write. Root Archive shows the
domain's ready-only, parent-first list.

`apps/web` is the Angular 22 application on `http://localhost:4200` (§4, §19): the shell
with its sidebar and top bar, the dashboard, the project workspaces with their pages and
section canvases, the agent settings page, and the development tooling. It is
standalone-component, Signals-based and zoneless, styled with SCSS over CSS custom
properties, and it depends on the host **only** through gateway interfaces and one
`fetch`-holding adapter (§8).

**Code:** `apps/web/src/app` · **Styles:** `apps/web/src/styles/_tokens.scss`,
`_base.scss`, `_controls.scss`, `_lifts.scss` · **Tests:** `*.spec.ts` beside each file, run by `ng test` (vitest under
`@angular/build:unit-test`); `*.stories.ts` for Storybook · **Package:** `web` ·
**Depends on:** `@angular/*`, `@angular/cdk`, `@cwm/contracts`, `zod`, lazy `markdown-it`. Within the app, `core` imports only `shared/components/icon` and `shared/feedback` from outside itself (the tree's pencil menu, which used `shared/lifts`, went in Slice 85.2).

## Two builds

- **Local** (`ng serve`, `ng build`): `main.ts` bootstraps `App` with `appConfig`. These are the
  prototype adapters, the development panel, and the `/prototype/*` routes.
- **Hosted** (`ng build --configuration production,hosted`, Slice 87): `angular.json`'s `hosted`
  configuration points `browser` at `main.hosted.ts`, which bootstraps `HostedApp` with
  `hostedAppConfig` and `hostedRoutes`. That gives the same shell and features, a relative API
  base, `HostedIdentityProvider`, the gateway wrapped by `withSignInOnUnauthorized`, and
  `HostedLiveUpdates` (all in `src/app/hosted/`). It has no development panel, no
  `PROTOTYPE_CONTROL` and no `/prototype/*` routes. The host serves it at its public origin
  ([prototype-host / auth](../prototype-host/auth/overview.md)).

## Responsibilities

- Render §23's shell and §68's routes: `/app`, `/projects/:projectId`,
  `/projects/:projectId/pages/:pageKind`, `/calendar`, `/search`, `/settings`,
  `/settings/agents`, `/prototype/design`, `/prototype/state`, and a not-found page.
- Hold feature state in feature-scoped signal stores (§19, §20): `Page → Store →
  Gateway`, never a global store.
- Paint optimistic writes and revert them visibly on failure (§63).
- Validate write envelopes at the gateway boundary; feature stores unwrap the returned entity and
  report the operation receipt to the project history store. Header Undo/Redo cover the displayed
  project; a write's toast also offers receipt-specific Undo, including a descendant owner.
- Re-read the affected stores when the host announces a change (§62), quietly.
- Use design tokens for every colour, spacing and radius (§21); switch themes by one
  attribute (§22).
- Coordinate native top-layer lifts through shared opener/fallback focus and one-open-lift
  ownership; recover lost focus after user navigation through core's `RouteFocus`.
- Present confirmations in one toast slot docked in the content track and suppressed beneath
  modal lifts. Archive is always visitable for a root, independently of its navigation toggle.

## Not responsible for

- Rules or validation beyond what a form needs: every write goes to the host, and the
  host's answer is the truth ([domain](../domain/overview.md)).
- Knowing the transport: nothing outside `core/gateway`, `core/identity`, `core/live`
  and `prototype/control` names `fetch`, a URL or a status code.

## Subsystems

- [core](core/overview.md) — the boundary and the shell: gateway interfaces and the
  prototype adapter, identity, live updates, settings and flags, theme, `AppShell`.
- [projects](projects/overview.md) — the project workspace: shell, page settings and Add workstream,
  pages, the section canvas, section types, shortcuts, archive.
- [dashboard](dashboard/overview.md) — `/app`: the widget registry over one derived read.
- [tasks](tasks/overview.md) — `TaskRow`, the detail drawer and the per-section task
  store the canvas and the pages reuse.
- [prototype-tooling](prototype-tooling/overview.md) — the development panel,
  `/prototype/state`, the Design Lab, and the control port to the host's rig routes.

Smaller features that do not earn a folder of their own:

- `features/activity` — `ActivityFeed` and `ActivityStore` (§57), used by the Recent
  Activity section and the Recent Agent Activity widget; the feed composes its line from
  structured parts, including the host's captured label when a task or reflection has since been
  removed ([decision](../../decisions/2026-08-activity-feed-composes-from-parts.md)).
- `features/settings` — `SettingsPage` is a way in; `settings/agents` is §53's
  permission grid and revoke (`AgentConnectionsPage`, `AgentConnectionsStore`). Its connect dialog
  renders what the setup's `auth` says: for `bearer`, the token and HTTP and stdio snippets; for
  `oauth` (hosted), the connection's address and a `claude mcp add --transport http` command. Both children open
  with the breadcrumb "Settings › …" (Slice 81, L7-010).
- `features/calendar`, `features/search` — places not built yet: each renders `UnavailablePage` in
  plain words with Go to Home, and the sidebar does not list them until Slices 18 and 21 build them
  (Slice 85.4 RP).
- `shared/components/placeholder-page` — now holds only `NotFoundPage` (which renders
  `UnavailablePage`) and its spec; `PlaceholderPage` was deleted in Slice 85.4 and the folder kept
  its name.
- `shared/components/unavailable-page` — `UnavailablePage`, the way back from an unavailable
  project, an unknown address or a place not built yet: heading, one sentence, Go to Home.
- `shared/components/markdown-renderer` — safe source presentation, lazy with the Markdown body.
- `shared/components/breadcrumb` — `Breadcrumb` (Slice 81): the path to a place, above the project
  header's name and on Settings children, its links themed pills (44 px on touch); its `inline`
  variant writes Archive's origin path as content links inside the sentence.
- `shared/components/icon` — `Icon`, the one monochrome SVG set for app-owned marks (chrome glyphs,
  page kinds, section types, widgets, activity actors), listed in `ICON_NAMES`. User-chosen
  project emoji are content and never pass through it.
- `shared/controls/date-field.ts` — `DateField` and `parseDayFirst` (Slice 85.2 R22): a text field
  that reads "18 Sep 2026" and parses day first, with a calendar button over the native picker; the
  drawer's Due date and Project details share it, and a typed date commits once (Slice 82.1's rule).
- `shared/feedback` — `Toast` (one short message; a longer reason opens from its View details,
  slice 79) and `ToastSlot`; slice 78's `Failure` (`failure.ts`, the one
  translation from an error to a product sentence, its raw reason kept apart) and `FailureMessage`,
  which renders it with an optional Try again and the reason under a collapsed Details.
- `shared/projects/task-link.ts` — `taskOwnerLink` and `OwnerLink` (Slice 82.1): the one link to a task's
  owner, route, section fragment and `?task=`, used by every task title shown outside its Task List.
- `shared/projects` — slice 79's `RestoreStatusChoice`, the one "Restore as [status] · Restore"
  control: options from `ProjectRestoreStatusSchema` in one casing, Active preselected and shown,
  presentational (it emits the status; the caller writes). It imports only contracts. Archive's
  workstream rows and Settings › Archived projects render it.
- `shared/lifts` — `LiftFocus`, `LiftStack` and `menuKeys`; top-layer behavior stays in the
  owning component. `_lifts.scss` paints side lifts, sheets, popovers, dialogs and menus.
- `styles/_controls.scss` — slice 72's control primitives as global classes over native elements
  (`.button` in four ranks, `.icon-button`, `.tool`, `.field`, `.select`, `.checkbox`, `.radio`,
  `.pill`, `.link`, `.control-label`, `.danger-zone`, and slice 75's `.field-status` — saving,
  saved or failed beside a label, the saved one fading after 2 s — and slice 78's `.state-message`,
  the loading line and the failed region or inline form `FailureMessage` renders). `_base.scss` has the
  `.visually-hidden` utility for live regions, fixed to the viewport corner so a hidden region never
  stretches the document. Ghost buttons keep a faint edge at rest;
  icon buttons and tools stay borderless. Components position a primitive and never paint one.

## Read next

- [Why it exists and is shaped this way](why.md)
- [What it is made of](what.md)
- [How it works and how to change it](how.md)


Depth paints ground, pane and sheet containers from shared tokens. Fallbacks resolve in the token layer, and focus, weight, opacity, z-index and breakpoint constants are centralized.
