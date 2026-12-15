import { ChangeDetectionStrategy, ChangeDetectorRef, Component, ElementRef, computed, inject, signal, viewChild } from '@angular/core';
import type { ProjectLayoutMode, ProjectSection, SectionColumnSpan } from '@cwm/contracts';
import { ResizeGuide } from '../../../features/projects/canvas-chrome/resize-guide';
import { spanAnnouncement, spanLabel } from '../../../features/projects/canvas-chrome/column-span';
import { ProjectSectionFrame } from '../../../features/projects/sections/section-frame/project-section-frame';
import type { ResizeMeasurement } from '../../../features/projects/canvas-chrome/section-resize-handle';
import { labSection, stubSectionDefinition } from '../design-lab-fixtures';
import { LabInsertion } from './lab-insertion';
import { LabLayoutPicker } from './lab-layout-picker';
import { LabMoveBoard } from './lab-move-board';
import { flip } from './lab-motion';
import { LabResizeHandle } from './lab-resize-handle';
import { LabWidthMenu } from './lab-width-menu';
import type { LabForcedState } from './lab-types';

interface GridRow { items: { section: ProjectSection; start: number; span: SectionColumnSpan }[]; free: number }

/**
 * Slice 85.5 step 2 (design review round 1's decision, before round 2): the container layout specimen in its one
 * reviewed design. A live canvas of real section frames at spans 12, 8, 4 (collapsed), 4, 4 and 6, with the layout
 * picker at its top right, the add-section controls, the resize handles (which resize for real: pointer drag with
 * snapping, keyboard steps, Escape, the guide beneath the cards, the span badge and a polite announcement), and every
 * change animated as the motion spec says (`lab-motion.ts`); state boards that hold every state still; the Section
 * menu's Width submenu and Move items; and the move preview with its drop slot. A full-width stage puts it all on the
 * product's ground and glass. Nothing here writes: the canvas is local state.
 */
@Component({
  selector: 'app-design-lab-container-layout',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [LabInsertion, LabLayoutPicker, LabMoveBoard, LabResizeHandle, ResizeGuide, LabWidthMenu, ProjectSectionFrame],
  templateUrl: './container-layout-lab.html',
  styleUrls: ['../panels/panels.scss', './container-layout-lab.scss', './container-layout-boards.scss'],
})
export class ContainerLayoutLab {
  private readonly changes = inject(ChangeDetectorRef);
  protected readonly mode = signal<ProjectLayoutMode>('flow');
  protected readonly readOnly = signal(false);
  /** Lab-only: the panel fills the viewport on the product's ground, so the canvas has a project page's width and glass. */
  protected readonly stage = signal(false);
  protected readonly resizing = signal<{ id: string; span: SectionColumnSpan } | null>(null);
  /** The polite live region's words: a committed width, or a cancelled resize. */
  protected readonly announcement = signal('');

  protected readonly definition = stubSectionDefinition();
  protected readonly rename = async (): Promise<boolean> => true;
  protected readonly saveConfig = async (): Promise<null> => null;
  protected readonly sections = signal<ProjectSection[]>([
    labSection({ id: 'lab-overview', title: 'Overview', columnSpan: 12 }),
    labSection({ id: 'lab-tasks', title: 'Tasks', columnSpan: 8 }),
    labSection({ id: 'lab-notes', title: 'Notes', columnSpan: 4, collapsed: true }),
    labSection({ id: 'lab-progress', title: 'Progress', columnSpan: 4 }),
    labSection({ id: 'lab-timeline', title: 'Timeline', columnSpan: 4 }),
    labSection({ id: 'lab-activity', title: 'Activity', columnSpan: 6 }),
  ]);

  protected readonly tasksSpan = computed(() => this.sections().find((section) => section.id === 'lab-tasks')?.columnSpan ?? 8);

  /** Board columns: the states each control holds still. */
  protected readonly pickerStates: readonly { label: string; force: LabForcedState; on: ProjectLayoutMode; mode: ProjectLayoutMode; disabled?: boolean }[] = [
    { label: 'Rest (flow)', force: 'rest', on: 'grid', mode: 'flow' },
    { label: 'Rest (grid)', force: 'rest', on: 'grid', mode: 'grid' },
    { label: 'Hover (unpressed)', force: 'hover', on: 'grid', mode: 'flow' },
    { label: 'Focus', force: 'focus', on: 'flow', mode: 'flow' },
    { label: 'Pressing', force: 'active', on: 'grid', mode: 'flow' },
    { label: 'Read-only (hover)', force: 'hover', on: 'grid', mode: 'grid', disabled: true },
  ];
  protected readonly addStates: readonly { label: string; force: LabForcedState }[] = [
    { label: 'Rest', force: 'rest' },
    { label: 'Hover', force: 'hover' },
    { label: 'Focus', force: 'focus' },
    { label: 'Pressed', force: 'active' },
  ];
  protected readonly resizeStates: readonly { label: string; force: LabForcedState; cardHover: boolean; target?: boolean }[] = [
    { label: 'Rest', force: 'rest', cardHover: false },
    { label: 'Card hover', force: null, cardHover: true },
    { label: 'Hover', force: 'hover', cardHover: true },
    { label: 'Focus', force: 'focus', cardHover: true },
    { label: 'Dragging', force: 'drag', cardHover: true },
    { label: 'Target (outlined)', force: 'rest', cardHover: true, target: true },
  ];

