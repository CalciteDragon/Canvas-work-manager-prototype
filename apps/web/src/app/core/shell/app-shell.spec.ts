import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { Router } from '@angular/router';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { By } from '@angular/platform-browser';
import { ProjectSchema, type ProjectId } from '@cwm/contracts';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { GatewayError } from '../gateway/gateway-error';
import { WORK_MANAGER_GATEWAY } from '../gateway/work-manager-gateway';
import { shellTestProviders, testIdentity } from '../gateway/testing/shell-test-providers';
import { AppShell } from './app-shell';
import { NavigationContext } from './navigation-context';
import { SHELL_COMMANDS } from './shell-commands';
import { ShellStore } from './shell-store';
import { ToastSlot } from '../../shared/feedback/toast-slot';

const render = async (options: Parameters<typeof shellTestProviders>[0] = {}) => {
  TestBed.configureTestingModule({ imports: [AppShell], providers: shellTestProviders(options) });
  const fixture: ComponentFixture<AppShell> = TestBed.createComponent(AppShell);
  await fixture.whenStable();
  return fixture.nativeElement as HTMLElement;
};

const renderShell = async (options: Parameters<typeof shellTestProviders>[0] = {}) => {
  TestBed.configureTestingModule({ imports: [AppShell], providers: shellTestProviders(options) });
  const fixture: ComponentFixture<AppShell> = TestBed.createComponent(AppShell);
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, element: fixture.nativeElement as HTMLElement };
};

afterEach(() => {
  document.documentElement.removeAttribute('data-theme');
  localStorage.clear();
});

