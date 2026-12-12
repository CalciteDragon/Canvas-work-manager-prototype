import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { CalendarPage } from './calendar-page';

describe('CalendarPage — a place not built yet (§37, Slice 85.4 RP)', () => {
  it('says so in plain words, with no slice or §, and leads back to Home', () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(CalendarPage);
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const heading = element.querySelector('h1')!;
    expect(heading.textContent?.trim()).toBe('Calendar');
    expect(heading.hasAttribute('data-route-focus')).toBe(true);
    const sentence = element.querySelector('[data-unavailable-sentence]')?.textContent?.trim();
    expect(sentence).toBe('There is no workspace calendar yet. Each task shows its due date on its project’s page.');
    expect(element.textContent).not.toContain('Slice');
    expect(element.textContent).not.toContain('§');
    expect(element.querySelector('a[data-go-home]')?.getAttribute('href')).toBe('/app');
  });
});
