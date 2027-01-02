import { TestBed } from '@angular/core/testing';
import { ProjectSectionSchema, type SectionConfig } from '@cwm/contracts';
import { describe, expect, it, vi } from 'vitest';
import { LIVE_UPDATES } from '../../../../core/live/live-updates';
import { FakeLiveUpdates } from '../../../../core/live/testing/fake-live-updates';
import { MarkdownDraftStore } from './markdown-draft-store';
import { MarkdownSectionBody } from './markdown-section-body';
import { MarkdownSourceEditor } from './markdown-source-editor';
import type { Failure } from '../../../../shared/feedback/failure';

const NOT_SAVED: Failure = { sentence: 'Couldn’t save “Kickoff”. Try again.', reason: 'host stopped' };

const section = (config: unknown = { markdown: '# Plan' }) => ProjectSectionSchema.parse({
  id: 'section-a', projectId: 'project-a', pageId: 'page-a', type: 'markdown', title: 'Kickoff',
  config, position: 0, columnSpan: 12, collapsed: false,
  createdAt: '2026-10-01T12:00:00.000Z', updatedAt: '2026-10-01T12:00:00.000Z',
});

const render = (config: unknown = { markdown: '# Plan' }, readOnly = false, result: Promise<Failure | null> = Promise.resolve(null)) => {
  const fixture = TestBed.createComponent(MarkdownSectionBody);
  const save = vi.fn<(config: SectionConfig, guard?: unknown) => Promise<Failure | null>>(() => result);
  fixture.componentRef.setInput('section', section(config));
  fixture.componentRef.setInput('save', save);
  fixture.componentRef.setInput('readOnly', readOnly);
  fixture.detectChanges();
  const query = <T extends HTMLElement>(selector: string): T => fixture.nativeElement.querySelector(selector);
  const settle = async () => {
    // Angular stability does not track the supplied callback's arbitrary promise.
    await Promise.resolve(); fixture.detectChanges(); await fixture.whenStable();
  };
  const click = async (selector: string) => {
    query<HTMLButtonElement>(selector).click(); await settle();
  };
  const type = (draft: string) => {
    const source = query<HTMLTextAreaElement>('[data-markdown-source]');
    source.value = draft; source.dispatchEvent(new Event('input')); fixture.detectChanges();
  };
  const update = (config: SectionConfig) => {
    fixture.componentRef.setInput('section', section(config)); fixture.detectChanges();
  };
  return { fixture, save, query, click, type, update, settle };
};

