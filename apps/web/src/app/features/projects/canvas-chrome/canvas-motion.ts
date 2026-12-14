import { Injectable, Injector, afterNextRender, inject, signal } from '@angular/core';

/** The motion token a change moves on: `--duration-fast` (120 ms), `--duration-base` (180) or `--duration-slow` (240). */
export type MotionPace = 'fast' | 'base' | 'slow';

/**
 * Who made a change, which picks its technique (Slice 85.5, the canvas motion decision):
 * - `discrete`: the person's own change with no gesture running (a layout switch, a keyboard or menu move, a keyboard
 *   resize step, the Width menu, Undo and Redo of those): a View Transition;
 * - `elsewhere`: a change that arrived on its own (another tab, an agent, a refresh, a failed write's rollback): FLIP,
 *   which keeps hit testing live, so a press that lands during it is not lost;
 * - `instant`: lands at once with no motion (a first render, a page change, an add or a remove, a gesture's own
 *   result, which the gesture already showed).
 */
export type MotionKind = 'discrete' | 'elsewhere' | 'instant';

/** How a run moved: inside a View Transition, by FLIP, or not at all. */
export type MotionTechnique = 'view-transition' | 'flip' | 'none';

/** One change to the canvas's displayed state, handed to `CanvasMotion.run`. */
export interface MotionChange {
  kind: MotionKind;
  pace: MotionPace;
  /** Applies the change to the displayed state; synchronous. */
  apply: () => void;
  /** Renders the applied change now (change detection). Called only inside a View Transition's update callback. */
  render: () => void;
  /** After the new state is in the DOM, before anything animates: the scroll hold's check, the height hold. */
  rendered?: () => void;
  /** The elements FLIP moves (the placement wrappers), read before and after the change. */
  items: () => HTMLElement[];
}

/** A started run: `updateCallbackDone` once the new state is in the DOM, `finished` once nothing moves. */
export interface MotionRun {
  technique: MotionTechnique;
  updateCallbackDone: Promise<void>;
  finished: Promise<void>;
}

/** The part of a browser `ViewTransition` this helper uses. */
interface RunningTransition {
  ready: Promise<void>;
  updateCallbackDone: Promise<void>;
  finished: Promise<void>;
  skipTransition(): void;
}

type StartViewTransition = (update: () => void | Promise<void>) => RunningTransition;

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';
const TOKENS: Record<MotionPace, string> = { fast: '--duration-fast', base: '--duration-base', slow: '--duration-slow' };
const settled = (): Promise<void> => Promise.resolve();

/**
 * Slice 85.5's one owner of canvas motion (§27, the canvas motion decision). A discrete change the person makes with no
 * gesture running runs inside a same-document View Transition, which owns the DOM update: the canvas hands `apply` and
 * `render` and the transition calls them after capturing the old state. While a View Transition runs every press is
 * hit-tested to the document and lost (step 0's spike), so a change from elsewhere, and any change during a gesture,
 * takes the FLIP path instead: the change lands, each item is inverted to where it was and played home. A change that
 * arrives while another runs skips the running one to its end; a gesture's start does too. Under
 * `prefers-reduced-motion: reduce` nothing moves: every change lands at once. Durations are the motion tokens, resolved
 * through a probe's `transition-duration` (a custom property computes to its unresolved text).
 *
 * Provided by `ProjectCanvas`, so a unit test can replace it.
 */
@Injectable()
export class CanvasMotion {
  private readonly injector = inject(Injector);
  private readonly gestures = signal(0);
  private transition: RunningTransition | null = null;
  private flips: Animation[] = [];
  private sequence = 0;

  /** A pointer gesture (a CDK drag, a pointer resize) is running: no View Transition may start. */
  readonly gestureActive = (): boolean => this.gestures() > 0;

  /** A pointer gesture began: a running transition is skipped to its end, and none starts until it ends. */
  beginGesture(): void {
    this.skip();
    this.gestures.update((count) => count + 1);
  }

