import { Component, input } from '@angular/core';
import { DeferBlockBehavior, TestBed } from '@angular/core/testing';
import { ProjectSchema, type Project } from '@cwm/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { provideRouter } from '@angular/router';
import { WORK_MANAGER_GATEWAY } from '../../core/gateway/work-manager-gateway';
import { FakeWorkManagerGateway } from '../../core/gateway/testing/fake-gateway';
import { LIVE_UPDATES } from '../../core/live/live-updates';
import { FakeLiveUpdates } from '../../core/live/testing/fake-live-updates';
import type { BreadcrumbItem } from '../../shared/components/breadcrumb/breadcrumb';
import { ProjectHeader } from './project-header';

const root = (overrides: Record<string, unknown> = {}): Project => ProjectSchema.parse({
  id: 'project-a', workspaceId: 'workspace-demo', kind: 'root', name: 'Website launch', icon: '🚀',
  status: 'on_hold', targetDate: '2026-09-30', projectLayoutMode: 'flow',
  createdAt: '2026-08-27T16:00:00.000Z', updatedAt: '2026-08-27T16:00:00.000Z', ...overrides,
});

const originals = [
  { target: HTMLElement.prototype, key: 'hidePopover', descriptor: Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'hidePopover') },
  ...['showModal', 'close'].map((key) => ({ target: HTMLDialogElement.prototype, key, descriptor: Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, key) })),
];
afterEach(() => {
  TestBed.resetTestingModule();
  for (const { target, key, descriptor } of originals) {
    if (descriptor) Object.defineProperty(target, key, descriptor);
    else Reflect.deleteProperty(target, key);
  }
});
beforeEach(() => {
  Object.defineProperty(HTMLElement.prototype, 'hidePopover', { configurable: true, value() {
    this.dispatchEvent(Object.assign(new Event('toggle'), { newState: 'closed', oldState: 'open' }));
  } });
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.setAttribute('open', ''); } });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value() { this.removeAttribute('open'); } });
});

const render = async (project = root(), breadcrumb: readonly BreadcrumbItem[] = []) => {
  TestBed.configureTestingModule({ deferBlockBehavior: DeferBlockBehavior.Playthrough, providers: [
    provideRouter([]),
    { provide: WORK_MANAGER_GATEWAY, useValue: new FakeWorkManagerGateway({ projects: [root(), project] }) },
    { provide: LIVE_UPDATES, useValue: new FakeLiveUpdates() },
  ] });
  const fixture = TestBed.createComponent(ProjectHeader);
  fixture.componentRef.setInput('project', project);
  fixture.componentRef.setInput('breadcrumb', breadcrumb);
  fixture.componentRef.setInput('progress', 50);
  fixture.detectChanges();
  await fixture.whenStable();
  return fixture;
};
type HeaderFixture = Awaited<ReturnType<typeof render>>;
const query = (fixture: HeaderFixture, selector: string) => fixture.nativeElement.querySelector(selector) as HTMLElement;
const settle = async (fixture: HeaderFixture) => { fixture.detectChanges(); await fixture.whenStable(); fixture.detectChanges(); };
const openMore = async (fixture: HeaderFixture) => {
  query(fixture, '[data-project-more]').focus();
  query(fixture, '[data-project-more-menu]').dispatchEvent(Object.assign(new Event('toggle'), { newState: 'open', oldState: 'closed' }));
  await settle(fixture);
};
const edit = async (fixture: HeaderFixture) => {
  await openMore(fixture);
  query(fixture, '[data-project-edit-details]').click();
  await settle(fixture);
};
const change = (fixture: HeaderFixture, selector: string, value: string) => {
  const field = query(fixture, selector) as HTMLInputElement;
  field.value = value;
  field.dispatchEvent(new Event('input', { bubbles: true }));
};

