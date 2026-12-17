import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import type { Server } from 'node:http';
import type { AddressInfo } from 'node:net';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { AgentConnectionSetupSchema, type AgentConnectionSetup } from '@cwm/contracts';
import { Client } from '@modelcontextprotocol/client';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { afterEach, beforeAll, afterAll, describe, expect, it } from 'vitest';
import { createApi, toolRegistryFor } from './api/services.ts';
import { createAgentTokenVerifier } from './auth/authkit.ts';
import { loadOwnerBinding, ownerBindingPath } from './auth/owner-binding.ts';
import { SESSION_COOKIE, sealValue } from './auth/session.ts';
import type { HostedHostConfig } from './config.ts';
import { HOSTED_FIRST_BOOT, buildHostedHost } from './hosted-host.ts';
import { start, stop } from './main.ts';
import { loadPersistence } from './persistence/store.ts';
import { startFakeIssuer, type FakeIssuer } from './test/fake-issuer.ts';

/**
 * Slice 87's hosted host, end to end over real HTTP: the composition `main.ts` starts when
 * `CWM_MODE=hosted`, against the fake AuthKit. Each case gets a fresh data file seeded
 * owner-only, as a hosted first boot writes it.
 */
const OWNER = 'owner@example.com';
const SECRET = 's'.repeat(32);
let issuer: FakeIssuer;
const cleanups: (() => Promise<void>)[] = [];

beforeAll(async () => {
  issuer = await startFakeIssuer();
});
afterAll(() => issuer.close());
afterEach(async () => {
  for (const cleanup of cleanups.splice(0).reverse()) await cleanup();
});

interface Rig {
  origin: string;
  config: HostedHostConfig;
  dataPath: string;
  cookie(options?: { sub?: string; expiresAt?: number }): string;
  request(path: string, init?: RequestInit & { cookie?: string | null }): Promise<Response>;
  createConnection(permissions?: string[]): Promise<AgentConnectionSetup>;
  /** Every `/api` route the hosted host mounts, as `METHOD /path`. */
  apiRoutes: string[];
  tokenFor(setup: AgentConnectionSetup, sub?: string): Promise<string>;
}

const startRig = async (options: { bindOwner?: boolean; ownerEmails?: string[] } = {}): Promise<Rig> => {
  const directory = await mkdtemp(join(tmpdir(), 'cwm-hosted-'));
  cleanups.push(() => rm(directory, { recursive: true, force: true }));
  const webRoot = join(directory, 'web');
  await mkdir(join(webRoot, 'assets'), { recursive: true });
  await writeFile(join(webRoot, 'index.html'), '<!doctype html><title>app</title><app-root></app-root>');
  await writeFile(join(webRoot, 'main-ABCDEF12.js'), 'console.log(1)');
  await writeFile(join(directory, 'secret.txt'), 'outside the web root');

  const dataPath = join(directory, 'data.json');
  const persistence = await loadPersistence(dataPath, HOSTED_FIRST_BOOT);
  const api = createApi(persistence, { localAgentTokens: false });
  const ownerEmails = new Set(options.ownerEmails ?? [OWNER]);
  const owners = await loadOwnerBinding(ownerBindingPath(dataPath), ownerEmails);
  if (options.bindOwner !== false) await owners.bind(issuer.userIdFor(OWNER), OWNER);

  const port = await freePort();
  const config: HostedHostConfig = {
    mode: 'hosted',
    bindAddress: '127.0.0.1',
    publicOrigin: `http://localhost:${port}`,
    authkitDomain: issuer.url,
    workosApiBaseUrl: issuer.url,
    workosClientId: 'client_test',
    workosApiKey: 'sk_test',
    cookieSecret: SECRET,
    ownerEmails,
  };

  const parts = buildHostedHost({
    config,
    persistence,
    api,
    registry: toolRegistryFor(api),
    owners,
    webRoot,
    verify: (token, aud) => createAgentTokenVerifier(issuer.url)(token, aud),
  });
  const server: Server = await start(port, parts.routes, parts.rawRoutes, { bindAddress: '127.0.0.1', options: parts.options });
  cleanups.push(async () => {
    await parts.close();
    await stop(server);
  });

  let named = 0;
  const cookie: Rig['cookie'] = ({ sub = issuer.userIdFor(OWNER), expiresAt = Date.now() + 60_000 } = {}) =>
    `${SESSION_COOKIE}=${sealValue(SECRET, { sub, email: OWNER, expiresAt })}`;

  const request: Rig['request'] = (path, init = {}) => {
    const headers = new Headers(init.headers);
    const sessionCookie = init.cookie === undefined ? cookie() : init.cookie;
    if (sessionCookie !== null) headers.set('cookie', sessionCookie);
    if (init.method !== undefined && init.method !== 'GET' && !headers.has('origin')) headers.set('origin', config.publicOrigin);
    return fetch(`${config.publicOrigin}${path}`, { ...init, headers, redirect: 'manual' });
  };

  return {
    origin: config.publicOrigin,
    config,
    dataPath,
    cookie,
    request,
    apiRoutes: Object.keys(parts.routes).filter((key) => key.split(' ')[1]!.startsWith('/api/')),
    createConnection: async (permissions = ['projects.read', 'tasks.read', 'tasks.write']) => {
      named += 1;
      const response = await request('/api/agent-connections', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: `Claude ${named}`, permissions }),
      });
      expect(response.status).toBe(201);
      return AgentConnectionSetupSchema.parse(await response.json());
    },
    tokenFor: (setup, sub = issuer.userIdFor(OWNER)) => issuer.mint({ sub, aud: setup.mcpUrl }),
  };
};

