import {
  UndoConflictNextStepSchema,
  type OperationHistoryDirection,
  type OperationHistoryEntry,
  type OperationHistoryRefusalDetails,
  type OperationHistorySummary,
  type ProjectId,
  type UndoResult,
} from '@cwm/contracts';
import { describe, expect, it } from 'vitest';
import {
  archivedHereFeedback,
  sectionRemovedFeedback,
  sectionRemoveFailedFeedback,
  canvasRefreshFailedFeedback,
  taskRemovedFeedback,
  workstreamCompletedFeedback,
  restoredItemFeedback,
  restoredProjectFeedback,
  conflictLines,
  createdUnderFeedback,
  crossOwnerFeedback,
  historyControl,
  historyGoneFeedback,
  transitionUncertainFeedback,
  nextStepCopy,
  transitionRefusalFeedback,
  transitionResultFeedback,
  type HistoryControlInput,
} from './history-feedback';

const expiresAt = '2026-09-23T10:00:00.000Z';
const entry = (label: string, blockedBy: OperationHistoryEntry['blockedBy'] = null): OperationHistoryEntry => ({
  actionId: 'operation-1' as OperationHistoryEntry['actionId'], operation: 'section.update', label, expiresAt, blockedBy,
});
const summary: OperationHistorySummary = {
  projectId: 'project-1' as ProjectId, historyId: null, revision: 0, undo: null, redo: null, blockedBy: null,
};
const base = { historyId: 'history-1', actionId: 'operation-1', summary } as const;
const conflict = { entityType: 'section', id: 'section-1', title: 'Notes', problem: 'field-changed', nextStep: 'change-by-hand' } as const;

const REFUSALS: OperationHistoryRefusalDetails[] = [
  { reason: 'history_not_next', ...base },
  { reason: 'history_revision_stale', ...base },
  { reason: 'history_expired', ...base, expiresAt },
  { reason: 'history_blocked', ...base, blockingProjectId: 'project-9' as ProjectId, blockingProjectTitle: 'Legacy attic' },
  { reason: 'history_conflict', ...base, conflicts: [conflict] },
  { reason: 'history_unavailable', ...base, problem: 'no-compatible-page' },
  { reason: 'history_retired', ...base, conflicts: [conflict] },
] as OperationHistoryRefusalDetails[];

