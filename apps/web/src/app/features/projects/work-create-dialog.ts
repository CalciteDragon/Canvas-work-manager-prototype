import { wrapTab } from '../../shared/lifts/focus-wrap';
import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender,
  inject, input, output, signal,
} from '@angular/core';
import type { ProjectId } from '@cwm/contracts';
import { ToastSlot } from '../../shared/feedback/toast-slot';
import { FailureMessage } from '../../shared/feedback/failure-message';
import { writeFailure, type Failure } from '../../shared/feedback/failure';

/** The sidebar plus creates a named canvas under the open root. */
@Component({
  selector: 'app-work-create-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FailureMessage],
  templateUrl: './work-create-dialog.html',
  styleUrl: './work-create-dialog.scss',
})
export class WorkCreateDialog {
  readonly parent = input.required<{id: ProjectId; name: string}>();
  /** Resolves `null` on success, or the failure to show beside the form: a sentence, the reason for Details (Slice 78). */
  readonly create = input.required<(parentId: ProjectId, name: string, workItem: boolean) => Promise<Failure | null>>();
  readonly closed = output<void>();
  readonly name = signal('');
  readonly workItem = signal(false);
  readonly pending = signal(false);
  readonly error = signal<Failure | null>(null);
  /** A blank name is refused beside the field before anything is sent (Slice 75, L4-024). */
  readonly nameRefused = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private closedAlready = false;
  private destroyed = false;

  constructor() {
    const toastSlot = inject(ToastSlot);
    toastSlot.suppress(this);
    inject(DestroyRef).onDestroy(() => toastSlot.release(this));
    inject(DestroyRef).onDestroy(() => (this.destroyed = true));
    afterNextRender(() => {
      this.host.nativeElement.querySelector<HTMLInputElement>('[data-create-work-name]')?.focus();
    });
  }

  setName(event: Event): void {
    if (this.pending()) return;
    this.name.set((event.target as HTMLInputElement).value);
    this.nameRefused.set(false);
  }

  async submit(): Promise<void> {
    if (this.pending() || this.closedAlready || this.destroyed) return;
    const parentId = this.parent().id;
    if (this.name().trim() === '') {
      this.nameRefused.set(true);
      this.host.nativeElement.querySelector<HTMLInputElement>('[data-create-work-name]')?.focus();
      return;
    }
    this.pending.set(true);
    this.error.set(null);
    afterNextRender(() => {
      if (this.pending() && !this.destroyed) {
        this.host.nativeElement.querySelector<HTMLElement>('[data-work-create-dialog]')?.focus();
      }
    }, { injector: this.injector });
    try {
      const error = await this.create()(parentId, this.name().trim(), this.workItem());
      if (this.destroyed) return;
      if (error === null) {
        this.closedAlready = true;
        this.closed.emit();
      } else this.error.set(error);
    } catch (error) {
      if (!this.destroyed) this.error.set(writeFailure(error, `Couldn’t add “${this.name().trim()}”.`));
    } finally {
      this.pending.set(false);
    }
  }

  close(): void {
    if (this.pending() || this.closedAlready || this.destroyed) return;
    this.closedAlready = true;
    this.closed.emit();
  }

  keydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      event.preventDefault();
      this.close();
      return;
    }
    // 85.1 R1: one stop rule for every lift that wraps Tab.
    const surface = this.host.nativeElement.querySelector<HTMLElement>('[data-work-create-dialog]');
    if (surface) wrapTab(surface, event);
  }
}
