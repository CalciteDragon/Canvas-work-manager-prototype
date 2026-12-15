import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, computed, inject, input, signal, viewChild } from '@angular/core';
import type { ProjectLayoutMode } from '@cwm/contracts';
import { Icon } from '../../../shared/components/icon/icon';
import { flip } from './lab-motion';

interface MoveCell { key: string; title: string; span: number }

/**
 * Slice 85.5 step 2 (design review round 1's decision): a pointer move held mid-drag, for one layout. The lifted card
 * (the raised surface, one step lighter than a sheet in dark, a 1 px edge at 3:1 against the ground, the medium
 * shadow, scale 1.02) floats where the pointer holds it; the drop slot (the same in flow and grid: a 1.5 px dashed
 * accent edge over an 8% accent fill, the large radius) shows where it lands at its span. "Next slot" moves the slot one
 * place, the siblings sliding (the motion spec's sibling slide); "Drop" settles the card into the slot; "Reset" lifts
 * it again. In grid a focused grip carries the hint that Up and Down move in reading order.
 */
@Component({
  selector: 'app-lab-move-board',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div class="move" #list [class.move--grid]="mode() === 'grid'" [attr.data-lab-move]="mode()">
      @for (cell of cells(); track cell.key) {
        @if (cell.key === 'tasks') {
          @if (dropped()) {
            <span class="mini" data-key="tasks" [style.--span]="cell.span"><span class="mini__title">Tasks</span><span class="mini__line"></span></span>
          } @else {
            <span class="slot" data-key="slot" data-lab-slot [style.--span]="cell.span"></span>
          }
        } @else {
          <span class="mini" [attr.data-key]="cell.key" [style.--span]="cell.span"><span class="mini__title">{{ cell.title }}</span></span>
        }
      }
      @if (!dropped()) {
        <span class="mini mini--lifted" data-key="tasks" data-lab-lifted [style.--span]="taskSpan()"><span class="mini__title">Tasks</span><span class="mini__line"></span></span>
      }
    </div>
    <div class="move__actions">
      <button type="button" class="button button--sm" data-lab-move-next (click)="next()">Next slot</button>
      <button type="button" class="button button--sm" data-lab-move-drop (click)="drop()">Drop</button>
      <button type="button" class="button button--sm" data-lab-move-reset (click)="reset()">Reset</button>
    </div>
    @if (mode() === 'grid') {
      <div class="grip-hint" data-lab-grip-hint>
        <span class="mini mini--header">
          <span class="tool grip-hint__grip" aria-hidden="true"><app-icon name="grip" /></span>
          <span class="mini__title">Tasks</span>
        </span>
        <span class="grip-hint__tip">Up and Down move in reading order</span>
      </div>
    }
  `,
  styleUrl: './lab-move-board.scss',
})
export class LabMoveBoard {
  private readonly changes = inject(ChangeDetectorRef);
  readonly mode = input.required<ProjectLayoutMode>();
  private readonly list = viewChild.required<ElementRef<HTMLElement>>('list');
  protected readonly slot = signal(1);
  protected readonly dropped = signal(false);
  private readonly others = computed<MoveCell[]>(() => this.mode() === 'grid'
    ? [{ key: 'overview', title: 'Overview', span: 6 }, { key: 'progress', title: 'Progress', span: 4 }, { key: 'timeline', title: 'Timeline', span: 8 }]
    : [{ key: 'overview', title: 'Overview', span: 12 }, { key: 'notes', title: 'Notes', span: 12 }, { key: 'timeline', title: 'Timeline', span: 12 }]);
  protected readonly taskSpan = computed(() => (this.mode() === 'grid' ? 6 : 12));
  protected readonly cells = computed<MoveCell[]>(() => {
    const cells = [...this.others()];
    cells.splice(this.slot(), 0, { key: 'tasks', title: 'Tasks', span: this.taskSpan() });
    return cells;
  });

  private animate(change: () => void, speed: 'fast' | 'base'): void {
    flip(this.list().nativeElement, '[data-key]', () => { change(); this.changes.detectChanges(); }, speed);
  }

  protected next(): void {
    if (this.dropped()) return;
    this.animate(() => this.slot.update((slot) => (slot + 1) % (this.others().length + 1)), 'fast');
  }

  protected drop(): void {
    if (this.dropped()) return;
    this.animate(() => this.dropped.set(true), 'base');
  }

  protected reset(): void {
    this.slot.set(1);
    this.dropped.set(false);
  }
}
