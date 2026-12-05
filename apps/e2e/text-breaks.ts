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

/** One element whose own text breaks inside a word: where it is, what it says, and how many breaks. */
export interface WordBreakHit { element: string; owner: string; text: string; breaks: number }

/**
 * Every visible text on the page that breaks inside a word (Slice 81.1, Gate 2): each text node's breaks, as
 * `countWordBreaks` counts them, grouped by its parent element. Text inside a visually hidden box (1 px wide or
 * tall, as `.visually-hidden` is) and inside a field is skipped. A `display: contents` box draws no box of its own
 * (its rectangle is 0×0), so it is looked through, not taken as hidden: a Task List row's title sits under one
 * (Slice 81.1 real use). Self-contained, so `page.evaluate` can carry it.
 */
export function collectWordBreaks(): WordBreakHit[] {
  const letter = /[\p{L}\p{N}]/u;
  const describe = (e: Element | null) => {
    if (!e) return '';
    const data = [...e.attributes].map(a => a.name).filter(n => n.startsWith('data-') && !n.startsWith('data-ng')).slice(0, 2);
    const classes = [...e.classList].filter(c => !c.startsWith('ng-')).slice(0, 2);
    return e.tagName.toLowerCase() + classes.map(c => '.' + c).join('') + data.map(d => `[${d}]`).join('');
  };
  const hidden = (e: Element) => {
    for (let at: Element | null = e; at && at !== document.body; at = at.parentElement) {
      if (getComputedStyle(at).display === 'contents') continue;
      const r = at.getBoundingClientRect();
      if (r.width <= 2 || r.height <= 2) return true;
      if (['TEXTAREA', 'INPUT', 'SELECT', 'OPTION'].includes(at.tagName)) return true;
    }
    return false;
  };
  const hits = new Map<Element, WordBreakHit>();
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    const text = node.textContent ?? '';
    const parent = node.parentElement;
    if (!parent || !/[\p{L}\p{N}]{2}/u.test(text) || hidden(parent)) continue;
    let previous: DOMRect | null = null, breaks = 0;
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
    if (!breaks) continue;
    const owner = parent.closest('[data-section-frame],[data-dashboard-tile],[data-archived-item],dialog,[role=dialog],header,nav,aside,main') ?? null;
    const hit = hits.get(parent) ?? { element: describe(parent), owner: describe(owner), text: '', breaks: 0 };
    hit.text = (hit.text + ' ' + text).replace(/\s+/g, ' ').trim().slice(0, 160);
    hit.breaks += breaks;
    hits.set(parent, hit);
  }
  return [...hits.values()];
}
