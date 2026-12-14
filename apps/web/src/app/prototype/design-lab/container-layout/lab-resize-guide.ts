import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { ProjectLayoutMode, SectionColumnSpan } from '@cwm/contracts';

/**
 * Slice 85.5 step 1: the column guide shown over the canvas while a resize runs: the 12 columns in grid, the four
 * stops (4, 6, 8 and 12 of 12) in flow, the stop being previewed drawn in the accent. Decorative; the slider's value
 * text and the span badge carry the number.
 */
@Component({
  selector: 'app-lab-resize-guide',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (mode() === 'grid') {
      @for (column of columns; track column) {
        <span class="column" [class.column--on]="column >= startColumn() && column < startColumn() + span()"></span>
      }
    } @else {
      @for (stop of stops; track stop) {
        <span class="stop" [class.stop--on]="stop === span()" [style.inset-inline-start.%]="(stop / 12) * 100">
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
  protected readonly startColumn = computed(() => this.start());
  protected readonly columns = Array.from({ length: 12 }, (_, index) => index);
  protected readonly stops: readonly SectionColumnSpan[] = [4, 6, 8, 12];
}
