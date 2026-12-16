<!-- completed-record id="87" closed="2026-12-16" summary="Hosted workspace on Render: AuthKit sign-in, one owner, per-connection agent addresses with OAuth, empty first start, Sign out" -->
# Slice 87 — Hosted workspace with agent OAuth

## Goal

The prototype runs at one public HTTPS address: its owner signs in through a hosted auth
provider and uses the app in any browser, and an agent such as Claude connects by pasting
an MCP URL and signing in, with no process on anyone's machine.

## Spec sections

- §5–§7 — the runtime and the host's role. The host stays the one process that serves the
  API, `/mcp` and the event stream over one JSON file. It now also runs at a public origin,
  in a **hosted mode** beside today's local mode.
- §10, §18 — the web adapter and the identity contract. A hosted identity provider sits
  behind `IDENTITY_PROVIDER`, chosen in `app.config.ts` alone.
- §46, §47 — the development panel and central flags. Hosted mode is one central setting,
  never a scattered `if`.
- §50, §51, §52, §53 — MCP, its authentication, agent connections and the permission UI.
  §51's fixture tokens stay local-only. Hosted mode authenticates agents with OAuth access
  tokens from the provider, and each token still resolves to a live `AgentConnection` whose
  permissions decide every call.
- §61, §62 — the API and live updates, now behind a session cookie instead of a persona
  header.
- §71, §80 — what is disposable, and the non-goals. This slice lifts §80's "production
  OAuth" and "production secret management" **for this one hosted origin**, on Tyler's
  direction of 2026-12-15. "Deployment scaling", Postgres, multiple accounts,
  invitations and billing stay out.

## Build

**A. Hosted mode in the host**
- One setting, `CWM_MODE=hosted`, read once into a `HostConfig`. Every value is listed
  here, and a missing or malformed one refuses to start, saying which:
  - `CWM_PUBLIC_ORIGIN`, `CWM_AUTHKIT_DOMAIN` and `CWM_WORKOS_API_BASE_URL` must all be
    `https://`, except an `http://localhost` value for the local hosted run;
  - `CWM_AUTHKIT_DOMAIN` (the issuer; the local hosted run points it at the fake issuer);
  - `CWM_WORKOS_CLIENT_ID` and `WORKOS_API_KEY` (secret), for the browser code exchange;
  - `CWM_WORKOS_API_BASE_URL` (default `https://api.workos.com`; the local hosted run
    points it at the fake issuer, which serves the user-management authorize and
    authenticate endpoints too);
  - `CWM_COOKIE_SECRET` (secret, at least 32 bytes);
  - `CWM_OWNER_EMAILS` (comma-separated);
  - `CWM_BIND_ADDRESS` (default `0.0.0.0` hosted, `127.0.0.1` for the local hosted run).
  In local mode nothing changes.
- `PORT` stays deliberately ignored (`main.ts`). `render.yaml` sets `CWM_HOST_PORT=10000`.
- **Hosted wiring removes every local-only credential instead of guarding it.**
  - `createApi` (`api/services.ts`) builds no `PrototypeAgentAuthenticator` in hosted
    mode. A derived token is `prototype-` plus the connection id, and in hosted mode that
    id is in the public URL.
  - The plain `/mcp` mount does not exist.
  - `resolveActor` takes the hosted identity strategy, which reads only the session
    cookie. `x-prototype-user` and `Authorization` are ignored on `/api/*`.
  - `/prototype/*` is not mounted, apart from `/prototype/health` and the event stream.
    `/prototype/state` lists tokens, and `/seed` and `/reset` wipe data.
  - The stdio entry refuses to start when `CWM_MODE=hosted`.
- **Routing.** `RouteResult` cannot carry headers or HTML (`router.ts`), and raw mounts
  match exact paths. So the router gains **raw prefix mounts**, used for `/auth/`,
  `/.well-known/oauth-protected-resource/`, `/mcp/c/` and the static fallback.
- **Static files** come from `apps/web/dist/web/browser`. Hashed assets get immutable
  caching and `index.html` gets `no-cache`. The `index.html` fallback serves **GET only, and
  never** under `/api`, `/prototype`, `/mcp`, `/auth` or `/.well-known`, which answer
  their own 404. Paths are normalised and confined to the folder (`..` and `%2e%2e`
  refused).
