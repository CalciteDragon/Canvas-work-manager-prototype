import { randomBytes } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { HostedHostConfig } from '../config.ts';
import { authorizationUrl, createPkce, exchangeCode, type SignInUser } from './authkit.ts';
import type { OwnerBinding } from './owner-binding.ts';
import { SESSION_COOKIE, SESSION_MS, clearCookie, cookieAttributes, readCookies, sealValue, sessionCookie, unsealValue } from './session.ts';

/**
 * `/auth/*` (Slice 87): the hosted owner's browser sign-in through WorkOS AuthKit.
 *
 * - `GET /auth/sign-in` waits for a click. A live AuthKit session could otherwise sign the
 *   owner straight back in after a workspace logout.
 * - `GET /auth/login` makes a state and a PKCE pair, keeps both in a short-lived signed cookie,
 *   and redirects to AuthKit.
 * - `GET /auth/callback` checks the state, exchanges the code server-side, and admits only a
 *   **verified** email on `CWM_OWNER_EMAILS`. That sign-in binds its WorkOS id as an owner (the
 *   `sub` an agent token for the same person carries) and gets the session cookie.
 * - `POST /auth/logout` clears the cookie, behind the same-origin check every hosted write has.
 */
export const LOGIN_COOKIE = 'cwm_login';
const LOGIN_TTL_MS = 10 * 60 * 1000;

interface LoginState {
  state: string;
  verifier: string;
  expiresAt: number;
}

const isLoginState = (value: unknown): value is LoginState =>
  typeof value === 'object' &&
  value !== null &&
  typeof (value as LoginState).state === 'string' &&
  typeof (value as LoginState).verifier === 'string' &&
  typeof (value as LoginState).expiresAt === 'number';

const page = (response: ServerResponse, status: number, title: string, body: string, headers: Record<string, string | string[]> = {}): void => {
  response.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...headers });
  response.end(
    `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">` +
      `<title>${title} · Canvas Work Manager</title>` +
      // The app's own theme isn't loaded here; follow the device's light or dark setting at least.
      `<style>:root{color-scheme:light dark}a{color:inherit}</style>` +
      `<body style="font-family: system-ui, sans-serif; max-width: 32rem; margin: 15vh auto; padding: 0 1.5rem; line-height: 1.5">` +
      `<h1 style="font-size: 1.4rem">${title}</h1>${body}</body></html>`,
  );
};

export interface AuthRouteDependencies {
  config: HostedHostConfig;
  owners: OwnerBinding;
  /** Overridable for tests; defaults to the WorkOS exchange. */
  exchange?: (code: string, verifier: string) => Promise<SignInUser>;
  /** Runs after an owner's sign-in binds, before the session cookie is set. */
  onOwnerSignIn?: (user: SignInUser) => Promise<void>;
  now?: () => number;
}

/** Same-origin for a cookie-carrying write: `Origin` must be present and be the public origin. */
export const isSameOrigin = (request: IncomingMessage, publicOrigin: string): boolean => request.headers.origin === publicOrigin;

export const createAuthRoutes = (dependencies: AuthRouteDependencies) => {
  const { config, owners } = dependencies;
  const now = () => dependencies.now?.() ?? Date.now();
  const exchange = dependencies.exchange ?? ((code: string, verifier: string) => exchangeCode(config, code, verifier));

  return async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const url = new URL(request.url ?? '/', config.publicOrigin);
    const method = request.method ?? 'GET';

    if (url.pathname === '/auth/sign-in' && method === 'GET') {
      page(response, 200, 'Canvas Work Manager', '<p>Sign in to open your workspace.</p><p><a href="/auth/login">Sign in</a></p>');
      return;
    }

    if (url.pathname === '/auth/login' && method === 'GET') {
      const pkce = createPkce();
      const state = randomBytes(24).toString('base64url');
      const login: LoginState = { state, verifier: pkce.verifier, expiresAt: now() + LOGIN_TTL_MS };
      response.writeHead(302, {
        location: authorizationUrl(config, state, pkce.challenge),
        'set-cookie': `${LOGIN_COOKIE}=${sealValue(config.cookieSecret, login)}; ${cookieAttributes(config.publicOrigin, LOGIN_TTL_MS / 1000)}`,
        'cache-control': 'no-store',
      });
      response.end();
      return;
    }

    if (url.pathname === '/auth/callback' && method === 'GET') {
      const login = unsealValue(config.cookieSecret, readCookies(request.headers).get(LOGIN_COOKIE));
      const clearLogin = clearCookie(LOGIN_COOKIE, config.publicOrigin);
      const code = url.searchParams.get('code');
      if (!isLoginState(login) || login.expiresAt <= now() || code === null || url.searchParams.get('state') !== login.state) {
        page(response, 400, 'Sign-in expired', '<p>That sign-in link is no longer valid.</p><p><a href="/auth/login">Sign in again</a></p>', {
          'set-cookie': clearLogin,
        });
        return;
      }

      let user: SignInUser;
      try {
        user = await exchange(code, login.verifier);
      } catch (error) {
        console.error(`prototype-host sign-in failed — ${error instanceof Error ? error.message : String(error)}`);
        page(response, 502, 'Couldn’t sign you in', '<p>The sign-in service didn’t answer. Try again in a moment.</p><p><a href="/auth/login">Sign in again</a></p>', {
          'set-cookie': clearLogin,
        });
        return;
      }

      // Only a verified address on the allowlist is the owner: an unverified sign-up that
      // borrowed the owner's email binds nothing and gets no session.
      if (!user.emailVerified || !config.ownerEmails.has(user.email)) {
        page(response, 403, 'This workspace is private', '<p>You’re signed in, but this workspace belongs to someone else.</p><p><a href="/auth/login">Sign in with another account</a></p>', {
          'set-cookie': clearLogin,
        });
        return;
      }

      await owners.bind(user.id, user.email);
      await dependencies.onOwnerSignIn?.(user);
      response.writeHead(302, {
        location: '/',
        'set-cookie': [clearLogin, sessionCookie(config.cookieSecret, config.publicOrigin, { sub: user.id, email: user.email, expiresAt: now() + SESSION_MS })],
        'cache-control': 'no-store',
      });
      response.end();
      return;
    }

    if (url.pathname === '/auth/signed-out' && method === 'GET') {
      page(response, 200, 'You’re signed out', '<p>You’re signed out of this workspace in this browser.</p><p><a href="/auth/login">Sign in again</a></p>');
      return;
    }

    if (url.pathname === '/auth/logout' && method === 'POST') {
      if (!isSameOrigin(request, config.publicOrigin)) {
        response.writeHead(403, { 'content-type': 'application/json' });
        response.end(JSON.stringify({ error: 'forbidden', message: 'cross-origin request refused' }));
        return;
      }
      response.writeHead(204, { 'set-cookie': clearCookie(SESSION_COOKIE, config.publicOrigin), 'cache-control': 'no-store' });
      response.end();
      return;
    }

    response.writeHead(404, { 'content-type': 'application/json' });
    response.end(JSON.stringify({ error: 'not_found' }));
  };
};
