import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { ProjectLayoutMode } from '@cwm/contracts';
import { Icon, type IconName } from '../../../shared/components/icon/icon';
import { toolbarKeydown } from '../../../features/projects/canvas-chrome/toolbar-keys';
import type { LabAlternative, LabForcedState } from './lab-types';

/**
 * Slice 85.5 step 1: the canvas's layout picker as a Design Lab specimen, in three alternatives (`a` an inset track
 * with a raised thumb, `b` an outlined pair, `c` bare icons with an indicator). Two `aria-pressed` buttons in a
 * "Layout" group, one Tab stop (Left, Right, Home and End rove; Enter and Space choose); choosing the pressed one
 * emits nothing. `force` holds a state still on one segment for the review set (`is-hover`, `is-focus`, `is-pressed`,
 * as the Controls panel does). Step 3 builds the reviewed one as `canvas-chrome/layout-picker.ts`.
 */
@Component({
  selector: 'app-lab-layout-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div class="picker" role="group" aria-label="Layout" (keydown)="keydown($event)">
      @for (option of options; track option.mode; let index = $index) {
        <button
          type="button"
          class="picker__segment"
          [attr.data-layout-option]="option.mode"
          [attr.aria-label]="option.label"
          [attr.aria-pressed]="mode() === option.mode"
          [attr.aria-disabled]="disabled() ? 'true' : null"
          [attr.aria-describedby]="disabled() ? id() + '-reason' : null"
          [tabindex]="mode() === option.mode ? 0 : -1"
          [class.is-hover]="forcedOn(option.mode, 'hover')"
          [class.is-focus]="forcedOn(option.mode, 'focus')"
          [class.is-pressed]="forcedOn(option.mode, 'active')"
          (click)="choose(option.mode)"
        >
          <app-icon [name]="option.icon" />
          <span class="picker__tip" aria-hidden="true">{{ disabled() ? reason : option.label }}</span>
        </button>
      }
    </div>
    @if (disabled()) {
      <span class="visually-hidden" [id]="id() + '-reason'">{{ reason }}</span>
    }
  `,
  styleUrl: './lab-layout-picker.scss',
  host: {
    '[attr.data-variant]': 'variant()',
    '[attr.data-lab-state]': 'force()',
    '[attr.data-disabled]': 'disabled() ? "" : null',
  },
})
export class LabLayoutPicker {
  readonly variant = input<LabAlternative>('a');
  readonly mode = input.required<ProjectLayoutMode>();
  readonly disabled = input(false);
  /** A held state for the review set, on `forceOn`'s segment. */
  readonly force = input<LabForcedState>(null);
  readonly forceOn = input<ProjectLayoutMode>('grid');
  /** Unique per instance, for the disabled reason's id. */
  readonly id = input('lab-picker');
  readonly chosen = output<ProjectLayoutMode>();

  protected readonly reason = 'This project is archived, so its layout can’t change.';
  protected readonly options: readonly { mode: ProjectLayoutMode; label: string; icon: IconName }[] = [
    { mode: 'flow', label: 'Flow layout', icon: 'layout-flow' },
    { mode: 'grid', label: 'Grid layout', icon: 'layout-grid' },
  ];

  protected forcedOn(mode: ProjectLayoutMode, state: LabForcedState): boolean {
    return this.force() === state && this.forceOn() === mode;
  }

  protected keydown(event: KeyboardEvent): void {
    toolbarKeydown(event);
  }

  protected choose(mode: ProjectLayoutMode): void {
    if (this.disabled() || mode === this.mode()) return;
    this.chosen.emit(mode);
  }
}
