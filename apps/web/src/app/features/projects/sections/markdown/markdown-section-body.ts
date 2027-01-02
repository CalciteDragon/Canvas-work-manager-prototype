import {
  ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender,
  computed, effect, inject, input, signal, viewChild,
} from '@angular/core';
import { nameOf, sectionConfigWriteGuardOf, type ProjectSection, type SectionConfigWriteGuard } from '@cwm/contracts';
import { MarkdownRenderer } from '../../../../shared/components/markdown-renderer/markdown-renderer';
import { writeFailure } from '../../../../shared/feedback/failure';
import type { ConfigSaveFailure, SectionContentInputs } from '../section-contract';
import { readMarkdownConfig } from './markdown-config';
import { MarkdownDraftStore } from './markdown-draft-store';
import { MarkdownSourceEditor } from './markdown-source-editor';

/** Wait for an editing pause; never generate an undo step for every keypress. */
const AUTOSAVE_DELAY = 1000;

const sameIncarnation = (left: SectionConfigWriteGuard, right: SectionConfigWriteGuard): boolean =>
  left.sectionId === right.sectionId && left.projectId === right.projectId && left.pageId === right.pageId
  && left.createdAt === right.createdAt && left.archiveGeneration === right.archiveGeneration;

/** Lazy authoring with acknowledged, guarded autosaves and the existing explicit Save path. */
@Component({
  selector: 'app-markdown-section-body',
  imports: [MarkdownRenderer, MarkdownSourceEditor],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './markdown-section-body.html',
  styleUrl: './markdown-section-body.scss',
})
export class MarkdownSectionBody {
  readonly section = input.required<ProjectSection>();
  /** Resolves null only after the config write is acknowledged; guarded refusal retains the draft. */
  readonly save = input.required<SectionContentInputs['onConfigChange']>();
  readonly readOnly = input(false);
  readonly editing = signal(false);
  readonly pending = signal(false);
  readonly autosaving = signal(false);
  readonly failure = signal<ConfigSaveFailure | null>(null);
  readonly base = signal('');
  readonly draft = signal('');
  /** A kept draft offered back by this editing session (Slice 79, L3-012), or null. */
  readonly offered = signal<string | null>(null);
  /** Bumped by Discard draft: the editor seeds once, so a fresh one is keyed in. */
  readonly editorKey = signal(0);
  readonly content = computed(() => readMarkdownConfig(this.section().config));
  readonly source = computed(() => {
    const content = this.content();
    return content.state === 'ok' ? content.markdown : '';
  });
  readonly name = computed(() => nameOf(this.section()));
  readonly canEdit = computed(() => !this.readOnly() && this.content().state !== 'unreadable');
  private readonly observed = computed(() => sectionConfigWriteGuardOf(this.section()));
  /** Acknowledged source and incarnation. It advances only for the snapshot we sent. */
  private readonly baseline = signal<SectionConfigWriteGuard | null>(null);
  /** Previous source awaiting the canvas's own write response to paint; not a second writer. */
  private readonly awaitingEcho = signal<string | null>(null);
  private readonly waitingForOwnEcho = computed(() => this.awaitingEcho() !== null && this.source() === this.awaitingEcho());
  /** The server has acknowledged the base even if an older canvas input has not painted yet. */
  private readonly knownSavedSource = computed(() => this.waitingForOwnEcho() ? this.base() : this.source());
  /** Once a real outside update has paused saving, only an explicit decision starts again. */
  private readonly outsideConflict = signal(false);
  readonly sameSection = computed(() => {
    const baseline = this.baseline();
    return baseline !== null && sameIncarnation(baseline, this.observed());
  });
  readonly changedElsewhere = computed(() => this.editing() && !this.pending() && this.canEdit()
    && (this.outsideConflict() || this.failure()?.configChanged === true || !this.sameSection()
      || (this.source() !== this.base() && this.source() !== this.awaitingEcho())));
  readonly status = computed(() => {
    if (this.pending()) return 'Saving…';
    if (!this.canEdit() || !this.sameSection()) return 'Autosave unavailable · draft kept';
    if (this.failure() !== null || this.changedElsewhere()) return 'Unsaved changes · autosave paused';
    if (this.awaitingEcho() !== null && this.source() !== this.base()) {
      return this.draft() === this.base() ? 'Saved, refreshing…' : 'Unsaved changes · refreshing…';
    }
    return this.draft() === this.source() ? 'Saved' : 'Unsaved changes';
  });
  private readonly autoRequested = signal(false);
  private readonly composing = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);
  private readonly drafts = inject(MarkdownDraftStore);
  private readonly editor = viewChild(MarkdownSourceEditor);
  private destroyed = false;
  /** The draft-store generation and unique owner when this editing session opened. */
  private openedIn = 0;
  private owner = 0;
  private inFlightSnapshot: string | null = null;

  constructor() {
    effect(() => {
      const echo = this.awaitingEcho();
      if (echo !== null && this.source() !== echo) this.awaitingEcho.set(null);
    });
    effect(() => {
      if (this.changedElsewhere()) this.outsideConflict.set(true);
    });
    effect((cleanup) => {
      const snapshot = this.draft();
      if (!this.autosaveAllowed()) return;
      const timer = setTimeout(() => {
        // Recheck against the current session, not only the state that armed this timer.
        if (this.autosaveAllowed() && snapshot === this.draft()) void this.persist(snapshot, true);
      }, AUTOSAVE_DELAY);
      cleanup(() => clearTimeout(timer));
    });
    // Navigation/removal keeps only a changed, unacknowledged draft. No detached write starts here.
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      const editor = this.editor();
      if (this.editing() && editor) this.keep(editor.draft());
    });
  }

  /** Each Edit seeds a new session, offering back a kept draft without automatically writing it. */
  edit(): void {
    if (this.destroyed || this.pending() || !this.canEdit()) return;
    this.openedIn = this.drafts.generation;
    this.owner = this.drafts.beginSession();
    const kept = this.drafts.take(this.section().id);
    const offered = kept !== null && kept.draft !== this.source() ? kept : null;
    this.baseline.set(this.observed());
    this.base.set(offered?.base ?? this.source());
    this.offered.set(offered?.draft ?? null);
    this.draft.set(offered?.draft ?? this.source());
    this.autoRequested.set(false); this.composing.set(false); this.awaitingEcho.set(null); this.outsideConflict.set(false);
    this.failure.set(null); this.editing.set(true);
  }

  /** Forget only unsaved text and start fresh from the current saved source. */
  discard(): void {
    if (this.destroyed || this.pending() || !this.editing() || !this.sameSection()) return;
    this.drafts.forget(this.section().id);
    this.openedIn = this.drafts.generation;
    this.owner = this.drafts.beginSession();
    this.baseline.set(this.observed()); this.base.set(this.source()); this.draft.set(this.source());
    this.offered.set(null); this.failure.set(null); this.autoRequested.set(false); this.composing.set(false);
    this.awaitingEcho.set(null); this.outsideConflict.set(false);
    this.editorKey.update((key) => key + 1);
  }

  /** The input/IME event is the only thing that requests a new idle save. */
  draftChanged(change: { readonly draft: string; readonly composing: boolean }): void {
    if (this.destroyed || !this.editing() || (this.pending() && !this.autosaving())) return;
    this.draft.set(change.draft);
    this.composing.set(change.composing);
    this.autoRequested.set(true);
  }

  /** Save is an explicit immediate commit and closes only after acknowledgement. */
  async saveDraft(draft: string): Promise<void> {
    if (!this.sessionWritable() || this.pending() || this.composing()) return;
    this.draft.set(draft);
    if (draft === this.knownSavedSource() && !this.changedElsewhere()) { this.closeEditor(); return; }
    await this.persist(draft, false);
  }

  /** Close keeps only unsaved edits in the existing session store; saved edits remain saved. */
  cancel(draft: string): void {
    if (this.destroyed || this.pending()) return;
    this.keep(draft); this.closeEditor();
  }

  private sessionWritable(): boolean {
    return !this.destroyed && this.editing() && this.canEdit() && this.sameSection()
      && this.openedIn === this.drafts.generation;
  }

  private autosaveAllowed(): boolean {
    return this.autoRequested() && this.sessionWritable() && !this.pending() && !this.composing()
      && this.failure() === null && !this.changedElsewhere()
      && this.source() === this.base() && this.draft() !== this.source();
  }

  private async persist(snapshot: string, automatic: boolean): Promise<void> {
    if (!this.sessionWritable() || this.pending() || this.composing()) return;
    if (automatic && !this.autosaveAllowed()) return;
    // Explicit Save may replace a visibly changed source, but never a subsequent unobserved
    // replacement. Both paths compare the observed incarnation and config inside the host UoW.
    const guard = automatic || this.waitingForOwnEcho() ? this.baseline()! : this.observed();
    const before = this.source();
    const previousBase = this.base();
    const owner = this.owner;
    const generation = this.openedIn;
    this.autoRequested.set(false);
    this.inFlightSnapshot = snapshot;
    this.pending.set(true); this.autosaving.set(automatic); this.failure.set(null);
    let failure: ConfigSaveFailure | null;
    try { failure = await this.save()({ markdown: snapshot }, guard); }
    catch (error) { failure = writeFailure(error, `Couldn’t save “${this.name()}”.`); }
    if (failure === null) this.drafts.acknowledge(guard.sectionId, previousBase, snapshot, generation, owner);
    if (this.destroyed || this.owner !== owner || generation !== this.drafts.generation) return;
    if (failure === null) {
      this.baseline.set({ ...guard, config: { markdown: snapshot } });
      this.base.set(snapshot); this.offered.set(null);
      this.awaitingEcho.set(this.source() === before && before !== snapshot ? before : null);
      if (!automatic) this.closeEditor();
    } else {
      if (failure.configChanged) {
        // The host disproved that expected snapshot. Do not keep using a never-painted
        // acknowledgement on each explicit retry: a refreshed observed config is the next guard.
        this.awaitingEcho.set(null);
        this.outsideConflict.set(true);
      }
      this.failure.set(failure);
      this.autoRequested.set(false);
    }
    this.inFlightSnapshot = null;
    this.autosaving.set(false); this.pending.set(false);
  }

  private keep(draft: string): void {
    const guard = this.baseline();
    // Reverting to the old base while a different snapshot is in flight is a newer edit,
    // not an unchanged draft: the acknowledgement may otherwise make the revert disappear.
    const newerThanFlight = this.inFlightSnapshot !== null && draft !== this.inFlightSnapshot;
    const changed = this.failure()?.configChanged === true
      || (draft !== this.base() && (!this.sameSection() || draft !== this.knownSavedSource()));
    if (guard !== null && (newerThanFlight || changed)) {
      this.drafts.keep(guard.sectionId, { draft, base: this.base() }, this.openedIn, this.owner);
    }
  }

  private closeEditor(): void {
    this.editing.set(false); this.failure.set(null); this.autoRequested.set(false); this.composing.set(false);
    afterNextRender(() => {
      if (!this.destroyed && !this.editing()) this.host.nativeElement.querySelector<HTMLButtonElement>('[data-markdown-edit]')?.focus();
    }, { injector: this.injector });
  }
}
