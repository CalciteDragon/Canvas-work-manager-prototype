import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { seed, setClock } from './seed';
import { wordBreaks } from './text-breaks';

/**
 * Slice 81.1's journeys (Acceptance item 4): on Home and the Archive page every row's title reads as whole
 * words from 320 to 1440 px, each page has one gutter, and the Markdown editor opens with its text and its
 * Save in view. "Breaks inside a word" is `text-breaks.ts`; a gutter is read from computed styles.
 */

const SEED_NOW = '2026-08-24T16:00:00.000Z';
const ARCHIVE = '/projects/project-renovation/pages/archive';
const SIZES = { 320: 640, 375: 812, 1024: 768, 1440: 900 } as const;
type Width = keyof typeof SIZES;

/** A fresh page at a width; 375 and 320 are a touch phone. */
const open = async (browser: Browser, width: Width, height: number = SIZES[width]) => {
  const phone = width < 768;
  const context = await browser.newContext({ baseURL: 'http://localhost:4200', viewport: { width, height }, hasTouch: phone, isMobile: phone, colorScheme: 'light' });
  return { context, page: await context.newPage() };
};

const box = async (locator: Locator) => {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error('not rendered');
  return rect;
};

/** An element's content box, left edge and width, from its computed border and padding. */
const contentBox = (locator: Locator) => locator.evaluate(e => {
  const r = e.getBoundingClientRect();
  const s = getComputedStyle(e);
  const left = r.left + parseFloat(s.borderLeftWidth) + parseFloat(s.paddingLeft);
  const right = r.right - parseFloat(s.borderRightWidth) - parseFloat(s.paddingRight);
  return { left, width: right - left };
});

const lineHeight = (locator: Locator) => locator.evaluate(e => parseFloat(getComputedStyle(e).lineHeight));

const archive = async (page: Page) => {
  await page.goto(ARCHIVE);
  await expect(page.locator('[data-archived-item]').first()).toBeVisible();
};

test.beforeEach(async () => {
  await seed('nested-projects');
  await setClock(SEED_NOW);
});

// J3 (R1, Open question 1 (a)): an Archive row reads name, facts, then its restore control, in one column.
for (const width of [320, 375, 1024, 1440] as const) {
  test(`J3: at ${width} each Archive row puts its whole name above its facts and its restore control`, async ({ browser }) => {
    const { context, page } = await open(browser, width);
    await archive(page);
    for (const name of ['Legacy attic', 'Markdown', 'Old permit copy']) {
      const row = page.locator('[data-archived-item]', { hasText: name });
      const title = row.locator('[data-archived-name]');
      await expect(title).toHaveText(name);
      expect(await wordBreaks(title), `${name}: no break inside a word`).toEqual([0]);
      const [content, nameBox, facts, control, line] = await Promise.all([
        contentBox(row), box(title), box(row.locator('.archived-region__identity')),
        box(row.locator('[data-archived-restore], app-restore-status-choice')), lineHeight(title),
      ]);
      expect(Math.abs(nameBox.x - content.left), `${name}: no empty column before it`).toBeLessThanOrEqual(1);
      expect(Math.abs(nameBox.width - content.width), `${name}: the row's width`).toBeLessThanOrEqual(1);
      expect(nameBox.height, `${name}: one line`).toBeLessThan(2 * line);
      expect(facts.y).toBeGreaterThanOrEqual(nameBox.y + nameBox.height - 1);
      expect(control.y).toBeGreaterThanOrEqual(facts.y + facts.height - 1);
      expect(Math.abs(control.x - nameBox.x), `${name}: the control at the name's left edge`).toBeLessThanOrEqual(1);
    }
    // T09's path, unchanged: Restore takes the item off the list.
    await page.getByRole('button', { name: 'Restore Old permit copy' }).click();
    await expect(page.locator('[data-archived-item]', { hasText: 'Old permit copy' })).toHaveCount(0);
    await context.close();
  });
}

// J2 (R2, Open question 2 (a)): Home and the Archive page add no gutter of their own.
for (const seedName of ['busy-week', 'overdue-chaos']) for (const width of [375, 1440] as const) {
  test(`J2: at ${width} on ${seedName}, Home's grid starts at the workspace's content edge and takes its width`, async ({ browser }) => {
    await seed(seedName);
    await setClock(SEED_NOW);
    const { context, page } = await open(browser, width);
    await page.goto('/app');
    const grid = page.locator('.dashboard__grid');
    await expect(grid).toBeVisible();
    const [workspace, rect] = await Promise.all([contentBox(page.locator('main.workspace')), box(grid)]);
    expect(Math.abs(rect.x - workspace.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(rect.width - workspace.width)).toBeLessThanOrEqual(1);
    await context.close();
  });
}

for (const width of [375, 1440] as const) {
  test(`J2: at ${width} the Archive list starts at the project track's content edge, under the header card`, async ({ browser }) => {
    const { context, page } = await open(browser, width);
    await archive(page);
    const [track, region, header] = await Promise.all([
      contentBox(page.locator('.project-workspace__main')), box(page.locator('[data-archived-region]')), box(page.locator('app-project-header').first()),
    ]);
    expect(Math.abs(region.x - track.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(region.x - header.x)).toBeLessThanOrEqual(1);
    await context.close();
  });
}

// J5 (R4, W2-022): opening the Markdown editor shows its textarea and its Save inside the workspace's visible box.
const scrolls = (page: Page) => page.evaluate(() => [scrollY, ...[...document.querySelectorAll('main.workspace, .project-workspace__main')].map(e => e.scrollTop)]);
const openEditor = async (page: Page, touch: boolean) => {
  const edit = page.getByRole('button', { name: /^Edit Markdown for/ }).first();
  await expect(edit).toBeVisible();
  if (touch) await edit.tap(); else await edit.click();
  const source = page.locator('app-markdown-source-editor [data-markdown-source]');
  await expect(source).toBeFocused();
  const editor = page.locator('app-markdown-source-editor');
  const [visible, textarea, save] = await Promise.all([
    page.locator('main.workspace').evaluate(e => { const r = e.getBoundingClientRect(); return { top: Math.max(0, r.top), bottom: Math.min(innerHeight, r.bottom) }; }),
    box(source), box(editor.locator('[data-markdown-save]')),
  ]);
  expect(textarea.y, 'the textarea starts in view').toBeGreaterThanOrEqual(visible.top - 1);
  expect(save.y + save.height, 'Save ends in view').toBeLessThanOrEqual(visible.bottom + 1);
  await expect(editor.locator('.button--primary')).toHaveCount(1);
  await expect(editor.locator('.button--primary')).toHaveText('Save');
};

for (const height of [600, 812]) {
  test(`J5: at 375×${height} with touch, Edit opens the editor with its textarea and Save in view`, async ({ browser }) => {
    const { context, page } = await open(browser, 375, height);
    await page.goto('/projects/project-kitchen');
    await openEditor(page, true);
    await context.close();
  });
}

test('J5: at 1440×900 with a mouse, Edit opens the editor in view and moves nothing when it already is', async ({ browser }) => {
  const { context, page } = await open(browser, 1440);
  await page.goto('/projects/project-kitchen');
  // The section at the top of the workspace, so the opened editor fits below it without a scroll.
  await page.locator('[data-section-frame]', { has: page.getByRole('button', { name: /^Edit Markdown for/ }) }).first().evaluate(e => e.scrollIntoView({ block: 'start' }));
  const before = await scrolls(page);
  await openEditor(page, false);
  expect(await scrolls(page)).toEqual(before);
  await context.close();
});

