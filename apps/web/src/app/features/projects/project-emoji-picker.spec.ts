import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { customEmojiOf, ProjectEmojiPicker } from './project-emoji-picker';

const render = async (value: string | null = null) => {
  const fixture = TestBed.createComponent(ProjectEmojiPicker);
  fixture.componentRef.setInput('value', value);
  fixture.componentRef.setInput('fallback', '📁');
  fixture.detectChanges(); await fixture.whenStable();
  const query = <T extends HTMLElement>(selector: string): T => fixture.nativeElement.querySelector(selector);
  const click = async (selector: string) => { query<HTMLButtonElement>(selector).click(); fixture.detectChanges(); await fixture.whenStable(); };
  const type = (selector: string, value: string) => {
    const input = query<HTMLInputElement>(selector); input.value = value;
    input.dispatchEvent(new Event('input', { bubbles: true })); fixture.detectChanges();
  };
  return { fixture, query, click, type };
};

describe('ProjectEmojiPicker', () => {
  it('matches names, aliases, multiple words and the glyph; empty search is explicit', async () => {
    const { query, click, type, fixture } = await render('🌱');
    await click('[data-emoji-picker-open]');
    expect(document.activeElement).toBe(query('[data-emoji-search]'));
    expect(query('[aria-label="Seedling"]').getAttribute('aria-pressed')).toBe('true');
    type('[data-emoji-search]', 'game dev');
    expect([...fixture.nativeElement.querySelectorAll('[data-emoji-choice]')].map((button: HTMLElement) => button.getAttribute('aria-label'))).toEqual(['Video game']);
    type('[data-emoji-search]', '🚀');
    expect(query('[aria-label="Rocket"]')).not.toBeNull();
    type('[data-emoji-search]', 'no-matching-pixels');
    expect(query('[data-emoji-empty]').textContent?.trim()).toBe('No matching emoji.');
  });

  it('uses labelled native buttons, emits only selected value, closes and returns focus', async () => {
    const { fixture, query, click } = await render();
    const picked = vi.fn(); fixture.componentInstance.picked.subscribe(picked);
    await click('[data-emoji-picker-open]');
    const rocket = query<HTMLButtonElement>('[aria-label="Rocket"]');
    expect(rocket.type).toBe('button');
    expect(rocket.getAttribute('aria-pressed')).toBe('false');
    await click('[aria-label="Rocket"]');
    expect(picked).toHaveBeenCalledExactlyOnceWith('🚀');
    expect(query('[data-emoji-panel]')).toBeNull();
    expect(document.activeElement).toBe(query('[data-emoji-picker-open]'));
    await click('[data-emoji-picker-open]'); await click('[data-emoji-default]');
    expect(picked).toHaveBeenLastCalledWith(null);
  });

  it('search Enter is handled without choosing or submitting the outer form', async () => {
    const { fixture, query, click, type } = await render();
    const picked = vi.fn(); fixture.componentInstance.picked.subscribe(picked);
    await click('[data-emoji-picker-open]'); type('[data-emoji-search]', 'rocket');
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    query('[data-emoji-search]').dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true); expect(picked).not.toHaveBeenCalled();
    expect(query('[data-emoji-panel]')).not.toBeNull();
  });

  it('custom input rejects non-emoji and chooses a pasted single standard emoji with Enter', async () => {
    const { fixture, query, click, type } = await render();
    const picked = vi.fn(); fixture.componentInstance.picked.subscribe(picked);
    await click('[data-emoji-picker-open]');
    type('[data-emoji-custom]', 'text');
    await click('[data-emoji-custom-use]');
    expect(picked).not.toHaveBeenCalled();
    expect(query('[data-emoji-custom-error]').textContent).toContain('one standard emoji');
    expect(query('[data-emoji-custom]').getAttribute('aria-invalid')).toBe('true');
    type('[data-emoji-custom]', '👩🏽‍💻');
    const event = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, cancelable: true });
    query('[data-emoji-custom]').dispatchEvent(event); fixture.detectChanges(); await fixture.whenStable();
    expect(event.defaultPrevented).toBe(true);
    expect(picked).toHaveBeenCalledExactlyOnceWith('👩🏽‍💻');
    expect(query('[data-emoji-panel]')).toBeNull();
  });

  it('does not pick or close for IME composing Enter or Escape', async () => {
    const { fixture, query, click, type } = await render('👩🏽‍💻');
    expect(query('[data-emoji-picker-open]').getAttribute('aria-label')).toContain('👩🏽‍💻');
    const picked = vi.fn(); fixture.componentInstance.picked.subscribe(picked);
    await click('[data-emoji-picker-open]'); type('[data-emoji-custom]', '🚀');
    for (const key of ['Enter', 'Escape']) {
      const event = new KeyboardEvent('keydown', { key, isComposing: true, bubbles: true, cancelable: true });
      query('[data-emoji-custom]').dispatchEvent(event); fixture.detectChanges();
      expect(query('[data-emoji-panel]')).not.toBeNull();
    }
    expect(picked).not.toHaveBeenCalled();
  });

  it('blocks edits, selection and escape dismissal while a Details write is pending', async () => {
    const { fixture, query, click } = await render();
    const picked = vi.fn(); fixture.componentInstance.picked.subscribe(picked);
    await click('[data-emoji-picker-open]');
    fixture.componentRef.setInput('pending', true); fixture.detectChanges();
    expect(query<HTMLButtonElement>('[aria-label="Rocket"]').disabled).toBe(true);
    expect(query<HTMLInputElement>('[data-emoji-search]').disabled).toBe(true);
    expect(query<HTMLButtonElement>('[data-emoji-default]').disabled).toBe(true);
    fixture.componentInstance.choose('🚀');
    fixture.componentInstance.chooseCustom();
    const event = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    query('[data-emoji-panel]').dispatchEvent(event); fixture.detectChanges();
    expect(event.defaultPrevented).toBe(true);
    expect(query('[data-emoji-panel]')).not.toBeNull();
    expect(picked).not.toHaveBeenCalled();
  });
});

describe('customEmojiOf', () => {
  it.each(['🚀', '👩🏽‍💻', '🇺🇸', '1️⃣', '☀️', '👨‍👩‍👧‍👦'])('accepts one standardized emoji %s', (emoji) => {
    expect(customEmojiOf(emoji)).toBe(emoji);
  });
  it('accepts a conventional text-default symbol as an emoji variation', () => {
    expect(customEmojiOf('☀')).toBe('☀️');
  });
  it.each(['', 'a', '1', '🚀🚀', 'A🚀', '🇺', '🏽', '🚀‍', '🚀 a', '🧩🌱'])('rejects text, malformed or multiple emoji %s', (bad) => {
    expect(customEmojiOf(bad)).toBeNull();
  });
});