  endGesture(): void {
    this.gestures.update((count) => Math.max(0, count - 1));
  }

  /** Skips whatever runs to its end: a View Transition's new state shows, a FLIP's items are home. */
  skip(): void {
    this.transition?.skipTransition();
    this.transition = null;
    for (const animation of this.flips) animation.finish?.();
    this.flips = [];
  }

  /** Runs one change with the technique its kind, the browser and the person's motion setting allow. */
  run(change: MotionChange): MotionRun {
    this.skip();
    const sequence = ++this.sequence;
    // A skipped transition's attribute goes with it; a View Transition below sets its own.
    document.documentElement.removeAttribute('data-canvas-motion');
    if (change.kind === 'instant' || this.reducedMotion()) {
      change.apply();
      return { technique: 'none', updateCallbackDone: settled(), finished: settled() };
    }
    const start = (document as unknown as { startViewTransition?: StartViewTransition }).startViewTransition;
    if (change.kind === 'discrete' && !this.gestureActive() && typeof start === 'function') {
      return this.viewTransition(change, start.bind(document), sequence);
    }
    return this.flip(change);
  }

  /** The token's duration in milliseconds, resolved through a probe; 0 where nothing resolves it (jsdom). */
  durationMs(pace: MotionPace): number {
    const probe = document.createElement('div');
    probe.style.transitionDuration = `var(${TOKENS[pace]})`;
    document.body.append(probe);
    const value = getComputedStyle(probe).transitionDuration;
    probe.remove();
    const amount = Number.parseFloat(value);
    if (!Number.isFinite(amount)) return 0;
    return value.trim().endsWith('ms') ? amount : amount * 1000;
  }

  private viewTransition(change: MotionChange, start: StartViewTransition, sequence: number): MotionRun {
    const root = document.documentElement;
    // The pace names the token the transition's CSS (styles/_canvas-motion.scss) times it by; the attribute also names
    // the placements and the workspace, only while it runs.
    root.setAttribute('data-canvas-motion', change.pace);
    const transition = start(() => {
      change.apply();
      change.render();
      change.rendered?.();
    });
    this.transition = transition;
    // A skipped transition rejects `ready`; that is expected, not an error.
    transition.ready.catch(() => undefined);
    const finished = transition.finished.catch(() => undefined).finally(() => {
      if (this.sequence === sequence) {
        root.removeAttribute('data-canvas-motion');
        this.transition = null;
      }
    });
    return {
      technique: 'view-transition',
      updateCallbackDone: transition.updateCallbackDone.catch(() => undefined),
      finished,
    };
  }

  private flip(change: MotionChange): MotionRun {
    const first = new Map(change.items().map((item) => [item, item.getBoundingClientRect()]));
    change.apply();
    const done = { resolve: () => undefined as void };
    const finished = new Promise<void>((resolve) => { done.resolve = resolve; });
    const rendered = new Promise<void>((resolve) => {
      afterNextRender({
        read: () => {
          change.rendered?.();
          resolve();
          const duration = this.durationMs(change.pace);
          const easing = getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim() || 'ease-out';
          const animations: Animation[] = [];
          for (const item of change.items()) {
            const from = first.get(item);
            if (from === undefined || typeof item.animate !== 'function' || duration <= 0) continue;
            const to = item.getBoundingClientRect();
            const dx = from.left - to.left;
            const dy = from.top - to.top;
            if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
            animations.push(item.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration, easing }));
          }
          this.flips = animations;
          void Promise.all(animations.map((animation) => animation.finished.catch(() => undefined))).then(() => done.resolve());
        },
      }, { injector: this.injector });
    });
    return { technique: 'flip', updateCallbackDone: rendered, finished };
  }

  private reducedMotion(): boolean {
    return globalThis.matchMedia?.(REDUCED_MOTION)?.matches === true;
  }
}
