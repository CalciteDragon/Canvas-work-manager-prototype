import { TestBed } from '@angular/core/testing';
import {
  ProjectSectionSchema,
  ReflectionSchema,
  type ProjectSection,
  type Reflection,
  type SectionConfig,
} from '@cwm/contracts';
import { describe, expect, it, vi } from 'vitest';
import { GatewayError } from '../../../../core/gateway/gateway-error';
import { WORK_MANAGER_GATEWAY } from '../../../../core/gateway/work-manager-gateway';
import { FakeWorkManagerGateway } from '../../../../core/gateway/testing/fake-gateway';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { ProjectJournalResultSchema, ProjectPageSchema } from '@cwm/contracts';
import { ProjectWorkspaceStore } from '../../project-workspace-store';
import { ReflectionsSection } from './reflections-section';

const section = (): ProjectSection =>
  ProjectSectionSchema.parse({
    id: 'section-reflections',
    projectId: 'project-a',
    pageId: 'page-project-a',
    type: 'reflections',
    position: 0,
    columnSpan: 12,
    collapsed: false,
    config: {},
    createdAt: '2026-08-20T16:00:00.000Z',
    updatedAt: '2026-08-20T16:00:00.000Z',
  });

const reflection = (overrides: Record<string, unknown> = {}): Reflection =>
  ReflectionSchema.parse({
    id: 'reflection-a',
    projectId: 'project-a',
    sectionId: 'section-reflections',
    title: 'Retrospective',
    body: 'We simplified the flow.',
    prompt: 'What went well?',
    createdAt: '2026-08-26T16:00:00.000Z',
    updatedAt: '2026-08-27T16:00:00.000Z',
    ...overrides,
  });

const render = async (
  gateway = new FakeWorkManagerGateway({ reflections: [reflection()] }),
  readOnly = false,
) => {
  TestBed.configureTestingModule({
    providers: [{ provide: WORK_MANAGER_GATEWAY, useValue: gateway }],
  });
  const onConfigChange = vi.fn<(config: SectionConfig) => void>();
  const onProjectDataChange = vi.fn<() => void>();
  const fixture = TestBed.createComponent(ReflectionsSection);
  fixture.componentRef.setInput('section', section());
  fixture.componentRef.setInput('onConfigChange', onConfigChange);
  fixture.componentRef.setInput('onProjectDataChange', onProjectDataChange);
  fixture.componentRef.setInput('projectDataRevision', 0);
  fixture.componentRef.setInput('projectHierarchyRevision', 0);
  fixture.componentRef.setInput('readOnly', readOnly);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, gateway, onConfigChange, onProjectDataChange };
};

const query = (fixture: Awaited<ReturnType<typeof render>>['fixture'], selector: string) =>
  fixture.nativeElement.querySelector(selector) as HTMLElement | null;

