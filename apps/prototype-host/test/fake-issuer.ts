import { createHash, randomUUID } from 'node:crypto';
import { createServer, type IncomingMessage, type Server, type ServerResponse } from 'node:http';
import type { AddressInfo } from 'node:net';
import { SignJWT, exportJWK, generateKeyPair, type JWK } from 'jose';

/**
 * A stand-in for WorkOS AuthKit, for the hosted suites and the hosted e2e run (Slice 87).
 * Never imported by `main.ts`.
 *
 * It serves both halves the host talks to:
 * - the **OAuth authorization server** an MCP client discovers (RFC 8414 metadata with CIMD
 *   and S256, `/oauth2/authorize`, `/oauth2/token`, `/oauth2/jwks`), issuing AuthKit-shaped
 *   access tokens whose `aud` is the requested `resource`;
 * - the **user-management** endpoints the browser sign-in uses (`/user_management/authorize`
 *   with a tiny email form, `/user_management/authenticate`).
 *
 * A user's id is derived from the email, so the same person gets the same `sub` in both
 * halves, as with the real thing. An email that starts with `unverified` comes back with
 * `email_verified: false`.
 */
export interface FakeIssuer {
  readonly url: string;
  /** Mints an access token as AuthKit would, for unit tests that skip the flow. */
  mint(claims: { sub: string; aud: string | string[]; expiresInSeconds?: number; iss?: string }): Promise<string>;
  userIdFor(email: string): string;
  close(): Promise<void>;
}

/** The scopes AuthKit advertises; anything else is `invalid_scope`, like a real AS would answer. */
const KNOWN_SCOPES = new Set(['openid', 'profile', 'email', 'offline_access']);

export const fakeUserId = (email: string): string =>
  `user_${createHash('sha256').update(email.trim().toLowerCase()).digest('hex').slice(0, 16)}`;

interface PendingCode {
  email: string;
  redirectUri: string;
  challenge: string | undefined;
  resource: string | undefined;
  clientId: string;
  /** The profile name AuthKit would return; defaults to one made from the email. */
  name?: string;
}

const titleCase = (word: string): string => word.charAt(0).toUpperCase() + word.slice(1);
/** `owner@example.com` → `Owner Example`, so tests can expect a stable profile name. */
const defaultName = (email: string): string => {
  const [local = '', domain = ''] = email.split('@');
  return [local, domain.split('.')[0] ?? ''].filter(Boolean).map(titleCase).join(' ');
};

const s256 = (verifier: string): string => createHash('sha256').update(verifier).digest('base64url');

const readForm = async (request: IncomingMessage): Promise<URLSearchParams> => {
  const chunks: Buffer[] = [];
  for await (const chunk of request) chunks.push(chunk as Buffer);
  const raw = Buffer.concat(chunks).toString('utf8');
  if ((request.headers['content-type'] ?? '').includes('application/json')) {
    const json = raw === '' ? {} : (JSON.parse(raw) as Record<string, string>);
    return new URLSearchParams(Object.entries(json).map(([k, v]): [string, string] => [k, String(v)]));
  }
  return new URLSearchParams(raw);
};

const send = (response: ServerResponse, status: number, body: unknown, headers: Record<string, string> = {}): void => {
  response.writeHead(status, { 'content-type': 'application/json', ...headers });
  response.end(JSON.stringify(body));
};

const escapeHtml = (value: string): string =>
  value.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);

