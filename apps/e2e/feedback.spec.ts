import { expect, test, type Locator, type Page } from '@playwright/test';
import { seed, jsonRequest } from './seed';
import { configureContext } from './ux/isolation';
import type { ProjectWriteResult } from '@cwm/contracts';

const toast = (page: Page) => page.locator('[data-toast]:popover-open');
const kitchen = '/projects/project-kitchen';
const sectionRemove = async (page: Page, name: RegExp = /./) => {
  const control = page.getByRole('button', { name: new RegExp('^Remove section ' + name.source) }).first();
  await control.waitFor();
  return { control, restored: (await control.getAttribute('aria-label'))! };
};

test.beforeEach(async ({ context }) => {
  await seed('nested-projects');
  if (process.env['UX_STATIC_ORIGIN']) await configureContext(context);
});

for (const touch of [false, true]) {
  test.describe(touch ? 'Feedback at 375 touch' : 'Feedback with keyboard at 1440', () => {
    test.use({ viewport: { width: touch ? 375 : 1440, height: touch ? 812 : 900 }, hasTouch: touch, isMobile: touch });

    test('removal offers Undo first, Undo morphs and returns focus to the section', async ({ page }) => {
      await page.goto(kitchen);
      const { control: remove, restored: label } = await sectionRemove(page);
      await remove.focus();
      if (touch) await remove.tap(); else await remove.press('Enter');
      const undo = toast(page).getByRole('button', { name: 'Undo', exact: true });
      await expect(undo).toBeFocused();
      await expect(undo).not.toHaveAttribute('aria-disabled', 'true');
      await expect(page.locator('[data-toast]:popover-open')).toHaveCount(1);
      await undo.press('Enter');
      await expect(toast(page)).toContainText(/The .+ section is back\./);
      await expect(page.getByRole('button', { name: label, exact: true })).toBeVisible();
      await expect(page.locator('[data-section-title]:focus')).toHaveCount(1);
    });

    test('Open archive writes nothing and leaves the removal as the latest Undo', async ({ page }) => {
      await page.goto(kitchen);
      const writes: string[] = [];
      page.on('request', request => { if (['POST', 'PATCH', 'DELETE'].includes(request.method()) && request.url().includes('/api/')) writes.push(request.url()); });
      await (await sectionRemove(page)).control.click();
      await expect(page.locator('[data-history-undo]')).toHaveAttribute('aria-label', /^Undo: Removed /);
      const latest = await page.locator('[data-history-undo]').getAttribute('aria-label');
      await expect(toast(page)).toBeVisible();
      const count = writes.length;
      await toast(page).getByRole('button', { name: 'Open archive', exact: true }).click();
      const recovery = page.locator('dialog[open][data-project-archive-dialog]');
      await expect(page).toHaveURL(kitchen);
      await expect(recovery).toBeVisible();
      await expect(recovery.locator('[data-archive-close]')).toBeFocused();
      expect(writes).toHaveLength(count);
      await recovery.locator('[data-archive-close]').click();
      await expect(recovery).toHaveCount(0);
      await expect(page).toHaveURL(kitchen);
      await expect(page.locator('[data-history-undo]')).toHaveAttribute('aria-label', latest!);
    });

    test('timer pauses on focus, a newer write replaces feedback, and navigation closes it', async ({ page }) => {
      await page.clock.install();
      await page.goto(kitchen);
      await (await sectionRemove(page)).control.click();
      await expect(toast(page)).toBeVisible();
      await toast(page).getByRole('button', { name: 'Undo', exact: true }).focus();
      await page.clock.fastForward(9000);
      await expect(toast(page)).toBeVisible();
      // The first toast is still up when the second click returns, so wait for the newer write to
      // land (its section goes) before reading the toast, or the clock below runs before its timer.
      const sections = page.locator('[data-section-item]');
      const before = await sections.count();
      await (await sectionRemove(page)).control.click();
      await expect(sections).toHaveCount(before - 1);
      await expect(toast(page)).toBeVisible();
      await expect(toast(page)).toHaveCount(1);
      await page.getByRole('heading', { level: 1 }).focus();
      await page.mouse.move(0, 0);
      await page.clock.fastForward(8001);
      await expect(toast(page)).toHaveCount(0);
      await page.goto('/app');
      await expect(toast(page)).toHaveCount(0);
    });
  });
}