const freePort = async (): Promise<number> => {
  const { createServer } = await import('node:net');
  return new Promise((resolve, reject) => {
    const probe = createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const { port } = probe.address() as AddressInfo;
      probe.close(() => resolve(port));
    });
  });
};

const mcpCall = (_rig: Rig, setup: AgentConnectionSetup, token: string | null, body: unknown = { jsonrpc: '2.0', id: 1, method: 'tools/list' }) =>
  fetch(setup.mcpUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      accept: 'application/json, text/event-stream',
      'mcp-protocol-version': '2026-07-28',
      ...(token === null ? {} : { authorization: `Bearer ${token}` }),
    },
    body: JSON.stringify(body),
  });

/** Drives the browser sign-in as a person would: /auth/login → AuthKit's form → /auth/callback. */
const signIn = async (rig: Rig, email: string, tamper: { state?: string; name?: string } = {}) => {
  const login = await rig.request('/auth/login', { cookie: null });
  expect(login.status).toBe(302);
  const loginCookie = login.headers.get('set-cookie')!.split(';')[0]!;
  const authorize = new URL(login.headers.get('location')!);
  expect(authorize.origin).toBe(issuer.url);
  const form = new URLSearchParams({
    email,
    redirect_uri: authorize.searchParams.get('redirect_uri')!,
    state: tamper.state ?? authorize.searchParams.get('state')!,
    code_challenge: authorize.searchParams.get('code_challenge')!,
    client_id: authorize.searchParams.get('client_id')!,
    ...(tamper.name === undefined ? {} : { name: tamper.name }),
  });
  const back = await fetch(`${issuer.url}/user_management/login`, { method: 'POST', body: form, redirect: 'manual' });
  const callback = new URL(back.headers.get('location')!);
  expect(callback.origin + callback.pathname).toBe(`${rig.origin}/auth/callback`);
  return rig.request(callback.pathname + callback.search, { cookie: loginCookie });
};

