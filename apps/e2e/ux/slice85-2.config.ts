import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import existing from '../playwright.config';

process.env['CWM_E2E_HOST'] = 'http://127.0.0.1:4364';
process.env['UX_OBJECTS'] = '1';
// The `c1b969f` baseline has Slice 81's tree: `UX_BEFORE` selects the build, not the old navigation.
process.env['UX_BEFORE_TREE'] = '1';
process.env['UX_STATIC_ORIGIN'] = 'http://localhost:4264';
const servers = Array.isArray(existing.webServer) ? existing.webServer : [];
const baseline = Boolean(process.env['UX_BEFORE']);
const served = baseline ? 'apps/e2e/ux-output/slice85-2-baseline-web/browser' : 'apps/web/dist/web/browser';
const chromium = process.env['UX_CHROMIUM'];

/**
 * Slice 85.2's evidence rig (Capture scope): ports 4264/4364 (never 4200 or 4310, and never beside another
 * rig), its own data file, and the `c1b969f` baseline (the accepted plan; its code is `4ead111`'s) under
 * `UX_BEFORE`. `UX_WIDTH=320` takes the 320 run. The host runs through `tsx` directly, so stopping the run
 * releases its port. `UX_CHROMIUM` names a Chromium where Playwright's pinned headless shell is missing.
 */
export default defineConfig({
  ...existing,
  outputDir: '../ux-output/slice85-2-capture-results',
  testDir: '.', testIgnore: [], testMatch: ['capture.ts', 'comb-fixes-85-2-verification.ts'], timeout: 3_600_000,
  use: { ...existing.use, actionTimeout: 30_000, navigationTimeout: 30_000, ...(chromium ? { launchOptions: { executablePath: chromium } } : {}) },
  webServer: [
    { ...servers[0]!, command: './node_modules/.bin/tsx main.ts', cwd: fileURLToPath(new URL('../../prototype-host', import.meta.url)), url: 'http://127.0.0.1:4364/prototype/state', env: { CWM_HOST_PORT: '4364', CWM_DATA_FILE: fileURLToPath(new URL('../../../.prototype/ux-slice85-2.json', import.meta.url)) } },
    { ...servers[1]!, command: `node apps/e2e/ux/walk/static.mjs ${served} 4264`, url: 'http://localhost:4264' },
  ],
});
