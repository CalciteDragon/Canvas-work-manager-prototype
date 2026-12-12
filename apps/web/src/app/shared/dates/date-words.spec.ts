import { describe, expect, it } from 'vitest';
import { calendarDate, dateRange, dateRangeParts, instant } from './date-words';

describe('date words (Slice 84 R3.1, Open question 1 (a))', () => {
  it('says a calendar date as day, short month and year', () => {
    expect(calendarDate('2026-09-04')).toBe('4 Sep 2026');
    expect(calendarDate('2026-12-31')).toBe('31 Dec 2026');
  });

  it('says an instant as its UTC day and time, a 23:30Z instant staying on its UTC day', () => {
    expect(instant('2026-08-24T15:32:00.000Z')).toBe('24 Aug 2026, 15:32');
    expect(instant('2026-08-24T23:30:00.000Z')).toBe('24 Aug 2026, 23:30');
  });

  it('takes the calendar day of an instant when asked for a date', () => {
    expect(calendarDate('2026-08-24T23:30:00.000Z')).toBe('24 Aug 2026');
  });

  it('says a range in one year once, and across two years in full', () => {
    expect(dateRange('2026-09-01', '2026-09-05')).toBe('1 Sep → 5 Sep 2026');
    expect(dateRange('2026-12-28', '2027-01-03')).toBe('28 Dec 2026 → 3 Jan 2027');
    expect(dateRange('2026-09-04', '2026-09-04')).toBe('4 Sep 2026');
    expect(dateRangeParts('2026-09-01', '2026-09-05')).toEqual(['1 Sep', '5 Sep 2026']);
  });

  it('prints an unparseable value as stored', () => {
    expect(calendarDate('someday')).toBe('someday');
    expect(instant('not-a-time')).toBe('not-a-time');
    expect(dateRange('soon', '2026-09-05')).toBe('soon → 5 Sep 2026');
  });
});
