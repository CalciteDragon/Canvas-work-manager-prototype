// Slice 85 step 4a: runs one batch on the c85-repro daemon (ctl 5320) with c85-4a-lib.js prepended.
// Usage: node apps/e2e/ux/walk/repro/c85-4a-run.mjs <batch.js>
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
const lib = readFileSync(resolve(import.meta.dirname, 'c85-4a-lib.js'), 'utf8');
const code = lib + '\n' + readFileSync(process.argv[2], 'utf8') + '\nreturn F;';
const res = await fetch('http://127.0.0.1:5320/run', { method: 'POST', body: JSON.stringify({ code }) });
const json = await res.json();
console.log(JSON.stringify(json.ok ? json.result : json, null, 1));
