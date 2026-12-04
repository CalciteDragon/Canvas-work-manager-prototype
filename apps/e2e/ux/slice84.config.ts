import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import existing from '../playwright.config';

process.env['CWM_E2E_HOST'] = 'http://127.0.0.1:4360';
process.env['UX_OBJECTS'] = '1';
// The `417912b` baseline has Slice 81's tree: `UX_BEFORE` selects the build, not the old navigation.
process.env['UX_BEFORE_TREE'] = '1';
process.env['UX_STATIC_ORIGIN'] = 'http://localhost:4260';
const servers = Array.isArray(existing.webServer) ? existing.webServer : [];
const baseline = Boolean(process.env['UX_BEFORE']);
const served = baseline ? 'apps/e2e/ux-output/slice84-baseline-web/browser' : 'apps/web/dist/web/browser';

/**
 * Slice 84's evidence rig (Capture scope): ports 4260/4360 (never 4200 or 4310, and never beside another
 * rig), its own data file, and the `417912b` baseline (the accepted plan; its code is `950a67a`'s) under
 * `UX_BEFORE`. The host runs through `tsx` directly, as Slice 82's does, so stopping the run releases its port.
 */
export default defineConfig({
  ...existing,
  outputDir: '../ux-output/slice84-capture-results',
  testDir: '.', testIgnore: [], testMatch: ['capture.ts', 'vocabulary-verification.ts'], timeout: 3_600_000,
  use: { ...existing.use, actionTimeout: 30_000, navigationTimeout: 30_000 },
  webServer: [
    { ...servers[0]!, command: './node_modules/.bin/tsx main.ts', cwd: fileURLToPath(new URL('../../prototype-host', import.meta.url)), url: 'http://127.0.0.1:4360/prototype/state', env: { CWM_HOST_PORT: '4360', CWM_DATA_FILE: fileURLToPath(new URL('../../../.prototype/ux-slice84.json', import.meta.url)) } },
    { ...servers[1]!, command: `node apps/e2e/ux/walk/static.mjs ${served} 4260`, url: 'http://localhost:4260' },
  ],
});
