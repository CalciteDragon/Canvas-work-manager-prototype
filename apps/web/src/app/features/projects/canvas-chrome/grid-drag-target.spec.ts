import { describe, expect, it } from 'vitest';
import { GridDragTarget } from './grid-drag-target';

const boxes = [
  { left: 0, right: 200, top: 0, bottom: 190 },
  { left: 220, right: 600, top: 0, bottom: 70 },
  { left: 0, right: 600, top: 210, bottom: 310 },
  { left: 0, right: 600, top: 330, bottom: 400 },
];

describe('GridDragTarget', () => {
  it('ignores small reversals around a column boundary but responds to a deliberate reversal', () => {
    const target = new GridDragTarget(boxes, 0);
    expect(target.at(212, 50)).toBe(0);
    expect(target.at(227, 50)).toBe(1);
    for (const x of [211, 207, 213, 209]) expect(target.at(x, 50)).toBe(1);
    expect(target.at(195, 50)).toBe(0);
  });

  it('uses the whole original row and does not jump backwards in a straight downward drag', () => {
    const target = new GridDragTarget(boxes, 1);
    expect([90, 150, 198, 215, 270, 319, 342].map((y) => target.at(450, y)))
      .toEqual([1, 1, 1, 2, 2, 2, 3]);
    expect(target.at(450, 300)).toBe(2);
  });
});
