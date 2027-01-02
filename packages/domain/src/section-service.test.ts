import { ActivityEventShape, LiveEventSchema, ProjectSectionSchema, type OperationReceipt, type ProjectId, type SectionId } from '@cwm/contracts';
import { SEED_NOW } from '@cwm/prototype-data';
import { InMemoryDataStore } from '@cwm/repositories';
import { describe, expect, it } from 'vitest';
import { agentActorFor, buildHarness, MINE, seedContainer, THEIRS } from '../test/test-support';
import { DomainRuleError, EntityNotFoundError, PermissionDeniedError } from './errors';
import type { LivePublication } from './live-events';
import { ProjectArchiveService } from './project-archive-service';

const NOW = '2026-08-24T16:00:00.000Z';

type Harness = ReturnType<typeof buildHarness>;

const add = (harness: Harness, type = 'markdown', overrides = {}) =>
  harness.sectionService.add(harness.actor, MINE, { type, ...overrides });

/** Three sections in one project, in the order they were added. */
const withThree = async (harness: Harness) => [
  await add(harness, 'markdown'),
  await add(harness, 'task-list'),
  await add(harness, 'progress'),
];

const positions = async (harness: Harness) =>
  (await harness.sectionService.list(harness.actor, MINE)).map((section) => [section.type, section.position]);

const withShortcut = async () => {
  const harness = buildHarness();
  const sourceProject = await harness.projectService.create(harness.actor, {
    workspaceId: harness.actor.workspaceId,
    kind: 'subproject',
    parentProjectId: MINE,
    name: 'Kitchen',
  });
  const source = await harness.sectionService.add(harness.actor, sourceProject.id, { type: 'markdown' });
  const home = (await harness.pages.list({ projectId: MINE, kind: 'home' }))[0]!;
  const shortcut = await harness.sectionShortcutService.create(harness.actor, MINE, {
    pageId: home.id,
    sourceSectionId: source.id,
  });
  return { harness, shortcut };
};

describe('SectionService.add', () => {
  it('appends at the end with the caller’s config and clock timestamps', async () => {
    const harness = buildHarness();

    const first = await add(harness, 'markdown', { config: { markdown: 'Kickoff notes' } });
    const second = await add(harness, 'task-list');

    expect(() => ProjectSectionSchema.parse(first)).not.toThrow();
    expect(first).toMatchObject({
      id: 'section-1',
      projectId: MINE,
      type: 'markdown',
      position: 0,
      columnSpan: 12,
      collapsed: false,
      config: { markdown: 'Kickoff notes' },
      createdAt: NOW,
      updatedAt: NOW,
    });
    // The registry lives in Angular and carries a `Type<unknown>`; the domain cannot see
    // `createDefaultConfig`, so an unconfigured section gets an empty object, not a guess.
    expect(second).toMatchObject({ position: 1, config: {} });
  });

  it('accepts a frame title override and a §27 column span', async () => {
    const harness = buildHarness();

    const section = await add(harness, 'task-list', { title: 'This week', columnSpan: 6 });

    expect(section).toMatchObject({ title: 'This week', columnSpan: 6 });
  });

  it('normalises a name a caller passed without going through a write input schema', async () => {
    // `SectionTitleSchema` guards HTTP and MCP, but the domain package is a public API a
    // test or a future caller can reach with a structurally typed string. Blank means
    // absent, exactly as it does through the wire.
    const harness = buildHarness();

    expect((await add(harness, 'task-list', { title: '  This week  ' })).title).toBe('This week');
    expect((await add(harness, 'task-list', { title: '   ' })).title).toBeUndefined();
  });
});

/**
 * **Rich Text is retired** (Slice 63, docs/decisions/2026-10-schema-version-6-markdown-conversion.md).
 * The refusal lives in the shared `add`, so browser, HTTP and MCP all get it; it is input
 * validation, so it runs after the actor and grant checks and before any lookup.
 */
describe('SectionService.add refuses a retired type', () => {
  it('refuses a new Sub-Projects section naming the work item route (Slice 66)', async () => {
    const harness = buildHarness();
    const before = harness.store.snapshot();
    await expect(harness.sectionWriteService.add(harness.actor, MINE, { type: 'sub-projects' }))
      .rejects.toThrow(expect.objectContaining({ name: 'DomainRuleError', message: expect.stringMatching(/Sub-Projects.*retired.*create a workstream under the project/) }));
    await expect(harness.sectionWriteService.add(agentActorFor(0), MINE, { type: 'sub-projects' }))
      .rejects.toBeInstanceOf(PermissionDeniedError);
    expect(harness.store.snapshot()).toEqual(before);
  });
  const writable = (harness: ReturnType<typeof buildHarness>) => {
    const { sections, activityEvents, operationHistories, operationActions } = harness.store.snapshot();
    return { sections, activityEvents, operationHistories, operationActions };
  };

  const retiredRefusal = async (promise: Promise<unknown>): Promise<void> => {
    const refusal = await promise.then(() => undefined, (failure: unknown) => failure);
    expect(refusal).toBeInstanceOf(DomainRuleError);
    expect((refusal as DomainRuleError).message).toMatch(/Rich Text.*retired.*Markdown/);
  };

  it('writes nothing and records no history', async () => {
    const harness = buildHarness();
    const before = writable(harness);

    await retiredRefusal(harness.sectionWriteService.add(harness.actor, MINE, { type: 'rich-text', config: { text: 'Notes' } }));

    expect(writable(harness)).toEqual(before);
  });

  it('answers an agent without projects.write with the permission refusal first', async () => {
    const harness = buildHarness();

    await expect(harness.sectionWriteService.add(agentActorFor(0), MINE, { type: 'rich-text' })).rejects.toBeInstanceOf(PermissionDeniedError);
    await retiredRefusal(harness.sectionWriteService.add(agentActorFor(0, ['projects.read', 'projects.write']), MINE, { type: 'rich-text' }));
  });

  it('refuses ahead of a missing or foreign project, an archived project and a disabled page', async () => {
    const harness = buildHarness();
    await retiredRefusal(harness.sectionWriteService.add(harness.actor, 'project-nowhere' as ProjectId, { type: 'rich-text' }));
    await retiredRefusal(harness.sectionWriteService.add(harness.actor, THEIRS, { type: 'rich-text' }));

    const { page } = await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'reflections', enabled: true });
    await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'reflections', enabled: false });
    await retiredRefusal(harness.sectionWriteService.add(harness.actor, MINE, { type: 'rich-text', pageId: page.id }));

    await harness.projectService.archive(harness.actor, MINE);
    await retiredRefusal(harness.sectionWriteService.add(harness.actor, MINE, { type: 'rich-text' }));
  });

  it('still creates Markdown and unknown open types', async () => {
    const harness = buildHarness();

    expect((await add(harness, 'markdown', { config: { markdown: '# Notes' } })).type).toBe('markdown');
    expect((await add(harness, 'a-type-nobody-registered')).type).toBe('a-type-nobody-registered');
  });
});

/**
 * **A Markdown config is exactly `{ markdown }`, or empty** (Slice 64,
 * docs/decisions/2026-10-section-config-validated-on-write.md). Checked in the shared `add` and
 * `update`, so browser, HTTP and MCP all get the refusal; types that declare no schema are open.
 */
