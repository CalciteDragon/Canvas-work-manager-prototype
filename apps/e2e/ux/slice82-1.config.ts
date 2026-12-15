import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import existing from '../playwright.config';

process.env['CWM_E2E_HOST'] = 'http://127.0.0.1:4357';
process.env['UX_OBJECTS'] = '1';
// The `f162eba` baseline already has Slice 81's tree: `UX_BEFORE` selects the build, not the old navigation.
process.env['UX_BEFORE_TREE'] = '1';
process.env['UX_STATIC_ORIGIN'] = 'http://localhost:4257';
const servers = Array.isArray(existing.webServer) ? existing.webServer : [];
const baseline = Boolean(process.env['UX_BEFORE']);
const served = baseline ? 'apps/e2e/ux-output/slice82-1-baseline-web/browser' : 'apps/web/dist/web/browser';

/**
 * Slice 82.1's evidence rig (Capture scope): Slices 80 and 81's ports (4257/4357; never beside another
 * rig), its own data file, and the `f162eba` baseline under `UX_BEFORE`. The host runs through `tsx`
 * directly, as Slice 82's does, so stopping the run releases its port.
 */
export default defineConfig({
  ...existing,
  outputDir: '../ux-output/slice82-1-capture-results',
  testDir: '.', testIgnore: [], testMatch: ['capture.ts', 'comb-fixes-verification.ts'], timeout: 3_600_000,
  use: { ...existing.use, actionTimeout: 30_000, navigationTimeout: 30_000 },
  webServer: [
    { ...servers[0]!, command: './node_modules/.bin/tsx main.ts', cwd: fileURLToPath(new URL('../../prototype-host', import.meta.url)), url: 'http://127.0.0.1:4357/prototype/state', env: { CWM_HOST_PORT: '4357', CWM_DATA_FILE: fileURLToPath(new URL('../../../.prototype/ux-slice82-1.json', import.meta.url)) } },
    { ...servers[1]!, command: `node apps/e2e/ux/walk/static.mjs ${served} 4257`, url: 'http://localhost:4257' },
  ],
});
