# What the host is made of

## Components

Two views, because one diagram of all ten shapes crosses its own edges. Inside first —
`router.ts` is the hub, and `persistence/store.ts` is the only thing that touches the file:

```mermaid
C4Component
  title prototype-host — inside the host
  Container_Boundary(host, "prototype-host (127.0.0.1:4310)") {
    Component(persist, "persistence/store.ts", "file", "loadPersistence, CWM_DATA_FILE")
    Component(mcp, "mcp/", "MCP", "handler, server, stdio; auth/ authenticator")
    Component(events, "events/", "SSE", "LiveEventHub, event stream handler")
    Component(api, "api/", "REST", "context, services, routes, errors, real-ai-provider")
    Component(router, "router.ts", "route table", "'METHOD /path' → handler; raw routes for MCP and SSE")
    Component(proto, "prototype/", "rig", "runtime, routes, notes, switchable AI provider")
    Component(main, "main.ts", "entry", "Port, data file, clock, AI provider, services, registry, server")
  }
  ContainerDb(data, ".prototype/data.json")
  UpdateLayoutConfig($c4ShapeInRow="3")
  Rel(main, router, "starts with")
  Rel(router, api, "/api/*")
  Rel(router, mcp, "/mcp")
  Rel(router, events, "/prototype/events")
  Rel(router, proto, "/prototype/*")
  Rel(api, persist, "unit of work")
  Rel(persist, data, "load, atomic write")
  UpdateRelStyle(router, proto, $offsetX="0", $offsetY="90")
  UpdateRelStyle(persist, data, $offsetX="0", $offsetY="-25")
```

`main.ts` is the composition root; everything else is a module with one job and a test
beside it. The four `Rel`s from `router` are the three route families plus the stream.

Then the callers, and which module each one reaches:

```mermaid
C4Component
  title prototype-host — who calls what
  Container_Boundary(host, "prototype-host (127.0.0.1:4310)") {
    Component(api, "api/", "REST", "context, services, routes, errors, real-ai-provider")
    Component(events, "events/", "SSE", "LiveEventHub, event stream handler")
    Component(proto, "prototype/", "rig", "runtime, routes, notes, switchable AI provider")
    Component(mcp, "mcp/", "MCP", "handler, server, stdio; auth/ authenticator")
  }
  System_Ext(web, "web app", "gateway, identity, live updates, dev panel")
  System_Ext(agent, "MCP client")
  Rel(web, api, "JSON over HTTP")
  Rel(web, events, "EventSource")
  Rel(web, proto, "rig commands")
  Rel(agent, mcp, "Streamable HTTP")
  UpdateRelStyle(web, proto, $offsetX="0", $offsetY="45")
```

## Hosted mode

With `CWM_MODE=hosted` the router gets a different table and three more ways to match: prefix
mounts, a static fallback, and a same-origin check on writes. The rig is not mounted.

```mermaid
flowchart LR
  req["request"] --> raw{"raw route?"}
  raw -- "/prototype/events" --> sse["events/ (session-scoped)"]
  raw -- no --> prefix{"prefix mount?"}
  prefix -- "/auth/" --> auth["auth/routes.ts"]
  prefix -- "/mcp/c/" --> mcp["mcp/hosted.ts"]
  prefix -- "/.well-known/oauth-protected-resource/" --> meta["resource metadata"]
  prefix -- no --> reserved{"reserved path?"}
  reserved -- no --> static["static.ts (web build)"]
  reserved -- yes --> origin{"write with a foreign or missing Origin?"}
  origin -- yes --> forbidden["403"]
  origin -- no --> table["/api/* and /prototype/health (session cookie)"]
```

[auth](auth/overview.md) owns the hosted parts.

## Startup

```mermaid
sequenceDiagram
  participant M as main.ts
  participant P as loadPersistence
  participant A as createApi
  participant R as createToolRegistry
  participant S as start
  M->>M: configuredPort() — CWM_HOST_PORT or throw
  M->>M: acquireDataFileOwnership(CWM_DATA_FILE, http-host, wait 5 s)
  M->>P: load and validate CWM_DATA_FILE
  P-->>M: Persistence (JsonDataStore)
  M->>M: new SimulatedClock, new SwitchableAIProvider(aiProviderFor(env))
  M->>M: new PrototypeRuntime({ persistence, clock, ai })
  M->>A: createApi(persistence, { clock, ai, localAgentTokens })
  A-->>M: HostServices (services + authenticator)
  M->>R: createToolRegistry(services)
  M->>M: readHostConfig() — CWM_MODE
  M->>S: local: start(port, { health, api, prototype routes }, { /mcp, /prototype/events })
  M->>S: hosted: start(port, buildHostedHost(…) parts, { bindAddress, options })
  S-->>M: listening on 127.0.0.1, or CWM_BIND_ADDRESS when hosted
```

## Inventory

| Part | Path | Role |
|---|---|---|
| Entry | `main.ts` | `configuredPort`, `start`, `stop`, `shutdownHost`, `releaseOnExit`, and the wiring above; runs only when invoked directly |
| Route table | `router.ts` | `RouteTable`, `RawRouteTable`, `createRequestHandler`, `healthRoutes`; CORS locally; `HostedRequestOptions`, `RESERVED_PREFIXES` and the same-origin check when hosted |
| Mode | `config.ts`, `hosted-host.ts` | `readHostConfig`; `buildHostedHost`, the hosted composition — [auth](auth/overview.md) |
| Hosted auth | `auth/` (except `prototype-agent-authenticator.ts`), `mcp/hosted.ts`, `static.ts` | [auth](auth/overview.md) |
| REST | `api/` | [api](api/overview.md) |
| MCP | `mcp/`, `auth/` | [mcp-transport](mcp-transport/overview.md) |
| Events | `events/` | [live-updates](live-updates/overview.md) |
| Rig | `prototype/` | [prototype-runtime](prototype-runtime/overview.md) |
| Persistence | `persistence/store.ts` | `loadPersistence`, the repo-anchored default path, `CWM_DATA_FILE`; one repository per collection, `digests` (`JsonDailyDigestRepository`, Slice 88) included; `HOSTED_FIRST_BOOT` (`ownerOnly` and the `empty` seed) starts a hosted workspace empty, with the owner persona only |
| Acceptance scripts | `scripts/acceptance.mjs`, `agent-acceptance.mjs`, `mcp-acceptance.mjs`, `live-acceptance.mjs` | Slices 5, 13, 15 and 16's *done when*, run against a second host on a temp file |
| Cross-cutting tests | `main.test.ts`, `router.test.ts`, `concurrency.test.ts`, `live-updates.test.ts` | Start/stop and drain-before-release shutdown, routing, concurrent units of work, end-to-end frame delivery in-process |
| Hosted suites | `hosted-host.test.ts`, `config.test.ts`, `auth/authkit.test.ts`, `test/fake-issuer.ts` | Slice 87's hosted surface through the real router against a fake AuthKit |
| Ownership suite | `data-file-ownership.test.ts`, `test/owner-child.ts` | Slice 54 across real processes: host, stdio, a second host, the seed/reset writer, hard-kill reclaim and the stdio seeding race |
