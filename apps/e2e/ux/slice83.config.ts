import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import existing from '../playwright.config';

process.env['CWM_E2E_HOST'] = 'http://127.0.0.1:4359';
process.env['UX_OBJECTS'] = '1';
// The `ca5af95` baseline has Slice 81's tree: `UX_BEFORE` selects the build, not the old navigation.
process.env['UX_BEFORE_TREE'] = '1';
process.env['UX_STATIC_ORIGIN'] = 'http://localhost:4259';
const servers = Array.isArray(existing.webServer) ? existing.webServer : [];
const baseline = Boolean(process.env['UX_BEFORE']);
const served = baseline ? 'apps/e2e/ux-output/slice83-baseline-web/browser' : 'apps/web/dist/web/browser';

/**
 * Slice 83's evidence rig (Capture scope): ports 4259/4359 (never 4200 or 4310, and never beside another
 * rig), its own data file, and the `ca5af95` baseline under `UX_BEFORE`. The host runs through `tsx`
 * directly, as Slice 82's does, so stopping the run releases its port.
 */
export default defineConfig({
  ...existing,
  outputDir: '../ux-output/slice83-capture-results',
  testDir: '.', testIgnore: [], testMatch: ['capture.ts', 'agent-connections-verification.ts'], timeout: 3_600_000,
  use: { ...existing.use, actionTimeout: 30_000, navigationTimeout: 30_000 },
  webServer: [
    { ...servers[0]!, command: './node_modules/.bin/tsx main.ts', cwd: fileURLToPath(new URL('../../prototype-host', import.meta.url)), url: 'http://127.0.0.1:4359/prototype/state', env: { CWM_HOST_PORT: '4359', CWM_DATA_FILE: fileURLToPath(new URL('../../../.prototype/ux-slice83.json', import.meta.url)) } },
    { ...servers[1]!, command: `node apps/e2e/ux/walk/static.mjs ${served} 4259`, url: 'http://localhost:4259' },
  ],
});
