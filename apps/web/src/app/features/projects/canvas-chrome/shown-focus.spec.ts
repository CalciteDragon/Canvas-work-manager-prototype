import { afterEach, describe, expect, it } from 'vitest';
import { focusFirstShown, shows } from './shown-focus';
import { stubCheckVisibility } from './testing/check-visibility';

describe('focusFirstShown (Slice 85.5, design review round 3d)', () => {
  let restore: () => void = () => undefined;
  afterEach(() => restore());

  const card = (html: string): HTMLElement => {
    const root = document.createElement('div');
    root.innerHTML = html;
    document.body.append(root);
    return root;
  };

  it('focuses the first match that shows, past one a folded card hides', () => {
    restore = stubCheckVisibility();
    const root = card('<span style="display: none"><button data-a>Rename</button></span><button data-b>Section tools</button>');
    try {
      const focused = focusFirstShown(root, '[data-a], [data-b]');
      expect(focused).toBe(root.querySelector('[data-b]'));
      expect(document.activeElement).toBe(root.querySelector('[data-b]'));
    } finally { root.remove(); }
  });

  it('keeps the document order: the first shown match wins', () => {
    restore = stubCheckVisibility();
    const root = card('<button data-a>Rename</button><button data-b>Section tools</button>');
    try {
      expect(focusFirstShown(root, '[data-b], [data-a]')).toBe(root.querySelector('[data-a]'));
    } finally { root.remove(); }
  });

  it('moves nothing when no match shows', () => {
    restore = stubCheckVisibility();
    const root = card('<button data-a style="display: none">Rename</button><button data-elsewhere>Other</button>');
    try {
      (root.querySelector('[data-elsewhere]') as HTMLElement).focus();
      expect(focusFirstShown(root, '[data-a]')).toBeNull();
      expect(document.activeElement).toBe(root.querySelector('[data-elsewhere]'));
    } finally { root.remove(); }
  });

  it('takes an element as shown where the browser has no checkVisibility', () => {
    const element = document.createElement('button');
    expect('checkVisibility' in element).toBe(false);
    expect(shows(element)).toBe(true);
  });
});
