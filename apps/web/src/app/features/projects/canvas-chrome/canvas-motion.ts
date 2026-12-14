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

/**
 * A placement in a pointer resize's snap (step 6b): its wrapper, its plate, and for the resized one the chrome on its
 * end edge (the handle, the span badge), which follows the edge.
 */
export interface SnapPlacement extends SortedPlacement {
  edges?: HTMLElement[];
  /** The placement being resized: its growth is revealed by a clip from its old size. */
  resized?: boolean;
}

/** One snap of a pointer resize, or its rollback: the new width is applied and rendered at once, then animated. */
export interface SnapChange {
  pace: MotionPace;
  apply: () => void;
  /** Renders the applied change now (change detection), so the new boxes can be read. */
  render: () => void;
  /** After the new state is in the DOM: the scroll hold's check. */
  rendered?: () => void;
  placements: () => SnapPlacement[];
}

/** How far a revealing mask reaches past the plate's edges, so its shadow and focus ring are never cut. */
const REVEAL_OUTSET = 64;
/**
 * The width of the reveal's soft edge, which ends at the card's old edge (where its bar is), so text dissolves in
 * rather than being cut, and none shows past the bar (design review round 3b, nit 7).
 */
const REVEAL_FEATHER = 40;
/**
 * A mask layer's size along one axis: the plate's box plus the outset on both sides (nothing hidden), or, where the card
 * grows, the box less what is still hidden plus one outset (the layer starts an outset before the box), so its feather
 * ends at the old edge. `done` is the reveal's end for a growing axis, given as how far past the new edge the feather
 * ends: on the end edge, 0, so the ramp ends at the card's edge as it moves, just inside the bar in the gap, and no faded
 * text shows past the sliding bar (design review round 3c, nit 5); on the bottom, which has no bar, a feather past it.
 */
const revealSize = (hidden: number, done: number | null = null) => {
  const extra = done !== null ? REVEAL_OUTSET + done : hidden < 0.5 ? 2 * REVEAL_OUTSET : REVEAL_OUTSET - hidden;
  return extra < 0 ? `calc(100% - ${-extra}px)` : `calc(100% + ${extra}px)`;
};
/**
 * The reveal's mask, under two sizes: one soft layer for the end edge's growth, one for the bottom's. `done` gives the
 * end keyframe of the axes that grew.
 */
const revealMask = (wider: number, taller: number, done: { wider: boolean; taller: boolean } = { wider: false, taller: false }): Keyframe => ({
  maskImage: `linear-gradient(to right, #000 calc(100% - ${REVEAL_FEATHER}px), transparent), `
    + `linear-gradient(to bottom, #000 calc(100% - ${REVEAL_FEATHER}px), transparent)`,
  maskRepeat: 'no-repeat',
  maskPosition: `-${REVEAL_OUTSET}px -${REVEAL_OUTSET}px`,
  maskClip: 'no-clip',
  maskComposite: 'intersect',
  maskSize: `${revealSize(wider, done.wider ? 0 : null)} ${revealSize(0)}, ${revealSize(0)} ${revealSize(taller, done.taller ? REVEAL_FEATHER : null)}`,
});

type Rect = { left: number; top: number; width: number; height: number };

/** The control points of a CSS easing (`cubic-bezier(…)` or a keyword); anything else is linear. */
const bezierOf = (easing: string): [number, number, number, number] => {
  const keywords: Record<string, [number, number, number, number]> = {
    ease: [0.25, 0.1, 0.25, 1], 'ease-in': [0.42, 0, 1, 1], 'ease-out': [0, 0, 0.58, 1], 'ease-in-out': [0.42, 0, 0.58, 1],
  };
  const keyword = keywords[easing.trim()];
  if (keyword !== undefined) return keyword;
  const curve = /^cubic-bezier\(([^)]+)\)$/.exec(easing.trim());
  const values = curve?.[1]!.split(',').map((part) => Number.parseFloat(part));
  return values?.length === 4 && values.every(Number.isFinite) ? values as [number, number, number, number] : [0, 0, 1, 1];
};

