import type { Page } from '@playwright/test';

/**
 * Slice 85.5's measured motion checks, K1 to K6 (the plan's "Measured checks"). Each helper reads the page and
 * returns plain numbers; the journeys (`container-layout.spec.ts`) decide what to assert. `motion.check.ts` proves on
 * a small test page that each helper detects what it should: a deliberate shift, a long frame, an animation under
 * reduced motion, a leftover inline transform and a literal duration.
 */

/** One element's box, rounded to a tenth of a pixel so a diff reads cleanly. */
export type Box = { x: number; y: number; width: number; height: number };
export type Boxes = Record<string, Box | null>;

/**
 * K1 and K4: the boxes of named elements. `targets` maps a name to a CSS selector; a selector that matches several
 * elements is expanded by an attribute (`key`, for example `data-section-id`) into one entry per element, named
 * `<name>:<value>`. A missing element reads as `null`, so a diff notices it.
 */
export async function readBoxes(page: Page, targets: Record<string, string>, key?: string): Promise<Boxes> {
  return page.evaluate(({ targets, key }) => {
    const round = (value: number) => Math.round(value * 10) / 10;
    const out: Record<string, { x: number; y: number; width: number; height: number } | null> = {};
    for (const [name, selector] of Object.entries(targets)) {
      const elements = [...document.querySelectorAll(selector)];
      if (elements.length === 0) { out[name] = null; continue; }
      elements.forEach((element, index) => {
        const attribute = key ? element.getAttribute(key) : null;
        const id = attribute ?? (elements.length === 1 ? '' : String(index));
        const rect = element.getBoundingClientRect();
        out[id === '' ? name : `${name}:${id}`] = { x: round(rect.x), y: round(rect.y), width: round(rect.width), height: round(rect.height) };
      });
    }
    return out;
  }, { targets, key });
}

/** One moved element: the largest of its four edge deltas, and each delta. */
export type Shift = { name: string; delta: number; dx: number; dy: number; dw: number; dh: number };

/**
 * K1 and K4: which boxes changed by more than `tolerance` (0.5 px by default). An element that appeared or disappeared
 * counts as moved with an infinite delta.
 */
export function diffBoxes(before: Boxes, after: Boxes, tolerance = 0.5): Shift[] {
  const names = new Set([...Object.keys(before), ...Object.keys(after)]);
  const shifts: Shift[] = [];
  for (const name of names) {
    const a = before[name] ?? null;
    const b = after[name] ?? null;
    if (a === null || b === null) {
      if (a !== b) shifts.push({ name, delta: Infinity, dx: NaN, dy: NaN, dw: NaN, dh: NaN });
      continue;
    }
    const dx = b.x - a.x, dy = b.y - a.y, dw = b.width - a.width, dh = b.height - a.height;
    const delta = Math.max(Math.abs(dx), Math.abs(dy), Math.abs(dw), Math.abs(dh));
    if (delta > tolerance) shifts.push({ name, delta: Math.round(delta * 10) / 10, dx, dy, dw, dh });
  }
  return shifts;
}

/** K1: the shifts of every name that is not allowed to move. Empty means the gate holds. */
export function unexpectedShifts(before: Boxes, after: Boxes, allowed: (name: string) => boolean, tolerance = 0.5): Shift[] {
  return diffBoxes(before, after, tolerance).filter(shift => !allowed(shift.name));
}

/**
 * K2 (and K1's advisory observer): starts the page's recorders. Call it before the gesture; it is idempotent per
 * document. It records `long-animation-frame` entries where the browser has them and, always, every
 * `requestAnimationFrame` interval as the fallback the plan calls "the trace's frame data" (a headless run has no
 * trace frames to read without a trace, and rAF intervals bound the same thing: a frame the main thread held), plus
 * `layout-shift` entries, which are advisory only (they miss transforms and View Transitions, and the browser drops
 * shifts within about half a second of a navigation or an input).
 */
