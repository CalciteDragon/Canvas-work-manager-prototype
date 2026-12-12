import type { AgentConnectionId } from '@cwm/contracts';
import { describe, expect, it } from 'vitest';
import { PROTOTYPE_AGENT_TOKENS, connectionIdFor, tokenFor } from './agent-tokens';

describe('agent tokens (§51; Slice 83 R1.3)', () => {
  it('keeps the three fixtures’ strings both ways', () => {
    for (const [token, id] of Object.entries(PROTOTYPE_AGENT_TOKENS)) {
      expect(tokenFor(id)).toBe(token);
      expect(connectionIdFor(token)).toBe(id);
    }
    expect(tokenFor('agent-claude')).toBe('prototype-user-a-readwrite');
  });

  it('gives any other connection prototype- and its id, and reads that id back', () => {
    expect(tokenFor('agent-1a2b3c4d')).toBe('prototype-agent-1a2b3c4d');
    expect(connectionIdFor('prototype-agent-1a2b3c4d')).toBe('agent-1a2b3c4d');
  });

  it('answers nothing for a derived token that names a fixture’s id: one token per connection', () => {
    expect(connectionIdFor('prototype-agent-claude')).toBeUndefined();
    expect(connectionIdFor('prototype-agent-old')).toBeUndefined();
  });

  it('answers nothing for a token that is neither a fixture nor derived', () => {
    expect(connectionIdFor('prototype-user-b-readwrite')).toBeUndefined();
    expect(connectionIdFor('agent-1a2b3c4d')).toBeUndefined();
    expect(connectionIdFor('prototype-agent-')).toBeUndefined();
    expect(connectionIdFor('')).toBeUndefined();
  });

  it('never answers undefined from tokenFor', () => {
    for (const id of ['agent-claude', 'agent-x', 'agent-1a2b3c4d', 'anything']) expect(tokenFor(id)).toEqual(expect.any(String));
  });

  it('takes the fixture table as an argument, and the derived rule still applies beside it', () => {
    const fixtures = { 'test-token': 'agent-test' as AgentConnectionId };
    expect(connectionIdFor('test-token', fixtures)).toBe('agent-test');
    expect(connectionIdFor('prototype-user-a-readwrite', fixtures)).toBeUndefined();
    expect(connectionIdFor('prototype-agent-claude', fixtures)).toBe('agent-claude');
    expect(connectionIdFor('prototype-agent-test', fixtures)).toBeUndefined();
    expect(tokenFor('agent-test', fixtures)).toBe('test-token');
  });
});
