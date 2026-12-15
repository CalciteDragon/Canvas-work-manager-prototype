import { PrototypeDocumentSchema, SCHEMA_VERSION, type PrototypeDocument } from '@cwm/contracts';
import { describe, expect, it } from 'vitest';
import { DOCUMENT_REPAIR_RULES, repairDocument } from './document-repair';
import { InMemoryDataStore, JsonDataStore, unitOfWorkFor, type FileOperations } from './data-store';
import { DocumentIntegrityError } from './errors';
import { JsonProjectRepository } from './json-repositories';

type Stored = PrototypeDocument['projects'][number];

const at = '2026-08-26T10:00:00.000Z';
const completedAt = '2026-08-20T10:00:00.000Z';

const root = {
  id: 'project-root',
  workspaceId: 'workspace-1',
  kind: 'root',
  name: 'Root',
  status: 'active',
  projectLayoutMode: 'flow',
  createdAt: at,
  updatedAt: at,
};

const sub = (id: string, parentProjectId: string, more: Record<string, unknown> = {}) => ({
  ...root,
  id,
  kind: 'subproject',
  name: id,
  parentProjectId,
  ...more,
});

/**
 * Root (live) → Attic (archived in its own right) → Shelving (live, completed) → Drawer (on hold),
 * and Attic → Boxes (archived in its own right) → Crate (live). The shape the 82.3 seed held:
 * live work under an archived ancestor, which no write can produce since Slice 80.
 */
const documentWith = (projects: unknown[]): PrototypeDocument =>
  PrototypeDocumentSchema.parse({
    schemaVersion: SCHEMA_VERSION,
    users: [{ id: 'user-1', name: 'Owner', workspaceId: 'workspace-1', preferences: { theme: 'dark', dashboardWidgets: [] }, createdAt: at }],
    workspaces: [{ id: 'workspace-1', name: 'Workspace', ownerUserId: 'user-1', createdAt: at }],
    projects,
    projectPages: (projects as { id: string; kind: string }[]).map(({ id, kind }) => ({
      id: `page-${id}`,
      projectId: id,
      kind: kind === 'root' ? 'home' : 'work',
      enabled: true,
      createdAt: at,
      updatedAt: at,
    })),
    sectionShortcuts: [],
    sections: [],
    tasks: [],
    milestones: [],
    reflections: [],
    activityEvents: [],
    agentConnections: [],
    operationHistories: [],
    operationActions: [],
  });

const trapped = () =>
  documentWith([
    root,
    sub('project-attic', 'project-root', { status: 'archived' }),
    sub('project-shelving', 'project-attic', { status: 'completed', completedAt }),
    sub('project-drawer', 'project-shelving', { status: 'on_hold' }),
    sub('project-boxes', 'project-attic', { status: 'archived' }),
    sub('project-crate', 'project-boxes', { status: 'planning' }),
    sub('project-garden', 'project-root', { status: 'active' }),
  ]);

const named = (document: PrototypeDocument, id: string): Stored => document.projects.find((project) => project.id === id)!;

