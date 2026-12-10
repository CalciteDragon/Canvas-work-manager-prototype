import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { guardLightDismiss } from './dismiss-guard';

let lift: HTMLElement;
let opener: HTMLButtonElement;
let outside: HTMLButtonElement;
let release: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  lift = document.createElement('div');
  lift.id = 'menu-a';
  lift.innerHTML = '<button data-item>Item</button>';
  opener = document.createElement('button');
  opener.setAttribute('popovertarget', 'menu-a');
  outside = document.createElement('button');
  document.body.append(opener, lift, outside);
  release = guardLightDismiss(lift);
});

afterEach(() => {
  release();
  vi.useRealTimers();
  document.body.replaceChildren();
});

const press = (target: Element) => target.dispatchEvent(new Event('pointerdown', { bubbles: true }));
const close = () => lift.dispatchEvent(Object.assign(new Event('beforetoggle'), { newState: 'closed', oldState: 'open' }));
/** A pointer's click (`detail` 1); a keyboard activation's click has `detail` 0 (Slice 85.2 K1). */
const click = (target: Element, detail = 1) => {
  const event = new MouseEvent('click', { bubbles: true, cancelable: true, detail });
  target.dispatchEvent(event);
  return event.defaultPrevented;
};

describe('guardLightDismiss (85.1 F1)', () => {
  it('swallows the click of the press that dismissed the lift, once', () => {
    const acted = vi.fn();
    outside.addEventListener('click', acted);
    press(outside);
    close();
    expect(click(outside)).toBe(true);
    expect(acted).not.toHaveBeenCalled();
    expect(click(outside)).toBe(false);
    expect(acted).toHaveBeenCalledTimes(1);
  });

  it('installs nothing for Escape, an item or the opener', () => {
    close();
    expect(click(outside)).toBe(false);
    press(lift.querySelector('[data-item]')!);
    close();
    expect(click(outside)).toBe(false);
    press(opener);
    close();
    expect(click(opener)).toBe(false);
  });

  // web.spec.ts stays green untouched (the plan's "must stay green"): pressing another lift's opener
  // switches lifts in one press, as native popovers do, and prototype tooling is not beneath the product.
  it('lets a press on another lift\'s opener or on prototype tooling act', () => {
    const other = document.createElement('button');
    other.setAttribute('popovertarget', 'menu-b');
    const tool = document.createElement('aside');
    tool.setAttribute('data-light-dismiss-passes', '');
    tool.innerHTML = '<button data-tool>Tool</button>';
    document.body.append(other, tool);
    press(other);
    close();
    expect(click(other)).toBe(false);
    press(tool.querySelector('[data-tool]')!);
    close();
    expect(click(tool.querySelector('[data-tool]')!)).toBe(false);
  });

  it('lifts the guard on the next press or after 700 ms', () => {
    press(outside);
    close();
    press(outside);
    expect(click(outside)).toBe(false);
    press(outside);
    close();
    vi.advanceTimersByTime(701);
    expect(click(outside)).toBe(false);
  });

  it('ignores a press long before the lift closes, and opening', () => {
    press(outside);
    vi.advanceTimersByTime(701);
    close();
    expect(click(outside)).toBe(false);
    press(outside);
    lift.dispatchEvent(Object.assign(new Event('beforetoggle'), { newState: 'open', oldState: 'closed' }));
    expect(click(outside)).toBe(false);
  });

  it('still swallows the dismissing click when the lift is released before it arrives', () => {
    press(outside);
    close();
    release();
    expect(click(outside)).toBe(true);
    expect(click(outside)).toBe(false);
  });

  // Slice 85.2 K1: Enter or Space on a focused button within 700 ms of a tap outside goes through.
  it('lets a keyboard click (detail 0) through and stays armed for the pointer’s own click', () => {
    const acted = vi.fn();
    outside.addEventListener('click', acted);
    press(outside);
    close();

    expect(click(outside, 0)).toBe(false);
    expect(acted).toHaveBeenCalledTimes(1);
    expect(click(outside, 1)).toBe(true);
    expect(acted).toHaveBeenCalledTimes(1);
  });

  it('stops listening when released', () => {
    release();
    press(outside);
    close();
    expect(click(outside)).toBe(false);
  });
});
