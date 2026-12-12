import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import type { DashboardProject, DashboardResult, DashboardWidget } from '@cwm/contracts';
import { describe, expect, it } from 'vitest';
import { ActiveProjectsWidget } from './active-projects-widget';

const project = (overrides: Partial<DashboardProject>): DashboardProject => ({
  id: 'project-launch', name: 'Website launch', breadcrumb: [], status: 'active', targetDate: '2026-09-30',
  openTasks: 2, completedTasks: 1, formula: 'count', percentage: 33, daysToTarget: 4, ...overrides,
} as DashboardProject);

const render = async (projects: DashboardProject[]) => {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(ActiveProjectsWidget);
  fixture.componentRef.setInput('widget', { id: 'w', type: 'active_projects' } as unknown as DashboardWidget);
  fixture.componentRef.setInput('dashboard', { activeProjects: projects } as unknown as DashboardResult);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
};

describe('ActiveProjectsWidget (§24)', () => {
  it('says a workstream row is a workstream in its path; a root has no context line (Slice 84 R4.3)', async () => {
    const element = await render([
      project({}),
      project({ id: 'project-launch-comms' as DashboardProject['id'], name: 'Launch communications', breadcrumb: ['Website launch'] }),
      project({ id: 'project-cabinets' as DashboardProject['id'], name: 'Cabinets', breadcrumb: ['Home renovation', 'Kitchen'] }),
    ]);
    const rows = [...element.querySelectorAll('[data-widget-project]')];
    expect(rows[0]!.querySelector('.object-row__context')).toBeNull();
    expect(rows[1]!.querySelector('.object-row__context')?.textContent?.trim()).toBe('Workstream in Website launch');
    expect(rows[2]!.querySelector('.object-row__context')?.textContent?.trim()).toBe('Workstream in Home renovation / Kitchen');
  });

  it('quotes each project’s own figure, naming the measure unless it counts tasks (Slice 85.2 R14)', async () => {
    const element = await render([
      project({}),
      project({ id: 'project-weighted' as DashboardProject['id'], formula: 'weighted', percentage: 20, openTasks: 1 }),
      project({ id: 'project-manual' as DashboardProject['id'], formula: 'manual', percentage: 50, daysToTarget: null }),
      project({ id: 'project-empty' as DashboardProject['id'], formula: 'weighted', percentage: null, openTasks: 0, completedTasks: 0 }),
    ]);
    const meta = [...element.querySelectorAll('[data-widget-project] .object-row__meta')].map((node) => node.textContent?.replace(/\s+/g, ' ').trim());
    expect(meta).toEqual([
      '33% · 2 open · in 4 days',
      '20% · by estimate points · 1 open · in 4 days',
      '50% · entered by hand · 2 open · No target date',
      '0 open · in 4 days',
    ]);
  });
});
