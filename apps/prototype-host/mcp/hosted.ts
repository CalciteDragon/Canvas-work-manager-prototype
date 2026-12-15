import { randomUUID } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { ActorContext } from '@cwm/domain';
import type { ToolRegistry } from '@cwm/mcp-tools';
import { hostHeaderValidation, toNodeHandler } from '@modelcontextprotocol/node';
import { createMcpHandler, type AuthInfo } from '@modelcontextprotocol/server';
import { AgentAuthenticationError } from '../auth/prototype-agent-authenticator.ts';
import type { HostedAgentAuthenticator } from '../auth/hosted-agent-authenticator.ts';
import type { HostedHostConfig } from '../config.ts';
import { connectionMcpUrl } from '../config.ts';
import type { RawRouteHandler } from '../router.ts';
import { createWorkManagerMcpServer } from './server.ts';

/**
 * The hosted MCP surface (Slice 87): one Streamable HTTP endpoint per agent connection, at
 * `/mcp/c/<connectionId>`, plus the RFC 9728 protected-resource metadata that tells a client
 * such as Claude where to sign in.
 *
 * Claude's rules, which this follows exactly: an unauthenticated call is a **401** whose
 * `WWW-Authenticate` names the metadata document; that document's `resource` is the URL the
 * person pasted, character for character; AuthKit is the first and only authorization server.
 */
export const MCP_PREFIX = '/mcp/c/';
export const METADATA_PREFIX = '/.well-known/oauth-protected-resource';

/** `/mcp/c/<id>` → `<id>`, or `null` for anything else (a deeper path, an empty id). */
export const connectionIdFromPath = (path: string, prefix = MCP_PREFIX): string | null => {
  if (!path.startsWith(prefix)) return null;
  const rest = path.slice(prefix.length);
  if (rest === '' || rest.includes('/')) return null;
  try {
    return decodeURIComponent(rest);
  } catch {
    return null;
  }
};

export const metadataUrlFor = (config: HostedHostConfig, connectionId: string): string =>
  `${config.publicOrigin}${METADATA_PREFIX}${MCP_PREFIX}${encodeURIComponent(connectionId)}`;

const json = (response: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void => {
  response.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store', ...headers });
  response.end(JSON.stringify(body));
};

/**
 * `GET /.well-known/oauth-protected-resource/mcp/c/<id>`. The same shape for every id, live,
 * revoked or never made, so the document cannot reveal which connections exist.
 * `scopes_supported` is left out on purpose: Claude would request whatever it lists, and the
 * host needs no scope beyond the audience.
 */
export const createResourceMetadataHandler = (config: HostedHostConfig): RawRouteHandler => (request, response) => {
  const path = new URL(request.url ?? '/', 'http://host').pathname;
  const id = connectionIdFromPath(path, `${METADATA_PREFIX}${MCP_PREFIX}`);
  if (id === null || (request.method ?? 'GET') !== 'GET') {
    json(response, 404, { error: 'not_found' });
    return;
  }
  json(response, 200, {
    resource: connectionMcpUrl(config, id),
    authorization_servers: [config.authkitDomain],
    bearer_methods_supported: ['header'],
    resource_name: 'Canvas Work Manager',
  });
};

export interface HostedMcpDependencies {
  registry: ToolRegistry;
  authenticator: HostedAgentAuthenticator;
  config: HostedHostConfig;
}

export const createHostedMcpHandler = ({ registry, authenticator, config }: HostedMcpDependencies) => {
  const actors = new Map<string, ActorContext>();
  const sdk = createMcpHandler(({ authInfo }) => {
    const actor = authInfo === undefined ? undefined : actors.get(authInfo.clientId);
    if (actor === undefined) throw new AgentAuthenticationError();
    return createWorkManagerMcpServer(registry, async () => ({ registry, actor }));
  });
  const validateHost = hostHeaderValidation([new URL(config.publicOrigin).hostname]);

  const unauthorized = (connectionId: string, message: string): Response =>
    new Response(JSON.stringify({ error: 'unauthorized', message }), {
      status: 401,
      headers: {
        'content-type': 'application/json',
        'www-authenticate': `Bearer resource_metadata="${metadataUrlFor(config, connectionId)}"`,
      },
    });

  const node = toNodeHandler({
    fetch: async (request) => {
      const connectionId = connectionIdFromPath(new URL(request.url).pathname);
      if (connectionId === null) return new Response(JSON.stringify({ error: 'not_found' }), { status: 404 });
      try {
        const actor = await authenticator.authenticate(request.headers.get('authorization'), connectionId);
        const clientId = `hosted-${randomUUID()}`;
        const authInfo: AuthInfo = { token: 'hosted', clientId, scopes: [] };
        actors.set(clientId, actor);
        try {
          return await sdk.fetch(request, { authInfo });
        } finally {
          actors.delete(clientId);
        }
      } catch (error) {
        if (!(error instanceof AgentAuthenticationError)) throw error;
        return unauthorized(connectionId, error.message);
      }
    },
  });

  const handle: RawRouteHandler = async (request: IncomingMessage, response: ServerResponse) => {
    // DNS-rebinding guard: the public host only. A browser page elsewhere can't use a token it
    // can't read, but an `Origin` that is present and foreign is refused all the same.
    if (!validateHost(request, response)) return;
    const origin = request.headers.origin;
    if (origin !== undefined && origin !== config.publicOrigin) {
      json(response, 403, { error: 'forbidden', message: 'cross-origin request refused' });
      return;
    }
    if (connectionIdFromPath(new URL(request.url ?? '/', 'http://host').pathname) === null) {
      json(response, 404, { error: 'not_found' });
      return;
    }
    await node(request, response);
  };

  return { handle, close: () => sdk.close() };
};
