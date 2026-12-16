import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { ProjectSectionSchema } from '@cwm/contracts';
import { describe, expect, it, vi } from 'vitest';
import { FakeWorkManagerGateway } from '../../../core/gateway/testing/fake-gateway';
import { WORK_MANAGER_GATEWAY } from '../../../core/gateway/work-manager-gateway';
import { LIVE_UPDATES } from '../../../core/live/live-updates';
import { FakeLiveUpdates } from '../../../core/live/testing/fake-live-updates';
import { ProjectWorkspaceStore } from '../project-workspace-store';
import { definitionFor } from './registry';

const at = '2026-12-16T00:00:00Z';
const container = ProjectSectionSchema.parse({
  id: 'section-reflections', type: 'reflections', projectId: 'project-root', pageId: 'page-home',
  config: {}, position: 0, columnSpan: 12, collapsed: false, createdAt: at, updatedAt: at,
});

describe('Root-wide views on a child canvas (§30)', () => {
  it.each(['todos', 'journal'])('loads %s from the root and respects shortcut read-only mode', async type => {
    const gateway = new FakeWorkManagerGateway({ sections: [container] });
    const get = vi.spyOn(type === 'todos' ? gateway.todos : gateway.journal, 'get');
    TestBed.configureTestingModule({ providers: [
      provideRouter([]),
      { provide: WORK_MANAGER_GATEWAY, useValue: gateway },
      { provide: LIVE_UPDATES, useValue: new FakeLiveUpdates() },
      { provide: ProjectWorkspaceStore, useValue: {
        pages: () => [{ kind: 'home', id: container.pageId, projectId: container.projectId }],
        projectWritePending: () => false,
      } },
    ] });
    const component = definitionFor(type)!.component;
    const mount = async (readOnly: boolean) => {
      const fixture = TestBed.createComponent(component);
      fixture.componentRef.setInput('section', { ...container, type, projectId: 'project-child', pageId: 'page-child' });
      fixture.componentRef.setInput('onProjectDataChange', vi.fn());
      fixture.componentRef.setInput('readOnly', readOnly);
      fixture.detectChanges();
      await fixture.whenStable();
      fixture.detectChanges();
      return fixture.nativeElement as HTMLElement;
    };
    const owner = await mount(false);
    expect(get).toHaveBeenCalledWith(container.projectId);
    if (type === 'todos') expect(owner.querySelector('[data-todos-empty]')).toBeTruthy();
    else {
      const subject = '[data-reflections-subject-picker]';
      expect(owner.querySelector(subject)).toBeTruthy();
      expect((await mount(true)).querySelector(subject)).toBeNull();
      expect((await mount(false)).querySelector(subject)?.id).not.toBe(owner.querySelector(subject)?.id);
    }
  });
});