describe('MarkdownSectionBody', () => {
  // Slice 81.1 R4.1 (W2-022): the editor's ready reveals it, so its textarea and Save open in view; Preview's
  // return to the source only focuses it, since the editor is already where the person is.
  it('Edit reveals the new editor once; Discard draft’s re-keyed editor reveals again; Preview back only focuses', async () => {
    const reveal = vi.spyOn(MarkdownSourceEditor.prototype, 'reveal');
    const focusSource = vi.spyOn(MarkdownSourceEditor.prototype, 'focusSource');
    try {
      const { click, type, update, settle } = render();
      await click('[data-markdown-edit]');
      expect(reveal).toHaveBeenCalledTimes(1);

      type('# Mine'); await click('[data-markdown-cancel]');
      update({ markdown: '# Agent' }); await click('[data-markdown-edit]');
      expect(reveal).toHaveBeenCalledTimes(2);
      await click('[data-markdown-discard]');
      expect(reveal).toHaveBeenCalledTimes(3);

      focusSource.mockClear();
      await click('[data-markdown-preview]'); await click('[data-markdown-preview]'); await settle();
      expect(reveal).toHaveBeenCalledTimes(3);
      expect(focusSource).toHaveBeenCalledTimes(1);
    } finally {
      reveal.mockRestore(); focusSource.mockRestore();
    }
  });
  const pause = (ms = 1100) => new Promise<void>((resolve) => setTimeout(resolve, ms));

  it('autosaves one idle input burst, retains focus and acknowledges only stored content', async () => {
    const { query, click, type, save, update, settle } = render();
    save.mockImplementation(async (config) => { update(config); return null; });
    await click('[data-markdown-edit]');
    type('# First'); await pause(450); type('# Latest');
    await pause(450); expect(save).not.toHaveBeenCalled();
    await pause(650); await settle();
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]?.[0]).toEqual({ markdown: '# Latest' });
    expect(save.mock.calls[0]?.[1]).toMatchObject({ sectionId: 'section-a', config: { markdown: '# Plan' } });
    expect(query('[data-markdown-save-status]').textContent).toContain('Saved');
    expect(query('textarea')).not.toBeNull();
    expect(document.activeElement).toBe(query('textarea'));
    await click('[data-markdown-preview]');
    expect(query('[data-markdown-preview-caption]')).toBeNull();
    await click('[data-markdown-cancel]');
    expect(query('h3').textContent).toBe('Latest');
  });

  it('keeps later typing editable during autosave and serializes the latest snapshot', async () => {
    let resolve!: (result: Failure | null) => void;
    const first = new Promise<Failure | null>((done) => { resolve = done; });
    const { query, click, type, save, update, settle } = render();
    save.mockImplementationOnce(() => first).mockImplementation(async (config) => { update(config); return null; });
    await click('[data-markdown-edit]'); type('# Older');
    await pause(); await settle();
    expect(save).toHaveBeenCalledTimes(1);
    expect(query<HTMLTextAreaElement>('textarea').readOnly).toBe(false);
    expect(query('[data-markdown-save]').getAttribute('aria-disabled')).toBe('true');
    expect(query('[data-markdown-cancel]').getAttribute('aria-disabled')).toBe('true');
    type('# Newer while saving');
    expect(query<HTMLTextAreaElement>('textarea').value).toBe('# Newer while saving');
    expect(query('[data-markdown-save-status]').textContent).toContain('Saving');
    update({ markdown: '# Older' }); resolve(null); await settle();
    expect(query<HTMLTextAreaElement>('textarea').value).toBe('# Newer while saving');
    await pause(); await settle();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]?.[0]).toEqual({ markdown: '# Newer while saving' });
    expect(save.mock.calls[1]?.[1]).toMatchObject({ config: { markdown: '# Older' } });
    expect(query('[data-markdown-save-status]').textContent).toContain('Saved');
  });

  it('keeps a revert to the pre-save source typed while an autosave is in flight on navigation', async () => {
    let resolve!: (result: Failure | null) => void;
    const result = new Promise<Failure | null>((done) => { resolve = done; });
    const { fixture, click, type, save, settle } = render(undefined, false, result);
    await click('[data-markdown-edit]'); type('# Older'); await pause(); await settle();
    expect(save).toHaveBeenCalledTimes(1);
    type('# Plan'); fixture.destroy(); resolve(null); await Promise.resolve(); await Promise.resolve();
    const next = render({ markdown: '# Older' });
    await next.click('[data-markdown-edit]');
    expect(next.query<HTMLTextAreaElement>('textarea').value).toBe('# Plan');
    expect(next.query('[data-markdown-restored]')).not.toBeNull();
  });

  it('does not mistake pre-acknowledgement canvas text for stored text when explicitly saving a revert', async () => {
    let resolve!: (result: Failure | null) => void;
    const first = new Promise<Failure | null>((done) => { resolve = done; });
    const { query, click, type, save, update, settle } = render();
    save.mockImplementationOnce(() => first).mockImplementation(async (config) => { update(config); return null; });
    await click('[data-markdown-edit]'); type('# First saved'); await pause(); await settle();
    type('# Plan'); resolve(null); await settle();
    // Host acknowledged First saved; the canvas still renders Plan until its own update paints.
    await click('[data-markdown-save]');
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]?.[0]).toEqual({ markdown: '# Plan' });
    expect(save.mock.calls[1]?.[1]).toMatchObject({ config: { markdown: '# First saved' } });
    expect(query('textarea')).toBeNull();
  });

  it('Close retains a revert to the stale canvas source after an acknowledgement', async () => {
    let resolve!: (result: Failure | null) => void;
    const result = new Promise<Failure | null>((done) => { resolve = done; });
    const { click, type, save, settle } = render(undefined, false, result);
    await click('[data-markdown-edit]'); type('# Saved first'); await pause(); await settle();
    type('# Plan'); resolve(null); await settle();
    await click('[data-markdown-cancel]');
    expect(save).toHaveBeenCalledTimes(1);
    const next = render({ markdown: '# Saved first' });
    await next.click('[data-markdown-edit]');
    expect(next.query<HTMLTextAreaElement>('textarea').value).toBe('# Plan');
    expect(next.query('[data-markdown-restored]')).not.toBeNull();
  });

  it('a guard refusal disproves an awaited local echo, so explicit retry guards the now observed source', async () => {
    const { click, type, query, save, update, settle } = render();
    save.mockResolvedValueOnce(null).mockResolvedValueOnce({
      sentence: 'This section changed elsewhere. Your draft is kept.', reason: 'stale guard', configChanged: true,
    } as Failure).mockImplementation(async (config) => { update(config); return null; });
    await click('[data-markdown-edit]'); type('# First acknowledged'); await pause(); await settle();
    // Outside undo returned the host to Plan before the canvas ever painted First acknowledged.
    type('# My later draft'); await click('[data-markdown-save]');
    expect(save.mock.calls[1]?.[1]).toMatchObject({ config: { markdown: '# First acknowledged' } });
    expect(query('[data-markdown-failed]')).not.toBeNull();
    await click('[data-markdown-save]');
    expect(save.mock.calls[2]?.[1]).toMatchObject({ config: { markdown: '# Plan' } });
    expect(query('textarea')).toBeNull();
  });

  it('after a guard conflict, Save cannot silently close on stale matching source text', async () => {
    const { click, type, query, save, settle } = render();
    save.mockResolvedValueOnce(null).mockResolvedValueOnce({
      sentence: 'This section changed elsewhere. Your draft is kept.', reason: 'stale guard', configChanged: true,
    } as Failure).mockResolvedValueOnce(null);
    await click('[data-markdown-edit]'); type('# First acknowledged'); await pause(); await settle();
    type('# Plan'); await click('[data-markdown-save]');
    expect(query('[data-markdown-failed]')).not.toBeNull();
    await click('[data-markdown-save]');
    expect(save).toHaveBeenCalledTimes(3);
    expect(save.mock.calls[2]?.[0]).toEqual({ markdown: '# Plan' });
    expect(save.mock.calls[2]?.[1]).toMatchObject({ config: { markdown: '# Plan' } });
    expect(query('textarea')).toBeNull();
  });

  it('waits for delayed own-source echo before another auto-write, then saves the later draft', async () => {
    const { query, click, type, save, update, settle } = render();
    await click('[data-markdown-edit]'); type('# First'); await pause(); await settle();
    expect(save).toHaveBeenCalledTimes(1);
    expect(query('[data-markdown-save-status]').textContent).toContain('refreshing');
    expect(query('[data-markdown-changed-elsewhere]')).toBeNull();
    type('# Later'); await pause(); await settle();
    expect(save).toHaveBeenCalledTimes(1);
    save.mockImplementation(async (config) => { update(config); return null; });
    update({ markdown: '# First' }); await pause(); await settle();
    expect(save).toHaveBeenCalledTimes(2);
    expect(save.mock.calls[1]?.[0]).toEqual({ markdown: '# Later' });
    expect(query('[data-markdown-save-status]').textContent).toContain('Saved');
  });

  it('does not label a newer external source as saved when an older auto-save acknowledges', async () => {
    let resolve!: (result: Failure | null) => void;
    const first = new Promise<Failure | null>((done) => { resolve = done; });
    const { query, click, type, save, update, settle } = render(undefined, false, first);
    await click('[data-markdown-edit]'); type('# First'); await pause(); await settle();
    type('# Later draft'); update({ markdown: '# External' }); resolve(null); await settle();
    expect(query('[data-markdown-changed-elsewhere]')).not.toBeNull();
    expect(query('[data-markdown-save-status]').textContent).toContain('autosave paused');
    expect(query<HTMLTextAreaElement>('textarea').value).toBe('# Later draft');
    await pause(); expect(save).toHaveBeenCalledTimes(1);
  });

  it('reverting an unsent change cancels the debounce and creates no write', async () => {
    const { click, type, save, query } = render();
    await click('[data-markdown-edit]'); type('# Changed'); type('# Plan'); await pause();
    expect(save).not.toHaveBeenCalled();
    expect(query('[data-markdown-save-status]').textContent).toContain('Saved');
  });

  it('does not autosave a draft while composing an IME character and restarts on composition end', async () => {
    const { query, click, type, save, update, settle } = render();
    save.mockImplementation(async (config) => { update(config); return null; });
    await click('[data-markdown-edit]');
    const textarea = query<HTMLTextAreaElement>('textarea');
    textarea.dispatchEvent(new CompositionEvent('compositionstart')); type('編');
    await pause(); expect(save).not.toHaveBeenCalled();
    textarea.value = '編集'; textarea.dispatchEvent(new CompositionEvent('compositionend'));
    await settle(); await pause(); await settle();
    expect(save).toHaveBeenCalledTimes(1); expect(save.mock.calls[0]?.[0]).toEqual({ markdown: '編集' });
  });

  it('pauses on outside changes and guards an explicit replacement against the observed source', async () => {
    const { query, click, type, save, update, settle } = render();
    await click('[data-markdown-edit]'); type('# My draft'); update({ markdown: '# Outside' });
    await pause(); await settle();
    expect(save).not.toHaveBeenCalled();
    expect(query('[data-markdown-changed-elsewhere]').textContent).toContain('Autosave paused');
    await click('[data-markdown-save]');
    expect(save).toHaveBeenCalledTimes(1);
    expect(save.mock.calls[0]?.[1]).toMatchObject({ config: { markdown: '# Outside' } });
  });

  it('requires an explicit decision even if an observed conflicting source returns to its old value', async () => {
    const { query, click, type, save, update, settle } = render();
    await click('[data-markdown-edit]'); type('# My draft');
    update({ markdown: '# External' }); await settle();
    expect(query('[data-markdown-changed-elsewhere]')).not.toBeNull();
    update({ markdown: '# Plan' }); await settle();
    await pause(); expect(save).not.toHaveBeenCalled();
    expect(query('[data-markdown-save-status]').textContent).toContain('autosave paused');
    await click('[data-markdown-save]');
    expect(save).toHaveBeenCalledTimes(1);
  });

  it('autosave failure retains the draft without looping, allows manual retry and reports status', async () => {
    const { query, click, type, save, update, settle } = render(undefined, false, Promise.resolve(NOT_SAVED));
    await click('[data-markdown-edit]'); type('# Unsaved');
    await pause(); await settle();
    expect(query('[data-markdown-failed]').textContent).toContain('Couldn’t save');
    type('# New unsaved text'); await pause(); await settle();
    expect(save).toHaveBeenCalledTimes(1);
    expect(query<HTMLTextAreaElement>('textarea').value).toBe('# New unsaved text');
    save.mockImplementation(async (config) => { update(config); return null; });
    await click('[data-markdown-save]');
    expect(save).toHaveBeenCalledTimes(2);
    expect(query('textarea')).toBeNull();
  });

  it('a navigation before idle keeps the draft but starts no delayed write', async () => {
    const { fixture, click, type, save } = render();
    await click('[data-markdown-edit]'); type('# On another page'); fixture.destroy();
    await pause();
    expect(save).not.toHaveBeenCalled();
    const next = render();
    await next.click('[data-markdown-edit]');
    expect(next.query<HTMLTextAreaElement>('textarea').value).toBe('# On another page');
    expect(next.query('[data-markdown-save-status]').textContent).toContain('Unsaved');
    await pause(); expect(next.save).not.toHaveBeenCalled();
  });

  it('Edit opens the source with focus', async () => {
    const { query, click } = render();
    expect(query('[data-markdown-edit]')?.getAttribute('aria-label')).toBe('Edit Markdown for Kickoff');
    await click('[data-markdown-edit]');
    const source = query<HTMLTextAreaElement>('[data-markdown-source]');
    expect(source.value).toBe('# Plan'); expect(document.activeElement).toBe(source);
  });
  it('Save writes the whole config once and closes', async () => {
    const { fixture, save, query, click, type } = render();
    await click('[data-markdown-edit]'); type('# Written'); await click('[data-markdown-save]');
    expect(save).toHaveBeenCalledExactlyOnceWith({ markdown: '# Written' }, expect.objectContaining({ config: { markdown: '# Plan' } }));
    expect(query('app-markdown-source-editor')).toBeNull();
    expect(document.activeElement).toBe(query('[data-markdown-edit]'));
    expect(fixture.componentInstance.pending()).toBe(false);
  });
  it('unchanged Save and Cancel write nothing', async () => {
    const { save, query, click, type } = render();
    await click('[data-markdown-edit]'); await click('[data-markdown-save]');
    expect(document.activeElement).toBe(query('[data-markdown-edit]'));
    await click('[data-markdown-edit]'); type('# Cancelled'); await click('[data-markdown-cancel]');
    expect(save).not.toHaveBeenCalled(); expect(document.activeElement).toBe(query('[data-markdown-edit]'));
  });
  it('a reopened editor starts from stored source when nothing was kept', async () => {
    const { query, click, update } = render();
    await click('[data-markdown-edit]'); await click('[data-markdown-cancel]');
    update({ markdown: '# Current' }); await click('[data-markdown-edit]');
    expect(query<HTMLTextAreaElement>('[data-markdown-source]').value).toBe('# Current');
    expect(query('[data-markdown-restored]')).toBeNull();
    expect(TestBed.inject(MarkdownDraftStore).take('section-a')).toBeNull();
  });
  // Slice 79 (L3-012): Cancel and leaving keep a changed draft for the session; Edit offers it back.
  it('Cancel keeps a changed draft and the next Edit opens with it', async () => {
    const { query, click, type, save } = render();
    await click('[data-markdown-edit]'); type('# Cancelled'); await click('[data-markdown-cancel]');
    expect(query('app-markdown-source-editor')).toBeNull();
    expect(query('h3').textContent).toBe('Plan');
    await click('[data-markdown-edit]');
    expect(query<HTMLTextAreaElement>('[data-markdown-source]').value).toBe('# Cancelled');
    expect(query('[data-markdown-restored]').textContent).toContain('Your unsaved draft is back.');
    expect(query('[data-markdown-changed-elsewhere]')).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });
  it('destroy while editing keeps a changed draft for the next body', async () => {
    const { fixture, click, type } = render();
    await click('[data-markdown-edit]'); type('# Left behind'); fixture.destroy();
    const next = render();
    await next.click('[data-markdown-edit]');
    expect(next.query<HTMLTextAreaElement>('[data-markdown-source]').value).toBe('# Left behind');
    expect(next.query('[data-markdown-restored]')).not.toBeNull();
  });
  // A reseed elsewhere (another tab or an MCP client) clears the store before the canvas unmounts;
  // the editor opened over the old data must not keep its draft after the clear.
  it('a draft opened before prototype.reloaded is not kept on destroy or Cancel', async () => {
    const live = new FakeLiveUpdates();
    TestBed.configureTestingModule({ providers: [{ provide: LIVE_UPDATES, useValue: live }] });
    const first = render();
    await first.click('[data-markdown-edit]'); first.type('# Old world');
    live.emit({ type: 'prototype.reloaded', entityId: 'seed' });
    first.fixture.destroy();
    expect(TestBed.inject(MarkdownDraftStore).take('section-a')).toBeNull();

    const second = render();
    await second.click('[data-markdown-edit]'); second.type('# Old too');
    live.emit({ type: 'prototype.reloaded', entityId: 'seed' });
    second.query<HTMLButtonElement>('[data-markdown-cancel]').click(); await second.settle();
    expect(TestBed.inject(MarkdownDraftStore).take('section-a')).toBeNull();
  });
  it('destroy with an unchanged editor keeps nothing', async () => {
    const { fixture, click } = render();
    await click('[data-markdown-edit]'); fixture.destroy();
    expect(TestBed.inject(MarkdownDraftStore).take('section-a')).toBeNull();
  });
  it('Save success forgets a reopened draft', async () => {
    const { query, click, type, update, save } = render();
    await click('[data-markdown-edit]'); type('# Kept'); await click('[data-markdown-cancel]');
    await click('[data-markdown-edit]'); type('# Kept and saved'); await click('[data-markdown-save]');
    expect(save).toHaveBeenCalledExactlyOnceWith({ markdown: '# Kept and saved' }, expect.objectContaining({ config: { markdown: '# Plan' } }));
    update({ markdown: '# Kept and saved' }); await click('[data-markdown-edit]');
    expect(query<HTMLTextAreaElement>('[data-markdown-source]').value).toBe('# Kept and saved');
    expect(query('[data-markdown-restored]')).toBeNull();
  });
  it('a draft reopened over a source changed elsewhere keeps its old base and says so', async () => {
    const { query, click, type, update } = render();
    await click('[data-markdown-edit]'); type('# Mine'); await click('[data-markdown-cancel]');
    update({ markdown: '# Agent' }); await click('[data-markdown-edit]');
    expect(query<HTMLTextAreaElement>('[data-markdown-source]').value).toBe('# Mine');
    expect(query('[data-markdown-changed-elsewhere]')).not.toBeNull();
  });
  it('a kept draft that now equals the stored source is not offered', async () => {
    const { query, click, type, update } = render();
    await click('[data-markdown-edit]'); type('# Same'); await click('[data-markdown-cancel]');
    update({ markdown: '# Same' }); await click('[data-markdown-edit]');
    expect(query('[data-markdown-restored]')).toBeNull();
    expect(query('[data-markdown-changed-elsewhere]')).toBeNull();
  });
  it('Discard draft returns to the current source and forgets the draft', async () => {
    const { query, click, type, update } = render();
    await click('[data-markdown-edit]'); type('# Mine'); await click('[data-markdown-cancel]');
    update({ markdown: '# Agent' }); await click('[data-markdown-edit]');
    await click('[data-markdown-discard]');
    const source = query<HTMLTextAreaElement>('[data-markdown-source]');
    expect(source.value).toBe('# Agent'); expect(document.activeElement).toBe(source);
    expect(query('[data-markdown-restored]')).toBeNull();
    expect(query('[data-markdown-changed-elsewhere]')).toBeNull();
    await click('[data-markdown-cancel]'); await click('[data-markdown-edit]');
    expect(query<HTMLTextAreaElement>('[data-markdown-source]').value).toBe('# Agent');
  });
  // Slice 78 (L4-018): one message, on the editor — the save's sentence as an inline alert, the
  // reason under a closed Details, the source described by the sentence alone.
  it('failed Save keeps the draft and says why once, on the editor', async () => {
    const { query, click, type } = render(undefined, false, Promise.resolve(NOT_SAVED));
    await click('[data-markdown-edit]'); type('# Unsaved'); await click('[data-markdown-save]');
    const source = query<HTMLTextAreaElement>('[data-markdown-source]');
    expect(source.value).toBe('# Unsaved');
    const failed = query('[data-markdown-failed]');
    const sentence = failed.querySelector<HTMLElement>('[data-failure-sentence]')!;
    expect(sentence.textContent?.trim()).toBe('Couldn’t save “Kickoff”. Try again.');
    expect(sentence.getAttribute('role')).toBe('alert');
    expect(failed.querySelector('details')?.open).toBe(false);
    expect(failed.querySelector('details')?.textContent).toContain('host stopped');
    expect(document.getElementById(source.getAttribute('aria-describedby')!)).toBe(sentence);
    expect(query('[data-markdown-changed-elsewhere]')).toBeNull();
  });
  it('a thrown Save says the section’s sentence with the reason under Details', async () => {
    const { query, click, type, save } = render();
    save.mockImplementation(() => Promise.reject(new Error('socket closed')));
    await click('[data-markdown-edit]'); type('# Unsaved'); await click('[data-markdown-save]');
    expect(query('[data-markdown-failed] [data-failure-sentence]').textContent?.trim()).toBe('Couldn’t save “Kickoff”. Try again.');
    expect(query('[data-markdown-failed] details').textContent).toContain('socket closed');
  });
  it('Cancel after a failed Save leaves no alert behind', async () => {
    const { query, click, type } = render(undefined, false, Promise.resolve(NOT_SAVED));
    await click('[data-markdown-edit]'); type('# Unsaved'); await click('[data-markdown-save]');
    expect(query('[data-markdown-failed]')).not.toBeNull();
    await click('[data-markdown-cancel]');
    expect(query('app-markdown-source-editor')).toBeNull();
    expect(query('[data-markdown-failed]')).toBeNull(); expect(query('[role="alert"]')).toBeNull();
  });
  it('pending Save cannot be repeated', async () => {
    let resolve!: (result: Failure | null) => void;
    const result = new Promise<Failure | null>((done) => { resolve = done; });
    const { fixture, save, query, click, type } = render(undefined, false, result);
    await click('[data-markdown-edit]'); type('# Waiting'); await click('[data-markdown-save]');
    expect(query<HTMLTextAreaElement>('[data-markdown-source]').readOnly).toBe(true);
    for (const selector of ['[data-markdown-save]', '[data-markdown-cancel]']) {
      expect(query<HTMLButtonElement>(selector).disabled).toBe(false);
      expect(query(selector).getAttribute('aria-disabled')).toBe('true');
    }
    await click('[data-markdown-save]'); await click('[data-markdown-cancel]');
    expect(save).toHaveBeenCalledTimes(1); expect(query('app-markdown-source-editor')).not.toBeNull();
    resolve(NOT_SAVED); await fixture.whenStable();
  });
  it('a section update does not erase the draft', async () => {
    const { query, click, type, update } = render();
    await click('[data-markdown-edit]'); type('# My draft'); update({ markdown: '# Someone else' });
    expect(query<HTMLTextAreaElement>('[data-markdown-source]').value).toBe('# My draft');
    expect(query('[data-markdown-changed-elsewhere]').getAttribute('role')).toBe('status');
    expect(query('[data-markdown-changed-elsewhere]').textContent).toContain('Saving replaces it.');
  });
  it('an update during a refused pending Save announces once it settles', async () => {
    let resolve!: (result: Failure | null) => void;
    const result = new Promise<Failure | null>((done) => { resolve = done; });
    const { query, click, type, update, settle } = render(undefined, false, result);
    await click('[data-markdown-edit]'); type('# Mine'); await click('[data-markdown-save]');
    update({ markdown: '# Other' }); expect(query('[data-markdown-changed-elsewhere]')).toBeNull();
    resolve(NOT_SAVED); await settle();
    expect(query('[data-markdown-changed-elsewhere]')).not.toBeNull();
    expect(query<HTMLTextAreaElement>('[data-markdown-source]').value).toBe('# Mine');
  });
  it('own successful Save never shows the changed-elsewhere notice', async () => {
    let resolve!: (result: Failure | null) => void;
    const result = new Promise<Failure | null>((done) => { resolve = done; });
    const { fixture, query, click, type, update } = render(undefined, false, result);
    await click('[data-markdown-edit]'); type('# Mine');
    const saving = fixture.componentInstance.saveDraft('# Mine'); fixture.detectChanges();
    update({ markdown: '# Mine' }); expect(query('[data-markdown-changed-elsewhere]')).toBeNull();
    resolve(null); await saving;
    // First possible render after settlement, before stability or a later frame.
    fixture.detectChanges(); expect(query('[data-markdown-changed-elsewhere]')).toBeNull();
    expect(fixture.componentInstance.editing()).toBe(false); expect(fixture.componentInstance.pending()).toBe(false);
  });
  it('late answer after destroy is ignored', async () => {
    let resolve!: (result: Failure | null) => void;
    const result = new Promise<Failure | null>((done) => { resolve = done; });
    const { fixture, click, type } = render(undefined, false, result);
    await click('[data-markdown-edit]'); type('# Mine');
    const saving = fixture.componentInstance.saveDraft('# Mine'); fixture.destroy(); resolve(null);
    await expect(saving).resolves.toBeUndefined();
    expect(fixture.componentInstance.editing()).toBe(true); expect(fixture.componentInstance.pending()).toBe(true);
  });
  it('a Save that succeeds after destroy forgets the draft the destroy kept', async () => {
    let resolve!: (result: Failure | null) => void;
    const result = new Promise<Failure | null>((done) => { resolve = done; });
    const { fixture, click, type } = render(undefined, false, result);
    await click('[data-markdown-edit]'); type('# Mine');
    const saving = fixture.componentInstance.saveDraft('# Mine'); fixture.destroy(); resolve(null); await saving;
    expect(TestBed.inject(MarkdownDraftStore).take('section-a')).toBeNull();
  });
  it('a Save refused after destroy leaves the draft kept', async () => {
    const { fixture, click, type } = render(undefined, false, Promise.resolve(NOT_SAVED));
    await click('[data-markdown-edit]'); type('# Mine');
    const saving = fixture.componentInstance.saveDraft('# Mine'); fixture.destroy(); await saving;
    expect(TestBed.inject(MarkdownDraftStore).take('section-a')).toEqual({ draft: '# Mine', base: '# Plan' });
  });
  it('read-only renders without Edit', () => {
    const { query, save } = render(undefined, true);
    expect(query('h3').textContent).toBe('Plan'); expect(query('[data-markdown-edit]')).toBeNull();
    expect(save).not.toHaveBeenCalled();
  });
  it('unreadable config is shown, not overwritten', () => {
    const { fixture, query, save } = render({ text: 'keep me' });
    expect(fixture.nativeElement.textContent).toContain("This section's stored content isn't Markdown source, so it can't be edited here.");
    expect(query('[data-markdown-edit]')).toBeNull(); expect(save).not.toHaveBeenCalled();
  });
  it.each([false, true])('unreadable config shows only the note, never the prose beside its extra key (read-only: %s; Slice 64)', (readOnly) => {
    const { fixture, query, save } = render({ markdown: 'Autumn planting only\\.', extra: 'kept' }, readOnly);
    expect(query('[data-markdown-unreadable]')).not.toBeNull();
    expect(fixture.nativeElement.textContent).not.toContain('Autumn planting only');
    expect(query('app-markdown-renderer')).toBeNull();
    expect(query('[data-markdown-edit]')).toBeNull(); expect(save).not.toHaveBeenCalled();
  });
  it('a foreign config arriving mid-draft is preserved and Save is blocked', async () => {
    const { fixture, query, save, click, type, update } = render();
    await click('[data-markdown-edit]'); type('# My draft'); update({ markdown: '# Changed', extra: 'keep this' });
    expect(query<HTMLTextAreaElement>('textarea').value).toBe('# My draft');
    expect(query('[data-markdown-save]').getAttribute('aria-disabled')).toBe('true');
    expect(fixture.nativeElement.textContent).toContain("can't be edited here.");
    await click('[data-markdown-save]'); await fixture.componentInstance.saveDraft('# Mine');
    expect(save).not.toHaveBeenCalled(); await click('[data-markdown-cancel]');
    expect(query('app-markdown-source-editor')).toBeNull();
  });
  it('read-only arriving mid-draft blocks Save and permits Cancel, which keeps the draft', async () => {
    const { fixture, query, save, click, type } = render();
    await click('[data-markdown-edit]'); type('# My draft');
    fixture.componentRef.setInput('readOnly', true); fixture.detectChanges();
    expect(query('[data-markdown-save]').getAttribute('aria-disabled')).toBe('true');
    await click('[data-markdown-save]'); expect(save).not.toHaveBeenCalled();
    await click('[data-markdown-cancel]'); expect(query('app-markdown-source-editor')).toBeNull();
    expect(TestBed.inject(MarkdownDraftStore).take('section-a')).toEqual({ draft: '# My draft', base: '# Plan' });
  });
  it('empty source keeps Edit available and Escape does not discard a draft', async () => {
    const { fixture, query, click, type, save } = render({});
    expect(fixture.nativeElement.textContent).toContain('No notes yet.');
    await click('[data-markdown-edit]'); type('Keep me');
    query('textarea').dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); fixture.detectChanges();
    expect(query<HTMLTextAreaElement>('textarea').value).toBe('Keep me'); expect(save).not.toHaveBeenCalled();
  });
});
