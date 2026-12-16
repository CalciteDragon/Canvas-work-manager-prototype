import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import type { AgentConnectionId, AgentConnectionSetup, AgentPermission, CreateAgentConnectionInput } from '@cwm/contracts';
import { FailureMessage } from '../../../shared/feedback/failure-message';
import { failureCode, readFailure, writeFailure, type Failure } from '../../../shared/feedback/failure';
import { ToastSlot } from '../../../shared/feedback/toast-slot';
import { LiftFocus } from '../../../shared/lifts/lift-focus';
import { LiftStack } from '../../../shared/lifts/lift-stack';
import { agentClientSettings } from './agent-client-settings';
import { AGENT_PERMISSION_GROUPS, AgentPermissionGroups, type AgentPermissionToggle } from './agent-permission-groups';

/** A new connection starts with the four reads (Open question 6 (a)): useful at once, nothing written without a choice. */
const PRESET: readonly AgentPermission[] = ['projects.read', 'tasks.read', 'reflections.read', 'workspace.read'];
/** The grants in the groups' order, so what is sent reads the way it is drawn. */
/** Every grant, in the order the groups draw them. */
const ORDER: readonly AgentPermission[] = AGENT_PERMISSION_GROUPS.flatMap(({ options }) => options.map(({ key }) => key));

type Copied = 'token' | 'http' | 'stdio' | 'url' | 'claude-code';

/** The first thing the setup step offers, whichever kind it is: the token, or the connection's address. */
const SETUP_FIRST = '[data-agent-setup-token], [data-agent-setup-url]';

/** A host refusal said beside the Name field; `null` when the failure is not about the name. */
const nameRefusal = (error: unknown): string | null => {
  const code = failureCode(error);
  if (code === 'invalid_request') return 'Give the agent a name of 60 characters or fewer.';
  if (code !== 'rule_violation') return null;
  // The details are wire data, untrusted: only a name refusal that names the existing connection is used.
  const details = (error as { details?: unknown }).details as { field?: unknown; existingName?: unknown } | undefined;
  if (details?.field !== 'name') return null;
  return typeof details.existingName === 'string' ? `A connection called ${details.existingName} already exists.` : 'Choose a different name.';
};

/**
 * Settings › AI & Agents' Connect dialog (Slice 83 R1.5) and its setup step (R2.1): name an
 * agent, choose its grants, then see the token, the HTTP settings and the stdio line a client
 * needs. A blank name is refused before any request; the host's name refusals are said beside
 * the field; any other failure is a `Failure` inside the dialog, which keeps the form.
 *
 * `closed` answers `null` when nothing was made (Cancel, or Escape on the form; focus goes back to
 * the opener), else the new connection's id (Done, or Escape on the setup step, since the
 * connection already exists), and the page then focuses its card. No toast: a creation dialog
 * suppresses it.
 */
@Component({
  selector: 'app-agent-connect-dialog',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [AgentPermissionGroups, FailureMessage],
  templateUrl: './agent-connect-dialog.html',
  styleUrl: './agent-connect-dialog.scss',
})
export class AgentConnectDialog {
  readonly opener = input.required<HTMLElement>();
  readonly connect = input.required<(input: CreateAgentConnectionInput) => Promise<AgentConnectionSetup>>();
  /**
   * Opened from a live card's Connection setup (R2.2): no form, the setup step for that connection,
   * read by `load`. It closes with `null`, focus back on that card's button, since nothing was made.
   */
  readonly reopen = input<{ name: string; load: () => Promise<AgentConnectionSetup> } | null>(null);
  readonly closed = output<AgentConnectionId | null>();

  protected readonly name = signal('');
  protected readonly permissions = signal<readonly AgentPermission[]>(PRESET);
  protected readonly pending = signal(false);
  protected readonly nameError = signal<string | null>(null);
  protected readonly error = signal<Failure | null>(null);
  protected readonly setup = signal<AgentConnectionSetup | null>(null);
  protected readonly settings = computed(() => { const setup = this.setup(); return setup === null ? null : agentClientSettings(setup); });
  protected readonly copied = signal<Copied | null>(null);
  /** The reopened setup's read: pending, and its failure with Try again. */
  protected readonly loading = signal(false);
  protected readonly loadError = signal<Failure | null>(null);

  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly stack = inject(LiftStack);
  private readonly injector = inject(Injector);
  private focus: LiftFocus | null = null;
  private release: (() => void) | null = null;
  private finished = false;
  private destroyed = false;

