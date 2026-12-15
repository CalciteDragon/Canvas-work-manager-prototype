import type { ProjectId, ProjectLayoutMode, ProjectPageId } from '@cwm/contracts';

/**
 * What every page renderer receives from `ProjectWorkspaceShell`.
 *
 * The four `on…` members are **callbacks, not outputs**, and that is forced rather than
 * preferred: the shell mounts a renderer through `NgComponentOutlet`, which has an inputs
 * record and no output API at all. `SectionContentInputs` solved the same problem the same
 * way one level down, and its rule applies here too — the callback's identity must be
 * **stable**, because `NgComponentOutlet` calls `setInput` for every key on every
 * change-detection pass and only `Object.is` stops that from re-rendering the page each
 * cycle. So the shell passes class-property arrows and builds this record in a `computed()`.
 */
export interface ProjectPageRendererInputs extends Record<string, unknown> {
  projectId: ProjectId;
  pageId: ProjectPageId | null;
  projectLayoutMode: ProjectLayoutMode;
  restoreBlocked: boolean;
  /**
   * Nothing on the page is writable but the header: the project or an ancestor is archived
   * (Slice 79, §31). The shell's banner offers the restore; the page renders without its writes.
   */
  readOnly: boolean;
  /** Shortcut placement belongs to a project's canonical page: a root's Home or a workstream's Work (§27). */
  shortcutsAllowed: boolean;
  /**
   * The root of the rendered project's tree — the project itself for a root. Live frames name
   * their tree by root, and a Work canvas's shortcuts may point anywhere in it (Slice 65).
   */
  rootProjectId: ProjectId;
  /** Something on this page may have moved §39's progress — the header re-reads it. */
  onProjectDataChange: () => void;
  /** Something on this page may have moved the work hierarchy — the column re-reads it. */
  onProjectHierarchyChange: () => void;
  /** Navigate to the root Archive and land on its heading, without writing. */
  onOpenArchive: (returnTo: HTMLElement) => void;
  /**
   * The canvas's layout picker chose a layout (Slice 85.5): the shell writes it through
   * `ProjectWorkspaceStore.setLayoutMode`, which paints `projectLayoutMode` at once.
   */
  onLayoutModeChange: (mode: ProjectLayoutMode) => void;
}

/**
 * The members a page renderer must declare. `ProjectPageDefinition.component` is typed
 * against this, so a page registered without one of the shell's inputs fails to compile
 * rather than failing at `setInput` in the browser.
 */
export interface ProjectPageRenderer {
  readonly projectId: unknown;
  readonly pageId: unknown;
  readonly projectLayoutMode: unknown;
  readonly restoreBlocked: unknown;
  readonly readOnly: unknown;
  readonly shortcutsAllowed: unknown;
  readonly rootProjectId: unknown;
  readonly onProjectDataChange: unknown;
  readonly onProjectHierarchyChange: unknown;
  readonly onOpenArchive: unknown;
  readonly onLayoutModeChange: unknown;
}