- **CSRF.** Every non-GET `/api/*` and `/auth/logout` needs an `Origin` equal to
  `CWM_PUBLIC_ORIGIN`. A missing `Origin` is refused. CORS headers are never sent when
  hosted.
- **The data-file lock on a container.** `DataFileOwnerRecord` gains `host`
  (`os.hostname()`), and a record written by another host is stale and reclaimed. On
  Render each deploy is a new container whose pids restart from 1, so a pid check alone
  can match an unrelated live process and crash-loop. `tini` as PID 1 forwards SIGTERM
  to the host, so its clean shutdown runs.

**B. Owner sign-in (browser)**
- `GET /auth/login` redirects to AuthKit with PKCE and a state cookie. `GET /auth/callback`
  checks the state, exchanges the code server-side (WorkOS user-management API), and
  checks the user's email against `CWM_OWNER_EMAILS`.
  - On a match, it records the user's WorkOS id (only when WorkOS reports `email_verified: true`, so an
    unverified sign-up with the owner's address binds nothing) in the **owner binding**
    (`<data dir>/auth.json`, owned by the host's auth module, outside schema-v6 data). It
    sets an `HttpOnly`, `Secure`, `SameSite=Lax` signed cookie
    `{ sub, email, expiresAt }` with a 30-day max-age, and redirects to `/`.
  - Otherwise it sets no cookie and serves a plain "This workspace is private" page.
- `POST /auth/logout` clears the cookie. A signed cookie has no server state, so a copied
  cookie stays valid until it expires. The 30-day limit bounds that, and the decision entry
  records the trade-off.
- Every hosted actor is the document's **owner user** (the first user), so the domain sees
  exactly today's `ActorContext`. Both `resolveActor` and `resolveIdentityUser` (`/api/me`)
  go through the identity strategy, so `x-prototype-user` is never read when hosted, with
  or without a session.
- **An expired session in an open tab.** `app.config.hosted.ts` wraps the gateway in a
  small decorator. On the existing `unauthorized` wire code it sends the browser to
  `/auth/login`.
- **Hosted live updates.** `apps/web/src/app/hosted/hosted-live-updates.ts` is a full
  `LIVE_UPDATES` adapter, not a wrapper, because `EventSource` never reports a status
  code. It opens a same-origin stream with no `?user=`. When the stream goes `CLOSED`, it
  fetches `/api/me`, sends the browser to sign-in on a 401, and otherwise backs off and
  reconnects. The "only file that names `EventSource`" note in
  `prototype-live-updates.ts` and the web docs is amended. Nothing here is a branch in
  `core/`.

**C. Live updates**
- Hosted: `/prototype/events` answers **401 before `writeHead(200)`** when there is no
  valid session, scopes the stream to the owner's workspace, and ignores `?user=`. A
  session that expires while the stream is open closes it at expiry.

**D. Agents over OAuth, one URL per connection**
- Settings › AI & Agents keeps Slice 83's flow: name the agent, choose permissions, then
  copy its address.
- `AgentConnectionSetup` becomes `{ connection, mcpUrl, auth }`, where `auth` is
  `{ kind: 'bearer', token }` locally and `{ kind: 'oauth' }` hosted. The dialog renders
  what `auth` says and never infers the mode. Hosted, `mcpUrl` is
  `CWM_PUBLIC_ORIGIN + /mcp/c/<connectionId>`. The dialog shows "Paste this into Claude:
  Settings › Connectors › Add custom connector" and the
  `claude mcp add --transport http <name> <url>` line.
- `/mcp/c/:id` without a usable token answers 401 with
  `WWW-Authenticate: Bearer resource_metadata="<origin>/.well-known/oauth-protected-resource/mcp/c/<id>"`.
  The metadata answers the same shape for every id, known or not (no oracle):
  `resource` is that exact URL, `authorization_servers` is `[CWM_AUTHKIT_DOMAIN]`,
  and `bearer_methods_supported` is `['header']`. `scopes_supported` is **omitted**, so
  clients request no invented scopes. The fake issuer rejects any scope it doesn't know.
- A token is accepted only when all of these hold:
  - the signature is valid against the issuer's JWKS (cached, refetched once on an
    unknown `kid`);
  - `iss` is the issuer;
  - `aud` (a string, or an array that contains it) equals `CWM_PUBLIC_ORIGIN + /mcp/c/<id>`,
    built from config and never from the request, since Render ends TLS before the host.
    Trailing slashes are not normalised: the exact string is the contract;
  - `exp` has not passed;
  - `sub` is in the owner binding;
  - the connection exists, is not revoked and belongs to the owner.
  The actor is then built from the live connection, exactly as today, and `touch` records
  last use. Every failure gives the same 401 (§51). Revoking fails the very next call.
