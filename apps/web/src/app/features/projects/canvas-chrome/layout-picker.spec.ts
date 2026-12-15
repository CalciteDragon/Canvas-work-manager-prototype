import { TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import type { ProjectLayoutMode } from '@cwm/contracts';
import { afterEach, describe, expect, it } from 'vitest';
import { Icon } from '../../../shared/components/icon/icon';
import { LayoutPicker } from './layout-picker';

const render = (mode: ProjectLayoutMode = 'flow', disabled = false) => {
  const fixture = TestBed.createComponent(LayoutPicker);
  fixture.componentRef.setInput('mode', mode);
  fixture.componentRef.setInput('disabled', disabled);
  fixture.detectChanges();
  document.body.append(fixture.nativeElement);
  const chosen: ProjectLayoutMode[] = [];
  fixture.componentInstance.chosen.subscribe((value) => chosen.push(value));
  const element = fixture.nativeElement as HTMLElement;
  const segment = (value: ProjectLayoutMode) => element.querySelector<HTMLButtonElement>(`[data-layout-option="${value}"]`)!;
  const tip = () => element.querySelector<HTMLElement>('[data-layout-tip]');
  const key = (target: HTMLElement, key: string) => {
    target.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true }));
    fixture.detectChanges();
  };
  const pointer = (target: Element, type: string, pointerType = 'mouse') => {
    const event = new Event(type, { bubbles: type !== 'pointerenter' && type !== 'pointerleave' });
    Object.defineProperty(event, 'pointerType', { value: pointerType });
    target.dispatchEvent(event);
    fixture.detectChanges();
  };
  return { fixture, element, chosen, segment, tip, key, pointer };
};

afterEach(() => document.body.replaceChildren());

