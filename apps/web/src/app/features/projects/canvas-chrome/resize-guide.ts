import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { ProjectLayoutMode, SectionColumnSpan } from '@cwm/contracts';
import { COLUMN_SPANS, spanLabel } from './column-span';

/**
 * Slice 85.5 (§27, design reviews 1 and 2): the column guide shown while a placement is resized, drawn **beneath** the
 * cards (the canvas isolates its stacking, and the guide is a negative layer in it). Grid: the 12 columns as a neutral
 * wash, the previewed span marked by a 1 px accent tick along its top. Flow: the four stops as lines named as
 * fractions of the canvas above it, the last right-aligned to its stop, the previewed stop in the accent. Decorative:
 * the slider's value text, the span badge and the live region carry the width.
 */
@Component({
  selector: 'app-resize-guide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (mode() === 'grid') {
      @for (column of columns; track column) {
        <span data-guide-column class="column" [attr.data-on]="column >= start() && column < start() + span() ? '' : null"></span>
      }
    } @else {
      @for (stop of stops; track stop) {
        <span data-guide-stop class="stop" [attr.data-on]="stop === span() ? '' : null" [class.stop--last]="stop === 12"
          [style.inset-inline-start]="(stop / 12) * 100 + '%'"><span class="stop__label">{{ label(stop) }}</span></span>
      }
    }
  `,
  styleUrl: './resize-guide.scss',
  host: { 'aria-hidden': 'true', '[attr.data-mode]': 'mode()' },
})
export class ResizeGuide {
  readonly mode = input.required<ProjectLayoutMode>();
  /** The previewed width. */
  readonly span = input.required<SectionColumnSpan>();
  /** The first grid column (0-based) of the placement being resized. */
  readonly start = input(0);
  protected readonly columns = Array.from({ length: 12 }, (_, index) => index);
  protected readonly stops = COLUMN_SPANS;
  protected readonly label = (stop: SectionColumnSpan) => spanLabel('flow', stop);
}
