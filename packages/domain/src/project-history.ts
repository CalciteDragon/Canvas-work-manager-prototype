import {
  ProjectAddOperationSchema,
  ProjectArchiveOperationSchema,
  ProjectPageSchema,
  ProjectReactivateOperationSchema,
  ProjectSchema,
  ProjectStateRecordSchema,
  ProjectUpdateOperationSchema,
  nameOf,
  type OperationHistoryDirection,
  type OperationHistoryId,
  type Project,
  type ProjectAddOperation,
  type ProjectFieldChange,
  type ProjectId,
  type ProjectPage,
  type ProjectSection,
  type ProjectStateRecord,
  type ProjectUndoOperation,
  type RedoResult,
  type SectionShortcut,
  type UndoConflict,
  type UndoConflictNextStep,
  type UndoResult,
} from '@cwm/contracts';
import type {
  MilestoneRepository,
  OperationHistoryRepository,
  ProjectPageRepository,
  ProjectRepository,
  ReflectionRepository,
  SectionRepository,
  SectionShortcutRepository,
  TaskRepository,
} from '@cwm/repositories';
import type { Clock } from './clock';
import { EntityNotFoundError } from './errors';
import { OperationExecutionRefused, conflictListText, directionWord, refuseOnConflicts } from './operation-execution';
import { groupWords, liveSubtree, markArchivedWith, reviveFromMarker } from './project-visibility';

/**
 * **Capture, Undo and Redo for existing-project writes** (Slice 39, §§26, 31, 39;
 * docs/decisions/2026-09-project-update-operation-history.md).
 *
 * `ProjectService.update` and `archive` share one commit, so one footprint covers every field they
 * write: the fields the normalized change actually moved, with exact before and after values. Undo
 * writes the `before` values back and Redo the `after` values, and nothing else — an unrelated
 * field another actor changed survives both directions, while a recorded field someone else moved
 * refuses the whole transition.
 *
 * Reversal is not a way around the forward rules. Each direction re-runs, against the project tree
 * as it is **now**, the checks `ProjectService.update` would run for the same change: a destination
 * parent must exist in the workspace, must not sit under the subject, and must have no archived
 * ancestry. A history step moves exactly its recorded group (Slice 80, R6): a direction that archives
 * refuses while any live workstream is not recorded, and a direction that restores refuses when the
 * group no longer matches, so a step never sweeps in work added since. `completedAt` is restored
 * verbatim — it is captured business state, not something to regenerate from the transition's clock.
 *
 * The dependency type holds the project repository — the only one written — plus pages, sections
 * and placements, read to refuse a move that would split a shortcut's two ends across roots.
 * No task or reflection repository appears, so a reviewer can see from the signature that a
 * project transition cannot reach a row.
 */

/** The project repository a project inverse writes, and the three it reads for a cross-root move. */
export interface ProjectHistoryRepositories {
  projects: ProjectRepository;
  pages: ProjectPageRepository;
  sections: SectionRepository;
  shortcuts: SectionShortcutRepository;
}

/** Additional reads used only to prove a new project has no dependants before creation Undo. */
export interface ProjectAddHistoryRepositories extends ProjectHistoryRepositories {
  tasks: TaskRepository;
  reflections: ReflectionRepository;
  milestones: MilestoneRepository;
  histories: OperationHistoryRepository;
}

/** Existing-project history payloads; their executor stays separate from project creation. */
type ProjectWriteOperation = Exclude<ProjectUndoOperation, ProjectAddOperation>;

/** The creation footprint is the project and its canonical page, captured as one action. */
export const captureProjectAdd = (project: Project, page: ProjectPage): ProjectAddOperation =>
  ProjectAddOperationSchema.parse({ version: 1, type: 'project.add', project, page });

/** The receipt and history use one stable label for creation. */
export const projectAddLabel = (project: Project): string => `Created "${project.name}"`;

const creationConflict = (
  entityType: 'section' | 'task' | 'reflection' | 'shortcut' | 'page' | 'project',
  id: string,
  problem: UndoConflict['problem'],
  nextStep: UndoConflictNextStep,
  title?: string,
): UndoConflict => ({ entityType, id, problem, nextStep, ...(title === undefined ? {} : { title }) });

