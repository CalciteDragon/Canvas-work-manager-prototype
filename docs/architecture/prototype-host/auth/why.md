# Why hosted auth exists

## The problem it solves

The prototype's owner wants to use the workspace from any browser and connect Claude to it with
no process on their machine. That needs a public origin. At a public origin, §18's persona header
and §51's fixture tokens are no longer harmless: anyone could name a persona, and a derived
`prototype-<id>` token is readable from a connection's URL. §80's "production OAuth" non-goal is
lifted for this one hosted origin, and only there
([decision](../../../decisions/2026-12-hosted-mode-lifts-production-oauth.md)).

## Forces

- **One central switch** (§47). The host reads `CWM_MODE` once. Hosted wiring sits in its own
  modules, not in `if`s spread through local code.
- **Remove local credentials, don't guard them.** In hosted mode, §51's authenticator, the plain
  `/mcp` and the `/prototype/*` rig routes are never built, so nothing has to stop them working.
- **The domain sees the same `ActorContext`.** A hosted user is the document's owner user. A
  hosted agent is its live `AgentConnection`, and permission edits and revokes take effect on the
  next call (§53).
- **Claude's connector rules.** An unauthenticated call must answer 401 with a
  `resource_metadata` link. That document's `resource` must be the URL the person pasted,
  character for character, and its authorization server is AuthKit.
- **One process, one origin.** Browser, API, stream and MCP share an origin, so the cookie needs
  no CORS and `EventSource` carries it.

## The shape, and the alternatives rejected

**A hosted provider, WorkOS AuthKit.** It supports client ID metadata documents (CIMD), dynamic
client registration (DCR) and wildcard resource indicators. Rejected: running our own OAuth
server, consent screen and client registration
([decision](../../../decisions/2026-12-hosted-mode-lifts-production-oauth.md)).

**One URL per connection, bound by `aud`.** The person names the agent and picks its
permissions first. The connection's address is `CWM_PUBLIC_ORIGIN + /mcp/c/<id>`, and a token is
accepted there only when its `aud` is exactly that string, built from configuration and never
from the request, because TLS ends before the host. Rejected: one generic `/mcp` that creates a
connection on first use
([decision](../../../decisions/2026-12-agents-connect-to-a-per-connection-url.md)).

**The owner binding joins email to `sub`.** An agent token carries a `sub` but no email, and the
allowlist is emails. A verified, allowlisted browser sign-in records its WorkOS id in `auth.json`,
and an agent token is accepted only for a recorded `sub` whose email is still on the allowlist.
Taking an email off `CWM_OWNER_EMAILS` and restarting ends that person's sessions and agent tokens.
An unverified sign-up that uses the owner's address binds nothing.

**The browser session is a signed, stateless cookie.** It is HMAC-signed, `HttpOnly` and
`SameSite=Lax`, and holds `{ sub, email, expiresAt }` with a 30-day limit. `EventSource` sends
cookies but can't send headers, and the browser holds no token in JavaScript. The cost: a copied
cookie stays valid until it expires, even after logout. Rejected: a server-side session store or
deny-list ([decision](../../../decisions/2026-12-browser-session-is-a-signed-cookie.md)).

**Same-origin check instead of CSRF tokens.** The cookie travels with every request, so every
hosted non-GET request and `/auth/logout` must carry an `Origin` equal to `CWM_PUBLIC_ORIGIN`. A
missing `Origin` is refused too.

**No oracle.** Every token failure gives one 401. The metadata document answers the same shape
for any id, whether it exists or not. `scopes_supported` is left out so clients request no
invented scopes.

## Consequences

- The hosted workspace has exactly one person. Allowlisted emails all act as the owner user.
- Logout ends the session in this browser only. The 30-day expiry bounds a copied cookie.
- A session that expires while a tab is open closes the event stream at expiry. The web app then
  sends the browser to sign-in.
- stdio refuses to start in hosted mode. Agents use `/mcp/c/<id>` only.
- The tests run offline against a fake AuthKit, so no suite needs WorkOS.

## Decisions that shape this system

- [Hosted mode lifts §80's production OAuth for one origin](../../../decisions/2026-12-hosted-mode-lifts-production-oauth.md)
- [Agents connect to a per-connection URL](../../../decisions/2026-12-agents-connect-to-a-per-connection-url.md)
- [The browser session is a signed cookie](../../../decisions/2026-12-browser-session-is-a-signed-cookie.md)
- [Where §51's bearer tokens live](../../../decisions/2026-08-agent-tokens-are-fixtures-not-records.md) — the local tokens this mode does not build

## Spec sections

§5–§7 runtime and the host's role · §18 authentication contract · §47 central flags · §50–§53
MCP, authentication, connections, permission UI · §61 API · §62 live updates · §80 non-goals
(lifted for the hosted origin).
