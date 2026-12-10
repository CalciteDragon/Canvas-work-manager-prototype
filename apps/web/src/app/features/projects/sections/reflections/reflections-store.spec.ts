import { TestBed } from '@angular/core/testing';
import { ProjectJournalResultSchema, ProjectSectionSchema, ReflectionSchema, type ProjectSection, type Reflection } from '@cwm/contracts';
import { describe, expect, it, vi } from 'vitest';
import { GatewayError } from '../../../../core/gateway/gateway-error';
import {
  WORK_MANAGER_GATEWAY,
  type WorkManagerGateway,
} from '../../../../core/gateway/work-manager-gateway';
import { FakeWorkManagerGateway } from '../../../../core/gateway/testing/fake-gateway';
import { ReflectionsStore } from './reflections-store';
import { provideRecordingReporter } from '../../../../core/history/testing/recording-reporter';

/** The container the list renders: a reflections section owns its rows. */
const section = (projectId = 'project-a'): ProjectSection =>
  ProjectSectionSchema.parse({
    id: `section-${projectId}-reflections`,
    projectId,
    pageId: `page-${projectId}`,
    type: 'reflections',
    position: 0,
    columnSpan: 12,
    collapsed: false,
    config: {},
    createdAt: '2026-08-26T16:00:00.000Z',
    updatedAt: '2026-08-26T16:00:00.000Z',
  });

const reflection = (overrides: Record<string, unknown> = {}): Reflection =>
  ReflectionSchema.parse({
    id: 'reflection-a',
    projectId: 'project-a',
    sectionId: 'section-project-a-reflections',
    body: 'The first note',
    createdAt: '2026-08-26T16:00:00.000Z',
    updatedAt: '2026-08-26T16:00:00.000Z',
    ...overrides,
  });

const setup = (gateway: WorkManagerGateway) => {
  TestBed.configureTestingModule({
    providers: [ReflectionsStore, { provide: WORK_MANAGER_GATEWAY, useValue: gateway }],
  });
  return TestBed.inject(ReflectionsStore);
};

const deferred = <T>() => {
  let resolve!: (value: T) => void;
  let reject!: (reason: unknown) => void;
  const promise = new Promise<T>((yes, no) => {
    resolve = yes;
    reject = no;
  });
  return { promise, resolve, reject };
};

