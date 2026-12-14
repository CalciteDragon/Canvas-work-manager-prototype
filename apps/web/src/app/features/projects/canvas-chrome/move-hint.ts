import { ChangeDetectionStrategy, Component } from '@angular/core';

/** The grid grip's hint (Slice 85.5, design review round 2, item 19). */
export const GRID_MOVE_HINT = 'Up and Down move in reading order.';

/** The flow grip's description (design review round 3, accessibility item 6); flow shows no visible hint. */
export const FLOW_MOVE_HINT = 'Up and Down move it one place.';

/**
 * Slice 85.5 step 6a: in grid, Up and Down on a grip still move one place in the order, which is the grid's reading
 * order, not a direction on screen. The frame places this hint right after its grip and names it as the grip's
 * `aria-describedby`; it shows with the grip's keyboard focus (the frame's `:focus-visible + app-move-hint` rule) and
 * Escape hides it with focus kept (`move-hint--dismissed`, WCAG 1.4.13).
 */
@Component({
  selector: 'app-move-hint',
  changeDetection: ChangeDetectionStrategy.OnPush,
  host: { role: 'tooltip' },
  template: `{{ text }}`,
  styleUrl: './move-hint.scss',
})
export class MoveHint {
  protected readonly text = GRID_MOVE_HINT;
}
