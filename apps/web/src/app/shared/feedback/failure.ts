/**
 * A failure as the product says it (Slice 78, §24, §63): a sentence in product words, and the
 * raw host reason kept apart for a collapsed Details. View state, not a contract.
 *
 * This is the only place an error is read. It reads `code` and `message` **structurally**, so
 * `shared/` imports nothing from `core/`; each caller chooses its own recovery (Try again, Go to
 * Home, Retry refresh, Reload page), and a caller that words its own sentence by code asks
 * `failureCode`.
 */
export interface Failure {
  /** What the user reads: no record id, enum, path or status. */
  readonly sentence: string;
  /** The error's message, for Details only; `null` when there is nothing to show. */
  readonly reason: string | null;
  /**
   * The person's own input was refused (an empty title). Only this marks a field `aria-invalid`;
   * a connection failure or a refusal that is not about the input never does (Slice 82.2, R4.3).
   */
  readonly invalid?: true;
  /**
   * The host refused the write, and the same request would be refused again (Slice 85.2 R21): the
   * sentence says so and why, and no retry control is offered beside it.
   */
  readonly refused?: true;
}

const field = (error: unknown, name: 'code' | 'message'): string | null => {
  if (typeof error !== 'object' || error === null || !(name in error)) return null;
  const value = (error as Record<string, unknown>)[name];
  return typeof value === 'string' ? value : null;
};

const reasonOf = (error: unknown): string => field(error, 'message') ?? String(error);

/** An error's `code`, for a caller whose own sentence depends on it (Archive's refused restore); `null` for a non-error. */
export const failureCode = (error: unknown): string | null => field(error, 'code');

const capitalized = (text: string): string => text.charAt(0).toUpperCase() + text.slice(1);

/**
 * A failed read of `subject`, a noun phrase as it reads mid-sentence ("this task list",
 * "your projects"). Every subject that can answer `not_found` is singular.
 */
export const readFailure = (error: unknown, subject: string): Failure => {
  const code = field(error, 'code');
  const sentence =
    code === 'not_found' ? `${capitalized(subject)} isn’t available.`
    : code === 'unreachable' ? `Couldn’t reach your workspace, so ${subject} didn’t load.`
    : `Couldn’t load ${subject}.`;
  return { sentence, reason: reasonOf(error) };
};

/**
 * A failed read under a heading that already says "Couldn’t load …" (the project page's h1): the
 * sentence says only what the heading does not. `not_found` is not here; it has its own page.
 */
export const headedReadFailure = (error: unknown): Failure => ({
  sentence: field(error, 'code') === 'unreachable' ? 'Couldn’t reach your workspace.' : 'Something went wrong while it was loading.',
  reason: reasonOf(error),
});

/** A refusal of the person's input, said before any write: invalid, with nothing for Details. */
export const invalidInput = (sentence: string): Failure => ({ sentence, reason: null, invalid: true });

/** A failed write: the caller's sentence ("Couldn’t <verb> “X”."; its Try again is a button, Slice 82.2), its reason apart. */
/** How `writeFailure` finishes its sentence (Slice 85.2 R21). */
export interface WriteFailureOptions {
  /**
   * Who says Try again after a transient failure. Left out, the sentence ends "Try again.";
   * `'button'`: the caller shows a Try again button beside it (the task row, Slice 82.2 R5.1);
   * `'none'`: the sentence already says what to do. A refusal is worded as refused either way.
   */
  readonly retry?: 'button' | 'none';
  /** A `not_found`'s subject as it opens a sentence ("The Kitchen workstream"); "It’s" when left out. */
  readonly subject?: string;
  /**
   * The rule a `rule_violation` broke, worded by a caller that knows it **from its own state**,
   * never from the host's message ("“Home renovation” is archived, so nothing can be added to it.").
   */
  readonly rule?: string;
}

const WONT_CHANGE = 'so trying again won’t change it.';

/**
 * The host's refusals (`apps/prototype-host/api/errors.ts`): each fails the same way on a retry.
 * `invalid_request` is the request's own shape, `not_found` a record gone or out of sight,
 * `rule_violation` a domain rule it breaks, and the other two the persona and its grants.
 * `conflict` is not here: it is a duplicate id, and a retry mints a new one (Open question 3 (b)).
 * Spelled here because `shared/` imports nothing from `core/`.
 */
const REFUSAL_CLAUSES: Readonly<Record<string, (options: WriteFailureOptions) => string>> = {
  not_found: ({ subject }) => subject === undefined ? `It’s no longer there, ${WONT_CHANGE}` : `${subject} is no longer there, ${WONT_CHANGE}`,
  permission_denied: () => `You don’t have permission for this, ${WONT_CHANGE}`,
  unauthorized: () => `You don’t have permission for this, ${WONT_CHANGE}`,
  invalid_request: () => `Something in it wasn’t accepted, ${WONT_CHANGE}`,
  rule_violation: ({ rule }) => rule ?? `The project’s rules don’t allow it, ${WONT_CHANGE}`,
};

/**
 * A failed write: the caller's sentence ("Couldn’t <verb> “X”."), then, by the error's code, why it
 * was refused (Slice 85.2 R21) or "Try again." for a failure a retry can fix. The host's message never
 * enters the sentence: it is developer text with ids, kept for Details.
 */
export const writeFailure = (error: unknown, sentence: string, options: WriteFailureOptions = {}): Failure => {
  const code = field(error, 'code');
  const refusal = code !== null && Object.hasOwn(REFUSAL_CLAUSES, code) ? REFUSAL_CLAUSES[code] : undefined;
  if (refusal !== undefined) return { sentence: `${sentence} ${refusal(options)}`, reason: reasonOf(error), refused: true };
  return { sentence: options.retry === undefined ? `${sentence} Try again.` : sentence, reason: reasonOf(error) };
};
