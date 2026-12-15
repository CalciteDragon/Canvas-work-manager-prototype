import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { jsonRequest, seed, setClock } from './seed';
import { collectWordBreaks, wordBreaks } from './text-breaks';

/**
 * Slice 85.4: the close-out fixes for the S2 records the targeted close-out left open. Each journey reseeds first.
 * J-letters follow the plan (`docs/roadmap/completed/85.4-close-out-fixes.md`): JU (the phone Undo label, C85-L3-001),
 * JT (the narrow toast's message, CO85-001), JL (the Design Lab at phone width, L1-024 and its six C82 records) and JP
 * (Calendar and Search leave the navigation until they are built; L7-011, C82-L7-005, C85-L7-004, C85-L6-001).
 */

const KITCHEN = '/projects/project-kitchen';
const SEED_NOW = '2026-08-24T16:00:00.000Z';
const TOUCH = { hasTouch: true, isMobile: true } as const;
const LONG_TITLE = 'Confirm the delivery window for the appliance order with the supplier';
const URL_TITLE = 'https://supplier.example.com/orders/appliance-delivery-window-confirmation-2026';
const VERY_LONG_TITLE = 'Confirm the delivery window for the appliance order with the supplier, then book the electrician, '
  + 'the plumber and the countertop installer in that order, and tell the neighbours about the van on the day';
const LONGEST_TITLE = `${VERY_LONG_TITLE}, and after that collect the old fridge, recycle the boxes, sweep the floor, `
  + 'photograph the finished kitchen and send the pictures';
const box = async (locator: Locator) => (await locator.boundingBox())!;
const toast = (page: Page) => page.locator('[data-toast]:popover-open');

test.beforeEach(async () => { await setClock(SEED_NOW); });

/** Removes a section by its Section menu on touch (Slice 85.1 R8), else by its own control. */
const removeSection = async (page: Page, id: string) => {
  const frame = page.locator(`[data-section-id="${id}"]`).first();
  await frame.waitFor();
  // The Section button that shows: touch's, or a narrow card's (Slice 85.5 round 3c; a wide card on a fine pointer
  // renders it hidden).
  const menu = frame.locator('[data-section-menu-open]:visible');
  if (await menu.count()) {
    await menu.click();
    await page.locator('[data-section-menu]:popover-open [data-section-menu-item="remove"]').click();
  } else {
    await frame.locator('[data-section-remove]').first().click();
  }
};
const removeTask = (page: Page, title: string) => page.getByRole('button', { name: `Remove task ${title}`, exact: true }).click();

/** Renames the Kitchen task `task-kitchen-appliances` through the API, then reloads. */
const renameAppliances = async (page: Page, title: string) => {
  await jsonRequest('/api/tasks/task-kitchen-appliances', { method: 'PATCH', body: { title } });
  await page.reload();
};

