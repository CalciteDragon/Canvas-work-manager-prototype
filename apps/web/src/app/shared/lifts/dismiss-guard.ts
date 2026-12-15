/** The removal-settling window of section chrome (Slice 82.2), reused for a light dismiss's own click. */
const SETTLE_MS = 700;

/**
 * Slice 85.1 F1 (C85-W1-014, C85-W2-007): a tap that light-dismisses a `popover="auto"` lift never acts
 * beneath it. The browser closes the lift on the press outside it and then delivers the same gesture's
 * `click` to whatever is under the pointer; when the lift closes within 700 ms of a press outside it (and
 * outside any lift's opener, `[popovertarget]`, and outside the controls marked
 * `data-light-dismiss-passes`: the header's Undo and Redo and the development panel), the next `click`
 * anywhere is prevented and stopped once, unless the keyboard made it (`detail` 0, Slice 85.2 K1).
 * The guard lifts on the next press or after 700 ms. Escape, an item and the opener install nothing.
 * Returns the function that stops watching; a guard already armed still takes its one click.
 */
export function guardLightDismiss(lift: HTMLElement): () => void {
  let pressedOutsideAt = -Infinity;
  let disarm: (() => void) | null = null;

  const pressed = (event: Event) => {
    disarm?.();
    const target = event.target as Node | null;
    // Any lift's opener (its own toggles it; another's switches lifts in one press, as native popovers
    // do) and the controls marked `data-light-dismiss-passes` (the header's Undo and Redo, the
    // development panel) are aimed at, not beneath.
    const passes = target instanceof Element && target.closest('[popovertarget], [data-light-dismiss-passes]') !== null;
    pressedOutsideAt = target !== null && !lift.contains(target) && !passes ? Date.now() : -Infinity;
  };
  const toggling = (event: Event) => {
    if ((event as ToggleEvent).newState !== 'closed' || Date.now() - pressedOutsideAt > SETTLE_MS) return;
    pressedOutsideAt = -Infinity;
    disarm?.();
    // A keyboard activation's click (`detail` 0: Enter or Space on a focused button) goes through, and the
    // guard stays armed for the pointer's own click (Slice 85.2 K1).
    const swallow = (click: Event) => {
      if ((click as MouseEvent).detail === 0) return;
      click.preventDefault(); click.stopPropagation(); disarm?.();
    };
    const timer = setTimeout(() => disarm?.(), SETTLE_MS);
    document.addEventListener('click', swallow, true);
    disarm = () => { clearTimeout(timer); document.removeEventListener('click', swallow, true); disarm = null; };
  };

  document.addEventListener('pointerdown', pressed, true);
  lift.addEventListener('beforetoggle', toggling);
  // An armed guard outlives its lift: the lift's owner may be destroyed before the gesture's click.
  return () => {
    document.removeEventListener('pointerdown', pressed, true);
    lift.removeEventListener('beforetoggle', toggling);
  };
}
