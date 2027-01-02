import { expect, test, type Browser, type Locator, type Page } from '@playwright/test';
import { api, seed, setClock } from './seed';
import { collectWordBreaks, wordBreaks } from './text-breaks';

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
  const context = await browser.newContext({ baseURL: process.env['CWM_E2E_WEB'] ?? 'http://localhost:4200', viewport: { width, height }, hasTouch: phone, isMobile: phone, colorScheme: 'light' });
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

// J3 (Slice 81.1 R1; Slice 85.2 R10 changes it with intent): an Archive item reads its whole name on its line, its
// restore control on that row or directly under it, then the facts.
for (const width of [320, 375, 1024, 1440] as const) {
  test(`J3: at ${width} each Archive item keeps its name whole, its restore control beside or under it, and the facts after`, async ({ browser }) => {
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
      expect(nameBox.height, `${name}: one line`).toBeLessThan(2 * line);
      const beside = control.y < nameBox.y + nameBox.height && control.x >= nameBox.x + nameBox.width - 1;
      const under = control.y >= nameBox.y + nameBox.height - 1 && Math.abs(control.x - nameBox.x) <= 1;
      expect(beside || under, `${name}: the control on the name's row or directly under it`).toBe(true);
      expect(facts.y, `${name}: the facts after the name and the control`).toBeGreaterThanOrEqual(Math.max(nameBox.y + nameBox.height, control.y + control.height) - 1);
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
  test(`J2: at ${width} the Archive list takes the dialog content edge, with one gutter`, async ({ browser }) => {
    const { context, page } = await open(browser, width);
    await archive(page);
    const dialog = page.locator('dialog[open][data-project-archive-dialog]');
    const [track, region, header] = await Promise.all([
      contentBox(dialog), box(dialog.locator('[data-archived-region]')), box(dialog.locator('#archive-dialog-title')),
    ]);
    expect(Math.abs(region.x - track.left)).toBeLessThanOrEqual(1);
    expect(Math.abs(region.x - header.x)).toBeLessThanOrEqual(1);
    expect(region.x + region.width).toBeLessThanOrEqual(track.left + track.width + 1);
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

/** How many descendants of a row end past its right edge. */
const pastRow = (row: Locator) => row.evaluate(r => {
  const edge = r.getBoundingClientRect().right + 1;
  return [...r.querySelectorAll('*')].filter(d => d.getBoundingClientRect().right > edge).length;
});

const home = async (page: Page) => {
  await page.goto('/app');
  await expect(page.locator('[data-dashboard-tile]').first()).toBeVisible();
  await expect(page.locator('.widget-row, [data-activity-entry]').first()).toBeVisible();
};

/** No break inside a word, the title at least half its row, and nothing past the row's edge. */
const expectWhole = async (row: Locator, title: Locator) => {
  expect(await wordBreaks(title)).toEqual([0]);
  const [r, t] = await Promise.all([box(row), box(title)]);
  expect(t.width).toBeGreaterThanOrEqual(r.width / 2);
  expect(await pastRow(row)).toBe(0);
};

// J1 (R3): PR #14's stacked rows answer the thirteen dashboard records, on the records' own seeds and widths.
test('J1: at 1024 the records’ rows read whole: Today on overdue-chaos and the first Recent Progress row on three seeds', async ({ browser }) => {
  for (const [seedName, tile, text] of [
    ['overdue-chaos', 'today', 'Export legacy records'],
    ['busy-week', 'recent_progress', 'Approve homepage copy'],
    ['nested-projects', 'recent_progress', 'Approve the lighting plan'],
    ['agent-heavy', 'recent_progress', 'Configure deployment'],
  ] as const) {
    await seed(seedName);
    await setClock(SEED_NOW);
    const { context, page } = await open(browser, 1024);
    await home(page);
    const row = page.locator(`[data-dashboard-tile][data-widget-type="${tile}"] [data-widget-task]`).first();
    if (tile === 'today') await expect(page.locator('[data-dashboard-tile][data-widget-type="today"] [data-widget-task]', { hasText: text })).toHaveCount(1);
    else await expect(row).toContainText(text);
    const target = tile === 'today' ? page.locator('[data-dashboard-tile][data-widget-type="today"] [data-widget-task]', { hasText: text }) : row;
    await expectWhole(target, target.locator('.object-row__title'));
    await context.close();
  }
});

test('J1: at 375 on agent-heavy every Recent Agent Activity row reads whole', async ({ browser }) => {
  await seed('agent-heavy');
  await setClock(SEED_NOW);
  const { context, page } = await open(browser, 375);
  await home(page);
  const rows = page.locator('[data-dashboard-tile][data-widget-type="recent_agent_activity"] [data-activity-entry]');
  expect(await rows.count()).toBeGreaterThan(0);
  for (let index = 0; index < await rows.count(); index += 1) await expectWhole(rows.nth(index), rows.nth(index).locator('.activity__body'));
  await context.close();
});

for (const seedName of ['personal-workspace', 'busy-week', 'nested-projects', 'overdue-chaos', 'agent-heavy']) {
  test(`J1: on ${seedName}, no Home row breaks inside a word at 375, 1024 or 1440`, async ({ browser }) => {
    await seed(seedName);
    await setClock(SEED_NOW);
    for (const width of [375, 1024, 1440] as const) {
      const { context, page } = await open(browser, width);
      await home(page);
      const counts = await wordBreaks(page.locator('.widget-row, [data-activity-entry]'));
      expect(counts.length).toBeGreaterThan(0);
      expect(counts.every(n => n === 0), `${width}: ${counts.join(',')}`).toBe(true);
      await context.close();
    }
  });
}

// The helper's controls (R3.2): a 40-letter word has nowhere to break but inside, and counts; a hyphen's break does not.
test('text-breaks: an archived name with a 40-letter word wraps inside its row at 320 and counts as breaks', async ({ browser }) => {
  const word = 'Supercalifragilisticexpialidociousnessly';
  expect(word).toHaveLength(40);
  const { task } = await api.post<{ task: { id: string } }>('/api/tasks', { projectId: 'project-renovation', sectionId: 'section-project-renovation-tasks', title: `${word} plan` });
  await api.post(`/api/tasks/${task.id}/archive`, {});
  const { context, page } = await open(browser, 320);
  await archive(page);
  const row = page.locator('[data-archived-item]', { hasText: word });
  const [breaks] = await wordBreaks(row.locator('[data-archived-name]'));
  expect(breaks).toBeGreaterThan(0);
  expect(await pastRow(row)).toBe(0);
  expect(await page.locator('main.workspace').evaluate(e => e.scrollWidth - e.clientWidth)).toBeLessThanOrEqual(1);
  await context.close();
});

// The plan named busy-week's "Complete type-system module" at 320, which wrapped after its hyphen inside Home's old
// 32 px gutter; in the workspace's width it no longer wraps, so the control is an archived name that must.
test('text-breaks: an archived name that wraps after its hyphens at 320 counts no breaks', async ({ browser }) => {
  const title = 'Reconcile cross-team-supplier-invoice-records';
  const { task } = await api.post<{ task: { id: string } }>('/api/tasks', { projectId: 'project-renovation', sectionId: 'section-project-renovation-tasks', title });
  await api.post(`/api/tasks/${task.id}/archive`, {});
  const { context, page } = await open(browser, 320);
  await archive(page);
  const name = page.locator('[data-archived-item]', { hasText: title }).locator('[data-archived-name]');
  const afterHyphen = await name.evaluate(e => {
    const node = [...e.childNodes].find(n => n.nodeType === Node.TEXT_NODE && (n.textContent ?? '').includes('-'))!;
    const text = node.textContent ?? '';
    const rect = (i: number) => { const r = document.createRange(); r.setStart(node, i); r.setEnd(node, i + 1); return r.getBoundingClientRect(); };
    let wraps = 0;
    for (let i = text.indexOf('-'); i > 0 && i < text.length - 1; i = text.indexOf('-', i + 1)) if (rect(i + 1).top >= rect(i - 1).top + rect(i - 1).height / 2) wraps++;
    return wraps;
  });
  expect(afterHyphen, 'the name wraps after a hyphen').toBeGreaterThan(0);
  expect(await wordBreaks(name)).toEqual([0]);
  await context.close();
});

// Slice 81.1 real use: a Task List row's title sits under `.task-row__body`, a `display: contents` box whose own
// rectangle is 0×0. The sheet's sweep must look through such a box, not count its text as hidden.
test('text-breaks: the sweep counts a break under a display: contents wrapper and still skips a 1 px box', async ({ page }) => {
  await page.setContent(`<div style="display: contents"><button style="inline-size: 60px; font: 16px sans-serif; overflow-wrap: anywhere">measurements</button></div>
    <span style="position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; overflow-wrap: anywhere">hiddenwords</span>`);
  const hits = await page.evaluate(collectWordBreaks);
  expect(hits.map(hit => hit.text)).toEqual(['measurements']);
  expect(hits[0]!.breaks).toBeGreaterThan(0);
});

// J4 (R5, L5-018): nothing scrolls sideways at 320, and the header's More and Archive's count stay in view.
test('J4: at 320×640 Home, Archive and Reflections do not scroll sideways', async ({ browser }) => {
  const { context, page } = await open(browser, 320);
  const sideways = () => page.locator('main.workspace').evaluate(e => e.scrollWidth - e.clientWidth);
  const inside = async (locator: Locator) => { const r = await box(locator); expect(r.x).toBeGreaterThanOrEqual(0); expect(r.x + r.width).toBeLessThanOrEqual(320); };
  await home(page);
  expect(await sideways()).toBeLessThanOrEqual(1);
  await archive(page);
  expect(await sideways()).toBeLessThanOrEqual(1);
  await inside(page.getByRole('button', { name: /^More (project|workstream) actions$/ }));
  await inside(page.locator('[data-archive-count]'));
  await page.goto('/projects/project-renovation/pages/reflections');
  await expect(page.getByRole('button', { name: /^More (project|workstream) actions$/ })).toBeVisible();
  expect(await sideways()).toBeLessThanOrEqual(1);
  await inside(page.getByRole('button', { name: /^More (project|workstream) actions$/ }));
  await context.close();
});

test('J4: at 320 on agent-heavy no Home row has a descendant past its edge', async ({ browser }) => {
  await seed('agent-heavy');
  await setClock(SEED_NOW);
  const { context, page } = await open(browser, 320);
  await home(page);
  const rows = page.locator('.widget-row, [data-activity-entry]');
  for (let index = 0; index < await rows.count(); index += 1) expect(await pastRow(rows.nth(index)), `row ${index}`).toBe(0);
  await context.close();
});

// J6 (Gate 2, the user: "i still see word wrap in at least one spot"): below 48rem the project header gives the
// name a line of its own under the icon and the actions, so "Reflections", "Archive" and "Home renovation" read
// whole at 320; at 1024 and up the name stays beside the actions.
const HEADERS = ['/projects/project-renovation', '/projects/project-kitchen', ARCHIVE, '/projects/project-renovation/pages/reflections', '/projects/project-legacy'];
for (const width of [320, 375] as const) {
  test(`J6: at ${width} the project header's name is whole, on the icon's row with only More beside it`, async ({ browser }) => {
    const { context, page } = await open(browser, width);
    for (const route of HEADERS) {
      await page.goto(route);
      const header = page.locator('app-project-header .project-header');
      const name = header.locator('[data-page-heading]');
      await expect(name).toBeVisible();
      expect(await wordBreaks(name), `${route}: no break inside a word`).toEqual([0]);
      const [content, nameBox, actions, icon] = await Promise.all([contentBox(header), box(name), box(header.locator('.project-header__actions')), box(header.locator('[data-project-icon]'))]);
      // Slice 85.1 R9 changes this with intent: only More (the actions) shares the name's row, after it; the
      // history moved to its own row, so the name has the row's width less the icon and More.
      expect(nameBox.x, `${route}: the name starts after the icon`).toBeGreaterThanOrEqual(icon.x + icon.width - 1);
      expect(nameBox.x + nameBox.width, `${route}: the name ends before More`).toBeLessThanOrEqual(actions.x + 1);
      expect(Math.abs(icon.y - actions.y) <= actions.height, `${route}: the icon shares More's row`).toBe(true);
      expect(content.left).toBeLessThanOrEqual(icon.x);
    }
    await context.close();
  });
}

test('J6: at 1024 the project header keeps the name beside the actions', async ({ browser }) => {
  const { context, page } = await open(browser, 1024);
  await page.goto('/projects/project-kitchen');
  const header = page.locator('app-project-header .project-header');
  const [nameBox, actions] = await Promise.all([box(header.locator('[data-page-heading]')), box(header.locator('.project-header__actions'))]);
  expect(nameBox.x + nameBox.width).toBeLessThanOrEqual(actions.x + 1);
  expect(nameBox.y).toBeLessThan(actions.y + actions.height);
  await context.close();
});

// J7 (Step 7 real use, after Gate 2): a row with a control gives its title the row's width on a phone, so no
// Task List or Todos title breaks inside a word. At 320 Kitchen's "Approve the cabinet measurements" had 107 px
// between its checkbox and Remove task and broke "measurement|s"; the sheet's sweep could not see it (2558d25).
for (const width of [320, 375] as const) {
  test(`J7: at ${width} Task List and Todos titles take the row's width and break no word; the controls stay usable`, async ({ browser }) => {
    const { context, page } = await open(browser, width);
    await page.goto('/projects/project-kitchen');
    const title = page.locator('[data-task-title]', { hasText: 'Approve the cabinet measurements' });
    await expect(title).toBeVisible();
    expect(await wordBreaks(title)).toEqual([0]);
    for (const row of await page.locator('[data-task-row]').all()) {
      const [content, name, check, tools] = await Promise.all([
        contentBox(row), box(row.locator('[data-task-title]')), box(row.locator('[data-task-complete]')), box(row.locator('.object-row__tools')),
      ]);
      expect(Math.abs(name.x + name.width - (content.left + content.width)), 'the title reaches the row\'s end').toBeLessThanOrEqual(1);
      expect(check.width).toBeGreaterThanOrEqual(44);
      expect(tools.width).toBeGreaterThanOrEqual(44);
      expect(tools.y, 'Remove task is under the title, not beside it').toBeGreaterThanOrEqual(name.y + name.height - 1);
    }
    expect(await page.evaluate(collectWordBreaks)).toEqual([]);
    await page.locator('[data-task-row]', { hasText: 'Choose appliance finishes' }).locator('[data-task-complete]').tap();
    await expect(page.locator('[data-task-row]', { hasText: 'Choose appliance finishes' }).locator('[data-task-complete]')).toBeChecked();
    await page.getByRole('button', { name: 'Remove task Choose appliance finishes' }).tap();
    await expect(page.locator('[data-task-row]', { hasText: 'Choose appliance finishes' })).toHaveCount(0);

    await page.goto('/projects/project-renovation/pages/todos');
    await expect(page.locator('[data-todo-row]').first()).toBeVisible();
    for (const row of await page.locator('[data-todo-row]').all()) {
      const [content, name] = await Promise.all([contentBox(row), box(row.locator('[data-todo-link]'))]);
      expect(Math.abs(name.x + name.width - (content.left + content.width)), 'the title reaches the row\'s end').toBeLessThanOrEqual(1);
    }
    expect(await page.evaluate(collectWordBreaks)).toEqual([]);
    await context.close();
  });
}
