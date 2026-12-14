import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from '../../../shared/components/icon/icon';
import type { LabForcedState } from './lab-types';

/**
 * Slice 85.5 step 2 (design review round 1's decision, add section A everywhere): the add-section controls as a
 * Design Lab specimen. `before` is the strip over the gap above a placement, `gap` a grid row's free columns, `end` the
 * action after the canvas.
 * - Between: nothing at rest on a fine pointer; on hover or focus a 1 px hairline (text 20%, its ends fading over
 *   16 px) and a 24 px plus chip, the only accent, fade in with no size jump.
 * - Grid gap: a neutral dashed ghost cell (text 24%, no tint) with the chip, on hover or focus.
 * - End: the ghost "Add a section" button, always visible, as tall as the picker's track.
 * - Touch (any coarse pointer): the row between sections is the gap itself, 44 px tall, holding a 32 px "Add section"
 *   pill centred in it, clear of both cards; the grid gap shows its chip without a dash.
 * `force` holds a state for the review set.
 */
@Component({
  selector: 'app-lab-insertion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    @if (kind() === 'end') {
      <button
        type="button"
        class="button button--ghost end"
        data-insertion-point-button
        [class.is-hover]="force() === 'hover'"
        [class.is-focus]="force() === 'focus'"
        [class.is-pressed]="force() === 'active'"
      >
        <app-icon name="plus" /> Add a section
      </button>
    } @else {
      <button
        type="button"
        data-insertion-point-button
        [attr.aria-label]="label()"
        [class.is-hover]="force() === 'hover'"
        [class.is-focus]="force() === 'focus'"
        [class.is-pressed]="force() === 'active'"
      >
        <span class="rule" aria-hidden="true"></span>
        <span class="chip" aria-hidden="true"><app-icon name="plus" /><span class="chip__word">Add section</span></span>
      </button>
    }
  `,
  styleUrls: ['./lab-insertion.scss'],
  host: {
    '[attr.data-kind]': 'kind()',
    '[attr.data-lab-state]': 'force()',
  },
})
export class LabInsertion {
  readonly kind = input.required<'before' | 'gap' | 'end'>();
  readonly label = input('Add a section');
  readonly force = input<LabForcedState>(null);
}