/** RU: the Undo label shows its whole step, wrapped between words, inside its button and the viewport. */
const expectWholeUndo = async (page: Page, width: number, step: RegExp) => {
  const undo = page.locator('header [data-history-undo]').first();
  const redo = page.locator('header [data-history-redo]').first();
  await expect(undo).toHaveAttribute('aria-label', step);
  const label = undo.locator('.history-control__label');
  await expect(label).toBeVisible();
  await expect(label).toHaveText((await undo.getAttribute('aria-label'))!);
  const fit = await label.evaluate((e) => ({ scroll: e.scrollWidth, client: e.clientWidth, overflow: getComputedStyle(e).textOverflow }));
  expect(fit.scroll, 'the label is not cut').toBeLessThanOrEqual(fit.client);
  expect(fit.overflow).not.toBe('ellipsis');
  expect(await wordBreaks(label), 'no word breaks inside itself').toEqual([0]);
  const [l, u] = [await box(label), await box(undo)];
  expect(l.x).toBeGreaterThanOrEqual(u.x - 0.5);
  expect(l.y).toBeGreaterThanOrEqual(u.y - 0.5);
  expect(l.x + l.width).toBeLessThanOrEqual(u.x + u.width + 0.5);
  expect(l.y + l.height).toBeLessThanOrEqual(u.y + u.height + 0.5);
  for (const control of [undo, redo]) {
    const c = await box(control);
    expect(c.width).toBeGreaterThanOrEqual(44);
    expect(c.height).toBeGreaterThanOrEqual(44);
    expect(c.x).toBeGreaterThanOrEqual(0);
    expect(c.x + c.width).toBeLessThanOrEqual(width);
  }
  // A step too long to sit beside Redo takes the row, and Redo moves under it (the plan's fallback, where needed).
  const lines = await label.evaluate((e) => {
    const range = document.createRange();
    range.selectNodeContents(e);
    return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size;
  });
  expect(lines, 'the step takes at most three lines').toBeLessThanOrEqual(3);
  const row = await box(page.locator('.project-header__history').first());
  expect(row.x).toBeGreaterThanOrEqual(0);
  expect(row.x + row.width).toBeLessThanOrEqual(width);
  const r = await box(redo);
  test.info().annotations.push({ type: 'measure', description: `${width}: Undo ${Math.round(u.width)}×${Math.round(u.height)} at (${Math.round(u.x)}, ${Math.round(u.y)}), Redo ${Math.round(r.width)}×${Math.round(r.height)} at (${Math.round(r.x)}, ${Math.round(r.y)}), label ${Math.round(l.height)} px tall, ${lines} line(s): "${await label.innerText()}"` });
};

for (const width of [375, 320] as const) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`JU at ${width} touch ${colorScheme}`, () => {
      test.use({ viewport: { width, height: width === 320 ? 640 : 812 }, colorScheme, ...TOUCH });

      test('JU: Undo shows its whole step on the phone, wrapped between words (C85-L3-001)', async ({ page }) => {
        await seed('nested-projects');
        await page.goto(KITCHEN);
        // With nothing to undo the row is unchanged: one 44 px row, Undo beside Redo.
        const [u, r] = [await box(page.locator('header [data-history-undo]').first()), await box(page.locator('header [data-history-redo]').first())];
        expect(u.height).toBe(44);
        expect(r.height).toBe(44);
        expect(r.y).toBe(u.y);
        await removeSection(page, 'section-project-kitchen-brief');
        await expectWholeUndo(page, width, /^Undo: Removed the Markdown section$/);

        await removeTask(page, 'Choose appliance finishes');
        await expectWholeUndo(page, width, /^Undo: Removed .*Choose appliance finishes/);

        // Undo brings the task back, so the long title can be its own step.
        await page.locator('header [data-history-undo]').first().click();
        await expect(page.getByRole('button', { name: 'Remove task Choose appliance finishes', exact: true })).toBeVisible();
        await renameAppliances(page, LONG_TITLE);
        await removeTask(page, LONG_TITLE);
        await expectWholeUndo(page, width, new RegExp(`^Undo: Removed .*${LONG_TITLE}`));
        // The stacked fallback: at its narrowest (min-content), Redo no longer fits beside the step and moves under it.
        const [undo, redo] = [await box(page.locator('header [data-history-undo]').first()), await box(page.locator('header [data-history-redo]').first())];
        expect(redo.y).toBeGreaterThanOrEqual(undo.y + undo.height);
      });

      // Step 6 review: Redo's min-content is its longest word, so a long unbroken title (a URL) must not push Redo past
      // the row; it is capped at the row and its label breaks inside the word instead.
      test('JU: a long unbroken word in the Redo step keeps Redo and the page inside the viewport', async ({ page }) => {
        await seed('nested-projects');
        await page.goto(KITCHEN);
        await renameAppliances(page, URL_TITLE);
        await removeTask(page, URL_TITLE);
        await page.locator('header [data-history-undo]').first().click();
        await expect(page.getByRole('button', { name: `Remove task ${URL_TITLE}`, exact: true })).toBeVisible();
        const redo = page.locator('header [data-history-redo]').first();
        await expect(redo).toHaveAttribute('aria-label', new RegExp(`^Redo: .*${URL_TITLE.replaceAll('.', '\\.')}`));
        const row = await box(page.locator('.project-header__history').first());
        const r = await box(redo);
        expect(r.x).toBeGreaterThanOrEqual(0);
        expect(r.x + r.width, 'Redo stays inside its row').toBeLessThanOrEqual(row.x + row.width + 0.5);
        expect(r.x + r.width, 'Redo stays inside the viewport').toBeLessThanOrEqual(width);
        const label = await redo.locator('.history-control__label').evaluate((e) => ({ scroll: e.scrollWidth, client: e.clientWidth }));
        expect(label.scroll, 'the label does not spill out of Redo').toBeLessThanOrEqual(label.client);
        const scroll = await page.evaluate(() => [document.documentElement, ...document.querySelectorAll('main')]
          .map((e) => ({ scroll: e.scrollWidth, client: e.clientWidth })));
        for (const s of scroll) expect(s.scroll, 'no sideways scroll').toBeLessThanOrEqual(s.client);
        test.info().annotations.push({ type: 'measure', description: `${width}: row ${Math.round(row.width)} px, Redo ${Math.round(r.width)}×${Math.round(r.height)} at x ${Math.round(r.x)}` });
      });
    });
  }
}

