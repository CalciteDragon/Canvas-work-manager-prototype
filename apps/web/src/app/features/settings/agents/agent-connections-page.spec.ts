import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AgentConnectionSchema, type AgentConnection } from '@cwm/contracts';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { GatewayError } from '../../../core/gateway/gateway-error';
import { FakeWorkManagerGateway } from '../../../core/gateway/testing/fake-gateway';
import { WORK_MANAGER_GATEWAY } from '../../../core/gateway/work-manager-gateway';
import { AgentConnectionsPage } from './agent-connections-page';

const connection = (overrides: Record<string, unknown> = {}): AgentConnection =>
  AgentConnectionSchema.parse({
    id: 'agent-claude',
    userId: 'user-demo',
    name: 'Claude',
    permissions: ['projects.read', 'tasks.read', 'tasks.write'],
    revoked: false,
    createdAt: '2026-08-01T16:00:00.000Z',
    ...overrides,
  });

const render = async (gateway = new FakeWorkManagerGateway({ agentConnections: [connection()] })) => {
  TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: WORK_MANAGER_GATEWAY, useValue: gateway }] });
  const fixture = TestBed.createComponent(AgentConnectionsPage);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, gateway };
};

const boxes = (fixture: Awaited<ReturnType<typeof render>>['fixture']): HTMLInputElement[] =>
  [...fixture.nativeElement.querySelectorAll('[data-agent-permission]')] as HTMLInputElement[];

const box = (fixture: Awaited<ReturnType<typeof render>>['fixture'], permission: string): HTMLInputElement =>
  fixture.nativeElement.querySelector(`[data-permission="${permission}"]`) as HTMLInputElement;

const text = (fixture: Awaited<ReturnType<typeof render>>['fixture'], selector: string): string =>
  (fixture.nativeElement.querySelector(selector) as HTMLElement | null)?.textContent?.trim() ?? '';

const originals = ['showModal', 'close'].map((key) => ({ key, descriptor: Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, key) }));
beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.setAttribute('open', ''); } });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value() { this.removeAttribute('open'); } });
});
afterEach(() => {
  TestBed.resetTestingModule();
  document.body.replaceChildren();
  for (const { key, descriptor } of originals) {
    if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, key, descriptor);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, key);
  }
});