- The SDK's localhost guards are replaced, when hosted, by an exact `Host` check against
  the public origin's host.

**E. Deployment (Render)**
- A `Dockerfile` with a multi-stage build:
  - stage one runs `pnpm install --frozen-lockfile` (dev dependencies included, since
    `tsx` is one) and `pnpm --filter web exec ng build --configuration production,hosted`;
  - the runtime stage holds the workspace and runs `tini` as PID 1, with
    `node --import tsx apps/prototype-host/main.ts` as its child.
  A `.dockerignore` keeps `.prototype/`, `node_modules` and `dist` out.
- `render.yaml` blueprint: one Docker web service on the $7-a-month instance (512 MB).
  The free tier has no disk and sleeps, which would drop SSE and lose the file.
  - A 1 GB disk mounts at `/app/data`, and `CWM_DATA_FILE=/app/data/data.json`.
  - One instance, because a disk allows only one.
  - Health check on `/prototype/health`.
  - Secret values are `sync: false`, so Tyler enters them in Render and they never pass
    through the repo or a chat.
  A disk turns off zero-downtime deploys, so each deploy is a few seconds of downtime.
  Render takes daily disk snapshots, kept 7 days, and auto-deploys `main`.
- **First boot.** `loadPersistence` already seeds `personal-workspace` when no file
  exists (`store.ts`). When hosted, the first boot writes that seed **with only the owner
  user and the owner's workspace**: the other personas go together with their workspaces
  and rows, so the store validates. The seed already has no agent connections. An existing
  file is never reseeded.

## Done when

From a browser on any machine, Tyler opens the public URL, signs in, and sees his workspace.
In Claude he adds the connection's URL as a custom connector, signs in when Claude asks,
and asks Claude to create a task. The task appears in his open tab within a second, without
a reload. After he revokes the connection in Settings, Claude's next call fails. Local
`pnpm dev:web` + `pnpm dev:host` behave exactly as before, and the full e2e suite passes
unchanged.

<!-- ───────────── Written when the slice starts ───────────── -->

## Acceptance check

1. `pnpm test`, `pnpm lint` and `pnpm e2e` are green, and `pnpm e2e` collects **no** hosted
   spec. The main config ignores `apps/e2e/hosted/`. Local mode is the default, and every
   existing test runs in it.
2. **Hosted suites, offline.** `pnpm test` runs every test-plan row. The host rows run
   against the **fake issuer**; the web, contracts and repositories rows run in their own
   packages. The fake issuer is an in-process OAuth AS:
   - RFC 8414 metadata advertising CIMD (`client_id_metadata_document_supported`, `none`
     auth) and PKCE S256;
   - a JWKS;
   - `/authorize` and `/token` endpoints;
   - the user-management code exchange the browser flow calls.
3. **Hosted end to end, locally.** `pnpm acceptance:hosted` (root script) builds `web` with
   `--configuration production,hosted`. It starts the fake issuer
   (`apps/e2e/hosted/fake-issuer-server.ts`, a `webServer` entry that wraps
   `apps/prototype-host/test/fake-issuer.ts`; `main.ts` never imports test code). It
   starts the host with `CWM_MODE=hosted`, `CWM_BIND_ADDRESS=127.0.0.1` and
   `CWM_PUBLIC_ORIGIN=http://localhost:<port>`, with both `CWM_AUTHKIT_DOMAIN` and
   `CWM_WORKOS_API_BASE_URL` pointed at the issuer. The origin is `localhost`, not
   `127.0.0.1`, because Chromium treats `localhost` as a secure origin, which the `Secure`
   cookie and the exact `Host` check rely on. Cookies on `localhost` are shared across
   ports, so the fake issuer's cookie names are prefixed `fake_issuer_` and never collide
   with the host's. It then runs `apps/e2e/playwright.hosted.config.ts`:
   - A logged-out `/` goes to sign-in. Sign-in as the owner shows Home with no dev panel.
     A non-owner email gets the private page.
   - The test creates a connection in Settings. The copy shows `…/mcp/c/<id>` and no
     token.
   - The official MCP SDK client (`@modelcontextprotocol/client`, `OAuthClientProvider`)
     **runs its own OAuth flow** against the 401. It follows the metadata link to
     `authorization_servers[0]` and identifies itself by CIMD with
     `clientMetadataUrl: https://client.test/oauth-client.json`, which the fake issuer
     accepts without fetching. A loopback `redirectUrl` is used. The test GETs
     `/authorize` as the signed-in owner and calls `transport.finishAuth(code)`. It then
     lists 38 tools, and `create_task` appears on Home over SSE.
   - After a revoke, the next call returns 401.
   - `/prototype/state`, `/prototype/seed` and a `prototype-…` Bearer token on `/api/me`
     and on `/mcp/c/<id>` are all refused.
   - When the cookie is expired, the next action goes to sign-in.
