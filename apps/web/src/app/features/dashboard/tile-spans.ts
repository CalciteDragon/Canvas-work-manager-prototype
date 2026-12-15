import type { WidgetSize } from '@cwm/contracts';

/** The dashboard's grid has twelve columns (§25). */
export const DASHBOARD_COLUMNS = 12;

/** §25's presets, now the minimum span a tile takes (Slice 85.1 R5). */
const MINIMUM_SPAN: Readonly<Record<WidgetSize, number>> = { small: 3, medium: 6, wide: 8, full: 12 };

/**
 * Slice 85.1 R5 (C85-L1-001): packs tiles into rows of twelve in the person's order. A tile that
 * does not fit closes the row, and the last tile of every row, the final row included, stretches to
 * fill it, so no row ends in a hole and nothing is reordered. The phone rule (every tile twelve)
 * stays in CSS.
 */
export function tileSpans(sizes: readonly WidgetSize[]): number[] {
  const spans: number[] = [];
  let used = 0;
  const closeRow = (): void => {
    if (spans.length > 0 && used < DASHBOARD_COLUMNS) spans[spans.length - 1]! += DASHBOARD_COLUMNS - used;
    used = 0;
  };
  for (const size of sizes) {
    const span = MINIMUM_SPAN[size];
    if (used + span > DASHBOARD_COLUMNS) closeRow();
    spans.push(span);
    used += span;
  }
  closeRow();
  return spans;
}