describe('history feedback (Slice 41)', () => {
  it('words every refusal reason in both directions', () => {
    for (const direction of ['undo', 'redo'] as OperationHistoryDirection[]) {
      const verb = direction === 'undo' ? 'Undo' : 'Redo';
      const said = Object.fromEntries(REFUSALS.map((refusal) => [refusal.reason, transitionRefusalFeedback(direction, 'Renamed "A" to "B"', refusal)]));
      expect(said['history_revision_stale']!.message).toBe(`Someone changed this project since. Try ${verb} again.`);
      expect(said['history_not_next']!.message).toBe(`Someone changed this project since. Try ${verb} again.`);
      // 82.3 R3.1 (CL-08): one short message; the labelled sentence, quoted once, behind View details.
      expect(said['history_expired']!.message).toBe(`Couldn’t ${direction}.`);
      expect(said['history_expired']!.reason).toBe(`Renamed “A” to “B”. It is too old to ${direction}.`);
      // 82.3 R3.2: one verb, Restore.
      expect(said['history_blocked']!.message).toBe(`${verb} is blocked while Legacy attic is archived. Restore it, then try again.`);
      // Slice 79 Q9: the toast says it short; the reason and the repairs open from View details.
      expect(said['history_conflict']!.message).toBe(`Couldn’t ${direction}.`);
      expect(said['history_conflict']!.reason).toBe(`Renamed “A” to “B”. It can’t be ${direction === 'undo' ? 'undone' : 'redone'}: something it changed has changed since.`);
      expect(said['history_conflict']!.lines).toEqual([`Notes: Someone else changed it since. Make the change again by hand.`]);
      // 82.3 R3.4 (C82-CL-08): the first sentence is the message; the repair and the Archive hint open from View details.
      expect(said['history_unavailable']!.message).toBe('No page can currently receive this section.');
      expect(said['history_unavailable']!.reason).toBe(`Make a compatible page available, then try ${verb} again. Check Archive for retained content.`);
      expect(said['history_retired']!.message).toBe(`Couldn’t ${direction}.`);
      expect(said['history_retired']!.reason).toBe(`Renamed “A” to “B”. It can no longer be ${direction === 'undo' ? 'undone' : 'redone'}, so it was skipped.`);
    }
    const shortcut = transitionRefusalFeedback('undo', 'x', { ...REFUSALS[5], problem: 'shortcut-on-fallback-page' } as OperationHistoryRefusalDetails);
    expect(shortcut.message).toBe('A shortcut on the fallback page prevents restoration there.');
    expect(shortcut.reason).toBe('Remove the shortcut, then try Undo again. Check Archive for retained content.');
  });

  // 82.3 R3.1 (C82-CL-02, C82-CL-07): one level of quotes, names without ids, and the real repair.
  it('quotes a label once and reads an unquoted label as its own sentence', () => {
    const conflicted = REFUSALS[4]!;
    expect(transitionRefusalFeedback('undo', 'Restored "Legacy attic"', conflicted).reason)
      .toBe('Restored “Legacy attic”. It can’t be undone: something it changed has changed since.');
    expect(transitionRefusalFeedback('undo', 'Added the Notes section', conflicted).reason)
      .toBe('Added the Notes section. It can’t be undone: something it changed has changed since.');
  });

  it('names a conflict by its title, an untitled entity by its kind, and a missing one as no longer there, never by id', () => {
    const lines = conflictLines([
      { entityType: 'section', id: 'section-2', problem: 'field-changed', nextStep: 'change-by-hand' },
      { entityType: 'reflection', id: 'reflection-1', problem: 'field-changed', nextStep: 'change-by-hand' },
      { entityType: 'section', id: 'section-3', problem: 'missing', nextStep: 'nothing-to-restore' },
      { entityType: 'task', id: 'task-3', problem: 'missing', nextStep: 'nothing-to-restore' },
    ] as never, 'undo');
    expect(lines).toEqual([
      'Untitled section: Someone else changed it since. Make the change again by hand.',
      'Untitled reflection: Someone else changed it since. Make the change again by hand.',
      'A section that no longer exists: It no longer exists. Use Archive if it still has a saved copy.',
      'A task that no longer exists: It no longer exists. Use Archive if it still has a saved copy.',
    ]);
    for (const line of lines) expect(line).not.toMatch(/\[/);
  });

  it('says the take-down repair for an Undo of a reactivation and a Redo of an archive, and the generic line otherwise', () => {
    const dependent = { reason: 'history_conflict', ...base, conflicts: [{ entityType: 'project', id: 'project-legacy-child', title: 'Legacy shelving', problem: 'new-dependent', nextStep: 'restore-or-move-dependent-and-retry' }] } as OperationHistoryRefusalDetails;
    expect(transitionRefusalFeedback('undo', 'Restored "Legacy attic"', dependent, 'project.reactivate').lines).toEqual([
      'Legacy shelving is live inside it, so it can’t go back to archived. Archive or move Legacy shelving, then try Undo again.',
    ]);
    expect(transitionRefusalFeedback('redo', 'Archived "Legacy attic"', dependent, 'project.archive').lines).toEqual([
      'Legacy shelving is live inside it, so it can’t go back to archived. Archive or move Legacy shelving, then try Redo again.',
    ]);
    expect(transitionRefusalFeedback('undo', 'Archived "Legacy attic"', dependent, 'project.archive').lines).toEqual([
      'Legacy shelving: Restore or move the new dependent, then try Undo again.',
    ]);
    expect(transitionRefusalFeedback('undo', 'Restored "Legacy attic"', dependent).lines).toEqual([
      'Legacy shelving: Restore or move the new dependent, then try Undo again.',
    ]);
  });

  it('gives every next step a sentence that retries in the right direction', () => {
    for (const step of UndoConflictNextStepSchema.options) {
      expect(nextStepCopy(step, 'redo')).not.toMatch(/try Undo/);
      expect(nextStepCopy(step, 'undo').length).toBeGreaterThan(10);
    }
    expect(nextStepCopy('move-back-and-retry', 'redo')).toBe('Move it back to where it was, then try Redo again.');
  });

  it('deduplicates conflict lines by entity and repair', () => {
    expect(conflictLines([conflict, conflict, { ...conflict, nextStep: 'restore-state-and-retry' }], 'undo')).toHaveLength(2);
  });

  it('says where a removal Undo landed when it was not its own place', () => {
    const removal = (outcome: 'restored' | 'partial', strategy: string, pageEnabled = true) => ({
      operation: 'section.remove', outcome, section: {}, restoredRowCount: 0,
      placement: { pageId: 'page-2', index: 0, pageEnabled, strategy },
    }) as unknown as UndoResult;
    // Slice 85.2 C5 (W1-011, W4-003): a removal's Undo says what is true now, that it is back.
    expect(transitionResultFeedback('undo', 'Removed the Notes section', removal('restored', 'previous')).message)
      .toBe('The Notes section is back.');
    expect(transitionResultFeedback('undo', 'Removed the Notes section', removal('partial', 'fallback-page')).message)
      .toBe('The Notes section is back. It landed on another page.');
    // 82.3 R3.4 (C82-CL-08): no raw page id.
    expect(transitionResultFeedback('undo', 'Removed the Notes section', removal('restored', 'previous', false)).message)
      .toBe('The Notes section is back. It is on a page that is switched off. Turn that page on to see it.');
    expect(transitionResultFeedback('undo', 'Removed the Tasks shortcut', { operation: 'section-shortcut.remove' } as never).message)
      .toBe('The Tasks shortcut is back.');
    // Step 11's review: a sentence starts with a capital whatever the label's noun ("a shortcut", the
    // unreadable source's fallback, Slice 74).
    expect(transitionResultFeedback('undo', 'Removed a shortcut', { operation: 'section-shortcut.remove' } as never).message)
      .toBe('A shortcut is back.');
    expect(transitionResultFeedback('redo', 'Renamed "A" to "B"', { operation: 'project.update' } as never).message).toBe('Redone: Renamed “A” to “B”.');
  });

  it('names project creation in both transition directions', () => {
    const removed = { operation: 'project.add', outcome: 'removed', projectId: 'project-1' } as unknown as UndoResult;
    const restored = { operation: 'project.add', outcome: 'reapplied' } as unknown as UndoResult;
    expect(transitionResultFeedback('undo', 'Created "Recoverable project"', removed).message)
      .toBe('Undid: Created “Recoverable project”.');
    expect(transitionResultFeedback('redo', 'Created "Recoverable project"', restored).message)
      .toBe('Redone: Created “Recoverable project”.');
  });

  it('says a task removal’s history as Removed, as its row and toast do (Slice 84 R6.1, Open question 2 (b))', () => {
    const archive = (outcome: 'restored' | 'reapplied') => ({ operation: 'task.archive', outcome }) as unknown as UndoResult;
    expect(transitionResultFeedback('undo', 'Archived "Tile"', archive('restored')).message).toBe('“Tile” is back.');
    expect(transitionResultFeedback('redo', 'Archived "Tile"', archive('reapplied')).message).toBe('Redone: Removed “Tile”.');
    const removal: OperationHistoryEntry = { ...entry('Archived "Tile"'), operation: 'task.archive' };
    expect(historyControl({ direction: 'undo', readState: 'ready', entry: removal, transitionPending: null, writePending: false }).name)
      .toBe('Undo: Removed "Tile"');
    expect(transitionRefusalFeedback('undo', 'Archived "Tile"', REFUSALS[6]!, 'task.archive').reason)
      .toBe('Removed “Tile”. It can no longer be undone, so it was skipped.');
    // Only the task's removal: a reflection or a project archive keeps its own word.
    expect(transitionResultFeedback('undo', 'Archived "Notes"', { operation: 'reflection.archive' } as never).message).toBe('Undid: Archived “Notes”.');
    expect(historyControl({ direction: 'undo', readState: 'ready', entry: { ...entry('Archived "Kitchen"'), operation: 'project.archive' }, transitionPending: null, writePending: false }).name)
      .toBe('Undo: Archived "Kitchen"');
  });

  it('words cross-owner guidance with its link, and the archive that stays', () => {
    expect(crossOwnerFeedback('Completed "Tile"', 'project-kitchen' as ProjectId, 'Kitchen')).toEqual({
      tone: 'status',
      message: 'Completed “Tile”.',
      link: { projectId: 'project-kitchen', label: 'Open Kitchen' },
    });
    // Slice 81, Q13 (b): the new workstream is open, so its create's toast names the parent and links nowhere.
    expect(createdUnderFeedback('Pantry', 'Kitchen')).toEqual({ tone: 'status', message: 'Created Pantry under Kitchen.' });
    expect(createdUnderFeedback('Pantry', '')).toEqual({ tone: 'status', message: 'Created Pantry.' });
    expect(archivedHereFeedback('Garden').message).toBe('Archived Garden.');
    expect(archivedHereFeedback('Kitchen', 1).message).toBe('Archived Kitchen and 1 workstream.');
    expect(archivedHereFeedback('Home renovation', 3).message).toBe('Archived Home renovation and 3 workstreams.');
    // 82.3 R3.4 (C82-CL-08): the headline is the message; the count opens from View details.
    expect(restoredProjectFeedback('Kitchen', 'active', 1)).toEqual({ tone: 'status', message: 'Restored Kitchen as Active.', reason: '1 workstream came back as it was.' });
    expect(restoredProjectFeedback('Home renovation', 'on_hold', 3)).toEqual({ tone: 'status', message: 'Restored Home renovation as On hold.', reason: '3 workstreams came back as they were.' });
    expect(restoredProjectFeedback('Garden', 'active')).toEqual({ tone: 'status', message: 'Restored Garden as Active.' });
  });

  it('words every adopter feedback without naming absent controls', () => {
    const rows = [
      [sectionRemovedFeedback('Notes'), 'Removed the Notes section.'],
      [sectionRemovedFeedback('Notes', true), 'The Notes section was already removed.'],
      [sectionRemoveFailedFeedback({ sentence: 'Couldn’t remove the Notes section. Try again.', reason: 'host stopped' }), 'Couldn’t remove the Notes section. Try again.'],
      [canvasRefreshFailedFeedback(), 'The change was saved, but this canvas could not be refreshed.'],
      [taskRemovedFeedback('Tile'), 'Removed “Tile”.'],
      [workstreamCompletedFeedback('Kitchen'), 'Completed Kitchen.'],
      [restoredItemFeedback('Tile', 'Renovation › Kitchen', 'Work'), 'Restored “Tile” to Renovation › Kitchen › Work.'],
      [restoredItemFeedback('Tile', 'Renovation', 'Todos', false), 'Restored “Tile” to Renovation › Todos, which is switched off.'],
      // Q5 (d): a root's first page is named by its project.
      [restoredItemFeedback('Tile', 'Renovation', null), 'Restored “Tile” to Renovation.'],
      [restoredProjectFeedback('Kitchen', 'active'), 'Restored Kitchen as Active.'],
      [restoredProjectFeedback('Kitchen', 'on_hold'), 'Restored Kitchen as On hold.'],
      [historyGoneFeedback(), 'That change can no longer be undone or redone.'],
      [transitionUncertainFeedback('undo'), 'Undo may not have completed. Check the page before trying again.'],
      [transitionUncertainFeedback('redo'), 'Redo may not have completed. Check the page before trying again.'],
    ] as const;
    for (const [feedback, expected] of rows) {
      expect(feedback.message).toBe(expected);
      expect(feedback.message).not.toMatch(/header|history|the controls|was recorded|\d{4}-\d{2}-\d{2}T|"/);
    }
  });

  it('keeps a failed removal’s reason in its detail, out of the sentence (Slice 78)', () => {
    expect(sectionRemoveFailedFeedback({ sentence: 'Couldn’t remove the Notes section. Try again.', reason: 'host stopped' }))
      .toEqual({ tone: 'alert', message: 'Couldn’t remove the Notes section. Try again.', detail: 'host stopped' });
    expect(sectionRemoveFailedFeedback({ sentence: 'Couldn’t remove the Notes section. Try again.', reason: null }).detail).toBeUndefined();
  });

  it('names each control state, enabled only for an unblocked step', () => {
    const control = (overrides: Partial<HistoryControlInput>) => historyControl({
      direction: 'undo', readState: 'ready', entry: entry('Collapsed the Tasks shortcut'), transitionPending: null, writePending: false, ...overrides,
    });
    expect(control({})).toEqual({ name: 'Undo: Collapsed the Tasks shortcut', enabled: true });
    expect(control({ direction: 'redo' })).toEqual({ name: 'Redo: Collapsed the Tasks shortcut', enabled: true });
    expect(control({ entry: null })).toEqual({ name: 'Nothing to undo', enabled: false });
    expect(control({ direction: 'redo', entry: null })).toEqual({ name: 'Nothing to redo', enabled: false });
    expect(control({ readState: 'loading' })).toEqual({ name: 'Loading history…', enabled: false });
    expect(control({ readState: 'unavailable' })).toEqual({ name: 'History unavailable', enabled: false });
    // Slice 85.1 R17 (C85-L3-002): the pending names differ and begin with their verb.
    expect(control({ writePending: true })).toEqual({ name: 'Undo: saving a change…', enabled: false });
    expect(control({ direction: 'redo', writePending: true })).toEqual({ name: 'Redo: saving a change…', enabled: false });
    // Slice 82.2 R2.4: pending is this control's own transition, and only that.
    expect(control({ transitionPending: 'undo' })).toEqual({ name: 'Undoing…', enabled: false, pending: true });
    expect(control({ direction: 'redo', transitionPending: 'redo' })).toEqual({ name: 'Redoing…', enabled: false, pending: true });
    expect(control({ transitionPending: 'redo' }).pending).toBeUndefined();
    expect(control({ direction: 'redo', transitionPending: 'undo' }).pending).toBeUndefined();
    expect(control({ direction: 'redo', transitionPending: 'undo' })).toEqual({ name: 'Redo: saving a change…', enabled: false });
    const blocker = { projectId: 'project-legacy' as ProjectId, title: 'Legacy attic' };
    expect(control({ entry: entry('x', blocker) })).toEqual({ name: 'Undo unavailable while Legacy attic is archived', enabled: false });
    expect(control({ direction: 'redo', entry: entry('x', blocker) })).toEqual({ name: 'Redo unavailable while Legacy attic is archived', enabled: false });
  });
});
