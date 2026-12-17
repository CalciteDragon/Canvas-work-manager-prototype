import { expect, test, type Page } from '@playwright/test';
import { connectMcp, seed, setClock } from './seed';

/**
 * Slice 83: connecting an agent from Settings › AI & Agents. Each journey seeds `agent-heavy` and
 * sets the clock to `SEED_NOW`. J-numbers follow the plan (`docs/roadmap/completed/83-agent-connections.md`).
 */

const SEED_NOW = '2026-08-24T16:00:00.000Z';
const TOUCH = { hasTouch: true, isMobile: true } as const;
const AGENTS = '/settings/agents';
const connectAgent = (page: Page) => page.getByRole('button', { name: 'Connect agent', exact: true });
const connectDialog = (page: Page) => page.getByRole('dialog', { name: 'Connect an agent' });
const card = (page: Page, name: string) => page.locator('[data-agent-connection]', { has: page.getByRole('heading', { name, exact: true }) });
/** A tool's answer is its JSON text too; the project names it lists, sorted. */
const projectNames = (result: { content?: unknown }) =>
  (JSON.parse((result.content as { text: string }[])[0]!.text) as { name: string }[]).map(({ name }) => name).sort();

test.beforeEach(async () => {
  await seed('agent-heavy');
  await setClock(SEED_NOW);
});

