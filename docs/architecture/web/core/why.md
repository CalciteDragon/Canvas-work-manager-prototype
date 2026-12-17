# Why core exists

## The problem it solves

§8 draws one line: the application must never depend on the prototype host, a JSON file,
or anything Supabase-shaped, so that the UI is the part of the prototype the MVP keeps
(§70, §72). `core/` is that line made concrete — the interfaces on the application's side,
the adapters on the prototype's side, and the shell that every route shares.

## Forces

- **A production adapter must be a drop-in.** Everything transport-shaped must sit in
  files that can be replaced wholesale.
- **Failures must reach the UI as one type.** A component that learns about a `Response`
  is a component that knows about HTTP.
- **Live frames and optimistic writes race.** A frame announcing your own write can
  arrive before your response does, because the host flushes at commit.
- **The panel must keep working at 100 % injected failure**, or it cannot turn the
  failures back off.
- **Appearance follows the device until explicitly chosen.** Persona switching preserves the
  browser choice; Settings and the dev panel offer Match device.

## The shape, and the alternatives rejected

**Interfaces behind tokens; the composition roots name the implementations.** That means
`app.config.ts`, and since Slice 87 `app.config.hosted.ts`, whose hosted adapters live outside
`core/` in `src/app/hosted/`. Rejected:
Angular's `providedIn: 'root'` on the concrete classes — it would let a component inject
`PrototypeWorkManagerGateway` directly and nothing would stop it.

**The gateway grows with its implementations.** Slice 6 declared only `projects` and
`tasks` rather than stubbing §9's other members: six members nothing implements would
force every adapter to fake them ([decision](../../../decisions/2026-08-gateway-surface-grows-with-implementations.md)).

