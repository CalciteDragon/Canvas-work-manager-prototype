import { ProjectJump } from '../../../shared/projects/project-jump';
import { ChangeDetectionStrategy, Component, ViewChild, computed, effect, inject, input, signal } from '@angular/core';
import { hiddenCountSentence } from './hidden-count';
import { RouterLink } from '@angular/router';
import type {
  ProjectId,
  ProjectLayoutMode,
  ProjectPageId,
  ProjectJournalEntry,
  ReflectionSubjectView,
} from '@cwm/contracts';
import { FailureMessage } from '../../../shared/feedback/failure-message';
import { ReflectionComposer, type ReflectionDraft } from '../sections/reflections/reflection-composer';
import { ReflectionsPageStore } from './reflections-page-store';
import type { ProjectPageRenderer } from '../project-page-contract';
import { projectStatusLabel } from '../../../shared/projects/project-status-label';
import { taskStatusLabel } from '../../tasks/task-meta';
import { InstantPipe } from '../../../shared/dates/date-words.pipe';

let nextJournal = 0;

/** §36's root-wide Reflections page: one composer, a completed-work picker and the journal feed. */
@Component({
  selector: 'app-reflections-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [ReflectionComposer, RouterLink, ProjectJump, FailureMessage, InstantPipe],
  providers: [ReflectionsPageStore],
  templateUrl: './reflections-page.html',
  styleUrl: './reflections-page.scss',
})
export class ReflectionsPage implements ProjectPageRenderer {
  /** Embedded journals on child pages use the root Home container. */
  readonly embedded = input(false);
  protected readonly instance = ++nextJournal;
  readonly projectId = input.required<ProjectId>();
  readonly pageId = input.required<ProjectPageId>();
  readonly projectLayoutMode = input<ProjectLayoutMode>('flow');
  readonly restoreBlocked = input<boolean>(false);
  /** The shell's `readOnly`: the project or an ancestor is archived (Slice 79, §31). */
  readonly readOnly = input<boolean>(false);
  readonly shortcutsAllowed = input<boolean>(false);
  /** Declared because the shell sets every renderer input; this page has no shortcuts to refresh. */
  readonly rootProjectId = input<ProjectId | null>(null);
  readonly onProjectDataChange = input<() => void>(() => {});
  readonly onProjectHierarchyChange = input<() => void>(() => {});
  readonly onOpenArchive = input<(returnTo: HTMLElement) => void>(() => {});
  /** Page contract input; this page has no layout, so it never offers the picker (Slice 85.5). */
  readonly onLayoutModeChange = input<(mode: ProjectLayoutMode) => void>(() => {});

  readonly store = inject(ReflectionsPageStore);
  readonly selectedSubject = signal<ReflectionSubjectView | null>(null);
  readonly pageWritesBlocked = computed(() => this.restoreBlocked() || this.readOnly());
  /** `data-reflections-empty`'s sentence: the hidden count on an archived root, else the ordinary one. */
  readonly emptySentence = computed(() => hiddenCountSentence(this.store.hiddenCount(), 'reflection', 'No reflections yet.'));

  @ViewChild(ReflectionComposer) private composer?: ReflectionComposer;

  constructor() {
    effect(() => void this.store.load(this.projectId(), this.pageId()));
  }

  subjectValue(subject: ReflectionSubjectView): string {
    return `${subject.kind}:${subject.id}`;
  }

  selectSubject(value: string): void {
    if (value === '') {
      this.selectedSubject.set(null);
      return;
    }
    this.selectedSubject.set(
      this.store.candidates().find((candidate) => this.subjectValue(candidate) === value) ?? null,
    );
  }

  subjectLabel(subject: ReflectionSubjectView): string {
    return `${subject.name} · ${subject.kind === 'task' ? 'Task' : 'Work item'}`;
  }

  removeSubject(): void {
    this.selectedSubject.set(null);
  }

  async addContainer(): Promise<void> {
    if (this.pageWritesBlocked()) return;
    if (await this.store.ensureContainer()) this.onProjectHierarchyChange()();
  }

  async create(draft: ReflectionDraft): Promise<void> {
    if (this.pageWritesBlocked()) return;
    if (
      await this.store.create(
        draft.body,
        draft.title,
        draft.prompt,
        this.selectedSubject() ?? undefined,
      )
    ) {
      this.composer?.clear();
      this.selectedSubject.set(null);
      this.onProjectDataChange()();
    }
  }

  titleOf(entry: ProjectJournalEntry): string {
    return entry.reflection.title ?? 'Reflection';
  }

  subjectOf(entry: ProjectJournalEntry): ReflectionSubjectView | null {
    return entry.subject ?? null;
  }

  subjectStatus(entry: ProjectJournalEntry): string | null {
    const subject = this.subjectOf(entry);
    if (subject === null) return null;
    // Each subject's status by its value set's one map (Slice 82.3 R3.3, Slice 84 R2.1).
    return subject.kind === 'subproject' ? projectStatusLabel(subject.status) : taskStatusLabel(subject.status);
  }

  /** "3 reflections", "1 reflection" (Slice 85.2 R13, L6-021). */
  readonly countLabel = computed(() => { const count = this.store.items().length; return `${count} ${count === 1 ? 'reflection' : 'reflections'}`; });

  /**
   * Where an entry lives (Slice 85.2 R13, L7-003): the Reflections page's own container, a section on the root's
   * first page, named by its project as §23 names that page ("Home renovation · Reflections"), or a workstream's
   * section ("Kitchen · Notes").
   */
  originLabel(entry: ProjectJournalEntry): string {
    const { origin } = entry;
    if (origin.pageKind === 'reflections') return 'Reflections page';
    const owner = origin.breadcrumb[origin.breadcrumb.length - 1]?.name ?? '';
    return `${owner} · ${origin.sectionName}`;
  }

  ownerLink(entry: ProjectJournalEntry): unknown[] {
    if (entry.origin.pageKind === 'home' || entry.origin.pageKind === 'reflections') {
      return ['/projects', entry.origin.projectId, 'pages', entry.origin.pageKind];
    }
    return ['/projects', entry.origin.projectId];
  }

  ownerFragment(entry: ProjectJournalEntry): string {
    return `section-${entry.origin.sectionId}`;
  }
}
