# Why the web app is shaped this way

## The problem it solves

The prototype's product questions are mostly questions about *feel* — what a project
page should be, whether nesting helps, which sections deserve to exist (§2) — and feel is
answered in a browser. The application therefore has to be fast to change: a section
type is a folder and a registry line, a widget is a folder and a registry line, and no
change to how data is fetched should ripple through components (§19, §29, §65–§66).

## Forces

- **The UI must survive into the MVP** (§70): components depend on gateway interfaces
  and an identity interface so that swapping the prototype host for a real API is an
  adapter change (§8, §10, §72).
- **No global mega-store** (§20): two Recent Activity sections on two pages are two
  different questions; a page-scoped store answers each.
- **Optimistic writes must be observable** (§63): the injection that makes them
  testable has to sit where the revert happens — in the client.
- **Live frames must not flicker** (§62): an agent's write or a reconnect must never
  paint a skeleton over a page someone is reading.
- **Design changes must be cheap** (§21–§22): every colour, spacing and radius is a
  token; a theme is one attribute; the Design Lab's knobs move both themes.

## The shape, and the alternatives rejected

**Standalone components, Signals, zoneless, `@angular/build`.** The default Angular 22
shape; no NgModules, no zone.js. Consequence: Storybook has to run on the preview Vite
framework rather than the stable webpack one, which needs `zone.js` and
`@angular-devkit/build-angular` ([decision](../../decisions/2026-08-storybook-runs-on-the-vite-framework.md)).

**Interfaces behind injection tokens for everything that crosses to the host.**
`WORK_MANAGER_GATEWAY`, `IDENTITY_PROVIDER`, `LIVE_UPDATES` and `PROTOTYPE_CONTROL`. The
composition roots, `app.config.ts` and (Slice 87) `app.config.hosted.ts`, are the only files
that name a concrete adapter. The hosted build swaps its root through `angular.json` rather than
branching at runtime: no `core/` file reads a mode, and the hosted-only adapters live in
`src/app/hosted/` ([decision](../../decisions/2026-12-hosted-mode-lifts-production-oauth.md)). The gateway interface grows
only with implementations — no stubbed members
([decision](../../decisions/2026-08-gateway-surface-grows-with-implementations.md)).

**Feature-scoped stores, provided at the component that owns the question.** A Task
List section provides its own `TaskListStore`; a page provides its `ProjectPageStore`;
the workspace shell provides `ProjectWorkspaceStore`. Rejected: one store per entity at
root — §20 names it as the thing to avoid, and the split between a project's record and
a page's sections is what let Todos mount without the header vanishing.

**Registries for the three open-ended lists.** `SECTION_REGISTRY`,
`DASHBOARD_WIDGET_REGISTRY` and `PROJECT_PAGE_REGISTRY`: adding a kind is its own folder
plus one line, and each registry's spec pins the list so a change is deliberate.

**Latency and failure injection in the gateway.** So the panel can prove a row paints
complete while the request has not started, and reverts when it fails
([decision](../../decisions/2026-08-latency-and-failure-live-in-the-client.md)).

**Quiet re-reads on live frames; loud reload on `prototype.reloaded`.** Ordinary
mutation and reconnect reads set no loading flag and clear no data; a host-state change
reloads the page because everything derived changed at once
([decision](../../decisions/2026-08-live-recovery-invalidates-derived-views.md)).

**Receipts go from the store to the header's history, never into a component.** Write responses
are validated as `{ entity, operation }`; the feature store unwraps the entity at its existing commit
point and reports the receipt through core's `OPERATION_HISTORY_REPORTER`, which the project
workspace binds to its `ProjectHistoryStore`. The header's Undo and Redo read the server summary,
so no presentational component knows a receipt (Slice 41, [decision](../../decisions/2026-09-project-header-history-controls.md)).

**Eager feature routes, lazy prototype routes.** Lazy boundaries are one more thing to
move when a feature moves; the two `prototype/*` routes are lazy because most sessions
never open them. Calendar, Search, Settings, Settings › Agents and Settings › Archived projects are
the five lazy feature routes: they are opened less than the dashboard and the projects, and loading
them on demand kept the initial bundle under its ceiling in Slices 79, 80 and 81 rather than raising it. The router prefetches every lazy route once the first navigation settles, so a first click does not wait for a chunk, and every `@defer (when …)` block prefetches on idle for the same reason ([on-demand loading](../../decisions/2026-11-on-demand-loading-and-prefetch.md)). `App` mounts the eager development-panel shell globally; its controls
load only when it opens ([decision](../../decisions/2026-08-initial-bundle-budget.md)).