test('hidden Archive directly loads for Alex and Sam without a write', async ({ browser }) => {
  for (const persona of ['user-alex', 'user-sam'] as const) {
    const { project } = await jsonRequest<ProjectWriteResult>('/api/projects', { method: 'POST', persona,
      body: { workspaceId: persona === 'user-alex' ? 'workspace-alex' : 'workspace-sam', kind: 'root', name: 'Hidden Archive test' },
    });
    const context = await browser.newContext();
    if (process.env['UX_STATIC_ORIGIN']) await configureContext(context);
    await context.addInitScript(persona => localStorage.setItem('cwm.prototype.persona', persona), persona);
    const page = await context.newPage();
    const writes: string[] = [];
    page.on('request', request => { if (['POST', 'PATCH', 'DELETE'].includes(request.method()) && request.url().includes('/api/')) writes.push(request.url()); });
    await page.goto(`/projects/${project.id}/pages/archive`);
    await expect(page).toHaveURL(`/projects/${project.id}/pages/home`);
    const recovery = page.locator('dialog[open][data-project-archive-dialog]');
    await expect(recovery.locator('[data-archive-page]')).toBeVisible();
    await expect(recovery.locator('[data-archive-close]')).toBeFocused();
    expect(writes).toHaveLength(0);
    await recovery.locator('[data-archive-close]').click();
    await expect(recovery).toHaveCount(0);
    await expect(page).toHaveURL(`/projects/${project.id}/pages/home`);
    await expect(page.locator('[data-page-notice]')).toContainText('Archive now opens in a dialog.');
    expect(writes).toHaveLength(0);
    await context.close();
  }
});

test('a stale cross-owner receipt refuses Undo without replacing the displayed history', async ({ page }) => {
  await page.goto('/projects/project-renovation/pages/todos');
  const row = page.locator('[data-todo-id="task-kitchen-appliances"]');
  await row.locator('[data-todo-delete]').click();
  await expect(toast(page)).toContainText('Removed');
  await jsonRequest('/api/projects/project-kitchen', { method: 'PATCH', body: { description: 'A newer change by the same actor' } });
  await toast(page).getByRole('button', { name: 'Undo', exact: true }).click();
  await expect(toast(page)).toContainText('no longer the latest change');
  await expect(toast(page).getByRole('button', { name: 'Undo', exact: true })).toHaveCount(0);
  await expect(page).toHaveURL(/project-renovation\/pages\/todos/);
});

test('a long task title keeps Undo and Dismiss inside the phone toast when focus stays outside', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(kitchen);
  const id = await page.locator('[data-task-row]').first().getAttribute('data-task-id');
  const title = 'A long planning detail '.repeat(70).trim();
  await jsonRequest(`/api/tasks/${id}`, { method: 'PATCH', body: { title } });
  await page.reload();
  let release!: () => void;
  const gate = new Promise<void>(done => { release = done; });
  await page.route('**/api/tasks/*/archive', async route => { await gate; await route.fallback(); });
  await page.locator('[data-task-delete]').first().click();
  await page.getByRole('heading', { level: 1 }).focus();
  release();
  await expect(toast(page)).toContainText(title);
  const box = (await toast(page).boundingBox())!;
  for (const name of ['Undo', 'Dismiss']) {
    const control = (await toast(page).getByRole('button', { name, exact: true }).boundingBox())!;
    expect(control.y).toBeGreaterThanOrEqual(box.y);
    expect(control.y + control.height).toBeLessThanOrEqual(box.y + box.height);
  }
});

test.describe('A failed write toast at 375 touch', () => {
  test.use({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });

  // Slice 78, Open question 5: the 44 px actions fit under the touch cap; since Slice 79 Q9 the
  // reason opens from View details, in a view that fits the phone and gives focus back.
  test('shows its whole message, Try again included, without scrolling it', async ({ page }) => {
    await page.route(url => /^\/api\/sections\/[^/]+$/.test(url.pathname), route => route.request().method() === 'DELETE'
      ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'internal_error', message: 'Section removal failed' }) })
      : route.fallback());
    await page.goto(kitchen);
    await (await sectionRemove(page)).control.tap();
    const message = toast(page).locator('.toast__message');
    await expect(message).toContainText('Try again.');
    const fit = await message.evaluate(e => ({ scroll: e.scrollHeight, client: e.clientHeight }));
    expect(fit.scroll).toBeLessThanOrEqual(fit.client);
    const box = (await toast(page).boundingBox())!;
    const viewDetails = toast(page).getByRole('button', { name: 'View details', exact: true });
    for (const control of [toast(page).getByRole('button', { name: 'Dismiss', exact: true }), viewDetails]) {
      const b = (await control.boundingBox())!;
      expect(b.y + b.height).toBeLessThanOrEqual(box.y + box.height);
    }
    await expect(toast(page).locator('details')).toHaveCount(0);
    await viewDetails.tap();
    const view = page.locator('dialog[data-toast-details][open]');
    await expect(view).toContainText('Section removal failed');
    const close = view.getByRole('button', { name: 'Close', exact: true });
    await expect(close).toBeFocused();
    const v = (await view.boundingBox())!;
    expect(v.x).toBeGreaterThanOrEqual(0);
    expect(v.x + v.width).toBeLessThanOrEqual(375);
    expect((await close.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await close.tap();
    await expect(view).toHaveCount(0);
    await expect(viewDetails).toBeFocused();
  });
});

