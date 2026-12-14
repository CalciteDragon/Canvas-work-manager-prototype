import { ApplicationRef } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { CanvasMotion, type MotionChange } from './canvas-motion';

/** A View Transition the test drives: the update callback runs when `capture()` is called, as a frame would. */
interface FakeTransition {
  update: () => void | Promise<void>;
  skipped: boolean;
  capture: () => Promise<void>;
  end: () => void;
  transition: {
    updateCallbackDone: Promise<void>;
    finished: Promise<void>;
    ready: Promise<void>;
    skipTransition: () => void;
  };
}

const deferred = () => {
  let resolve!: () => void;
  const promise = new Promise<void>((yes) => { resolve = yes; });
  return { promise, resolve };
};

const installViewTransitions = (): FakeTransition[] => {
  const started: FakeTransition[] = [];
  Object.defineProperty(document, 'startViewTransition', {
    configurable: true,
    writable: true,
    value: (update: () => void) => {
      const updated = deferred();
      const finished = deferred();
      let called = false;
      const run = async () => {
        if (called) return;
        called = true;
        await update();
        updated.resolve();
      };
      const fake: FakeTransition = {
        update,
        skipped: false,
        capture: run,
        end: () => finished.resolve(),
        transition: {
          updateCallbackDone: updated.promise,
          finished: finished.promise,
          ready: Promise.resolve(),
          skipTransition: () => {
            fake.skipped = true;
            void run().then(() => finished.resolve());
          },
        },
      };
      started.push(fake);
      return fake.transition;
    },
  });
  return started;
};

const setReducedMotion = (reduce: boolean) => {
  Object.defineProperty(globalThis, 'matchMedia', {
    configurable: true,
    writable: true,
    value: (query: string) => ({
      matches: reduce && query.includes('prefers-reduced-motion: reduce'),
      media: query,
      addEventListener: () => undefined,
      removeEventListener: () => undefined,
    }),
  });
};

/** A change that counts its applies and renders, unless the case hands its own. */
const change = (overrides: Partial<MotionChange> = {}): MotionChange & { applied: number; renders: number } => {
  const record: MotionChange & { applied: number; renders: number } = {
    applied: 0,
    renders: 0,
    kind: 'discrete',
    pace: 'base',
    apply: () => { record.applied += 1; },
    render: () => { record.renders += 1; },
    items: () => [],
    ...overrides,
  };
  return record;
};