test.describe('JU at 1440', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('JU: at 1440 the label is still one line', async ({ page }) => {
    await seed('nested-projects');
    await page.goto(KITCHEN);
    await removeSection(page, 'section-project-kitchen-brief');
    const undo = page.locator('header [data-history-undo]').first();
    await expect(undo).toHaveAttribute('aria-label', /^Undo: Removed the Markdown section$/);
    const label = undo.locator('.history-control__label');
    expect(await label.evaluate((e) => getComputedStyle(e).whiteSpace)).toBe('nowrap');
    expect(await label.evaluate((e) => getComputedStyle(e).textOverflow)).toBe('ellipsis');
    expect((await box(undo)).height).toBe(44);
  });
});

/** RT: the open toast's body keeps whole words, the toast is short, and each action is a 44 px target inside it. */
const expectReadableToast = async (page: Page, width: number, actions: string[], maxHeight: number) => {
  const open = toast(page);
  await expect(open).toBeVisible();
  for (const name of actions) await expect(open.getByRole('button', { name, exact: true })).toBeVisible();
  const body = open.locator('.toast__body');
  expect(await wordBreaks(body), 'no word breaks in the toast\'s body').toEqual([0]);
  const t = await box(open);
  expect(t.height).toBeLessThanOrEqual(maxHeight);
  for (const name of actions) {
    const c = await box(open.getByRole('button', { name, exact: true }));
    expect(c.width, name).toBeGreaterThanOrEqual(44);
    expect(c.height, name).toBeGreaterThanOrEqual(44);
    expect(c.x).toBeGreaterThanOrEqual(t.x - 0.5);
    expect(c.y).toBeGreaterThanOrEqual(t.y - 0.5);
    expect(c.x + c.width).toBeLessThanOrEqual(t.x + t.width + 0.5);
    expect(c.y + c.height).toBeLessThanOrEqual(t.y + t.height + 0.5);
  }
  const b = await box(body);
  test.info().annotations.push({ type: 'measure', description: `${width}: toast ${Math.round(t.width)}×${Math.round(t.height)}, body ${Math.round(b.width)}×${Math.round(b.height)}: "${await body.innerText()}"` });
  return { toast: t, body: b };
};

/**
 * Step 6 review: a removal toast naming a very long task keeps its actions inside the toast and the viewport, and
 * nothing in it is a scroll area a keyboard cannot reach (axe `scrollable-region-focusable`): the message still scrolls
 * inside the toast's cap (Slice 74), and while it does it is a tab stop.
 */