describe('browser sign-in (Slice 87)', () => {
  it('signs the owner in, binds their WorkOS id, and the session works', async () => {
    const rig = await startRig({ bindOwner: false });
    const done = await signIn(rig, 'Owner@Example.com');
    expect(done.status).toBe(302);
    expect(done.headers.get('location')).toBe('/');
    const session = done.headers.getSetCookie().find((cookie) => cookie.startsWith(`${SESSION_COOKIE}=`))!;
    expect(session).toMatch(/HttpOnly/);
    expect(session).toMatch(/SameSite=Lax/);
    expect(session).toMatch(/Max-Age=2592000/);
    expect((await rig.request('/api/me', { cookie: session.split(';')[0]! })).status).toBe(200);
    expect(JSON.parse(await readFile(ownerBindingPath(rig.dataPath), 'utf8')).owners).toEqual([{ sub: issuer.userIdFor(OWNER), email: OWNER }]);
  });

  it('names the owner from their sign-in instead of the sample persona, and leaves a chosen name alone', async () => {
    const rig = await startRig({ bindOwner: false });
    const done = await signIn(rig, OWNER);
    const cookie = done.headers.getSetCookie().find((c) => c.startsWith(`${SESSION_COOKIE}=`))!.split(';')[0]!;
    const me = (await (await rig.request('/api/me', { cookie })).json()) as { user: { name: string } };
    expect(me.user.name).toBe('Owner Example');
    expect(JSON.parse(await readFile(rig.dataPath, 'utf8')).users[0].name).toBe('Owner Example');

    // Signing in again with a different profile name keeps the name the workspace already has.
    await signIn(rig, OWNER, { name: 'Someone Else' });
    expect(JSON.parse(await readFile(rig.dataPath, 'utf8')).users[0].name).toBe('Owner Example');
  });

  it('waits for an explicit sign-in before sending an anonymous browser to AuthKit', async () => {
    const rig = await startRig();
    const response = await rig.request('/auth/sign-in', { cookie: null });
    expect(response.status).toBe(200);
    expect(response.headers.has('location')).toBe(false);
    expect(response.headers.has('set-cookie')).toBe(false);
    expect(await response.text()).toContain('href="/auth/login">Sign in</a>');
  });

  it('answers a signed-out page that offers to sign in again', async () => {
    const rig = await startRig();
    const response = await rig.request('/auth/signed-out', { cookie: null });
    expect(response.status).toBe(200);
    const html = await response.text();
    expect(html).toContain('You’re signed out');
    expect(html).toContain('href="/auth/login"');
  });

  it('gives a non-owner the private page and no session', async () => {
    const rig = await startRig({ bindOwner: false });
    const done = await signIn(rig, 'someone@example.com');
    expect(done.status).toBe(403);
    const html = await done.text();
    expect(html).toContain('This workspace is private');
    // A way back, for someone who signed in with the wrong account.
    expect(html).toContain('href="/auth/login"');
    expect(done.headers.getSetCookie().some((cookie) => cookie.startsWith(`${SESSION_COOKIE}=`))).toBe(false);
  });

  it('binds nothing for an unverified sign-up that uses an allowlisted address', async () => {
    const rig = await startRig({ bindOwner: false });
    (rig.config.ownerEmails as Set<string>).add('unverified-owner@example.com');
    const done = await signIn(rig, 'unverified-owner@example.com');
    expect(done.status).toBe(403);
    await expect(readFile(ownerBindingPath(rig.dataPath), 'utf8')).rejects.toThrow();
  });

  it('refuses a callback whose state does not match', async () => {
    const rig = await startRig({ bindOwner: false });
    const done = await signIn(rig, OWNER, { state: 'forged' });
    expect(done.status).toBe(400);
    expect(done.headers.getSetCookie().some((cookie) => cookie.startsWith(`${SESSION_COOKIE}=`))).toBe(false);
  });

  it('logs out with a same-origin POST', async () => {
    const rig = await startRig();
    const out = await rig.request('/auth/logout', { method: 'POST' });
    expect(out.status).toBe(204);
    expect(out.headers.get('set-cookie')).toMatch(new RegExp(`^${SESSION_COOKIE}=; .*Max-Age=0`));
  });
});