describe('CanvasMotion (Slice 85.5, §27)', () => {
  const originalMatchMedia = globalThis.matchMedia;
  let motion: CanvasMotion;

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [CanvasMotion] });
    motion = TestBed.inject(CanvasMotion);
    setReducedMotion(false);
  });

  afterEach(() => {
    delete (document as unknown as { startViewTransition?: unknown }).startViewTransition;
    Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: originalMatchMedia });
    document.documentElement.removeAttribute('data-canvas-motion');
  });

  it('runs a discrete change inside a View Transition when the browser has them and no gesture is running', async () => {
    const started = installViewTransitions();
    const request = change({ pace: 'slow' });
    const run = motion.run(request);

    expect(run.technique).toBe('view-transition');
    expect(started).toHaveLength(1);
    // The browser captures the old state first: nothing is applied until the update callback.
    expect(request.applied).toBe(0);
    // The pace names the token the transition's CSS uses, only while it runs.
    expect(document.documentElement.getAttribute('data-canvas-motion')).toBe('slow');
    await started[0]!.capture();
    await run.updateCallbackDone;
    expect(request.applied).toBe(1);
    expect(request.renders).toBe(1);
    started[0]!.end();
    await run.finished;
    expect(document.documentElement.hasAttribute('data-canvas-motion')).toBe(false);
  });

  it('applies the change and renders it, then calls `rendered`, inside the update callback', async () => {
    const started = installViewTransitions();
    const order: string[] = [];
    motion.run(change({ apply: () => order.push('apply'), render: () => order.push('render'), rendered: () => order.push('rendered') }));
    await started[0]!.capture();
    expect(order).toEqual(['apply', 'render', 'rendered']);
  });

  // Design review round 3, item 8: a card that moves up in a View Transition passes beneath the others
  // (`data-motion-rising` gives its group a lower layer, `styles/_canvas-motion.scss`), until the transition ends.
  it('marks each item that moves up for the transition’s length', async () => {
    const started = installViewTransitions();
    const box = (top: number) => ({ left: 0, top, width: 100, height: 50, right: 100, bottom: top + 50 }) as DOMRect;
    const tops = new Map<HTMLElement, number>();
    const [rising, sinking, still] = [document.createElement('div'), document.createElement('div'), document.createElement('div')];
    for (const [element, top] of [[rising, 200], [sinking, 0], [still, 400]] as const) {
      tops.set(element, top);
      element.getBoundingClientRect = () => box(tops.get(element)!);
    }
    const run = motion.run(change({
      items: () => [rising, sinking, still],
      apply: () => { tops.set(rising, 0); tops.set(sinking, 200); },
    }));
    await started[0]!.capture();
    expect([rising, sinking, still].map((element) => element.hasAttribute('data-motion-rising'))).toEqual([true, false, false]);
    started[0]!.end();
    await run.finished;
    expect(rising.hasAttribute('data-motion-rising')).toBe(false);
  });

  it('takes the FLIP path without View Transitions: the change lands at once', () => {
    const request = change();
    const run = motion.run(request);
    expect(run.technique).toBe('flip');
    expect(request.applied).toBe(1);
  });

  // Step 6a (Open question 6 (a)): nothing moves under a gesture. A change that would animate is held and plays by
  // FLIP once the gesture has ended and the canvas has rendered, never in a View Transition.
  it('holds a change that arrives during a gesture and plays it by FLIP after the gesture ends', async () => {
    const started = installViewTransitions();
    motion.beginGesture();
    const request = change({ kind: 'elsewhere' });
    const run = motion.run(request);
    expect(run.technique).toBe('held');
    expect(request.applied).toBe(0);
    motion.endGesture();
    expect(motion.gestureActive()).toBe(false);
    // Not yet: the gesture's own result (a drop, a release) renders first and may supersede it.
    expect(request.applied).toBe(0);
    TestBed.inject(ApplicationRef).tick();
    expect(request.applied).toBe(1);
    expect(started).toHaveLength(0);
    await run.updateCallbackDone;
    await run.finished;
  });

  // The person's own discrete change during a gesture (a key move or Undo while a drop still settles) lands at once:
  // its focus waits for the new DOM, which a held run would keep from it until the gesture ends.
  it('lands the person\'s own discrete change at once during a gesture, superseding a held one', async () => {
    const started = installViewTransitions();
    motion.beginGesture();
    const held = change({ kind: 'elsewhere' });
    const heldRun = motion.run(held);
    const request = change({ kind: 'discrete' });
    const run = motion.run(request);
    expect(run.technique).toBe('none');
    expect(request.applied).toBe(1);
    await heldRun.finished;
    motion.endGesture();
    TestBed.inject(ApplicationRef).tick();
    expect(held.applied).toBe(0);
    expect(started).toHaveLength(0);
  });

  it('keeps only the latest held change: each one applies the current state', async () => {
    motion.beginGesture();
    const first = change({ kind: 'elsewhere' });
    const firstRun = motion.run(first);
    const second = change({ kind: 'elsewhere' });
    motion.run(second);
    // The superseded one is settled, never applied.
    await firstRun.finished;
    motion.endGesture();
    TestBed.inject(ApplicationRef).tick();
    expect(first.applied).toBe(0);
    expect(second.applied).toBe(1);
  });

  it('a change that lands at once before the gesture’s end renders (a drop’s own order) supersedes the held one', async () => {
    motion.beginGesture();
    const held = change({ kind: 'elsewhere' });
    const heldRun = motion.run(held);
    motion.endGesture();
    const own = change({ kind: 'instant' });
    motion.run(own);
    expect(own.applied).toBe(1);
    TestBed.inject(ApplicationRef).tick();
    await heldRun.finished;
    expect(held.applied).toBe(0);
  });

  it('an instant change during a gesture lands at once (an add or a remove) and supersedes a held one', () => {
    motion.beginGesture();
    const held = change({ kind: 'elsewhere' });
    motion.run(held);
    const instant = change({ kind: 'instant' });
    expect(motion.run(instant).technique).toBe('none');
    expect(instant.applied).toBe(1);
    motion.endGesture();
    TestBed.inject(ApplicationRef).tick();
    expect(held.applied).toBe(0);
  });

  it('a skipped FLIP never starts its animations afterwards', async () => {
    const item = document.createElement('div');
    document.body.append(item);
    let top = 0;
    item.getBoundingClientRect = () => ({ left: 0, top, width: 100, height: 50 }) as DOMRect;
    const animate = vi.fn(() => ({ finished: Promise.resolve(), cancel: () => undefined, finish: () => undefined }));
    (item as unknown as { animate: unknown }).animate = animate;
    vi.spyOn(motion, 'durationMs').mockReturnValue(180);
    const run = motion.run(change({ kind: 'elsewhere', apply: () => { top = 120; }, items: () => [item] }));
    motion.skip();
    TestBed.inject(ApplicationRef).tick();
    await run.finished;
    expect(animate).not.toHaveBeenCalled();
    item.remove();
  });

  it('takes the FLIP path for a change from elsewhere, so presses keep landing', () => {
    const started = installViewTransitions();
    const run = motion.run(change({ kind: 'elsewhere' }));
    expect(run.technique).toBe('flip');
    expect(started).toHaveLength(0);
  });

  it('moves nothing under reduced motion: no View Transition, no FLIP, the change lands at once', async () => {
    setReducedMotion(true);
    const started = installViewTransitions();
    const animate = vi.fn();
    const item = document.createElement('div');
    (item as unknown as { animate: unknown }).animate = animate;
    const request = change({ items: () => [item] });
    const run = motion.run(request);
    expect(run.technique).toBe('none');
    expect(started).toHaveLength(0);
    expect(request.applied).toBe(1);
    await run.updateCallbackDone;
    await run.finished;
    expect(animate).not.toHaveBeenCalled();
  });

  it('lands an instant change at once with no animation', () => {
    const started = installViewTransitions();
    const request = change({ kind: 'instant' });
    expect(motion.run(request).technique).toBe('none');
    expect(started).toHaveLength(0);
    expect(request.applied).toBe(1);
  });

  it('a second change skips the first to its end before it starts', async () => {
    const started = installViewTransitions();
    const first = change();
    motion.run(first);
    const second = change();
    motion.run(second);
    expect(started[0]!.skipped).toBe(true);
    await started[0]!.transition.updateCallbackDone;
    expect(first.applied).toBe(1);
    expect(started).toHaveLength(2);
  });

  it('a gesture start skips a running transition', () => {
    const started = installViewTransitions();
    motion.run(change());
    motion.beginGesture();
    expect(started[0]!.skipped).toBe(true);
    expect(motion.gestureActive()).toBe(true);
  });

  it('an instant change skips a running transition too', () => {
    const started = installViewTransitions();
    motion.run(change());
    motion.run(change({ kind: 'instant' }));
    expect(started[0]!.skipped).toBe(true);
  });

  it('FLIP inverts each moved item from where it was and plays it home on the token’s duration', async () => {
    const item = document.createElement('div');
    document.body.append(item);
    let top = 0;
    item.getBoundingClientRect = () => ({ left: 0, top, width: 100, height: 50 }) as DOMRect;
    const animate = vi.fn(() => ({ finished: Promise.resolve(), cancel: () => undefined, finish: () => undefined }));
    (item as unknown as { animate: unknown }).animate = animate;
    vi.spyOn(motion, 'durationMs').mockReturnValue(180);
    const run = motion.run(change({ kind: 'elsewhere', apply: () => { top = 120; }, items: () => [item] }));
    TestBed.inject(ApplicationRef).tick();
    await run.finished;
    expect(animate).toHaveBeenCalledTimes(1);
    const [keyframes, options] = animate.mock.calls[0] as unknown as [Keyframe[], KeyframeAnimationOptions];
    expect(keyframes[0]).toMatchObject({ transform: 'translate(0px, -120px)' });
    expect(keyframes[1]).toMatchObject({ transform: 'none' });
    expect(options.duration).toBe(180);
    expect(motion.durationMs).toHaveBeenCalledWith('base');
    item.remove();
  });
});

