import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { ProjectLayoutMode, SectionColumnSpan } from '@cwm/contracts';

/**
 * Slice 85.5 step 2 (design review round 1's decision): the column guide shown while a resize runs, drawn **beneath**
 * the cards (the canvas isolates its stacking, the guide sits under the section layer). Grid: the 12 columns as a
 * neutral wash (text 4% in dark, 3% in light), the target span marked by a 1 px accent tick along its top. Flow: the
 * four stops (4, 6, 8 and 12 of 12) as lines with their labels above the canvas, the last right-aligned to its stop,
 * the previewed stop in the accent. Decorative; the slider's value text, the span badge and the live region carry the
 * number.
 */
@Component({
  selector: 'app-lab-resize-guide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (mode() === 'grid') {
      @for (column of columns; track column) {
        <span class="column" [class.column--on]="column >= start() && column < start() + span()"></span>
      }
    } @else {
      @for (stop of stops; track stop) {
        <span class="stop" [class.stop--on]="stop === span()" [class.stop--last]="stop === 12" [style.inset-inline-start]="position(stop)">
          <span class="stop__label">{{ stop }}</span>
        </span>
      }
    }
  `,
  styleUrl: './lab-resize-guide.scss',
  host: { 'aria-hidden': 'true', '[attr.data-mode]': 'mode()' },
})
export class LabResizeGuide {
  readonly mode = input.required<ProjectLayoutMode>();
  readonly span = input.required<SectionColumnSpan>();
  /** The first grid column (0-based) of the placement being resized. */
  readonly start = input(0);
  protected readonly columns = Array.from({ length: 12 }, (_, index) => index);
  protected readonly stops: readonly SectionColumnSpan[] = [4, 6, 8, 12];
  /** A flow stop's line sits on the edge a placement of that span would end at. */
  protected readonly position = (stop: SectionColumnSpan) => `${(stop / 12) * 100}%`;
  protected readonly label = computed(() => `${this.span()} of 12`);
}
