/**
 * Slice 85.5 step 2: the Lab's stand-in for step 5's `CanvasMotion`, so the motion spec can be seen and its frame
 * strips captured before the product is built. A FLIP over keyed elements: read each one's box, apply the change
 * synchronously (a signal set and `detectChanges()`), then animate every element that moved from its old box to its
 * new one (translate, and width where the width changed). Durations and easing are the tokens, resolved through a
 * probe's computed `transition-duration` (a custom property computes to its unresolved text). Under
 * `prefers-reduced-motion: reduce` the change lands in one frame. A change that arrives while one runs measures the
 * boxes as they are on screen and cancels the running animations, so it continues from there.
 */
export type LabMotionSpeed = 'fast' | 'base' | 'slow';

const running = new WeakMap<Element, Animation>();

/** The token's duration in milliseconds, after the motion knob and the reduce cap. */
export function tokenDuration(speed: LabMotionSpeed): number {
  const probe = document.createElement('div');
  probe.style.transitionDuration = `var(--duration-${speed})`;
  document.body.append(probe);
  const value = getComputedStyle(probe).transitionDuration;
  probe.remove();
  const seconds = Number.parseFloat(value);
  return value.endsWith('ms') ? seconds : seconds * 1000;
}

export function tokenEasing(): string {
  return getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim() || 'ease-out';
}

export function reducedMotion(): boolean {
  return typeof matchMedia !== 'function' || matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** Animate the elements `selector` finds under `root` (keyed by `data-key`) across `change`. */
export function flip(root: HTMLElement | undefined, selector: string, change: () => void, speed: LabMotionSpeed): void {
  if (!root || reducedMotion() || typeof Element.prototype.animate !== 'function') { change(); return; }
  const before = new Map<string, DOMRect>();
  for (const element of root.querySelectorAll<HTMLElement>(selector)) before.set(element.dataset['key'] ?? '', element.getBoundingClientRect());
  for (const element of root.querySelectorAll<HTMLElement>(selector)) running.get(element)?.cancel();
  change();
  const duration = tokenDuration(speed);
  const easing = tokenEasing();
  for (const element of root.querySelectorAll<HTMLElement>(selector)) {
    const old = before.get(element.dataset['key'] ?? '');
    if (!old) continue;
    const now = element.getBoundingClientRect();
    const dx = old.left - now.left;
    const dy = old.top - now.top;
    const resized = Math.abs(old.width - now.width) > 0.5;
    if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5 && !resized) continue;
    const from: Keyframe = { transform: `translate(${dx}px, ${dy}px)` };
    const to: Keyframe = { transform: 'none' };
    if (resized) { from['width'] = `${old.width}px`; to['width'] = `${now.width}px`; }
    running.set(element, element.animate([from, to], { duration, easing }));
  }
}
