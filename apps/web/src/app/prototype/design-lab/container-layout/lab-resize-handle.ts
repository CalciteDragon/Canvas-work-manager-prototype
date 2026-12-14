import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import { Icon } from '../../../shared/components/icon/icon';
import { SectionResizeHandle } from '../../../features/projects/canvas-chrome/section-resize-handle';
import type { LabAlternative, LabForcedState } from './lab-types';

/**
 * Slice 85.5 step 1: the resize handle as a Design Lab specimen. It **is** the product's `SectionResizeHandle` (the
 * same slider semantics, pointer capture, snapping, Escape and keyboard steps), with a Lab template and look in three
 * alternatives. Each has a 24 px target, half the gap outward and one padding inward, never reaching the content box:
 * - `a`: a slim bar in the gap beside the card's edge, widening and taking the accent on hover, focus and drag;
 * - `b`: a bar just inside the card's edge, shown only while the card is hovered or focused;
 * - `c`: today's pill, redrawn: a small raised pill inside the card's padding with a two-line splitter mark.
 * The start edge mirrors the end and shows on hover only. `force` holds a state for the review set; while a resize
 * runs the canvas draws the guide, the span badge and the card's outline.
 */
@Component({
  selector: 'app-lab-resize-handle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div
      data-resize-handle
      [class.is-hover]="force() === 'hover'"
      [class.is-focus]="force() === 'focus'"
      [class.is-pressed]="force() === 'active' || force() === 'drag'"
      [attr.role]="isSlider() ? 'slider' : null"
      [attr.tabindex]="isSlider() ? 0 : null"
      [attr.aria-hidden]="isSlider() ? null : 'true'"
      [attr.aria-label]="isSlider() ? 'Resize ' + name() : null"
      [attr.aria-orientation]="isSlider() ? 'horizontal' : null"
      [attr.aria-valuemin]="isSlider() ? 4 : null"
      [attr.aria-valuemax]="isSlider() ? 12 : null"
      [attr.aria-valuenow]="isSlider() ? displayedSpan() : null"
      [attr.aria-valuetext]="isSlider() ? displayedSpan() + ' of 12 columns' : null"
      (pointerdown)="pressed.emit(); pointerDown($event)"
      (pointermove)="pointerMove($event)"
      (pointerup)="pointerUp($event)"
      (pointercancel)="pointerCancel($event)"
      (lostpointercapture)="pointerCancel($event)"
      (keydown)="keyDown($event)"
      (blur)="commitKeyboardPreview()"
    >
      <span class="mark" aria-hidden="true">
        @if (variant() === 'c') {
          <app-icon name="resize-edge" />
        }
      </span>
    </div>
  `,
  styleUrl: './lab-resize-handle.scss',
  host: {
    '[attr.data-edge]': 'edge()',
    '[attr.data-variant]': 'variant()',
    '[attr.data-lab-state]': 'force()',
    '(document:keydown.escape)': 'escapeDuringPointerDrag($event)',
  },
})
export class LabResizeHandle extends SectionResizeHandle {
  readonly variant = input<LabAlternative>('a');
  readonly force = input<LabForcedState>(null);
  /** A press, before any snap, so the canvas can show the guide at once. */
  readonly pressed = output<void>();
}