  constructor() {
    const toastSlot = inject(ToastSlot);
    toastSlot.suppress(this);
    afterNextRender(() => {
      this.focus = new LiftFocus(this.opener(), () => document.querySelector<HTMLElement>('main'));
      this.release = this.stack.open(() => this.finish(this.reopen() === null ? this.setup()?.connection.id ?? null : null));
      this.dialog().nativeElement.showModal();
      if (this.reopen() === null) this.focus.enter(this.field('[data-agent-connect-name]'));
      else void this.load();
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      toastSlot.release(this);
      this.release?.();
      this.dialog().nativeElement.close();
    });
  }

  protected setName(event: Event): void {
    this.name.set((event.target as HTMLInputElement).value);
    this.nameError.set(null);
  }

  protected toggle({ permission, granted }: AgentPermissionToggle): void {
    this.permissions.update((held) => ORDER.filter((key) => key === permission ? granted : held.includes(key)));
  }

  async submit(): Promise<void> {
    if (this.pending() || this.finished) return;
    const name = this.name().trim();
    if (name === '') {
      this.nameError.set('Give the agent a name.');
      this.field('[data-agent-connect-name]')?.focus();
      return;
    }
    this.pending.set(true);
    this.error.set(null);
    try {
      const setup = await this.connect()({ name, permissions: [...this.permissions()] });
      if (this.destroyed) return;
      this.setup.set(setup);
      // The form's controls are gone; focus moves to the first thing the step offers.
      afterNextRender(() => this.field(SETUP_FIRST)?.focus(), { injector: this.injector });
    } catch (error) {
      if (this.destroyed) return;
      const refusal = nameRefusal(error);
      if (refusal !== null) {
        this.nameError.set(refusal);
        afterNextRender(() => this.field('[data-agent-connect-name]')?.focus(), { injector: this.injector });
      } else this.error.set(writeFailure(error, `Couldn’t connect ${name}.`));
    } finally {
      this.pending.set(false);
    }
  }

  /** Reads a reopened connection's setup; a failure stays in the dialog with Try again. */
  protected async load(): Promise<void> {
    const reopen = this.reopen();
    if (reopen === null || this.loading()) return;
    this.loading.set(true);
    try {
      const setup = await reopen.load();
      if (this.destroyed) return;
      this.loadError.set(null);
      this.setup.set(setup);
      afterNextRender(() => this.field(SETUP_FIRST)?.focus(), { injector: this.injector });
    } catch (error) {
      if (this.destroyed) return;
      this.loadError.set(readFailure(error, `${reopen.name}’s setup`));
      afterNextRender(() => this.field('[data-agent-setup-cancel]')?.focus(), { injector: this.injector });
    } finally {
      this.loading.set(false);
    }
  }

  /**
   * The clipboard is unavailable over plain HTTP on some hosts and rejects when the document is not
   * focused. A copy that throws is worse than one that quietly does nothing, and the text is on
   * screen to select by hand (as the development panel's roster does).
   */
  protected async copy(which: Copied, text: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      this.copied.set(which);
    } catch {
      this.copied.set(null);
    }
  }

  cancel(): void {
    if (!this.pending()) this.finish(null);
  }

  done(): void {
    // A reopened setup made nothing: focus goes back to the card's Connection setup.
    this.finish(this.reopen() === null ? this.setup()?.connection.id ?? null : null);
  }

  keydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape') return;
    event.preventDefault();
    event.stopPropagation();
    if (this.setup() !== null) this.done();
    else if (this.reopen() !== null) this.finish(null);
    else this.cancel();
  }

  private field(selector: string): HTMLElement | null {
    return this.dialog().nativeElement.querySelector<HTMLElement>(selector);
  }

  protected finish(id: AgentConnectionId | null): void {
    if (this.finished || this.destroyed) return;
    this.finished = true;
    this.dialog().nativeElement.close();
    // Nothing made: back to the opener. A new connection: the page focuses its card instead.
    if (id === null) this.focus?.restore(this.dialog().nativeElement);
    this.closed.emit(id);
  }
}
