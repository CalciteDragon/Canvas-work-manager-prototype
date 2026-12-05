import type { ProjectStatus } from '@cwm/contracts';

/**
 * A project status's one display casing (Slice 82.3 R3.3, C82-CL-15): the header's chip, More's
 * status items, the archive confirmation, Todos, Reflections' workstream subjects, the restore
 * choice and the restore toast all say the same words ("On hold", never "On Hold"). A display map
 * over the contract's enum, not a parallel type.
 */
export const PROJECT_STATUS_LABELS: Readonly<Record<ProjectStatus, string>> = {
  planning: 'Planning',
  active: 'Active',
  on_hold: 'On hold',
  completed: 'Completed',
  archived: 'Archived',
};

export function projectStatusLabel(status: ProjectStatus): string {
  return PROJECT_STATUS_LABELS[status];
}
