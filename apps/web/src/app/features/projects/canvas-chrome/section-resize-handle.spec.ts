import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { SectionResizeHandle, type ResizeMeasurement } from './section-resize-handle';

const measurement: ResizeMeasurement = { trackWidth: 1200, columnGap: 12 };

const render = (mode: 'grid' | 'flow' = 'grid') => {
  const fixture = TestBed.createComponent(SectionResizeHandle);
  fixture.componentRef.setInput('mode', mode);
  fixture.componentRef.setInput('name', 'Notes');
  fixture.componentRef.setInput('columnSpan', 6);
  fixture.componentRef.setInput('measure', () => measurement);
  fixture.detectChanges();
  const button = fixture.nativeElement.querySelector('[data-resize-handle]') as HTMLElement;
  Object.assign(button, {
    setPointerCapture: vi.fn(),
    hasPointerCapture: vi.fn(() => true),
    releasePointerCapture: vi.fn(),
  });
  return { fixture, button, handle: fixture.componentInstance };
};

const pointer = (type: string, clientX: number, pointerId = 7): Event => {
  const event = new Event(type, { bubbles: true, cancelable: true });
  Object.assign(event, { clientX, pointerId, button: 0 });
  return event;
};

describe('SectionResizeHandle (§27)', () => {
  it('previews during a captured pointer drag and commits on release', () => {
    const { button, handle } = render();
    const previews: number[] = [];
    const commits: number[] = [];
    handle.preview.subscribe((span) => previews.push(span));
    handle.commit.subscribe((span) => commits.push(span));

    button.dispatchEvent(pointer('pointerdown', 300));
    button.dispatchEvent(pointer('pointermove', 520));
    button.dispatchEvent(pointer('pointerup', 520));

    expect(button.setPointerCapture).toHaveBeenCalledWith(7);
    expect(previews).toEqual([8]);
    expect(commits).toEqual([8]);
    expect(button.releasePointerCapture).toHaveBeenCalledWith(7);
  });

  it('Escape during a pointer drag cancels and commits nothing', () => {
    const { button, handle } = render();
    const commits: number[] = [];
    const cancelled = vi.fn();
    handle.commit.subscribe((span) => commits.push(span));
    handle.cancel.subscribe(cancelled);

    button.dispatchEvent(pointer('pointerdown', 300));
    button.dispatchEvent(pointer('pointermove', 520));
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(commits).toEqual([]);
    expect(cancelled).toHaveBeenCalledOnce();
  });

  it('the bar goes to rest at once when Escape ends a drag, as on release: no transition for that frame (review 3b, nit 6)', async () => {
    const { fixture, button } = render();
    button.dispatchEvent(pointer('pointerdown', 300));
    fixture.detectChanges();
    expect(button.classList).toContain('is-dragging');
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(button.classList).not.toContain('is-dragging');
    expect(button.classList).toContain('is-settling');
    // Two frames later the bar's own hover and focus transitions are back.
    await new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve)));
    fixture.detectChanges();
    expect(button.classList).not.toContain('is-settling');
  });

  it('Escape pressed elsewhere during a pointer drag cancels, since the pressed handle never takes focus', () => {
    const { button, handle } = render();
    const commits: number[] = [];
    const cancelled = vi.fn();
    handle.commit.subscribe((span) => commits.push(span));
    handle.cancel.subscribe(cancelled);

    button.dispatchEvent(pointer('pointerdown', 300));
    button.dispatchEvent(pointer('pointermove', 520));
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    button.dispatchEvent(pointer('pointerup', 520));
    document.body.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(commits).toEqual([]);
    expect(cancelled).toHaveBeenCalledOnce();
  });

  it('arrows and Home/End preview supported spans, while Enter and blur commit', () => {
    const { fixture, button, handle } = render();
    const previews: number[] = [];
    const commits: number[] = [];
    handle.preview.subscribe((span) => {
      previews.push(span);
      fixture.componentRef.setInput('columnSpan', span);
    });
    handle.commit.subscribe((span) => commits.push(span));

    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Home', bubbles: true }));
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    button.dispatchEvent(new FocusEvent('blur', { bubbles: false }));

    expect(previews).toEqual([8, 4, 12, 8]);
    expect(commits).toEqual([12, 8]);
  });

  it('Escape cancels a keyboard preview without committing it', () => {
    const { button, handle } = render();
    const commits: number[] = [];
    const cancelled = vi.fn();
    handle.commit.subscribe((span) => commits.push(span));
    handle.cancel.subscribe(cancelled);

    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

    expect(commits).toEqual([]);
    expect(cancelled).toHaveBeenCalledOnce();
  });

  // Slice 85.5, design review round 2, item 1: placements are anchored at their start, so the end edge is the one
  // handle, and it is always the slider.
  it('is the end edge only: a labelled, described slider', () => {
    const { fixture, button } = render();

    expect(fixture.nativeElement.getAttribute('data-edge')).toBe('end');
    expect(button.getAttribute('role')).toBe('slider');
    expect(button.tabIndex).toBe(0);
    expect(button.getAttribute('aria-label')).toBe('Resize Notes');
    expect(button.getAttribute('aria-orientation')).toBe('horizontal');
    expect(button.getAttribute('aria-valuemin')).toBe('4');
    expect(button.getAttribute('aria-valuemax')).toBe('12');
    expect(button.getAttribute('aria-valuenow')).toBe('6');
    expect(button.getAttribute('aria-valuetext')).toBe('6 of 12 columns');
    const description = document.getElementById(button.getAttribute('aria-describedby') ?? '');
    expect(description?.textContent?.trim()).toBe('Arrow keys change the width. Enter or leaving saves, Escape cancels.');
  });

  it('names a flow width as a fraction of the canvas (round 2, item 13)', () => {
    const { button } = render('flow');
    expect(button.getAttribute('aria-valuetext')).toBe('Half');
  });

  it('says a resize started on a press and on the first keyboard step, once', () => {
    const { button, handle } = render();
    const started = vi.fn();
    handle.started.subscribe(started);

    button.dispatchEvent(pointer('pointerdown', 300));
    expect(started).toHaveBeenCalledOnce();
    button.dispatchEvent(pointer('pointerup', 300));

    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(started).toHaveBeenCalledTimes(2);
  });

  it('names how a resize started, so the canvas knows a pointer gesture from keyboard steps (Slice 85.5, step 5)', () => {
    const { button, handle } = render();
    const sources: string[] = [];
    handle.started.subscribe((source) => sources.push(source));
    button.dispatchEvent(pointer('pointerdown', 300));
    button.dispatchEvent(pointer('pointerup', 300));
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    expect(sources).toEqual(['pointer', 'keyboard']);
  });

  // Round 2, item 2 (WCAG 1.4.13): the tip shows with keyboard focus; Escape first cancels a pending draft, then hides
  // the tip, and focus stays on the handle; the tip takes the pointer, so moving onto it keeps it.
  describe('the keyboard tip', () => {
    const focusWithKeyboard = (button: HTMLElement) => {
      const matches = button.matches.bind(button);
      Object.assign(button, { matches: (selector: string) => selector === ':focus-visible' || matches(selector) });
      button.focus();
      button.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    };
    const tip = (fixture: ReturnType<typeof render>['fixture']) =>
      fixture.nativeElement.querySelector('[data-resize-tip]') as HTMLElement | null;

    it('shows on keyboard focus, not on a press', () => {
      const { fixture, button } = render();
      button.dispatchEvent(pointer('pointerdown', 300));
      fixture.detectChanges();
      expect(tip(fixture)).toBeNull();
      button.dispatchEvent(pointer('pointerup', 300));

      focusWithKeyboard(button);
      fixture.detectChanges();
      expect(tip(fixture)?.textContent?.trim()).toBe('Arrow keys change the width. Enter or leaving saves, Escape cancels.');
      expect(tip(fixture)?.getAttribute('aria-hidden')).toBe('true');
    });

    // Design review round 3 (visual item 7, accessibility item 3): once a draft exists the badge and the guide carry it,
    // so the first step closes the tip and it stays closed while focus stays; Escape still cancels the draft first.
    it.each(['ArrowRight', 'ArrowLeft', 'Home', 'End'])('the first step (%s) closes the tip; it stays closed until focus leaves', (key) => {
      const { fixture, button, handle } = render();
      document.body.append(fixture.nativeElement);
      const cancelled = vi.fn();
      handle.cancel.subscribe(cancelled);
      focusWithKeyboard(button);
      fixture.detectChanges();
      expect(tip(fixture)).not.toBeNull();
      button.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
      fixture.detectChanges();
      expect(tip(fixture)).toBeNull();

      button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();
      expect(cancelled).toHaveBeenCalledOnce();
      expect(tip(fixture)).toBeNull();
      button.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      fixture.detectChanges();
      expect(tip(fixture)).toBeNull();
      expect(document.activeElement).toBe(button);
      fixture.nativeElement.remove();
    });

    it('Escape with no draft hides the tip, and focus stays', () => {
      const { fixture, button } = render();
      document.body.append(fixture.nativeElement);
      focusWithKeyboard(button);
      fixture.detectChanges();
      button.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();
      expect(tip(fixture)).toBeNull();
      expect(document.activeElement).toBe(button);
      fixture.nativeElement.remove();
    });

    it('stays while the pointer moves onto it, and leaves with focus', () => {
      const { fixture, button } = render();
      focusWithKeyboard(button);
      fixture.detectChanges();
      tip(fixture)!.dispatchEvent(new PointerEvent('pointerover', { bubbles: true }));
      button.dispatchEvent(new PointerEvent('pointerleave'));
      fixture.detectChanges();
      expect(tip(fixture)).not.toBeNull();

      button.dispatchEvent(new FocusEvent('blur'));
      button.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
      fixture.detectChanges();
      expect(tip(fixture)).toBeNull();
    });
  });

  it('treats PageUp and PageDown as slider steps', () => {
    const { button, handle } = render();
    const previews: number[] = [];
    handle.preview.subscribe((span) => previews.push(span));

    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageUp', bubbles: true }));
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }));
    button.dispatchEvent(new KeyboardEvent('keydown', { key: 'PageDown', bubbles: true }));

    expect(previews).toEqual([8, 6, 4]);
  });
});
