import { ProjectViewSection } from './project-view-section';
import type { Type } from '@angular/core';
import type { IconName } from '../../../shared/components/icon/icon';
import { sectionKindOf, type SectionKind } from '@cwm/contracts';
import type { SectionContentComponent } from './section-contract';
import { MarkdownSection } from './markdown/markdown-section';
import { markdownDefaultConfig } from './markdown/markdown-config';
import { TaskListSection } from './tasks/task-list-section';
import { ProgressSection } from './progress/progress-section';
import { ReflectionsSection } from './reflections/reflections-section';
import { TimelineSection } from './timeline/timeline-section';
import { RecentActivitySection } from './activity/recent-activity-section';

/**
 * §29, verbatim. `createDefaultConfig` returns `unknown` because only the definition knows
 * its section's shape — the caller that persists it parses the result through
 * `SectionConfigSchema`, which is the one place a non-object default would fail loudly.
 */
export interface SectionDefinition {
  type: string;
  displayName: string;
  /** A mark from the shared SVG set (slice 72). */
  icon: IconName;

  /**
   * Whether this type **owns** the rows it renders. Read from `SECTION_OWNERSHIP` in
   * contracts rather than written here: `SectionService` needs the same answer and cannot
   * import from `apps/web`, and two hand-written copies would be one drift away from a
   * container that removes rows the canvas thinks it only views.
   */
  kind: SectionKind;

  createDefaultConfig(): unknown;

  /**
   * §29 writes `Type<unknown>`. Narrowed to the content contract, because an unknown here
   * would let a section be registered without the inputs the frame sets — a failure that
   * would otherwise surface only when someone opened the page.
   */
  component: Type<SectionContentComponent>;

  inspectorComponent?: Type<SectionContentComponent>;

  /**
   * The type reports a short summary for its frame's header (Slice 79: Task List's "12 tasks").
   * Only a marked type is given `reportSummary`, because `NgComponentOutlet` sets every key of
   * its inputs record and an input the component does not declare raises NG0303.
   */
  summary?: true;

  /**
   * The type can mark and focus a task a link names (Slice 82.1: Task List). Only a marked type is
   * given `arrival`, `reportArrival` and `arrivalMayMove`, for the same NG0303 reason as `summary`.
   */
  arrival?: true;
}

/**
 * §30's list. **Adding a section type is one line here plus the type's own folder** — that
 * claim is what §30 asks the prototype to prove, so nothing type-specific belongs anywhere
 * else. Two conditional costs in `packages/contracts/src/section.ts` have since been
 * measured and are recorded rather than argued away: recovery prose needs a `proseKey` in
 * `SECTION_CAPABILITIES`; a *container* needs an entry in
 * `SECTION_OWNERSHIP`, and a type whose display name the derivation cannot produce needs one
 * in `SECTION_DISPLAY_NAMES`. `registry.spec.ts`
 * fails when this file and that derivation disagree, so the second cost is paid at the
 * moment it is incurred rather than discovered later in a dialog.
 *
 * `type` values match what the seeds and `data.json` already write, so a registry rename is
 * a data migration and not a free choice. Rich Text was exactly that: retired at schema
 * version 6. Files containing retired Rich Text or Sub-Projects sections need a reset
 * (docs/decisions/2026-10-schema-version-6-markdown-conversion.md).
 */
export const SECTION_REGISTRY: readonly SectionDefinition[] = [
  {
    type: 'markdown',
    displayName: 'Markdown',
    icon: 'markdown',
    kind: sectionKindOf('markdown'),
    createDefaultConfig: markdownDefaultConfig,
    component: MarkdownSection,
  },
  {
    type: 'task-list',
    displayName: 'Task List',
    icon: 'task-list',
    kind: sectionKindOf('task-list'),
    createDefaultConfig: () => ({}),
    component: TaskListSection,
    summary: true,
    arrival: true,
  },
  { type: 'progress', kind: sectionKindOf('progress'), displayName: 'Progress', icon: 'progress', createDefaultConfig: () => ({}), component: ProgressSection },
  { type: 'reflections', kind: sectionKindOf('reflections'), displayName: 'Reflections', icon: 'reflections', createDefaultConfig: () => ({}), component: ReflectionsSection },
  { type: 'timeline', kind: sectionKindOf('timeline'), displayName: 'Timeline', icon: 'timeline', createDefaultConfig: () => ({}), component: TimelineSection },
  { type: 'recent-activity', kind: sectionKindOf('recent-activity'), displayName: 'Recent Activity', icon: 'activity', createDefaultConfig: () => ({}), component: RecentActivitySection },
  { type: 'todos', kind: sectionKindOf('todos'), displayName: 'Todos', icon: 'todos', createDefaultConfig: () => ({}), component: ProjectViewSection },
  { type: 'journal', kind: sectionKindOf('journal'), displayName: 'Journal', icon: 'digest', createDefaultConfig: () => ({}), component: ProjectViewSection },
];

/**
 * `undefined` for a type nothing registers. That is a real state, not a defensive one:
 * `data.json` is hand-editable and outlives any one registry, so the canvas has to render
 * *something* for a section it cannot build — see `ProjectCanvas`'s fallback.
 */
export const definitionFor = (type: string): SectionDefinition | undefined =>
  SECTION_REGISTRY.find((definition) => definition.type === type);
