import { READ_ONLY_CONFIG } from '../sections/section-contract';
import { DeferBlockState, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ProjectSectionSchema, ResolvedSectionShortcutSchema, TaskSchema, type ProjectId } from '@cwm/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { By } from '@angular/platform-browser';
import { ShortcutFrame } from './shortcut-frame';
import { PinnedFailureDirective } from '../../../shared/feedback/pinned-failure.directive';
import { WORK_MANAGER_GATEWAY } from '../../../core/gateway/work-manager-gateway';
import { FakeWorkManagerGateway } from '../../../core/gateway/testing/fake-gateway';

const AT = '2026-08-27T16:00:00.000Z';

const shortcut = (overrides: Record<string, unknown> = {}) =>
  ResolvedSectionShortcutSchema.parse({
    id: 'shortcut-a',
    pageId: 'page-project-a',
    sourceSectionId: 'section-source',
    position: 0,
    columnSpan: 12,
    collapsed: false,
    createdAt: AT,
    updatedAt: AT,
    source: ProjectSectionSchema.parse({
      id: 'section-source',
      projectId: 'project-a',
      pageId: 'page-project-a-work',
      type: 'markdown',
      position: 0,
      columnSpan: 12,
      collapsed: false,
      config: { markdown: 'Canonical source' },
      createdAt: AT,
      updatedAt: AT,
    }),
    sourceProjectId: 'project-a',
    sourceProjectName: 'Website launch',
    sourcePageKind: 'work',
    breadcrumb: ['Website launch', 'Kitchen'],
    availability: 'available',
    ...overrides,
  });

const render = (value = shortcut()) => {
  const fixture = TestBed.createComponent(ShortcutFrame);
  fixture.componentRef.setInput('shortcut', value);
  fixture.componentRef.setInput('projectDataRevision', 0);
  fixture.componentRef.setInput('projectHierarchyRevision', 0);
  fixture.detectChanges();
  return fixture;
};

const query = (fixture: ReturnType<typeof render>, selector: string) =>
  fixture.nativeElement.querySelector(selector) as HTMLElement | null;

