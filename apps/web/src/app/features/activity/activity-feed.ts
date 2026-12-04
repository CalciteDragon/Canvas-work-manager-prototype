import { ChangeDetectionStrategy, Component, computed, input } from '@angular/core';
import type { ActivityFeedEntry } from '@cwm/contracts';
import { Icon, type IconName } from '../../shared/components/icon/icon';

/** How §57's three actors are told apart, in one place. */
interface ActorPresentation {
  /** A mark from the shared SVG set (slice 72). */
  icon: IconName;
  /** Read out instead of the icon, which is decorative. */
  label: string;
}

const ACTORS: Record<ActivityFeedEntry['actor'], ActorPresentation> = {
  user: { icon: 'user', label: 'You' },
  agent: { icon: 'agent', label: 'Agent' },
  system: { icon: 'system', label: 'System' },
};

/**
 * §57's feed, rendered. The one place the prototype decides what a user action, an agent
 * action and a system action look like — the dashboard widget and the project section both
 * render this, so the three are told apart the same way wherever they appear.
 *
 * **Presentational only: it injects nothing.** A dashboard widget is handed data and never
 * a gateway (`widgets/widget-contract.ts`), because the dashboard is one derivation over
 * one clock reading; a feed component that fetched for itself could not be used there at
 * all, which would defeat the point of having one component.
 *
 * The line is **composed** from the entry's parts rather than printed from its stored
 * `summary` — see docs/decisions/2026-08-activity-feed-composes-from-parts.md. `summary`
 * freezes the entity's name at write time; `entityTitle` is read live, and falls back to the
 * entity's kind when a hand-edited data.json has removed the target. A section event is the
 * exception (Slice 84): it records against its project, so it prints its `summary`, which
 * names the section as it was then.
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
      // A section event records against its project, so its target is the project; its
      // write-time summary names the section instead (Slice 84 R5.1, Open question 3 (a)).
      line: entry.action.startsWith('project.section_')
        ? entry.summary
        : `${verbOf(entry.action)} “${entry.entityTitle ?? entry.entityType.replace('_', ' ')}”`,
      when: whenOf(entry.createdAt),
    }));
  });
}

/**
 * §57's card shows `11:32 AM`. It gets a **date as well as a time**, because Slice 11
 * learned this the expensive way: overdue rows printed only the due time, so five-day-old
 * work all read as "23:00" tonight. A feed is mostly history, so most rows are not today.
 *
 * `Intl` with an explicit UTC zone rather than the browser's: every timestamp in the
 * prototype is UTC (§45), and rendering them in local time would put a row an hour away
 * from the ISO value beside it in `data.json`.
 */
const FORMAT = new Intl.DateTimeFormat('en-GB', {
  day: 'numeric',
  month: 'short',
  hour: '2-digit',
  minute: '2-digit',
  hour12: false,
  timeZone: 'UTC',
});

const whenOf = (iso: string): string => {
  const parsed = Date.parse(iso);
  // A hand-edited `data.json` can carry anything the schema's regex lets through; printing
  // "Invalid Date" in the feed would be worse than printing what is actually stored.
  return Number.isNaN(parsed) ? iso : FORMAT.format(new Date(parsed));
};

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
  const verb = (action.split('.')[1] ?? action).replace(/_/g, ' ');
  return verb.charAt(0).toUpperCase() + verb.slice(1);
};
