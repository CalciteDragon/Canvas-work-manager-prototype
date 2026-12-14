import { ChangeDetectionStrategy, Component, computed, input, output, signal } from '@angular/core';
import type { ProjectLayoutMode, SectionColumnSpan } from '@cwm/contracts';
import { snapColumnSpan, spanValueText, stepColumnSpan } from './column-span';

/** Canvas geometry needed to translate pointer travel into a supported column span. */
export interface ResizeMeasurement {
  trackWidth: number;
  columnGap: number;
}

/** How a resize started: a pointer press (a gesture) or a keyboard step (Slice 85.5). */
export type ResizeSource = 'pointer' | 'keyboard';

/** The slider's description, also its visible tip (Slice 85.5, design review round 2, item 16). */
export const RESIZE_KEYBOARD_HINT = 'Arrow keys change the width. Enter or leaving saves, Escape cancels.';

let nextId = 0;

/**
 * A placement's width handle on its end edge: an ARIA `slider` (the role that may carry a current value), so assistive
 * technology announces "Resize Notes, slider, 6 of 12 columns" (in flow, "Half") and follows each step, with a
 * pointer-captured drag that snaps to the supported spans. Placements are anchored at their start, so there is no
 * start-edge handle (Slice 85.5, design review round 2, item 1).
 *
 * Slice 85.5's look (resize A): a slim bar a quarter-gap outside the card's edge, quiet at rest, full ink on the card's
 * hover or focus, widening into the accent on its own hover and focus; keyboard focus rings a 12 × 52 px rectangle on
 * the bar; a drag is one 4 px accent bar along the card's straight edge. The target is 24 px on a fine pointer and
 * 44 px on touch. Keyboard focus shows the description as a tip under the ring until the first step (design review
 * round 3: the badge and the guide carry the draft), which meets WCAG 1.4.13: Escape hides it and focus stays; the tip
 * takes the pointer, so it stays while hovered.
 */
