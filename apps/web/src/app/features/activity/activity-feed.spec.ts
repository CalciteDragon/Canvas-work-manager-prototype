import { TestBed } from '@angular/core/testing';
import { ActivityFeedEntrySchema, type ActivityFeedEntry } from '@cwm/contracts';
import { describe, expect, it } from 'vitest';
import { ActivityFeed } from './activity-feed';

const entry = (overrides: Record<string, unknown> = {}): ActivityFeedEntry =>
  ActivityFeedEntrySchema.parse({
    id: 'activity-1',
    workspaceId: 'workspace-demo',
    actor: 'user',
    actorUserId: 'user-demo',
    action: 'task.completed',
    entityType: 'task',
    entityId: 'task-1',
    projectId: 'project-work-manager',
    context: {
      targetKind: 'task',
      targetId: 'task-1',
      targetLabel: 'Configure deployment',
      projectId: 'project-work-manager',
      rootProjectId: 'project-work-manager',
    },
    summary: 'Completed "Configure deployment"',
    createdAt: '2026-08-24T15:32:00.000Z',
    actorName: 'Demo User',
    entityTitle: 'Configure deployment',
    projectName: 'Work Manager',
    ...overrides,
  });

const render = async (entries: ActivityFeedEntry[]) => {
  const fixture = TestBed.createComponent(ActivityFeed);
  fixture.componentRef.setInput('entries', entries);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return fixture;
};

const texts = (fixture: Awaited<ReturnType<typeof render>>, selector: string): string[] =>
  [...fixture.nativeElement.querySelectorAll(selector)].map((node) => (node as HTMLElement).textContent?.trim() ?? '');