const withoutUpdatedAt = <T extends { updatedAt: string }>(record: T): Omit<T, 'updatedAt'> => {
  const { updatedAt: _updatedAt, ...rest } = record;
  return rest;
};

/**
 * Read-only proof for creation Undo. It runs before the service records the removal Activity line,
 * so a permanent conflict can retire the action without leaving an audit event or live frame.
 */
export const preflightProjectAddUndo = async (
  repositories: ProjectAddHistoryRepositories,
  operation: ProjectAddOperation,
  historyId: OperationHistoryId,
): Promise<void> => {
  const { project, page } = operation;
  const current = await repositories.projects.find(project.id);
  const conflicts: UndoConflict[] = [];
  const permanent = new Set<UndoConflict>();

  if (current === null) {
    conflicts.push(creationConflict('project', project.id, 'missing', 'nothing-to-undo'));
  } else if (JSON.stringify(withoutUpdatedAt(current)) !== JSON.stringify(withoutUpdatedAt(project))) {
    conflicts.push(creationConflict('project', project.id, 'field-changed', 'change-by-hand', current.name));
  }

  const currentPage = await repositories.pages.find(page.id);
  if (currentPage === null) {
    conflicts.push(creationConflict('page', page.id, 'missing', 'nothing-to-undo'));
  } else if (JSON.stringify(withoutUpdatedAt(currentPage)) !== JSON.stringify(withoutUpdatedAt(page))) {
    conflicts.push(creationConflict('page', page.id, 'field-changed', 'change-by-hand'));
  }

  const [pages, sections, tasks, reflections, milestones, children, allReflections, shortcuts, histories] = await Promise.all([
    repositories.pages.list({ projectId: project.id }),
    repositories.sections.list({ projectId: project.id, includeArchived: true }),
    repositories.tasks.list({ projectId: project.id, includeArchived: true }),
    repositories.reflections.list({ projectId: project.id, includeArchived: true }),
    repositories.milestones.list({ projectId: project.id }),
    repositories.projects.list({ workspaceId: project.workspaceId, parentProjectId: project.id }),
    repositories.reflections.list({ includeArchived: true }),
    repositories.shortcuts.list({ pageId: page.id }),
    repositories.histories.list({ projectId: project.id }),
  ]);

  for (const extra of pages.filter((candidate) => candidate.id !== page.id)) {
    conflicts.push(creationConflict('page', extra.id, 'new-dependent', 'restore-or-move-dependent-and-retry'));
  }
  for (const section of sections) {
    conflicts.push(creationConflict('section', section.id, 'new-dependent', 'restore-or-move-dependent-and-retry', section.title));
  }
  for (const task of tasks) {
    conflicts.push(creationConflict('task', task.id, 'new-dependent', 'restore-or-move-dependent-and-retry', task.title));
  }
  for (const reflection of reflections) {
    conflicts.push(creationConflict(
      'reflection', reflection.id, 'new-dependent', 'restore-or-move-dependent-and-retry',
      reflection.title?.trim() || undefined,
    ));
  }
  if (milestones.length > 0) {
    conflicts.push(creationConflict('project', project.id, 'new-dependent', 'restore-or-move-dependent-and-retry', current?.name));
  }
  for (const child of children) {
    conflicts.push(creationConflict('project', child.id, 'new-dependent', 'restore-or-move-dependent-and-retry', child.name));
  }
  for (const reflection of allReflections) {
    if (reflection.projectId !== project.id && reflection.subject?.kind === 'subproject' && reflection.subject.id === project.id) {
      conflicts.push(creationConflict(
        'reflection', reflection.id, 'new-dependent', 'restore-or-move-dependent-and-retry',
        reflection.title?.trim() || undefined,
      ));
    }
  }
  for (const shortcut of shortcuts) {
    conflicts.push(creationConflict('shortcut', shortcut.id, 'new-dependent', 'restore-or-move-dependent-and-retry'));
  }
  if (histories.some((candidate) => candidate.id !== historyId)) {
    const conflict = creationConflict('project', project.id, 'new-dependent', 'change-by-hand', current?.name);
    conflicts.push(conflict);
    permanent.add(conflict);
  }

  refuseOnConflicts(
    conflicts,
    (shown) => `Undo of creating "${project.name}" was refused: ${shown}`,
    (conflict) => permanent.has(conflict),
  );
};

