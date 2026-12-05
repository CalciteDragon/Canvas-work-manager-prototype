import { describe, expect, it } from 'vitest';
import { taskOwnerLink } from './task-link';

const owner = (pageKind: string) => ({ projectId: 'project-1', pageKind, sectionId: 'section-tasks' });

// Slice 79 (W4-028) made one rule for a task's owner; Slice 82.1 (R2.1) adds the task itself.
describe('taskOwnerLink', () => {
  it('opens a work unit’s canvas at the project route', () => {
    expect(taskOwnerLink(owner('work'), 'task-1').route).toEqual(['/projects', 'project-1']);
  });

  it('opens any other page at its page route', () => {
    expect(taskOwnerLink(owner('home'), 'task-1').route).toEqual(['/projects', 'project-1', 'pages', 'home']);
  });

  it('lands on the owner section and names the task', () => {
    expect(taskOwnerLink(owner('home'), 'task-1')).toEqual({
      route: ['/projects', 'project-1', 'pages', 'home'], fragment: 'section-section-tasks', queryParams: { task: 'task-1' },
    });
  });

  it('names no task when given none (a section link)', () => {
    expect(taskOwnerLink(owner('work'))).toEqual({ route: ['/projects', 'project-1'], fragment: 'section-section-tasks' });
  });
});
