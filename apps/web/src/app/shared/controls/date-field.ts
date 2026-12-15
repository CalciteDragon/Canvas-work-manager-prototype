import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  effect,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Icon } from '../components/icon/icon';
import { calendarDate } from '../dates/date-words';

/**
 * The sentence a refused typed date shows beside its field (Slice 82.1, R1.2). The drawer's Due date and
 * Project details' date say the same thing.
 */
export const PARTIAL_DATE_SENTENCE = 'Enter a full date, such as 4 Sep 2026.';

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'] as const;

/** A month as a number 1–12: digits, or the start of its English name, three letters or more ("Sep", "Sept", "September"). */
const monthOf = (part: string): number | null => {
  if (/^\d{1,2}$/.test(part)) return Number(part);
  const word = part.toLowerCase();
  if (word.length < 3) return null;
  const index = MONTHS.findIndex((month) => month.startsWith(word));
  return index === -1 ? null : index + 1;
};

const pad = (value: number): string => String(value).padStart(2, '0');

/** `YYYY-MM-DD` when the parts make a real day in years 1000–9999; otherwise `null`. */
const isoOf = (year: number, month: number, day: number): string | null => {
  if (year < 1000 || year > 9999 || month < 1 || month > 12 || day < 1) return null;
  const date = new Date(Date.UTC(year, month - 1, day));
  if (date.getUTCMonth() !== month - 1 || date.getUTCDate() !== day) return null;
  return `${year}-${pad(month)}-${pad(day)}`;
};

/**
 * What a typed date means (Slice 85.2 R22): day first, whatever the browser's locale. It reads
 * "18 Sep 2026" (a month name of three letters or more), "18 9 2026", "18/9/2026", "18-9-2026" and
 * "18.9.2026", and the stored form "2026-09-18". An empty field is `''`, a clear. A partial entry, a
 * year outside 1000–9999 (what typing a year digit by digit passes through) or a day the month does not
 * have is `null`, a refusal.
 */
export function parseDayFirst(text: string): string | null {
  const value = text.trim();
  if (value === '') return '';
  const iso = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
  if (iso) return isoOf(Number(iso[1]), Number(iso[2]), Number(iso[3]));
  const parts = value.split(/[\s/.\-,]+/);
  if (parts.length !== 3) return null;
  const [day, month, year] = parts as [string, string, string];
  if (!/^\d{1,2}$/.test(day) || !/^\d{4}$/.test(year)) return null;
  const monthNumber = monthOf(month);
  return monthNumber === null ? null : isoOf(Number(year), monthNumber, Number(day));
}

/** The words a stored date shows as: "18 Sep 2026", or nothing. */
const wordsOf = (value: string): string => (value === '' ? '' : calendarDate(value));

/**
 * One date control for the drawer's Due date and Project details' date (Slice 85.2 R22): a text field
 * that reads "18 Sep 2026" and parses day first, and a calendar button that opens a visually hidden
 * native date input's picker. Slice 82.1's rule holds: a typed date commits once, on blur, Enter or a
 * flush, and a partial entry is refused, never sent. The host's label names the text field through
 * `inputId`, and `hook` puts the host's test hook on it. The host shows the refusal and says whether the
 * field is invalid; the control only reports it.
 */
@Component({
  selector: 'app-date-field',
  imports: [Icon],
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './date-field.html',
  styleUrl: './date-field.scss',
})
export class DateField {
  /** The saved date, `YYYY-MM-DD`, or `''` for none. */
  readonly value = input('');
  readonly inputId = input.required<string>();
  /** An attribute set on the text field, so the host's hooks and tests find it there. */
  readonly hook = input<string | null>(null);
  readonly pickerLabel = input('Choose a date');
  readonly invalid = input(false);
  readonly describedBy = input<string | null>(null);
  readonly readOnly = input(false);
  /** A date to save: `YYYY-MM-DD`, or `''` to clear. Only when it differs from `value`. */
  readonly committed = output<string>();
  /** A commit point found a partial or out-of-range entry. */
  readonly refused = output<void>();
  /** A keystroke changed the entry. */
  readonly typed = output<void>();
  /** Escape put the saved date back. */
  readonly restored = output<void>();

  readonly text = signal('');
  /** The field holds an entry that is not yet committed. */
  readonly dirty = signal(false);
  private readonly field = viewChild<ElementRef<HTMLInputElement>>('field');
  private readonly picker = viewChild.required<ElementRef<HTMLInputElement>>('picker');

  constructor() {
    effect(() => {
      const value = this.value();
      untracked(() => {
        if (!this.dirty()) this.show(wordsOf(value));
      });
    });
    effect(() => {
      const hook = this.hook();
      const field = this.field()?.nativeElement;
      if (hook !== null && field) field.setAttribute(hook, '');
    });
  }

  /** What the field would commit now: `YYYY-MM-DD`, `''` to clear, or `null` for a refusal. */
  read(): string | null {
    return this.dirty() ? parseDayFirst(this.text()) : this.value();
  }

  onInput(text: string): void {
    this.text.set(text);
    this.dirty.set(true);
    this.typed.emit();
  }

  /** Blur and Enter: commit a dirty entry, or report a refusal. */
  commit(showRefusal = true): void {
    if (!this.dirty() || this.readOnly()) return;
    const verdict = parseDayFirst(this.text());
    if (verdict === null) {
      if (showRefusal) this.refused.emit();
      return;
    }
    this.settle(verdict);
  }

  /** A close that does not blur the field: commit a full entry, drop a partial one quietly. */
  flush(): void {
    this.commit(false);
  }

  /** Shows `saved` and forgets the typed entry, as a task switch does. */
  reset(saved: string): void {
    this.dirty.set(false);
    this.show(wordsOf(saved));
  }

  escape(event: Event): void {
    if (!this.dirty()) return;
    event.preventDefault();
    event.stopPropagation();
    this.reset(this.value());
    this.restored.emit();
  }

  /** Puts focus in the text field, as a refusal at Save does. */
  focus(): void {
    this.field()?.nativeElement.focus();
  }

  openPicker(): void {
    if (this.readOnly()) return;
    const picker = this.picker().nativeElement;
    picker.value = this.read() ?? this.value();
    if (typeof picker.showPicker === 'function') {
      try {
        picker.showPicker();
        return;
      } catch {
        // A browser that refuses the call (no activation) falls back to the field.
      }
    }
    this.field()?.nativeElement.focus();
  }

  picked(value: string): void {
    if (this.readOnly() || parseDayFirst(value) === null) return;
    this.settle(value);
  }

  /**
   * Writes the element too: the `[value]` binding compares with what it last rendered, which may
   * predate the typing, so a restore to that same text would otherwise leave the typed text showing.
   */
  private show(text: string): void {
    this.text.set(text);
    const field = this.field()?.nativeElement;
    if (field && field.value !== text) field.value = text;
  }

  private settle(verdict: string): void {
    this.dirty.set(false);
    this.show(wordsOf(verdict));
    if (verdict !== this.value()) this.committed.emit(verdict);
  }
}
