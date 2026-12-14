import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import { SectionResizeHandle } from '../../../features/projects/canvas-chrome/section-resize-handle';
import type { LabForcedState } from './lab-types';

/**
 * Slice 85.5 step 2 (design review round 1's decision, resize A): the resize handle as a Design Lab specimen. It
 * **is** the product's `SectionResizeHandle` (the same slider semantics, pointer capture, snapping, Escape and keyboard
 * steps), with the reviewed look: a slim bar in the gap, a quarter-gap outside the card's edge, that widens and takes
 * the accent on hover; keyboard focus draws the ring around a 12 × 52 px rounded rectangle centred on the bar, with a
 * visible tooltip that is also the slider's description; dragging shows one indicator, a 4 px accent bar along the
 * card's straight edge, with no ring. The target is 24 px on a fine pointer (half the gap outward, one padding inward)
 * and 44 × 44 px on touch (one padding inward, the gap and 12 px of the neighbour's padding or the gutter outward,
 * never a content box). Design review round 2, item 1: there is no start-edge handle. `force` holds a state for the review set.
 */
@Component({
  selector: 'app-lab-resize-handle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      data-resize-handle
      [class.is-hover]="force() === 'hover'"
      [class.is-focus]="force() === 'focus'"
      [class.is-pressed]="force() === 'active' || force() === 'drag'"
      role="slider"
      tabindex="0"
      [attr.aria-label]="'Resize ' + name()"
      [attr.aria-describedby]="hintId"
      aria-orientation="horizontal"
      aria-valuemin="4"
      aria-valuemax="12"
      [attr.aria-valuenow]="displayedSpan()"
      [attr.aria-valuetext]="valueText()"
      (pointerdown)="pointerDown($event)"
      (pointermove)="pointerMove($event)"
      (pointerup)="pointerUp($event)"
      (pointercancel)="pointerCancel($event)"
      (lostpointercapture)="pointerCancel($event)"
      (keydown)="keyDown($event)"
      (blur)="commitKeyboardPreview()"
    >
      <span class="ring" aria-hidden="true"></span>
      <span class="mark" aria-hidden="true"></span>
      <span class="tip" aria-hidden="true">{{ hint }}</span>
      <span class="visually-hidden" [id]="hintId">{{ hint }}</span>
    </div>
  `,
  styleUrls: ['../../../features/projects/canvas-chrome/section-resize-handle.scss', './lab-resize-handle.scss'],
  host: {
    'data-edge': 'end',
    '[attr.data-lab-state]': 'force()',
    '(document:keydown.escape)': 'documentEscape($event)',
  },
})
export class LabResizeHandle extends SectionResizeHandle {
  readonly force = input<LabForcedState>(null);
}