/** Undo: remove only the captured, still-untouched project and canonical page. */
export const revertProjectAdd = async (
  repositories: ProjectAddHistoryRepositories,
  operation: ProjectAddOperation,
  historyId: OperationHistoryId,
): Promise<UndoResult> => {
  try {
    await preflightProjectAddUndo(repositories, operation, historyId);
  } catch (error) {
    if (error instanceof OperationExecutionRefused) {
      // The service already preflighted before recording Activity. A second refusal can only mean
      // an invariant changed inside this unit, so propagate a defect and roll the unit back.
      throw new TypeError('project.add Undo preflight changed inside its unit of work', { cause: error });
    }
    throw error;
  }
  await repositories.pages.remove(operation.page.id);
  await repositories.projects.remove(operation.project.id);
  return { operation: 'project.add', outcome: 'removed', projectId: operation.project.id };
};

/** Redo: preserve ids and createdAt; stamp both updatedAt values at the new write time. */
export const reapplyProjectAdd = async (
  repositories: ProjectAddHistoryRepositories,
  clock: Clock,
  operation: ProjectAddOperation,
): Promise<RedoResult> => {
  const conflicts: UndoConflict[] = [];
  if (await repositories.projects.find(operation.project.id) !== null) {
    conflicts.push(creationConflict('project', operation.project.id, 'already-exists', 'change-by-hand', operation.project.name));
  }
  if (await repositories.pages.find(operation.page.id) !== null) {
    conflicts.push(creationConflict('page', operation.page.id, 'already-exists', 'change-by-hand'));
  }
  if (operation.project.kind === 'subproject') {
    const parent = await repositories.projects.find(operation.project.parentProjectId);
    if (parent === null || parent.workspaceId !== operation.project.workspaceId) {
      conflicts.push(creationConflict('project', operation.project.parentProjectId, 'missing', 'nothing-to-undo'));
    }
  }
  refuseOnConflicts(
    conflicts,
    (shown) => `Redo of creating "${operation.project.name}" was refused: ${shown}`,
    () => false,
  );

  const updatedAt = clock.now().toISOString();
  const project = ProjectSchema.parse({ ...operation.project, updatedAt });
  const page = ProjectPageSchema.parse({ ...operation.page, updatedAt });
  await repositories.projects.insert(project);
  await repositories.pages.insert(page);
  return { operation: 'project.add', outcome: 'reapplied', project, page };
};

type Field = ProjectFieldChange['field'];

/** The recorded fields, in the order a footprint lists them. `status` and `completedAt` stay adjacent. */
const FIELDS: readonly Field[] = [
  'name',
  'description',
  'icon',
  'status',
  'completedAt',
  'targetDate',
  'projectLayoutMode',
  'progressFormula',
  'manualProgress',
  'parentProjectId',
];

/** A project's value for one recorded field, with absence as `null`. */
const valueOf = (project: Project, field: Field): unknown => (project as Record<string, unknown>)[field] ?? null;

/** One workstream a group archive or restore moves: its record before the write and after it. */
export interface GroupWrite {
  before: Project;
  after: Project;
}

/** What a workstream was outside its group: read from itself on an archive, from its marker on a restore. */
const recordedStateOf = ({ before }: GroupWrite): ProjectStateRecord => {
  const { status, completedAt } = before.archivedWithProject ?? before;
  return ProjectStateRecordSchema.parse({ projectId: before.id, status, ...(completedAt === undefined ? {} : { completedAt }) });
};

/**
 * The operation one committed write stores, from the project before it and the normalized project
 * it wrote (`updatedAt` aside). The status decides the kind; everything else is `changes`. `group` is
 * what moved with it; a write with no group stores the shape it always did, with no `workstreams`.
 */
export const captureProjectWrite = (before: Project, after: Project, group: readonly GroupWrite[] = []): ProjectWriteOperation => {
  const changes = FIELDS.flatMap((field) => {
    const was = valueOf(before, field);
    const now = valueOf(after, field);
    return JSON.stringify(was) === JSON.stringify(now) ? [] : [{ field, before: was, after: now }];
  });
  const shape = { version: 1, projectId: before.id, changes, ...(group.length === 0 ? {} : { workstreams: group.map(recordedStateOf) }) };
  if (before.status !== 'archived' && after.status === 'archived') {
    return ProjectArchiveOperationSchema.parse({ ...shape, type: 'project.archive' });
  }
  if (before.status === 'archived' && after.status !== 'archived') {
    return ProjectReactivateOperationSchema.parse({ ...shape, type: 'project.reactivate' });
  }
  return ProjectUpdateOperationSchema.parse({ ...shape, type: 'project.update', archivedThroughout: after.status === 'archived' });
};