const expectReachableLongToast = async (page: Page, width: number, title: string) => {
  await seed('nested-projects');
  await page.goto(KITCHEN);
  await renameAppliances(page, title);
  await removeTask(page, title);
  const open = toast(page);
  await expect(open).toContainText(title.slice(0, 40));
  const t0 = await box(open);
  for (const name of ['Undo', 'Open archive', 'Dismiss']) {
    const c = await box(open.getByRole('button', { name, exact: true }));
    expect(c.x + c.width, name).toBeLessThanOrEqual(width);
    expect(c.y + c.height, `${name} is inside the toast`).toBeLessThanOrEqual(t0.y + t0.height + 0.5);
  }
  const body = open.locator('.toast__body');
  const fit = await body.evaluate((e) => ({ scroll: e.scrollHeight, client: e.clientHeight, tabindex: e.getAttribute('tabindex') }));
  if (fit.scroll > fit.client + 1) expect(fit.tabindex, 'a scrolling message is a tab stop').toBe('0');
  else expect(fit.tabindex, 'a message that fits is no tab stop').toBeNull();
  const axe = await new AxeBuilder({ page }).include('[data-toast]').analyze();
  expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
    .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);
  const [t, b] = [await box(open), await box(body)];
  test.info().annotations.push({ type: 'measure', description: `${width}: toast ${Math.round(t.width)}×${Math.round(t.height)}, body ${Math.round(b.width)}×${Math.round(b.height)} (scroll ${fit.scroll}/${fit.client}, tabindex ${fit.tabindex})` });
};

for (const width of [320, 375] as const) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`JT at ${width} touch ${colorScheme}`, () => {
      test.use({ viewport: { width, height: width === 320 ? 640 : 812 }, colorScheme, ...TOUCH });

      test('JT: the narrow toast keeps whole words with three actions, and one row with two (CO85-001)', async ({ page }) => {
        await seed('nested-projects');
        await page.goto(KITCHEN);
        const three = ['Undo', 'Open archive', 'Dismiss'];

        await removeSection(page, 'section-project-kitchen-brief');
        await expect(toast(page)).toContainText('Removed the Markdown section.');
        await expectReadableToast(page, width, three, 120);

        await removeTask(page, 'Choose appliance finishes');
        await expect(toast(page)).toContainText('Choose appliance finishes');
        await expectReadableToast(page, width, three, 120);

        // Progress is unlisted, so its toast has Undo and Dismiss only: one row, JC4's bound.
        await removeSection(page, 'section-project-kitchen-progress');
        await expect(toast(page)).toContainText('Removed the Progress section.');
        const progress = await expectReadableToast(page, width, ['Undo', 'Dismiss'], 72);
        const undo = await box(toast(page).getByRole('button', { name: 'Undo', exact: true }));
        expect(undo.y, 'Undo shares the body\'s row').toBeLessThan(progress.body.y + progress.body.height);

        // A refused write: View details stays inside the body, and no word breaks.
        await page.route((url) => /^\/api\/sections\/[^/]+$/.test(url.pathname), (route) => route.request().method() === 'DELETE'
          ? route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'internal_error', message: 'Section removal failed' }) })
          : route.fallback());
        await removeSection(page, 'section-project-kitchen-timeline');
        const details = toast(page).locator('.toast__body [data-toast-details-open]');
        await expect(details).toBeVisible();
        await expectReadableToast(page, width, ['Dismiss'], 256);
      });

      // Step 6 review: a removal toast naming a ~200-character task fits, with no unreachable scroll area.
      test('JT: a removal toast with a very long name has no unreachable scroll area (CO85-001)', async ({ page }) => {
        await expectReachableLongToast(page, width, VERY_LONG_TITLE);
      });
    });
  }
}

// A narrow mouse window has the smaller toast cap (12rem, not touch's 16rem), so a longer name reaches it.
for (const width of [320, 375] as const) {
  test.describe(`JT at ${width} mouse`, () => {
    test.use({ viewport: { width, height: 700 } });

    test('JT: a removal toast with a very long name has no unreachable scroll area (CO85-001)', async ({ page }) => {
      await expectReachableLongToast(page, width, LONGEST_TITLE);
    });
  });
}

