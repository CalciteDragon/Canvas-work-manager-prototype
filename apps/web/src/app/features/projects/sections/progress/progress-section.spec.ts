import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ProjectSchema, ProjectSectionSchema } from '@cwm/contracts';
import { describe, expect, it, vi } from 'vitest';
import { GatewayError } from '../../../../core/gateway/gateway-error';
import { WORK_MANAGER_GATEWAY } from '../../../../core/gateway/work-manager-gateway';
import { FakeWorkManagerGateway } from '../../../../core/gateway/testing/fake-gateway';
import { ProgressSection } from './progress-section';
import { ProgressStore } from './progress-store';
import { SECTION_FRAME_NAME } from '../section-frame-name';

const section = ProjectSectionSchema.parse({ id: 'section-progress', projectId: 'project-a', pageId: 'page-project-a', type: 'progress', position: 0, columnSpan: 12, collapsed: false, config: {}, createdAt: '2026-08-30T07:00:00.000Z', updatedAt: '2026-08-30T07:00:00.000Z' });
const settle = async () => { for (let index = 0; index < 5; index += 1) await Promise.resolve(); };

describe('ProgressSection live invalidation', () => {
  it('observes project-data revision only', async () => {
    const gateway = new FakeWorkManagerGateway({ progress: { projectId: section.projectId, formula: 'count', percentage: 50, completed: 1, total: 2, explanation: 'half' } });
    TestBed.configureTestingModule({ providers: [ProgressStore, { provide: WORK_MANAGER_GATEWAY, useValue: gateway }] });
    const fixture = TestBed.createComponent(ProgressSection);
    fixture.componentRef.setInput('section', section); fixture.componentRef.setInput('onConfigChange', vi.fn()); fixture.componentRef.setInput('onProjectDataChange', vi.fn()); fixture.componentRef.setInput('projectDataRevision', 0); fixture.componentRef.setInput('projectHierarchyRevision', 0);
    fixture.detectChanges(); await fixture.whenStable(); await settle();
    const before = gateway.calls.filter(({ method }) => method === 'progress.get').length;
    fixture.componentRef.setInput('projectHierarchyRevision', 1); fixture.detectChanges(); await fixture.whenStable(); await settle();
    expect(gateway.calls.filter(({ method }) => method === 'progress.get')).toHaveLength(before);
    fixture.componentRef.setInput('projectDataRevision', 1); fixture.detectChanges(); await fixture.whenStable(); await settle();
    expect(gateway.calls.filter(({ method }) => method === 'progress.get')).toHaveLength(before + 1);
  });

  it('keeps two Progress views over different projects independent', async () => {
    const otherSection = ProjectSectionSchema.parse({ ...section, id: 'section-progress-b', projectId: 'project-b', pageId: 'page-project-b' });
    const get = vi.fn(async (projectId: typeof section.projectId) => ({
      projectId,
      formula: 'count' as const,
      percentage: projectId === section.projectId ? 25 : 75,
      completed: 1,
      total: 4,
      explanation: projectId === section.projectId ? 'first project' : 'second project',
    }));
    const gateway = new FakeWorkManagerGateway();
    Object.assign(gateway.progress, { get });
    TestBed.configureTestingModule({ providers: [ProgressStore, { provide: WORK_MANAGER_GATEWAY, useValue: gateway }] });

    const create = (value: typeof section) => {
      const fixture = TestBed.createComponent(ProgressSection);
      fixture.componentRef.setInput('section', value); fixture.componentRef.setInput('onConfigChange', vi.fn()); fixture.componentRef.setInput('onProjectDataChange', vi.fn()); fixture.componentRef.setInput('projectDataRevision', 0); fixture.componentRef.setInput('projectHierarchyRevision', 0);
      fixture.detectChanges();
      return fixture;
    };
    const firstSection = create(section);
    const secondSection = create(otherSection);
    await settle();
    expect(get).toHaveBeenCalledTimes(2);
    expect(get.mock.calls.map(([projectId]) => projectId)).toEqual([section.projectId, otherSection.projectId]);

    firstSection.componentRef.setInput('projectDataRevision', 1); firstSection.detectChanges();
    await settle();
    expect(get).toHaveBeenCalledTimes(3);
    expect(firstSection.componentInstance.store.result()?.projectId).toBe(section.projectId);
    expect(secondSection.componentInstance.store.result()?.projectId).toBe(otherSection.projectId);
    expect(secondSection.componentInstance.store.result()?.percentage).toBe(75);
  });

  it('keeps the result visible but hides formula controls in read-only mode', async () => {
    const gateway = new FakeWorkManagerGateway({ progress: { projectId: section.projectId, formula: 'count', percentage: 50, completed: 1, total: 2, explanation: 'half' } });
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: WORK_MANAGER_GATEWAY, useValue: gateway }] });
    const fixture = TestBed.createComponent(ProgressSection);
    fixture.componentRef.setInput('section', section);
    fixture.componentRef.setInput('onConfigChange', vi.fn());
    fixture.componentRef.setInput('onProjectDataChange', vi.fn());
    fixture.componentRef.setInput('projectDataRevision', 0);
    fixture.componentRef.setInput('projectHierarchyRevision', 0);
    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();
    await fixture.whenStable();
    await settle();
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.progress-section__summary')).not.toBeNull();
    expect(fixture.nativeElement.querySelector('.progress-section__controls')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-progress-change]')).toBeNull();
    const before = gateway.calls.filter(({ method }) => method === 'projects.update').length;
    await fixture.componentInstance.choose('weighted');
    expect(gateway.calls.filter(({ method }) => method === 'projects.update')).toHaveLength(before);
  });

  // Slice 72 (L5-004, W1-022): the bar is named from what its frame displays, never from the
  // frame's separate Rename tool, and is described by its own summary.
  const renderNamed = async (value: typeof section, frameName?: string) => {
    const gateway = new FakeWorkManagerGateway({ progress: { projectId: value.projectId, formula: 'count', percentage: 50, completed: 1, total: 2, explanation: 'half done' } });
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({
      providers: [
        { provide: WORK_MANAGER_GATEWAY, useValue: gateway },
        ...(frameName === undefined ? [] : [{ provide: SECTION_FRAME_NAME, useValue: signal(frameName) }]),
      ],
    });
    const create = async () => {
      const fixture = TestBed.createComponent(ProgressSection);
      fixture.componentRef.setInput('section', value); fixture.componentRef.setInput('onConfigChange', vi.fn()); fixture.componentRef.setInput('onProjectDataChange', vi.fn()); fixture.componentRef.setInput('projectDataRevision', 0); fixture.componentRef.setInput('projectHierarchyRevision', 0);
      fixture.detectChanges(); await fixture.whenStable(); await settle(); fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    };
    return { create };
  };
  const bar = (element: HTMLElement) => element.querySelector<HTMLElement>('[role="progressbar"]')!;

  it('names the bar from the frame name and describes it by its own summary', async () => {
    const element = await (await renderNamed(section, 'Launch readiness')).create();

    expect(bar(element).getAttribute('aria-label')).toBe('Launch readiness progress');
    const summary = element.querySelector(`#${bar(element).getAttribute('aria-describedby')}`);
    expect(summary?.textContent).toContain('half done');
  });

  it('falls back to the section name, and never doubles "progress" or reads "Rename"', async () => {
    const untitled = await (await renderNamed(section)).create();
    expect(bar(untitled).getAttribute('aria-label')).toBe('Progress');

    const titled = await (await renderNamed(ProjectSectionSchema.parse({ ...section, title: 'Q3 goals' }))).create();
    expect(bar(titled).getAttribute('aria-label')).toBe('Q3 goals progress');

    const shortcut = await (await renderNamed(section, 'Progress (Kitchen)')).create();
    expect(bar(shortcut).getAttribute('aria-label')).toBe('Progress (Kitchen)');
    for (const element of [untitled, titled, shortcut]) expect(bar(element).getAttribute('aria-label')).not.toContain('Rename');
  });

  it('gives two bars over the same source distinct described-by targets', async () => {
    const { create } = await renderNamed(section, 'Progress');
    const [first, second] = [await create(), await create()];

    expect(bar(first).getAttribute('aria-describedby')).toBeTruthy();
    expect(bar(first).getAttribute('aria-describedby')).not.toBe(bar(second).getAttribute('aria-describedby'));
  });
});


