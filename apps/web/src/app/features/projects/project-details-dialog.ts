import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender,
  computed, effect, inject, input, output, signal, untracked, viewChild,
} from '@angular/core';
import { isSubproject, type Project, type UpdateProjectInput } from '@cwm/contracts';
import { LiftFocus } from '../../shared/lifts/lift-focus';
import { LiftStack } from '../../shared/lifts/lift-stack';
import { FailureMessage } from '../../shared/feedback/failure-message';
import { writeFailure, type Failure } from '../../shared/feedback/failure';
import { DateField, PARTIAL_DATE_SENTENCE } from '../../shared/controls/date-field';
import { ProjectEmojiPicker } from './project-emoji-picker';

const notSavedSentence = (name: string): string => `Couldn’t save the details of “${name}”.`;

/** A single-commit project details draft with field-level live refresh and guarded dismissal. */
@Component({
  selector: 'app-project-details-dialog',
  imports: [FailureMessage, DateField, ProjectEmojiPicker],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './project-details-dialog.html',
  styleUrl: './project-details-dialog.scss',
})
export class ProjectDetailsDialog {
  readonly project = input.required<Project>();
  readonly opener = input.required<HTMLElement>();
  readonly save = input.required<(patch: Pick<UpdateProjectInput, 'name' | 'description' | 'targetDate' | 'icon'>) => Promise<boolean>>();
  /** The header's project write failure (Slice 78): its sentence here, the reason under Details. */
  readonly writeError = input<Failure | null>(null);
  readonly openArchiveRequested = output<HTMLElement>();
  readonly closed = output<void>();
  readonly name = signal('');
  readonly description = signal('');
  readonly targetDate = signal('');
  readonly icon = signal<string | null>(null);
  readonly fallbackIcon = computed(() => this.project().basePage ? '📄' : this.isWorkUnit() ? '🧩' : '📁');
  readonly pending = signal(false);
  readonly discarding = signal(false);
  /**
   * This dialog's own failure — the blank-name refusal, a partly typed date (Slice 82.1, R1.3) or a save
   * that threw — and the control it describes.
   */
  readonly error = signal<{ failure: Failure; describes: 'name' | 'date' | 'save' } | null>(null);
  /** The save answered `false`; the header's `writeError` says why, when it has a reason. */
  readonly failed = signal(false);
  /** The one failure shown, and which control it describes: the name for a refusal, Save otherwise. */
  protected readonly failure = computed<{ failure: Failure; describes: 'name' | 'date' | 'save' } | null>(() => {
    const error = this.error();
    if (error !== null) return error;
    if (!this.failed()) return null;
    return { failure: this.writeError() ?? { sentence: `${notSavedSentence(this.project().name)} Try again.`, reason: null }, describes: 'save' };
  });
  readonly isWorkUnit = computed(() => isSubproject(this.project()));
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  /** Slice 85.2 R22: the day-first field, read at Save. */
  private readonly dateField = viewChild(DateField);
  private readonly emojiPicker = viewChild(ProjectEmojiPicker);
  private readonly injector = inject(Injector);
  private readonly stack = inject(LiftStack);
  private base = { name: '', description: '', targetDate: '', icon: null as string | null };
  private initialized = false;
  private destroyed = false;
  private finished = false;
  private focus: LiftFocus | null = null;
  private release: (() => void) | null = null;

  constructor() {
    effect(() => {
      const project = this.project();
      untracked(() => {
        const fresh = { name: project.name, description: project.description ?? '', targetDate: project.targetDate ?? '' };
        for (const field of ['name', 'description', 'targetDate'] as const) {
          if (!this.initialized || this[field]() === this.base[field]) {
            this[field].set(fresh[field]);
            this.base[field] = fresh[field];
          }
        }
        const freshIcon = project.icon ?? null;
        if (!this.initialized || this.icon() === this.base.icon) {
          this.icon.set(freshIcon);
          this.base.icon = freshIcon;
        }
        this.initialized = true;
      });
    });
    afterNextRender(() => {
      this.focus = new LiftFocus(this.opener(), () => document.querySelector<HTMLElement>('main'));
      this.release = this.stack.open(() => this.finish());
      this.dialog().nativeElement.showModal();
      this.focus.enter(this.dialog().nativeElement.querySelector<HTMLElement>('input'));
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.release?.();
      const dialog = this.dialog().nativeElement;
      dialog.close();
      this.focus?.restore(dialog);
    });
  }