describe('AppShell', () => {
  it('lays out §23’s three regions', async () => {
    const element = await render();

    expect(element.querySelector('app-top-bar')).not.toBeNull();
    expect(element.querySelector('app-sidebar')).not.toBeNull();
    expect(element.querySelector('router-outlet')).not.toBeNull();
  });

  // Slice 81 (L5-014, W3-001): the first focusable element skips the navigation and lands in `main`.
  // Slice 85.5 step 6a: the workspace, not the document, scrolls; a canvas drag autoscrolls only the scrollers CDK
  // knows, so the workspace registers as one.
  it('registers the workspace as a CDK scrollable, so a drag near its edge scrolls it', async () => {
    const { fixture } = await renderShell();
    const main = fixture.debugElement.query(By.css('main.workspace'));
    expect(main.injector.get(CdkScrollable, null)).not.toBeNull();
  });

  it('starts with a Skip to content link that moves focus to main', async () => {
    const { fixture, element } = await renderShell();
    document.body.append(element);
    const first = element.querySelector<HTMLElement>('a[href], button, input, [tabindex]:not([tabindex="-1"])');

    expect(first?.textContent?.trim()).toBe('Skip to content');
    expect(first?.hasAttribute('data-skip-link')).toBe(true);
    first!.click();
    fixture.detectChanges();
    expect(document.activeElement).toBe(element.querySelector('main'));
    element.remove();
  });

  // Slice 78: off-screen write failures are pinned to the workspace's edges, drawn by one slot
  // inside the scroll port; it draws nothing while nothing is pinned.
  it('renders the pinned-failure slot inside the workspace, empty', async () => {
    const element = await render();
    const slot = element.querySelector('main.workspace > app-pinned-failure-slot');

    expect(slot).not.toBeNull();
    expect(slot!.children).toHaveLength(0);
  });

  // Slice 78 (L4-001): the store's first read reaches the sidebar as its loading line.
  it('says Loading projects… while the first read is in flight', async () => {
    TestBed.configureTestingModule({ imports: [AppShell], providers: shellTestProviders() });
    const gateway = TestBed.inject(WORK_MANAGER_GATEWAY);
    vi.spyOn(gateway.projects, 'list').mockReturnValueOnce(new Promise(() => {}));
    const fixture = TestBed.createComponent(AppShell);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;

    expect(element.querySelector('[data-projects-loading]')?.textContent?.trim()).toBe('Loading projects…');
    expect(element.querySelector('[data-projects-empty]')).toBeNull();
  });

  // Slice 78 (L6-003): the shell's failed read reaches the sidebar as the product's sentence,
  // and its Try again re-reads through the store.
  it('renders a failed projects read as the sentence, and Try again re-reads it', async () => {
    const { fixture, element } = await renderShell({
      failOn: { 'projects.list': new GatewayError('unreachable', 0, 'the prototype host is not running') },
    });
    const failure = element.querySelector<HTMLElement>('[data-projects-error]')!;
    expect(failure.querySelector('[data-failure-sentence]')?.textContent?.trim()).toBe(
      'Couldn’t reach your workspace, so your projects didn’t load.',
    );
    expect(failure.querySelector('[data-failure-sentence]')?.textContent).not.toContain('not running');

    const gateway = TestBed.inject(WORK_MANAGER_GATEWAY) as unknown as { options: { failOn?: unknown } };
    gateway.options.failOn = undefined;
    failure.querySelector<HTMLElement>('[data-recovery="try-again"]')!.click();
    await fixture.whenStable();

    expect(element.querySelector('[data-projects-error]')).toBeNull();
    expect(element.querySelector('[data-projects-empty]')).not.toBeNull();
  });

  // Slice 78, Open question 11 (user decision, 2026-11-01): focus does not fall to the top of the page.
  // Slice 81: Projects is now a group label, and it is still where focus lands.
  it('moves focus from the sidebar’s pressed Try again to the Projects label when the list recovers', async () => {
    const { fixture, element } = await renderShell({
      failOn: { 'projects.list': new GatewayError('unreachable', 0, 'the prototype host is not running') },
    });
    document.body.append(element);
    const gateway = TestBed.inject(WORK_MANAGER_GATEWAY) as unknown as { options: { failOn?: unknown } };
    gateway.options.failOn = undefined;
    const retry = element.querySelector<HTMLElement>('[data-projects-error] [data-recovery="try-again"]')!;
    retry.focus();
    retry.click();
    await fixture.whenStable();

    expect(element.querySelector('[data-projects-error]')).toBeNull();
    expect(document.activeElement).toBe(element.querySelector('[data-projects-label]'));
    element.remove();
  });

  // Slice 81, R2: the project route publishes its place; the shell hands it to the presentational tree.
  it('hands the navigation context’s place to the sidebar, and its clearing too', async () => {
    const { fixture, element } = await renderShell();
    const context = TestBed.inject(NavigationContext);
    const root = { id: 'project-1' as ProjectId, name: 'Personal workspace', status: 'active' as const };

    context.publish({ projectId: root.id, status: 'ready', root, ancestors: [], current: root, pages: [{ kind: 'todos', label: 'Todos' }], currentKind: 'todos', addBlockedReason: null });
    await fixture.whenStable();
    expect(element.querySelector('app-sidebar [data-nav-root]')?.textContent).toContain('Personal workspace');
    expect(element.querySelector('app-sidebar [data-nav-page="todos"]')?.getAttribute('aria-current')).toBe('page');

    await TestBed.inject(Router).navigateByUrl('/');
    await fixture.whenStable();
    expect(element.querySelector('app-sidebar [data-nav-root]')).toBeNull();
    expect(element.querySelector('app-sidebar [data-projects-label]')).not.toBeNull();
  });

  // Slice 85.2 R20: a failed place's handlers can do nothing until a root loads, so neither control is drawn.
  it('passes projectActions false for a missing place, though a shell listens', async () => {
    const root = { id: 'project-1' as ProjectId, name: 'Personal workspace', status: 'active' as const };
    const { fixture, element } = await renderShell({ projects: [ProjectSchema.parse({ id: root.id, workspaceId: 'workspace-demo', kind: 'root', name: root.name, status: 'active', projectLayoutMode: 'flow', createdAt: '2026-08-01T16:00:00.000Z', updatedAt: '2026-08-01T16:00:00.000Z' })] });
    const context = TestBed.inject(NavigationContext);
    context.register({ openPageSettings: vi.fn(), openAddWorkstream: vi.fn() });

    context.publish({ projectId: root.id, status: 'ready', root, ancestors: [], current: root, pages: [], currentKind: 'home', addBlockedReason: null });
    await fixture.whenStable();
    expect(element.querySelector('app-sidebar [data-nav-add-workstream]')).not.toBeNull();

    context.publish({ projectId: root.id, status: 'missing', missingReason: 'failed', root: null, ancestors: [], current: null, pages: [], currentKind: null, addBlockedReason: null });
    await fixture.whenStable();
    expect(element.querySelector('app-sidebar [data-nav-root]')).not.toBeNull();
    expect(element.querySelector('app-sidebar [data-nav-add-workstream], app-sidebar [data-nav-choose-pages]')).toBeNull();
  });

  it('keeps the explicit theme when a different persona loads (§22)', async () => {
    localStorage.setItem('cwm.theme', 'dark');

    await render({ identity: testIdentity('light') });

    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
  });

  // §19's half of §81's create: the store decided, the shell navigates. Nothing else proves
  // the create path ends where the user expects.
  it('navigates to the project the store created', async () => {
    const { fixture, element } = await renderShell({ projects: [] });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

    element.querySelector<HTMLElement>('[data-new-project]')!.click();
    fixture.detectChanges();
    const name = element.querySelector<HTMLInputElement>('[data-create-project-name]')!;
    name.value = 'Prototype review';
    element.querySelector<HTMLElement>('[data-create-project-submit]')!.click();
    await fixture.whenStable();

    expect(navigate).toHaveBeenCalledWith(['/projects', 'project-created']);
  });
});

