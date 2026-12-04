import { describe, expect, it } from 'vitest';
import { agentActorFor, buildHarness, MINE, THEIRS } from '../test/test-support';
import { DomainRuleError, EntityNotFoundError } from './errors';

const subprojectOf = async (harness: ReturnType<typeof buildHarness>) =>
  harness.projectService.create(harness.actor, {
    kind: 'subproject',
    parentProjectId: MINE,
    workspaceId: harness.actor.workspaceId,
    name: 'Kitchen',
  });

describe('ProjectPageService.list (§26)', () => {
  it('answers a new root with Home and nothing else', async () => {
    const harness = buildHarness();

    const pages = await harness.projectPageService.list(harness.actor, MINE);

    expect(pages.map(({ kind }) => kind)).toEqual(['home']);
    expect(pages[0]).toMatchObject({ projectId: MINE, enabled: true });
  });

  /**
   * The list is the toggle surface, not the navigation, so a disabled page has to be in it —
   * a list that hid them could not offer to turn one back on.
   */
  it('keeps a disabled page in the list, in §23’s column order', async () => {
    const harness = buildHarness();
    await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'reflections', enabled: true });
    await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'todos', enabled: true });
    await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'todos', enabled: false });

    const pages = await harness.projectPageService.list(harness.actor, MINE);

    expect(pages.map(({ kind }) => kind)).toEqual(['home', 'todos', 'reflections']);
    expect(pages.map(({ enabled }) => enabled)).toEqual([true, false, true]);
  });

  it('answers a sub-project with its one work canvas', async () => {
    const harness = buildHarness();
    const subproject = await subprojectOf(harness);

    const pages = await harness.projectPageService.list(harness.actor, subproject.id);

    expect(pages.map(({ kind }) => kind)).toEqual(['work']);
  });

  it('needs projects.read', async () => {
    const harness = buildHarness();

    await expect(harness.projectPageService.list(agentActorFor(0, []), MINE)).rejects.toThrow(/projects\.read/);
  });

  it('answers not found for another workspace’s project', async () => {
    const harness = buildHarness();

    await expect(harness.projectPageService.list(harness.actor, THEIRS)).rejects.toBeInstanceOf(EntityNotFoundError);
  });
});

