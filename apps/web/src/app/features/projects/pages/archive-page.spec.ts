import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { RECEIPT_UNDO, inertReceiptUndo, type ReceiptUndo, type ReceiptUndoOffer } from '../../../core/history/receipt-undo';
import {
  ProjectArchiveItemSchema,
  ProjectArchiveResultSchema,
  ProjectSchema,
  ProjectSectionSchema,
  TaskSchema,
  type ProjectArchiveResult,
  type ProjectId,
  type ProjectPageId,
} from '@cwm/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GatewayError } from '../../../core/gateway/gateway-error';
import { FakeWorkManagerGateway } from '../../../core/gateway/testing/fake-gateway';
import { WORK_MANAGER_GATEWAY } from '../../../core/gateway/work-manager-gateway';
import { LIVE_UPDATES } from '../../../core/live/live-updates';
import { FakeLiveUpdates } from '../../../core/live/testing/fake-live-updates';
import { ArchivePage } from './archive-page';

const popoverMethods = ['showPopover', 'hidePopover'].map(key => ({ key, descriptor: Object.getOwnPropertyDescriptor(HTMLElement.prototype, key) }));
beforeEach(() => {
  for (const { key } of popoverMethods) Object.defineProperty(HTMLElement.prototype, key, { configurable: true, value: vi.fn() });
});
afterEach(() => {
  TestBed.resetTestingModule();
  for (const { key, descriptor } of popoverMethods) {
    if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor);
    else Reflect.deleteProperty(HTMLElement.prototype, key);
  }
});
const AT = '2026-09-02T06:13:32.422Z';
const PROJECT = 'project-archive-page' as ProjectId;
const root = ProjectSchema.parse({
  id: PROJECT,
  workspaceId: 'workspace-demo',
  kind: 'root',
  name: 'Website launch',
  status: 'active',
  projectLayoutMode: 'flow',
  createdAt: AT,
  updatedAt: AT,
});
const section = ProjectSectionSchema.parse({
  id: 'section-archive-page',
  projectId: PROJECT,
  pageId: 'page-archive-page',
  type: 'task-list',
  title: 'Backlog',
  position: 0,
  columnSpan: 12,
  collapsed: false,
  config: {},
  archivedAt: AT,
  createdAt: AT,
  updatedAt: AT,
});
const archive: ProjectArchiveResult = ProjectArchiveResultSchema.parse({
  projectId: PROJECT,
  root,
  items: [
    ProjectArchiveItemSchema.parse({
      kind: 'section',
      section,
      origin: {
        projectId: PROJECT,
        pageId: section.pageId,
        sectionId: section.id,
        sectionName: 'Backlog',
        pageKind: 'home',
        pageEnabled: true,
        breadcrumb: [{ projectId: PROJECT, name: root.name }],
      },
      cause: { kind: 'own' },
      cascadeCount: 0,
      recovery: { kind: 'owned-content', ownedData: 'tasks', contentCount: 2, separateRestoreCount: 2 },
      restoration: { kind: 'ready', operation: 'restore_section', permission: 'projects.write' },
    }),
  ],
});

const render = async (answer: ProjectArchiveResult = archive, receiptUndo?: ReceiptUndo) => {
  const tasks = answer.items.flatMap(item => item.kind === 'task' ? [item.task] : []);
  const gateway = new FakeWorkManagerGateway({ projects: [root], sections: [section], tasks, archive: answer });
  const live = new FakeLiveUpdates();
  const dataChanged = vi.fn();
  const hierarchyChanged = vi.fn();

  TestBed.resetTestingModule();
  TestBed.configureTestingModule({
    providers: [
      provideRouter([]),
      { provide: WORK_MANAGER_GATEWAY, useValue: gateway },
      { provide: LIVE_UPDATES, useValue: live },
      ...(receiptUndo === undefined ? [] : [{ provide: RECEIPT_UNDO, useValue: receiptUndo }]),
    ],
  });
  const fixture = TestBed.createComponent(ArchivePage);
  fixture.componentRef.setInput('projectId', PROJECT);
  fixture.componentRef.setInput('pageId', 'page-archive' as ProjectPageId);
  fixture.componentRef.setInput('projectLayoutMode', 'flow');
  fixture.componentRef.setInput('restoreBlocked', false);
  fixture.componentRef.setInput('shortcutsAllowed', false);
  fixture.componentRef.setInput('rootProjectId', PROJECT);
  fixture.componentRef.setInput('onProjectDataChange', dataChanged);
  fixture.componentRef.setInput('onProjectHierarchyChange', hierarchyChanged);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();

  return { fixture, gateway, dataChanged, hierarchyChanged };
};

