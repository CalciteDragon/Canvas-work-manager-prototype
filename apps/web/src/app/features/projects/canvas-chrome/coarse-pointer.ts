import { DestroyRef, inject, signal, type Signal } from '@angular/core';

/** The app's touch query: the one the section chrome's CSS uses (Slice 82.2 R1). */
export const COARSE_POINTER_QUERY = '(hover: none), (any-pointer: coarse)';

/**
 * Slice 85.1 R8: whether the touch query matches, kept current. Call it in an injection context.
 * `false` where there is no `matchMedia` (jsdom), so a fine pointer's chrome is the default.
 */
export function coarsePointer(): Signal<boolean> {
  return mediaMatches(COARSE_POINTER_QUERY);
}

/** Whether a media query matches, kept current; `false` where there is no `matchMedia` (jsdom). Injection context. */
export function mediaMatches(media: string): Signal<boolean> {
  const matches = signal(false);
  const query = globalThis.matchMedia?.(media);
  if (query !== undefined) {
    matches.set(query.matches);
    const change = (event: { matches: boolean }): void => matches.set(event.matches);
    query.addEventListener?.('change', change);
    inject(DestroyRef).onDestroy(() => query.removeEventListener?.('change', change));
  }
  return matches.asReadonly();
}
