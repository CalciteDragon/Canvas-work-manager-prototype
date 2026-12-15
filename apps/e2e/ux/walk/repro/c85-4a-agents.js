// Slice 85 step 4a batch: Slice 83's routes. Connect agent exists and completes (C82-L7-006, -W1-001, -W3-008,
// -W4-010; L7-015, W1-052, W3-020, W4-023), a revoked card shows no grant (C82-L6-008), Revoke is confirmed,
// permission changes say Saving and Saved (L3-023), Revoke's look (W1-053), the empty state's words (W4-022,
// C82-W4-011; L6-023 is open by decision), Revoke's failure (L6-003) is in c85-4a-agents-revoke.js. 1440 light daemon.
const styleOf = (loc, props) => loc.evaluate((e, props) => { const s = getComputedStyle(e); return Object.fromEntries(props.map(p => [p, s[p]])); }, props);
await persona(null);
await seed('agent-heavy');
await go('/settings/agents');
await tryit('page', async () => ({ h: await page.getByRole('heading', { level: 1 }).innerText(), intro: (await text()).slice(0, 300), buttons: await main().getByRole('button').allInnerTexts() }));
await tryit('retired', async () => (await main().locator('article, li, section').filter({ hasText: 'Retired assistant' }).last().innerText()).replace(/\s+/g, ' ').slice(0, 300));
await tryit('retiredControls', async () => main().locator('article, li, section').filter({ hasText: 'Retired assistant' }).last().evaluate(el => ({ checks: el.querySelectorAll('input[type=checkbox]').length, buttons: [...el.querySelectorAll('button')].map(b => b.innerText.trim()) })));
await tryit('revokeLook', async () => styleOf(main().getByRole('button', { name: /^Revoke/ }).first(), ['color', 'backgroundColor', 'borderColor', 'opacity', 'cursor']));
// keyboard: Tab from the page heading to Connect agent
await tryit('keyboardConnect', async () => { await page.getByRole('heading', { level: 1 }).click(); for (let i = 0; i < 8; i++) { await page.keyboard.press('Tab'); if (/Connect agent/.test(await active())) return { reachedAfterTabs: i + 1 }; } return { reached: false, at: await active() }; });
// connect flow
await tryit('connect', async () => {
  await main().getByRole('button', { name: 'Connect agent' }).click(); await page.waitForTimeout(400);
  const d = page.getByRole('dialog').first();
  const a1 = (await d.ariaSnapshot()).split('\n').slice(0, 12).join('\n');
  await d.getByRole('textbox').first().fill('Notebook agent'); await d.getByRole('button', { name: /^Connect/ }).last().click(); await page.waitForTimeout(1200);
  const a2 = (await page.getByRole('dialog').first().innerText()).replace(/\s+/g, ' ').slice(0, 400);
  await page.getByRole('dialog').first().getByRole('button', { name: /Done|Close/ }).last().click(); await page.waitForTimeout(500);
  return { a1, a2, cards: await main().getByRole('button', { name: /Connection setup for/ }).allInnerTexts().then(x => x.length) };
});
// permission save words with the PATCH held
await tryit('permSave', async () => {
  await page.route('**/api/agent-connections/**', async r => { if (r.request().method() === 'PATCH') await new Promise(res => setTimeout(res, 1500)); await r.fallback(); });
  const card = main().locator('article, li, section').filter({ hasText: 'Claude' }).first();
  await card.getByRole('checkbox', { name: /Modify projects/ }).first().click(); await page.waitForTimeout(400);
  const mid = (await card.innerText()).match(/Saving[^\n]*/)?.[0] ?? null;
  await page.waitForTimeout(1600);
  const end = (await card.innerText()).match(/Saved[^\n]*/)?.[0] ?? null;
  await page.unroute('**/api/agent-connections/**');
  return { mid, end };
});
// Revoke's confirmation and failure: c85-4a-agents-revoke.js
await persona('user-alex');
await go('/settings/agents');
await tryit('alexEmpty', async () => ({ text: (await text()).slice(0, 400), connect: await main().getByRole('button', { name: 'Connect agent' }).count() }));
await persona(null);
await seed('nested-projects');
await go('/settings/agents');
await tryit('nestedEmpty', async () => (await text()).slice(0, 400));
