import { TestBed } from '@angular/core/testing';
import type { AgentConnectionSetup, CreateAgentConnectionInput } from '@cwm/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GatewayError } from '../../../core/gateway/gateway-error';
import { AgentConnectDialog } from './agent-connect-dialog';

const originals = ['showModal', 'close'].map((key) => ({ key, descriptor: Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, key) }));
const clipboard = Object.getOwnPropertyDescriptor(navigator, 'clipboard');
afterEach(() => {
  TestBed.resetTestingModule();
  document.body.replaceChildren();
  for (const { key, descriptor } of originals) {
    if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, key, descriptor);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, key);
  }
  if (clipboard) Object.defineProperty(navigator, 'clipboard', clipboard);
  else Reflect.deleteProperty(navigator, 'clipboard');
});
beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.setAttribute('open', ''); } });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value() { this.removeAttribute('open'); } });
});

const setupFor = (input: CreateAgentConnectionInput): AgentConnectionSetup => ({
  connection: { id: 'agent-1a2b3c4d', userId: 'user-demo', name: input.name, permissions: input.permissions, revoked: false, createdAt: '2026-08-01T16:00:00.000Z' } as AgentConnectionSetup['connection'],
  mcpUrl: 'http://127.0.0.1:4359/mcp',
  auth: { kind: 'bearer', token: 'prototype-agent-1a2b3c4d' },
});

const render = async (connect = vi.fn(async (input: CreateAgentConnectionInput) => setupFor(input)), reopen: { name: string; load: () => Promise<AgentConnectionSetup> } | null = null) => {
  TestBed.configureTestingModule({});
  const opener = document.createElement('button');
  document.body.append(opener);
  opener.focus();
  const fixture = TestBed.createComponent(AgentConnectDialog);
  document.body.append(fixture.nativeElement);
  fixture.componentRef.setInput('opener', opener);
  fixture.componentRef.setInput('connect', connect);
  if (reopen) fixture.componentRef.setInput('reopen', reopen);
  const closed = vi.fn();
  fixture.componentInstance.closed.subscribe(closed);
  fixture.detectChanges();
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const settle = async () => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
  const name = () => element.querySelector<HTMLInputElement>('[data-agent-connect-name]')!;
  const type = async (value: string) => { name().value = value; name().dispatchEvent(new Event('input')); await settle(); };
  const submit = async () => { element.querySelector<HTMLElement>('[data-agent-connect-submit]')!.click(); await settle(); };
  const escape = async () => { element.querySelector('dialog')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); await settle(); };
  return { fixture, element, opener, connect, closed, name, type, submit, escape, settle };
};