@Component({
  selector: 'app-section-resize-handle',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <div
      data-resize-handle
      role="slider"
      tabindex="0"
      [attr.aria-label]="'Resize ' + name()"
      [attr.aria-describedby]="hintId"
      aria-orientation="horizontal"
      aria-valuemin="4"
      aria-valuemax="12"
      [attr.aria-valuenow]="displayedSpan()"
      [attr.aria-valuetext]="valueText()"
      [class.is-dragging]="dragging()"
      [class.is-settling]="settling()"
      (pointerdown)="pointerDown($event)"
      (pointermove)="pointerMove($event)"
      (pointerup)="pointerUp($event)"
      (pointercancel)="pointerCancel($event)"
      (lostpointercapture)="pointerCancel($event)"
      (keydown)="keyDown($event)"
      (focusin)="focusIn($event)"
      (focusout)="tipOpen.set(false)"
      (blur)="commitKeyboardPreview()"
    >
      <span class="ring" aria-hidden="true"></span>
      <span class="mark" aria-hidden="true"></span>
      @if (tipOpen() && !dragging()) {
        <span data-resize-tip class="tip" aria-hidden="true">{{ hint }}</span>
      }
    </div>
    <span class="visually-hidden" [id]="hintId">{{ hint }}</span>
  `,
  styleUrl: './section-resize-handle.scss',
  host: {
    // One edge now; kept as an attribute so selectors and the journeys name it.
    'data-edge': 'end',
    // The pressed handle never takes focus (pointerdown's default is prevented), so Escape during a drag has to be
    // heard wherever focus happens to be; without a drag, Escape anywhere hides an open tip (WCAG 1.4.13).
    '(document:keydown.escape)': 'documentEscape($event)',
  },
})
export class SectionResizeHandle {
  /** The currently rendered canvas mode. */
  readonly mode = input.required<ProjectLayoutMode>();
  /** Resolved section or shortcut name, used to label the keyboard handle. */
  readonly name = input.required<string>();
  /** Persisted width, or the canvas's live preview width. */
  readonly columnSpan = input.required<SectionColumnSpan>();
  /** Measures the canvas track; injectable so the component stays layout-independent in tests. */
  readonly measure = input.required<() => ResizeMeasurement>();

  /**
   * A resize began: a press (`pointer`, a gesture: no View Transition may run until it ends) or the first keyboard step
   * of a draft (`keyboard`, whose steps are discrete changes). The canvas shows its guide and badge.
   */
  readonly started = output<ResizeSource>();
  /** A live span preview while the user drags or presses a resize key. */
  readonly preview = output<SectionColumnSpan>();
  /** The span to persist on pointer release, Enter, or blur. */
  readonly commit = output<SectionColumnSpan>();
  /** Escape or pointer cancellation abandons the current preview. */
  readonly cancel = output<void>();

  protected readonly hint = RESIZE_KEYBOARD_HINT;
  protected readonly hintId = `resize-hint-${nextId++}`;
  /** The keyboard tip is showing (keyboard focus, until the first step, Escape or the focus leaves). */
  protected readonly tipOpen = signal(false);
  protected readonly dragging = signal(false);
  /** The frame a pointer drag ends: the bar drops its drag look with no transition (design review round 3b, nit 6). */
  protected readonly settling = signal(false);
  private readonly keyboardSpan = signal<SectionColumnSpan | null>(null);
  private pointerDrag: {
    pointerId: number;
    startX: number;
    startSpan: SectionColumnSpan;
    previewSpan: SectionColumnSpan;
    button: HTMLElement;
  } | null = null;

  /** The local keyboard draft takes precedence until it is committed or cancelled. */
  readonly displayedSpan = () => this.keyboardSpan() ?? this.columnSpan();
  protected readonly valueText = computed(() => spanValueText(this.mode(), this.displayedSpan()));

  /** Starts pointer capture so mouse, pen, and touch can leave the small handle safely. */
  pointerDown(event: PointerEvent): void {
    if (event.button !== 0 || this.pointerDrag !== null) return;
    const button = event.currentTarget as HTMLElement;
    const startSpan = this.columnSpan();
    this.keyboardSpan.set(null);
    this.pointerDrag = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startSpan,
      previewSpan: startSpan,
      button,
    };
    this.dragging.set(true);
    this.started.emit('pointer');
    event.preventDefault();
    event.stopPropagation();
    try {
      button.setPointerCapture(event.pointerId);
    } catch {
      // Synthetic events and an element detached during navigation have no capturable pointer.
    }
  }

  /** Paint the nearest supported span while the captured pointer moves. */
  pointerMove(event: PointerEvent): void {
    const drag = this.pointerDrag;
    if (drag === null || event.pointerId !== drag.pointerId) return;
    event.preventDefault();
    event.stopPropagation();
    this.previewPointer(event, drag);
  }

  /** The final pointer position is previewed before its span is committed. */
  pointerUp(event: PointerEvent): void {
    const drag = this.pointerDrag;
    if (drag === null || event.pointerId !== drag.pointerId) return;
    this.previewPointer(event, drag);
    this.endPointer(drag);
    this.commit.emit(drag.previewSpan);
    event.preventDefault();
    event.stopPropagation();
  }

  /** A browser-cancelled touch or pen gesture restores the canvas's saved value. */
  pointerCancel(event: PointerEvent): void {
    const drag = this.pointerDrag;
    if (drag === null || event.pointerId !== drag.pointerId) return;
    this.endPointer(drag);
    this.cancel.emit();
    event.preventDefault();
    event.stopPropagation();
  }

  /** Arrow keys step spans; Home/End select the narrowest and widest supported values. */
  keyDown(event: KeyboardEvent): void {
    if (event.key === 'Escape') {
      if (this.pointerDrag !== null) {
        this.cancelPointerDrag();
        event.preventDefault();
        event.stopPropagation();
      } else if (this.keyboardSpan() !== null) {
        this.keyboardSpan.set(null);
        this.cancel.emit();
        event.preventDefault();
        event.stopPropagation();
      }
      // Without a draft, Escape reaches the document and hides the tip there.
      return;
    }

    if (event.key === 'Enter') {
      this.commitKeyboardPreview();
      if (this.keyboardSpan() === null) event.preventDefault();
      return;
    }

    let next: SectionColumnSpan | null = null;
    const current = this.displayedSpan();
    if (event.key === 'ArrowRight' || event.key === 'ArrowUp' || event.key === 'PageUp') next = stepColumnSpan(current, 1);
    else if (event.key === 'ArrowLeft' || event.key === 'ArrowDown' || event.key === 'PageDown')
      next = stepColumnSpan(current, -1);
    else if (event.key === 'Home') next = 4;
    else if (event.key === 'End') next = 12;
    if (next === null) return;

    event.preventDefault();
    // Design review round 3: the first step closes the tip; the badge and the guide carry the draft from here.
    this.tipOpen.set(false);
    if (next === current) return;
    if (this.keyboardSpan() === null) this.started.emit('keyboard');
    this.keyboardSpan.set(next);
    this.preview.emit(next);
  }

  /** Keyboard focus (`:focus-visible`) opens the tip; a press does not. */
  protected focusIn(event: FocusEvent): void {
    let visible = false;
    try { visible = (event.target as HTMLElement).matches(':focus-visible'); } catch { /* no :focus-visible support */ }
    if (visible && this.pointerDrag === null) this.tipOpen.set(true);
  }

  /** Escape anywhere cancels an active pointer drag; without one it hides an open tip and is left to its target. */
  documentEscape(event: Event): void {
    if (this.pointerDrag === null) {
      this.tipOpen.set(false);
      return;
    }
    this.cancelPointerDrag();
    event.preventDefault();
    event.stopPropagation();
  }

  /** Blur is the keyboard handle's second commit path, matching inline title editing. */
  commitKeyboardPreview(): void {
    const span = this.keyboardSpan();
    if (span === null) return;
    this.keyboardSpan.set(null);
    this.commit.emit(span);
  }

  private previewPointer(
    event: PointerEvent,
    drag: NonNullable<SectionResizeHandle['pointerDrag']>,
  ): void {
    const geometry = this.measure()();
    const span = snapColumnSpan({
      mode: this.mode(),
      trackWidth: geometry.trackWidth,
      columnGap: geometry.columnGap,
      startSpan: drag.startSpan,
      deltaPx: event.clientX - drag.startX,
    });
    if (span === drag.previewSpan) return;
    drag.previewSpan = span;
    this.preview.emit(span);
  }

  private cancelPointerDrag(): void {
    const drag = this.pointerDrag;
    if (drag === null) return;
    this.endPointer(drag);
    this.cancel.emit();
  }

  private endPointer(drag: NonNullable<SectionResizeHandle['pointerDrag']>): void {
    this.pointerDrag = null;
    this.dragging.set(false);
    // A release and a cancel alike put the bar at rest at once; its own hover and focus transitions are back two
    // frames later, once the rest look has painted.
    this.settling.set(true);
    requestAnimationFrame(() => requestAnimationFrame(() => this.settling.set(false)));
    try {
      if (drag.button.hasPointerCapture(drag.pointerId))
        drag.button.releasePointerCapture(drag.pointerId);
    } catch {
      // The browser may already have released capture as it delivered pointercancel.
    }
  }
}