/** The user-facing edit each recorded field belongs to; `completedAt` rides with `status`, manual progress with its formula. */
const EDIT_OF: Record<Field, string> = {
  name: 'name',
  description: 'description',
  icon: 'icon',
  status: 'status',
  completedAt: 'status',
  targetDate: 'targetDate',
  projectLayoutMode: 'projectLayoutMode',
  progressFormula: 'progress',
  manualProgress: 'progress',
  parentProjectId: 'parentProjectId',
};

const STATUS_WORD: Record<Project['status'], string> = {
  planning: 'Planning',
  active: 'Active',
  on_hold: 'On hold',
  completed: 'Completed',
  archived: 'Archived',
};

/**
 * What a receipt and a history summary call one write, naming the edit and its result so a header
 * control can say what it will undo (Slice 41): `Renamed "Old" to "New"`, `Completed "X"`,
 * `Reopened "X"`, `Set "X" to On hold`, `Moved "X" under Kitchen`, `Changed the layout of "X"`,
 * `Changed progress for "X"`, `Changed the target date of "X"`, `Edited the description of "X"`,
 * `Changed the icon of "X"`; an archive or reactivation says `Archived`/`Restored` (the word every
 * toast uses, Slice 82.3 R3.2), naming a
 * group's size (`Archived "X" and 3 workstreams`); more than one user-facing edit is `Edited "X"`.
 * `parentName` is the new parent's name for a move, read by the caller; without it a move is
 * `Moved "X"`.
 */
export const projectWriteLabel = (operation: ProjectWriteOperation, after: Project, parentName?: string): string => {
  const subject = `"${after.name}"`;
  if (operation.type === 'project.archive') return `Archived ${subject}${groupWords(operation.workstreams?.length ?? 0)}`;
  if (operation.type === 'project.reactivate') return `Restored ${subject}${groupWords(operation.workstreams?.length ?? 0)}`;
  const edits = new Set(operation.changes.map((change) => EDIT_OF[change.field]));
  if (edits.size !== 1) return `Edited ${subject}`;
  const [edit] = edits;
  switch (edit) {
    case 'name': {
      const rename = operation.changes.find((change) => change.field === 'name');
      return `Renamed "${String(rename?.before)}" to ${subject}`;
    }
    case 'status': {
      const status = operation.changes.find((change) => change.field === 'status');
      if (status === undefined) return `Edited ${subject}`;
      if (status.after === 'completed') return `Completed ${subject}`;
      if (status.before === 'completed') return `Reopened ${subject}`;
      return `Set ${subject} to ${STATUS_WORD[status.after as Project['status']]}`;
    }
    case 'parentProjectId':
      return parentName === undefined ? `Moved ${subject}` : `Moved ${subject} under ${parentName}`;
    case 'projectLayoutMode':
      return `Changed the layout of ${subject}`;
    case 'progress':
      return `Changed progress for ${subject}`;
    case 'targetDate':
      return `Changed the target date of ${subject}`;
    case 'description':
      return `Edited the description of ${subject}`;
    case 'icon':
      return `Changed the icon of ${subject}`;
    default:
      return `Edited ${subject}`;
  }
};

/**
 * Whether this one step may run while its **subject** is archived (never through an archived
 * ancestor, which still blocks). The service permits editing an archived project, archiving is
 * itself a write whose Undo starts from an archived subject, and a reactivation's Redo does too;
 * without these three the cursor would wedge on the very project the actions are about.
 */
export const mayRunWhileSubjectArchived = (operation: ProjectWriteOperation, direction: OperationHistoryDirection): boolean =>
  (operation.type === 'project.archive' && direction === 'undo') ||
  (operation.type === 'project.reactivate' && direction === 'redo') ||
  (operation.type === 'project.update' && operation.archivedThroughout);

const nextStepFor = (problem: UndoConflict['problem']): UndoConflictNextStep => {
  switch (problem) {
    case 'missing':
      return 'nothing-to-undo';
    case 'reparented':
      return 'move-back-and-retry';
    case 'archive-state-changed':
      return 'restore-state-and-retry';
    case 'new-dependent':
      return 'restore-or-move-dependent-and-retry';
    default:
      return 'change-by-hand';
  }
};

