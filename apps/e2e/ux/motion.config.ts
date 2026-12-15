import { defineConfig, devices } from '@playwright/test';

const chromium = process.env['UX_CHROMIUM'];

/**
 * Slice 85.5's motion harness check: `motion.check.ts` drives `motion.ts`'s K1–K6 helpers over a small page of its
 * own (`page.setContent`), so it needs no web server and no host. Run from `apps/e2e`:
 * `UX_CHROMIUM=/opt/pw-browsers/chromium npx playwright test -c ux/motion.config.ts`.
 */
export default defineConfig({
  testDir: '.', testMatch: ['motion.check.ts'], workers: 1, reporter: [['list']],
  outputDir: '../ux-output/motion-check-results',
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], ...(chromium ? { launchOptions: { executablePath: chromium } } : {}) } }],
});
