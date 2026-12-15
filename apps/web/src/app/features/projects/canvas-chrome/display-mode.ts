import type { Signal } from '@angular/core';
import type { ProjectLayoutMode } from '@cwm/contracts';
import { PHONE_LANDSCAPE_MAX_HEIGHT, SHELL_NARROW_BREAKPOINT } from '../../../core/layout/breakpoints';
import { mediaMatches } from './coarse-pointer';

/**
 * Slice 85.5, a post-Gate-2 change (Tyler, 2026-12-15: "force flow layout only on mobile. having two items side by side
 * on a vertical screen makes them too thin."). The canvas shows flow, with every placement at full width, on:
 *
 * - a window at or below the shell's narrow breakpoint (`max-width: 48rem`, the same rule as the shell's drawer and as
 *   the picker's Open question 1), which is every phone held upright; and
 * - a device whose **primary** pointer is coarse, held in portrait (`orientation: portrait`, the viewport at least as
 *   tall as it is wide): a tablet upright, where a grid row of two or three cards left each 165 to 360 px wide.
 * - a coarse primary pointer at most `PHONE_LANDSCAPE_MAX_HEIGHT` (30rem, 480 px) tall: a phone held sideways (844 × 390,
 *   932 × 430), whose landscape grid drew thirds 173 px wide. Tablets in landscape are 744 px tall or more and keep grid.
 *
 * `pointer` (primary), not the app's touch query's `any-pointer`: a touchscreen laptop's primary pointer is fine, and a
 * tall window on it keeps its grid. A display rule only: the stored `projectLayoutMode` and every span are untouched.
 */
export const FLOW_ONLY_QUERY = [
  `(max-width: ${SHELL_NARROW_BREAKPOINT})`,
  '(pointer: coarse) and (orientation: portrait)',
  `(pointer: coarse) and (max-height: ${PHONE_LANDSCAPE_MAX_HEIGHT})`,
].join(', ');

/** The layout the canvas shows: the stored mode, unless the flag is off or the viewport is flow-only. */
export function canvasDisplayMode(
  stored: ProjectLayoutMode,
  { gridEnabled, flowOnly }: { gridEnabled: boolean; flowOnly: boolean },
): ProjectLayoutMode {
  return gridEnabled && !flowOnly ? stored : 'flow';
}

/** Whether the viewport is flow-only, kept current through a rotation or a resize. Call it in an injection context. */
export function flowOnlyViewport(): Signal<boolean> {
  return mediaMatches(FLOW_ONLY_QUERY);
}
