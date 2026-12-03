import type { AgentConnectionSetup } from '@cwm/contracts';

/** What Settings › AI & Agents' setup step offers to copy into an MCP client (Slice 83, R2.1). */
export interface AgentClientSettings {
  /** A JSON `mcpServers` entry for an HTTP client: the host's `/mcp` and the bearer header. */
  readonly http: string;
  /** The stdio command line, run from this checkout, with the token in `CWM_MCP_TOKEN`. */
  readonly stdio: string;
}

/**
 * The client snippets for one connection, from what the host answered: the URL comes from
 * the setup, never from the gateway's base URL, so no component learns where the host is
 * (§8). The shapes are the ones `docs/guides/mcp-setup.md` documents.
 */
export const agentClientSettings = ({ token, mcpUrl }: AgentConnectionSetup): AgentClientSettings => ({
  http: JSON.stringify(
    { mcpServers: { 'canvas-work-manager': { type: 'http', url: mcpUrl, headers: { Authorization: `Bearer ${token}` } } } },
    null,
    2,
  ),
  stdio: `CWM_MCP_TOKEN=${token} pnpm mcp:stdio`,
});
