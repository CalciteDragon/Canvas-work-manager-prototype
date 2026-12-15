import { Component, signal, viewChild } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { DateField, PARTIAL_DATE_SENTENCE, parseDayFirst } from './date-field';

describe('parseDayFirst (Slice 85.2 R22)', () => {
  it.each([
    ['18 Sep 2026', '2026-09-18'],
    ['18 sep 2026', '2026-09-18'],
    ['18 September 2026', '2026-09-18'],
    ['18 Sept 2026', '2026-09-18'],
    ['18 9 2026', '2026-09-18'],
    ['18/9/2026', '2026-09-18'],
    ['18-09-2026', '2026-09-18'],
    ['18.9.2026', '2026-09-18'],
    ['2026-09-18', '2026-09-18'],
    [' 1 Sep 2026 ', '2026-09-01'],
    // Month-first ambiguity reads day first.
    ['4/9/2026', '2026-09-04'],
    ['29 2 2028', '2028-02-29'],
  ])('reads %j as %s', (text, iso) => {
    expect(parseDayFirst(text)).toBe(iso);
  });

  it('reads an empty field as a clear', () => {
    expect(parseDayFirst('')).toBe('');
    expect(parseDayFirst('   ')).toBe('');
  });

  it.each([
    ['18 Sep', 'a partial'],
    ['18/9', 'a partial'],
    ['Sep 2026', 'a partial'],
    ['18 9 0202', 'a year below 1000'],
    ['18 9 26', 'a two-digit year'],
    ['1 1 10000', 'a five-digit year'],
    ['0999-12-31', 'a year below 1000 in ISO'],
    ['31 2 2026', 'an invalid day'],
    ['31 Sep 2026', 'an invalid day'],
    ['29 2 2026', 'no leap day'],
    ['13/13/2026', 'an invalid month'],
    ['18 Sepp 2026', 'an unknown month'],
    ['tomorrow', 'words'],
  ])('refuses %j (%s)', (text) => {
    expect(parseDayFirst(text)).toBeNull();
  });

  it('keeps the refusal sentence', () => {
    expect(PARTIAL_DATE_SENTENCE).toBe('Enter a full date, such as 4 Sep 2026.');
  });
});

@Component({
  imports: [DateField],
  template: `<label for="due">Due date</label>
    <app-date-field inputId="due" hook="data-test-date" pickerLabel="Choose due date" [value]="value()"
      (committed)="committed($event)" (refused)="refused()" (restored)="restored()" />`,
})
class Host {
  readonly value = signal('2026-09-03');
  readonly field = viewChild.required(DateField);
  readonly committed = vi.fn();
  readonly refused = vi.fn();
  readonly restored = vi.fn();
}

const render = async () => {
  TestBed.configureTestingModule({ imports: [Host] });
  const fixture = TestBed.createComponent(Host);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const text = element.querySelector<HTMLInputElement>('[data-test-date]')!;
  const picker = element.querySelector<HTMLInputElement>('input[type="date"]')!;
  const type = (value: string) => { text.value = value; text.dispatchEvent(new Event('input', { bubbles: true })); };
  const key = (k: string) => { const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }); text.dispatchEvent(event); return event; };
  const blur = () => text.dispatchEvent(new FocusEvent('blur'));
  return { fixture, host: fixture.componentInstance, element, text, picker, type, key, blur };
};