const LAB = '/prototype/design';
const lab = {
  main: (page: Page) => page.locator('main#main-content'),
  rail: (page: Page) => page.locator('.design-lab__rail'),
  catalogue: (page: Page) => page.locator('.design-lab__catalogue'),
  link: (page: Page) => page.getByRole('link', { name: 'Go to specimens', exact: true }),
};

/**
 * Every element in the catalogue whose content is wider than its own box and draws outside it (step 0's census at
 * 288 px found `.control-ground`). The sidebar specimen's tree icons are left out: their glyph is 19 px in a 16 px box
 * at every width, the real component's, not a layout.
 */
/**
 * Every element whose content overflows it. A resize handle sits in the gap beside its card by design (§27, Slice
 * 85.5's resize A), so the handles are set aside while measuring: what is left is content that does not fit. The
 * handles themselves are still held inside their panel by the "past its panel" census.
 */
const spills = (page: Page) => page.evaluate(() => {
  const handles = [...document.querySelectorAll<HTMLElement>('.design-lab__catalogue :is(app-section-resize-handle, app-lab-resize-handle)')];
  for (const handle of handles) handle.style.setProperty('display', 'none');
  const found = [...document.querySelectorAll('.design-lab__catalogue *')]
    .filter((e) => !e.classList.contains('tree-icon') && e.clientWidth > 0 && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).overflowX === 'visible')
    .map((e) => `${e.closest('[data-panel]')?.getAttribute('data-panel')} ${e.tagName.toLowerCase()}.${[...e.classList].join('.')}: ${e.scrollWidth} in ${e.clientWidth}`);
  for (const handle of handles) handle.style.removeProperty('display');
  return found;
});

/** The Lab's radius knob drives a card specimen: its computed radius moves with the knob. */
const expectKnobDrivesSpecimen = async (page: Page) => {
  const card = page.locator('[data-panel="cards"] .lab-card').first();
  const radius = () => card.evaluate((e) => getComputedStyle(e).borderTopLeftRadius);
  const before = await radius();
  await page.locator('#design-lab-radius').fill('2');
  await expect.poll(radius).not.toBe(before);
};