/**
 * What a recorded field someone else moved means. A parent is a move to put back and a status is a
 * state to restore — both repairable by making the project match again — while any other field is a
 * later edit only a person can reconcile.
 */
const driftProblem = (field: Field): UndoConflict['problem'] =>
  field === 'parentProjectId' ? 'reparented' : field === 'status' ? 'archive-state-changed' : 'field-changed';

const conflict = (id: string, problem: UndoConflict['problem'], title?: string): UndoConflict => ({
  entityType: 'project',
  id,
  ...(problem === 'missing' || title === undefined ? {} : { title }),
  problem,
  nextStep: nextStepFor(problem),
});

/**
 * Refuses on conflicts. None is permanent: every one describes a tree someone can put back.
 *
 * Carried `placements` are described by the sentence the forward refusal uses (Slice 68), in place
 * of their generic `shortcut-reference` entries; any other conflict follows in the generic list, so
 * the text never omits what the typed payload carries.
 */
const refuse = (
  direction: OperationHistoryDirection,
  operation: ProjectWriteOperation,
  subject: string,
  conflicts: readonly UndoConflict[],
  placements: readonly CarriedShortcut[] = [],
): void => {
  const opener = `${directionWord(direction)} of the ${operation.type.replace('project.', '')} on ${subject} was refused: `;
  const described = carriedShortcutsSentence(placements);
  if (described === undefined) {
    refuseOnConflicts(conflicts, (shown) => `${opener}${shown}`, () => false);
    return;
  }
  const others = conflicts.filter(({ problem }) => problem !== 'shortcut-reference');
  // The generic `shown` list is deliberately unused: it would repeat the placements and could push
  // the other conflicts past its five-item cap. The typed payload still carries every conflict.
  refuseOnConflicts(
    conflicts,
    () => `${opener}${described}${others.length === 0 ? '' : `; ${conflictListText(others, false)}`}`,
    () => false,
  );
};

/**
 * The destination parent's problems, as the forward service would find them: absent or foreign
 * (one answer, so nothing is disclosed), the subject among its ancestors, or an archived project
 * anywhere on its chain. The walk keeps a visited set for the reason `ProjectService` gives: a
 * hand-edited document can already contain a cycle.
 */
const parentConflicts = async (
  repositories: ProjectHistoryRepositories,
  subject: Project,
  parentId: ProjectId,
  checkAncestry: boolean,
): Promise<UndoConflict[]> => {
  const parent = await repositories.projects.find(parentId);
  if (parent === null || parent.workspaceId !== subject.workspaceId) return [conflict(parentId, 'missing')];
  if (parent.id === subject.id) return [conflict(parent.id, 'reparented', parent.name)];

  const seen = new Set<ProjectId>([subject.id]);
  let current: Project | null = parent;
  while (current !== null && !seen.has(current.id)) {
    if (current.parentProjectId === subject.id) return [conflict(parent.id, 'reparented', parent.name)];
    seen.add(current.id);
    if (current.parentProjectId === undefined) {
      current = null;
      break;
    }
    const next: Project | null = await repositories.projects.find(current.parentProjectId);
    // A broken chain is what the forward service refuses as not found; so does its reversal.
    if (next === null) return [conflict(current.parentProjectId, 'missing')];
    current = next;
  }
  if (current !== null) return [conflict(parent.id, 'reparented', parent.name)];
  if (!checkAncestry) return [];

  const walked = new Set<ProjectId>();
  let ancestor: Project | null = parent;
  while (ancestor !== null && !walked.has(ancestor.id)) {
    if (ancestor.status === 'archived') return [conflict(ancestor.id, 'archive-state-changed', ancestor.name)];
    walked.add(ancestor.id);
    ancestor = ancestor.parentProjectId === undefined ? null : await repositories.projects.find(ancestor.parentProjectId);
  }
  return [];
};

/** The root at the top of `projectId`'s chain, or `undefined` for a broken or cyclic one. */
const rootOf = async (repositories: ProjectHistoryRepositories, projectId: ProjectId): Promise<ProjectId | undefined> => {
  const seen = new Set<ProjectId>();
  let current = await repositories.projects.find(projectId);
  while (current !== null && !seen.has(current.id)) {
    if (current.parentProjectId === undefined) return current.id;
    seen.add(current.id);
    current = await repositories.projects.find(current.parentProjectId);
  }
  return undefined;
};

