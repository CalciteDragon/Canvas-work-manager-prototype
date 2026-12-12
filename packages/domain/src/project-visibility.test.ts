import { PrototypeDocumentSchema, type Project, type ProjectId, type ProjectStatus } from '@cwm/contracts';
import { buildSeed } from '@cwm/prototype-data';
import { describe, expect, it } from 'vitest';
import { buildHarness } from '../test/test-support';
import { DomainRuleError } from './errors';
import { assertProjectWritable, findHighestWriteBlocker } from './project-visibility';

const AT = '2026-08-01T16:00:00.000Z';

const project = (id: string, status: ProjectStatus, parentProjectId?: string): Project =>
  PrototypeDocumentSchema.shape.projects.element.parse({
    id,
    workspaceId: 'workspace-1',
    ...(parentProjectId === undefined ? { kind: 'root' } : { kind: 'subproject', parentProjectId }),
    name: id,
    status,
    projectLayoutMode: 'flow',
    createdAt: AT,
    updatedAt: AT,
  });

const id = (value: string) => value as ProjectId;

/**
 * root(archived) → child(archived) → grandchild(archived), each in its own right. Work under an
 * archived project is archived itself: a live one there is an integrity failure (Slice 82.4).
 */
const archivedRootTree = (): Project[] => [
  project('root', 'archived'),
  project('child', 'archived', 'root'),
  project('grandchild', 'archived', 'child'),
];

/** root(active) → child(archived) → grandchild(archived). An archived *intermediate* ancestor. */
const archivedMiddleTree = (): Project[] => [
  project('root', 'active'),
  project('child', 'archived', 'root'),
  project('grandchild', 'archived', 'child'),
];

const repositoryOf = (projects: Project[]) => ({
  find: async (lookup: ProjectId) => projects.find(({ id: value }) => value === lookup) ?? null,
  list: async () => projects,
  insert: async () => undefined,
  update: async () => undefined,
  remove: async () => undefined,
});

describe('the freeze on a marked project (Slice 80, R5)', () => {
  it('a content write names the owner to restore; an unmarked archived project keeps today’s message', async () => {
    const harness = buildHarness(buildSeed('nested-projects'));
    await harness.projectWriteService.archive(harness.actor, 'project-kitchen' as ProjectId, { archiveWorkstreamIds: ['project-cabinets' as ProjectId] });

    await expect(assertProjectWritable(harness.projects, 'project-cabinets' as ProjectId)).rejects.toThrow('project "project-cabinets" was archived with "project-kitchen"; restore "project-kitchen" to bring it back');
    await expect(assertProjectWritable(harness.projects, 'project-kitchen' as ProjectId)).rejects.toThrow('project "project-kitchen" is archived; restore it first');
    await expect(assertProjectWritable(harness.projects, 'project-legacy' as ProjectId)).rejects.toThrow('project "project-legacy" is archived; restore it first');
  });
});

describe('assertProjectWritable', () => {
  it('allows a write to a live project in a live tree', async () => {
    await expect(
      assertProjectWritable(repositoryOf([project('root', 'active')]), id('root')),
    ).resolves.toBeUndefined();
  });

  it('refuses a write to an archived project, with the message the services already gave', async () => {
    await expect(
      assertProjectWritable(repositoryOf([project('root', 'archived')]), id('root')),
    ).rejects.toThrow(/project "root" is archived; restore it first/);
  });

  it('refuses a write under an archived ancestor on the project’s own status, which the invariant makes archived too', async () => {
    const failure = assertProjectWritable(repositoryOf(archivedMiddleTree()), id('grandchild'));

    await expect(failure).rejects.toBeInstanceOf(DomainRuleError);
    await expect(failure).rejects.toThrow(/project "grandchild" is archived; restore it first/);
  });

  it('stays quiet about a project it cannot find — that is the caller’s not-found to raise', async () => {
    await expect(assertProjectWritable(repositoryOf([]), id('gone'))).resolves.toBeUndefined();
  });
});

describe('findHighestWriteBlocker', () => {
  it('answers nothing for a live project in a live tree, or one it cannot find', async () => {
    await expect(findHighestWriteBlocker(repositoryOf([project('root', 'active')]), id('root'))).resolves.toBeUndefined();
    await expect(findHighestWriteBlocker(repositoryOf([]), id('gone'))).resolves.toBeUndefined();
  });

  it('names the project itself when only it is archived', async () => {
    await expect(findHighestWriteBlocker(repositoryOf([project('root', 'archived')]), id('root'))).resolves.toBe('root');
  });

  it('names the highest archived project in the chain', async () => {
    await expect(findHighestWriteBlocker(repositoryOf(archivedRootTree()), id('grandchild'))).resolves.toBe('root');
    await expect(findHighestWriteBlocker(repositoryOf(archivedMiddleTree()), id('grandchild'))).resolves.toBe('child');
  });

  it('terminates on a cyclic parent chain', async () => {
    const cyclic = [project('a', 'archived', 'b'), project('b', 'archived', 'a')];
    await expect(findHighestWriteBlocker(repositoryOf(cyclic), id('b'))).resolves.toBe('a');
  });
});
