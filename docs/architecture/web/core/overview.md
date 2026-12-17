# Core

`ProjectGateway.archived()` and its prototype adapter carry the shared workspace
`ArchivedProjectsResult` to Settings; the fake gateway supplies the same shape for component
tests. The shell tree refreshes on project-record frames after recovery.

`apps/web/src/app/core` is the boundary and the shell: the gateway interfaces every
store depends on and the one adapter that implements them over HTTP (§8–§10); the
identity provider (§18); the live-updates port and its `EventSource` adapter (§62); the
operation-history reporter port every browser writer reports through (§31, Slice 41); the
prototype settings and flags (§47); the theme service (§22); lost-focus recovery after user
navigation (`RouteFocus`); and `AppShell` with its
sidebar and top bar (§23). Nothing in `core/` depends on `prototype/` or on any feature.

**Code:** `apps/web/src/app/core/{a11y,config,gateway,history,identity,live,shell,theme}` ·
**Tests:** `*.spec.ts` beside each file; fakes in `gateway/testing`, `live/testing` ·
**Parent:** [web](../overview.md)

Undo stays inside this boundary: the gateway owns the typed write envelopes (including the
`ProjectWriteResult` returned by project creation), the history summary and the
operation-discriminated transition result; feature stores report receipts through
`OPERATION_HISTORY_REPORTER` and never see HTTP or inverse snapshots.

`RECEIPT_UNDO` exposes receipt-specific Undo with an inert default outside a workspace; Settings ›
Archived projects provides its own (Slice 82.3).
`ReceiptToast` composes that port with shared feedback ownership, so task and project components
can confirm a write and undo it without importing another feature's store.

## Responsibilities

- `WorkManagerGateway` and its fifteen sub-interfaces (`TaskGateway`,
  `ProjectGateway`, `SectionGateway`, … `ActivityGateway`), injected through
  `WORK_MANAGER_GATEWAY`; `GatewayError` as the only failure type the UI sees.
- `PrototypeWorkManagerGateway`: every URL, `fetch`, header and status code, plus §63's
  latency and failure injection read from `PrototypeSettings`.
- `IdentityProvider` / `PrototypeIdentityProvider`: who the persona is, from `GET /api/me`.
- `LiveUpdates` / `PrototypeLiveUpdates`: "something changed, go and look", with
  exponential reconnect; the token's default is inert and asserted absent.
- `OperationHistoryReporter` / `OPERATION_HISTORY_REPORTER` / `reportedWrite`: how a writer tells
  the displayed project's history it began a write, what it committed and that it ended. The root
  default is inert, so every store works outside a project workspace; the projects feature's
  `ProjectHistoryStore` implements it inside one. Declared here so `features/tasks` reports without
  importing the projects feature.
- `PrototypeSettings`: §47's six flags, network delay and failure rate, kept in
  `sessionStorage` so the panel's own reload does not wipe them.
- `ThemeService`: the sole `data-theme` owner; follows the device live, with guarded browser persistence for explicit choices and Match device to clear them. An app initializer constructs it on every route.
- `RouteFocus`: a root initializer-backed service that recovers body focus after trusted-input
  navigation, waits for a page/header landing heading, and falls back to main after two seconds.
- `AppShell`, `ShellStore`, `Sidebar`, `ProjectTreeItem`, `TopBar`: §23's layout and the
  workspace tree. Each root stays in place while its disclosure reveals child canvases. Base pages and workstreams share a recursive list. The open path expands on arrival and manual disclosure choices persist between projects. `ShellStore.createProject` creates a root. The project
  place comes from `NavigationContext`, which the project route publishes (Slice 81,
  [decision](../../../decisions/2026-11-navigation-reads-project-place-from-a-context.md)). Below 48rem the same
  sidebar instance becomes a modal navigation drawer behind the top bar's **Menu**, whose
  open state is `AppShell`'s own signal, not the store's (Slice 58,
  [decision](../../../decisions/2026-09-phone-navigation-drawer.md)). `AppShell` provides
  `SHELL_COMMANDS` as itself, so Home's first run reads `workspaceEmpty` and asks for the one
  creation form without injecting `ShellStore` (Slice 79,
  [decision](../../../decisions/2026-11-empty-workspace-offers-the-first-project.md)).

The hosted build (Slice 87) implements the same ports from outside `core/`, in
`apps/web/src/app/hosted/`: `HostedIdentityProvider` (`/api/me` with the session cookie),
`HostedLiveUpdates` (the same-origin stream, no `?user=`), and `withSignInOnUnauthorized`, a
proxy around `PrototypeWorkManagerGateway` that sends the browser to sign-in on an
`unauthorized` refusal. All three use the `SIGN_IN` token (`/auth/sign-in`). Only
`app.config.hosted.ts` provides them, so nothing in `core/` knows a hosted mode exists.

## Not responsible for

- Feature state: pages provide their own stores ([projects](../projects/overview.md),
  [dashboard](../dashboard/overview.md)).
- The rig controls: `PROTOTYPE_CONTROL` lives in
  [prototype-tooling](../prototype-tooling/overview.md), deliberately outside core.
- Page creation. The active root’s Add page button calls `NavigationContext.openAddPage`. The project route registers the handler and renders its naming dialog
  ([projects](../projects/overview.md)). There is no project navigation column; the tree is the
  navigation (Slice 81,
  [decision](../../../decisions/2026-09-where-the-project-navigation-column-lives.md)).

## Read next

- [Why it exists and is shaped this way](why.md)
- [What it is made of](what.md)
- [How it works and how to change it](how.md)