/**
 * One placement a move would carry across roots, with what the check read to find it: its page and
 * source section, and each one's project — `undefined` only for a project the workspace list did
 * not hold, which integrity rules out (the placement is still counted). A domain-local read result
 * built from contract types, not a contract.
 */
export interface CarriedShortcut {
  shortcut: SectionShortcut;
  page: ProjectPage;
  pageProject: Project | undefined;
  source: ProjectSection;
  sourceProject: Project | undefined;
}

/**
 * The shortcuts moving `subject` under `destinationParentId` would carry across root trees, in
 * storage order.
 *
 * A move to another root carries the subject's whole subtree — its sections and its Work canvases
 * — with it. Since Slice 65 a placement's destination can be a workstream's Work canvas as well as
 * a root's Home, so either end may be inside: a placement with **exactly one** end in the subtree
 * would cross root trees, a state commit-time integrity rejects. Both the forward write
 * (`ProjectService.update`) and a reparent's Undo or Redo refuse on a non-empty answer, typed,
 * before any write: the placement has to go first. A move within one root, a placement with both
 * ends inside or both outside, and a broken or cyclic chain (refused elsewhere as not found) all
 * answer empty.
 */
export const shortcutsCarriedAcrossRoots = async (
  repositories: ProjectHistoryRepositories,
  subject: Project,
  destinationParentId: ProjectId,
): Promise<CarriedShortcut[]> => {
  const [from, to] = await Promise.all([rootOf(repositories, subject.id), rootOf(repositories, destinationParentId)]);
  if (from === undefined || to === undefined || from === to) return [];
  const projects = await repositories.projects.list({ workspaceId: subject.workspaceId });
  const projectsById = new Map(projects.map((project) => [project.id, project]));
  const subtree = new Set<ProjectId>([subject.id]);
  for (let grew = true; grew;) {
    grew = false;
    for (const candidate of projects) {
      if (candidate.parentProjectId !== undefined && subtree.has(candidate.parentProjectId) && !subtree.has(candidate.id)) {
        subtree.add(candidate.id);
        grew = true;
      }
    }
  }
  const carried: CarriedShortcut[] = [];
  for (const shortcut of await repositories.shortcuts.list()) {
    // Integrity keeps every stored placement same-root, so a cross-root move breaks exactly the
    // ones it splits: both ends inside travel together, both outside stay together.
    const [page, source] = await Promise.all([
      repositories.pages.find(shortcut.pageId),
      repositories.sections.find(shortcut.sourceSectionId),
    ]);
    if (page === null || source === null) continue;
    if (subtree.has(page.projectId) !== subtree.has(source.projectId)) {
      carried.push({
        shortcut,
        page,
        pageProject: projectsById.get(page.projectId),
        source,
        sourceProject: projectsById.get(source.projectId),
      });
    }
  }
  return carried;
};

/** A page named by its kind, as a person reads it: "Home", "Work". Wording, not a type. */
const pageWord = (kind: ProjectPage['kind']): string => `${kind.charAt(0).toUpperCase()}${kind.slice(1)}`;

/** A project by its name, or by its id when the read did not find it. */
const projectWord = (project: Project | undefined, id: ProjectId): string => (project === undefined ? `[${id}]` : `"${project.name}"`);

/** At most this many placements are described; any further ones are still named by id. */
const DESCRIBED_PLACEMENTS = 3;

/**
 * The one sentence both refusals use for carried placements (Slice 68; §§26, 27, 54, 61): each
 * placement's id, the page it sits on and that page's project, and the section it places and that
 * section's project — enough to remove it in one step without searching the tree. Every id is
 * named; only the first three are described, so the sentence stays bounded. Surface-neutral: it
 * names no control and no tool. `undefined` for an empty list, so no caller checks emptiness.
 */