  setField(field: 'name' | 'description', event: Event): void {
    if (this.pending()) return;
    this[field].set((event.target as HTMLInputElement).value);
  }

  /** The picker only changes the draft; Save commits it with the other edited fields. */
  setIcon(icon: string | null): void {
    if (!this.pending()) this.icon.set(icon);
  }

  /** A picked or committed date. */
  setDate(date: string): void {
    if (this.pending()) return;
    this.targetDate.set(date);
    this.clearDateRefusal();
  }

  /** A keystroke in the date clears its refusal (Slice 82.1, R1.3). */
  clearDateRefusal(): void {
    if (this.error()?.describes === 'date') this.error.set(null);
  }

  /** Clear empties the field and drops whatever was typed in it (Slice 82.1, R1.3). */
  clearDate(): void {
    if (this.pending()) return;
    this.targetDate.set('');
    this.dateField()?.reset('');
    this.clearDateRefusal();
  }

  async submit(event: Event): Promise<void> {
    event.preventDefault();
    if (this.pending() || this.finished) return;
    this.error.set(null);
    if (!this.name().trim()) { this.error.set({ failure: { sentence: this.project().basePage ? 'A page name is required.' : this.isWorkUnit() ? 'A work item name is required.' : 'A project name is required.', reason: null }, describes: 'name' }); return; }
    // The date is read from the field at Save (Slice 82.1, R1.3): a half-typed year or an empty part is
    // refused here rather than sent as year 0202 or as a silent clear. Nothing else is saved either.
    // A stored date this rule would refuse (a year below 1000, set before 82.1 or by an agent) is not the
    // person's entry: left untouched, it never blocks saving the name or description.
    const field = this.dateField();
    const date = field?.dirty() ? field.read() : this.targetDate();
    if (date === null) {
      this.error.set({ failure: { sentence: PARTIAL_DATE_SENTENCE, reason: null }, describes: 'date' });
      field?.focus();
      return;
    }
    this.targetDate.set(date);
    const patch = this.patch();
    if (!Object.keys(patch).length) { this.finish(); return; }
    this.pending.set(true);
    this.failed.set(false);
    try {
      if (await this.save()(patch)) {
        if (!this.destroyed) this.finish();
      } else if (!this.destroyed) this.failed.set(true);
    } catch (error) {
      if (!this.destroyed) this.error.set({ failure: writeFailure(error, notSavedSentence(this.project().name)), describes: 'save' });
    } finally {
      this.pending.set(false);
    }
  }

  requestClose(): void {
    if (this.pending() || this.finished) return;
    if (Object.keys(this.patch()).length) {
      this.discarding.set(true);
      afterNextRender(() => this.dialog().nativeElement.querySelector<HTMLElement>('[data-project-keep-editing]')?.focus(), { injector: this.injector });
    } else this.finish();
  }

  keepEditing(): void {
    this.discarding.set(false);
    this.dialog().nativeElement.querySelector<HTMLElement>('input')?.focus();
  }

  discard(): void {
    if (!this.pending()) this.finish();
  }

  keydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      if (event.isComposing || event.keyCode === 229) { event.stopPropagation(); return; }
      event.preventDefault(); event.stopPropagation();
      if (!this.emojiPicker()?.closeIfOpen()) this.requestClose();
    }
  }

  backdrop(event: MouseEvent): void {
    const dialog = this.dialog().nativeElement;
    const bounds = dialog.getBoundingClientRect();
    if (event.target === dialog && (event.clientX < bounds.left || event.clientX > bounds.right || event.clientY < bounds.top || event.clientY > bounds.bottom)) this.requestClose();
  }

  private patch(): Pick<UpdateProjectInput, 'name' | 'description' | 'targetDate' | 'icon'> {
    const patch: Pick<UpdateProjectInput, 'name' | 'description' | 'targetDate' | 'icon'> = {};
    if (this.name().trim() !== this.base.name) patch.name = this.name().trim();
    if (this.description().trim() !== this.base.description) patch.description = this.description().trim() || null;
    if (this.targetDate() !== this.base.targetDate) patch.targetDate = this.targetDate() || null;
    if (this.icon() !== this.base.icon) patch.icon = this.icon();
    return patch;
  }

  private finish(): void {
    if (this.finished || this.destroyed) return;
    this.finished = true;
    this.dialog().nativeElement.close();
    this.focus?.restore(this.dialog().nativeElement);
    this.closed.emit();
  }
}
