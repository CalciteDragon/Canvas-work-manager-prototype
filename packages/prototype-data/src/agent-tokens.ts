import type { AgentConnectionId } from '@cwm/contracts';

/**
 * §51's local development credentials, verbatim in spelling: the spec writes
 * `Authorization: Bearer prototype-user-a-readwrite`, so that is the string a reader of
 * the spec can paste and have work.
 *
 * **These tokens have no security value.** They are fixture data — the reason they live
 * here beside the seeds rather than on `AgentConnectionSchema` is that §52's record has no
 * token field, and a secret-shaped member on a shared contract invites production thinking
 * about something §80 says will never be built. The host resolves a token to a connection
 * id and then reads the *live* connection, so revocation and permission edits take effect
 * on the next call (§53).
 *
 * A token whose connection is absent from the loaded seed simply fails to authenticate,
 * which is the honest answer: `empty` has no connections, so no agent can act in it.
 */
export const PROTOTYPE_AGENT_TOKENS: Readonly<Record<string, AgentConnectionId>> = {
  'prototype-user-a-readwrite': 'agent-claude' as AgentConnectionId,
  'prototype-user-a-readonly': 'agent-cursor' as AgentConnectionId,
  'prototype-user-a-revoked': 'agent-old' as AgentConnectionId,
};

/** The prefix before a connection's id in the token of any connection that has no fixture. */
const DERIVED_PREFIX = 'prototype-';

/**
 * Slice 83 (R1.3): the token that points at a connection. A fixture connection answers its
 * §51 string; every other connection, such as one made in Settings › AI & Agents, answers
 * `prototype-` followed by its id (`prototype-agent-1a2b3c4d`). It never answers
 * `undefined`, so every connection can be reached.
 *
 * Derived from a visible id, the token is guessable by anyone who sees the id. That is
 * acceptable only while it stays a pointer with no security value: on localhost the persona
 * header and `/prototype/state` already give any HTTP caller more than any token grants. The
 * token decision's Slice 83 amendment says when that stops being true.
 */
export const tokenFor = (
  connectionId: string,
  fixtures: Readonly<Record<string, AgentConnectionId>> = PROTOTYPE_AGENT_TOKENS,
): string =>
  Object.entries(fixtures).find(([, id]) => id === connectionId)?.[0] ?? `${DERIVED_PREFIX}${connectionId}`;

/**
 * The connection id a bearer token points at, or `undefined` when it points at none: the
 * fixture's id, else the id a `prototype-agent-…` token names — unless that id has a
 * fixture token, so each connection has exactly one token. Only the pointer is resolved
 * here; the authenticator then reads the live record, which decides.
 *
 * `fixtures` is an argument so a test can replace the §51 table and the derived rule still
 * applies beside it.
 */
export const connectionIdFor = (
  token: string,
  fixtures: Readonly<Record<string, AgentConnectionId>> = PROTOTYPE_AGENT_TOKENS,
): AgentConnectionId | undefined => {
  if (Object.hasOwn(fixtures, token)) return fixtures[token];
  if (!token.startsWith(`${DERIVED_PREFIX}agent-`)) return undefined;
  const id = token.slice(DERIVED_PREFIX.length) as AgentConnectionId;
  if (id === 'agent-' || Object.values(fixtures).includes(id)) return undefined;
  return id;
};
