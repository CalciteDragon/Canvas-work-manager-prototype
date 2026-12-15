# Hosted agents connect to a per-connection address

**Question**

Locally, a connection's bearer token is a pointer to the connection (§51). With OAuth the token is
AuthKit's, and says who signed in, not which connection. How does an agent's call find its
connection and permissions?

**Options tested**

- *One `/mcp` address, and a consent screen that picks the connection.* Rejected: it needs our own
  consent UI inside someone else's authorization server.
- *One `/mcp` address, and the token's user picks "the" connection.* Rejected: two agents of one
  person would share permissions.
- *One address per connection, `/mcp/c/<id>`.* Adopted (Tyler, 2026-12-15, "recommended").

**What we learned**

The address is the OAuth resource indicator, so AuthKit puts it in the token's `aud`. Binding the
token to one connection costs nothing beyond checking `aud` against the configured origin plus the
path, never the request's `Host`. The metadata answers the same shape for any id, so it is no oracle
for which connections exist; every refusal is the same 401.

**Current decision**

- Settings › AI & Agents creates the connection with its permissions chosen up front, as locally,
  and the setup step shows the address and a `claude mcp add` command instead of a token
  (`AgentConnectionSetup.auth` is `{ kind: 'oauth' }`).
- Each call reads the live connection: revoke and permission edits apply on the next call (§53).
- The AuthKit environment registers the wildcard resource indicator `https://<origin>/mcp/c/*`.
- Plain `/mcp`, the fixture tokens and stdio are local only.

**Confidence**

High for the binding; medium for the address being pleasant to paste.

**Revisit when**

A client can't take a per-connection address, or people want one address for all their agents.
