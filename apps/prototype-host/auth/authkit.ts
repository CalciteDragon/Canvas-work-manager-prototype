import { createHash, randomBytes } from 'node:crypto';
import { createRemoteJWKSet, errors as joseErrors, jwtVerify, type JWTVerifyGetKey } from 'jose';
import type { HostedHostConfig } from '../config.ts';

/**
 * The WorkOS AuthKit edge (Slice 87). Two jobs, and nothing else in the host speaks to WorkOS:
 *
 * - **Agent tokens.** `verifyAgentToken` checks an MCP access token: the signature against the
 *   AuthKit domain's JWKS, `iss`, an exact `aud`, and `exp`. `jose`'s remote key set caches the
 *   keys and refetches when a token names a `kid` it has not seen, so a key rotation needs no
 *   restart.
 * - **Browser sign-in.** `authorizationUrl` and `exchangeCode` run WorkOS user management's
 *   authorization-code flow with PKCE, server-side, with the API key never leaving the host.
 */
export interface VerifiedAgentToken {
  readonly sub: string;
}

/** Every refusal is one error: the caller answers one 401 whatever the cause (§51). */
export class AgentTokenError extends Error {
  constructor(message = 'the access token is not valid for this connection') {
    super(message);
    this.name = 'AgentTokenError';
  }
}

export type AgentTokenVerifier = (token: string, expectedAudience: string) => Promise<VerifiedAgentToken>;

export const createAgentTokenVerifier = (
  issuer: string,
  keys: JWTVerifyGetKey = createRemoteJWKSet(new URL(`${issuer}/oauth2/jwks`)),
): AgentTokenVerifier => async (token, expectedAudience) => {
  try {
    // `audience` accepts a string `aud` or an array that contains it; the match is exact.
    const { payload } = await jwtVerify(token, keys, { issuer, audience: expectedAudience, algorithms: ['RS256'], requiredClaims: ['exp', 'sub'] });
    if (typeof payload.sub !== 'string' || payload.sub === '') throw new AgentTokenError();
    return { sub: payload.sub };
  } catch (error) {
    if (error instanceof AgentTokenError) throw error;
    if (error instanceof joseErrors.JOSEError) throw new AgentTokenError();
    throw error;
  }
};

export interface SignInUser {
  readonly id: string;
  readonly email: string;
  readonly emailVerified: boolean;
  /** The profile's first and last name, when the person gave one. */
  readonly name?: string;
}

export interface PkcePair {
  readonly verifier: string;
  readonly challenge: string;
}

export const createPkce = (): PkcePair => {
  const verifier = randomBytes(32).toString('base64url');
  return { verifier, challenge: createHash('sha256').update(verifier).digest('base64url') };
};

export const callbackUrl = (config: HostedHostConfig): string => `${config.publicOrigin}/auth/callback`;

export const authorizationUrl = (config: HostedHostConfig, state: string, challenge: string): string => {
  const url = new URL('/user_management/authorize', config.workosApiBaseUrl);
  url.search = new URLSearchParams({
    client_id: config.workosClientId,
    redirect_uri: callbackUrl(config),
    response_type: 'code',
    provider: 'authkit',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
  }).toString();
  return url.toString();
};

export class SignInExchangeError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'SignInExchangeError';
  }
}

export const exchangeCode = async (
  config: HostedHostConfig,
  code: string,
  verifier: string,
  fetchImpl: typeof fetch = fetch,
): Promise<SignInUser> => {
  const response = await fetchImpl(new URL('/user_management/authenticate', config.workosApiBaseUrl), {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      client_id: config.workosClientId,
      client_secret: config.workosApiKey,
      grant_type: 'authorization_code',
      code,
      code_verifier: verifier,
    }),
    signal: AbortSignal.timeout(10_000),
  });
  if (!response.ok) throw new SignInExchangeError(`WorkOS refused the sign-in code (${response.status})`);
  const body = (await response.json()) as {
    user?: { id?: unknown; email?: unknown; email_verified?: unknown; first_name?: unknown; last_name?: unknown };
  };
  const user = body.user;
  if (typeof user?.id !== 'string' || typeof user.email !== 'string') {
    throw new SignInExchangeError('WorkOS answered the sign-in without a user');
  }
  const name = [user.first_name, user.last_name].filter((part): part is string => typeof part === 'string' && part.trim() !== '').join(' ').trim();
  return { id: user.id, email: user.email.trim().toLowerCase(), emailVerified: user.email_verified === true, ...(name === '' ? {} : { name }) };
};
