import { expect, test, type Page } from '@playwright/test';
import { Client } from '@modelcontextprotocol/client';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/client';
import { ISSUER, ORIGIN, OWNER_EMAIL } from './ports';

/**
 * Slice 87, acceptance step 3: the hosted workspace end to end, against the fake AuthKit.
 * The run starts from a first boot (`hosted/prepare.ts`), so the workspace is the owner-only seed.
 */

const signInLink = (page: Page) => page.getByRole('link', { name: 'Sign in', exact: true });
const signInForm = (page: Page) => page.getByRole('textbox', { name: 'Email' });

/** Fills the fake AuthKit's form, which stands in for the real sign-in page. */
const signIn = async (page: Page, email: string) => {
  await signInLink(page).click();
  await expect(page).toHaveURL(new RegExp(`^${ISSUER}/user_management/authorize`));
  await signInForm(page).fill(email);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
};

/** A loopback MCP client the way Claude Code is one: CIMD for its identity, PKCE, a loopback redirect. */
const oauthClient = () => {
  const redirect = 'http://127.0.0.1:65535/callback';
  let codeVerifier = '';
  let tokens: { access_token: string; token_type: string } | undefined;
  let authorizationUrl: URL | undefined;
  const provider = {
    get redirectUrl() {
      return redirect;
    },
    clientMetadataUrl: 'https://client.test/oauth-client.json',
    get clientMetadata() {
      return { client_name: 'Hosted e2e', redirect_uris: [redirect], grant_types: ['authorization_code'], response_types: ['code'], token_endpoint_auth_method: 'none' };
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
  return {
    provider,
    authorizationUrl: () => authorizationUrl,
    accessToken: () => tokens?.access_token,
    transport: (url: string) => new StreamableHTTPClientTransport(new URL(url), { authProvider: provider as never }),
  };
};

const newClient = () => new Client({ name: 'cwm-hosted-e2e', version: '0.0.0' }, { versionNegotiation: { mode: { pin: '2026-07-28' } } });

test('a logged-out visit goes to sign-in, and a non-owner gets the private page', async ({ page }) => {
  await page.goto('/');
  await signIn(page, 'stranger@example.com');
  await expect(page.getByRole('heading', { name: 'This workspace is private' })).toBeVisible();
  // Nothing was bound: the next visit still goes to sign-in.
  await page.goto('/');
  await expect(signInLink(page)).toBeVisible();
});

test('the owner signs in, connects an agent by address, and the agent signs in and works live', async ({ page, request }) => {
  await test.step('sign-in shows Home with no dev panel', async () => {
    await page.goto('/');
    await signIn(page, OWNER_EMAIL);
    await expect(page).toHaveURL(new RegExp(`^${ORIGIN}/`));
    await expect(page.getByRole('main')).toBeVisible();
    await expect(page.locator('app-dev-panel')).toHaveCount(0);
    // The first sign-in names the owner from their profile, and the workspace starts empty.
    await expect(page.locator('[data-account-link]')).toContainText('Owner Example');
    await expect(page.locator('[data-account-link]')).not.toContainText('Demo User');
    await expect(page.getByText('Plan the week')).toHaveCount(0);
    const cookies = await page.context().cookies(ORIGIN);
    const session = cookies.find(({ name }) => name === 'cwm_session');
    expect(session?.httpOnly).toBe(true);
    expect(session?.sameSite).toBe('Lax');
  });

  let mcpUrl = '';
  await test.step('a new connection shows its own address and no token', async () => {
    await page.goto('/settings/agents');
    await page.getByRole('button', { name: 'Connect agent', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Connect an agent' });
    await dialog.getByLabel('Name', { exact: true }).fill('Claude');
    await dialog.getByRole('checkbox', { name: 'Modify projects', exact: true }).check();
    await dialog.getByRole('checkbox', { name: 'Modify tasks', exact: true }).check();
    await dialog.getByRole('checkbox', { name: 'Write daily digest', exact: true }).check();
    await dialog.getByRole('button', { name: 'Connect', exact: true }).click();

    const setup = page.getByRole('dialog', { name: 'Set up Claude' });
    await expect(setup).toBeVisible();
    const address = setup.locator('[data-agent-setup-url]');
    await expect(address).toBeFocused();
    mcpUrl = await address.inputValue();
    expect(mcpUrl).toMatch(new RegExp(`^${ORIGIN}/mcp/c/[^/]+$`));
    await expect(setup.getByLabel('Token', { exact: true })).toHaveCount(0);
    await expect(setup).not.toContainText('prototype-agent-');
    await expect(setup.locator('[data-agent-setup-claude-code]')).toContainText(`claude mcp add --transport http claude ${mcpUrl}`);
    await setup.getByRole('button', { name: 'Done', exact: true }).click();
  });

  const agent = oauthClient();
  await test.step('the SDK client runs its own OAuth flow and lists the tools', async () => {
    await expect(newClient().connect(agent.transport(mcpUrl))).rejects.toThrow();
    const authorize = agent.authorizationUrl();
    expect(authorize?.origin).toBe(ISSUER);
    expect(authorize?.searchParams.get('resource')).toBe(mcpUrl);
    expect(authorize?.searchParams.get('client_id')).toBe('https://client.test/oauth-client.json');
    // The owner approves at AuthKit; the fake issuer redirects to the loopback with a code.
    const approved = await request.get(authorize!.toString(), { maxRedirects: 0 });
    const code = new URL(approved.headers()['location']!).searchParams.get('code')!;
    const transport = agent.transport(mcpUrl);
    await transport.finishAuth(code);
  });

  const client = newClient();
  await client.connect(agent.transport(mcpUrl));
  try {
    await test.step('39 tools, and a task the agent creates appears live', async () => {
      expect((await client.listTools()).tools.length).toBe(39);
      const project = await client.callTool({ name: 'create_project', arguments: { kind: 'root', name: 'Hosted e2e project' } });
      expect(project.isError).not.toBe(true);
      const projectId = (JSON.parse((project.content as { text: string }[])[0]!.text) as { project: { id: string } }).project.id;
      await page.goto(`/projects/${projectId}`);
      await expect(page.getByRole('heading', { name: 'Hosted e2e project' }).first()).toBeVisible();
      const created = await client.callTool({ name: 'create_task', arguments: { projectId, title: 'Written by the hosted agent' } });
      expect(created.isError).not.toBe(true);
      // No reload: the session-scoped event stream carries it.
      await expect(page.getByText('Written by the hosted agent')).toBeVisible();
    });

    await test.step('the agent writes the daily digest and Home shows it live (Slice 88)', async () => {
      await page.goto('/');
      const digest = page.locator('[data-dashboard-tile][data-widget-type="daily_digest"]');
      await expect(digest.locator('[data-widget-digest-hint]')).toBeVisible();
      const written = await client.callTool({ name: 'write_daily_digest', arguments: { lines: ['Start with the hosted e2e project.'] } });
      expect(written.isError).not.toBe(true);
      await expect(digest.locator('[data-widget-digest-line]')).toHaveText(['Start with the hosted e2e project.']);
      await expect(digest.locator('[data-widget-digest-source]')).toHaveText('Written by Claude');
      await expect(digest.locator('[data-widget-digest-updated]')).toContainText('Updated ');
    });

    await test.step('the fixture tokens and the rig routes are refused', async () => {
      expect((await request.get(`${ORIGIN}/prototype/state`)).status()).toBe(404);
      expect((await request.get(`${ORIGIN}/mcp`)).status()).toBe(404);
      // The rig's writes are POSTs locally; hosted they don't exist (same-origin, so the CSRF check passes).
      for (const path of ['/prototype/seed', '/prototype/reset']) {
        expect((await request.post(`${ORIGIN}${path}`, { headers: { origin: ORIGIN }, data: { seed: 'agent-heavy' } })).status(), path).toBe(404);
      }
      const fixture = { authorization: 'Bearer prototype-agent-readwrite' };
      // The request fixture carries no browser cookie, so only the Bearer header speaks.
      expect((await request.get(`${ORIGIN}/api/me`, { headers: fixture })).status()).toBe(401);
      expect((await request.post(mcpUrl, { headers: { ...fixture, 'content-type': 'application/json' }, data: {} })).status()).toBe(401);
    });

    await test.step('after a revoke, the next call is 401', async () => {
      await page.goto('/settings/agents');
      await page.getByRole('button', { name: 'Revoke Claude', exact: true }).click();
      await page.getByRole('dialog', { name: 'Revoke “Claude”?' }).getByRole('button', { name: 'Revoke', exact: true }).click();
      await expect(page.locator('[data-agent-revoked]')).toHaveCount(1);
      await expect(client.callTool({ name: 'list_projects', arguments: {} })).rejects.toThrow();
      const direct = await fetch(mcpUrl, {
        method: 'POST',
        headers: { authorization: `Bearer ${agent.accessToken()}`, 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
        body: '{}',
      });
      expect(direct.status).toBe(401);
    });
  } finally {
    await client.close().catch(() => undefined);
  }

  await test.step('when the session is gone, the next action goes to sign-in', async () => {
    await page.goto('/');
    await expect(page.getByRole('main')).toBeVisible();
    await page.context().clearCookies();
    // An in-app navigation, so no full page load: the agents list is the call that is refused.
    await page.locator('[data-top-settings]').click();
    await page.getByRole('main').getByRole('link', { name: 'AI & Agents' }).click();
    await expect(signInLink(page)).toBeVisible();
  });

  await test.step('Sign out in Settings ends the session', async () => {
    await signIn(page, OWNER_EMAIL);
    await expect(page).toHaveURL(new RegExp(`^${ORIGIN}/`));
    await page.locator('[data-top-settings]').click();
    await page.getByRole('button', { name: 'Sign out', exact: true }).click();
    await expect(page).toHaveURL(`${ORIGIN}/auth/signed-out`);
    const logins: string[] = [];
    page.on('request', (request) => {
      if (request.url() === `${ORIGIN}/auth/login`) logins.push(request.url());
    });
    await page.reload();
    await expect(page.getByRole('heading', { name: 'You’re signed out' })).toBeVisible();
    for (const path of ['/', '/settings/agents']) {
      await page.goto(path);
      await expect(page).toHaveURL(`${ORIGIN}/auth/sign-in`);
      await expect(signInLink(page)).toBeVisible();
    }
    expect(logins).toEqual([]);
    expect((await page.request.get(`${ORIGIN}/api/me`)).status()).toBe(401);
  });
});
