import type { Project, ProjectId } from '@cwm/contracts';
import { describe, expect, it } from 'vitest';
import type { ProjectPlace } from '../navigation-context';
import type { ProjectTreeNode } from '../shell-store';
import { rootLevelOf, treePathOf } from './tree-model';

const AT = '2026-08-01T16:00:00.000Z';

const node = (id: string, name: string, children: ProjectTreeNode[] = []): ProjectTreeNode => ({
  project: { id, workspaceId: 'workspace-demo', name, status: 'active', projectLayoutMode: 'flow', createdAt: AT, updatedAt: AT } as unknown as Project,
  children,
});

const id = (value: string): ProjectId => value as ProjectId;
const ROOT = { id: id('project-home'), name: 'Home renovation', status: 'active' as const };

// Home renovation › Kitchen › Cabinets › Level 1; Garden beside Kitchen; Office is another root.
const TREE: ProjectTreeNode[] = [
  node('project-home', 'Home renovation', [
    node('project-kitchen', 'Kitchen', [node('project-cabinets', 'Cabinets', [node('project-level-1', 'Level 1')])]),
    node('project-garden', 'Garden'),
  ]),
  node('project-office', 'Office'),
];

const failed = (projectId: string, overrides: Partial<ProjectPlace> = {}): ProjectPlace => ({
  projectId: id(projectId),
  status: 'missing',
  missingReason: 'failed',
  root: null,
  ancestors: [],
  current: null,
  pages: [],
  currentKind: null,
  addBlockedReason: null,
  ...overrides,
});

/** A failed place the context kept from a ready Garden place in the same root. */
const keptFromGarden = (projectId: string): ProjectPlace => failed(projectId, {
  root: ROOT,
  ancestors: [ROOT],
  current: { id: id('project-garden'), name: 'Garden', status: 'active' },
  pages: [{ kind: 'todos', label: 'Todos' }],
});

const ids = (rows: readonly { id: ProjectId; children: readonly unknown[] }[]): string[] => rows.map((row) => row.id);

describe('treePathOf (Slice 85.2 R20)', () => {
  it('finds a nested project’s chain from its root', () => {
    expect(treePathOf(id('project-level-1'), TREE).map(({ id: value }) => value))
      .toEqual(['project-home', 'project-kitchen', 'project-cabinets', 'project-level-1']);
  });

  it('is empty for a project the tree does not list', () => {
    expect(treePathOf(id('project-elsewhere'), TREE)).toEqual([]);
  });
});

describe('rootLevelOf for a failed place (Slice 85.2 R20)', () => {
  it('after a ready place in the same root keeps the work, with the failed project current', () => {
    const level = rootLevelOf(keptFromGarden('project-kitchen'), TREE);

    expect(level).not.toBeNull();
    expect(level!.root.id).toBe('project-home');
    expect(ids(level!.work)).toEqual(['project-kitchen', 'project-garden']);
    expect(level!.currentWorkId).toBe('project-kitchen');
    expect(level!.currentPath).toEqual([]);
    expect(level!.rootCurrent).toBe(false);
  });

  it('with no earlier place draws the root row and the tree’s workstreams, no pages, the failed project current', () => {
    const level = rootLevelOf(failed('project-kitchen'), TREE);

    expect(level).not.toBeNull();
    expect(level!.root).toMatchObject({ id: 'project-home', name: 'Home renovation' });
    expect(ids(level!.work)).toEqual(['project-kitchen', 'project-garden']);
    expect(level!.currentWorkId).toBe('project-kitchen');
  });

  it('draws a failed Level 3 inside its parents, current, with its path', () => {
    const level = rootLevelOf(keptFromGarden('project-level-1'), TREE);

    expect(level!.currentWorkId).toBe('project-level-1');
    expect(level!.currentPath).toEqual(['project-kitchen', 'project-cabinets']);
    const kitchen = level!.work.find((row) => row.id === 'project-kitchen')!;
    expect(kitchen.children[0]!.children.map((row) => row.id)).toEqual(['project-level-1']);
  });

  it('for a failed project in another root draws that root from the tree, without the old pages', () => {
    const level = rootLevelOf(failed('project-office', { root: ROOT, pages: [{ kind: 'todos', label: 'Todos' }] }), TREE);

    expect(level!.root.id).toBe('project-office');
    expect(level!.currentWorkId).toBeNull();
  });

  it('is null for a failed project the tree does not list', () => {
    expect(rootLevelOf(keptFromGarden('project-elsewhere'), TREE)).toBeNull();
  });

  it('is null for a not-found or undone place', () => {
    expect(rootLevelOf(failed('project-kitchen', { missingReason: 'not-found' }), TREE)).toBeNull();
    expect(rootLevelOf(failed('project-kitchen', { missingReason: undefined }), TREE)).toBeNull();
    expect(rootLevelOf(failed('project-kitchen', { missingReason: 'creation-undone' }), TREE)).toBeNull();
  });

  it('a ready place’s path is its ancestors below the root', () => {
    const level = rootLevelOf({
      projectId: id('project-cabinets'),
      status: 'ready',
      root: ROOT,
      ancestors: [ROOT, { id: id('project-kitchen'), name: 'Kitchen', status: 'active' }],
      current: { id: id('project-cabinets'), name: 'Cabinets', status: 'active' },
      pages: [],
      currentKind: null,
      addBlockedReason: null,
    }, TREE);

    expect(level!.currentPath).toEqual(['project-kitchen']);
  });
});

it('keeps an archived named page distinct from work when it is absent from the live tree', () => {
  const current = { id: id('project-notes'), name: 'Notes', status: 'archived' as const, basePage: true as const };
  const level = rootLevelOf({
    projectId: current.id, status: 'ready', root: ROOT, ancestors: [ROOT], current,
    pages: [], currentKind: null, addBlockedReason: null,
  }, TREE);
  expect(level?.work.find(row => row.id === current.id)).toMatchObject({ basePage: true, archived: true });
});
