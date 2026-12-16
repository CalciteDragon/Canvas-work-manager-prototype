# How core works

`ProjectGateway.archived()` reads the workspace-scoped result through the only concrete adapter,
`PrototypeWorkManagerGateway`; the adapter validates `ArchivedProjectsResultSchema` before
returning it. `projects.update(id, { status })` is the existing Restore write used by Settings.

## Runtime flow

1. `appConfig` provides `PrototypeIdentityProvider` as `IDENTITY_PROVIDER`,
   `PrototypeWorkManagerGateway` as `WORK_MANAGER_GATEWAY`, `PrototypeLiveUpdates` as
   `LIVE_UPDATES` and, from the tooling folder, `PrototypeHttpControl` as
   `PROTOTYPE_CONTROL`.
2. `PrototypeIdentityProvider` fetches `GET /api/me` with the `x-prototype-user` header
   it keeps (guarded `localStorage`), exposing the persona as a signal. Independently, an app
   initializer constructs `ThemeService` on every route; it applies the device scheme or a
   saved explicit browser choice to `<html data-theme>` and listens for device changes. Before it
   runs, `_tokens.scss` paints the device scheme for an `<html>` with no `data-theme`, so a light
   device does not flash dark ([amendment](../../../decisions/2026-10-theme-follows-device-and-persists.md)).
3. `PrototypeLiveUpdates` opens `EventSource(/prototype/events?user=…)`, parses each
   frame with `LiveEventSchema`, and fans it out to subscribed listeners; on error it
   reconnects with exponential backoff and tells listeners to recover.

   **Hosted build (Slice 87).** `hostedAppConfig` provides `HostedIdentityProvider`,
   `withSignInOnUnauthorized(PrototypeWorkManagerGateway, SIGN_IN)` and `HostedLiveUpdates`,
   with `PROTOTYPE_API_BASE_URL = ''`. `HostedIdentityProvider` fetches `/api/me` on the same
   origin with no persona header, and a 401 calls `SIGN_IN`, which assigns `/auth/login`. The
   gateway proxy wraps every method of the gateway tree; an `unauthorized` `GatewayError` calls
   `SIGN_IN` and still rejects to the caller. `HostedLiveUpdates` opens
   `EventSource('/prototype/events', { withCredentials: true })`. When the source goes `CLOSED`,
   it fetches `/api/me`: a 401 signs in and stops reconnecting. `SIGN_OUT` (defined in
   `core/identity`, `null` by default) is provided by the hosted root as `hostedSignOut`: it posts
   `/auth/logout` and goes to `/auth/signed-out`, and rejects without leaving if the logout fails.
   Settings shows its Account group only when `SIGN_OUT` is not `null`. Anything else, a network error
   included, reconnects on `PrototypeLiveUpdates`' capped backoff (`RECONNECT_BASE_MS`,
   `RECONNECT_CEILING_MS`). The host ends the stream when the session expires
   ([prototype-host / live-updates](../../prototype-host/live-updates/how.md)).
4. A gateway call builds the URL from `PROTOTYPE_API_BASE_URL`, adds the persona header,
   waits the configured delay, fails with the configured probability, then `fetch`es;
   a non-2xx envelope becomes a `GatewayError` with the host's code, message and details.
   Section responses and strict task/reflection/shortcut/page/project `{ entity, operation }` envelopes are
   parsed at this boundary; normalized no-ops preserve `operation: null` — which for a page toggle
   means the tab was already where the call asked it to go — a shortcut delete parses
   its 200 `{ shortcutId, projectId, pageId, operation }` body, and transition results remain
   discriminated by direction and operation. `ProjectPageGateway.setEnabled` answers
   `{ page, operation }`, validated so a host that stopped sending it fails here rather than
   silently; `ProjectGateway.update` answers `{ project, operation, cascaded? }` the same way since Slice 39.
   Every browser caller reports the receipt through `OPERATION_HISTORY_REPORTER` (Slice 41) —
   `ProjectGateway.create` answers the same validated `ProjectWriteResult` as update, with a
   required creation receipt. Root creation is initiated outside a project shell, so its inert
   reporter leaves the new project's header to read the history on navigation. No API route answers 204 any more, so the adapter has
   no body-less send path. `SectionGateway.remove` sends only the section id, with no policy or
   destination query parameters.