describe('ShortcutFrame (§27)', () => {
  it('renders source identity and content read-only, without section writes', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = render();
    for (const block of await fixture.getDeferBlocks()) await block.render(DeferBlockState.Complete);
    await fixture.whenStable();
    fixture.detectChanges();

    expect(query(fixture, '[data-shortcut-source]')?.textContent).toContain('Website launch / Kitchen');
    expect(query(fixture, '.shortcut-frame__origin')?.textContent?.trim()).toBe('Website launch / Kitchen · Work canvas');
    expect(query(fixture, 'app-markdown-renderer')?.textContent).toContain('Canonical source');
    expect(query(fixture, '[data-markdown-edit]')).toBeNull();
    expect(query(fixture, '[data-shortcut-open-source]')).not.toBeNull();
    expect(query(fixture, 'h2')?.textContent?.replace('↗', '').trim()).toBe('Markdown (Website launch)');
    expect(query(fixture, '[data-shortcut-drag-handle]')?.getAttribute('aria-label')).toBe('Move shortcut to Markdown (Website launch)');
    expect(query(fixture, '[data-shortcut-collapse]')?.getAttribute('aria-label')).toBe('Collapse Markdown (Website launch)');
    expect(query(fixture, '[data-shortcut-remove]')?.getAttribute('aria-label')).toBe('Remove shortcut to Markdown (Website launch)');
  });

  it('uses a titled source name alone in its heading and controls', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const value = shortcut();
    const fixture = render(shortcut({ source: { ...value.source, title: 'Launch brief' } }));

    expect(query(fixture, 'h2')?.textContent?.replace('↗', '').trim()).toBe('Launch brief');
    expect(query(fixture, '[data-shortcut-drag-handle]')?.getAttribute('aria-label')).toBe('Move shortcut to Launch brief');
    expect(query(fixture, '[data-shortcut-collapse]')?.getAttribute('aria-label')).toBe('Collapse Launch brief');
    expect(query(fixture, '[data-shortcut-remove]')?.getAttribute('aria-label')).toBe('Remove shortcut to Launch brief');
  });

  // Q5 (d): a root's first page is named by its project, which the path already ends with.
  it('names a source on a root’s first page by its path alone', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = render(shortcut({ sourcePageKind: 'home', breadcrumb: ['Website launch'] }));

    expect(query(fixture, '.shortcut-frame__origin')?.textContent?.trim()).toBe('Website launch');
  });

  it('says a source on a switched-off page cannot be opened, draws no Open source, and still renders its content (82.3 R1.2)', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(ShortcutFrame);
    fixture.componentRef.setInput('shortcut', shortcut({ sourcePageKind: 'reflections', breadcrumb: ['Home renovation'] }));
    fixture.componentRef.setInput('projectDataRevision', 0);
    fixture.componentRef.setInput('projectHierarchyRevision', 0);
    fixture.componentRef.setInput('sourcePageOff', 'Reflections');
    fixture.detectChanges();
    for (const block of await fixture.getDeferBlocks()) await block.render(DeferBlockState.Complete);
    await fixture.whenStable();
    fixture.detectChanges();

    const status = query(fixture, '[data-shortcut-source-off]');
    expect(status?.getAttribute('role')).toBe('status');
    expect(status?.textContent?.trim()).toBe('The Reflections page is switched off, so its source can’t be opened. Turn it on from Pages of Home renovation.');
    expect(query(fixture, '[data-shortcut-read-only]')).toBeNull();
    expect(query(fixture, '[data-shortcut-open-source]')).toBeNull();
    expect(query(fixture, '[data-shortcut-content]')).not.toBeNull();

    fixture.componentRef.setInput('sourcePageOff', null);
    fixture.detectChanges();
    expect(query(fixture, '[data-shortcut-source-off]')).toBeNull();
    expect(query(fixture, '[data-shortcut-read-only]')?.textContent?.trim()).toBe('Read-only here. Open the source to change it.');
    expect(query(fixture, '[data-shortcut-open-source]')).not.toBeNull();
  });

  it('lets the canvas focus its heading without adding it to the tab order (Slice 75, W3-016)', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = render();
    const heading = query(fixture, '[data-shortcut-title]')!;

    expect(heading.tagName).toBe('H2');
    expect(heading.getAttribute('tabindex')).toBe('-1');
    heading.focus();
    expect(document.activeElement).toBe(heading);
  });

  it('keeps layout controls available without exposing source editing or sizing controls', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = render();

    expect(query(fixture, '[data-shortcut-drag-handle]')).not.toBeNull();
    expect(query(fixture, '[data-shortcut-remove]')).not.toBeNull();
    expect(query(fixture, '[data-shortcut-size]')).toBeNull();
    expect(query(fixture, '[data-section-config]')).toBeNull();
  });

  it('gives each shortcut tool an aria-hidden word that begins its name (Slice 82.2 R1.2)', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = render();
    const buttons = [...query(fixture, '[role="toolbar"]')!.querySelectorAll('button')];
    const words = buttons.map((button) => button.querySelector('.tool__word')?.textContent?.trim());
    expect(words).toEqual(['Collapse', 'Move', 'Remove']);
    expect(buttons.every((button) => button.querySelector('.tool__word')?.getAttribute('aria-hidden') === 'true')).toBe(true);
    buttons.forEach((button, index) => expect(button.getAttribute('aria-label')).toMatch(new RegExp(`^${words[index]} `)));
  });

  it('shows an unavailable source without mounting its content', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = render(shortcut({ availability: 'source_archived' }));

    expect(query(fixture, '[data-shortcut-unavailable]')?.textContent).toContain('archived');
    expect(query(fixture, '[data-shortcut-content]')).toBeNull();
  });

  it('uses the distinct hidden-source state and keeps the content unmounted', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = render(shortcut({ availability: 'source_hidden' }));

    expect(query(fixture, '[data-shortcut-frame]')?.getAttribute('data-shortcut-availability')).toBe('source_hidden');
    expect(query(fixture, '[data-shortcut-unavailable]')?.textContent).toContain('project or parent');
    expect(query(fixture, '[data-shortcut-content]')).toBeNull();
  });

  it('keeps the no-op content input callbacks stable across change detection', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = render();
    const first = fixture.componentInstance.contentInputs();
    fixture.detectChanges();

    expect(fixture.componentInstance.contentInputs()).toBe(first);
    expect(first.readOnly).toBe(true);
    expect(first['sourceLink']).toEqual({ route: ['/projects', 'project-a'], fragment: 'section-section-source' });
    expect(first.onConfigChange).toBe(fixture.componentInstance.contentInputs().onConfigChange);
  });
});

