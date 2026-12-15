import { TestBed } from '@angular/core/testing';
import { AgentConnectionSchema, type AgentConnection } from '@cwm/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GatewayError } from '../../../core/gateway/gateway-error';
import { FakeWorkManagerGateway } from '../../../core/gateway/testing/fake-gateway';
import { WORK_MANAGER_GATEWAY } from '../../../core/gateway/work-manager-gateway';
import { AgentConnectionsStore } from './agent-connections-store';
import { TOAST_DISMISS_MS } from '../../../shared/feedback/toast';

const claude: AgentConnection = AgentConnectionSchema.parse({ id: 'agent-claude', userId: 'user-demo', name: 'Claude',
  permissions: ['projects.read'], revoked: false, createdAt: '2026-08-01T16:00:00.000Z' });

const setup = (options: ConstructorParameters<typeof FakeWorkManagerGateway>[0] = { agentConnections: [claude] }) => {
  const gateway = new FakeWorkManagerGateway(options);
  TestBed.configureTestingModule({ providers: [AgentConnectionsStore, { provide: WORK_MANAGER_GATEWAY, useValue: gateway }] });
  return { store: TestBed.inject(AgentConnectionsStore), gateway };
};

afterEach(() => TestBed.resetTestingModule());

describe('AgentConnectionsStore (§53, Slice 78)', () => {
  it('holds a failed list read as a Failure, keeps it while Try again reads, and clears it on success', async () => {
    const { store, gateway } = setup({ agentConnections: [claude], failOn: { 'agents.list': new GatewayError('unreachable', 0, 'host offline') } });
    await store.load();
    expect(store.error()).toEqual({ sentence: 'Couldn’t reach your workspace, so your agent connections didn’t load.', reason: 'host offline' });
    expect(store.connections()).toEqual([]);

    gateway.options.failOn = {};
    let answer!: (value: AgentConnection[]) => void;
    vi.spyOn(gateway.agents, 'list').mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));
    const retrying = store.load();
    expect(store.loading()).toBe(true);
    expect(store.error()?.reason).toBe('host offline');
    answer([claude]);
    await retrying;
    expect(store.loading()).toBe(false);
    expect(store.error()).toBeNull();
    expect(store.connections()).toEqual([claude]);
  });

  // Slice 83 R3.3: a failed revoke reaches its caller, the confirmation dialog; the read's failure and the list stay apart.
  it('lets a Revoke failure reach its caller, with no read failure, and the list stays', async () => {
    const { store } = setup({ agentConnections: [claude], failOn: { 'agents.revoke': new GatewayError('conflict', 409, 'already revoked elsewhere') } });
    await store.load();
    await expect(store.revoke(claude.id)).rejects.toMatchObject({ message: 'already revoked elsewhere' });
    expect(store.error()).toBeNull();
    expect(store.connections()).toEqual([claude]);
  });

  it('revokes, replaces the connection with the host’s answer and says so in its card’s status (R3.2)', async () => {
    const { store } = setup();
    await store.load();
    await store.revoke(claude.id);
    expect(store.connections()[0]?.revoked).toBe(true);
    expect(store.statusOf(claude.id)).toBe('It can’t make calls, and none of its permissions apply.');
  });

  it('connects through the gateway and adds the new connection to the list (Slice 83 R1.5)', async () => {
    const { store, gateway } = setup();
    await store.load();

    const made = await store.connect({ name: 'Zed', permissions: ['tasks.read'] });

    expect(gateway.calls.find((call) => call.method === 'agents.connect')?.argument).toEqual({ name: 'Zed', permissions: ['tasks.read'] });
    expect(made.auth).toEqual({ kind: 'bearer', token: `prototype-${made.connection.id}` });
    expect(store.connections().map(({ name }) => name)).toEqual(['Claude', 'Zed']);
  });

  it('leaves the list alone and lets a failed connect reach its caller', async () => {
    const { store } = setup({ agentConnections: [claude], failOn: { 'agents.connect': new GatewayError('rule_violation', 409, 'taken') } });
    await store.load();

    await expect(store.connect({ name: 'Claude', permissions: [] })).rejects.toMatchObject({ code: 'rule_violation' });
    expect(store.connections()).toEqual([claude]);
  });

  describe('saving a grant (Slice 83 R5)', () => {
    const cursor: AgentConnection = { ...claude, id: 'agent-cursor' as AgentConnection['id'], name: 'Cursor' };
    afterEach(() => vi.useRealTimers());

    it('is busy per connection: another card writes while one is out', async () => {
      const { store, gateway } = setup({ agentConnections: [claude, cursor] });
      await store.load();
      let answer!: (value: AgentConnection) => void;
      vi.spyOn(gateway.agents, 'setPermissions').mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));

      const first = store.setPermission(claude.id, 'tasks.read', true);
      expect(store.isBusy(claude.id)).toBe(true);
      expect(store.isBusy(cursor.id)).toBe(false);
      expect(await store.setPermission(cursor.id, 'tasks.read', true)).toBe(true);
      expect(await store.setPermission(claude.id, 'tasks.write', true)).toBe(false);

      answer({ ...claude, permissions: ['projects.read', 'tasks.read'] });
      expect(await first).toBe(true);
      expect(store.isBusy(claude.id)).toBe(false);
    });

    it('says Saving…, then Saved…, cleared after TOAST_DISMISS_MS', async () => {
      vi.useFakeTimers();
      const { store, gateway } = setup();
      await store.load();
      let answer!: (value: AgentConnection) => void;
      vi.spyOn(gateway.agents, 'setPermissions').mockImplementationOnce(() => new Promise((resolve) => { answer = resolve; }));

      const saving = store.setPermission(claude.id, 'tasks.read', true);
      expect(store.statusOf(claude.id)).toBe('Saving…');
      answer({ ...claude, permissions: ['projects.read', 'tasks.read'] });
      await saving;
      expect(store.statusOf(claude.id)).toBe('Saved. Claude’s next call uses it.');
      vi.advanceTimersByTime(TOAST_DISMISS_MS - 1);
      expect(store.statusOf(claude.id)).toBe('Saved. Claude’s next call uses it.');
      vi.advanceTimersByTime(1);
      expect(store.statusOf(claude.id)).toBe('');
    });

    it('keeps today’s per-card failure and clears Saving… on a refusal', async () => {
      const { store } = setup({ agentConnections: [claude], failOn: { 'agents.setPermissions': new GatewayError('internal_error', 500, 'boom') } });
      await store.load();
      expect(await store.setPermission(claude.id, 'tasks.read', true)).toBe(false);
      // Slice 85.2 R21: the code beside the reason, so the card can say a refusal was refused.
      expect(store.permissionFailures().get(claude.id)).toEqual({ permission: 'tasks.read', reason: 'boom', code: 'internal_error' });
      expect(store.statusOf(claude.id)).toBe('');
    });
  });
});
