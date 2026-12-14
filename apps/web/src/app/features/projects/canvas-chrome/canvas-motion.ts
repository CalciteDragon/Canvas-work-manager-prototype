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

/** How a run moved: inside a View Transition, by FLIP, not at all, or held until a gesture ends (then by FLIP). */
export type MotionTechnique = 'view-transition' | 'flip' | 'none' | 'held';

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

/**
 * A started run: `updateCallbackDone` once the new state is in the DOM, `finished` once nothing moves. A held run's
 * promises settle when it plays after the gesture, or when a later change supersedes it.
 */
export interface MotionRun {
  technique: MotionTechnique;
  updateCallbackDone: Promise<void>;
  finished: Promise<void>;
}

/** A wrapper the grid's sort moved and the plate inside it that slides (step 6a). */
export interface SortedPlacement {
  item: HTMLElement;
  plate: HTMLElement;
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

const deferred = (): { promise: Promise<void>; resolve: () => void } => {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
};

/** The translation a computed or inline `transform` holds: `matrix(…)`, `matrix3d(…)` or `translate(…)`; else none. */
const translationOf = (transform: string): { x: number; y: number } => {
  const numbers = (text: string) => text.split(',').map((part) => Number.parseFloat(part));
  const matrix = /^matrix\((.+)\)$/.exec(transform);
  if (matrix !== null) {
    const values = numbers(matrix[1]!);
    return { x: values[4] ?? 0, y: values[5] ?? 0 };
  }
  const matrix3d = /^matrix3d\((.+)\)$/.exec(transform);
  if (matrix3d !== null) {
    const values = numbers(matrix3d[1]!);
    return { x: values[12] ?? 0, y: values[13] ?? 0 };
  }
  const translate = /^translate\((.+)\)$/.exec(transform);
  if (translate !== null) {
    const values = numbers(translate[1]!);
    return { x: values[0] ?? 0, y: values[1] ?? 0 };
  }
  return { x: 0, y: 0 };
};

/**
 * Slice 85.5's one owner of canvas motion (§27, the canvas motion decision). A discrete change the person makes with no
 * gesture running runs inside a same-document View Transition, which owns the DOM update: the canvas hands `apply` and
 * `render` and the transition calls them after capturing the old state. While a View Transition runs every press is
 * hit-tested to the document and lost (step 0's spike), so a change from elsewhere, and any change during a gesture,
 * takes the FLIP path instead: the change lands, each item is inverted to where it was and played home. A change that
 * arrives while another runs skips the running one to its end; a gesture's start does too. Nothing moves under a
 * gesture (step 6a, Open question 6 (a)): a change from elsewhere that arrives while one runs is held, and plays by FLIP
 * once the gesture has ended and the canvas has rendered, unless a change that lands at once (the gesture's own result,
 * a drop's order or a release's width, or the person's own discrete change, such as a key move while a drop settles)
 * supersedes it first. The grid's sort slides each placement's inner plate, never the
 * wrapper (`trackSort`, `slidePlates`, `endSort`). Under `prefers-reduced-motion: reduce` nothing moves: every change
 * lands at once. Durations are the motion tokens, resolved through a probe's `transition-duration` (a custom property
 * computes to its unresolved text).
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
  /** The change that arrived during a gesture, and its run's promises; the latest replaces an earlier one. */
  private held: { change: MotionChange; updated: () => void; finished: () => void } | null = null;
  /** The grid sort's last layout box of each wrapper, and each plate's running slide. */
  private sortBoxes = new Map<HTMLElement, DOMRect>();
  private slides = new Map<HTMLElement, Animation>();

  /** A pointer gesture (a CDK drag, a pointer resize) is running: no View Transition may start. */
  readonly gestureActive = (): boolean => this.gestures() > 0;

  /** A pointer gesture began: a running transition is skipped to its end, and none starts until it ends. */
  beginGesture(): void {
    this.skip();
    this.gestures.update((count) => count + 1);
  }

  /**
   * A pointer gesture ended. A held change plays after the next render, so the gesture's own result (which the canvas
   * writes right after this) lands first and supersedes it.
   */
  endGesture(): void {
    this.gestures.update((count) => Math.max(0, count - 1));
    if (this.gestureActive() || this.held === null) return;
    afterNextRender({ write: () => this.playHeld() }, { injector: this.injector });
  }

  /** The grid's sort began: each wrapper's layout box is where its plate shows. */
  trackSort(items: HTMLElement[]): void {
    this.sortBoxes = new Map(items.map((item) => [item, item.getBoundingClientRect()]));
  }

