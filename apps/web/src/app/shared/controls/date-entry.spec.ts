import { describe, expect, it } from 'vitest';
import { committableDate } from './date-entry';

/** A real date input, with `validity` replaced only where jsdom cannot report Chromium's partial state. */
const field = (value: string, badInput = false): HTMLInputElement => {
  const input = document.createElement('input');
  input.type = 'date';
  input.value = value;
  if (badInput) Object.defineProperty(input, 'validity', { value: { badInput: true } });
  return input;
};

describe('committableDate (Slice 82.1, R1.2)', () => {
  it('commits a full four-digit date', () => {
    expect(committableDate(field('2026-09-04'))).toBe('2026-09-04');
    expect(committableDate(field('1000-01-01'))).toBe('1000-01-01');
  });

  it("commits '' when every part is empty", () => {
    expect(committableDate(field(''))).toBe('');
  });

  it('refuses a partly filled field (badInput)', () => {
    expect(committableDate(field('', true))).toBeNull();
  });

  it('refuses the years a digit-by-digit entry passes through, and five-digit years', () => {
    // jsdom sanitizes values it cannot parse, so the out-of-range years are set through a stub value.
    const stub = (value: string) => ({ value, validity: { badInput: false } }) as unknown as HTMLInputElement;
    expect(committableDate(stub('0002-09-04'))).toBeNull();
    expect(committableDate(stub('0202-09-04'))).toBeNull();
    expect(committableDate(stub('10000-09-04'))).toBeNull();
    expect(committableDate(stub('0999-12-31'))).toBeNull();
  });
});
