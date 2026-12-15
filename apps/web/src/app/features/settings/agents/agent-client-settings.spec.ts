import type { AgentConnectionSetup } from '@cwm/contracts';
import { describe, expect, it } from 'vitest';
import { agentClientSettings } from './agent-client-settings';

const connection = { id: 'agent-1a2b3c4d', userId: 'user-demo', name: 'Zed', permissions: ['tasks.read'], revoked: false, createdAt: '2026-08-01T16:00:00.000Z' };
const setup = { connection, mcpUrl: 'http://127.0.0.1:4359/mcp', auth: { kind: 'bearer', token: 'prototype-agent-1a2b3c4d' } } as AgentConnectionSetup;
const hosted = {
  connection: { ...connection, name: 'Claude Desktop' },
  mcpUrl: 'https://calva.example.com/mcp/c/agent-1a2b3c4d',
  auth: { kind: 'oauth' },
} as AgentConnectionSetup;

describe('agentClientSettings (Slice 83 R2.1)', () => {
  it('builds an HTTP entry that names the URL and the bearer token', () => {
    const settings = agentClientSettings(setup);
    if (settings.kind !== 'bearer') throw new Error('expected bearer settings');

    expect(JSON.parse(settings.http)).toEqual({
      mcpServers: {
        'canvas-work-manager': {
          type: 'http',
          url: 'http://127.0.0.1:4359/mcp',
          headers: { Authorization: 'Bearer prototype-agent-1a2b3c4d' },
        },
      },
    });
  });

  it('builds a stdio line with CWM_MCP_TOKEN and pnpm mcp:stdio', () => {
    expect(agentClientSettings(setup)).toMatchObject({ kind: 'bearer', stdio: 'CWM_MCP_TOKEN=prototype-agent-1a2b3c4d pnpm mcp:stdio' });
  });
});

describe('agentClientSettings for a hosted connection (Slice 87)', () => {
  it('offers the connection’s own address and the Claude Code line, and no token anywhere', () => {
    const settings = agentClientSettings(hosted);
    expect(settings).toEqual({
      kind: 'oauth',
      url: 'https://calva.example.com/mcp/c/agent-1a2b3c4d',
      claudeCode: 'claude mcp add --transport http claude-desktop https://calva.example.com/mcp/c/agent-1a2b3c4d',
    });
    expect(JSON.stringify(settings)).not.toMatch(/token|prototype-/i);
  });
});
