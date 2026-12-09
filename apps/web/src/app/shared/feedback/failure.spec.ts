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
    const write = writeFailure(new GatewayError('internal_error', 500, REASON), 'Couldn’t complete “Order tiles”.');
    expect(write).toEqual({ sentence: 'Couldn’t complete “Order tiles”. Try again.', reason: REASON });
    const refused = writeFailure(new GatewayError('rule_violation', 409, 'project "project-kitchen" is archived and cannot take new work'), 'Couldn’t add the Markdown section.');
    expect(refused.sentence).not.toMatch(/project-kitchen|archived and cannot|409|"/);
  });

  it('reads code and message structurally, from an object with only those', () => {
    expect(readFailure({ code: 'not_found', message: 'gone' }, 'this journal'))
      .toEqual({ sentence: 'This journal isn’t available.', reason: 'gone' });
    expect(writeFailure({ code: 'conflict', message: 'stale' }, 'Couldn’t save.')).toEqual({ sentence: 'Couldn’t save. Try again.', reason: 'stale' });
    expect(writeFailure({ code: 'not_found', message: 'gone' }, 'Couldn’t save.'))
      .toEqual({ sentence: 'Couldn’t save. It’s no longer there, so trying again won’t change it.', reason: 'gone', refused: true });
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

  describe('a write refused by the host says it was refused (Slice 85.2 R21, L4-003)', () => {
    const SENTENCE = 'Couldn’t add the Markdown section.';
    const HOST = 'project "project-kitchen" is archived and cannot take new work';

    it('says a rule_violation was refused, why in product words, with no Try again and no host text', () => {
      const failure = writeFailure(new GatewayError('rule_violation', 409, HOST), SENTENCE);
      expect(failure).toEqual({
        sentence: 'Couldn’t add the Markdown section. The project’s rules don’t allow it, so trying again won’t change it.',
        reason: HOST,
        refused: true,
      });
      expect(failure.sentence).not.toContain('Try again');
    });

    it('treats a conflict as transient, since a retry mints a new id (Open question 3 (b))', () => {
      expect(writeFailure(new GatewayError('conflict', 409, 'Reload and retry.'), SENTENCE))
        .toEqual({ sentence: 'Couldn’t add the Markdown section. Try again.', reason: 'Reload and retry.' });
    });

    it('ends a transient failure, and an error with no code, with Try again', () => {
      expect(writeFailure(new GatewayError('internal_error', 500, 'boom'), SENTENCE))
        .toEqual({ sentence: 'Couldn’t add the Markdown section. Try again.', reason: 'boom' });
      expect(writeFailure(new GatewayError('unreachable', 0, 'fetch failed'), SENTENCE))
        .toEqual({ sentence: 'Couldn’t add the Markdown section. Try again.', reason: 'fetch failed' });
      expect(writeFailure(new Error('socket hang up'), SENTENCE))
        .toEqual({ sentence: 'Couldn’t add the Markdown section. Try again.', reason: 'socket hang up' });
    });

    it('leaves Try again to the caller’s button, and still says a refusal was refused', () => {
      expect(writeFailure(new GatewayError('internal_error', 500, 'boom'), 'Couldn’t complete “Order tiles”.', { retry: 'button' }))
        .toEqual({ sentence: 'Couldn’t complete “Order tiles”.', reason: 'boom' });
      expect(writeFailure(new GatewayError('rule_violation', 409, HOST), 'Couldn’t complete “Order tiles”.', { retry: 'button' }))
        .toEqual({
          sentence: 'Couldn’t complete “Order tiles”. The project’s rules don’t allow it, so trying again won’t change it.',
          reason: HOST,
          refused: true,
        });
    });

    it('adds nothing to a sentence that says what to do itself', () => {
      expect(writeFailure(new GatewayError('unreachable', 0, 'offline'), 'Couldn’t confirm “Tiles” was added. Check the list before adding it again.', { retry: 'none' }))
        .toEqual({ sentence: 'Couldn’t confirm “Tiles” was added. Check the list before adding it again.', reason: 'offline' });
    });

    it('is a refusal for the five refusal codes only', () => {
      for (const code of ['rule_violation', 'invalid_request', 'not_found', 'unauthorized', 'permission_denied']) {
        expect(writeFailure({ code, message: 'x' }, SENTENCE).refused, code).toBe(true);
      }
      for (const code of ['conflict', 'busy', 'internal_error', 'invalid_response', 'unreachable']) {
        const failure = writeFailure({ code, message: 'x' }, SENTENCE);
        expect(failure.refused, code).toBeUndefined();
        expect(failure.sentence, code).toBe('Couldn’t add the Markdown section. Try again.');
      }
    });

    it('gives each refusal code its own clause', () => {
      const clause = (code: string, options?: Parameters<typeof writeFailure>[2]) =>
        writeFailure({ code, message: 'x' }, SENTENCE, options).sentence.slice(SENTENCE.length + 1);
      expect(clause('not_found')).toBe('It’s no longer there, so trying again won’t change it.');
      expect(clause('not_found', { subject: 'The Kitchen workstream' })).toBe('The Kitchen workstream is no longer there, so trying again won’t change it.');
      expect(clause('permission_denied')).toBe('You don’t have permission for this, so trying again won’t change it.');
      expect(clause('unauthorized')).toBe('You don’t have permission for this, so trying again won’t change it.');
      expect(clause('invalid_request')).toBe('Something in it wasn’t accepted, so trying again won’t change it.');
      expect(clause('rule_violation')).toBe('The project’s rules don’t allow it, so trying again won’t change it.');
    });

    it('words a rule the caller knows from its own state in place of the generic clause', () => {
      expect(writeFailure({ code: 'rule_violation', message: HOST }, SENTENCE, { rule: '“Home renovation” is archived, so nothing can be added to it.' }))
        .toEqual({ sentence: 'Couldn’t add the Markdown section. “Home renovation” is archived, so nothing can be added to it.', reason: HOST, refused: true });
      // A known rule is only for a rule_violation; another refusal keeps its own clause.
      expect(writeFailure({ code: 'not_found', message: 'gone' }, SENTENCE, { rule: 'ignored' }).sentence)
        .toBe('Couldn’t add the Markdown section. It’s no longer there, so trying again won’t change it.');
    });
  });
});