describe('SectionService refuses a config its type does not take', () => {
  const writable = (harness: Harness) => {
    const { sections, activityEvents, operationHistories, operationActions } = harness.store.snapshot();
    return { sections, activityEvents, operationHistories, operationActions };
  };

  const configRefusal = async (promise: Promise<unknown>, pattern: RegExp = /Markdown.*"markdown"/): Promise<void> => {
    const refusal = await promise.then(() => undefined, (failure: unknown) => failure);
    expect(refusal).toBeInstanceOf(DomainRuleError);
    expect((refusal as DomainRuleError).message).toMatch(pattern);
  };

  /** A section whose stored config no write could produce now — hand-edited or converted by the old rule. */
  const storedNonconforming = async (harness: Harness) => {
    const section = await add(harness, 'markdown', { config: { markdown: 'kept' } });
    const stored = { ...section, config: { markdown: 'kept', extra: 'legacy' } };
    await harness.sections.update(stored);
    return stored;
  };

  it('add refuses an extra key, a non-string source and a foreign key, writing nothing', async () => {
    const harness = buildHarness();
    const before = writable(harness);

    await configRefusal(add(harness, 'markdown', { config: { markdown: 'x', summary: 'y' } }), /does not take "summary"/);
    await configRefusal(add(harness, 'markdown', { config: { markdown: 5 } }), /"markdown" must be a string/);
    await configRefusal(add(harness, 'markdown', { config: { text: 'x' } }), /does not take "text"/);

    expect(writable(harness)).toEqual(before);
  });

  it('add answers permission first, then the config, ahead of any project lookup', async () => {
    const harness = buildHarness();
    const bad = { type: 'markdown', config: { markdown: 'x', summary: 'y' } };

    await expect(harness.sectionWriteService.add(agentActorFor(0), MINE, bad)).rejects.toBeInstanceOf(PermissionDeniedError);
    await configRefusal(harness.sectionWriteService.add(agentActorFor(0, ['projects.read', 'projects.write']), MINE, bad));
    await configRefusal(harness.sectionWriteService.add(harness.actor, 'project-nowhere' as ProjectId, bad));
    await configRefusal(harness.sectionWriteService.add(harness.actor, THEIRS, bad));
  });

  it('update refuses a malformed config, writing nothing', async () => {
    const harness = buildHarness();
    const section = await add(harness, 'markdown', { config: { markdown: 'one' } });
    const before = writable(harness);

    await configRefusal(harness.sectionWriteService.update(harness.actor, section.id, { config: { markdown: 'two', tone: 'loud' } }));
    await configRefusal(harness.sectionWriteService.update(harness.actor, section.id, { title: 'Renamed', config: { markdown: 2 } }));

    expect(writable(harness)).toEqual(before);
  });

  it('update keeps its existing refusals first: permission, missing, archived section, archived project', async () => {
    const harness = buildHarness();
    const bad = { config: { markdown: 'x', summary: 'y' } };
    const section = await add(harness, 'markdown');

    await expect(harness.sectionWriteService.update(agentActorFor(0), section.id, bad)).rejects.toBeInstanceOf(PermissionDeniedError);
    await expect(harness.sectionWriteService.update(harness.actor, 'section-nowhere' as SectionId, bad)).rejects.toBeInstanceOf(EntityNotFoundError);

    const removed = await add(harness, 'markdown', { config: { markdown: 'kept' } });
    await harness.sectionService.remove(harness.actor, removed.id);
    await configRefusal(harness.sectionWriteService.update(harness.actor, removed.id, bad), /archived|removed|restore/i);

    await harness.projectService.archive(harness.actor, MINE);
    await configRefusal(harness.sectionWriteService.update(harness.actor, section.id, bad), /restore it first/);
  });

  it('update refuses re-sending a stored nonconforming config, but leaves a write without config alone', async () => {
    const harness = buildHarness();
    const stored = await storedNonconforming(harness);

    await configRefusal(harness.sectionWriteService.update(harness.actor, stored.id, { config: stored.config }), /does not take "extra"/);

    const renamed = await harness.sectionWriteService.update(harness.actor, stored.id, { title: 'Renamed' });
    expect(renamed.section).toMatchObject({ title: 'Renamed', config: { markdown: 'kept', extra: 'legacy' } });
  });

  it('duplicate copies a stored nonconforming config unchecked — it reproduces state, not new input', async () => {
    const harness = buildHarness();
    const stored = await storedNonconforming(harness);

    const copy = await harness.sectionService.duplicate(harness.actor, stored.id);

    expect(copy.config).toEqual({ markdown: 'kept', extra: 'legacy' });
  });

  it('accepts an empty and an exact Markdown config, and any config for a type that declares no schema', async () => {
    const harness = buildHarness();

    expect((await add(harness, 'markdown', { config: {} })).config).toEqual({});
    const markdown = await add(harness, 'markdown', { config: { markdown: '# Notes' } });
    expect((await harness.sectionService.update(harness.actor, markdown.id, { config: {} })).config).toEqual({});
    const progress = await add(harness, 'progress', { config: { milestoneIds: ['m-1'] } });
    expect((await harness.sectionService.update(harness.actor, progress.id, { config: { range: 'quarter' } })).config).toEqual({ range: 'quarter' });
    expect((await add(harness, 'calendar', { config: { view: 'month' } })).config).toEqual({ view: 'month' });
  });
});

describe('SectionService.list', () => {
  it('answers one project’s sections in position order, whatever order they were written', async () => {
    const harness = buildHarness();
    const [first, , third] = await withThree(harness);
    await harness.sectionService.move(harness.actor, third.id, 0);
    await harness.sectionService.add(harness.actor, THEIRS, { type: 'markdown' }).catch(() => undefined);

    expect(await positions(harness)).toEqual([
      ['progress', 0],
      ['markdown', 1],
      ['task-list', 2],
    ]);
    expect((await harness.sectionService.list(harness.actor, MINE)).map(({ id }) => id)).toContain(first.id);
  });
});

describe('SectionService and Home shortcut ordering (§27)', () => {
  it('appends a section after an existing shortcut', async () => {
    const { harness, shortcut } = await withShortcut();

    const section = await add(harness, 'markdown');

    expect(section.position).toBe(1);
    expect((await harness.shortcuts.find(shortcut.id))?.position).toBe(0);
  });

  it('inserts at a position in the combined section and shortcut order', async () => {
    const { harness, shortcut } = await withShortcut();
    const first = await add(harness, 'markdown');
    const second = await add(harness, 'progress');

    const inserted = await add(harness, 'task-list', { position: 1 });

    const placements = [
      ...(await harness.sections.list({ pageId: shortcut.pageId })).map((value) => ({
        kind: 'section',
        id: value.id,
        position: value.position,
      })),
      ...(await harness.shortcuts.list({ pageId: shortcut.pageId })).map((value) => ({
        kind: 'shortcut',
        id: value.id,
        position: value.position,
      })),
    ].sort((a, b) => a.position - b.position);

    expect(placements).toEqual([
      { kind: 'shortcut', id: shortcut.id, position: 0 },
      { kind: 'section', id: inserted.id, position: 1 },
      { kind: 'section', id: first.id, position: 2 },
      { kind: 'section', id: second.id, position: 3 },
    ]);
  });

  it('clamps a position past the end and appends when position is absent', async () => {
    const { harness, shortcut } = await withShortcut();
    const first = await add(harness, 'markdown');

    const clamped = await add(harness, 'task-list', { position: 99 });
    const appended = await add(harness, 'progress');

    expect((await harness.shortcuts.find(shortcut.id))?.position).toBe(0);
    expect([first.position, clamped.position, appended.position]).toEqual([1, 2, 3]);
  });

  it('shifts siblings for a positioned add without claiming they were edited', async () => {
    const harness = buildHarness();
    const [first, second] = [await add(harness, 'markdown'), await add(harness, 'progress')];
    harness.clock.setNow(new Date('2026-12-01T09:00:00.000Z'));

    const inserted = await add(harness, 'task-list', { position: 0 });

    const stored = await harness.sectionService.list(harness.actor, MINE);
    const byId = new Map(stored.map((section) => [section.id, section]));
    expect(inserted.updatedAt).toBe('2026-12-01T09:00:00.000Z');
    expect(byId.get(first.id)).toMatchObject({ position: 1, updatedAt: first.updatedAt });
    expect(byId.get(second.id)).toMatchObject({ position: 2, updatedAt: second.updatedAt });
  });

  it('marks only the moved section as updated when a move renumbers its siblings', async () => {
    const harness = buildHarness();
    const [first, second, third] = await withThree(harness);
    harness.clock.setNow(new Date('2026-12-01T09:00:00.000Z'));

    const moved = await harness.sectionService.move(harness.actor, third.id, 0);

    const byId = new Map((await harness.sectionService.list(harness.actor, MINE)).map((section) => [section.id, section]));
    expect(moved.updatedAt).toBe('2026-12-01T09:00:00.000Z');
    expect(byId.get(first.id)).toMatchObject({ position: 1, updatedAt: first.updatedAt });
    expect(byId.get(second.id)).toMatchObject({ position: 2, updatedAt: second.updatedAt });
  });

  it('records one added event and no move event for a positioned add', async () => {
    const harness = buildHarness();
    await add(harness, 'markdown');
    await add(harness, 'progress');
    const before = harness.store.snapshot().activityEvents.length;

    await add(harness, 'task-list', { position: 1 });

    expect(harness.store.snapshot().activityEvents.slice(before).map(({ action }) => action)).toEqual([
      'project.section_added',
    ]);
  });

  it('does not renumber sections when a positioned add is refused for a disabled page', async () => {
    const harness = buildHarness();
    const { page } = await harness.projectPageService.setEnabled(harness.actor, MINE, {
      kind: 'reflections',
      enabled: true,
    });
    await harness.sectionService.add(harness.actor, MINE, { type: 'reflections', pageId: page.id });
    await harness.sectionService.add(harness.actor, MINE, { type: 'reflections', pageId: page.id });
    const before = (await harness.sections.list({ pageId: page.id })).map(({ id, position }) => [id, position]);
    await harness.projectPageService.setEnabled(harness.actor, MINE, { kind: 'reflections', enabled: false });

    await expect(
      harness.sectionService.add(harness.actor, MINE, { type: 'reflections', pageId: page.id, position: 0 }),
    ).rejects.toThrow(/disabled/);

    expect((await harness.sections.list({ pageId: page.id })).map(({ id, position }) => [id, position])).toEqual(before);
  });

  it('does not renumber sections when a positioned add is refused for an archived project', async () => {
    const harness = buildHarness();
    const first = await add(harness, 'markdown');
    const second = await add(harness, 'progress');
    await harness.projectService.archive(harness.actor, MINE);

    await expect(harness.sectionService.add(harness.actor, MINE, { type: 'task-list', position: 0 })).rejects.toThrow(
      /archived; restore it first/,
    );

    expect((await harness.sections.list({ pageId: first.pageId })).map(({ id, position }) => [id, position])).toEqual([
      [first.id, 0],
      [second.id, 1],
    ]);
  });

  it('does not renumber sections when a positioned add is refused for missing permission', async () => {
    const harness = buildHarness();
    const first = await add(harness, 'markdown');
    const second = await add(harness, 'progress');

    await expect(
      harness.sectionService.add(agentActorFor(0), MINE, { type: 'task-list', position: 0 }),
    ).rejects.toBeInstanceOf(PermissionDeniedError);

    expect((await harness.sections.list({ pageId: first.pageId })).map(({ id, position }) => [id, position])).toEqual([
      [first.id, 0],
      [second.id, 1],
    ]);
  });

  it('moves a section past a shortcut using the combined target index', async () => {
    const { harness, shortcut } = await withShortcut();
    const first = await add(harness, 'markdown');
    const second = await add(harness, 'progress');

    await harness.sectionService.move(harness.actor, first.id, 2);

    expect((await harness.shortcuts.find(shortcut.id))?.position).toBe(0);
    expect((await harness.sections.find(second.id))?.position).toBe(1);
    expect((await harness.sections.find(first.id))?.position).toBe(2);
  });

  it('duplicates a section beside its original on a mixed canvas', async () => {
    const { harness, shortcut } = await withShortcut();
    const original = await add(harness, 'markdown');

    const copy = await harness.sectionService.duplicate(harness.actor, original.id);

    expect((await harness.shortcuts.find(shortcut.id))?.position).toBe(0);
    expect((await harness.sections.find(original.id))?.position).toBe(1);
    expect((await harness.sections.find(copy.id))?.position).toBe(2);
  });

  it('removes a section and closes the gap around a shortcut', async () => {
    const { harness, shortcut } = await withShortcut();
    const before = await add(harness, 'markdown');
    const after = await add(harness, 'progress');
    await harness.sectionService.move(harness.actor, before.id, 0);

    await harness.sectionService.remove(harness.actor, before.id);

    expect((await harness.shortcuts.find(shortcut.id))?.position).toBe(0);
    expect((await harness.sections.find(after.id))?.position).toBe(1);
  });

});

