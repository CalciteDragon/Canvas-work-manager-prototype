import type { Locator, Page } from '@playwright/test';

/**
 * Slice 81.1 R3.2: the number of breaks inside a word in an element's text — two adjacent letters or
 * digits, in one text node, whose character boxes (one `Range` per character) sit on different lines.
 * A line that ends at a space or after a hyphen is not one. Self-contained, so `evaluate` can carry it.
 */
export function countWordBreaks(root: Element): number {
  const letter = /[\p{L}\p{N}]/u;
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
  let breaks = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? '';
    let previous: DOMRect | null = null;
    for (let i = 0; i < text.length; i++) {
      if (!letter.test(text[i]!)) { previous = null; continue; }
      const range = document.createRange();
      range.setStart(node, i);
      range.setEnd(node, i + 1);
      const box = range.getBoundingClientRect();
      if (box.width === 0 && box.height === 0) { previous = null; continue; }
      if (previous && box.top >= previous.top + previous.height / 2) breaks++;
      previous = box;
    }
  }
  return breaks;
}

/** Breaks inside a word in each element the locator matches, in order. */
export const wordBreaks = (target: Locator): Promise<number[]> => target.evaluateAll((elements, source) => {
  const count = new Function(`return (${source})`)() as (root: Element) => number;
  return elements.map(count);
}, countWordBreaks.toString());

/** Installs the helper as `window.cwmWordBreaks`, for probes that run as one `page.evaluate`. */
export const installWordBreaks = (page: Page): Promise<void> =>
  page.evaluate(source => { (window as unknown as { cwmWordBreaks: unknown }).cwmWordBreaks = new Function(`return (${source})`)(); }, countWordBreaks.toString());
