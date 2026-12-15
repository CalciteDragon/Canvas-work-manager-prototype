import type { PrototypeDocument, User, UserId, WorkspaceId } from '@cwm/contracts';
import type { ActorContext } from '@cwm/domain';
import type { RouteRequest } from '../router.ts';
import { readSession, type Session } from './session.ts';
import type { OwnerBinding } from './owner-binding.ts';

/**
 * How a request names who it acts for. The local mode's answer is `resolveActor` and
 * `resolveIdentityUser` in `api/context.ts`, unchanged: a persona header or a fixture token.
 * The hosted mode's answer is below, and it reads **only** the session cookie.
 */
export interface RequestIdentity {
  actor(document: PrototypeDocument, request: RouteRequest): Promise<ActorContext>;
  user(document: PrototypeDocument, request: RouteRequest): Promise<User>;
}

/** No usable session. Answered as the same 401 `unauthorized` envelope as a refused token. */
export class SessionRequiredError extends Error {
  constructor(message = 'sign in to use this workspace') {
    super(message);
    this.name = 'SessionRequiredError';
  }
}

/**
 * The hosted workspace has one person: the document's first user, its **owner** (Slice 87).
 * Every allowlisted, verified sign-in acts as that user, so the domain keeps seeing exactly the
 * `ActorContext` it always has.
 */
export const ownerOf = (document: PrototypeDocument): User => {
  const owner = document.users[0];
  if (owner === undefined) throw new Error('the hosted data file has no owner user');
  return owner;
};

/**
 * `x-prototype-user`, `?user=` and `Authorization` are never read here: with or without a
 * session, nothing a caller types can choose another persona or a fixture connection.
 */
export const hostedIdentity = (options: {
  cookieSecret: string;
  owners: OwnerBinding;
  now?: () => number;
}): RequestIdentity & { session(headers: RouteRequest['headers']): Session | null } => {
  const session = (headers: RouteRequest['headers']): Session | null => {
    const found = readSession(options.cookieSecret, headers, options.now?.() ?? Date.now());
    // A cookie for a sub that is no longer bound (auth.json reset) is not a session.
    return found !== null && options.owners.has(found.sub) ? found : null;
  };
  const user = async (document: PrototypeDocument, request: RouteRequest): Promise<User> => {
    if (session(request.headers) === null) throw new SessionRequiredError();
    return ownerOf(document);
  };
  return {
    session,
    user,
    actor: async (document, request) => {
      const owner = await user(document, request);
      return { actor: 'user', workspaceId: owner.workspaceId as WorkspaceId, userId: owner.id as UserId };
    },
  };
};
