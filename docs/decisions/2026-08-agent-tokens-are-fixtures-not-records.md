# Where §51's bearer tokens live

**Question**

§51 shows `Authorization: Bearer prototype-user-a-readwrite` resolving to a user, a
connection and a permission set. §52's `agent_connections` record has no token field. So
where does the token actually live, and what does it reach?

**Options tested**

- *A `token` field on `AgentConnectionSchema`.* Rejected: §52's example does not have one,
  and a secret-shaped member on the shared contract invites production thinking about
  something §80 says will never be built. It would also travel on every
  `GET /api/agent-connections` response, which is the product-shaped route §53 renders.
- *Generate a token from the connection id.* Rejected: the string in §51 is
  `prototype-user-a-readwrite`, which encodes the *shape of the grant*, not the id. Anyone
  reading the spec should be able to paste that exact string and have it work.
- *A fixture table beside the seeds.* Adopted.

**What we learned**

The token turned out to be worth almost nothing on its own — it is a **pointer**, and
everything that decides a call is read from the live connection on every request. That is
what makes §53's "changes take effect immediately" true rather than aspirational: unticking
a box in Settings fails the agent's very next call, with no restart and no token reissue.

Once the token is only a pointer, where it lives stops being a security question and becomes
a *which-surface* question. It belongs to the rig, not the workspace — so it rides on
`/prototype/state`, where §46's panel reads it, and stays off `/api/agent-connections`.

**Current decision**

- `PROTOTYPE_AGENT_TOKENS` in `@cwm/prototype-data`, keyed by token string, valued by
  connection id. Three of them: read-write, read-only, and one pointing at a revoked
  connection so the 401 path is reachable without editing anything.
- `AgentConnectionViewSchema` (connection + `token`) exists **only** for `/prototype/state`.
  `GET /api/agent-connections` answers bare `AgentConnection`s, and a test asserts the token
  is absent from that response.
- The authenticator resolves token → id, then reads the **live** connection: revoked or
  missing is a 401, and the permission set comes from the record, never from the token.
- A token whose connection is not in the loaded seed simply fails to authenticate. That is
  the honest answer — `empty` has no connections, so no agent can act in it.

**Confidence**

High. This is throwaway prototype auth (§71) and the shape is doing the one job it needs to.

**Revisit when**

Slice 15 points a real MCP client at the host and someone has to get a token out of the
panel and into a client config. If copy-and-paste from the roster is awkward,
`docs/guides/mcp-setup.md` may want the tokens written out instead.

**Amended, 2026-10-14 (Slice 70 Gate 1).** The user decided that connecting an agent becomes a product surface ([decision](2026-10-agent-connections-are-a-product-surface.md)). Whether a connection created in the product gets a fixture token beside the seeds or a token reference on the record is that slice's first question. This entry stands until the slice answers it, and is then amended again.

**Amended, 2026-12-03 (Slice 83, Open question 1 (a)).** Slice 83 answers the token question with a
**derived pointer**. The three fixtures keep §51's strings, so a spec reader can still paste
`prototype-user-a-readwrite` and have it work. Every other connection, such as one made in Settings ›
AI & Agents, has the token `prototype-` followed by its id (`prototype-agent-1a2b3c4d`).
`tokenFor(id)` answers the fixture string where there is one, else the derived one, so it never answers
nothing. `connectionIdFor(token, fixtures)` answers the fixture's id, else the id a
`prototype-agent-…` token names, unless that id has a fixture token (one token per connection). The
authenticator resolves through `connectionIdFor`; everything after it is unchanged, so the live record
still decides, and revoked or missing is still the same 401. No stored shape changes: no schema version,
no seed and no `token` field.

August's rejection of "generate a token from the connection id" was about the fixtures: §51's string
encodes the grant's shape. That reason still holds for them, and they keep their strings. It does not
apply to a connection §51 never names.

*Why a token derived from a visible id is acceptable here.* A product-made id is `agent-` and eight hex
characters from `crypto.randomUUID()`, so it is not guessable by counting, but it is visible: on
`GET /api/agent-connections`, in the agents page, in the data file, on `/prototype/state`, and on every
activity entry an agent makes, which `get_dashboard_context` answers to an agent holding
`workspace.read`. So an agent can learn a sibling connection's id, and with it the token. That gives no
caller anything it cannot already get: on localhost every REST route accepts the persona header with
no token and acts as that person; `/prototype/state` lists every connection's token; and the setup route
shows any live token to its owner. An agent that only speaks MCP cannot change the bearer its client
sends. A random token stored in the document would close none of these paths. §51 says the tokens have
"no production security value"; the experiment is the permission model on calls that carry a token.

*When this stops being acceptable.* If the persona header gains a credential, `/prototype/state` stops
listing tokens, or tokens are shown only once, the derived token becomes the weakest link, and a random
token stored in the document is required. A real product issues a random secret, shows it once and
stores only a hash, which §80 keeps out of the prototype.

*Where the token now rides.* Besides `/prototype/state`, the product API now answers a token to the
connection's owner: `POST /api/agent-connections` and `GET /api/agent-connections/:id/setup` answer
`AgentConnectionSetup` (the connection, its token and the host's own `mcpUrl`). Both refuse an agent
bearer with 403. `GET /api/agent-connections` still answers bare connections.

**Amended, 2026-12-15 (Slice 87).** Local only. In hosted mode (`CWM_MODE=hosted`) no fixture or
derived token authenticates anywhere: agents sign in through AuthKit at their connection's own address
`/mcp/c/<id>`, and the setup answers `auth: { kind: 'oauth' }` with no token
([decision](2026-12-agents-connect-to-a-per-connection-url.md)). Locally the setup's token moved
into `auth: { kind: 'bearer', token }`.