describe('LayoutPicker (Slice 85.5, §27, §28)', () => {
  it('is a "Layout" group of "Flow layout" and "Grid layout", exactly one pressed, matching the mode', () => {
    const { fixture, element, segment } = render('grid');
    const group = element.querySelector('[role="group"]')!;
    expect(group.getAttribute('aria-label')).toBe('Layout');
    expect(segment('flow').getAttribute('aria-label')).toBe('Flow layout');
    expect(segment('grid').getAttribute('aria-label')).toBe('Grid layout');
    expect([...element.querySelectorAll('[aria-pressed="true"]')]).toEqual([segment('grid')]);
    expect(segment('flow').getAttribute('aria-pressed')).toBe('false');
    expect(segment('flow').type).toBe('button');

    fixture.componentRef.setInput('mode', 'flow');
    fixture.detectChanges();
    expect([...element.querySelectorAll('[aria-pressed="true"]')]).toEqual([segment('flow')]);
  });

  it('draws the 16 px layout glyphs', () => {
    const { fixture } = render();
    expect(fixture.debugElement.queryAll(By.directive(Icon)).map((icon) => (icon.componentInstance as Icon).name()))
      .toEqual(['layout-flow', 'layout-grid']);
  });

  it('is one Tab stop; Left, Right, Home and End rove focus, and the roving stop follows focus', () => {
    const { segment, key } = render('flow');
    expect(segment('flow').tabIndex).toBe(0);
    expect(segment('grid').tabIndex).toBe(-1);

    segment('flow').focus();
    key(segment('flow'), 'ArrowRight');
    expect(document.activeElement).toBe(segment('grid'));
    // `toolbarFocusin`: the stop follows the focused segment (design review round 2, item 6).
    expect(segment('grid').tabIndex).toBe(0);
    expect(segment('flow').tabIndex).toBe(-1);
    key(segment('grid'), 'ArrowLeft');
    expect(document.activeElement).toBe(segment('flow'));
    key(segment('flow'), 'End');
    expect(document.activeElement).toBe(segment('grid'));
    key(segment('grid'), 'Home');
    expect(document.activeElement).toBe(segment('flow'));
  });

  it('chooses with a click, Enter or Space (native buttons), and choosing the pressed segment emits nothing', () => {
    const { fixture, segment, chosen } = render('flow');
    segment('flow').click();
    expect(chosen).toEqual([]);
    segment('grid').click();
    expect(chosen).toEqual(['grid']);
    // The canvas answers with the new mode; the stop is now on Grid.
    fixture.componentRef.setInput('mode', 'grid');
    fixture.detectChanges();
    expect(segment('grid').tabIndex).toBe(0);
    segment('grid').click();
    expect(chosen).toEqual(['grid']);
  });

  it('read-only: both stay focusable, aria-disabled, described by the archived reason, and nothing is chosen', () => {
    const { element, segment, chosen } = render('grid', true);
    for (const mode of ['flow', 'grid'] as const) {
      expect(segment(mode).getAttribute('aria-disabled')).toBe('true');
      expect(segment(mode).disabled).toBe(false);
      const describedBy = segment(mode).getAttribute('aria-describedby')!;
      expect(element.querySelector(`#${describedBy}`)?.textContent?.trim()).toBe('This project is archived, so its layout can’t change.');
    }
    expect(segment('grid').tabIndex).toBe(0);
    segment('flow').click();
    expect(chosen).toEqual([]);
  });

  it('is enabled and describes nothing when not read-only', () => {
    const { segment } = render('flow');
    expect(segment('grid').hasAttribute('aria-disabled')).toBe(false);
    expect(segment('grid').hasAttribute('aria-describedby')).toBe(false);
  });

  describe('the tooltip (WCAG 1.4.13, design review round 2, items 2 and 3)', () => {
    it('shows the segment’s name on hover, and stays while the pointer is on the tip itself', () => {
      const { element, segment, tip, pointer } = render('flow');
      expect(tip()).toBeNull();
      pointer(segment('grid'), 'pointerover');
      expect(tip()?.textContent?.trim()).toBe('Grid layout');
      expect(tip()?.getAttribute('aria-hidden')).toBe('true');
      // Moving onto the tip keeps it (it is inside the picker's host, over the hover bridge).
      pointer(tip()!, 'pointerover');
      expect(tip()?.textContent?.trim()).toBe('Grid layout');
      pointer(element, 'pointerleave');
      expect(tip()).toBeNull();
    });

    it('shows the focused segment’s name on keyboard focus', () => {
      const { segment, tip, key } = render('flow');
      segment('flow').focus();
      key(segment('flow'), 'ArrowRight');
      expect(tip()?.textContent?.trim()).toBe('Grid layout');
    });

    it('hides on Escape with focus kept, and comes back on the next hover or focus', () => {
      const { segment, tip, key, pointer } = render('flow');
      segment('flow').focus();
      key(segment('flow'), 'ArrowRight');
      expect(tip()).not.toBeNull();
      key(segment('grid'), 'Escape');
      expect(tip()).toBeNull();
      expect(document.activeElement).toBe(segment('grid'));
      key(segment('grid'), 'ArrowLeft');
      expect(tip()?.textContent?.trim()).toBe('Flow layout');
      key(segment('flow'), 'Escape');
      pointer(segment('grid'), 'pointerover');
      expect(tip()?.textContent?.trim()).toBe('Grid layout');
    });

    it('hides a hover tip on Escape pressed anywhere, without moving focus', () => {
      const { fixture, segment, tip, pointer } = render('flow');
      const elsewhere = document.createElement('button');
      document.body.append(elsewhere);
      elsewhere.focus();
      pointer(segment('grid'), 'pointerover');
      expect(tip()).not.toBeNull();
      document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();
      expect(tip()).toBeNull();
      expect(document.activeElement).toBe(elsewhere);
    });

    it('gives the read-only reason as the tip', () => {
      const { segment, tip, pointer } = render('grid', true);
      pointer(segment('flow'), 'pointerover');
      expect(tip()?.textContent?.trim()).toBe('This project is archived, so its layout can’t change.');
    });

    it('ignores touch hover', () => {
      const { segment, tip, pointer } = render('flow');
      pointer(segment('grid'), 'pointerover', 'touch');
      expect(tip()).toBeNull();
    });
  });

  it('read-only on touch: a tap toggles the reason until the next outside tap or Escape (round 2, item 4)', () => {
    const { fixture, segment, tip, pointer } = render('grid', true);
    pointer(segment('flow'), 'pointerdown', 'touch');
    segment('flow').click();
    fixture.detectChanges();
    expect(tip()?.textContent?.trim()).toBe('This project is archived, so its layout can’t change.');
    // A second tap closes it.
    pointer(segment('flow'), 'pointerdown', 'touch');
    segment('flow').click();
    fixture.detectChanges();
    expect(tip()).toBeNull();
    // Open again; an outside tap closes it.
    pointer(segment('grid'), 'pointerdown', 'touch');
    segment('grid').click();
    fixture.detectChanges();
    expect(tip()).not.toBeNull();
    pointer(document.body, 'pointerdown', 'touch');
    expect(tip()).toBeNull();
    // Open again; Escape closes it.
    pointer(segment('grid'), 'pointerdown', 'touch');
    segment('grid').click();
    fixture.detectChanges();
    expect(tip()).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(tip()).toBeNull();
  });
});
