import type {
  OperationHistoryDirection,
  OperationHistoryEntry,
  OperationHistoryRefusalDetails,
  ProjectId,
  ProjectStatus,
  RedoResult,
  UndoConflict,
  UndoConflictNextStep,
  UndoResult,
} from '@cwm/contracts';
import type { ReceiptUndoResult } from '../../../core/history/receipt-undo';
import type { OperationWriteReport } from '../../../core/history/operation-history-reporter';
import type { Failure } from '../../../shared/feedback/failure';
import { PROJECT_STATUS_LABELS } from '../../../shared/projects/project-status-label';

/**
 * **Every sentence the header's Undo/Redo controls say** (Slice 41, §31), as pure functions over
 * the contract unions, so a new refusal reason or next step fails to compile until it is worded.
 * Moved here from the canvas store and the retired notice, and rewritten for both directions.
 */

/** An operation type, as a history entry and a receipt name it. */
type HistoryOperation = OperationHistoryEntry['operation'];

/** One line of header feedback. `link` is the cross-owner "Open Kitchen" route. */
export interface HistoryFeedback extends ReceiptUndoResult {
  /** Cross-owner writes retain the receipt for the shell's acting toast. */
  report?: OperationWriteReport;
}

/** Normalize captured labels to the same curly quotes as newly worded toast copy. */
const curly = (text: string): string => text.replace(/"([^"]*)"/g, '“$1”');

/**
 * A history label as the controls and toasts say it. A task's removal says Removed, as its row action
 * and its toast do (Slice 84 R6.1, Open question 2 (b)); the domain's label stays `Archived "X"`, which
 * an agent reads, and every other label is said as stored.
 */
export const spokenLabel = (operation: HistoryOperation | undefined, label: string): string =>
  operation === 'task.archive' && label.startsWith('Archived ') ? `Removed ${label.slice('Archived '.length)}` : label;

/** Section removal, including a recovered receipt from an explicit retry. */
export const sectionRemovedFeedback = (name: string, already = false): HistoryFeedback => ({
  tone: 'status', message: already ? `The ${name} section was already removed.` : `Removed the ${name} section.`,
});
/** A failed removal keeps its explicit retry in the acting toast; its reason opens from the toast's View details (Slices 78, 79). */
export const sectionRemoveFailedFeedback = (failure: Failure): HistoryFeedback => ({
  tone: 'alert', message: failure.sentence, ...(failure.reason === null ? {} : { detail: failure.reason }),
});
/** A saved write is acknowledged independently from its failed follow-up read. */
export const canvasRefreshFailedFeedback = (): HistoryFeedback => ({ tone: 'status', message: 'The change was saved, but this canvas could not be refreshed.' });
/** A removed task remains recoverable in Archive; it says Removed, as its row action does (Slice 84 R6.1). */
export const taskRemovedFeedback = (title: string): HistoryFeedback => ({ tone: 'status', message: `Removed “${title}”.` });
/** The workstream completion acknowledgement. */
export const workstreamCompletedFeedback = (name: string): HistoryFeedback => ({ tone: 'status', message: `Completed ${name}.` });
/**
 * Restore names the actual destination, including a switched-off page. `page` is `null` for a
 * root's first page, which its project's name already names (Slice 81, Q5 (d)).
 */
export const restoredItemFeedback = (title: string, breadcrumb: string, page: string | null, pageEnabled = true): HistoryFeedback => ({
  tone: 'status', message: `Restored “${title}” to ${breadcrumb}${page === null ? '' : ` › ${page}`}${pageEnabled ? '.' : ', which is switched off.'}`,
});
/**
 * Project restore names the selected resulting status. Slice 82.3 R3.4 (C82-CL-08): the headline is
 * the message; what came back with it is the reason, behind View details.
 */
export const restoredProjectFeedback = (name: string, status: string | null, workstreams = 0): HistoryFeedback => ({
  tone: 'status',
  message: status === null ? `Restored ${name}.` : `Restored ${name} as ${PROJECT_STATUS_LABELS[status as ProjectStatus] ?? status}.`,
  ...(workstreams === 0 ? {} : { reason: `${workstreams} item${workstreams === 1 ? ' came back as it was' : 's came back as they were'}.` }),
});

const VERB: Record<OperationHistoryDirection, string> = { undo: 'Undo', redo: 'Redo' };
const PAST: Record<OperationHistoryDirection, string> = { undo: 'undone', redo: 'redone' };

/** The repair each conflict's `nextStep` asks for, ending in the direction's retry. */
export const nextStepCopy = (step: UndoConflictNextStep, direction: OperationHistoryDirection): string => {
  const verb = VERB[direction];
  switch (step) {
    case 'move-back-and-retry':
      return `Move it back to where it was, then try ${verb} again.`;
    case 'restore-state-and-retry':
      return `Restore its previous state, then try ${verb} again.`;
    case 'restore-or-move-dependent-and-retry':
      return `Restore or move the new dependent, then try ${verb} again.`;
    case 'remove-reference-and-retry':
      return `Remove the reference, then try ${verb} again.`;
    case 'change-by-hand':
      return 'Someone else changed it since. Make the change again by hand.';
    case 'change-by-hand-or-archive':
      return 'Someone else changed it since. Make the change again by hand, or check Archive for retained content.';
    case 'nothing-to-undo':
      return `It is already in that state, so there is nothing to ${direction} for this item.`;
    case 'nothing-to-restore':
      return 'It no longer exists. Use Archive if it still has a saved copy.';
    default: {
      const unknown: never = step;
      return String(unknown);
    }
  }
};

