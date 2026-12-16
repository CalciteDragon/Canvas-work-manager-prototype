import { ChangeDetectionStrategy, Component, input, output } from '@angular/core';
import type { AgentPermission } from '@cwm/contracts';

/** One grant: its full name (the checkbox's accessible name) and the short word drawn in its group. */
export interface AgentPermissionOption {
  readonly key: AgentPermission;
  readonly label: string;
  readonly short: string;
}

/** One labelled row of grants. */
export interface AgentPermissionGroup {
  readonly name: string;
  readonly options: readonly AgentPermissionOption[];
  /** Said out loud when the grant is wider than its name suggests. */
  readonly note?: string;
}

/**
 * All eight of `AgentPermissionSchema`, as five labelled groups (Slice 83 R6.1, L1-027; Slice 88
 * adds the daily digest). A grid
 * that hid a grant the connection holds would be a permission UI that lies, so none is left out.
 */
export const AGENT_PERMISSION_GROUPS: readonly AgentPermissionGroup[] = [
  { name: 'Projects', options: [{ key: 'projects.read', label: 'Read projects', short: 'Read' }, { key: 'projects.write', label: 'Modify projects', short: 'Modify' }] },
  { name: 'Tasks', options: [{ key: 'tasks.read', label: 'Read tasks', short: 'Read' }, { key: 'tasks.write', label: 'Modify tasks', short: 'Modify' }] },
  { name: 'Reflections', options: [{ key: 'reflections.read', label: 'Read reflections', short: 'Read' }, { key: 'reflections.write', label: 'Modify reflections', short: 'Modify' }] },
  {
    name: 'Workspace overview',
    options: [{ key: 'workspace.read', label: 'Read workspace overview', short: 'Read' }],
    note: 'Lets the agent read summaries of every project and task, not just counts.',
  },
  {
    name: 'Daily digest',
    options: [{ key: 'digest.write', label: 'Write daily digest', short: 'Write' }],
    note: 'Lets the agent replace the digest on Home.',
  },
];

/** A grant's full name ("Modify tasks"), or the key when none is known. */
export const agentPermissionLabel = (permission: AgentPermission): string =>
  AGENT_PERMISSION_GROUPS.flatMap(({ options }) => options).find(({ key }) => key === permission)?.label ?? permission;

/** A box the person moved: the grant, whether it is now held, and the box, which a refused write puts back. */
export interface AgentPermissionToggle {
  readonly permission: AgentPermission;
  readonly granted: boolean;
  readonly box: HTMLInputElement;
}

/**
 * The grants as five groups, one fieldset (Slice 83 R6.1): the connect dialog's and, from Step 4,
 * each card's. The checkbox names stay "Read projects", "Modify tasks" and so on, and the data hooks
 * stay (`data-agent-permission`, `data-permission`), so the specs and the walk's locators hold.
 *
 * `busy` marks every box `aria-disabled` and prevents its click, so focus stays where it is (which
 * `disabled` would drop to the body) and the box does not move while a write is out.
 */
@Component({
  selector: 'app-agent-permission-groups',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './agent-permission-groups.html',
  styleUrl: './agent-permission-groups.scss',
})
export class AgentPermissionGroups {
  readonly legend = input.required<string>();
  /** Makes the group headings' ids unique on the page. */
  readonly idPrefix = input.required<string>();
  readonly granted = input.required<readonly AgentPermission[]>();
  readonly busy = input(false);
  /** A box a refusal is about, and the id of the sentence that says so. */
  readonly describedBy = input<{ permission: AgentPermission; id: string } | null>(null);
  readonly toggled = output<AgentPermissionToggle>();

  protected readonly groups = AGENT_PERMISSION_GROUPS;

  protected holds(permission: AgentPermission): boolean {
    return this.granted().includes(permission);
  }

  protected guard(event: Event): void {
    if (this.busy()) event.preventDefault();
  }

  protected changed(permission: AgentPermission, event: Event): void {
    const box = event.target as HTMLInputElement;
    this.toggled.emit({ permission, granted: box.checked, box });
  }
}
