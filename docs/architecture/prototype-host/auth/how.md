# How hosted auth works

## Runtime flow

**Start.** `main.ts` calls `readHostConfig()`. With `CWM_MODE` unset or `local`, nothing in this
folder runs. With `hosted`, it reads:

| Variable | Rule |
|---|---|
| `CWM_PUBLIC_ORIGIN` | Required. `https://` origin with no path, or `http://localhost[:port]` |
| `CWM_AUTHKIT_DOMAIN` | Required. Same rule. The token issuer; its JWKS is `<domain>/oauth2/jwks` |
| `CWM_WORKOS_API_BASE_URL` | Default `https://api.workos.com`. Same rule |
| `CWM_WORKOS_CLIENT_ID`, `WORKOS_API_KEY` | Required. The browser code exchange |
| `CWM_COOKIE_SECRET` | Required. At least 32 bytes |
| `CWM_OWNER_EMAILS` | Required. Comma-separated, lower-cased, at least one |
| `CWM_BIND_ADDRESS` | Default `0.0.0.0` |

A missing or malformed value throws `HostConfigError` naming the variable. Then
`loadPersistence(…, HOSTED_FIRST_BOOT)` seeds a missing file from the `empty` seed, cut to the
owner persona (no sample projects or tasks)
([prototype-data](../../prototype-data/overview.md)). `createApi(…, { localAgentTokens: false })`
builds no `PrototypeAgentAuthenticator`. `loadOwnerBinding(ownerBindingPath(dataFile))` reads
`auth.json`. `buildHostedHost` returns the parts `start` listens with on `CWM_BIND_ADDRESS`.
`CWM_WEB_ROOT` overrides the web root, which defaults to `apps/web/dist/web/browser`.

**Routing** ([parent](../how.md)). The table holds `/prototype/health` and the `/api/*` routes
built with `hosted: { identity, setup }`. The raw routes hold `/prototype/events`. The prefix mounts
are `/auth/`, `/mcp/c/` and `/.well-known/oauth-protected-resource/`. Any other path that isn't
reserved goes to the static handler. Reserved paths are `/api`, `/prototype/`, `/mcp`, `/auth/` and
`/.well-known/`, and each answers its own 404. Writes need `Origin` equal to the public origin. No
CORS headers are sent.

**Browser.** An anonymous visit or expired session lands on `/auth/sign-in`. The host waits
for an explicit Sign in click before starting AuthKit, whose session can outlive the workspace
cookie. Reloading this page or `/auth/signed-out` starts no authorization flow.
`/auth/login`, `/auth/callback` and `/auth/logout` work as in
[what.md](what.md). The `cwm_login` cookie holds the state and PKCE verifier, signed, for 10
minutes. A bad or expired state gets 400 "Sign-in expired". A failed exchange gets 502. A
non-owner or an unverified email gets 403 "This workspace is private", with no cookie and no
binding. The owner gets `cwm_session` (`Path=/; HttpOnly; SameSite=Lax; Max-Age=2592000`, plus
`Secure` on `https`) and a redirect to `/`. On that sign-in, `onOwnerSignIn` replaces the seed's
placeholder name ("Demo User") with the AuthKit profile's first and last name, or the email's
name part; a name the owner already has is left alone. `GET /auth/signed-out` is the page the
app's Sign out lands on after `POST /auth/logout`.

**API.** `hostedIdentity` answers `actor` and `user` for every `/api/*` route, `/api/me`
included. It reads `cwm_session` only. A session counts only if its signature checks out, it
hasn't expired, and its `sub` is still bound. Every such request is the document's first user
(`ownerOf`). With no session the request throws `SessionRequiredError`, which `api/errors.ts`
answers as the same 401 `unauthorized` envelope as a refused token. A connection's setup answers
`{ mcpUrl: connectionMcpUrl(config, id), auth: { kind: 'oauth' } }`.

**Agents.** `createHostedMcpHandler` checks the `Host` header against the public origin's host
name, refuses a present but foreign `Origin` with 403, and 404s any path that isn't exactly
`/mcp/c/<id>`. `createHostedAgentAuthenticator` then verifies the bearer token with `aud` set to
`connectionMcpUrl(config, id)`. It checks that the `sub` is in the owner binding, then loads the
connection, which must exist, be live and belong to the owner. It touches "Last used" and returns
the agent actor. The actor goes to the SDK through a per-request `authInfo.clientId`. Any
`AgentAuthenticationError` becomes 401 with
`WWW-Authenticate: Bearer resource_metadata="<origin>/.well-known/oauth-protected-resource/mcp/c/<id>"`.

**Event stream.** See [live-updates](../live-updates/how.md): no session gets 401, the stream is
scoped to the owner's workspace, and it ends at `expiresAt`.

## Key symbols

