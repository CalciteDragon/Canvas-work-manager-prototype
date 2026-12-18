# How the host works

## Runtime flow

1. `pnpm dev:host` (`tsx watch main.ts`) or `pnpm --filter @cwm/prototype-host start`.
   `main.ts` reads `CWM_HOST_PORT` (default `4310`; an unusable value throws with the
   message intact), then takes ownership of the data file, then loads it, then wires services
   and the registry, then listens — in that order, so a broken file fails the start rather than
   the first request, and first-run seeding happens under ownership.
   The acquisition (`kind: 'http-host'`) waits up to 5 s for another owner — a `tsx watch`
   restart whose old child is still exiting, or a stdio call's turn — printing
   `prototype-host waiting for data file owned by <kind> pid <pid>` to stdout, then fails the start
   with `data_file_in_use:` ([decision](../../decisions/2026-09-one-writer-per-data-file.md)). A start that fails after
   acquiring, such as on `EADDRINUSE`, releases before exiting 1.
   Before loading, `readHostConfig` reads `CWM_MODE`. Hosted mode (Slice 87) seeds a missing
   file owner-only, builds no §51 authenticator, and starts with `buildHostedHost`'s parts on
   `CWM_BIND_ADDRESS`. Steps 3, 4 and 6 below are local mode; [auth](auth/how.md) describes the
   hosted equivalents.
2. `createRequestHandler` parses the request URL before dispatch. If parsing fails, it
   sends a generic JSON 400 without reflecting the request URL or parser diagnostic.
   Local CORS applies; hosted responses send no CORS headers. When parsing succeeds,
   the handler dispatches raw routes first (`/mcp`, the event
   stream), then the table keyed `'METHOD /path/:param'`, then 404 as
   `{"error":"not_found"}`. CORS headers and the preflight are answered here. Given
   `HostedRequestOptions`, it also tries the prefix mounts after the raw routes, sends any path
   outside `RESERVED_PREFIXES` to the static fallback, refuses a non-GET/HEAD request whose
   `Origin` isn't the public origin (403), and sends no CORS headers.
3. `/api/*` handlers resolve the persona from `x-prototype-user` (or the document's first
   user), parse the body with the contract input, call the service, and answer the
   contract shape; `api/errors.ts` turns a thrown domain error into a status.
4. `/mcp` hands the request to the SDK's Node adapter behind the localhost guards and the
   bearer-token authenticator; a tool call reaches the same services.
5. Every committed unit of work releases its held live frames to the hub, which writes
   them to every `GET /prototype/events` subscriber whose persona matches.
6. `/prototype/*` reads or changes the `PrototypeRuntime`: swap the document, reset,
   move the clock, switch the AI provider, append a note. The swap and reset run inside the
   owning host's unit of work, so they need no ownership of their own.
7. SIGINT or SIGTERM calls `shutdownHost`: `stop(server)` and `mcp.close()`, then a drain of the
   unit-of-work queue, then the release. The drain throws a sentinel through `unitOfWork.run` so it
   waits for the queue's tail without persisting — a returning no-op would rewrite the file on
   every Ctrl+C. A `process.on('exit')` listener (`releaseOnExit`) releases only once the drain has
   completed, so the 2 s give-up path leaves the record for pid-based reclaim rather than handing
   the file over under an in-flight rename. On Windows `child.kill()` runs no handler at all; the
   next acquirer reclaims that record. The drain covers units queued when it starts; a request
   handler still between `stop()` and its first `unitOfWork.run` could queue behind it in the last
   milliseconds before exit — a known residual of this disposable host (§71).

## Key symbols

