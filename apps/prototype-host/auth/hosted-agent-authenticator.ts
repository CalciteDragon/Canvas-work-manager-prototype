import type { AgentConnectionId, UserId, WorkspaceId } from '@cwm/contracts';
import type { ActorContext, AgentConnectionService } from '@cwm/domain';
import type { AgentConnectionRepository, DataStore } from '@cwm/repositories';
import { AgentAuthenticationError } from './prototype-agent-authenticator.ts';
import { AgentTokenError, type AgentTokenVerifier } from './authkit.ts';
import type { OwnerBinding } from './owner-binding.ts';
import { ownerOf } from './hosted-identity.ts';

/**
 * §51's authenticator for the hosted mode (Slice 87): an AuthKit access token, presented at one
 * connection's own address `/mcp/c/<id>`, becomes that connection's actor.
 *
 * A token is accepted only when **all** of these hold, and every refusal is the same
 * `AgentAuthenticationError` (one 401, never an oracle):
 * - it verifies against AuthKit (signature, `iss`, `exp`) with `aud` exactly this connection's
 *   address, built from configuration, never from the request;
 * - its `sub` is a bound owner (a verified, allowlisted browser sign-in recorded it);
 * - the connection exists, is not revoked, and belongs to the owner.
 *
 * As in local mode, the permission set and the revoked flag are read from the **live
 * connection on every request**, so a permission edit or a revoke in Settings governs the very
 * next call.
 */
export interface HostedAgentAuthenticatorDependencies {
  verify: AgentTokenVerifier;
  owners: OwnerBinding;
  store: DataStore;
  agents: AgentConnectionRepository;
  connections: AgentConnectionService;
  /** The exact `aud` a token for this connection must carry. */
  audienceFor: (connectionId: string) => string;
}

const BEARER = /^Bearer[ ]+(\S+)$/i;

export const createHostedAgentAuthenticator = (dependencies: HostedAgentAuthenticatorDependencies) => ({
  async authenticate(header: string | null | undefined, connectionId: string): Promise<ActorContext> {
    const matched = BEARER.exec((header ?? '').trim());
    if (matched === null) throw new AgentAuthenticationError('a Bearer token is required');

    let sub: string;
    try {
      ({ sub } = await dependencies.verify(matched[1]!, dependencies.audienceFor(connectionId)));
    } catch (error) {
      if (error instanceof AgentTokenError) throw new AgentAuthenticationError();
      throw error;
    }
    if (!dependencies.owners.has(sub)) throw new AgentAuthenticationError();

    const owner = ownerOf(dependencies.store.snapshot());
    const connection = await dependencies.agents.find(connectionId as AgentConnectionId);
    if (connection === null || connection.revoked || connection.userId !== owner.id) throw new AgentAuthenticationError();

    await dependencies.connections.touch(connection.id);
    return {
      actor: 'agent',
      workspaceId: owner.workspaceId as WorkspaceId,
      userId: owner.id as UserId,
      agentConnectionId: connection.id,
      permissions: connection.permissions,
    };
  },
});

export type HostedAgentAuthenticator = ReturnType<typeof createHostedAgentAuthenticator>;