test.describe('at 1440', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test('J1: Demo connects an agent, copies its setup, and its token works on /mcp with the chosen grants', async ({ page, context }) => {
    await context.grantPermissions(['clipboard-read', 'clipboard-write']);
    await page.goto(AGENTS);
    await connectAgent(page).click();

    const dialog = connectDialog(page);
    await expect(dialog).toBeVisible();
    await expect(dialog.getByLabel('Name', { exact: true })).toBeFocused();
    for (const read of ['Read projects', 'Read tasks', 'Read reflections', 'Read workspace overview']) {
      await expect(dialog.getByRole('checkbox', { name: read, exact: true })).toBeChecked();
    }
    await expect(dialog.getByRole('checkbox', { name: 'Modify tasks', exact: true })).not.toBeChecked();

    await dialog.getByLabel('Name', { exact: true }).fill('Zed');
    await dialog.getByRole('checkbox', { name: 'Modify tasks', exact: true }).check();
    await dialog.getByRole('button', { name: 'Connect', exact: true }).click();

    const setup = page.getByRole('dialog', { name: 'Set up Zed' });
    await expect(setup).toBeVisible();
    const tokenField = setup.getByLabel('Token', { exact: true });
    await expect(tokenField).toHaveValue(/^prototype-agent-/);
    const token = await tokenField.inputValue();
    await expect(setup.locator('[data-agent-setup-http]')).toContainText('http://127.0.0.1:');
    await expect(setup.locator('[data-agent-setup-http]')).toContainText('/mcp');
    await setup.getByRole('button', { name: 'Copy token', exact: true }).click();
    await expect(setup.locator('[data-agent-setup-copied="token"]')).toHaveText('Copied');

    await setup.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(setup).toBeHidden();
    const zed = card(page, 'Zed');
    await expect(zed.getByRole('heading', { name: 'Zed', exact: true })).toBeFocused();
    await expect(zed.getByRole('checkbox', { name: 'Modify tasks', exact: true })).toBeChecked();
    await expect(zed.locator('[data-agent-last-used]')).toHaveText('Never used');

    const client = await connectMcp(token, 'cwm-e2e-j1');
    try {
      const listed = await client.callTool({ name: 'list_projects', arguments: {} });
      expect(listed.isError).not.toBe(true);
      const projects = projectNames(listed);
      expect(projects).toContain('Work Manager');
      const created = await client.callTool({ name: 'create_task', arguments: { projectId: 'project-work-manager', title: 'From Zed' } });
      expect(created.isError).not.toBe(true);
    } finally { await client.close(); }

    await page.reload();
    await expect(card(page, 'Zed').locator('[data-agent-last-used]')).toHaveText(/^Last used:/);
  });

  test('J2: the keyboard reaches Connect agent first, refuses a blank and a taken name, and connects end to end', async ({ page }) => {
    await page.goto(AGENTS);
    // The page and its cards are drawn before the first key, so the skip link's target is there.
    await expect(card(page, 'Claude')).toBeVisible();
    await page.keyboard.press('Tab');
    await expect(page.getByRole('link', { name: /skip/i })).toBeFocused();
    // From the skip link, Tab reaches Connect agent before any card.
    await page.keyboard.press('Enter');
    let reached = false;
    for (let step = 0; step < 6 && !reached; step += 1) {
      await page.keyboard.press('Tab');
      reached = await connectAgent(page).evaluate((button) => document.activeElement === button);
      expect(await page.evaluate(() => Boolean(document.activeElement?.closest('[data-agent-connection]')))).toBe(false);
    }
    expect(reached).toBe(true);

    await page.keyboard.press('Enter');
    const dialog = connectDialog(page);
    const name = dialog.getByLabel('Name', { exact: true });
    await expect(name).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(dialog.locator('[data-agent-connect-name-error]')).toHaveText('Give the agent a name.');
    await expect(name).toBeFocused();

    await page.keyboard.type('claude');
    await page.keyboard.press('Enter');
    await expect(dialog.locator('[data-agent-connect-name-error]')).toHaveText('A connection called Claude already exists.');
    await expect(name).toHaveValue('claude');

    await page.keyboard.press('Escape');
    await expect(dialog).toBeHidden();
    await expect(connectAgent(page)).toBeFocused();

    // A full keyboard connect: Enter, type, Tab to Modify tasks and Space, Enter on Connect, Enter on Done.
    await page.keyboard.press('Enter');
    await expect(name).toBeFocused();
    await page.keyboard.type('Keys');
    const modifyTasks = dialog.getByRole('checkbox', { name: 'Modify tasks', exact: true });
    for (let step = 0; step < 8; step += 1) {
      await page.keyboard.press('Tab');
      if (await modifyTasks.evaluate((box) => document.activeElement === box)) break;
    }
    await expect(modifyTasks).toBeFocused();
    await page.keyboard.press('Space');
    await expect(modifyTasks).toBeChecked();
    const connect = dialog.getByRole('button', { name: 'Connect', exact: true });
    for (let step = 0; step < 8; step += 1) {
      await page.keyboard.press('Tab');
      if (await connect.evaluate((button) => document.activeElement === button)) break;
    }
    await page.keyboard.press('Enter');
    // The setup step opens on its token; Tab reaches Done, the step's last control, from there.
    const keysSetup = page.getByRole('dialog', { name: 'Set up Keys' });
    await expect(keysSetup.getByLabel('Token', { exact: true })).toBeFocused();
    const done = keysSetup.getByRole('button', { name: 'Done', exact: true });
    for (let step = 0; step < 10; step += 1) {
      await page.keyboard.press('Tab');
      if (await done.evaluate((button) => document.activeElement === button)) break;
    }
    await expect(done).toBeFocused();
    await page.keyboard.press('Enter');
    await expect(card(page, 'Keys').getByRole('heading', { name: 'Keys', exact: true })).toBeFocused();
    await expect(card(page, 'Keys').getByRole('checkbox', { name: 'Modify tasks', exact: true })).toBeChecked();

    // Claude's Connection setup, opened by Enter and closed by Escape, returns focus to that button (Step 2).
    const claudeSetup = card(page, 'Claude').getByRole('button', { name: 'Connection setup for Claude', exact: true });
    await claudeSetup.focus();
    await page.keyboard.press('Enter');
    await expect(page.getByRole('dialog', { name: 'Set up Claude' })).toBeVisible();
    await expect(page.getByRole('dialog', { name: 'Set up Claude' }).getByLabel('Token', { exact: true })).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog', { name: 'Set up Claude' })).toBeHidden();
    await expect(claudeSetup).toBeFocused();
  });

  test('J6: a seeded connection’s setup shows its fixture token; a revoked one has none; the list carries no token', async ({ page }) => {
    await page.goto(AGENTS);
    await card(page, 'Claude').getByRole('button', { name: 'Connection setup for Claude', exact: true }).click();
    const setup = page.getByRole('dialog', { name: 'Set up Claude' });
    await expect(setup.getByLabel('Token', { exact: true })).toHaveValue('prototype-user-a-readwrite');
    await setup.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(card(page, 'Retired assistant').getByRole('button', { name: /^Connection setup/ })).toHaveCount(0);

    const listed = (await (await fetch(`${process.env['CWM_E2E_HOST'] ?? 'http://127.0.0.1:4310'}/api/agent-connections`, { headers: { 'x-prototype-user': 'user-demo' } })).json()) as Record<string, unknown>[];
    expect(listed.length).toBeGreaterThan(0);
    expect(listed.every((connection) => !('token' in connection))).toBe(true);
  });
});