type Mode = 'keyboard' | 'pointer' | 'touch';
const press = async (control: Locator, mode: Mode) => {
  if (mode === 'keyboard') { await control.focus(); await control.press('Enter'); }
  else if (mode === 'touch') await control.tap();
  else await control.click();
};
/** More opens at its first action (APG menu); keyboard focus moves on only once it has. */
const openMore = async (page: Page, mode: Mode) => {
  await press(page.locator('[data-project-more]'), mode);
  if (mode === 'keyboard') await expect(page.locator('[data-project-edit-details]')).toBeFocused();
};
const listed = async (page: Page) => (await sectionRemove(page, /(?!Progress)/)).control;

/** Acceptance 9's starred rows: the toast's words and actions, and where focus lands. */
const starred: { row: string; route: string; act: (page: Page, mode: Mode) => Promise<void>; message: RegExp; expected: (string | RegExp)[]; focusInToast: boolean }[] = [
  { row: 'Section Remove, listed', route: kitchen, message: /^Removed the .+ section\.$/, expected: ['Undo', 'Open archive', 'Dismiss'], focusInToast: true,
    act: async (page, mode) => press(await listed(page), mode) },
  { row: 'Section Remove, unlisted', route: kitchen, message: /^Removed the Progress section\.$/, expected: ['Undo', 'Dismiss'], focusInToast: true,
    act: async (page, mode) => press((await sectionRemove(page, /Progress$/)).control, mode) },
  { row: 'Task Delete', route: kitchen, message: /^Removed “.+”\.$/, expected: ['Undo', 'Open archive', 'Dismiss'], focusInToast: true,
    act: (page, mode) => press(page.locator('[data-task-delete]').first(), mode) },
  { row: 'Project archive from More', route: '/projects/project-garden', message: /^Archived Garden\.$/, expected: ['Undo', 'Dismiss'], focusInToast: false,
    act: async (page, mode) => {
      await openMore(page, mode);
      await press(page.getByRole('menuitem', { name: /^Archive work item/ }), mode);
      await press(page.locator('[data-project-archive-confirm-yes]'), mode);
      // The confirmation closes before its toast appears.
      await expect(page.locator('dialog[open]')).toHaveCount(0);
    } },
  { row: 'Header Undo result', route: kitchen, message: /^The .+ section is back\./, expected: ['Dismiss'], focusInToast: false,
    act: async (page, mode) => {
      await press(await listed(page), mode);
      await expect(toast(page)).toBeVisible();
      await expect(page.locator('[data-history-undo]')).not.toHaveAttribute('aria-disabled', 'true');
      await press(page.locator('[data-history-undo]'), mode);
    } },
  // Slice 81 (Q13 (b)): the create opens the new workstream, so its toast offers no "Open …".
  { row: 'Cross-owner write', route: kitchen, message: /^Created Lighting under Home renovation\.$/, expected: ['Undo', 'Dismiss'], focusInToast: false,
    act: async (page, mode) => {
      if (await page.locator('[data-shell-menu]').isVisible()) await press(page.locator('[data-shell-menu]'), mode);
      await press(page.locator('[data-nav-add-page]'), mode);
      const dialog = page.getByRole('dialog');
      await dialog.getByRole('textbox', { name: 'Name', exact: true }).fill('Lighting');
      await press(dialog.getByRole('button', { name: 'Create', exact: true }), mode);
    } },
  { row: 'Archive-dialog Restore', route: '/projects/project-renovation/pages/archive', message: /^Restored (“.+” to .+|.+ as .+)\.$/, expected: ['Undo', 'Dismiss'], focusInToast: true,
    act: async (page, mode) => {
      const recovery = page.locator('dialog[open][data-project-archive-dialog]');
      await expect(recovery).toBeVisible();
      await press(recovery.locator('[data-archived-restore]:not([disabled]), [data-restore-action]:not([disabled])').first(), mode);
    } },
  { row: 'Todos descendant task removal', route: '/projects/project-renovation/pages/todos', message: /^Removed .Choose appliance finishes.\.$/, expected: ['Undo', 'Open archive', 'Dismiss'], focusInToast: true,
    act: (page, mode) => press(page.locator('[data-todo-id="task-kitchen-appliances"] [data-todo-delete]'), mode) },
];