describe('ProjectHeader lifts (§26)', () => {
  it('renders project identity and a route landing', async () => {
    const fixture = await render();
    expect(query(fixture, '[data-project-name]').textContent).toContain('Website launch');
    expect(query(fixture, '[data-project-name]').hasAttribute('data-route-focus')).toBe(true);
    expect(query(fixture, '[data-project-progress]').textContent).toContain('50%');
    fixture.componentRef.setInput('progress', 0);
    await settle(fixture);
    expect(query(fixture, '[data-project-progress]').textContent).toContain('0%');
  });

  // Slice 81, Q6 (i): the h1 names the current page; on a root's other pages that is the page, and the
  // project's name is the path's first step (L7-018).
  it('names a root’s other page in its h1, the page’s one heading and route landing', async () => {
    const fixture = await render(root(), [{ label: 'Website launch', link: ['/projects', 'project-1'] }, { label: 'Todos', link: null }]);
    fixture.componentRef.setInput('heading', 'Todos');
    await settle(fixture);
    const heading = query(fixture, 'h1');

    expect(heading.textContent?.trim()).toBe('Todos');
    expect(heading.hasAttribute('data-page-heading')).toBe(true);
    expect(heading.hasAttribute('data-route-page-focus')).toBe(true);
    expect(query(fixture, '[data-project-name]')).toBeNull();
    expect(fixture.nativeElement.querySelectorAll('h1')).toHaveLength(1);
  });

  it('names the project in its h1 when the page is the project’s own', async () => {
    const fixture = await render();
    const heading = query(fixture, 'h1');

    expect(heading.textContent?.trim()).toBe('Website launch');
    expect(heading.hasAttribute('data-project-name')).toBe(true);
    expect(heading.hasAttribute('data-page-heading')).toBe(true);
  });

  it('keeps the standalone archive button on project Home only', async () => {
    const fixture = await render();
    const button = () => query(fixture, '[data-facts-open-archive]');
    expect(button().textContent?.trim()).toBe('Project archive');
    expect(button().closest('[data-project-pane-footer]')).not.toBeNull();
    fixture.componentRef.setInput('heading', 'Todos');
    await settle(fixture);
    expect(button()).toBeNull();
    fixture.componentRef.setInput('heading', null);
    fixture.componentRef.setInput('project', root({ id: 'project-b', kind: 'subproject', parentProjectId: 'project-a' }));
    await settle(fixture);
    expect(button()).toBeNull();
    fixture.componentRef.setInput('project', root({ id: 'project-b', kind: 'subproject', parentProjectId: 'project-a', basePage: true }));
    await settle(fixture);
    expect(button()).toBeNull();
  });

  it('names the progress fact’s state, never "Not available" (§39, L4-017)', async () => {
    const fixture = await render();
    const fact = () => query(fixture, '[data-project-progress]');
    fixture.componentRef.setInput('progress', 'pending');
    await settle(fixture);
    expect(fact().textContent?.trim()).toBe('Measuring…');
    expect(query(fixture, '[data-project-progress-pending]')).toBeTruthy();
    expect(fact().querySelector('[role="status"], [role="alert"], [aria-busy]')).toBeNull();
    fixture.componentRef.setInput('progress', 'empty');
    await settle(fixture);
    expect(fact().textContent?.trim()).toBe('No tasks to measure');
    fixture.componentRef.setInput('progress', 'failed');
    await settle(fixture);
    expect(fact().textContent?.trim()).toBe('Couldn’t load');
    expect(query(fixture, '[data-project-progress-failed]')).toBeTruthy();
    for (const value of ['pending', 'empty', 'failed', 0] as const) {
      fixture.componentRef.setInput('progress', value);
      await settle(fixture);
      expect(fact().textContent).not.toContain('Not available');
    }
  });

  it('uses a native menu invoker, focuses the first item, and navigates menu keys', async () => {
    const fixture = await render();
    expect(query(fixture, '[data-project-more]').getAttribute('aria-haspopup')).toBe('menu');
    expect(query(fixture, '[data-project-more-menu]').getAttribute('popover')).toBe('auto');
    await openMore(fixture);
    const first = query(fixture, '[data-project-edit-details]');
    expect(document.activeElement).toBe(first);
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'End', bubbles: true }));
    expect(document.activeElement).toBe(query(fixture, '[data-project-archive]'));
    first.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await settle(fixture);
    expect(query(fixture, '[data-project-more]').getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(query(fixture, '[data-project-more]'));
  });

  it('emits only a changed status and restores the opener', async () => {
    const fixture = await render();
    const requested = vi.fn();
    fixture.componentInstance.statusRequested.subscribe(requested);
    await openMore(fixture);
    query(fixture, '[data-status="on_hold"]').click();
    expect(requested).not.toHaveBeenCalled();
    await openMore(fixture);
    query(fixture, '[data-status="active"]').click();
    expect(requested).toHaveBeenCalledExactlyOnceWith('active');
    expect(document.activeElement).toBe(query(fixture, '[data-project-more]'));
  });

  for (const status of ['active', 'archived'] as const) {
    it(`separates Open archive from the status group (${status})`, async () => {
      const fixture = await render(root({ status }));
      const openArchive = query(fixture, '[data-project-open-archive]');
      expect(openArchive.previousElementSibling?.getAttribute('role')).toBe('separator');
      expect(openArchive.previousElementSibling?.previousElementSibling?.getAttribute('aria-label')).toBe('Status');
    });
  }

  it('opens the root archive from child details and preserves the edit draft on dismissal', async () => {
    const fixture = await render(root({ id: 'project-b', kind: 'subproject', parentProjectId: 'project-a' }));
    fixture.componentRef.setInput('archiveContext', {
      rootProjectId: 'project-a', projectId: 'project-b', projectLayoutMode: 'flow',
      readOnly: false, restoreBlocked: false, onProjectDataChange: vi.fn(), onProjectHierarchyChange: vi.fn(),
    });
    await edit(fixture);
    change(fixture, '[data-project-rename-input]', 'Draft');
    query(fixture, '[data-details-open-archive]').click();
    await settle(fixture);
    expect(query(fixture, 'dialog[open][data-project-archive-dialog] [data-archive-page]')).toBeTruthy();
    expect((TestBed.inject(WORK_MANAGER_GATEWAY) as FakeWorkManagerGateway).calls).toContainEqual({
      method: 'archive.get', argument: 'project-a',
    });
    query(fixture, '[data-archive-close]').click();
    await settle(fixture);
    expect(query(fixture, '[data-project-archive-dialog]')).toBeNull();
    expect((query(fixture, '[data-project-rename-input]') as HTMLInputElement).value).toBe('Draft');
    expect(document.activeElement).toBe(query(fixture, '[data-details-open-archive]'));
  });

  it('offers promotion on a base page without work facts or optional-page management', async () => {
    const fixture = await render(root({ id: 'project-b', kind: 'subproject', parentProjectId: 'project-a', basePage: true }));
    await openMore(fixture);
    for (const selector of ['[data-project-status]', '[data-project-progress]', '[data-project-status-option]', '[data-project-pages]', '[data-project-add-workstream]']) {
      expect(query(fixture, selector)).toBeNull();
    }
    const promote = vi.fn();
    fixture.componentInstance.makeWorkstreamRequested.subscribe(promote);
    query(fixture, '[data-make-workstream]').click();
    expect(promote).toHaveBeenCalledOnce();
    await edit(fixture);
    expect(query(fixture, '[data-project-target-date-input]')).toBeNull();
  });

  it('saves changed details once and closes unchanged details without writing', async () => {
    const fixture = await render();
    const save = vi.fn().mockResolvedValue(true);
    fixture.componentRef.setInput('saveDetails', save);
    await edit(fixture);
    query(fixture, '[data-project-details-save]').click();
    await settle(fixture);
    expect(save).not.toHaveBeenCalled();
    await edit(fixture);
    change(fixture, '[data-project-rename-input]', 'Refit');
    change(fixture, '[data-project-description-input]', 'Rooms');
    query(fixture, '[data-project-target-date-clear]').click();
    query(fixture, '[data-project-details-save]').click();
    await settle(fixture);
    expect(save).toHaveBeenCalledExactlyOnceWith({ name: 'Refit', description: 'Rooms', targetDate: null });
    expect(query(fixture, '[data-project-details-dialog]')).toBeNull();
    expect(document.activeElement).toBe(query(fixture, '[data-project-more]'));
  });

  it('refuses blank names and asks to discard on repeated Escape and Cancel', async () => {
    const fixture = await render();
    await edit(fixture);
    change(fixture, '[data-project-rename-input]', ' ');
    query(fixture, '[data-project-details-save]').click();
    await settle(fixture);
    expect(query(fixture, '[role="alert"]').textContent).toContain('name');
    const dialog = query(fixture, '[data-project-details-dialog]');
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    await settle(fixture);
    expect(query(fixture, '[data-project-discard-confirm]')).toBeTruthy();
    query(fixture, '[data-project-keep-editing]').click();
    query(fixture, '[data-project-details-cancel]').click();
    await settle(fixture);
    expect(query(fixture, '[data-project-discard-confirm]')).toBeTruthy();
    query(fixture, '[data-project-discard]').click();
    await settle(fixture);
    expect(query(fixture, '[data-project-details-dialog]')).toBeNull();
  });

  it('preserves dirty fields on refresh while clean fields follow it', async () => {
    const fixture = await render(root({ description: 'Old' }));
    await edit(fixture);
    change(fixture, '[data-project-rename-input]', 'My draft');
    fixture.componentRef.setInput('project', root({ name: 'Remote', description: 'New', targetDate: '2026-10-20' }));
    await settle(fixture);
    expect((query(fixture, '[data-project-rename-input]') as HTMLInputElement).value).toBe('My draft');
    expect((query(fixture, '[data-project-description-input]') as HTMLInputElement).value).toBe('New');
    expect((query(fixture, '[data-project-target-date-input]') as HTMLInputElement).value).toBe('20 Oct 2026');
  });

  it('asks to discard on a backdrop click and blocks dismissal while saving', async () => {
    const fixture = await render();
    let finish!: (value: boolean) => void;
    fixture.componentRef.setInput('saveDetails', () => new Promise<boolean>((resolve) => { finish = resolve; }));
    await edit(fixture);
    change(fixture, '[data-project-rename-input]', 'Refit');
    const dialog = query(fixture, '[data-project-details-dialog]');
    dialog.dispatchEvent(new MouseEvent('click', { bubbles: true, clientX: -1, clientY: -1 }));
    await settle(fixture);
    expect(query(fixture, '[data-project-discard-confirm]')).toBeTruthy();
    query(fixture, '[data-project-keep-editing]').click();
    query(fixture, '[data-project-details-save]').click();
    fixture.detectChanges();
    query(fixture, '[data-project-details-cancel]').click();
    dialog.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(query(fixture, '[data-project-details-dialog]')).toBeTruthy();
    expect(query(fixture, '[data-project-discard-confirm]')).toBeNull();
    finish(true);
    await settle(fixture);
    expect(query(fixture, '[data-project-details-dialog]')).toBeNull();
  });

  it('owns failed-save errors and clears the dismissed dialog error', async () => {
    const fixture = await render();
    const clear = vi.fn();
    fixture.componentRef.setInput('clearWriteError', clear);
    fixture.componentRef.setInput('saveDetails', async () => false);
    await edit(fixture);
    change(fixture, '[data-project-rename-input]', 'Refit');
    fixture.componentRef.setInput('writeError', { sentence: 'Couldn’t save the details of “Home renovation”. Try again.', reason: 'Refused' });
    query(fixture, '[data-project-details-save]').click();
    await settle(fixture);
    expect(query(fixture, '[data-project-write-error]')).toBeNull();
    expect(query(fixture, '[data-project-details-dialog] [role="alert"]').textContent?.trim()).toBe('Couldn’t save the details of “Home renovation”. Try again.');
    expect(query(fixture, '[data-project-details-dialog] details').textContent).toContain('Refused');
    query(fixture, '[data-project-details-cancel]').click();
    await settle(fixture);
    query(fixture, '[data-project-discard]').click();
    expect(clear).toHaveBeenCalled();
  });

  it('confirms archive in a modal, closes on refusal, and restores focus', async () => {
    const fixture = await render();
    const archive = vi.fn().mockResolvedValue(false);
    fixture.componentRef.setInput('confirmArchive', archive);
    await openMore(fixture);
    query(fixture, '[data-project-archive]').click();
    await settle(fixture);
    expect(query(fixture, '[data-project-archive-confirm]').tagName).toBe('DIALOG');
    query(fixture, '[data-project-archive-cancel]').click();
    await settle(fixture);
    expect(archive).not.toHaveBeenCalled();
    await openMore(fixture);
    query(fixture, '[data-project-archive]').click();
    await settle(fixture);
    query(fixture, '[data-project-archive-confirm-yes]').click();
    await settle(fixture);
    expect(archive).toHaveBeenCalledOnce();
    expect(query(fixture, '[data-project-archive-confirm]')).toBeNull();
    expect(document.activeElement).toBe(query(fixture, '[data-project-more]'));
  });
});

