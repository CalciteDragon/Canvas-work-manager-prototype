import { expect, test } from '@playwright/test';
import { seed } from './seed';

test('Todos and Reflections fill the project content track on desktop and mobile', async ({ page }) => {
  await seed('nested-projects');
  for (const width of [1600, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    for (const [kind, item] of [
      ['todos', '[data-todo-row]'],
      ['reflections', '[data-reflections-composer-region]'],
    ] as const) {
      await page.goto('/projects/project-renovation/pages/' + kind);
      const header = page.locator('.project-header');
      const pane = page.locator('[data-' + kind + '-page]');
      const content = pane.locator(item).first();
      await expect(content).toBeVisible();
      const expected = await header.boundingBox();
      for (const el of [pane, content]) {
        const box = await el.boundingBox();
        expect(Math.abs(box!.x - expected!.x)).toBeLessThan(1);
        expect(Math.abs(box!.width - expected!.width)).toBeLessThan(1);
      }
      expect(await pane.evaluate((el) => el.scrollWidth <= el.clientWidth + 1)).toBe(true);
      if (kind === 'reflections') {
        const field = pane.locator('[data-reflection-title]');
        await field.fill('Layout smoke test');
        await expect(field).toHaveValue('Layout smoke test');
      } else {
        await expect(content.locator('a').first()).toHaveAttribute('href', /\/projects\//);
      }
    }
  }
});

test('work items link to their page without a Complete button, while tasks still complete', async ({ page }) => {
  await seed('nested-projects');
  await page.goto('/projects/project-renovation/pages/todos');
  const workItem = page.locator('[data-todo-id="project-kitchen"]');
  await expect(workItem).toBeVisible();
  await expect(workItem.locator('button, input[type="checkbox"]')).toHaveCount(0);
  await expect(workItem.locator('[data-todo-status]')).not.toBeEmpty();

  const task = page.locator('[data-todo-id="task-kitchen-appliances"]');
  await task.locator('[data-todo-toggle]').click();
  await expect(task.locator('[data-todo-status]')).toHaveText('Done');
  await page.reload();
  await expect(task.locator('[data-todo-toggle]')).toBeChecked();
  await workItem.locator('[data-todo-link]').click();
  await expect(page).toHaveURL(/\/projects\/project-kitchen$/);
});
