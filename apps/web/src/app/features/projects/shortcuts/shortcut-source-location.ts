import type { ProjectPageKind } from '@cwm/contracts';

/**
 * A source page's label in shortcut wording, or `null` for a root's first page, which its project
 * names (82.3 R2.2; the decision "a root's first page is named by its project").
 * A workstream's page is its "Work canvas"; another root page is its kind's name.
 */
export const shortcutPageLabel = (kind: ProjectPageKind): string | null =>
  kind === 'home' ? null : kind === 'work' ? 'Work canvas' : kind.charAt(0).toUpperCase() + kind.slice(1);

/**
 * Where a shortcut's source lives, as the frame's source line and the picker's groups say it: the
 * path alone on a root's first page (the path already ends with the project), "path · Page" otherwise.
 */
export const shortcutSourceLocation = (breadcrumb: readonly string[], pageKind: ProjectPageKind): string => {
  const path = breadcrumb.join(' / ');
  const page = shortcutPageLabel(pageKind);
  return page === null ? path : `${path} · ${page}`;
};
