import type { Project, PrototypeDocument } from '@cwm/contracts';

/** One record a repair rule changed, and why, in words a log line or a test can read. */
export interface DocumentRepair {
  /** The `DocumentRepairRule.id` that changed it. */
  rule: string;
  collection: 'projects';
  id: string;
  summary: string;
}

export interface DocumentRepairResult {
  document: PrototypeDocument;
  repairs: DocumentRepair[];
}

/**
 * One known invalid-but-recoverable state, and the valid state it becomes.
 *
 * A rule is **pure** (it never changes its input; an untouched document comes back as the same
 * object) and **idempotent** (its own output has nothing left for it to repair). It may assume the
 * document parsed against `PrototypeDocumentSchema`, and nothing else: the integrity check runs
 * after every rule, so a rule must not hide a state that check exists to refuse.
 */
export interface DocumentRepairRule {
  readonly id: string;
  /** What it finds and what it leaves, for the reader of the rule list. */
  readonly description: string;
  readonly repair: (document: PrototypeDocument) => DocumentRepairResult;
}

/** A workstream as its owner's group archive leaves it: as `markArchivedWith` in the domain writes it. */
const markArchivedWith = (project: Project, ownerId: Project['id']): Project => {
  const { completedAt, ...rest } = project;
  return {
    ...rest,
    status: 'archived',
    archivedWithProject: { projectId: ownerId, status: project.status, ...(completedAt === undefined ? {} : { completedAt }) },
  } as Project;
};

/**
 * The nearest ancestor that is archived and unmarked: the project a Slice 80 cascade would have
 * named as owner. A marked ancestor is passed over, because its owner is further up and the
 * integrity check requires a marker to name that owner, never an intermediate parent. Read from
 * the document as it arrived, so the answer does not depend on the order records are repaired.
 */
const archivedOwnerOf = (projects: ReadonlyMap<string, Project>, project: Project): Project | undefined => {
  const seen = new Set<string>([project.id]);
  let parentId = project.parentProjectId;
  while (parentId !== undefined && !seen.has(parentId)) {
    seen.add(parentId);
    const parent = projects.get(parentId);
    if (parent === undefined) return undefined;
    if (parent.status === 'archived' && parent.archivedWithProject === undefined) return parent;
    parentId = parent.parentProjectId;
  }
  return undefined;
};

const STATUS_WORDS: Record<Project['status'], string> = {
  planning: 'Planning',
  active: 'Active',
  on_hold: 'On hold',
  completed: 'Completed',
  archived: 'Archived',
};

/**
 * **Live work under an archived ancestor comes down with it** (Slice 82.3). Since Slice 80 no write
 * produces this state (the group archive takes the whole live subtree), but a seed or an older
 * document can hold it. Since Slice 82.4 the integrity check refuses it, so the domain's reads and
 * write guards never meet it; this rule is what lets such a document still load.
 * Each such workstream is archived and marked with its owner exactly as the cascade marks it,
 * remembering its own status and completion time, so restoring the owner brings it back as it was.
 * A live project that already carries a marker is malformed in another way and is left for the
 * integrity check to refuse.
 */
export const liveWorkstreamUnderArchivedAncestor: DocumentRepairRule = {
  id: 'live-workstream-under-archived-ancestor',
  description:
    'A live workstream under an archived project is archived with the nearest archived, unmarked ancestor, ' +
    'keeping its own status and completion time for that project’s restore.',
  repair: (document) => {
    const byId = new Map(document.projects.map((project) => [project.id as string, project]));
    const repairs: DocumentRepair[] = [];
    const projects = document.projects.map((project) => {
      if (project.status === 'archived' || project.archivedWithProject !== undefined) return project;
      const owner = archivedOwnerOf(byId, project);
      if (owner === undefined) return project;
      repairs.push({
        rule: liveWorkstreamUnderArchivedAncestor.id,
        collection: 'projects',
        id: project.id,
        summary: `"${project.name}" was ${STATUS_WORDS[project.status]} under archived "${owner.name}"; archived with it`,
      });
      return markArchivedWith(project, owner.id);
    });
    return repairs.length === 0 ? { document, repairs } : { document: { ...document, projects }, repairs };
  },
};

/**
 * **The repair rules, in the order they run.** Add a rule here when a state the product can no
 * longer produce still arrives in documents and has one obviously right valid form; a state with
 * no single right answer stays an integrity failure with a reset hint. A state a rule repairs is
 * also one `validateDocumentIntegrity` refuses (Slice 82.4): the repair lets old documents load,
 * and the check keeps every commit from producing it, so no read or guard has to handle it.
 */
export const DOCUMENT_REPAIR_RULES: readonly DocumentRepairRule[] = [liveWorkstreamUnderArchivedAncestor];

/**
 * Bring a just-loaded document into a valid state where a rule knows how (Slice 82.3,
 * [decision](../../../docs/decisions/2026-12-invalid-states-are-repaired-on-load.md)). Pure and
 * idempotent; runs each rule once, in order, over the previous rule's output.
 */
export const repairDocument = (
  document: PrototypeDocument,
  rules: readonly DocumentRepairRule[] = DOCUMENT_REPAIR_RULES,
): DocumentRepairResult =>
  rules.reduce<DocumentRepairResult>(
    (result, rule) => {
      const next = rule.repair(result.document);
      return { document: next.document, repairs: [...result.repairs, ...next.repairs] };
    },
    { document, repairs: [] },
  );
