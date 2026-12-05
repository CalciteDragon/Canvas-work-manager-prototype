import { describe, expect, it } from 'vitest';
import { GatewayError } from '../../core/gateway/gateway-error';
import { failureCode, headedReadFailure, invalidInput, readFailure, writeFailure } from './failure';

const REASON = 'Task "task-kitchen-1" was not found (404).';

describe('failure (Slice 78, §24, §63)', () => {
  it('marks only a refusal of the person’s input invalid (Slice 82.2 R4.3)', () => {
    expect(invalidInput('Enter a task title.')).toEqual({ sentence: 'Enter a task title.', reason: null, invalid: true });
    expect(writeFailure(new GatewayError('unreachable', 0, 'offline'), 'Not saved.').invalid).toBeUndefined();
    expect(readFailure(new GatewayError('unreachable', 0, 'offline'), 'this task list').invalid).toBeUndefined();
  });

  it('gives each read code its product sentence', () => {
    expect(readFailure(new GatewayError('not_found', 404, REASON), 'this task list'))
      .toEqual({ sentence: 'This task list isn’t available.', reason: REASON });
    expect(readFailure(new GatewayError('unreachable', 0, 'fetch failed'), 'your projects'))
      .toEqual({ sentence: 'Couldn’t reach your workspace, so your projects didn’t load.', reason: 'fetch failed' });
    expect(readFailure(new GatewayError('internal_error', 500, 'boom'), 'this project'))
      .toEqual({ sentence: 'Couldn’t load this project.', reason: 'boom' });
  });

  it('keeps the reason, a quoted id and the status out of every sentence', () => {
    for (const code of ['not_found', 'unreachable', 'internal_error', 'invalid_response', 'rule_violation'] as const) {
      const { sentence } = readFailure(new GatewayError(code, 404, REASON), 'this journal');
      expect(sentence).not.toContain(REASON);
      expect(sentence).not.toMatch(/task-kitchen-1|404|"/);
    }
    const write = writeFailure(new GatewayError('rule_violation', 409, REASON), 'Couldn’t complete “Order tiles”. Try again.');
    expect(write).toEqual({ sentence: 'Couldn’t complete “Order tiles”. Try again.', reason: REASON });
  });

  it('reads code and message structurally, from an object with only those', () => {
    expect(readFailure({ code: 'not_found', message: 'gone' }, 'this journal'))
      .toEqual({ sentence: 'This journal isn’t available.', reason: 'gone' });
    expect(writeFailure({ code: 'conflict', message: 'stale' }, 'Couldn’t save.')).toEqual({ sentence: 'Couldn’t save.', reason: 'stale' });
  });

  it('under a heading that names the read, says only what the heading does not (Open question 4)', () => {
    expect(headedReadFailure(new GatewayError('unreachable', 0, 'fetch failed')))
      .toEqual({ sentence: 'Couldn’t reach your workspace.', reason: 'fetch failed' });
    expect(headedReadFailure(new GatewayError('internal_error', 500, 'boom')))
      .toEqual({ sentence: 'Something went wrong while it was loading.', reason: 'boom' });
    expect(headedReadFailure(new GatewayError('internal_error', 500, REASON)).sentence).not.toMatch(/task-kitchen-1|404|"/);
  });

  it('gives a non-error the generic sentence and String(error) as its reason', () => {
    expect(readFailure('socket hang up', 'Home')).toEqual({ sentence: 'Couldn’t load Home.', reason: 'socket hang up' });
    expect(readFailure(undefined, 'Home')).toEqual({ sentence: 'Couldn’t load Home.', reason: 'undefined' });
    expect(readFailure({ code: 42 }, 'Home')).toEqual({ sentence: 'Couldn’t load Home.', reason: '[object Object]' });
  });

  it('reads a code for a caller that words its own sentence, and nothing from a non-error', () => {
    expect(failureCode(new GatewayError('unreachable', 0, 'offline'))).toBe('unreachable');
    expect(failureCode({ code: 42 })).toBeNull();
    expect(failureCode('unreachable')).toBeNull();
  });

});