it('markdown shortcut is read-only', async () => {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const value = shortcut();
  const fixture = render(shortcut({ source: { ...value.source, type: 'markdown', config: { markdown: '# Canonical source' } } }));
  for (const block of await fixture.getDeferBlocks()) await block.render(DeferBlockState.Complete);
  await fixture.whenStable();
  fixture.detectChanges();
  expect(query(fixture, 'h3')?.textContent).toBe('Canonical source');
  expect(query(fixture, '[data-markdown-edit]')).toBeNull();
  expect(await fixture.componentInstance.contentInputs().onConfigChange({ markdown: 'ignored' })).toBe(READ_ONLY_CONFIG);
});

it('a shortcut to a Markdown section holding an extra key shows only the guidance (Slice 64)', async () => {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const value = shortcut();
  const fixture = render(shortcut({ source: { ...value.source, type: 'markdown', config: { markdown: 'Autumn planting only\\.', extra: 'kept' } } }));
  for (const block of await fixture.getDeferBlocks()) await block.render(DeferBlockState.Complete);
  await fixture.whenStable();
  fixture.detectChanges();
  expect(fixture.nativeElement.textContent).not.toContain('Autumn planting only');
  expect(query(fixture, '[data-markdown-unreadable]')).not.toBeNull();
  expect(query(fixture, '[data-markdown-edit]')).toBeNull();
  expect(query(fixture, 'app-markdown-source-editor')).toBeNull();
});

// Slice 72 (L5-004): untitled Progress shortcuts from different owners name their bars from the
// frame's own name, so two bars on one canvas never share a name.
it('gives two untitled Progress shortcuts from different owners distinct bar names', async () => {
  const gateway = new FakeWorkManagerGateway({ progress: { projectId: 'project-a' as ProjectId, formula: 'count', percentage: 50, completed: 1, total: 2, explanation: 'half done' } });
  TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: WORK_MANAGER_GATEWAY, useValue: gateway }] });
  const progressShortcut = (owner: string) => shortcut({
    source: ProjectSectionSchema.parse({ id: `section-${owner}`, projectId: 'project-a', pageId: 'page-project-a-work', type: 'progress', position: 0, columnSpan: 12, collapsed: false, config: {}, createdAt: AT, updatedAt: AT }),
    sourceProjectName: owner,
  });
  const names: (string | null)[] = [];
  for (const owner of ['Kitchen', 'Garden']) {
    const fixture = render(progressShortcut(owner));
    for (const block of await fixture.getDeferBlocks()) await block.render(DeferBlockState.Complete);
    await fixture.whenStable();
    for (let index = 0; index < 5; index += 1) await Promise.resolve();
    fixture.detectChanges();
    names.push(query(fixture, '[role="progressbar"]')?.getAttribute('aria-label') ?? null);
  }
  expect(names).toEqual(['Progress (Kitchen)', 'Progress (Garden)']);
});


it('slice 76 provides one named toolbar, a read-only cue and unlink remove', () => {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = render();
  const toolbar = query(fixture, '[role="toolbar"]')!;
  expect(toolbar.getAttribute('aria-label')).toBe('Markdown (Website launch) tools');
  expect([...toolbar.querySelectorAll('button')].map((button) => button.tabIndex)).toEqual([0, -1, -1]);
  expect([...toolbar.querySelectorAll('button')].map((button) => button.getAttribute('aria-label'))).toEqual(['Collapse Markdown (Website launch)', 'Move shortcut to Markdown (Website launch)', 'Remove shortcut to Markdown (Website launch)']);
    expect(query(fixture, '[data-shortcut-read-only]')!.textContent).toBe('Read-only here. Open the source to change it.');
  expect(query(fixture, '[data-shortcut-remove]')!.classList.contains('tool--danger')).toBe(false);
  expect(query(fixture, '[data-shortcut-remove] app-icon')!.getAttribute('name')).toBe('unlink');
  expect(query(fixture, '[data-section-title-edit]')).toBeNull();
  fixture.componentRef.setInput('collapseError', { sentence: 'Couldn’t collapse “Markdown (Website launch)”. Try again.', reason: 'Shortcut collapse refused.' });
  fixture.componentRef.setInput('collapsePending', true); fixture.detectChanges();
  const alert = query(fixture, '[role="alert"]')!;
  expect(alert.textContent?.trim()).toBe('Couldn’t collapse “Markdown (Website launch)”. Try again.');
  const details = alert.parentElement!.querySelector<HTMLDetailsElement>('details')!;
  expect(details.open).toBe(false);
  expect(details.textContent).toContain('Shortcut collapse refused.');
  expect(query(fixture, '[data-shortcut-collapse]')!.getAttribute('aria-describedby')).toBe(alert.id);
  expect(query(fixture, '[data-shortcut-collapse]')!.getAttribute('aria-busy')).toBe('true');
  expect(query(fixture, '[data-shortcut-frame]')!.getAttribute('aria-busy')).toBe('true');
});

