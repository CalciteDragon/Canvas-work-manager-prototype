import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ProjectSchema, type ArchivedProjectsResult, type OperationHistorySummary, type OperationReceipt, type ProjectWriteResult } from '@cwm/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GatewayError } from '../../../core/gateway/gateway-error';
import { FakeWorkManagerGateway } from '../../../core/gateway/testing/fake-gateway';
import { WORK_MANAGER_GATEWAY } from '../../../core/gateway/work-manager-gateway';
import { ArchivedProjectsPage } from './archived-projects-page';
import { LIVE_UPDATES } from '../../../core/live/live-updates';
import { FakeLiveUpdates } from '../../../core/live/testing/fake-live-updates';

const popoverMethods = ['showPopover', 'hidePopover'].map(key => ({ key, descriptor: Object.getOwnPropertyDescriptor(HTMLElement.prototype, key) }));
beforeEach(() => {
  for (const { key } of popoverMethods) Object.defineProperty(HTMLElement.prototype, key, { configurable: true, value: vi.fn() });
  vi.stubGlobal('ResizeObserver', class {
    private connected = true;
    constructor(private readonly callback: ResizeObserverCallback) {}
    observe(target: Element): void {
      queueMicrotask(() => {
        if (this.connected) this.callback([{ target, contentRect: { width: 100, height: 30 } } as ResizeObserverEntry], this as unknown as ResizeObserver);
      });
    }
    disconnect(): void { this.connected = false; }
  });
});
afterEach(() => {
  TestBed.resetTestingModule();
  vi.unstubAllGlobals();
  for (const { key, descriptor } of popoverMethods) {
    if (descriptor) Object.defineProperty(HTMLElement.prototype, key, descriptor);
    else Reflect.deleteProperty(HTMLElement.prototype, key);
  }
});
const project = ProjectSchema.parse({ id: 'archived-page', workspaceId: 'workspace-demo', kind: 'root', name: 'Past launch',
  status: 'archived', projectLayoutMode: 'flow', createdAt: '2026-09-01T00:00:00.000Z', updatedAt: '2026-09-01T00:00:00.000Z' });
const receipt = { historyId: 'history-past', actionId: 'action-restore', operation: 'project.reactivate', revision: 2,
  label: 'Restored "Past launch"', createdAt: '2026-09-02T00:00:00.000Z', expiresAt: '2026-09-09T00:00:00.000Z' } as OperationReceipt;
const summaryHolding = (held: OperationReceipt): OperationHistorySummary => ({ projectId: project.id, historyId: held.historyId, revision: held.revision,
  undo: { actionId: held.actionId, operation: held.operation, label: held.label, expiresAt: held.expiresAt, blockedBy: null }, redo: null, blockedBy: null });
const archived: ArchivedProjectsResult = { items: [{ project, breadcrumb: [{ projectId: project.id, name: project.name }] }] };

const render = async (gateway = new FakeWorkManagerGateway({ projects: [project], archivedProjects: archived })) => {
  const live = new FakeLiveUpdates();
  TestBed.configureTestingModule({ providers: [provideRouter([]), { provide: WORK_MANAGER_GATEWAY, useValue: gateway }, { provide: LIVE_UPDATES, useValue: live }] });
  const fixture = TestBed.createComponent(ArchivedProjectsPage);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, gateway, live };
};

