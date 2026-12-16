import { startFakeIssuer } from '../../prototype-host/test/fake-issuer';
import { ISSUER_PORT, OWNER_EMAIL } from './ports';

/**
 * Slice 87: the fake AuthKit as a `webServer` entry of `playwright.hosted.config.ts`. The host
 * never imports test code, so the hosted run starts the issuer as its own process. The issuer
 * sets no cookies of its own, so nothing it does can collide with the host's on `localhost`.
 */
const issuer = await startFakeIssuer({ port: ISSUER_PORT, host: '127.0.0.1', defaultEmail: OWNER_EMAIL });
console.log(`fake issuer listening at ${issuer.url}`);
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.on(signal, () => void issuer.close().finally(() => process.exit(0)));
}