/**
 * Step 6a: the grid's sort. CDK's mixed strategy moves the wrappers' DOM nodes and finds its target with
 * `elementFromPoint`, so a FLIP of the wrappers fed its own motion back into the sort (step 0). The wrapper keeps its
 * layout box; its plate (the card) slides from where it showed to its new place.
 */
describe('CanvasMotion — the grid sort’s plates (Slice 85.5, step 6a)', () => {
  const originalMatchMedia = globalThis.matchMedia;
  let motion: CanvasMotion;

  /** A wrapper whose layout box the case moves, and a plate whose animations it records. */
  const placement = (left: number, top: number) => {
    const item = document.createElement('div');
    const plate = document.createElement('div');
    item.append(plate);
    document.body.append(item);
    const box = { left, top };
    item.getBoundingClientRect = () => ({ left: box.left, top: box.top, width: 100, height: 50 }) as DOMRect;
    const itemAnimate = vi.fn();
    (item as unknown as { animate: unknown }).animate = itemAnimate;
    const running: { cancel: ReturnType<typeof vi.fn>; finish: ReturnType<typeof vi.fn> }[] = [];
    const animate = vi.fn(() => {
      const animation = { cancel: vi.fn(), finish: vi.fn(), finished: Promise.resolve() };
      running.push(animation);
      return animation;
    });
    (plate as unknown as { animate: unknown }).animate = animate;
    return { item, plate, box, animate, itemAnimate, running, pair: { item, plate } };
  };

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [CanvasMotion] });
    motion = TestBed.inject(CanvasMotion);
    setReducedMotion(false);
    vi.spyOn(motion, 'durationMs').mockReturnValue(120);
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: originalMatchMedia });
    document.body.replaceChildren();
  });

  it('slides each moved plate from where it was on the fast token; the wrapper never animates', () => {
    const a = placement(0, 0);
    const b = placement(200, 0);
    motion.trackSort([a.item, b.item]);
    // The sort swapped them.
    a.box.left = 200;
    b.box.left = 0;
    motion.slidePlates([a.pair, b.pair]);
    expect(motion.durationMs).toHaveBeenCalledWith('fast');
    expect(a.animate).toHaveBeenCalledTimes(1);
    const [keyframes, options] = a.animate.mock.calls[0] as unknown as [Keyframe[], KeyframeAnimationOptions];
    expect(keyframes[0]).toMatchObject({ transform: 'translate(-200px, 0px)' });
    expect(keyframes[1]).toMatchObject({ transform: 'none' });
    expect(options.duration).toBe(120);
    expect((b.animate.mock.calls[0] as unknown as [Keyframe[]])[0][0]).toMatchObject({ transform: 'translate(200px, 0px)' });
    expect(a.itemAnimate).not.toHaveBeenCalled();
  });

  it('leaves a plate whose wrapper did not move alone', () => {
    const a = placement(0, 0);
    motion.trackSort([a.item]);
    motion.slidePlates([a.pair]);
    expect(a.animate).not.toHaveBeenCalled();
  });

  it('a second sort starts a sliding plate from where it shows, and cancels its first slide', () => {
    const a = placement(0, 0);
    motion.trackSort([a.item]);
    a.box.top = 100;
    motion.slidePlates([a.pair]);
    // Midway, the plate shows 40 px above its new place.
    a.plate.style.transform = 'translate(0px, -40px)';
    a.box.top = 300;
    motion.slidePlates([a.pair]);
    expect(a.running[0]!.cancel).toHaveBeenCalled();
    expect((a.animate.mock.calls[1] as unknown as [Keyframe[]])[0][0]).toMatchObject({ transform: 'translate(0px, -240px)' });
  });

  it('slides nothing under reduced motion', () => {
    setReducedMotion(true);
    const a = placement(0, 0);
    motion.trackSort([a.item]);
    a.box.top = 100;
    motion.slidePlates([a.pair]);
    expect(a.animate).not.toHaveBeenCalled();
  });

  it('the sort’s end finishes every sliding plate, so the drop lands exact', () => {
    const a = placement(0, 0);
    motion.trackSort([a.item]);
    a.box.top = 100;
    motion.slidePlates([a.pair]);
    motion.endSort();
    expect(a.running[0]!.finish).toHaveBeenCalled();
  });
});

