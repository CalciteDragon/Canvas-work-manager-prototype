import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, input, output, signal, viewChild } from '@angular/core';
import type { ProjectLayoutMode, SectionColumnSpan } from '@cwm/contracts';
import { Icon } from '../../../shared/components/icon/icon';
import { widthOptionLabel } from './column-span';
import { WidthMenu, type WidthMenuClose } from './width-menu';
import { guardLightDismiss } from '../../../shared/lifts/dismiss-guard';
import { menuKeys } from '../../../shared/lifts/menu-keys';

/** One tool in the Section menu: its words, and the reason it cannot act now, if any. */
export interface SectionToolItem {
  readonly key: 'collapse' | 'move-up' | 'move-down' | 'rename' | 'settings' | 'remove';
  readonly label: string;
  readonly reason?: string | null;
  readonly danger?: boolean;
  /** The id of what describes the item now (a collapse error, Slice 85.2 K2), or `null`. */
  readonly describedBy?: string | null;
  /** The frame moves focus itself after this item (Settings opening its panel, K2), so the menu does not. */
  readonly takesFocus?: boolean;
}

/** The Width submenu's state: the canvas's layout and the placement's saved width (Slice 85.5). */
export interface SectionWidthChoice {
  readonly mode: ProjectLayoutMode;
  readonly span: SectionColumnSpan;
}

let nextId = 0;

/**
 * Slice 85.1 R8 (C85-L1-006, W2-011, W2-012; Open question 2 (a)): on touch a section's or shortcut's
 * tools are one "Section" button (the `more` glyph and its word, 44 px) at the heading's end, whose menu
 * names each tool in words before it acts. Move up and Move down replace the drag-only Move. An
 * unavailable item stays focusable, `aria-disabled`, with its reason in words. The menu is an auto
 * popover, so a dismissing tap acts on nothing beneath it (F1).
 *
 * Slice 85.5 (WCAG 2.5.7): with `width`, a **Width** item after Move down names the current width and opens a
 * submenu of `menuitemradio`s (`WidthMenu`) with Right, Enter, Space or a tap; Left and Escape come back to it.
 */
@Component({
  selector: 'app-section-tools-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon, WidthMenu],
  template: `
    <button #opener type="button" class="button button--ghost section-tools__open" data-section-menu-open
      [attr.aria-label]="'Section tools for ' + name()" aria-haspopup="menu" [attr.aria-expanded]="open()"
      [attr.popovertarget]="menuId" [style.anchor-name]="anchor">
      <app-icon name="more" /><span aria-hidden="true">Section</span>
    </button>
    <div #menu [id]="menuId" popover="auto" role="menu" data-section-menu
      class="lift lift--popover lift--gutter-narrow menu section-tools__menu" [style.position-anchor]="anchor"
      [attr.aria-label]="name() + ' tools'" (toggle)="toggled($event)" (keydown)="keydown($event)">
      @for (item of items(); track item.key) {
        @if (item.danger) {
          <div class="menu__separator" role="separator"></div>
        }
        <button type="button" role="menuitem" tabindex="-1" class="menu__item" [class.menu__item--danger]="item.danger"
          [attr.data-section-menu-item]="item.key" [attr.aria-disabled]="item.reason ? 'true' : null"
          [attr.aria-describedby]="item.describedBy ?? null" (click)="choose(item)">
          <span class="menu__label">{{ item.label }}</span>
          @if (item.reason; as reason) {
            <span class="menu__reason">{{ reason }}</span>
          }
        </button>
        @if (item.key === 'move-down' && width(); as choice) {
          <button type="button" role="menuitem" tabindex="-1" class="menu__item" data-section-menu-item="width"
            aria-haspopup="menu" [attr.aria-expanded]="widthMenu()?.isOpen() ?? false" [attr.aria-controls]="widthMenu()?.menuId"
            [style.anchor-name]="widthAnchor" (click)="widthMenu()?.open()">
            <span class="menu__label">Width</span>
            <span class="menu__reason">{{ widthLabel(choice) }}</span>
          </button>
        }
      }
      @if (width(); as choice) {
        <app-width-menu [mode]="choice.mode" [span]="choice.span" [anchor]="widthAnchor"
          (chosen)="widthChosen.emit($event)" (closed)="widthClosed($event)" />
      }
    </div>
  `,
  styles: `
    :host { display: contents; }
    .section-tools__open { flex: none; gap: var(--space-1); min-block-size: var(--size-hit-target);
      opacity: var(--canvas-chrome-opacity, 1); transition: opacity var(--duration-fast) var(--ease-out); }
    .menu__reason { margin-inline-start: auto; color: var(--color-text-muted); font-size: var(--font-size-sm); }
  `,
})
export class SectionToolsMenu {
  readonly name = input.required<string>();
  readonly items = input.required<readonly SectionToolItem[]>();
  readonly chosen = output<SectionToolItem['key']>();
  /** The Width submenu, or `null` where a width cannot change here (read-only, or below 48rem). */
  readonly width = input<SectionWidthChoice | null>(null);
  /** A new width from the Width submenu. */
  readonly widthChosen = output<SectionColumnSpan>();
  protected readonly open = signal(false);
  protected readonly menuId = `section-tools-${nextId++}`;
  protected readonly anchor = `--${this.menuId}`;
  protected readonly widthAnchor = `--${this.menuId}-width`;
  protected readonly widthLabel = (choice: SectionWidthChoice) => widthOptionLabel(choice.mode, choice.span);
  protected readonly widthMenu = viewChild(WidthMenu);
  private readonly opener = viewChild.required<ElementRef<HTMLButtonElement>>('opener');
  private readonly menu = viewChild.required<ElementRef<HTMLElement>>('menu');

  constructor() {
    let unguard: (() => void) | null = null;
    afterNextRender(() => { unguard = guardLightDismiss(this.menu().nativeElement); });
    inject(DestroyRef).onDestroy(() => unguard?.());
  }

  protected toggled(event: Event): void {
    const open = (event as ToggleEvent).newState === 'open';
    this.open.set(open);
    if (open) this.menuItems()[0]?.focus();
  }

  protected keydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement;
    if (target.dataset['sectionMenuItem'] === 'width' && (event.key === 'ArrowRight' || event.key === 'Enter' || event.key === ' ')) {
      event.preventDefault();
      this.widthMenu()?.open();
      return;
    }
    menuKeys(event, this.menuItems(), () => this.close(true));
  }

  /** A choice closes the whole menu back to the Section button; Left or Escape return to the Width item. */
  protected widthClosed(reason: WidthMenuClose): void {
    if (reason === 'back') this.menu().nativeElement.querySelector<HTMLElement>('[data-section-menu-item="width"]')?.focus();
    else if (reason === 'chosen' || reason === 'tab') this.close(reason === 'chosen');
  }

  protected choose(item: SectionToolItem): void {
    if (item.reason) return;
    // Rename takes focus into its field and Remove hands it to the canvas; the rest come back here.
    this.close(item.key !== 'rename' && item.key !== 'remove' && !item.takesFocus);
    this.chosen.emit(item.key);
  }

  private close(restore: boolean): void {
    const menu = this.menu().nativeElement;
    if (this.open()) menu.hidePopover?.();
    this.open.set(false);
    if (restore) this.opener().nativeElement.focus();
  }

  private menuItems(): HTMLElement[] {
    return [...this.menu().nativeElement.querySelectorAll<HTMLElement>('[role="menuitem"]')];
  }
}
