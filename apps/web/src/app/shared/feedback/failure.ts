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
export const writeFailure = (error: unknown, sentence: string): Failure => ({ sentence, reason: reasonOf(error) });