// Slice 85.2 R15 (L3-013, L1-011, L4-008): at rest one number and its measure; the formula is a
// setting reached through Change, an F2 choice group.
describe('ProgressSection measure and Change (Slice 85.2 R15)', () => {
  const renderAt = async (formula: 'count' | 'weighted' | 'manual', percentage = 57) => {
    const gateway = new FakeWorkManagerGateway({ progress: { projectId: section.projectId, formula, percentage, completed: 4, total: 7, explanation: '4 of 7 estimate points complete' }, projects: [ProjectSchema.parse({ id: 'project-a', workspaceId: 'workspace-demo', kind: 'root', name: 'Launch', status: 'active', projectLayoutMode: 'flow', createdAt: '2026-08-01T16:00:00.000Z', updatedAt: '2026-08-01T16:00:00.000Z' })] });
    TestBed.resetTestingModule();
    TestBed.configureTestingModule({ providers: [{ provide: WORK_MANAGER_GATEWAY, useValue: gateway }] });
    const fixture = TestBed.createComponent(ProgressSection);
    fixture.componentRef.setInput('section', section); fixture.componentRef.setInput('onConfigChange', vi.fn()); fixture.componentRef.setInput('onProjectDataChange', vi.fn()); fixture.componentRef.setInput('projectDataRevision', 0); fixture.componentRef.setInput('projectHierarchyRevision', 0);
    fixture.detectChanges(); await fixture.whenStable(); await settle(); fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const change = () => element.querySelector<HTMLButtonElement>('[data-progress-change]')!;
    const group = () => element.querySelector<HTMLElement>('[role="group"][aria-label="Progress formula"]');
    const open = async () => { change().click(); fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
    const press = async (name: string) => {
      [...group()!.querySelectorAll('button')].find((button) => button.textContent?.trim() === name)!.click();
      fixture.detectChanges(); await fixture.whenStable(); await settle(); fixture.detectChanges();
    };
    return { fixture, gateway, element, change, group, open, press };
  };

  it('shows one number and its measure at rest, with no field and no formula buttons', async () => {
    const { element, change, group } = await renderAt('weighted');
    expect(element.querySelector('.progress-section__summary strong')?.textContent?.trim()).toBe('57%');
    expect(element.querySelector('[data-progress-measure]')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('Measured by estimate points · Change');
    expect(change().getAttribute('aria-expanded')).toBe('false');
    expect(group()).toBeNull();
    expect(element.querySelector('input')).toBeNull();
    expect(element.querySelector('[aria-pressed]')).toBeNull();
    for (const [formula, words] of [['count', 'Measured by tasks done'], ['manual', 'Entered by hand']] as const) {
      const other = await renderAt(formula);
      expect(other.element.querySelector('[data-progress-measure]')?.textContent).toContain(words);
    }
  });

  it('Change discloses the choice group with the current formula pressed and checked', async () => {
    const { change, group, open } = await renderAt('weighted');
    await open();
    expect(change().getAttribute('aria-expanded')).toBe('true');
    expect(group()!.classList).toContain('choice-group');
    const buttons = [...group()!.querySelectorAll('button')];
    expect(buttons.map((button) => button.textContent?.trim())).toEqual(['Tasks done', 'Estimate points', 'Percentage']);
    expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual(['false', 'true', 'false']);
    expect(buttons.map((button) => button.querySelector('app-icon') !== null)).toEqual([false, true, false]);
  });

  it('writes Tasks done or Estimate points at once and closes, focus back on Change', async () => {
    const { gateway, element, change, group, open, press } = await renderAt('weighted');
    await open();
    await press('Tasks done');
    expect(gateway.calls.filter(({ method }) => method === 'projects.update').at(-1)?.argument).toEqual({ id: section.projectId, input: { progressFormula: 'count' } });
    expect(group()).toBeNull();
    expect(change().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(change());
    expect(element.querySelector('input')).toBeNull();
  });

  it('Percentage shows a field holding the current figure, with its own Save', async () => {
    const { gateway, element, group, open, press, fixture } = await renderAt('count');
    await open();
    await press('Percentage');
    expect([...group()!.querySelectorAll('button')].find((button) => button.textContent?.trim() === 'Percentage')?.getAttribute('aria-pressed')).toBe('true');
    expect(gateway.calls.filter(({ method }) => method === 'projects.update')).toHaveLength(0);
    const field = element.querySelector<HTMLInputElement>('[data-progress-manual]')!;
    expect(field.value).toBe('57');
    expect(field.labels?.[0]?.textContent?.replace(/\s+/g, ' ').trim()).toMatch(/^Percentage/);
    expect([field.min, field.max]).toEqual(['0', '100']);
    expect(element.querySelector('[data-progress-percent-unit]')?.textContent?.trim()).toBe('%');
    field.value = '40';
    element.querySelector<HTMLButtonElement>('[data-progress-manual-save]')!.click();
    fixture.detectChanges(); await fixture.whenStable(); await settle(); fixture.detectChanges();
    expect(gateway.calls.filter(({ method }) => method === 'projects.update').at(-1)?.argument).toEqual({ id: section.projectId, input: { progressFormula: 'manual', manualProgress: 40 } });
    expect(group()).toBeNull();
  });

  it('Escape closes the choice and returns focus to Change', async () => {
    const { change, group, open, fixture } = await renderAt('count');
    await open();
    group()!.querySelector('button')!.focus();
    group()!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges();
    expect(group()).toBeNull();
    expect(change().getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(change());
  });

  it('has no lone primary at rest or open (slice 77)', async () => {
    const { element, open } = await renderAt('count');
    expect(element.querySelector('.button--primary')).toBeNull();
    await open();
    expect(element.querySelector('.button--primary')).toBeNull();
  });
});

describe('ProgressSection failures (Slice 78)', () => {
  const progress = { projectId: section.projectId, formula: 'count' as const, percentage: 50, completed: 1, total: 2, explanation: 'half' };
  const projects = [ProjectSchema.parse({ id: 'project-a', workspaceId: 'workspace-demo', kind: 'root', name: 'Launch', status: 'active', projectLayoutMode: 'flow', createdAt: '2026-08-01T16:00:00.000Z', updatedAt: '2026-08-01T16:00:00.000Z' })];
  const render = async (options: ConstructorParameters<typeof FakeWorkManagerGateway>[0]) => {
    const gateway = new FakeWorkManagerGateway(options);
    TestBed.configureTestingModule({ providers: [{ provide: WORK_MANAGER_GATEWAY, useValue: gateway }] });
    const fixture = TestBed.createComponent(ProgressSection);
    fixture.componentRef.setInput('section', section); fixture.componentRef.setInput('onConfigChange', vi.fn()); fixture.componentRef.setInput('onProjectDataChange', vi.fn()); fixture.componentRef.setInput('projectDataRevision', 0); fixture.componentRef.setInput('projectHierarchyRevision', 0);
    fixture.detectChanges(); await fixture.whenStable(); await settle(); fixture.detectChanges();
    return { fixture, gateway, element: fixture.nativeElement as HTMLElement };
  };

  it('shows a failed read with Try again in place of the result, and re-reads', async () => {
    const { fixture, gateway, element } = await render({ failWith: new GatewayError('unreachable', 0, 'host down') });
    expect(element.querySelector('[data-progress-error] [data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t reach your workspace, so progress didn’t load.');
    expect(element.querySelector('.progress-section__summary')).toBeNull();
    const before = gateway.calls.filter(({ method }) => method === 'progress.get').length;
    element.querySelector<HTMLButtonElement>('[data-progress-error] [data-recovery="try-again"]')!.click();
    await fixture.whenStable();
    expect(gateway.calls.filter(({ method }) => method === 'progress.get')).toHaveLength(before + 1);
  });

  it('keeps the result and controls under a formula write failure, its reason under Details', async () => {
    const options: ConstructorParameters<typeof FakeWorkManagerGateway>[0] = { progress, projects };
    const { fixture, element } = await render(options);
    options.failOn = { 'projects.update': new GatewayError('internal_error', 500, 'update refused') };
    await fixture.componentInstance.choose('weighted'); fixture.detectChanges();

    expect(element.querySelector('[data-progress-write-error] [data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t change how progress is measured. Try again.');
    expect(element.querySelector('[data-progress-write-error] details')?.textContent).toContain('update refused');
    expect(element.querySelector('.progress-section__summary')).not.toBeNull();
    expect(element.querySelector('[data-progress-change]')).not.toBeNull();
  });

  it('says a failed re-read after a write politely, with Try again, keeping the result and controls', async () => {
    const options: ConstructorParameters<typeof FakeWorkManagerGateway>[0] = { progress, projects };
    const { fixture, element } = await render(options);
    options.failOn = { 'progress.get': new GatewayError('unreachable', 0, 'refresh failed') };
    await fixture.componentInstance.choose('weighted'); fixture.detectChanges();

    const status = element.querySelector('[data-progress-status]')!;
    expect(status.getAttribute('role')).toBe('status');
    expect(status.querySelector('[data-progress-stale] [data-failure-sentence]')?.textContent?.trim()).toBe('This progress may be out of date.');
    expect(status.querySelector('[data-progress-stale] [data-recovery="try-again"]')).not.toBeNull();
    expect(element.textContent).not.toContain('Couldn’t load');
    expect(element.querySelector('.progress-section__summary')).not.toBeNull();
    expect(element.querySelector('[data-progress-change]')).not.toBeNull();

    status.querySelector<HTMLButtonElement>('[data-recovery="try-again"]')!.click();
    await fixture.whenStable(); await settle(); fixture.detectChanges();
    expect(element.querySelector('[data-progress-stale]')).not.toBeNull();
    expect(element.querySelector('[data-progress-change]')).not.toBeNull();
  });
});