describe('ArchivedProjectsPage (Slice 44)', () => {
  it('omits the status selector for a base page', async () => {
    const child = ProjectSchema.parse({ ...project, kind: 'subproject', parentProjectId: 'project-parent', basePage: true });
    const { fixture } = await render(new FakeWorkManagerGateway({ projects: [child],
      archivedProjects: { items: [{ project: child, breadcrumb: [{ projectId: child.id, name: child.name }] }] },
    }));
    expect(fixture.nativeElement.querySelector('[data-restore-status]')).toBeNull();
    expect(fixture.nativeElement.querySelector('[data-restore-action]')).toBeTruthy();
  });

  // Slice 81 (L7-010): a Settings child says where it is, with the way back.
  it('draws "Settings › Archived projects" above its heading', async () => {
    const { fixture } = await render();
    const nav = (fixture.nativeElement as HTMLElement).querySelector('nav[aria-label="Breadcrumb"]')!;
    expect(nav.querySelector('a')?.textContent?.trim()).toBe('Settings');
    expect(nav.querySelector('a')?.getAttribute('href')).toBe('/settings');
    expect(nav.querySelector('[aria-current="page"]')?.textContent?.trim()).toBe('Archived projects');
    expect(nav.compareDocumentPosition(fixture.nativeElement.querySelector('h1')) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  // Slice 82.3 R4.3 (Gate 1 L7-009): says plainly where archived content is.
  it('says archived sections and tasks are only in their project’s Archive, under More › Open archive', async () => {
    const { fixture } = await render();
    const intro = (fixture.nativeElement as HTMLElement).querySelector('.archived-projects__header p')!;
    expect(intro.textContent?.trim()).toBe(
      'Restore a project to bring it back to the workspace. Archived sections and tasks are only in their project’s Archive, under More › Open archive.',
    );
  });

  it('closes a restore toast on persona reload outside a project shell', async () => {
    const { fixture, gateway, live } = await render();
    const host = fixture.nativeElement as HTMLElement;
    const select = host.querySelector<HTMLSelectElement>('[data-restore-status]')!;
    select.value = 'active'; select.dispatchEvent(new Event('change')); fixture.detectChanges();
    gateway.options.archivedProjects = { items: [] };
    host.querySelector<HTMLButtonElement>('[data-restore-action]')!.click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(fixture.componentInstance.toast.state()).not.toBeNull();
    live.emit({ type: 'prototype.reloaded', entityId: 'seed' });
    await fixture.whenStable(); fixture.detectChanges();
    expect(fixture.componentInstance.toast.state()).toBeNull();
  });
  // Slice 82.3 R3.4 (C82-CL-04): the same toast as Archive's, "Go to it" and Undo.
  it('confirms the restored name and status with Go to it and a saving Undo until the history read answers', async () => {
    const { fixture, gateway } = await render();
    const host = fixture.nativeElement as HTMLElement;
    const select = host.querySelector<HTMLSelectElement>('[data-restore-status]')!;
    select.value = 'on_hold'; select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    gateway.options.archivedProjects = { items: [] };
    gateway.projects.update = async () => ({ project: { ...project, status: 'on_hold' }, operation: receipt, cascaded: [] });
    let answer!: (summary: OperationHistorySummary) => void;
    gateway.history.summary = vi.fn(() => new Promise<OperationHistorySummary>((resolve) => { answer = resolve; }));
    const restore = host.querySelector<HTMLButtonElement>('[data-restore-action]')!;
    restore.focus(); restore.click();
    await vi.waitFor(() => expect(gateway.history.summary).toHaveBeenCalledWith(project.id));
    fixture.detectChanges();
    expect(host.querySelector('[data-toast] .toast__message')?.textContent?.trim()).toBe('Restored Past launch as On hold.');
    const go = host.querySelector<HTMLAnchorElement>('[data-restore-open]');
    expect(go?.textContent?.trim()).toBe('Go to it');
    expect(go?.getAttribute('href')).toBe('/projects/archived-page');
    expect(host.querySelector('[data-restore-undo]')?.getAttribute('aria-label')).toBe('Undo (saving…)');
    answer(summaryHolding(receipt));
    await fixture.whenStable(); fixture.detectChanges();
    expect(fixture.componentInstance.toast.state()).not.toBeNull();
    expect(host.querySelector('[data-restore-undo]')?.getAttribute('aria-label')).toBe('Undo');
    expect(host.querySelector('[data-restore-undo]')?.getAttribute('aria-disabled')).toBeNull();
    expect(document.activeElement).toBe(go);
  });
  it('undoes the restore from the toast and lists the project again', async () => {
    const gateway = new FakeWorkManagerGateway({ projects: [project], archivedProjects: archived, historySummaries: [summaryHolding(receipt)] });
    const { fixture } = await render(gateway);
    const host = fixture.nativeElement as HTMLElement;
    gateway.options.archivedProjects = { items: [] };
    gateway.projects.update = async () => ({ project: { ...project, status: 'active' }, operation: receipt, cascaded: [] });
    host.querySelector<HTMLButtonElement>('[data-restore-action]')!.click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(host.querySelector('[data-archived-project]')).toBeNull();
    gateway.transitionAnswers.push({ direction: 'undo', actionId: receipt.actionId, result: { operation: 'project.reactivate' } as never,
      summary: { projectId: project.id, historyId: receipt.historyId, revision: 3, undo: null, redo: null, blockedBy: null } });
    gateway.options.archivedProjects = archived;
    host.querySelector<HTMLButtonElement>('[data-restore-undo]')!.click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(gateway.calls.some(({ method }) => method === 'history.transition')).toBe(true);
    expect(host.querySelector('[data-toast] .toast__message')?.textContent?.trim()).toBe('Undid: Restored “Past launch”.');
    expect(host.querySelector('[data-archived-project]')).not.toBeNull();
  });
  it('shows the history store\'s own refusal when Undo is refused', async () => {
    const gateway = new FakeWorkManagerGateway({ projects: [project], archivedProjects: archived, historySummaries: [summaryHolding(receipt)] });
    const { fixture } = await render(gateway);
    const host = fixture.nativeElement as HTMLElement;
    gateway.options.archivedProjects = { items: [] };
    gateway.projects.update = async () => ({ project: { ...project, status: 'active' }, operation: receipt, cascaded: [] });
    host.querySelector<HTMLButtonElement>('[data-restore-action]')!.click();
    await fixture.whenStable(); fixture.detectChanges();
    gateway.transitionAnswers.push(new GatewayError('not_found', 404, 'no such history action'));
    host.querySelector<HTMLButtonElement>('[data-restore-undo]')!.click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(host.querySelector('[data-toast] .toast__message')?.textContent?.trim()).toBe('That change can no longer be undone.');
    expect(host.querySelector('[data-archived-project]')).toBeNull();
  });
  it('says what comes back when a count is present, and the toast counts the response, not the row (Slice 80)', async () => {
    const gateway = new FakeWorkManagerGateway({ projects: [project], archivedProjects: { items: [{ ...archived.items[0]!, cascadeCount: 3 }] } });
    const child = ProjectSchema.parse({ ...project, id: 'project-c', kind: 'subproject', parentProjectId: project.id, status: 'active' });
    gateway.projects.update = async () => ({ project: { ...project, status: 'active' }, operation: null, cascaded: [child] });
    const { fixture } = await render(gateway);
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-archived-cascade-count]')?.textContent?.trim()).toBe('Comes back with 3 items');

    gateway.options.archivedProjects = { items: [] };
    host.querySelector<HTMLButtonElement>('[data-restore-action]')!.click();
    await fixture.whenStable(); fixture.detectChanges();

    expect(host.querySelector('[data-toast] .toast__message')?.textContent?.trim()).toBe('Restored Past launch as Active.');
    expect(fixture.componentInstance.toast.state()?.reason).toBe('1 item came back as it was.');
  });
  it('has no such line with no group', async () => {
    const { fixture } = await render();
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-archived-cascade-count]')).toBeNull();
  });
  it('shows breadcrumb and Open project, and restores through the shared choice', async () => {
    const { fixture, gateway } = await render();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('[data-archived-project]')?.textContent).toContain('Past launch');
    expect(host.querySelector<HTMLAnchorElement>('[data-archived-open]')?.getAttribute('href')).toBe('/projects/archived-page');
    const restore = host.querySelector<HTMLButtonElement>('[data-restore-action]')!;
    const select = host.querySelector<HTMLSelectElement>('[data-restore-status]')!;
    expect(select.selectedOptions[0]?.textContent?.trim()).toBe('Active');
    select.value = 'on_hold';
    select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    restore.click();
    await fixture.whenStable();
    expect(gateway.calls).toContainEqual({ method: 'projects.update', argument: { id: project.id, input: { status: 'on_hold' } } });
  });

  // Slice 79, L4-012 and Q2 (a): Archive's control, options and default; Restore needs no choice first.
  it('renders RestoreStatusChoice starting on a visible Active, so Restore is enabled at once', async () => {
    const { fixture, gateway } = await render();
    const host = fixture.nativeElement as HTMLElement;
    const choice = host.querySelector('[data-archived-project] app-restore-status-choice')!;
    const select = choice.querySelector<HTMLSelectElement>('[data-restore-status]')!;
    expect([...select.options].map((option) => option.textContent?.trim())).toEqual(['Planning', 'Active', 'On hold', 'Completed']);
    expect(select.value).toBe('active');
    expect(host.textContent).not.toContain('Choose status');
    const restore = choice.querySelector<HTMLButtonElement>('[data-restore-action]')!;
    expect(restore.disabled).toBe(false);
    expect(restore.getAttribute('aria-label')).toBe('Restore Past launch');
    restore.click();
    await fixture.whenStable();
    expect(gateway.calls).toContainEqual({ method: 'projects.update', argument: { id: project.id, input: { status: 'active' } } });
  });

  it('offers a read-only Try again after a list failure, with no empty sentence (Slice 78)', async () => {
    const { fixture, gateway } = await render(new FakeWorkManagerGateway({ failOn: { 'projects.archived': new GatewayError('unreachable', 503, 'Offline') } }));
    const host = fixture.nativeElement as HTMLElement;
    const error = host.querySelector('[data-archived-error]')!;
    expect(error.querySelector('[data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t reach your workspace, so archived projects didn’t load.');
    expect(error.querySelector('[data-failure-sentence]')?.getAttribute('role')).toBe('alert');
    expect(error.querySelector('details')?.textContent).toContain('Offline');
    expect(error.querySelector('[data-recovery]')?.textContent?.trim()).toBe('Try again');
    expect(host.querySelector('[data-archived-empty]')).toBeNull();
    expect(host.querySelector('[data-archived-loading]')).toBeNull();
    gateway.options.failOn = {};
    host.querySelector<HTMLButtonElement>('[data-archived-error] [data-recovery]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(host.querySelector('[data-archived-empty]')).not.toBeNull();
    expect(gateway.calls.every((call) => call.method === 'projects.archived')).toBe(true);
  });

  it('says a failed read over the list politely, keeps the list and pauses Restore until Try again reads (Slice 78)', async () => {
    const { fixture, gateway } = await render();
    const host = fixture.nativeElement as HTMLElement;
    gateway.options.failOn = { 'projects.archived': new GatewayError('internal_error', 500, 'quiet read failed') };
    await fixture.componentInstance['store'].load({ quiet: true });
    fixture.detectChanges();
    const error = host.querySelector('[data-archived-error]')!;
    expect(error.querySelector('[data-failure-sentence]')?.textContent?.trim()).toBe('This list may be out of date.');
    expect(error.querySelector('[data-failure-sentence]')?.getAttribute('role')).toBe('status');
    expect(error.querySelector('[data-recovery]')?.textContent?.trim()).toBe('Try again');
    expect(host.textContent).not.toContain('Couldn’t load');
    expect(host.querySelector('[data-archived-project]')).not.toBeNull();
    const select = host.querySelector<HTMLSelectElement>('[data-restore-status]')!;
    select.value = 'active'; select.dispatchEvent(new Event('change')); fixture.detectChanges();
    expect(host.querySelector<HTMLButtonElement>('[data-restore-action]')!.disabled).toBe(true);

    gateway.options.failOn = {};
    host.querySelector<HTMLButtonElement>('[data-archived-error] [data-recovery]')!.click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(host.querySelector('[data-archived-error]')).toBeNull();
    expect(host.querySelector<HTMLButtonElement>('[data-restore-action]')!.disabled).toBe(false);
  });

  it('disables a stale Restore row when the write succeeded but its refresh failed', async () => {
    const { fixture, gateway } = await render();
    const host = fixture.nativeElement as HTMLElement;
    const select = host.querySelector<HTMLSelectElement>('[data-restore-status]')!;
    select.value = 'active'; select.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    gateway.options.failOn = { 'projects.archived': new GatewayError('unreachable', 503, 'Offline') };
    const restore = host.querySelector<HTMLButtonElement>('[data-restore-action]')!;
    restore.click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(host.querySelector('[data-archived-error] [data-failure-sentence]')?.textContent?.trim()).toBe('Restored “Past launch”, but this list couldn’t refresh.');
    expect(host.querySelector('[data-archived-error] [data-recovery]')?.textContent?.trim()).toBe('Retry refresh');
    expect(restore.disabled).toBe(true);
    restore.click();
    expect(gateway.calls.filter((call) => call.method === 'projects.update')).toHaveLength(1);
    gateway.options.failOn = {};
    gateway.options.archivedProjects = { items: [] };
    host.querySelector<HTMLButtonElement>('[data-archived-error] [data-recovery]')!.click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(host.querySelector('[data-archived-project]')).toBeNull();
  });

  it('moves focus to the toast, then the heading after the last restored row disappears', async () => {
    const { fixture, gateway } = await render();
    const host = fixture.nativeElement as HTMLElement;
    const select = host.querySelector<HTMLSelectElement>('[data-restore-status]')!;
    select.value = 'active'; select.dispatchEvent(new Event('change'));
    gateway.options.archivedProjects = { items: [] };
    fixture.detectChanges();
    const restore = host.querySelector<HTMLButtonElement>('[data-restore-action]')!;
    restore.focus(); restore.click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(document.activeElement).toBe(host.querySelector('[data-restore-open]'));
    host.querySelector<HTMLButtonElement>('[data-toast-dismiss]')!.click();
    await fixture.whenStable(); fixture.detectChanges();
    expect(document.activeElement).toBe(host.querySelector('h1'));
  });

  // Slice 74 puts successful Restore focus in the toast; read-only Retry keeps Slice 47's guard.
  describe('focus after Restore and Retry', () => {
    const entry = (id: string, name: string, parent?: string) => {
      const record = ProjectSchema.parse({ ...project, id, name, ...(parent === undefined ? {} : { kind: 'subproject', parentProjectId: parent }) });
      return { project: record, breadcrumb: [{ projectId: record.id, name }] };
    };
    const first = entry('archived-first', 'First');
    const second = entry('archived-second', 'Second');
    const third = entry('archived-third', 'Third');
    const child = entry('archived-child', 'Revealed child', first.project.id);
    const gatewayOf = (items: ReturnType<typeof entry>[]) => new FakeWorkManagerGateway({
      projects: [first, second, third, child].map(({ project: record }) => record),
      archivedProjects: { items },
    });

    const restoreRow = async (fixture: Awaited<ReturnType<typeof render>>['fixture'], id: string) => {
      const host = fixture.nativeElement as HTMLElement;
      const row = host.querySelector(`[data-project-id="${id}"]`)!;
      const select = row.querySelector<HTMLSelectElement>('[data-restore-status]')!;
      select.value = 'active'; select.dispatchEvent(new Event('change'));
      fixture.detectChanges();
      const restore = row.querySelector<HTMLButtonElement>('[data-restore-action]')!;
      restore.focus(); restore.click();
      return restore;
    };
    const settle = async (fixture: Awaited<ReturnType<typeof render>>['fixture']) => {
      await fixture.whenStable(); fixture.detectChanges();
    };
    const statusOf = (fixture: Awaited<ReturnType<typeof render>>['fixture'], id: string) =>
      (fixture.nativeElement as HTMLElement).querySelector(`[data-project-id="${id}"] [data-restore-status]`);

    // Slice 79: focus after a restore lands on the next row's restore choice, its status first.
    it('dismissal focuses the next row’s restore choice', async () => {
      const { fixture, gateway } = await render(gatewayOf([first, second, third]));
      const host = fixture.nativeElement as HTMLElement;
      gateway.options.archivedProjects = { items: [first, third] };
      await restoreRow(fixture, second.project.id); await settle(fixture);
      host.querySelector<HTMLButtonElement>('[data-toast-dismiss]')!.click(); await settle(fixture);
      expect(document.activeElement).toBe(statusOf(fixture, third.project.id));
    });

    it('keeps the pending row’s Restore focused and aria-disabled, saying Restoring…', async () => {
      const { fixture, gateway } = await render(gatewayOf([first, second]));
      let release!: (result: ProjectWriteResult) => void;
      gateway.projects.update = vi.fn(() => new Promise<ProjectWriteResult>((resolve) => { release = resolve; }));
      const restore = await restoreRow(fixture, first.project.id);
      fixture.detectChanges();
      expect(document.activeElement).toBe(restore);
      expect(restore.getAttribute('aria-disabled')).toBe('true');
      expect(restore.textContent?.trim()).toBe('Restoring…');
      const other = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>(`[data-project-id="${second.project.id}"] [data-restore-action]`)!;
      expect(other.disabled).toBe(true);
      release({ project: { ...first.project, status: 'active' }, operation: null });
      await settle(fixture);
    });

    it('focuses Go to it when the restored row disappears', async () => {
      const { fixture, gateway } = await render(gatewayOf([first, second, third]));
      gateway.options.archivedProjects = { items: [first, third] };
      await restoreRow(fixture, second.project.id);
      await settle(fixture);
      expect(document.activeElement).toBe((fixture.nativeElement as HTMLElement).querySelector('[data-restore-open]'));
    });

    it('focuses Go to it when the restored row was last', async () => {
      const { fixture, gateway } = await render(gatewayOf([first, second]));
      gateway.options.archivedProjects = { items: [first] };
      await restoreRow(fixture, second.project.id);
      await settle(fixture);
      expect(document.activeElement).toBe((fixture.nativeElement as HTMLElement).querySelector('[data-restore-open]'));
    });

    it('focuses Go to it when the restore reveals a child', async () => {
      const { fixture, gateway } = await render(gatewayOf([first]));
      gateway.options.archivedProjects = { items: [child] };
      await restoreRow(fixture, first.project.id);
      await settle(fixture);
      expect(document.activeElement).toBe((fixture.nativeElement as HTMLElement).querySelector('[data-restore-open]'));
    });

    for (const moveFocus of [false, true]) {
      it(`waits for a rendered toast action and ${moveFocus ? 'preserves focus moved after settlement' : 'then focuses Go to it'}`, async () => {
        const { fixture, gateway } = await render(gatewayOf([first]));
        gateway.options.archivedProjects = { items: [child] };
        let notify: ((width: number) => void) | undefined;
        const disconnect = vi.fn();
        vi.stubGlobal('ResizeObserver', class {
          constructor(private readonly callback: ResizeObserverCallback) {}
          observe(target: Element): void { notify = (width) => this.callback([{ target, contentRect: { width, height: width } } as ResizeObserverEntry], this as unknown as ResizeObserver); }
          disconnect = disconnect;
        });
        const focus = vi.spyOn(fixture.componentInstance.toast, 'focusFirst');
        const elsewhere = document.createElement('button');
        document.body.append(elsewhere);
        try {
          await restoreRow(fixture, first.project.id);
          await vi.waitFor(() => expect(notify).toBeTypeOf('function'));
          // An open native popover can still have no rendered action box during reopening.
          notify!(0);
          expect(focus).not.toHaveBeenCalled();
          if (moveFocus) elsewhere.focus();
          notify!(100);
          await settle(fixture);
          expect(document.activeElement).toBe(moveFocus ? elsewhere : (fixture.nativeElement as HTMLElement).querySelector('[data-restore-open]'));
          expect(focus).toHaveBeenCalledTimes(moveFocus ? 0 : 1);
          expect(disconnect).toHaveBeenCalled();
        } finally {
          notify?.(100);
          elsewhere.remove();
        }
      });
    }

    for (const cancellation of ['dismissal', 'destruction', 'newer Restore']) {
      it(`settles a layout handoff on ${cancellation} and ignores its late notification`, async () => {
        const { fixture, gateway } = await render(gatewayOf([first]));
        gateway.options.archivedProjects = { items: [child] };
        let notify: (() => void) | undefined;
        const disconnect = vi.fn();
        vi.stubGlobal('ResizeObserver', class {
          constructor(private readonly callback: ResizeObserverCallback) {}
          observe(target: Element): void { notify = () => this.callback([{ target, contentRect: { width: 100, height: 30 } } as ResizeObserverEntry], this as unknown as ResizeObserver); }
          disconnect = disconnect;
        });
        const focus = vi.spyOn(fixture.componentInstance.toast, 'focusFirst');
        await restoreRow(fixture, first.project.id);
        await vi.waitFor(() => expect(notify).toBeTypeOf('function'));
        const previousNotification = notify!;
        if (cancellation === 'dismissal') {
          fixture.componentInstance.toast.close();
          fixture.detectChanges();
        } else if (cancellation === 'destruction') {
          fixture.destroy();
        } else {
          gateway.options.archivedProjects = { items: [] };
          await restoreRow(fixture, child.project.id);
          await vi.waitFor(() => expect(notify).not.toBe(previousNotification));
        }
        expect(disconnect).toHaveBeenCalled();
        previousNotification();
        expect(focus).not.toHaveBeenCalled();
        if (cancellation === 'newer Restore') notify!();
        await fixture.whenStable();
        expect(focus).toHaveBeenCalledTimes(cancellation === 'newer Restore' ? 1 : 0);
      });
    }

    it('confirms a committed Restore even when its refresh fails, then preserves Retry focus', async () => {
      const { fixture, gateway } = await render(gatewayOf([first, second]));
      gateway.options.failOn = { 'projects.archived': new GatewayError('unreachable', 503, 'Offline') };
      const restore = await restoreRow(fixture, first.project.id);
      await settle(fixture);
      const host = fixture.nativeElement as HTMLElement;
      expect(restore.disabled).toBe(true);
      expect(document.activeElement).toBe(host.querySelector('[data-restore-open]'));

      // A successful Retry removes itself with the error; focus moves on rather than dropping.
      gateway.options.failOn = {};
      gateway.options.archivedProjects = { items: [second] };
      host.querySelector<HTMLButtonElement>('[data-archived-error] [data-recovery]')!.focus();
      host.querySelector<HTMLButtonElement>('[data-archived-error] [data-recovery]')!.click();
      await settle(fixture);
      expect(host.querySelector('[data-archived-error] [data-recovery]')).toBeNull();
      expect(document.activeElement).toBe(statusOf(fixture, second.project.id));
    });

    it('leaves focus where the person moved it while Restore was pending', async () => {
      const { fixture, gateway } = await render(gatewayOf([first, second]));
      let release!: (result: ProjectWriteResult) => void;
      gateway.projects.update = vi.fn(() => new Promise<ProjectWriteResult>((resolve) => { release = resolve; }));
      gateway.options.archivedProjects = { items: [second] };
      await restoreRow(fixture, first.project.id);
      fixture.detectChanges();
      const elsewhere = document.createElement('button');
      document.body.append(elsewhere);
      try {
        elsewhere.focus();
        release({ project: { ...first.project, status: 'active' }, operation: null });
        await settle(fixture);
        expect((fixture.nativeElement as HTMLElement).querySelector(`[data-project-id="${first.project.id}"]`)).toBeNull();
        expect(document.activeElement).toBe(elsewhere);
      } finally {
        elsewhere.remove();
      }
    });
  });
});


it('shows ancestors once and describes a root as top-level (slice 77)', async () => {
 const {fixture}=await render();
 expect(fixture.nativeElement.querySelector('.archived-projects__breadcrumb')?.textContent.trim()).toBe('Top-level project');
 TestBed.resetTestingModule();
 const child=ProjectSchema.parse({...project,id:'archived-child',kind:'subproject',parentProjectId:project.id,name:'Kitchen'});
 const nested=await render(new FakeWorkManagerGateway({projects:[project,child],archivedProjects:{items:[{project:child,breadcrumb:[{projectId:project.id,name:project.name},{projectId:child.id,name:child.name}]}]}}));
 const text=nested.fixture.nativeElement.querySelector('.archived-projects__breadcrumb')?.textContent;
 expect(text).toContain('Past launch'); expect(text).not.toContain('Kitchen');
});
