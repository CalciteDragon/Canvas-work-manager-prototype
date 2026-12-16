# Why the prototype is shaped this way

## The problem it solves

The product idea — a work manager where agents are users — has too many open questions to
specify from a desk (§2, §83): what a project is, whether nesting helps, which section
types deserve to exist, which MCP tools agents actually reach for. Guessing and building
the MVP would bake the guesses in. The prototype exists to answer those questions by being
used, and to be cheap enough to change when an answer is "no" (§1, §77).

## Forces

- **Behaviour must be real** or the answers are worthless: real state transitions, real
  permission checks, real agents over a real protocol (§3.1, §48).
- **Infrastructure must be fake** or the cost of changing an idea explodes: no database
  to migrate, no auth to configure, no cloud to deploy (§3.2, §14, §80).
- **Some of it must survive into the MVP** — the contracts, the domain rules, the
  gateway shapes, the tool semantics (§70) — while the rest is expected to be replaced
  (§71). The two halves must not be entangled.
- **One process cannot host both a browser and an MCP server**, and the MCP SDK needs a
  Node runtime (§6). So there are two processes even though there is no backend.

## The shape, and the alternatives rejected

**Two apps over shared packages.** `apps/web` (Angular) and `apps/prototype-host` (Node)
share `packages/contracts`, and the host composes `domain`, `repositories`, `mcp-tools`
and `prototype-data`. Rejected: an in-browser-only prototype with mocked services — it
cannot expose MCP, and §48 says MCP is an experiment, not an integration chore. Rejected:
a Supabase-backed prototype — every data-shape change would become a migration (§14).

**One boundary, enforced mechanically (§8).** Components inject gateway interfaces;
domain services take repository interfaces and a `Clock`; MCP tools take domain services.
The alternative — "be careful" — is what §12's lints and the import checker exist to
replace; see [testing](testing/why.md). The cost is a handful of adapter files that a
production build swaps (`app.config.ts` names every concrete adapter, and nothing else
does).

**One JSON document, persisted at operation boundaries (§14, §15).** Rejected: SQLite —
a schema to migrate for no gain; the whole workspace fits in memory and a temp-and-rename
write is atomic. The cost is that two processes cannot hold divergent copies of the file, so
[one writer per data file](../decisions/2026-09-one-writer-per-data-file.md) makes them take turns through an
advisory owner record — the host for its lifetime, a stdio call for its turn — and refuses the
rest with `data_file_in_use:`. That is also why
[live updates are HTTP-only](../decisions/2026-08-live-updates-are-http-only.md): stdio MCP owns a
separate store. Schema version 5 adds captured historical Activity identity, making audit rows
readable after an Add is undone; version 6 uses Markdown and retires Rich Text. Sub-Projects is
also retired without changing version 6. Unreadable local files are reset or reseeded; the old
conversion pipeline has been removed.

**Operation history is product state, not transport state.** Supported section, task and
reflection writes record typed server-side payloads in the exact actor's project history. Public
receipts, summaries and transition results expose ordering and labels, never inverse snapshots.
Undo/Redo therefore works the same through HTTP and both MCP transports, and family-dependent
grants are enforced by the domain from the stored action rather than chosen by a caller.

**Two terminals, not one command.** `pnpm dev` used to start both processes under
`concurrently`; it hung the host silently. It now prints the two commands and exits
([decision](../decisions/2026-08-web-and-host-start-separately.md)).

**Disposable on purpose (§71).** The host's HTTP layer, the JSON repositories, prototype
auth, fake tokens, the mock AI, the event stream, the dev panel and the seed loader are
deliberately under-engineered. Adding abstraction to them is the wrong direction.

## Consequences

- Changing a data shape is: edit a Zod schema, fix the type errors, update the seeds and reseed.
  Local prototype data is disposable; no compatibility path carries old files forward.
- Every mutation, from the UI, from an agent or from the dev panel, goes through the same
  domain service — so one activity record, one permission check, one live frame.
- The MVP migration (§72–74) is a set of adapter swaps: identity provider, gateway,
  repositories. Nothing in `packages/domain` or `packages/contracts` changes.
- Two processes must be started, and the browser must be told where the host is
  (`PROTOTYPE_API_BASE_URL`); [CORS on the host](../decisions/2026-08-host-cors-over-dev-proxy.md)
  is what makes that work.

## Decisions that shape this system

- [The web app and the host start separately](../decisions/2026-08-web-and-host-start-separately.md)
- [The host's port variable is `CWM_HOST_PORT`, not `PORT`](../decisions/2026-08-host-port-is-not-the-generic-port.md)
- [The initial bundle budget is set deliberately at 850 kB](../decisions/2026-08-initial-bundle-budget.md)
- [A root project is a workspace with pages; a subproject is a unit of work](../decisions/2026-09-project-workspaces-and-subproject-work-units.md) —
  the one user-requested direction, and the model every layer now implements
- [Task and reflection writes join operation history](../decisions/2026-09-row-operation-history.md)
- [Activity captures identity that survives removed content](../decisions/2026-09-historical-activity-identity.md)
- [Schema version 5 converts historical Activity identity](../decisions/2026-09-schema-version-5-conversion.md)
- [Schema version 6 converts Rich Text to Markdown and retires it](../decisions/2026-10-schema-version-6-markdown-conversion.md)
- [Prototype data is disposable until further notice; working seeds are what must survive](../decisions/2026-10-prototype-data-is-disposable.md)

Each subsystem's `why.md` lists the decisions that shape it; the
[decision index](../decisions/README.md) lists them all.

## Product scope decided at Slice 70 Gate 1 (2026-10-14)

Connecting an agent becomes a product surface. It is a cross-system slice within §80
([decision](../decisions/2026-10-agent-connections-are-a-product-surface.md)). Prototype
scaffolding stays visible during the redesign
([decision](../decisions/2026-10-prototype-scaffolding-stays-for-now.md)).

## Hosted mode, Slice 87 (2026-12-15)

The host can run at one public origin for its owner, with browser sign-in and agent OAuth
through WorkOS AuthKit. §80's production OAuth is lifted for that one origin only. Local mode
is unchanged
([decision](../decisions/2026-12-hosted-mode-lifts-production-oauth.md),
[auth](prototype-host/auth/why.md)).

## Spec sections

§1–§3 purpose and philosophy · §5–§8 runtime architecture and the core boundary ·
§64 repository structure · §70–§74 what survives into the MVP and how · §75–§80 workflow,
reset, design loop, decision log, notes, non-goals · §81–§83 milestones and the questions
to answer.