it('slice 78 pins a collapse failure by the frame, named by the shortcut and watched by its sentence (§24)', () => {
  TestBed.configureTestingModule({ providers: [provideRouter([])] });
  const fixture = render();
  const pinned = fixture.debugElement.query(By.directive(PinnedFailureDirective));
  const pin = pinned.injector.get(PinnedFailureDirective);
  expect(pinned.nativeElement).toBe(query(fixture, '[data-shortcut-frame]'));
  expect(pin.appPinnedFailure()).toBeNull();
  const failure = { sentence: 'Couldn’t collapse “Markdown (Website launch)”. Try again.', reason: null };
  fixture.componentRef.setInput('collapseError', failure); fixture.detectChanges();
  const sentence = query(fixture, '[role="alert"]')!;
  expect(pin.appPinnedFailure()).toBe(failure);
  expect(pin.pinnedFailureSubject()).toBe('Markdown (Website launch)');
  expect(pin.pinnedFailureSentence()).toBe(sentence.id);
  expect(query(fixture, '[data-shortcut-collapse]')!.getAttribute('aria-describedby')).toBe(sentence.id);
});

describe('ShortcutFrame read-only (Slice 79, §26, §31)', () => {
  const readOnly = (value = shortcut()) => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = render(value);
    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();
    return fixture;
  };

  it('has no drag handle or remove, keeps its source link, and its collapse is the toolbar stop', () => {
    const fixture = readOnly();
    expect(query(fixture, '[data-shortcut-drag-handle]')).toBeNull();
    expect(query(fixture, '[data-shortcut-remove]')).toBeNull();
    expect(fixture.debugElement.query(By.css('[cdkDragHandle]'))).toBeNull();
    expect(query(fixture, '[data-shortcut-open-source]')).not.toBeNull();
    expect(query(fixture, '[data-shortcut-collapse]')!.getAttribute('tabindex')).toBe('0');
  });

  it('toggles collapse locally without a shortcut write (Q4 (a))', () => {
    const fixture = readOnly();
    const toggled: unknown[] = [];
    fixture.componentInstance.collapseToggled.subscribe((event) => toggled.push(event));
    const collapse = query(fixture, '[data-shortcut-collapse]')!;
    collapse.click(); fixture.detectChanges();
    expect(collapse.getAttribute('aria-expanded')).toBe('false');
    expect(query(fixture, '[data-shortcut-content]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-shortcut-frame]').classList).toContain('shortcut-frame--collapsed');
    collapse.click(); fixture.detectChanges();
    expect(query(fixture, '[data-shortcut-content]')).not.toBeNull();
    expect(toggled).toEqual([]);
  });

  it('starts from the stored state, keeps the local view across a re-read, and resets when the stored state changes', () => {
    const fixture = readOnly(shortcut({ collapsed: true }));
    const collapse = () => query(fixture, '[data-shortcut-collapse]')!;
    expect(collapse().getAttribute('aria-expanded')).toBe('false');
    collapse().click(); fixture.detectChanges();
    expect(query(fixture, '[data-shortcut-content]')).not.toBeNull();
    // A quiet re-read hands a fresh record with the same stored state: the local view stays.
    fixture.componentRef.setInput('shortcut', shortcut({ collapsed: true })); fixture.detectChanges();
    expect(query(fixture, '[data-shortcut-content]')).not.toBeNull();
    fixture.componentRef.setInput('shortcut', shortcut({ collapsed: false })); fixture.detectChanges();
    fixture.componentRef.setInput('shortcut', shortcut({ collapsed: true })); fixture.detectChanges();
    expect(collapse().getAttribute('aria-expanded')).toBe('false');
    expect(query(fixture, '[data-shortcut-content]')).toBeNull();
  });

  it('gives collapse back the tab stop when the page turns read-only after roving to Remove', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = render();
    query(fixture, '[data-shortcut-remove]')!.focus(); fixture.detectChanges();
    expect(query(fixture, '[data-shortcut-collapse]')!.getAttribute('tabindex')).toBe('-1');
    fixture.componentRef.setInput('readOnly', true); fixture.detectChanges();
    expect(query(fixture, '[data-shortcut-collapse]')!.getAttribute('tabindex')).toBe('0');
  });

  it('is unchanged when live', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = render();
    const toggled: unknown[] = [];
    fixture.componentInstance.collapseToggled.subscribe((event) => toggled.push(event));
    expect(query(fixture, '[data-shortcut-drag-handle]')).not.toBeNull();
    expect(query(fixture, '[data-shortcut-remove]')).not.toBeNull();
    query(fixture, '[data-shortcut-collapse]')!.click(); fixture.detectChanges();
    expect(toggled).toEqual([{ id: 'shortcut-a', collapsed: true }]);
    expect(query(fixture, '[data-shortcut-content]')).not.toBeNull();
  });
});

