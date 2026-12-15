import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { SectionColumnSpan } from '@cwm/contracts';

/**
 * The canvas wrapper a `ProjectSectionFrame` needs in order to have a **width**.
 *
 * The frame itself writes only `[attr.data-column-span]`; the actual width comes from
 * `.section-canvas--flow .section-canvas__item--span-N` in `project-canvas.scss`, applied by
 * `ProjectCanvas` to a wrapper element, in *that* component's emulated-encapsulation
 * stylesheet. A bare frame shows no width difference at all — so "Full Width" and "Half
 * Width" would be pixel-identical and the variant set would be a lie.
 *
 * This reproduces those rules for the Design Lab panel **and** the Storybook story set,
 * which is why it lives here rather than inside either one.
 */
@Component({
  selector: 'app-section-canvas-frame',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './section-canvas-frame.scss',
  template: `
    <div
      data-section-canvas-frame
      class="canvas"
      [class.canvas--flow]="mode() === 'flow'"
      [class.canvas--grid]="mode() === 'grid'"
    >
      <div
        class="canvas__item"
        [class.canvas__item--focus]="focused()"
        [attr.data-column-span]="columnSpan()"
        [class.canvas__item--span-12]="columnSpan() === 12"
        [class.canvas__item--span-8]="columnSpan() === 8"
        [class.canvas__item--span-6]="columnSpan() === 6"
        [class.canvas__item--span-4]="columnSpan() === 4"
      >
        <ng-content />
      </div>
    </div>
  `,
})
export class SectionCanvasFrame {
  readonly columnSpan = input.required<SectionColumnSpan>();
  readonly focused = input(false);
  readonly mode = input<'flow' | 'grid'>('flow');
}
