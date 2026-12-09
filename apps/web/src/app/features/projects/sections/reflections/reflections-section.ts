import type { SectionContentInputs } from '../section-contract';
import { ChangeDetectionStrategy, Component, ViewChild, computed, effect, inject, input, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ProjectWorkspaceStore } from '../../project-workspace-store';
import type { ProjectSection, ReflectionId, SectionConfig } from '@cwm/contracts';
import { FailureMessage } from '../../../../shared/feedback/failure-message';
import { ReflectionComposer, type ReflectionDraft } from './reflection-composer';
import { ReflectionsStore } from './reflections-store';
import { InstantPipe } from '../../../../shared/dates/date-words.pipe';
@Component({ selector: 'app-reflections-section', changeDetection: ChangeDetectionStrategy.OnPush, imports: [ReflectionComposer, FailureMessage, InstantPipe, RouterLink], providers: [ReflectionsStore], templateUrl: './reflections-section.html', styleUrl: './reflections-section.scss' })
export class ReflectionsSection {
  readonly section = input.required<ProjectSection>(); readonly onConfigChange = input.required<(config: SectionConfig) => void>(); readonly onProjectDataChange = input.required<() => void>(); readonly projectDataRevision = input.required<number>(); readonly projectHierarchyRevision = input.required<number>(); readonly readOnly = input(false);
  readonly sourceLink = input<SectionContentInputs['sourceLink']>(null); readonly store = inject(ReflectionsStore); readonly editing = signal<ReflectionId | null>(null);
  readonly prompts = ['What changed?', 'What went well?', "What's blocked?", 'What should happen next?'];
  @ViewChild(ReflectionComposer) private composer?: ReflectionComposer;
  private readonly workspace = inject(ProjectWorkspaceStore, { optional: true });
  /** Slice 85.2 R13: the section sits on its root's first page, where the Reflections page is one step away. */
  readonly onRootFirstPage = computed(() => { const section = this.section(); const root = this.workspace?.root(); return root?.id === section.projectId && this.workspace?.pages().find((page) => page.kind === 'home')?.id === section.pageId; });
  /** The root's Reflections page is on, so the empty line can link to it. */
  readonly reflectionsPageEnabled = computed(() => this.workspace?.pages().some((page) => page.kind === 'reflections' && page.enabled) ?? false);
  constructor() { effect(() => { this.projectDataRevision(); void this.store.sync(this.section(), this.onRootFirstPage()); }); }
  async create(draft: ReflectionDraft) { if (this.readOnly()) return; if (await this.store.create(draft.body, draft.title, draft.prompt)) { this.composer?.clear(); this.onProjectDataChange()(); } }
}
