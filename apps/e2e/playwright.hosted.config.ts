import { fileURLToPath } from 'node:url';
import { defineConfig, devices } from '@playwright/test';
import { HOSTED_DATA_DIR, HOST_PORT, ISSUER, ORIGIN } from './hosted/ports';

/**
 * Slice 87's hosted end-to-end run (`pnpm acceptance:hosted`, acceptance step 3). Two processes:
 * the fake AuthKit and the host in hosted mode, serving the hosted web build itself. There is no
 * `ng serve`: the hosted host is the one origin, as on Render.
 *
 * The origin is `localhost`, not `127.0.0.1`: Chromium treats `localhost` as a secure origin, which
 * the `Secure` session cookie and the exact `Host` check rely on. The host binds `127.0.0.1` only.
 */
const repo = fileURLToPath(new URL('../..', import.meta.url));

export default defineConfig({
  testDir: './hosted',
  fullyParallel: false,
  workers: 1,
  reporter: [['list']],
  use: { baseURL: ORIGIN, trace: 'retain-on-failure', colorScheme: 'dark' },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } } }],
  webServer: [
    {
      command: 'node --import tsx hosted/fake-issuer-server.ts',
      url: `${ISSUER}/.well-known/oauth-authorization-server`,
      reuseExistingServer: false,
      timeout: 60_000,
    },
    {
      command: 'pnpm --filter @cwm/prototype-host start',
      url: `http://127.0.0.1:${HOST_PORT}/prototype/health`,
      cwd: repo,
      env: {
        CWM_MODE: 'hosted',
        CWM_BIND_ADDRESS: '127.0.0.1',
        CWM_HOST_PORT: String(HOST_PORT),
        CWM_PUBLIC_ORIGIN: ORIGIN,
        CWM_AUTHKIT_DOMAIN: ISSUER,
        CWM_WORKOS_API_BASE_URL: ISSUER,
        CWM_WORKOS_CLIENT_ID: 'client_e2e',
        WORKOS_API_KEY: 'sk_test_e2e',
        CWM_COOKIE_SECRET: 'e2e-cookie-secret-that-is-at-least-32-bytes-long',
        CWM_OWNER_EMAILS: 'owner@example.com',
        CWM_DATA_FILE: `${HOSTED_DATA_DIR}data.json`,
      },
      reuseExistingServer: false,
      timeout: 120_000,
    },
  ],
});
