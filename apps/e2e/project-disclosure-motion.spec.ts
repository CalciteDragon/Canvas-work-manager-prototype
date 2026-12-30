import { expect, test } from '@playwright/test';
import { seed } from './seed';

// Calva chunk 1: there are no disclosure buttons. Selecting a project opens its rows and closes the
// rows of the one before, with the shared disclosure motion, and none under reduced motion.
for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`project rows open and close with selection (${reducedMotion})`, async ({ page }) => {
    await seed('nested-projects');
    await page.emulateMedia({ reducedMotion });
    await page.goto('/projects/project-cabinets');
    const sidebar = page.getByRole('navigation', { name: 'Workspace' });
    const root = sidebar.locator('[data-project-id="project-renovation"]');
    const kitchen = root.getByRole('link', { name: 'Kitchen', exact: true });
    await expect(kitchen).toBeVisible();
    await expect(sidebar.locator('[data-project-disclosure], [data-nav-disclosure]')).toHaveCount(0);
    await root.evaluate((el) => {
      el.addEventListener('animationstart', (event) => {
        if (event instanceof AnimationEvent && event.animationName.startsWith('disclosure-')) el.setAttribute('data-test-motion', event.animationName);
      });
    });

    await sidebar.locator('[data-nav-item]').click();
    await expect(kitchen).toHaveCount(0);
    if (reducedMotion === 'no-preference') await expect(root).toHaveAttribute('data-test-motion', 'disclosure-close');
    else await expect(root).not.toHaveAttribute('data-test-motion', /.+/);

    await root.locator('a[data-project]').click();
    await expect(kitchen).toBeVisible();
    if (reducedMotion === 'no-preference') await expect(root).toHaveAttribute('data-test-motion', 'disclosure-open');
    else await expect(root).not.toHaveAttribute('data-test-motion', /.+/);
  });
}
