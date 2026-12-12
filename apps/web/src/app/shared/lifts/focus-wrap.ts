/**
 * Slice 85.1 R1 (C85-W3-006): one tab-stop rule and one wrap for the lifts that keep focus inside
 * themselves with their own Tab handler (the section and workstream create dialogs, which are not
 * native modals, so nothing outside them is inert).
 */
const CANDIDATES = 'button, input, select, textarea, a[href], summary, [tabindex]';

/**
 * The container's Tab stops in document order: buttons, fields and links that are not disabled, a
 * `summary` that is its `details`' first summary, and any other `[tabindex]` that is not `-1`. Nothing
 * under `inert` or `hidden`, and nothing inside a closed `details` other than that details' own summary.
 */
export function tabStops(container: HTMLElement): HTMLElement[] {
  return [...container.querySelectorAll<HTMLElement>(CANDIDATES)].filter(isStop);
}

function isStop(element: HTMLElement): boolean {
  if (element.getAttribute('tabindex') === '-1') return false;
  if ((element as HTMLButtonElement).disabled) return false;
  if (element.closest('[inert], [hidden]')) return false;
  // Step 7 review: a control hidden by CSS (a closed manual popover's button) is no stop either.
  if (typeof element.checkVisibility === 'function' && !element.checkVisibility()) return false;
  if (element.tagName === 'SUMMARY') {
    const details = element.parentElement;
    if (details?.tagName !== 'DETAILS' || details.querySelector(':scope > summary') !== element) return false;
  } else if (!(element.matches('button, input, select, textarea, a[href]') || element.hasAttribute('tabindex'))) {
    return false;
  }
  for (let details = element.closest('details:not([open])'); details; details = details.parentElement?.closest('details:not([open])') ?? null) {
    if (!(element.tagName === 'SUMMARY' && element.parentElement === details)) return false;
  }
  return true;
}

/** Whether `b` comes after `a` in document order (a descendant comes after its ancestor). */
const after = (a: Node, b: Node) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING) !== 0;

/**
 * Keeps Tab inside `container`. On a stop it acts only at the ends: Tab on the last stop and
 * Shift+Tab on the first wrap, and any other Tab is left to the browser. Anywhere else inside the
 * container (the container itself, a `tabindex="-1"` heading, a preview's content) it moves focus by
 * document position: Tab to the next stop, else the first; Shift+Tab to the previous, else the last.
 * With no stops it keeps the container focused.
 */
export function wrapTab(container: HTMLElement, event: KeyboardEvent): void {
  if (event.key !== 'Tab') return;
  const stops = tabStops(container);
  const active = document.activeElement as HTMLElement | null;
  if (stops.length === 0) {
    event.preventDefault();
    container.focus();
    return;
  }
  const first = stops[0]!;
  const last = stops.at(-1)!;
  const index = active ? stops.indexOf(active) : -1;
  if (index !== -1) {
    if (event.shiftKey && index === 0) { event.preventDefault(); last.focus(); }
    else if (!event.shiftKey && index === stops.length - 1) { event.preventDefault(); first.focus(); }
    return;
  }
  event.preventDefault();
  const from = active && container.contains(active) ? active : container;
  const target = event.shiftKey
    ? [...stops].reverse().find((stop) => after(stop, from)) ?? last
    : stops.find((stop) => after(from, stop)) ?? first;
  target.focus();
}
