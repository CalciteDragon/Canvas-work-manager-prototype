import type { LiveEvent } from '@cwm/contracts';
import { describe, expect, it } from 'vitest';
import { actorFor, agentActorFor, buildHarness } from '../test/test-support';
import { DomainRuleError, PermissionDeniedError } from './errors';

const WRITER = () => agentActorFor(0, ['digest.write']);

describe('DailyDigestService (Slice 88)', () => {
  it('stores the digest an agent writes, stamped by the clock, and answers it', async () => {
    const harness = buildHarness();
    const written = await harness.dailyDigestService.write(WRITER(), { lines: ['Two tasks are due today.'] });
    expect(written).toEqual({
      workspaceId: WRITER().workspaceId,
      lines: ['Two tasks are due today.'],
      writtenAt: harness.clock.now().toISOString(),
      agentConnectionId: 'agent-claude',
    });
    expect(harness.store.snapshot().dailyDigests).toEqual([written]);
  });

  it('replaces the workspace’s digest on a second write', async () => {
    const harness = buildHarness();
    await harness.dailyDigestService.write(WRITER(), { lines: ['First.'] });
    await harness.dailyDigestService.write(WRITER(), { lines: ['Second.'] });
    expect(harness.store.snapshot().dailyDigests.map(({ lines }) => lines)).toEqual([['Second.']]);
  });

  it('refuses an agent without digest.write, a person and the system', async () => {
    const harness = buildHarness();
    await expect(harness.dailyDigestService.write(agentActorFor(0, ['workspace.read']), { lines: ['No.'] })).rejects.toThrow(PermissionDeniedError);
    await expect(harness.dailyDigestService.write(actorFor(0), { lines: ['No.'] })).rejects.toThrow(DomainRuleError);
    await expect(
      harness.dailyDigestService.write({ actor: 'system', workspaceId: actorFor(0).workspaceId }, { lines: ['No.'] }),
    ).rejects.toThrow(DomainRuleError);
    expect(harness.store.snapshot().dailyDigests).toEqual([]);
  });

  it('refuses input outside the contract', async () => {
    const harness = buildHarness();
    await expect(harness.dailyDigestService.write(WRITER(), { lines: [] })).rejects.toThrow();
  });

  it('records digest.written on the connection, with no project, and publishes it', async () => {
    const published: LiveEvent[] = [];
    const harness = buildHarness(undefined, { events: { publish: ({ event }) => void published.push(event) } });
    await harness.dailyDigestService.write(WRITER(), { lines: ['Done.'] });
    const [event] = await harness.activities.list();
    expect(event).toMatchObject({
      action: 'digest.written',
      entityType: 'agent_connection',
      entityId: 'agent-claude',
      actor: 'agent',
      summary: 'Wrote the daily digest',
    });
    expect(event?.projectId).toBeUndefined();
    expect(published.map(({ type }) => type)).toEqual(['digest.written']);
  });
});