**`GatewayError` is the one failure**, built from the host's `{ error, message,
details }` envelope, with `details` preserved untrusted so a page can open the right
dialog. Slice 6 found the identity provider leaking a raw `TypeError` with the host
stopped; the unit tests could not see it.

**`LIVE_UPDATES` has an inert default and a test that it is not used.** Forgetting the
provider would leave a silently dead app rather than a broken one; `app.spec.ts` asserts
the token is provided.

**Live re-reads are quiet.** No loading flag, no cleared data, no error on failure —
an agent's write must not flicker a skeleton over a page someone is reading. Stores
defer re-reads behind an optimistic write in flight, since the host's frame lands before
the tab's own response ([decision](../../../decisions/2026-08-live-recovery-invalidates-derived-views.md)).

**Latency and failure injection sit in the adapter.** That is where §63's revert is
observable; the measurement that mattered — a row painted complete while the request had
not started for three seconds — came from here
([decision](../../../decisions/2026-08-latency-and-failure-live-in-the-client.md)).
`PROTOTYPE_CONTROL` is a separate port so the panel survives the failure rate it sets.

**Theme follows the device and explicit choices persist.** `ThemeService` owns `data-theme`
and guarded browser storage. The initializer applies it even outside the shell; persona
preferences remain in contracts for fixtures but never seed appearance. Match device clears
the override ([decision](../../../decisions/2026-10-theme-follows-device-and-persists.md)).

**The project tree in `ShellStore` is derived view state, not an entity.** §23's
"expand inline" is a rendering concern; it has no counterpart in contracts and must not
get one.

**The tree reads project place from a context, not from `ShellStore`** (Slice 81). A root's pages
and the path to the current workstream are the project route's state (§20). The route publishes
plain view data to the root-provided `NavigationContext`, keyed rather than cleared because the two
project route configs re-create the publishing shell, and registers handlers rather than signals so
nothing replays ([decision](../../../decisions/2026-11-navigation-reads-project-place-from-a-context.md)).

**Pages ask the shell through a token, never its store.** Home's first run needs one shell fact,
whether the workspace is empty, and one command, open the creation form. `SHELL_COMMANDS`, which
`AppShell` provides as itself, gives exactly those, so `ShellStore` stays the shell's own (§20) and
the drawer and form stay `AppShell`'s UI state. Emptiness is said only by a read that answered:
an archived-only workspace is not empty, and the sidebar says "No active projects." rather than
the false "No projects yet"
([decision](../../../decisions/2026-11-empty-workspace-offers-the-first-project.md)).

## Consequences

- Swapping in a real API is one adapter file per port and one edit in a composition root. The
  hosted build is the worked example: three hosted adapters and `app.config.hosted.ts`, with no
  change to any store.
- Every component test uses `core/gateway/testing`'s fake and `core/live/testing`'s
  fake; none needs the host.
- A store author has three rules to remember: read through the interface, guard
  optimistic writes, re-read quietly on frames. Forgetting the second produced the
  defects that closed Slices 16 and 17.
- The `localStorage` read in the identity provider is guarded, because it throws in
  private browsing.

## Decisions that shape this system

- [Feedback is one toast with Undo](../../../decisions/2026-10-feedback-is-one-toast-with-undo.md) — the receipt port has an inert root default; the component controller composes it with shared feedback without importing a feature store.

- [Actionable Archive and archived-project recovery](../../../decisions/2026-09-actionable-archive-and-archived-projects.md) — the shared gateway keeps workspace Settings off HTTP details.

- [The gateway interface grows with its implementations](../../../decisions/2026-08-gateway-surface-grows-with-implementations.md)
- [The browser session is a signed cookie](../../../decisions/2026-12-browser-session-is-a-signed-cookie.md) — why the hosted adapters send no header and the stream needs no `?user=`
- [What an `Identity` is, and where it comes from](../../../decisions/2026-08-identity-contract-and-me-route.md)
- [Latency and failure injection live in the client, not the host](../../../decisions/2026-08-latency-and-failure-live-in-the-client.md)
- [How live reconnects recover derived project views](../../../decisions/2026-08-live-recovery-invalidates-derived-views.md)
- [A theme change lasts the session, not the persona](../../../decisions/2026-08-theme-selection-is-session-only.md)
- [The theme follows the device and explicit choices persist](../../../decisions/2026-10-theme-follows-device-and-persists.md)
- [Where the project navigation column lives](../../../decisions/2026-09-where-the-project-navigation-column-lives.md) — why it was *not* here; amended: the column is deleted and the tree is the navigation (Slice 81)
- [CORS on the host, not a dev-server proxy](../../../decisions/2026-08-host-cors-over-dev-proxy.md) — why the adapter talks to `:4310` directly
- [Disposable removal and immediate canvas Undo](../../../decisions/2026-09-disposable-removal-and-immediate-undo.md) — the receipt-driven Undo seam beside section removal
- [Section removal is one cascade gesture, and task Delete is reversible](../../../decisions/2026-09-one-step-section-removal-and-task-delete.md) — the gateway sends the section id alone
- [Explicit section edits reverse only their operation's changes](../../../decisions/2026-09-section-edit-undo-boundaries.md) — typed add/move/update envelopes
- [Undo and Redo follow one history per exact actor, per owning project](../../../decisions/2026-09-operation-history-scope.md) — `OperationHistoryGateway` and revision-ordered receipts
- [The project header offers Undo and Redo of the displayed project's history](../../../decisions/2026-09-project-header-history-controls.md) — why the reporter port is core's and its default is inert
- [Project creation belongs to the created project's history and can be recovered at its URL](../../../decisions/2026-09-project-creation-history.md) — the gateway validates the create receipt before the shell navigates
- [Below 48rem the global sidebar is a modal drawer](../../../decisions/2026-09-phone-navigation-drawer.md) — the phone drawer, its focus rules and why its state is `AppShell`'s, not `ShellStore`'s
- [Pending, saved and failed feedback stays on the object](../../../decisions/2026-10-feedback-stays-on-the-object.md) — the sidebar's New project refuses a blank name beside its field
- [A failure speaks product words](../../../decisions/2026-10-failures-speak-product-words.md) — the sidebar's loading line, and its polite failure with Try again
- [The navigation tree reads project place from a context](../../../decisions/2026-11-navigation-reads-project-place-from-a-context.md) — `NavigationContext`, the tree's two levels and the `nestedProjects` change
- [Titles name the place most specific first, the h1 names the current page, and a skip link leads into main](../../../decisions/2026-11-document-titles-and-skip-link.md) — `DocumentTitle`, the skip link
- [An empty workspace offers the first project](../../../decisions/2026-11-empty-workspace-offers-the-first-project.md) — `workspaceEmpty`, `SHELL_COMMANDS`, and the sidebar's archived-only wording

## Spec sections

§8 core boundary · §9 gateway · §10 adapter · §18 identity · §19–§20 stores · §21–§23
tokens, themes, shell · §47 flags · §62–§63 live updates and optimistic UI.

The root [route-focus rule](../../../decisions/2026-10-route-focus-lands-lost-focus.md)
recovers focus only when navigation lost it. Always moving to a heading would race history
fragments and the phone drawer's existing main hand-off. Waiting for a rendered heading handles
asynchronous project reads, and a bounded main fallback avoids waiting indefinitely. The rule
knows no feature, which preserves core's boundary.

Slice 89 — [Named pages in one project tree](../../../decisions/2026-12-named-project-pages.md).

Slice 89 — [Account, appearance and explicit sign-in](../../../decisions/2026-12-workspace-account-access.md).
