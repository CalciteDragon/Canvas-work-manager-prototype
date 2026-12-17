/** Helpers for the inline project tree and its named pages. */
import { expect, type Locator, type Page } from '@playwright/test';

type Scope = Page | Locator;

/** The sidebar tree. */
export const tree = (scope: Scope): Locator => scope.locator('app-sidebar');

/** A page's entry in the tree. Home is the root's own row; every other page has its own link. */
export const treePage = (scope: Scope, id: string): Locator =>
  id === 'home' ? tree(scope).locator('[data-nav-root]') : tree(scope).locator(`[data-nav-page="${id}"]`);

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

/** The active project's single page creation action. */
export const addPageButton = (page: Page): Locator => tree(page).locator('[data-nav-add-page]');

/** Create a named page using the active root, then wait for its canvas. */
export const addPage = async (page: Page, name: string): Promise<string> => {
  await addPageButton(page).click();
  const dialog = page.getByRole('dialog', { name: 'Add page' });
  await expect(dialog.getByRole('combobox')).toHaveCount(0);
  await dialog.locator('[data-create-work-name]').fill(name);
  await dialog.locator('[data-create-work-submit]').click();
  await expect(page.locator('h1[data-project-name]')).toHaveText(name);
  const id = new URL(page.url()).pathname.split('/').at(-1)!;
  await expect(treePage(page, id)).toHaveAttribute('aria-current', 'page');
  return id;
};
