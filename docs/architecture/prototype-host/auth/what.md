# What hosted auth is made of

## Structure

```mermaid
flowchart LR
  subgraph host["prototype-host, CWM_MODE=hosted"]
    config["config.ts<br/>readHostConfig → HostedHostConfig"]
    compose["hosted-host.ts<br/>buildHostedHost"]
    routes["auth/routes.ts<br/>/auth/login, /auth/callback, /auth/logout"]
    session["auth/session.ts<br/>cwm_session, HMAC-signed, 30 days"]
    binding["auth/owner-binding.ts<br/>auth.json beside the data file"]
    identity["auth/hosted-identity.ts<br/>cookie → owner ActorContext"]
    agentauth["auth/hosted-agent-authenticator.ts<br/>token + connection id → agent ActorContext"]
    authkit["auth/authkit.ts<br/>PKCE, code exchange, JWKS verify"]
    mcp["mcp/hosted.ts<br/>/mcp/c/:id, protected-resource metadata"]
    static["static.ts<br/>web build, index.html fallback"]
  end
  workos["WorkOS AuthKit"]
  config --> compose
  compose --> routes
  compose --> identity
  compose --> mcp
  compose --> static
  routes --> authkit
  routes --> session
  routes --> binding
  identity --> session
  identity --> binding
  mcp --> agentauth
  agentauth --> authkit
  agentauth --> binding
  authkit --> workos
```

`buildHostedHost` is the hosted composition. `main.ts` calls it when `readHostConfig` answers
`hosted`, and `hosted-host.test.ts` builds exactly the same parts.

## Owner sign-in

```mermaid
sequenceDiagram
  participant B as Browser
  participant H as /auth/* (routes.ts)
  participant W as WorkOS user management
  participant O as auth.json
  B->>H: GET /auth/sign-in
  H-->>B: Sign in link
  B->>H: GET /auth/login on click
  H-->>B: 302 to /user_management/authorize, cwm_login cookie (state, PKCE verifier, 10 min)
  B->>W: sign in
  W-->>B: 302 /auth/callback?code&state
  B->>H: GET /auth/callback
  H->>H: state matches the signed cwm_login cookie? else 400
  H->>W: POST /user_management/authenticate (code, verifier, API key)
  W-->>H: user { id, email, email_verified }
  H->>H: verified and on CWM_OWNER_EMAILS? else 403 private page, no cookie
  H->>O: bind(id, email)
  H-->>B: 302 /, cwm_session { sub, email, expiresAt }
```

## An agent call

```mermaid
sequenceDiagram
  participant C as MCP client
  participant M as /mcp/c/:id (mcp/hosted.ts)
  participant A as HostedAgentAuthenticator
  participant K as AuthKit JWKS
  C->>M: POST /mcp/c/agent-1 (no token)
  M-->>C: 401, WWW-Authenticate Bearer resource_metadata=".../.well-known/oauth-protected-resource/mcp/c/agent-1"
  C->>M: GET the metadata
  M-->>C: resource, authorization_servers [AuthKit], bearer_methods_supported
  Note over C,K: the client runs OAuth with AuthKit (CIMD or DCR, PKCE, resource = the connection URL)
  C->>M: POST /mcp/c/agent-1 (Bearer access token)
  M->>M: Host is the public host? foreign Origin? else 403
  M->>A: authenticate(header, agent-1)
  A->>K: verify signature, iss, exp, aud = origin + /mcp/c/agent-1
  A->>A: sub bound? connection live and the owner's? else the one 401
  A-->>M: agent ActorContext with the live permissions
  M-->>C: the SDK's answer
```

## Inventory

| Part | Path | Role |
|---|---|---|
| `readHostConfig`, `HostConfig`, `HostedHostConfig`, `HostConfigError`, `connectionMcpUrl` | `config.ts` | `CWM_MODE` and the hosted settings, read once; a connection's public address |
| `buildHostedHost`, `HostedHostParts`, `HostedHostDependencies` | `hosted-host.ts` | Hosted routes, raw routes, prefix mounts, static fallback; test seams for verify, exchange and time |
| `createAgentTokenVerifier`, `AgentTokenError`, `authorizationUrl`, `exchangeCode`, `createPkce` | `auth/authkit.ts` | The only WorkOS client: RS256 JWT verification via `jose`'s remote JWKS; the user-management code exchange |
| `readSession`, `sealValue`, `unsealValue`, `sessionCookie`, `SESSION_COOKIE` | `auth/session.ts` | HMAC-signed cookie values; `Secure` except on `http://localhost` |
| `loadOwnerBinding`, `ownerBindingPath`, `OwnerBinding` | `auth/owner-binding.ts` | `auth.json`: bound WorkOS ids, written atomically |
| `hostedIdentity`, `ownerOf`, `RequestIdentity`, `SessionRequiredError` | `auth/hosted-identity.ts` | Session cookie → the owner user; never reads `x-prototype-user`, `?user=` or `Authorization` |
| `createHostedAgentAuthenticator` | `auth/hosted-agent-authenticator.ts` | Verified token + bound `sub` + live connection → agent actor; touches "Last used" |
| `createAuthRoutes`, `isSameOrigin` | `auth/routes.ts` | `/auth/*` and the "This workspace is private" page |
| `createHostedMcpHandler`, `createResourceMetadataHandler`, `MCP_PREFIX`, `METADATA_PREFIX` | `mcp/hosted.ts` | Per-connection Streamable HTTP endpoint, exact-host guard, RFC 9728 metadata |
| `createStaticHandler` | `static.ts` | GET/HEAD only, confined to the web root; hashed bundles immutable, `index.html` `no-cache` |
| Fake AuthKit | `test/fake-issuer.ts` | Offline OAuth AS (RFC 8414 metadata with CIMD and S256, authorize, token, JWKS) and user-management endpoints |
