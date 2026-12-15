# Prototype host

`apps/prototype-host` is the one Node process behind the prototype (§5–§7): it loads the
JSON document, wires the domain services, and serves them three ways on `127.0.0.1:4310` —
the fake REST API the browser uses (§61), the MCP endpoint agents use (§50), and the
event stream that tells open browsers something changed (§62) — plus the `/prototype/*`
controls that change the rig rather than the workspace (§46). With `CWM_MODE=hosted`
(Slice 87) the same process runs at one public origin instead: it serves the hosted web build,
signs its one owner in through WorkOS AuthKit, and takes agents over OAuth at per-connection
MCP URLs, with no rig controls and no local credentials ([auth](auth/overview.md)). It is deliberately
disposable (§71): no framework, no middleware, a hand-written route table. It is **not**
the production backend and is not a draft of one (§7).

**Code:** `apps/prototype-host` · **Entry:** `main.ts` · **Tests:** `*.test.ts` beside
each module (vitest) plus four acceptance scripts in `scripts/` · **Package:**
`@cwm/prototype-host` · **Depends on:** every `@cwm/*` package and the MCP SDK v2

## Responsibilities

- Start on `CWM_HOST_PORT` (never `PORT`), bound to localhost only in local mode and to
  `CWM_BIND_ADDRESS` (default `0.0.0.0`) in hosted mode, and fail loudly when the port is unusable,
  a hosted setting is missing, or the data file is missing or stale.
- Own the data file for the host's lifetime (Slice 54): take its owner record before loading,
  refuse to start while another live process holds it past a 5 s wait, and on Ctrl+C release it
  only after in-flight writes have finished.
- Turn a request into an `ActorContext`. Local: a persona header for the API, a bearer token
  for MCP, neither of them authentication in any real sense (§18, §51). Hosted: the signed
  session cookie for the API and the stream, an AuthKit access token for `/mcp/c/<id>`.
- Map the domain's three errors to HTTP statuses and MCP tool errors.
- Hold the single instances the development panel may change at runtime — the clock and
  the AI provider — so a change takes effect without a restart.
- Broadcast one Server-Sent Event per committed activity record, scoped by persona.

## Not responsible for

- Rules: every route and tool calls a domain service ([domain](../domain/overview.md)).
- Tool definitions: the registry comes from [mcp-tools](../mcp-tools/overview.md).
- Storage: the store comes from [repositories](../repositories/overview.md); the host
  only chooses the path.
- Latency and failure injection: those live in the browser's gateway, where the
  optimistic revert can be observed
  ([decision](../../decisions/2026-08-latency-and-failure-live-in-the-client.md)).

## Subsystems

- [auth](auth/overview.md) — hosted mode: `HostConfig`, AuthKit sign-in, the session cookie,
  the owner binding, the per-connection MCP endpoint and its OAuth metadata, the static web app.
- [api](api/overview.md) — the `/api/*` route table, actor resolution, error mapping,
  and `createApi`, the composition root for the domain services.
- [mcp-transport](mcp-transport/overview.md) — the `/mcp` Streamable HTTP endpoint, the
  stdio entry, the bearer-token authenticator and the SDK server.
- [live-updates](live-updates/overview.md) — the event hub and the `/prototype/events`
  Server-Sent Events endpoint.
- [prototype-runtime](prototype-runtime/overview.md) — the `/prototype/*` rig controls:
  seed swap, reset, simulated clock, AI provider switch, friction notes. Local mode only.

## Read next

- [Why it exists and is shaped this way](why.md)
- [What it is made of](what.md)
- [How it works and how to change it](how.md)
