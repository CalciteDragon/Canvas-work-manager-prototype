import type { ProjectLayoutMode, SectionColumnSpan } from '@cwm/contracts';

const SUPPORTED_SPANS = [4, 6, 8, 12] as const satisfies readonly SectionColumnSpan[];

/** The four supported widths, narrowest first. */
export const COLUMN_SPANS: readonly SectionColumnSpan[] = SUPPORTED_SPANS;

/** Flow names its stops as fractions of the canvas (Slice 85.5, design review round 2, item 13). */
const FLOW_SPAN_NAMES: Record<SectionColumnSpan, string> = { 4: 'One third', 6: 'Half', 8: 'Two thirds', 12: 'Full width' };

/**
 * A width's short name: grid "8 of 12", flow "Two thirds"; full width is "Full width" in both (design review round 3,
 * item 6). The span badge and the Width menu's options.
 */
export const spanLabel = (mode: ProjectLayoutMode, span: SectionColumnSpan): string =>
  mode === 'flow' || span === 12 ? FLOW_SPAN_NAMES[span] : `${span} of 12`;

/** A Width menu option: the same words as the badge (`spanLabel`). */
export const widthOptionLabel = (mode: ProjectLayoutMode, span: SectionColumnSpan): string => spanLabel(mode, span);

/** The resize slider's `aria-valuetext`: grid "6 of 12 columns" ("Full width, 12 of 12 columns"), flow "Half". */
export const spanValueText = (mode: ProjectLayoutMode, span: SectionColumnSpan): string =>
  mode === 'flow' ? FLOW_SPAN_NAMES[span] : `${span === 12 ? 'Full width, ' : ''}${span} of 12 columns`;

/**
 * The live region's sentence after a width is saved: "Notes set to 8 of 12 columns.", "Notes set to half width.", and in
 * both layouts "Notes set to full width.".
 */
export const spanAnnouncement = (name: string, mode: ProjectLayoutMode, span: SectionColumnSpan): string => {
  if (mode === 'grid' && span !== 12) return `${name} set to ${span} of 12 columns.`;
  return `${name} set to ${span === 12 ? 'full width' : `${FLOW_SPAN_NAMES[span].toLowerCase()} width`}.`;
};
const DISTANCE_EPSILON = 0.01;

export interface SnapColumnSpanInput {
  mode: ProjectLayoutMode;
  trackWidth: number;
  columnGap: number;
  startSpan: SectionColumnSpan;
  deltaPx: number;
}

/**
 * Convert a pointer drag of the end edge into the nearest supported width for the current canvas layout. Placements are
 * anchored at their start, so only the end edge resizes (Slice 85.5, design review round 2, item 1).
 */
export const snapColumnSpan = ({
  mode,
  trackWidth,
  columnGap,
  startSpan,
  deltaPx,
}: SnapColumnSpanInput): SectionColumnSpan => {
  if (!Number.isFinite(trackWidth) || trackWidth <= 0 || !Number.isFinite(deltaPx)) return startSpan;

  const requestedWidth =
    widthForSpan(mode, trackWidth, columnGap, startSpan) + deltaPx;
  return SUPPORTED_SPANS.reduce((best, candidate) => {
    const distance = Math.abs(widthForSpan(mode, trackWidth, columnGap, candidate) - requestedWidth);
    const bestDistance = Math.abs(widthForSpan(mode, trackWidth, columnGap, best) - requestedWidth);
    if (distance < bestDistance - DISTANCE_EPSILON) return candidate;
    if (Math.abs(distance - bestDistance) <= DISTANCE_EPSILON && candidate > best) return candidate;
    return best;
  }, SUPPORTED_SPANS[0]);
};

/** Step through the existing width choices for the resize handle's keyboard controls. */
export const stepColumnSpan = (span: SectionColumnSpan, direction: -1 | 1): SectionColumnSpan => {
  const index = SUPPORTED_SPANS.indexOf(span);
  return SUPPORTED_SPANS[Math.max(0, Math.min(SUPPORTED_SPANS.length - 1, index + direction))];
};

const widthForSpan = (
  mode: ProjectLayoutMode,
  trackWidth: number,
  columnGap: number,
  span: SectionColumnSpan,
): number => {
  if (mode === 'flow') return (span / 12) * trackWidth;
  const gap = Math.max(0, columnGap);
  const columnWidth = Math.max(0, (trackWidth - 11 * gap) / 12);
  return span * columnWidth + (span - 1) * gap;
};
