// Slices 85.4 and 85.5, the combined real use (85.5 step 10 = 85.4 step 7a's real use): runs one batch on a walk
// daemon with c85-4a-lib.js and ru855-lib.js prepended, the lib's host port rewritten to the daemon's own. The
// daemons serve the rig's static build (`walkd.mjs --static 4267` for 85.5's rig, 4266 for 85.4's).
// Usage: node apps/e2e/ux/walk/repro/ru855-run.mjs <ctlPort> <hostPort> <batch.js> [json-out]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const [ctl, host, batch, jsonOut] = process.argv.slice(2);
if (!ctl || !host || !batch) throw new Error('usage: ru855-run.mjs <ctlPort> <hostPort> <batch.js> [json-out]');
const lib = readFileSync(resolve(import.meta.dirname, 'c85-4a-lib.js'), 'utf8').replace('http://127.0.0.1:4320', `http://127.0.0.1:${host}`);
const lib2 = readFileSync(resolve(import.meta.dirname, 'ru855-lib.js'), 'utf8');
const code = lib + '\n' + lib2 + '\n' + readFileSync(batch, 'utf8') + '\nreturn F;';
const res = await fetch(`http://127.0.0.1:${ctl}/run`, { method: 'POST', body: JSON.stringify({ code }) });
const json = await res.json();
const text = JSON.stringify(json.ok ? json.result : json, null, 1);
if (jsonOut) writeFileSync(jsonOut, text + '\n');
console.log(text);