describe('SectionService.update', () => {
  const configGuardFor = (section: Awaited<ReturnType<typeof add>>) => ({
    sectionId: section.id, projectId: section.projectId, pageId: section.pageId,
    createdAt: section.createdAt, archiveGeneration: section.archiveGeneration, config: section.config,
  });

  it('guards configuration writes without rejecting unrelated frame changes or recording the guard', async () => {
    const harness = buildHarness();
    const section = await add(harness, 'markdown', { config: { markdown: 'before' } });
    const configGuard = configGuardFor(section);
    await harness.sectionWriteService.update(harness.actor, section.id, { title: 'Renamed', collapsed: true });
    const before = await harness.operationHistoryService.summary(harness.actor, MINE);
    const result = await harness.sectionWriteService.update(harness.actor, section.id, { config: { markdown: 'after' }, configGuard });
    expect(result.section).toMatchObject({ title: 'Renamed', collapsed: true, config: { markdown: 'after' } });
    expect(result.section).not.toHaveProperty('configGuard');
    expect(result.operation?.revision).toBe(before.revision + 1);
    const noOp = await harness.sectionWriteService.update(harness.actor, section.id,
      { config: { markdown: 'after' }, configGuard: configGuardFor(result.section) });
    expect(noOp.operation).toBeNull();
  });

  it('refuses stale text, wrong identity, and guard-only requests with no extra write or receipt', async () => {
    const harness = buildHarness();
    const section = await add(harness, 'markdown', { config: { markdown: 'before' } });
    const configGuard = configGuardFor(section);
    const external = await harness.sectionWriteService.update(harness.actor, section.id, { config: { markdown: 'external' } });
    const before = await harness.operationHistoryService.summary(harness.actor, MINE);
    await expect(harness.sectionWriteService.update(harness.actor, section.id,
      { config: { markdown: 'mine' }, configGuard })).rejects.toMatchObject({ details: { reason: 'section_config_changed', sectionId: section.id } });
    for (const wrong of [
      { ...configGuardFor(external.section), sectionId: 'other-section' as SectionId },
      { ...configGuardFor(external.section), createdAt: '2026-09-01T12:00:00.000Z' },
      { ...configGuardFor(external.section), archiveGeneration: external.section.archiveGeneration + 1 },
    ]) {
      await expect(harness.sectionWriteService.update(harness.actor, section.id,
        { config: { markdown: 'mine' }, configGuard: wrong })).rejects.toMatchObject({ details: { reason: 'section_config_changed', sectionId: section.id } });
    }
    await expect(harness.sectionWriteService.update(harness.actor, section.id,
      { title: 'guard only', configGuard: configGuardFor(external.section) })).rejects.toBeInstanceOf(DomainRuleError);
    expect(await harness.sections.find(section.id)).toEqual(external.section);
    expect(await harness.operationHistoryService.summary(harness.actor, MINE)).toEqual(before);
  });

  it('keeps existing permission and archived-section refusals ahead of a guarded update', async () => {
    const harness = buildHarness();
    const section = await add(harness, 'markdown', { config: { markdown: 'before' } });
    const input = { config: { markdown: 'mine' }, configGuard: configGuardFor(section) };
    await expect(harness.sectionWriteService.update(agentActorFor(0), section.id, input)).rejects.toBeInstanceOf(PermissionDeniedError);
    await harness.sectionService.remove(harness.actor, section.id);
    await expect(harness.sectionWriteService.update(harness.actor, section.id, input)).rejects.toBeInstanceOf(DomainRuleError);
    expect((await harness.sections.find(section.id))?.config).toEqual({ markdown: 'before' });
    await harness.sectionService.restoreSection(harness.actor, section.id);
    // Same id, same source, but another removal generation: the old draft cannot write here.
    await expect(harness.sectionWriteService.update(harness.actor, section.id, input))
      .rejects.toMatchObject({ details: { reason: 'section_config_changed', sectionId: section.id } });
  });

  it('stores one matching receipt, action and summary per changed update, retaining labels through Undo and Redo', async () => {
    const harness = buildHarness();
    const section = await add(harness, 'markdown', { title: 'Notes', config: { markdown: 'Before' } });
    const cases = [
      [{ title: 'Draft' }, 'Renamed the Notes section to Draft'],
      [{ title: null }, 'Renamed the Draft section to Markdown'],
      [{ config: { markdown: 'After' } }, 'Edited Markdown in the Markdown section'],
      [{ collapsed: true }, 'Collapsed the Markdown section'],
      [{ collapsed: false }, 'Expanded the Markdown section'],
      [{ columnSpan: 8 }, 'Resized the Markdown section to 8 columns'],
      [{ title: 'Plan', collapsed: true }, 'Updated the Markdown section'],
      [{ collapsed: false, config: { markdown: 'More' } }, 'Updated the Plan section'],
    ] as const;

    let latest: OperationReceipt | null = null;

    for (const [input, label] of cases) {
      const before = await harness.operationHistoryService.summary(harness.actor, MINE);
      const result = await harness.sectionWriteService.update(harness.actor, section.id, input);
      const summary = await harness.operationHistoryService.summary(harness.actor, MINE);
      expect(result.operation).toMatchObject({ label, revision: before.revision + 1 });
      expect(summary).toMatchObject({ revision: before.revision + 1, undo: { label, actionId: result.operation?.actionId } });
      expect((await harness.operationActions.find(result.operation!.actionId))?.label).toBe(label);
      latest = result.operation;
    }

    if (latest === null) throw new Error('expected a section update receipt');
    await harness.undo(harness.actor, latest);
    expect((await harness.operationHistoryService.summary(harness.actor, MINE)).redo?.label).toBe('Updated the Plan section');
    await harness.redo(harness.actor, latest);
    expect((await harness.operationHistoryService.summary(harness.actor, MINE)).undo?.label).toBe('Updated the Plan section');
  });
  it('changes title, columnSpan, collapsed and config independently', async () => {
    const harness = buildHarness();
    const section = await add(harness, 'markdown', { title: 'Notes', config: { markdown: 'one' } });

    const collapsed = await harness.sectionService.update(harness.actor, section.id, { collapsed: true });
    expect(collapsed).toMatchObject({ title: 'Notes', collapsed: true, config: { markdown: 'one' } });

    const resized = await harness.sectionService.update(harness.actor, section.id, { columnSpan: 8 });
    expect(resized).toMatchObject({ columnSpan: 8, collapsed: true });

    // Replace whole, not merge: the section definition owns the keys, so the domain has no
    // basis for deciding which of them a partial write meant to keep.
    const reconfigured = await harness.sectionService.update(harness.actor, section.id, {
      config: { markdown: 'two' },
    });
    expect(reconfigured.config).toEqual({ markdown: 'two' });
  });

  it('clears a frame title override with null and leaves it alone when absent', async () => {
    const harness = buildHarness();
    const section = await add(harness, 'markdown', { title: 'Notes' });

    expect((await harness.sectionService.update(harness.actor, section.id, { collapsed: true })).title).toBe('Notes');
    expect((await harness.sectionService.update(harness.actor, section.id, { title: null })).title).toBeUndefined();
  });

  it('treats a blank name as the same clear that null is', async () => {
    const harness = buildHarness();
    const section = await add(harness, 'markdown', { title: 'Notes' });

    expect((await harness.sectionService.update(harness.actor, section.id, { title: '  Ideas ' })).title).toBe('Ideas');
    expect((await harness.sectionService.update(harness.actor, section.id, { title: '   ' })).title).toBeUndefined();
  });
});