describe('ProjectPageService.setEnabled (§26, §31)', () => {
  it('names the page as a person reads it in the receipt and the activity summary (Slice 84 R2.4)', async () => {
    const harness = buildHarness();
    const reflections = await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'reflections', enabled: true });
    await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'archive', enabled: true });
    const archive = await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'archive', enabled: false });
    expect(reflections.operation?.label).toBe('Enabled the Reflections page');
    expect(archive.operation?.label).toBe('Disabled the Archive page');
    const summaries = (await harness.activities.list({ projectId: MINE })).map((event) => event.summary);
    expect(summaries).toEqual(expect.arrayContaining(['Enabled the Reflections page', 'Disabled the Archive page']));
  });

  it('creates the record on the first enable', async () => {
    const harness = buildHarness();

    const { page, operation } = await harness.projectPageService.setEnabled(harness.actor, MINE, {
      kind: 'todos',
      enabled: true,
    });

    expect(page).toMatchObject({ projectId: MINE, kind: 'todos', enabled: true });
    expect(await harness.pages.list({ projectId: MINE })).toHaveLength(2);
    // The write that created the record is a `page.add`, in the owning root's own history.
    expect(operation).toMatchObject({ operation: 'page.add', label: 'Enabled the Todos page', revision: 1 });
  });

  /**
   * §26: disabling keeps the content, the layout and every reference. Structural rather than
   * asserted only at the surface — the same page id comes back, holding the same sections at
   * the same positions.
   */
  it('is nondestructive: disable then re-enable keeps the page, its sections and their order', async () => {
    const harness = buildHarness();
    const { page } = await harness.projectPageService.setEnabled(harness.actor, MINE, {
      kind: 'reflections',
      enabled: true,
    });
    const first = await harness.sectionService.add(harness.actor, MINE, { type: 'reflections', pageId: page.id });
    const before = await harness.sections.list({ pageId: page.id });

    await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'reflections', enabled: false });
    const { page: restored } = await harness.projectPageService.setEnabled(harness.actor, MINE, {
      kind: 'reflections',
      enabled: true,
    });

    expect(restored.id).toBe(page.id);
    expect(await harness.sections.list({ pageId: page.id })).toEqual(before);
    expect(before.map(({ id }) => id)).toEqual([first.id]);
  });

  it('records enabling and disabling against the project, and records nothing for a no-op', async () => {
    const harness = buildHarness();

    await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'todos', enabled: true });
    await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'todos', enabled: true });
    await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'todos', enabled: false });

    const events = await harness.activities.list({ projectId: MINE });
    expect(events.map(({ action }) => action)).toEqual(['project.page_enabled', 'project.page_disabled']);
    expect(events.every(({ entityType, entityId }) => entityType === 'project' && entityId === MINE)).toBe(true);
  });

  /**
   * §31, Slice 38: one owning-root action per **changed** state, and none at all for a no-op —
   * which is what keeps "off" and "never existed" from both looking like an operation.
   */
  it('records one action per changed toggle: an add first, an update after', async () => {
    const harness = buildHarness();

    const created = await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'todos', enabled: true });
    const off = await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'todos', enabled: false });
    const on = await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'todos', enabled: true });

    expect([created.operation?.operation, off.operation?.operation, on.operation?.operation]).toEqual([
      'page.add',
      'page.update',
      'page.update',
    ]);
    expect([created.operation?.label, off.operation?.label]).toEqual(['Enabled the Todos page', 'Disabled the Todos page']);
    // One history, the owning root's, and three actions in the order they were written.
    const histories = await harness.operationHistories.list({ projectId: MINE });
    expect(histories).toHaveLength(1);
    const actions = await harness.operationActions.list({ historyId: histories[0]!.id });
    expect(actions.map(({ operation }) => operation.type)).toEqual(['page.add', 'page.update', 'page.update']);
    expect(actions.every(({ state }) => state === 'applied')).toBe(true);
  });

  /** The root owns the history even for a toggle a nested route asked for. */
  it('records against the root, never against a descendant project', async () => {
    const harness = buildHarness();
    const subproject = await subprojectOf(harness);
    await harness.sectionWriteService.add(harness.actor, subproject.id, { type: 'markdown' });

    const created = await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'archive', enabled: true });

    const owner = (await harness.operationHistories.find(created.operation!.historyId))!;
    expect(owner.projectId).toBe(MINE);
    const nested = await harness.operationHistories.list({ projectId: subproject.id });
    const nestedActions = (
      await Promise.all(nested.map((history) => harness.operationActions.list({ historyId: history.id })))
    ).flat();
    expect(nestedActions.map(({ operation }) => operation.type)).toEqual(['project.add', 'section.add']);
  });

  /**
   * A toggle already where it was asked to go is not a write: no receipt, no timestamp, no event,
   * no history revision — and, crucially, no cleared Redo branch.
   */
  it('changes nothing at all for a no-op, including the Redo branch', async () => {
    const harness = buildHarness();
    const created = await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'todos', enabled: true });
    const off = await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'todos', enabled: false });
    await harness.undo(harness.actor, off.operation!);
    const before = {
      page: await harness.pages.find(created.page.id),
      history: await harness.operationHistories.find(off.operation!.historyId),
      actions: await harness.operationActions.list({ historyId: off.operation!.historyId }),
      events: await harness.activities.list({ projectId: MINE }),
    };
    expect((await harness.operationHistoryService.summary(harness.actor, MINE)).redo).not.toBeNull();

    // The page is enabled again after that Undo, so asking for `true` is the no-op.
    const repeated = await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'todos', enabled: true });

    expect(repeated.operation).toBeNull();
    expect(repeated.page).toEqual(before.page);
    expect(await harness.operationHistories.find(off.operation!.historyId)).toEqual(before.history);
    expect(await harness.operationActions.list({ historyId: off.operation!.historyId })).toEqual(before.actions);
    expect(await harness.activities.list({ projectId: MINE })).toEqual(before.events);
    // The Redo the Undo left available is still there, which a recorded write would have discarded.
    expect((await harness.operationHistoryService.summary(harness.actor, MINE)).redo).toMatchObject({ operation: 'page.update' });
  });

  it('refuses to disable the required Home page', async () => {
    const harness = buildHarness();

    await expect(
      harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'home', enabled: false }),
    ).rejects.toThrow(/required and cannot be disabled/);
  });

  /** §26: a work canvas is a page record, not a tab — it cannot be added, disabled or chosen. */
  it('refuses a work page on a root, and every kind on a sub-project', async () => {
    const harness = buildHarness();
    const subproject = await subprojectOf(harness);

    await expect(
      harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'work', enabled: true }),
    ).rejects.toThrow(/not one a root can configure/);
    for (const kind of ['home', 'work', 'todos', 'archive', 'reflections'] as const) {
      await expect(
        harness.projectPageService.setEnabled(harness.actor, subproject.id, { kind, enabled: true }),
      ).rejects.toThrow('a workstream has one work canvas and no pages to configure');
    }
  });

  it('refuses to disable a page that was never enabled', async () => {
    const harness = buildHarness();

    await expect(
      harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'archive', enabled: false }),
    ).rejects.toBeInstanceOf(DomainRuleError);
  });

  /**
   * §31: *"Because undo must never be behind a toggle, disabling the Archive page leaves Open
   * archive in the project controls, which enables and opens it."* So this is the one write the
   * archive freeze does not cover.
   */
  it('is allowed on an archived project, so the archive is never trapped behind its own toggle', async () => {
    const harness = buildHarness();
    await harness.projectService.archive(harness.actor, MINE);

    const { page, operation } = await harness.projectPageService.setEnabled(harness.actor, MINE, {
      kind: 'archive',
      enabled: true,
    });

    expect(page).toMatchObject({ kind: 'archive', enabled: true });
    // The toggle commits and records; §31's freeze applies to the *transition*, not to this write.
    expect(operation?.operation).toBe('page.add');
  });

  it('needs projects.write', async () => {
    const harness = buildHarness();

    await expect(
      harness.projectPageService.setEnabled(agentActorFor(0, ['projects.read']), MINE, {
        kind: 'todos',
        enabled: true,
      }),
    ).rejects.toThrow(/projects\.write/);
  });

  it('answers not found for another workspace’s project', async () => {
    const harness = buildHarness();

    await expect(
      harness.projectPageService.setEnabled(harness.actor, THEIRS, { kind: 'todos', enabled: true }),
    ).rejects.toBeInstanceOf(EntityNotFoundError);
  });

  /** A rejected unit leaves nothing behind — no half-created page, and no announcement. */
  it('leaves no page record when the unit of work fails', async () => {
    const frames: unknown[] = [];
    const harness = buildHarness(undefined, { events: { publish: (publication) => void frames.push(publication) } });
    // Delegating explicitly rather than spreading: `harness.pages` is a class instance, and a
    // spread copies its own properties, not its prototype's methods.
    const failing = {
      find: (id: Parameters<typeof harness.pages.find>[0]) => harness.pages.find(id),
      list: (query?: Parameters<typeof harness.pages.list>[0]) => harness.pages.list(query),
      update: (page: Parameters<typeof harness.pages.update>[0]) => harness.pages.update(page),
      remove: (id: Parameters<typeof harness.pages.remove>[0]) => harness.pages.remove(id),
      insert: async () => { throw new Error('disk gave up'); },
    };
    const service = new (await import('./project-page-service')).ProjectPageService({
      pages: failing,
      projects: harness.projects,
      activity: harness.activity,
      history: harness.historyRecorder,
      clock: harness.clock,
      ids: harness.ids,
      unitOfWork: (await import('@cwm/repositories')).unitOfWorkFor(harness.store),
    });

    await expect(service.setEnabled(harness.actor, MINE, { kind: 'todos', enabled: true })).rejects.toThrow(
      /disk gave up/,
    );

    expect(await harness.pages.list({ projectId: MINE })).toHaveLength(1);
    expect(frames).toEqual([]);
  });
});
