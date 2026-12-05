import type { AgentConnectionSetup } from '@cwm/contracts';
import { describe, expect, it } from 'vitest';
import { agentClientSettings } from './agent-client-settings';

const setup = {
  connection: { id: 'agent-1a2b3c4d', userId: 'user-demo', name: 'Zed', permissions: ['tasks.read'], revoked: false, createdAt: '2026-08-01T16:00:00.000Z' },
  token: 'prototype-agent-1a2b3c4d',
  mcpUrl: 'http://127.0.0.1:4359/mcp',
} as AgentConnectionSetup;

describe('agentClientSettings (Slice 83 R2.1)', () => {
  it('builds an HTTP entry that names the URL and the bearer token', () => {
    const { http } = agentClientSettings(setup);

    expect(JSON.parse(http)).toEqual({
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
    expect(agentClientSettings(setup).stdio).toBe('CWM_MCP_TOKEN=prototype-agent-1a2b3c4d pnpm mcp:stdio');
  });
});
