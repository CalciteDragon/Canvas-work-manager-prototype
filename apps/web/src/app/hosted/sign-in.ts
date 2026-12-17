import { InjectionToken } from '@angular/core';

/**
 * Where the hosted app sends a browser with no session (Slice 87): the host's `/auth/sign-in`,
 * which waits for a click before starting AuthKit. A token so tests can watch the trip instead of taking it.
 */
export const SIGN_IN = new InjectionToken<() => void>('SIGN_IN', {
  providedIn: 'root',
  factory: () => () => window.location.replace('/auth/sign-in'),
});