/** The fraction of an animation's time at which its eased progress first reaches `progress` (0–1). */
const timeForProgress = (progress: number, easing: string): number => {
  if (progress <= 0) return 0;
  if (progress >= 1) return 1;
  const [x1, y1, x2, y2] = bezierOf(easing);
  const at = (a: number, b: number, s: number) => 3 * (1 - s) * (1 - s) * s * a + 3 * (1 - s) * s * s * b + s * s * s;
  // The curve's progress rises with its parameter for the motion tokens' easings: bisect for the parameter.
  let low = 0;
  let high = 1;
  for (let step = 0; step < 30; step += 1) {
    const middle = (low + high) / 2;
    if (at(y1, y2, middle) < progress) low = middle;
    else high = middle;
  }
  return at(x1, x2, high);
};

/**
 * How far through its move (0–1, linear) a box sliding from `from` to `to` has left `target` for good: 0 when it never
 * overlaps it, 1 when it still does at the end. Each edge moves linearly, so the overlap is one span of the move.
 */
const clearsAt = (from: Rect, to: Rect, target: Rect): number => {
  let start = 0;
  let end = 1;
  // Each overlap condition `a + p·b > 0` holds on a half-line of p.
  const keep = (a: number, b: number) => {
    if (Math.abs(b) < 1e-9) {
      if (a <= 0) end = -1;
      return;
    }
    const root = -a / b;
    if (b > 0) start = Math.max(start, root);
    else end = Math.min(end, root);
  };
  const lerp = (a: number, b: number) => [a, b - a] as const;
  const [left, dLeft] = lerp(from.left, to.left);
  const [right, dRight] = lerp(from.left + from.width, to.left + to.width);
  const [top, dTop] = lerp(from.top, to.top);
  const [bottom, dBottom] = lerp(from.top + from.height, to.top + to.height);
  const slack = 0.5;
  keep(target.left + target.width - slack - left, -dLeft);
  keep(right - target.left - slack, dRight);
  keep(target.top + target.height - slack - top, -dTop);
  keep(bottom - target.top - slack, dBottom);
  return start < end ? Math.max(0, end) : 0;
};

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
 * The row of a card by its top: the number of distinct tops (1 px apart or more) above it among `tops`. Grid's items
 * start at their row's top, so cards in a row share it; flow's cards are a row each.
 */
