# How live updates work

## Runtime flow

1. `main.ts` constructs one `LiveEventHub` and passes it to `createApi` as the
   `LiveEventPublisher` the `ActivityService` publishes to, and to
   `createEventStreamHandler` as the source the raw route `/prototype/events` reads.
2. A browser opens `GET /prototype/events?user=<personaId>`. The handler answers
   `text/event-stream`, writes the `retry` hint, registers a subscription for that
   persona's workspace, and unregisters it when the socket closes.
3. Inside a unit of work, `ActivityService.record` calls `publish` with a
   `LivePublication`; the hub associates it with the open unit rather than sending.
4. When the store commits, it releases the unit's frames; the hub writes each as one
   SSE `data:` line to every subscriber whose workspace matches (or to everyone, for an
   unscoped subscription). A discarded unit releases nothing.
5. `/prototype/seed`, `/prototype/reset`, `/prototype/clock` and `/prototype/ai-provider`
   publish `prototype.reloaded` after they apply, so tabs other than the one that pressed
   the button reload themselves. Hosted mode mounts none of them.
6. Hosted (Slice 87): `buildHostedHost` passes `EventStreamOptions.hosted.session`, which
   reads the session cookie. No live session gets 401 `unauthorized` before `writeHead(200)`.
   `?user=` is never read, the workspace is the owner's, and a timer ends the response at the
   session's `expiresAt`. The browser's `HostedLiveUpdates` then checks `/api/me` and goes to
   sign-in on a 401 ([web / core](../../web/core/how.md)).

## Key symbols

| Symbol | Kind | Role | Reference |
|---|---|---|---|
| `LiveEventHub` | class | Subscriptions, holding, release, scoping | [API](../../../api/classes/LiveEventHub.html) |
| `createEventStreamHandler` | function | The SSE raw route | [API](../../../api/miscellaneous/variables.html#createEventStreamHandler) |
| `EventStreamOptions` | interface | Heartbeat; `hosted.session`, the hosted mode's access control | [API](../../../api/interfaces/EventStreamOptions.html) |
| `LiveEventPublisher` | interface (domain) | The port the hub implements | [API](../../../api/interfaces/LiveEventPublisher.html) |
| `LivePublication` | interface (domain) | Workspace + frame | [API](../../../api/interfaces/LivePublication.html) |

## Dependencies

**Depends on**

- [domain](../../domain/overview.md) — the port and the publication shape; the
  `ActivityService` that calls it.
- [repositories](../../repositories/overview.md) — commit is what releases frames.
- [contracts](../../contracts/overview.md) — `LiveEventSchema`.

**Depended on by**

- [web / core](../../web/core/overview.md) — `PrototypeLiveUpdates` is the
  `EventSource` client, and `HostedLiveUpdates` in the hosted build; feature stores subscribe
  through the `LIVE_UPDATES` token.
- [auth](../auth/overview.md) — supplies the hosted session check.
- [prototype-runtime](../prototype-runtime/overview.md) — publishes `prototype.reloaded`.

## Invariants and lints

- **At most one frame per operation, never before commit** — `live-updates.test.ts`
  drives a real service through a real store and asserts both.
- **No workspace id on the wire**; scoping happens in the hub.
- **A no-op announces nothing**, because it records nothing.
- **A history transition adds no extra frame.** A retained section removal publishes
  `project.section_archived`, a safely deleted disposable publishes `project.section_removed`,
  explicit add, move and settings writes publish their usual one frame (a no-op publishes none), and
  each section transition publishes one
  `project.section_{removal,addition,move,update,restoration}_{undone,redone}` frame, and each Home
  shortcut transition one `project.shortcut_{addition,update,move,removal}_{undone,redone}` frame
  targeted at the **destination** project — the same target the ordinary `project.shortcut_*` events
  use, so no new missing-target case arises. Task and reflection
  transitions publish the equivalent `task.*_{undone,redone}` and
  `reflection.*_{undone,redone}` action, and each optional-page transition one
  `project.page_{addition,update}_{undone,redone}` frame targeted at the page's root project. A compound Add still publishes only that one row frame;
  its project context also invalidates section existence in the browser. The direction is in the
  type. A retirement commits but records no activity, so it
  publishes nothing. The history action and its payload never reach a frame. `live-updates.test.ts`
  pins, for section, task and reflection families, that the forward, Undo and Redo frames arrive only once
  the bytes on disk hold the change and the action's new state, and that an action-insert failure,
  forward-persistence failure or transition-persistence failure delivers nothing;
  `mcp/handler.test.ts` additionally drives a real SDK client over Streamable HTTP with a
  JSON-backed store: failed task and Undo commits deliver no frame, a retry delivers one frame
  after the file contains the change, and losing the response after a committed Undo delivers no
  second frame on a same-revision retry;
  `section-service.test.ts` pins the retained-removal action at the domain.
- **Hosted, the stream is private.** `hosted-host.test.ts` pins the 401 without a session,
  that `?user=` is ignored, and that the stream ends when the session does.
- **Frames carry ids, never entities.** The browser re-reads through the gateway; a
  frame is "go and look", not a state delta (§62).

Creation Undo/Redo frames use their captured `projectId` and `rootProjectId` to route even after
the project record is removed. The workspace history re-read decides whether its creator has a
Redo recovery state; root projections refresh from the same frame. These frames are not
project-record events because creation never changes the project's root
([decision](../../../decisions/2026-09-project-creation-history.md)).

## Commands

```bash
curl -N "localhost:4310/prototype/events"                 # everything, for debugging
curl -N "localhost:4310/prototype/events?user=user-demo"  # one persona's workspace
pnpm --filter @cwm/prototype-host live-acceptance         # timed, with a real MCP client
pnpm --filter @cwm/prototype-host test -- events          # hub and SSE suites
```

## Changing it

- **A new event type** needs nothing here: `type` is the activity action, and the browser
  routes on `type` and `projectId`. Make sure the domain records it through
  `ActivityService.record`.
- **A new field on the frame:** `LiveEventSchema` in contracts, the publication in the
  domain, then the browser's routing. `rootProjectId` is the precedent — added because
  a root-wide page could not otherwise tell which root a deep change concerned.
- **The trap:** publishing from inside the unit of work. The in-process test fails on it;
  in a browser it looks like the feature is broken.
