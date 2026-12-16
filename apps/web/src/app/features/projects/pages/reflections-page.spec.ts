import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import {
  ProjectJournalResultSchema,
  ProjectPageSchema,
  ProjectSchema,
  ProjectSectionSchema,
  ProjectCompletedWorkResultSchema,
  type ProjectId,
  type ProjectPageId,
  type OperationActionId,
  type OperationHistoryId,
  type OperationReceipt,
} from '@cwm/contracts';
import { describe, expect, it, vi } from 'vitest';
import { GatewayError } from '../../../core/gateway/gateway-error';
import { FakeWorkManagerGateway } from '../../../core/gateway/testing/fake-gateway';
import { WORK_MANAGER_GATEWAY } from '../../../core/gateway/work-manager-gateway';
import { LIVE_UPDATES } from '../../../core/live/live-updates';
import { FakeLiveUpdates } from '../../../core/live/testing/fake-live-updates';
import { ReflectionsPage } from './reflections-page';

const AT = '2026-09-05T10:00:00.000Z';
const PROJECT = 'project-journal-page' as ProjectId;
const PAGE = 'page-journal-page' as ProjectPageId;
const root = ProjectSchema.parse({
  id: PROJECT,
  workspaceId: 'workspace-demo',
  kind: 'root',
  name: 'Product launch',
  status: 'active',
  projectLayoutMode: 'flow',
  createdAt: AT,
  updatedAt: AT,
});
const page = ProjectPageSchema.parse({ id: PAGE, projectId: PROJECT, kind: 'reflections', enabled: true, createdAt: AT, updatedAt: AT });
const section = ProjectSectionSchema.parse({
  id: 'section-journal-page',
  projectId: PROJECT,
  pageId: PAGE,
  type: 'reflections',
  title: 'Launch notes',
  position: 0,
  columnSpan: 12,
  collapsed: false,
  config: {},
  createdAt: AT,
  updatedAt: AT,
});
const subject = {
  kind: 'task' as const,
  id: 'task-release',
  name: 'Ship release',
  status: 'done' as const,
  completedAt: AT,
  archived: false,
  hiddenByArchivedAncestor: false,
  breadcrumb: [{ projectId: PROJECT, name: root.name }],
};
const journal = ProjectJournalResultSchema.parse({
  projectId: PROJECT,
  items: [{
    reflection: {
      id: 'reflection-page',
      projectId: PROJECT,
      sectionId: section.id,
      subject: { kind: 'task', id: subject.id },
      title: 'Release notes',
      body: 'The release is live.',
      createdAt: AT,
      updatedAt: AT,
    },
    origin: {
      projectId: PROJECT,
      pageId: PAGE,
      pageKind: 'reflections',
      breadcrumb: [{ projectId: PROJECT, name: root.name }],
      sectionId: section.id,
      sectionName: section.title ?? 'Reflections',
    },
    subject,
  }],
});
const completedWork = ProjectCompletedWorkResultSchema.parse({ projectId: PROJECT, candidates: [subject] });
const addReceipt: OperationReceipt = {
  historyId: 'history-journal-page' as OperationHistoryId,
  actionId: 'operation-reflections-page-add' as OperationActionId,
  operation: 'section.add',
  revision: 1,
  label: 'Add reflections',
  createdAt: AT,
  expiresAt: '2026-09-06T10:00:00.000Z',
};

const render = async (options: { withSection?: boolean; sections?: typeof section[]; onData?: () => void; completedWork?: typeof completedWork; journal?: typeof journal; readOnly?: boolean } = {}) => {
  const gateway = new FakeWorkManagerGateway({
    projects: [root],
    pages: [page],
    sections: options.sections ?? (options.withSection === false ? [] : [section]),
    journal: options.journal ?? journal,
    completedWork: options.completedWork ?? completedWork,
  });
  const live = new FakeLiveUpdates();
  const onData = options.onData ?? vi.fn();
  const onHierarchy = vi.fn();
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [provideRouter([]), { provide: WORK_MANAGER_GATEWAY, useValue: gateway }, { provide: LIVE_UPDATES, useValue: live }],
  });
  const fixture = TestBed.createComponent(ReflectionsPage);
  fixture.componentRef.setInput('projectId', PROJECT);
  fixture.componentRef.setInput('pageId', PAGE);
  fixture.componentRef.setInput('projectLayoutMode', 'flow');
  fixture.componentRef.setInput('restoreBlocked', false);
  fixture.componentRef.setInput('readOnly', options.readOnly ?? false);
  fixture.componentRef.setInput('shortcutsAllowed', false);
  fixture.componentRef.setInput('rootProjectId', PROJECT);
  fixture.componentRef.setInput('onProjectDataChange', onData);
  fixture.componentRef.setInput('onProjectHierarchyChange', onHierarchy);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, gateway, onData, onHierarchy };
};

