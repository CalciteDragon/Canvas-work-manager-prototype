import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it } from 'vitest';
import { FLOW_ONLY_QUERY, canvasDisplayMode, flowOnlyViewport } from './display-mode';

/**
 * Slice 85.5, a post-Gate-2 change (Tyler, 2026-12-15: "force flow layout only on mobile"): on a phone-width window, or
 * a touch device held upright, the canvas shows flow whatever the project stores. A display rule only.
 */
describe('canvasDisplayMode (Slice 85.5, flow only on mobile)', () => {
  it('shows the stored mode where the viewport allows it and the flag is on', () => {
    expect(canvasDisplayMode('grid', { gridEnabled: true, flowOnly: false })).toBe('grid');
    expect(canvasDisplayMode('flow', { gridEnabled: true, flowOnly: false })).toBe('flow');
  });

  it('shows flow on a flow-only viewport, whatever is stored', () => {
    expect(canvasDisplayMode('grid', { gridEnabled: true, flowOnly: true })).toBe('flow');
    expect(canvasDisplayMode('flow', { gridEnabled: true, flowOnly: true })).toBe('flow');
  });

  it('shows flow with the gridProjectLayout flag off, as before', () => {
    expect(canvasDisplayMode('grid', { gridEnabled: false, flowOnly: false })).toBe('flow');
  });
});

describe('FLOW_ONLY_QUERY', () => {
  const clauses = () => FLOW_ONLY_QUERY.split(', ');

  it('is the shell’s narrow breakpoint, a coarse primary pointer held in portrait, or a phone held sideways', () => {
    expect(clauses()).toEqual([
      '(max-width: 48rem)',
      '(pointer: coarse) and (orientation: portrait)',
      '(pointer: coarse) and (max-height: 30rem)',
    ]);
  });

  // The coordinator's follow-up (2026-12-15): "on mobile" includes a phone turned sideways (844 × 390, 932 × 430), whose
  // landscape grid drew thirds 173 px wide; a tablet in landscape (744 px tall or more) keeps its grid.
  it('the phone-landscape bound sits between a phone’s landscape height and a tablet’s', () => {
    const bound = Number(/max-height: ([\d.]+)rem/.exec(FLOW_ONLY_QUERY)![1]) * 16;
    for (const phone of [320, 360, 390, 414, 430, 480]) expect(phone).toBeLessThanOrEqual(bound);
    for (const tablet of [744, 768, 820, 1024]) expect(tablet).toBeGreaterThan(bound);
  });
});

describe('flowOnlyViewport', () => {
  const original = globalThis.matchMedia;
  afterEach(() => {
    Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: original });
    TestBed.resetTestingModule();
  });

  const fakeMedia = (initial: boolean) => {
    const listeners = new Set<(event: { matches: boolean }) => void>();
    const asked: string[] = [];
    Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: (media: string) => {
      asked.push(media);
      return {
        matches: initial, media,
        addEventListener: (_: string, listener: (event: { matches: boolean }) => void) => listeners.add(listener),
        removeEventListener: (_: string, listener: (event: { matches: boolean }) => void) => listeners.delete(listener),
      };
    } });
    return { asked, listeners, fire: (matches: boolean) => { for (const listener of listeners) listener({ matches }); } };
  };

  it('asks the flow-only query and follows it live (a rotation or a resize)', () => {
    const media = fakeMedia(false);
    const flowOnly = TestBed.runInInjectionContext(() => flowOnlyViewport());
    expect(media.asked).toEqual([FLOW_ONLY_QUERY]);
    expect(flowOnly()).toBe(false);
    media.fire(true);
    expect(flowOnly()).toBe(true);
    media.fire(false);
    expect(flowOnly()).toBe(false);
  });

  it('is false where there is no matchMedia (jsdom), so a desktop’s layout is the default', () => {
    Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: undefined });
    expect(TestBed.runInInjectionContext(() => flowOnlyViewport())()).toBe(false);
  });
});
