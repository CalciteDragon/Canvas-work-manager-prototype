/**
 * Slice 85.5, design review round 3d (WCAG 2.4.3): a narrow card folds its tools into the Section button with a container
 * query, so the control that should take focus back after a rename, a width change or a move can be in the DOM but not
 * show, and `focus()` on it does nothing. These pick the control that shows.
 */

/** Whether an element shows (`checkVisibility()`); taken as shown where the browser cannot say. */
export function shows(element: Element): boolean {
  const check = (element as Element & { checkVisibility?: () => boolean }).checkVisibility;
  return typeof check === 'function' ? check.call(element) : true;
}

/** Whether an element has keyboard focus (`:focus-visible`); `false` where the browser cannot say (jsdom). */
export function focusVisible(element: Element): boolean {
  try { return element.matches(':focus-visible'); } catch { return false; }
}

/** Focuses the first of `selector`'s matches under `root`, in document order, that shows; returns it, or `null`. */
export function focusFirstShown(root: ParentNode, selector: string): HTMLElement | null {
  const target = [...root.querySelectorAll<HTMLElement>(selector)].find(shows) ?? null;
  target?.focus();
  return target;
}

/** A card's tools anchor after a rename: the Rename tool, or the Section button where the tools fold. */
export const RENAME_ANCHOR = '[data-section-title-edit], [data-section-menu-open]';
/** After a width change: the Width tool, or the Section button where the tools fold (or on touch). */
export const WIDTH_ANCHOR = '[data-section-width], [data-shortcut-width], [data-section-menu-open]';
/** After a grip's move: the grip, or the Section button where there is none (touch). */
export const MOVE_ANCHOR = '[data-section-drag-handle], [data-shortcut-drag-handle], [data-section-menu-open]';
