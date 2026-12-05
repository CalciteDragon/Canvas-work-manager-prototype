import { Pipe, type PipeTransform } from '@angular/core';
import { calendarDate, dateRangeParts, instant } from './date-words';

/** `{{ '2026-09-04' | calendarDate }}` → "4 Sep 2026" (Slice 84 R3.1). */
@Pipe({ name: 'calendarDate' })
export class CalendarDatePipe implements PipeTransform {
  transform(value: string): string { return calendarDate(value); }
}

/** `{{ '2026-08-24T15:32:00.000Z' | instant }}` → "24 Aug 2026, 15:32" (Slice 84 R3.1). */
@Pipe({ name: 'instant' })
export class InstantPipe implements PipeTransform {
  transform(value: string): string { return instant(value); }
}

/** `{{ start | dateRange: end }}` → ["1 Sep", "5 Sep 2026"], each end for its own `<time>` (Slice 84 R3.1). */
@Pipe({ name: 'dateRange' })
export class DateRangePipe implements PipeTransform {
  transform(start: string, end: string): [string, string] { return dateRangeParts(start, end); }
}
