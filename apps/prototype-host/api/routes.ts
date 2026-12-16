import {
  ActivityQuerySchema,
  AgentConnectionIdSchema,
  AgentConnectionSetupSchema,
  CreateAgentConnectionInputSchema,
  DashboardQuerySchema,
  CreateProjectInputSchema,
  CreateReflectionInputSchema,
  CreateSectionInputSchema,
  CreateSectionShortcutInputSchema,
  CreateTaskInputSchema,
  MoveSectionInputSchema,
  MoveSectionShortcutInputSchema,
  ReflectionQuerySchema,
  SectionQuerySchema,
  RemoveSectionInputSchema,
  ProjectIdSchema,
  ProjectPageKindSchema,
  ProjectQuerySchema,
  ReflectionIdSchema,
  SectionIdSchema,
  SectionShortcutIdSchema,
  SectionShortcutQuerySchema,
  ShortcutSourceQuerySchema,
  SetProjectPageEnabledInputSchema,
  TaskIdSchema,
  TaskQuerySchema,
  UpdateAgentPermissionsInputSchema,
  UpdateProjectInputSchema,
  UpdateReflectionInputSchema,
  UpdateSectionInputSchema,
  UpdateSectionShortcutInputSchema,
  OperationHistoryIdSchema,
  OperationHistoryTransitionInputSchema,
  UpdateTaskInputSchema,
} from '@cwm/contracts';
import type { AgentConnection, AgentConnectionSetup } from '@cwm/contracts';
import { tokenFor } from '@cwm/prototype-data';
import { DomainRuleError, assertUserActor } from '@cwm/domain';
import type { ActivityService, AgentConnectionService, ArchivedProjectsService, DashboardService, OperationHistoryService, ProgressService, ProjectArchiveService, ProjectJournalService, ProjectPageService, ProjectService, ProjectTodosService, ReflectionService, SectionService, SectionShortcutService, TaskService, TimelineService } from '@cwm/domain';
import type { DataStore } from '@cwm/repositories';
import { resolveActor, resolveIdentityUser } from './context.ts';
import type { PrototypeAgentAuthenticator } from '../auth/prototype-agent-authenticator.ts';
import type { RequestIdentity } from '../auth/hosted-identity.ts';
import type { RouteRequest, RouteResult, RouteTable } from '../router.ts';

export interface ApiDependencies {
  store: DataStore;
  projects: ProjectService;
  /** §26's pages, listed and toggled through their own routes below. */
  pages: ProjectPageService;
  tasks: TaskService;
  sections: SectionService;
  shortcuts: SectionShortcutService;
  activity: ActivityService;
  progress: ProgressService;
  timeline: TimelineService;
  /** §34's chronology. Its own service because it reads two categories and grants both (§54). */
  todos: ProjectTodosService;
  /** §31's whole-tree archive projection; it reads all three content categories. */
  archive: ProjectArchiveService;
  archivedProjects: ArchivedProjectsService;
  /** §36's root-wide reflection feed and completed-work picker. */
  journal: ProjectJournalService;
  reflections: ReflectionService;
  dashboard: DashboardService;
  agents: AgentConnectionService;
  /** Per-actor Undo/Redo history; its refusals ride the 409 envelope with `OperationHistoryRefusalDetails`. */
  history: OperationHistoryService;
  /**
   * §51's bearer tokens. Optional so `createApiRouteTable` and the concurrency tests keep
   * their one-argument form — without it every request is a persona request, which is
   * exactly what those callers mean.
   */
  authenticator?: PrototypeAgentAuthenticator;
  /**
   * Slice 83: the host's own MCP endpoint, which a connection's setup names. `main.ts` passes
   * it with the port the host bound; without it, the default port's address.
   */
  mcpUrl?: () => string;
  /**
   * Slice 87, hosted mode only: who a request acts for (the session cookie), replacing the
   * persona header and the fixture tokens entirely, and what a connection's setup answers
   * (its own `/mcp/c/<id>` address and `auth: oauth`). Absent locally, where both keep their
   * Slice 83 behaviour.
   */
  hosted?: {
    identity: RequestIdentity;
    setup: (connection: AgentConnection) => Pick<AgentConnectionSetup, 'mcpUrl' | 'auth'>;
  };
}

/** The default port's endpoint, for callers that build the routes without a listening host. */
const DEFAULT_MCP_URL = 'http://127.0.0.1:4310/mcp';

