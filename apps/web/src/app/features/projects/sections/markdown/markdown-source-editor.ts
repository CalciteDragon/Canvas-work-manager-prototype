import {
  ChangeDetectionStrategy, Component, ElementRef, Injector, afterNextRender, inject,
  input, output, signal, viewChild, type OnInit,
} from '@angular/core';
import { MarkdownRenderer } from '../../../../shared/components/markdown-renderer/markdown-renderer';
import { FailureMessage } from '../../../../shared/feedback/failure-message';
import type { Failure } from '../../../../shared/feedback/failure';

let nextEditor = 0;

/** A fresh, presentational source draft for one editing session. */
@Component({
  selector: 'app-markdown-source-editor',
  imports: [MarkdownRenderer, FailureMessage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './markdown-source-editor.html',
  styleUrl: './markdown-source-editor.scss',
})
export class MarkdownSourceEditor implements OnInit {
  readonly initialSource = input.required<string>();
  /** Slice 79 (L3-012): a kept draft the body offers back, seeded instead of `initialSource`. */
  readonly initialDraft = input<string | null>(null);
  readonly name = input.required<string>();
  readonly pending = input(false);
  readonly autosaving = input(false);
  readonly saveStatus = input<string | null>(null);
  /** The refused save's failure: one inline alert here, the reason under Details (Slice 78, L4-018). */
  readonly failure = input<Failure | null>(null);
  protected readonly failureId = `markdown-save-error-${++nextEditor}`;
  readonly changedElsewhere = input(false);
  readonly saveBlocked = input(false);
  readonly draftChanged = output<{ readonly draft: string; readonly composing: boolean }>();
  readonly saveRequested = output<string>();
  /** Carries the draft, which the body keeps when it changed (Slice 79). */
  readonly cancelRequested = output<string>();
  /** The body forgets the kept draft and re-creates this editor from the saved text. */
  readonly discardRequested = output<void>();
  readonly ready = output<void>();
  readonly draft = signal('');
  readonly preview = signal(false);
  readonly composing = signal(false);
  private readonly source = viewChild<ElementRef<HTMLTextAreaElement>>('source');
  private readonly injector = inject(Injector);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  constructor() {
    afterNextRender(() => this.ready.emit());
  }

  /** Seed once: a live section update never replaces a draft already being written. */
  ngOnInit(): void { this.draft.set(this.initialDraft() ?? this.initialSource()); }

  /** Focuses the source where it is; Preview's return uses it, since the editor is already in view. */
  focusSource(): void { this.source()?.nativeElement.focus(); }

  /**
   * The owning body invokes this when the new editor reports that its view is ready (Slice 81.1 R4.1, W2-022).
   * Focusing a textarea that is already partly visible scrolls nothing, which left Save below the fold on a
   * short phone, so this focuses without the browser's own scroll and then brings the whole editor (any note,
   * the textarea and its actions) into the scrollport by the least movement: nothing moves when it is already
   * in view, and with no `behavior` the jump is instant, so reduced motion needs nothing more. jsdom has no
   * `scrollIntoView`, hence the optional call.
   */
  reveal(): void {
    this.source()?.nativeElement.focus({ preventScroll: true });
    this.host.nativeElement.scrollIntoView?.({ block: 'nearest' });
  }

  setDraft(event: Event): void {
    if (this.pending() && !this.autosaving()) return;
    this.draft.set((event.target as HTMLTextAreaElement).value);
    this.draftChanged.emit({ draft: this.draft(), composing: this.composing() || (event as InputEvent).isComposing === true });
  }

  startComposition(): void {
    this.composing.set(true);
    this.draftChanged.emit({ draft: this.draft(), composing: true });
  }

  endComposition(event: CompositionEvent): void {
    this.composing.set(false);
    this.setDraft(event);
  }

  togglePreview(): void {
    if ((this.pending() && !this.autosaving()) || this.composing()) return;
    this.preview.update((preview) => !preview);
    if (!this.preview()) afterNextRender(() => this.focusSource(), { injector: this.injector });
  }

  requestSave(): void {
    if (!this.pending() && !this.saveBlocked() && !this.composing()) this.saveRequested.emit(this.draft());
  }

  requestCancel(): void {
    if (!this.pending() && !this.composing()) this.cancelRequested.emit(this.draft());
  }

  requestDiscard(): void {
    if (!this.pending() && !this.composing()) this.discardRequested.emit();
  }
}
