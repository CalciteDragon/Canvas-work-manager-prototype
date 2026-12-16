# Hosted mode lifts §80's "production OAuth" for one origin

**Question**

Tyler wants an agent to reach the app when it is only open in a browser, not run locally
(2026-12-15). Claude's connectors (claude.ai custom connectors, Claude Code over HTTP) need OAuth:
static header credentials are a limited beta. §80 says never build production OAuth. Which wins, and
who runs the authorization server?

**Options tested**

- *Tab as server, through a relay.* Rejected: the agent's reach ends when the tab closes, and the
  relay is a hosted backend anyway.
- *WebMCP.* Rejected for now: a Chrome origin trial, and no mainstream agent calls it yet.
- *Our own OAuth authorization server* (DCR, CIMD, PKCE, refresh, keys). Rejected: the largest
  and riskiest piece, and nothing about the product's questions depends on owning it.
- *A hosted provider.* Adopted (Tyler's decision card, 2026-12-15): **WorkOS AuthKit**, which
  supports CIMD and DCR and is the authorization server Claude discovers. Clerk is the fallback.

**What we learned**

The host only has to be an OAuth *resource server*: answer 401 with RFC 9728 metadata, verify
AuthKit's JWTs by JWKS, and bind each token's `aud` to the address it was issued for. Browser
sign-in uses the same AuthKit through its user-management API, so one person is one `sub` in both
halves.

**Current decision**

- `CWM_MODE=hosted` (one `HostConfig`, read once) turns the host into the hosted workspace; local
  mode stays the default and unchanged.
- One origin, one workspace, one owner: the emails in `CWM_OWNER_EMAILS`, verified by AuthKit.
- Hosted on **Render** (Tyler, 2026-12-15): a Docker web service on the paid instance with a
  persistent disk for the JSON data file. The free tier has no disk and sleeps.
- Every other §80 item stands. No database, no accounts beyond the owner, no email.

**Confidence**

Medium-high. The resource-server half is small and tested against a fake AuthKit and the official
SDK client's own OAuth flow; the real AuthKit is first exercised at Slice 87's Gate 2.

**Revisit when**

More than one person needs the hosted workspace (accounts and a real database), or AuthKit stops
meeting Claude's connector requirements.

**Amended, 2026-12-16 (Slice 87, before Gate 2).** Tyler asked to fix two friction notes from real
use. The hosted first boot now starts **empty** (the `empty` seed, owner only) instead of the
personal-workspace sample, and the owner's first sign-in replaces "Demo User" with their AuthKit
profile name. Settings gained an Account group with Sign out.
