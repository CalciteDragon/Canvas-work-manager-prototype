/**
 * jsdom has no `checkVisibility()`, and no container queries. This stub stands in for a narrow card's fold: an element
 * shows unless it or an ancestor has an inline `display: none`. Returns the restore.
 */
export function stubCheckVisibility(): () => void {
  const prototype = Element.prototype as Element & { checkVisibility?: () => boolean };
  const had = Object.prototype.hasOwnProperty.call(prototype, 'checkVisibility');
  const original = prototype.checkVisibility;
  Object.defineProperty(prototype, 'checkVisibility', {
    configurable: true,
    writable: true,
    value(this: Element): boolean {
      for (let element: Element | null = this; element !== null; element = element.parentElement) {
        if ((element as HTMLElement).style?.display === 'none') return false;
      }
      return true;
    },
  });
  return () => {
    if (had) Object.defineProperty(prototype, 'checkVisibility', { configurable: true, writable: true, value: original });
    else delete (prototype as { checkVisibility?: unknown }).checkVisibility;
  };
}