describe('SectionService.move', () => {
  it('renumbers the project’s sections densely, leaving no gap and no duplicate', async () => {
    const harness = buildHarness();
    const [, , third] = await withThree(harness);

    await harness.sectionService.move(harness.actor, third.id, 1);

    expect(await positions(harness)).toEqual([
      ['markdown', 0],
      ['progress', 1],
      ['task-list', 2],
    ]);
  });

  it('clamps a position past the end rather than leaving a gap', async () => {
    const harness = buildHarness();
    const [first] = await withThree(harness);

    await harness.sectionService.move(harness.actor, first.id, 99);

    expect(await positions(harness)).toEqual([
      ['task-list', 0],
      ['progress', 1],
      ['markdown', 2],
    ]);
  });
});

describe('SectionService.duplicate', () => {
  it('records the copy as one add whose Undo removes only the copy and whose Redo recreates it with the same id and place (Slice 45)', async () => {
    const harness = buildHarness();
    const [first] = await withThree(harness);
    await harness.sectionService.update(harness.actor, first.id, { config: { markdown: 'original' } });
    const original = await positions(harness);
    const actions = harness.store.snapshot().operationActions.length;
    const copy = await harness.sectionWriteService.duplicate(harness.actor, first.id);
    expect(copy.operation).toMatchObject({ operation: 'section.add' });
    expect(harness.store.snapshot().operationActions).toHaveLength(actions + 1);
    const placed = await positions(harness);

    expect(await harness.undo(harness.actor, copy.operation)).toMatchObject({ outcome: 'removed' });
    expect(await harness.sections.find(copy.section.id)).toBeNull();
    expect(await positions(harness)).toEqual(original);
    expect((await harness.sectionService.get(harness.actor, first.id)).config).toEqual({ markdown: 'original' });
    await harness.redo(harness.actor, copy.operation);
    expect(await harness.sectionService.get(harness.actor, copy.section.id)).toMatchObject({
      id: copy.section.id, createdAt: copy.section.createdAt, position: 1, config: { markdown: 'original' },
    });
    expect(await positions(harness)).toEqual(placed);
  });

  it('copies a section directly below the original, with a new id and a detached config', async () => {
    const harness = buildHarness();
    const [first] = await withThree(harness);
    await harness.sectionService.update(harness.actor, first.id, { config: { markdown: 'original' } });

    const copy = await harness.sectionService.duplicate(harness.actor, first.id);

    expect(copy.id).not.toBe(first.id);
    expect(copy).toMatchObject({ type: 'markdown', position: 1, config: { markdown: 'original' } });
    // A shared reference would make editing the copy silently edit the original.
    await harness.sectionService.update(harness.actor, copy.id, { config: { markdown: 'changed' } });
    expect((await harness.sectionService.get(harness.actor, first.id)).config).toEqual({ markdown: 'original' });
    expect(await positions(harness)).toEqual([
      ['markdown', 0],
      ['markdown', 1],
      ['task-list', 2],
      ['progress', 3],
    ]);
  });
});