4. **Real deployment (Tyler, at Gate 2).** Render at `https://<service>.onrender.com`, in
   order:
   - A logged-out visit redirects to AuthKit.
   - Tyler signs in.
   - claude.ai adds `…/mcp/c/<id>` as a custom connector, completes OAuth through CIMD,
     lists 38 tools, and creates a task.
   - The task appears live.
   - A revoke makes the next Claude call fail.
   - `claude mcp add --transport http` from Claude Code completes the same journey.
   - A Render redeploy keeps the data, and the host comes back up (lock reclaimed).

## File-level change list

| File | Change | Responsibility |
|---|---|---|
| `apps/prototype-host/config.ts` | create | `HostConfig`: parse `CWM_MODE` and the hosted settings once |
| `apps/prototype-host/main.ts` | modify | Bind by config; wire hosted or local auth, mounts and static files |
| `apps/prototype-host/api/services.ts` | modify | No `PrototypeAgentAuthenticator` when hosted |
| `apps/prototype-host/api/context.ts` | modify | `resolveActor` takes an identity strategy: local (unchanged) or hosted session |
| `apps/prototype-host/api/routes.ts` | modify | `setupOf` answers `auth: bearer` or `auth: oauth` and the matching `mcpUrl` |
| `apps/prototype-host/router.ts` | modify | Raw prefix mounts; hosted same-origin check; no CORS when hosted |
| `apps/prototype-host/static.ts` | create | Confined static serving, GET-only fallback outside reserved prefixes |
| `apps/prototype-host/auth/session.ts` | create | Signed cookie: seal, unseal, set, clear; 30-day max-age |
| `apps/prototype-host/auth/owner-binding.ts` | create | `auth.json` beside the data file: the owner's WorkOS ids |
| `apps/prototype-host/auth/authkit.ts` | create | Authorization URL, code exchange, JWKS cache, access-token verification |
| `apps/prototype-host/auth/hosted-agent-authenticator.ts` | create | Verified token + connection id → `ActorContext`; one 401 |
| `apps/prototype-host/auth/routes.ts` | create | `/auth/login`, `/auth/callback`, `/auth/logout`, the private page |
| `apps/prototype-host/mcp/handler.ts` | modify | `/mcp/c/:id` mount, 401 with `resource_metadata`, exact-host guard |
| `apps/prototype-host/mcp/metadata.ts` | create | Protected resource metadata for any `/mcp/c/:id` |
| `apps/prototype-host/mcp/stdio.ts` | modify | Refuse to start when hosted |
| `apps/prototype-host/events/sse.ts` | modify | Hosted: 401 without a session; owner scope; close at expiry |
| `apps/prototype-host/persistence/store.ts` | modify | Hosted first-boot seed without fixture connections or extra personas |
| `apps/prototype-host/test/fake-issuer.ts` | create | Offline OAuth AS, JWKS, login page and code exchange |
| `apps/prototype-host/package.json`, `pnpm-lock.yaml` | modify | `jose` for JWT and JWKS; `acceptance:hosted` script |
| `packages/repositories/src/data-file-ownership.ts` (+ test) | modify | Owner record gains `host`; another host's record is stale |
| `packages/contracts/src/agent.ts` (+ test) | modify | `AgentConnectionSetup.auth` discriminated union |
| `apps/web/src/app/app.config.hosted.ts`, `app.hosted.ts`, `app.routes.hosted.ts` | create | Hosted composition roots: hosted identity provider, `PROTOTYPE_API_BASE_URL = ''`, no dev panel, no `/prototype/*` routes |
| `apps/web/angular.json` | modify | A `hosted` build configuration whose `fileReplacements` swap the three roots |
| `apps/web/src/app/core/identity/hosted-identity-provider.ts` (+ spec) | create | `/api/me`; a 401 sends the browser to `/auth/login` |
| `apps/web/src/app/hosted/unauthorized-redirect-gateway.ts` (+ spec) | create | Hosted-only gateway decorator: `unauthorized` → `/auth/login` |
| `apps/web/src/app/hosted/hosted-live-updates.ts` (+ spec) | create | Hosted `LIVE_UPDATES` adapter: same-origin stream; on `CLOSED`, check `/api/me` |
| `apps/web/src/app/core/live/prototype-live-updates.ts`, `core/live/live-updates.ts` | modify | Doc comments only: two adapters name `EventSource`; two composition roots |
| `docs/architecture/web/core/**` (live updates) | modify | The hosted adapter |
| `apps/web/src/app/app.hosted.spec.ts` | create | Hosted identity wired, no `PROTOTYPE_CONTROL`, no `DevPanel` |
| `apps/prototype-host/scripts/agent-acceptance.mjs`, `api/routes.test.ts`, `agent-connect-dialog.stories.ts`, `agent-connect-dialog.spec.ts`, `agent-connections-store.spec.ts`, `prototype-work-manager-gateway.spec.ts` | modify | Read the new setup shape (`auth.token`) |
| `apps/web/src/app/features/settings/agents/agent-client-settings.ts`, `agent-connect-dialog.*` | modify | Render from `auth.kind`: bearer snippets, or the connector URL and `claude mcp add` line |
| `apps/web/src/app/core/gateway/testing/fake-gateway.ts` | modify | The new setup shape |
| `apps/e2e/hosted/*.spec.ts`, `apps/e2e/hosted/fake-issuer-server.ts`, `apps/e2e/playwright.hosted.config.ts`, `apps/e2e/playwright.config.ts` | create / modify | Acceptance step 3, with the issuer launched as a `webServer`; main config ignores `hosted/` |
| `package.json` (root) | modify | `acceptance:hosted` |
| `Dockerfile`, `.dockerignore`, `render.yaml` | create | Acceptance step 4 |
| `docs/decisions/2026-12-hosted-mode-lifts-production-oauth.md` | create | §80 lifted for one origin; provider over our own server; Render |
| `docs/decisions/2026-12-agents-connect-to-a-per-connection-url.md` | create | Permissions chosen up front, bound by `aud`; generic `/mcp` rejected |
| `docs/decisions/2026-12-browser-session-is-a-signed-cookie.md` | create | Cookie (`EventSource`, no tokens in JS); logout trade-off |
| Amendments: `2026-08-agent-tokens-are-fixtures-not-records.md`, `2026-08-host-cors-over-dev-proxy.md`, `2026-08-stdio-token-and-live-auth.md` | modify | Local-only in hosted mode |
| `docs/decisions/README.md` | modify | Index |
| Spec §5–§7, §18, §46, §50, §51, §61 (setup answer), §62, §80 | modify | Dated amendments |
| `docs/architecture/prototype-host/**` (new `auth/` subsystem folder; `api`, `mcp-transport`, `live-updates`, `prototype-runtime`) | modify / create | Hosted mode as built |
| `docs/architecture/web/**` (app composition, `core/identity`, gateway, settings) | modify | Hosted build and identity |
| `docs/architecture/contracts/*`, `repositories/*`, `testing/*` | modify | Setup union, owner `host`, hosted suites and config |
| `docs/guides/hosting.md` | create | AuthKit dashboard (CIMD on, resource indicator `https://<origin>/mcp/c/*`, redirect URIs), Render blueprint, secrets, first sign-in |
| `docs/guides/mcp-setup.md`, `README.md`, `AGENTS.md` | modify | Hosted path. In AGENTS.md, the §80 line is amended, and the boundary "`app.config.ts` is the only file that names a concrete adapter" now names both composition roots (also `docs/architecture/web/why.md`, `how.md`) |

