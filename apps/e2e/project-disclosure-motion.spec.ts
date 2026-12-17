import { expect, test } from '@playwright/test';
import { seed } from './seed';

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
  test(`project disclosures open and close (${reducedMotion})`, async ({ page }) => {
    await seed('nested-projects');
    await page.emulateMedia({ reducedMotion });
    await page.goto('/projects/project-cabinets');
    const sidebar = page.getByRole('navigation', { name: 'Workspace' });
    const root = sidebar.locator('[data-project-id="project-renovation"]');
    const disclosure = root.locator('[data-project-disclosure]');
    const kitchen = root.getByRole('link', { name: 'Kitchen', exact: true });
    await expect(kitchen).toBeVisible();
    await root.evaluate((el) => {
      el.addEventListener('animationstart', (event) => {
        if (event instanceof AnimationEvent && event.animationName.startsWith('disclosure-')) el.setAttribute('data-test-motion', event.animationName);
      });
    });
    await disclosure.press('Enter');
    await expect(disclosure).toHaveAttribute('aria-expanded', 'false');
    await expect(kitchen).toHaveCount(0);
    if (reducedMotion === 'no-preference') await expect(root).toHaveAttribute('data-test-motion', 'disclosure-close');
    else await expect(root).not.toHaveAttribute('data-test-motion', /.+/);
    await expect(disclosure).toBeFocused();

    await disclosure.press('Space');
    await expect(disclosure).toHaveAttribute('aria-expanded', 'true');
    await expect(kitchen).toBeVisible();
    if (reducedMotion === 'no-preference') await expect(root).toHaveAttribute('data-test-motion', 'disclosure-open');
    else await expect(root).not.toHaveAttribute('data-test-motion', /.+/);
  });
}