/**
 * Slice 58's phone layout. jsdom has no `matchMedia`, so the query is stubbed and its listener
 * kept, which lets a case flip it the way a real resize does. jsdom also does not enforce
 * `inert` or run a real focus trap: those halves are `apps/e2e/phone-layout.spec.ts`'s evidence.
 */
// Slice 79 (W1-001): Home's first-run New project asks the shell, which opens the one creation
// form, the sidebar's, rather than a second one of its own.
describe('AppShell — ShellCommands', () => {
  afterEach(() => document.body.replaceChildren());

  it('provides SHELL_COMMANDS, whose workspaceEmpty follows the shell’s read', async () => {
    const { fixture } = await renderShell({ projects: [] });

    expect(fixture.debugElement.injector.get(SHELL_COMMANDS).workspaceEmpty()).toBe(true);
  });

  it('is not an empty workspace when the read finds a project', async () => {
    const { fixture } = await renderShell({ projects: [ProjectSchema.parse({ id: 'project-1', workspaceId: 'workspace-demo', kind: 'root', name: 'One', status: 'active', projectLayoutMode: 'flow', createdAt: '2026-08-01T16:00:00.000Z', updatedAt: '2026-08-01T16:00:00.000Z' })] });

    expect(fixture.debugElement.injector.get(SHELL_COMMANDS).workspaceEmpty()).toBe(false);
  });

  it('refreshProjects resolves after the shell’s quiet re-read (Slice 81, W2-007)', async () => {
    const { fixture } = await renderShell({ projects: [] });
    const store = fixture.debugElement.injector.get(ShellStore);
    let read!: () => void;
    const refresh = vi.spyOn(store, 'refresh').mockImplementation(() => new Promise<void>((resolve) => (read = resolve)));
    let resolved = false;
    const request = fixture.debugElement.injector.get(SHELL_COMMANDS).refreshProjects().then(() => (resolved = true));
    await Promise.resolve();
    expect(refresh).toHaveBeenCalledTimes(1);
    expect(resolved).toBe(false);
    read();
    await request;
    expect(resolved).toBe(true);
  });

  // Slice 85.2 R20: a failed project's page names it from the shell's read, without injecting ShellStore.
  it('projectNamed names a listed project and its parent, and null for an unlisted one', async () => {
    const project = (id: string, name: string, parentProjectId?: string) => ProjectSchema.parse({
      id, workspaceId: 'workspace-demo', kind: parentProjectId === undefined ? 'root' : 'subproject', name, status: 'active', projectLayoutMode: 'flow',
      ...(parentProjectId === undefined ? {} : { parentProjectId }),
      createdAt: '2026-08-01T16:00:00.000Z', updatedAt: '2026-08-01T16:00:00.000Z',
    });
    const { fixture } = await renderShell({ projects: [project('project-home', 'Home renovation'), project('project-kitchen', 'Kitchen', 'project-home')] });
    const commands = fixture.debugElement.injector.get(SHELL_COMMANDS);

    expect(commands.projectNamed('project-kitchen' as ProjectId)).toEqual({ name: 'Kitchen', within: 'Home renovation' });
    expect(commands.projectNamed('project-home' as ProjectId)).toEqual({ name: 'Home renovation', within: null });
    expect(commands.projectNamed('project-elsewhere' as ProjectId)).toBeNull();
  });

  it('reopens the one form on each request, never a second', async () => {
    const { fixture, element } = await renderShell({ projects: [] });
    const commands = fixture.debugElement.injector.get(SHELL_COMMANDS);

    commands.requestCreate();
    await fixture.whenStable();
    commands.requestCreate();
    await fixture.whenStable();

    expect(element.querySelectorAll('[data-create-project-form]')).toHaveLength(1);
  });

  it('opens the sidebar’s form with focus in its name when a page requests a create', async () => {
    const { fixture, element } = await renderShell({ projects: [] });
    document.body.appendChild(element);

    fixture.debugElement.injector.get(SHELL_COMMANDS).requestCreate();
    await fixture.whenStable();
    await fixture.whenStable();

    expect(element.querySelectorAll('[data-create-project-form]')).toHaveLength(1);
    expect(document.activeElement).toBe(element.querySelector('[data-create-project-name]'));
  });
});