test.describe('J4 at 1440', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test('J4: Revoke confirms, is permanent and says so; a revoked card shows no grant; a failure stays in the dialog', async ({ page }) => {
    const host = process.env['CWM_E2E_HOST'] ?? 'http://127.0.0.1:4310';
    await page.goto(AGENTS);
    const cursor = card(page, 'Cursor');
    const revoke = cursor.getByRole('button', { name: 'Revoke Cursor', exact: true });
    // W1-053: a live Revoke is the danger button at full opacity.
    await expect(revoke).toHaveClass(/button--danger/);
    expect(await revoke.evaluate((button) => getComputedStyle(button).opacity)).toBe('1');

    await revoke.click();
    const confirm = page.getByRole('dialog', { name: 'Revoke “Cursor”?' });
    await expect(confirm).toContainText('This can’t be undone');
    await confirm.getByRole('button', { name: 'Cancel', exact: true }).click();
    await expect(confirm).toBeHidden();
    await expect(revoke).toBeFocused();
    await expect(cursor.locator('[data-agent-revoked]')).toHaveCount(0);

    // A refused revoke stays in the dialog, with no page-level alert.
    await page.route('**/api/agent-connections/agent-cursor/revoke', (route) => route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'internal_error', message: 'held for J4' }) }));
    await revoke.click();
    await confirm.getByRole('button', { name: 'Revoke', exact: true }).click();
    await expect(confirm).toContainText('Couldn’t revoke Cursor. Try again.');
    await expect(page.locator('app-agent-connections-page [role="alert"]:not([data-agent-revoke-confirm] *)')).toHaveCount(0);
    await expect(page.locator('[data-agents-revoke-error]')).toHaveCount(0);
    await page.unroute('**/api/agent-connections/agent-cursor/revoke');

    await confirm.getByRole('button', { name: 'Try again', exact: true }).click();
    await expect(confirm).toBeHidden();
    await expect(cursor.getByRole('heading', { name: 'Cursor', exact: true })).toBeFocused();
    await expect(cursor.locator('[data-agent-revoked]')).toHaveText('Revoked');
    await expect(cursor).toContainText('It can’t make calls, and none of its permissions apply.');
    // Slice 84 R8: the status line says the card's one sentence.
    await expect(cursor.locator('[data-agent-status]')).toHaveText('It can’t make calls, and none of its permissions apply.');
    await expect(cursor.getByRole('checkbox')).toHaveCount(0);
    await expect(cursor.getByRole('button', { name: /Revoke/ })).toHaveCount(0);

    const refused = await fetch(`${host}/mcp`, {
      method: 'POST',
      headers: { authorization: 'Bearer prototype-user-a-readonly', 'content-type': 'application/json', accept: 'application/json, text/event-stream' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'tools/list', params: {} }),
    });
    expect(refused.status).toBe(401);

    // C82-L6-008: the seeded revoked connection is drawn the same way.
    const retired = card(page, 'Retired assistant');
    await expect(retired).toContainText('It can’t make calls, and none of its permissions apply.');
    await expect(retired.getByRole('checkbox')).toHaveCount(0);
    await expect(retired.getByRole('button')).toHaveCount(0);
  });
});