## Test plan — tests first

| Test | Proves |
|---|---|
| `config.test.ts: local is the default and changes nothing` | No env gives `127.0.0.1` and local auth |
| `config.test.ts: hosted refuses each missing value; refuses a non-https CWM_PUBLIC_ORIGIN, CWM_AUTHKIT_DOMAIN or CWM_WORKOS_API_BASE_URL unless it is http://localhost` | Fails loudly; secrets and keys never travel in cleartext |
| `authkit.test.ts: wrong iss, wrong or partial aud, expired, bad signature → refused; aud array accepted` | Token verification |
| `authkit.test.ts: unknown kid refetches JWKS once` | Key rotation |
| `hosted-agent-authenticator.test.ts: live connection → its permissions` | Same `ActorContext` as §51 |
| `…: revoked, missing, other owner's connection, sub not bound → identical 401` | No oracle |
| `…: aud built from config, not from the request URL` | TLS ends before the host |
| `…: a permission edit applies on the next call` | §53 holds |
| `handler.test.ts (hosted): 401 → resource_metadata → authorization_servers[0] is the issuer` | Discovery chain, through the real router |
| `metadata.test.ts: same shape for known and unknown ids; resource is exact` | Claude's rule, no oracle |
| `handler.test.ts (hosted): fixture and derived tokens → 401; /mcp is 404; wrong Host → refused` | Local credentials dead |
| `routes.test.ts (hosted): every /api route without a session → 401` (table-driven over the route table) | Nothing slips through |
| `routes.test.ts (hosted): Bearer prototype-… and x-prototype-user on /api/me → 401` | No impersonation |
| `routes.test.ts (hosted): valid session + x-prototype-user: <other persona> → /api/me and writes answer as the owner` | No impersonation with a session |
| `routes.test.ts (hosted): non-GET with foreign or missing Origin → 403; logout too` | CSRF |
| `routes.test.ts (hosted): /prototype/state, /seed, /reset, /clock → 404` | No oracle or wipe |
| `routes.test.ts (hosted): setup answers auth oauth and the /mcp/c URL` | The dialog's input |
| `sse.test.ts (hosted): no cookie → 401; non-GET → 405; ?user= ignored; closes at expiry` | Private stream |
| `session.test.ts: tampered, expired or missing → none` | Integrity |
| `auth/routes.test.ts: bad state refused; non-owner sets no cookie; unverified owner email sets no cookie or binding; owner binds sub` | Private sign-in |
| `unauthorized-redirect-gateway.spec.ts: unauthorized → /auth/login` | Expired session in an open tab |
| `hosted-live-updates.spec.ts: CLOSED + /api/me 401 → /auth/login; CLOSED + /api/me 200 or network error → capped backoff, no redirect` | The stream recovers or signs in |
| `fake-issuer: unknown scope → invalid_scope` | No invented scopes reach AuthKit |
| `static.test.ts: deep link → index.html (no-cache); hashed → immutable; traversal and %2e%2e refused; /api/x and /prototype/state not the app page` | Safe static serving |
| `stdio.test.ts: refuses when hosted` | No headerless door |
| `data-file-ownership.test.ts: another host's record is reclaimed` | Restart on Render |
| `store.test.ts (hosted): first boot has the owner only and no connections; existing file untouched` | Clean first data |
| `agent.test.ts: setup union` | Contract |
| `hosted-identity-provider.spec.ts: 401 → /auth/login` | Web sign-in |
| `agent-client-settings.spec.ts: oauth renders the URL and no token` | No credential on screen |
| `apps/e2e/hosted` | Acceptance step 3 |
| All existing suites, unchanged | Local mode untouched |

