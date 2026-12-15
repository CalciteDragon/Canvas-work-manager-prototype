import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SHELL_COMMANDS } from '../../core/shell/shell-commands';

/**
 * Home's first run (Slice 79, W1-001, W4-001, L4-020): what the product is for, and New project,
 * which asks the shell to open its one creation form, the sidebar's. `DashboardPage` mounts it
 * behind `@defer` (Q6 (a)); it hides itself once the workspace is no longer empty, since a
 * `when` trigger loads once and never unloads.
 *
 * Slice 85.1 R6 (Open question 6 (a), C85-L1-004, L4-013): while the workspace is empty the block is
 * the page's lead and renders alone, with its own heading and a quiet way to connect an agent, which
 * is how a workspace also fills.
 */
@Component({
  selector: 'app-first-run-block',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    @if (commands.workspaceEmpty()) {
      <section class="first-run" data-first-run aria-labelledby="first-run-heading">
        <h2 id="first-run-heading" class="first-run__heading">Start your first project</h2>
        <p class="first-run__sentence" data-first-run-sentence>
          Projects hold your tasks, notes and reflections, for you and the agents you connect. Start with your first.
        </p>
        <p class="first-run__actions">
          <button type="button" class="button button--primary" data-first-run-create (click)="commands.requestCreate()">
            New project
          </button>
          <a class="link" data-first-run-agents routerLink="/settings/agents">or connect an agent</a>
        </p>
      </section>
    }
  `,
  styles: `
    :host { display: block; }
    .first-run {
      display: grid;
      justify-items: start;
      gap: var(--space-3);
      max-inline-size: var(--layout-reading-width);
      padding: var(--space-5);
      border: var(--border-hairline) solid var(--color-border);
      border-radius: var(--radius-lg);
      background: var(--plane-sheet-solid);
    }
    .first-run__heading { margin: 0; font-size: var(--font-size-lg); }
    .first-run__sentence { margin: 0; overflow-wrap: anywhere; }
    .first-run__actions {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: var(--space-2) var(--space-4);
      margin: 0;
    }
  `,
})
export class FirstRunBlock {
  protected readonly commands = inject(SHELL_COMMANDS);
}