export async function startMotionRecorders(page: Page): Promise<void> {
  await page.evaluate(() => {
    type Recorder = { loaf: number[]; blocking: number[]; supported: boolean; raf: number[]; shifts: Array<{ value: number; hadRecentInput: boolean }>; running: boolean };
    const w = window as unknown as { __motion?: Recorder };
    if (w.__motion?.running) return;
    const recorder: Recorder = { loaf: [], blocking: [], supported: false, raf: [], shifts: [], running: true };
    w.__motion = recorder;
    const types = (PerformanceObserver as unknown as { supportedEntryTypes?: string[] }).supportedEntryTypes ?? [];
    if (types.includes('long-animation-frame')) {
      recorder.supported = true;
      new PerformanceObserver(list => {
        for (const entry of list.getEntries()) {
          recorder.loaf.push(entry.duration);
          recorder.blocking.push((entry as unknown as { blockingDuration?: number }).blockingDuration ?? entry.duration);
        }
      })
        .observe({ type: 'long-animation-frame' });
    }
    if (types.includes('layout-shift')) {
      new PerformanceObserver(list => {
        for (const entry of list.getEntries() as unknown as Array<{ value: number; hadRecentInput: boolean }>) {
          recorder.shifts.push({ value: entry.value, hadRecentInput: entry.hadRecentInput });
        }
      }).observe({ type: 'layout-shift' });
    }
    let last = performance.now();
    const tick = (now: number) => {
      if (!recorder.running) return;
      recorder.raf.push(now - last);
      last = now;
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  });
}

/**
 * K2's reading: frames over 50 ms and the longest, from LoAF where supported, else from rAF intervals. `longestBlocking`
 * is the longest LoAF's `blockingDuration`, the part of a frame the main thread held (Slice 85.5 step 5: a View
 * Transition's capture frame is long on the rig's software renderer while the main thread is free, blocking 0 ms).
 */
export type FrameTiming = { source: 'long-animation-frame' | 'raf'; over50: number; longest: number; longestBlocking: number; frames: number; layoutShift: number };

/** K2: stops the recorders and returns the reading. The gate is `longest <= 100` in every run. */
export async function readMotionRecorders(page: Page): Promise<FrameTiming> {
  // Two frames, so a LoAF entry for the last long frame has been delivered to the observer.
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
  return page.evaluate(() => {
    const recorder = (window as unknown as { __motion?: { loaf: number[]; blocking: number[]; supported: boolean; raf: number[]; shifts: Array<{ value: number; hadRecentInput: boolean }>; running: boolean } }).__motion;
    if (!recorder) throw new Error('startMotionRecorders was not called on this document');
    recorder.running = false;
    const durations = recorder.supported ? recorder.loaf : recorder.raf;
    const result = {
      source: recorder.supported ? 'long-animation-frame' as const : 'raf' as const,
      over50: durations.filter(d => d > 50).length,
      longest: Math.round(Math.max(0, ...durations) * 10) / 10,
      longestBlocking: Math.round(Math.max(0, ...(recorder.supported ? recorder.blocking : recorder.raf)) * 10) / 10,
      frames: recorder.raf.length,
      layoutShift: Math.round(recorder.shifts.filter(s => !s.hadRecentInput).reduce((sum, s) => sum + s.value, 0) * 1000) / 1000,
    };
    delete (window as unknown as { __motion?: unknown }).__motion;
    return result;
  });
}

/** K2: the median of several runs' readings, as the sheet reports them. */
export function medianTiming(runs: FrameTiming[]): { over50: number; longest: number; longestBlocking: number } {
  const median = (values: number[]) => { const sorted = [...values].sort((a, b) => a - b); return sorted[Math.floor(sorted.length / 2)] ?? 0; };
  return { over50: median(runs.map(r => r.over50)), longest: median(runs.map(r => r.longest)), longestBlocking: median(runs.map(r => r.longestBlocking ?? r.longest)) };
}

/** One running animation, as K3 and K5 read it. */
export type RunningAnimation = { kind: string; target: string; pseudo: string | null; properties: string[]; name: string };

/**
 * K3 and K5: every animation `document.getAnimations()` holds, with the properties it animates and, for a View
 * Transition, its pseudo-element (`::view-transition-group(placement-x)` and the like).
 */
export async function animationCensus(page: Page): Promise<RunningAnimation[]> {
  return page.evaluate(() => document.getAnimations().map(animation => {
    const effect = animation.effect as KeyframeEffect | null;
    const target = effect?.target as Element | null;
    const properties = new Set<string>();
    for (const frame of effect?.getKeyframes() ?? []) {
      for (const property of Object.keys(frame)) if (!['offset', 'computedOffset', 'easing', 'composite'].includes(property)) properties.add(property);
    }
    const transition = (animation as unknown as { transitionProperty?: string }).transitionProperty;
    if (transition) properties.add(transition);
    const describe = (element: Element | null) => element === null ? '' : element.tagName.toLowerCase()
      + (element.id ? `#${element.id}` : '')
      + [...element.attributes].filter(a => a.name.startsWith('data-')).map(a => `[${a.name}${a.value ? `=${a.value}` : ''}]`).join('');
    return {
      kind: animation.constructor.name,
      target: describe(target),
      pseudo: effect?.pseudoElement ?? null,
      properties: [...properties],
      name: (animation as unknown as { animationName?: string }).animationName ?? animation.id ?? '',
    };
  }));
}

/**
 * The properties that move things: K3 forbids an animation of any of them, or any View Transition, under reduce. A clip
 * (`clip-path`, a resize snap's reveal, Slice 85.5 step 6b) counts: it moves the card's visible edge.
 */
const MOVING = /^(transform|translate|scale|rotate|width|height|inset|left|top|right|bottom|margin|clip)/i;

/** K3: the running animations that would move something (a geometry property or a view-transition pseudo). */
export function movingAnimations(census: RunningAnimation[]): RunningAnimation[] {
  return census.filter(a => (a.pseudo ?? '').startsWith('::view-transition') || a.properties.some(p => MOVING.test(p)));
}

/** K3: the computed `transition-property` and `transition-duration` of each matching element. */
export async function computedTransitions(page: Page, selector: string): Promise<Array<{ property: string; duration: string }>> {
  return page.locator(selector).evaluateAll(elements => elements.map(element => {
    const style = getComputedStyle(element);
    return { property: style.transitionProperty, duration: style.transitionDuration };
  }));
}

/** K3: true when a transition list moves nothing (no duration over 0 on a moving property). */
export function transitionMovesNothing(transition: { property: string; duration: string }): boolean {
  const properties = transition.property.split(',').map(p => p.trim());
  const durations = transition.duration.split(',').map(d => parseFloat(d));
  return properties.every((property, index) => {
    const duration = durations[index % durations.length] ?? 0;
    return duration === 0 || !(property === 'all' || MOVING.test(property));
  });
}

/**
 * K3: runs `change` and reads the boxes on the very next frame, so a journey can compare them with the settled boxes
 * (equal under reduce: "the final geometry is reached in the first frame after the change").
 */
export async function boxesOnNextFrame(page: Page, change: () => Promise<unknown>, targets: Record<string, string>, key?: string): Promise<Boxes> {
  await change();
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve(undefined))));
  return readBoxes(page, targets, key);
}

