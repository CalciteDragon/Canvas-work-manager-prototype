import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ProjectSectionSchema, type ProjectSection, type TimelineResult } from '@cwm/contracts';
import { describe, expect, it, vi } from 'vitest';
import { GatewayError } from '../../../../core/gateway/gateway-error';
import { WORK_MANAGER_GATEWAY } from '../../../../core/gateway/work-manager-gateway';
import { FakeWorkManagerGateway } from '../../../../core/gateway/testing/fake-gateway';
import { TimelineSection } from './timeline-section';
import { TimelineStore } from './timeline-store';

const AT = '2026-08-27T16:00:00.000Z';

const section = (): ProjectSection =>
  ProjectSectionSchema.parse({
    id: 'section-timeline',
    projectId: 'project-a',
    pageId: 'page-project-a',
    type: 'timeline',
    position: 0,
    columnSpan: 12,
    collapsed: false,
    config: {},
    createdAt: AT,
    updatedAt: AT,
  });

const timeline: TimelineResult = {
  projectId: section().projectId,
  items: [
    { id: 'project-a', kind: 'project', title: 'Launch', startDate: '2026-09-01', endDate: '2026-09-30', status: 'active', link: { projectId: section().projectId, pageKind: 'home' } },
    { id: 'sub-a', kind: 'sub-project', title: 'Research', startDate: '2026-09-08', endDate: '2026-09-08', status: 'active', link: { projectId: section().projectId, pageKind: 'work' } },
    { id: 'task-a', kind: 'task', title: 'Prototype', startDate: '2026-09-10', endDate: '2026-09-14', status: 'doing', invalidRange: true, link: { projectId: section().projectId, pageKind: 'home', sectionId: section().id } },
    { id: 'milestone-a', kind: 'milestone', title: 'Review', startDate: '2026-09-20', endDate: '2026-09-20' },
  ],
};
const settle = async () => { for (let index = 0; index < 5; index += 1) await Promise.resolve(); };

const render = async (options: ConstructorParameters<typeof FakeWorkManagerGateway>[0] = { timeline }) => {
  const gateway = new FakeWorkManagerGateway(options);
  TestBed.configureTestingModule({
    providers: [provideRouter([]), TimelineStore, { provide: WORK_MANAGER_GATEWAY, useValue: gateway }],
  });
  const fixture = TestBed.createComponent(TimelineSection);
  const onConfigChange = vi.fn();
  const onProjectDataChange = vi.fn();
  fixture.componentRef.setInput('section', section());
  fixture.componentRef.setInput('onConfigChange', onConfigChange);
  fixture.componentRef.setInput('onProjectDataChange', onProjectDataChange);
  fixture.componentRef.setInput('projectDataRevision', 0);
  fixture.componentRef.setInput('projectHierarchyRevision', 0);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, gateway, onConfigChange, onProjectDataChange };
};

const query = (fixture: Awaited<ReturnType<typeof render>>['fixture'], selector: string) =>
  fixture.nativeElement.querySelector(selector) as HTMLElement | null;

