# What the API is made of

## Structure

```mermaid
flowchart LR
  req["HTTP request"] --> router["router.ts<br/>'METHOD /path' match"]
  router --> ctx["api/context.ts<br/>x-prototype-user → ActorContext"]
  router --> hosted["auth/hosted-identity.ts<br/>hosted: session cookie → owner"]
  ctx --> route["api/routes.ts<br/>parse body with contract input"]
  hosted --> route
  route --> svc["HostServices<br/>from api/services.ts createApi"]
  svc --> domain["@cwm/domain"]
  route --> errors["api/errors.ts<br/>error → status + envelope"]
  errors --> res["{ status, body }"]
  svc -. "aiProviderFor(env)" .-> ai["PrototypeAIProvider | RealAIProvider"]
```

## The route table

Read-only unless marked. Every write parses its body with the matching contract input.

| Family | Routes |
|---|---|
| Identity | `GET /api/me` — local: the persona header or a token's owner; hosted: the session's owner, 401 without a session |
| Archived projects | `GET /api/archived-projects` — workspace-scoped roots and archived subprojects with live ancestors under `projects.read` |
| Projects | `GET /api/projects`, `POST /api/projects` — answers `{ project, operation }` with `project.add`, `GET /api/projects/:id`, `PATCH /api/projects/:id` — takes `archiveWorkstreamIds` on an archive and answers `{ project, operation, cascaded? }`, the receipt being `project.archive`, `project.reactivate` or `project.update`, and `null` for a no-op |
| Derived per project | `GET /api/projects/:id/progress`, `/timeline`, `/todos`, `/archive`, `/journal`, `/completed-work` |
| Pages | `GET /api/projects/:projectId/pages`, `PATCH /api/projects/:projectId/pages/:kind` — the PATCH answers `{ page, operation }`, the receipt being `page.add` for a first enable, `page.update` for a later boolean and `null` for a no-op |
| Sections | `GET /api/projects/:projectId/sections`, `POST /api/projects/:projectId/sections` (add receipt), `PATCH /api/sections/:id` (field-aware update result), `DELETE /api/sections/:id` (ID-only cascade/removal receipt; retired query fields are 400; exact-owner repeat can return 409 receipt details), `POST /api/sections/:id/move` (move result), `/duplicate`, `/restore` |
| History | `GET /api/projects/:id/history` — the caller's summary, including at an absent id only for the creator's anchored `project.add`; `POST /api/history/:historyId/transition` — one Undo or Redo step, strict `{ actionId, direction, expectedRevision }` |
| Shortcuts | `GET /api/projects/:projectId/shortcuts`, `GET /api/projects/:projectId/shortcut-sources`, `POST /api/projects/:projectId/shortcuts`, `PATCH /api/shortcuts/:id`, `DELETE /api/shortcuts/:id`, `POST /api/shortcuts/:id/move` |
| Tasks | `GET /api/tasks`, `POST /api/tasks` (`TaskAddResult`), `GET /api/tasks/:id`, `PATCH /api/tasks/:id`, `POST /api/tasks/:id/complete`, `/archive`, `/restore` (the latter four answer `TaskWriteResult`) |
| Reflections | `GET /api/reflections`, `POST /api/reflections` (`ReflectionAddResult`), `PATCH /api/reflections/:id`, `POST /api/reflections/:id/archive`, `/restore` (the latter three answer `ReflectionWriteResult`) |
| Dashboard and activity | `GET /api/dashboard`, `GET /api/activity` |
| Agent connections | `GET /api/agent-connections` (bare connections, no token), `GET /api/agent-connections/:id/setup` (Slice 83: the same answer for one of the person's live connections through the domain's `get`; 404 for another person's, 409 for a revoked one, 403 for an agent bearer), `POST /api/agent-connections` (Slice 83: 201 `AgentConnectionSetup`; locally `auth: { kind: 'bearer', token }` and the host's own `mcpUrl`, which `main.ts` passes with the bound port; hosted (Slice 87) `auth: { kind: 'oauth' }` and the connection's own `<origin>/mcp/c/<id>`; an agent bearer gets 403), `PATCH /api/agent-connections/:id`, `POST /api/agent-connections/:id/revoke` |

`routes.test.ts` is the authoritative list; this table is a reading aid.

## Inventory

| Part | Path | Role |
|---|---|---|
| `createApi`, `HostServices`, `CreateApiOptions`, `aiProviderFor`, `toolRegistryFor` | `api/services.ts` | Wire every service over a `Persistence`; select mock or real AI once; the MCP registry over the services, `digest` among them (Slice 88) |
| `createApiRoutes`, `ApiDependencies` | `api/routes.ts` | The table above; `hosted` swaps the identity and the setup answer |
| `resolveActor`, `LoadedContext` | `api/context.ts` | Persona header → actor; where the persona path and the token path meet |
| Error mapping | `api/errors.ts` | The one place a thrown thing becomes a status |
| `RealAIProvider` | `api/real-ai-provider.ts` | §44's stub, in the host because a real provider is network |