/** K4 and K5: waits until no animation is running (View Transitions included), or throws after `timeout` ms. */
export async function settle(page: Page, timeout = 5_000): Promise<void> {
  await page.waitForFunction(() => document.getAnimations().length === 0, undefined, { timeout, polling: 'raf' });
  await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => resolve(undefined))));
}

/**
 * K4: inline `transform`, `translate` and `view-transition-name` left on matching elements. Compare a reading taken
 * before the change with one after it settles; any entry the after has and the before lacks is a leftover.
 */
export async function inlineMotionStyles(page: Page, selector: string, key?: string): Promise<Record<string, string>> {
  return page.locator(selector).evaluateAll((elements, key) => {
    const out: Record<string, string> = {};
    elements.forEach((element, index) => {
      const style = (element as HTMLElement).style;
      const parts = ['transform', 'translate', 'view-transition-name']
        .map(property => [property, style.getPropertyValue(property)] as const)
        .filter(([, value]) => value !== '')
        .map(([property, value]) => `${property}: ${value}`);
      if (parts.length > 0) out[key ? element.getAttribute(key) ?? String(index) : String(index)] = parts.join('; ');
    });
    return out;
  }, key);
}

/** K4: the entries in `after` that `before` did not have (or had with another value). */
export function leftoverStyles(before: Record<string, string>, after: Record<string, string>): Record<string, string> {
  return Object.fromEntries(Object.entries(after).filter(([name, value]) => before[name] !== value));
}

/**
 * K6: a token's resolved duration in milliseconds. A custom property's computed value is its unresolved text
 * (`min(9999ms, calc(180ms * 1))`), so the token is resolved through a probe's `transition-duration`.
 */
export async function tokenDurationMs(page: Page, token = '--duration-base'): Promise<number> {
  return page.evaluate(token => {
    const probe = document.createElement('div');
    probe.style.transitionDuration = `var(${token})`;
    document.body.append(probe);
    const value = getComputedStyle(probe).transitionDuration;
    probe.remove();
    return value.endsWith('ms') ? parseFloat(value) : parseFloat(value) * 1000;
  }, token);
}

/**
 * K6: every literal duration (`120ms`, `0.2s`) in SCSS text, ignoring comments and the token definitions in
 * `_tokens.scss` (pass `allowTokens` for that file). The unit suite's guard uses the same pattern.
 */
export function literalDurations(scss: string, allowTokens = false): string[] {
  const code = scss.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '');
  return code.split('\n').flatMap(line => {
    if (allowTokens && /^\s*--[\w-]+\s*:/.test(line)) return [];
    return [...line.matchAll(/(?<![\w-])\d*\.?\d+m?s\b/g)].map(match => match[0]).filter(value => !/^0m?s$/.test(value));
  });
}