**Tokens structured around the knobs.** Each theme block holds only base literals and
every derived token is expressed once under `:root`, so a Design Lab knob moves both
themes; the token lint permits literals in exactly one file
([decision](../../decisions/2026-08-design-lab-tokens-are-session-knobs.md)).

## Consequences

- A production adapter replaces `prototype-work-manager-gateway.ts` and nothing else.
- Every component test runs with a fake gateway from `core/gateway/testing`; no test
  needs the host.
- The initial bundle is over its 850 kB *warning* budget and under the 1150 kB error budget; the
  warning remains visible and the hard ceiling is watched rather than hidden by raising both.
  Zod is imported as a namespace (`import * as z from 'zod'`), so its locales stay out of the
  bundle ([decision](../../decisions/2026-11-on-demand-loading-and-prefetch.md)).
- A store that forgets its in-flight guard will have a live frame overwrite its
  optimistic write — the defect class that closed Slice 16 and Slice 17.

## Decisions that shape this system

- [Markdown source and rendering](../../decisions/2026-10-markdown-source-and-rendering.md) — source ownership, safe lazy rendering and explicit draft handling.

- [Actionable Archive and archived-project recovery](../../decisions/2026-09-actionable-archive-and-archived-projects.md) — workspace Settings provides root recovery independently of any project page.