const ok = (body: unknown): RouteResult => ({ status: 200, contentType: 'application/json', body });
const created = (body: unknown): RouteResult => ({ status: 201, contentType: 'application/json', body });
// No route in this table answers 204 any more: every delete now returns what it deleted and the
// receipt that puts it back, and a body-less status cannot carry one. (The router's CORS preflight
// still does; that is not an API result.)

/**
 * Query strings are all strings, so the contract schemas need the shapes they expect:
 * `status=todo&status=done` and `status=todo,done` both mean the same two values, and a
 * numeric `limit` has to stop being a string before Zod sees it.
 */
const queryObject = (
  query: URLSearchParams,
  arrays: string[],
  numbers: string[] = [],
  booleans: string[] = [],
): Record<string, unknown> => {
  const parsed: Record<string, unknown> = {};
  for (const key of new Set(query.keys())) {
    const raw = query.getAll(key);
    // Comma-splitting is only for the enum-array filters. Applying it to every value
    // would silently truncate `?search=design,copy` to `design` — titles have commas.
    if (arrays.includes(key)) parsed[key] = raw.flatMap((value) => value.split(','));
    else if (numbers.includes(key)) parsed[key] = Number(raw[0]);
    else if (booleans.includes(key)) parsed[key] = raw[0] === 'true';
    else parsed[key] = raw[0];
  }
  return parsed;
};

/** The project in a shortcut route is already in the path; only its destination page travels. */
const shortcutPageQuery = (query: URLSearchParams): Record<string, unknown> => ({
  ...(query.get('pageId') === null ? {} : { pageId: query.get('pageId') }),
});

/**
 * §61's routes, plus three the slice earns: `POST /api/tasks/:id/complete` from the
 * slice's own build list, `GET /api/tasks/:id` and `POST /api/tasks/:id/archive` because
 * §9's `TaskGateway` pins both and the services already exist, and `GET /api/activity`
 * because §57's events are otherwise invisible without opening the JSON file.
 *
 * §61 calls these examples, not final production routes — their job is to exercise the
 * gateway boundary realistically.
 */