describe('ReflectionsSection (§36)', () => {
  it('offers the exact optional prompts and renders chronology with created/updated timestamps', async () => {
    const older = reflection({
      id: 'reflection-old',
      title: undefined,
      prompt: undefined,
      createdAt: '2026-08-24T16:00:00.000Z',
      updatedAt: '2026-08-24T16:00:00.000Z',
    });
    const { fixture } = await render(new FakeWorkManagerGateway({ reflections: [reflection(), older] }));

    const options = [...fixture.nativeElement.querySelectorAll('[data-reflection-prompt] option')].map(
      (option: HTMLOptionElement) => option.textContent?.trim(),
    );
    expect(options).toEqual([
      'No prompt',
      'What changed?',
      'What went well?',
      "What's blocked?",
      'What should happen next?',
    ]);
    const entries = fixture.nativeElement.querySelectorAll('[data-reflection-entry]');
    expect(entries).toHaveLength(2);
    expect(entries[0].textContent).toContain('Retrospective');
    expect(entries[0].querySelector('[data-reflection-created]')?.getAttribute('datetime')).toBe(
      '2026-08-26T16:00:00.000Z',
    );
    expect(entries[0].querySelector('[data-reflection-updated]')?.getAttribute('datetime')).toBe(
      '2026-08-27T16:00:00.000Z',
    );
    // Slice 84 R3.2: written and edited times in words, the ISO kept in datetime.
    expect(entries[0].querySelector('[data-reflection-created]')?.textContent?.trim()).toBe('26 Aug 2026, 16:00');
    expect(entries[0].querySelector('[data-reflection-updated]')?.textContent?.trim()).toBe('27 Aug 2026, 16:00');
    expect(entries[1].querySelector('[data-reflection-updated]')).toBeNull();
  });

  it('creates a prompted titled reflection, clears the composer, and never refreshes project progress', async () => {
    const { fixture, gateway, onConfigChange, onProjectDataChange } = await render(
      new FakeWorkManagerGateway({ reflections: [] }),
    );
    const title = query(fixture, '[data-reflection-title]') as HTMLInputElement;
    const body = query(fixture, '[data-reflection-body]') as HTMLTextAreaElement;
    const prompt = query(fixture, '[data-reflection-prompt]') as HTMLSelectElement;
    title.value = '  Weekly note  ';
    body.value = '  Momentum improved.  ';
    prompt.value = 'What changed?';

    query(fixture, '[data-reflection-create]')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();

    expect(gateway.argumentTo('reflections.create')).toEqual({
      projectId: 'project-a',
      sectionId: section().id,
      title: 'Weekly note',
      body: 'Momentum improved.',
      prompt: 'What changed?',
    });
    expect(title.value).toBe('');
    expect(body.value).toBe('');
    expect(prompt.value).toBe('');
    expect(onConfigChange).not.toHaveBeenCalled();
    expect(onProjectDataChange).toHaveBeenCalledOnce();
  });

  it('keeps the journal readable while hiding its composer and edit controls', async () => {
    const { fixture, gateway } = await render(undefined, true);

    expect(query(fixture, '[data-reflection-entry]')).not.toBeNull();
    expect(query(fixture, '[data-reflection-create]')).toBeNull();
    expect(query(fixture, '[data-reflection-edit]')).toBeNull();
    expect(gateway.calls.filter(({ method }) => method === 'reflections.list').length).toBeGreaterThan(0);
  });

  it('marks a linked reflection without resolving or exposing its subject', async () => {
    const { fixture, gateway } = await render(
      new FakeWorkManagerGateway({
        reflections: [reflection({ subject: { kind: 'task', id: 'task-completed' } })],
      }),
    );

    expect(query(fixture, '[data-reflection-subject-linked]')?.textContent).toContain('About completed work');
    expect(fixture.nativeElement.textContent).not.toContain('task-completed');
    expect(gateway.calls.map(({ method }) => method)).not.toContain('tasks.get');
    expect(gateway.calls.map(({ method }) => method)).not.toContain('journal.get');
  });

  it('re-reads on data revision but ignores hierarchy-only revision', async () => {
    const { fixture, gateway } = await render();
    const before = gateway.calls.filter(({ method }) => method === 'reflections.list').length;
    fixture.componentRef.setInput('projectHierarchyRevision', 1); fixture.detectChanges(); await fixture.whenStable();
    expect(gateway.calls.filter(({ method }) => method === 'reflections.list')).toHaveLength(before);
    fixture.componentRef.setInput('projectDataRevision', 1); fixture.detectChanges(); await fixture.whenStable();
    expect(gateway.calls.filter(({ method }) => method === 'reflections.list')).toHaveLength(before + 1);
  });

  it('supports edit, cancel, and save for title and body', async () => {
    const { fixture, gateway } = await render();

    query(fixture, '[data-reflection-edit]')!.click();
    fixture.detectChanges();
    expect(query(fixture, '[data-reflection-edit-form]')).not.toBeNull();
    query(fixture, '[data-reflection-cancel]')!.click();
    fixture.detectChanges();
    expect(query(fixture, '[data-reflection-edit-form]')).toBeNull();

    query(fixture, '[data-reflection-edit]')!.click();
    fixture.detectChanges();
    const title = query(fixture, '[data-reflection-edit-title]') as HTMLInputElement;
    const body = query(fixture, '[data-reflection-edit-body]') as HTMLTextAreaElement;
    title.value = '  Revised title  ';
    body.value = '  Revised body  ';
    query(fixture, '[data-reflection-edit-form]')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(gateway.argumentTo('reflections.update')).toEqual({
      id: 'reflection-a',
      input: { title: 'Revised title', body: 'Revised body' },
    });
    expect(query(fixture, '[data-reflection-edit-form]')).toBeNull();
    expect(query(fixture, '[data-reflection-entry]')?.textContent).toContain('Revised body');
  });

  it('shows an edit failure beside the edit form, never in the read banner (Slice 78)', async () => {
    const { fixture } = await render(new FakeWorkManagerGateway({
      reflections: [reflection()],
      failOn: { 'reflections.update': new GatewayError('internal_error', 500, 'save broke') },
    }));
    query(fixture, '[data-reflection-edit]')!.click();
    fixture.detectChanges();
    query(fixture, '[data-reflection-edit-form]')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(query(fixture, '[data-reflection-edit-form] [data-reflection-edit-error] [data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t save your changes to this reflection. Try again.');
    expect(query(fixture, '[data-reflection-edit-form] [data-reflection-edit-error] details')?.textContent).toContain('save broke');
    expect(query(fixture, '[data-reflections-error]')).toBeNull();
    query(fixture, '[data-reflection-cancel]')!.click();
    fixture.detectChanges();
    expect(query(fixture, '[data-reflection-edit-error]')).toBeNull();
  });

  it('renders empty, pending, and failure states visibly', async () => {
    const empty = await render(new FakeWorkManagerGateway({ reflections: [] }));
    expect(query(empty.fixture, '[data-reflections-empty]')).not.toBeNull();

    TestBed.resetTestingModule();
    const failed = await render(
      new FakeWorkManagerGateway({
        failWith: new GatewayError('unreachable', 0, 'could not load reflections'),
      }),
    );
    expect(query(failed.fixture, '[data-reflections-error]')?.textContent).toContain(
      'could not load reflections',
    );
    expect(query(failed.fixture, '[data-reflections-error] [data-failure-sentence]')?.textContent?.trim()).toBe(
      'Couldn’t reach your workspace, so this journal didn’t load.',
    );
    expect(query(failed.fixture, '[data-reflections-pending]')).toBeNull();
    expect(query(failed.fixture, '[data-reflections-empty]')).toBeNull();
  });

  it('keeps the composer enabled under a failed read, re-reads on Try again, and shows a create failure on the composer (Slice 78)', async () => {
    const options: ConstructorParameters<typeof FakeWorkManagerGateway>[0] = {
      reflections: [],
      failOn: { 'reflections.list': new GatewayError('internal_error', 500, 'list broke') },
    };
    const { fixture, gateway } = await render(new FakeWorkManagerGateway(options));
    const reads = () => gateway.calls.filter(({ method }) => method === 'reflections.list').length;
    expect(query(fixture, '[data-reflection-body]')?.hasAttribute('disabled')).toBe(false);

    const before = reads();
    query(fixture, '[data-reflections-error] [data-recovery="try-again"]')!.click();
    await fixture.whenStable();
    expect(reads()).toBe(before + 1);

    options.failOn = { ...options.failOn, 'reflections.create': new GatewayError('internal_error', 500, 'create broke') };
    await fixture.componentInstance.create({ body: 'A note', title: '', prompt: '' });
    fixture.detectChanges();
    expect(query(fixture, '[data-reflection-compose-error] [data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t add your reflection. Try again.');
    expect(query(fixture, '[data-reflection-compose-error] details')?.textContent).toContain('create broke');
    expect(query(fixture, '[data-reflections-error]')?.textContent).not.toContain('create broke');
  });

  // Slice 85.2 R13 (L7-003): an empty section on a root's first page says how many reflections the project
  // has elsewhere and links to the Reflections page, when that page is on; otherwise a plain line.
  describe('on a root’s first page (Slice 85.2 R13)', () => {
    const AT = '2026-08-20T16:00:00.000Z';
    const pageOf = (kind: 'home' | 'reflections', enabled = true) => ProjectPageSchema.parse({ id: kind === 'home' ? 'page-project-a' : 'page-project-a-reflections', projectId: 'project-a', kind, enabled, createdAt: AT, updatedAt: AT });
    const journal = (count: number) => ProjectJournalResultSchema.parse({
      projectId: 'project-a',
      items: Array.from({ length: count }, (_, index) => ({
        reflection: { id: `reflection-elsewhere-${index}`, projectId: 'project-a', sectionId: 'section-page', body: 'Elsewhere', createdAt: AT, updatedAt: AT },
        origin: { projectId: 'project-a', pageId: 'page-project-a-reflections', pageKind: 'reflections', breadcrumb: [{ projectId: 'project-a', name: 'Home renovation' }], sectionId: 'section-page', sectionName: 'Reflections' },
      })),
    });
    const renderFirstPage = async (gateway: FakeWorkManagerGateway, reflectionsEnabled = true) => {
      TestBed.configureTestingModule({
        providers: [
          provideRouter([]),
          { provide: WORK_MANAGER_GATEWAY, useValue: gateway },
          { provide: ProjectWorkspaceStore, useValue: { root: signal({ id: 'project-a', name: 'Home renovation' }), pages: signal([pageOf('home'), pageOf('reflections', reflectionsEnabled)]) } },
        ],
      });
      const fixture = TestBed.createComponent(ReflectionsSection);
      fixture.componentRef.setInput('section', section());
      fixture.componentRef.setInput('onConfigChange', vi.fn());
      fixture.componentRef.setInput('onProjectDataChange', vi.fn());
      fixture.componentRef.setInput('projectDataRevision', 0);
      fixture.componentRef.setInput('projectHierarchyRevision', 0);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture;
    };
    const words = (element: Element | null) => element?.textContent?.replace(/\s+/g, ' ').trim();

    it('counts the reflections elsewhere and links to the Reflections page', async () => {
      const fixture = await renderFirstPage(new FakeWorkManagerGateway({ reflections: [], journal: journal(3) }));
      const empty = fixture.nativeElement.querySelector('[data-reflections-empty]');
      const link = empty?.querySelector('a[data-reflections-elsewhere]') as HTMLAnchorElement | null;

      expect(words(empty)).toBe('No reflections here yet. 3 more on the Reflections page.');
      expect(link?.getAttribute('href')).toBe('/projects/project-a/pages/reflections');
    });

    it('says one reflection in the singular', async () => {
      const fixture = await renderFirstPage(new FakeWorkManagerGateway({ reflections: [], journal: journal(1) }));
      expect(words(fixture.nativeElement.querySelector('[data-reflections-empty]'))).toBe('No reflections here yet. 1 more on the Reflections page.');
    });

    it('has no link when the Reflections page is off', async () => {
      const fixture = await renderFirstPage(new FakeWorkManagerGateway({ reflections: [], journal: journal(3) }), false);
      expect(words(fixture.nativeElement.querySelector('[data-reflections-empty]'))).toBe('No reflections here yet.');
      expect(fixture.nativeElement.querySelector('[data-reflections-elsewhere]')).toBeNull();
    });

    it('says the plain line, quietly, when the count read fails', async () => {
      const gateway = new FakeWorkManagerGateway({ reflections: [] });
      gateway.journal.get = vi.fn().mockRejectedValue(new GatewayError('unreachable', 0, 'offline'));
      const fixture = await renderFirstPage(gateway);
      expect(words(fixture.nativeElement.querySelector('[data-reflections-empty]'))).toBe('No reflections here yet.');
      expect(fixture.nativeElement.querySelector('[data-reflections-error]')).toBeNull();
    });
  });
});

