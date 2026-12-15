import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ScrollHold, attachScrollHold } from './scroll-hold';

/** A scroller and placements whose geometry the test moves by hand, as layout would. */
const harness = (options: { scrollTop?: number; viewport?: number; end?: number } = {}) => {
  const scroller = document.createElement('main');
  let scrollTop = options.scrollTop ?? 400;
  // The furthest the scroller can scroll (`scrollHeight - clientHeight`); unbounded unless the case sets it.
  let end = options.end ?? Number.POSITIVE_INFINITY;
  Object.defineProperty(scroller, 'scrollTop', {
    get: () => scrollTop,
    set: (value: number) => { scrollTop = Math.min(end, Math.max(0, value)); },
  });
  Object.defineProperty(scroller, 'clientHeight', { get: () => 800 });
  Object.defineProperty(scroller, 'scrollHeight', { get: () => end + 800 });
  scroller.getBoundingClientRect = () => ({ top: 0, bottom: options.viewport ?? 800 }) as DOMRect;
  const placement = (top: number) => {
    const element = document.createElement('div');
    let current = top;
    element.getBoundingClientRect = () => ({ top: current - (scrollTop - (options.scrollTop ?? 400)) }) as DOMRect;
    scroller.append(element);
    return { element, moveBy: (delta: number) => { current += delta; } };
  };
  return {
    scroller, placement, scrollTop: () => scrollTop, scrollBy: (delta: number) => { scrollTop += delta; },
    // Content changes the scroller's end; a scroll past it is clamped at once, as a browser does.
    setEnd: (value: number) => { end = value; scrollTop = Math.min(end, scrollTop); },
  };
};

describe('ScrollHold (Slice 75, W1-030, W2-010)', () => {
  it('scrolls by the growth above the working placement, so its top stays put', () => {
    const { scroller, placement, scrollTop } = harness();
    placement(100);
    const list = placement(300);
    const hold = new ScrollHold(scroller);
    hold.setWorking(list.element);

    // Recent Activity above gains a 48 px row: everything below it moves down.
    list.moveBy(48);
    hold.check();

    expect(scrollTop()).toBe(448);
    expect(list.element.getBoundingClientRect().top).toBe(300);
  });

  it('never scrolls for growth below the working placement', () => {
    const { scroller, placement, scrollTop } = harness();
    const list = placement(300);
    placement(700);
    const hold = new ScrollHold(scroller);
    hold.setWorking(list.element);

    hold.check();

    expect(scrollTop()).toBe(400);
  });

  it('holds across several writes, and through the working list’s own growth', () => {
    const { scroller, placement, scrollTop } = harness();
    const list = placement(300);
    const hold = new ScrollHold(scroller);
    hold.setWorking(list.element);

    list.moveBy(48);
    hold.check();
    // The list's own new row grows it downward and leaves its top alone; a second activity row
    // arrives in the same frame.
    list.moveBy(48);
    hold.check();

    expect(scrollTop()).toBe(496);
    expect(list.element.getBoundingClientRect().top).toBe(300);
  });

  it('lets a scroll since the last check stand: a user scroll or a reveal resets the baseline', () => {
    const { scroller, placement, scrollTop, scrollBy } = harness();
    const list = placement(300);
    const hold = new ScrollHold(scroller);
    hold.setWorking(list.element);

    scrollBy(120);
    list.moveBy(48);
    hold.check();
    expect(scrollTop()).toBe(520);

    // The new baseline is where that scroll left the list; later growth above holds it there.
    list.moveBy(30);
    hold.check();
    expect(scrollTop()).toBe(550);
    expect(list.element.getBoundingClientRect().top).toBe(180 + 48);
  });

  it('holds nothing at scroll offset 0, where there is nothing above the viewport to hold against', () => {
    const { scroller, placement, scrollTop } = harness({ scrollTop: 0 });
    const list = placement(300);
    const hold = new ScrollHold(scroller);
    hold.setWorking(list.element);

    list.moveBy(48);
    hold.check();

    expect(scrollTop()).toBe(0);
  });

  it('holds nothing when the working placement was off screen, so the visible content is not moved', () => {
    const { scroller, placement, scrollTop } = harness({ viewport: 800 });
    const list = placement(1200);
    const hold = new ScrollHold(scroller);
    hold.setWorking(list.element);

    list.moveBy(48);
    hold.check();

    expect(scrollTop()).toBe(400);
  });

  it('holds nothing without a working placement, or once it has left the page', () => {
    const { scroller, placement, scrollTop } = harness();
    const list = placement(300);
    const hold = new ScrollHold(scroller);

    list.moveBy(48);
    hold.check();
    expect(scrollTop()).toBe(400);

    hold.setWorking(list.element);
    list.element.remove();
    list.moveBy(48);
    hold.check();
    expect(scrollTop()).toBe(400);
  });

  it('a new working placement takes its own baseline', () => {
    const { scroller, placement, scrollTop } = harness();
    const first = placement(100);
    const second = placement(400);
    const hold = new ScrollHold(scroller);
    hold.setWorking(first.element);
    first.moveBy(10);
    second.moveBy(10);
    hold.setWorking(second.element);

    hold.check();
    expect(scrollTop()).toBe(400);

    second.moveBy(48);
    hold.check();
    expect(scrollTop()).toBe(448);
  });
});