for (const width of [375, 320] as const) {
  for (const colorScheme of ['light', 'dark'] as const) {
    test.describe(`JL at ${width} touch ${colorScheme}`, () => {
      const height = width === 320 ? 640 : 812;
      test.use({ viewport: { width, height }, colorScheme, ...TOUCH });

      test('JL: the Design Lab reads at phone width, controls first, then the specimens (L1-024, C82-L1-003, C82-L2-010, C82-L3-006, C82-L4-007, C82-L5-011, C82-L7-008)', async ({ page }) => {
        await seed('nested-projects');
        await page.goto(LAB);
        await page.locator('h1').first().waitFor();
        await page.waitForLoadState('networkidle');
        const main = lab.main(page);
        const fit = await main.evaluate((e) => ({ scroll: e.scrollWidth, client: e.clientWidth }));
        expect(fit.scroll, 'main does not scroll sideways').toBeLessThanOrEqual(fit.client);

        const [rail, catalogue] = [await box(lab.rail(page)), await box(lab.catalogue(page))];
        expect(rail.y + rail.height, 'the rail is above the catalogue').toBeLessThanOrEqual(catalogue.y + 0.5);
        const outside = await page.evaluate((w) => [...document.querySelectorAll('[data-design-lab-control], .design-lab__catalogue [data-panel]')]
          .map((e) => ({ id: e.getAttribute('data-design-lab-control') ?? e.getAttribute('data-panel'), r: e.getBoundingClientRect() }))
          .filter(({ r }) => r.left < -0.5 || r.right > w + 0.5)
          .map(({ id, r }) => `${id}: ${Math.round(r.left)}–${Math.round(r.right)}`), width);
        expect(outside, 'every control and panel lies inside the viewport').toEqual([]);
        // Every specimen fits its panel: no visible descendant reaches past the panel's own box (step 0's 288 px census).
        const past = await page.evaluate(() => [...document.querySelectorAll('.design-lab__catalogue [data-panel]')].flatMap((panel) => {
          const p = panel.getBoundingClientRect();
          return [...panel.querySelectorAll('*')].filter((e) => {
            const r = e.getBoundingClientRect();
            return r.width > 0 && r.height > 0 && (r.left < p.left - 0.5 || r.right > p.right + 0.5);
          }).slice(0, 3).map((e) => `${panel.getAttribute('data-panel')} ${e.tagName.toLowerCase()}.${[...e.classList].join('.')}: ${Math.round(e.getBoundingClientRect().right - p.right)} px past`);
        }));
        expect(past, 'every specimen fits its panel').toEqual([]);
        expect(await spills(page), 'no specimen spills past its own box').toEqual([]);
        expect(await page.evaluate(collectWordBreaks), 'no word breaks inside itself').toEqual([]);

        const axe = await new AxeBuilder({ page }).analyze();
        expect(axe.violations.filter((v) => v.impact === 'serious' || v.impact === 'critical')
          .map((v) => `${v.id}: ${v.nodes.map((n) => n.target.join(' ')).join(', ')}`)).toEqual([]);

        // Go to specimens is in the first screen, and takes the reader and focus to the catalogue.
        const link = lab.link(page);
        await expect(link).toBeVisible();
        const l = await box(link);
        expect(l.y + l.height, 'the link is in the first screen').toBeLessThanOrEqual(height);
        expect(l.width).toBeGreaterThanOrEqual(44);
        expect(l.height).toBeGreaterThanOrEqual(44);
        await link.tap();
        await expect(lab.catalogue(page)).toBeFocused();
        await expect(page).toHaveURL(new RegExp(`${LAB}#design-lab-specimens$`));
        const first = await box(page.locator('.design-lab__catalogue [data-panel]').first());
        expect(first.y, 'the first panel is in the viewport').toBeGreaterThanOrEqual(0);
        expect(first.y).toBeLessThan(height);

        // The rail is not sticky: it scrolls away with the page.
        await main.evaluate((e) => e.scrollTo(0, 0));
        const top = (await box(lab.rail(page))).y;
        await main.evaluate((e) => e.scrollBy(0, 1000));
        expect(top - (await box(lab.rail(page))).y, 'the rail moves with the scroll').toBeGreaterThan(990);
        await main.evaluate((e) => e.scrollTo(0, 0));

        await expectKnobDrivesSpecimen(page);
        test.info().annotations.push({ type: 'measure', description: `${width} ${colorScheme}: main ${fit.scroll}/${fit.client}, rail ${Math.round(rail.x)}+${Math.round(rail.width)}×${Math.round(rail.height)}, catalogue ${Math.round(catalogue.x)}+${Math.round(catalogue.width)} at y ${Math.round(catalogue.y)}, link at y ${Math.round(l.y)} ${Math.round(l.width)}×${Math.round(l.height)}, first panel at y ${Math.round(first.y)} after the link` });
      });
    });
  }
}

test.describe('JL at 1440', () => {
  test.use({ viewport: { width: 1440, height: 900 } });

  test('JL: at 1440 the rail is still beside the catalogue and sticky, and Go to specimens is not shown', async ({ page }) => {
    await seed('nested-projects');
    await page.goto(LAB);
    await page.locator('h1').first().waitFor();
    const [rail, catalogue] = [await box(lab.rail(page)), await box(lab.catalogue(page))];
    expect(rail.x + rail.width).toBeLessThanOrEqual(catalogue.x);
    expect(Math.abs(rail.y - catalogue.y)).toBeLessThan(1);
    expect(await lab.rail(page).evaluate((e) => getComputedStyle(e).position)).toBe('sticky');
    await expect(lab.link(page)).toBeHidden();
    expect(await spills(page)).toEqual([]);
    await expectKnobDrivesSpecimen(page);
    test.info().annotations.push({ type: 'measure', description: `1440: rail ${Math.round(rail.x)}+${Math.round(rail.width)}, catalogue ${Math.round(catalogue.x)}+${Math.round(catalogue.width)}` });
  });
});