## Boundaries touched

- **Components depend on gateway interfaces.** Hosted composition happens only in the
  hosted `app.config` / `app` / `app.routes`, swapped by `fileReplacements`. The dialog
  reads the setup answer's `auth`, never a mode.
- **Domain knows no infrastructure.** OAuth, cookies and JWKS live in
  `apps/prototype-host/auth`. Domain services still receive an `ActorContext`, and
  `AgentConnectionService` is unchanged.
- **MCP tools call domain services.** Unchanged: the same 38 tools behind a different
  authenticator.
- **Contracts defined once.** The setup union lives in `packages/contracts`.
- **One central flag (§47).** The host reads `HostConfig` once. The web build swaps its
  composition roots, and no `core/` file reads a mode. The hosted-only gateway and live
  wrappers sit in `apps/web/src/app/hosted/` and are provided only by the hosted root.
- **"`app.config.ts` is the only file that names a concrete adapter."** This rule becomes
  "the composition roots", `app.config.ts` and `app.config.hosted.ts`, amended in
  AGENTS.md and the web docs in the same change.
- **`core/` never depends on `prototype/`.** The hosted `app.hosted.ts` does not import
  the dev panel, and `core/` is untouched by it.

## Explicit non-goals

- Multiple accounts or workspaces, sign-up, invitations: the next slice. The allowlist
  maps every allowed email to the one owner user.
