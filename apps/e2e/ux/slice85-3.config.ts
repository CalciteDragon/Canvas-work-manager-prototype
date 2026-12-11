import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import existing from '../playwright.config';

process.env['CWM_E2E_HOST'] = 'http://127.0.0.1:4365';
process.env['UX_OBJECTS'] = '1';
process.env['UX_STATIC_ORIGIN'] = 'http://localhost:4265';
const servers = Array.isArray(existing.webServer) ? existing.webServer : [];
const chromium = process.env['UX_CHROMIUM'];

/**
 * Slice 85.3's targeted close-out recapture at one commit (`CX`): the whole matrix, its 320 run
 * (`UX_WIDTH=320`), the core tasks and the runtime surfaces (`UX_COMB`), on ports no other rig uses
 * (4265/4365; never 4200 or 4310, never beside another rig). It is `slice85.config.ts` with new ports, data
 * file and output folder: one build, no `UX_BEFORE`. The host runs through `tsx` directly, so stopping the
 * run releases its port. `UX_CHROMIUM` names a Chromium where Playwright's pinned headless shell is missing.
 */
export default defineConfig({
  ...existing,
  outputDir: '../ux-output/slice85-3-capture-results',
  testDir: '.', testIgnore: [], testMatch: ['capture.ts', 'comb-verification.ts'], timeout: 3_600_000,
  use: { ...existing.use, actionTimeout: 30_000, navigationTimeout: 30_000, ...(chromium ? { launchOptions: { executablePath: chromium } } : {}) },
  webServer: [
    { ...servers[0]!, command: './node_modules/.bin/tsx main.ts', cwd: fileURLToPath(new URL('../../prototype-host', import.meta.url)), url: 'http://127.0.0.1:4365/prototype/state', env: { CWM_HOST_PORT: '4365', CWM_DATA_FILE: fileURLToPath(new URL('../../../.prototype/ux-slice85-3.json', import.meta.url)) } },
    { ...servers[1]!, command: 'node apps/e2e/ux/walk/static.mjs apps/web/dist/web/browser 4265', url: 'http://localhost:4265' },
  ],
});
