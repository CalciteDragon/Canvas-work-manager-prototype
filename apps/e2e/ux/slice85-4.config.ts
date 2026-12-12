import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import existing from '../playwright.config';

process.env['CWM_E2E_HOST'] = 'http://127.0.0.1:4368';
process.env['UX_OBJECTS'] = '1';
process.env['UX_STATIC_ORIGIN'] = 'http://localhost:4266';
const servers = Array.isArray(existing.webServer) ? existing.webServer : [];
const chromium = process.env['UX_CHROMIUM'];

/**
 * Slice 85.4's close-out fixes: the Gate 2 sheet's "after" matrix, its 320 run (`UX_WIDTH=320`) and the
 * `task-remove-feedback` surface (`UX_COMB=surfaces:task-remove-feedback`), on ports no other rig uses (4266/4368;
 * never 4200 or 4310, never beside another rig). It is `slice85-3.config.ts` with new ports, data file and output
 * folder: one build, no `UX_BEFORE` (the "before" is `CX`'s capture). The host runs through `tsx` directly, so
 * stopping the run releases its port. `UX_CHROMIUM` names a Chromium where Playwright's pinned headless shell is missing.
 */
export default defineConfig({
  ...existing,
  outputDir: '../ux-output/slice85-4-capture-results',
  testDir: '.', testIgnore: [], testMatch: ['capture.ts', 'comb-verification.ts'], timeout: 3_600_000,
  use: { ...existing.use, actionTimeout: 30_000, navigationTimeout: 30_000, ...(chromium ? { launchOptions: { executablePath: chromium } } : {}) },
  webServer: [
    { ...servers[0]!, command: './node_modules/.bin/tsx main.ts', cwd: fileURLToPath(new URL('../../prototype-host', import.meta.url)), url: 'http://127.0.0.1:4368/prototype/state', env: { CWM_HOST_PORT: '4368', CWM_DATA_FILE: fileURLToPath(new URL('../../../.prototype/ux-slice85-4.json', import.meta.url)) } },
    { ...servers[1]!, command: 'node apps/e2e/ux/walk/static.mjs apps/web/dist/web/browser 4266', url: 'http://localhost:4266' },
  ],
});