describe('ArchivePage (§31)', () => {
  it('confirms Restore in the toast with its canonical route, Undo, and focus recovery', async () => {
    const { fixture, gateway } = await render(archive, { ...inertReceiptUndo(), offer: () => 'ready' });
    const host = fixture.nativeElement as HTMLElement;
    gateway.archive.get = vi.fn().mockResolvedValue({ ...archive, items: [] });
    const restore = host.querySelector<HTMLButtonElement>('[data-archived-restore]')!;
    restore.focus(); restore.click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(host.querySelector('[data-toast]')?.textContent).toContain('Restored “Backlog” to Website launch.');
    const go = host.querySelector<HTMLAnchorElement>('[data-restore-go]')!;
    expect(go?.getAttribute('href')).toBe('/projects/project-archive-page/pages/home#section-section-archive-page');
    expect(host.querySelector('[data-restore-undo]')).not.toBeNull();
    expect(document.activeElement).toBe(go);
    host.querySelector<HTMLButtonElement>('[data-toast-dismiss]')!.click();
    await fixture.whenStable(); fixture.detectChanges();
    // Q6 (i): with no page heading of its own, focus lands on the page's region.
    expect(document.activeElement).toBe(host.querySelector('[data-archive-page]'));
  });

  it('names a saving Undo and withdraws it when the receipt becomes unavailable', async () => {
    const offer = signal<ReceiptUndoOffer>('saving');
    const { fixture, gateway } = await render(archive, { ...inertReceiptUndo(), offer: () => offer() });
    gateway.archive.get = vi.fn().mockResolvedValue({ ...archive, items: [] });
    fixture.nativeElement.querySelector('[data-archived-restore]').click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-restore-undo]')?.getAttribute('aria-label')).toBe('Undo (saving…)');
    expect(fixture.nativeElement.querySelector('[data-restore-undo]')?.getAttribute('aria-disabled')).toBe('true');
    offer.set('unavailable'); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-restore-undo]')).toBeNull();
  });

  it.each([false, true])('withdraws the restored destination after Undo and shows its returned owner link: %s', async (hasLink) => {
    const result = { tone: 'status' as const, message: 'Undone: Restored Backlog.',
      ...(hasLink ? { link: { projectId: 'project-kitchen' as ProjectId, label: 'Open Kitchen' } } : {}) };
    const { fixture, gateway } = await render(archive, { ...inertReceiptUndo(), offer: () => 'ready', undo: async () => result });
    gateway.archive.get = vi.fn().mockResolvedValue({ ...archive, items: [] });
    fixture.nativeElement.querySelector('[data-archived-restore]').click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-restore-go]')).not.toBeNull();
    await fixture.componentInstance.toast.undo();
    await fixture.whenStable(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-restore-go]')).toBeNull();
    const owner = fixture.nativeElement.querySelector('a[data-toast-open]');
    expect(owner?.getAttribute('href') ?? null).toBe(hasLink ? '/projects/project-kitchen' : null);
    expect(owner?.textContent?.trim() ?? null).toBe(hasLink ? 'Open Kitchen' : null);
  });

  it('names a disabled origin page and offers no Go to it', async () => {
    const item = archive.items[0]!;
    const { fixture, gateway } = await render({ ...archive, items: [{ ...item, origin: { ...item.origin, pageKind: 'todos', pageEnabled: false } }] });
    gateway.archive.get = vi.fn().mockResolvedValue({ ...archive, items: [] });
    fixture.nativeElement.querySelector('[data-archived-restore]').click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-toast]')?.textContent).toContain('Website launch › Todos, which is switched off.');
    expect(fixture.nativeElement.querySelector('[data-restore-go]')).toBeNull();
  });

  it('links a restored work item to its own route and refreshes the hierarchy', async () => {
    const child = ProjectSchema.parse({ ...root, id: 'project-kitchen', kind: 'subproject', parentProjectId: PROJECT, name: 'Kitchen', status: 'archived' });
    const item = ProjectArchiveItemSchema.parse({ kind: 'subproject', project: child,
      origin: { ...archive.items[0]!.origin, projectId: child.id, pageKind: 'work', breadcrumb: [{ projectId: PROJECT, name: root.name }, { projectId: child.id, name: child.name }] },
      cause: { kind: 'own' }, restoration: { kind: 'ready', operation: 'restore_project', permission: 'projects.write' } });
    const { fixture, gateway, hierarchyChanged } = await render({ ...archive, items: [item] });
    gateway.options.projects = [root, child];
    gateway.archive.get = vi.fn().mockResolvedValue({ ...archive, items: [] });
    fixture.nativeElement.querySelector('[data-restore-action]').click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('[data-restore-go]')?.getAttribute('href')).toBe('/projects/project-kitchen');
    expect(hierarchyChanged).toHaveBeenCalledTimes(1);
  });

  it('counts the response in the restore toast, not the row, and a plain restore says nothing of a group (Slice 80)', async () => {
    const child = ProjectSchema.parse({ ...root, id: 'project-kitchen', kind: 'subproject', parentProjectId: PROJECT, name: 'Kitchen', status: 'archived' });
    const cabinets = ProjectSchema.parse({ ...child, id: 'project-cabinets', parentProjectId: child.id, name: 'Cabinets', status: 'active' });
    const item = ProjectArchiveItemSchema.parse({ kind: 'subproject', project: child, cascadeCount: 5,
      origin: { ...archive.items[0]!.origin, projectId: child.id, pageKind: 'work', breadcrumb: [{ projectId: PROJECT, name: root.name }, { projectId: child.id, name: child.name }] },
      cause: { kind: 'own' }, restoration: { kind: 'ready', operation: 'restore_project', permission: 'projects.write' } });
    const live = ProjectSchema.parse({ ...child, status: 'active' });

    const grouped = await render({ ...archive, items: [item] });
    grouped.gateway.projects.update = vi.fn().mockResolvedValue({ project: live, operation: null, cascaded: [cabinets] });
    grouped.gateway.archive.get = vi.fn().mockResolvedValue({ ...archive, items: [] });
    grouped.fixture.nativeElement.querySelector('[data-restore-action]').click();
    await grouped.fixture.whenStable(); grouped.fixture.detectChanges();
    // 82.3 R3.4: the headline is the toast; the count opens from View details.
    expect(grouped.fixture.nativeElement.querySelector('[data-toast] .toast__message')?.textContent?.trim()).toBe('Restored Kitchen as Active.');
    expect(grouped.fixture.componentInstance.toast.state()?.reason).toBe('1 item came back as it was.');

    const plain = await render({ ...archive, items: [item] });
    plain.gateway.projects.update = vi.fn().mockResolvedValue({ project: live, operation: null });
    plain.gateway.archive.get = vi.fn().mockResolvedValue({ ...archive, items: [] });
    plain.fixture.nativeElement.querySelector('[data-restore-action]').click();
    await plain.fixture.whenStable(); plain.fixture.detectChanges();
    const said = plain.fixture.nativeElement.querySelector('[data-toast]')?.textContent;
    expect(said).toContain('Restored Kitchen as Active.');
    expect(said).not.toContain('work item');
  });

  // Slice 79: a workstream's Restore is its RestoreStatusChoice's, and focus finds it the same way.
  it('dismissal focuses a work item’s Restore when it is the next surviving one', async () => {
    const child = ProjectSchema.parse({ ...root, id: 'project-kitchen', kind: 'subproject', parentProjectId: PROJECT, name: 'Kitchen', status: 'archived' });
    const item = ProjectArchiveItemSchema.parse({ kind: 'subproject', project: child,
      origin: { ...archive.items[0]!.origin, projectId: child.id, pageKind: 'work', breadcrumb: [{ projectId: PROJECT, name: root.name }, { projectId: child.id, name: child.name }] },
      cause: { kind: 'own' }, restoration: { kind: 'ready', operation: 'restore_project', permission: 'projects.write' } });
    const { fixture, gateway } = await render({ ...archive, items: [archive.items[0]!, item] });
    gateway.options.projects = [root, child];
    gateway.archive.get = vi.fn().mockResolvedValue({ ...archive, items: [item] });
    const host = fixture.nativeElement as HTMLElement;
    const restore = host.querySelector<HTMLButtonElement>('[data-archived-restore]')!;
    restore.focus(); restore.click(); await fixture.whenStable(); fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('[data-toast-dismiss]')!.click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(document.activeElement).toBe(host.querySelector('[data-archived-kind="subproject"] [data-restore-action]'));
  });

  it('dismissal focuses the next surviving Restore', async () => {
    const next = ProjectArchiveItemSchema.parse({ ...archive.items[0], section: { ...section, id: 'section-next', title: 'Next' } });
    const { fixture, gateway } = await render({ ...archive, items: [archive.items[0]!, next] });
    gateway.archive.get = vi.fn().mockResolvedValue({ ...archive, items: [next] });
    const host = fixture.nativeElement as HTMLElement;
    const restore = host.querySelector<HTMLButtonElement>('[data-archived-restore]')!;
    restore.focus(); restore.click(); await fixture.whenStable(); fixture.detectChanges();
    host.querySelector<HTMLButtonElement>('[data-toast-dismiss]')!.click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(document.activeElement).toBe(host.querySelector('[data-archived-restore]'));
  });
  // Slice 79, §31 amended: the shell's banner restores an archived root in place, right above.
  it('on an archived root, directs the user to close recovery before restoring the root, and declares readOnly', async () => {
    const { fixture } = await render({ ...archive, root: { ...archive.root, status: 'archived' } });
    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();

    const guidance = (fixture.nativeElement as HTMLElement).querySelector('[data-archive-root-guidance]');
    expect(guidance?.textContent?.trim()).toBe('Close this dialog and restore “Website launch” from its banner or Settings to bring its archived work back.');
    expect(fixture.componentInstance.readOnly()).toBe(true);

    // A banner restore lifts readOnly before Archive's own re-read: the note goes with the banner.
    fixture.componentRef.setInput('readOnly', false);
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-archive-root-guidance]')).toBeNull();
  });

  // Slice 82.3 R4.3 (Gate 1 L7-009): the two homes of archived work point at each other by link.
  it('ends its intro with a link to Settings › Archived projects', async () => {
    const { fixture } = await render();
    const description = (fixture.nativeElement as HTMLElement).querySelector('.archive-page__description')!;
    const link = description.querySelector<HTMLAnchorElement>('a[data-archive-settings-link]')!;

    expect(description.textContent?.replace(/\s+/g, ' ').trim()).toBe(
      'Archived work from this project. Restoring an item brings back everything archived with it; anything archived on its own stays here until you restore it too. Archived whole projects, and work items too, are also in Settings › Archived projects.',
    );
    expect(link.textContent?.trim()).toBe('Settings › Archived projects');
    expect(link.getAttribute('href')).toBe('/settings/archived-projects');
  });

  it('names the task in "Go to it" after a task restore, and only then (Slice 82.1, R2.1)', async () => {
    const task = TaskSchema.parse({
      id: 'task-archived', projectId: PROJECT, sectionId: section.id, title: 'Old permit copy', status: 'todo',
      priority: 'medium', archivedAt: AT, createdAt: AT, updatedAt: AT,
    });
    const withTask = ProjectArchiveResultSchema.parse({ ...archive, items: [ProjectArchiveItemSchema.parse({
      kind: 'task', task, origin: archive.items[0]!.origin, cause: { kind: 'own' },
      restoration: { kind: 'ready', operation: 'restore_task', permission: 'tasks.write' },
    })] });
    const { fixture, gateway } = await render(withTask, { ...inertReceiptUndo(), offer: () => 'ready' });
    const host = fixture.nativeElement as HTMLElement;
    gateway.archive.get = vi.fn().mockResolvedValue({ ...archive, items: [] });
    host.querySelector<HTMLButtonElement>('[data-archived-restore]')!.click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(host.querySelector('[data-restore-go]')?.getAttribute('href'))
      .toBe('/projects/project-archive-page/pages/home?task=task-archived#section-section-archive-page');
  });

  // Slice 81.1 R2.2 (Open question 2 (a); W2-028): the project track's padding is the page's one gutter, as on
  // Todos and the canvas, so the intro and the list line up with the header card above them.
  it('sets no padding of its own', async () => {
    const { fixture } = await render();
    const page = fixture.nativeElement.querySelector('[data-archive-page]') as HTMLElement;

    expect(page).not.toBeNull();
    expect(getComputedStyle(page).getPropertyValue('padding')).toBe('');
  });

  it('renders archive rows and their owning-page origin', async () => {
    const { fixture } = await render();

    expect(fixture.nativeElement.querySelector('[data-archive-root-guidance]')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('[data-archived-item]')).toHaveLength(1);
    const pageLink = [...fixture.nativeElement.querySelectorAll('[data-archived-origin] a')].at(-1) as HTMLAnchorElement | undefined;
    // Q5 (d): the root's first page is named by its project; that link opens the page. The row is the
    // archived section itself, which is not on the canvas, so no fragment (Slice 82.3 R1.1).
    expect(pageLink?.textContent?.trim()).toBe('Website launch');
    expect(pageLink?.getAttribute('href')).toBe('/projects/project-archive-page/pages/home');
  });

  it('renders the domain projection’s content and two-step guidance as supplied', async () => {
    const { fixture } = await render();

    expect(fixture.nativeElement.querySelector('[data-archived-content]')?.textContent).toContain('2 tasks in this section');
    expect(fixture.nativeElement.querySelector('[data-archived-recovery-guidance]')?.textContent).toContain(
      'Restore this section first, then restore its 2 archived tasks separately.',
    );
  });

  // Slice 82.3 R3.9 (C82-CL-21).
  it('counts one item as "1 item"', async () => {
    const { fixture } = await render();
    expect(fixture.nativeElement.querySelector('[data-archive-count]')?.textContent?.trim()).toBe('1 item');
  });

  it('says nothing is archived for an empty projection', async () => {
    const { fixture } = await render({ ...archive, items: [] });

    expect(fixture.nativeElement.querySelector('[data-archive-empty]')?.textContent).toContain('Nothing is ready to restore');
    expect(fixture.nativeElement.querySelector('[data-archived-item]')).toBeNull();
  });

  it('awaits a canonical restore and tells the shell what changed', async () => {
    const { fixture, gateway, dataChanged, hierarchyChanged } = await render();
    gateway.archive.get = vi.fn().mockResolvedValue({ ...archive, items: [] });

    (fixture.nativeElement.querySelector('[data-archived-restore]') as HTMLButtonElement).click();
    await fixture.whenStable();
    fixture.detectChanges();

    expect(gateway.calls.filter(({ method }) => method === 'sections.restore')).toHaveLength(1);
    expect(dataChanged).toHaveBeenCalledTimes(1);
    expect(hierarchyChanged).not.toHaveBeenCalled();
  });

  // Slice 47: the retained row stays visibly blocked, with its error and Retry, while Retry's
  // read is pending — and the block is not mistaken for an archived project.
  it('keeps the stale row blocked with its error and Retry until a current read replaces it', async () => {
    const { fixture, gateway } = await render();
    const host = fixture.nativeElement as HTMLElement;
    gateway.archive.get = vi.fn().mockRejectedValue(new GatewayError('unreachable', 0, 'archive read failed'));

    host.querySelector<HTMLButtonElement>('[data-archived-restore]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.querySelector('[data-archive-error] [data-failure-sentence]')?.textContent).toMatch(/^Restored “.+”, but Archive couldn’t refresh\.$/);
    expect(host.querySelector('[data-archive-error] [data-recovery]')?.textContent?.trim()).toBe('Retry refresh');
    expect(host.querySelector<HTMLButtonElement>('[data-archived-restore]')!.disabled).toBe(true);
    expect(host.querySelector('[data-archived-blocked]')).toBeNull();

    let answer!: (result: ProjectArchiveResult) => void;
    gateway.archive.get = vi.fn(() => new Promise<ProjectArchiveResult>((resolve) => { answer = resolve; }));
    host.querySelector<HTMLButtonElement>('[data-archive-error] [data-recovery]')!.click();
    fixture.detectChanges();
    expect(host.querySelector('[data-archive-error]')?.textContent).toContain('but Archive couldn’t refresh');
    expect(host.querySelector('[data-archive-error] [data-recovery]')?.getAttribute('aria-disabled')).toBe('true');
    expect(host.querySelector<HTMLButtonElement>('[data-archived-restore]')!.disabled).toBe(true);
    host.querySelector<HTMLButtonElement>('[data-archived-restore]')!.click();

    answer({ ...archive, items: [] });
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.querySelector('[data-archive-error]')).toBeNull();
    expect(host.querySelector('[data-archived-item]')).toBeNull();
    expect(gateway.calls.filter(({ method }) => method === 'sections.restore')).toHaveLength(1);
  });

  it('says a failed first read with Try again and no empty sentence; a failed read over the list politely (Slice 78)', async () => {
    const { fixture, gateway } = await render();
    const host = fixture.nativeElement as HTMLElement;
    gateway.archive.get = vi.fn().mockRejectedValue(new GatewayError('unreachable', 0, 'archive read failed'));
    await fixture.componentInstance.store.load(PROJECT, { quiet: true });
    fixture.detectChanges();

    const status = host.querySelector('[data-archive-error]')!;
    expect(status.querySelector('[data-failure-sentence]')?.textContent?.trim()).toBe('This archive may be out of date.');
    expect(status.querySelector('[data-failure-sentence]')?.getAttribute('role')).toBe('status');
    expect(host.querySelector('[role="status"] [role="alert"], [role="alert"] [role="status"]')).toBeNull();
    expect(status.querySelector('[data-recovery]')?.textContent?.trim()).toBe('Try again');
    expect(host.textContent).not.toContain('Couldn’t load');
    expect(host.querySelector('[data-archived-item]')).not.toBeNull();
    expect(host.querySelector<HTMLButtonElement>('[data-archived-restore]')!.disabled).toBe(true);
  });
});