  private readonly track = viewChild<ElementRef<HTMLElement>>('track');
  protected readonly measure = (): ResizeMeasurement => {
    const element = this.track()?.nativeElement;
    if (!element) return { trackWidth: 0, columnGap: 0 };
    return { trackWidth: element.clientWidth, columnGap: Number.parseFloat(getComputedStyle(element).columnGap) || 0 };
  };

  protected spanOf(section: ProjectSection): SectionColumnSpan {
    const resizing = this.resizing();
    return resizing?.id === section.id ? resizing.span : section.columnSpan;
  }

  /** Grid rows as CSS packs them in order, with the free columns a gap target would offer. */
  protected readonly rows = computed<GridRow[]>(() => {
    const rows: GridRow[] = [];
    let row: GridRow = { items: [], free: 12 };
    for (const section of this.sections()) {
      const span = this.spanOf(section);
      if (span > row.free) { rows.push(row); row = { items: [], free: 12 }; }
      row.items.push({ section, start: 12 - row.free, span });
      row.free -= span;
    }
    rows.push(row);
    return rows;
  });

  protected gapAfter(section: ProjectSection): number {
    if (this.mode() !== 'grid') return 0;
    const row = this.rows().find((candidate) => candidate.items.at(-1)?.section === section);
    return row && row.free >= 4 ? row.free : 0;
  }

  protected startOf(id: string): number {
    for (const row of this.rows()) for (const cell of row.items) if (cell.section.id === id) return cell.start;
    return 0;
  }

  /** Every canvas change goes through the Lab's FLIP at its interaction's speed (the motion spec). */
  private animate(change: () => void, speed: 'fast' | 'base'): void {
    flip(this.track()?.nativeElement, '[data-lab-item], [data-lab-gap]', () => { change(); this.changes.detectChanges(); }, speed);
  }

  protected setMode(mode: ProjectLayoutMode): void {
    if (mode === this.mode()) return;
    this.animate(() => this.mode.set(mode), 'base');
  }

  protected pressed(section: ProjectSection): void {
    this.resizing.set({ id: section.id, span: section.columnSpan });
  }

  protected preview(section: ProjectSection, span: SectionColumnSpan): void {
    this.animate(() => this.resizing.set({ id: section.id, span }), 'fast');
  }

  protected commit(section: ProjectSection, span: SectionColumnSpan): void {
    this.animate(() => { this.setSpan(section.id, span); this.resizing.set(null); }, 'fast');
    this.announce(spanAnnouncement(section.title ?? 'Section', this.mode(), span));
  }

  protected cancel(): void {
    this.animate(() => this.resizing.set(null), 'base');
    this.announce('Resize cancelled.');
  }

  /** The Width submenu writes through the same path as a resize commit. */
  protected chooseWidth(id: string, span: SectionColumnSpan): void {
    const section = this.sections().find((candidate) => candidate.id === id);
    if (!section || section.columnSpan === span) return;
    this.animate(() => this.setSpan(id, span), 'base');
    this.announce(spanAnnouncement(section.title ?? 'Section', this.mode(), span));
  }

  /** Move up or down one place in the order (the grid's reading order). */
  protected move(id: string, direction: -1 | 1): void {
    const sections = [...this.sections()];
    const index = sections.findIndex((section) => section.id === id);
    const target = index + direction;
    if (index < 0 || target < 0 || target >= sections.length) return;
    [sections[index], sections[target]] = [sections[target]!, sections[index]!];
    this.animate(() => this.sections.set(sections), 'base');
    this.announcement.set(`${sections[target]!.title ?? 'Section'} moved to position ${target + 1} of ${sections.length}`);
  }

  /** Cleared first, so the same words said twice are heard twice (design review round 2, item 15). */
  private announce(text: string): void {
    this.announcement.set('');
    this.changes.detectChanges();
    this.announcement.set(text);
  }

  protected readonly spanLabel = spanLabel;

  private setSpan(id: string, span: SectionColumnSpan): void {
    this.sections.update((sections) => sections.map((section) => section.id === id ? { ...section, columnSpan: span } : section));
  }

  protected readonly checked = (event: Event): boolean => (event.target as HTMLInputElement).checked;
}
