/**
 * The global navigation tree's root level, as journeys drive it (Slice 81). Inside a project the
 * sidebar shows the root's row, its enabled pages and its workstream hierarchy; Choose pages… opens
 * the root's page settings and + Workstream opens Add workstream (Slice 85.2 R16).
 */
import { expect, type Locator, type Page } from '@playwright/test';

type Scope = Page | Locator;

/** The sidebar tree. */
export const tree = (scope: Scope): Locator => scope.locator('app-sidebar');

/** A page's entry in the tree. Home is the root's own row; every other page has its own link. */
export const treePage = (scope: Scope, kind: string): Locator =>
  kind === 'home' ? tree(scope).locator('[data-nav-root]') : tree(scope).locator(`[data-nav-page="${kind}"]`);

/** Every page link below the root's row (Home, the first page, is the row itself). */
export const treePages = (scope: Scope): Locator => tree(scope).locator('[data-nav-page]');

/** A workstream's list item; its children render only while it is open. */
export const treeWork = (scope: Scope, id: string): Locator => tree(scope).locator(`li[data-nav-work-id="${id}"]`);

/** Opens a workstream's children, if it is not already open. */
export const openDisclosure = async (scope: Scope, id: string): Promise<void> => {
  const disclosure = treeWork(scope, id).locator(':scope > .tree-row > [data-nav-disclosure]');
  if ((await disclosure.getAttribute('aria-expanded')) !== 'true') await disclosure.click();
  await expect(disclosure).toHaveAttribute('aria-expanded', 'true');
};

/** + Workstream, at the end of the tree's action row (Slice 85.2 R16; the pencil's menu before). */
export const addWorkstreamButton = (page: Page): Locator => page.locator('app-sidebar [data-nav-add-workstream]');

/** Choose pages…, the last row of the root's page list (Slice 85.2 R16). */
export const choosePages = (page: Page): Locator => page.locator('app-sidebar [data-nav-choose-pages]');

/** Opens the root's page settings or Add workstream from the tree. */
export const fromPencil = async (page: Page, item: 'pages' | 'add'): Promise<void> => {
  await (item === 'pages' ? choosePages(page) : addWorkstreamButton(page)).click();
};