/**
 * A conflict's subject as a person reads it: its current name, never a record id (Slice 82.3
 * R3.1). An untitled entity is named by its kind ("Untitled section"); a missing one, which the
 * contract leaves without a title, is "A section that no longer exists".
 */
export const conflictSubject = (conflict: Pick<UndoConflict, 'entityType' | 'title' | 'problem'>): string => {
  if (conflict.title !== undefined) return conflict.title;
  if (conflict.problem === 'missing') return `A ${conflict.entityType} that no longer exists`;
  return `Untitled ${conflict.entityType}`;
};

/**
 * A take-down transition puts a project back to archived: an Undo of a reactivation or a Redo of
 * an archive. Both refuse a live workstream added since with the same `new-dependent` conflict.
 */
const isTakeDown = (direction: OperationHistoryDirection, operation: HistoryOperation | undefined): boolean =>
  (direction === 'undo' && operation === 'project.reactivate') || (direction === 'redo' && operation === 'project.archive');

/**
 * One line per entity and repair: the same section can conflict twice on one repair. A take-down's
 * new live workstream says the repair that works (Slice 82.3 R3.1): archive or move it.
 */
export const conflictLines = (
  conflicts: readonly UndoConflict[],
  direction: OperationHistoryDirection,
  operation?: HistoryOperation,
): string[] => {
  const seen = new Set<string>();
  return conflicts.flatMap((conflict) => {
    const key = `${conflict.entityType}:${conflict.id}:${conflict.nextStep}`;
    if (seen.has(key)) return [];
    seen.add(key);
    const subject = conflictSubject(conflict);
    if (isTakeDown(direction, operation) && conflict.entityType === 'project' && conflict.problem === 'new-dependent') {
      return [`${subject} is live inside it, so it can’t go back to archived. Archive or move ${subject}, then try ${VERB[direction]} again.`];
    }
    return [`${subject}: ${nextStepCopy(conflict.nextStep, direction)}`];
  });
};

/** The quoted subject of a `project.add` label (`Created "X"` → `"X"`), or the label itself. */
export const createdSubjectOf = (label: string): string =>
  label.startsWith('Created ') ? label.slice('Created '.length) : label;

/**
 * Undo says what is true now (Slice 85.2 C5): a removal's Undo says the thing is back ("The Notes
 * section is back.", "“Tile” is back."); any other Undo says "Undid:" and the label; Redo "Redone:".
 */
const transitionDone = (direction: OperationHistoryDirection, spoken: string): string => {
  if (direction === 'redo') return `Redone: ${spoken}.`;
  if (!spoken.startsWith('Removed ')) return `Undid: ${spoken}.`;
  const subject = spoken.slice('Removed '.length);
  // The sentence starts with a capital whatever the noun: "The Notes section", "A shortcut", "“Tile”".
  return `${subject.charAt(0).toUpperCase()}${subject.slice(1)} is back.`;
};

/**
 * What a successful transition says. The label is the held entry's, so the sentence names the
 * step the person clicked. A removal Undo that could not return the section to its own place says
 * where it landed, because the header's changed label would not (the Slice 38 note).
 */
export const transitionResultFeedback = (
  direction: OperationHistoryDirection,
  label: string,
  result: UndoResult | RedoResult,
): HistoryFeedback => {
  const done = transitionDone(direction, curly(spokenLabel(result.operation, label)));
  if (direction === 'undo' && result.operation === 'section.remove' && 'placement' in result) {
    const { placement } = result;
    if (!placement.pageEnabled) {
      return { tone: 'status', message: `${done} It is on a page that is switched off.` };
    }
    if (result.outcome === 'partial' || placement.strategy === 'fallback-page') {
      return { tone: 'status', message: `${done} It landed on another page.` };
    }
  }
  return { tone: 'status', message: done };
};

/**
 * What a refused transition says. Every refusal carries the current summary, which the store adopts
 * before this sentence is shown, so "the controls now show…" is true when it is read.
 */
