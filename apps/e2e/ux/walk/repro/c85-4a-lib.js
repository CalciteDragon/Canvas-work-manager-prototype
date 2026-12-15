// Slice 85 step 4a: shared helpers, prepended to each c85-4a-*.js batch by c85-4a-run.mjs. Host 4320 only.
const HOST = 'http://127.0.0.1:4320';
const post = (p, b, user = 'user-demo') => fetch(HOST + p, { method: 'POST', headers: { 'content-type': 'application/json', 'x-prototype-user': user }, body: JSON.stringify(b) });
const seed = async s => { await post('/prototype/seed', { seed: s }); await post('/prototype/clock', { now: '2026-08-24T16:00:00.000Z' }); };
const go = async p => { await page.goto('http://localhost:4200' + p); await page.waitForLoadState('networkidle').catch(() => {}); await page.waitForTimeout(500); };
const persona = async who => { if (!page.url().startsWith("http")) await page.goto("http://localhost:4200/app"); await page.evaluate(w => w ? localStorage.setItem('cwm.prototype.persona', w) : localStorage.removeItem('cwm.prototype.persona'), who); };
const main = () => page.locator('main').first();
const text = async (loc = main()) => (await loc.innerText()).replace(/\s+/g, ' ');
const active = () => page.evaluate(() => { const e = document.activeElement; return e === document.body ? 'BODY' : `${e.tagName} ${e.getAttribute('aria-label') ?? e.textContent.trim().slice(0, 50)}`; });
const shot = async name => { const f = `${out}/${name}.png`; await page.screenshot({ path: f }); return f.replace(/^.*?apps\/e2e/, 'apps/e2e'); };
const F = {};
const tryit = async (k, fn) => { try { F[k] = await fn(); } catch (e) { F[k] = 'ERROR ' + String(e.message).split('\n')[0].slice(0, 200); } };
const ISO = /\b\d{4}-\d{2}-\d{2}(T[\d:.]+Z)?\b/;
