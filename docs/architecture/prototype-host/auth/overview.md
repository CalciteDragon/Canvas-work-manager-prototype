# Auth (hosted mode)

How the host knows who is calling when it runs at a public origin (Slice 87). `CWM_MODE=hosted`
turns the host into one owner's workspace behind WorkOS AuthKit. The owner signs in through the
browser and gets a signed session cookie. An agent signs in through OAuth and calls its own
connection's address, `/mcp/c/<id>`, with an AuthKit access token. Local mode doesn't use any of
this: its persona header and §51's fixture tokens are unchanged
([api](../api/overview.md), [mcp-transport](../mcp-transport/overview.md)).

**Code:** `apps/prototype-host/config.ts`, `hosted-host.ts`, `auth/` (`authkit.ts`,
`session.ts`, `owner-binding.ts`, `hosted-identity.ts`, `hosted-agent-authenticator.ts`,
`routes.ts`), `mcp/hosted.ts`, `static.ts` · **Tests:** `config.test.ts`,
`auth/authkit.test.ts`, `hosted-host.test.ts`, `mcp/stdio.test.ts` (hosted refusal), all against
the fake AuthKit in `test/fake-issuer.ts` · **Parent:** [prototype-host](../overview.md)

## Responsibilities

- Read `CWM_MODE` and every hosted setting once (`readHostConfig`). A missing or malformed value
  stops the start and names the variable.
- Browser sign-in: `GET /auth/sign-in` offers a Sign in link. Selecting it (`GET /auth/login`) sends the browser to AuthKit with PKCE.
  `GET /auth/callback` exchanges the code server-side and admits only a verified email on
  `CWM_OWNER_EMAILS`, and names the owner from their profile on first sign-in. `POST /auth/logout`
  clears the cookie; `GET /auth/signed-out` confirms it.
- Record each admitted WorkOS user id in the owner binding, `auth.json` beside the data file.
- Resolve every hosted `/api/*` request and the event stream from the `cwm_session` cookie alone.
  Every signed-in request acts as the document's first user, the **owner**.
- Agents: serve one Streamable HTTP endpoint per connection at `/mcp/c/<id>`, plus RFC 9728
  protected-resource metadata. Accept a token only when its signature, `iss`, `exp`, exact `aud`,
  bound `sub` and the live connection all check out, and refuse every other case with the same 401.
- Compose the hosted surface (`buildHostedHost`): API routes, `/prototype/health`, the event
  stream, the `/auth/`, `/mcp/c/` and metadata prefix mounts, and the static web app. It leaves
  out the rig routes, the plain `/mcp` and §51's authenticator.

## Not responsible for

- Permissions: the connection's grants still decide every call in the domain (§53).
- Tool definitions and the SDK server: [mcp-transport](../mcp-transport/overview.md) and
  [mcp-tools](../../mcp-tools/overview.md).
- The browser's side (redirect to sign-in, hosted live updates):
  [web / core](../../web/core/overview.md) and the hosted composition root in [web](../../web/overview.md).
- Local mode, which never builds any of this.

## Read next

- [Why it exists and is shaped this way](why.md)
- [What it is made of](what.md)
- [How it works and how to change it](how.md)
