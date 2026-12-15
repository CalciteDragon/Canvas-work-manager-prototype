import type { AgentConnectionSetup } from '@cwm/contracts';

/**
 * What Settings › AI & Agents' setup step offers to copy into an MCP client (Slice 83, R2.1),
 * shaped by the setup's `auth` (Slice 87): the dialog renders whichever kind it is given and
 * never asks which mode the app runs in.
 */
export type AgentClientSettings =
  | {
      readonly kind: 'bearer';
      readonly token: string;
      /** A JSON `mcpServers` entry for an HTTP client: the host's `/mcp` and the bearer header. */
      readonly http: string;
      /** The stdio command line, run from this checkout, with the token in `CWM_MCP_TOKEN`. */
      readonly stdio: string;
    }
  | {
      readonly kind: 'oauth';
      /** The connection's own address. The client signs in through the auth provider: no token. */
      readonly url: string;
      /** The Claude Code command that adds it. */
      readonly claudeCode: string;
    };

/** A connection name as a client's server name: lower-case words joined by hyphens. */
const serverName = (name: string): string =>
  name
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'canvas-work-manager';

/**
 * The client snippets for one connection, from what the host answered: the URL comes from
 * the setup, never from the gateway's base URL, so no component learns where the host is
 * (§8). The shapes are the ones `docs/guides/mcp-setup.md` documents.
 */
export const agentClientSettings = ({ connection, auth, mcpUrl }: AgentConnectionSetup): AgentClientSettings =>
  auth.kind === 'oauth'
    ? { kind: 'oauth', url: mcpUrl, claudeCode: `claude mcp add --transport http ${serverName(connection.name)} ${mcpUrl}` }
    : {
        kind: 'bearer',
        token: auth.token,
        http: JSON.stringify(
          { mcpServers: { 'canvas-work-manager': { type: 'http', url: mcpUrl, headers: { Authorization: `Bearer ${auth.token}` } } } },
          null,
          2,
        ),
        stdio: `CWM_MCP_TOKEN=${auth.token} pnpm mcp:stdio`,
      };
