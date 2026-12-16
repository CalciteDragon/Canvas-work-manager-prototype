import AxeBuilder from '@axe-core/playwright';
import { expect, test, type Locator, type Page } from '@playwright/test';
import { api, createProject, createRoot, createSubprojects, seed, setPageEnabled } from './seed';
import { addPageButton, treeWork } from './project-tree';

// Acceptance item 4: every journey runs at 1440 unless it names another size.
test.use({ viewport: { width: 1440, height: 900 } });

/**
 * Slice 81's one navigation tree. Step 4 starts this file with the current marker, step 5 the tree's
 * interaction styles (underlines, tooltips, sizes, the archived colour, forced-colours shapes);
 * step 12 adds the journeys (Acceptance item 4).
 *
 * L5-008, L2-012: on every place exactly one item is current, and its marker is a shape (a solid
 * bar and weight), not only hue, in both themes and under forced colours. Unit tests load no
 * global styles, so this is the browser check of `_controls.scss`'s `.tree-link`.
 */
for (const forcedColors of ['none', 'active'] as const) {
  for (const theme of ['dark', 'light'] as const) {
    test(`one current item, drawn as a bar and weight (${theme}, forced colours ${forcedColors})`, async ({ page }) => {
      await seed('nested-projects');
      await page.emulateMedia({ forcedColors, colorScheme: theme });
      await page.addInitScript((choice) => localStorage.setItem('cwm.theme', choice), theme);
      for (const [url, name] of [
        ['/app', 'Home'],
        ['/projects/project-renovation', 'Home renovation'],
        ['/projects/project-cabinets', 'Cabinets'],
      ] as const) {
        await page.goto(url);
        const current = page.locator('app-sidebar [aria-current]');
        await expect(current).toHaveCount(1);
        await expect(current).toHaveAttribute('aria-current', 'page');
        await expect(current).toHaveAccessibleName(name);
        const marker = await current.evaluate((item) => {
          const style = getComputedStyle(item);
          return { style: style.borderInlineStartStyle, width: parseFloat(style.borderInlineStartWidth), weight: Number(style.fontWeight) };
        });
        expect(marker, url).toEqual({ style: 'solid', width: 2, weight: 600 });
      }
    });
  }
}

test('decision 2: nothing in the tree is underlined at rest, with the project expanded or collapsed', async ({ page }) => {
  await seed('nested-projects');
  await page.goto('/projects/project-cabinets');
  const nav = page.locator('app-sidebar nav');
  await expect(nav.locator('[data-nav-root]')).toBeVisible();
  const underlined = () => nav.evaluate((root) => [...root.querySelectorAll('a, button')].filter((item) => getComputedStyle(item).textDecorationLine.includes('underline')).map((item) => item.textContent?.trim()));
  expect(await underlined()).toEqual([]);
  await nav.getByRole('button', { name: 'Hide Home renovation’s pages' }).click();
  await expect(nav.locator('[data-project]').first()).toBeVisible();
  expect(await underlined()).toEqual([]);
});

test('projects expand independently in the workspace without replacing navigation', async ({ page }) => {
  await seed('nested-projects');
  const other = await createRoot('Editorial');
  const [child] = await createSubprojects(other.id, 1);
  await page.goto('/projects/project-cabinets');
  const tree = navTree(page);
  await expect(tree).toHaveCount(1);
  const toggle = tree.getByRole('button', { name: /Editorial’s pages/ });
  await toggle.press('Enter');
  await expect(treeWork(page, child.id)).toBeVisible();
  await expect(tree.getByRole('link', { name: 'Cabinets' })).toHaveAttribute('aria-current', 'page');
  await expect(tree.getByRole('link', { name: 'Home', exact: true })).toBeVisible();
  await toggle.press('Space');
  await expect(treeWork(page, child.id)).toHaveCount(0);
  await expect(treeWork(page, 'project-cabinets')).toBeVisible();
  await expect(page).toHaveURL(/project-cabinets$/);
  await expect(tree.locator('[data-nav-up], [data-nav-choose-pages], [data-nav-add-workstream], [href="/settings"]')).toHaveCount(0);
});

