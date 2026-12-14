import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ResizeGuide } from './resize-guide';

const render = (mode: 'grid' | 'flow', span: 4 | 6 | 8 | 12, start = 0) => {
  const fixture = TestBed.createComponent(ResizeGuide);
  fixture.componentRef.setInput('mode', mode);
  fixture.componentRef.setInput('span', span);
  fixture.componentRef.setInput('start', start);
  fixture.detectChanges();
  return fixture.nativeElement as HTMLElement;
};

describe('ResizeGuide (Slice 85.5, §27)', () => {
  it('draws the 12 grid columns and marks the previewed span from its start column', () => {
    const guide = render('grid', 8, 4);
    const columns = [...guide.querySelectorAll('[data-guide-column]')];
    expect(columns).toHaveLength(12);
    expect(columns.map((column) => column.hasAttribute('data-on'))).toEqual(
      [false, false, false, false, true, true, true, true, true, true, true, true],
    );
    expect(guide.getAttribute('aria-hidden')).toBe('true');
  });

  it('draws the four flow stops named as fractions, the previewed one marked (round 2, item 13)', () => {
    const guide = render('flow', 6);
    const stops = [...guide.querySelectorAll<HTMLElement>('[data-guide-stop]')];
    expect(stops.map((stop) => stop.textContent?.trim())).toEqual(['One third', 'Half', 'Two thirds', 'Full width']);
    expect(stops.map((stop) => stop.hasAttribute('data-on'))).toEqual([false, true, false, false]);
    expect(guide.querySelectorAll('[data-guide-column]')).toHaveLength(0);
  });
});
