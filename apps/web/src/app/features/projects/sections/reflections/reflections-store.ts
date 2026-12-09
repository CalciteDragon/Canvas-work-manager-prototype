import { Injectable, inject, signal } from '@angular/core';
import type { ProjectId, ProjectSection, Reflection, ReflectionId, ReflectionSubjectView, SectionId } from '@cwm/contracts';
import { WORK_MANAGER_GATEWAY } from '../../../../core/gateway/work-manager-gateway';
import { OPERATION_HISTORY_REPORTER, reportedWrite, type OperationWriteReport } from '../../../../core/history/operation-history-reporter';
import { readFailure, writeFailure, type Failure } from '../../../../shared/feedback/failure';
interface ActiveRead { generation: number; promise: Promise<void>; queued: boolean; }
/** Both writes report to the header's history with the reflection's own project (Slice 41). */
const reflectionReport = ({ reflection, operation }: { reflection: Reflection; operation: OperationWriteReport['receipt'] }): OperationWriteReport => ({ projectId: reflection.projectId, receipt: operation });
@Injectable()
export class ReflectionsStore {
  private readonly gateway = inject(WORK_MANAGER_GATEWAY); private readonly reporter = inject(OPERATION_HISTORY_REPORTER); private generation = 0; private activeRead: ActiveRead | null = null;
  private readonly projectIdState = signal<ProjectId | null>(null); private readonly sectionIdState = signal<SectionId | null>(null); private readonly itemsState = signal<Reflection[]>([]); private readonly loadingState = signal(false); private readonly errorState = signal<Failure | null>(null); private readonly createErrorState = signal<Failure | null>(null); private readonly editErrorState = signal<Failure | null>(null); private requested: ProjectSection | null = null; private readonly editingIdState = signal<ReflectionId | null>(null);
  readonly projectId = this.projectIdState.asReadonly(); readonly sectionId = this.sectionIdState.asReadonly(); readonly reflections = this.itemsState.asReadonly(); readonly items = this.reflections; readonly loading = this.loadingState.asReadonly(); readonly error = this.errorState.asReadonly(); readonly createError = this.createErrorState.asReadonly(); readonly editError = this.editErrorState.asReadonly(); readonly editingId = this.editingIdState.asReadonly();
  // Keyed by the section: a `reflections` container owns its rows rather than querying the
  // project's, so two of them on one canvas hold different notes.
  // The read's failure (`error`) is kept apart from the create and edit failures (Slice 78, §19).
  // A re-read of the same section keeps its failure on screen until it answers; another section's clears it.
  load(section: ProjectSection, countElsewhere = this.countElsewhere): Promise<void> { this.countElsewhere = countElsewhere; if (this.sectionIdState() !== section.id) { this.errorState.set(null); this.createErrorState.set(null); this.editErrorState.set(null); } this.requested = section; this.projectIdState.set(section.projectId); this.sectionIdState.set(section.id); return this.startRead(section, ++this.generation, false); }
  /** The failed read's Try again: the same read, repeated. */
  retry(): Promise<void> { return this.requested === null ? Promise.resolve() : this.load(this.requested); }
  /**
   * Slice 85.2 R13 (L7-003): how many of the root's reflections live elsewhere, read from the journal the
   * Reflections page reads, only for an empty section on a root's first page; `null` when unread or failed.
   */
  private readonly elsewhereCountState = signal<number | null>(null); readonly elsewhereCount = this.elsewhereCountState.asReadonly(); private countElsewhere = false;
  sync(section: ProjectSection, countElsewhere = false): Promise<void> { this.countElsewhere = countElsewhere; if (this.sectionIdState() !== section.id || this.generation === 0) return this.load(section, countElsewhere); if (this.activeRead?.generation === this.generation) { this.activeRead.queued = true; return this.activeRead.promise; } return this.startRead(section, this.generation, true); }
  private startRead(section: ProjectSection, generation: number, quiet: boolean): Promise<void> { const state = { generation, queued: false, promise: Promise.resolve() } as ActiveRead; if (!quiet) this.loadingState.set(true); state.promise = (async () => { try { const items = await this.gateway.reflections.list(section.projectId, { sectionId: section.id }); if (generation === this.generation && this.sectionIdState() === section.id) { this.itemsState.set(items); this.errorState.set(null); this.readElsewhere(section, items, generation); } } catch (e) { if (!quiet && generation === this.generation && this.sectionIdState() === section.id) { this.itemsState.set([]); this.errorState.set(readFailure(e, 'this journal')); } } finally { if (!quiet && generation === this.generation) this.loadingState.set(false); } })().finally(() => { if (this.activeRead !== state) return; this.activeRead = null; if (state.queued && generation === this.generation) void this.startRead(section, generation, true); }); this.activeRead = state; return state.promise; }
  /** A failed count read stays quiet: the section says its plain line, and `error()` is the list's alone. */
  private readElsewhere(section: ProjectSection, items: Reflection[], generation: number): void {
    if (items.length > 0 || !this.countElsewhere) { this.elsewhereCountState.set(null); return; }
    void this.gateway.journal.get(section.projectId).then(
      (journal) => { if (generation === this.generation && this.sectionIdState() === section.id) this.elsewhereCountState.set(journal.items.length); },
      () => { if (generation === this.generation) this.elsewhereCountState.set(null); },
    );
  }
  async create(bodyRaw: string, titleRaw = '', prompt = '', subject?: ReflectionSubjectView): Promise<boolean> { const body = bodyRaw.trim(); const projectId = this.projectIdState(); const sectionId = this.sectionIdState(); if (!body || projectId === null || sectionId === null) { this.createErrorState.set({ sentence: 'A reflection body is required.', reason: null }); return false; } this.createErrorState.set(null); try { const created = await reportedWrite(this.reporter, () => this.gateway.reflections.create({ projectId, sectionId, body, ...(titleRaw.trim() ? { title: titleRaw.trim() } : {}), ...(prompt ? { prompt } : {}), ...(subject?.kind === 'task' ? { subject: { kind: 'task' as const, id: subject.id } } : {}), ...(subject?.kind === 'subproject' ? { subject: { kind: 'subproject' as const, id: subject.id } } : {}) }), reflectionReport); this.itemsState.update((items) => [created.reflection, ...items]); this.afterWrite(); return true; } catch (e) { this.createErrorState.set(writeFailure(e, 'Couldn’t add your reflection. Try again.')); return false; } }
  beginEdit(id: ReflectionId) { this.editErrorState.set(null); this.editingIdState.set(id); } cancelEdit() { this.editErrorState.set(null); this.editingIdState.set(null); }
  /** A successful write after a failed read starts a full read, which clears the failure when it answers (L4-027). */
  /** After a failed read, a successful write re-reads the whole journal quietly, as the Task List does: a second failure keeps what was saved on screen. */
  private afterWrite(): void { if (this.errorState() !== null && this.requested !== null) void this.sync(this.requested); }
  async saveEdit(titleRaw: string, bodyRaw: string): Promise<boolean> { const id = this.editingIdState(); const body = bodyRaw.trim(); if (id === null || !body) return false; this.editErrorState.set(null); try { const updated = await reportedWrite(this.reporter, () => this.gateway.reflections.update(id, { body, title: titleRaw.trim() || null }), reflectionReport); this.itemsState.update((items) => items.map((item) => item.id === id ? updated.reflection : item)); this.editingIdState.set(null); this.afterWrite(); return true; } catch (e) { this.editErrorState.set(writeFailure(e, 'Couldn’t save your changes to this reflection. Try again.')); return false; } }
  update(id: ReflectionId, bodyRaw: string, titleRaw: string) { if (this.editingIdState() !== id) this.editErrorState.set(null); this.editingIdState.set(id); return this.saveEdit(titleRaw, bodyRaw); }
}
