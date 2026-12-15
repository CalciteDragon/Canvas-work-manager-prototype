import { afterEach, describe, expect, it } from 'vitest';
import { tabStops, wrapTab } from './focus-wrap';

afterEach(() => document.body.replaceChildren());

/** A dialog surface like the create dialogs': a focusable section, a heading, then stops. */
function dialog(body: string): HTMLElement {
  const surface = document.createElement('section');
  surface.tabIndex = -1;
  surface.innerHTML = `<h2 tabindex="-1" data-heading>Add a shortcut</h2>${body}`;
  document.body.append(surface);
  return surface;
}

const tab = (shiftKey = false) => new KeyboardEvent('keydown', { key: 'Tab', shiftKey, cancelable: true });
const by = (root: HTMLElement, selector: string) => root.querySelector<HTMLElement>(selector)!;

const SOURCES = `
  <button data-first>Section</button>
  <button data-add-1>Add</button><details><summary data-preview-1>Preview</summary><p>One</p></details>
  <button data-add-2>Add</button><details><summary data-preview-2>Preview</summary><p>Two</p></details>
  <button data-last>Cancel</button>`;

describe('tabStops', () => {
  it('counts a summary as a stop and skips disabled, hidden, inert and closed-details content', () => {
    const root = dialog(`
      <button data-a>A</button>
      <button disabled>Off</button>
      <details><summary data-s>Preview</summary><button data-inside>Inside</button>
        <details open><summary data-nested>Nested</summary></details></details>
      <div hidden><button>Hidden</button></div>
      <div inert><button>Inert</button></div>
      <span tabindex="-1">Not a stop</span>
      <span tabindex="0" data-t>Stop</span>
      <a href="#x" data-link>Link</a>
      <input data-i /><select data-sel></select><textarea data-ta></textarea>`);
    expect(tabStops(root).map(e => e.dataset)).toEqual([
      by(root, '[data-a]').dataset, by(root, '[data-s]').dataset, by(root, '[data-t]').dataset,
      by(root, '[data-link]').dataset, by(root, '[data-i]').dataset, by(root, '[data-sel]').dataset, by(root, '[data-ta]').dataset,
    ]);
  });

  it('counts the content of an open details', () => {
    const root = dialog('<details open><summary data-s>Preview</summary><button data-inside>Inside</button></details>');
    expect(tabStops(root)).toEqual([by(root, '[data-s]'), by(root, '[data-inside]')]);
  });
});

describe('wrapTab', () => {
  it('leaves Tab and Shift+Tab from a middle summary to the browser', () => {
    const root = dialog(SOURCES);
    by(root, '[data-preview-1]').focus();
    const forward = tab();
    wrapTab(root, forward);
    expect(forward.defaultPrevented).toBe(false);
    const back = tab(true);
    wrapTab(root, back);
    expect(back.defaultPrevented).toBe(false);
  });

  it('wraps Tab on the last stop to the first, and Shift+Tab on the first to the last', () => {
    const root = dialog(SOURCES);
    by(root, '[data-last]').focus();
    const forward = tab();
    wrapTab(root, forward);
    expect(forward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(by(root, '[data-first]'));
    const back = tab(true);
    wrapTab(root, back);
    expect(back.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(by(root, '[data-last]'));
  });

  it('moves focus from the container or its leading heading to the first stop, or back to the last', () => {
    const root = dialog(SOURCES);
    for (const start of [root, by(root, '[data-heading]')]) {
      start.focus();
      const forward = tab();
      wrapTab(root, forward);
      expect(forward.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(by(root, '[data-first]'));
      start.focus();
      const back = tab(true);
      wrapTab(root, back);
      expect(back.defaultPrevented).toBe(true);
      expect(document.activeElement).toBe(by(root, '[data-last]'));
    }
  });

  it('moves focus from a non-stop between two stops to the next stop, or the previous', () => {
    const root = dialog(`<button data-a>A</button><p tabindex="-1" data-between>Text</p><button data-b>B</button>`);
    by(root, '[data-between]').focus();
    const forward = tab();
    wrapTab(root, forward);
    expect(forward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(by(root, '[data-b]'));
    by(root, '[data-between]').focus();
    const back = tab(true);
    wrapTab(root, back);
    expect(document.activeElement).toBe(by(root, '[data-a]'));
  });

  it('keeps the container focused when it has no stops', () => {
    const root = dialog('<button disabled>Cancel</button><button disabled>Create</button>');
    root.focus();
    const forward = tab();
    wrapTab(root, forward);
    expect(forward.defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(root);
  });

  it('ignores keys other than Tab', () => {
    const root = dialog(SOURCES);
    root.focus();
    const enter = new KeyboardEvent('keydown', { key: 'Enter', cancelable: true });
    wrapTab(root, enter);
    expect(enter.defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(root);
  });
});
