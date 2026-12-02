import { describe, expect, it } from 'vitest';
import { shortcutPageLabel, shortcutSourceLocation } from './shortcut-source-location';

describe('shortcutSourceLocation (82.3 R2.2)', () => {
  it('says the path alone on a root’s first page', () => {
    expect(shortcutSourceLocation(['Home renovation'], 'home')).toBe('Home renovation');
  });

  it('says "path · Work canvas" for a workstream', () => {
    expect(shortcutSourceLocation(['Home renovation', 'Kitchen'], 'work')).toBe('Home renovation / Kitchen · Work canvas');
  });

  it('names another root page by its kind', () => {
    expect(shortcutSourceLocation(['Home renovation'], 'reflections')).toBe('Home renovation · Reflections');
    expect(shortcutPageLabel('reflections')).toBe('Reflections');
    expect(shortcutPageLabel('home')).toBeNull();
  });
});