describe('ActivityFeed (§57)', () => {
  /** §57: "The UI should clearly distinguish user action / agent action / system action." */
  it('marks the three actors distinctly, and not by colour alone', async () => {
    const fixture = await render([
      entry({ id: 'activity-1', actor: 'user', actorUserId: 'user-demo', actorName: 'Demo User' }),
      entry({
        id: 'activity-2',
        actor: 'agent',
        actorUserId: undefined,
        actorAgentConnectionId: 'agent-claude',
        actorName: 'Claude',
      }),
      entry({ id: 'activity-3', actor: 'system', actorUserId: undefined, actorName: 'System' }),
    ]);

    expect(
      [...fixture.nativeElement.querySelectorAll('[data-activity-entry]')].map((node) =>
        (node as HTMLElement).getAttribute('data-actor'),
      ),
    ).toEqual(['user', 'agent', 'system']);
    // A badge that carried only a colour would be invisible to anyone who cannot see the
    // difference, so each one also says the actor kind in words.
    expect(texts(fixture, '.activity__badge-label')).toEqual(['User', 'Agent', 'System']);
    // Slice 72 (L2-013): each actor's mark is a decorative SVG from the shared set.
    expect([...fixture.nativeElement.querySelectorAll('[data-actor-badge] app-icon')].map((icon) =>
      (icon as HTMLElement).querySelector('svg')?.getAttribute('aria-hidden'))).toEqual(['true', 'true', 'true']);
  });

  it('says a section event by its summary, with no quoted target and its project after (Slice 84 R5.1)', async () => {
    const fixture = await render([
      entry({ id: 'activity-1', action: 'project.section_added', entityType: 'project', entityId: 'project-kitchen',
        context: { targetKind: 'project', targetId: 'project-kitchen', targetLabel: 'Kitchen', projectId: 'project-kitchen', rootProjectId: 'project-renovation' },
        projectId: 'project-kitchen', summary: 'Added the Lighting jobs section', entityTitle: 'Kitchen', projectName: 'Kitchen' }),
      entry({ id: 'activity-2' }),
    ]);
    expect(texts(fixture, '[data-activity-line]')).toEqual(['Added the Lighting jobs section', 'Completed “Configure deployment”']);
    expect(texts(fixture, '[data-activity-project]')).toEqual(['Kitchen', 'Work Manager']);
    expect(fixture.nativeElement.textContent).not.toContain('“Kitchen”');
  });

  it('says a page toggle or a shortcut event by its summary too: they also record against their project (Slice 84 R5.1)', async () => {
    const onProject = { entityType: 'project', entityId: 'project-kitchen', projectId: 'project-kitchen', entityTitle: 'Kitchen', projectName: 'Kitchen',
      context: { targetKind: 'project', targetId: 'project-kitchen', targetLabel: 'Kitchen', projectId: 'project-kitchen', rootProjectId: 'project-renovation' } } as const;
    const fixture = await render([
      entry({ id: 'activity-1', action: 'project.page_enabled', summary: 'Enabled the Reflections page', ...onProject }),
      entry({ id: 'activity-2', action: 'project.shortcut_added', summary: 'Added a shortcut to Markdown (Garden)', ...onProject }),
      entry({ id: 'activity-3', action: 'project.updated', summary: 'Updated "Kitchen"', ...onProject }),
    ]);
    expect(texts(fixture, '[data-activity-line]')).toEqual(['Enabled the Reflections page', 'Added a shortcut to Markdown (Garden)', 'Updated “Kitchen”']);
  });

  it('says a task removal as Removed, as its button and toast do (Slice 84 R6.1)', async () => {
    const fixture = await render([entry({ action: 'task.archived', summary: 'Archived "Configure deployment"' })]);
    expect(texts(fixture, '[data-activity-line]')).toEqual(['Removed “Configure deployment”']);
  });

  it('says Undo and Redo of a task removal as a removal too, as their toasts do (Slice 84 real use)', async () => {
    const fixture = await render([
      entry({ id: 'activity-1', action: 'task.task_archive_undone', summary: 'Undid Archived "Configure deployment"' }),
      entry({ id: 'activity-2', action: 'task.task_archive_redone', summary: 'Redid Archived "Configure deployment"' }),
      entry({ id: 'activity-3', action: 'task.task_restore_undone', summary: 'Undid Restored "Configure deployment"' }),
    ]);
    expect(texts(fixture, '[data-activity-line]')).toEqual([
      'Task removal undone “Configure deployment”',
      'Task removal redone “Configure deployment”',
      'Task restore undone “Configure deployment”',
    ]);
  });

  it('names the actor, and composes the line from the live title rather than the stored summary', async () => {
    const fixture = await render([entry({ entityTitle: 'Configure the deploy pipeline' })]);

    expect(texts(fixture, '[data-activity-actor]')).toEqual(['Demo User']);
    expect(texts(fixture, '[data-activity-line]')).toEqual(['Completed “Configure the deploy pipeline”']);
  });

  it('renders an entry with no project — an agent_connection event has none', async () => {
    const fixture = await render([
      entry({
        action: 'agent_connection.revoked',
        entityType: 'agent_connection',
        entityId: 'agent-old',
        projectId: undefined,
        context: {
          targetKind: 'agent_connection',
          targetId: 'agent-old',
          targetLabel: 'Retired assistant',
        },
        projectName: undefined,
        entityTitle: 'Retired assistant',
      }),
    ]);

    expect(fixture.nativeElement.querySelector('[data-activity-project]')).toBeNull();
    expect(texts(fixture, '[data-activity-line]')).toEqual(['Revoked “Retired assistant”']);
  });

  it('says a digest write by its summary, not the connection’s name in quotes (Slice 88)', async () => {
    const fixture = await render([
      entry({
        action: 'digest.written',
        summary: 'Wrote the daily digest',
        entityType: 'agent_connection',
        entityId: 'agent-claude',
        projectId: undefined,
        context: { targetKind: 'agent_connection', targetId: 'agent-claude', targetLabel: 'Claude' },
        projectName: undefined,
        entityTitle: 'Claude',
      }),
    ]);

    expect(texts(fixture, '[data-activity-line]')).toEqual(['Wrote the daily digest']);
  });

  it('falls back to the entity kind when there is no title, rather than rendering a gap', async () => {
    const fixture = await render([
      entry({
        action: 'section.added',
        entityType: 'section',
        entityId: 'section-1',
        entityTitle: undefined,
        context: {
          targetKind: 'section',
          targetId: 'section-1',
          targetLabel: 'section',
          projectId: 'project-work-manager',
          rootProjectId: 'project-work-manager',
        },
      }),
    ]);

    expect(texts(fixture, '[data-activity-line]')).toEqual(['Added “section”']);
  });

  // The widget rows' pattern (note-2026-12-04-005): the event's words take the first line at every width,
  // and the badge and time share the line under it. Beside them, a Home tile left the words 42 px at 375.
  it('puts the event on its own line, with the badge and the time under it', async () => {
    const fixture = await render([entry()]);
    const row = (fixture.nativeElement as HTMLElement).querySelector<HTMLElement>('[data-activity-entry]')!;
    const place = (selector: string) => {
      const style = getComputedStyle(row.querySelector<HTMLElement>(selector)!);
      return [style.getPropertyValue('grid-row'), style.getPropertyValue('grid-column')].map((value) => value.replace(/\s/g, ''));
    };

    expect(getComputedStyle(row).gridTemplateColumns).toBe('auto minmax(0, 1fr)');
    expect(place('.activity__body')).toEqual(['1', '1/-1']);
    expect(place('[data-actor-badge]')).toEqual(['2', '1']);
    expect(place('[data-activity-time]')).toEqual(['2', '2']);
  });

  it('says so when there is nothing, in the words its host chose', async () => {
    const fixture = TestBed.createComponent(ActivityFeed);
    fixture.componentRef.setInput('entries', []);
    fixture.componentRef.setInput('emptyMessage', 'No agent has done anything yet.');
    fixture.detectChanges();

    expect((fixture.nativeElement.querySelector('[data-activity-empty]') as HTMLElement).textContent?.trim()).toBe(
      'No agent has done anything yet.',
    );
  });
});

describe('ActivityFeed arrivals (Slice 75)', () => {
  it('fades in only the rows that arrive after the first render', async () => {
    const fixture = await render([entry({ id: 'activity-old' })]);
    const arriving = () => [...fixture.nativeElement.querySelectorAll('[data-activity-entry]')]
      .map((row) => (row as HTMLElement).classList.contains('activity__row--arriving'));
    expect(arriving()).toEqual([false]);

    fixture.componentRef.setInput('entries', [entry({ id: 'activity-new' }), entry({ id: 'activity-old' })]);
    await fixture.whenStable();
    fixture.detectChanges();
    expect(arriving()).toEqual([true, false]);
  });
});

describe('ActivityFeed timestamps (§57)', () => {
  /**
   * §57 draws `11:32 AM`. Slice 11 learned that a bare time misleads: a feed is mostly
   * history, and five-day-old rows would all read as tonight.
   */
  it('prints a date as well as a time, in UTC, keeping the exact instant in datetime', async () => {
    const fixture = await render([entry({ createdAt: '2026-08-24T15:32:00.000Z' })]);
    const time = fixture.nativeElement.querySelector('[data-activity-time]') as HTMLElement;

    expect(time.textContent?.trim()).toBe('24 Aug 2026, 15:32');
    expect(time.getAttribute('datetime')).toBe('2026-08-24T15:32:00.000Z');
  });
});