describe('ProjectHeader path and phone fold (Slice 81, L7-004, Q10 (a))', () => {
  const cabinets = root({ id: 'project-cabinets', kind: 'subproject', parentProjectId: 'project-kitchen', name: 'Cabinets', description: 'Doors and hinges' });

  it('names More and its menu for a work item, and keeps a root’s project names (Slice 84 R4.4)', async () => {
    const workstream = await render(cabinets);
    expect(query(workstream, '[data-project-more]').getAttribute('aria-label')).toBe('More work item actions');
    expect(query(workstream, '[data-project-more-menu]').getAttribute('aria-label')).toBe('Work item actions');
    TestBed.resetTestingModule();
    const project = await render();
    expect(query(project, '[data-project-more]').getAttribute('aria-label')).toBe('More project actions');
    expect(query(project, '[data-project-more-menu]').getAttribute('aria-label')).toBe('Project actions');
  });
  const path: BreadcrumbItem[] = [
    { label: 'Home renovation', link: ['/projects', 'project-renovation'] },
    { label: 'Kitchen', link: ['/projects', 'project-kitchen'] },
    { label: 'Cabinets', link: null },
  ];

  it('draws the breadcrumb above the name, and none for an empty path', async () => {
    const fixture = await render(cabinets, path);
    const nav = query(fixture, 'nav[aria-label="Breadcrumb"]');
    expect([...nav.querySelectorAll('a')].map((link) => link.textContent?.trim())).toEqual(['Home renovation', 'Kitchen']);
    expect(nav.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('Cabinets');
    expect(nav.compareDocumentPosition(query(fixture, '[data-project-name]')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();

    fixture.componentRef.setInput('breadcrumb', []);
    await settle(fixture);
    expect(query(fixture, 'nav[aria-label="Breadcrumb"]')).toBeNull();
  });

  // Slice 85.1 R9 changes this with intent: Details ends the facts line, after the name row (the
  // order is asserted in "ProjectHeader phone rows" below).
  it('folds the description and the facts behind a Details disclosure on the facts line', async () => {
    const fixture = await render(cabinets, path);
    const toggle = query(fixture, '[data-project-details-toggle]') as HTMLButtonElement;
    const region = query(fixture, '[data-project-details]');
    expect(toggle.tagName).toBe('BUTTON');
    expect(toggle.textContent?.trim()).toBe('Details');
    expect(toggle.getAttribute('aria-controls')).toBe(region.id);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(region.querySelector('[data-project-description]')).not.toBeNull();
    expect(region.querySelector('[data-project-status]')).not.toBeNull();
    // Slice 82.3 R3.3: the chip says the shared label, "On hold", with no capitalize rule.
    expect(region.querySelector('[data-project-status]')?.textContent?.trim()).toBe('On hold');
    expect(region.querySelector('[data-project-target-date]')).not.toBeNull();
    // Slice 84 R3.2: the date in words, its ISO in datetime.
    expect(region.querySelector('[data-project-target-date] time')?.textContent?.trim()).toBe('30 Sep 2026');
    expect(region.querySelector('[data-project-target-date] time')?.getAttribute('datetime')).toBe('2026-09-30');
    expect(query(fixture, 'header').classList).toContain('project-header--has-path');
    expect(query(fixture, '[data-project-more]').compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(region.hasAttribute('data-open')).toBe(false);

    toggle.click();
    await settle(fixture);
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(region.hasAttribute('data-open')).toBe(true);

    toggle.click();
    await settle(fixture);
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(region.hasAttribute('data-open')).toBe(false);
  });

  it('keeps Details on the facts line after the name row when there is no path', async () => {
    const fixture = await render(root(), []);
    const toggle = query(fixture, '[data-project-details-toggle]');
    expect(query(fixture, 'header').classList).not.toContain('project-header--has-path');
    expect(fixture.nativeElement.querySelectorAll('[data-project-details-toggle]').length).toBe(1);
    expect(query(fixture, '[data-project-summary]').contains(toggle)).toBe(true);
    expect(query(fixture, '.project-header__actions').compareDocumentPosition(toggle) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });
});

// Slice 85.1 R9 (C85-L1-007, Open question 7 (a)): below 48rem the header is four rows, read in the
// order they are seen: the path (the parent step only), the icon, h1 and More, the facts line (status
// pill, due date, Details) and the history row.
@Component({
  selector: 'app-header-host',
  imports: [ProjectHeader],
  template: `<app-project-header [project]="project()" [breadcrumb]="breadcrumb()" [progress]="50">
    <div projectHistoryControls data-history-stub><button type="button">Undo</button></div>
  </app-project-header>`,
})
class HeaderHost {
  readonly project = input.required<Project>();
  readonly breadcrumb = input<readonly BreadcrumbItem[]>([]);
}

describe('ProjectHeader phone rows (Slice 85.1 R9)', () => {
  const cabinets = root({ id: 'project-cabinets', kind: 'subproject', parentProjectId: 'project-kitchen', name: 'Cabinets', description: 'Doors and hinges' });
  const path: BreadcrumbItem[] = [
    { label: 'Home renovation', link: ['/projects', 'project-renovation'] },
    { label: 'Kitchen', link: ['/projects', 'project-kitchen'] },
    { label: 'Cabinets', link: null },
  ];
  const host = async (project: Project, breadcrumb: readonly BreadcrumbItem[]) => {
    TestBed.configureTestingModule({ deferBlockBehavior: DeferBlockBehavior.Playthrough, providers: [
    provideRouter([]),
    { provide: WORK_MANAGER_GATEWAY, useValue: new FakeWorkManagerGateway({ projects: [root(), project] }) },
    { provide: LIVE_UPDATES, useValue: new FakeLiveUpdates() },
  ] });
    const fixture = TestBed.createComponent(HeaderHost);
    fixture.componentRef.setInput('project', project);
    fixture.componentRef.setInput('breadcrumb', breadcrumb);
    fixture.detectChanges();
    await fixture.whenStable();
    return fixture.nativeElement as HTMLElement;
  };
  const follows = (a: Element, b: Element) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

  it('reads path, the h1 row, the facts line, then history', async () => {
    const element = await host(cabinets, path);
    const order = ['nav[aria-label="Breadcrumb"]', '[data-page-heading]', '[data-project-more]', '[data-project-summary]', '[data-history-stub]']
      .map((selector) => element.querySelector(selector)!);
    order.forEach((node, index) => expect(node, String(index)).not.toBeNull());
    for (let index = 1; index < order.length; index++) expect(follows(order[index - 1]!, order[index]!), String(index)).toBe(true);
    const summary = element.querySelector('[data-project-summary]')!;
    const toggle = element.querySelector('[data-project-details-toggle]')!;
    expect(summary.contains(toggle)).toBe(true);
    expect(element.querySelectorAll('[data-project-details-toggle]')).toHaveLength(1);
  });

  it('puts the status pill and the due date on the facts line, outside the folded details', async () => {
    const element = await host(cabinets, path);
    const summary = element.querySelector('[data-project-summary]')!;
    const details = element.querySelector('[data-project-details]')!;
    const status = summary.querySelector('[data-project-summary-status]')!;
    expect(status.textContent?.trim()).toBe('On hold');
    expect(status.classList).toContain('pill');
    expect(details.contains(status)).toBe(false);
    expect(summary.querySelector('[data-project-summary-date] time')?.textContent?.trim()).toBe('30 Sep 2026');
    expect(summary.querySelector('[data-project-summary-date]')?.textContent).toContain('Due');
  });

  it('marks the path to show only its parent step on a phone', async () => {
    const element = await host(cabinets, path);
    expect(element.querySelector('app-breadcrumb')?.classList).toContain('project-header__path');
    expect(element.querySelector('nav[aria-label="Breadcrumb"]')?.classList).toContain('breadcrumb--parent-narrow');
  });
});