test('Q4 (a): a disclosure toggles a workstream’s children with Enter and Space', async ({ page }) => {
  await seed('nested-projects');
  await page.goto('/projects/project-renovation');
  const kitchen = page.getByRole('button', { name: 'Show Kitchen’s pages' });
  await expect(kitchen).toHaveAttribute('aria-expanded', 'false');
  await kitchen.focus();
  await page.keyboard.press('Enter');
  const hide = page.getByRole('button', { name: 'Hide Kitchen’s pages' });
  await expect(hide).toHaveAttribute('aria-expanded', 'true');
  await expect(page.locator('app-sidebar a[data-nav-work]', { hasText: 'Cabinets' })).toBeVisible();
  await page.keyboard.press('Space');
  await expect(page.getByRole('button', { name: 'Show Kitchen’s pages' })).toHaveAttribute('aria-expanded', 'false');
});

for (const theme of ['dark', 'light'] as const) {
  test(`Q11 (a): archived rows pass colour contrast in the tree (${theme})`, async ({ page }) => {
    await seed('nested-projects');
    await page.emulateMedia({ colorScheme: theme });
    await page.addInitScript((choice) => localStorage.setItem('cwm.theme', choice), theme);
    // Legacy shelving is archived with its attic (Slice 82.3), so its own place draws two archived rows.
    for (const [url, archivedRows] of [['/projects/project-legacy', 1], ['/projects/project-legacy-child', 2]] as const) {
      await page.goto(url);
      await expect(page.locator('app-sidebar a.tree-link--archived')).toHaveCount(archivedRows);
      const results = await new AxeBuilder({ page }).include('app-sidebar').withRules(['color-contrast']).analyze();
      expect(results.violations, url).toEqual([]);
    }
  });
}

for (const device of ['desktop', 'phone'] as const) {
  test(`Add page is keyboard and touch accessible in forced colours (${device})`, async ({ browser }) => {
    await seed('nested-projects');
    const { page, context } = await open(browser, device);
    await page.emulateMedia({ forcedColors: 'active' });
    await page.goto('/projects/project-cabinets');
    if (device === 'phone') await openDrawer(page);
    const add = addPageButton(page);
    await expect(add).toHaveAccessibleName('Add page');
    if (device === 'phone') await add.tap();
    else await add.press('Enter');
    const dialog = page.getByRole('dialog', { name: 'Add page' });
    await expect(dialog).toContainText('Inside Home renovation');
    await expect(dialog.locator('input')).toBeFocused();
    await page.keyboard.press('Escape');
    await expect(dialog).toHaveCount(0);
    if (device === 'desktop') await expect(add).toBeFocused();
    await context.close();
  });
}

test('R3: indentation steps at every level, by less after four', async ({ page }) => {
  await seed('nested-projects');
  let parent = 'project-cabinets';
  const { workspace } = await api.get<{ workspace: { id: string } }>('/api/me');
  for (const level of [1, 2, 3, 4, 5]) parent = (await createProject({ workspaceId: workspace.id, kind: 'subproject', parentProjectId: parent, name: `Level ${level}` } as never)).id;
  await page.goto(`/projects/${parent}`);
  const left = async (name: string) => (await page.locator('app-sidebar').getByRole('link', { name, exact: true }).boundingBox())!.x;
  // Kitchen is depth 1, Cabinets 2, Level 1 3, Level 2 4; Level 3 and deeper step by a smaller amount.
  await expect(page.locator('app-sidebar').getByRole('link', { name: 'Level 5', exact: true })).toHaveAttribute('aria-current', 'page');
  const [kitchen, cabinets, level2, level3, level4] = [await left('Kitchen'), await left('Cabinets'), await left('Level 2'), await left('Level 3'), await left('Level 4')];
  expect(cabinets).toBeGreaterThan(kitchen);
  expect(level3).toBeGreaterThan(level2);
  expect(level4).toBeGreaterThan(level3);
  expect(level4 - level3).toBeLessThan(cabinets - kitchen);
});

