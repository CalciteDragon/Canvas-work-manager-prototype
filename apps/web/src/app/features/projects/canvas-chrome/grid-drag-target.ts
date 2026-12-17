interface GridBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

interface GridDragRow {
  top: number;
  bottom: number;
  columns: { index: number; left: number; right: number }[];
}

const SNAP_BUFFER = 8;

/** Hit-tests the pickup layout, not cards that move in response to the pointer. Coordinates are canvas-local. */
export class GridDragTarget {
  private readonly rows: GridDragRow[] = [];
  private row = 0;
  private column = 0;

  constructor(boxes: readonly GridBox[], pickupIndex: number) {
    boxes.forEach((box, index) => {
      let row = this.rows.at(-1);
      if (row === undefined || Math.abs(row.top - box.top) > 1) {
        row = { top: box.top, bottom: box.bottom, columns: [] };
        this.rows.push(row);
      }
      if (index === pickupIndex) {
        this.row = this.rows.length - 1;
        this.column = row.columns.length;
      }
      row.bottom = Math.max(row.bottom, box.bottom);
      row.columns.push({ index, left: box.left, right: box.right });
    });
  }

  at(x: number, y: number): number {
    const rowEdge = (i: number) => (this.rows[i]!.bottom + this.rows[i + 1]!.top) / 2;
    let nextRow = this.row;
    while (nextRow + 1 < this.rows.length && y > rowEdge(nextRow) + SNAP_BUFFER) nextRow++;
    while (nextRow > 0 && y < rowEdge(nextRow - 1) - SNAP_BUFFER) nextRow--;
    const columns = this.rows[nextRow]!.columns;
    const colEdge = (i: number) => (columns[i]!.right + columns[i + 1]!.left) / 2;
    if (nextRow !== this.row) {
      this.row = nextRow;
      this.column = 0;
      while (this.column + 1 < columns.length && x > colEdge(this.column)) this.column++;
    } else {
      while (this.column + 1 < columns.length && x > colEdge(this.column) + SNAP_BUFFER) this.column++;
      while (this.column > 0 && x < colEdge(this.column - 1) - SNAP_BUFFER) this.column--;
    }
    return columns[this.column]!.index;
  }
}
