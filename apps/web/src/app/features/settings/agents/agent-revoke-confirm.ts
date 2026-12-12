import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, inject, input, output, signal, viewChild } from '@angular/core';
import { FailureMessage } from '../../../shared/feedback/failure-message';
import { writeFailure, type Failure } from '../../../shared/feedback/failure';
import { LiftFocus } from '../../../shared/lifts/lift-focus';
import { LiftStack } from '../../../shared/lifts/lift-stack';

/**
 * Revoke's danger confirmation (Slice 83 R3, Open question 4 (a)): it names the connection and says
 * the change is permanent, since connecting anew is the only way back. While it writes, Revoke reads
 * "Revoking…" with `aria-disabled`; a failure stays here as a `Failure` with the reason under Details,
 * and Revoke becomes Try again. A refusal is said as refused and the committing button goes, so
 * Cancel alone closes it (Slice 85.2 R21).
 *
 * `closed` answers `true` once revoked (the page then focuses the revoked card's heading), else
 * `false`, with focus back on the card's Revoke. No toast and no Undo: the dialog states it is final.
 */
@Component({
  selector: 'app-agent-revoke-confirm',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FailureMessage],
  templateUrl: './agent-revoke-confirm.html',
})
export class AgentRevokeConfirm {
  readonly name = input.required<string>();
  readonly opener = input.required<HTMLElement>();
  readonly revoke = input.required<() => Promise<void>>();
  readonly closed = output<boolean>();

  protected readonly pending = signal(false);
  protected readonly error = signal<Failure | null>(null);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly injector = inject(Injector);
  private readonly stack = inject(LiftStack);
  private focus: LiftFocus | null = null;
  private release: (() => void) | null = null;
  private finished = false;
  private destroyed = false;

  constructor() {
    afterNextRender(() => {
      this.focus = new LiftFocus(this.opener(), () => document.querySelector<HTMLElement>('main'));
      this.release = this.stack.open(() => this.finish(false));
      this.dialog().nativeElement.showModal();
      this.focus.enter(this.dialog().nativeElement.querySelector<HTMLElement>('[data-agent-revoke-cancel]'));
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.release?.();
      this.dialog().nativeElement.close();
    });
  }

  async confirm(): Promise<void> {
    if (this.pending() || this.finished) return;
    this.pending.set(true);
    try {
      await this.revoke()();
      if (!this.destroyed) this.finish(true);
    } catch (error) {
      if (!this.destroyed) {
        const failure = writeFailure(error, `Couldn’t revoke ${this.name()}.`);
        this.error.set(failure);
        // The committing button goes with a refusal, so focus moves to Cancel, which stays.
        if (failure.refused) {
          afterNextRender(() => this.dialog().nativeElement.querySelector<HTMLElement>('[data-agent-revoke-cancel]')?.focus(), { injector: this.injector });
        }
      }
    } finally {
      this.pending.set(false);
    }
  }

  close(): void {
    if (!this.pending()) this.finish(false);
  }

  keydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); this.close(); }
  }

  private finish(revoked: boolean): void {
    if (this.finished || this.destroyed) return;
    this.finished = true;
    this.dialog().nativeElement.close();
    if (!revoked) this.focus?.restore(this.dialog().nativeElement);
    this.closed.emit(revoked);
  }
}