describe('ScrollHold after a scroll with no resize (Slice 75 review)', () => {
  it('takes a scroll it did not make as the new baseline, so later growth is held from there', () => {
    const { scroller, placement, scrollTop, scrollBy } = harness();
    const list = placement(300);
    const hold = new ScrollHold(scroller);
    hold.setWorking(list.element);

    scrollBy(200);
    hold.noteScroll();
    list.moveBy(48);
    hold.check();

    expect(scrollTop()).toBe(648);
    expect(list.element.getBoundingClientRect().top).toBe(100);
  });

  it('a clamp at the scroller’s end is not the person’s scroll: it still holds what moved (Slice 85.5, round 3c)', () => {
    // Scrolled to the end, as placement.spec.ts E16/E17 is at 375: the header above grows a line while a write is in
    // flight (held), then shrinks; the browser clamps the scroll to the shorter end at once, before the hold checks.
    const { scroller, placement, scrollTop, setEnd } = harness({ end: 400 });
    const list = placement(300);
    const hold = new ScrollHold(scroller);
    hold.setWorking(list.element);
    list.moveBy(50);
    setEnd(453);
    hold.check();
    expect(scrollTop()).toBe(450);
    list.moveBy(-30);
    setEnd(423);
    expect(scrollTop()).toBe(423);
    hold.noteScroll();
    hold.check();
    expect(scrollTop()).toBe(420);
    expect(list.element.getBoundingClientRect().top).toBe(300);
  });

  it('ignores its own correction', () => {
    const { scroller, placement, scrollTop } = harness();
    const list = placement(300);
    const hold = new ScrollHold(scroller);
    hold.setWorking(list.element);
    list.moveBy(48);
    hold.check();
    hold.noteScroll();
    list.moveBy(10);
    hold.check();
    expect(scrollTop()).toBe(458);
  });
});

describe('attachScrollHold (Slice 75 review)', () => {
  let observed: Element[];
  let disconnected: number;
  beforeEach(() => {
    observed = [];
    disconnected = 0;
    (globalThis as { ResizeObserver?: unknown }).ResizeObserver = class {
      observe(element: Element) { observed.push(element); }
      unobserve() { /* not used */ }
      disconnect() { disconnected += 1; }
    };
  });
  afterEach(() => {
    delete (globalThis as { ResizeObserver?: unknown }).ResizeObserver;
  });

  it('observes the placements, follows focus into one, and lets go on dispose', () => {
    // A scroller of its own: in the document's scroller, whatever another spec left in the body before the host is
    // "above the canvas" too (round 3c), and the exact list below would depend on the order the specs ran in.
    const scroller = document.createElement('main');
    scroller.style.overflowY = 'auto';
    const host = document.createElement('div');
    host.innerHTML = '<div class="item"><button>A</button></div><div class="item"><button>B</button></div>';
    scroller.append(host);
    document.body.append(scroller);
    const listen = vi.spyOn(host, 'removeEventListener');

    const release = attachScrollHold(host, '.item');
    expect(observed).toEqual([...host.querySelectorAll('.item')]);
    host.querySelectorAll('button')[1]!.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));

    release();
    expect(disconnected).toBe(1);
    expect(listen.mock.calls.map(([type]) => type)).toEqual(expect.arrayContaining(['focusin', 'pointerdown']));
    scroller.remove();
  });

  it('also observes what sits above the canvas in its scroller, so growth there is held too (Slice 85.5, round 3c)', () => {
    // At 375 the project header's history row grows a line while a write is in flight and shrinks when it answers; with
    // no placement resizing in that frame, nothing checked the hold and the list moved (placement.spec.ts E16/E17).
    const scroller = document.createElement('main');
    scroller.style.overflowY = 'auto';
    scroller.innerHTML = '<header class="above"></header><div class="page"><p class="note"></p><div class="host"><div class="item"></div></div><footer class="below"></footer></div>';
    document.body.append(scroller);
    const host = scroller.querySelector<HTMLElement>('.host')!;

    const release = attachScrollHold(host, '.item');
    expect(observed).toEqual(expect.arrayContaining([scroller.querySelector('.item'), scroller.querySelector('.above'), scroller.querySelector('.note')]));
    // Content below the canvas never moves the working placement.
    expect(observed).not.toContain(scroller.querySelector('.below'));
    release();
    scroller.remove();
  });
});
