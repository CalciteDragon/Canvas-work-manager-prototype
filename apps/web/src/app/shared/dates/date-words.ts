/**
 * How every date in the product reads (Slice 84 R3.1, the user's answer to Open question 1 (a)): day,
 * short month and year, "4 Sep 2026", and an instant "24 Aug 2026, 15:32". Every timestamp is UTC
 * (§45), so the words are the UTC day and time, never the browser's zone; a `<time>` beside the words
 * keeps its ISO `datetime`. No clock is read: the year is always said.
 *
 * Distances ("in 4 days", "4 minutes ago") are not dates and stay words of distance; the native date
 * inputs show the browser's locale, the one named exception.
 *
 * Composed from UTC parts rather than `Intl`: en-GB's ICU data says "Sept", and browsers and engines
 * disagree on it, so the words would differ between a test and a screen.
 */
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'] as const;
const DAY_MONTH = { format: (date: Date): string => `${date.getUTCDate()} ${MONTHS[date.getUTCMonth()]}` };
const DAY = { format: (date: Date): string => `${DAY_MONTH.format(date)} ${date.getUTCFullYear()}` };
const pad = (value: number): string => String(value).padStart(2, '0');
const TIME = { format: (date: Date): string => `${pad(date.getUTCHours())}:${pad(date.getUTCMinutes())}` };

/** A `YYYY-MM-DD` is midnight UTC; an instant is itself. Null when it does not parse. */
const parse = (value: string): Date | null => {
  const ms = Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(value) ? `${value}T00:00:00.000Z` : value);
  return Number.isNaN(ms) ? null : new Date(ms);
};

/**
 * A calendar date, or an instant's UTC day: "4 Sep 2026". A hand-edited `data.json` can carry
 * anything the schema lets through, so a value that does not parse prints as stored.
 */
export const calendarDate = (value: string): string => {
  const date = parse(value);
  return date === null ? value : DAY.format(date);
};

/** An instant as its UTC day and time: "24 Aug 2026, 15:32". Unparseable values print as stored. */
export const instant = (value: string): string => {
  const date = parse(value);
  return date === null ? value : `${DAY.format(date)}, ${TIME.format(date)}`;
};

/**
 * A range of calendar dates: "1 Sep → 5 Sep 2026" within one year, "28 Dec 2026 → 3 Jan 2027" across
 * two, and one date when both ends are the same day.
 */
export const dateRange = (start: string, end: string): string =>
  start === end ? calendarDate(start) : dateRangeParts(start, end).join(' → ');

/**
 * A range's two ends in words, so each can sit in its own `<time datetime>`: the start drops its year
 * when the end is in the same year.
 */
export const dateRangeParts = (start: string, end: string): [string, string] => {
  const from = parse(start);
  const to = parse(end);
  const sameYear = from !== null && to !== null && from.getUTCFullYear() === to.getUTCFullYear();
  return [sameYear ? DAY_MONTH.format(from) : calendarDate(start), calendarDate(end)];
};