describe('SectionService.remove', () => {
  it('deletes a disposable section, closes the position gap, and returns its removal snapshot', async () => {
    const harness = buildHarness();
    const [, second] = await withThree(harness);

    const { section: archived } = await harness.sectionService.remove(harness.actor, second.id);

    // The response describes the completed removal, while canonical storage has no disposable
    // tombstone left behind.
    expect(archived.archivedAt).toBe(SEED_NOW);
    expect(await harness.sections.find(second.id)).toBeNull();
    await expect(harness.sectionService.get(harness.actor, second.id)).rejects.toBeInstanceOf(EntityNotFoundError);
    expect(await positions(harness)).toEqual([
      ['markdown', 0],
      ['progress', 1],
    ]);
    // The returned record is what MCP echoes, without a second permissioned read.
    expect(archived.id).toBe(second.id);
  });

  it('archives a view with its config, and restore returns the prose unchanged', async () => {
    // The reason removal archives *every* section rather than only containers: a Notes
    // section's text lives in `config` and nowhere else, so deleting the record loses it.
    const harness = buildHarness();
    const notes = await add(harness, 'markdown', { title: 'Notes' });
    await harness.sectionService.update(harness.actor, notes.id, { config: { markdown: 'Measure the hallway shelf' } });

    // No dialog, no policy: a view holds no rows, so there is no question to ask.
    await harness.sectionService.remove(harness.actor, notes.id);
    expect(await harness.sectionService.list(harness.actor, MINE)).toHaveLength(0);

    const restored = await harness.sectionService.restoreSection(harness.actor, notes.id);
    expect(restored.config).toEqual({ markdown: 'Measure the hallway shelf' });
    expect(restored.title).toBe('Notes');
    expect(restored.archivedAt).toBeUndefined();
  });

  it('returns the exact outstanding receipt when the same actor repeats a retained removal', async () => {
    const harness = buildHarness();
    const section = await add(harness, 'markdown', { config: { markdown: 'Keep me' } });
    const { operation } = await harness.sectionService.remove(harness.actor, section.id);
    const before = harness.store.snapshot();

    const refusal = await harness.sectionService
      .remove(harness.actor, section.id)
      .then(() => null, (error: unknown) => error);
    expect(refusal).toBeInstanceOf(DomainRuleError);
    expect((refusal as DomainRuleError).message).toMatch(/^section_already_removed: /);
    expect((refusal as DomainRuleError).message).toContain(operation.historyId);
    expect((refusal as DomainRuleError).message).toContain(operation.actionId);
    expect((refusal as DomainRuleError).message).toContain(operation.expiresAt);
    expect((refusal as DomainRuleError).details).toEqual({ reason: 'section_already_removed', sectionId: 'section-1', operation });
    expect(harness.store.snapshot()).toEqual(before);
  });

  it('directs an archived section to Archive after its receipt expires', async () => {
    const harness = buildHarness();
    const section = await add(harness, 'markdown', { config: { markdown: 'Keep me' } });
    const { operation } = await harness.sectionService.remove(harness.actor, section.id);
    harness.clock.setNow(new Date(operation.expiresAt));
    const before = harness.store.snapshot();

    const refusal = await harness.sectionService
      .remove(harness.actor, section.id)
      .then(() => null, (error: unknown) => error);

    expect(refusal).toBeInstanceOf(DomainRuleError);
    expect((refusal as DomainRuleError).message).toBe(
      `section "${section.id}" is already archived; restore it from Archive before removing it again`,
    );
    expect(harness.store.snapshot()).toEqual(before);
  });

  it('recovers an outstanding receipt after a hard-deleted section and writes nothing', async () => {
    const harness = buildHarness();
    const section = await add(harness, 'progress');
    const { operation } = await harness.sectionService.remove(harness.actor, section.id);
    expect(await harness.sections.find(section.id)).toBeNull();
    const before = harness.store.snapshot();

    const refusal = await harness.sectionService
      .remove(harness.actor, section.id)
      .then(() => null, (error: unknown) => error);

    expect(refusal).toBeInstanceOf(DomainRuleError);
    expect((refusal as DomainRuleError).details).toEqual({ reason: 'section_already_removed', sectionId: 'section-1', operation });
    expect(harness.store.snapshot()).toEqual(before);
  });

  it('does not recover a removal receipt once the same actor has undone it', async () => {
    const harness = buildHarness();
    const section = await add(harness, 'markdown', { config: { markdown: 'Keep me' } });
    const { operation } = await harness.sectionService.remove(harness.actor, section.id);
    await harness.undo(harness.actor, operation);
    await harness.sectionService.remove(agentActorFor(0, ['projects.write']), section.id);

    // The section is archived again, by someone else: this actor's removal is not the one that committed.
    const refusal = await harness.sectionService.remove(harness.actor, section.id).then(() => null, (error: unknown) => error);
    expect((refusal as DomainRuleError).message).toMatch(/already archived; restore it from Archive/);
  });

  it('a later update does not make a repeated removal recover an update receipt', async () => {
    const harness = buildHarness();
    const section = await add(harness, 'markdown', { config: { markdown: 'Keep me' } });
    const removed = await harness.sectionService.remove(harness.actor, section.id);
    await harness.sectionService.restoreSection(harness.actor, section.id);
    await harness.sectionWriteService.update(harness.actor, section.id, { title: 'Edited' });
    await harness.sectionService.remove(agentActorFor(0, ['projects.write']), section.id);

    // This actor's newest action for the section is an update, and the section's generation moved past
    // their removal: neither is the removal that already committed.
    const refusal = await harness.sectionService.remove(harness.actor, section.id).then(() => null, (error: unknown) => error);
    expect((refusal as DomainRuleError).details).toBeUndefined();
    expect(removed.operation.operation).toBe('section.remove');
  });

  it('does not reveal a hard-deleted section receipt to another workspace', async () => {
    const harness = buildHarness();
    const section = await add(harness, 'progress');
    await harness.sectionService.remove(harness.actor, section.id);

    await expect(harness.sectionService.remove(harness.other, section.id)).rejects.toBeInstanceOf(EntityNotFoundError);
  });

  it('retains a disposable shortcut source tombstone and the placement still resolves', async () => {
    const { harness, shortcut } = await withShortcut();
    const source = (await harness.sections.find(shortcut.sourceSectionId))!;
    expect(source.type).toBe('markdown');

    const { operation } = await harness.sectionService.remove(harness.actor, source.id);

    expect(await harness.sections.find(source.id)).toMatchObject({ id: source.id, archivedAt: SEED_NOW });
    expect(await harness.shortcuts.find(shortcut.id)).toMatchObject({ sourceSectionId: source.id });
    expect(harness.store.snapshot().operationActions.at(-1)?.operation).toMatchObject({ disposition: 'retained' });
    const archive = await new ProjectArchiveService(harness).derive(harness.actor, MINE);
    expect(archive.items.some((item) => item.kind === 'section' && item.section.id === source.id)).toBe(false);

    await harness.undo(harness.actor, operation);
    expect(await harness.sectionShortcutService.list(harness.actor, MINE, { pageId: `page-${MINE}` as never })).toMatchObject([
      expect.objectContaining({ sourceSectionId: source.id, availability: 'available' }),
    ]);
  });

  it('removes a section without orphaning its activity events', async () => {
    const harness = buildHarness();
    const section = await add(harness);
    await harness.sectionService.update(harness.actor, section.id, { collapsed: true });

    await harness.sectionService.remove(harness.actor, section.id);

    // `validateDocumentIntegrity` runs at the close of every unit of work *and* when a
    // document is loaded, and it resolves each event's target. Events recorded against the
    // section itself would have made this remove roll itself back, and would then have
    // failed every later boot — which is what re-loading the snapshot here stands in for.
    expect(() => new InMemoryDataStore(harness.store.snapshot())).not.toThrow();
    expect(harness.store.snapshot().activityEvents).not.toHaveLength(0);
  });

  it('cascades live rows on one call and leaves independently archived rows untouched', async () => {
    const harness = buildHarness();
    const live = await harness.taskService.create(harness.actor, { projectId: MINE, title: 'Ship it' });
    const archived = await harness.taskService.create(harness.actor, { projectId: MINE, title: 'Done with' });
    await harness.taskService.archive(harness.actor, archived.id);

    const removed = await harness.sectionService.remove(harness.actor, live.sectionId);

    expect(removed.section.archivedAt).toBe(SEED_NOW);
    expect(await harness.tasks.find(live.id)).toMatchObject({
      archivedAt: SEED_NOW,
      archivedWithSectionId: live.sectionId,
    });
    expect(await harness.tasks.find(archived.id)).toMatchObject({
      archivedAt: SEED_NOW,
      sectionId: live.sectionId,
    });
    expect(await harness.tasks.find(archived.id)).not.toHaveProperty('archivedWithSectionId');
  });

  it('archives a container holding only already-archived rows, with no policy', async () => {
    // The second dangle: the hard delete removed such a section out from under rows no
    // policy ever reached, because `settleRows` returned early when nothing was live.
    const harness = buildHarness();
    const task = await harness.taskService.create(harness.actor, { projectId: MINE, title: 'Done with' });
    await harness.taskService.archive(harness.actor, task.id);

    const { section: archived } = await harness.sectionService.remove(harness.actor, task.sectionId);

    expect(archived.archivedAt).toBe(SEED_NOW);
    // The row keeps a section, and it carries no marker — it was not archived *with* this.
    const row = await harness.taskService.get(harness.actor, task.id);
    expect(row.sectionId).toBe(task.sectionId);
    expect(row.archivedWithSectionId).toBeUndefined();
    expect(() => new InMemoryDataStore(harness.store.snapshot())).not.toThrow();
  });
});

describe('section activity (§57)', () => {
  it('records one event per mutation, against the owning project', async () => {
    const harness = buildHarness();
    const section = await add(harness, 'markdown', { title: 'Notes', config: { markdown: 'Keep this prose' } });
    await add(harness, 'task-list');
    await harness.sectionService.update(harness.actor, section.id, { collapsed: true });
    // A real move: with a sibling present, position 1 is somewhere the section is not.
    await harness.sectionService.move(harness.actor, section.id, 1);
    const copy = await harness.sectionService.duplicate(harness.actor, section.id);
    await harness.sectionService.remove(harness.actor, copy.id);
    await harness.sectionService.restoreSection(harness.actor, copy.id);
    // Restoring an already-live section invents no history — the retry semantics the public
    // route needs.
    await harness.sectionService.restoreSection(harness.actor, copy.id);

    const events = harness.store.snapshot().activityEvents;
    expect(events.map((event) => event.action)).toEqual([
      'project.section_added',
      'project.section_added',
      'project.section_updated',
      'project.section_moved',
      'project.section_added',
      'project.section_archived',
      'project.section_restored',
    ]);
    // Every one targets the project — see the remove test above for why that is structural.
    for (const event of events) {
      expect(event).toMatchObject({ entityType: 'project', entityId: MINE, projectId: MINE, actor: 'user' });
    }
    expect(events[0]!.summary).toContain('Notes');
  });

  it('names an untitled section by its default rather than by its type', async () => {
    // §14 expects people to open `data.json` and read it. `summary` is the only place that
    // line exists — the feed composes its own from the entry's parts
    // (docs/decisions/2026-08-activity-summary-ownership.md), so this changes no pixel.
    const harness = buildHarness();
    const section = await add(harness, 'task-list');
    await harness.taskService.create(harness.actor, { projectId: MINE, sectionId: section.id, title: 'Keep this section' });

    await harness.sectionService.remove(harness.actor, section.id);
    await harness.sectionService.restoreSection(harness.actor, section.id);

    const summaries = harness.store.snapshot().activityEvents.map((event) => event.summary);
    expect(summaries).toContain('Added the Task List section');
    expect(summaries).toContain('Removed the Task List section');
    expect(summaries).toContain('Restored the Task List section');
  });

  it('names archive and restore by the section own title, frozen at write time', async () => {
    const harness = buildHarness();
    const backlog = await add(harness, 'task-list', { title: 'Backlog' });
    await harness.taskService.create(harness.actor, { projectId: MINE, sectionId: backlog.id, title: 'Keep backlog' });

    await harness.sectionService.remove(harness.actor, backlog.id);
    await harness.sectionService.restoreSection(harness.actor, backlog.id);
    // A later rename does not rewrite either event — `nameOf` is read at write time.
    await harness.sectionService.update(harness.actor, backlog.id, { title: 'Later' });

    const summaries = harness.store.snapshot().activityEvents.map((event) => event.summary);
    expect(summaries).toContain('Removed the Backlog section');
    expect(summaries).toContain('Restored the Backlog section');
  });

  it('falls back through nameOf for a legacy blank stored title', async () => {
    // `ProjectSection.title` stays a plain optional string, so a document written before the
    // names phase can hold `"   "`. The activity line must still say what the canvas says.
    const harness = buildHarness();
    const sectionId = await seedContainer(harness, MINE);
    await harness.taskService.create(harness.actor, { projectId: MINE, sectionId, title: 'Keep this container' });
    const stored = await harness.sectionService.get(harness.actor, sectionId);
    await harness.sections.update({ ...stored, title: '   ' });

    await harness.sectionService.remove(harness.actor, sectionId);

    expect(harness.store.snapshot().activityEvents.map((event) => event.summary)).toContain(
      'Removed the Task List section',
    );
  });

  it('records nothing for an update that changes nothing', async () => {
    const harness = buildHarness();
    const section = await add(harness, 'markdown', { title: 'Notes' });
    const before = harness.store.snapshot().activityEvents.length;

    const same = await harness.sectionService.update(harness.actor, section.id, { title: 'Notes' });

    expect(same.updatedAt).toBe(section.updatedAt);
    expect(harness.store.snapshot().activityEvents).toHaveLength(before);
  });

  it('records nothing for a move that changes no position', async () => {
    const harness = buildHarness();
    const [first] = await withThree(harness);
    const before = harness.store.snapshot().activityEvents.length;

    await harness.sectionService.move(harness.actor, first.id, 0);

    expect(harness.store.snapshot().activityEvents).toHaveLength(before);
  });
});