describe('ShortcutFrame header count (Slice 79, L4-023)', () => {
  const taskListShortcut = () => {
    const value = shortcut();
    return shortcut({ source: { ...value.source, type: 'task-list', config: {} } });
  };
  const sourceTask = (id: string, status = 'todo') =>
    TaskSchema.parse({
      id, projectId: 'project-a', sectionId: 'section-source', title: `Task ${id}`, status, priority: 'medium',
      createdAt: AT, updatedAt: AT, ...(status === 'done' ? { completedAt: AT } : {}),
    });

  it('counts a Task List source after the name, and sets no reportSummary on other types', async () => {
    const gateway = new FakeWorkManagerGateway({ tasks: [sourceTask('task-1'), sourceTask('task-2', 'done')] });
    TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: WORK_MANAGER_GATEWAY, useValue: gateway }] });
    const fixture = render(taskListShortcut());
    await fixture.whenStable();
    fixture.detectChanges();

    const summary = query(fixture, '[data-shortcut-summary]')!;
    expect(summary.textContent?.trim()).toBe('2 tasks');
    expect(query(fixture, '[data-shortcut-title]')!.nextElementSibling).toBe(summary);
    expect(query(fixture, '[data-shortcut-title]')!.textContent?.trim()).toBe('Task List (Website launch)');
    // The tools wrap below a long heading at 375, as before the count; the name truncates instead of the count.
    expect(getComputedStyle(query(fixture, '.shortcut-frame__header')!).flexWrap).toBe('wrap');
    expect(getComputedStyle(summary).flexShrink).toBe('0');

    // The name truncates with an ellipsis in its own span, before the count gives way.
    const name = query(fixture, '[data-shortcut-title] .shortcut-frame__name')!;
    expect(name.textContent?.trim()).toBe('Task List (Website launch)');
    expect([getComputedStyle(name).overflow, getComputedStyle(name).textOverflow]).toEqual(['hidden', 'ellipsis']);

    // Collapsed content is unmounted, so no count is kept current or shown.
    fixture.componentRef.setInput('shortcut', { ...taskListShortcut(), collapsed: true });
    fixture.detectChanges();
    expect(query(fixture, '[data-shortcut-summary]')).toBeNull();

    TestBed.resetTestingModule();
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      TestBed.configureTestingModule({ providers: [provideRouter([])] });
      const markdown = render();
      expect(markdown.componentInstance.contentInputs()).not.toHaveProperty('reportSummary');
      expect(query(markdown, '[data-shortcut-summary]')).toBeNull();
      expect(error.mock.calls.flat().join(' ')).not.toContain('NG0303');
    } finally {
      error.mockRestore();
    }
  });
});