const query = (fixture: Awaited<ReturnType<typeof render>>['fixture'], selector: string) =>
  fixture.nativeElement.querySelector(selector) as HTMLElement | null;

describe('ReflectionsPage (§36)', () => {
  it('calls a completed subproject a workstream in the subject picker', async () => {
    const { fixture } = await render({ completedWork: ProjectCompletedWorkResultSchema.parse({
      projectId: PROJECT,
      candidates: [{ ...subject, kind: 'subproject', id: 'project-kitchen', name: 'Kitchen', status: 'completed' }],
    }) });

    expect(query(fixture, '[data-subject-id="project-kitchen"]')?.textContent?.trim()).toBe('Kitchen · Workstream');
  });

  it('renders the page container, picker, linked subject and canonical owner link', async () => {
    const { fixture } = await render();

    expect(query(fixture, '[data-reflections-page]')).not.toBeNull();
    expect(query(fixture, '[data-reflections-entry]')?.textContent).toContain('Release notes');
    expect(query(fixture, '[data-reflections-subject]')?.textContent).toContain('Ship release');
    expect(query(fixture, '[data-reflections-owner-link]')?.getAttribute('href')).toBe(
      '/projects/project-journal-page/pages/reflections#section-section-journal-page',
    );
  });

  // Slice 82.3 R3.3: a task subject keeps its task status label; a workstream subject uses projectStatusLabel.
  it('words a task subject’s status as before and a workstream subject’s by the shared project labels', async () => {
    const { fixture } = await render();
    expect(query(fixture, '[data-reflections-subject]')?.textContent?.replace(/\s+/g, ' ')).toContain('Ship release · Done');

    const onHold = { ...subject, kind: 'subproject' as const, id: 'project-kitchen', name: 'Kitchen', status: 'on_hold' as const };
    const item = journal.items[0]!;
    const workstreamJournal = ProjectJournalResultSchema.parse({ ...journal, items: [{ ...item,
      reflection: { ...item.reflection, subject: { kind: 'subproject', id: 'project-kitchen' } }, subject: onHold }] });
    const second = await render({ journal: workstreamJournal });
    expect(query(second.fixture, '[data-reflections-subject]')?.textContent?.replace(/\s+/g, ' ')).toContain('Kitchen · On hold');
  });

  it('says a task subject’s status as taskStatusLabel does: In progress, not In Progress (Slice 84 R2.1)', async () => {
    const item = journal.items[0]!;
    const doing = ProjectJournalResultSchema.parse({ ...journal, items: [{ ...item, subject: { ...subject, status: 'in_progress' } }] });
    const { fixture } = await render({ journal: doing });
    expect(query(fixture, '[data-reflections-subject]')?.textContent?.replace(/\s+/g, ' ')).toContain('Ship release · In progress');
  });

  // Slice 72 (L5-003, W1-022): the subject picker has a visible label.
  it('labels the subject picker with a visible "Subject" control label', async () => {
    const { fixture } = await render();
    const picker = query(fixture, '[data-reflections-subject-picker]') as HTMLSelectElement;

    expect(picker.labels?.[0]?.textContent?.trim()).toBe('Subject');
    expect(picker.labels?.[0]?.classList).toContain('control-label');
  });

  // Slice 82.2 R6.1 (C82-L1-005): the subject is part of the composer, not a card of its own.
  it('puts the subject select inside the composer form, before its submit button', async () => {
    const { fixture } = await render();
    const form = query(fixture, '[data-reflection-create]') as HTMLFormElement;
    const picker = query(fixture, '[data-reflections-subject-picker]') as HTMLSelectElement;
    const submit = form.querySelector('button[type="submit"]') as HTMLButtonElement;

    expect(form.contains(picker)).toBe(true);
    expect(picker.compareDocumentPosition(submit) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(query(fixture, '#reflections-picker-title')).toBeNull();
    expect(query(fixture, '[data-reflections-picker]')?.closest('[data-reflection-create]')).toBe(form);
  });

  it('selects completed work, writes a linked reflection, clears the draft and notifies project data', async () => {
    const { fixture, gateway, onData } = await render();
    const picker = query(fixture, '[data-reflections-subject-picker]') as HTMLSelectElement;
    picker.value = 'task:task-release';
    picker.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const title = query(fixture, '[data-reflection-title]') as HTMLInputElement;
    const body = query(fixture, '[data-reflection-body]') as HTMLTextAreaElement;
    title.value = '  New checkpoint  ';
    body.value = '  The handoff was smooth.  ';
    query(fixture, '[data-reflection-create]')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(gateway.argumentTo('reflections.create')).toEqual({
      projectId: PROJECT,
      sectionId: section.id,
      title: 'New checkpoint',
      body: 'The handoff was smooth.',
      subject: { kind: 'task', id: 'task-release' },
    });
    expect(title.value).toBe('');
    expect(body.value).toBe('');
    expect(onData).toHaveBeenCalledOnce();
  });

  it('says a committed save whose refresh failed with Retry refresh, inside the mounted status region (Slice 78)', async () => {
    const { fixture, gateway } = await render();
    gateway.journal.get = vi.fn().mockRejectedValueOnce(new GatewayError('unreachable', 0, 'refresh offline')).mockResolvedValue(journal);
    (query(fixture, '[data-reflection-body]') as HTMLTextAreaElement).value = 'A note';
    query(fixture, '[data-reflection-create]')!.dispatchEvent(new Event('submit'));
    await fixture.whenStable();
    fixture.detectChanges();

    const status = query(fixture, '[data-reflections-status]')!;
    expect(status.getAttribute('role')).toBe('status');
    expect(status.querySelector('[data-reflections-saved-unrefreshed] [data-failure-sentence]')?.textContent?.trim()).toBe('Saved, but this journal couldn’t refresh.');
    expect(status.querySelector('[data-reflections-refresh-error]')).toBeNull();
    status.querySelector<HTMLButtonElement>('[data-recovery="retry-refresh"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(query(fixture, '[data-reflections-saved-unrefreshed]')).toBeNull();
  });

  it('shows a failed journal read with Try again in place of the empty sentence (Slice 78)', async () => {
    const { fixture, gateway } = await render();
    gateway.journal.get = vi.fn().mockRejectedValueOnce(new GatewayError('internal_error', 500, 'journal broke')).mockResolvedValue(journal);
    await fixture.componentInstance.store.load(PROJECT, PAGE);
    fixture.detectChanges();
    expect(query(fixture, '[data-reflections-error] [data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t load this journal.');
    expect(query(fixture, '[data-reflections-empty]')).toBeNull();

    query(fixture, '[data-reflections-error] [data-recovery="try-again"]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(query(fixture, '[data-reflections-error]')).toBeNull();
    expect(query(fixture, '[data-reflections-entry]')).not.toBeNull();
  });

  it('keeps the ordinary empty feed distinct and can add its missing page container', async () => {
    const { fixture, gateway, onHierarchy } = await render({ withSection: false });
    expect(query(fixture, '[data-reflections-no-container]')).not.toBeNull();
    expect(query(fixture, '[data-reflections-empty]')).toBeNull();

    gateway.sections.create = vi.fn(async (_projectId, input) => ({ section: { ...section, ...input }, operation: addReceipt }));
    (query(fixture, '[data-reflections-add-container]') as HTMLButtonElement).click();
    await fixture.whenStable();

    expect(gateway.sections.create).toHaveBeenCalledExactlyOnceWith(PROJECT, { type: 'reflections', pageId: PAGE });
    expect(onHierarchy).toHaveBeenCalledOnce();
  });

  it('hides writing controls when the root is archived', async () => {
    const { fixture } = await render();
    fixture.componentRef.setInput('restoreBlocked', true);
    fixture.detectChanges();
    expect(query(fixture, '[data-reflection-create]')).toBeNull();
  });

  // Slice 79: the renderer's `readOnly` (the shell's archived state) alone hides the writing
  // regions, without relying on `restoreBlocked`: no empty composer, no subject picker, no
  // container add (L4-007). The journal stays.
  it('hides the writing regions when the shell says read-only', async () => {
    const { fixture } = await render({ readOnly: true });
    expect(query(fixture, '[data-reflection-create]')).toBeNull();
    expect(query(fixture, '[data-reflections-composer-region]')).toBeNull();
    expect(query(fixture, '[data-reflections-picker]')).toBeNull();
    expect(query(fixture, '[data-reflections-subject-picker]')).toBeNull();
    expect(query(fixture, '[data-reflections-feed]')).not.toBeNull();

    const bare = await render({ readOnly: true, withSection: false });
    expect(query(bare.fixture, '[data-reflections-composer-region]')).toBeNull();
    expect(query(bare.fixture, '[data-reflections-add-container]')).toBeNull();
  });

  // Slice 79, Q7 (the user's wording): how many reflections a restore would show, else the
  // ordinary sentence, because it is true.
  it('says how many reflections a restore would show, singular and plural, else “No reflections yet.”', async () => {
    const archived = (hiddenItemCount?: number) =>
      ProjectJournalResultSchema.parse({ projectId: PROJECT, items: [], ...(hiddenItemCount === undefined ? {} : { hiddenItemCount }) });
    const empty = (fixture: Awaited<ReturnType<typeof render>>['fixture']) => query(fixture, '[data-reflections-empty]')?.textContent?.trim();

    const three = await render({ readOnly: true, journal: archived(3) });
    expect(empty(three.fixture)).toBe('Restore to view 3 hidden reflections.');
    expect(query(three.fixture, '[data-reflections-empty]')?.classList).toContain('state-message--empty');
    expect(query(three.fixture, '[data-reflection-create]')).toBeNull();

    const one = await render({ readOnly: true, journal: archived(1) });
    expect(empty(one.fixture)).toBe('Restore to view 1 hidden reflection.');

    for (const count of [0, undefined]) {
      const none = await render({ readOnly: true, journal: archived(count) });
      expect(empty(none.fixture)).toBe('No reflections yet.');
    }
  });

  // Slice 85.2 R13 (L7-003, L6-021): each entry says which page it lives on, and the page speaks of reflections.
  it('tells a first-page section’s entry from the Reflections page’s own, and names a workstream’s by its section', async () => {
    const base = journal.items[0]!;
    const entry = (id: string, origin: Record<string, unknown>): unknown => ({ ...base, subject: undefined, reflection: { ...base.reflection, id, subject: undefined }, origin: { ...base.origin, ...origin } });
    const three = ProjectJournalResultSchema.parse({ projectId: PROJECT, items: [
      entry('reflection-page-own', {}),
      entry('reflection-first-page', { pageId: 'page-home', pageKind: 'home', sectionId: 'section-home-reflections', sectionName: 'Reflections' }),
      entry('reflection-work', { projectId: 'project-kitchen', pageId: 'page-kitchen', pageKind: 'work', breadcrumb: [{ projectId: PROJECT, name: root.name }, { projectId: 'project-kitchen', name: 'Kitchen' }], sectionId: 'section-kitchen', sectionName: 'Notes' }),
    ] });
    const { fixture } = await render({ journal: three });
    const origins = [...fixture.nativeElement.querySelectorAll('[data-reflections-owner-link]')].map((link: Element) => link.textContent?.replace(/\s+/g, ' ').trim());

    // Spec §23: a root's first page is named by its project, never "Home" (step 11's review).
    expect(origins).toEqual(['Reflections page', 'Product launch · Reflections', 'Kitchen · Notes']);
    expect(query(fixture, '[data-reflections-count]')?.textContent?.trim()).toBe('3 reflections');
  });

  it('says one reflection in the singular, and speaks of reflections, not a journal of canvases', async () => {
    const { fixture } = await render();

    expect(query(fixture, '[data-reflections-count]')?.textContent?.trim()).toBe('1 reflection');
    expect(query(fixture, '.reflections-page__eyebrow')?.textContent?.trim()).toBe('Reflections');
    expect(query(fixture, '.reflections-page__description')?.textContent?.trim()).toBe('All of this project’s reflections, newest first.');
    expect(query(fixture, '[data-reflections-composer-region] h2')?.textContent?.trim()).toBe('Write a reflection on this page');
    expect(query(fixture, '[data-reflections-container-name]')).toBeNull();
  });

  // Spec §36: the composer names the container it writes into; with one, the heading's "this page" does
  // (step 11's review). With several, the one written into is named.
  it('names the container the composer writes into when the page has more than one', async () => {
    const second = ProjectSectionSchema.parse({ ...section, id: 'section-journal-second', title: 'Retro notes', position: 1 });
    const { fixture } = await render({ sections: [section, second] });

    expect(query(fixture, '[data-reflections-container-name]')?.textContent?.trim()).toBe('Writing into Launch notes');
    expect(query(fixture, '[data-reflections-container-note]')).not.toBeNull();
  });
});

