import { DestroyRef, Injectable, inject } from '@angular/core';
import { LIVE_UPDATES } from '../../../../core/live/live-updates';

/** An unsaved Markdown draft and the saved source it started from (`base`, §30's "changed elsewhere"). */
export interface MarkdownDraft {
  readonly draft: string;
  readonly base: string;
}

/**
 * Slice 79 (L3-012): the Markdown drafts a Cancel or a navigation left behind, by section id,
 * for the app session only. In memory, so a reload, a reseed or a persona switch (each a
 * `location.reload()`) forgets them; `prototype.reloaded` clears them too, since seed section
 * ids are fixed and a draft would otherwise come back over fresh data. Holds strings only.
 */
@Injectable({ providedIn: 'root' })
export class MarkdownDraftStore {
  private readonly drafts = new Map<string, { value: MarkdownDraft; owner: number }>();
  private nextOwner = 0;
  private era = 0;

  constructor() {
    const unsubscribe = inject(LIVE_UPDATES).subscribe((event) => {
      if (event.type === 'prototype.reloaded') { this.drafts.clear(); this.era += 1; }
    });
    inject(DestroyRef).onDestroy(unsubscribe);
  }

  /** Changes on each `prototype.reloaded`; an editor records it when it opens. */
  get generation(): number { return this.era; }

  /** Editor ownership is unique even across multiple sessions in the same seed generation. */
  beginSession(): number { return ++this.nextOwner; }

  /**
   * Keeps a draft, unless the data was reloaded since its editor opened (`generation`): a reseed
   * elsewhere clears the store before the canvas unmounts, and that editor's draft is old data.
   */
  keep(sectionId: string, draft: MarkdownDraft, generation = this.era, owner = 0): void {
    if (generation === this.era) this.drafts.set(sectionId, { value: draft, owner });
  }

  /** Hands the kept draft to the editor that reopens it; the store holds it only while no editor does. */
  take(sectionId: string): MarkdownDraft | null {
    const draft = this.drafts.get(sectionId) ?? null;
    this.drafts.delete(sectionId);
    return draft?.value ?? null;
  }

  /**
   * A late save can acknowledge only a kept draft from its own editor and seed. A later draft
   * from that editor is rebased; never remove another session's draft by matching text alone.
   */
  acknowledge(sectionId: string, base: string, saved: string, generation: number, owner: number): void {
    const kept = this.drafts.get(sectionId);
    if (generation !== this.era || kept?.owner !== owner || kept.value.base !== base) return;
    if (kept.value.draft === saved) this.drafts.delete(sectionId);
    else this.drafts.set(sectionId, { value: { draft: kept.value.draft, base: saved }, owner });
  }

  forget(sectionId: string): void { this.drafts.delete(sectionId); }
}
