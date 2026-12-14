import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { WidthMenu } from './width-menu';

const render = (mode: 'grid' | 'flow', span: 4 | 6 | 8 | 12) => {
  const fixture = TestBed.createComponent(WidthMenu);
  fixture.componentRef.setInput('mode', mode);
  fixture.componentRef.setInput('span', span);
  fixture.componentRef.setInput('anchor', '--width-test');
  fixture.detectChanges();
  document.body.append(fixture.nativeElement);
  const element = fixture.nativeElement as HTMLElement;
  const radios = () => [...element.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
  return { fixture, element, radios, menu: fixture.componentInstance };
};

describe('WidthMenu (Slice 85.5, WCAG 2.5.7)', () => {
  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'showPopover', { configurable: true, writable: true, value(this: HTMLElement) { this.dispatchEvent(Object.assign(new Event('toggle'), { newState: 'open', oldState: 'closed' })); } });
    Object.defineProperty(HTMLElement.prototype, 'hidePopover', { configurable: true, writable: true, value(this: HTMLElement) { this.dispatchEvent(Object.assign(new Event('toggle'), { newState: 'closed', oldState: 'open' })); } });
  });
  afterEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, 'showPopover');
    Reflect.deleteProperty(HTMLElement.prototype, 'hidePopover');
    document.body.replaceChildren();
  });

  it('names the grid widths in columns and flow’s as fractions, the current one checked', () => {
    const grid = render('grid', 8);
    expect(grid.element.querySelector('[role="menu"]')?.getAttribute('aria-label')).toBe('Width');
    expect(grid.radios().map((radio) => radio.textContent?.trim())).toEqual(['4 of 12', '6 of 12', '8 of 12', 'Full width']);
    expect(grid.radios().map((radio) => radio.getAttribute('aria-checked'))).toEqual(['false', 'false', 'true', 'false']);
    const flow = render('flow', 6);
    expect(flow.radios().map((radio) => radio.textContent?.trim())).toEqual(['One third', 'Half', 'Two thirds', 'Full width']);
  });

  it('opens on the current width, roves with the arrows, and a choice emits and closes', () => {
    const { fixture, radios, menu } = render('grid', 6);
    const chosen = vi.fn();
    const closed = vi.fn();
    menu.chosen.subscribe(chosen);
    menu.closed.subscribe(closed);
    menu.open();
    fixture.detectChanges();
    expect(document.activeElement).toBe(radios()[1]);
    radios()[1]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    expect(document.activeElement).toBe(radios()[2]);
    radios()[3]!.click();
    expect(chosen).toHaveBeenCalledWith(12);
    expect(closed).toHaveBeenCalledWith('chosen');
  });

  it('the current width closes without a choice; Escape and Left go back', () => {
    const { radios, menu } = render('flow', 8);
    const chosen = vi.fn();
    const closed = vi.fn();
    menu.chosen.subscribe(chosen);
    menu.closed.subscribe(closed);
    menu.open();
    radios()[2]!.click();
    expect(chosen).not.toHaveBeenCalled();
    expect(closed).toHaveBeenLastCalledWith('chosen');
    menu.open();
    radios()[2]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(closed).toHaveBeenLastCalledWith('back');
    menu.open();
    radios()[2]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(closed).toHaveBeenLastCalledWith('back');
  });
});