export const startFakeIssuer = async (options: { port?: number; host?: string; defaultEmail?: string } = {}): Promise<FakeIssuer> => {
  const { privateKey, publicKey } = await generateKeyPair('RS256');
  const jwk: JWK = { ...(await exportJWK(publicKey)), kid: 'fake-1', alg: 'RS256', use: 'sig' };
  const codes = new Map<string, PendingCode>();
  let url = '';

  const mint: FakeIssuer['mint'] = async ({ sub, aud, expiresInSeconds = 3600, iss }) =>
    new SignJWT({ sid: randomUUID() })
      .setProtectedHeader({ alg: 'RS256', kid: 'fake-1', typ: 'at+jwt' })
      .setIssuer(iss ?? url)
      .setSubject(sub)
      .setAudience(aud)
      .setIssuedAt()
      .setExpirationTime(Math.floor(Date.now() / 1000) + expiresInSeconds)
      .sign(privateKey);

  const issueCode = (pending: PendingCode): string => {
    const code = randomUUID();
    codes.set(code, pending);
    return code;
  };

  const redirectWithCode = (response: ServerResponse, redirectUri: string, code: string, state: string | null): void => {
    const target = new URL(redirectUri);
    target.searchParams.set('code', code);
    if (state !== null) target.searchParams.set('state', state);
    response.writeHead(302, { location: target.toString() });
    response.end();
  };

  const handle = async (request: IncomingMessage, response: ServerResponse): Promise<void> => {
    const requestUrl = new URL(request.url ?? '/', url);
    const path = requestUrl.pathname;
    const q = requestUrl.searchParams;

    if (path === '/.well-known/oauth-authorization-server' || path === '/.well-known/openid-configuration') {
      return send(response, 200, {
        issuer: url,
        authorization_endpoint: `${url}/oauth2/authorize`,
        token_endpoint: `${url}/oauth2/token`,
        jwks_uri: `${url}/oauth2/jwks`,
        response_types_supported: ['code'],
        grant_types_supported: ['authorization_code', 'refresh_token'],
        code_challenge_methods_supported: ['S256'],
        token_endpoint_auth_methods_supported: ['none'],
        client_id_metadata_document_supported: true,
        scopes_supported: [...KNOWN_SCOPES],
      });
    }
    if (path === '/oauth2/jwks') return send(response, 200, { keys: [jwk] });

    // MCP clients: auto-approve as `login_hint` or the default user. A test drives this
    // endpoint itself, standing in for the person's consent click.
    if (path === '/oauth2/authorize' && request.method === 'GET') {
      const redirectUri = q.get('redirect_uri');
      const clientId = q.get('client_id');
      if (redirectUri === null || clientId === null) return send(response, 400, { error: 'invalid_request' });
      if (q.get('code_challenge_method') !== 'S256' || q.get('code_challenge') === null) {
        return send(response, 400, { error: 'invalid_request', error_description: 'PKCE S256 is required' });
      }
      const unknown = (q.get('scope') ?? '').split(' ').filter((scope) => scope !== '' && !KNOWN_SCOPES.has(scope));
      if (unknown.length > 0) return send(response, 400, { error: 'invalid_scope', error_description: unknown.join(' ') });
      const email = q.get('login_hint') ?? options.defaultEmail ?? 'owner@example.com';
      const code = issueCode({ email, redirectUri, challenge: q.get('code_challenge')!, resource: q.get('resource') ?? undefined, clientId });
      return redirectWithCode(response, redirectUri, code, q.get('state'));
    }

    if (path === '/oauth2/token' && request.method === 'POST') {
      const form = await readForm(request);
      if (form.get('grant_type') !== 'authorization_code') return send(response, 400, { error: 'unsupported_grant_type' });
      const pending = codes.get(form.get('code') ?? '');
      codes.delete(form.get('code') ?? '');
      if (pending === undefined) return send(response, 400, { error: 'invalid_grant' });
      if (pending.challenge === undefined || s256(form.get('code_verifier') ?? '') !== pending.challenge) {
        return send(response, 400, { error: 'invalid_grant', error_description: 'PKCE verification failed' });
      }
      if (form.get('redirect_uri') !== null && form.get('redirect_uri') !== pending.redirectUri) {
        return send(response, 400, { error: 'invalid_grant' });
      }
      const access_token = await mint({ sub: fakeUserId(pending.email), aud: pending.resource ?? pending.clientId });
      return send(response, 200, { access_token, token_type: 'Bearer', expires_in: 3600 });
    }

    // Browser sign-in: a form, so the e2e run types an email as a person would at AuthKit.
    if (path === '/user_management/authorize' && request.method === 'GET') {
      const fields = ['redirect_uri', 'state', 'code_challenge', 'client_id']
        .map((name) => `<input type="hidden" name="${name}" value="${escapeHtml(q.get(name) ?? '')}">`)
        .join('');
      response.writeHead(200, { 'content-type': 'text/html; charset=utf-8' });
      response.end(
        `<!doctype html><title>Fake AuthKit</title><form method="post" action="/user_management/login">${fields}` +
          `<label>Email <input name="email" type="email" autofocus></label><button type="submit">Sign in</button></form>`,
      );
      return;
    }
    if (path === '/user_management/login' && request.method === 'POST') {
      const form = await readForm(request);
      const code = issueCode({
        email: form.get('email') ?? '',
        redirectUri: form.get('redirect_uri') ?? '',
        challenge: form.get('code_challenge') || undefined,
        resource: undefined,
        clientId: form.get('client_id') ?? '',
        ...(form.get('name') ? { name: form.get('name')! } : {}),
      });
      return redirectWithCode(response, form.get('redirect_uri') ?? '', code, form.get('state'));
    }
    if (path === '/user_management/authenticate' && request.method === 'POST') {
      const form = await readForm(request);
      const pending = codes.get(form.get('code') ?? '');
      codes.delete(form.get('code') ?? '');
      if (pending === undefined || form.get('client_secret') === null || form.get('client_secret') === '') {
        return send(response, 400, { error: 'invalid_grant' });
      }
      if (pending.challenge !== undefined && s256(form.get('code_verifier') ?? '') !== pending.challenge) {
        return send(response, 400, { error: 'invalid_grant', error_description: 'PKCE verification failed' });
      }
      const email = pending.email.trim().toLowerCase();
      return send(response, 200, {
        user: {
          object: 'user',
          id: fakeUserId(email),
          email,
          email_verified: !email.startsWith('unverified'),
          first_name: (pending.name ?? defaultName(email)).split(' ')[0] ?? null,
          last_name: (pending.name ?? defaultName(email)).split(' ').slice(1).join(' ') || null,
        },
        access_token: 'fake-session-token',
      });
    }

    send(response, 404, { error: 'not_found' });
  };

  const server: Server = createServer((request, response) => {
    handle(request, response).catch((error: unknown) => send(response, 500, { error: String(error) }));
  });
  await new Promise<void>((resolve) => server.listen(options.port ?? 0, options.host ?? '127.0.0.1', resolve));
  url = `http://localhost:${(server.address() as AddressInfo).port}`;

  return {
    url,
    mint,
    userIdFor: fakeUserId,
    close: () =>
      new Promise((resolve, reject) => {
        server.close((error) => (error ? reject(error) : resolve()));
        server.closeAllConnections();
      }),
  };
};