- Postgres or any database: the JSON file on a disk is enough for one owner.
- Our own OAuth server, consent screen or client registration (Tyler chose a provider,
  2026-12-15).
- A generic `/mcp` that creates connections on first use: recorded in the decision as the
  alternative, not built.
- Scaling, regions, zero-downtime deploys, backups beyond Render's snapshots, logging or
  analytics.
- Server-side session revocation (a deny-list); recorded as a trade-off.
- Hosted development panel, seeds, simulated clock or persona switching.
- stdio when hosted.

## Open questions

Asked of Tyler on 2026-12-15 with recommendations. He answered at 10:21Z: the
recommended answers for 3 to 6, a 30-day sign-in for 7, and for 8 "rewire the AI digest to
run on MCP calls so we don't need an anthropic key". The rewire is the next slice (88), so
this one stays focused. Here, hosted uses the mock provider and needs no key.

1. **Hosting platform.** *Answered: Render* (Tyler, 2026-12-15). It needs the $7-a-month
   instance plus $0.25 a month for a 1 GB disk.
2. **Auth provider.** *Answered: a hosted provider* (Tyler, 2026-12-15). WorkOS AuthKit
   was chosen for CIMD and DCR and for wildcard resource indicators. Step 1 of the build
   checks AuthKit's documented wildcard-indicator rules for `/mcp/c/*`. If they don't fit,
   the fallback is one `/mcp` resource, with the connection bound by the URL path and the
   `sub` check.
3. **How agents connect.** (a) A per-connection URL, with permissions chosen first. (b) One
   shared URL, where new agents start read-only. Recommended: (a).
4. **First data.** (a) Personal-workspace content, owner only, no demo connections.
   (b) Empty. Recommended: (a).
5. **Development panel when hosted.** (a) Off. (b) Owner-only. Recommended: (a).
6. **Split.** (a) One slice. (b) Sign-in first, agents second. Recommended: (a). Round 2
   suggested 87a (hosted, sign-in, deploy) and 87b (agent OAuth). Pending Tyler's answer,
   the build runs in that order inside one slice. Part A's commits land first and are
   green on their own, so a split stays cheap.