describe('TimelineSection (§38)', () => {
  it('loads its project and renders every derived kind with dense marker/range and status labels', async () => {
    const { fixture, gateway, onConfigChange, onProjectDataChange } = await render();

    expect(gateway.argumentTo('timeline.get')).toBe('project-a');
    expect(fixture.nativeElement.querySelectorAll('[data-timeline-row]')).toHaveLength(4);
    expect(fixture.nativeElement.textContent).toContain('Project');
    expect(fixture.nativeElement.textContent).toContain('Workstream');
    expect(fixture.nativeElement.textContent).toContain('Task');
    expect(fixture.nativeElement.textContent).toContain('Milestone');
    expect(fixture.nativeElement.querySelectorAll('[data-timeline-range]')).toHaveLength(2);
    // Slice 84 R3.2: dates in words.
    expect([...fixture.nativeElement.querySelectorAll('.timeline__date')].map((e: Element) => e.textContent?.trim()))
      .toEqual(['1 Sep → 30 Sep 2026', '8 Sep 2026', '10 Sep → 14 Sep 2026', '20 Sep 2026']);
    expect(fixture.nativeElement.querySelectorAll('[data-timeline-marker]')).toHaveLength(2);
    // Slice 84 R2.2: `doing` is no task status, so it prints nothing rather than the raw string.
    expect(fixture.nativeElement.textContent).not.toContain('doing');
    expect(onConfigChange).not.toHaveBeenCalled();
    expect(onProjectDataChange).not.toHaveBeenCalled();
  });

  it('says each row’s status in its kind’s words; an unknown one says nothing (Slice 84 R2.2)', async () => {
    const link = { projectId: section().projectId, pageKind: 'home' as const };
    const { fixture } = await render({ timeline: { projectId: section().projectId, items: [
      { id: 'project-a', kind: 'project', title: 'Launch', startDate: '2026-09-01', endDate: '2026-09-30', status: 'on_hold', link },
      { id: 'sub-a', kind: 'sub-project', title: 'Research', startDate: '2026-09-08', endDate: '2026-09-08', status: 'active', link: { ...link, pageKind: 'work' } },
      { id: 'task-a', kind: 'task', title: 'Prototype', startDate: '2026-09-10', endDate: '2026-09-14', status: 'in_progress', link: { ...link, sectionId: section().id } },
      { id: 'milestone-a', kind: 'milestone', title: 'Review', startDate: '2026-09-20', endDate: '2026-09-20', status: 'achieved' },
      { id: 'milestone-b', kind: 'milestone', title: 'Odd', startDate: '2026-09-21', endDate: '2026-09-21', status: 'in_progress' },
    ] } });
    const statuses = [...fixture.nativeElement.querySelectorAll('.timeline__status')].map((e: Element) => e.textContent?.trim());
    expect(statuses).toEqual(['On hold', 'Active', 'In progress', 'Achieved', '']);
    for (const row of fixture.nativeElement.querySelectorAll('[data-timeline-row]')) expect(row.textContent).not.toContain('_');
  });

  it('links task and workstream titles to their owner, keeps other rows static and shows reversed ranges inline', async () => {
    const { fixture } = await render();
    const taskRow = query(fixture, '[data-timeline-id="task-a"]')!;
    expect(taskRow.querySelector('a')?.getAttribute('href')).toBe('/projects/project-a/pages/home?task=task-a#section-section-timeline');
    expect(query(fixture, '[data-timeline-id="sub-a"] a')?.getAttribute('href')).toBe('/projects/project-a');
    for (const id of ['project-a', 'milestone-a']) {
      const row = query(fixture, `[data-timeline-id="${id}"]`)!;
      expect(row.classList.contains('object-row--static')).toBe(true);
      expect(row.querySelector('button, a')).toBeNull();
    }
    expect(query(fixture, '[data-timeline-invalid-range]')?.textContent).toContain('dates were reversed');
    expect(query(fixture, '[data-timeline-details], [aria-expanded], [aria-controls]')).toBeNull();
    expect(taskRow.querySelector('.object-row__title')).not.toBeNull();
  });

  it('keeps Preview inside its disclosure, while a read-only shortcut retains owner links', async () => {
    const { fixture } = await render();
    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();
    expect(query(fixture, '[data-timeline-row] a')).toBeNull();
    expect(query(fixture, '[data-timeline-invalid-range]')).not.toBeNull();
    fixture.componentRef.setInput('sourceLink', { route: ['/projects', 'project-a'], fragment: 'section-source' });
    fixture.detectChanges();
    expect(query(fixture, '[data-timeline-id="task-a"] a')?.getAttribute('href')).toBe('/projects/project-a/pages/home?task=task-a#section-section-timeline');
  });

  it('re-reads for both project-data and hierarchy revisions', async () => {
    const { fixture, gateway } = await render();
    const before = gateway.calls.filter(({ method }) => method === 'timeline.get').length;
    fixture.componentRef.setInput('projectDataRevision', 1); fixture.detectChanges(); await fixture.whenStable(); await settle();
    fixture.componentRef.setInput('projectHierarchyRevision', 1); fixture.detectChanges(); await fixture.whenStable(); await settle();
    expect(gateway.calls.filter(({ method }) => method === 'timeline.get')).toHaveLength(before + 2);
  });

  it('renders empty, loading, and error states without scheduling controls', async () => {
    const empty = await render({ timeline: { projectId: section().projectId, items: [] } });
    expect(query(empty.fixture, '[data-timeline-empty]')).not.toBeNull();
    expect(query(empty.fixture, '[data-scheduling-control]')).toBeNull();

    TestBed.resetTestingModule();
    const failed = await render({
      failWith: new GatewayError('unreachable', 0, 'timeline could not load'),
    });
    expect(query(failed.fixture, '[data-timeline-error]')?.textContent).toContain('timeline could not load');
    expect(query(failed.fixture, '[data-timeline-error] [data-failure-sentence]')?.textContent?.trim())
      .toBe('Couldn’t reach your workspace, so this timeline didn’t load.');
    expect(query(failed.fixture, '[data-timeline-empty]')).toBeNull();
    const reads = () => failed.gateway.calls.filter(({ method }) => method === 'timeline.get').length;
    const before = reads();
    query(failed.fixture, '[data-timeline-error] [data-recovery="try-again"]')!.click();
    await failed.fixture.whenStable();
    expect(reads()).toBe(before + 1);
  });
});