test('J7: phone drawer keeps Cabinets current and returns focus to Menu on dismissal', async ({ browser }) => {
  await seed('nested-projects');
  const context = await browser.newContext({ viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  const page = await context.newPage();
  await page.goto('/projects/project-cabinets');
  const menu = page.getByRole('button', { name: 'Menu', exact: true });
  const drawer = page.locator('#shell-navigation');
  const isFocused = (locator: Locator) => locator.evaluate((element) => element === document.activeElement);
  await expect(page.getByRole('navigation', { name: 'Workspace' })).toBeHidden();
  await expect(page.getByRole('button', { name: /navigation/i })).toHaveCount(0);

  const open = async () => {
    await menu.tap();
    await expect(drawer).toHaveAttribute('role', 'dialog');
    // The entrance (a lift's slide) has ended, so boxes measure where they rest.
    await page.locator('.side').evaluate((side) => Promise.all(side.getAnimations().map((animation) => animation.finished)));
  };
  await open();
  const cabinets = drawer.getByRole('link', { name: 'Cabinets', exact: true });
  await expect(cabinets).toHaveAttribute('aria-current', 'page');
  await expect(cabinets).toBeInViewport();
  await expect(drawer.locator('[data-nav-root]')).toHaveAccessibleName(/Home renovation/);
  await expect(drawer.getByRole('button', { name: 'Close', exact: true })).toHaveCount(0);
  const add = drawer.getByRole('button', { name: 'Add page', exact: true });
  const target = (await add.boundingBox())!;
  expect(Math.min(target.width, target.height)).toBeGreaterThanOrEqual(44);

  await drawer.getByRole('link', { name: 'Garden Completed', exact: true }).tap();
  await expect(drawer).not.toHaveAttribute('role', 'dialog');
  await expect(page).toHaveURL(/\/projects\/project-garden$/);
  await expect.poll(() => isFocused(page.locator('main'))).toBe(true);

  await open();
  await page.keyboard.press('Escape');
  await expect(drawer).not.toHaveAttribute('role', 'dialog');
  await expect.poll(() => isFocused(menu)).toBe(true);

  await open();
  await page.touchscreen.tap(360, 600);
  await expect(drawer).not.toHaveAttribute('role', 'dialog');
  await expect.poll(() => isFocused(menu)).toBe(true);

  // Reached by Tab from the last row, and visible once focused.
  await open();
  const dismiss = drawer.getByRole('button', { name: 'Close navigation' });
  const lastRow = drawer.locator('app-sidebar :is(a[href], button):not([tabindex="-1"])').last();
  await lastRow.focus();
  await expect.poll(() => isFocused(lastRow)).toBe(true);
  await page.keyboard.press('Tab');
  await expect.poll(() => isFocused(dismiss)).toBe(true);
  const box = (await dismiss.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  expect(box.width).toBeGreaterThan(44);
  await page.keyboard.press('Enter');
  await expect(drawer).not.toHaveAttribute('role', 'dialog');
  await expect.poll(() => isFocused(menu)).toBe(true);
  await context.close();
});

test('J7: a resize to 1440 closes the drawer', async ({ page }) => {
  await seed('nested-projects');
  await page.setViewportSize({ width: 375, height: 812 });
  await page.goto('/projects/project-cabinets');
  await page.getByRole('button', { name: 'Menu', exact: true }).click();
  await expect(page.locator('#shell-navigation')).toHaveAttribute('role', 'dialog');
  await page.setViewportSize({ width: 1440, height: 900 });
  await expect(page.locator('#shell-navigation')).not.toHaveAttribute('role', 'dialog');
  await expect(page.getByRole('button', { name: 'Menu', exact: true })).toHaveCount(0);
  await expect(page.locator('app-sidebar [aria-current="page"]')).toHaveAccessibleName('Cabinets');
});

/*
 * Step 12: the journeys (Acceptance item 4), on `nested-projects` unless named; each reseeds. All run at
 * 1440 with a mouse; J1, J4, J5, J6, J7 and J8 again at 375 by touch; J3, J5, J6 and J9 by keyboard
 * alone (focus moves only by Tab and keys; `locator.press` is a key press on the focused control).
 */

type Device = 'desktop' | 'phone';
const ROOT = 'project-renovation';

/** A 1440 mouse page or a 375 touch page in its own context. */
const open = async (browser: import('@playwright/test').Browser, device: Device) => {
  const context = await browser.newContext(device === 'desktop'
    ? { viewport: { width: 1440, height: 900 } }
    : { viewport: { width: 375, height: 812 }, hasTouch: true, isMobile: true });
  return { context, page: await context.newPage() };
};

/** The words of a link's text that are drawn on more than one line, i.e. broken inside the word. */
const wordsSplitAcrossLines = (link: Locator): Promise<string[]> =>
  link.evaluate((element) => {
    const split: string[] = [];
    const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      for (const match of (node.textContent ?? '').matchAll(/\S+/g)) {
        const range = document.createRange();
        range.setStart(node, match.index);
        range.setEnd(node, match.index + match[0].length);
        if (new Set([...range.getClientRects()].map((rect) => Math.round(rect.top))).size > 1) split.push(match[0]);
      }
    }
    return split;
  });

const navTree = (page: Page) => page.getByRole('navigation', { name: 'Workspace' });
const drawer = (page: Page) => page.locator('#shell-navigation');
const menuButton = (page: Page) => page.getByRole('button', { name: 'Menu', exact: true });
const focusInside = (locator: Locator) => locator.evaluate((element) => element.contains(document.activeElement));
const heading = (page: Page) => page.locator('main h1').first();

/** Opens the phone drawer and waits for its entrance to finish, so boxes measure where they rest. */
const openDrawer = async (page: Page) => {
  await menuButton(page).tap();
  await expect(drawer(page)).toHaveAttribute('role', 'dialog');
  await page.locator('.side').evaluate((side) => Promise.all(side.getAnimations().map((animation) => animation.finished)));
};

/**
 * J1's places: the URL and the current item's name, less any status mark. `/calendar` and `/search` left the list in
 * Slice 85.4 (RP): the tree does not hold them until they are built, and they mark nothing current (JP).
 */
const PLACES = [
  ['/app', 'Home'],
  [`/projects/${ROOT}`, 'Home renovation'],
  ['/projects/project-kitchen', 'Kitchen'],
  ['/projects/project-cabinets', 'Cabinets'],
  ['/projects/project-legacy', 'Legacy attic'],
  ['/projects/project-legacy-child', 'Legacy shelving'],
] as const;

/** The current item's drawn edge, so a neighbour without it can be told apart. */
const edgeOf = (item: Locator) => item.evaluate((element) => {
  const style = getComputedStyle(element);
  return [style.borderInlineStartStyle, style.borderInlineStartWidth, style.borderInlineStartColor, style.outlineStyle, style.outlineWidth, style.boxShadow].join('|');
});

for (const device of ['desktop', 'phone'] as const) {
  test(`J1 (${device}): one current item per place, named as the page's h1 and in the title; a shape under forced colours`, async ({ browser }) => {
    test.setTimeout(180_000);
    await seed('nested-projects');
    const { context, page } = await open(browser, device);
    for (const forcedColors of ['none', 'active'] as const) {
      await page.emulateMedia({ forcedColors });
      for (const [url, name] of PLACES) {
        await page.goto(url);
        await expect(heading(page)).toBeVisible();
        if (device === 'phone') await openDrawer(page);
        const current = navTree(page).locator('[aria-current="page"]');
        await expect(current, url).toHaveCount(1);
        await expect(current, url).toHaveAccessibleName(new RegExp(`^${name.replace(/[&]/g, '\\$&')}( Archived)?$`));
        await expect(heading(page), url).toHaveText(name);
        expect(await page.title(), url).toContain(name);
        if (forcedColors === 'active') {
          const neighbour = navTree(page).locator('a.tree-link:not([aria-current])').first();
          // The weight differs on every place, so only the drawn edge is compared (a lost bar must fail).
          expect(await edgeOf(current), url).not.toBe(await edgeOf(neighbour));
          expect(await current.evaluate((element) => getComputedStyle(element).borderInlineStartStyle), url).toBe('solid');
        }
        if (device === 'phone') {
          await page.keyboard.press('Escape');
          await expect(drawer(page)).not.toHaveAttribute('role', 'dialog');
        }
      }
    }
    await context.close();
  });
}

test('J1: Q5 (d): the root’s first page is called by its project, not "Home", in Archive’s origins and a fallback notice', async ({ page }) => {
  await seed('nested-projects');
  await page.goto(`/projects/${ROOT}/pages/archive`);
  const origins = page.locator('[data-archived-origin]');
  await expect(origins.first()).toBeVisible();
  for (const text of await origins.allInnerTexts()) expect(text.split(/\s*›\s*|:\s*/).map((step) => step.trim())).not.toContain('Home');
  await setPageEnabled(ROOT, 'reflections', false);
  await page.goto(`/projects/${ROOT}/pages/reflections`);
  const notice = page.locator('[data-page-notice] span').first();
  await expect(notice).toBeVisible();
  expect((await notice.innerText()).replaceAll('Home renovation', '')).not.toMatch(/\bHome\b/);
});

test('J1: collapsing the project shows Home renovation as the location with nothing current; Kitchen’s pill returns to the root level', async ({ page }) => {
  await seed('nested-projects');
  await page.goto('/projects/project-cabinets');
  await page.getByRole('button', { name: 'Hide Home renovation’s pages' }).click();
  await expect(navTree(page).locator('[aria-current="location"]')).toHaveAccessibleName(/Home renovation/);
  await expect(navTree(page).locator('[aria-current="page"]')).toHaveCount(0);
  await page.getByRole('navigation', { name: 'Breadcrumb' }).getByRole('link', { name: 'Kitchen' }).click();
  await expect(page).toHaveURL(/\/projects\/project-kitchen$/);
  await expect(navTree(page).locator('[data-nav-root]')).toBeVisible();
  await expect(navTree(page).locator('[aria-current="page"]')).toHaveAccessibleName('Kitchen');
});

test('J2: one tree: Kitchen has one link in the tree and no "Show project navigation"', async ({ page }) => {
  await seed('nested-projects');
  await page.goto('/projects/project-kitchen');
  await expect(heading(page)).toHaveText('Kitchen');
  await expect(navTree(page).locator('a[href="/projects/project-kitchen"]')).toHaveCount(1);
  await expect(page.getByRole('button', { name: 'Show project navigation' })).toHaveCount(0);
  await expect(page.getByRole('link', { name: 'Show project navigation' })).toHaveCount(0);
});

test('J3 (keyboard): the first Tab is Skip to content into main; every place has one main and opens on its h1', async ({ page }) => {
  await seed('nested-projects');
  await page.goto('/projects/project-cabinets');
  await expect(heading(page)).toHaveText('Cabinets');
  await page.keyboard.press('Tab');
  await expect(page.getByRole('link', { name: 'Skip to content' })).toBeFocused();
  await page.keyboard.press('Enter');
  await expect.poll(() => focusInside(page.locator('main'))).toBe(true);
  for (const [url, name] of PLACES) {
    await page.goto(url);
    await expect(heading(page), url).toHaveText(name);
    await expect(page.locator('main'), url).toHaveCount(1);
    const first = await page.evaluate(() => document.querySelector('h1, h2, h3, h4, h5, h6')?.tagName);
    expect(first, url).toBe('H1');
  }
});

for (const device of ['desktop', 'phone'] as const) {
  test(`J4 (${device}): the breadcrumb: path, current text, themed pills with a focus ring${device === 'phone' ? ', 44 px tall' : ''}`, async ({ browser }) => {
    await seed('nested-projects');
    const { context, page } = await open(browser, device);
    await page.goto('/projects/project-cabinets');
    const crumbs = page.getByRole('navigation', { name: 'Breadcrumb' });
    await expect(crumbs.locator('li')).toHaveText(['Home renovation', /Kitchen/, /Cabinets/]);
    await expect(crumbs.locator('li').last().locator('[aria-current="page"]')).toHaveText('Cabinets');
    const links = crumbs.getByRole('link');
    // Slice 85.1 R9 changes this with intent: a phone header shows only the parent step ("‹ Kitchen"); the
    // full trail is in the sidebar, and the other steps are not drawn here.
    if (device === 'phone') await expect(links).toHaveText(['Kitchen']);
    else await expect(links).toHaveCount(2);
    for (const link of await links.all()) {
      const rest = await link.evaluate((element) => {
        const style = getComputedStyle(element);
        return { decoration: style.textDecorationLine, background: style.backgroundColor, height: element.getBoundingClientRect().height, ring: `${style.outlineStyle} ${style.outlineWidth} ${style.boxShadow}` };
      });
      expect(rest.decoration).not.toContain('underline');
      expect(rest.background).not.toBe('rgba(0, 0, 0, 0)');
      if (device === 'phone') expect(rest.height).toBeGreaterThanOrEqual(44);
      await link.focus();
      await page.keyboard.press('Shift+Tab');
      await page.keyboard.press('Tab');
      await expect(link).toBeFocused();
      const ring = await link.evaluate((element) => {
        const style = getComputedStyle(element);
        return { outline: style.outlineStyle, width: parseFloat(style.outlineWidth), shadow: style.boxShadow };
      });
      expect(ring.outline !== 'none' && ring.width > 0 || ring.shadow !== 'none').toBe(true);
      // Step 14 review: the ring is drawn by focus, not a resting style that would pass anyway.
      expect(`${ring.outline} ${ring.width}px ${ring.shadow}`).not.toBe(rest.ring);
    }
    if (device === 'desktop') {
      const underlined = await navTree(page).evaluate((root) => [...root.querySelectorAll('a')].filter((item) => getComputedStyle(item).textDecorationLine.includes('underline')).length);
      expect(underlined).toBe(0);
    }
    await (device === 'phone' ? links.filter({ hasText: 'Kitchen' }).tap() : links.filter({ hasText: 'Kitchen' }).click());
    await expect(page).toHaveURL(/\/projects\/project-kitchen$/);
    await expect(heading(page)).toHaveText('Kitchen');
    await page.goto('/settings/agents');
    await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).locator('li')).toHaveText(['Settings', /AI & Agents/]);
    await context.close();
  });
}