describe('section workspace scoping (§16)', () => {
  it('refuses every mutation against a project in another workspace', async () => {
    const harness = buildHarness();

    await expect(harness.sectionService.add(harness.actor, THEIRS, { type: 'markdown' })).rejects.toBeInstanceOf(
      EntityNotFoundError,
    );
    await expect(harness.sectionService.list(harness.actor, THEIRS)).rejects.toBeInstanceOf(EntityNotFoundError);
  });

  it.each([
    ['get', (harness: Harness, id: SectionId) => harness.sectionService.get(harness.other, id)],
    ['update', (harness: Harness, id: SectionId) => harness.sectionService.update(harness.other, id, { collapsed: true })],
    ['move', (harness: Harness, id: SectionId) => harness.sectionService.move(harness.other, id, 0)],
    ['duplicate', (harness: Harness, id: SectionId) => harness.sectionService.duplicate(harness.other, id)],
    ['remove', (harness: Harness, id: SectionId) => harness.sectionService.remove(harness.other, id)],
  ])('answers not-found rather than forbidden when %s names a foreign section', async (_name, call) => {
    const harness = buildHarness();
    const section = await add(harness);

    // Not-found, not a rule violation: a 409 would confirm the section exists.
    await expect(call(harness, section.id)).rejects.toBeInstanceOf(EntityNotFoundError);
  });
});

describe('SectionService on a sparsely numbered project', () => {
  /** §14 makes `data.json` hand-editable, so dense positions are a convention, not a given. */
  const sparse = async (harness: Harness) => {
    const [first, second, third] = await withThree(harness);
    for (const [section, position] of [[first, 0], [second, 5], [third, 7]] as const) {
      await harness.sections.update({ ...section, position });
    }
    return [first, second, third];
  };

  it('duplicates the section the caller named, in place, rather than at its position index', async () => {
    const harness = buildHarness();
    const [, second] = await sparse(harness);

    const copy = await harness.sectionService.duplicate(harness.actor, second.id);

    // Indexing by `position` would splice past the end of a three-element array and leave
    // the pair below `progress`.
    expect(await positions(harness)).toEqual([
      ['markdown', 0],
      ['task-list', 1],
      ['task-list', 2],
      ['progress', 3],
    ]);
    expect(copy.position).toBe(2);
  });
});

describe('SectionService reads are live-only', () => {
  it('defaults to the live canvas and returns both states only when asked', async () => {
    const harness = buildHarness();
    const [first, second, third] = await withThree(harness);
    const task = await harness.taskService.create(harness.actor, { projectId: MINE, sectionId: second.id, title: 'Filed row' });
    await harness.taskService.archive(harness.actor, task.id);
    await harness.sectionService.remove(harness.actor, second.id);

    // The whole list, spelled out: an assertion built from the result it is checking would
    // only ever pin the length.
    expect((await harness.sectionService.list(harness.actor, MINE)).map((section) => section.id)).toEqual([
      first.id,
      third.id,
    ]);

    const all = await harness.sectionService.list(harness.actor, MINE, { includeArchived: true });
    expect(all.map((section) => section.id)).toContain(second.id);
    expect(all).toHaveLength(3);
    // Deterministic for transport: position, then id. The region applies its own timestamp
    // order after selecting the archived records.
    expect(all.map((section) => section.position)).toEqual([...all.map((s) => s.position)].sort((a, b) => a - b));
  });

  it('does not cross project scope, even when asked for archived sections', async () => {
    const harness = buildHarness();
    await harness.sectionService.add(harness.other, THEIRS, { type: 'task-list' });
    const mine = await add(harness, 'task-list');
    await harness.sectionService.remove(harness.actor, mine.id);

    const all = await harness.sectionService.list(harness.actor, MINE, { includeArchived: true });
    expect(all.every((section) => section.projectId === MINE)).toBe(true);
  });

  it('resolves a container past an archived one, creating a new one rather than reviving it', async () => {
    // The subtlest read path: a removed section comes back through restore, never through a
    // row write that happened to need somewhere to go.
    const harness = buildHarness();
    const list = await add(harness, 'task-list');
    await harness.sectionService.remove(harness.actor, list.id);

    const task = await harness.taskService.create(harness.actor, { projectId: MINE, title: 'Somewhere new' });

    expect(task.sectionId).not.toBe(list.id);
    expect((await harness.sectionService.list(harness.actor, MINE)).map((s) => s.id)).toEqual([task.sectionId]);
  });

  it('refuses to create or move a row into an archived container', async () => {
    const harness = buildHarness();
    const list = await add(harness, 'task-list');
    const keep = await add(harness, 'task-list');
    const filed = await harness.taskService.create(harness.actor, { projectId: MINE, sectionId: list.id, title: 'Archived container row' });
    await harness.taskService.archive(harness.actor, filed.id);
    const task = await harness.taskService.create(harness.actor, { projectId: MINE, sectionId: keep.id, title: 'Live' });
    await harness.sectionService.remove(harness.actor, list.id);

    await expect(
      harness.taskService.create(harness.actor, { projectId: MINE, sectionId: list.id, title: 'Nope' }),
    ).rejects.toBeInstanceOf(DomainRuleError);
    await expect(
      harness.taskService.update(harness.actor, task.id, { sectionId: list.id }),
    ).rejects.toBeInstanceOf(DomainRuleError);
  });

  it('refuses update, move and duplicate on an archived section', async () => {
    const harness = buildHarness();
    const notes = await add(harness, 'markdown', { title: 'Notes' });
    await add(harness, 'task-list');
    await harness.sectionService.update(harness.actor, notes.id, { config: { markdown: 'keep me' } });
    await harness.sectionService.remove(harness.actor, notes.id);

    // The `config` case is the one that matters: replacing it would overwrite the very prose
    // archiving a view exists to keep.
    await expect(
      harness.sectionService.update(harness.actor, notes.id, { config: { markdown: 'clobbered' } }),
    ).rejects.toBeInstanceOf(DomainRuleError);
    await expect(harness.sectionService.update(harness.actor, notes.id, { title: 'Renamed' })).rejects.toBeInstanceOf(
      DomainRuleError,
    );
    await expect(harness.sectionService.move(harness.actor, notes.id, 0)).rejects.toBeInstanceOf(DomainRuleError);
    await expect(harness.sectionService.duplicate(harness.actor, notes.id)).rejects.toBeInstanceOf(DomainRuleError);
    expect((await harness.sectionService.get(harness.actor, notes.id)).config).toEqual({ markdown: 'keep me' });
  });
});

