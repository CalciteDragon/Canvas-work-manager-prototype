import { convertToParamMap, type ActivatedRouteSnapshot } from '@angular/router';
import type { ProjectId, SectionId } from '@cwm/contracts';
import { describe, expect, it } from 'vitest';
import type { ActiveSection, ProjectPlace } from './navigation-context';
import { workspacePath } from './workspace-path';

const ROOT = { id: 'project-home' as ProjectId, name: 'Home renovation', status: 'active' as const };
const KITCHEN = { id: 'project-kitchen' as ProjectId, name: 'Kitchen', status: 'active' as const };

const route = (params: Record<string, string>, title = 'Project'): ActivatedRouteSnapshot =>
  ({ paramMap: convertToParamMap(params), title, routeConfig: { path: 'projects/:projectId' } }) as unknown as ActivatedRouteSnapshot;

const place = (overrides: Partial<ProjectPlace> = {}): ProjectPlace => ({
  projectId: ROOT.id,
  status: 'ready',
  root: ROOT,
  ancestors: [],
  current: ROOT,
  pages: [{ kind: 'todos', label: 'Todos' }],
  currentKind: 'home',
  addBlockedReason: null,
  ...overrides,
});

const section = (projectId: ProjectId, name = 'Budget notes'): ActiveSection => ({ projectId, sectionId: 'section-budget' as SectionId, name });

// Calva chunk 1: the path ends at the section the person is working in.
describe('workspacePath — the active section', () => {
  it('ends a root’s first page at the active section, with the root as a link', () => {
    expect(workspacePath(route({ projectId: ROOT.id }), place(), section(ROOT.id))).toEqual([
      { label: 'Home renovation', link: ['/projects', ROOT.id] },
      { label: 'Budget notes', link: null },
    ]);
  });

  it('turns a named page into a link to itself before the section', () => {
    const todos = place({ currentKind: 'todos' });
    expect(workspacePath(route({ projectId: ROOT.id, pageKind: 'todos' }), todos, section(ROOT.id))).toEqual([
      { label: 'Home renovation', link: ['/projects', ROOT.id] },
      { label: 'Todos', link: ['/projects', ROOT.id, 'pages', 'todos'] },
      { label: 'Budget notes', link: null },
    ]);
  });

  it('turns a work item into a link to itself before the section', () => {
    const kitchen = place({ projectId: KITCHEN.id, ancestors: [ROOT], current: KITCHEN, currentKind: null });
    expect(workspacePath(route({ projectId: KITCHEN.id }), kitchen, section(KITCHEN.id))).toEqual([
      { label: 'Home renovation', link: ['/projects', ROOT.id] },
      { label: 'Kitchen', link: ['/projects', KITCHEN.id] },
      { label: 'Budget notes', link: null },
    ]);
  });

  it('ignores a section that belongs to another project', () => {
    expect(workspacePath(route({ projectId: ROOT.id }), place(), section(KITCHEN.id))).toEqual([{ label: 'Home renovation', link: null }]);
  });

  it('draws the path as before with no active section', () => {
    const kitchen = place({ projectId: KITCHEN.id, ancestors: [ROOT], current: KITCHEN, currentKind: null });
    expect(workspacePath(route({ projectId: KITCHEN.id }), kitchen, null)).toEqual([
      { label: 'Home renovation', link: ['/projects', ROOT.id] },
      { label: 'Kitchen', link: null },
    ]);
  });
});