describe('DateField (Slice 85.2 R22)', () => {
  it('is a text field named by its label that reads the date as words, with the hook on the text input', async () => {
    const { text, element, fixture, host } = await render();
    expect(text.type).toBe('text');
    expect(text.id).toBe('due');
    expect(text.value).toBe('3 Sep 2026');
    expect(element.querySelector('label')?.htmlFor).toBe(text.id);
    host.value.set('');
    await fixture.whenStable();
    expect(text.value).toBe('');
  });

  it('a calendar button opens the hidden native picker, which is out of the tab order and the tree', async () => {
    const { element, picker } = await render();
    const button = element.querySelector<HTMLButtonElement>('button')!;
    expect(button.getAttribute('aria-label')).toBe('Choose due date');
    expect(picker.tabIndex).toBe(-1);
    expect(picker.getAttribute('aria-hidden')).toBe('true');
    const showPicker = vi.fn();
    Object.defineProperty(picker, 'showPicker', { configurable: true, value: showPicker });
    button.click();
    expect(showPicker).toHaveBeenCalledOnce();
    expect(picker.value).toBe('2026-09-03');
  });

  it('the picker’s value sets the text and commits once; a blur after it commits nothing more', async () => {
    const { fixture, host, text, picker, blur } = await render();
    picker.value = '2026-10-01';
    picker.dispatchEvent(new Event('change', { bubbles: true }));
    await fixture.whenStable();
    expect(text.value).toBe('1 Oct 2026');
    blur();
    expect(host.committed.mock.calls).toEqual([['2026-10-01']]);
  });

  it('typing commits nothing; blur after typing commits once; Enter commits once', async () => {
    const { fixture, host, type, blur, key, text } = await render();
    type('20');
    type('20/9');
    type('20/9/2026');
    expect(host.committed).not.toHaveBeenCalled();
    expect(host.field().dirty()).toBe(true);
    blur();
    blur();
    await fixture.whenStable();
    expect(host.committed.mock.calls).toEqual([['2026-09-20']]);
    expect(text.value).toBe('20 Sep 2026');
    expect(host.field().dirty()).toBe(false);
    type('21 9 2026');
    key('Enter');
    blur();
    expect(host.committed.mock.calls).toEqual([['2026-09-20'], ['2026-09-21']]);
  });

  it('a typed date equal to the saved one commits nothing', async () => {
    const { host, type, blur } = await render();
    type('3/9/2026');
    blur();
    expect(host.committed).not.toHaveBeenCalled();
    expect(host.field().dirty()).toBe(false);
  });

  it('an emptied field commits a clear', async () => {
    const { host, type, blur } = await render();
    type('');
    blur();
    expect(host.committed.mock.calls).toEqual([['']]);
  });

  it('a partial entry is refused, commits nothing and stays dirty; flush refuses quietly', async () => {
    const { host, type, blur } = await render();
    type('20 Sep');
    blur();
    expect(host.refused).toHaveBeenCalledOnce();
    expect(host.committed).not.toHaveBeenCalled();
    expect(host.field().dirty()).toBe(true);
    expect(host.field().read()).toBeNull();
    host.field().flush();
    expect(host.refused).toHaveBeenCalledOnce();
    expect(host.committed).not.toHaveBeenCalled();
  });

  it('Escape on a dirty field restores the saved date and stops the event; on a clean one it passes', async () => {
    const { fixture, host, type, key, text, blur } = await render();
    type('20 Sep');
    const first = key('Escape');
    await fixture.whenStable();
    expect(first.defaultPrevented).toBe(true);
    expect(text.value).toBe('3 Sep 2026');
    expect(host.restored).toHaveBeenCalledOnce();
    blur();
    expect(host.committed).not.toHaveBeenCalled();
    const second = key('Escape');
    expect(second.defaultPrevented).toBe(false);
  });

  it('a new saved value replaces a clean field but never a dirty one', async () => {
    const { fixture, host, type, text } = await render();
    host.value.set('2026-09-09');
    await fixture.whenStable();
    expect(text.value).toBe('9 Sep 2026');
    type('12/9');
    host.value.set('2026-09-10');
    await fixture.whenStable();
    expect(text.value).toBe('12/9');
  });

  it('reset shows a given saved date and drops the typed entry', async () => {
    const { fixture, host, type, text } = await render();
    type('12/9');
    host.field().reset('2026-10-10');
    await fixture.whenStable();
    expect(text.value).toBe('10 Oct 2026');
    expect(host.field().dirty()).toBe(false);
  });
});
