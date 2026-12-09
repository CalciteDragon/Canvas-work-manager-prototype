import { describe, expect, it } from 'vitest';
import { progressOf } from './progress-formula';

const task = (status: 'todo' | 'done' | 'cancelled', estimate?: number) => ({ status, ...(estimate === undefined ? {} : { estimate }) });

describe('progressOf (§39, Slice 85.2 R14)', () => {
  it('counts done tasks against every task for the count formula, cancelled included', () => {
    expect(progressOf({ progressFormula: 'count' }, [task('done'), task('todo'), task('cancelled')])).toEqual({
      formula: 'count', percentage: 33, completed: 1, total: 3, explanation: '1 of 3 tasks complete',
    });
  });

  it('weights by estimate, an unestimated task counting one', () => {
    expect(progressOf({ progressFormula: 'weighted' }, [task('done', 1), task('todo', 4)])).toEqual({
      formula: 'weighted', percentage: 20, completed: 1, total: 5, explanation: '1 of 5 estimate points complete',
    });
    expect(progressOf({ progressFormula: 'weighted' }, [task('done', 3), task('todo')])).toMatchObject({ percentage: 75, completed: 3, total: 4 });
  });

  it('quotes the entered figure for manual, and zero when none was entered, whatever the tasks say', () => {
    expect(progressOf({ progressFormula: 'manual', manualProgress: 50 }, [task('todo')])).toEqual({
      formula: 'manual', percentage: 50, completed: 50, total: 100, explanation: '50% entered manually',
    });
    expect(progressOf({ progressFormula: 'manual' }, [])).toMatchObject({ formula: 'manual', percentage: 0 });
  });

  it('has nothing to measure without tasks, for count and weighted', () => {
    for (const progressFormula of ['count', 'weighted'] as const) {
      expect(progressOf({ progressFormula }, [])).toEqual({
        formula: progressFormula, percentage: null, completed: 0, total: 0, explanation: 'No tasks to measure',
      });
    }
  });
});
