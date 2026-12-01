/**
 * The sentence a refused typed date shows beside its field (Slice 82.1, R1.2). The drawer's Due date and
 * Project details' Target date say the same thing.
 */
export const PARTIAL_DATE_SENTENCE = 'Enter a full date, such as 2026-09-04.';

/**
 * What a typed `<input type="date">` may commit, read from the live element at the moment of commit
 * (Slice 82.1, R1.2). A complete date whose year is 1000–9999 commits as its `YYYY-MM-DD` value; a field
 * with every part empty commits `''`, which clears the date; anything else returns `null`, a refusal.
 *
 * Chromium reports a partly filled field as `value === ''` with `validity.badInput` true, so the empty
 * case is only empty when `badInput` is false. A complete value with a year outside 1000–9999 (`0202`,
 * `0002`, `10000`) is what typing a year digit by digit passes through, so it is refused too.
 */
export function committableDate(input: HTMLInputElement): string | null {
  const value = input.value;
  if (value === '') return input.validity?.badInput ? null : '';
  return /^[1-9]\d{3}-\d{2}-\d{2}$/.test(value) ? value : null;
}
