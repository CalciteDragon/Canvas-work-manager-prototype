# How core works

`ProjectGateway.archived()` reads the workspace-scoped result through the only concrete adapter,
`PrototypeWorkManagerGateway`; the adapter validates `ArchivedProjectsResultSchema` before
returning it. `projects.update(id, { status })` is the existing Restore write used by Settings.

## Top bar and account (Slice 89)

The top-right gear links to `/settings`. Appearance there controls Light, Dark and Match
device through `ThemeService`. The user icon and name link to `/settings/account`, also
available from Settings. Its lazy `AccountPage` reads `IDENTITY_PROVIDER` and shows name,
workspace and role (by owner ID) in both builds. A failed read offers a retry. The seed’s
fixed user timestamp cannot establish when the owner signed up.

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
   origin with no persona header, and a 401 calls `SIGN_IN`, which replaces the current location with `/auth/sign-in`. The
   gateway proxy wraps every method of the gateway tree; an `unauthorized` `GatewayError` calls
   `SIGN_IN` and still rejects to the caller. `HostedLiveUpdates` opens
   `EventSource('/prototype/events', { withCredentials: true })`. When the source goes `CLOSED`,
   it fetches `/api/me`: a 401 shows sign-in and stops reconnecting. `SIGN_OUT` (defined in
   `core/identity`, `null` by default) is provided by the hosted root as `hostedSignOut`: it posts
   `/auth/logout` and goes to `/auth/signed-out`, and rejects without leaving if the logout fails.
   Settings shows Sign out only when `SIGN_OUT` is not `null`. Anything else, a network error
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
   The sidebar always renders Home, New project and the project tree. The project route publishes
   its current path through `NavigationContext`. `rootLevelOf` merges that path with the live read,
   retaining archived ancestors while current. For failed loads, `treePathOf` finds a known path
   from the shell tree. There are no disclosure buttons (Calva chunk 1): the rows that show their
   children are exactly the current path (root, ancestors, current item), so selecting a project
   opens it and selecting another closes it; a loading place keeps the last path for that frame.
   `ProjectTreeItem` recursively renders pages and workstreams.
   Only the active project's row offers Add page. Each root reserves its one action slot so showing
   or hiding the plus never moves the sidebar stack; hover and the current root's highlight cover
   it. Root names are semibold, and the open project sits on a quiet card with a hairline edge. Desktop layouts with a primary mouse use two slightly enlarged project action tracks, a little inner padding, and a small gap between project rows, even when the device also reports touch. Home, the Projects heading, and child pages keep the regular spacing. Touch-first layouts and the narrow drawer retain the larger targets. Only the row paints a hover highlight; the icon buttons keep their keyboard focus rings. A single decorative
   sidebar fill slides to the current row after navigation and fits the full row. It inherits the
   drawer's visibility, so the closed phone drawer never shows it. Reduced
   motion places it immediately; the current link's border, weight and semantics do not move. Project branches, nested branches and the new-project form share in-flow open/close motion, with no animation under reduced motion.
   `NavigationContext.openAddPage` forwards the
   request to the registered project route. A desktop dialog returns focus to the plus. In a
   drawer, `AppShell` closes the drawer before opening the dialog and returns focus to Menu.
   Account and Settings are pinned under the sidebar's scrolling project tree, including in the phone drawer.
   The persistent top bar builds its text breadcrumbs from the route and published project place.
   Ancestors are links; the current leaf is text. The project canvas also publishes the active
   section (the one last focused or pressed in, or opened by a link) through
   `NavigationContext.setActiveSection`; the path then ends at that section and its page becomes a
   link (Calva chunk 1). Another page clears it; a fragment on the same page does not. Back and Forward traverse native page history
   (with a fallback on browsers without the Navigation API). Project jump links replace the current entry
   for the same project page, including between the root and explicit Home URLs. A different page or
   task-detail state still gets its own entry. In the narrow shell, long breadcrumb labels shrink
   inside the available track instead of widening the viewport.
6. Below `SHELL_NARROW_QUERY` (`48rem`) `AppShell` drops the sidebar track and passes
   `menuAvailable` to `TopBar`. Menu opens the one `app-sidebar` as a modal dialog
   (`#shell-navigation`, CDK focus trap, backdrop) and inerts the top bar and `<main>`. It has no
   visible Close (Slice 81, decision 4): Home comes first and its last Tab stop is a "Close navigation" button visually hidden until focused. It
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
| `SHELL_COMMANDS`, `ShellCommands` | token / interface | What a routed page may ask of the shell: `workspaceEmpty`, `requestCreate()`, `refreshProjects()` (the tree's quiet re-read, awaited before a new page opens); `AppShell` provides it as itself | [API](../../../api/interfaces/ShellCommands.html) |

## Dependencies

**Depends on**

- [contracts](../../contracts/overview.md) — types, `LiveEventSchema`, `Identity`.
- [prototype-host / api](../../prototype-host/api/overview.md) and
  [live-updates](../../prototype-host/live-updates/overview.md) — over HTTP.
- `@angular/core`, `router`, `common`.
- `shared/components/icon` (slice 72) — the sidebar's New project plus and Add page.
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

The current path includes the base-page marker even for archived items missing from the live tree.
