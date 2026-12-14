import { ChangeDetectionStrategy, Component, ElementRef, computed, inject, input, output, signal } from '@angular/core';
import type { ProjectLayoutMode } from '@cwm/contracts';
import { Icon, type IconName } from '../../../shared/components/icon/icon';
import { toolbarFocusin, toolbarKeydown } from './toolbar-keys';

/** Why a read-only canvas's picker cannot change (Slice 85.5, Open question 7 (a)). */
export const LAYOUT_READ_ONLY_REASON = 'This project is archived, so its layout can’t change.';

let nextId = 0;

/**
 * Slice 85.5 (§27, §28): the canvas's layout picker, at the canvas's top right. Picker A from the design reviews: an
 * inset track whose pressed segment sits on a raised thumb that slides between the two. Two `aria-pressed` buttons,
 * "Flow layout" and "Grid layout", in a "Layout" group with one Tab stop: Left, Right, Home and End rove, the stop
 * follows focus (`toolbarFocusin`), and Enter or Space choose, so the arrows never write. Choosing the pressed segment
 * emits nothing. Read-only: both stay focusable, `aria-disabled` and described by the reason.
 *
 * The visible name is one tip on the picker's start side, in the canvas bar's empty band (design review round 2,
 * item 3), shown on hover with a fine pointer and on keyboard focus. It meets WCAG 1.4.13: Escape hides it anywhere
 * without moving focus, and it stays while the pointer is on it (a hover bridge spans the gap). On touch, a tap on a
 * read-only segment toggles the reason until the next outside tap or Escape (round 2, item 4).
 */
@Component({
  selector: 'app-layout-picker',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    @if (tip(); as text) {
      <span data-layout-tip class="picker__tip" aria-hidden="true">{{ text }}</span>
    }
    <div
      class="picker"
      role="group"
      aria-label="Layout"
      [attr.data-pressed]="mode()"
      (keydown)="keydown($event)"
      (focusin)="focusin($event)"
      (focusout)="focusout($event)"
    >
      <span class="picker__thumb" aria-hidden="true"></span>
      @for (option of options; track option.mode) {
        <button
          type="button"
          class="picker__segment"
          [attr.data-layout-option]="option.mode"
          [attr.aria-label]="option.label"
          [attr.aria-pressed]="mode() === option.mode"
          [attr.aria-disabled]="disabled() ? 'true' : null"
          [attr.aria-describedby]="disabled() ? reasonId : null"
          [tabindex]="mode() === option.mode ? 0 : -1"
          (pointerover)="pointerOver(option.mode, $event)"
          (pointerdown)="pointerType = $event.pointerType; keyed = false"
          (click)="choose(option.mode)"
        >
          <app-icon [name]="option.icon" />
        </button>
      }
    </div>
    @if (disabled()) {
      <span class="visually-hidden" [id]="reasonId">{{ reason }}</span>
    }
  `,
  styleUrl: './layout-picker.scss',
  host: {
    '[attr.data-disabled]': 'disabled() ? "" : null',
    '(pointerover)': 'tipPointerOver($event)',
    '(pointerleave)': 'hovered.set(null)',
    '(document:keydown)': 'documentKeydown($event)',
    '(document:pointerdown)': 'documentPointerdown($event)',
  },
})
export class LayoutPicker {
  /** The layout the canvas shows. */
  readonly mode = input.required<ProjectLayoutMode>();
  /** The page is read-only (an archived project or ancestor). */
  readonly disabled = input(false);
  /** A segment other than the pressed one was chosen, never on a read-only page. */
  readonly chosen = output<ProjectLayoutMode>();

  protected readonly reason = LAYOUT_READ_ONLY_REASON;
  protected readonly reasonId = `layout-picker-reason-${nextId++}`;
  protected readonly options: readonly { mode: ProjectLayoutMode; label: string; icon: IconName }[] = [
    { mode: 'flow', label: 'Flow layout', icon: 'layout-flow' },
    { mode: 'grid', label: 'Grid layout', icon: 'layout-grid' },
  ];
  protected pointerType = '';
  /** The last input inside the picker was a key, not a press. */
  protected keyed = false;

  /** The segment under a fine pointer; kept while the pointer is on the tip. */
  protected readonly hovered = signal<ProjectLayoutMode | null>(null);
  /** The segment with keyboard (`:focus-visible`) focus. */
  private readonly focused = signal<ProjectLayoutMode | null>(null);
  /** Escape hid the tip; the next hover or focus move shows it again. */
  private readonly dismissed = signal(false);
  /** A read-only tap on touch opened the reason. */
  private readonly tapped = signal(false);
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);

  /** The tip's text, or `null` when no tip shows. */
  protected readonly tip = computed<string | null>(() => {
    if (this.tapped()) return this.reason;
    if (this.dismissed()) return null;
    const target = this.hovered() ?? this.focused();
    if (target === null) return null;
    return this.disabled() ? this.reason : this.options.find(({ mode }) => mode === target)!.label;
  });

  protected keydown(event: KeyboardEvent): void {
    this.keyed = true;
    toolbarKeydown(event);
  }

  protected focusin(event: FocusEvent): void {
    toolbarFocusin(event);
    const target = event.target as HTMLElement;
    const mode = target.getAttribute('data-layout-option') as ProjectLayoutMode | null;
    // A roving arrow key's focus is keyboard focus wherever `:focus-visible` is not reported for script focus.
    let visible = this.keyed;
    try { visible ||= target.matches(':focus-visible'); } catch { /* keep the key's answer */ }
    this.dismissed.set(false);
    this.focused.set(visible ? mode : null);
  }

  protected focusout(event: FocusEvent): void {
    const next = event.relatedTarget as Node | null;
    if (next === null || !this.host.nativeElement.contains(next)) this.focused.set(null);
  }

  protected pointerOver(mode: ProjectLayoutMode, event: PointerEvent): void {
    if (event.pointerType === 'touch') return;
    if (this.hovered() !== mode) this.dismissed.set(false);
    this.hovered.set(mode);
  }

  /** Over the tip itself (or its hover bridge): keep what it shows (WCAG 1.4.13, hoverable). */
  protected tipPointerOver(event: PointerEvent): void {
    if (event.pointerType === 'touch') return;
    if ((event.target as Element).closest?.('[data-layout-tip]') !== null && this.hovered() === null) {
      this.hovered.set(this.focused() ?? this.mode());
    }
  }

  protected documentKeydown(event: KeyboardEvent): void {
    if (event.key !== 'Escape' || this.tip() === null) return;
    this.dismissed.set(true);
    this.tapped.set(false);
  }

  protected documentPointerdown(event: PointerEvent): void {
    if (this.tapped() && !this.host.nativeElement.contains(event.target as Node)) this.tapped.set(false);
  }

  protected choose(mode: ProjectLayoutMode): void {
    if (this.disabled()) {
      if (this.pointerType === 'touch') this.tapped.update((open) => !open);
      return;
    }
    if (mode === this.mode()) return;
    this.chosen.emit(mode);
  }
}
