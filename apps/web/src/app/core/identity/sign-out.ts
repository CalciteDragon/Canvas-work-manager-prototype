import { InjectionToken } from '@angular/core';

/**
 * Signs this browser out, in a build that has sign-in (Slice 87's hosted build). `null` where
 * there is nothing to sign out of: the local prototype picks a persona instead. Settings shows
 * Sign out only when a composition root provides one, so no feature asks which build it is in.
 *
 * Resolves once the browser is leaving for a signed-out page; rejects when the sign-out failed.
 */
export type SignOut = () => Promise<void>;

export const SIGN_OUT = new InjectionToken<SignOut | null>('SIGN_OUT', {
  providedIn: 'root',
  factory: () => null,
});
