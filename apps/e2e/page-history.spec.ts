import type {
  OperationHistorySummary,
  OperationHistoryTransitionResult,
  ProjectPage,
  ProjectPageWriteResult,
  ReflectionAddResult,
  SectionAddResult,
} from '@cwm/contracts';
import { expect, test } from '@playwright/test';
import { addPage, treePage } from './project-tree';
import { api, connectMcp, createRoot, createSubprojects, seed, setClock, setPageEnabled } from './seed';

/** Named-page history and read compatibility for pre-existing optional pages. */

const history = (projectId: string) => api.get<OperationHistorySummary>(`/api/projects/${projectId}/history`);

/** Undo or Redo the caller's next action, the way a client that re-read the summary would. */
const step = async (projectId: string, direction: 'undo' | 'redo') => {
  const summary = await history(projectId);
  expect(summary[direction], `nothing to ${direction}`).not.toBeNull();
  return api.post<OperationHistoryTransitionResult>(`/api/history/${summary.historyId}/transition`, {
    actionId: summary[direction]!.actionId,
    expectedRevision: summary.revision,
    direction,
  });
};

const pagesOf = (projectId: string) => api.get<ProjectPage[]>(`/api/projects/${projectId}/pages`);

const pageOf = async (projectId: string, kind: string) => (await pagesOf(projectId)).find((page) => page.kind === kind);

/**
 * Everything under one root that a toggle or a transition could write, read back through the
 * ordinary API so a refusal can be shown to have written nothing: the pages, every section live or
 * archived, the Home placements, the journal, and the caller's own history summary.
 */
const rootState = async (projectId: string) =>
  JSON.stringify(
    await Promise.all([
      pagesOf(projectId),
      api.get(`/api/projects/${projectId}/sections?includeArchived=true`),
      api.get(`/api/projects/${projectId}/shortcuts`),
      api.get(`/api/projects/${projectId}/journal`),
      api.get(`/api/projects/${projectId}/archive`),
      history(projectId),
    ]),
  );

test('Undo and Redo retain the named page ID and canonical canvas across tabs', async ({ page, context }) => {
  await seed('nested-projects');
  await setClock('2026-09-21T12:00:00.000Z');
  const root = await createRoot('Page history');
  const watcher = await context.newPage();
  const url = `/projects/${root.id}`;
  await watcher.goto(url);
  await expect(treePage(watcher, 'home')).toBeVisible();
  await page.goto(url);
  const id = await addPage(page, 'Notebook');
  const canvas = await pagesOf(id);
  expect(canvas).toHaveLength(1);
  await expect(treePage(watcher, id)).toBeVisible();
  expect((await history(id)).undo?.operation).toBe('project.add');
  await step(id, 'undo');
  await expect(treePage(watcher, id)).toHaveCount(0);
  await step(id, 'redo');
  await expect(treePage(watcher, id)).toBeVisible();
  await page.reload();
  await expect(treePage(page, id)).toHaveAttribute('aria-current', 'page');
  // Redo stamps the write time again, keeping the original canvas identity and creation time.
  expect(await pagesOf(id)).toEqual([{ ...canvas[0], updatedAt: expect.any(String) }]);
  await watcher.close();
});

test('archive popup from child details preserves the draft, URL and both histories', async ({ page }) => {
  await seed('nested-projects');
  const root = await createRoot('Archive history');
  const [child] = await createSubprojects(root.id, 1);
  const before = await Promise.all([history(root.id), history(child.id)]);
  await page.goto(`/projects/${child.id}`);
  await page.locator('[data-project-more]').click();
  await page.locator('[data-project-edit-details]').click();
  const draft = page.locator('[data-project-description-input]');
  await draft.fill('Keep my changes');
  const opener = page.locator('[data-details-open-archive]');
  await opener.click();
  await expect(page.locator('[data-project-archive-dialog] [data-archive-page]')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(opener).toBeFocused();
  await expect(draft).toHaveValue('Keep my changes');
  await expect(page).toHaveURL(new RegExp(`/projects/${child.id}$`));
  expect(await Promise.all([history(root.id), history(child.id)])).toEqual(before);
  expect(await pageOf(root.id, 'archive')).toBeUndefined();
});

test('a dependent added by another actor blocks the first-enable Undo and changes nothing', async ({ page }) => {
  await seed('agent-heavy');
  await setClock('2026-09-21T12:00:00.000Z');
  const root = await createRoot('Blocked page Undo');
  const created = await setPageEnabled(root.id, 'reflections', true);
  await page.goto(`/projects/${root.id}/pages/reflections`);
  await expect(page.locator('[data-reflections-page]')).toBeVisible();

  // The container and its row belong to an agent, so the person's next Undo is still the enable.
  // The seed's connection does not hold `projects.write`, and a canvas write needs it.
  const connections = await api.get<Array<{ id: string; permissions: string[] }>>('/api/agent-connections');
  const claude = connections.find(({ id }) => id === 'agent-claude')!;
  await api.patch(`/api/agent-connections/${claude.id}`, {
    permissions: [...new Set([...claude.permissions, 'projects.write'])],
  });
  const agent = await connectMcp('prototype-user-a-readwrite', 'page-history-e2e');
  let containerId: string;
  try {
    const container = await agent.callTool({
      name: 'create_section',
      arguments: { projectId: root.id, type: 'reflections', pageId: created.id, title: 'Agent journal' },
    });
    expect(container.isError).not.toBe(true);
    containerId = (container.structuredContent as unknown as SectionAddResult).section.id;
    const row = await agent.callTool({
      name: 'add_reflection',
      arguments: { projectId: root.id, sectionId: containerId, body: 'Agent reflection' },
    });
    expect(row.isError).not.toBe(true);
    expect((row.structuredContent as unknown as ReflectionAddResult).reflection.sectionId).toBe(containerId);
  } finally {
    await agent.close();
  }

  const before = await rootState(root.id);
  const summary = await history(root.id);
  expect(summary.undo).toMatchObject({ operation: 'page.add' });
  await expect(
    api.post(`/api/history/${summary.historyId}/transition`, {
      actionId: summary.undo!.actionId,
      expectedRevision: summary.revision,
      direction: 'undo',
    }),
  ).rejects.toThrow(/history_conflict|refused/);

  // Not one byte of business or history state moved, and the page is still there and on.
  expect(await rootState(root.id)).toBe(before);
  expect(await pageOf(root.id, 'reflections')).toMatchObject({ id: created.id, enabled: true });
  await page.reload();
  await expect(page.locator('[data-reflections-page]')).toBeVisible();
  await expect(treePage(page, 'reflections')).toHaveCount(0);
  await setPageEnabled(root.id, 'reflections', false);
  await expect.poll(async () => (await pageOf(root.id, 'reflections'))?.enabled).toBe(false);
  const disabled = await api.patch<ProjectPageWriteResult>(`/api/projects/${root.id}/pages/reflections`, { enabled: false });
  expect(disabled.operation).toBeNull();
  // And its content is untouched by the disable, in either direction.
  await step(root.id, 'undo');
  await expect.poll(async () => (await pageOf(root.id, 'reflections'))?.enabled).toBe(true);
  expect(await rootState(root.id)).not.toBe(before);
  await page.goto(`/projects/${root.id}/pages/reflections`);
  await expect(page.locator('[data-reflections-page]')).toBeVisible();
});