describe('SectionService.restoreSection', () => {
  it('appends at the end of the canvas and renumbers nothing else', async () => {
    const harness = buildHarness();
    const [first, second, third] = await withThree(harness);
    await harness.sectionService.update(harness.actor, first.id, { config: { markdown: 'Keep this section' } });
    await harness.sectionService.remove(harness.actor, first.id);

    // Archiving closed the gap the same way deleting used to.
    expect(await positions(harness)).toEqual([
      ['task-list', 0],
      ['progress', 1],
    ]);

    const restored = await harness.sectionService.restoreSection(harness.actor, first.id);

    // Its old index needs positions the canvas has since reused, so it goes last — where
    // `addWithin` puts a new one.
    expect(restored.position).toBe(2);
    expect((await harness.sectionService.list(harness.actor, MINE)).map((section) => section.id)).toEqual([
      second.id,
      third.id,
      first.id,
    ]);
  });

  it('appends after a shortcut placed while it was archived, and a retry changes nothing', async () => {
    const { harness, shortcut } = await withShortcut();
    const own = await harness.sectionService.add(harness.actor, MINE, {
      type: 'markdown', pageId: shortcut.pageId, config: { markdown: 'Keep this section' },
    });
    await harness.sectionService.remove(harness.actor, own.id);
    // Interposed while the section was away: the combined order now ends at the shortcut.
    const later = await harness.sectionShortcutService.create(harness.actor, MINE, {
      pageId: shortcut.pageId,
      sourceSectionId: (await harness.shortcuts.find(shortcut.id))!.sourceSectionId,
    });

    const restored = await harness.sectionService.restoreSection(harness.actor, own.id);
    const events = harness.store.snapshot().activityEvents.length;
    harness.clock.setNow(new Date('2026-09-30T00:00:00.000Z'));
    const retried = await harness.sectionService.restoreSection(harness.actor, own.id);

    expect((await harness.shortcuts.find(later.id))?.position).toBe(1);
    expect(restored.position).toBe(2);
    expect(retried).toEqual(restored);
    expect(harness.store.snapshot().activityEvents).toHaveLength(events);
  });

  it('is a no-op on a live section, preserving position, timestamps and history', async () => {
    const harness = buildHarness();
    const [first] = await withThree(harness);
    const before = harness.store.snapshot().activityEvents.length;

    const same = await harness.sectionService.restoreSection(harness.actor, first.id);

    expect(same).toEqual(first);
    expect(harness.store.snapshot().activityEvents).toHaveLength(before);
  });

  it('refuses without projects.write, and answers not-found for a foreign section', async () => {
    const harness = buildHarness();
    const section = await add(harness);
    await harness.sectionService.remove(harness.actor, section.id);
    const theirs = await harness.sectionService.add(harness.other, THEIRS, { type: 'task-list' });
    await harness.sectionService.remove(harness.other, theirs.id);

    await expect(
      harness.sectionService.restoreSection(agentActorFor(0, ['projects.read']), section.id),
    ).rejects.toBeInstanceOf(PermissionDeniedError);
    // Not-found wins for a foreign id: a rule error would confirm it exists.
    await expect(harness.sectionService.restoreSection(harness.actor, theirs.id)).rejects.toBeInstanceOf(
      EntityNotFoundError,
    );
  });

  it('refuses to restore into an archived project, while removal stays allowed', async () => {
    // The freeze stops work coming *back* into a project someone has put away; it does not
    // stop them tidying one. It is escapable — reactivating the project lifts it.
    const harness = buildHarness();
    const section = await add(harness, 'task-list');
    await harness.taskService.create(harness.actor, { projectId: MINE, sectionId: section.id, title: 'Keep archived container' });
    const second = await add(harness, 'markdown');
    await harness.sectionService.remove(harness.actor, section.id);
    await harness.projectService.archive(harness.actor, MINE);
    const before = harness.store.snapshot();

    await expect(harness.sectionService.restoreSection(harness.actor, section.id)).rejects.toBeInstanceOf(
      DomainRuleError,
    );
    // Canonical refusal: no section, row, history step or Activity event (Slice 45).
    expect(harness.store.snapshot()).toEqual(before);
    await expect(harness.sectionService.add(harness.actor, MINE, { type: 'task-list' })).rejects.toBeInstanceOf(
      DomainRuleError,
    );
    await expect(harness.sectionService.update(harness.actor, second.id, { collapsed: true })).rejects.toBeInstanceOf(
      DomainRuleError,
    );
    await expect(harness.sectionService.duplicate(harness.actor, second.id)).rejects.toBeInstanceOf(DomainRuleError);
    // Tidying is still allowed.
    await expect(harness.sectionService.remove(harness.actor, second.id)).resolves.toMatchObject({ section: { id: second.id } });

    await harness.projectService.update(harness.actor, MINE, { status: 'active' });
    expect((await harness.sectionService.restoreSection(harness.actor, section.id)).archivedAt).toBeUndefined();
  });
});

/**
 * §27's ownership chain at the layer that maintains it. A section belongs to a page, and the
 * page it belongs to is either the one the caller named or the project's canonical one.
 */
describe('SectionService page ownership', () => {
  const canonicalPageOf = async (harness: ReturnType<typeof buildHarness>, projectId: ProjectId) =>
    (await harness.pages.list({ projectId }))[0]!;

  it('lands a section on a root’s Home when no page is named', async () => {
    const harness = buildHarness();

    const section = await harness.sectionService.add(harness.actor, MINE, { type: 'task-list' });

    expect(section.pageId).toBe((await canonicalPageOf(harness, MINE)).id);
  });

  it('lands a section on a sub-project’s work canvas when no page is named', async () => {
    const harness = buildHarness();
    const child = await harness.projectService.create(harness.actor, {
      workspaceId: harness.actor.workspaceId,
      kind: 'subproject',
      parentProjectId: MINE,
      name: 'Work unit',
    });

    const section = await harness.sectionService.add(harness.actor, child.id, { type: 'task-list' });

    expect(await canonicalPageOf(harness, child.id)).toMatchObject({ kind: 'work', id: section.pageId });
  });

  /**
   * **Not found, not a rule error.** A 409 would confirm the page exists, which is the reason
   * `require` answers not-found for a foreign section and `ProjectService.require` for a
   * foreign project. The page's *capability* refusals below stay rule errors: the caller may
   * see that page, it just may not put that there.
   */
  it('answers not found for another project’s page', async () => {
    const harness = buildHarness();
    const foreign = await canonicalPageOf(harness, THEIRS);

    await expect(
      harness.sectionService.add(harness.actor, MINE, { type: 'task-list', pageId: foreign.id }),
    ).rejects.toBeInstanceOf(EntityNotFoundError);
  });

  /** §30: Todos and Archive project rows they do not own, so a section there renders nowhere. */
  it('refuses a section on a page that holds none', async () => {
    const harness = buildHarness();
    const home = await canonicalPageOf(harness, MINE);
    await harness.pages.insert({ ...home, id: 'page-mine-todos' as typeof home.id, kind: 'todos' });

    await expect(
      harness.sectionService.add(harness.actor, MINE, { type: 'task-list', pageId: 'page-mine-todos' as typeof home.id }),
    ).rejects.toThrow(/does not hold sections/);
  });

  /**
   * Ordering, not just outcome: page resolution runs after the archive check, so an archived
   * project keeps failing with the refusal that names the actual problem.
   */
  it('still refuses with the archive error on an archived project', async () => {
    const harness = buildHarness();
    await harness.projectService.archive(harness.actor, MINE);

    await expect(harness.sectionService.add(harness.actor, MINE, { type: 'task-list' })).rejects.toThrow(
      /archived; restore it first/,
    );
  });

  it('keeps a duplicate on the page that owned the original', async () => {
    const harness = buildHarness();
    const section = await harness.sectionService.add(harness.actor, MINE, { type: 'task-list' });

    expect((await harness.sectionService.duplicate(harness.actor, section.id)).pageId).toBe(section.pageId);
  });

  /**
   * The write-only path still works. Resolving a container now resolves a page too, and an
   * agent granted `tasks.write` alone must not start needing layout permission for it.
   */
  it('resolves a container for an agent granted tasks.write alone', async () => {
    const harness = buildHarness();

    const task = await harness.taskService.create(agentActorFor(0, ['tasks.write']), {
      projectId: MINE,
      title: 'Agent task',
    });

    const container = await harness.sectionService.get(harness.actor, task.sectionId);
    expect(container.pageId).toBe((await canonicalPageOf(harness, MINE)).id);
  });
});

/**
 * Slice 30, reshaped by Slice 35: a removal returns one operation receipt, recorded in the same unit of work as the
 * canonical writes — docs/decisions/2026-09-section-removal-undo-records.md.
 */
