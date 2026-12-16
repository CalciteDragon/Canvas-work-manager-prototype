# Why the API exists

## The problem it solves

The browser must not know that a JSON file, a domain service or a Node process exists
(§8). It needs an HTTP surface shaped like the gateway interfaces it depends on (§9), so
that the prototype adapter is a thin `fetch` layer and a production adapter over a real
API is the same shape (§10, §72). §61 defines that surface; this subsystem is it.

## Forces

- **Every gateway method needs a route**, and the gateway grows only with real
  implementations ([decision](../../../decisions/2026-08-gateway-surface-grows-with-implementations.md)),
  so the route table grows one slice at a time and carries no stubs.
- **A caller mistake must not be a 500.** A typo in a query string that surfaces as
  `internal_error` costs an hour; §61's error envelope exists so it costs a glance.
- **Identity is a header, but the workspace must not be forgeable.** The persona header
  names a user; the workspace is derived from the resolved user on the host, never read
  from the request.
- **Disposable** (§71): forty small handlers, no framework.

## The shape, and the alternatives rejected

**`createApi` is the composition root for the domain.** It takes the loaded store and
the runtime-changeable instances and returns every service plus the authenticator. It
is also what tests call to get a complete host in-process. Rejected: constructing
services inside each route — the dev panel needs the *same* clock instance the services
hold, so construction has to happen once, above the routes.

**One error mapping.** `api/errors.ts` is the only place a thrown thing becomes a status,
and the same mapping produces the `GatewayError` the browser sees. Slice 6 found the
alternative by accident: the identity provider flattened every status to
`internal_error` while the gateway read the envelope properly — one rule, two entry
points, already diverged.

**Typed refusals cross the boundary.** `DomainRuleError.details` carries recoverable operation
receipts and typed Undo conflicts across the 409 boundary; the browser preserves the payload as
untrusted input rather than parsing prose. The removal flow no longer has a live-row refusal or
choice dialog: a strict empty query accepts an ID-only cascade request, and retired query fields
receive 400 ([decision](../../../decisions/2026-09-one-step-section-removal-and-task-delete.md)).

**A lost section-removal response can be recovered without turning a refusal into a
write.** A repeat stays a 409 and returns only that exact actor's applied, unexpired removal
receipt. The route forwards typed `section_already_removed` details; payloads never cross the
boundary. The result of a successful disposable removal remains `{ section, operation,
archiveListed }`, where `section` is an archived-shaped snapshot even though the stored section is
absent
([decision](../../../decisions/2026-09-disposable-removal-and-immediate-undo.md)).

**All explicit section edits keep the same receipt-only transport seam.** Add, update and move
are pass-through domain results, so HTTP does not perform a second read that would require
`projects.read`. Update and move expose `operation: null` for true no-ops; successful receipts
carry only ids, the history's revision and the operation. The route does not know which fields an
inverse may restore ([decision](../../../decisions/2026-09-section-edit-undo-boundaries.md)).

**Task and reflection writes use the same public seam.** Create, update, completion, archive and
restore return the committed row beside its receipt; only a normalized no-op returns
`operation: null`. The executable inverse and compound-container snapshot remain private to the
domain. That lets browser stores paint the returned row, and lets a write-only agent chain Undo
and Redo from receipts and transition summaries without widening the history read to anything
below `projects.read`.

**One transition route, with the direction in a strict body.** A single route keeps the revision
check in one place, and the stale-revision answer is the same 409 envelope as every other refusal,
carrying the summary a client reconciles from — which is also why no retry cache exists
([decision](../../../decisions/2026-09-history-stage-a-deferrals.md)).

**`GET /api/me` and CORS came with the shell, not the spec.** §18 cannot be honoured
without an identity read, and the non-simple `x-prototype-user` header makes the
preflight load-bearing ([decision](../../../decisions/2026-08-identity-contract-and-me-route.md),
[decision](../../../decisions/2026-08-host-cors-over-dev-proxy.md)).

**Derived pages get their own routes**, returning the same read model the MCP tool
returns: `/todos`, `/archive`, `/journal`, `/completed-work` under a project, and
`/dashboard` for the persona — one derivation per page, shared across transports.

## Consequences

- Adding a gateway method is: domain service → route → adapter → interface. Each step
  has a neighbour to copy, and the route is usually five lines.
- The browser's `GatewayError` and an MCP client's tool error come from the same domain
  error and say the same thing.
- There is no pagination, no ETag, no content negotiation. None of it is needed for a
  workspace that fits in memory; none of it should be added here.

## Decisions that shape this system

- [Actionable Archive and archived-project recovery](../../../decisions/2026-09-actionable-archive-and-archived-projects.md) — thin routes expose the two domain reads and leave Restore validation in the canonical write.

- [What an `Identity` is, and where it comes from](../../../decisions/2026-08-identity-contract-and-me-route.md)
- [The browser session is a signed cookie](../../../decisions/2026-12-browser-session-is-a-signed-cookie.md) — hosted mode's identity strategy replaces the persona header
- [CORS on the host, not a dev-server proxy](../../../decisions/2026-08-host-cors-over-dev-proxy.md)
- [The gateway interface grows with its implementations](../../../decisions/2026-08-gateway-surface-grows-with-implementations.md)
- [Workspace scoping, and why a foreign id is 404 rather than 409](../../../decisions/2026-08-workspace-scoping-and-not-found.md)
- [A section has a name](../../../decisions/2026-09-a-section-has-a-name.md) — typed refusal details across the boundary
- [Disposable removal and immediate canvas Undo](../../../decisions/2026-09-disposable-removal-and-immediate-undo.md)
- [One-step section removal and task Delete](../../../decisions/2026-09-one-step-section-removal-and-task-delete.md) — ID-only cascade route and strict refusal of retired fields
- [Undo and Redo follow one history per exact actor, per owning project](../../../decisions/2026-09-operation-history-scope.md) — summary and transition scope, 403 versus 404
- [Stage A defers historical activity identity and the retry cache, and uses one transition route](../../../decisions/2026-09-history-stage-a-deferrals.md) — route shape, 409 for stale revisions
- [Row writes record one operation, including an implicit container](../../../decisions/2026-09-row-operation-history.md)
- [Undo and Redo require the stored operation family's grant](../../../decisions/2026-09-operation-family-permissions.md)
- [Undoing a first enable deletes the page it created; undoing a toggle moves one boolean](../../../decisions/2026-09-optional-page-operation-history.md) — the page PATCH answers `{ page, operation }`
- [An existing project's writes are one action family](../../../decisions/2026-09-project-update-operation-history.md) — the project update tools' `{ project, operation }` envelopes
- [Project creation belongs to the created project's history and can be recovered at its URL](../../../decisions/2026-09-project-creation-history.md) — the create receipt and creator-only absent-project history route
- [Agents write the daily digest](../../../decisions/2026-12-agents-write-the-daily-digest.md) — `HostServices.digest` reaches agents through `toolRegistryFor` only; `DashboardService` reads the stored digest

## Spec sections

§9 gateway shape · §10 prototype adapter · §18 authentication contract · §61 prototype
API · §63 optimistic UI (what the statuses feed).
