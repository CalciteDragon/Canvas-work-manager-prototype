import { expect, test } from '@playwright/test';
import { createRoot, seed } from './seed';

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`sidebar selection follows the current row (${reducedMotion})`, async ({ page }) => {
    await seed('nested-projects');
    await page.emulateMedia({ reducedMotion });
    await page.goto('/projects/project-cabinets');
    const sidebar = page.getByRole('navigation', { name: 'Workspace' });
    const previous = sidebar.getByRole('link', { name: 'Cabinets', exact: true });
    const next = sidebar.getByRole('link', { name: 'Kitchen', exact: true });
    const highlight = sidebar.locator('[data-selection-highlight]');
    await expect(previous).toHaveAttribute('aria-current', 'page');
    await expect(highlight).toHaveAttribute('data-positioned', '');
    await highlight.evaluate((el) => {
      el.addEventListener('transitionrun', (event) => {
        if (event instanceof TransitionEvent && event.propertyName === 'transform') el.setAttribute('data-test-slid', '');
      });
    });

    await next.click();
    await expect(next).toHaveAttribute('aria-current', 'page');
    await expect.poll(async () => {
      const row = await next.locator('..').boundingBox();
      const fill = await highlight.boundingBox();
      if (!row || !fill) return Infinity;
      return Math.max(...(['x', 'y', 'width', 'height'] as const).map((key) => Math.abs(row[key] - fill[key])));
    }).toBeLessThan(1);
    await expect(page.locator('.project-header')).toHaveCSS('min-block-size', '250px');
    if (reducedMotion === 'reduce') {
      await expect(highlight).toHaveCSS('transition-property', 'none');
      await expect(highlight).not.toHaveAttribute('data-test-slid', '');
    } else {
      await expect(highlight).toHaveAttribute('data-test-slid', '');
    }
  });
}


test('moving Add page between projects leaves the rows and open branches in place', async ({ page }) => {
  await seed('nested-projects');
  const other = await createRoot('Second project');
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/projects/project-renovation');
  const sidebar = page.getByRole('navigation', { name: 'Workspace' });
  const firstRow = sidebar.locator('[data-project-id="project-renovation"] > .project-root-row');
  const secondRow = sidebar.locator(`[data-project-id="${other.id}"] > .project-root-row`);
  const kitchen = sidebar.getByRole('link', { name: 'Kitchen', exact: true });
  const add = sidebar.getByRole('button', { name: 'Add page' });
  await expect(firstRow.getByRole('button', { name: 'Add page' })).toBeVisible();
  await expect(kitchen).toBeVisible();
  const plus = firstRow.getByRole('button', { name: 'Add page' });
  const paint = (button: typeof plus) => button.evaluate((element) => {
    const style = getComputedStyle(element);
    return [style.backgroundColor, style.borderColor, style.color];
  });
  for (const control of [plus]) {
    await page.mouse.move(4, 4);
    const dimensions = await control.evaluate((element) => {
      const button = element.getBoundingClientRect();
      return [button.height, button.width, element.querySelector('app-icon')!.getBoundingClientRect().height];
    });
    expect(dimensions[0]).toBeCloseTo(26.4, 1);
    expect(dimensions[1]).toBeCloseTo(35.2, 1);
    expect(dimensions[2]).toBeCloseTo(17.6, 1);
    const rest = await paint(control);
    await control.hover();
    await expect.poll(() => paint(control)).toEqual(rest);
  }
  await expect(firstRow.getByRole('link')).toHaveCSS('column-gap', '12px');
  // Calva chunk 1: selecting Kitchen opens its own branch below it, and selecting another project
  // closes this one, so only the rows above a change hold still.
  const rowsAbove = () => Promise.all([firstRow.boundingBox(), kitchen.boundingBox()]);
  const before = await rowsAbove();

  await kitchen.click();
  await expect(kitchen).toHaveAttribute('aria-current', 'page');
  await expect.poll(rowsAbove).toEqual(before);

  await secondRow.getByRole('link').click();
  await expect(secondRow.getByRole('link')).toHaveAttribute('aria-current', 'page');
  await expect(secondRow.getByRole('button', { name: 'Add page' })).toBeVisible();
  await expect(add).toHaveCount(1);
  await expect(kitchen).toHaveCount(0);
  await expect.poll(() => firstRow.boundingBox()).toEqual(before[0]);
});