test.describe('J5 at 1440', () => {
  test.beforeEach(async ({ page }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
  });

  test('J5: a permission change says Saving… then Saved in its card, other cards stay operable, and the next call uses it', async ({ page }) => {
    await page.goto(AGENTS);
    await expect(page.locator('.agents__intro')).toHaveText(/^\s*Connect an agent and choose what it may do\./);
    await page.route('**/api/agent-connections/agent-claude', async (route) => {
      if (route.request().method() !== 'PATCH') return route.fallback();
      await new Promise((done) => setTimeout(done, 1000));
      await route.fallback();
    });
    const claude = card(page, 'Claude');
    const cursor = card(page, 'Cursor');
    await claude.getByRole('checkbox', { name: 'Modify projects', exact: true }).click();
    await expect(claude.locator('[data-agent-status]')).toHaveText('Saving…', { timeout: 100 });

    // Cursor's card stays operable while Claude's write is out.
    const cursorBox = cursor.getByRole('checkbox', { name: 'Modify reflections', exact: true });
    await expect(cursorBox).not.toHaveAttribute('aria-disabled', 'true');
    const cursorWrite = page.waitForResponse((response) => response.url().endsWith('/api/agent-connections/agent-cursor') && response.request().method() === 'PATCH');
    await cursorBox.click();
    expect((await cursorWrite).status()).toBe(200);
    await expect(cursorBox).toBeChecked();

    await expect(claude.locator('[data-agent-status]')).toHaveText('Saved. Claude’s next call uses it.');
    await expect(claude.getByRole('checkbox', { name: 'Modify projects', exact: true })).toBeChecked();

    const client = await connectMcp('prototype-user-a-readwrite', 'cwm-e2e-j5');
    try {
      const created = await client.callTool({ name: 'create_project', arguments: { kind: 'root', name: 'Made by Claude' } });
      expect(created.isError).not.toBe(true);
    } finally { await client.close(); }
  });
});

test.describe('at 375 touch', () => {
  test.use({ viewport: { width: 375, height: 812 }, ...TOUCH });

  test('J3: Alex connects from the Menu, and the token reads only Alex’s projects', async ({ page, context }) => {
    await context.addInitScript((key: string) => localStorage.setItem(key, 'user-alex'), 'cwm.prototype.persona');
    await page.goto('/app');
    await page.getByRole('button', { name: 'Menu', exact: true }).click();
    await expect(page.locator('[data-identity-name]')).toHaveText(/Alex/);
    await page.getByRole('link', { name: 'Settings', exact: true }).click();
    await page.getByRole('link', { name: 'AI & Agents', exact: true }).click();
    await expect(page).toHaveURL(/\/settings\/agents$/);
    // R6.3 (Open question 5 (b)): the empty state speaks product words, with no seed hint.
    await expect(page.locator('[data-agents-empty]')).toHaveText('No agent is connected to this workspace yet. Connect one to let it read or change your work.');
    await expect(page.locator('[data-agents-empty]')).not.toContainText('agent-heavy');

    const button = connectAgent(page);
    await expect(button).toBeInViewport();
    expect((await button.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await button.click();
    const dialog = connectDialog(page);
    await dialog.getByLabel('Name', { exact: true }).fill('Desk helper');
    await dialog.getByRole('button', { name: 'Connect', exact: true }).click();
    const setup = page.getByRole('dialog', { name: 'Set up Desk helper' });
    const token = await setup.getByLabel('Token', { exact: true }).inputValue();
    await setup.getByRole('button', { name: 'Done', exact: true }).click();
    await expect(card(page, 'Desk helper')).toBeVisible();

    const client = await connectMcp(token, 'cwm-e2e-j3');
    try {
      const listed = await client.callTool({ name: 'list_projects', arguments: {} });
      expect(listed.isError).not.toBe(true);
      const projects = projectNames(listed);
      const alex = (await (await fetch(`${process.env['CWM_E2E_HOST'] ?? 'http://127.0.0.1:4310'}/api/projects`, { headers: { 'x-prototype-user': 'user-alex' } })).json()) as { name: string }[];
      expect(projects).toEqual(alex.map(({ name }) => name).sort());
      expect(projects).not.toContain('Work Manager');
    } finally { await client.close(); }
  });
});
