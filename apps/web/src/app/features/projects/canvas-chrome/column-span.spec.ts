import { describe, expect, it } from 'vitest';
import { snapColumnSpan, spanAnnouncement, spanLabel, spanValueText, stepColumnSpan, widthOptionLabel } from './column-span';

describe('column-span', () => {
  it('snaps grid travel to the nearest supported span', () => {
    const column = (1200 - 11 * 12) / 12;
    const startWidth = 6 * column + 5 * 12;
    const eightWidth = 8 * column + 7 * 12;

    expect(
      snapColumnSpan({
        mode: 'grid',
        trackWidth: 1200,
        columnGap: 12,
        startSpan: 6,
        deltaPx: eightWidth - startWidth,
      }),
    ).toBe(8);
  });

  it('snaps flow travel of the end edge, widens on a tied distance, and clamps', () => {
    expect(
      snapColumnSpan({ mode: 'flow', trackWidth: 1200, columnGap: 0, startSpan: 6, deltaPx: 100 }),
    ).toBe(8);
    expect(
      snapColumnSpan({ mode: 'flow', trackWidth: 1200, columnGap: 0, startSpan: 8, deltaPx: -200 }),
    ).toBe(6);
    expect(
      snapColumnSpan({ mode: 'flow', trackWidth: 1200, columnGap: 0, startSpan: 6, deltaPx: -1000 }),
    ).toBe(4);
    expect(
      snapColumnSpan({ mode: 'flow', trackWidth: 1200, columnGap: 0, startSpan: 8, deltaPx: 1000 }),
    ).toBe(12);
  });

  it('steps through supported spans and stops at either end', () => {
    expect([stepColumnSpan(4, 1), stepColumnSpan(6, 1), stepColumnSpan(8, 1), stepColumnSpan(12, 1)]).toEqual([
      6, 8, 12, 12,
    ]);
    expect([stepColumnSpan(4, -1), stepColumnSpan(6, -1), stepColumnSpan(8, -1), stepColumnSpan(12, -1)]).toEqual([
      4, 4, 6, 8,
    ]);
  });

  // Slice 85.5, design review round 2, item 13: fractions everywhere in flow, "N of 12" in grid.
  it('names widths as fractions in flow and as columns in grid', () => {
    expect([4, 6, 8, 12].map((span) => spanLabel('flow', span as 4))).toEqual(['One third', 'Half', 'Two thirds', 'Full width']);
    // Design review round 3, item 6: a full-width grid placement is "Full width" on the badge, in the Width menu, the
    // slider's value text and the announcement, as in flow.
    expect([4, 6, 8, 12].map((span) => spanLabel('grid', span as 4))).toEqual(['4 of 12', '6 of 12', '8 of 12', 'Full width']);
    expect([4, 12].map((span) => widthOptionLabel('grid', span as 4))).toEqual(['4 of 12', 'Full width']);
    expect([spanValueText('grid', 6), spanValueText('flow', 6)]).toEqual(['6 of 12 columns', 'Half']);
    expect(spanValueText('grid', 12)).toBe('Full width, 12 of 12 columns');
    expect(spanAnnouncement('Notes', 'grid', 8)).toBe('Notes set to 8 of 12 columns.');
    expect(spanAnnouncement('Notes', 'grid', 12)).toBe('Notes set to full width.');
    expect(spanAnnouncement('Notes', 'flow', 8)).toBe('Notes set to two thirds width.');
    expect(spanAnnouncement('Notes', 'flow', 12)).toBe('Notes set to full width.');
  });
});
