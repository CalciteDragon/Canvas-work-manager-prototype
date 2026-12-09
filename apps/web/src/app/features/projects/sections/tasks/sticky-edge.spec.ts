import { describe, expect, it } from 'vitest';
import { passUnderBar } from './sticky-edge';

// Slice 85.2 K4: after an arrival scroll, the stuck add bar's lower edge falls between rows.
describe('passUnderBar', () => {
  const rows = [{ top: -60, bottom: 90 }, { top: 97, bottom: 250 }, { top: 250, bottom: 400 }];

  it('scrolls on by the overlap of the row the bar’s edge cuts', () => {
    expect(passUnderBar(116, rows, { top: 250, bottom: 400 }, 800)).toBe(134);
  });

  it('is 0 when the edge falls in a gap', () => {
    expect(passUnderBar(130, [{ top: -22, bottom: 128 }, { top: 132, bottom: 280 }], { top: 132, bottom: 280 }, 800)).toBe(0);
  });

  it('scrolls back, bringing the cut row wholly out, when scrolling on would put the arrived row under the bar', () => {
    expect(passUnderBar(116, rows, { top: 200, bottom: 350 }, 800)).toBe(-19);
  });

  it('scrolls back when the page has no room left to scroll on (the end of the page)', () => {
    expect(passUnderBar(116, rows, { top: 250, bottom: 400 }, 800, { on: 0, back: 500 })).toBe(-19);
  });

  it('is 0 when neither move keeps the arrived row in view', () => {
    expect(passUnderBar(116, rows, { top: 200, bottom: 790 }, 800)).toBe(0);
  });
});
