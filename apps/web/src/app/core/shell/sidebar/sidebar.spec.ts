import { Component } from '@angular/core';
import { TestBed, type ComponentFixture } from '@angular/core/testing';
import type { Project, ProjectId } from '@cwm/contracts';
import { afterEach, describe, expect, it } from 'vitest';
import { Router, provideRouter } from '@angular/router';
import { shellTestProviders } from '../../gateway/testing/shell-test-providers';
import type { Failure } from '../../../shared/feedback/failure';
import type { ProjectPlace } from '../navigation-context';
import type { ProjectTreeNode } from '../shell-store';
import { Sidebar } from './sidebar';

const CREATE_FAILED: Failure = { sentence: 'Couldn’t create “Prototype review”. Try again.', reason: 'the prototype host is not running' };
const AT = '2026-08-01T16:00:00.000Z';

const node = (id: string, name: string, children: ProjectTreeNode[] = []): ProjectTreeNode => ({
  project: {
    id,
    workspaceId: 'workspace-demo',
    name,
    status: 'active',
    projectLayoutMode: 'flow',
    createdAt: AT,
    updatedAt: AT,
  } as unknown as Project,
  children,
});

const render = async (
  inputs: { projectTree?: ProjectTreeNode[]; failure?: Failure | null; loading?: boolean; createError?: Failure | null; hasArchived?: boolean } = {},
) => {
  TestBed.configureTestingModule({ imports: [Sidebar], providers: shellTestProviders() });
  const fixture: ComponentFixture<Sidebar> = TestBed.createComponent(Sidebar);
  fixture.componentRef.setInput('projectTree', inputs.projectTree ?? []);
  fixture.componentRef.setInput('failure', inputs.failure ?? null);
  fixture.componentRef.setInput('loading', inputs.loading ?? false);
  fixture.componentRef.setInput('createError', inputs.createError ?? null);
  if (inputs.hasArchived !== undefined) fixture.componentRef.setInput('hasArchived', inputs.hasArchived);
  const created: string[] = [];
  fixture.componentInstance.createRequested.subscribe((name) => created.push(name));
  let retries = 0;
  fixture.componentInstance.retryRequested.subscribe(() => retries++);
  await fixture.whenStable();
  return { fixture, element: fixture.nativeElement as HTMLElement, created, retries: () => retries };
};

const openCreateForm = async (
  fixture: ComponentFixture<Sidebar>,
  element: HTMLElement,
): Promise<HTMLInputElement> => {
  element.querySelector<HTMLElement>('[data-new-project]')!.click();
  await fixture.whenStable();
  return element.querySelector<HTMLInputElement>('[data-create-project-name]')!;
};

/** The visible words, without decorative (`aria-hidden`) icons. */
const wordsOf = (item: Element): string => {
  const copy = item.cloneNode(true) as Element;
  for (const hidden of copy.querySelectorAll('[aria-hidden="true"]')) hidden.remove();
  return (copy.textContent ?? '').replace(/\s+/g, ' ').trim();
};

const textOf = (element: HTMLElement, selector: string) => [...element.querySelectorAll(selector)].map(wordsOf);

