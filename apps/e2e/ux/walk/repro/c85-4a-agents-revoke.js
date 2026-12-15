// Slice 85 step 4a batch: Revoke's confirmation and its failure inside the dialog (L3-023, L6-003). 1440 light.
await persona(null);
await seed('agent-heavy');
await go('/settings/agents');
await main().getByRole('button', { name: /^Revoke/ }).first().click(); await page.waitForTimeout(500);
const d = page.getByRole('dialog').first();
await tryit('dialog', async () => (await d.ariaSnapshot()).slice(0, 700));
await tryit('failure', async () => {
  await page.route('**/api/agent-connections/**', r => r.request().method() !== 'GET' ? r.abort('connectionrefused') : r.fallback());
  await d.getByRole('button').filter({ hasText: /Revoke/ }).last().click(); await page.waitForTimeout(1200);
  const t = (await d.innerText()).replace(/\s+/g, ' ').slice(0, 400);
  await page.unroute('**/api/agent-connections/**');
  return { stillOpen: await page.getByRole('dialog').count(), t, alerts: await d.getByRole('alert').allInnerTexts() };
});
await tryit('confirmed', async () => {
  await d.getByRole('button').filter({ hasText: /Revoke/ }).last().click(); await page.waitForTimeout(1200);
  return { open: await page.getByRole('dialog').count(), cards: (await text()).match(/Revoked\.[^.]*\./g) };
});