const PLACES_NOT_BUILT = [
  ['/calendar', 'Calendar', 'There is no workspace calendar yet. Each task shows its due date on its project’s page.'],
  ['/search', 'Search', 'There is no workspace search yet. Your projects are listed in the sidebar.'],
] as const;
const workspaceNav = (page: Page) => page.getByRole('navigation', { name: 'Workspace' });

/** Opens the phone drawer and waits for its entrance to finish (as `navigation-tree.spec.ts` does). */
const openDrawer = async (page: Page) => {
  await page.getByRole('button', { name: 'Menu', exact: true }).tap();
  await expect(page.locator('#shell-navigation')).toHaveAttribute('role', 'dialog');
  await page.locator('.side').evaluate((side) => Promise.all(side.getAnimations().map((animation) => animation.finished)));
};

/** RP: the navigation (open, on the phone) lists neither place and marks no item current, Home included. */
const expectNothingCurrent = async (page: Page, url: string) => {
  const nav = workspaceNav(page);
  await expect(nav.locator('[data-nav-item]').first()).toBeVisible();
  const items = await nav.locator('[data-nav-item]').allInnerTexts();
  expect(items.map((t) => t.trim()), url).not.toContain('Calendar');
  expect(items.map((t) => t.trim()), url).not.toContain('Search');
  await expect(nav.locator('[aria-current]'), url).toHaveCount(0);
  await expect(nav.locator('.active'), url).toHaveCount(0);
  await expect(nav.getByRole('link', { name: 'Home', exact: true }), url).not.toHaveAttribute('aria-current', /.*/);
};

for (const device of ['desktop', 'phone'] as const) {
  test.describe(`JP ${device}`, () => {
    test.use(device === 'desktop' ? { viewport: { width: 1440, height: 900 } } : { viewport: { width: 375, height: 812 }, ...TOUCH });

    test('JP: Calendar and Search are not in the navigation; their routes say so in plain words, lead Home and mark nothing current (L7-011, C82-L7-005, C85-L7-004, C85-L6-001)', async ({ page }) => {
      await seed('agent-heavy');
      await page.goto('/app');
      await expect(page.locator('main h1').first()).toBeVisible();
      if (device === 'phone') await openDrawer(page);
      const items = (await workspaceNav(page).locator('[data-nav-item]').allInnerTexts()).map((t) => t.trim());
      expect(items).toEqual(['Home', 'Settings', 'AI & Agents', 'Archived projects']);
      await expect(workspaceNav(page).getByRole('link', { name: /^(Calendar|Search)$/ })).toHaveCount(0);

      for (const [url, name, sentence] of PLACES_NOT_BUILT) {
        await page.goto(url);
        const heading = page.locator('main h1').first();
        await expect(heading, url).toHaveText(name);
        await expect(page.locator('main [data-unavailable-sentence]'), url).toHaveText(sentence);
        expect(await page.locator('main').innerText(), url).not.toMatch(/Slice|§|not built/i);
        expect(await page.title(), url).toContain(name);
        if (device === 'phone') await openDrawer(page);
        await expectNothingCurrent(page, url);
        if (device === 'phone') {
          await page.keyboard.press('Escape');
          await expect(page.locator('#shell-navigation')).not.toHaveAttribute('role', 'dialog');
        }

        // Go to Home lands on Home; Back (after a key press, the user's input) returns, and route focus lands on the h1.
        const home = page.locator('main [data-go-home]');
        await expect(home).toHaveText('Go to Home');
        if (device === 'phone') await home.tap(); else await home.click();
        await expect(page).toHaveURL(/\/app$/);
        await expect(page.locator('main h1').first()).toBeVisible();
        await page.keyboard.press('Shift');
        await page.goBack();
        await expect(page).toHaveURL(new RegExp(`${url}$`));
        await expect(heading, url).toBeFocused();
      }
    });
  });
}