for (const mode of ['keyboard', 'pointer', 'touch'] as const) {
  test.describe(`Starred feedback rows, ${mode}`, () => {
    test.use(mode === 'touch' ? { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true } : { viewport: { width: 1440, height: 900 } });
    for (const { row, route, act, message, expected, focusInToast } of starred) {
      test(row, async ({ page }) => {
        await page.goto(route);
        await page.waitForLoadState('networkidle');
        await act(page, mode);
        await expect(toast(page)).toHaveCount(1);
        await expect(toast(page).locator('.toast__message')).toHaveText(message);
        // Slice 85.1 C4: below 48rem Dismiss is an icon button, named by its aria-label.
        const names = await toast(page).locator('button, a').evaluateAll(elements => elements.map(element => element.textContent?.trim() || element.getAttribute('aria-label') || ''));
        for (const name of expected) {
          expect(names.some(text => typeof name === 'string' ? text === name : name.test(text)), `${row}: ${String(name)} in ${names.join(', ')}`).toBe(true);
        }
        if (focusInToast) await expect(toast(page).locator(':focus')).toHaveCount(1);
        if (row === 'Todos descendant task removal') {
          await press(toast(page).getByRole('button', { name: 'Undo', exact: true }), mode);
          await expect(page.locator('[data-todo-id="task-kitchen-appliances"]')).toBeVisible();
        }
        else expect(await page.evaluate(() => document.activeElement === document.body)).toBe(false);
      });
    }
  });
}

test.describe('Feedback beside other lifts at 1440', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('the toast sits beside an open drawer, and Escape in the toast closes only the toast', async ({ page }) => {
    await page.goto(kitchen);
    await (await listed(page)).click();
    await expect(toast(page)).toBeVisible();
    await page.getByRole('button', { name: /, open details$/ }).first().click();
    const drawer = page.locator('[data-task-drawer]');
    await expect(drawer).toBeVisible();
    await expect(toast(page)).toBeVisible();
    const [a, b] = [(await toast(page).boundingBox())!, (await drawer.boundingBox())!];
    expect(a.x + a.width <= b.x || b.x + b.width <= a.x || a.y + a.height <= b.y || b.y + b.height <= a.y).toBe(true);
    await toast(page).getByRole('button', { name: 'Dismiss', exact: true }).focus();
    await page.keyboard.press('Escape');
    await expect(toast(page)).toHaveCount(0);
    await expect(drawer).toBeVisible();
  });

  test('the insertion dialog suppresses the toast, which returns when the dialog closes', async ({ page }) => {
    await page.goto(kitchen);
    await (await listed(page)).click();
    await expect(toast(page)).toBeVisible();
    await page.getByRole('button', { name: 'Add section', exact: true }).click();
    await expect(page.getByRole('dialog')).toBeVisible();
    await expect(toast(page)).toHaveCount(0);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await expect(toast(page)).toBeVisible();
  });
});

test('the phone navigation drawer hides the toast, which returns when it closes', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto(kitchen);
  await (await listed(page)).click();
  await expect(toast(page)).toBeVisible();
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(toast(page)).toHaveCount(0);
  await page.keyboard.press('Escape');
  await expect(toast(page)).toBeVisible();
});

test('the toasts’ live regions never make the document itself scroll on a long phone page', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/projects/project-renovation/pages/todos');
  await expect(page.locator('[data-todo-row]').first()).toBeVisible();
  const { height, viewport } = await page.evaluate(() => ({ height: document.documentElement.scrollHeight, viewport: innerHeight }));
  expect(height).toBeLessThanOrEqual(viewport);
});

test('an untouched status toast closes after 8 s', async ({ page }) => {
  await page.clock.install();
  await page.goto(kitchen);
  await (await listed(page)).click();
  await expect(toast(page)).toBeVisible();
  await page.getByRole('heading', { level: 1 }).focus();
  await page.mouse.move(0, 0);
  await page.clock.fastForward(7000);
  await expect(toast(page)).toBeVisible();
  await page.clock.fastForward(1001);
  await expect(toast(page)).toHaveCount(0);
});