describe('hosted identity: only the session cookie (Slice 87)', () => {
  it('answers /api/me for a session and 401 without one, whatever else the request carries', async () => {
    const rig = await startRig();
    expect((await rig.request('/api/me')).status).toBe(200);
    expect((await rig.request('/api/me', { cookie: null })).status).toBe(401);
    expect((await rig.request('/api/me', { cookie: null, headers: { 'x-prototype-user': 'user-demo' } })).status).toBe(401);
    expect((await rig.request('/api/me', { cookie: null, headers: { authorization: 'Bearer prototype-user-a-readwrite' } })).status).toBe(401);
  });

  it('refuses tampered, expired and unbound sessions', async () => {
    const rig = await startRig();
    const tampered = `${rig.cookie().slice(0, -2)}xx`;
    expect((await rig.request('/api/me', { cookie: tampered })).status).toBe(401);
    expect((await rig.request('/api/me', { cookie: rig.cookie({ expiresAt: Date.now() - 1 }) })).status).toBe(401);
    expect((await rig.request('/api/me', { cookie: rig.cookie({ sub: 'user_stranger' }) })).status).toBe(401);
  });

  it('stops honouring an owner whose email leaves CWM_OWNER_EMAILS', async () => {
    // Bound on an earlier sign-in, then the email is taken off the allowlist and the host restarts.
    const rig = await startRig({ ownerEmails: ['someone-else@example.com'] });
    expect((await rig.request('/api/me')).status).toBe(401);
    // Agents ask the same binding, so their tokens stop too.
    const binding = await loadOwnerBinding(ownerBindingPath(rig.dataPath), new Set(['someone-else@example.com']));
    expect(binding.has(issuer.userIdFor(OWNER))).toBe(false);
    expect((await loadOwnerBinding(ownerBindingPath(rig.dataPath), new Set([OWNER]))).has(issuer.userIdFor(OWNER))).toBe(true);
  });

  it('acts as the owner even when a session request names another persona or a fixture token', async () => {
    const rig = await startRig();
    const me = await rig.request('/api/me', { headers: { 'x-prototype-user': 'user-alex', authorization: 'Bearer prototype-user-a-readwrite' } });
    expect(((await me.json()) as { user: { id: string } }).user.id).toBe('user-demo');
  });

  it('answers every /api route with 401 when there is no session', async () => {
    const rig = await startRig();
    // The whole route table, so a route added later can't slip through.
    expect(rig.apiRoutes.length).toBeGreaterThan(40);
    for (const key of rig.apiRoutes) {
      const [method, pattern] = key.split(' ') as [string, string];
      const path = pattern.replace(/:[^/]+/g, 'x');
      const response = await rig.request(path, { method, cookie: null, headers: { 'content-type': 'application/json' }, body: method === 'GET' ? undefined : '{}' });
      expect([path, response.status]).toEqual([path, 401]);
    }
  });

  it('refuses a cookie-carrying write from another origin, or with no origin at all', async () => {
    const rig = await startRig();
    const body = JSON.stringify({ name: 'Evil' });
    for (const origin of ['https://evil.example.com', undefined]) {
      const headers: Record<string, string> = { 'content-type': 'application/json', cookie: rig.cookie() };
      if (origin !== undefined) headers['origin'] = origin;
      const response = await fetch(`${rig.origin}/api/projects`, { method: 'POST', headers, body });
      expect(response.status).toBe(403);
    }
    expect((await fetch(`${rig.origin}/auth/logout`, { method: 'POST', headers: { cookie: rig.cookie() } })).status).toBe(403);
  });

  it('sends no CORS headers at all', async () => {
    const rig = await startRig();
    const response = await rig.request('/api/me', { headers: { origin: 'http://localhost:4200' } });
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('hosted surface: no local rig, no local credentials (Slice 87)', () => {
  it('has no /prototype rig routes and no plain /mcp, but keeps health', async () => {
    const rig = await startRig();
    expect((await rig.request('/prototype/health')).status).toBe(200);
    for (const path of ['/prototype/state', '/prototype/seed', '/prototype/reset', '/prototype/clock', '/prototype/notes', '/prototype/ai-provider']) {
      const response = await rig.request(path, { method: path === '/prototype/state' ? 'GET' : 'POST', body: path === '/prototype/state' ? undefined : '{}' });
      expect([path, response.status]).toEqual([path, 404]);
      expect(response.headers.get('content-type')).toMatch(/json/);
    }
    expect((await rig.request('/mcp', { method: 'POST', body: '{}' })).status).toBe(404);
  });

  it('answers a fixture or derived prototype token on a connection address with 401', async () => {
    const rig = await startRig();
    const setup = await rig.createConnection();
    for (const token of ['prototype-user-a-readwrite', `prototype-${setup.connection.id}`]) {
      expect((await mcpCall(rig, setup, token)).status).toBe(401);
    }
  });

  it('starts the first boot as an empty workspace for the owner only: no sample projects, tasks or connections', async () => {
    const rig = await startRig();
    const document = JSON.parse(await readFile(rig.dataPath, 'utf8'));
    expect(document.users.map(({ id }: { id: string }) => id)).toEqual(['user-demo']);
    expect(document.workspaces).toHaveLength(1);
    expect(document.projects).toEqual([]);
    expect(document.tasks).toEqual([]);
    expect(document.agentConnections).toEqual([]);
  });
});

describe('static web app (Slice 87)', () => {
  it('serves files, falls back to index.html for app routes, and never escapes the web root', async () => {
    const rig = await startRig();
    const deep = await rig.request('/projects/abc/todos', { cookie: null });
    expect(deep.status).toBe(200);
    expect(deep.headers.get('cache-control')).toBe('no-cache');
    expect(await deep.text()).toContain('<app-root>');

    const hashed = await rig.request('/main-ABCDEF12.js', { cookie: null });
    expect(hashed.headers.get('cache-control')).toContain('immutable');
    expect(hashed.headers.get('content-type')).toContain('javascript');

    for (const path of ['/../secret.txt', '/%2e%2e/secret.txt', '/assets/%2e%2e/%2e%2e/secret.txt']) {
      const response = await fetch(`${rig.origin}${path}`);
      expect(await response.text()).not.toContain('outside the web root');
    }
  });

  it('never answers a reserved path with the app page', async () => {
    const rig = await startRig();
    for (const path of ['/api/nope', '/prototype/state', '/auth/nope', '/.well-known/nope', '/prototype', '/auth', '/.well-known', '/mcp/c']) {
      const response = await rig.request(path);
      expect([path, response.status]).toEqual([path, 404]);
      expect(await response.text()).not.toContain('<app-root>');
    }
  });
});

describe('agents over OAuth at their own address (Slice 87)', () => {
  it('answers a connection setup with its /mcp/c address and oauth, never a token', async () => {
    const rig = await startRig();
    const setup = await rig.createConnection();
    expect(setup.mcpUrl).toBe(`${rig.origin}/mcp/c/${setup.connection.id}`);
    expect(setup.auth).toEqual({ kind: 'oauth' });
    const again = AgentConnectionSetupSchema.parse(await (await rig.request(`/api/agent-connections/${setup.connection.id}/setup`)).json());
    expect(again.auth).toEqual({ kind: 'oauth' });
  });

  it('walks Claude’s discovery chain from a 401 to the issuer', async () => {
    const rig = await startRig();
    const setup = await rig.createConnection();
    const refused = await mcpCall(rig, setup, null);
    expect(refused.status).toBe(401);
    const pointer = /resource_metadata="([^"]+)"/.exec(refused.headers.get('www-authenticate') ?? '')?.[1];
    expect(pointer).toBe(`${rig.origin}/.well-known/oauth-protected-resource/mcp/c/${setup.connection.id}`);

    const metadata = (await (await fetch(pointer!)).json()) as { resource: string; authorization_servers: string[]; scopes_supported?: unknown };
    expect(metadata.resource).toBe(setup.mcpUrl);
    expect(metadata.authorization_servers[0]).toBe(issuer.url);
    expect(metadata.scopes_supported).toBeUndefined();

    const as = (await (await fetch(`${metadata.authorization_servers[0]}/.well-known/oauth-authorization-server`)).json()) as Record<string, unknown>;
    expect(as['client_id_metadata_document_supported']).toBe(true);
    expect(as['code_challenge_methods_supported']).toEqual(['S256']);
  });

  it('answers the same metadata shape for a connection that does not exist', async () => {
    const rig = await startRig();
    const response = await fetch(`${rig.origin}/.well-known/oauth-protected-resource/mcp/c/agent-nope`);
    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({ resource: `${rig.origin}/mcp/c/agent-nope`, authorization_servers: [issuer.url] });
  });

  it('lists the tools for a valid token, and refuses the same 401 for every other cause', async () => {
    const rig = await startRig();
    const setup = await rig.createConnection();
    const other = await rig.createConnection();
    const client = new Client({ name: 'hosted-test', version: '0.0.0' });
    const token = await rig.tokenFor(setup);
    await client.connect(new StreamableHTTPClientTransport(new URL(setup.mcpUrl), { requestInit: { headers: { authorization: `Bearer ${token}` } } }));
    expect((await client.listTools()).tools).toHaveLength(39);
    await client.close();

    const refusals = [
      await issuer.mint({ sub: issuer.userIdFor(OWNER), aud: other.mcpUrl }), // another connection's audience
      await issuer.mint({ sub: issuer.userIdFor('stranger@example.com'), aud: setup.mcpUrl }), // not a bound owner
      await issuer.mint({ sub: issuer.userIdFor(OWNER), aud: setup.mcpUrl, expiresInSeconds: -10 }), // expired
      await issuer.mint({ sub: issuer.userIdFor(OWNER), aud: setup.mcpUrl.replace('localhost', '127.0.0.1') }), // request-shaped aud
    ];
    const bodies = new Set<string>();
    for (const token of refusals) {
      const response = await mcpCall(rig, setup, token);
      expect(response.status).toBe(401);
      bodies.add(await response.text());
    }
    expect(bodies.size).toBe(1);

    const missing = { ...setup, mcpUrl: `${rig.origin}/mcp/c/agent-missing` };
    expect((await mcpCall(rig, missing, await rig.tokenFor(missing))).status).toBe(401);
  });

  it('applies a permission edit and a revoke on the very next call', async () => {
    const rig = await startRig();
    const setup = await rig.createConnection(['projects.read']);
    const token = await rig.tokenFor(setup);
    const client = new Client({ name: 'hosted-test', version: '0.0.0' });
    await client.connect(new StreamableHTTPClientTransport(new URL(setup.mcpUrl), { requestInit: { headers: { authorization: `Bearer ${token}` } } }));
    cleanups.push(() => client.close());
    const createTask = () => client.callTool({ name: 'create_task', arguments: { projectId: 'project-missing', title: 'x' } });

    expect(JSON.stringify(await createTask())).toMatch(/tasks\.write/);

    const patched = await rig.request(`/api/agent-connections/${setup.connection.id}`, {
      method: 'PATCH',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ permissions: ['projects.read', 'tasks.read', 'tasks.write'] }),
    });
    expect(patched.status).toBe(200);
    // Now allowed: the refusal is about the missing project, not a permission.
    expect(JSON.stringify(await createTask())).not.toMatch(/tasks\.write/);

    expect((await rig.request(`/api/agent-connections/${setup.connection.id}/revoke`, { method: 'POST' })).status).toBe(200);
    expect((await mcpCall(rig, setup, token)).status).toBe(401);
  });

  it('refuses a foreign Host header (DNS rebinding)', async () => {
    const rig = await startRig();
    const setup = await rig.createConnection();
    const { request } = await import('node:http');
    const status = await new Promise<number>((resolve, reject) => {
      const url = new URL(setup.mcpUrl);
      const call = request({ host: '127.0.0.1', port: url.port, path: url.pathname, method: 'POST', headers: { host: 'evil.example.com', 'content-type': 'application/json' } }, (response) => {
        response.resume();
        resolve(response.statusCode ?? 0);
      });
      call.on('error', reject);
      call.end('{}');
    });
    expect(status).toBe(403);
  });

  it('runs the official SDK client’s own OAuth flow (CIMD, PKCE) against the 401, then lists the tools', async () => {
    const rig = await startRig();
    const setup = await rig.createConnection();
    let codeVerifier = '';
    let tokens: { access_token: string; token_type: string } | undefined;
    let authorizationUrl: URL | undefined;
    const provider = {
      get redirectUrl() {
        return 'http://127.0.0.1:65535/callback';
      },
      clientMetadataUrl: 'https://client.test/oauth-client.json',
      get clientMetadata() {
        return { client_name: 'Test client', redirect_uris: ['http://127.0.0.1:65535/callback'], grant_types: ['authorization_code'], response_types: ['code'], token_endpoint_auth_method: 'none' };
      },
      clientInformation: () => ({ client_id: 'https://client.test/oauth-client.json' }),
      saveClientInformation: () => undefined,
      tokens: () => tokens,
      saveTokens: (saved: typeof tokens) => {
        tokens = saved;
      },
      redirectToAuthorization: (url: URL) => {
        authorizationUrl = url;
      },
      saveCodeVerifier: (verifier: string) => {
        codeVerifier = verifier;
      },
      codeVerifier: () => codeVerifier,
    };
    const transport = new StreamableHTTPClientTransport(new URL(setup.mcpUrl), { authProvider: provider as never });
    const client = new Client({ name: 'hosted-test', version: '0.0.0' });
    await expect(client.connect(transport)).rejects.toThrow();
    expect(authorizationUrl?.origin).toBe(issuer.url);
    expect(authorizationUrl?.searchParams.get('resource')).toBe(setup.mcpUrl);

    // The person approves at AuthKit; the fake issuer redirects back with a code.
    const approved = await fetch(authorizationUrl!, { redirect: 'manual' });
    const code = new URL(approved.headers.get('location')!).searchParams.get('code')!;
    await transport.finishAuth(code);

    const connected = new Client({ name: 'hosted-test', version: '0.0.0' });
    await connected.connect(new StreamableHTTPClientTransport(new URL(setup.mcpUrl), { authProvider: provider as never }));
    const tools = await connected.listTools();
    expect(tools.tools.length).toBe(39);
    await connected.close();
  });
});

describe('the hosted event stream (Slice 87)', () => {
  it('is 401 without a session and ignores ?user=', async () => {
    const rig = await startRig();
    expect((await rig.request('/prototype/events', { cookie: null })).status).toBe(401);
    expect((await rig.request('/prototype/events?user=user-demo', { cookie: null })).status).toBe(401);
    expect((await rig.request('/prototype/events', { method: 'POST', body: '' })).status).toBe(405);
  });

  it('streams for a session and ends when the session does', async () => {
    const rig = await startRig();
    const controller = new AbortController();
    const response = await rig.request('/prototype/events', { cookie: rig.cookie({ expiresAt: Date.now() + 300 }), signal: controller.signal, headers: { origin: 'http://localhost:4200' } });
    expect(response.status).toBe(200);
    expect(response.headers.get('content-type')).toBe('text/event-stream');
    expect(response.headers.get('access-control-allow-origin')).toBeNull();
    const reader = response.body!.getReader();
    const started = Date.now();
    for (;;) {
      const { done } = await reader.read();
      if (done) break;
      if (Date.now() - started > 5_000) throw new Error('the stream outlived its session');
    }
    expect(Date.now() - started).toBeLessThan(5_000);
  });
});
