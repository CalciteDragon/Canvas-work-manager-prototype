import { TestBed } from '@angular/core/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { testIdentity } from '../core/gateway/testing/shell-test-providers';
import { HostedIdentityProvider } from './hosted-identity-provider';
import { SIGN_IN } from './sign-in';

describe('HostedIdentityProvider (Slice 87)', () => {
  afterEach(() => vi.unstubAllGlobals());

  const setup = (response: () => Response) => {
    const fetchMock = vi.fn(async () => response());
    vi.stubGlobal('fetch', fetchMock);
    const signIn = vi.fn();
    TestBed.configureTestingModule({ providers: [HostedIdentityProvider, { provide: SIGN_IN, useValue: signIn }] });
    return { provider: TestBed.inject(HostedIdentityProvider), signIn, fetchMock };
  };

  it('reads /api/me on the same origin, with no persona header', async () => {
    const { provider, fetchMock } = setup(() => new Response(JSON.stringify(testIdentity()), { status: 200 }));
    await expect(provider.getCurrentIdentity()).resolves.toEqual(testIdentity());
    expect(fetchMock).toHaveBeenCalledWith('/api/me', { credentials: 'same-origin' });
  });

  it('sends the browser to sign-in on a 401', async () => {
    const { provider, signIn } = setup(() => new Response(JSON.stringify({ error: 'unauthorized', message: 'sign in' }), { status: 401 }));
    await expect(provider.getCurrentIdentity()).rejects.toMatchObject({ code: 'unauthorized' });
    expect(signIn).toHaveBeenCalledTimes(1);
  });
});
