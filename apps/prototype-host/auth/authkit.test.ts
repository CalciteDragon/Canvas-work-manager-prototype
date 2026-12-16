import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AgentTokenError, createAgentTokenVerifier, exchangeCode, authorizationUrl, createPkce } from './authkit.ts';
import { startFakeIssuer, type FakeIssuer } from '../test/fake-issuer.ts';
import type { HostedHostConfig } from '../config.ts';

const AUD = 'https://calva.example.com/mcp/c/agent-1';
let issuer: FakeIssuer;

beforeAll(async () => {
  issuer = await startFakeIssuer();
});
afterAll(() => issuer.close());

describe('verifyAgentToken', () => {
  it('accepts a token from the issuer for exactly this connection, as a string or array aud', async () => {
    const verify = createAgentTokenVerifier(issuer.url);
    await expect(verify(await issuer.mint({ sub: 'user_1', aud: AUD }), AUD)).resolves.toEqual({ sub: 'user_1' });
    await expect(verify(await issuer.mint({ sub: 'user_1', aud: ['other', AUD] }), AUD)).resolves.toEqual({ sub: 'user_1' });
  });

  it.each([
    ['another connection', { aud: 'https://calva.example.com/mcp/c/agent-2' }],
    ['a trailing slash', { aud: `${AUD}/` }],
    ['another issuer', { iss: 'https://evil.example.com' }],
    ['an expired token', { expiresInSeconds: -60 }],
  ])('refuses %s', async (_label, overrides) => {
    const verify = createAgentTokenVerifier(issuer.url);
    const token = await issuer.mint({ sub: 'user_1', aud: AUD, ...overrides });
    await expect(verify(token, AUD)).rejects.toBeInstanceOf(AgentTokenError);
  });

  it('refuses a token signed by a key the issuer never published', async () => {
    const stranger = await startFakeIssuer();
    try {
      // Same issuer string, different key: only the signature can tell them apart.
      const token = await stranger.mint({ sub: 'user_1', aud: AUD, iss: issuer.url });
      await expect(createAgentTokenVerifier(issuer.url)(token, AUD)).rejects.toBeInstanceOf(AgentTokenError);
    } finally {
      await stranger.close();
    }
  });

  it('refuses garbage', async () => {
    await expect(createAgentTokenVerifier(issuer.url)('not-a-jwt', AUD)).rejects.toBeInstanceOf(AgentTokenError);
  });
});

describe('browser sign-in exchange', () => {
  const config = (): HostedHostConfig => ({
    mode: 'hosted',
    bindAddress: '127.0.0.1',
    publicOrigin: 'http://localhost:9999',
    authkitDomain: issuer.url,
    workosApiBaseUrl: issuer.url,
    workosClientId: 'client_test',
    workosApiKey: 'sk_test',
    cookieSecret: 'x'.repeat(32),
    ownerEmails: new Set(['owner@example.com']),
  });

  it('exchanges a code with PKCE for the verified user', async () => {
    const pkce = createPkce();
    const login = await fetch(`${issuer.url}/user_management/login`, {
      method: 'POST',
      body: new URLSearchParams({ email: 'Owner@Example.com', redirect_uri: 'http://localhost:9999/auth/callback', state: 's', code_challenge: pkce.challenge }),
      redirect: 'manual',
    });
    const code = new URL(login.headers.get('location')!).searchParams.get('code')!;
    await expect(exchangeCode(config(), code, pkce.verifier)).resolves.toEqual({
      id: issuer.userIdFor('owner@example.com'),
      email: 'owner@example.com',
      emailVerified: true,
      name: 'Owner Example',
    });
  });

  it('puts PKCE and the callback on the authorization URL', () => {
    const url = new URL(authorizationUrl(config(), 'state-1', 'challenge-1'));
    expect(url.pathname).toBe('/user_management/authorize');
    expect(Object.fromEntries(url.searchParams)).toMatchObject({
      redirect_uri: 'http://localhost:9999/auth/callback',
      state: 'state-1',
      code_challenge: 'challenge-1',
      code_challenge_method: 'S256',
      provider: 'authkit',
    });
  });
});