describe('Sidebar', () => {
  it('pins the identity and Settings links outside the scrolling tree', async () => {
    const { element, fixture } = await render();
    const footer = element.querySelector('.sidebar__account')!;
    expect(footer.previousElementSibling?.classList.contains('sidebar__scroll')).toBe(true);
    expect(footer.querySelector('[data-sidebar-settings]')?.getAttribute('href')).toBe('/settings');
    expect(footer.querySelector('[data-account-link]')).toBeNull();
    fixture.componentRef.setInput('userName', 'Demo User');
    await fixture.whenStable();
    expect(footer.querySelector('[data-account-link]')?.getAttribute('href')).toBe('/settings/account');
    expect(footer.querySelector('[data-identity-name]')?.textContent).toBe('Demo User');
  });

  it('lists §23’s destinations, in §23’s order', async () => {
    const { element } = await render();

    // Slice 85.4 RP: Calendar and Search are not listed until Slices 18 and 21 build them.
    expect(textOf(element, '[data-nav-item]')).toEqual(['Home']);
    expect(textOf(element, '[data-projects-label]')).toEqual(['Projects']);
  });

  // Asserted on the rendered href, not on a `routerLink` attribute: routerLink is an input
  // and is never reflected into the DOM, so a `[routerLink]` selector would match nothing.
  it('points each destination at its §68 route', async () => {
    const { element } = await render({ projectTree: [node('project-1', 'Personal workspace')] });

    const hrefs = Object.fromEntries(
      [...element.querySelectorAll('a[data-nav-item], a[data-project]')].map((anchor) => [
        anchor.textContent?.trim(),
        anchor.getAttribute('href'),
      ]),
    );

    expect(Object.keys(hrefs)).not.toContain('Calendar');
    expect(Object.keys(hrefs)).not.toContain('Search');
    expect(hrefs).toMatchObject({
      Home: '/app',
      'Personal workspace': '/projects/project-1',
    });
  });

  // Slice 81, B: "Projects" is a group label, not a toggle and not a heading (§68 has no
  // `/projects`). It takes focus only programmatically, as the failed read's recovery target.
  it('makes Projects a group label, not a toggle, a link or a heading', async () => {
    const { element } = await render({ projectTree: [node('project-1', 'Personal workspace')] });
    const label = element.querySelector<HTMLElement>('[data-projects-label]')!;

    expect(label.tagName).toBe('SPAN');
    expect(label.getAttribute('aria-expanded')).toBeNull();
    expect(label.getAttribute('tabindex')).toBe('-1');
    expect(label.hasAttribute('data-recovery-focus')).toBe(true);
    expect(element.querySelector('[data-projects-toggle]')).toBeNull();
    expect(element.querySelector('ul.projects')?.getAttribute('aria-labelledby')).toBe(label.id);
  });

  it('lists only the roots at the top level, until expanded', async () => {
    const { element } = await render({
      projectTree: [
        node('project-renovation', 'Home renovation', [
          node('project-kitchen', 'Kitchen', [node('project-cabinets', 'Cabinets')]),
          node('project-garden', 'Garden'),
        ]),
        node('project-launch', 'Website launch'),
      ],
    });

    expect(textOf(element, '[data-project]')).toEqual(['Home renovation', 'Website launch']);
    expect(element.querySelector('[data-nav-work], [data-project-id] ul')).toBeNull();
    const lists = [...element.querySelectorAll('ul')];
    for (const list of lists) expect([...list.children].every((child) => child.tagName === 'LI')).toBe(true);
  });

  it('says so when there are no projects, rather than leaving a gap', async () => {
    const { element } = await render({ projectTree: [] });

    expect(element.querySelector('[data-projects-empty]')?.textContent?.trim()).toBe('No projects yet');
    expect(element.querySelector('[data-projects-empty] a')).toBeNull();
  });

  // Slice 79 (W4-034): only archived projects exist, so "No projects yet" would be false.
  it('says No active projects. with a link to Settings › Archived projects when only archived ones exist', async () => {
    const { element } = await render({ projectTree: [], hasArchived: true });
    const empty = element.querySelector<HTMLElement>('[data-projects-empty]')!;

    expect(empty.classList).toContain('state-message--empty');
    expect(empty.textContent).toContain('No active projects.');
    expect(empty.textContent).not.toContain('No projects yet');
    const link = empty.querySelector<HTMLAnchorElement>('a')!;
    expect(link.textContent?.trim()).toBe('View archives');
    expect(link.getAttribute('href')).toBe('/settings/archived-projects');
    // Slice 81, decision 2: a themed small button-link, not an underlined content link; the sidebar grows it to 44 px under a coarse pointer.
    expect([link.classList.contains('button'), link.hasAttribute('data-projects-archived-link')]).toEqual([true, true]);
  });

  it('says neither while loading or after a failure, with only archived projects', async () => {
    const loading = await render({ projectTree: [], hasArchived: true, loading: true });
    expect(loading.element.querySelector('[data-projects-empty]')).toBeNull();
    TestBed.resetTestingModule();

    const failed = await render({ projectTree: [], hasArchived: true, failure: { sentence: 'Couldn’t load your projects.', reason: null } });
    expect(failed.element.querySelector('[data-projects-empty]')).toBeNull();
  });

  it('keeps the tree, with no archived wording, when live projects exist beside archived ones', async () => {
    const { element } = await render({ projectTree: [node('project-1', 'Personal workspace')], hasArchived: true });

    expect(textOf(element, '[data-project]')).toEqual(['Personal workspace']);
    expect(element.querySelector('[data-projects-empty]')).toBeNull();
  });

  // Slice 78 (L4-001): loading is not empty.
  it('says Loading projects… while the first read is in flight, and never No projects yet', async () => {
    const { element } = await render({ projectTree: [], loading: true });

    expect(element.querySelector('[data-projects-loading]')?.textContent?.trim()).toBe('Loading projects…');
    expect(element.querySelector('[data-projects-empty]')).toBeNull();
    expect(element.querySelector('[data-projects-region]')?.getAttribute('aria-busy')).toBe('true');
  });

  it('keeps the tree, not a loading line, when a read runs over projects already shown', async () => {
    const { element } = await render({ projectTree: [node('project-1', 'Personal workspace')], loading: true });

    expect(textOf(element, '[data-project]')).toEqual(['Personal workspace']);
    expect(element.querySelector('[data-projects-loading]')).toBeNull();
  });

  // Slice 78 (L4-002): a sentence in product words, the reason under Details, Try again — and
  // polite, not an alert, so Home's own failure is the one alert on the page.
  it('shows a failed load as a polite sentence with Try again and the reason under Details', async () => {
    const { fixture, element, retries } = await render({
      failure: { sentence: 'Couldn’t load your projects.', reason: 'could not reach the prototype host' },
    });

    const failure = element.querySelector<HTMLElement>('[data-projects-error]')!;
    expect(failure.querySelector('[data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t load your projects.');
    expect(failure.querySelector('details')?.hasAttribute('open')).toBe(false);
    expect(failure.querySelector('details')?.textContent).toContain('could not reach');
    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(failure.closest('[role="status"]')).not.toBeNull();
    expect(element.querySelector('[data-projects-empty]')).toBeNull();

    failure.querySelector<HTMLElement>('[data-recovery="try-again"]')!.click();
    await fixture.whenStable();
    expect(retries()).toBe(1);
  });

  it('keeps the failure and its Try again, busy, while the retry runs', async () => {
    const { fixture, element, retries } = await render({
      failure: { sentence: 'Couldn’t load your projects.', reason: 'boom' },
      loading: true,
    });

    const button = element.querySelector<HTMLElement>('[data-projects-error] [data-recovery="try-again"]')!;
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(element.querySelector('[data-projects-loading]')).toBeNull();
    button.click();
    await fixture.whenStable();
    expect(retries()).toBe(0);
  });

  // §81's create, and the boundary that keeps §19 honest. The gateway is deliberately
  // **not provided**: a sidebar that injected one would throw at creation, so this fails
  // the moment a presentational component starts talking to the boundary itself.
  it('emits a create request and injects no gateway', async () => {
    TestBed.configureTestingModule({ imports: [Sidebar], providers: [provideRouter([])] });
    const fixture: ComponentFixture<Sidebar> = TestBed.createComponent(Sidebar);
    fixture.componentRef.setInput('projectTree', []);
    fixture.componentRef.setInput('failure', null);
    const created: string[] = [];
    fixture.componentInstance.createRequested.subscribe((name) => created.push(name));
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;

    const name = await openCreateForm(fixture, element);
    name.value = '  Prototype review  ';
    element.querySelector<HTMLElement>('[data-create-project-submit]')!.click();
    await fixture.whenStable();

    expect(created).toEqual(['Prototype review']);
    // And the form closed behind it — the navigation is the confirmation.
    expect(element.querySelector('[data-create-project-form]')).toBeNull();
  });

  it('refuses a blank name without emitting', async () => {
    const { fixture, element, created } = await render();
    const name = await openCreateForm(fixture, element);

    name.value = '   ';
    element.querySelector<HTMLElement>('[data-create-project-submit]')!.click();
    await fixture.whenStable();

    expect(created).toEqual([]);
    // The form stays open, because there is nothing yet to close it over.
    expect(element.querySelector('[data-create-project-form]')).not.toBeNull();
  });

  it('says Enter a name. beside a refused blank name, keeps focus there, and clears on typing (Slice 75, L4-024)', async () => {
    const { fixture, element } = await render();
    const name = await openCreateForm(fixture, element);
    expect(element.querySelector('[data-create-project-form]')?.hasAttribute('novalidate')).toBe(true);

    name.value = '';
    element.querySelector<HTMLElement>('[data-create-project-submit]')!.click();
    await fixture.whenStable();

    const message = element.querySelector<HTMLElement>('[data-create-project-name-error]')!;
    expect(message.textContent?.trim()).toBe('Enter a name.');
    expect(message.getAttribute('role')).toBe('alert');
    const field = element.querySelector<HTMLInputElement>('[data-create-project-name]')!;
    expect(field.getAttribute('aria-invalid')).toBe('true');
    expect(field.getAttribute('aria-describedby')).toBe(message.id);
    expect(document.activeElement).toBe(field);

    field.value = 'R';
    field.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    expect(element.querySelector('[data-create-project-name-error]')).toBeNull();
    expect(field.getAttribute('aria-invalid')).toBeNull();
  });

  it('forgets a refusal when the form is closed and opened again', async () => {
    const { fixture, element } = await render();
    const name = await openCreateForm(fixture, element);
    name.value = '';
    element.querySelector<HTMLElement>('[data-create-project-submit]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('[data-create-project-name-error]')).not.toBeNull();

    element.querySelector<HTMLElement>('[data-new-project]')!.click();
    await fixture.whenStable();
    await openCreateForm(fixture, element);
    expect(element.querySelector('[data-create-project-name-error]')).toBeNull();
  });

  // The regression: `error` replaces the tree, so routing a failed creation onto it would
  // wipe navigation because one write failed.
  it('renders the project tree and the create error at the same time', async () => {
    const { element } = await render({
      projectTree: [node('project-1', 'Personal workspace')],
      createError: CREATE_FAILED,
    });

    // Slice 78: the sentence, polite to nothing else on Home, its reason under a closed Details.
    const error = element.querySelector<HTMLElement>('[data-create-error]')!;
    expect(error.querySelector('[data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t create “Prototype review”. Try again.');
    expect(error.querySelector('[data-failure-sentence]')?.getAttribute('role')).toBe('alert');
    expect(error.querySelector('details')?.open).toBe(false);
    expect(error.querySelector('details')?.textContent).toContain('not running');
    expect(textOf(element, '[data-project]')).toEqual(['Personal workspace']);
    expect(element.querySelector('[data-projects-error]')).toBeNull();
  });

  // A failed creation must not cost the user their typing: they would otherwise be looking
  // at an error beside a closed, empty form and have to retype the name to retry.
  it('puts the form back, with the name still in it, when the creation fails', async () => {
    const { fixture, element } = await render();
    const name = await openCreateForm(fixture, element);
    name.value = 'Prototype review';
    element.querySelector<HTMLElement>('[data-create-project-submit]')!.click();
    await fixture.whenStable();
    expect(element.querySelector('[data-create-project-form]')).toBeNull();

    fixture.componentRef.setInput('createError', CREATE_FAILED);
    await fixture.whenStable();

    expect(element.querySelector('[data-create-project-form]')).not.toBeNull();
    const field = element.querySelector<HTMLInputElement>('[data-create-project-name]')!;
    expect(field.value).toBe('Prototype review');
    // The reopened name is described by the sentence alone, never the reason.
    const sentence = element.querySelector('[data-create-error] [data-failure-sentence]');
    expect(sentence?.textContent?.trim()).toBe('Couldn’t create “Prototype review”. Try again.');
    expect(element.querySelector(`#${field.getAttribute('aria-describedby')}`)).toBe(sentence);
  });

  // Slice 58: the optimistic close removed the focused Create button, so without this focus
  // falls to the document — at every width, and out of the phone drawer entirely.
  it('moves focus back into the name input when a failed creation reopens the form', async () => {
    const { fixture, element } = await render();
    document.body.appendChild(element);
    try {
      const name = await openCreateForm(fixture, element);
      name.value = 'Prototype review';
      const submit = element.querySelector<HTMLElement>('[data-create-project-submit]')!;
      submit.focus();
      submit.click();
      await fixture.whenStable();

      fixture.componentRef.setInput('createError', CREATE_FAILED);
      await fixture.whenStable();
      await fixture.whenStable();

      expect(document.activeElement).toBe(element.querySelector('[data-create-project-name]'));
    } finally {
      element.remove();
    }
  });

  // Slice 72 (W2-001, W4-002, W1-004, W3-007): opening the form is the form's own control, so
  // focus goes straight into the name rather than staying on the "+" that opened it.
  it('moves focus into the name field when New project opens the form', async () => {
    const { fixture, element } = await render();
    document.body.appendChild(element);
    try {
      const plus = element.querySelector<HTMLElement>('[data-new-project]')!;
      plus.focus();
      plus.click();
      await fixture.whenStable();
      await fixture.whenStable();

      expect(document.activeElement).toBe(element.querySelector('[data-create-project-name]'));
    } finally {
      element.remove();
    }
  });

  // Slice 72 (W1-003): the label is visible, not clipped away, and it keeps the name the core
  // task script uses.
  it('labels the name field with a visible "Project name" control label', async () => {
    const { fixture, element } = await render();
    await openCreateForm(fixture, element);

    const label = element.querySelector<HTMLLabelElement>('label[for="new-project-name"]')!;
    expect(label.textContent?.trim()).toBe('Project name');
    expect(label.classList).toContain('control-label');
    expect(label.classList).not.toContain('create-project__label');
  });
});

@Component({ template: '' })
class Blank {}

const HOME_RENOVATION = { id: 'project-renovation' as ProjectId, name: 'Home renovation', status: 'active' as const };
const KITCHEN = { id: 'project-kitchen' as ProjectId, name: 'Kitchen', status: 'active' as const };
const LEGACY_ATTIC = { id: 'project-attic' as ProjectId, name: 'Legacy attic', status: 'archived' as const };
const LEGACY_SHELVING = { id: 'project-shelving' as ProjectId, name: 'Legacy shelving', status: 'archived' as const };

/** `nested-projects`' shape, as `ShellStore` reads it: Legacy attic is archived with its child, so neither is listed. */
const TREE = (): ProjectTreeNode[] => [
  node('project-renovation', 'Home renovation', [
    node('project-kitchen', 'Kitchen', [node('project-cabinets', 'Cabinets')]),
    node('project-garden', 'Garden'),
  ]),
  node('project-launch', 'Website launch'),
];

const place = (overrides: Partial<ProjectPlace> = {}): ProjectPlace => ({
  projectId: HOME_RENOVATION.id,
  status: 'ready',
  root: HOME_RENOVATION,
  ancestors: [],
  current: HOME_RENOVATION,
  pages: [{ kind: 'todos', label: 'Todos' }, { kind: 'reflections', label: 'Reflections' }],
  currentKind: 'home',
  addBlockedReason: null,
  ...overrides,
});

/** The tree at a real URL, so `routerLinkActive` marks destinations as the app does. */
const renderAt = async (url: string, projectPlace: ProjectPlace | null, projectTree: ProjectTreeNode[] = TREE()) => {
  TestBed.configureTestingModule({
    imports: [Sidebar],
    providers: [...shellTestProviders(), provideRouter([{ path: '**', component: Blank }])],
  });
  await TestBed.inject(Router).navigateByUrl(url);
  const fixture = TestBed.createComponent(Sidebar);
  fixture.componentRef.setInput('projectTree', projectTree);
  fixture.componentRef.setInput('failure', null);
  fixture.componentRef.setInput('projectPlace', projectPlace);
  await fixture.whenStable();
  const element = fixture.nativeElement as HTMLElement;
  const current = () => [...element.querySelectorAll('[aria-current]')].map((item) => [wordsOf(item), item.getAttribute('aria-current')]);
  return { fixture, element, current };
};

describe('Sidebar — inline navigation (Slice 89)', () => {

  it('keeps the workspace visible and independently expands projects with no optional pages', async () => {
    const roots = TREE();
    roots[1]!.children.push(node('project-copy', 'Copy'));
    const { element, fixture, current } = await renderAt('/projects/project-renovation', place(), roots);
    expect(textOf(element, '[data-nav-item]')).toEqual(['Home']);
    expect(textOf(element, '[data-project]')).toEqual(['Home renovation', 'Website launch']);
    expect(current()).toEqual([['Home renovation', 'page']]);
    expect(element.querySelector('[data-nav-choose-pages], [data-nav-up], [data-nav-page="todos"]')).toBeNull();
    const buttons = element.querySelectorAll<HTMLButtonElement>('[data-project-disclosure]');
    buttons[1]!.click();
    await fixture.whenStable();
    expect(textOf(element, '[data-nav-work]')).toEqual(['Kitchen', 'Garden', 'Copy']);
    buttons[0]!.click();
    await fixture.whenStable();
    expect(textOf(element, '[data-nav-work]')).toEqual(['Copy']);
    expect(buttons[0]!.getAttribute('aria-expanded')).toBe('false');
    expect(buttons[1]!.getAttribute('aria-expanded')).toBe('true');
  });

  it('keeps the same link and location when a base page becomes a work item', async () => {
    const roots = TREE();
    const kitchen = roots[0]!.children[0]!;
    kitchen.project = { ...kitchen.project, kind: 'subproject', parentProjectId: HOME_RENOVATION.id, basePage: true };
    const { element, fixture } = await renderAt('/projects/project-kitchen', place({
      current: KITCHEN, ancestors: [HOME_RENOVATION], projectId: KITCHEN.id, currentKind: null,
    }), roots);
    const page = element.querySelector('[data-nav-page="project-kitchen"]')!;
    expect(page.getAttribute('href')).toBe('/projects/project-kitchen');
    expect(page.getAttribute('aria-current')).toBe('page');
    fixture.componentRef.setInput('projectTree', TREE());
    await fixture.whenStable();
    expect(element.querySelector('[data-nav-work][aria-current="page"]')).toBe(page);
  });

  it('draws the current item under its real path when the read does not list it', async () => {
    const { element, current } = await renderAt(
      '/projects/project-shelving',
      place({ projectId: LEGACY_SHELVING.id, current: LEGACY_SHELVING, ancestors: [HOME_RENOVATION, LEGACY_ATTIC], currentKind: null }),
    );

    expect(current()).toEqual([['Legacy shelving Archived', 'page']]);
    const attic = element.querySelector('[data-nav-work-id="project-attic"]')!;
    expect(wordsOf(attic.querySelector('a[data-nav-work]')!)).toBe('Legacy attic Archived');
    expect(attic.querySelector('[data-nav-work-id="project-shelving"]')).not.toBeNull();
  });

  it.each([
    ['/app', null],
    ['/projects/project-renovation/pages/todos', place({ currentKind: 'todos' })],
    ['/projects/project-cabinets', place({ projectId: 'project-cabinets' as ProjectId, current: { id: 'project-cabinets' as ProjectId, name: 'Cabinets', status: 'active' }, ancestors: [HOME_RENOVATION, KITCHEN], currentKind: null })],
  ] as const)('draws the current item at %s as the one tree row', async (url, projectPlace) => {
    const { element } = await renderAt(url, projectPlace);
    const marked = [...element.querySelectorAll<HTMLElement>('[aria-current]')];

    expect(marked).toHaveLength(1);
    expect(marked[0]!.classList).toContain('tree-link');
    expect(marked[0]!.getAttribute('style')).toBeNull();
    expect(element.querySelectorAll('.sidebar__scroll a:not(.tree-link):not([data-projects-archived-link])')).toHaveLength(0);
  });
});

/** A chain of `depth` workstreams under Home renovation, each the only child of the one before. */
const chain = (depth: number): ProjectTreeNode[] => {
  let nodes: ProjectTreeNode[] = [];
  for (let level = depth; level >= 1; level--) nodes = [node(`project-level-${level}`, `Level ${level}`, nodes)];
  return [node('project-renovation', 'Home renovation', nodes)];
};

const CABINETS_PLACE = (overrides: Partial<ProjectPlace> = {}): ProjectPlace => place({
  projectId: 'project-cabinets' as ProjectId, current: { id: 'project-cabinets' as ProjectId, name: 'Cabinets', status: 'active' }, ancestors: [HOME_RENOVATION, KITCHEN], currentKind: null,
  ...overrides,
});

/** Attached, so focus behaves as in a page. */
const renderAttached = async (url: string, projectPlace: ProjectPlace | null, options: { projectTree?: ProjectTreeNode[]; projectActions?: boolean } = {}) => {
  const rendered = await renderAt(url, projectPlace, options.projectTree);
  if (options.projectActions !== undefined) rendered.fixture.componentRef.setInput('projectActions', options.projectActions);
  document.body.appendChild(rendered.element);
  await rendered.fixture.whenStable();
  const settle = async () => { await rendered.fixture.whenStable(); await rendered.fixture.whenStable(); };
  const disclosure = (name: string) => [...rendered.element.querySelectorAll<HTMLButtonElement>('button[data-nav-disclosure]')].find((button) => button.getAttribute('aria-label')?.endsWith(`${name}’s pages`));
  return { ...rendered, settle, disclosure };
};

describe('Sidebar — tree interaction (Slice 81, step 5)', () => {
  afterEach(() => document.body.replaceChildren());


  it('shows one plus on the active project when a handler is available', async () => {
    const { fixture, element, settle } = await renderAttached('/projects/project-renovation', place());
    expect(element.querySelector('[data-nav-add-page]')).toBeNull();
    fixture.componentRef.setInput('projectActions', true);
    await settle();
    const add = element.querySelectorAll<HTMLButtonElement>('[data-nav-add-page]');
    expect(add).toHaveLength(1);
    expect(add[0]!.getAttribute('aria-label')).toBe('Add page');
    expect(add[0]!.querySelector('app-icon')).not.toBeNull();
    expect(element.querySelector('[data-nav-choose-pages]')).toBeNull();
  });

  it('keeps an archived root’s Add page focusable, aria-disabled and described by its reason, and it emits nothing', async () => {
    const reason = 'Home renovation is archived. Restore it to add pages.';
    const { fixture, element, settle } = await renderAttached('/projects/project-renovation', place({ addBlockedReason: reason }), { projectActions: true });
    const add = element.querySelector<HTMLButtonElement>('[data-nav-add-page]')!;
    const requests: HTMLElement[] = [];
    fixture.componentInstance.addPageRequested.subscribe((source) => requests.push(source));

    expect(add.getAttribute('aria-disabled')).toBe('true');
    expect(add.disabled).toBe(false);
    expect(element.querySelector(`#${add.getAttribute('aria-describedby')}`)?.textContent?.trim()).toBe(reason);
    add.click();
    await settle();
    expect(requests).toEqual([]);
  });

  it('keeps disclosure choices across a failed load and a retry in the same root', async () => {
    const { fixture, disclosure, settle } = await renderAttached('/projects/project-renovation', place());
    disclosure('Kitchen')!.click();
    await settle();

    fixture.componentRef.setInput('projectPlace', place({ status: 'missing', root: null, current: null, pages: [], currentKind: null }));
    await settle();
    fixture.componentRef.setInput('projectPlace', place());
    await settle();

    expect(disclosure('Kitchen')!.getAttribute('aria-expanded')).toBe('true');
  });

  it('gives only a work item with children a disclosure, closed unless it is or holds the current item', async () => {
    const { element, disclosure, settle } = await renderAttached('/projects/project-renovation', place());
    const kitchen = disclosure('Kitchen')!;

    expect(element.querySelectorAll('button[data-nav-disclosure]')).toHaveLength(1);
    expect(kitchen.getAttribute('aria-expanded')).toBe('false');
    expect(kitchen.getAttribute('aria-label')).toBe('Show Kitchen’s pages');
    expect(element.querySelector('[data-nav-work-id="project-cabinets"]')).toBeNull();

    kitchen.click();
    await settle();

    expect(kitchen.getAttribute('aria-expanded')).toBe('true');
    expect(kitchen.getAttribute('aria-label')).toBe('Hide Kitchen’s pages');
    expect(element.querySelector('[data-nav-work-id="project-kitchen"] [data-nav-work-id="project-cabinets"]')).not.toBeNull();
  });

  // Slice 82.3 R4.1 (C82-CL-18): the current item opens too, so work added under it arrives in view.
  const KITCHEN_PLACE = (overrides: Partial<ProjectPlace> = {}): ProjectPlace => place({
    projectId: KITCHEN.id, current: KITCHEN, ancestors: [HOME_RENOVATION], currentKind: null, ...overrides,
  });

  it('opens the current work item’s own disclosure on arrival', async () => {
    const { element, disclosure } = await renderAttached('/projects/project-kitchen', KITCHEN_PLACE());

    expect(disclosure('Kitchen')!.getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelector('[data-nav-work-id="project-kitchen"] [data-nav-work-id="project-cabinets"]')).not.toBeNull();
  });

  it('keeps the current item closed by hand through a refresh, and a new place opens the new current item', async () => {
    const { fixture, disclosure, settle } = await renderAttached('/projects/project-kitchen', KITCHEN_PLACE());
    disclosure('Kitchen')!.click();
    await settle();
    fixture.componentRef.setInput('projectPlace', KITCHEN_PLACE());
    fixture.componentRef.setInput('projectTree', TREE());
    await settle();
    expect(disclosure('Kitchen')!.getAttribute('aria-expanded')).toBe('false');

    fixture.componentRef.setInput('projectPlace', place());
    await settle();
    fixture.componentRef.setInput('projectPlace', KITCHEN_PLACE());
    await settle();
    expect(disclosure('Kitchen')!.getAttribute('aria-expanded')).toBe('true');
  });

  it('expands the current item’s ancestors', async () => {
    const { element, disclosure } = await renderAttached('/projects/project-cabinets', CABINETS_PLACE());

    expect(disclosure('Kitchen')!.getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelector('[data-nav-work-id="project-cabinets"] a')?.getAttribute('aria-current')).toBe('page');
  });

  // Slice 85.2 R20 (L4-001): a failed load keeps the place; a failed nested project is drawn open and current.
  it('opens a failed nested place’s ancestors and marks it current', async () => {
    const failed = CABINETS_PLACE({ status: 'missing', missingReason: 'failed', ancestors: [HOME_RENOVATION], current: HOME_RENOVATION });
    const { element, disclosure } = await renderAttached('/projects/project-cabinets', failed);

    expect(disclosure('Kitchen')!.getAttribute('aria-expanded')).toBe('true');
    expect(element.querySelector('[data-nav-work-id="project-cabinets"] a')?.getAttribute('aria-current')).toBe('page');
  });

  // Step 14 review: a republished place or a refreshed tree (any live write) is not a new place,
  // so an ancestor the person closed stays closed.
  it('keeps an ancestor closed by hand closed when the same place is republished', async () => {
    const { fixture, disclosure, settle } = await renderAttached('/projects/project-cabinets', CABINETS_PLACE());
    disclosure('Kitchen')!.click();
    await settle();
    expect(disclosure('Kitchen')!.getAttribute('aria-expanded')).toBe('false');

    fixture.componentRef.setInput('projectPlace', CABINETS_PLACE());
    await settle();

    expect(disclosure('Kitchen')!.getAttribute('aria-expanded')).toBe('false');
  });

  // Step 14's own review: a re-created shell (another route config of the same project) publishes
  // loading, then ready; the same place loaded again is not a new place either.
  it('opens the ancestors when a directly loaded place turns ready', async () => {
    const { fixture, disclosure, settle } = await renderAttached('/projects/project-cabinets', CABINETS_PLACE({ status: 'loading' }));

    fixture.componentRef.setInput('projectPlace', CABINETS_PLACE());
    await settle();

    expect(disclosure('Kitchen')!.getAttribute('aria-expanded')).toBe('true');
  });

  it('keeps an ancestor closed by hand closed when a re-created shell loads the same place', async () => {
    const { fixture, disclosure, settle } = await renderAttached('/projects/project-cabinets', CABINETS_PLACE());
    disclosure('Kitchen')!.click();
    await settle();

    fixture.componentRef.setInput('projectPlace', CABINETS_PLACE({ status: 'loading' }));
    await settle();
    fixture.componentRef.setInput('projectPlace', CABINETS_PLACE());
    await settle();

    expect(disclosure('Kitchen')!.getAttribute('aria-expanded')).toBe('false');
  });

  it('keeps a work item opened by hand open across a place change in the same root', async () => {
    const { fixture, disclosure, settle } = await renderAttached('/projects/project-renovation', place());
    disclosure('Kitchen')!.click();
    await settle();

    await TestBed.inject(Router).navigateByUrl('/projects/project-renovation/pages/todos');
    fixture.componentRef.setInput('projectPlace', place({ currentKind: 'todos' }));
    await settle();

    expect(disclosure('Kitchen')!.getAttribute('aria-expanded')).toBe('true');
  });

  // R3, deep trees: every level is drawn, open down to the current item; the indent cap is CSS,
  // measured by `navigation-tree.spec.ts`.
  it('draws a six-deep current item with every ancestor open', async () => {
    const deepest = { id: 'project-level-6' as ProjectId, name: 'Level 6', status: 'active' as const };
    const ancestors = [1, 2, 3, 4, 5].map((level) => ({ id: `project-level-${level}` as ProjectId, name: `Level ${level}`, status: 'active' as const }));
    const { element } = await renderAttached('/projects/project-level-6', place({ projectId: deepest.id, current: deepest, ancestors: [HOME_RENOVATION, ...ancestors], currentKind: null }), { projectTree: chain(6) });

    expect(element.querySelector('[data-nav-work-id="project-level-6"] a')?.getAttribute('aria-current')).toBe('page');
    expect([...element.querySelectorAll('[data-nav-disclosure]')].map((button) => button.getAttribute('aria-expanded'))).toEqual(['true', 'true', 'true', 'true', 'true']);
  });

  // Q11 (a): an archived row is muted by a contrast-passing token colour (the browser check
  // measures it), not by opacity.
  it('marks archived rows with the archived row class and no inline opacity', async () => {
    const { element } = await renderAttached('/projects/project-shelving', place({ projectId: LEGACY_SHELVING.id, current: LEGACY_SHELVING, ancestors: [HOME_RENOVATION, LEGACY_ATTIC], currentKind: null }));
    const attic = element.querySelector<HTMLElement>('[data-nav-work-id="project-attic"] > .tree-row > a')!;

    expect(attic.classList).toContain('tree-link--archived');
    expect(attic.getAttribute('style')).toBeNull();
  });

  it('puts no heading in the tree, inside a project', async () => {
    const inside = await renderAttached('/projects/project-renovation', place(), { projectActions: true });
    expect(inside.element.querySelector('h1, h2, h3, h4, h5, h6, [role="heading"]')).toBeNull();
  });

  // Decision 2: no underlined blue link in the navigation. View archives is a themed button-link.
  it('draws View archives as a themed control, not a content link', async () => {
    const { element } = await render({ projectTree: [], hasArchived: true });
    const link = element.querySelector('[data-projects-archived-link]')!;

    expect(link.classList).toContain('button');
    expect(link.classList).not.toContain('link');
  });
});
