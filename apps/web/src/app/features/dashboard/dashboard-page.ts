import { ChangeDetectionStrategy, Component, computed, inject } from '@angular/core';
import { SHELL_COMMANDS } from '../../core/shell/shell-commands';
import { FailureMessage } from '../../shared/feedback/failure-message';
import { FirstRunBlock } from './first-run-block';
import { DashboardStore } from './dashboard-store';
import { tileSpans } from './tile-spans';
import { DashboardWidgetFrame } from './widgets/widget-frame/dashboard-widget-frame';
import { CalendarDatePipe } from '../../shared/dates/date-words.pipe';

/**
 * §24's home dashboard: a widget surface built from the persona's §25 widget list.
 *
 * Configuration is data, not interaction — position, size and hidden come from the persona
 * and nothing here writes them. Dragging widgets around is Slice 23, and the prototype is
 * supposed to find out whether it is worth building before it is built (§25).
 */
@Component({
  selector: 'app-dashboard-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  providers: [DashboardStore],
  imports: [DashboardWidgetFrame, FailureMessage, FirstRunBlock, CalendarDatePipe],
  templateUrl: './dashboard-page.html',
  styleUrl: './dashboard-page.scss',
})
export class DashboardPage {
  readonly store = inject(DashboardStore);
  /** The shell's, for first run (Slice 79); absent outside `AppShell`, as in stories. */
  protected readonly shell = inject(SHELL_COMMANDS, { optional: true });
  /** Slice 85.1 R5: each tile's column span, packed so a row's last tile fills the row. */
  protected readonly spans = computed(() => tileSpans(this.store.tiles().map((tile) => tile.widget.size)));

  constructor() {
    void this.store.load();
  }

  /**
   * Home's Try again (Slice 82.2 R5.3, C82-L4-002): when Home answers, the sidebar's tree gets a
   * quiet re-read too, so one recovery reaches both regions. A sidebar failure still clears only
   * when its own read succeeds.
   */
  protected async retry(): Promise<void> {
    await this.store.load();
    if (this.store.error() === null) await this.shell?.refreshProjects().catch(() => undefined);
  }
}