describe('AppShell — the phone navigation drawer (Slice 58)', () => {
  const stubMatchMedia = (matches: boolean) => {
    const listeners = new Set<(event: { matches: boolean }) => void>();
    const original = globalThis.matchMedia;
    Object.defineProperty(globalThis, 'matchMedia', {
      configurable: true,
      writable: true,
      value: (query: string) => ({
        matches,
        media: query,
        addEventListener: (_type: string, listener: (event: { matches: boolean }) => void) => {
          if (query === '(max-width: 48rem)') listeners.add(listener);
        },
        removeEventListener: (_type: string, listener: (event: { matches: boolean }) => void) =>
          listeners.delete(listener),
        // The legacy pair, which the CDK's `MediaMatcher` still subscribes through.
        addListener: () => {},
        removeListener: () => {},
      }),
    });
    return {
      listeners,
      flip: (next: boolean) => [...listeners].forEach((listener) => listener({ matches: next })),
      restore: () =>
        Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: original }),
    };
  };

  let media: ReturnType<typeof stubMatchMedia> | null = null;
  afterEach(() => {
    media?.restore();
    media = null;
    document.body.replaceChildren();
  });

  type Query = <T extends HTMLElement = HTMLElement>(selector: string) => T | null;

  /** Attached, so `focus()` and `document.activeElement` behave as they do in a page. */
  const renderAt = async (narrow: boolean, options: Parameters<typeof shellTestProviders>[0] = {}) => {
    media = stubMatchMedia(narrow);
    TestBed.configureTestingModule({ imports: [AppShell], providers: shellTestProviders(options) });
    const fixture: ComponentFixture<AppShell> = TestBed.createComponent(AppShell);
    document.body.appendChild(fixture.nativeElement);
    // Every link here is followed by the drawer, not by a route table: the empty test router
    // would reject the navigation, and nothing in this suite depends on where it lands.
    vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const q: Query = (selector) => element.querySelector(selector);
    // Two passes: a state change renders, and the focus move registered for after that render
    // runs on the pass it schedules.
    const stable = async () => {
      await fixture.whenStable();
      await fixture.whenStable();
    };
    const openDrawer = async () => {
      q('[data-shell-menu]')!.click();
      await stable();
    };
    return { fixture, element, q, stable, openDrawer };
  };

  it('suppresses feedback only while phone navigation is open and releases on destroy', async () => {
    const { fixture, q, stable, openDrawer } = await renderAt(true);
    const slot = TestBed.inject(ToastSlot);
    expect(slot.suppressed()).toBe(false);
    await openDrawer();
    expect(slot.suppressed()).toBe(true);
    q('[data-shell-drawer-dismiss]')!.click();
    await stable();
    expect(slot.suppressed()).toBe(false);
    await openDrawer();
    fixture.destroy();
    expect(slot.suppressed()).toBe(false);
  });

  it('keeps the inline sidebar at desktop width, with no Menu and no dialog semantics', async () => {
    const { q } = await renderAt(false);

    expect(q('[data-shell-menu]')).toBeNull();
    const drawer = q('#shell-navigation')!;
    expect(drawer.querySelector('app-sidebar')).not.toBeNull();
    expect(drawer.getAttribute('role')).toBeNull();
    expect(drawer.getAttribute('aria-modal')).toBeNull();
    expect(drawer.hasAttribute('inert')).toBe(false);
    expect(q('app-top-bar')!.hasAttribute('inert')).toBe(false);
    expect(q('main')!.hasAttribute('inert')).toBe(false);
    expect(q('[data-shell-drawer-dismiss]')).toBeNull();
    expect(q('[data-shell-drawer-backdrop]')).toBeNull();
  });

  it('opens the sidebar as a labelled modal drawer at narrow width and inerts the workspace behind it', async () => {
    const { q, openDrawer } = await renderAt(true);
    const drawer = q('#shell-navigation')!;

    expect(q('[data-shell-menu]')!.getAttribute('aria-expanded')).toBe('false');
    expect(drawer.hasAttribute('inert')).toBe(true);
    expect(drawer.getAttribute('role')).toBeNull();

    await openDrawer();

    expect(q('[data-shell-menu]')!.getAttribute('aria-expanded')).toBe('true');
    expect(drawer.getAttribute('role')).toBe('dialog');
    expect(drawer.getAttribute('aria-modal')).toBe('true');
    expect(drawer.getAttribute('aria-label')).toBe('Navigation');
    expect(drawer.hasAttribute('inert')).toBe(false);
    expect(q('app-top-bar')!.hasAttribute('inert')).toBe(true);
    expect(q('main')!.hasAttribute('inert')).toBe(true);
    // The sidebar's own landmark is untouched inside the dialog.
    expect(drawer.querySelector('nav[aria-label="Workspace"]')).not.toBeNull();
    expect(document.activeElement).toBe(drawer);
  });

  it.each([
    [
      'Escape inside the drawer',
      (q: Query) =>
        q('a[data-nav-item]')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })),
    ],
    ['the backdrop', (q: Query) => q('[data-shell-drawer-backdrop]')!.click()],
    ['its last Tab stop, Close navigation', (q: Query) => q('[data-shell-drawer-dismiss]')!.click()],
  ])('closes on %s and returns focus to Menu', async (_case, dismiss) => {
    const { q, stable, openDrawer } = await renderAt(true);
    await openDrawer();

    dismiss(q);
    await stable();

    expect(q('#shell-navigation')!.getAttribute('role')).toBeNull();
    expect(q('#shell-navigation')!.hasAttribute('inert')).toBe(true);
    expect(q('main')!.hasAttribute('inert')).toBe(false);
    expect(q('[data-shell-menu]')!.getAttribute('aria-expanded')).toBe('false');
    expect(document.activeElement).toBe(q('[data-shell-menu]'));
  });

  // Slice 81, step 9 (decision 4): no visible Close. The tree's action row is the drawer's top row,
  // and a "Close navigation" button, visually hidden until focused, is its last Tab stop.
  // Review of step 11: behind the open drawer the skip link is inert, as the top bar and main are.
  it('inerts the skip link while the drawer is open', async () => {
    const { q, openDrawer } = await renderAt(true);
    expect(q('[data-skip-link]')?.hasAttribute('inert')).toBe(false);
    await openDrawer();
    expect(q('[data-skip-link]')?.hasAttribute('inert')).toBe(true);
  });

  it('has no Close button: the action row opens the drawer and Close navigation is its last Tab stop', async () => {
    const { q, openDrawer } = await renderAt(true);
    const context = TestBed.inject(NavigationContext);
    const root = { id: 'project-1' as ProjectId, name: 'Personal workspace', status: 'active' as const };
    context.publish({ projectId: root.id, status: 'ready', root, ancestors: [], current: root, pages: [], currentKind: 'home', addBlockedReason: null });
    context.register({ openPageSettings: () => {}, openAddWorkstream: () => {} });
    await openDrawer();

    const drawer = q('#shell-navigation')!;
    const buttons = [...drawer.querySelectorAll('button')];
    expect(buttons.filter((button) => (button.getAttribute('aria-label') ?? button.textContent!.trim()) === 'Close')).toEqual([]);
    expect(q('[data-shell-drawer-close]')).toBeNull();
    const focusable = [...drawer.querySelectorAll<HTMLElement>('a[href], button')].filter((element) => !element.closest('[popover]'));
    expect(focusable[0]!.hasAttribute('data-nav-up')).toBe(true);
    expect(focusable[1]!.hasAttribute('data-nav-add-workstream')).toBe(true);
    const last = focusable.at(-1)!;
    expect(last.hasAttribute('data-shell-drawer-dismiss')).toBe(true);
    expect(last.textContent!.trim()).toBe('Close navigation');
    expect(last.getAttribute('type')).toBe('button');
  });

  // Slice 82.2 R2.2: one Close for assistive tech; the backdrop is a pointer target only.
  it('hides the backdrop from assistive tech, leaves one Close navigation, and returns focus to Menu', async () => {
    const { q, stable, openDrawer } = await renderAt(true);
    await openDrawer();
    const backdrop = q('[data-shell-drawer-backdrop]')!;
    expect(backdrop.getAttribute('aria-hidden')).toBe('true');
    expect(backdrop.getAttribute('tabindex')).toBe('-1');
    const named = [...document.querySelectorAll<HTMLElement>('button')]
      .filter((button) => !button.closest('[aria-hidden="true"]'))
      .filter((button) => (button.getAttribute('aria-label') ?? button.textContent!.trim()) === 'Close navigation');
    expect(named).toHaveLength(1);
    named[0]!.click();
    await stable();
    expect(q('#shell-navigation')!.getAttribute('role')).toBeNull();
    expect(document.activeElement).toBe(q('[data-shell-menu]'));
  });

  it('opens with the current item scrolled into view, focus on the drawer', async () => {
    const scrolled: Element[] = [];
    Object.defineProperty(Element.prototype, 'scrollIntoView', { configurable: true, value(this: Element) { scrolled.push(this); } });
    try {
      const { q, openDrawer } = await renderAt(true);
      const context = TestBed.inject(NavigationContext);
      const root = { id: 'project-1' as ProjectId, name: 'Personal workspace', status: 'active' as const };
      context.publish({ projectId: root.id, status: 'ready', root, ancestors: [], current: root, pages: [], currentKind: 'home', addBlockedReason: null });
      await openDrawer();

      expect(scrolled).toEqual([q('#shell-navigation [aria-current]')]);
      expect(document.activeElement).toBe(q('#shell-navigation'));
    } finally {
      Reflect.deleteProperty(Element.prototype, 'scrollIntoView');
    }
  });

  // Slice 85.2 R16: + Workstream and Choose pages… are the requests' anchors (Slice 81, step 6, for the pencil).
  describe('the tree’s two actions reach the project shell’s handlers', () => {
    const withPlace = () => {
      const context = TestBed.inject(NavigationContext);
      const root = { id: 'project-1' as ProjectId, name: 'Personal workspace', status: 'active' as const };
      context.publish({ projectId: root.id, status: 'ready', root, ancestors: [], current: root, pages: [], currentKind: 'home', addBlockedReason: null });
      const handlers = { openPageSettings: vi.fn(), openAddWorkstream: vi.fn() };
      context.register(handlers);
      return handlers;
    };
    const choose = async (q: Query, stable: () => Promise<void>, item: string) => {
      q(item)!.click();
      await stable();
      await stable();
    };

    it.each([
      ['openPageSettings', '[data-nav-choose-pages]'],
      ['openAddWorkstream', '[data-nav-add-workstream]'],
    ] as const)('at desktop width, %s gets its control as source and focus return', async (handler, item) => {
      const { q, stable } = await renderAt(false);
      const handlers = withPlace();
      await stable();
      await choose(q, stable, item);
      const control = q(item)!;
      expect(handlers[handler]).toHaveBeenCalledExactlyOnceWith({ source: control, returnFocus: control });
    });

    it.each([
      ['openPageSettings', '[data-nav-choose-pages]'],
      ['openAddWorkstream', '[data-nav-add-workstream]'],
    ] as const)('in the drawer, %s closes the drawer first and gets no source with Menu as focus return', async (handler, item) => {
      const { q, stable, openDrawer } = await renderAt(true);
      const handlers = withPlace();
      await openDrawer();
      handlers[handler].mockImplementation(() => {
        // The drawer has closed by the time the handler runs: the lift opens over the workspace.
        expect(q('#shell-navigation')!.getAttribute('role')).toBeNull();
        expect(q('main')!.hasAttribute('inert')).toBe(false);
      });
      await choose(q, stable, item);
      const menu = q('[data-shell-menu]')!;
      expect(handlers[handler]).toHaveBeenCalledExactlyOnceWith({ source: null, returnFocus: menu });
      expect(document.activeElement).toBe(menu);
    });
  });

  // The development panel closes on a `document` Escape. One key must not close both.
  it('ignores an Escape that did not come from inside the drawer', async () => {
    const { q, stable, openDrawer } = await renderAt(true);
    await openDrawer();

    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await stable();

    expect(q('#shell-navigation')!.getAttribute('role')).toBe('dialog');
  });

  it.each([
    ['a destination', 'Settings'],
    ['the route already current, where the router emits no navigation', 'Home'],
  ])('closes after choosing %s and focuses the workspace', async (_case, label) => {
    const { element, q, stable, openDrawer } = await renderAt(true);
    await openDrawer();
    const link = [...element.querySelectorAll<HTMLAnchorElement>('a[data-nav-item]')].find(
      (anchor) => anchor.textContent?.trim() === label,
    )!;

    link.click();
    await stable();

    expect(q('#shell-navigation')!.getAttribute('role')).toBeNull();
    expect(document.activeElement).toBe(q('main'));
  });

  it('closes after choosing a project from the tree', async () => {
    const project = ProjectSchema.parse({
      id: 'project-phone',
      workspaceId: 'workspace-demo',
      kind: 'root',
      name: 'Phone project',
      status: 'active',
      projectLayoutMode: 'flow',
      createdAt: '2026-08-01T16:00:00.000Z',
      updatedAt: '2026-08-01T16:00:00.000Z',
    });
    const { q, stable, openDrawer } = await renderAt(true, { projects: [project] });
    await openDrawer();

    q('a[data-project]')!.click();
    await stable();

    expect(q('#shell-navigation')!.getAttribute('role')).toBeNull();
    expect(document.activeElement).toBe(q('main'));
  });

  it('stays open for New project and a modified or middle click', async () => {
    const { q, stable, openDrawer } = await renderAt(true);
    await openDrawer();

    q('[data-new-project]')!.click();
    q('a[data-nav-item]')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, ctrlKey: true }));
    q('a[data-nav-item]')!.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true, button: 1 }));
    await stable();

    expect(q('#shell-navigation')!.getAttribute('role')).toBe('dialog');
  });

  // Slice 79: the Menu first, then the name field, after the drawer's own focus move.
  it('opens the drawer first for a page’s create request, and ends with focus in the name', async () => {
    const { fixture, q, stable } = await renderAt(true, { projects: [] });
    const focused: Array<Element | null> = [];
    const record = () => focused.push(document.activeElement);
    document.addEventListener('focusin', record);

    fixture.debugElement.injector.get(SHELL_COMMANDS).requestCreate();
    await stable();
    document.removeEventListener('focusin', record);

    expect(q('#shell-navigation')!.getAttribute('role')).toBe('dialog');
    expect(document.activeElement).toBe(q('[data-create-project-name]'));
    expect(focused.at(-1)).toBe(q('[data-create-project-name]'));
  });

  it('reopens the form in a drawer already open, without moving the drawer', async () => {
    const { fixture, q, stable, openDrawer } = await renderAt(true, { projects: [] });
    await openDrawer();

    fixture.debugElement.injector.get(SHELL_COMMANDS).requestCreate();
    await stable();

    expect(q('#shell-navigation')!.getAttribute('role')).toBe('dialog');
    expect(q('[data-create-project-name]')).not.toBeNull();
    expect(document.activeElement).toBe(q('[data-create-project-name]'));
  });

  const submitCreate = async (q: Query, stable: () => Promise<void>) => {
    q('[data-new-project]')!.click();
    await stable();
    q<HTMLInputElement>('[data-create-project-name]')!.value = 'Phone project';
    q('[data-create-project-submit]')!.click();
    await stable();
  };

  it('closes behind a successful create and focuses the workspace', async () => {
    const { q, stable, openDrawer } = await renderAt(true, { projects: [] });
    const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
    await openDrawer();

    await submitCreate(q, stable);

    expect(navigate).toHaveBeenCalledWith(['/projects', 'project-created']);
    expect(q('#shell-navigation')!.getAttribute('role')).toBeNull();
    expect(document.activeElement).toBe(q('main'));
  });

  it('keeps the drawer, the draft and focus in the form when the create fails', async () => {
    const { q, stable, openDrawer } = await renderAt(true, {
      projects: [],
      failOn: { 'projects.create': new GatewayError('unreachable', 0, 'the prototype host is not running') },
    });
    await openDrawer();

    await submitCreate(q, stable);

    expect(q('#shell-navigation')!.getAttribute('role')).toBe('dialog');
    expect(q('[data-create-error]')?.textContent).toContain('not running');
    expect(q<HTMLInputElement>('[data-create-project-name]')?.value).toBe('Phone project');
    expect(document.activeElement).toBe(q('[data-create-project-name]'));
  });

  // A create that fails after the person dismissed the drawer would otherwise report its error,
  // and reopen its form, inside a hidden, inert drawer where nobody hears or reaches it.
  it('reopens a dismissed drawer when a create it sent fails', async () => {
    const { q, stable, openDrawer } = await renderAt(true, { projects: [] });
    let fail: (error: unknown) => void = () => {};
    vi.spyOn(TestBed.inject(WORK_MANAGER_GATEWAY).projects, 'create').mockReturnValue(
      new Promise((_resolve, reject) => (fail = reject)),
    );
    await openDrawer();
    q('[data-new-project]')!.click();
    await stable();
    q<HTMLInputElement>('[data-create-project-name]')!.value = 'Phone project';
    q('[data-create-project-submit]')!.click();
    q('[data-shell-drawer-backdrop]')!.click();
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(q('#shell-navigation')!.getAttribute('role')).toBeNull();

    fail(new GatewayError('unreachable', 0, 'the prototype host is not running'));
    await stable();

    expect(q('#shell-navigation')!.getAttribute('role')).toBe('dialog');
    expect(q('[data-create-error] [data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t create “Phone project”. Try again.');
    expect(q('[data-create-error] details')?.textContent).toContain('not running');
    expect(document.activeElement).toBe(q('[data-create-project-name]'));
  });

  // An identical second refusal does not change the sidebar's `createError` input — a template
  // binding compares by value — yet the form it closed on submit must still come back with focus.
  it('reopens the form with focus after a second, identical refusal', async () => {
    const { q, stable, openDrawer } = await renderAt(true, {
      identity: new GatewayError('unauthorized', 401, 'no persona'),
    });
    await openDrawer();

    await submitCreate(q, stable);
    expect(q('[data-create-error]')?.textContent).toContain('nowhere to put');
    q('[data-create-project-submit]')!.click();
    await stable();

    expect(q('[data-create-project-form]')).not.toBeNull();
    expect(document.activeElement).toBe(q('[data-create-project-name]'));
  });

  it('reopens the form with focus after a second, identical write failure', async () => {
    const { q, stable, openDrawer } = await renderAt(true, {
      projects: [],
      failOn: { 'projects.create': new GatewayError('unreachable', 0, 'the prototype host is not running') },
    });
    await openDrawer();

    await submitCreate(q, stable);
    q('[data-create-project-submit]')!.click();
    await stable();

    expect(q('[data-create-error]')?.textContent).toContain('not running');
    expect(q('[data-create-project-form]')).not.toBeNull();
    expect(document.activeElement).toBe(q('[data-create-project-name]'));
  });

  it('does not reopen the drawer for an old failure when the window narrows', async () => {
    const { q, stable } = await renderAt(false, {
      projects: [],
      failOn: { 'projects.create': new GatewayError('unreachable', 0, 'the prototype host is not running') },
    });
    await submitCreate(q, stable);
    expect(q('[data-create-error]')).not.toBeNull();

    media!.flip(true);
    await stable();

    expect(q('#shell-navigation')!.getAttribute('role')).toBeNull();
  });

  it('resets an open drawer on widening and leaves focus on the link it was on', async () => {
    const { q, stable, openDrawer } = await renderAt(true);
    await openDrawer();
    const link = q('a[data-nav-item]')!;
    link.focus();

    media!.flip(false);
    await stable();

    expect(q('[data-shell-menu]')).toBeNull();
    const drawer = q('#shell-navigation')!;
    expect(drawer.getAttribute('role')).toBeNull();
    expect(drawer.hasAttribute('inert')).toBe(false);
    expect(q('app-top-bar')!.hasAttribute('inert')).toBe(false);
    expect(q('main')!.hasAttribute('inert')).toBe(false);
    expect(document.activeElement).toBe(link);

    // Narrowing again starts closed: no stale open state survived the round trip.
    media!.flip(true);
    await stable();
    expect(q('[data-shell-menu]')!.getAttribute('aria-expanded')).toBe('false');
  });

  it.each([
    ['Close navigation', (q: Query) => q('[data-shell-drawer-dismiss]')!.focus()],
    ['the dialog itself', (_q: Query) => undefined],
  ])('moves focus to the first navigation item when widening removes %s', async (_case, place) => {
    const { q, stable, openDrawer } = await renderAt(true);
    await openDrawer();
    place(q);

    media!.flip(false);
    await stable();

    expect(document.activeElement).toBe(q('[data-nav-item]'));
  });

  // Found in real use: Escape returns focus to Menu, and Menu does not exist at desktop width.
  it('moves focus to the first navigation item when widening removes the Menu it was on', async () => {
    const { q, stable } = await renderAt(true);
    q('[data-shell-menu]')!.focus();

    media!.flip(false);
    await stable();

    expect(document.activeElement).toBe(q('[data-nav-item]'));
  });

  it('rescues focus from the sidebar to Menu when narrowing hides it', async () => {
    const { q, stable } = await renderAt(false);
    q('a[data-nav-item]')!.focus();

    media!.flip(true);
    await stable();

    expect(document.activeElement).toBe(q('[data-shell-menu]'));
  });

  it('leaves focus alone when narrowing and it was not in the sidebar', async () => {
    const { q, stable } = await renderAt(false);
    q('[data-theme-toggle]')!.focus();

    media!.flip(true);
    await stable();

    expect(document.activeElement).toBe(q('[data-theme-toggle]'));
  });

  it('stops listening to the query when destroyed', async () => {
    const { fixture } = await renderAt(true);
    expect(media!.listeners.size).toBe(1);

    fixture.destroy();

    expect(media!.listeners.size).toBe(0);
  });
});
