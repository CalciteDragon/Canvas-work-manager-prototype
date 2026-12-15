import { tileSpans } from './tile-spans';

describe('tileSpans (Slice 85.1 R5, C85-L1-001)', () => {
  it('closes a row when the next tile does not fit, and the row’s last tile fills it', () => {
    expect(tileSpans(['wide', 'medium'])).toEqual([12, 12]);
  });

  it('keeps two mediums side by side', () => {
    expect(tileSpans(['medium', 'medium'])).toEqual([6, 6]);
  });

  it('keeps a row that already fills the grid', () => {
    expect(tileSpans(['small', 'small', 'medium'])).toEqual([3, 3, 6]);
  });

  it('stretches the final row’s last tile to the grid’s edge', () => {
    expect(tileSpans(['wide', 'small'])).toEqual([8, 4]);
  });

  it('gives full its whole row and keeps the person’s order', () => {
    expect(tileSpans(['small', 'full', 'medium'])).toEqual([12, 12, 12]);
    expect(tileSpans(['wide', 'medium', 'medium', 'medium', 'wide', 'medium', 'wide', 'small'])).toEqual([
      12, 6, 6, 12, 12, 12, 8, 4,
    ]);
  });

  it('returns nothing for no tiles', () => {
    expect(tileSpans([])).toEqual([]);
  });
});