describe('AgentConnectDialog (Slice 83 R1.5, R2.1)', () => {
  it('opens as "Connect an agent" with Name focused and the four reads checked', async () => {
    const { element, name } = await render();

    expect(element.querySelector('dialog')?.hasAttribute('open')).toBe(true);
    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Connect an agent');
    expect(document.activeElement).toBe(name());
    const checked = [...element.querySelectorAll<HTMLInputElement>('[data-agent-permission]')].filter((box) => box.checked).map((box) => box.dataset['permission']);
    expect(checked).toEqual(['projects.read', 'tasks.read', 'reflections.read', 'workspace.read']);
    expect(element.querySelectorAll('[data-agent-permission]')).toHaveLength(8);
    // Cancel, then the commit last (dialog actions end with the commit).
    expect([...element.querySelectorAll('.lift__actions button')].map((button) => button.textContent?.trim())).toEqual(['Cancel', 'Connect']);
  });

  it('says a blank name beside the field, keeps focus there and sends nothing', async () => {
    const { element, connect, name, type, submit } = await render();
    await type('   ');

    await submit();

    expect(connect).not.toHaveBeenCalled();
    const error = element.querySelector('[data-agent-connect-name-error]');
    expect(error?.textContent?.trim()).toBe('Give the agent a name.');
    expect(name().getAttribute('aria-invalid')).toBe('true');
    expect(name().getAttribute('aria-describedby')).toBe(error?.id);
    // Focus does not move (it is already on the field), so the refusal announces itself, as Add workstream's does.
    expect(error?.getAttribute('role')).toBe('alert');
    expect(document.activeElement).toBe(name());
  });

  it('sends the trimmed name and the ticked grants', async () => {
    const { element, connect, type, submit } = await render();
    await type(' Zed ');
    element.querySelector<HTMLInputElement>('[data-permission="tasks.write"]')!.click();

    await submit();

    expect(connect).toHaveBeenCalledWith({ name: 'Zed', permissions: ['projects.read', 'tasks.read', 'tasks.write', 'reflections.read', 'workspace.read'] });
  });

  // Slice 88: the digest grant is off by default and sent last, in the groups' order.
  it('sends Write daily digest when it is ticked', async () => {
    const { element, connect, type, submit } = await render();
    await type('Claude');
    const digest = element.querySelector<HTMLInputElement>('[data-permission="digest.write"]')!;
    expect(digest.checked).toBe(false);
    digest.click();

    await submit();

    expect(connect).toHaveBeenCalledWith({ name: 'Claude', permissions: ['projects.read', 'tasks.read', 'reflections.read', 'workspace.read', 'digest.write'] });
  });

  it('says a duplicate name beside the field and keeps the typed name', async () => {
    const connect = vi.fn(async () => { throw new GatewayError('rule_violation', 409, 'a connection called "Claude" already exists', { field: 'name', existingName: 'Claude' }); });
    const { element, name, type, submit } = await render(connect);
    await type('claude');

    await submit();

    expect(element.querySelector('[data-agent-connect-name-error]')?.textContent?.trim()).toBe('A connection called Claude already exists.');
    expect(name().value).toBe('claude');
    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Connect an agent');
    expect(document.activeElement).toBe(name());
  });

  it('says a refused name from the contract beside the field', async () => {
    const connect = vi.fn(async () => { throw new GatewayError('invalid_request', 400, 'name: too long'); });
    const { element, type, submit } = await render(connect);
    await type('Zed');

    await submit();

    expect(element.querySelector('[data-agent-connect-name-error]')?.textContent?.trim()).toBe('Give the agent a name of 60 characters or fewer.');
  });

  it('shows any other failure inside the dialog and keeps the form', async () => {
    const connect = vi.fn(async () => { throw new GatewayError('unreachable', 0, 'could not reach the prototype host'); });
    const { element, name, type, submit, closed } = await render(connect);
    await type('Zed');

    await submit();

    expect(element.querySelector('[data-agent-connect-error]')?.textContent).toContain('Couldn’t connect Zed. Try again.');
    expect(element.querySelector('[data-agent-connect-name-error]')).toBeNull();
    expect(name().value).toBe('Zed');
    expect(element.querySelector('dialog')?.hasAttribute('open')).toBe(true);
    expect(closed).not.toHaveBeenCalled();
  });

  it('says Connecting… with aria-disabled while the write is out', async () => {
    let finish: (setup: AgentConnectionSetup) => void = () => undefined;
    const connect = vi.fn(() => new Promise<AgentConnectionSetup>((resolve) => (finish = resolve)));
    const { element, type, settle } = await render(connect);
    await type('Zed');
    element.querySelector<HTMLElement>('[data-agent-connect-submit]')!.click();
    await Promise.resolve();
    TestBed.tick();

    const button = element.querySelector<HTMLElement>('[data-agent-connect-submit]')!;
    expect(button.textContent?.trim()).toBe('Connecting…');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    element.querySelector<HTMLElement>('[data-agent-connect-submit]')!.click();
    expect(connect).toHaveBeenCalledTimes(1);
    finish(setupFor({ name: 'Zed', permissions: [] }));
    await settle();
  });

  it('becomes "Set up Zed" with the token, the HTTP settings and the stdio line', async () => {
    const { element, type, submit } = await render();
    await type('Zed');

    await submit();

    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Set up Zed');
    expect(element.querySelector<HTMLInputElement>('[data-agent-setup-token]')?.value).toBe('prototype-agent-1a2b3c4d');
    expect(element.querySelector<HTMLInputElement>('[data-agent-setup-token]')?.readOnly).toBe(true);
    const http = element.querySelector('[data-agent-setup-http]')?.textContent ?? '';
    expect(http).toContain('http://127.0.0.1:4359/mcp');
    expect(http).toContain('Bearer prototype-agent-1a2b3c4d');
    expect(element.querySelector('[data-agent-setup-stdio]')?.textContent).toContain('CWM_MCP_TOKEN=prototype-agent-1a2b3c4d pnpm mcp:stdio');
    // Real use (Step 7): stdio is refused while the host owns the data file, reads included
    // (one writer per data file), so the note says so rather than naming writes only.
    expect(element.querySelector('.agent-connect__note')?.textContent?.trim()).toBe(
      'Stdio clients start the app themselves. Stop the running app first, or use the HTTP settings above.',
    );
    expect(element.textContent).toContain('This token only works on this computer, while the prototype runs.');
    expect([...element.querySelectorAll('.lift__actions button')].map((button) => button.textContent?.trim())).toEqual(['Done']);
  });

  it('shows a hosted connection’s address and the Claude Code line, with no token anywhere (Slice 87)', async () => {
    const hosted = (input: CreateAgentConnectionInput): AgentConnectionSetup => ({
      ...setupFor(input),
      mcpUrl: 'https://calva.example.com/mcp/c/agent-1a2b3c4d',
      auth: { kind: 'oauth' },
    });
    const { element, type, submit } = await render(vi.fn(async (input: CreateAgentConnectionInput) => hosted(input)));
    await type('Zed');

    await submit();

    expect(element.querySelector<HTMLInputElement>('[data-agent-setup-url]')?.value).toBe('https://calva.example.com/mcp/c/agent-1a2b3c4d');
    expect(document.activeElement).toBe(element.querySelector('[data-agent-setup-url]'));
    expect(element.querySelector('[data-agent-setup-claude]')?.textContent).toContain('Settings › Connectors › Add custom connector');
    expect(element.querySelector('[data-agent-setup-claude-code]')?.textContent).toBe(
      'claude mcp add --transport http zed https://calva.example.com/mcp/c/agent-1a2b3c4d',
    );
    expect(element.querySelector('[data-agent-setup-token], [data-agent-setup-http], [data-agent-setup-stdio]')).toBeNull();
    expect(element.textContent).not.toMatch(/token/i);
  });

  it('says Copied beside a copy, and says nothing when the clipboard refuses', async () => {
    const writeText = vi.fn(async () => undefined);
    Object.defineProperty(navigator, 'clipboard', { configurable: true, value: { writeText } });
    const { element, type, submit, settle } = await render();
    await type('Zed');
    await submit();

    element.querySelector<HTMLElement>('[data-agent-setup-copy="token"]')!.click();
    await settle();

    expect(writeText).toHaveBeenCalledWith('prototype-agent-1a2b3c4d');
    const status = element.querySelector('[data-agent-setup-copied="token"]');
    expect(status?.getAttribute('role')).toBe('status');
    expect(status?.textContent?.trim()).toBe('Copied');

    writeText.mockRejectedValueOnce(new Error('denied'));
    element.querySelector<HTMLElement>('[data-agent-setup-copy="http"]')!.click();
    await settle();
    expect(element.querySelector('[data-agent-setup-copied="http"]')?.textContent?.trim()).toBe('');
    expect(element.querySelector('[data-agent-setup-copied="token"]')?.textContent?.trim()).toBe('');
  });

  it('closes with nothing on Cancel and on Escape from the form, focus back on the opener', async () => {
    const first = await render();
    first.element.querySelector<HTMLElement>('[data-agent-connect-cancel]')!.click();
    expect(first.closed).toHaveBeenCalledWith(null);
    expect(document.activeElement).toBe(first.opener);
    TestBed.resetTestingModule();

    const second = await render();
    await second.escape();
    expect(second.closed).toHaveBeenCalledWith(null);
    expect(second.connect).not.toHaveBeenCalled();
  });

  it('closes with the new connection’s id on Done, and on Escape from the setup step', async () => {
    const first = await render();
    await first.type('Zed');
    await first.submit();
    first.element.querySelector<HTMLElement>('[data-agent-setup-done]')!.click();
    expect(first.closed).toHaveBeenCalledWith('agent-1a2b3c4d');
    TestBed.resetTestingModule();

    const second = await render();
    await second.type('Zed');
    await second.submit();
    await second.escape();
    expect(second.closed).toHaveBeenCalledWith('agent-1a2b3c4d');
  });

  it('moves focus to the token when the setup step opens, and keeps Escape there from closing the page’s lifts', async () => {
    const { element, type, submit, escape, closed } = await render();
    await type('Zed');
    await submit();
    expect(document.activeElement).toBe(element.querySelector('[data-agent-setup-token]'));

    const outer = vi.fn();
    document.addEventListener('keydown', outer);
    try {
      await escape();
    } finally { document.removeEventListener('keydown', outer); }
    expect(outer).not.toHaveBeenCalled();
    expect(closed).toHaveBeenCalledTimes(1);
  });

  it('ignores Escape and Cancel while the connect is out, so nothing made is lost', async () => {
    let finish!: (setup: AgentConnectionSetup) => void;
    const connect = vi.fn(() => new Promise<AgentConnectionSetup>((resolve) => { finish = resolve; }));
    const { element, type, closed, escape, settle } = await render(connect);
    await type('Zed');
    element.querySelector<HTMLElement>('[data-agent-connect-submit]')!.click();
    await escape();
    element.querySelector<HTMLElement>('[data-agent-connect-cancel]')!.click();
    expect(closed).not.toHaveBeenCalled();

    finish(setupFor({ name: 'Zed', permissions: [] }));
    await settle();
    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Set up Zed');
  });

  describe('reopened from a card (R2.2)', () => {
    const claude = (): AgentConnectionSetup => ({ ...setupFor({ name: 'Claude', permissions: ['tasks.read'] }), auth: { kind: 'bearer', token: 'prototype-user-a-readwrite' } });

    it('reads the setup and shows the same step, with nothing to connect', async () => {
      const load = vi.fn(async () => claude());
      const { element, connect, settle } = await render(undefined, { name: 'Claude', load });
      await settle();

      expect(load).toHaveBeenCalledOnce();
      expect(connect).not.toHaveBeenCalled();
      expect(element.querySelector('h2')?.textContent?.trim()).toBe('Set up Claude');
      expect(element.querySelector<HTMLInputElement>('[data-agent-setup-token]')?.value).toBe('prototype-user-a-readwrite');
      expect(document.activeElement).toBe(element.querySelector('[data-agent-setup-token]'));
    });

    it('says a failed read inside the dialog with Try again, which reads again', async () => {
      const load = vi.fn<() => Promise<AgentConnectionSetup>>()
        .mockRejectedValueOnce(new GatewayError('unreachable', 0, 'host offline'))
        .mockResolvedValueOnce(claude());
      const { element, settle } = await render(undefined, { name: 'Claude', load });
      await settle();

      expect(element.querySelector('h2')?.textContent?.trim()).toBe('Set up Claude');
      expect(element.querySelector('[data-agent-setup-error]')?.textContent).toContain('Couldn’t reach your workspace, so Claude’s setup didn’t load.');
      element.querySelector<HTMLElement>('[data-agent-setup-error] [data-recovery]')!.click();
      await settle();

      expect(load).toHaveBeenCalledTimes(2);
      expect(element.querySelector<HTMLInputElement>('[data-agent-setup-token]')?.value).toBe('prototype-user-a-readwrite');
    });

    it('Done, Escape and Cancel close it with nothing made and focus back on the opener', async () => {
      const first = await render(undefined, { name: 'Claude', load: async () => claude() });
      await first.settle();
      first.element.querySelector<HTMLElement>('[data-agent-setup-done]')!.click();
      expect(first.closed).toHaveBeenCalledWith(null);
      expect(document.activeElement).toBe(first.opener);
      TestBed.resetTestingModule();

      const second = await render(undefined, { name: 'Claude', load: async () => claude() });
      await second.settle();
      await second.escape();
      expect(second.closed).toHaveBeenCalledWith(null);
      expect(document.activeElement).toBe(second.opener);
      TestBed.resetTestingModule();

      const third = await render(undefined, { name: 'Claude', load: async () => { throw new GatewayError('unreachable', 0, 'offline'); } });
      await third.settle();
      third.element.querySelector<HTMLElement>('[data-agent-setup-cancel]')!.click();
      expect(third.closed).toHaveBeenCalledWith(null);
      expect(document.activeElement).toBe(third.opener);
    });
  });
});
