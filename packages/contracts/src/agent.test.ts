import { describe, expect, it } from 'vitest';
import {
  AgentConnectionSchema,
  AgentConnectionSetupSchema,
  AgentConnectionViewSchema,
  AgentPermissionSchema,
  CreateAgentConnectionInputSchema,
  UpdateAgentPermissionsInputSchema,
} from './agent';

// §52's example, plus the timestamps the store needs.
const connection = {
  id: 'agent-1',
  userId: 'user-a',
  name: 'Claude',
  permissions: ['projects.read', 'tasks.read', 'tasks.write'],
  revoked: false,
  createdAt: '2026-08-26T10:00:00.000Z',
};

describe('AgentConnectionSchema', () => {
  it('accepts §52 example connection', () => {
    expect(AgentConnectionSchema.parse(connection).permissions).toEqual([
      'projects.read',
      'tasks.read',
      'tasks.write',
    ]);
  });

  it('accepts a last-used timestamp (§53 shows one) and a revoked connection', () => {
    const parsed = AgentConnectionSchema.parse({
      ...connection,
      revoked: true,
      lastUsedAt: '2026-08-26T11:28:00.000Z',
    });
    expect(parsed).toMatchObject({ revoked: true, lastUsedAt: '2026-08-26T11:28:00.000Z' });
  });

  it('accepts a connection with no permissions at all', () => {
    expect(AgentConnectionSchema.parse({ ...connection, permissions: [] }).permissions).toEqual([]);
  });

  it('rejects a permission that no tool family grants', () => {
    expect(AgentConnectionSchema.safeParse({ ...connection, permissions: ['tasks.delete'] }).success).toBe(false);
  });
});

describe('AgentPermissionSchema', () => {
  it('covers every §54 tool family, and the five §53 shows', () => {
    expect(AgentPermissionSchema.options).toEqual([
      'projects.read',
      'projects.write',
      'tasks.read',
      'tasks.write',
      'reflections.read',
      'reflections.write',
      'workspace.read',
      'digest.write',
    ]);
  });
});

describe('AgentConnectionViewSchema and UpdateAgentPermissionsInputSchema', () => {
  const connection = {
    id: 'agent-claude',
    userId: 'user-demo',
    name: 'Claude',
    permissions: ['projects.read', 'tasks.read', 'tasks.write'],
    revoked: false,
    createdAt: '2026-08-01T16:00:00.000Z',
  };

  it('adds the bearer token the panel copies, and nothing else', () => {
    const view = AgentConnectionViewSchema.parse({ ...connection, token: 'prototype-user-a-readwrite' });
    expect(view.token).toBe('prototype-user-a-readwrite');
  });

  it('keeps the token off the record itself, so §53’s route cannot leak it', () => {
    expect('token' in AgentConnectionSchema.parse({ ...connection, token: 'x' })).toBe(false);
  });

  it('takes the whole permission set, so two quick toggles cannot race', () => {
    expect(UpdateAgentPermissionsInputSchema.parse({ permissions: [] }).permissions).toEqual([]);
    expect(UpdateAgentPermissionsInputSchema.safeParse({ permissions: ['tasks.delete'] }).success).toBe(false);
  });
});

describe('UpdateAgentPermissionsInputSchema uniqueness', () => {
  it('rejects a repeated permission — a grant is a set, not a list', () => {
    expect(UpdateAgentPermissionsInputSchema.safeParse({ permissions: ['tasks.read', 'tasks.read'] }).success).toBe(
      false,
    );
    expect(UpdateAgentPermissionsInputSchema.safeParse({ permissions: ['tasks.read', 'tasks.write'] }).success).toBe(
      true,
    );
  });
});

describe('CreateAgentConnectionInputSchema (Slice 83 R1.2)', () => {
  it('trims the name and keeps the grant', () => {
    expect(CreateAgentConnectionInputSchema.parse({ name: '  Zed  ', permissions: ['tasks.read'] })).toEqual({
      name: 'Zed',
      permissions: ['tasks.read'],
    });
  });

  it('refuses a blank name, before or after trimming', () => {
    expect(CreateAgentConnectionInputSchema.safeParse({ name: '', permissions: [] }).success).toBe(false);
    expect(CreateAgentConnectionInputSchema.safeParse({ name: '   ', permissions: [] }).success).toBe(false);
  });

  it('takes 60 characters after trimming and refuses 61', () => {
    expect(CreateAgentConnectionInputSchema.safeParse({ name: ` ${'a'.repeat(60)} `, permissions: [] }).success).toBe(true);
    expect(CreateAgentConnectionInputSchema.safeParse({ name: 'a'.repeat(61), permissions: [] }).success).toBe(false);
  });

  it('refuses a duplicate permission, as a grant is a set', () => {
    expect(
      CreateAgentConnectionInputSchema.safeParse({ name: 'Zed', permissions: ['tasks.read', 'tasks.read'] }).success,
    ).toBe(false);
  });
});

describe('AgentConnectionSetupSchema (Slice 83 R1.2, Slice 87)', () => {
  const setup = { connection, mcpUrl: 'http://127.0.0.1:4310/mcp', auth: { kind: 'bearer', token: 'prototype-agent-1' } };
  const hosted = { connection, mcpUrl: 'https://calva.example.com/mcp/c/agent-1', auth: { kind: 'oauth' } };

  it('accepts a connection, its bearer token and the MCP URL', () => {
    expect(AgentConnectionSetupSchema.parse(setup)).toEqual(setup);
  });

  it('accepts a hosted setup that carries no token at all', () => {
    expect(AgentConnectionSetupSchema.parse(hosted)).toEqual(hosted);
    expect('token' in AgentConnectionSetupSchema.parse({ ...hosted, auth: { kind: 'oauth', token: 'x' } }).auth).toBe(false);
  });

  it('needs every part', () => {
    expect(AgentConnectionSetupSchema.safeParse({ ...setup, auth: { kind: 'bearer', token: '' } }).success).toBe(false);
    expect(AgentConnectionSetupSchema.safeParse({ ...setup, auth: { kind: 'bearer' } }).success).toBe(false);
    expect(AgentConnectionSetupSchema.safeParse({ ...setup, auth: { kind: 'api-key' } }).success).toBe(false);
    expect(AgentConnectionSetupSchema.safeParse({ connection, auth: setup.auth }).success).toBe(false);
    expect(AgentConnectionSetupSchema.safeParse({ mcpUrl: setup.mcpUrl, auth: setup.auth }).success).toBe(false);
    expect(AgentConnectionSetupSchema.safeParse({ ...setup, mcpUrl: 'not a url' }).success).toBe(false);
  });
});
