import { ChangeDetectionStrategy, Component, ElementRef, afterRenderEffect, computed, input, signal, viewChild } from '@angular/core';
import type { ActivityFeedEntry } from '@cwm/contracts';
import { Icon, type IconName } from '../../shared/components/icon/icon';
import { instant } from '../../shared/dates/date-words';

/** How §57's three actors are told apart, in one place. */
interface ActorPresentation {
  /** A mark from the shared SVG set (slice 72). */
  icon: IconName;
  /** Read out instead of the icon, which is decorative. */
  label: string;
}

let nextViewportId = 0;

const ACTORS: Record<ActivityFeedEntry['actor'], ActorPresentation> = {
  user: { icon: 'user', label: 'User' },
  agent: { icon: 'agent', label: 'Agent' },
  system: { icon: 'system', label: 'System' },
};

/**
 * §57's feed, rendered. The one place the prototype decides what a user action, an agent
 * action and a system action look like — the dashboard widget and the project section both
 * render this, so the three are told apart the same way wherever they appear.
 *
 * **Presentational only: it never fetches.** A dashboard widget is handed data and never
 * a gateway (`widgets/widget-contract.ts`), because the dashboard is one derivation over
 * one clock reading; a feed component that fetched for itself could not be used there at
 * all, which would defeat the point of having one component.
 *
 * The line is **composed** from the entry's parts rather than printed from its stored
 * `summary` — see docs/decisions/2026-08-activity-feed-composes-from-parts.md. `summary`
 * freezes the entity's name at write time; `entityTitle` is read live, and falls back to the
 * entity's kind when a hand-edited data.json has removed the target. A section, page or shortcut
 * event is the exception (Slice 84): it records against its project, so it prints its `summary`,
 * which names what it was about as it was then.
 */
@Component({
  selector: 'app-activity-feed',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  templateUrl: './activity-feed.html',
  styleUrl: './activity-feed.scss',
})
export class ActivityFeed {
  readonly entries = input.required<readonly ActivityFeedEntry[]>();
  /** What to say when there is nothing — the hosts word it differently. */
  readonly emptyMessage = input('Nothing has happened here yet.');

  protected readonly viewportId = 'activity-viewport-' + (++nextViewportId);
  protected readonly expanded = signal(false);
  protected readonly overflowing = signal(false);
  private readonly viewport = viewChild<ElementRef<HTMLElement>>('viewport');
  private readonly list = viewChild<ElementRef<HTMLOListElement>>('list');

  constructor() {
    afterRenderEffect({ read: (onCleanup) => {
      const viewport = this.viewport()?.nativeElement;
      const list = this.list()?.nativeElement;
      if (!viewport || !list) {
        this.overflowing.set(false);
        this.expanded.set(false);
        return;
      }
      const measure = () => {
        const limit = parseFloat(getComputedStyle(viewport).getPropertyValue('--layout-activity-preview-max'));
        this.overflowing.set(Number.isFinite(limit) && list.getBoundingClientRect().height > limit + 0.5);
      };
      measure();
      if (typeof ResizeObserver === 'undefined') return;
      const observer = new ResizeObserver(measure);
      observer.observe(list);
      onCleanup(() => observer.disconnect());
    } });
  }

  protected toggleExpanded(): void {
    if (this.expanded()) {
      const viewport = this.viewport()?.nativeElement;
      if (viewport) viewport.scrollTop = 0;
    }
    this.expanded.update((value) => !value);
  }

  /**
   * The entries the feed first rendered with. Later rows fade in (Slice 75, W1-030): a new
   * activity row above a list the person is working in arrives with opacity, never a slide, and
   * the hosts mount the feed only once their read has landed, so a load never fades.
   */
  private initialIds: ReadonlySet<string> | null = null;

  readonly rows = computed(() => {
    const entries = this.entries();
    const initial = (this.initialIds ??= new Set(entries.map(({ id }) => id)));
    return entries.map((entry) => ({
      entry,
      arriving: !initial.has(entry.id),
      actor: ACTORS[entry.actor],
      // A section, page or shortcut event records against its project, so its target is the
      // project; its write-time summary names what it was about instead (Slice 84 R5.1, Open
      // question 3 (a)).
      line: ABOUT_A_PART.test(entry.action)
        ? entry.summary
        : `${verbOf(entry.action)} “${entry.entityTitle ?? entry.entityType.replace('_', ' ')}”`,
      when: whenOf(entry.createdAt),
    }));
  });
}

/**
 * §57's card shows `11:32 AM`. It gets a **date as well as a time**, because Slice 11 learned this
 * the expensive way: a feed is mostly history, so most rows are not today. Since Slice 84 the words
 * are the product's one form for an instant (`instant`, `shared/dates/`), with the year, in UTC (§45);
 * a value that does not parse prints as stored.
 */
const whenOf = instant;

/**
 * The actions whose target does not name what they were about, so their line is the event's
 * summary: a section, a page toggle or a shortcut, which record against their project ("Added the
 * Lighting jobs section", "Enabled the Reflections page"), and the daily digest, which records
 * against the agent's connection ("Wrote the daily digest", Slice 88).
 */
const ABOUT_A_PART = /^(project\.(section|page|shortcut)_|digest\.)/;

/**
 * `task.completed` reads as `Completed`. The verbs are not enumerated anywhere — §57 names
 * no action list and `ActivityActionSchema` is deliberately an open string — so this
 * de-snake-cases what it is given rather than pretending to a closed set it would have to
 * keep in step with every later slice.
 */
const verbOf = (action: string): string => {
  // A task's removal is said as its row action and toast say it (Slice 84 R6.1, Open question 2 (b));
  // the stored action stays `task.archived`.
  if (action === 'task.archived') return 'Removed';
  // Its Undo and Redo too, as their toasts say "“X” is back." and "Redone: Removed “X”." (Slice 84 real use; Slice 85.2 C5).
  if (action === 'task.task_archive_undone') return 'Task removal undone';
  if (action === 'task.task_archive_redone') return 'Task removal redone';
  const verb = (action.split('.')[1] ?? action).replace(/_/g, ' ');
  return verb.charAt(0).toUpperCase() + verb.slice(1);
};
