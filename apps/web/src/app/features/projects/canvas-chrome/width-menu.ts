import { ChangeDetectionStrategy, Component, ElementRef, computed, input, output, signal, viewChild } from '@angular/core';
import type { ProjectLayoutMode, SectionColumnSpan } from '@cwm/contracts';
import { Icon } from '../../../shared/components/icon/icon';
import { menuKeys } from '../../../shared/lifts/menu-keys';
import { COLUMN_SPANS, widthOptionLabel } from './column-span';

/** Why the width menu closed: a choice, Escape or Left (back to its opener), Tab, or a light dismiss. */
export type WidthMenuClose = 'chosen' | 'back' | 'tab' | 'dismiss';

let nextId = 0;

/**
 * Slice 85.5 (design review round 1, R4; WCAG 2.5.7): a placement's width as a menu of four `menuitemradio`s, the
 * single-pointer alternative to dragging the resize handle. Grid names "4 of 12", "6 of 12", "8 of 12" and "Full
 * width"; flow its stops as fractions (round 2, item 13). The current width is checked and takes focus on open. A
 * choice is handed to the canvas, which commits it through the resize's own path (its history step and its
 * announcement). The opener is its host's: the Section menu's Width item on touch, the toolbar's Width tool on a fine
 * pointer. An auto popover anchored to `anchor`.
 */
@Component({
  selector: 'app-width-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div #menu [id]="menuId" popover="auto" role="menu" aria-label="Width" data-width-menu
      class="lift lift--popover lift--gutter-narrow menu width-menu" [style.position-anchor]="anchor()"
      (toggle)="toggled($event)" (keydown)="keydown($event)">
      @for (option of options(); track option.span) {
        <button type="button" role="menuitemradio" tabindex="-1" class="menu__item" [attr.data-width-option]="option.span"
          [attr.aria-checked]="option.span === span()" (click)="choose(option.span)">
          <span class="width-menu__check" aria-hidden="true"><app-icon name="check" /></span>
          <span class="menu__label">{{ option.label }}</span>
        </button>
      }
    </div>
  `,
  styles: `
    :host { display: contents; }
    .width-menu { inline-size: max-content; min-inline-size: calc(var(--space-6) * 5); }
    .width-menu__check { display: inline-grid; inline-size: var(--size-icon-sm); place-items: center; visibility: hidden; color: var(--color-accent); }
    .menu__item[aria-checked='true'] .width-menu__check { visibility: visible; }
    @media (forced-colors: active) { .width-menu__check { color: Highlight; } }
  `,
})
export class WidthMenu {
  readonly mode = input.required<ProjectLayoutMode>();
  /** The placement's saved width. */
  readonly span = input.required<SectionColumnSpan>();
  /** The opener's `anchor-name`. */
  readonly anchor = input.required<string>();
  /** A width other than the current one was chosen. */
  readonly chosen = output<SectionColumnSpan>();
  /** The menu closed, and why; the host decides where focus goes. */
  readonly closed = output<WidthMenuClose>();
  /** Whether the menu is open, for the opener's `aria-expanded`. */
  readonly isOpen = signal(false);

  readonly menuId = `width-menu-${nextId++}`;
  protected readonly options = computed(() =>
    COLUMN_SPANS.map((span) => ({ span, label: widthOptionLabel(this.mode(), span) })));
  private readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');
  /** The reason the next close gives; a close nobody asked for is a light dismiss. */
  private closing: WidthMenuClose = 'dismiss';

  open(): void {
    const menu = this.menu().nativeElement;
    if (!this.isOpen()) menu.showPopover?.();
    this.isOpen.set(true);
    const radios = this.radios();
    (radios.find((radio) => radio.getAttribute('aria-checked') === 'true') ?? radios[0])?.focus();
  }

  close(reason: WidthMenuClose): void {
    if (!this.isOpen()) return;
    this.closing = reason;
    this.menu().nativeElement.hidePopover?.();
    this.settleClosed();
  }

  protected toggled(event: Event): void {
    if ((event as ToggleEvent).newState === 'open') this.isOpen.set(true);
    else this.settleClosed();
  }

  protected keydown(event: KeyboardEvent): void {
    // The menu is nested in the Section menu on touch; its keys stop here.
    event.stopPropagation();
    if (event.key === 'ArrowLeft' || event.key === 'Escape') {
      event.preventDefault();
      this.close('back');
      return;
    }
    menuKeys(event, this.radios(), () => this.close('tab'));
  }

  protected choose(span: SectionColumnSpan): void {
    this.close('chosen');
    if (span !== this.span()) this.chosen.emit(span);
  }

  private settleClosed(): void {
    if (!this.isOpen()) return;
    this.isOpen.set(false);
    const reason = this.closing;
    this.closing = 'dismiss';
    this.closed.emit(reason);
  }

  private radios(): HTMLElement[] {
    return [...this.menu().nativeElement.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
  }
}