  /**
   * The grid's sort moved wrappers (`cdkDropListSorted`): each plate whose wrapper moved slides from where it showed
   * (its wrapper's last box plus any slide still running) to its new place, on `--duration-fast`. The wrapper keeps its
   * layout box, which CDK's `elementFromPoint` reads.
   */
  slidePlates(placements: SortedPlacement[]): void {
    const reduced = this.reducedMotion();
    const duration = reduced ? 0 : this.durationMs('fast');
    const easing = reduced ? '' : getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim() || 'ease-out';
    for (const { item, plate } of placements) {
      const to = item.getBoundingClientRect();
      const from = this.sortBoxes.get(item);
      this.sortBoxes.set(item, to);
      if (from === undefined || duration <= 0 || typeof plate.animate !== 'function') continue;
      // Where the plate shows now: its wrapper's last box, plus the running slide's current offset.
      const running = this.slides.get(plate);
      const shown = running === undefined ? { x: 0, y: 0 } : translationOf(getComputedStyle(plate).transform);
      running?.cancel();
      this.slides.delete(plate);
      const dx = from.left + shown.x - to.left;
      const dy = from.top + shown.y - to.top;
      if (Math.abs(dx) < 0.5 && Math.abs(dy) < 0.5) continue;
      const animation = plate.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], { duration, easing });
      this.slides.set(plate, animation);
    }
  }

  /** The sort ended: every plate is home, so the drop's settle and the new order land exact. */
  endSort(): void {
    for (const animation of this.slides.values()) animation.finish?.();
    this.slides.clear();
    this.sortBoxes.clear();
  }

  /** Skips whatever runs to its end: a View Transition's new state shows, a FLIP's items are home. */
  skip(): void {
    // A FLIP still waiting for its render sees the sequence move on and starts nothing.
    this.sequence += 1;
    this.transition?.skipTransition();
    this.transition = null;
    document.documentElement.removeAttribute('data-canvas-motion');
    for (const animation of this.flips) animation.finish?.();
    this.flips = [];
  }

  /** Runs one change with the technique its kind, the browser and the person's motion setting allow. */
  run(change: MotionChange): MotionRun {
    if (change.kind === 'elsewhere' && this.gestureActive()) return this.hold(change);
    // A change that lands now carries the current state, so a held one has nothing left to show.
    this.dropHeld();
    this.skip();
    const sequence = ++this.sequence;
    // The person's own discrete change under a gesture (a key move while a drop settles) lands at once: its focus
    // waits for the new DOM.
    if (change.kind === 'instant' || this.gestureActive() || this.reducedMotion()) {
      change.apply();
      return { technique: 'none', updateCallbackDone: settled(), finished: settled() };
    }
    const start = (document as unknown as { startViewTransition?: StartViewTransition }).startViewTransition;
    if (change.kind === 'discrete' && !this.gestureActive() && typeof start === 'function') {
      return this.viewTransition(change, start.bind(document), sequence);
    }
    return this.flip(change, sequence);
  }

  private hold(change: MotionChange): MotionRun {
    this.dropHeld();
    const updated = deferred();
    const finished = deferred();
    this.held = { change, updated: updated.resolve, finished: finished.resolve };
    return { technique: 'held', updateCallbackDone: updated.promise, finished: finished.promise };
  }

  /** A held change is superseded: its run settles, and it never applies. */
  private dropHeld(): void {
    const held = this.held;
    this.held = null;
    held?.updated();
    held?.finished();
  }

  /** The gesture is over and the canvas rendered: the held change plays by FLIP (presses keep landing). */
  private playHeld(): void {
    const held = this.held;
    if (held === null || this.gestureActive()) return;
    this.held = null;
    const run = this.run({ ...held.change, kind: 'elsewhere' });
    void run.updateCallbackDone.then(held.updated);
    void run.finished.then(held.finished);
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

  private flip(change: MotionChange, sequence: number): MotionRun {
    const first = new Map(change.items().map((item) => [item, item.getBoundingClientRect()]));
    change.apply();
    const done = { resolve: () => undefined as void };
    const finished = new Promise<void>((resolve) => { done.resolve = resolve; });
    const rendered = new Promise<void>((resolve) => {
      afterNextRender({
        read: () => {
          change.rendered?.();
          resolve();
          // A later change or a skip came first: this one's items are already home.
          if (this.sequence !== sequence) {
            done.resolve();
            return;
          }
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