test('J7: at 375 Cabinets’s breadcrumb shows the path and the header is at most 230 px with the drawer closed', async ({ browser }) => {
  await seed('nested-projects');
  const { context, page } = await open(browser, 'phone');
  await page.goto('/projects/project-cabinets');
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).locator('li')).toHaveText(['Home renovation', /Kitchen/, /Cabinets/]);
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' })).toBeVisible();
  const header = (await page.locator('header.project-header').boundingBox())!;
  // Slice 81.1 (Gate 2): 203 plus the name's own 27 px row under the actions.
  expect(header.height).toBeLessThanOrEqual(203 + 27);
  await context.close();
});

for (const device of ['desktop', 'phone'] as const) {
  test(`J8 (${device}): archived places are current and marked, pass contrast in both themes, and leave the tree when left`, async ({ browser }) => {
    test.setTimeout(120_000);
    await seed('nested-projects');
    const { context, page } = await open(browser, device);
    const scope = () => (device === 'phone' ? '#shell-navigation' : 'app-sidebar');
    for (const theme of ['dark', 'light'] as const) {
      await page.emulateMedia({ colorScheme: theme });
      await page.goto('/projects/project-legacy');
      await page.evaluate((choice) => localStorage.setItem('cwm.theme', choice), theme);
      await page.reload();
      await expect(page.locator('html')).toHaveAttribute('data-theme', theme);
      if (device === 'phone') await openDrawer(page);
      await expect(navTree(page).locator('[aria-current="page"]')).toHaveAccessibleName('Legacy attic Archived');
      expect((await new AxeBuilder({ page }).include(scope()).withRules(['color-contrast']).analyze()).violations, theme).toEqual([]);
      if (device === 'phone') await page.keyboard.press('Escape');

      await page.goto('/projects/project-legacy-child');
      if (device === 'phone') await openDrawer(page);
      await expect(navTree(page).locator('[aria-current="page"]')).toHaveAccessibleName(/^Legacy shelving/);
      const attic = page.locator('app-sidebar li[data-nav-work-id="project-legacy"]');
      await expect(attic.locator(':scope > .tree-row > a')).toHaveAccessibleName('Legacy attic Archived');
      // Real use (step 15): beside its mark and disclosure in the drawer, the name broke inside a word ("Lega|cy").
      expect(await wordsSplitAcrossLines(attic.locator(':scope > .tree-row > a')), theme).toEqual([]);
      await expect(attic.locator('li[data-nav-work-id="project-legacy-child"]')).toHaveCount(1);
      expect((await new AxeBuilder({ page }).include(scope()).withRules(['color-contrast']).analyze()).violations, theme).toEqual([]);
      if (device === 'phone') await page.keyboard.press('Escape');
    }
    await page.goto('/projects/project-kitchen');
    await expect(heading(page)).toHaveText('Kitchen');
    await expect(page.locator('app-sidebar [data-nav-work-id^="project-legacy"]')).toHaveCount(0);
    await expect(page.locator('app-sidebar')).not.toContainText('No workstreams yet');
    // Leaving Legacy attic itself (not only its child) removes it too.
    await page.goto('/projects/project-legacy');
    await expect(page.locator('app-sidebar li[data-nav-work-id="project-legacy"]')).toHaveCount(1);
    await page.goto('/projects/project-kitchen');
    await expect(heading(page)).toHaveText('Kitchen');
    await expect(page.locator('app-sidebar [data-nav-work-id^="project-legacy"]')).toHaveCount(0);
    await context.close();
  });
}

