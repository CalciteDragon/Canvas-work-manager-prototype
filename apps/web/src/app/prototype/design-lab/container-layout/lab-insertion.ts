import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { Icon } from '../../../shared/components/icon/icon';
import type { LabAlternative, LabForcedState } from './lab-types';

/**
 * Slice 85.5 step 1: the add-section controls as a Design Lab specimen, in three alternatives. `before` is the strip
 * over the gap above a placement, `gap` a grid row's free columns, `end` the action after the canvas.
 * - `a`: nothing at rest; on hover or focus a hairline across the card's straight edge and a 24 px plus chip fade in
 *   (no size jump). End: the ghost button, as today.
 * - `b`: a short centred dash at rest that grows into the hairline, with the chip. End: a full-width dashed tile.
 * - `c`: today's small plus, softened; on hover a labelled "Add section" pill with the hairline. End: a quiet text
 *   button.
 * On touch every alternative keeps a row between sections (85.1 R8): `a` a hairline-bordered pill with the word, `b` a
 * hairline with a plus chip, `c` today's muted "+ Add section". `force` holds a state for the review set.
 */
@Component({
  selector: 'app-lab-insertion',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    @if (kind() === 'end') {
      <button
        type="button"
        class="end"
        data-insertion-point-button
        [class.button]="variant() === 'a'"
        [class.button--ghost]="variant() === 'a'"
        [class.is-hover]="force() === 'hover'"
        [class.is-focus]="force() === 'focus'"
        [class.is-pressed]="force() === 'active'"
        [disabled]="disabled()"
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
        [disabled]="disabled()"
      >
        <span class="rule" aria-hidden="true"></span>
        <span class="chip" aria-hidden="true"><app-icon name="plus" /><span class="chip__word">Add section</span></span>
      </button>
    }
  `,
  styleUrls: ['./lab-insertion.scss', './lab-insertion-end.scss'],
  host: {
    '[attr.data-kind]': 'kind()',
    '[attr.data-variant]': 'variant()',
    '[attr.data-lab-state]': 'force()',
  },
})
export class LabInsertion {
  readonly kind = input.required<'before' | 'gap' | 'end'>();
  readonly variant = input<LabAlternative>('a');
  readonly label = input('Add a section');
  readonly disabled = input(false);
  readonly force = input<LabForcedState>(null);
}