5. `AppShell` provides `ShellStore`, which loads projects, derives the tree
   (`ProjectTreeNode`), and re-reads on `project.*` frames. While a read runs with no tree yet the
   sidebar says "Loading projects…" (`aria-busy`), never "No projects yet". A failed read is a
   `Failure` by `readFailure`'s code rule ("Couldn’t load your projects.", or the unreachable sentence) in one polite `role="status"` region, with Try
   again, which calls `load()` again and keeps the failure, busy, until the read answers.
   The read is unfiltered (Slice 79): `projects()` and the tree leave archived projects out,
   `hasArchived()` says something archived exists, so an empty tree says "No active projects."
   with a link, "View archives", to `/settings/archived-projects`, and
   `workspaceEmpty()` is true only after a read answered (`answered()`) with no projects at all,
   never while loading or after a failure. With `nestedProjects` off the tree keeps only the
   roots, with no work under them (Slice 81: workstreams appear only under their root).
   The sidebar draws B's two levels from that tree and `AppShell`'s `projectPlace` input, read
   from `NavigationContext`, which `ProjectWorkspaceShell` publishes: `rootLevelOf`
   (`sidebar/tree-model.ts`) is the whole rule for the root level, including the loading case and
   the current item's path drawn in where the read does not list it (Q11 (a)). A failed load keeps
   the place (Slice 85.2 R20): `NavigationContext.publish` carries the previous place's rows into a
   `missing`/`failed` place (still `missing`, so the document title and `projectActions` see it), and
   `rootLevelOf` places the failed project with `treePathOf` (the root-to-project chain in the shell's
   tree), drawing the root's workstreams from the tree after a reload, with no pages. `RootLevel.currentPath`
   is the current item's ancestors below the root; the sidebar opens it. Not-found and undone places,
   and a failed project the read does not list, keep no root level. Destinations mark
   themselves with `routerLinkActive` + `ariaCurrentWhenActive`; the root level marks from the
   place. Trap: Settings' own link needs `exact`, or every Settings child marks two items.
   `ProjectWorkspaceShell.place` reads a new `projectId` before its load effect sets `loading`, so
   it calls anything not yet `missing` or failed "loading"; reading `loading()` alone published
   `missing` for a frame on every same-root move. `apps/e2e/navigation-tree.spec.ts` checks the
   marker's bar and weight in a browser, both themes and forced colours.
   The root level opens with an action row: Workspace (the chevron with its word since Slice 85.2 R12, named "Workspace: Home, projects and Settings") calls `showTopLevel()` and focuses the
   current root's row (the Projects label while the read has failed or not answered); + Workstream (`data-nav-add-workstream`, the action row's end) and Choose pages… (`data-nav-choose-pages`, the page list's last row; Slice 85.2 R16, which removed the pencil `EditProjectMenu`) are drawn only when `AppShell` passes
   `projectActions` — `navigation.hasHandlers()` and not a `missing` place (Slice 85.2 R20: a failed
   place's handlers can do nothing until a root loads) — true while a `ProjectWorkspaceShell` is
   mounted, since it registers `{ openPageSettings, openAddWorkstream }` and disposes them on
   destroy — and their requests are the sidebar's `pageSettingsRequested` /
   `addWorkstreamRequested` outputs, each with its own button, which `AppShell.toPlace` hands to the context (+ Workstream emits nothing while an archived root's reason blocks it). At desktop
   width that button is the request's `source` and `returnFocus`; from the drawer `toPlace` closes
   the drawer first, focuses Menu (`TopBar.menuElement()`), then calls the handler with no source
   and Menu as `returnFocus`, since the drawer's buttons are hidden and inert behind the lift. Disclosure state is the sidebar's
   `expanded` set: a loaded place adds its ancestors, another root starts afresh (a `missing`
   frame keeps it). Indentation is CSS on `.tree-children`: `--space-4` per level with a hairline guide, and `--space-2` from the fifth nested list (Slice 85.2 R11, no cap); `.tree-icon` gives every row one leading icon column (empty on a page row) and `.tree-done` puts the done mark in the disclosure's trailing column. Tooltips are CSS
   drawing a `data-tooltip` control's `aria-label`, flush under it (a gap would lose `:hover`);
   the sidebar hides a showing one on Escape (stopping that Escape only then) and, from the
   document, a merely hovered one; leaving or blurring clears it. Traps: `.icon-button` is 40 px, the tree's 32 px is
   `.icon-button--sm`; a `popovertarget` menu without `position-anchor: auto` falls to the viewport
   corner (step 1's probe); measure every addition to the initial bundle.
   `navigation-tree.spec.ts` checks underlines, tooltips, sizes (32 and 44 px), the archived
   colour by axe, that the archived row's name breaks only between words in the drawer, and
   forced-colours borders.
6. Below `SHELL_NARROW_QUERY` (`48rem`) `AppShell` drops the sidebar track and passes
   `menuAvailable` to `TopBar`. Menu opens the one `app-sidebar` as a modal dialog
   (`#shell-navigation`, CDK focus trap, backdrop) and inerts the top bar and `<main>`. It has no
   visible Close (Slice 81, decision 4): the tree's action row is its top row, 44 px at drawer
   width, and its last Tab stop is a "Close navigation" button visually hidden until focused. It
   opens with the current item scrolled into view and wears the lift's plane, blur, shadow and
   entrance, handed to the sidebar through `--plane-pane-*`.
   Escape inside it, Close navigation and the backdrop return focus to Menu; a plain activation of any link
   in it closes it and focuses `<main>` (`tabindex="-1"`), including the route already current.
   `<main>` is the page's scroller and a CDK `cdkScrollable` (Slice 85.5, step 6a), so a canvas drag near its
   edge autoscrolls it and CDK's cached drop positions follow its scroll.
   A create that fails after the drawer was dismissed reopens it, so the error and the restored
   form are reachable. A resize resets it to closed, keeps or rescues focus
   ([why](../../../decisions/2026-09-phone-navigation-drawer.md)). Opening New project moves
   focus into its visibly labelled "Project name" field after the render, at every width
   (slice 72).
7. A writer calls `reportedWrite(reporter, write, report)`: `begin()` before the request returns an
   `OperationWriteHandle` for that one write; `committed(...)` on it with the report built from the
   response, `end()` in `finally`. Tying the commit to its own write is what lets the history ignore
   a write from before a navigation and know that this write — not another — ended uncommitted. Outside a
   project workspace the inert default swallows all three; inside one the shell's binding makes
   them reach `ProjectHistoryStore` ([why](../../../decisions/2026-09-project-header-history-controls.md)).

Receipt feedback uses `RECEIPT_UNDO`, whose root default offers nothing. The workspace binds it to
its history store, and Settings › Archived projects binds it to a history store of its own, loaded for
the project it restored (Slice 82.3). A component's `ReceiptToast` claims the shared `ToastSlot`, captures the current
write sequence and generation, and closes when either changes. Retry remove uses an exempt write
handle so it retains its toast. A writer with its own confirmation marks the report
`feedback: 'own'`; cross-owner reporting reconciles history without a second announcement. Receipt Undo
returns feedback to that same toast and shares the header's transition guard; `ReceiptToast.undo`
resolves that result, whose `committed` tells a committed Undo from a stale one (Slice 81), so a
caller can move elsewhere on a commit.

## Key symbols

| Symbol | Kind | Role | Reference |
|---|---|---|---|
| `WorkManagerGateway` | interface | The composite gateway | [API](../../../api/interfaces/WorkManagerGateway.html) |
| `TaskGateway`, `ProjectGateway`, `SectionGateway`, `OperationHistoryGateway`, `ProjectPageGateway`, `SectionShortcutGateway`, `ReflectionGateway`, `TodosGateway`, `ArchiveGateway`, `JournalGateway`, `DashboardGateway`, `ProgressGateway`, `TimelineGateway`, `AgentGateway`, `ActivityGateway` | interfaces | The fifteen members, including the history summary and transition | [API](../../../api/interfaces/TaskGateway.html) |
| `GatewayError` | class | The one failure type | [API](../../../api/classes/GatewayError.html) |
| `PrototypeWorkManagerGateway` | injectable | The adapter | [API](../../../api/injectables/PrototypeWorkManagerGateway.html) |
| `IdentityProvider` | interface | §18's contract | [API](../../../api/interfaces/IdentityProvider.html) |
| `PrototypeIdentityProvider` | injectable | `GET /api/me` | [API](../../../api/injectables/PrototypeIdentityProvider.html) |
| `LiveUpdates` | interface | Subscribe to "go and look" | [API](../../../api/interfaces/LiveUpdates.html) |
| `OperationHistoryReporter`, `OperationWriteHandle`, `OperationWriteReport` | interfaces | `begin()` hands out a per-write handle with `committed` and `end` | [API](../../../api/interfaces/OperationHistoryReporter.html) |
| `reportedWrite` | function | Runs one write under a reporter | [API](../../../api/miscellaneous/variables.html#reportedWrite) |
| `ReceiptUndo`, `ReceiptUndoResult` | interfaces | Receipt-specific offer and result without a feature dependency | [API](../../../api/interfaces/ReceiptUndo.html) |
| `RECEIPT_UNDO` | token | Inert by default; bound by the workspace | [API](../../../api/miscellaneous/variables.html#RECEIPT_UNDO) |
| `ReceiptToast` | class | Component-owned toast state, staleness and focus | [API](../../../api/classes/ReceiptToast.html) |
| `PrototypeLiveUpdates` | injectable | `EventSource` client with reconnect | [API](../../../api/injectables/PrototypeLiveUpdates.html) |
| `HostedIdentityProvider` | injectable | Hosted `/api/me`; 401 → sign-in | [API](../../../api/injectables/HostedIdentityProvider.html) |
| `HostedLiveUpdates` | injectable | Hosted same-origin stream; on `CLOSED`, `/api/me` decides sign-in or reconnect | [API](../../../api/injectables/HostedLiveUpdates.html) |
| `withSignInOnUnauthorized` | function | Hosted gateway proxy | [API](../../../api/miscellaneous/variables.html#withSignInOnUnauthorized) |
| `SIGN_IN` | const | Where a browser with no session goes | [API](../../../api/miscellaneous/variables.html#SIGN_IN) |
| `SIGN_OUT` | const | Signs this browser out where the build has sign-in; `null` locally | [API](../../../api/miscellaneous/variables.html#SIGN_OUT) |
| `hostedSignOut` | function | The hosted build's sign-out: `POST /auth/logout`, then `/auth/signed-out` | [API](../../../api/miscellaneous/variables.html#hostedSignOut) |
| `PrototypeSettings`, `PrototypeFlags` | injectable / interface | §47 flags, delay, failure | [API](../../../api/injectables/PrototypeSettings.html) |
| `ThemeService` | injectable | `data-theme` | [API](../../../api/injectables/ThemeService.html) |
| `AppShell`, `Sidebar`, `ProjectTreeItem`, `TopBar` | components | §23, and the phone drawer; `ProjectTreeItem`'s host is its `li` (`li[app-project-tree-item]`), so each list holds list items directly | [API](../../../api/components/AppShell.html) |
| `SHELL_NARROW_QUERY` | constant | The drawer query, built from the shared breakpoint checked against Sass | [API](../../../api/miscellaneous/variables.html#SHELL_NARROW_QUERY) |
| `SHELL_NARROW_BREAKPOINT`, `WORKSPACE_NARROW_BREAKPOINT` | constants | Shell and workspace thresholds, equal to the CSS-free Sass partial by token-lint check; no component reads `WORKSPACE_NARROW_BREAKPOINT` since the column was deleted (Slice 81), and it stays because the lint pins it against `$workspace-narrow`, which the dashboard uses | [API](../../../api/miscellaneous/variables.html#SHELL_NARROW_BREAKPOINT) |
| `DocumentTitle` | injectable (`TitleStrategy`) | Document titles, most specific first (Slice 81) | [API](../../../api/injectables/DocumentTitle.html) |
| `NavigationContext`, `ProjectPlace`, `ProjectPlaceHandlers` | injectable / interfaces | The project route's place for the tree, and its handlers (Slice 81) | [API](../../../api/injectables/NavigationContext.html) |
| `ShellStore`, `ProjectTreeNode` | injectable / interface | The project tree; `createProject` | [API](../../../api/injectables/ShellStore.html) |
| `SHELL_COMMANDS`, `ShellCommands` | token / interface | What a routed page may ask of the shell: `workspaceEmpty`, `requestCreate()`, `refreshProjects()` (the tree's quiet re-read, awaited before a new workstream opens); `AppShell` provides it as itself | [API](../../../api/interfaces/ShellCommands.html) |

## Dependencies

**Depends on**

- [contracts](../../contracts/overview.md) — types, `LiveEventSchema`, `Identity`.
- [prototype-host / api](../../prototype-host/api/overview.md) and
  [live-updates](../../prototype-host/live-updates/overview.md) — over HTTP.
- `@angular/core`, `router`, `common`.
- `shared/components/icon` (slice 72) — the sidebar's New project plus, Workspace's chevron and + Workstream's plus.
  It imports nothing from `core`, `features` or `prototype`.
- `shared/feedback` — `ToastSlot` ownership used by `ReceiptToast` and suppression in the phone
  navigation drawer; the shell renders `PinnedFailureSlot` inside `.workspace`, which finds that
  port as its nearest scrolling ancestor. Shared feedback imports no core store or feature.

**Depended on by**

- Every feature folder and [prototype-tooling](../prototype-tooling/overview.md) — through
  the tokens, never the classes.

## Invariants and lints

- **Only the adapters name a transport.** Reviewed, not linted; the files are
  listed in the parent's [how](../how.md).
- **`core/` never imports `prototype/`** — the dev panel attaches at `App`.
- **`core/` never imports `hosted/`**, and reads no mode. The hosted files import core's ports
  and `RECONNECT_*` constants, never the reverse. `hosted-identity-provider.spec.ts`,
  `hosted-live-updates.spec.ts` and `unauthorized-redirect-gateway.spec.ts` pin the sign-in and
  reconnect cases.
- **The gateway has no stub members** — every member has an adapter method, a fake, and
  a caller.
- **`GatewayError` is the only thrown type past the adapter** —
  `prototype-work-manager-gateway.spec.ts` and `prototype-identity-provider.spec.ts`
  pin the mapping, including the host-stopped case.
- **`status: []` matches nothing**, not everything — the query-semantics rule holds on
  this side too.
- **Theme is independent of persona.** Explicit choices use guarded `localStorage` under
  `cwm.theme`; Match device removes the key. Storage failure retains session behavior. Without
  `matchMedia` the fallback is dark; destruction removes the media listener. Flags, delay and
  failure rate use `sessionStorage`.
- **Pages reach the shell only through `SHELL_COMMANDS`** (Slice 79), never `ShellStore`, which
  stays `AppShell`'s. `requestCreate()` opens the Menu first when narrow and reopens the
  sidebar's form only after the drawer's own focus move, or focus ends on the dialog, not the
  name field. A token rather than a class with an emitter, which cost twice the initial bytes.
- **The drawer's state is `AppShell`'s.** `ShellStore` never learns whether it is open (§20);
  `app-shell.spec.ts` stubs `matchMedia` and pins semantics, dismissal, route close, create
  and resize. `inert` blocking and the real focus trap are `apps/e2e/phone-layout.spec.ts`'s.
- **The reporter token names no feature.** The projects feature implements the core port, and a
  shell spec asserts the binding reaches every writer. The separate core toast controller may
  import shared feedback, never a feature store.
- **The receipt Undo token names no feature.** Component feedback uses the port and shared slot;
  `receipt-undo.spec.ts` proves its inert default and `receipt-toast.spec.ts` covers staleness.

## Commands

```bash
pnpm --filter web test -- core    # the core specs
pnpm --filter web lint            # includes the token lint that covers app-shell.scss
```

## Changing it

- **A new gateway member:** interface first (a sub-interface if it is a new family),
  then the adapter method with its spec (success, envelope error, network error), then
  the fake in `gateway/testing`, then the host route. Nothing else in the app changes.
- **A new flag:** `PrototypeFlags` and the default in `PrototypeSettings`; the panel's
  control appears in `DevPanelControls`; the consumer reads the signal.
- **The trap:** reading `localStorage` or `sessionStorage` unguarded. Both throw when
  site data is blocked; wrap every access.
- **The phone drawer's traps:** focus moves run in `afterNextRender`, because zoneless, the
  Menu and the `inert` attributes exist only after the next render and a synchronous
  `focus()` does nothing. The closed drawer is hidden by the signal-bound `side--closed` class,
  not by the media query alone: the browser applies the query before `matchMedia` reports it,
  and hiding a focused link first drops focus before `AppShell` can rescue it. The `48rem`
  threshold lives in `core/layout/breakpoints.ts` and `styles/_breakpoints.scss`; the token lint
  proves their equality, and the two stylesheets import the CSS-free Sass partial.

## Route focus

An app initializer constructs RouteFocus from core/a11y/route-focus.ts
([API](../../../api/injectables/RouteFocus.html)). It listens for trusted pointerdown/keydown
and later NavigationEnd, skips the first navigation, and acts only when active focus is body
or absent. afterEveryRender waits for [data-route-page-focus] inside main before the shared
[data-route-focus] header; a two-second timer falls back to main. It rechecks focus before
moving it and cancels waiting when another control already owns focus. Initial loads and
input-free redirects do nothing. route-focus.spec.ts pins the policy and async landing;
native route journeys are in apps/e2e/lifts.spec.ts. The service imports no feature and
never reads project navigation state; the explicit Archive request remains in projects.

*Slice 82.2.* `Sidebar` follows a level flip with focus only when a tree link held it or just dropped it (`treeDroppedFocus`, cleared by any press); the creation form and an inert drawer are left alone. The top level inside a project starts with "Back to &lt;root&gt;" (`goBack()`). On touch the drawer shows its Close navigation button, and the backdrop is `aria-hidden`.