| Symbol | Kind | Role | Reference |
|---|---|---|---|
| `start`, `stop` | functions | The server's life; `stop` closes in-flight sockets | [API](../../api/miscellaneous/functions.html#start) |
| `shutdownHost`, `releaseOnExit`, `HostOwnership` | functions / interface | Drain-before-release shutdown and the exit-time release that waits for it | [API](../../api/miscellaneous/functions.html#shutdownHost) |
| `configuredPort`, `PORT_VARIABLE`, `HOST` | function / consts | `CWM_HOST_PORT`; `127.0.0.1` | [API](../../api/miscellaneous/variables.html#configuredPort) |
| `createRequestHandler`, `healthRoutes` | function / const | The router | [API](../../api/miscellaneous/functions.html#createRequestHandler) |
| `HostedRequestOptions`, `isReservedPath` | interface / function | Hosted prefix mounts, static fallback, same-origin writes | [API](../../api/interfaces/HostedRequestOptions.html) |
| `readHostConfig`, `buildHostedHost` | functions | The mode, and the hosted composition | [auth](auth/how.md) |
| `RouteTable`, `RawRouteTable`, `RouteRequest`, `RouteResult` | types / interfaces | What a route receives and returns | [API](../../api/interfaces/RouteRequest.html) |
| `loadPersistence`, `Persistence` | function / interface | The store over the chosen file | [API](../../api/miscellaneous/variables.html#loadPersistence) |
| `createApi`, `HostServices` | function / interface | Domain services and the authenticator, wired | [API](../../api/miscellaneous/variables.html#createApi) |
| `PrototypeRuntime` | class | The runtime-changeable instances | [API](../../api/classes/PrototypeRuntime.html) |
| `SwitchableAIProvider` | class | Delegates to mock or real; swapped by the panel | [API](../../api/classes/SwitchableAIProvider.html) |
| `RealAIProvider` | class | §44's deliberate stub | [API](../../api/classes/RealAIProvider.html) |

## Dependencies

**Depends on**

- [auth](auth/overview.md) — hosted mode only.
- [domain](../domain/overview.md) — services, `SimulatedClock`, `ActorContext`, errors,
  `LiveEventPublisher`.
- [mcp-tools](../mcp-tools/overview.md) — `createToolRegistry`.
- [repositories](../repositories/overview.md) — `JsonDataStore`.
- [prototype-data](../prototype-data/overview.md) — seeds for `/prototype/seed`, the
  token table for the authenticator.
- [contracts](../contracts/overview.md) — inputs and the `/prototype/*` shapes.
- `@modelcontextprotocol/server` and `@modelcontextprotocol/node` (SDK v2); `tsx`.

**Depended on by**

- [web](../web/overview.md) — over HTTP only; the browser never imports host code.
- [testing](../testing/overview.md) — the e2e suite starts a host on
  `.prototype/e2e-data.json`; the acceptance scripts start one on a temp file.

## Invariants and lints

- **Localhost only in local mode** — `HOST` is a constant, and the MCP handler additionally
  refuses non-localhost `Host`/`Origin` headers with 403 before negotiation. Hosted mode binds
  `CWM_BIND_ADDRESS` and checks `Host` against the public origin instead.
- **Local mode is unchanged by hosted mode.** Every hosted path is behind `readHostConfig`'s
  answer in `main.ts` or an optional `hosted` argument; the existing suites run without it.
- **A caller mistake is never a 500**: `api/errors.ts` is the one mapping — validation
  400, not found 404, rule 409, permission 403, unknown token 401.
- **The persona header is not auth** and the local token is not a secret; neither grows toward
  auth (§7). Real auth exists only in hosted mode, in [auth](auth/overview.md), and §80 is lifted
  for that one origin only.
- **One writer per data file.** The direct-run host owns its file from before the load until
  after a drained shutdown; `start()` and every in-process test do not acquire.
  `data-file-ownership.test.ts` proves the refusals and hand-overs across real processes.
- **Type-check is the build**: `pnpm --filter @cwm/prototype-host build` is `tsc
  --noEmit`, because packages are consumed as source and there is no `outDir`.

## Commands

```bash
pnpm dev:host                                          # tsx watch main.ts on :4310
pnpm --filter @cwm/prototype-host start                # without the watcher (what e2e uses)
pnpm --filter @cwm/prototype-host test                 # vitest, in-process, no port unless a test asks for one
pnpm --filter @cwm/prototype-host acceptance           # Slice 5: create → complete → activity → restart survives
pnpm --filter @cwm/prototype-host agent-acceptance     # Slice 13: revoke a grant, next write fails clearly
pnpm --filter @cwm/prototype-host mcp-acceptance       # Slice 15: real client over HTTP and stdio
pnpm --filter @cwm/prototype-host live-acceptance      # Slice 16: frame within a second, write already readable
curl localhost:4310/prototype/health                   # {"ok":true}
pnpm acceptance:hosted                                 # hosted web build + host in hosted mode + fake AuthKit, Playwright
```

Environment: `CWM_HOST_PORT`, `CWM_DATA_FILE`, `PROTOTYPE_AI_PROVIDER` — see the README's
table for each. Hosted mode adds `CWM_MODE=hosted` and the settings listed in
[auth / how](auth/how.md), plus `CWM_WEB_ROOT`. `Dockerfile` (with `tini` as PID 1) and
`render.yaml` deploy it.

## Changing it

- **A new route:** an entry in `createApiRoutes` (or `createPrototypeRoutes`) that
  parses with a contract input and calls a service; a case in `routes.test.ts`. Do not
  add a layer.
- **A new runtime control:** a method on `PrototypeRuntime`, a `/prototype/*` route that
  answers the new state, and the panel's side in
  [prototype-tooling](../web/prototype-tooling/overview.md).
- **The trap:** resolving a path against the process cwd. `pnpm --filter` runs a script
  with the package as cwd; `persistence/store.ts` and `prototype/notes.ts` both anchor to
  the repository for that reason.