/**
 * Step 6b: a pointer resize's snaps and its rollback. Each snap renders the new width at once (the handle's pointer
 * math reads only the canvas's width), then every plate whose card moved slides from where it showed, the resized
 * plate's growth is revealed by a clip from its old size, and its end-edge chrome (the handle, the badge) follows the
 * edge. The wrappers keep their layout boxes and never animate, so nothing feeds back into layout reads.
 */
describe('CanvasMotion — a pointer resize’s snaps (Slice 85.5, step 6b)', () => {
  const originalMatchMedia = globalThis.matchMedia;
  let motion: CanvasMotion;

  type Box = { left: number; top: number; width: number; height: number };
  /** An element whose box the case sets and whose animations it records. */
  const element = (box: Box) => {
    const node = document.createElement('div');
    document.body.append(node);
    node.getBoundingClientRect = () => ({ ...box, right: box.left + box.width, bottom: box.top + box.height }) as DOMRect;
    const running: { cancel: ReturnType<typeof vi.fn>; finish: ReturnType<typeof vi.fn> }[] = [];
    const animate = vi.fn(() => {
      const animation = { cancel: vi.fn(), finish: vi.fn(), finished: Promise.resolve() };
      running.push(animation);
      return animation;
    });
    (node as unknown as { animate: unknown }).animate = animate;
    return { node, box, animate, running };
  };
  const keyframes = (animate: ReturnType<typeof vi.fn>, call = 0) => animate.mock.calls[call] as unknown as [Keyframe[], KeyframeAnimationOptions];

  beforeEach(() => {
    TestBed.configureTestingModule({ providers: [CanvasMotion] });
    motion = TestBed.inject(CanvasMotion);
    setReducedMotion(false);
    vi.spyOn(motion, 'durationMs').mockImplementation((pace) => (pace === 'fast' ? 120 : 180));
  });

  afterEach(() => {
    Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: originalMatchMedia });
    document.body.replaceChildren();
  });

  /** The resized card (6 → 8 of 12, its row-mate pushed to the next row) and the handle on its end edge. */
  const scene = () => {
    const item = element({ left: 0, top: 0, width: 300, height: 100 });
    const plate = element({ left: 0, top: 0, width: 300, height: 100 });
    const handle = element({ left: 300, top: 0, width: 24, height: 100 });
    const otherItem = element({ left: 316, top: 0, width: 300, height: 100 });
    const otherPlate = element({ left: 316, top: 0, width: 300, height: 100 });
    const grow = () => {
      plate.box.width = 400;
      plate.box.height = 140;
      item.box.width = 400;
      handle.box.left = 400;
      otherItem.box.left = 0;
      otherItem.box.top = 156;
      otherPlate.box.left = 0;
      otherPlate.box.top = 156;
    };
    const placements = () => [
      { item: item.node, plate: plate.node, edges: [handle.node], resized: true },
      { item: otherItem.node, plate: otherPlate.node },
    ];
    return { item, plate, handle, otherItem, otherPlate, grow, placements };
  };

  it('renders the snap at once, reveals the growth by a feathered mask on the fast token, and fades in a card that changed rows; wrappers stay still', async () => {
    const { item, plate, handle, otherItem, otherPlate, grow, placements } = scene();
    const order: string[] = [];
    const finished = motion.snap({ pace: 'fast', apply: () => { order.push('apply'); grow(); }, render: () => order.push('render'), placements });
    expect(order).toEqual(['apply', 'render']);
    expect(motion.durationMs).toHaveBeenCalledWith('fast');

    const [revealed, options] = keyframes(plate.animate);
    expect(options.duration).toBe(120);
    // The card grew 100 px wider and 40 px taller: masked to its old size by a soft 40 px edge that ends at the old
    // edge, where the bar is (64 px of outset keep the shadow; 64 - 100 = -36, 64 - 40 = 24), so no row's text is
    // guillotined mid-reveal and none shows past the bar (design review round 3, item 2a; round 3b, nit 7). It ends
    // with the feather just past the new edge, so the mask's edge keeps pace with the bar. No hard clip is left.
    expect(revealed[0]).toMatchObject({
      transform: 'translate(0px, 0px)',
      maskSize: 'calc(100% - 36px) calc(100% + 128px), calc(100% + 128px) calc(100% + 24px)',
      maskImage: expect.stringMatching(/linear-gradient\(to right, #000 calc\(100% - 40px\), transparent\), linear-gradient\(to bottom/),
      maskClip: 'no-clip',
      maskComposite: 'intersect',
    });
    // It ends with the end edge's feather finishing at the card's new edge, just inside the bar (which sits in the gap),
    // so the ramp keeps to the near side of the sliding bar every frame and no faded text shows past it (round 3c,
    // nit 5); the bottom, which has no bar, still finishes a feather past the new edge.
    expect(revealed[1]).toMatchObject({ transform: 'none', maskSize: 'calc(100% + 64px) calc(100% + 128px), calc(100% + 128px) calc(100% + 104px)' });
    expect(revealed[0]).not.toHaveProperty('clipPath');
    // Its row-mate wrapped to the next row: it never slides under the glass between rows; it fades in at its new
    // place on the fast token (item 2b).
    const [faded, fadeOptions] = keyframes(otherPlate.animate);
    expect(faded).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(fadeOptions.duration).toBe(120);
    // Nothing slides through its new place, so it fades at once (round 3c, item 1).
    expect(fadeOptions.delay ?? 0).toBe(0);
    // The end edge's handle follows the edge.
    expect(keyframes(handle.animate)[0][0]).toMatchObject({ transform: 'translate(-100px, 0px)' });
    expect(item.animate).not.toHaveBeenCalled();
    expect(otherItem.animate).not.toHaveBeenCalled();
    await expect(finished).resolves.toBeUndefined();
  });

  it('a card that stays in its row keeps the slide, and its handle rides with it', () => {
    const { plate, handle, otherPlate } = scene();
    const otherHandle = element({ left: 616, top: 0, width: 24, height: 100 });
    motion.snap({
      pace: 'fast',
      // The resized card grows 100 px; its row-mate is still beside it, 100 px further along.
      apply: () => { plate.box.width = 400; handle.box.left = 400; otherPlate.box.left = 416; otherHandle.box.left = 716; },
      render: () => undefined,
      placements: () => [
        { item: plate.node, plate: plate.node, edges: [handle.node], resized: true },
        { item: otherPlate.node, plate: otherPlate.node, edges: [otherHandle.node] },
      ],
    });
    expect(keyframes(otherPlate.animate)[0][0]).toEqual({ transform: 'translate(-100px, 0px)' });
    expect(keyframes(otherHandle.animate)[0][0]).toEqual({ transform: 'translate(-100px, 0px)' });
  });

  it('a card that changes rows fades its handle in with it, rather than sliding it across the canvas', () => {
    const { otherPlate, grow, placements } = scene();
    const otherHandle = element({ left: 616, top: 0, width: 24, height: 100 });
    motion.snap({
      pace: 'base',
      apply: () => { grow(); otherHandle.box.left = 300; otherHandle.box.top = 156; },
      render: () => undefined,
      placements: () => [placements()[0]!, { ...placements()[1]!, edges: [otherHandle.node] }],
    });
    expect(keyframes(otherPlate.animate)[0]).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    expect(keyframes(otherHandle.animate)[0]).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    // The fade is the fast token's, whatever the snap's pace (a rollback's is base).
    expect(keyframes(otherPlate.animate)[1].duration).toBe(120);
  });

  it('a card that only moves down a row slides there, beneath the card that fades in (review 3b, item 2)', async () => {
    const { item, otherItem, otherPlate, grow, placements } = scene();
    // A full-width card under the row: the wrap pushes it down a row, but its inline place is the same.
    const belowItem = element({ left: 0, top: 116, width: 616, height: 80 });
    const belowPlate = element({ left: 0, top: 116, width: 616, height: 80 });
    const belowHandle = element({ left: 616, top: 116, width: 24, height: 80 });
    let finish!: () => void;
    belowPlate.animate.mockImplementationOnce(() => {
      const animation = { cancel: vi.fn(), finish: vi.fn(), finished: new Promise<void>((done) => { finish = done; }) };
      belowPlate.running.push(animation);
      return animation;
    });
    const settledSnap = motion.snap({
      pace: 'fast',
      apply: () => { grow(); belowItem.box.top = 272; belowPlate.box.top = 272; belowHandle.box.top = 272; },
      render: () => undefined,
      placements: () => [...placements(), { item: belowItem.node, plate: belowPlate.node, edges: [belowHandle.node] }],
    });
    // It slides down (no blink of the lower canvas), its handle with it; the row-mate that changed its inline place fades.
    expect(keyframes(belowPlate.animate)[0]).toEqual([{ transform: 'translate(0px, -156px)' }, { transform: 'none' }]);
    expect(keyframes(belowHandle.animate)[0][0]).toEqual({ transform: 'translate(0px, -156px)' });
    expect(keyframes(otherPlate.animate)[0]).toEqual([{ opacity: 0 }, { opacity: 1 }]);
    // Every moving card is solid while the snap runs, and the fading one is stacked above the sliding ones.
    for (const moving of [item, otherItem, belowItem]) expect(moving.node.hasAttribute('data-motion-solid')).toBe(true);
    expect(otherItem.node.hasAttribute('data-motion-fading')).toBe(true);
    expect(belowItem.node.hasAttribute('data-motion-fading')).toBe(false);
    finish();
    await settledSnap;
    for (const moving of [item, otherItem, belowItem]) {
      expect(moving.node.hasAttribute('data-motion-solid')).toBe(false);
      expect(moving.node.hasAttribute('data-motion-fading')).toBe(false);
    }
  });

  it('a card that fades in waits for the card sliding out of its new place, then fades into empty space (round 3c, item 1)', () => {
    const { otherPlate, grow, placements } = scene();
    // A full-width card under the row is pushed down a row, out of the box the wrapped card fades in at.
    const belowItem = element({ left: 0, top: 116, width: 616, height: 80 });
    const belowPlate = element({ left: 0, top: 116, width: 616, height: 80 });
    const otherHandle = element({ left: 616, top: 0, width: 24, height: 100 });
    motion.snap({
      pace: 'fast',
      apply: () => { grow(); otherHandle.box.left = 300; otherHandle.box.top = 156; belowItem.box.top = 272; belowPlate.box.top = 272; },
      render: () => undefined,
      placements: () => [placements()[0]!, { ...placements()[1]!, edges: [otherHandle.node] },
        { item: belowItem.node, plate: belowPlate.node }],
    });
    // The card below overlaps the wrapped card's new box (156–256) until it has slid 140 of its 156 px: on the
    // easing's curve that is part of the way through the slide. The fade waits that long, held at opacity 0.
    const [, options] = keyframes(otherPlate.animate);
    expect(options.delay).toBeGreaterThan(0);
    expect(options.delay).toBeLessThan(120);
    expect(options.fill).toBe('backwards');
    expect(options.duration).toBe(120);
    // Its handle fades with it.
    expect(keyframes(otherHandle.animate)[1]).toMatchObject({ delay: options.delay, fill: 'backwards' });
    // The slide itself does not wait.
    expect(keyframes(belowPlate.animate)[1].delay ?? 0).toBe(0);
  });

  it('the fade’s wait is capped at the fast token, even when a slower slide crosses its box to the end', () => {
    const { otherPlate, grow, placements } = scene();
    // A rollback's pace (base, 180 ms): the card below slides through the whole of the wrapped card's new box.
    const belowItem = element({ left: 0, top: 116, width: 616, height: 80 });
    const belowPlate = element({ left: 0, top: 116, width: 616, height: 80 });
    motion.snap({
      pace: 'base',
      apply: () => { grow(); belowItem.box.top = 200; belowPlate.box.top = 200; },
      render: () => undefined,
      placements: () => [...placements(), { item: belowItem.node, plate: belowPlate.node }],
    });
    expect(keyframes(otherPlate.animate)[1]).toMatchObject({ delay: 120, duration: 120, fill: 'backwards' });
  });

  it('a second snap takes the first one’s solid marks off the cards it no longer moves', () => {
    const { item, otherItem, grow, placements } = scene();
    motion.snap({ pace: 'fast', apply: grow, render: () => undefined, placements });
    expect(otherItem.node.hasAttribute('data-motion-fading')).toBe(true);
    // The second snap moves nothing.
    motion.snap({ pace: 'fast', apply: () => undefined, render: () => undefined, placements });
    expect(otherItem.node.hasAttribute('data-motion-solid')).toBe(false);
    expect(otherItem.node.hasAttribute('data-motion-fading')).toBe(false);
    expect(item.node.hasAttribute('data-motion-solid')).toBe(false);
  });

  it('a new gesture takes the solid marks off with the snap it finishes', () => {
    const { otherItem, grow, placements } = scene();
    motion.snap({ pace: 'fast', apply: grow, render: () => undefined, placements });
    motion.beginGesture();
    expect(otherItem.node.hasAttribute('data-motion-solid')).toBe(false);
    motion.endGesture();
  });

  it('a narrower card shows its new width at once: neither it nor its edge chrome animates (item 1b)', () => {
    const { plate, handle, otherPlate, placements } = scene();
    motion.snap({
      pace: 'base',
      // Narrower and, as its text rewraps, taller.
      apply: () => { plate.box.width = 200; plate.box.height = 160; handle.box.left = 200; otherPlate.box.left = 216; },
      render: () => undefined,
      placements,
    });
    expect(plate.animate).not.toHaveBeenCalled();
    expect(handle.animate).not.toHaveBeenCalled();
    // Its row-mate stays in the row and slides.
    expect(keyframes(otherPlate.animate)[0][0]).toMatchObject({ transform: 'translate(100px, 0px)' });
  });

  it('the snap’s promise settles once its animations have finished', async () => {
    const { otherPlate, grow, placements } = scene();
    let finish!: () => void;
    otherPlate.animate.mockImplementationOnce(() => {
      const animation = { cancel: vi.fn(), finish: vi.fn(), finished: new Promise<void>((done) => { finish = done; }) };
      otherPlate.running.push(animation);
      return animation;
    });
    let settled = false;
    void motion.snap({ pace: 'base', apply: grow, render: () => undefined, placements }).then(() => { settled = true; });
    await Promise.resolve();
    await Promise.resolve();
    expect(settled).toBe(false);
    finish();
    await new Promise((resolve) => setTimeout(resolve));
    expect(settled).toBe(true);
  });

  it('a second snap starts a sliding plate from where it shows, cancelling the first', () => {
    const { plate, otherPlate, placements } = scene();
    // The resized card grows; its row-mate slides 100 px along its row.
    motion.snap({ pace: 'fast', apply: () => { plate.box.width = 400; otherPlate.box.left = 416; }, render: () => undefined, placements });
    // Midway through its slide, the row-mate shows 50 px short of its new place.
    otherPlate.box.left = 366;
    motion.snap({
      pace: 'base',
      apply: () => { otherPlate.box.left = 316; plate.box.width = 300; },
      render: () => undefined,
      placements,
    });
    expect(otherPlate.running[0]!.cancel).toHaveBeenCalled();
    const [frames, options] = keyframes(otherPlate.animate, 1);
    expect(frames[0]).toMatchObject({ transform: 'translate(50px, 0px)' });
    expect(options.duration).toBe(180);
  });

  it('moves nothing under reduced motion: the snap lands in one frame', () => {
    setReducedMotion(true);
    const { plate, handle, otherPlate, grow, placements } = scene();
    let applied = 0;
    motion.snap({ pace: 'base', apply: () => { applied += 1; grow(); }, render: () => undefined, placements });
    expect(applied).toBe(1);
    expect(plate.animate).not.toHaveBeenCalled();
    expect(handle.animate).not.toHaveBeenCalled();
    expect(otherPlate.animate).not.toHaveBeenCalled();
  });

  it('a new gesture finishes a running snap, so it starts from the final geometry', () => {
    const { otherPlate, grow, placements } = scene();
    motion.snap({ pace: 'fast', apply: grow, render: () => undefined, placements });
    motion.beginGesture();
    expect(otherPlate.running[0]!.finish).toHaveBeenCalled();
    motion.endGesture();
  });

  it('a change that lands at once (the release’s own width) leaves the running snap to settle', () => {
    const { otherPlate, grow, placements } = scene();
    motion.snap({ pace: 'fast', apply: grow, render: () => undefined, placements });
    motion.run(change({ kind: 'instant' }));
    expect(otherPlate.running[0]!.finish).not.toHaveBeenCalled();
    expect(otherPlate.running[0]!.cancel).not.toHaveBeenCalled();
  });
});