test('J10: five levels under Cabinets: the deepest current, its ancestors open, and the breadcrumb names all eight', async ({ page }) => {
  await seed('nested-projects');
  let parent = 'project-cabinets';
  const ids: string[] = [];
  const { workspace } = await api.get<{ workspace: { id: string } }>('/api/me');
  for (const level of [1, 2, 3, 4, 5]) ids.push(parent = (await createProject({ workspaceId: workspace.id, kind: 'subproject', parentProjectId: parent, name: `Level ${level}` } as never)).id);
  await page.goto(`/projects/${parent}`);
  await expect(page.locator('app-sidebar [aria-current="page"]')).toHaveAccessibleName('Level 5');
  for (const id of ['project-kitchen', 'project-cabinets', ...ids.slice(0, 4)]) {
    await expect(page.locator(`app-sidebar li[data-nav-work-id="${id}"] > .tree-row > [data-nav-disclosure]`), id).toHaveAttribute('aria-expanded', 'true');
  }
  await expect(page.getByRole('navigation', { name: 'Breadcrumb' }).locator('li')).toHaveText(['Home renovation', 'Kitchen', 'Cabinets', 'Level 1', 'Level 2', 'Level 3', 'Level 4', 'Level 5'].map((name, index) => (index === 0 ? name : new RegExp(name))));
});