describe('ReflectionsStore (§36)', () => {
  it('serializes revision refreshes and keeps reflections on a quiet failure', async () => {
    const loud = deferred<Reflection[]>(); const quiet = deferred<Reflection[]>(); const trailing = deferred<Reflection[]>();
    const list = vi.fn().mockImplementationOnce(() => loud.promise).mockImplementationOnce(() => quiet.promise).mockImplementationOnce(() => trailing.promise);
    const base = new FakeWorkManagerGateway();
    const store = setup({ ...base, reflections: { ...base.reflections, list } } as WorkManagerGateway);
    const loading = store.sync(section()); void store.sync(section());
    expect(list).toHaveBeenCalledTimes(1);
    loud.resolve([reflection({ id: 'reflection-loud' })]); await loading; await Promise.resolve();
    void store.sync(section()); expect(list).toHaveBeenCalledTimes(2);
    quiet.reject(new GatewayError('unreachable', 0, 'quiet failed')); await Promise.resolve(); await Promise.resolve();
    expect(store.reflections().map(({ id }) => id)).toEqual(['reflection-loud']); expect(store.error()).toBeNull(); expect(list).toHaveBeenCalledTimes(3);
    trailing.resolve([reflection({ id: 'reflection-trailing' })]); await Promise.resolve(); await Promise.resolve();
    expect(store.reflections().map(({ id }) => id)).toEqual(['reflection-trailing']);
  });

  it('loads its own container and renders the gateway order without client sorting', async () => {
    const gateway = new FakeWorkManagerGateway({
      reflections: [
        reflection(),
        reflection({ id: 'reflection-new', createdAt: '2026-08-28T16:00:00.000Z' }),
      ],
    });
    const store = setup(gateway);

    await store.load(section());

    // Narrowed to the container: a reflections section renders what it owns.
    expect(gateway.argumentTo('reflections.list')).toEqual({
      projectId: 'project-a',
      sectionId: section().id,
    });
    // The domain/gateway owns chronology. The section must not apply a second, locale-sensitive
    // ordering that could disagree with the root journal.
    expect(store.reflections().map(({ id }) => id)).toEqual(['reflection-a', 'reflection-new']);
  });

  it('sends the section as a query filter beside the project, not in place of it', async () => {
    // The container id travels in the query object now that the project holds the first
    // argument. A read that dropped the object would widen to the whole project and still
    // render rows, so the shape is worth pinning rather than the row count.
    const list = vi.fn<WorkManagerGateway['reflections']['list']>().mockResolvedValue([]);
    const base = new FakeWorkManagerGateway();
    const store = setup({ ...base, reflections: { ...base.reflections, list } } as WorkManagerGateway);

    await store.load(section());

    expect(list).toHaveBeenCalledWith('project-a', { sectionId: section().id });
  });

  it('creates trimmed body-only, titled, and prompted entries in the loaded project', async () => {
    const gateway = new FakeWorkManagerGateway({ reflections: [] });
    const store = setup(gateway);
    await store.load(section());

    expect(await store.create('  What moved forward  ', '  Weekly review  ', 'What changed?')).toBe(true);
    expect(gateway.argumentTo('reflections.create')).toEqual({
      projectId: 'project-a',
      sectionId: section().id,
      body: 'What moved forward',
      title: 'Weekly review',
      prompt: 'What changed?',
    });

    expect(await store.create('  A body-only note  ', '   ', '')).toBe(true);
    expect(gateway.calls.at(-1)?.argument).toEqual({
      projectId: 'project-a',
      sectionId: section().id,
      body: 'A body-only note',
    });
  });

  it('rejects a blank body and exposes gateway failures without losing loaded entries', async () => {
    const before = reflection();
    const gateway = new FakeWorkManagerGateway({
      reflections: [before],
      failOn: { 'reflections.create': new GatewayError('unreachable', 0, 'host unavailable') },
    });
    const store = setup(gateway);
    await store.load(section());

    expect(await store.create('   ')).toBe(false);
    expect(store.createError()).toEqual({ sentence: 'A reflection body is required.', reason: null });
    expect(await store.create('Valid')).toBe(false);
    expect(store.createError()).toEqual({ sentence: 'Couldn’t add your reflection. Try again.', reason: 'host unavailable' });
    // Slice 78: a write failure never takes the read's place (§19).
    expect(store.error()).toBeNull();
    expect(store.reflections()).toEqual([before]);
  });

  it('starts, cancels, and saves a trimmed title/body edit', async () => {
    const before = reflection({ title: 'Before' });
    const gateway = new FakeWorkManagerGateway({ reflections: [before] });
    const store = setup(gateway);
    await store.load(section());

    store.beginEdit(before.id);
    expect(store.editingId()).toBe(before.id);
    store.cancelEdit();
    expect(store.editingId()).toBeNull();

    store.beginEdit(before.id);
    expect(await store.saveEdit('   ', '  Revised body  ')).toBe(true);
    expect(gateway.argumentTo('reflections.update')).toEqual({
      id: before.id,
      input: { title: null, body: 'Revised body' },
    });
    expect(store.reflections()[0]).toMatchObject({ body: 'Revised body', createdAt: before.createdAt });
    expect(store.editingId()).toBeNull();
  });

  it('keeps edit mode and shows a message when save fails', async () => {
    const before = reflection();
    const gateway = new FakeWorkManagerGateway({
      reflections: [before],
      failOn: { 'reflections.update': new GatewayError('unreachable', 0, 'save failed') },
    });
    const store = setup(gateway);
    await store.load(section());
    store.beginEdit(before.id);

    expect(await store.saveEdit('Title', 'Body')).toBe(false);
    expect(store.editingId()).toBe(before.id);
    expect(store.editError()).toEqual({ sentence: 'Couldn’t save your changes to this reflection. Try again.', reason: expect.stringContaining('save failed') });
    expect(store.error()).toBeNull();
    expect(store.createError()).toBeNull();
  });

  it('says a failed read in product words and keeps it through Try again until it answers (Slice 78)', async () => {
    const again = deferred<Reflection[]>();
    const list = vi.fn<WorkManagerGateway['reflections']['list']>()
      .mockRejectedValueOnce(new GatewayError('not_found', 404, 'Section section-project-a-reflections was not found'))
      .mockImplementationOnce(() => again.promise);
    const store = setup({ reflections: { list } } as unknown as WorkManagerGateway);
    await store.load(section());
    expect(store.error()).toEqual({ sentence: 'This journal isn’t available.', reason: 'Section section-project-a-reflections was not found' });

    const retrying = store.retry();
    expect(store.loading()).toBe(true);
    expect(store.error()?.sentence).toBe('This journal isn’t available.');
    again.resolve([reflection()]);
    await retrying;

    expect(store.error()).toBeNull();
    expect(store.reflections()).toHaveLength(1);
  });

  it('keeps a read failure through a failed create, and a successful create re-reads in full (Slice 78)', async () => {
    const options: ConstructorParameters<typeof FakeWorkManagerGateway>[0] = {
      reflections: [reflection()],
      failOn: { 'reflections.list': new GatewayError('internal_error', 500, 'list broke'), 'reflections.create': new GatewayError('internal_error', 500, 'create broke') },
    };
    const gateway = new FakeWorkManagerGateway(options);
    const store = setup(gateway);
    await store.load(section());
    expect(store.error()?.sentence).toBe('Couldn’t load this journal.');

    expect(await store.create('A note')).toBe(false);
    expect(store.error()?.sentence).toBe('Couldn’t load this journal.');
    expect(store.createError()?.reason).toContain('create broke');

    options.failOn = {};
    const reads = () => gateway.calls.filter(({ method }) => method === 'reflections.list').length;
    const before = reads();
    expect(await store.create('A note')).toBe(true);
    await Promise.resolve();
    expect(reads()).toBe(before + 1);
    expect(store.error()).toBeNull();
    expect(store.createError()).toBeNull();
  });

  it('keeps a saved reflection on screen when the re-read after it fails again (Slice 78)', async () => {
    const options: ConstructorParameters<typeof FakeWorkManagerGateway>[0] = {
      reflections: [],
      failOn: { 'reflections.list': new GatewayError('internal_error', 500, 'list broke') },
    };
    const store = setup(new FakeWorkManagerGateway(options));
    await store.load(section());

    expect(await store.create('A note')).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 0));

    expect(store.reflections().map(({ body }) => body)).toEqual(['A note']);
    expect(store.error()?.sentence).toBe('Couldn’t load this journal.');
    expect(store.loading()).toBe(false);
  });

  it('ignores an older load response after navigation', async () => {
    const older = deferred<Reflection[]>();
    const list = vi
      .fn<WorkManagerGateway['reflections']['list']>()
      .mockImplementationOnce(() => older.promise)
      .mockResolvedValueOnce([reflection({ id: 'reflection-b', projectId: 'project-b' })]);
    const base = new FakeWorkManagerGateway();
    const gateway = { ...base, reflections: { ...base.reflections, list } } as WorkManagerGateway;
    const store = setup(gateway);

    const first = store.load(section());
    await store.load(section('project-b'));
    older.resolve([reflection({ id: 'reflection-stale' })]);
    await first;

    expect(store.projectId()).toBe('project-b');
    expect(store.reflections().map(({ id }) => id)).toEqual(['reflection-b']);
  });
});