7. **Sign-in length.** *Answered: 30 days* (Tyler).
8. **AI digest when hosted.** Mock (§43's built-in summary). *Superseded:* Tyler asked for the
   digest to run over MCP with no key; Slice 88 has his agent write it with a tool. Nothing about
   AI is set on Render.

## Revisions

- **Round 1 (2026-12-15):** the review found 8 substantive and 7 minor problems. All are
  fixed above:
  - The event stream was open without a session.
  - The local authenticator was still wired, and a derived `prototype-<id>` token is
    readable from the public URL. The plain `/mcp` was still mounted, and stdio was
    unguarded.
  - It wasn't said how the owner's `sub` is known. It is now recorded in `auth.json`, and
    every config value is listed.
  - The router could not express redirects, cookies, HTML or prefix routes, and the static
    fallback would swallow `/prototype/state`.
  - Leaving out the dev panel's providers would not remove it. The build now swaps the
    composition roots instead.
  - The gateway and live-updates edits would have added mode branches to `core/`. They are
    dropped, because same-origin requests already send cookies.
  - The empty-versus-optional token was inconsistent, and the dialog would have inferred
    the mode. Both are replaced by the `auth` union.
  - The data-file lock could crash-loop on a container, and SIGTERM did not reach the
    host. Both are fixed, and Open question 4 turned out to be answered by `store.ts`.
  - Minor fixes: `aud` is built from config; e2e runs under a separate config; the
    discovery chain is automated; more failure tests; the cookie trade-off is recorded;
    the forgotten decision amendments and docs are listed; the §80 quote is corrected;
    Render's `PORT` is handled.
- **Round 2 (2026-12-15):** the review confirmed the round 1 fixes and found 7 more
  problems. All are fixed:
  - The Dockerfile would have built the local configuration. It now builds
    `production,hosted`.
  - `/api/me` read `x-prototype-user` through `resolveIdentityUser`. It now uses the
    strategy, with a test that includes a session.
  - The owner binding trusted an unverified email. It now requires `email_verified`.
  - The setup-shape change broke six files the list left out. They are now listed.
  - The SDK OAuth flow needed CIMD via an HTTPS `clientMetadataUrl` and named scopes.
    `scopes_supported` is now omitted.
  - An expired session in an open tab was unhandled. Hosted-only wrappers now redirect,
    and the redundant gateway edit is dropped.
  - AGENTS.md's "only `app.config.ts`" boundary text is now amended, and
    `app.hosted.spec.ts` is added.
  - Minor fixes: the seed has no connections, and the other personas must go with their
    workspaces; tini is PID 1; dev dependencies are needed at runtime.
  - The suggested split is recorded under Open question 6.
- **Round 3 (2026-12-15):** the review confirmed the round 2 fixes and found 3 more
  problems. All are fixed:
  - A live-updates wrapper can't see a 401 from `EventSource`. It is now a full hosted
    adapter that checks `/api/me` whenever the stream closes.
  - The browser code exchange hit `api.workos.com`, which nothing could override. It now
    has `CWM_WORKOS_API_BASE_URL`, which the fake issuer serves.
  - Nothing launched the fake issuer for step 3. It is now a Playwright `webServer`, and
    the run uses a `localhost` origin.
  - Minor fixes: the AI switch is `PROTOTYPE_AI_PROVIDER`; step 2 spans packages; the
    lock's `host` field is kept as cheap insurance, even though the own-pid reclaim covers
    the usual case.

- **Round 4 (2026-12-15):** one coherence fix and one hardening fix:
  - The file and test tables still described the old live-updates wrapper. They now list
    the adapter's two cases and the doc-comment and docs edits.
  - `CWM_AUTHKIT_DOMAIN` and `CWM_WORKOS_API_BASE_URL` now get the same "https, or
    http://localhost" rule as the origin.
  - Minor: the fake issuer's cookie names are prefixed.
  - These are table and config edits with no new design. Review is closed.

<!-- ───────────── Written before roadmap.mjs complete ───────────── -->

## Outcome

**Deliverables** — `CWM_MODE=hosted` runs the host as a signed-in, single-owner workspace at a public origin
([`hosted-host.ts`](../../../apps/prototype-host/hosted-host.ts), [`auth/`](../../../apps/prototype-host/auth/)):
WorkOS AuthKit sign-in with PKCE, a 30-day HMAC-signed `cwm_session` cookie, an owner binding in `auth.json` that
holds only while the email stays in `CWM_OWNER_EMAILS`, same-origin writes, and the built SPA served by the host. Each
agent connection has its own address, `/mcp/c/<id>`, whose AuthKit token must name it in `aud`
([`mcp/hosted.ts`](../../../apps/prototype-host/mcp/hosted.ts)). The fixture tokens, plain `/mcp`, stdio, the rig routes
and the dev panel are off when hosted. A first start is empty, with the owner named from AuthKit, and Settings ›
Account has Sign out. Render runs it from [`render.yaml`](../../../render.yaml) and the [`Dockerfile`](../../../Dockerfile)
on a persistent disk. [`hosted.spec.ts`](../../../apps/e2e/hosted/hosted.spec.ts) runs the whole path against a fake
issuer (`pnpm acceptance:hosted`).

**Deliberate choices** — A hosted authorization server, not our own
([decision](../../decisions/2026-12-hosted-mode-lifts-production-oauth.md)); per-connection addresses
([decision](../../decisions/2026-12-agents-connect-to-a-per-connection-url.md)); a signed cookie, not a session table
([decision](../../decisions/2026-12-browser-session-is-a-signed-cookie.md)). Local mode is unchanged.

**Deviations from the plan** — The first boot was the personal-workspace sample; real use found "Demo User" and August
tasks, so on 2026-12-16 (Tyler) hosted starts empty and names the owner, and Sign out was added. The hosted pieces sit in
a few files rather than many. The session cookie drops `Secure` only for the `http://localhost` test run.

**Deferred** — The real deploy (acceptance step 4) is Tyler's: he passed Gate 2 on 2026-12-16 and asked to merge first,
so Render can build from `main`. A WorkOS signing-key rotation is untested by our suite. Multiple accounts and a real
database are the next direction.

**Open questions** — Times read in UTC, hours off for a US owner; a workspace time zone would be its own slice.

**Documentation updated** — The three decisions above and amendments to three 2026-08 decisions;
[hosting guide](../../guides/hosting.md); README, AGENTS.md, mcp-setup; architecture for prototype-host (new `auth/`),
web core and hosted root, testing, prototype-data; spec amendments.
