import type { AgentConnection } from '@cwm/contracts';
import type { ToolRegistry } from '@cwm/mcp-tools';
import type { AgentConnectionSetup } from '@cwm/contracts';
import { createApiRoutes } from './api/routes.ts';
import type { HostServices } from './api/services.ts';
import { createAgentTokenVerifier, type AgentTokenVerifier } from './auth/authkit.ts';
import { createHostedAgentAuthenticator } from './auth/hosted-agent-authenticator.ts';
import { hostedIdentity, ownerOf } from './auth/hosted-identity.ts';
import type { OwnerBinding } from './auth/owner-binding.ts';
import { createAuthRoutes } from './auth/routes.ts';
import type { SignInUser } from './auth/authkit.ts';
import { connectionMcpUrl, type HostedHostConfig } from './config.ts';
import { createEventStreamHandler } from './events/sse.ts';
import { MCP_PREFIX, METADATA_PREFIX, createHostedMcpHandler, createResourceMetadataHandler } from './mcp/hosted.ts';
import type { Persistence } from './persistence/store.ts';
import { healthRoutes, type HostedRequestOptions, type RawRouteTable, type RouteTable } from './router.ts';
import { createStaticHandler } from './static.ts';
import { PERSONAS } from '@cwm/prototype-data';

/**
 * How the hosted host's first boot writes the data file: an empty workspace (the `empty` seed),
 * cut to its owner. No sample projects or tasks, and no other personas.
 */
export const HOSTED_FIRST_BOOT = { ownerOnly: true, seed: 'empty' } as const;

/** The seed's placeholder name for the owner, which the owner's own name replaces on sign-in. */
const PLACEHOLDER_NAME = PERSONAS[0]!.user.name;

/**
 * The hosted host's composition (Slice 87): everything `main.ts` mounts when `CWM_MODE=hosted`,
 * in one place so the hosted suites can start exactly what production starts.
 *
 * What is **not** here is the point: no `/prototype/*` rig routes (state, seed, reset, clock,
 * AI switch, notes), no plain `/mcp`, no §51 authenticator. Only `/prototype/health` and the
 * session-scoped event stream survive from the local surface.
 */
export interface HostedHostParts {
  routes: RouteTable;
  rawRoutes: RawRouteTable;
  options: HostedRequestOptions;
  close(): Promise<void>;
}

export interface HostedHostDependencies {
  config: HostedHostConfig;
  persistence: Persistence;
  api: HostServices;
  registry: ToolRegistry;
  owners: OwnerBinding;
  /** The built web app (`apps/web/dist/web/browser`). */
  webRoot: string;
  /** Test seams. Production verifies against AuthKit's JWKS and exchanges with WorkOS. */
  verify?: AgentTokenVerifier;
  exchange?: (code: string, verifier: string) => Promise<SignInUser>;
  now?: () => number;
}

export const buildHostedHost = (dependencies: HostedHostDependencies): HostedHostParts => {
  const { config, persistence, api, registry, owners } = dependencies;
  const identity = hostedIdentity({ cookieSecret: config.cookieSecret, owners, ...(dependencies.now ? { now: dependencies.now } : {}) });
  const setup = (connection: AgentConnection): Pick<AgentConnectionSetup, 'mcpUrl' | 'auth'> => ({
    mcpUrl: connectionMcpUrl(config, connection.id),
    auth: { kind: 'oauth' },
  });

  const authenticator = createHostedAgentAuthenticator({
    verify: dependencies.verify ?? createAgentTokenVerifier(config.authkitDomain),
    owners,
    store: persistence.store,
    agents: persistence.agents,
    connections: api.agents,
    audienceFor: (id) => connectionMcpUrl(config, id),
  });
  const mcp = createHostedMcpHandler({ registry, authenticator, config });

  const events = createEventStreamHandler(api.events, persistence.store, {
    hosted: {
      session: (request) => {
        const session = identity.session(request.headers);
        return session === null ? null : { workspaceId: ownerOf(persistence.store.snapshot()).workspaceId, expiresAt: session.expiresAt };
      },
      ...(dependencies.now ? { now: dependencies.now } : {}),
    },
  });

  // The owner's first sign-in replaces the seed's "Demo User" with their profile name (or their
  // email's name part). A name the workspace already has is never overwritten.
  const nameOwner = async (user: SignInUser): Promise<void> =>
    persistence.unitOfWork.run(async () => {
      const owner = ownerOf(persistence.store.snapshot());
      if (owner.name !== PLACEHOLDER_NAME) return;
      const name = user.name ?? user.email.split('@')[0]!;
      await persistence.users.update({ ...owner, name });
    });

  const auth = createAuthRoutes({
    config,
    owners,
    onOwnerSignIn: nameOwner,
    ...(dependencies.exchange ? { exchange: dependencies.exchange } : {}),
    ...(dependencies.now ? { now: dependencies.now } : {}),
  });

  return {
    routes: {
      ...healthRoutes,
      ...createApiRoutes({ ...api, authenticator: undefined, hosted: { identity, setup } }),
    },
    rawRoutes: { '/prototype/events': events },
    options: {
      publicOrigin: config.publicOrigin,
      prefixRoutes: [
        ['/auth/', auth],
        [MCP_PREFIX, mcp.handle],
        [`${METADATA_PREFIX}/`, createResourceMetadataHandler(config)],
      ],
      fallback: createStaticHandler(dependencies.webRoot),
    },
    close: () => mcp.close(),
  };
};