test('J11: at 1024×768 the tree is at most 256 px, the first section is in view, and the tree stays while main scrolls', async ({ page }) => {
  await seed('nested-projects');
  await page.setViewportSize({ width: 1024, height: 768 });
  await page.goto(`/projects/${ROOT}`);
  const nav = navTree(page);
  await expect(nav).toBeVisible();
  expect((await nav.boundingBox())!.width).toBeLessThanOrEqual(256);
  const frame = page.locator('app-project-section-frame').first();
  await expect(frame).toBeVisible();
  const top = (await frame.boundingBox())!.y;
  expect(top).toBeGreaterThanOrEqual(0);
  expect(top).toBeLessThan(768);
  const before = (await nav.boundingBox())!.y;
  await page.locator('main').hover();
  await page.mouse.wheel(0, 1200);
  await expect.poll(() => page.evaluate(() => Math.max(window.scrollY, document.querySelector('main')!.scrollTop, ...[...document.querySelectorAll('main, main *')].map((element) => element.scrollTop)))).toBeGreaterThan(0);
  await expect(nav).toBeInViewport();
  await expect.poll(async () => (await nav.boundingBox())!.y).toBe(before);
});

test('J12: document titles, most specific first', async ({ page }) => {
  await seed('nested-projects');
  for (const [url, title] of [
    ['/projects/project-cabinets', 'Cabinets · Home renovation · Canvas Work Manager'],
    [`/projects/${ROOT}/pages/todos`, 'Todos · Home renovation · Canvas Work Manager'],
    ['/settings/agents', 'AI & Agents · Settings · Canvas Work Manager'],
    ['/projects/project-does-not-exist', 'Project not available · Canvas Work Manager'],
  ] as const) {
    await page.goto(url);
    await expect(page, url).toHaveTitle(title);
  }
});
