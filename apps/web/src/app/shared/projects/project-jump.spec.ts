import { describe, expect, it } from 'vitest';
import { DefaultUrlSerializer } from '@angular/router';
import { isSameProjectPageJump } from './project-jump';

const parse = (url: string) => new DefaultUrlSerializer().parse(url);
const replaces = (here: string, there: string) => isSameProjectPageJump(parse(here), parse(there));

describe('project shortcut history', () => {
  it('treats the root and explicit Home as the same page when following a section anchor', () => {
    expect(replaces('/projects/p', '/projects/p/pages/home#section-brainstorm')).toBe(true);
    expect(replaces('/projects/p/pages/home#section-brainstorm', '/projects/p')).toBe(true);
  });

  it('keeps a real page or task detail visit as a separate Back step', () => {
    const start = '/projects/p';
    for (const target of ['/projects/q#section-brief', '/projects/p/pages/reflections#section-notes',
      '/projects/p/pages/home?task=task-1#section-tasks', '/app']) {
      expect(replaces(start, target)).toBe(false);
    }
  });
});
