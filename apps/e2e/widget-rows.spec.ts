import { expect, test, type Locator, type Page } from '@playwright/test';
import { seed, setClock } from './seed';

/**
 * Home's widget rows put the title on a line of its own above the meta, at every width
 * (the user's request at Slice 84's Gate 2, `note-2026-12-04-005`; comb record C82-L1-001).
 * At 1024 a tile is about 400 px wide, and a title beside "In progress High priority Due 18 Aug
 * 2026 Overdue" was left 50 px and broke inside words ("Export legacy record s").
 */

const SEED_NOW = '2026-08-24T16:00:00.000Z';

const box = async (locator: Locator) => {
  const rect = await locator.boundingBox();
  if (!rect) throw new Error('not rendered');
  return rect;
};

const expectStacked = async (row: Locator) => {
  const [r, title, meta] = await Promise.all([
    box(row), box(row.locator('.object-row__title')), box(row.locator('.object-row__meta')),
  ]);
  expect(title.width).toBeGreaterThanOrEqual(r.width / 2);
  expect(meta.y).toBeGreaterThanOrEqual(title.y + title.height - 1);
};

const home = async (page: Page, width: number, height: number) => {
  await seed('overdue-chaos');
  await setClock(SEED_NOW);
  await page.setViewportSize({ width, height });
  await page.goto('/app');
  await expect(page.locator('[data-widget-task]').first()).toBeVisible();
};

test('at 1024×768 on overdue-chaos, a Today title is wide and sits above its meta', async ({ page }) => {
  await home(page, 1024, 768);
  const row = page.locator('[data-dashboard-tile][data-widget-type="today"] [data-widget-task]', { hasText: 'Export legacy records' });
  await expectStacked(row);
  // One line: the title has the row's width, so no word is split.
  const title = await box(row.locator('.object-row__title'));
  expect(title.height).toBeLessThan(2 * 24);
});

for (const [width, height] of [[375, 812], [1024, 768], [1440, 900]] as const) {
  test(`at ${width}, every Home widget row stacks its title above its meta`, async ({ page }) => {
    await home(page, width, height);
    const rows = page.locator('.widget-row.object-row');
    const count = await rows.count();
    expect(count).toBeGreaterThan(4);
    for (let index = 0; index < count; index += 1) await expectStacked(rows.nth(index));
  });
}

// The same pattern for Recent Agent Activity (C82-L1-009): the event's words above its badge and time.
for (const [width, height] of [[375, 812], [1024, 768], [1440, 900]] as const) {
  test(`at ${width} on agent-heavy, every activity row puts its words above its badge and time`, async ({ page }) => {
    await seed('agent-heavy');
    await setClock(SEED_NOW);
    await page.setViewportSize({ width, height });
    await page.goto('/app');
    const rows = page.locator('[data-dashboard-tile][data-widget-type="recent_agent_activity"] [data-activity-entry]');
    await expect(rows.first()).toBeVisible();
    for (let index = 0; index < await rows.count(); index += 1) {
      const row = rows.nth(index);
      const [r, body, badge, time] = await Promise.all([
        box(row), box(row.locator('.activity__body')), box(row.locator('[data-actor-badge]')), box(row.locator('[data-activity-time]')),
      ]);
      expect(body.width).toBeGreaterThanOrEqual(r.width / 2);
      expect(badge.y).toBeGreaterThanOrEqual(body.y + body.height - 1);
      expect(time.y).toBeGreaterThanOrEqual(body.y + body.height - 1);
    }
  });
}