const rowOf = (tops: number[]): ((top: number) => number) => {
  const rows = [...tops].sort((a, b) => a - b).reduce<number[]>((distinct, top) => {
    const last = distinct[distinct.length - 1];
    if (last === undefined || top - last >= 1) distinct.push(top);
    return distinct;
  }, []);
  return (top) => rows.filter((row) => top - row >= 1).length;
};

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
  /** A pointer resize's running snap animations, by element (step 6b). */
  private snaps = new Map<HTMLElement, Animation>();
  /** The wrappers a running snap marked `data-motion-solid` (and `data-motion-fading`), and which snap is the latest. */
  private marked = new Set<HTMLElement>();
  private snapGeneration = 0;

  /** A pointer gesture (a CDK drag, a pointer resize) is running: no View Transition may start. */
  readonly gestureActive = (): boolean => this.gestures() > 0;

  /** A pointer gesture began: a running transition is skipped to its end, and none starts until it ends. */
  beginGesture(): void {
    this.skip();
    this.finishSnaps();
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

  /**
   * A pointer resize's snap, or its rollback (Escape, a cancelled pointer), step 6b: the change is applied and rendered
   * at once, never held and never in a View Transition (it is the gesture itself). Then, on the pace's token:
   * - a card that stays in its row slides from where it showed (a running snap's offset included) to its new place,
   *   and its end-edge chrome (its handle's bar, the badge) rides with it;
   * - a card that changes rows (its row, counted by the distinct tops of the cards, is another) and its inline place
   *   never slides across the others: it and its edge chrome fade in at the new place on `--duration-fast` (design
   *   review round 3, item 2b), stacked above the cards that slide, once the cards sliding through its new box have
   *   left it (at most `--duration-fast` later; round 3c, item 1); a card that only moves up or down a row slides
   *   (round 3b, item 2: a wrap no longer blinks the lower canvas);
   * - every card that moves is solid (`data-motion-solid` on its wrapper, the fading ones also `data-motion-fading`)
   *   until the snap has finished, so no glass shows another card through it;
   * - the resized card's growth is revealed by a mask from its old size whose edge is soft (40 px, ending at the card's
   *   edge as it moves, just inside the bar), so a row's meta dissolves in rather than showing cut mid-word (item 2a)
   *   and none shows past the bar (round 3c, nit 5), its edge chrome following the edge; a narrower card shows its new
   *   width at once, and its edge chrome jumps with the edge (item 1b).
   * Only plates and the edge's chrome animate: the wrappers keep their layout boxes. A change that lands at once (the
   * release's own width) leaves a running snap to settle; a new gesture finishes it. Under reduced motion nothing
   * moves. The promise settles once every animation the snap started has finished (or was cancelled).
   */
  snap(change: SnapChange): Promise<void> {
    const reduced = this.reducedMotion();
    const before = reduced ? null : new Map(change.placements().map((placement) => [placement.item, {
      plate: this.shownBox(placement.plate),
      edges: (placement.edges ?? []).map((edge) => edge.getBoundingClientRect()),
    }]));
    for (const animation of this.snaps.values()) animation.cancel();
    this.snaps.clear();
    this.unmarkSnap();
    change.apply();
    change.render();
    change.rendered?.();
    const duration = before === null ? 0 : this.durationMs(change.pace);
    if (before === null || duration <= 0) return settled();
    const fade = this.durationMs('fast');
    const easing = getComputedStyle(document.documentElement).getPropertyValue('--ease-out').trim() || 'ease-out';
    const started: Animation[] = [];
    const play = (element: HTMLElement, from: Keyframe, to: Keyframe, length = duration, delay = 0) => {
      if (typeof element.animate !== 'function' || length <= 0) return false;
      const animation = element.animate([from, to], delay > 0 ? { duration: length, easing, delay, fill: 'backwards' } : { duration: length, easing });
      this.snaps.set(element, animation);
      started.push(animation);
      return true;
    };
    // Every card that moves is solid while the snap runs (no glass shows another card through it), and a card that
    // fades in is stacked above the ones that slide (design review round 3b, item 2).
    const mark = (item: HTMLElement, fading: boolean) => {
      item.setAttribute('data-motion-solid', '');
      if (fading) item.setAttribute('data-motion-fading', '');
      this.marked.add(item);
    };
    const placements = change.placements();
    const now = new Map(placements.map((placement) => [placement.item, placement.plate.getBoundingClientRect()]));
    const rowsBefore = rowOf([...before.values()].map(({ plate }) => plate.top));
    const rowsAfter = rowOf([...now.values()].map(({ top }) => top));
    // A card that changes rows and its inline place would cross under the others: it fades in at its new place. A card
    // that only moves up or down (a full-width card pushed down a row) slides, as a row-mate does.
    const fades = (placement: SnapPlacement) => {
      const was = before.get(placement.item);
      const box = now.get(placement.item);
      return was !== undefined && box !== undefined && rowsBefore(was.plate.top) !== rowsAfter(box.top)
        && Math.abs(was.plate.left - box.left) >= 0.5;
    };
    // The cards that slide, from where they show to where they land: a fading card waits for them to leave its box.
    const sliding = placements.filter((placement) => !fades(placement)).flatMap((placement) => {
      const was = before.get(placement.item);
      const box = now.get(placement.item);
      return was === undefined || box === undefined ? [] : [{ from: was.plate, to: box }];
    });
    for (const placement of placements) {
      const was = before.get(placement.item);
      const box = now.get(placement.item);
      if (was === undefined || box === undefined) continue;
      const edges = placement.edges ?? [];
      const dx = was.plate.left - box.left;
      const dy = was.plate.top - box.top;
      if (fades(placement)) {
        // It fades into empty space: its fade waits until every card sliding through its new box has left it (on the
        // slides' easing), at most the fast token, held at opacity 0 meanwhile, so no header shows through a card
        // half faded in (design review round 3c, item 1).
        const clear = Math.max(0, ...sliding.map(({ from, to }) => clearsAt(from, to, box)));
        const wait = Math.min(fade, Math.round(timeForProgress(clear, easing) * duration));
        if (play(placement.plate, { opacity: 0 }, { opacity: 1 }, fade, wait)) mark(placement.item, true);
        edges.forEach((edge) => play(edge, { opacity: 0 }, { opacity: 1 }, fade, wait));
        continue;
      }
      const narrower = placement.resized === true && box.width < was.plate.width - 0.5;
      // A narrower card (often taller, as its text rewraps) shows its new size at once: only growth is revealed.
      const wider = placement.resized === true && !narrower ? Math.max(0, box.width - was.plate.width) : 0;
      const taller = placement.resized === true && !narrower ? Math.max(0, box.height - was.plate.height) : 0;
      const moved = Math.abs(dx) >= 0.5 || Math.abs(dy) >= 0.5;
      if (wider >= 0.5 || taller >= 0.5) {
        // A soft edge over the old one: a row's meta fades in rather than showing cut mid-word, and the card's end
        // never reads as a square, broken edge (design review round 3, item 2a, after the rounded clip still cut text).
        if (play(placement.plate,
          { transform: `translate(${dx}px, ${dy}px)`, ...revealMask(wider, taller) },
          { transform: 'none', ...revealMask(0, 0, { wider: wider >= 0.5, taller: taller >= 0.5 }) })) mark(placement.item, false);
      } else if (moved) {
        if (play(placement.plate, { transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' })) mark(placement.item, false);
      }
      // A narrower card's edge is already where it lands: its chrome jumps with it.
      if (narrower) continue;
      edges.forEach((edge, index) => {
        const from = was.edges[index];
        if (from === undefined) return;
        const to = edge.getBoundingClientRect();
        const ex = from.left - to.left;
        const ey = from.top - to.top;
        if (Math.abs(ex) < 0.5 && Math.abs(ey) < 0.5) return;
        play(edge, { transform: `translate(${ex}px, ${ey}px)` }, { transform: 'none' });
      });
    }
    const generation = ++this.snapGeneration;
    return Promise.all(started.map((animation) => Promise.resolve(animation.finished).catch(() => undefined))).then(() => {
      // A later snap owns the marks now.
      if (this.snapGeneration === generation) this.unmarkSnap();
    });
  }

  /** Ends every running snap at its final geometry. */
  private finishSnaps(): void {
    for (const animation of this.snaps.values()) animation.finish?.();
    this.snaps.clear();
    this.unmarkSnap();
  }

  /** The cards a snap marked solid (and fading) go back to glass. */
  private unmarkSnap(): void {
    for (const item of this.marked) {
      item.removeAttribute('data-motion-solid');
      item.removeAttribute('data-motion-fading');
    }
    this.marked.clear();
  }

  /** A plate's box as it shows: its transform is in its box already, and a running reveal's hidden part is taken off. */
  private shownBox(plate: HTMLElement): { left: number; top: number; width: number; height: number } {
    const box = plate.getBoundingClientRect();
    const sizes = this.snaps.has(plate) ? getComputedStyle(plate).maskSize.split(',') : [];
    // Each layer's size reads `calc(100% ± Npx)`: what is hidden is the outset less N.
    const hidden = (size: string | undefined) => {
      const term = /calc\(100% ([+-]) ([\d.]+)px\)/.exec(size ?? '');
      if (term === null) return 0;
      const extra = (term[1] === '-' ? -1 : 1) * Number.parseFloat(term[2]!);
      return Math.max(0, REVEAL_OUTSET - extra);
    };
    const across = sizes[0]?.trim().split(/\s+(?=calc)/)[0];
    const down = sizes[1]?.trim().split(/\s+(?=calc)/)[1];
    return { left: box.left, top: box.top, width: box.width - hidden(across), height: box.height - hidden(down) };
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
    // Design review round 3, item 8: an item that moves up passes beneath the others, so a card rising into a row
    // never crosses over a glass card that stays (its group takes a lower layer while `data-motion-rising` is on it).
    const tops = new Map(change.items().map((item) => [item, item.getBoundingClientRect().top]));
    const rising: HTMLElement[] = [];
    const transition = start(() => {
      change.apply();
      change.render();
      change.rendered?.();
      for (const item of change.items()) {
        const top = tops.get(item);
        if (top === undefined || item.getBoundingClientRect().top >= top - 0.5) continue;
        item.setAttribute('data-motion-rising', '');
        rising.push(item);
      }
    });
    this.transition = transition;
    // A skipped transition rejects `ready`; that is expected, not an error.
    transition.ready.catch(() => undefined);
    const finished = transition.finished.catch(() => undefined).finally(() => {
      for (const item of rising) item.removeAttribute('data-motion-rising');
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
