import type { SectionContentInputs } from '../section-contract';
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, signal, viewChild } from '@angular/core';
import { nameOf, type ProgressFormula, type ProjectSection, type SectionConfig } from '@cwm/contracts';
import { FailureMessage } from '../../../../shared/feedback/failure-message';
import { Icon } from '../../../../shared/components/icon/icon';
import { SECTION_FRAME_NAME } from '../section-frame-name';
import { ProgressStore } from './progress-store';

/** Distinguishes two Progress views over the same source on one page. */
let nextInstance = 0;

@Component({ selector: 'app-progress-section', changeDetection: ChangeDetectionStrategy.OnPush, imports: [FailureMessage, Icon], providers: [ProgressStore], templateUrl: './progress-section.html', styleUrl: './progress-section.scss' })
export class ProgressSection {
  readonly section = input.required<ProjectSection>();
  readonly onConfigChange = input.required<(config: SectionConfig) => void>();
  readonly onProjectDataChange = input.required<() => void>();
  readonly projectDataRevision = input.required<number>();
  readonly projectHierarchyRevision = input.required<number>();
  readonly readOnly = input(false);
  readonly sourceLink = input<SectionContentInputs['sourceLink']>(null);
  readonly store = inject(ProgressStore);
  private readonly frameName = inject(SECTION_FRAME_NAME, { optional: true });
  /**
   * The bar's accessible name (slice 72, L5-004): what the frame displays, or the section's own
   * name outside a frame, with "progress" appended unless the name already says it. Never the
   * separate Rename tool.
   */
  protected readonly barName = computed(() => {
    const name = this.frameName?.() ?? nameOf(this.section());
    return /\bprogress\b/i.test(name) ? name : `${name} progress`;
  });
  /** The summary's id, per instance, so a section and its shortcut never share it. */
  protected readonly summaryId = `progress-${++nextInstance}-summary`;
  /** The disclosure's id, per instance. */
  protected readonly controlsId = `progress-${nextInstance}-formula`;
  /** The three formulas in the F2 choice group (Slice 84 R7's words; the stored values are unchanged). */
  protected readonly options: readonly { formula: ProgressFormula; label: string }[] = [
    { formula: 'count', label: 'Tasks done' }, { formula: 'weighted', label: 'Estimate points' }, { formula: 'manual', label: 'Percentage' },
  ];
  /** Whether Change has disclosed the formula choice (Slice 85.2 R15). */
  protected readonly choosing = signal(false);
  /** Percentage chosen but not yet saved: its field shows, nothing is written. */
  private readonly percentagePending = signal(false);
  private readonly changeButton = viewChild<ElementRef<HTMLButtonElement>>('change');
  constructor() { effect(() => { void this.store.sync(this.section().projectId, this.projectDataRevision()); }); }
  /** The one line under the bar that says what the figure measures. */
  protected measureOf(formula: ProgressFormula): string {
    return formula === 'count' ? 'Measured by tasks done' : formula === 'weighted' ? 'Measured by estimate points' : 'Entered by hand';
  }
  /** The pressed formula: the stored one, or Percentage while its field waits for Save. */
  protected shown(formula: ProgressFormula): ProgressFormula { return this.percentagePending() ? 'manual' : formula; }
  protected toggleChoosing(): void { if (this.choosing()) this.closeChoosing(); else { this.percentagePending.set(false); this.choosing.set(true); } }
  /** Closes the choice and puts focus back on Change. */
  protected closeChoosing(): void {
    this.choosing.set(false);
    this.percentagePending.set(false);
    queueMicrotask(() => this.changeButton()?.nativeElement.focus());
  }
  /** Escape closes an open choice (from Change or inside it) and is spent; otherwise it passes on. */
  protected escape(event: Event): void {
    if (!this.choosing()) return;
    event.stopPropagation();
    this.closeChoosing();
  }
  /** Tasks done and Estimate points write at once and close; Percentage shows its field. */
  protected async pick(formula: ProgressFormula): Promise<void> {
    if (formula === 'manual') { this.percentagePending.set(true); return; }
    this.closeChoosing();
    if (formula !== this.store.result()?.formula) await this.choose(formula);
  }
  protected async saveManual(value: string): Promise<void> {
    this.closeChoosing();
    await this.choose('manual', value);
  }
  async choose(formula: ProgressFormula, manual?: string): Promise<void> {
    if (this.readOnly()) return;
    const value = formula === 'manual' ? Math.max(0, Math.min(100, Number(manual ?? 0))) : undefined;
    if (await this.store.setFormula(formula, value)) this.onProjectDataChange()();
  }
}
