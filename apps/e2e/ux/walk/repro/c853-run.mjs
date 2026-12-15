// Slice 85.3 (targeted close-out): runs one batch on a walk daemon with c85-4a-lib.js prepended, its host port
// rewritten from Slice 85's 4320 to the daemon's own (4366 or 4367). Walk daemons serve the static build of `CX` on
// 4201 (`static.mjs apps/web/dist/web/browser 4201`).
// Usage: node apps/e2e/ux/walk/repro/c853-run.mjs <ctlPort> <hostPort> <batch.js> [json-out]
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
const [ctl, host, batch, jsonOut] = process.argv.slice(2);
if (!ctl || !host || !batch) throw new Error('usage: c853-run.mjs <ctlPort> <hostPort> <batch.js> [json-out]');
const lib = readFileSync(resolve(import.meta.dirname, 'c85-4a-lib.js'), 'utf8').replace('http://127.0.0.1:4320', `http://127.0.0.1:${host}`);
const code = lib + '\n' + readFileSync(batch, 'utf8') + '\nreturn F;';
const res = await fetch(`http://127.0.0.1:${ctl}/run`, { method: 'POST', body: JSON.stringify({ code }) });
const json = await res.json();
const text = JSON.stringify(json.ok ? json.result : json, null, 1);
if (jsonOut) writeFileSync(jsonOut, text + '\n');
console.log(text);
