import { TestBed } from '@angular/core/testing';
import {
  ProjectArchiveItemSchema,
  ProjectSectionSchema,
  ReflectionSchema,
  SubprojectSchema,
  TaskSchema,
  type ProjectArchiveItem,
} from '@cwm/contracts';
import { provideRouter } from '@angular/router';
import { describe, expect, it, vi } from 'vitest';
import { ArchivedRegion } from './archived-region';

const AT = '2026-09-02T06:13:32.422Z';
const ROOT_ID = 'project-a';
const origin = {
  projectId: ROOT_ID,
  pageId: 'page-project-a',
  pageKind: 'home' as const,
  pageEnabled: true,
  breadcrumb: [{ projectId: ROOT_ID, name: 'Website launch' }],
};
const section = ProjectSectionSchema.parse({
  id: 'section-archive',
  projectId: ROOT_ID,
  pageId: origin.pageId,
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
const subproject = SubprojectSchema.parse({
  id: 'project-subproject',
  workspaceId: 'workspace-demo',
  kind: 'subproject',
  parentProjectId: ROOT_ID,
  name: 'Kitchen',
  status: 'planning',
  projectLayoutMode: 'flow',
  createdAt: AT,
  updatedAt: AT,
});

const items: ProjectArchiveItem[] = [
  ProjectArchiveItemSchema.parse({
    kind: 'section',
    section,
    origin,
    cause: { kind: 'own' },
    cascadeCount: 1,
    restoration: { kind: 'ready', operation: 'restore_section', permission: 'projects.write' },
  }),
  ProjectArchiveItemSchema.parse({
    kind: 'subproject',
    project: subproject,
    origin: { ...origin, projectId: subproject.id, pageKind: 'work', pageId: 'page-project-subproject', breadcrumb: [...origin.breadcrumb, { projectId: subproject.id, name: subproject.name }] },
    cause: { kind: 'own' },
    restoration: { kind: 'ready', operation: 'restore_project', permission: 'projects.write' },
  }),
];

const render = async (archiveItems = items, restoreBlocked = false) => {
  TestBed.resetTestingModule();
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(ArchivedRegion);
  fixture.componentRef.setInput('items', archiveItems);
  fixture.componentRef.setInput('rootProjectId', ROOT_ID);
  fixture.componentRef.setInput('restoreBlocked', restoreBlocked);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
};

const all = (fixture: Awaited<ReturnType<typeof render>>, selector: string): HTMLElement[] =>
  [...(fixture.nativeElement.querySelectorAll(selector) as NodeListOf<HTMLElement>)];

describe('ArchivedRegion', () => {
  it('restores a page without asking for work status', async () => {
    const item = ProjectArchiveItemSchema.parse({ ...items[1], project: { ...subproject, basePage: true } });
    const fixture = await render([item]);
    const restore = vi.fn();
    fixture.componentInstance.restoreRequested.subscribe(restore);
    expect(all(fixture, '[data-archived-type]')[0]?.textContent).toBe('Page');
    expect(all(fixture, '[data-restore-status]')).toHaveLength(0);
    all(fixture, '[data-restore-action]')[0]!.click();
    expect(restore).toHaveBeenCalledWith({ item, status: 'active' });
  });

  it('renders nothing for an empty root-wide projection', async () => {
    const fixture = await render([]);
    expect(fixture.nativeElement.querySelector('[data-archived-region]')).toBeNull();
  });

  it('says what a workstream’s restore brings back only when it has a group (Slice 80)', async () => {
    const plain = items.find((item) => item.kind === 'subproject')!;
    const row = (fixture: Awaited<ReturnType<typeof render>>) =>
      fixture.nativeElement.querySelector('[data-archived-kind="subproject"] [data-archived-cascade-count]')?.textContent?.trim();

    expect(row(await render([plain]))).toBeUndefined();
    expect(row(await render([{ ...plain, cascadeCount: 1 } as typeof plain]))).toBe('Comes back with 1 item');
    expect(row(await render([{ ...plain, cascadeCount: 3 } as typeof plain]))).toBe('Comes back with 3 items');
  });

  it('renders only ready owner entries and the exact cascade count', async () => {
    const fixture = await render();
    expect(all(fixture, '[data-archived-item]')).toHaveLength(2);
    expect(all(fixture, '[data-archived-kind="subproject"] [data-archived-type]')[0]?.textContent?.trim()).toBe('Workstream');
    expect(all(fixture, '[data-archived-kind="section"] [data-archived-name]')[0]?.textContent).toContain('Backlog');
    expect(all(fixture, '[data-archived-origin]')[0]?.textContent).toContain('Website launch');
    // Q5 (d): a root's first page is named by its project, so the path ends at the project, whose
    // link opens that page.
    const rootOrigin = all(fixture, '[data-archived-kind="section"] [data-archived-origin]')[0]!;
    expect(rootOrigin.textContent?.replace(/\s+/g, ' ').trim()).toBe('Origin: Website launch');
    expect([...rootOrigin.querySelectorAll('a')].map((link) => link.getAttribute('href'))).toEqual([`/projects/${ROOT_ID}/pages/home`]);
    expect(fixture.nativeElement.querySelector('[data-archived-cascade-count]')?.textContent).toContain('1 task');
    expect(all(fixture, '[data-archived-cause]')[1]?.textContent?.trim()).toBe('Archived on its own');
    expect(all(fixture, '[data-archived-blocker]')).toHaveLength(0);
  });

  // Slice 81 (W2-030, note-2026-10-15-004, Q14 (a)): the origin reads as a path, every project on it
  // a link, written with the breadcrumb's inline variant: content links in the sentence, no landmark.
  it('writes the origin as a path of links, the breadcrumb’s inline variant, with no second link to the same place', async () => {
    const fixture = await render();
    const childOrigin = all(fixture, '[data-archived-kind="subproject"] [data-archived-origin]')[0]!;
    expect(childOrigin.textContent?.replace(/\s+/g, ' ').trim()).toBe('Origin: Website launch › Kitchen › Work canvas');
    expect(childOrigin.querySelector('app-breadcrumb .breadcrumb--inline')).not.toBeNull();
    expect(childOrigin.querySelector('nav, [aria-current]')).toBeNull();
    const links = [...childOrigin.querySelectorAll('a')];
    expect(links.map((link) => [link.textContent?.trim(), link.getAttribute('href')])).toEqual([
      ['Website launch', `/projects/${ROOT_ID}`],
      ['Kitchen', '/projects/project-subproject'],
    ]);
    for (const link of links) expect(link.classList.contains('link--inline')).toBe(true);
  });

  it('links an archived section’s origin to its page with no fragment, since the section is not on it (R1.1)', async () => {
    const own = ProjectArchiveItemSchema.parse({ kind: 'section', section,
      origin: { ...origin, sectionId: section.id, sectionName: section.title }, cause: { kind: 'own' },
      restoration: { kind: 'ready', operation: 'restore_section', permission: 'projects.write' } });
    const fixture = await render([own]);
    const links = [...all(fixture, '[data-archived-origin]')[0]!.querySelectorAll('a')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([`/projects/${ROOT_ID}/pages/home`]);
  });

  it('keeps the fragment for a task whose section is live (R1.1)', async () => {
    const task = ProjectArchiveItemSchema.parse({ kind: 'task', task: TaskSchema.parse({ id: 'task-live', projectId: ROOT_ID,
      sectionId: 'section-live', title: 'Archived task', status: 'todo', priority: 'medium', archivedAt: AT,
      createdAt: AT, updatedAt: AT }), origin: { ...origin, sectionId: 'section-live', sectionName: 'Tasks' }, cause: { kind: 'own' },
      restoration: { kind: 'ready', operation: 'restore_task', permission: 'tasks.write' } });
    const fixture = await render([task]);
    const links = [...all(fixture, '[data-archived-origin]')[0]!.querySelectorAll('a')];
    expect(links.map((link) => link.getAttribute('href'))).toEqual([`/projects/${ROOT_ID}/pages/home#section-section-live`]);
  });

  it('says "Reflections" for a Reflections origin and links its page with no fragment (R1.1)', async () => {
    const reflection = ProjectArchiveItemSchema.parse({ kind: 'reflection', reflection: ReflectionSchema.parse({ id: 'reflection-page',
      projectId: ROOT_ID, sectionId: 'section-reflections-page', body: 'A thought', archivedAt: AT, createdAt: AT, updatedAt: AT }),
      origin: { ...origin, pageKind: 'reflections', pageId: 'page-reflections', sectionId: 'section-reflections-page' },
      cause: { kind: 'own' }, restoration: { kind: 'ready', operation: 'restore_reflection', permission: 'reflections.write' } });
    const fixture = await render([reflection]);
    const path = all(fixture, '[data-archived-origin]')[0]!;
    expect(path.textContent?.replace(/\s+/g, ' ').trim()).toBe('Origin: Website launch › Reflections');
    const links = [...path.querySelectorAll('a')];
    expect(links.map((link) => [link.textContent?.trim(), link.getAttribute('href')])).toEqual([
      ['Website launch', `/projects/${ROOT_ID}`],
      ['Reflections', `/projects/${ROOT_ID}/pages/reflections`],
    ]);
  });

  it('links a descendant owner to its history while keeping origin and Restore separate', async () => {
    const fixture = await render();
    const root = all(fixture, '[data-archived-kind="section"]')[0]!;
    const child = all(fixture, '[data-archived-kind="subproject"]')[0]!;
    expect(root.querySelector('[data-archived-history-link]')).toBeNull();
    expect(child.querySelector('[data-archived-history-link]')?.textContent?.trim()).toBe('Open Kitchen history');
    expect(child.querySelector('[data-archived-history-link]')?.getAttribute('href'))
      .toBe('/projects/project-subproject#history-controls');
    expect(child.querySelector('[data-archived-origin] a')).not.toBeNull();
    expect(child.querySelector('[data-restore-action]')).not.toBeNull();
  });

  it('uses the same descendant owner for section, task and reflection rows', async () => {
    const childOrigin = { ...origin, projectId: subproject.id, pageKind: 'work' as const,
      pageId: 'page-project-subproject', breadcrumb: [...origin.breadcrumb, { projectId: subproject.id, name: subproject.name }] };
    const descendants: ProjectArchiveItem[] = [
      ProjectArchiveItemSchema.parse({ kind: 'section', section: { ...section, projectId: subproject.id,
        pageId: childOrigin.pageId }, origin: childOrigin, cause: { kind: 'own' },
        restoration: { kind: 'ready', operation: 'restore_section', permission: 'projects.write' } }),
      ProjectArchiveItemSchema.parse({ kind: 'task', task: TaskSchema.parse({ id: 'task-child', projectId: subproject.id,
        sectionId: section.id, title: 'Child task', status: 'todo', priority: 'medium', archivedAt: AT,
        createdAt: AT, updatedAt: AT }), origin: childOrigin, cause: { kind: 'own' },
        restoration: { kind: 'ready', operation: 'restore_task', permission: 'tasks.write' } }),
      ProjectArchiveItemSchema.parse({ kind: 'reflection', reflection: ReflectionSchema.parse({ id: 'reflection-child',
        projectId: subproject.id, sectionId: section.id, body: 'Keep this note', archivedAt: AT,
        createdAt: AT, updatedAt: AT }), origin: childOrigin, cause: { kind: 'own' },
        restoration: { kind: 'ready', operation: 'restore_reflection', permission: 'reflections.write' } }),
    ];
    const fixture = await render(descendants);
    for (const row of all(fixture, '[data-archived-item]')) {
      expect(row.querySelector('[data-archived-history-link]')?.getAttribute('href'))
        .toBe('/projects/project-subproject#history-controls');
      expect(row.querySelector('[data-archived-history-link]')?.textContent?.trim()).toBe('Open Kitchen history');
      expect(row.querySelector('[data-archived-restore]')).not.toBeNull();
    }
  });

  it('emits a canonical restore request for a ready entry', async () => {
    const fixture = await render();
    const restored = vi.fn<(request: { item: ProjectArchiveItem; status: 'active' | 'planning' | 'on_hold' | 'completed' }) => void>();
    fixture.componentInstance.restoreRequested.subscribe(restored);

    const buttons = all(fixture, '[data-archived-restore]') as HTMLButtonElement[];
    buttons[0]!.click();
    expect(restored).toHaveBeenCalledTimes(1);
    expect(restored).toHaveBeenCalledWith({ item: items[0], status: 'active' });
  });

  it('labels archived sections as saved content and leaves other restore labels intact', async () => {
    const fixture = await render();
    const sectionRestore = fixture.nativeElement.querySelector('[data-archived-kind="section"] [data-archived-restore]') as HTMLButtonElement;
    const projectRestore = fixture.nativeElement.querySelector('[data-archived-kind="subproject"] [data-restore-action]') as HTMLButtonElement;

    expect(sectionRestore.textContent?.trim()).toBe('Restore saved content');
    expect(sectionRestore.getAttribute('aria-label')).toBe('Restore saved content for Backlog');
    expect(projectRestore.textContent?.trim()).toBe('Restore');
    expect(projectRestore.getAttribute('aria-label')).toBe('Restore Kitchen');
  });

  it('lets a project restore choose an explicit non-archived status', async () => {
    const fixture = await render();
    const restored = vi.fn();
    fixture.componentInstance.restoreRequested.subscribe(restored);
    const select = all(fixture, '[data-archived-kind="subproject"] [data-restore-status]')[0] as HTMLSelectElement;
    select.value = 'on_hold';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    (all(fixture, '[data-archived-kind="subproject"] [data-restore-action]')[0] as HTMLButtonElement).click();

    expect(restored).toHaveBeenCalledWith({ item: items[1], status: 'on_hold' });
  });

  // Slice 47 real use: the select showed "planning" while Restore would send `active`.
  it('shows the status a Restore will send before any choice is made', async () => {
    const fixture = await render();
    const restored = vi.fn();
    fixture.componentInstance.restoreRequested.subscribe(restored);

    expect((all(fixture, '[data-archived-kind="subproject"] [data-restore-status]')[0] as HTMLSelectElement).value).toBe('active');
    (all(fixture, '[data-archived-kind="subproject"] [data-restore-action]')[0] as HTMLButtonElement).click();
    expect(restored).toHaveBeenCalledWith({ item: items[1], status: 'active' });
  });

  // Slice 47: a re-read replaces the projection with new objects for the same rows.
  it('keeps a chosen project status when the same row arrives in a refreshed projection', async () => {
    const fixture = await render();
    const restored = vi.fn();
    fixture.componentInstance.restoreRequested.subscribe(restored);
    const select = all(fixture, '[data-archived-kind="subproject"] [data-restore-status]')[0] as HTMLSelectElement;
    select.value = 'completed';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    const refreshed = items.map((item) => structuredClone(item));
    fixture.componentRef.setInput('items', refreshed);
    fixture.detectChanges();

    expect((all(fixture, '[data-archived-kind="subproject"] [data-restore-status]')[0] as HTMLSelectElement).value).toBe('completed');
    (all(fixture, '[data-archived-kind="subproject"] [data-restore-action]')[0] as HTMLButtonElement).click();
    expect(restored).toHaveBeenCalledWith({ item: refreshed[1], status: 'completed' });
  });

  // Slice 79, L4-012: Archive, Settings and the banner restore a project through one control.
  it('restores a workstream through the shared RestoreStatusChoice, with its options and default', async () => {
    const fixture = await render();
    const row = all(fixture, '[data-archived-kind="subproject"]')[0]!;
    const choice = row.querySelector('app-restore-status-choice')!;
    const select = choice.querySelector<HTMLSelectElement>('[data-restore-status]')!;

    expect([...select.options].map((option) => option.textContent?.trim())).toEqual(['Planning', 'Active', 'On hold', 'Completed']);
    expect(select.selectedOptions[0]?.textContent?.trim()).toBe('Active');
    expect(choice.querySelector('label')?.textContent).toContain('Restore as');
    expect(row.querySelector('[data-archived-project-status], [data-archived-restore]')).toBeNull();
    expect(all(fixture, '[data-archived-kind="section"] app-restore-status-choice')).toHaveLength(0);
  });

  it('keeps the restoring workstream’s choice focusable and aria-disabled, and the other rows disabled', async () => {
    const fixture = await render();
    fixture.componentRef.setInput('restoring', new Set([subproject.id]));
    fixture.detectChanges();

    const action = all(fixture, '[data-archived-kind="subproject"] [data-restore-action]')[0] as HTMLButtonElement;
    expect(action.disabled).toBe(false);
    expect(action.getAttribute('aria-disabled')).toBe('true');
    expect(action.textContent?.trim()).toBe('Restoring…');
    expect((all(fixture, '[data-archived-kind="section"] [data-archived-restore]')[0] as HTMLButtonElement).disabled).toBe(true);
  });

  it('disables a paused list without calling it an archived project', async () => {
    const fixture = await render();
    fixture.componentRef.setInput('restorePaused', true);
    fixture.detectChanges();

    expect((all(fixture, '[data-archived-restore], [data-restore-action]') as HTMLButtonElement[]).every(({ disabled }) => disabled)).toBe(true);
    expect((all(fixture, '[data-archived-kind="subproject"] [data-restore-status]')[0] as HTMLSelectElement).disabled).toBe(true);
    expect(all(fixture, '[data-archived-blocked]')).toHaveLength(0);
  });

  describe('recovery metadata from the domain (Slice 29)', () => {
    const sectionEntry = (overrides: Record<string, unknown>) =>
      ProjectArchiveItemSchema.parse({
        kind: 'section',
        section,
        origin,
        cause: { kind: 'own' },
        cascadeCount: 0,
        recovery: { kind: 'owned-content', ownedData: 'tasks', contentCount: 3, separateRestoreCount: 3 },
        restoration: { kind: 'ready', operation: 'restore_section', permission: 'projects.write' },
        ...overrides,
      });
    const text = (fixture: Awaited<ReturnType<typeof render>>, selector: string) =>
      fixture.nativeElement.querySelector(selector)?.textContent?.replace(/\s+/g, ' ').trim() ?? null;

    it('shows total content apart from the exact cascade count', async () => {
      const fixture = await render([
        sectionEntry({ cascadeCount: 2, recovery: { kind: 'owned-content', ownedData: 'tasks', contentCount: 3, separateRestoreCount: 1 } }),
      ]);

      expect(text(fixture, '[data-archived-content]')).toBe('3 tasks in this section');
      expect(text(fixture, '[data-archived-cascade-count]')).toBe('2 tasks restore with this section');
      expect(text(fixture, '[data-archived-recovery-guidance]')).toBe('1 other task stays archived; restore it separately afterwards.');
    });

    it('makes the two steps explicit for an archived zero-cascade container', async () => {
      const fixture = await render([
        sectionEntry({ recovery: { kind: 'owned-content', ownedData: 'reflections', contentCount: 1, separateRestoreCount: 1 } }),
      ]);

      expect(text(fixture, '[data-archived-content]')).toBe('1 reflection in this section');
      expect(text(fixture, '[data-archived-cascade-count]')).toBe('0 reflections restore with this section');
      expect(text(fixture, '[data-archived-recovery-guidance]')).toBe(
        'Restore this section first, then restore its archived reflection separately.',
      );
      expect((all(fixture, '[data-archived-restore]')[0] as HTMLButtonElement).disabled).toBe(false);
    });

    it('counts Restore calls, not rows, when subtasks return with their archived parent', async () => {
      // A parent archived with its two subtasks, then a second task archived on its own: four
      // rows, two Restores.
      const fixture = await render([
        sectionEntry({ recovery: { kind: 'owned-content', ownedData: 'tasks', contentCount: 4, separateRestoreCount: 2 } }),
        sectionEntry({
          section: { ...section, id: 'section-partial' },
          cascadeCount: 1,
          recovery: { kind: 'owned-content', ownedData: 'tasks', contentCount: 4, separateRestoreCount: 1 },
        }),
      ]);

      expect(all(fixture, '[data-archived-recovery-guidance]').map((element) => element.textContent?.trim())).toEqual([
        'Restore this section first, then restore its 2 archived tasks separately.',
        '1 other task stays archived; restore it separately afterwards.',
      ]);
    });

    it('warns that an archived section returns at the end of its page', async () => {
      // note-2026-09-15-007: Archive Restore appends; Undo is the operation that returns a
      // section between its old neighbours. The row says so before the click.
      const archived = await render([sectionEntry({})]);
      expect(text(archived, '[data-archived-placement]')).toBe('Returns at the end of its page, not its old position.');

    });

    it('offers no row guidance when every archived row returns with the section', async () => {
      const fixture = await render([
        sectionEntry({ cascadeCount: 2, recovery: { kind: 'owned-content', ownedData: 'tasks', contentCount: 3, separateRestoreCount: 0 } }),
      ]);

      expect(fixture.nativeElement.querySelector('[data-archived-recovery-guidance]')).toBeNull();
    });

    it('labels markdown and unknown content without counts', async () => {
      const fixture = await render([
        sectionEntry({ section: { ...section, id: 'section-notes', type: 'markdown', title: undefined }, cascadeCount: undefined, recovery: { kind: 'config' } }),
        sectionEntry({ section: { ...section, id: 'section-calendar', type: 'calendar', title: undefined }, cascadeCount: undefined, recovery: { kind: 'unknown' } }),
      ]);

      const labels = all(fixture, '[data-archived-content]').map((element) => element.textContent?.trim());
      expect(labels).toEqual(['Keeps its text', 'Content this version cannot read — kept to be safe']);
      expect(all(fixture, '[data-archived-recovery-guidance]')).toHaveLength(0);
      expect(all(fixture, '[data-archived-cascade-count]')).toHaveLength(0);
    });

    it('dispatches nothing while another restore is pending', async () => {
      const fixture = await render([sectionEntry({})]);
      const restored = vi.fn();
      fixture.componentInstance.restoreRequested.subscribe(restored);
      fixture.componentRef.setInput('restoring', new Set(['task-other']));
      fixture.detectChanges();

      (all(fixture, '[data-archived-restore]')[0] as HTMLButtonElement).click();
      fixture.componentInstance.restore(fixture.componentInstance.items()[0]!);

      expect(restored).not.toHaveBeenCalled();
    });
  });

  // Slice 85.2 R10 (L1-013; L5-004, L2-026): each item reads as one unit. An `article` named by its `h2`, the
  // name and its restore control on the item's first row (the control wraps under the name when the row is too
  // narrow, so the name is never squeezed: 81.1's reason for one column), then the facts as two muted lines.
  const row = (fixture: Awaited<ReturnType<typeof render>>, kind: string) =>
    fixture.nativeElement.querySelector(`[data-archived-kind="${kind}"]`) as HTMLElement;
  const before = (a: Element | null, b: Element | null) => Boolean(a && b && a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING);

  it('draws each item as an article named by its h2', async () => {
    const fixture = await render();
    const articles = all(fixture, '[data-archived-item]');

    expect(articles.length).toBe(items.length);
    for (const article of articles) {
      const name = article.querySelector('[data-archived-name]')!;
      expect(article.tagName).toBe('ARTICLE');
      expect(name.tagName).toBe('H2');
      expect(article.getAttribute('aria-labelledby')).toBe(name.id);
      expect(name.id).not.toBe('');
    }
  });

  it.each([['section', '[data-archived-restore]'], ['subproject', 'app-restore-status-choice']])('puts a %s item’s name and restore control on its first row, before the facts', async (kind, control) => {
    const item = row(await render(), kind);
    const head = item.querySelector('[data-archived-head]')!;

    expect(head.firstElementChild).toBe(item.querySelector('[data-archived-name]'));
    expect(head.querySelector(control)).not.toBeNull();
    expect(before(item.querySelector(control), item.querySelector('.archived-region__identity'))).toBe(true);
    expect(getComputedStyle(head).flexWrap).toBe('wrap');
  });

  it('gives Restore the banner’s full-size button, not a small one', async () => {
    const restore = row(await render(), 'section').querySelector('[data-archived-restore]')!;

    expect(restore.classList).toContain('button');
    expect(restore.classList).not.toContain('button--sm');
  });

  it('says the facts as two lines: what it is and where from, then what comes back', async () => {
    const fixture = await render();
    const item = row(fixture, 'section');
    const lines = [...item.querySelectorAll('.archived-region__identity > [data-archived-line]')];

    expect(lines.map((line) => line.getAttribute('data-archived-line'))).toEqual(['facts', 'outcome']);
    for (const marker of ['[data-archived-type]', '[data-archived-origin]', '[data-archived-cause]']) {
      expect(lines[0]!.querySelector(marker), marker).not.toBeNull();
    }
    expect(lines[1]!.querySelector('[data-archived-cascade-count]')).not.toBeNull();
    expect(row(fixture, 'subproject').querySelector('[data-archived-line="facts"] [data-archived-history-link]')).not.toBeNull();
  });

  it('disables all restore controls when the root project is archived', async () => {
    const fixture = await render([items[0]!], true);
    expect(all(fixture, '[data-archived-blocked]')[0]?.textContent?.trim()).toBe('Restore this project to restore archived work.');
    expect((all(fixture, '[data-archived-restore]')[0] as HTMLButtonElement).disabled).toBe(true);
  });
});