export const carriedShortcutsSentence = (carried: readonly CarriedShortcut[]): string | undefined => {
  if (carried.length === 0) return undefined;
  const described = carried
    .slice(0, DESCRIBED_PLACEMENTS)
    .map(({ shortcut, page, pageProject, source, sourceProject }) =>
      `"${shortcut.id}" (on the ${pageWord(page.kind)} page of ${projectWord(pageProject, page.projectId)}, placing "${nameOf(source)}" from ${projectWord(sourceProject, source.projectId)})`);
  const listed = carried.slice(DESCRIBED_PLACEMENTS).map(({ shortcut }) => `"${shortcut.id}"`);
  const named = listed.length > 0
    ? `${described.join(', ')}, and ${listed.join(', ')}`
    : described.length === 1
      ? described[0]
      : `${described.slice(0, -1).join(', ')} and ${described.at(-1)}`;
  return carried.length === 1
    ? `shortcut ${named} would cross root trees; remove it from that page, then retry`
    : `shortcuts ${named} would cross root trees; remove each from its page, then retry`;
};

/** The history executor's reading of the same check: one `shortcut-reference` conflict per placement. */
const crossRootShortcutConflicts = (carried: readonly CarriedShortcut[]): UndoConflict[] =>
  carried.map(({ shortcut }) => ({
    entityType: 'shortcut',
    id: shortcut.id,
    problem: 'shortcut-reference',
    nextStep: 'remove-reference-and-retry',
  }));

const isSameRecord = (marker: ProjectStateRecord | undefined, expected: ProjectStateRecord): boolean =>
  marker !== undefined &&
  marker.projectId === expected.projectId &&
  marker.status === expected.status &&
  marker.completedAt === expected.completedAt;

/**
 * **Bring back** (Undo of an archive, Redo of a reactivation): every recorded workstream is still
 * marked exactly as recorded, and nothing else is marked with this owner, because a marked project
 * left under a live owner would break the marker invariant. Each refusal is `field-changed`: someone
 * changed the group, no action on the workstream makes it match again, and the repair is the owner's
 * Restore by hand. A recorded workstream that no longer exists is skipped, never a conflict: its
 * creation's Undo looks only at its own history, and refusing would strand every step below this one
 * for a project with nothing left to do.
 */
const planBringBack = (all: readonly Project[], subject: Project, group: readonly ProjectStateRecord[]) => {
  const conflicts: UndoConflict[] = [];
  const writes: Project[] = [];
  const recorded = new Set(group.map(({ projectId }) => projectId));
  for (const record of group) {
    const workstream = all.find(({ id }) => id === record.projectId);
    if (workstream === undefined) continue;
    const { projectId: _workstreamId, ...state } = record;
    if (workstream.status === 'archived' && isSameRecord(workstream.archivedWithProject, { projectId: subject.id, ...state })) {
      writes.push(reviveFromMarker(workstream));
    } else {
      conflicts.push(conflict(workstream.id, 'field-changed', workstream.name));
    }
  }
  for (const project of all) {
    if (project.archivedWithProject?.projectId === subject.id && !recorded.has(project.id)) {
      conflicts.push(conflict(project.id, 'field-changed', project.name));
    }
  }
  return { conflicts, writes };
};

/**
 * **Take down** (Redo of an archive, Undo of a reactivation): every recorded workstream is as it was
 * recorded and still in the live subtree, and no live workstream is unrecorded, so a step never
 * sweeps in work added since. A status drift is a state someone can restore; only a completion time
 * differing is not, because no input can set one. A recorded workstream that no longer exists is
 * skipped, as in `planBringBack`.
 */
const planTakeDown = (all: readonly Project[], subject: Project, group: readonly ProjectStateRecord[]) => {
  const conflicts: UndoConflict[] = [];
  const writes: Project[] = [];
  const recorded = new Set(group.map(({ projectId }) => projectId));
  const live = liveSubtree(all, subject.id);
  const liveIds = new Set(live.map(({ id }) => id));
  for (const record of group) {
    const workstream = all.find(({ id }) => id === record.projectId);
    if (workstream === undefined) continue;
    if (workstream.status !== record.status || workstream.archivedWithProject !== undefined) {
      conflicts.push(conflict(workstream.id, 'archive-state-changed', workstream.name));
    } else if (workstream.completedAt !== record.completedAt) {
      conflicts.push(conflict(workstream.id, 'field-changed', workstream.name));
    } else if (!liveIds.has(workstream.id)) {
      conflicts.push(conflict(workstream.id, 'reparented', workstream.name));
    } else {
      writes.push(markArchivedWith(workstream, subject.id));
    }
  }
  for (const project of live) {
    if (!recorded.has(project.id)) conflicts.push(conflict(project.id, 'new-dependent', project.name));
  }
  return { conflicts, writes };
};

