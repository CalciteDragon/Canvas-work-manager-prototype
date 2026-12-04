import { defineConfig } from '@playwright/test';
import { fileURLToPath } from 'node:url';
import existing from '../playwright.config';

process.env['CWM_E2E_HOST'] = 'http://127.0.0.1:4361';
process.env['UX_OBJECTS'] = '1';
// The `48fc14f` baseline has Slice 81's tree: `UX_BEFORE` selects the build, not the old navigation.
process.env['UX_BEFORE_TREE'] = '1';
process.env['UX_STATIC_ORIGIN'] = 'http://localhost:4261';
const servers = Array.isArray(existing.webServer) ? existing.webServer : [];
const baseline = Boolean(process.env['UX_BEFORE']);
const served = baseline ? 'apps/e2e/ux-output/slice81-1-baseline-web/browser' : 'apps/web/dist/web/browser';

/**
 * Slice 81.1's evidence rig (Capture scope): ports 4261/4361 (never 4200 or 4310, and never beside another
 * rig), its own data file, and the `48fc14f` baseline (Slice 84's last UI commit, the last before PR #14's
 * stacked rows) under `UX_BEFORE`. The host runs through `tsx` directly, so stopping the run releases its port.
 */
export default defineConfig({
  ...existing,
  outputDir: '../ux-output/slice81-1-capture-results',
  testDir: '.', testIgnore: [], testMatch: ['capture.ts', 'layouts-verification.ts'], timeout: 3_600_000,
  use: { ...existing.use, actionTimeout: 30_000, navigationTimeout: 30_000 },
  webServer: [
    { ...servers[0]!, command: './node_modules/.bin/tsx main.ts', cwd: fileURLToPath(new URL('../../prototype-host', import.meta.url)), url: 'http://127.0.0.1:4361/prototype/state', env: { CWM_HOST_PORT: '4361', CWM_DATA_FILE: fileURLToPath(new URL('../../../.prototype/ux-slice81-1.json', import.meta.url)) } },
    { ...servers[1]!, command: `node apps/e2e/ux/walk/static.mjs ${served} 4261`, url: 'http://localhost:4261' },
  ],
});
