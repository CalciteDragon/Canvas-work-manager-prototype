import { Injectable, inject } from '@angular/core';
import { IdentitySchema, type Identity } from '@cwm/contracts';
import { GatewayError, toGatewayError, toUnreachableError } from '../core/gateway/gateway-error';
import type { IdentityProvider } from '../core/identity/identity-provider';
import { SIGN_IN } from './sign-in';

/**
 * §18's identity for the hosted app (Slice 87): `/api/me` on the same origin, carried by the
 * session cookie the browser already sends. There is no persona to pick. A 401 means no
 * session, so the browser goes to sign-in.
 *
 * Only a fulfilled identity is memoized, as `PrototypeIdentityProvider` does: a failed read
 * must not fail every later one.
 */
@Injectable()
export class HostedIdentityProvider implements IdentityProvider {
  private readonly signIn = inject(SIGN_IN);
  private pending: Promise<Identity> | null = null;

  getCurrentIdentity(): Promise<Identity> {
    this.pending ??= this.fetchIdentity().catch((error: unknown) => {
      this.pending = null;
      throw error;
    });
    return this.pending;
  }

  private async fetchIdentity(): Promise<Identity> {
    let response: Response;
    try {
      response = await fetch('/api/me', { credentials: 'same-origin' });
    } catch (error) {
      throw toUnreachableError(error);
    }
    if (response.status === 401) this.signIn();
    if (!response.ok) throw await toGatewayError(response, 'GET /api/me');

    const parsed = IdentitySchema.safeParse(await response.json().catch(() => undefined));
    if (!parsed.success) throw new GatewayError('invalid_response', 0, 'GET /api/me answered something that is not an Identity');
    return parsed.data;
  }
}
