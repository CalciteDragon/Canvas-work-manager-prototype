# API

`GET /api/archived-projects` forwards the actor's workspace recovery list from
`ArchivedProjectsService`. Root `GET /api/projects/:id/archive` forwards its ready-only
projection. Project Restore remains the existing `PATCH /api/projects/:id` write.

The host's REST surface (§61): the `/api/*` route table the browser's gateway calls,
the persona-header context that turns a request into an `ActorContext`, the error mapping
that turns a thrown domain error into a status, and `createApi` — the composition root
that wires every domain service over the loaded store. Routes validate bodies with
contract inputs and answer contract shapes; they hold no rules.

**Code:** `apps/prototype-host/api` · **Tests:** `api/routes.test.ts`,
`api/services.test.ts`, `api/errors.test.ts`, `api/real-ai-provider.test.ts` · **Parent:**
[prototype-host](../overview.md)

## Responsibilities

- `createApi(persistence, { clock, ai, localAgentTokens })` → `HostServices`: every domain
  service, the authenticator (not built when `localAgentTokens` is `false`, in hosted mode), and
  the AI provider selection; `toolRegistryFor` builds the MCP registry over them. `digest`
  (`DailyDigestService`, Slice 88) is wired for `write_daily_digest` only: no REST route writes it.
- Resolve the acting persona from `x-prototype-user` (default: the document's first
  user) into a user `ActorContext` whose workspace is derived from the resolved user, so
  an HTTP caller cannot forge the pair. In hosted mode (Slice 87), `createApiRoutes` takes a
  `hosted.identity` instead and reads only the session cookie
  ([auth](../auth/overview.md)).
- Serve the route table — projects, pages, sections, shortcuts, tasks, reflections,
  progress, timeline, todos, archive, journal, completed work, dashboard, activity, agent
  connections, `me`.
- Map errors: validation → 400, `EntityNotFoundError` → 404, `DomainRuleError` → 409
  (with its typed `details` forwarded), `PermissionDeniedError` → 403, anything else →
  500 `internal_error` with the explanation on the console. A refused token and a hosted request
  without a session share one 401 `unauthorized`.
- Forward write results without reshaping them. Section writes carry `{ section, operation }`;
  task writes carry `{ task, operation }`; reflection writes carry
  `{ reflection, operation }`; the page toggle carries `{ page, operation }`; and project create
  and PATCH carry `{ project, operation }`, plus `cascaded` when a group moved (Slice 42 adds the creation receipt; Slice 80 the group). Creates always carry a receipt and normalized no-op updates carry
  `operation: null`. A deleted disposable section's `section` is a response snapshot. A repeated
  section removal remains a 409 and may carry only the exact actor's newest outstanding receipt
  in typed `details`. New `DELETE /api/sections/:id` requests accept no query fields: live owned
  rows cascade with the section, and old policy or target parameters receive 400.

## Not responsible for

- Agent identity: the bearer token path is [mcp-transport](../mcp-transport/overview.md).
- The `/prototype/*` routes: [prototype-runtime](../prototype-runtime/overview.md).
- Live frames: emitted by the domain, delivered by [live-updates](../live-updates/overview.md).

## Read next

- [Why it exists and is shaped this way](why.md)
- [What it is made of](what.md)
- [How it works and how to change it](how.md)