export const transitionRefusalFeedback = (
  direction: OperationHistoryDirection,
  label: string,
  refusal: OperationHistoryRefusalDetails,
  /** The attempted entry's operation, which decides a take-down's repair (Slice 82.3 R3.1). */
  operation?: HistoryOperation,
): HistoryFeedback => {
  const verb = VERB[direction];
  // The label first, as a sentence of its own: some labels are quoted, some not ("Added the Notes
  // section"), so wrapping them in quotes again nested them (Slice 82.3 R3.1).
  const labelled = `${curly(spokenLabel(operation, label))}.`;
  switch (refusal.reason) {
    case 'history_revision_stale':
    case 'history_not_next':
      return { tone: 'status', message: `Someone changed this project since. Try ${verb} again.` };
    // A toast says it short (Slice 79 Q9, Slice 82.3 CL-08); the labelled sentence opens from View details.
    case 'history_retired':
      return { tone: 'alert', message: `Couldn’t ${direction}.`, reason: `${labelled} It can no longer be ${PAST[direction]}, so it was skipped.` };
    case 'history_expired':
      return { tone: 'status', message: `Couldn’t ${direction}.`, reason: `${labelled} It is too old to ${direction}.` };
    case 'history_blocked':
      return { tone: 'alert', message: `${verb} is blocked while ${refusal.blockingProjectTitle} is archived. Restore it, then try again.` };
    case 'history_conflict':
      return {
        tone: 'alert',
        message: `Couldn’t ${direction}.`,
        reason: `${labelled} It can’t be ${PAST[direction]}: something it changed has changed since.`,
        lines: conflictLines(refusal.conflicts, direction, operation),
      };
    case 'history_unavailable':
      // Slice 82.3 R3.4 (C82-CL-08): the first sentence is the toast; the repair opens from View details.
      return refusal.problem === 'no-compatible-page'
        ? { tone: 'alert', message: 'No page can currently receive this section.', reason: `Make a compatible page available, then try ${verb} again. Check Archive for retained content.` }
        : { tone: 'alert', message: 'A shortcut on the fallback page prevents restoration there.', reason: `Remove the shortcut, then try ${verb} again. Check Archive for retained content.` };
    default: {
      const unknown: never = refusal;
      return { tone: 'alert', message: String(unknown) };
    }
  }
};

/** A 404: the history the controls cited is gone (a reset, a pruned history). */
export const historyGoneFeedback = (): HistoryFeedback => ({
  tone: 'status',
  message: 'That change can no longer be undone or redone.',
});

/** A transport failure or 5xx: the transition may have landed, so the store re-reads rather than guessing. */
export const transitionUncertainFeedback = (direction: OperationHistoryDirection): HistoryFeedback => ({
  tone: 'alert',
  message: `${VERB[direction]} may not have completed. Check the page before trying again.`,
});

/** A write that recorded into another project's history: the header here will not show it. */
export const crossOwnerFeedback = (label: string, projectId: ProjectId, projectName: string): HistoryFeedback => ({
  tone: 'status',
  message: `${curly(label)}.`,
  link: { projectId, label: `Open ${projectName}` },
});

/** A new workstream's create, said once it is open (Slice 81, Q13 (b)): no link, it is the page. */
export const createdUnderFeedback = (name: string, parentName: string): HistoryFeedback =>
  ({ tone: 'status', message: parentName === '' ? `Created ${name}.` : `Created ${name} under ${parentName}.` });

/** The sentence a header archive leaves, on the page that stays (Slice 41). */
export const archivedHereFeedback = (projectName: string, workstreams = 0): HistoryFeedback => ({
  tone: 'status',
  message: `Archived ${projectName}${workstreams === 0 ? '' : ` and ${workstreams} item${workstreams === 1 ? '' : 's'}`}.`,
});

/** Where the controls' read of the history stands. */
export type HistoryReadState = 'loading' | 'ready' | 'unavailable';

/** Everything a control's accessible name depends on. */
export interface HistoryControlInput {
  direction: OperationHistoryDirection;
  readState: HistoryReadState;
  entry: OperationHistoryEntry | null;
  /** The direction of the transition in flight, if any. */
  transitionPending: OperationHistoryDirection | null;
  /** A write, or the re-read it owes, has not settled. */
  writePending: boolean;
}

/** One control as the header renders it: its accessible name (also its `title`) and availability. */
export interface HistoryControlView {
  name: string;
  enabled: boolean;
  /** True only while this control's own transition is in flight ("Undoing…", "Redoing…"; Slice 82.2). */
  pending?: boolean;
}

/**
 * The accessible name and availability of one control, in precedence order: reading, unreadable,
 * this transition, another transition or a write, nothing there, a step-level blocker, the step.
 * A control is enabled only in the last case — never from the project-level `blockedBy`.
 */
export const historyControl = (input: HistoryControlInput): HistoryControlView => {
  const { direction, entry } = input;
  const verb = VERB[direction];
  const disabled = (name: string): HistoryControlView => ({ name, enabled: false });
  if (input.readState === 'loading') return disabled('Loading history…');
  if (input.readState === 'unavailable') return disabled('History unavailable');
  if (input.transitionPending === direction) return { ...disabled(direction === 'undo' ? 'Undoing…' : 'Redoing…'), pending: true };
  // Slice 85.1 R17: each pending name begins with its verb, so the two controls never share a name.
  if (input.transitionPending !== null || input.writePending) return disabled(`${verb}: saving a change…`);
  if (entry === null) return disabled(`Nothing to ${direction}`);
  if (entry.blockedBy !== null) return disabled(`${verb} unavailable while ${entry.blockedBy.title} is archived`);
  return { name: `${verb}: ${spokenLabel(entry.operation, entry.label)}`, enabled: true };
};
