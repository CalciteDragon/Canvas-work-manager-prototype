import { expect, test } from '@playwright/test';
import { api, seed } from './seed';

test('mixed-width Grid drag holds each target until the pointer clears its boundary', async ({ page }) => {
  await seed('busy-week');
  const project = 'project-launch';
  const url = `/api/projects/${project}/sections?pageId=page-${project}`;
  const getSections = async () => (await api.get<{ id: string; position: number }[]>(url)).sort((a, b) => a.position - b.position);
  const [first, second, third] = await getSections();
  for (const [section, width] of [[first!, 12], [second!, 4], [third!, 6]] as const) {
    await api.patch(`/api/sections/${section.id}`, { columnSpan: width });
  }
  await page.setViewportSize({ width: 1500, height: 1300 });
  await page.goto(`/projects/${project}`);
  const items = page.locator('[data-section-canvas] > [data-section-item]');
  const slot = page.locator('.section-canvas > .cdk-drag-placeholder');
  await expect(items.nth(2)).toBeVisible();
  const [a, b, c] = await Promise.all([0, 1, 2].map((i) => items.nth(i).boundingBox()));
  expect(b!.y).toBe(c!.y);
  const seam = (b!.x + b!.width + c!.x) / 2;
  const rowSeam = (a!.y + a!.height + b!.y) / 2;
  const y = b!.y + 35;
  const moves: number[] = [];
  page.on('request', (request) => {
    if (request.url().endsWith(`/api/sections/${second!.id}/move`)) moves.push(request.postDataJSON().position);
  });

  const pick = async () => {
    const grip = await items.nth(1).locator('[data-section-drag-handle]').boundingBox();
    await page.mouse.move(grip!.x + grip!.width / 2, grip!.y + grip!.height / 2);
    await page.mouse.down();
    await page.mouse.move(seam - 35, y, { steps: 12 });
    await expect(slot).toBeVisible();
  };
  const moveTo = async (x: number, y: number, index: number) => {
    await page.mouse.move(x, y, { steps: 5 });
    await expect.poll(() => slot.evaluate((el) => Number((el as HTMLElement).style.order))).toBe(index);
  };

  await pick();
  await moveTo(seam + 30, y, 2);
  for (const x of [seam - 3, seam + 4, seam - 4, seam + 2]) await moveTo(x, y, 2);
  await moveTo(seam - 35, y, 1);
  await moveTo(seam - 35, rowSeam - 25, 0);
  await moveTo(seam - 35, rowSeam + 3, 0);
  await moveTo(seam + 35, y, 2);
  await page.mouse.move(b!.x - 50, y);
  await page.mouse.up();
  await expect(slot).toHaveCount(0);
  expect(moves).toEqual([]);
  expect((await getSections())[1]?.id).toBe(second!.id);

  await pick();
  await moveTo(seam + 30, y, 2);
  await page.mouse.up();
  await expect(slot).toHaveCount(0);
  await expect.poll(async () => (await getSections())[2]?.id).toBe(second!.id);
  expect(moves).toEqual([2]);
  await page.reload();
  await expect(items.nth(2)).toHaveAttribute('data-section-id', second!.id);
});
