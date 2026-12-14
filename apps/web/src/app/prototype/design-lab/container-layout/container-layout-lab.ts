import { ChangeDetectionStrategy, Component, ElementRef, computed, signal, viewChild } from '@angular/core';
import type { ProjectLayoutMode, ProjectSection, SectionColumnSpan } from '@cwm/contracts';
import { ProjectSectionFrame } from '../../../features/projects/sections/section-frame/project-section-frame';
import type { ResizeMeasurement } from '../../../features/projects/canvas-chrome/section-resize-handle';
import type { IconName } from '../../../shared/components/icon/icon';
import { labSection, stubSectionDefinition } from '../design-lab-fixtures';
import { LabInsertion } from './lab-insertion';
import { LabLayoutPicker } from './lab-layout-picker';
import { LabResizeGuide } from './lab-resize-guide';
import { LabResizeHandle } from './lab-resize-handle';
import { LAB_ALTERNATIVES, type LabAlternative, type LabForcedState } from './lab-types';

interface LabItem { section: ProjectSection; icon: IconName }
interface GridRow { items: { item: LabItem; start: number; span: SectionColumnSpan }[]; free: number }

/**
 * Slice 85.5 step 1 (design exploration, before design review round 1): the container layout specimen. A live canvas
 * with the real section frames, the layout picker at its top right, the add-section controls and the resize handles
 * (which resize for real: pointer drag with snapping, keyboard steps, Escape, the guide and the span badge), each drawn
 * in the alternative its Lab-only choice names; state boards that hold every state of every alternative still; and
 * the move preview with its drop slot. Nothing here writes: the canvas is local state. Step 2 keeps one design and
 * deletes the choice.
 */
@Component({
  selector: 'app-design-lab-container-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LabInsertion, LabLayoutPicker, LabResizeGuide, LabResizeHandle, ProjectSectionFrame],
  templateUrl: './container-layout-lab.html',
  styleUrls: ['../panels/panels.scss', './container-layout-lab.scss', './container-layout-boards.scss'],
})
export class ContainerLayoutLab {
  protected readonly alternatives = LAB_ALTERNATIVES;
  protected readonly controls = [
    { id: 'picker', label: 'Layout picker' },
    { id: 'add', label: 'Add section' },
    { id: 'resize', label: 'Resize handle' },
  ] as const;
  protected readonly choice = signal<Record<'picker' | 'add' | 'resize', LabAlternative>>({ picker: 'a', add: 'a', resize: 'a' });
  protected readonly mode = signal<ProjectLayoutMode>('flow');
  protected readonly readOnly = signal(false);
  /** Lab-only: the panel fills the viewport, with the sidebar's inset, so the canvas has a product page's width. */
  protected readonly stage = signal(false);
  protected readonly resizing = signal<{ id: string; span: SectionColumnSpan } | null>(null);

  protected readonly definition = stubSectionDefinition();
  protected readonly rename = async (): Promise<boolean> => true;
  protected readonly saveConfig = async (): Promise<null> => null;
  protected readonly items = signal<LabItem[]>([
    { section: labSection({ id: 'lab-overview', title: 'Overview', columnSpan: 12 }), icon: 'markdown' },
    { section: labSection({ id: 'lab-tasks', title: 'Tasks', columnSpan: 6 }), icon: 'task-list' },
    { section: labSection({ id: 'lab-notes', title: 'Notes', columnSpan: 6, collapsed: true }), icon: 'markdown' },
    { section: labSection({ id: 'lab-progress', title: 'Progress', columnSpan: 4 }), icon: 'progress' },
    { section: labSection({ id: 'lab-timeline', title: 'Timeline', columnSpan: 4 }), icon: 'timeline' },
  ]);

  /** Board columns: the states each control holds still. */
  protected readonly pickerStates: readonly { label: string; force: LabForcedState; on: ProjectLayoutMode; mode: ProjectLayoutMode; disabled?: boolean }[] = [
    { label: 'Rest (flow)', force: 'rest', on: 'grid', mode: 'flow' },
    { label: 'Rest (grid)', force: 'rest', on: 'grid', mode: 'grid' },
    { label: 'Hover', force: 'hover', on: 'grid', mode: 'flow' },
    { label: 'Focus', force: 'focus', on: 'flow', mode: 'flow' },
    { label: 'Pressed', force: 'active', on: 'grid', mode: 'flow' },
    { label: 'Read-only', force: 'rest', on: 'grid', mode: 'grid', disabled: true },
  ];
  protected readonly addStates: readonly { label: string; force: LabForcedState }[] = [
    { label: 'Rest', force: 'rest' },
    { label: 'Hover', force: 'hover' },
    { label: 'Focus', force: 'focus' },
    { label: 'Pressed', force: 'active' },
  ];
  protected readonly resizeStates: readonly { label: string; force: LabForcedState; cardHover: boolean }[] = [
    { label: 'Rest', force: 'rest', cardHover: false },
    { label: 'Card hover', force: null, cardHover: true },
    { label: 'Hover', force: 'hover', cardHover: true },
    { label: 'Focus', force: 'focus', cardHover: true },
    { label: 'Dragging', force: 'drag', cardHover: true },
  ];

  private readonly track = viewChild<ElementRef<HTMLElement>>('track');
  protected readonly measure = (): ResizeMeasurement => {
    const element = this.track()?.nativeElement;
    if (!element) return { trackWidth: 0, columnGap: 0 };
    return { trackWidth: element.clientWidth, columnGap: Number.parseFloat(getComputedStyle(element).columnGap) || 0 };
  };

  protected spanOf(item: LabItem): SectionColumnSpan {
    const resizing = this.resizing();
    return resizing?.id === item.section.id ? resizing.span : item.section.columnSpan;
  }

  /** Grid rows as CSS packs them in order, with the free columns a gap target would offer. */
  protected readonly rows = computed<GridRow[]>(() => {
    const rows: GridRow[] = [];
    let row: GridRow = { items: [], free: 12 };
    for (const item of this.items()) {
      const span = this.spanOf(item);
      if (span > row.free) { rows.push(row); row = { items: [], free: 12 }; }
      row.items.push({ item, start: 12 - row.free, span });
      row.free -= span;
    }
    rows.push(row);
    return rows;
  });

  protected gapAfter(item: LabItem): number {
    if (this.mode() !== 'grid') return 0;
    const row = this.rows().find((candidate) => candidate.items.at(-1)?.item === item);
    return row && row.free >= 4 ? row.free : 0;
  }

  protected startOf(id: string): number {
    for (const row of this.rows()) for (const cell of row.items) if (cell.item.section.id === id) return cell.start;
    return 0;
  }

  protected setChoice(control: 'picker' | 'add' | 'resize', value: LabAlternative): void {
    this.choice.update((choice) => ({ ...choice, [control]: value }));
  }

  protected pressed(item: LabItem): void {
    this.resizing.set({ id: item.section.id, span: item.section.columnSpan });
  }

  protected preview(item: LabItem, span: SectionColumnSpan): void {
    this.resizing.set({ id: item.section.id, span });
  }

  protected commit(item: LabItem, span: SectionColumnSpan): void {
    this.items.update((items) => items.map((candidate) => candidate === item
      ? { ...candidate, section: { ...candidate.section, columnSpan: span } } : candidate));
    this.resizing.set(null);
  }

  protected cancel(): void {
    this.resizing.set(null);
  }

  protected readonly checked = (event: Event): boolean => (event.target as HTMLInputElement).checked;
}
