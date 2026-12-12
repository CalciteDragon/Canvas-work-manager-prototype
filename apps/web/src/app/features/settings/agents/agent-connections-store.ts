import { DestroyRef, Injectable, PendingTasks, inject, signal } from '@angular/core';
import type { AgentConnection, AgentConnectionId, AgentConnectionSetup, AgentPermission, CreateAgentConnectionInput } from '@cwm/contracts';
import { WORK_MANAGER_GATEWAY } from '../../../core/gateway/work-manager-gateway';
import { failureCode, readFailure, type Failure } from '../../../shared/feedback/failure';
import { TOAST_DISMISS_MS } from '../../../shared/feedback/toast';
const messageOf = (e: unknown) => e instanceof Error ? e.message : String(e);
/**
 * What a revoked card says, once, after its Revoked pill (Slice 85.2 C3, L4-012): announced in its status
 * line after Revoke, drawn statically on load (Slice 84 R8).
 */
export const REVOKED_SENTENCE = 'It can’t make calls, and none of its permissions apply.';

/** §53's page state. Component-scoped (§20) — it belongs to the page, not the app. */
@Injectable()
export class AgentConnectionsStore {
  private readonly gateway = inject(WORK_MANAGER_GATEWAY); private readonly pendingTasks = inject(PendingTasks);
  private readonly itemsState = signal<AgentConnection[]>([]); private readonly loadingState = signal(false); private readonly errorState = signal<Failure | null>(null); private readonly busyState = signal<ReadonlySet<AgentConnectionId>>(new Set());
  /**
   * A refused permission change, per connection, said in that connection's card (Slice 75, L4-005).
   * The code stays beside the reason, so the card can say a refusal was refused (Slice 85.2 R21).
   */
  private readonly permissionFailuresState = signal<ReadonlyMap<AgentConnectionId, { permission: AgentPermission; reason: string; code: string | null }>>(new Map());
  readonly permissionFailures = this.permissionFailuresState.asReadonly();
  readonly connections = this.itemsState.asReadonly(); readonly loading = this.loadingState.asReadonly();

  /**
   * Busy is per connection (Slice 83 R5.2): while one card writes, only its boxes and buttons wait,
   * and other cards stay operable. The whole-set write stays race-free because a card never has two out.
   */
  isBusy(id: AgentConnectionId): boolean {
    return this.busyState().has(id);
  }
  private readonly savedTimers = new Map<AgentConnectionId, ReturnType<typeof setTimeout>>();


  /**
   * The list read's failure (Slice 78), kept apart from Revoke's. A failure stays on screen while
   * Try again re-reads, its button busy on `loading()`, until a read answers.
   */
  readonly error = this.errorState.asReadonly();
  /**
   * Each card's `role="status"` line (Slice 83): "Saving…" while a grant is written, then "Saved.
   * X’s next call uses it." for the toast's dismiss time (R5.1), and "Revoked. X can’t make calls any
   * more." after a revoke. A failed revoke is said in its confirmation dialog, never on the page (R3.3).
   */
  private readonly statusState = signal<ReadonlyMap<AgentConnectionId, string>>(new Map());
  statusOf(id: AgentConnectionId): string {
    return this.statusState().get(id) ?? '';
  }

  constructor() {
    inject(DestroyRef).onDestroy(() => { for (const timer of this.savedTimers.values()) clearTimeout(timer); });
  }

  async load() { this.loadingState.set(true); const settled = this.pendingTasks.add(); try { this.itemsState.set(await this.gateway.agents.list()); this.errorState.set(null); } catch (e) { this.errorState.set(readFailure(e, 'your agent connections')); } finally { settled(); this.loadingState.set(false); } }

  /**
   * Slice 83 (R1.5): makes a connection and puts its card in the list behind the dialog. A failure
   * reaches the caller, the Connect dialog, which says it beside its field or inside itself.
   */
  async connect(input: CreateAgentConnectionInput): Promise<AgentConnectionSetup> {
    const settled = this.pendingTasks.add();
    try {
      const setup = await this.gateway.agents.connect(input);
      this.itemsState.update((connections) => [...connections, setup.connection]);
      return setup;
    } finally { settled(); }
  }

  /** Slice 83 (R2.2): a live connection's setup again; a failure reaches the dialog, which offers Try again. */
  setup(id: AgentConnectionId): Promise<AgentConnectionSetup> {
    return this.gateway.agents.setup(id);
  }

  /**
   * §53's grid sends the **whole** grant, not the box that moved: the array is the
   * statement of what the connection may do, and two boxes clicked in quick succession
   * would otherwise race each other into different final answers.
   */
  async setPermission(id: AgentConnectionId, permission: AgentPermission, granted: boolean): Promise<boolean> {
    const current = this.itemsState().find((connection) => connection.id === id);
    if (current === undefined) return false;
    const permissions = granted
      ? [...current.permissions, permission]
      : current.permissions.filter((held) => held !== permission);
    return this.write(id, () => this.gateway.agents.setPermissions(id, permissions), (reason, code) =>
      this.permissionFailuresState.update((failures) => new Map(failures).set(id, { permission, reason, code })));
  }

  /** Revokes once confirmed (Slice 83 R3); a failure reaches the confirmation dialog, which keeps it. */
  async revoke(id: AgentConnectionId): Promise<void> {
    const settled = this.pendingTasks.add();
    try {
      const updated = await this.gateway.agents.revoke(id);
      this.itemsState.update((connections) => connections.map((connection) => connection.id === id ? updated : connection));
      // Slice 84 R8: the revoked card's own sentence, so one sentence shows before and after a reload.
      this.setStatus(id, REVOKED_SENTENCE);
    } finally { settled(); }
  }

  /** A permission write; its failure is said in that connection's card. */
  private async write(id: AgentConnectionId, operation: () => Promise<AgentConnection>, failed: (reason: string, code: string | null) => void): Promise<boolean> {
    if (this.busyState().has(id)) return false;
    this.busyState.update((busy) => new Set(busy).add(id));
    this.setStatus(id, 'Saving…');
    if (this.permissionFailuresState().has(id)) this.permissionFailuresState.update((failures) => { const next = new Map(failures); next.delete(id); return next; });
    const settled = this.pendingTasks.add();
    try {
      const updated = await operation();
      // Replaced with what the host answered, not with what was asked for: the domain may
      // have refused part of it, and §53 promises the grid shows the grant that is in force.
      this.itemsState.update((connections) => connections.map((connection) => connection.id === id ? updated : connection));
      this.setStatus(id, `Saved. ${updated.name}’s next call uses it.`);
      this.savedTimers.set(id, setTimeout(() => { this.savedTimers.delete(id); this.setStatus(id, ''); }, TOAST_DISMISS_MS));
      return true;
    } catch (e) { this.setStatus(id, ''); failed(messageOf(e), failureCode(e)); return false; } finally {
      settled();
      this.busyState.update((busy) => { const next = new Set(busy); next.delete(id); return next; });
    }
  }

  private setStatus(id: AgentConnectionId, text: string): void {
    const timer = this.savedTimers.get(id);
    if (timer !== undefined) { clearTimeout(timer); this.savedTimers.delete(id); }
    this.statusState.update((statuses) => { const next = new Map(statuses); if (text === '') next.delete(id); else next.set(id, text); return next; });
  }
}
