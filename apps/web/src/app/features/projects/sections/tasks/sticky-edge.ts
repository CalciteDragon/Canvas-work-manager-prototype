/** A row's or the arrived row's vertical extent, in viewport pixels. */
export interface Extent { readonly top: number; readonly bottom: number }

/**
 * Slice 85.2 K4: how far to scroll, after an arrival scroll, so the stuck add bar's lower edge falls
 * between rows rather than across one, whose controls it would leave partly covered (axe's
 * `target-size`). Scrolling on passes the cut row wholly under the bar; when that would push the
 * arrived row under the bar, scrolling back brings the cut row wholly out, if the arrived row stays
 * above `portBottom`. Each move needs the scroll room for it (`room.on` below, `room.back` above): at the
 * end of a page the centring scroll has already used it up. 0 when nothing is cut or no move fits.
 */
export const passUnderBar = (
  edge: number,
  rows: readonly Extent[],
  arrived: Extent,
  portBottom: number,
  room: { readonly on: number; readonly back: number } = { on: Infinity, back: Infinity },
): number => {
  const cut = rows.find(({ top, bottom }) => top < edge && bottom > edge);
  if (cut === undefined) return 0;
  const on = cut.bottom - edge;
  if (arrived.top - on >= edge && on <= room.on) return on;
  const back = cut.top - edge;
  return arrived.bottom - back <= portBottom && -back <= room.back ? back : 0;
};

/** The nearest ancestor that scrolls vertically, or the document's scrolling element. */
export const scrollParentOf = (element: HTMLElement): Element | null => {
  for (let parent = element.parentElement; parent !== null; parent = parent.parentElement) {
    const { overflowY } = getComputedStyle(parent);
    if ((overflowY === 'auto' || overflowY === 'scroll') && parent.scrollHeight > parent.clientHeight) return parent;
  }
  // An engine without `scrollingElement` (jsdom) has no page port to measure.
  return document.scrollingElement ?? null;
};
