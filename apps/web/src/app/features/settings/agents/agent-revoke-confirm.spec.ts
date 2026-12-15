import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GatewayError } from '../../../core/gateway/gateway-error';
import { AgentRevokeConfirm } from './agent-revoke-confirm';

const originals = ['showModal', 'close'].map((key) => ({ key, descriptor: Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, key) }));
afterEach(() => {
  TestBed.resetTestingModule();
  document.body.replaceChildren();
  for (const { key, descriptor } of originals) {
    if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, key, descriptor);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, key);
  }
});
beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.setAttribute('open', ''); } });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value() { this.removeAttribute('open'); } });
});

const render = async (revoke: () => Promise<void> = vi.fn(async () => undefined)) => {
  TestBed.configureTestingModule({});
  const opener = document.createElement('button');
  document.body.append(opener);
  opener.focus();
  const fixture = TestBed.createComponent(AgentRevokeConfirm);
  document.body.append(fixture.nativeElement);
  fixture.componentRef.setInput('name', 'Cursor');
  fixture.componentRef.setInput('opener', opener);
  fixture.componentRef.setInput('revoke', revoke);
  const closed = vi.fn();
  fixture.componentInstance.closed.subscribe(closed);
  fixture.detectChanges();
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const settle = async () => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
  return { fixture, element, opener, revoke, closed, settle };
};
const confirm = (element: HTMLElement) => element.querySelector<HTMLElement>('[data-agent-revoke-confirm-yes]')!;

describe('AgentRevokeConfirm (Slice 83 R3)', () => {
  it('names the connection, says it can’t be undone, and ends with Cancel then Revoke', async () => {
    const { element } = await render();

    expect(element.querySelector('h2')?.textContent?.trim()).toBe('Revoke “Cursor”?');
    expect(element.textContent).toContain('Cursor’s next call is refused, and none of its permissions apply. This can’t be undone: to let it back in, connect it again as a new agent.');
    const buttons = [...element.querySelectorAll('.lift__actions button')];
    expect(buttons.map((button) => button.textContent?.trim())).toEqual(['Cancel', 'Revoke']);
    expect(buttons[1]?.classList).toContain('button--danger');
  });

  it('Cancel and Escape close without a write, focus back on the opener', async () => {
    const first = await render();
    first.element.querySelector<HTMLElement>('[data-agent-revoke-cancel]')!.click();
    expect(first.closed).toHaveBeenCalledWith(false);
    expect(first.revoke).not.toHaveBeenCalled();
    expect(document.activeElement).toBe(first.opener);
    TestBed.resetTestingModule();

    const second = await render();
    second.element.querySelector('dialog')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(second.closed).toHaveBeenCalledWith(false);
    expect(second.revoke).not.toHaveBeenCalled();
  });

  it('says Revoking… with aria-disabled while it writes, and writes once', async () => {
    let finish: () => void = () => undefined;
    const revoke = vi.fn(() => new Promise<void>((resolve) => (finish = resolve)));
    const { element, closed, settle } = await render(revoke);

    confirm(element).click();
    TestBed.tick();
    expect(confirm(element).textContent?.trim()).toBe('Revoking…');
    expect(confirm(element).getAttribute('aria-disabled')).toBe('true');
    confirm(element).click();
    expect(revoke).toHaveBeenCalledOnce();

    finish();
    await settle();
    expect(closed).toHaveBeenCalledWith(true);
  });

  it('keeps a failure in the dialog with Try again, and no write is made until it is pressed', async () => {
    const revoke = vi.fn<() => Promise<void>>().mockRejectedValueOnce(new GatewayError('internal_error', 500, 'boom')).mockResolvedValueOnce(undefined);
    const { element, closed, settle } = await render(revoke);

    confirm(element).click();
    await settle();

    expect(element.querySelector('dialog')?.hasAttribute('open')).toBe(true);
    expect(closed).not.toHaveBeenCalled();
    expect(element.querySelector('[data-agent-revoke-error] [data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t revoke Cursor. Try again.');
    expect(element.querySelector('[data-agent-revoke-error] details')?.textContent).toContain('boom');
    expect(confirm(element).textContent?.trim()).toBe('Try again');

    confirm(element).click();
    await settle();
    expect(revoke).toHaveBeenCalledTimes(2);
    expect(closed).toHaveBeenCalledWith(true);
  });

  // Slice 85.2 R21: a refusal would be refused again, so the committing button goes and Cancel closes.
  it('after a refused revoke, says it was refused and leaves Cancel as the only button, focused', async () => {
    const revoke = vi.fn<() => Promise<void>>().mockRejectedValue(new GatewayError('permission_denied', 403, 'not the owner'));
    const { element, closed, settle } = await render(revoke);

    confirm(element).focus();
    confirm(element).click();
    await settle();

    expect(element.querySelector('[data-agent-revoke-error] [data-failure-sentence]')?.textContent?.trim())
      .toBe('Couldn’t revoke Cursor. You don’t have permission for this, so trying again won’t change it.');
    expect([...element.querySelectorAll('.lift__actions button')].map((button) => button.textContent?.trim())).toEqual(['Cancel']);
    expect(document.activeElement).toBe(element.querySelector('[data-agent-revoke-cancel]'));
    element.querySelector<HTMLElement>('[data-agent-revoke-cancel]')!.click();
    expect(closed).toHaveBeenCalledWith(false);
    expect(revoke).toHaveBeenCalledOnce();
  });
});