// Slice 85.1 R8: a shortcut's Section menu offers Collapse, Move up, Move down and Remove.
describe('ShortcutFrame on touch (85.1 R8)', () => {
  let original: typeof globalThis.matchMedia;
  beforeEach(() => {
    original = globalThis.matchMedia;
    Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: (query: string) => ({
      matches: query.includes('pointer: coarse'), media: query, addEventListener: () => {}, removeEventListener: () => {},
    }) });
  });
  afterEach(() => { Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: original }); });

  it('renders one Section button whose menu has the shortcut’s four tools', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = render();
    fixture.componentRef.setInput('last', true);
    fixture.detectChanges();
    expect(query(fixture, '[data-section-menu-open]')?.getAttribute('aria-label')).toMatch(/^Section tools for /);
    expect(query(fixture, '[data-shortcut-remove]')).toBeNull();
    const items = [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[data-section-menu] [role="menuitem"]')];
    expect(items.map((item) => item.querySelector('.menu__label')?.textContent?.trim())).toEqual(['Collapse', 'Move up', 'Move down', 'Remove']);
    expect(items[2]!.getAttribute('aria-disabled')).toBe('true');
    const removed = vi.fn();
    fixture.componentInstance.removeRequested.subscribe(removed);
    items[3]!.click();
    expect(removed).toHaveBeenCalledTimes(1);
  });

  // Slice 85.2 K2: a shortcut's menu has no Settings, so it takes the Collapse rule only.
  it('describes the Collapse item by the shortcut’s collapse error while it shows', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = render();
    const collapse = () => query(fixture, '[data-section-menu] [data-section-menu-item="collapse"]')!;
    expect(collapse().hasAttribute('aria-describedby')).toBe(false);
    fixture.componentRef.setInput('collapseError', { sentence: 'Couldn’t collapse the shortcut. Try again.', reason: 'offline' });
    fixture.detectChanges();
    const id = collapse().getAttribute('aria-describedby');
    expect(id).toBe(`shortcut-collapse-error-${fixture.componentInstance.shortcut().id}`);
    expect((fixture.nativeElement as HTMLElement).querySelector(`#${id}`)).not.toBeNull();
  });
});

// Slice 85.5 step 6a (design review round 2, item 19): in grid, Up and Down still move one place in the order, which
// is the grid's reading order; the grip says so in a hint shown with its keyboard focus and named as its description.
describe('ShortcutFrame — the grid grip’s hint (Slice 85.5, step 6a)', () => {
  beforeEach(() => TestBed.configureTestingModule({ providers: [provideRouter([])] }));

  it('in grid the grip is described by the reading-order hint', () => {
    const fixture = render();
    fixture.componentRef.setInput('widthMode', 'grid');
    fixture.detectChanges();
    const grip = query(fixture, '[data-shortcut-drag-handle]')!;
    const id = grip.getAttribute('aria-describedby');
    expect(id).toBeTruthy();
    const hint = fixture.nativeElement.querySelector(`[id="${id}"]`) as HTMLElement;
    expect(hint.textContent?.trim()).toBe('Up and Down move in reading order.');
    expect(hint.getAttribute('role')).toBe('tooltip');
    // It follows the grip, so the grip's keyboard focus shows it.
    expect(grip.nextElementSibling).toBe(hint);
  });

  // Design review round 3 (accessibility, item 6): in flow the grip says what its keys do too, with no visible hint.
  it('in flow, and without a width mode, the grip is described by "Up and Down move it one place." with no visible hint', () => {
    const fixture = render();
    for (const mode of ['flow', null] as const) {
      fixture.componentRef.setInput('widthMode', mode);
      fixture.detectChanges();
      const grip = query(fixture, '[data-shortcut-drag-handle]')!;
      const id = grip.getAttribute('aria-describedby');
      expect(id).toBeTruthy();
      const description = fixture.nativeElement.querySelector(`[id="${id}"]`) as HTMLElement;
      expect(description.textContent?.trim()).toBe('Up and Down move it one place.');
      expect(description.classList).toContain('visually-hidden');
      expect(query(fixture, 'app-move-hint')).toBeNull();
    }
  });

  it('Escape hides it with focus kept (WCAG 1.4.13); leaving the grip resets it', () => {
    const fixture = render();
    fixture.componentRef.setInput('widthMode', 'grid');
    fixture.detectChanges();
    const grip = query(fixture, '[data-shortcut-drag-handle]')!;
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    grip.dispatchEvent(escape);
    fixture.detectChanges();
    expect(query(fixture, 'app-move-hint')!.classList).toContain('move-hint--dismissed');
    grip.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    fixture.detectChanges();
    expect(query(fixture, 'app-move-hint')!.classList).not.toContain('move-hint--dismissed');
  });
});