export const createApiRoutes = (dependencies: ApiDependencies): RouteTable => {
  const { store, projects, pages, tasks, sections, shortcuts, activity, progress, timeline, todos, archive, archivedProjects, journal, reflections, dashboard, agents, history, authenticator } =
    dependencies;
  const mcpUrl = dependencies.mcpUrl ?? (() => DEFAULT_MCP_URL);
  // Slice 83: what a client needs to reach one connection; the token is §51's pointer (R1.3).
  // Slice 87: hosted, the setup is the connection's own address and `auth: oauth`.
  const hosted = dependencies.hosted;
  const setupOf = (connection: AgentConnection): AgentConnectionSetup =>
    AgentConnectionSetupSchema.parse(
      hosted === undefined
        ? { connection, mcpUrl: mcpUrl(), auth: { kind: 'bearer', token: tokenFor(connection.id) } }
        : { connection, ...hosted.setup(connection) },
    );
  // Async now: an agent request has to resolve its token against the live connection
  // before the handler runs, because that read is what carries the permission set (§51).
  // Hosted, only the session cookie is read (Slice 87).
  const actorFor = (request: RouteRequest) =>
    hosted === undefined ? resolveActor(store.snapshot(), request, authenticator) : hosted.identity.actor(store.snapshot(), request);
  const projectId = (request: RouteRequest) => ProjectIdSchema.parse(request.params['id']);
  const taskId = (request: RouteRequest) => TaskIdSchema.parse(request.params['id']);
  const sectionId = (request: RouteRequest) => SectionIdSchema.parse(request.params['id']);
  const shortcutId = (request: RouteRequest) => SectionShortcutIdSchema.parse(request.params['id']);
  const sectionProjectId = (request: RouteRequest) => ProjectIdSchema.parse(request.params['projectId']);
  const reflectionId = (request: RouteRequest) => ReflectionIdSchema.parse(request.params['id']);
  const connectionId = (request: RouteRequest) => AgentConnectionIdSchema.parse(request.params['id']);
  const historyId = (request: RouteRequest) => OperationHistoryIdSchema.parse(request.params['historyId']);

  return {
    // §18's identity, composed rather than stored: there is no workspace repository, and
    // `resolveActor` above already reads the same snapshot.
    'GET /api/me': async (request) => {
      const document = store.snapshot();
      // Through the authenticator too: a token-only request must answer as the connection's
      // owner, not as `document.users[0]`.
      const user =
        hosted === undefined ? await resolveIdentityUser(document, request, authenticator) : await hosted.identity.user(document, request);
      const workspace = document.workspaces.find(({ id }) => id === user.workspaceId);
      // The store validates referential integrity at load, so a missing workspace here is
      // the host being broken rather than a caller mistake.
      if (workspace === undefined) throw new Error(`user "${user.id}" has no workspace`);
      return ok({ user, workspace });
    },

    'GET /api/projects': async (request) =>
      ok(
        await projects.list(
          await actorFor(request),
          ProjectQuerySchema.parse(queryObject(request.query, ['status'])),
        ),
      ),

    'GET /api/archived-projects': async (request) =>
      ok(await archivedProjects.list(await actorFor(request))),

    'POST /api/projects': async (request) =>
      created(await projects.create(await actorFor(request), CreateProjectInputSchema.parse(request.body))),

    'GET /api/projects/:id': async (request) => ok(await projects.get(await actorFor(request), projectId(request))),

    // The caller's own Undo/Redo cursor in one project, under `projects.read`. Before their first
    // recorded write it is an empty summary with `historyId: null`; another actor's history is
    // never visible, and an unknown or foreign project is a 404.
    'GET /api/projects/:id/history': async (request) =>
      ok(await history.summary(await actorFor(request), projectId(request))),

    'PATCH /api/projects/:id': async (request) =>
      ok(
        await projects.update(
          await actorFor(request),
          projectId(request),
          UpdateProjectInputSchema.parse(request.body),
        ),
      ),

    // §26's pages. Nested under the project on both verbs: a page only exists as one
    // project's, and the toggle is addressed by *kind* rather than by page id because the
    // first enable is what creates the record — there is no id yet to name.
    'GET /api/projects/:projectId/pages': async (request) =>
      ok(await pages.list(await actorFor(request), sectionProjectId(request))),

    'PATCH /api/projects/:projectId/pages/:kind': async (request) =>
      ok(
        await pages.setEnabled(
          await actorFor(request),
          sectionProjectId(request),
          // The path wins: spread **first**, then the kind, or a body naming a different kind
          // would toggle a page other than the one addressed.
          SetProjectPageEnabledInputSchema.parse({
            ...(request.body as Record<string, unknown>),
            kind: ProjectPageKindSchema.parse(request.params['kind']),
          }),
        ),
      ),

    'GET /api/projects/:id/progress': async (request) =>
      ok(await progress.calculate(await actorFor(request), projectId(request))),

    'GET /api/projects/:id/timeline': async (request) =>
      ok(await timeline.derive(await actorFor(request), projectId(request))),

    // §34's Todos. The root is the path and nothing else: a projection that could be widened
    // from the query string would be a second way to say which tree it is about.
    'GET /api/projects/:id/todos': async (request) =>
      ok(await todos.derive(await actorFor(request), projectId(request))),

    // §31's Archive is a root-wide projection and remains readable when its optional page is
    // disabled or the root itself is archived.
    'GET /api/projects/:id/archive': async (request) =>
      ok(await archive.derive(await actorFor(request), projectId(request))),

    'GET /api/projects/:id/journal': async (request) =>
      ok(await journal.journal(await actorFor(request), projectId(request))),

    'GET /api/projects/:id/completed-work': async (request) =>
      ok(await journal.completedWork(await actorFor(request), projectId(request))),

    'GET /api/reflections': async (request) => {
      // A reflections section renders what it owns, so the list narrows to one container
      // when the caller names one. The project stays required: it is what scopes the read,
      // and it comes from the parsed query rather than the filters passed on, so a stray
      // `projectId` cannot travel inside the options object and restate the scope.
      const query = ReflectionQuerySchema.parse(queryObject(request.query, [], [], ['includeArchived']));
      return ok(
        await reflections.list(
          await actorFor(request),
          ProjectIdSchema.parse(request.query.get('projectId')),
          { sectionId: query.sectionId, includeArchived: query.includeArchived },
        ),
      );
    },

    'POST /api/reflections/:id/archive': async (request) =>
      ok(await reflections.archive(await actorFor(request), reflectionId(request))),

    'POST /api/reflections/:id/restore': async (request) =>
      ok(await reflections.restore(await actorFor(request), reflectionId(request))),

    'POST /api/reflections': async (request) =>
      created(await reflections.create(await actorFor(request), CreateReflectionInputSchema.parse(request.body))),

    'PATCH /api/reflections/:id': async (request) =>
      ok(
        await reflections.update(
          await actorFor(request),
          reflectionId(request),
          UpdateReflectionInputSchema.parse(request.body),
        ),
      ),

    // §31's frame affordances. Sections are nested under their project on read and create
    // — a section only exists on one project's canvas — and addressed directly for the
    // rest, because the frame has the id and nothing else needs re-stating.
    'GET /api/projects/:projectId/sections': async (request) => {
      // The root Archive projection is the one caller that asks for archived sections, and a page
      // read is the one that narrows to a canvas. Only those two are **forwarded**: the path
      // already fixed the project, and a query `projectId` must not redirect it.
      //
      // `includeArchived` is named in `queryObject`'s boolean list because `"true"` has to stop
      // being a string; `pageId` needs no coercion and rides the default branch. What matters
      // is the forwarded object below — a value parsed and then not forwarded is a filter the
      // caller sent and the answer silently ignored.
      const query = SectionQuerySchema.parse(queryObject(request.query, [], [], ['includeArchived']));
      return ok(
        await sections.list(await actorFor(request), sectionProjectId(request), {
          pageId: query.pageId,
          includeArchived: query.includeArchived,
        }),
      );
    },

    'POST /api/projects/:projectId/sections': async (request) =>
      created(
        await sections.add(
          await actorFor(request),
          sectionProjectId(request),
          CreateSectionInputSchema.parse(request.body),
        ),
      ),

    'PATCH /api/sections/:id': async (request) =>
      ok(
        await sections.update(
          await actorFor(request),
          sectionId(request),
          UpdateSectionInputSchema.parse(request.body),
        ),
      ),

    // Reordering renumbers every sibling, so it is its own route rather than a `position`
    // field on PATCH — the response describes one section, but the write touched more.
    'POST /api/sections/:id/move': async (request) =>
      ok(
        await sections.move(
          await actorFor(request),
          sectionId(request),
          MoveSectionInputSchema.parse(request.body).position,
        ),
      ),

    'POST /api/sections/:id/duplicate': async (request) =>
      created(await sections.duplicate(await actorFor(request), sectionId(request))),

    // Archive Restore for the DELETE below: durable, needing no receipt to invoke, and appended.
    // Since Slice 37 it answers `SectionWriteResult` and records an action of its own, so a caller
    // can take the Restore back; a retry on a live section answers `operation: null`. History Undo,
    // which returns a section between its old neighbours, is `POST /api/history/:historyId/transition`. A row that
    // came down with a section returns through either. Idempotent, so a retry cannot move the canvas.
    'POST /api/sections/:id/restore': async (request) =>
      ok(await sections.restoreSection(await actorFor(request), sectionId(request))),

    // Removal has no policy input: every owned container takes its live rows with it as one
    // recoverable operation. Parse the strict empty query so clients still sending the retired
    // policy or target fields get a 400 before any domain write. A repeat from the exact actor
    // may recover its outstanding receipt in the 409 details, even when removal deleted the
    // section. Other callers still get the ordinary 404.
    //
    // A successful removal answers 200 with `SectionRemovalResult`: the final archived-shaped
    // section, the operation receipt for it, and `archiveListed` — whether Archive will actually list
    // it. The section itself may have been deleted.
    'DELETE /api/sections/:id': async (request) => {
      const actor = await actorFor(request);
      RemoveSectionInputSchema.parse(queryObject(request.query, []));
      return ok(await sections.remove(actor, sectionId(request)));
    },

    // One Undo or Redo step. The path names the history; the strict body names the action and the
    // revision the caller read, so a stale caller is refused rather than running a different step.
    // Only the owning actor finds the history (404 otherwise, unknown ids included); a connection
    // without the stored action family's write grant is a 403 naming it; every refusal — not next, stale revision,
    // expired, blocked, conflict, unavailable, retired — is a 409 whose `details` parse as
    // `OperationHistoryRefusalDetails` and carry the current summary. A stale revision stays a 409
    // rather than a 412: it is the same "read, then try again" answer as every other refusal.
    'POST /api/history/:historyId/transition': async (request) =>
      ok(await history.transition(
        await actorFor(request),
        historyId(request),
        OperationHistoryTransitionInputSchema.parse(request.body),
      )),

    // §27's layout-only references. The domain resolves source identity and availability;
    // these routes never read or return the source's row collection.
    'GET /api/projects/:projectId/shortcuts': async (request) =>
      ok(
        await shortcuts.list(
          await actorFor(request),
          sectionProjectId(request),
          SectionShortcutQuerySchema.parse(shortcutPageQuery(request.query)),
        ),
      ),

    'GET /api/projects/:projectId/shortcut-sources': async (request) =>
      ok(
        await shortcuts.listSources(
          await actorFor(request),
          sectionProjectId(request),
          ShortcutSourceQuerySchema.parse(shortcutPageQuery(request.query)),
        ),
      ),

    'POST /api/projects/:projectId/shortcuts': async (request) =>
      created(
        await shortcuts.create(
          await actorFor(request),
          sectionProjectId(request),
          CreateSectionShortcutInputSchema.parse(request.body),
        ),
      ),

    'PATCH /api/shortcuts/:id': async (request) =>
      ok(
        await shortcuts.update(
          await actorFor(request),
          shortcutId(request),
          UpdateSectionShortcutInputSchema.parse(request.body),
        ),
      ),

    'POST /api/shortcuts/:id/move': async (request) =>
      ok(
        await shortcuts.move(
          await actorFor(request),
          shortcutId(request),
          MoveSectionShortcutInputSchema.parse(request.body),
        ),
      ),

    // 200 with `SectionShortcutRemovalResult`, not 204: the delete now answers a receipt, and a
    // body-less status could not carry one. The route name and input are unchanged.
    'DELETE /api/shortcuts/:id': async (request) =>
      ok(await shortcuts.remove(await actorFor(request), shortcutId(request))),

    'GET /api/tasks': async (request) =>
      ok(
        await tasks.list(
          await actorFor(request),
          TaskQuerySchema.parse(queryObject(request.query, ['status', 'priority'], [], ['includeArchived'])),
        ),
      ),

    'POST /api/tasks': async (request) =>
      created(await tasks.create(await actorFor(request), CreateTaskInputSchema.parse(request.body))),

    'GET /api/tasks/:id': async (request) => ok(await tasks.get(await actorFor(request), taskId(request))),

    'PATCH /api/tasks/:id': async (request) =>
      ok(await tasks.update(await actorFor(request), taskId(request), UpdateTaskInputSchema.parse(request.body))),

    // No body: `curl -X POST` sends none, and there is nothing to say beyond the id.
    'POST /api/tasks/:id/complete': async (request) => ok(await tasks.complete(await actorFor(request), taskId(request))),

    'POST /api/tasks/:id/archive': async (request) => ok(await tasks.archive(await actorFor(request), taskId(request))),

    'POST /api/tasks/:id/restore': async (request) => ok(await tasks.restore(await actorFor(request), taskId(request))),

    // §24's dashboard is derived, not stored, so it is one read with two configurable
    // ranges rather than a widget-shaped endpoint per tile — the widgets overlap, and one
    // derivation over one clock reading is what keeps them agreeing with each other.
    'GET /api/dashboard': async (request) =>
      ok(
        await dashboard.load(
          await actorFor(request),
          DashboardQuerySchema.parse(queryObject(request.query, [], ['upcomingDays', 'recentDays'])),
        ),
      ),

    // §52's connections and §53's controls over them. Agent-actor calls are refused in the
    // domain, not here: a connection that could edit connections could grant itself the
    // permission it was just denied.
    'GET /api/agent-connections': async (request) => ok(await agents.list(await actorFor(request))),

    // Slice 83 (§53): a person connects an agent and gets what a client needs to reach it. An
    // agent actor is refused (403) before the body is read, so a malformed body tells it nothing
    // more; the domain's `create` refuses one again, so no agent can make a connection or read a
    // token here.
    'POST /api/agent-connections': async (request) => {
      const actor = await actorFor(request);
      assertUserActor(actor);
      return created(setupOf(await agents.create(actor, CreateAgentConnectionInputSchema.parse(request.body))));
    },

    // Slice 83 (R2.2): any live connection's setup again, for its owner; ownership and the
    // user-actor check are the domain's `get`. A revoked connection has no setup: its token is dead.
    'GET /api/agent-connections/:id/setup': async (request) => {
      const connection = await agents.get(await actorFor(request), connectionId(request));
      if (connection.revoked) throw new DomainRuleError(`connection "${connection.name}" is revoked, so it has no setup`);
      return ok(setupOf(connection));
    },

    'PATCH /api/agent-connections/:id': async (request) =>
      ok(
        await agents.updatePermissions(
          await actorFor(request),
          connectionId(request),
          UpdateAgentPermissionsInputSchema.parse(request.body).permissions,
        ),
      ),

    // Its own route rather than a `revoked` field on PATCH: §53 draws it as a button apart
    // from the grid, and it is the one change the grid cannot express.
    'POST /api/agent-connections/:id/revoke': async (request) =>
      ok(await agents.revoke(await actorFor(request), connectionId(request))),

    'GET /api/activity': async (request) =>
      ok(await activity.list(await actorFor(request), ActivityQuerySchema.parse(queryObject(request.query, [], ['limit'])))),
  };
};
