import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import type { ProjectId, SectionId } from '@cwm/contracts';
import { describe, expect, it, vi } from 'vitest';
import { NavigationContext, type ProjectPlace, type ProjectPlaceHandlers } from './navigation-context';

@Component({ template: '' })
class Blank {}

const ROOT = { id: 'project-home' as ProjectId, name: 'Home renovation', status: 'active' as const };
const KITCHEN = { id: 'project-kitchen' as ProjectId, name: 'Kitchen', status: 'active' as const };

const ready = (overrides: Partial<ProjectPlace> = {}): ProjectPlace => ({
  projectId: ROOT.id,
  status: 'ready',
  root: ROOT,
  ancestors: [],
  current: ROOT,
  pages: [{ kind: 'todos', label: 'Todos' }],
  currentKind: 'home',
  addBlockedReason: null,
  ...overrides,
});

const setup = async () => {
  TestBed.configureTestingModule({
    providers: [provideRouter([{ path: 'app', component: Blank }, { path: 'projects/:projectId', component: Blank }, { path: 'projects/:projectId/pages/:pageKind', component: Blank }, { path: '**', component: Blank }])],
  });
  const router = TestBed.inject(Router);
  await router.navigateByUrl('/projects/project-home');
  return { context: TestBed.inject(NavigationContext), router };
};

const request = () => ({ source: null, returnFocus: document.createElement('button') });

describe('NavigationContext', () => {
  it('replaces the place when a new shell for the same root publishes, without an empty frame between', async () => {
    const { context, router } = await setup();
    context.publish(ready());
    const seen: (ProjectPlace | null)[] = [];
    // The route config changes, so the old shell is destroyed and a new one publishes its load.
    await router.navigateByUrl('/projects/project-home/pages/todos');
    seen.push(context.place());
    context.publish({ projectId: ROOT.id, status: 'loading', root: null, ancestors: [], current: null, pages: [], currentKind: 'todos', addBlockedReason: null });
    seen.push(context.place());
    context.publish(ready({ currentKind: 'todos' }));
    seen.push(context.place());

    expect(seen.every((place) => place !== null)).toBe(true);
    // While loading, the previous root's rows stay and the requested place is the new one.
    expect(seen[1]).toMatchObject({ status: 'loading', root: ROOT, pages: [{ kind: 'todos', label: 'Todos' }], currentKind: 'todos' });
    expect(seen[2]).toMatchObject({ status: 'ready', currentKind: 'todos' });
  });

  it('keeps the previous rows while another project loads, for the sidebar to place it', async () => {
    const { context } = await setup();
    context.publish(ready());
    context.publish({ projectId: KITCHEN.id, status: 'loading', root: null, ancestors: [], current: null, pages: [], currentKind: null, addBlockedReason: null });

    // The context cannot tell which root Kitchen is in; it keeps the old rows and the sidebar decides.
    expect(context.place()).toMatchObject({ projectId: KITCHEN.id, status: 'loading', root: ROOT });
  });

  it('clears the place on a NavigationEnd outside /projects/', async () => {
    const { context, router } = await setup();
    context.publish(ready());

    await router.navigateByUrl('/projects/project-home/pages/todos');
    expect(context.place()).not.toBeNull();
    await router.navigateByUrl('/app');
    expect(context.place()).toBeNull();
  });

  // Step 14 review: `/projects/…` URLs that match no project route land on the not-found page.
  it('clears the place on a /projects/ URL that no project route matches', async () => {
    const { context, router } = await setup();
    context.publish(ready());

    await router.navigateByUrl('/projects/project-home/oops');
    expect(context.place()).toBeNull();
  });

  it('a not-found load clears the root’s pages and current', async () => {
    const { context } = await setup();
    context.publish(ready());
    context.publish({ projectId: ROOT.id, status: 'missing', missingReason: 'not-found', root: null, ancestors: [], current: null, pages: [], currentKind: null, addBlockedReason: null });

    expect(context.place()).toMatchObject({ status: 'missing', root: null, pages: [], current: null, currentKind: null });
  });

  // Slice 85.2 R20: a failed load keeps the place's rows, and still reads as the failure it is.
  it('a failed load after a ready place keeps its rows and still reads missing and failed', async () => {
    const { context } = await setup();
    context.publish(ready());
    context.publish({ projectId: KITCHEN.id, status: 'loading', root: null, ancestors: [], current: null, pages: [], currentKind: null, addBlockedReason: null });
    context.publish({ projectId: KITCHEN.id, status: 'missing', missingReason: 'failed', root: null, ancestors: [], current: null, pages: [], currentKind: null, addBlockedReason: null });

    expect(context.place()).toMatchObject({
      projectId: KITCHEN.id,
      status: 'missing',
      missingReason: 'failed',
      root: ROOT,
      pages: [{ kind: 'todos', label: 'Todos' }],
    });
  });

  it('a failed load with no earlier place keeps nothing', async () => {
    const { context } = await setup();
    context.publish({ projectId: KITCHEN.id, status: 'missing', missingReason: 'failed', root: null, ancestors: [], current: null, pages: [], currentKind: null, addBlockedReason: null });

    expect(context.place()).toMatchObject({ projectId: KITCHEN.id, status: 'missing', missingReason: 'failed', root: null, pages: [] });
  });

  it('does not call a handler that was registered and then disposed', async () => {
    const { context } = await setup();
    const handlers: ProjectPlaceHandlers = { openAddPage: vi.fn() };
    const dispose = context.register(handlers);
    dispose();

    expect(context.hasHandlers()).toBe(false);
    expect(context.openAddPage(request())).toBe(false);
    expect(handlers.openAddPage).not.toHaveBeenCalled();
  });

  it('calls a re-created shell’s handler, once, and an old disposer does not remove it', async () => {
    const { context } = await setup();
    const first: ProjectPlaceHandlers = { openAddPage: vi.fn() };
    const second: ProjectPlaceHandlers = { openAddPage: vi.fn() };
    const disposeFirst = context.register(first);
    // The new shell is created before the old one is destroyed.
    context.register(second);
    disposeFirst();

    const pressed = request();
    expect(context.hasHandlers()).toBe(true);
    expect(context.openAddPage(pressed)).toBe(true);
    expect(second.openAddPage).toHaveBeenCalledTimes(1);
    expect(second.openAddPage).toHaveBeenCalledWith(pressed);
    expect(first.openAddPage).not.toHaveBeenCalled();
  });

  // Calva chunk 1: the section the person is working in, for the top path.
  it('holds the active section until its own canvas clears it, and a stale clear does nothing', async () => {
    const { context } = await setup();
    const budget = { projectId: ROOT.id, sectionId: 'section-budget' as SectionId, name: 'Budget notes' };
    const tasks = { projectId: ROOT.id, sectionId: 'section-tasks' as SectionId, name: 'Tasks' };

    context.setActiveSection(budget);
    expect(context.activeSection()).toEqual(budget);
    context.setActiveSection(tasks);
    context.clearActiveSection(budget.sectionId);
    expect(context.activeSection()).toEqual(tasks);
    context.clearActiveSection(tasks.sectionId);
    expect(context.activeSection()).toBeNull();
  });

  it('forgets the active section when the person goes to another page, not when only the fragment changes', async () => {
    const { context, router } = await setup();
    context.setActiveSection({ projectId: ROOT.id, sectionId: 'section-budget' as SectionId, name: 'Budget notes' });

    await router.navigateByUrl('/projects/project-home#section-budget');
    expect(context.activeSection()).not.toBeNull();
    await router.navigateByUrl('/projects/project-home/pages/todos');
    expect(context.activeSection()).toBeNull();
  });
});
