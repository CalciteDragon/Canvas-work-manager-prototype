import { ProjectStatusSchema } from '@cwm/contracts';
import { describe, expect, it } from 'vitest';
import { projectStatusLabel } from './project-status-label';

describe('projectStatusLabel (Slice 82.3 R3.3)', () => {
  it('words each status once, with a lower-case h in "On hold"', () => {
    expect(ProjectStatusSchema.options.map(projectStatusLabel)).toEqual(['Planning', 'Active', 'On hold', 'Completed', 'Archived']);
  });
});