describe('ReflectionsStore reports its writes to the header’s history (Slice 41)', () => {
  it('commits a create and an edit with the reflection’s own project', async () => {
    const reporter = provideRecordingReporter();
    const gateway = new FakeWorkManagerGateway({ sections: [section()], reflections: [reflection()] });
    const store = setup(gateway);
    await store.load(section());

    expect(await store.create('A second note')).toBe(true);
    store.beginEdit('reflection-a' as Reflection['id']);
    expect(await store.saveEdit('', 'Edited')).toBe(true);

    expect(reporter.events.filter((event) => event === 'begin')).toHaveLength(2);
    expect(reporter.events.filter((event) => event === 'end')).toHaveLength(2);
    expect(reporter.reports().map(({ projectId, receipt }) => [projectId, receipt?.operation])).toEqual([
      ['project-a', 'reflection.add'],
      ['project-a', 'reflection.update'],
    ]);
  });

  // Slice 85.2 R13 (L7-003): an empty section on a root's first page counts the root's reflections elsewhere,
  // from the journal the Reflections page reads; never for a section that has its own, nor on another page.
  describe('the count of reflections elsewhere (Slice 85.2 R13)', () => {
    const journal = (count: number) => ProjectJournalResultSchema.parse({
      projectId: 'project-a',
      items: Array.from({ length: count }, (_, index) => ({
        reflection: { id: `reflection-elsewhere-${index}`, projectId: 'project-a', sectionId: 'section-page', body: 'Elsewhere', createdAt: '2026-08-26T16:00:00.000Z', updatedAt: '2026-08-26T16:00:00.000Z' },
        origin: { projectId: 'project-a', pageId: 'page-reflections', pageKind: 'reflections', breadcrumb: [{ projectId: 'project-a', name: 'Home renovation' }], sectionId: 'section-page', sectionName: 'Reflections' },
      })),
    });
    const journalCalls = (gateway: FakeWorkManagerGateway) => gateway.calls.filter(({ method }) => method === 'journal.get');

    it('reads the journal once its own list is empty and the section is on a root’s first page', async () => {
      const gateway = new FakeWorkManagerGateway({ reflections: [], journal: journal(3) });
      const store = setup(gateway);
      await store.sync(section(), true);

      expect(journalCalls(gateway)).toHaveLength(1);
      expect(store.elsewhereCount()).toBe(3);
    });

    it('does not read it for a section with reflections of its own, or on another page', async () => {
      const own = new FakeWorkManagerGateway({ reflections: [reflection()], journal: journal(3) });
      const store = setup(own);
      await store.sync(section(), true);
      expect(journalCalls(own)).toHaveLength(0);
      expect(store.elsewhereCount()).toBeNull();

      TestBed.resetTestingModule();
      const other = new FakeWorkManagerGateway({ reflections: [], journal: journal(3) });
      const elsewhere = setup(other);
      await elsewhere.sync(section(), false);
      expect(journalCalls(other)).toHaveLength(0);
      expect(elsewhere.elsewhereCount()).toBeNull();
    });

    it('leaves the read’s error null and the count unset when the count read fails', async () => {
      const gateway = new FakeWorkManagerGateway({ reflections: [] });
      gateway.journal.get = vi.fn().mockRejectedValue(new GatewayError('unreachable', 0, 'offline'));
      const store = setup(gateway);
      await store.sync(section(), true);

      expect(store.error()).toBeNull();
      expect(store.elsewhereCount()).toBeNull();
    });
  });
});

