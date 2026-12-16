import * as z from 'zod';
import { IsoDateTimeSchema } from './common';
import { AgentConnectionIdSchema, UserIdSchema } from './ids';

/**
 * One permission per §54 tool family, read and write kept apart. §53's UI displays five
 * of these; `reflections.read` backs `list_reflections`, and `workspace.read` backs
 * `search_workspace`, `get_upcoming_work` and `get_dashboard_context`.
 */
export const AgentPermissionSchema = z.enum([
  'projects.read',
  'projects.write',
  'tasks.read',
  'tasks.write',
  'reflections.read',
  'reflections.write',
  'workspace.read',
  /** Slice 88: `write_daily_digest`. */
  'digest.write',
]);
export type AgentPermission = z.infer<typeof AgentPermissionSchema>;

/**
 * §52's shape. Connections are modelled realistically so the permission model can be
 * tested without OAuth (§51, §80) — the tokens behind them have no security value.
 */
export const AgentConnectionSchema = z.object({
  id: AgentConnectionIdSchema,
  userId: UserIdSchema,
  name: z.string().min(1),
  permissions: z.array(AgentPermissionSchema),
  revoked: z.boolean(),

  createdAt: IsoDateTimeSchema,
  /** §53 displays "Last used"; absent until the connection makes its first call. */
  lastUsedAt: IsoDateTimeSchema.optional(),
});
export type AgentConnection = z.infer<typeof AgentConnectionSchema>;

/**
 * What §53's grid sends back. The whole set, never a delta: a permission grid is a
 * *statement of the grant*, and a patch of individual toggles would make two checkboxes
 * clicked in quick succession race each other into different final states.
 */
// Unique, because a grant is a set. The UI cannot send a duplicate — its checkboxes
// reflect held state — but the route is reachable directly, and a stored
// `['tasks.read', 'tasks.read']` would render §53's grid correctly while quietly making
// the record disagree with itself.
const AgentGrantSchema = z
  .array(AgentPermissionSchema)
  .refine((permissions) => new Set(permissions).size === permissions.length, 'permissions must be unique');

export const UpdateAgentPermissionsInputSchema = z.object({
  permissions: AgentGrantSchema,
});
export type UpdateAgentPermissionsInput = z.infer<typeof UpdateAgentPermissionsInputSchema>;

/**
 * Slice 83: what Settings › AI & Agents' Connect dialog sends (§53). The name is trimmed
 * and 1–60 characters, short enough for a card heading and "Revoke X"; the grant is a set,
 * as in `UpdateAgentPermissionsInputSchema`. A name already used by one of the person's
 * live connections is the domain's refusal, not the contract's.
 */
export const CreateAgentConnectionInputSchema = z.object({
  name: z.string().trim().min(1).max(60),
  permissions: AgentGrantSchema,
});
export type CreateAgentConnectionInput = z.infer<typeof CreateAgentConnectionInputSchema>;

/**
 * Slice 83: what a client needs to reach one connection — the connection, how to
 * authenticate (Slice 87: a bearer token locally, OAuth when hosted), and its MCP endpoint. Answered by
 * `POST /api/agent-connections` and `GET /api/agent-connections/:id/setup`, to the person
 * who owns the connection only.
 *
 * The token is a pointer with no production security value (§51), not a secret: it is
 * readable here and on `/prototype/state` exactly because nothing about it is private.
 * `mcpUrl` comes from the host so that no component learns where the host is (§8).
 */
export const AgentConnectionSetupSchema = z.object({
  connection: AgentConnectionSchema,
  mcpUrl: z.url(),
  /**
   * How a client authenticates at `mcpUrl` (Slice 87). `bearer`: the local prototype's
   * pointer token, sent as `Authorization: Bearer`. `oauth`: the hosted mode, where the client
   * signs in through the auth provider and there is no token to show. The dialog renders what
   * this says; it never infers a mode.
   */
  auth: z.discriminatedUnion('kind', [
    z.object({ kind: z.literal('bearer'), token: z.string().min(1) }),
    z.object({ kind: z.literal('oauth') }),
  ]),
});
export type AgentConnectionSetup = z.infer<typeof AgentConnectionSetupSchema>;

/**
 * A connection plus the bearer token that reaches it — **only** for §46's development
 * panel, over `/prototype/state`.
 *
 * The token is not a field on `AgentConnectionSchema`: §52's example has none, and a
 * secret-shaped member on the shared record would invite production thinking about
 * something §51 says has no security value. `GET /api/agent-connections`, which is the
 * product-shaped route §53 renders, answers bare connections.
 */
export const AgentConnectionViewSchema = AgentConnectionSchema.extend({
  token: z.string().min(1),
});
export type AgentConnectionView = z.infer<typeof AgentConnectionViewSchema>;