describe('SectionService.remove — operation receipt', () => {
  /** Every collection a removal can write, for "nothing changed" assertions. */
  const writable = (harness: Harness) => {
    const { sections, tasks, reflections, activityEvents, operationHistories, operationActions, sectionShortcuts } = harness.store.snapshot();
    return { sections, tasks, reflections, activityEvents, operationHistories, operationActions, sectionShortcuts };
  };

  /** A task list holding a parent with two subtasks and one row archived on its own beforehand. */
  const listWithSubtree = async (harness: Harness) => {
    const parent = await harness.taskService.create(harness.actor, { projectId: MINE, title: 'Parent' });
    const first = await harness.taskService.create(harness.actor, { projectId: MINE, title: 'One', parentTaskId: parent.id });
    const second = await harness.taskService.create(harness.actor, { projectId: MINE, title: 'Two', parentTaskId: parent.id });
    const filed = await harness.taskService.create(harness.actor, { projectId: MINE, title: 'Filed' });
    await harness.taskService.archive(harness.actor, filed.id);
    return { listId: parent.sectionId, parent, first, second, filed };
  };

  it('writes return an OperationReceipt: one receipt, one action and one activity event for a multirow cascade', async () => {
    const harness = buildHarness();
    const { listId, parent, first, second } = await listWithSubtree(harness);
    const eventsBefore = harness.store.snapshot().activityEvents.length;

    const result = await harness.sectionService.remove(harness.actor, listId);

    expect(result.section).toMatchObject({ id: listId, archivedAt: SEED_NOW });
    // The five task writes of the arrangement each record an action of their own since Slice 36, so
    // this removal is the sixth in one mixed history rather than the first. What the receipt must
    // still be is *this* action at the history's revision after recording it.
    expect(result.operation).toEqual({
      historyId: 'history-1',
      actionId: 'operation-6',
      operation: 'section.remove',
      revision: 6,
      label: 'Removed the Task List section',
      createdAt: SEED_NOW,
      expiresAt: '2026-08-25T16:00:00.000Z',
    });
    expect(result.operation).not.toHaveProperty('sequence');
    const sectionActions = harness.store
      .snapshot()
      .operationActions.filter((action) => action.operation.type.startsWith('section.'));
    expect(sectionActions).toHaveLength(1);
    const events = harness.store.snapshot().activityEvents.slice(eventsBefore);
    expect(events.map(({ action }) => action)).toEqual(['project.section_archived']);
    // The three live rows, not the one filed away beforehand.
    const operation = sectionActions[0]!.operation;
    if (operation.type !== 'section.remove') throw new Error('expected a section removal record');
    expect(operation.rows.map(({ id }) => id)).toEqual([parent.id, first.id, second.id]);
  });

  it.each([
    ['an empty container', 'task-list'],
    ['a view', 'progress'],
  ])('records no settled rows for %s', async (_, type) => {
    const harness = buildHarness();
    const section = await add(harness, type);

    await harness.sectionService.remove(harness.actor, section.id);

    const operation = harness.store.snapshot().operationActions.at(-1)!.operation;
    if (operation.type !== 'section.remove') throw new Error('expected a section removal record');
    expect(operation).toMatchObject({ appliedPolicy: 'none', rows: [] });
    expect(operation).not.toHaveProperty('reassignToSectionId');
  });

  it('returns a receipt for a removal inside an archived project, which Undo blocks until reactivation', async () => {
    const harness = buildHarness();
    const section = await add(harness, 'markdown', { config: { markdown: 'Kept' } });
    await harness.projectService.update(agentActorFor(0, ['projects.write']), MINE, { status: 'archived' });

    const { operation } = await harness.sectionService.remove(harness.actor, section.id);

    const refusal = await harness.undo(harness.actor, operation).then(() => null, (error: unknown) => error);
    expect((refusal as DomainRuleError).message).toMatch(/^history_blocked: /);
    expect((refusal as DomainRuleError).details).toMatchObject({
      reason: 'history_blocked', historyId: operation.historyId, actionId: operation.actionId,
      blockingProjectId: MINE, blockingProjectTitle: 'Project project-mine',
    });

    await harness.projectService.update(agentActorFor(0, ['projects.write']), MINE, { status: 'active' });
    await expect(harness.undo(harness.actor, operation)).resolves.toMatchObject({ outcome: 'restored' });
  });

  const refusals: Array<[string, (harness: Harness) => Promise<() => Promise<unknown>>]> = [
    [
      'an already archived section',
      async (harness) => {
        const section = await add(harness);
        await harness.sectionService.remove(harness.actor, section.id);
        return () => harness.sectionService.remove(harness.actor, section.id);
      },
    ],
    [
      'a foreign section',
      async (harness) => {
        const theirs = await harness.sectionService.add(harness.other, THEIRS, { type: 'markdown' });
        return () => harness.sectionService.remove(harness.actor, theirs.id);
      },
    ],
  ];

  it.each(refusals)('refuses %s and creates no record, event or receipt', async (_, arrange) => {
    const harness = buildHarness();
    const act = await arrange(harness);
    const before = writable(harness);

    await expect(act()).rejects.toThrow();

    expect(writable(harness)).toEqual(before);
  });

  describe('rolls back every write when recording or committing fails', () => {
    const arrange = async (harness: Harness) => {
      const { listId } = await listWithSubtree(harness);
      return { listId, before: writable(harness), persistCalls: harness.store.persistCalls };
    };

    /**
     * The stub misbehaves for **section** operations only. Since Slice 36 the arrangement's task
     * writes record actions of their own, and a recorder that failed on those would fail the setup
     * rather than the removal under test.
     */
    it('when the recorder throws', async () => {
      const harness = buildHarness(undefined, {
        recorder: (real) => ({
          record: (actor, entry) =>
            entry.operation.type.startsWith('section.')
              ? Promise.reject(new Error('recorder unavailable'))
              : real.record(actor, entry),
          outstandingRemovalFor: (actor, sectionId, section) => real.outstandingRemovalFor(actor, sectionId, section),
        }),
      });
      const { listId, before, persistCalls } = await arrange(harness);

      await expect(harness.sectionService.remove(harness.actor, listId)).rejects.toThrow(
        'recorder unavailable',
      );

      expect(writable(harness)).toEqual(before);
      expect(harness.store.persistCalls).toBe(persistCalls);
    });

    it.each([
      ['names a project from another workspace', { projectId: THEIRS }],
      ['names a user actor that does not exist', { actorUserId: 'user-gone' }],
    ])('when the recorder stores a schema-valid history that %s, failing commit-time integrity', async (_, corruption) => {
      const harness: Harness = buildHarness(undefined, {
        recorder: (real) => ({
          outstandingRemovalFor: (actor, sectionId, section) => real.outstandingRemovalFor(actor, sectionId, section),
          record: async (actor, entry) => {
            const receipt = await real.record(actor, entry);
            // Section operations only, for the reason the test above gives.
            if (!entry.operation.type.startsWith('section.')) return receipt;
            const stored = (await harness.operationHistories.find(receipt.historyId))!;
            await harness.operationHistories.update({ ...stored, ...corruption } as typeof stored);
            return receipt;
          },
        }),
      });
      const { listId, before, persistCalls } = await arrange(harness);

      await expect(harness.sectionService.remove(harness.actor, listId)).rejects.toThrow(/operation history/);

      expect(writable(harness)).toEqual(before);
      expect(harness.store.persistCalls).toBe(persistCalls);
    });

    it('when persistence throws', async () => {
      const harness = buildHarness();
      const { listId, before, persistCalls } = await arrange(harness);
      harness.store.persistFailure = new Error('disk full');

      await expect(harness.sectionService.remove(harness.actor, listId)).rejects.toThrow('disk full');

      harness.store.persistFailure = undefined;
      expect(writable(harness)).toEqual(before);
      expect(harness.store.persistCalls).toBe(persistCalls);
    });
  });

  it('publishes one frame carrying only the live event, and stores an event with no inverse data', async () => {
    const frames: LivePublication[] = [];
    const harness = buildHarness(undefined, { events: { publish: (publication) => void frames.push(publication) } });
    const { listId } = await listWithSubtree(harness);
    frames.length = 0;
    const eventsBefore = harness.store.snapshot().activityEvents.length;

    await harness.sectionService.remove(harness.actor, listId);

    expect(frames).toHaveLength(1);
    expect(Object.keys(frames[0]!).sort()).toEqual(['event', 'workspaceId']);
    expect(Object.keys(frames[0]!.event).every((key) => Object.hasOwn(LiveEventSchema.shape, key))).toBe(true);
    const [event] = harness.store.snapshot().activityEvents.slice(eventsBefore);
    expect(Object.keys(event!).every((key) => Object.hasOwn(ActivityEventShape.shape, key))).toBe(true);
    expect(JSON.stringify([frames, event])).not.toMatch(/undo|operation|history|placement|rows|appliedPolicy/);
  });
});