| Symbol | Kind | Role | Reference |
|---|---|---|---|
| `readHostConfig` | function | `CWM_MODE` and the hosted settings, once | [API](../../../api/miscellaneous/variables.html#readHostConfig) |
| `HostedHostConfig` | interface | Every hosted value | [API](../../../api/interfaces/HostedHostConfig.html) |
| `connectionMcpUrl` | function | A connection's address, and its token's `aud` | [API](../../../api/miscellaneous/variables.html#connectionMcpUrl) |
| `buildHostedHost` | function | The hosted composition | [API](../../../api/miscellaneous/variables.html#buildHostedHost) |
| `createAuthRoutes` | function | `/auth/*` | [API](../../../api/miscellaneous/variables.html#createAuthRoutes) |
| `readSession` | function | Cookie → live `Session` or `null` | [API](../../../api/miscellaneous/variables.html#readSession) |
| `Session` | interface | `{ sub, email, expiresAt }` | [API](../../../api/interfaces/Session.html) |
| `loadOwnerBinding` | function | `auth.json` | [API](../../../api/miscellaneous/variables.html#loadOwnerBinding) |
| `OwnerBinding` | interface | `has`, `bind` | [API](../../../api/interfaces/OwnerBinding.html) |
| `hostedIdentity` | function | Session → owner actor and user | [API](../../../api/miscellaneous/variables.html#hostedIdentity) |
| `RequestIdentity` | interface | What `createApiRoutes` takes in hosted mode | [API](../../../api/interfaces/RequestIdentity.html) |
| `SessionRequiredError` | class | No session → 401 | [API](../../../api/classes/SessionRequiredError.html) |
| `createAgentTokenVerifier` | function | JWKS, `iss`, exact `aud`, `exp` | [API](../../../api/miscellaneous/variables.html#createAgentTokenVerifier) |
| `exchangeCode` | function | WorkOS user-management code exchange | [API](../../../api/miscellaneous/variables.html#exchangeCode) |
| `createHostedAgentAuthenticator` | function | Token + connection id → agent actor | [API](../../../api/miscellaneous/variables.html#createHostedAgentAuthenticator) |
| `createHostedMcpHandler` | function | `/mcp/c/<id>` | [API](../../../api/miscellaneous/variables.html#createHostedMcpHandler) |
| `createResourceMetadataHandler` | function | RFC 9728 metadata, same shape for any id | [API](../../../api/miscellaneous/variables.html#createResourceMetadataHandler) |
| `createStaticHandler` | function | The web build | [API](../../../api/miscellaneous/variables.html#createStaticHandler) |

## Dependencies

**Depends on**

- [api](../api/overview.md): `createApiRoutes` takes `hosted`, and `api/errors.ts` maps
  `SessionRequiredError`.
- [mcp-transport](../mcp-transport/overview.md): `createWorkManagerMcpServer` and
  `AgentAuthenticationError`.
- [live-updates](../live-updates/overview.md): `createEventStreamHandler`'s `hosted` option.
- [domain](../../domain/overview.md): `AgentConnectionService.touch` and `ActorContext`.
- [repositories](../../repositories/overview.md): `AgentConnectionRepository` and `DataStore`.
- [contracts](../../contracts/overview.md): the `AgentConnectionSetup` `auth` union.
- `jose` (JWT and JWKS), `@modelcontextprotocol/server` and `@modelcontextprotocol/node`.

**Depended on by**

- `main.ts`, in hosted mode only.
- The hosted web build ([web](../../web/overview.md)), over HTTP: `/auth/login`, `/api/me`
  and the event stream.

## Invariants and lints

- **Hosted mode builds no local credential.** There is no `/prototype/*` except health and
  events, no plain `/mcp` and no §51 authenticator. `hosted-host.test.ts` asserts the 404s, and
  that a fixture or derived `prototype-…` token gets 401 on `/api/me` and `/mcp/c/<id>`.
- **Only the cookie names the caller.** With or without a session, `x-prototype-user`,
  `?user=` and `Authorization` are ignored on `/api/*` and the stream (`hosted-host.test.ts`).
- **One 401.** A bad signature, wrong `iss`, wrong or trailing-slash `aud`, an expired token, an
  unbound `sub`, or a missing, revoked or foreign connection all answer the same way
  (`authkit.test.ts`, `hosted-host.test.ts`).
- **`aud` comes from configuration**, never from the request URL.
- **Metadata is no oracle**: the same shape for known and unknown ids, and no `scopes_supported`.
- **Every `/api` route without a session gets 401.** The test walks the whole route table.
- **stdio refuses to start** when `CWM_MODE=hosted` (`mcp/stdio.test.ts`).

## Commands

```bash
pnpm --filter @cwm/prototype-host test -- hosted config authkit   # the hosted suites, offline
pnpm acceptance:hosted                                             # hosted web build + Playwright against the fake AuthKit
```

[testing / how](../../testing/how.md) describes the hosted end-to-end run.

## Changing it

- **A new hosted setting:** add it to `HostedHostConfig` and `readHostConfig` with a refusal
  test in `config.test.ts`, then to `render.yaml`.
- **A new public path:** decide whether it is reserved (`RESERVED_PREFIXES` in `router.ts`)
  before the static fallback swallows it.
- **The trap:** building a URL from the request. TLS ends before the host, so the request sees
  `http` and an internal host. Every public URL comes from `CWM_PUBLIC_ORIGIN`.
