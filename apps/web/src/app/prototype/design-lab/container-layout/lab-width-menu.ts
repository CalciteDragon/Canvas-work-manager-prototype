import { ChangeDetectionStrategy, Component, ElementRef, computed, input, output, viewChild } from '@angular/core';
import type { ProjectLayoutMode, SectionColumnSpan } from '@cwm/contracts';
import { Icon } from '../../../shared/components/icon/icon';
import { menuKeys } from '../../../shared/lifts/menu-keys';

let nextId = 0;

/**
 * Slice 85.5 step 2 (design review round 1's decision, WCAG 2.5.7): the Section menu's **Width** submenu as a Design
 * Lab specimen, held open. Its items are `menuitemradio`s with the current width checked: in grid "4 of 12", "6 of 12",
 * "8 of 12" and "Full width"; in flow the same stops named as fractions of the canvas. Offered on every pointer, it
 * writes through the same path as a resize commit. Move up and Move down sit above it (the menu's single-pointer move).
 * Arrow keys rove each menu; Right opens into the submenu, Left and Escape come back. Step 4 builds it into
 * `section-tools-menu.ts`.
 */
@Component({
  selector: 'app-lab-width-menu',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Icon],
  template: `
    <div class="menus">
      <div #main class="lift lift--contained menu" role="menu" [attr.aria-label]="name() + ' tools'" (keydown)="mainKeys($event)">
        <button type="button" role="menuitem" class="menu__item" tabindex="0" data-lab-menu-item="move-up" (click)="move.emit(-1)">Move up</button>
        <button type="button" role="menuitem" class="menu__item" tabindex="-1" data-lab-menu-item="move-down" (click)="move.emit(1)">Move down</button>
        <button type="button" role="menuitem" class="menu__item menu__item--parent" tabindex="-1" data-lab-menu-item="width"
          aria-haspopup="menu" aria-expanded="true" [attr.aria-controls]="submenuId" (click)="enterSubmenu()">
          Width <span class="menu__value">{{ current() }}</span><app-icon class="menu__chevron" name="chevron" />
        </button>
        <button type="button" role="menuitem" class="menu__item" tabindex="-1">Collapse</button>
        <button type="button" role="menuitem" class="menu__item" tabindex="-1">Rename</button>
      </div>
      <div #sub class="lift lift--contained menu submenu" role="menu" [id]="submenuId" aria-label="Width" (keydown)="subKeys($event)">
        @for (option of options(); track option.span) {
          <button type="button" role="menuitemradio" class="menu__item" tabindex="-1" [attr.data-lab-width]="option.span"
            [attr.aria-checked]="option.span === span()" (click)="width.emit(option.span)">
            <span class="menu__check"><app-icon name="check" /></span>{{ option.label }}
          </button>
        }
      </div>
    </div>
  `,
  styleUrl: './lab-width-menu.scss',
})
export class LabWidthMenu {
  readonly name = input.required<string>();
  readonly mode = input.required<ProjectLayoutMode>();
  readonly span = input.required<SectionColumnSpan>();
  readonly width = output<SectionColumnSpan>();
  readonly move = output<-1 | 1>();
  protected readonly submenuId = `lab-width-submenu-${nextId++}`;
  private readonly main = viewChild.required<ElementRef<HTMLElement>>('main');
  private readonly sub = viewChild.required<ElementRef<HTMLElement>>('sub');

  protected readonly options = computed(() => this.mode() === 'grid'
    ? [{ span: 4, label: '4 of 12' }, { span: 6, label: '6 of 12' }, { span: 8, label: '8 of 12' }, { span: 12, label: 'Full width' }] as const
    : [{ span: 4, label: 'One third' }, { span: 6, label: 'Half' }, { span: 8, label: 'Two thirds' }, { span: 12, label: 'Full width' }] as const);
  protected readonly current = computed(() => this.options().find((option) => option.span === this.span())?.label ?? '');

  private items(menu: ElementRef<HTMLElement>): HTMLElement[] {
    return [...menu.nativeElement.querySelectorAll<HTMLElement>('[role^="menuitem"]')];
  }

  protected enterSubmenu(): void {
    const items = this.items(this.sub());
    (items.find((item) => item.getAttribute('aria-checked') === 'true') ?? items[0])?.focus();
  }

  protected mainKeys(event: KeyboardEvent): void {
    if (event.key === 'ArrowRight' && (event.target as HTMLElement).dataset['labMenuItem'] === 'width') {
      event.preventDefault();
      this.enterSubmenu();
      return;
    }
    menuKeys(event, this.items(this.main()), () => undefined);
  }

  protected subKeys(event: KeyboardEvent): void {
    event.stopPropagation();
    if (event.key === 'ArrowLeft' || event.key === 'Escape') {
      event.preventDefault();
      this.main().nativeElement.querySelector<HTMLElement>('[data-lab-menu-item="width"]')?.focus();
      return;
    }
    menuKeys(event, this.items(this.sub()), () => undefined);
  }
}