- [The gateway interface grows with its implementations](../../decisions/2026-08-gateway-surface-grows-with-implementations.md)
- [Hosted mode lifts §80's production OAuth for one origin](../../decisions/2026-12-hosted-mode-lifts-production-oauth.md) — the second composition root
- [Agents connect to a per-connection URL](../../decisions/2026-12-agents-connect-to-a-per-connection-url.md) — the connect dialog's `oauth` step
- [A theme change lasts the session, not the persona](../../decisions/2026-08-theme-selection-is-session-only.md)
- [Latency and failure injection live in the client, not the host](../../decisions/2026-08-latency-and-failure-live-in-the-client.md)
- [How live reconnects recover derived project views](../../decisions/2026-08-live-recovery-invalidates-derived-views.md)
- [The activity feed composes its line](../../decisions/2026-08-activity-feed-composes-from-parts.md)
- [Home's rows put the title on its own line, above the meta, at every width](../../decisions/2026-12-widget-rows-put-the-title-above-the-meta.md) — widget and activity rows stack
- [Historical Activity identity survives a removed task or reflection](../../decisions/2026-09-historical-activity-identity.md)
- [The initial bundle budget is set deliberately at 850 kB](../../decisions/2026-08-initial-bundle-budget.md)
- [On-demand loading: what may leave the initial bundle, and how it is prefetched](../../decisions/2026-11-on-demand-loading-and-prefetch.md)
- [Storybook runs on the Vite framework, not the webpack one](../../decisions/2026-08-storybook-runs-on-the-vite-framework.md)
- [The Design Lab is a route with live knobs, not a third theme](../../decisions/2026-08-design-lab-tokens-are-session-knobs.md)

Each subsystem's `why.md` carries its own.

## The Slice 70 redesign direction (Gate 1, 2026-10-14)

The user chose the frosted-glass **Depth** direction. The eight principles and the glass
constraints act as its acceptance rules: reported contrast over the worst backing, solid fallbacks, motion only
through transform and opacity, and every value a token
([decision](../../decisions/2026-10-frosted-glass-depth-direction.md),
[direction](../../roadmap/70-ui-ux/direction.md)).

Gate 3 later accepted the [comb routes and priority](../../decisions/2026-11-comb-routes-and-priority.md),
the [S2 threshold](../../decisions/2026-11-overhaul-s2-stop-threshold.md) and the [T08 exception](../../decisions/2026-11-t08-baseline-exception.md).
The second comb's Gate 3 (Slice 85) [routed its S2 records to Slice 85.1](../../decisions/2026-12-second-comb-routes-to-85-1.md)
and set [a targeted close-out after 85.1](../../decisions/2026-12-targeted-close-out-after-85-1.md).

The same gate also decided four more things. Theme behavior and split accents are implemented;
Slice 81 built the one navigation tree and the workstream creation default (Parent is the open
workstream, and a new workstream opens). Task quick-add preserves selection without opening
details (Slice 73).

- The theme follows the device preference and persists an explicit choice
  ([decision](../../decisions/2026-10-theme-follows-device-and-persists.md)).
- The split accents stay ([decision](../../decisions/2026-10-accents-stay-split-per-theme.md)).
- Navigation condenses into one tree ([decision](../../decisions/2026-10-one-navigation-tree.md)).
  Its 2026-12-12 amendment (Slice 85.4 RP) takes Calendar and Search out of the top level until
  Slices 18 and 21 build them: a link to a page that only says it is not there yet presented an
  unbuilt place as a working one. Their routes stay, render `UnavailablePage` in plain words, and,
  like the not-found page, mark no item current.
- Two creation defaults change: Add workstream defaults to the open workstream, and adding a task
  does not open its details ([decision](../../decisions/2026-10-creation-defaults-follow-the-open-work.md)).

Slice 71's blur checkpoint selected [V2](../../decisions/2026-10-depth-blur-budget.md):
blurred panes and translucent sheets without blur. The isolated spike is measured;
product token adoption uses this rule in Slice 71.

## Spec sections

§4 stack · §8–§10 boundary, gateway, adapter · §18 identity · §19–§23 UI architecture,
stores, tokens, themes, shell · §62–§63 live updates and optimistic UI · §65–§68 feature
structure, section structure, design lab, route map · §69 component tests.


Slice 71 adopts Depth using [V2](../../decisions/2026-10-depth-blur-budget.md): blurred panes and unblurred translucent sheets. Contrast is reported under the user amendment, rather than gating the demo tints. [Breakpoints beside the tokens](../../decisions/2026-10-breakpoints-beside-the-tokens.md) preserve existing reflow without emitting global token CSS per component.

Slice 72 builds the control primitives as [global classes over native elements](../../decisions/2026-10-control-primitives-are-global-classes.md) and app-owned icons as [one monochrome SVG set](../../decisions/2026-10-app-icons-are-one-svg-set.md), while user emoji stay content. Both are adopted on every product surface. Global classes keep every native behaviour the e2e suite relies on and add no JavaScript; the price is that Angular's encapsulated component rules outrank them, so adopting a primitive means deleting the component's own control paint rather than overriding it. Slice 72.1 gives [ghost buttons a faint edge at rest](../../decisions/2026-10-ghost-buttons-have-a-faint-resting-edge.md), because without one they read as labels.

Native lifts escape canvas containment and use browser light dismissal and modal inertness
without another overlay dependency ([top-layer decision](../../decisions/2026-10-lifts-use-the-top-layer.md)).
Their explicit opener/fallback rule keeps focus predictable across menus and deferred dialogs.
[Route focus](../../decisions/2026-10-route-focus-lands-lost-focus.md) recovers only lost focus,
so feature-owned hand-offs retain priority.
A successful Try again moves focus from its leaving button to the
[recovered region's heading](../../decisions/2026-11-focus-after-try-again-goes-to-the-heading.md).
[More's menu and details dialog](../../decisions/2026-10-more-is-a-menu-with-a-details-dialog.md)
separate immediate choices from a single-commit draft.

[One toast with receipt Undo](../../decisions/2026-10-feedback-is-one-toast-with-undo.md) replaces the separate confirmation surfaces and [says one short message, a longer reason opening from View details](../../decisions/2026-11-toasts-say-it-short-with-view-details.md), and [feedback stays on the object](../../decisions/2026-10-feedback-stays-on-the-object.md) keeps pending, saved and failed states on the row, field or card they concern; [Archive routing](../../decisions/2026-10-archive-is-always-visitable.md) no longer depends on a navigation toggle.

Dialogs end with their commit, Cancel first, in one shared `.lift__actions` footer, so the destructive "Archive all" sits away from Cancel ([dialog actions end with the commit](../../decisions/2026-11-dialog-actions-end-with-the-commit.md), Slice 82.2).

Revoking an agent is confirmed and said to be permanent, with no Undo: the domain treats Revoke as the end of a connection, and reconnecting is one dialog away ([decision](../../decisions/2026-12-revoking-an-agent-is-confirmed-and-permanent.md), Slice 83).
