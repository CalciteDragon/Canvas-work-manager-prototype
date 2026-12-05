import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { SectionColumnSpan } from '@cwm/contracts';
import { Icon } from '../../../shared/components/icon/icon';

/** The insertion affordance's stable meaning, independent of its current canvas index. */
export type InsertionPointKind = 'before' | 'end' | 'gap';

/** Intent emitted by an insertion point; `beforeId: null` means append at the end. */
export interface InsertionIntent {
  kind: InsertionPointKind;
  beforeId: string | null;
  columnSpan: SectionColumnSpan;
}

/** A placement affordance: a line-and-plus overlay or a static host for a labelled end action. */
@Component({
  selector: 'app-insertion-point',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    @if (persistent()) {
      <ng-content />
    } @else {
    <button
      type="button"
      data-insertion-point-button
      [disabled]="disabled()"
      [attr.aria-label]="label()"
      (click)="select()"
    >
      <app-icon name="plus" />
      <span class="insertion-point__word" data-insertion-word aria-hidden="true">Add section</span>
    </button>
    }
  `,
  styleUrl: './insertion-point.scss',
  host: {
    '[attr.data-insertion-point]': 'kind()',
    '[attr.data-before-id]': 'beforeId()',
    '[style.--span]': 'columnSpan()',
    '[attr.data-persistent-insertion]': 'persistent() ? "" : null',
  },
})
export class InsertionPoint {
  /** Whether this control precedes a placement, follows the canvas, or fills a grid gap. */
  readonly kind = input.required<InsertionPointKind>();
  /** The stable placement anchor. `null` represents the end of the current order. */
  readonly beforeId = input.required<string | null>();
  /** Initial supported width; a gap target supplies the largest width that fits. */
  readonly columnSpan = input.required<SectionColumnSpan>();
  /** Accessible action label shown to keyboard and assistive-technology users. */
  readonly label = input.required<string>();
  /** Sorting suspends insertion, including programmatic activation. */
  readonly disabled = input(false);
  /** Project a labelled action in normal flow instead of painting an insertion overlay. */
  readonly persistent = input(false);

  /** Placement intent; the owning canvas resolves the anchor against its current order. */
  readonly selected = output<InsertionIntent>();

  /** Emit the stable anchor rather than an index that live placement reads could change. */
  select(): void {
    if (this.disabled()) return;
    this.selected.emit({
      kind: this.kind(),
      beforeId: this.beforeId(),
      columnSpan: this.columnSpan(),
    });
  }
}