/** Runs one direction: preflight every recorded field and the hierarchy rules, then one unit of writes. */
const writeProject = async (
  repositories: ProjectHistoryRepositories,
  clock: Clock,
  operation: ProjectWriteOperation,
  direction: OperationHistoryDirection,
): Promise<{ project: Project; cascaded: Project[] }> => {
  const expected = direction === 'undo' ? 'after' : 'before';
  const target = direction === 'undo' ? 'before' : 'after';
  const current = await repositories.projects.find(operation.projectId);
  const conflicts: UndoConflict[] = [];
  if (current === null) conflicts.push(conflict(operation.projectId, 'missing'));
  else {
    for (const change of operation.changes) {
      if (JSON.stringify(valueOf(current, change.field)) !== JSON.stringify(change[expected])) {
        conflicts.push(conflict(current.id, driftProblem(change.field), current.name));
        break;
      }
    }
  }

  let next: Project | undefined;
  let carried: CarriedShortcut[] = [];
  let groupWrites: Project[] = [];
  if (current !== null && conflicts.length === 0) {
    const draft: Record<string, unknown> = { ...current };
    for (const change of operation.changes) {
      const value = change[target];
      if (value === null) delete draft[change.field];
      else draft[change.field] = value;
    }
    next = draft as Project;

    // A formula without the value it needs is a state the forward service refuses to write.
    if (next.progressFormula === 'manual' && next.manualProgress === undefined) {
      conflicts.push(conflict(current.id, 'field-changed', current.name));
    }
    const reparenting = next.parentProjectId !== current.parentProjectId && next.parentProjectId !== undefined;
    const reactivating = current.status === 'archived' && next.status !== 'archived';
    if ((reparenting || reactivating) && next.parentProjectId !== undefined) {
      conflicts.push(...(await parentConflicts(repositories, current, next.parentProjectId, true)));
    }
    if (reparenting && conflicts.length === 0) {
      carried = await shortcutsCarriedAcrossRoots(repositories, current, next.parentProjectId!);
      conflicts.push(...crossRootShortcutConflicts(carried));
    }
    if (operation.type !== 'project.update') {
      const all = await repositories.projects.list({ workspaceId: current.workspaceId });
      const plan = (operation.type === 'project.archive') === (direction === 'undo') ? planBringBack : planTakeDown;
      const planned = plan(all, current, operation.workstreams ?? []);
      conflicts.push(...planned.conflicts);
      groupWrites = planned.writes;
    }
  }

  refuse(direction, operation, current === null ? `project [${operation.projectId}]` : `"${current.name}"`, conflicts, carried);
  if (current === null || next === undefined) throw new EntityNotFoundError('project', operation.projectId);

  const updatedAt = clock.now().toISOString();
  const written = ProjectSchema.parse({ ...next, updatedAt });
  await repositories.projects.update(written);
  const cascaded: Project[] = [];
  for (const write of groupWrites) {
    const workstream = ProjectSchema.parse({ ...write, updatedAt });
    await repositories.projects.update(workstream);
    cascaded.push(workstream);
  }
  return { project: written, cascaded };
};

const asResult = (operation: ProjectWriteOperation, outcome: 'restored' | 'reapplied', { project, cascaded }: { project: Project; cascaded: Project[] }) => ({
  operation: operation.type,
  outcome,
  project,
  ...(cascaded.length === 0 ? {} : { cascaded }),
});

/** Undo: the recorded `before` values, under the current tree's rules. */
export const revertProjectWrite = async (
  repositories: ProjectHistoryRepositories,
  clock: Clock,
  operation: ProjectWriteOperation,
): Promise<UndoResult> =>
  asResult(operation, 'restored', await writeProject(repositories, clock, operation, 'undo')) as UndoResult;

/** Redo: the recorded `after` values, under the same rules. */
export const reapplyProjectWrite = async (
  repositories: ProjectHistoryRepositories,
  clock: Clock,
  operation: ProjectWriteOperation,
): Promise<RedoResult> =>
  asResult(operation, 'reapplied', await writeProject(repositories, clock, operation, 'redo')) as RedoResult;