describe('repairDocument (Slice 82.3)', () => {
  it('lists its rules by id, the first being live work under an archived ancestor', () => {
    expect(DOCUMENT_REPAIR_RULES.map(({ id }) => id)).toEqual(['live-workstream-under-archived-ancestor']);
    expect(DOCUMENT_REPAIR_RULES.every(({ description }) => description.length > 0)).toBe(true);
  });

  it('archives the whole live subtree under the nearest archived, unmarked ancestor, each remembering its own state', () => {
    const { document, repairs } = repairDocument(trapped());

    expect(named(document, 'project-shelving')).toMatchObject({
      status: 'archived',
      archivedWithProject: { projectId: 'project-attic', status: 'completed', completedAt },
    });
    expect(named(document, 'project-shelving')).not.toHaveProperty('completedAt');
    expect(named(document, 'project-drawer')).toMatchObject({
      status: 'archived',
      archivedWithProject: { projectId: 'project-attic', status: 'on_hold' },
    });
    // Boxes is archived in its own right, so Crate came down with Boxes, not with the attic.
    expect(named(document, 'project-crate')).toMatchObject({
      status: 'archived',
      archivedWithProject: { projectId: 'project-boxes', status: 'planning' },
    });
    expect(repairs.map(({ id }) => id).sort()).toEqual(['project-crate', 'project-drawer', 'project-shelving']);
    expect(repairs.every(({ rule, collection }) => rule === 'live-workstream-under-archived-ancestor' && collection === 'projects')).toBe(true);
  });

  it('leaves everything else as it was, including the updated time', () => {
    const before = trapped();
    const { document } = repairDocument(before);

    for (const id of ['project-root', 'project-attic', 'project-boxes', 'project-garden']) {
      expect(named(document, id)).toEqual(named(before, id));
    }
    expect(named(document, 'project-shelving').updatedAt).toBe(at);
    expect({ ...document, projects: [] }).toEqual({ ...before, projects: [] });
  });

  it('owns a live workstream by the marked ancestor’s owner, never by the marked ancestor', () => {
    const { document } = repairDocument(
      documentWith([
        root,
        sub('project-owner', 'project-root', { status: 'archived' }),
        sub('project-mid', 'project-owner', { status: 'archived', archivedWithProject: { projectId: 'project-owner', status: 'active' } }),
        sub('project-late', 'project-mid', { status: 'active' }),
      ]),
    );

    expect(named(document, 'project-late').archivedWithProject).toEqual({ projectId: 'project-owner', status: 'active' });
    expect(() => new InMemoryDataStore(document)).not.toThrow();
  });

  it('does not change its input', () => {
    const before = trapped();
    const copy = structuredClone(before);
    repairDocument(before);
    expect(before).toEqual(copy);
  });

  it('is idempotent: a repaired document has nothing left to repair', () => {
    const once = repairDocument(trapped()).document;
    const twice = repairDocument(once);
    expect(twice.repairs).toEqual([]);
    expect(twice.document).toEqual(once);
  });

  it('returns a valid document unchanged and reports no repairs', () => {
    const valid = documentWith([root, sub('project-garden', 'project-root')]);
    expect(repairDocument(valid)).toEqual({ document: valid, repairs: [] });
  });

  it('leaves a live project that already carries a marker for the integrity check to refuse', () => {
    const malformed = documentWith([
      root,
      sub('project-owner', 'project-root', { status: 'archived' }),
      sub('project-leaf', 'project-owner', { status: 'active', archivedWithProject: { projectId: 'project-owner', status: 'active' } }),
    ]);
    expect(repairDocument(malformed).repairs).toEqual([]);
  });

  it('stops on a parent cycle rather than looping', () => {
    const cyclic = documentWith([
      root,
      sub('project-a', 'project-b', { status: 'archived' }),
      sub('project-b', 'project-a'),
    ]);
    const { document } = repairDocument(cyclic);
    expect(named(document, 'project-b')).toMatchObject({ status: 'archived', archivedWithProject: { projectId: 'project-a' } });
  });
});

describe('repair on load (Slice 82.3)', () => {
  it('a store loads a trapped document repaired, and it passes the integrity check', () => {
    const store = new InMemoryDataStore(trapped());
    expect(named(store.snapshot(), 'project-shelving')).toMatchObject({
      status: 'archived',
      archivedWithProject: { projectId: 'project-attic', status: 'completed', completedAt },
    });
  });

  it('a seed swap is repaired the same way', async () => {
    const store = new InMemoryDataStore(documentWith([root]));
    await unitOfWorkFor(store).run(() => store.replaceActiveDocument(trapped()));
    expect(named(store.snapshot(), 'project-drawer').status).toBe('archived');
  });

  it('a JSON file is repaired in memory and not written back until the next write', async () => {
    const written: string[] = [];
    const files: FileOperations = {
      readFile: async () => JSON.stringify(trapped()),
      writeFile: async (_path, data) => {
        written.push(data);
      },
      rename: async () => undefined,
    };
    const store = await JsonDataStore.load('data.json', files);

    expect(named(store.snapshot(), 'project-shelving').status).toBe('archived');
    expect(written).toEqual([]);

    await unitOfWorkFor(store).run(() => undefined);
    expect(named(PrototypeDocumentSchema.parse(JSON.parse(written[0]!)), 'project-shelving').status).toBe('archived');
  });

  it('a commit is not repaired: one that leaves live work under an archived project is refused, and nothing is stored (Slice 82.4)', async () => {
    const store = new InMemoryDataStore(documentWith([root, sub('project-attic', 'project-root'), sub('project-shelving', 'project-attic')]));
    const projects = new JsonProjectRepository(store);
    const before = store.snapshot();

    const commit = unitOfWorkFor(store).run(async () => {
      const attic = (await projects.find('project-attic' as Stored['id']))!;
      await projects.update({ ...attic, status: 'archived' } as Stored);
    });
    await expect(commit).rejects.toThrow(new DocumentIntegrityError('project "project-shelving" is live under archived project "project-attic"'));
    expect(store.snapshot()).toEqual(before);
    expect(named(store.snapshot(), 'project-shelving').status).toBe('active');
  });

  it('a document that is still invalid after repair is refused', () => {
    const malformed = documentWith([
      root,
      sub('project-owner', 'project-root', { status: 'archived' }),
      sub('project-leaf', 'project-owner', { status: 'active', archivedWithProject: { projectId: 'project-owner', status: 'active' } }),
    ]);
    expect(() => new InMemoryDataStore(malformed)).toThrow(DocumentIntegrityError);
  });
});