describe('AgentConnectionsPage (§53)', () => {
  // Slice 81 (L7-010): a Settings child says where it is, with the way back.
  it('draws "Settings › AI & Agents" above its heading', async () => {
    const { fixture } = await render();
    const nav = (fixture.nativeElement as HTMLElement).querySelector('nav[aria-label="Breadcrumb"]')!;
    expect(nav.querySelector('a')?.textContent?.trim()).toBe('Settings');
    expect(nav.querySelector('a')?.getAttribute('href')).toBe('/settings');
    expect(nav.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('AI & Agents');
    expect(nav.compareDocumentPosition(fixture.nativeElement.querySelector('h1')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Slice 72 (W3-017): Revoke says which agent it revokes, and each agent's boxes are one group.
  it('names Revoke by its agent and groups the permissions under the agent', async () => {
    const { fixture } = await render(new FakeWorkManagerGateway({ agentConnections: [connection(), connection({ id: 'agent-codex', name: 'Codex' })] }));
    const cards = [...fixture.nativeElement.querySelectorAll('[data-agent-connection]')] as HTMLElement[];

    expect(cards.map((card) => card.querySelector('[data-agent-revoke]')?.getAttribute('aria-label'))).toEqual(['Revoke Claude', 'Revoke Codex']);
    for (const [index, name] of ['Claude', 'Codex'].entries()) {
      const fieldset = cards[index]!.querySelector('fieldset');
      expect(fieldset?.querySelector('legend')?.textContent).toContain(name);
      expect(fieldset?.querySelectorAll('[data-agent-permission]').length).toBeGreaterThan(0);
      expect(cards[index]!.querySelectorAll('[data-agent-permission]').length).toBe(fieldset?.querySelectorAll('[data-agent-permission]').length);
    }
  });

  it('renders a card per connection with the grid checked to match the grant', async () => {
    const { fixture } = await render();

    expect(fixture.nativeElement.querySelectorAll('[data-agent-connection]')).toHaveLength(1);
    // All eight of `AgentPermissionSchema`, not §53's five: a grid that hid three grants the
    // connection actually holds would be a permission UI that lies.
    expect(boxes(fixture)).toHaveLength(8);
    expect(box(fixture, 'tasks.write').checked).toBe(true);
    expect(box(fixture, 'projects.write').checked).toBe(false);
  });

  /**
   * The slice's *Done when*, at the component boundary: what leaves the page when the box
   * is unticked is the whole reduced grant.
   */
  it('sends the entire remaining permission set when Modify tasks is unticked', async () => {
    const { fixture, gateway } = await render();

    box(fixture, 'tasks.write').click();
    await fixture.whenStable();

    expect(gateway.calls.at(-1)).toEqual({
      method: 'agents.setPermissions',
      argument: { id: 'agent-claude', permissions: ['projects.read', 'tasks.read'] },
    });
  });

  it('sends the widened set when a box is ticked on', async () => {
    const { fixture, gateway } = await render();

    box(fixture, 'reflections.write').click();
    await fixture.whenStable();

    expect(gateway.calls.at(-1)).toMatchObject({
      argument: { permissions: ['projects.read', 'tasks.read', 'tasks.write', 'reflections.write'] },
    });
  });

  // Slice 83 R3, R4: Revoke confirms first, and a revoked card draws no grant.
  it('revokes only once confirmed, then draws the revoked card and focuses its heading', async () => {
    const { fixture, gateway } = await render();
    document.body.append(fixture.nativeElement);
    const host = fixture.nativeElement as HTMLElement;

    host.querySelector<HTMLButtonElement>('[data-agent-revoke]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(gateway.calls.some((call) => call.method === 'agents.revoke')).toBe(false);
    expect(host.querySelector('[data-agent-revoke-confirm] h2')?.textContent?.trim()).toBe('Revoke “Claude”?');

    host.querySelector<HTMLElement>('[data-agent-revoke-confirm-yes]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(gateway.calls.at(-1)).toEqual({ method: 'agents.revoke', argument: 'agent-claude' });
    expect(host.querySelector('[data-agent-revoke-confirm]')).toBeNull();
    expect(text(fixture, '[data-agent-revoked]')).toBe('Revoked');
    expect(document.activeElement).toBe(host.querySelector('[data-agent-connection] h2'));
    // Slice 84 R8: the sentence once, in the status line; the static sentence waits for a reload.
    expect(text(fixture, '[data-agent-connection] [data-agent-status]')).toBe('It can’t make calls, and none of its permissions apply.');
    expect(host.querySelector('[data-agent-connection] [data-agent-revoked-sentence]')).toBeNull();
    expect(host.querySelector('[data-agent-connection]')!.textContent!.match(/Revoked/g)).toHaveLength(1);
    expect(host.querySelector('[data-agent-connection]')!.textContent!.match(/can’t make calls/g)).toHaveLength(1);
  });

  it('draws a revoked card with the pill and one sentence, and no checkbox, Revoke or Connection setup', async () => {
    const { fixture } = await render(new FakeWorkManagerGateway({ agentConnections: [connection({ revoked: true, name: 'Retired assistant' })] }));
    const card = (fixture.nativeElement as HTMLElement).querySelector('[data-agent-connection]')!;

    expect(card.querySelector('[data-agent-revoked]')?.textContent?.trim()).toBe('Revoked');
    expect(card.querySelector('[data-agent-revoked-sentence]')?.textContent?.trim()).toBe('It can’t make calls, and none of its permissions apply.');
    // Slice 85.2 C3 (L4-012): the pill says Revoked once; the sentence after it does not repeat it.
    expect(card.textContent!.match(/Revoked/g)).toHaveLength(1);
    expect(card.querySelectorAll('input[type="checkbox"]')).toHaveLength(0);
    expect(card.querySelector('[data-agent-revoke]')).toBeNull();
    expect(card.querySelector('[data-agent-setup-open]')).toBeNull();
    expect(card.querySelector('[data-agent-last-used]')).not.toBeNull();
  });

  it('says how long ago the connection was used, and says when it never was', async () => {
    const fourMinutesAgo = new Date(Date.now() - 4 * 60_000).toISOString();
    const { fixture } = await render(
      new FakeWorkManagerGateway({
        agentConnections: [
          connection({ lastUsedAt: fourMinutesAgo }),
          connection({ id: 'agent-cursor', name: 'Cursor', lastUsedAt: undefined }),
        ],
      }),
    );

    const labels = [...fixture.nativeElement.querySelectorAll('[data-agent-last-used]')].map((node) =>
      (node as HTMLElement).textContent?.trim(),
    );
    expect(labels).toEqual(['Last used: 4 minutes ago', 'Never used']);
  });

  /** §53 writes the label out in words, so the words have to be right. */
  it('says "1 minute ago", not "1 minutes ago"', async () => {
    const { fixture } = await render(
      new FakeWorkManagerGateway({
        agentConnections: [
          connection({ lastUsedAt: new Date(Date.now() - 90_000).toISOString() }),
          connection({ id: 'agent-cursor', name: 'Cursor', lastUsedAt: new Date(Date.now() - 25 * 3_600_000).toISOString() }),
        ],
      }),
    );

    const labels = [...fixture.nativeElement.querySelectorAll('[data-agent-last-used]')].map((node) =>
      (node as HTMLElement).textContent?.trim(),
    );
    expect(labels).toEqual(['Last used: 1 minute ago', 'Last used: 1 day ago']);
  });

  // Slice 75 (L4-005): a refused change is said in that connection's card, naming the permission
  // and the connection, beside the box that moved back. The page alert is for a failed load only.
  it('says a refused change in that connection’s card, linked from the box, and puts the box back', async () => {
    const { fixture, gateway } = await render(
      new FakeWorkManagerGateway({
        agentConnections: [connection(), connection({ id: 'agent-cursor', name: 'Cursor' })],
        failOn: {
          'agents.setPermissions': new GatewayError('permission_denied', 403, 'agent connections can only be managed by the person who owns them'),
        },
      }),
    );
    const cursor = fixture.nativeElement.querySelector('[data-connection-id="agent-cursor"]') as HTMLElement;
    const claude = fixture.nativeElement.querySelector('[data-connection-id="agent-claude"]') as HTMLElement;
    const cursorBox = cursor.querySelector('[data-permission="tasks.write"]') as HTMLInputElement;

    cursorBox.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const message = cursor.querySelector<HTMLElement>('[data-agent-permission-error] [data-failure-sentence]')!;
    // Slice 85.2 R21: a permission refusal says it was refused, and why.
    expect(message.textContent?.trim()).toBe('Couldn’t change Modify tasks for Cursor. You don’t have permission for this, so trying again won’t change it.');
    expect(message.getAttribute('role')).toBe('alert');
    expect(cursorBox.getAttribute('aria-describedby')).toBe(message.id);
    // Slice 78: the reason waits behind a closed Details, outside the box's description.
    const details = cursor.querySelector<HTMLDetailsElement>('[data-agent-permission-error] details')!;
    expect(details.open).toBe(false);
    expect(details.textContent).toContain('agent connections can only be managed by the person who owns them');
    expect(claude.querySelector('[data-agent-permission-error]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-agents-error]')).toBeNull();
    // The grant on screen is still the one in force — the refused change was not applied
    // optimistically.
    expect(cursorBox.checked).toBe(true);

    gateway.options.failOn = {};
    cursorBox.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(cursor.querySelector('[data-agent-permission-error]')).toBeNull();
    expect(cursorBox.hasAttribute('aria-describedby')).toBe(false);
  });

  // Slice 83 R6.1, R6.2 (Slice 88 adds the fifth): five labelled groups with the old checkbox names, and the new intro.
  it('draws the grant as five groups with the existing checkbox names, and the intro says what the page is for', async () => {
    const { fixture } = await render();
    const card = (fixture.nativeElement as HTMLElement).querySelector('[data-agent-connection]')!;

    expect([...card.querySelectorAll('[data-agent-permission-group] .permission-groups__name')].map((name) => name.textContent?.trim()))
      .toEqual(['Projects', 'Tasks', 'Reflections', 'Workspace overview', 'Daily digest']);
    expect([...card.querySelectorAll('[data-agent-permission]')].map((input) => input.getAttribute('aria-label')))
      .toEqual(['Read projects', 'Modify projects', 'Read tasks', 'Modify tasks', 'Read reflections', 'Modify reflections', 'Read workspace overview', 'Write daily digest']);
    expect(card.querySelector('fieldset legend')?.textContent).toContain('Claude');
    expect(text(fixture, '.agents__intro')).toBe('Connect an agent and choose what it may do. Changes take effect on its next call, with nothing to restart.');
  });

  // Slice 85.2 C3 (L6-034, W4-011, L3-019): the grant's words, and what Modify tasks alone allows.
  it('names the overview grant plainly and Reflections’ write as Modify', async () => {
    const { fixture } = await render();
    const card = (fixture.nativeElement as HTMLElement).querySelector('[data-agent-connection]')!;

    expect(card.querySelector('.permission-groups__note')?.textContent?.trim()).toBe('Lets the agent read summaries of every project and task, not just counts.');
    const reflections = [...card.querySelectorAll('[data-agent-permission-group]')].find((group) => group.textContent?.includes('Reflections'))!;
    expect([...reflections.querySelectorAll('.permission-groups__option')].map((option) => option.textContent?.trim())).toEqual(['Read', 'Modify']);
  });

  it('says what Modify tasks allows without Read tasks, and nothing when Read tasks is held', async () => {
    const { fixture } = await render(new FakeWorkManagerGateway({
      agentConnections: [connection(), connection({ id: 'agent-cursor', name: 'Cursor', permissions: ['projects.read', 'tasks.write'] })],
    }));
    const [claude, cursor] = [...(fixture.nativeElement as HTMLElement).querySelectorAll('[data-agent-connection]')];

    expect(claude!.querySelector('[data-agent-tasks-without-read]')).toBeNull();
    expect(cursor!.querySelector('[data-agent-tasks-without-read]')?.textContent?.trim())
      .toBe('Without Read tasks it can add tasks and change one whose id it has, but it can’t list or look up tasks.');
  });

  // Slice 83 R5.2: busy is per card, and a saving card's boxes keep focus and do not move.
  it('marks only the saving card aria-disabled, holds its boxes still, and lets another card write', async () => {
    let answer!: (value: AgentConnection) => void;
    const gateway = new FakeWorkManagerGateway({ agentConnections: [connection(), connection({ id: 'agent-cursor', name: 'Cursor' })] });
    const { fixture } = await render(gateway);
    document.body.append(fixture.nativeElement);
    const original = gateway.agents.setPermissions;
    let first = true;
    gateway.agents.setPermissions = (id, permissions) => {
      if (first) { first = false; gateway.calls.push({ method: 'agents.setPermissions', argument: { id, permissions } }); return new Promise((resolve) => { answer = resolve; }); }
      return original(id, permissions);
    };
    const claude = (fixture.nativeElement as HTMLElement).querySelector('[data-connection-id="agent-claude"]')!;
    const cursor = (fixture.nativeElement as HTMLElement).querySelector('[data-connection-id="agent-cursor"]')!;
    const claudeBox = claude.querySelector<HTMLInputElement>('[data-permission="projects.write"]')!;

    claudeBox.focus();
    claudeBox.click();
    fixture.detectChanges();
    expect(claude.querySelector('[data-agent-status]')?.textContent?.trim()).toBe('Saving…');
    const other = claude.querySelector<HTMLInputElement>('[data-permission="reflections.write"]')!;
    expect(other.getAttribute('aria-disabled')).toBe('true');
    expect(other.disabled).toBe(false);
    expect(document.activeElement).toBe(claudeBox);
    other.click();
    expect(other.checked).toBe(false);
    expect(gateway.calls.filter((call) => call.method === 'agents.setPermissions')).toHaveLength(1);
    // The saving card's buttons wait too (R5.2), and pressing them opens nothing; Cursor's do not.
    for (const selector of ['[data-agent-revoke]', '[data-agent-setup-open]']) {
      expect(claude.querySelector(selector)?.getAttribute('aria-disabled')).toBe('true');
      expect(cursor.querySelector(selector)?.getAttribute('aria-disabled')).toBeNull();
      claude.querySelector<HTMLButtonElement>(selector)!.click();
      fixture.detectChanges();
    }
    expect(document.querySelector('[data-agent-revoke-confirm], [data-agent-connect-dialog]')).toBeNull();

    const cursorBox = cursor.querySelector<HTMLInputElement>('[data-permission="reflections.write"]')!;
    expect(cursorBox.getAttribute('aria-disabled')).toBeNull();
    cursorBox.click();
    await Promise.resolve();
    expect(gateway.calls.filter((call) => call.method === 'agents.setPermissions')).toHaveLength(2);

    answer(connection({ permissions: ['projects.read', 'projects.write', 'tasks.read', 'tasks.write'] }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(claude.querySelector('[data-agent-status]')?.textContent?.trim()).toBe('Saved. Claude’s next call uses it.');
  });

  // Slice 83 R6.3 (Open question 5 (b)): product words, with Connect agent as the next step; no seed hint.
  it('says so when the workspace has no connections, in product words, beside Connect agent', async () => {
    const { fixture } = await render(new FakeWorkManagerGateway({ agentConnections: [] }));

    expect(text(fixture, '[data-agents-empty]')).toBe('No agent is connected to this workspace yet. Connect one to let it read or change your work.');
    expect(text(fixture, '[data-agents-empty]')).not.toContain('agent-heavy');
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-agent-connect]')).not.toBeNull();
  });

  it('reports a failed load in product words with Try again, instead of implying there are no connections (Slice 78)', async () => {
    const { fixture, gateway } = await render(
      new FakeWorkManagerGateway({ agentConnections: [connection()], failWith: new GatewayError('unreachable', 0, 'could not reach the prototype host') }),
    );
    const host = fixture.nativeElement as HTMLElement;

    expect(text(fixture, '[data-agents-error] [data-failure-sentence]')).toBe('Couldn’t reach your workspace, so your agent connections didn’t load.');
    expect(host.querySelector('[data-agents-error] [data-failure-sentence]')?.getAttribute('role')).toBe('alert');
    expect(host.querySelector('[data-agents-error] details')?.textContent).toContain('could not reach the prototype host');
    expect(host.querySelector('[data-agents-empty]')).toBeNull();
    expect(host.querySelector('[data-agents-pending]')).toBeNull();

    gateway.options.failWith = undefined;
    const tryAgain = host.querySelector<HTMLButtonElement>('[data-agents-error] [data-recovery]')!;
    expect(tryAgain.textContent?.trim()).toBe('Try again');
    tryAgain.click();
    fixture.detectChanges();
    expect(host.querySelector('[data-agents-error] [data-recovery]')?.getAttribute('aria-disabled')).toBe('true');
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.querySelector('[data-agents-error]')).toBeNull();
    expect(host.querySelectorAll('[data-agent-connection]')).toHaveLength(1);
  });

  // Slice 83 R3.3: a failed revoke stays in the dialog; the page has no Revoke alert any more.
  it('keeps a Revoke failure in the dialog, with no page-level alert, and keeps the list', async () => {
    const { fixture } = await render(
      new FakeWorkManagerGateway({ agentConnections: [connection()], failOn: { 'agents.revoke': new GatewayError('internal_error', 500, 'boom') } }),
    );
    document.body.append(fixture.nativeElement);
    const host = fixture.nativeElement as HTMLElement;
    host.querySelector<HTMLButtonElement>('[data-agent-revoke]')!.click();
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
    host.querySelector<HTMLElement>('[data-agent-revoke-confirm-yes]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(host.querySelector('[data-agent-revoke-confirm] [data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t revoke Claude. Try again.');
    expect(host.querySelector('[data-agents-revoke-error]')).toBeNull();
    expect([...host.querySelectorAll('[role="alert"]')].filter((alert) => !alert.closest('[data-agent-revoke-confirm]'))).toHaveLength(0);
    expect(host.querySelectorAll('[data-agent-connection]')).toHaveLength(1);
    expect(host.querySelector('[data-agent-revoked]')).toBeNull();
  });


  describe('Connect agent (Slice 83 R1.5)', () => {
    const settle = async (fixture: Awaited<ReturnType<typeof render>>['fixture']) => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
    const connectButton = (fixture: Awaited<ReturnType<typeof render>>['fixture']) =>
      [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('button')].find((button) => button.textContent?.trim() === 'Connect agent');

    it('offers Connect agent in the header, with connections and without', async () => {
      const withSome = await render();
      expect(connectButton(withSome.fixture)?.closest('header')).not.toBeNull();
      expect(connectButton(withSome.fixture)?.classList).toContain('button--primary');
      TestBed.resetTestingModule();

      const without = await render(new FakeWorkManagerGateway({ agentConnections: [] }));
      expect(connectButton(without.fixture)).toBeDefined();
    });

    it('opens the dialog, and Done puts focus on the new connection’s heading with its card in the list', async () => {
      const { fixture, gateway } = await render();
      document.body.append(fixture.nativeElement);
      connectButton(fixture)!.click();
      await settle(fixture);
      const host = fixture.nativeElement as HTMLElement;
      const name = host.querySelector<HTMLInputElement>('[data-agent-connect-name]')!;
      name.value = 'Zed';
      name.dispatchEvent(new Event('input'));
      host.querySelector<HTMLElement>('[data-agent-connect-submit]')!.click();
      await settle(fixture);
      expect(gateway.calls.some((call) => call.method === 'agents.connect')).toBe(true);
      expect([...host.querySelectorAll('[data-agent-connection] h2')].map((heading) => heading.textContent?.trim())).toEqual(['Claude', 'Zed']);

      host.querySelector<HTMLElement>('[data-agent-setup-done]')!.click();
      await settle(fixture);

      expect(host.querySelector('[data-agent-connect-dialog]')).toBeNull();
      const heading = host.querySelector('[data-connection-id="agent-fake2"] h2');
      expect(heading?.textContent?.trim()).toBe('Zed');
      expect(document.activeElement).toBe(heading);
    });

    it('Escape on the form closes the dialog with focus back on Connect agent', async () => {
      const { fixture, gateway } = await render();
      document.body.append(fixture.nativeElement);
      const opener = connectButton(fixture)!;
      opener.focus();
      opener.click();
      await settle(fixture);
      const host = fixture.nativeElement as HTMLElement;

      host.querySelector('dialog')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      await settle(fixture);

      expect(host.querySelector('[data-agent-connect-dialog]')).toBeNull();
      expect(document.activeElement).toBe(opener);
      expect(gateway.calls.some((call) => call.method === 'agents.connect')).toBe(false);
    });
  });

  describe('Connection setup (Slice 83 R2.2)', () => {
    const settle = async (fixture: Awaited<ReturnType<typeof render>>['fixture']) => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };

    it('offers Connection setup on each live card and none on a revoked one', async () => {
      const { fixture } = await render(new FakeWorkManagerGateway({ agentConnections: [connection(), connection({ id: 'agent-old', name: 'Retired assistant', revoked: true })] }));
      const host = fixture.nativeElement as HTMLElement;

      expect(host.querySelector('[data-connection-id="agent-claude"] [data-agent-setup-open]')?.textContent?.trim()).toBe('Connection setup');
      // Named by its agent, as Revoke is, so a list of the page's buttons tells the cards apart.
      expect(host.querySelector('[data-connection-id="agent-claude"] [data-agent-setup-open]')?.getAttribute('aria-label')).toBe('Connection setup for Claude');
      expect(host.querySelector('[data-connection-id="agent-old"] [data-agent-setup-open]')).toBeNull();
    });

    it('opens the setup for that connection, and closing it focuses that card’s Connection setup', async () => {
      const { fixture, gateway } = await render();
      document.body.append(fixture.nativeElement);
      const host = fixture.nativeElement as HTMLElement;
      const open = host.querySelector<HTMLButtonElement>('[data-connection-id="agent-claude"] [data-agent-setup-open]')!;
      open.focus();
      open.click();
      await settle(fixture);

      expect(gateway.calls.find((call) => call.method === 'agents.setup')?.argument).toBe('agent-claude');
      expect(host.querySelector('[data-agent-connect-dialog] h2')?.textContent?.trim()).toBe('Set up Claude');
      host.querySelector<HTMLElement>('[data-agent-setup-done]')!.click();
      await settle(fixture);

      expect(host.querySelector('[data-agent-connect-dialog]')).toBeNull();
      expect(document.activeElement).toBe(open);
    });
  });
});
