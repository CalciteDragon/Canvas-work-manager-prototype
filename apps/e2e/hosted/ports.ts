import { fileURLToPath } from 'node:url';

/** Slice 87: the addresses of the hosted end-to-end run. Distinct from the local run's 4310/4200. */
export const ISSUER_PORT = 4601;
export const HOST_PORT = 4311;
export const ISSUER = `http://localhost:${ISSUER_PORT}`;
export const ORIGIN = `http://localhost:${HOST_PORT}`;
export const OWNER_EMAIL = 'owner@example.com';
/** The hosted run's data folder: `data.json` and the owner binding `auth.json` beside it. */
export const HOSTED_DATA_DIR = fileURLToPath(new URL('../../../.prototype/e2e-hosted/', import.meta.url));
