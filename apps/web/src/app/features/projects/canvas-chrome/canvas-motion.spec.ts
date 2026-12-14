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

  it('takes the FLIP path without View Transitions: the change lands at once', () => {
    const request = change();
    const run = motion.run(request);
    expect(run.technique).toBe('flip');
    expect(request.applied).toBe(1);
  });

  it('takes the FLIP path for a discrete change while a gesture is running, and never a View Transition', () => {
    const started = installViewTransitions();
    motion.beginGesture();
    const request = change();
    const run = motion.run(request);
    expect(run.technique).toBe('flip');
    expect(started).toHaveLength(0);
    expect(request.applied).toBe(1);
    motion.endGesture();
    expect(motion.gestureActive()).toBe(false);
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
