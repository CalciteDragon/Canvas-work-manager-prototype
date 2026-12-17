import { ChangeDetectionStrategy, Component, input, output, viewChild, type ElementRef } from '@angular/core';
import type { BreadcrumbItem } from '../../../shared/components/breadcrumb/breadcrumb';
import { RouterLink } from '@angular/router';
import { Icon } from '../../../shared/components/icon/icon';

/** §23's shared page breadcrumb and history controls, plus Menu on narrow screens. */
@Component({
  imports: [RouterLink, Icon],
  selector: 'app-top-bar',
  changeDetection: ChangeDetectionStrategy.OnPush,
  styleUrl: './top-bar.scss',
  templateUrl: './top-bar.html',
})
export class TopBar {
  readonly path = input<readonly BreadcrumbItem[]>([{ label: 'Home', link: null }]);
  readonly canGoBack = input(false);
  readonly canGoForward = input(false);
  readonly backRequested = output<void>();
  readonly forwardRequested = output<void>();
  /** Slice 58: `AppShell` offers the Menu only below its phone breakpoint. */
  readonly menuAvailable = input(false);
  /** Whether the drawer the Menu controls is open, for `aria-expanded`. */
  readonly menuOpen = input(false);
  readonly menuRequested = output<void>();

  private readonly menu = viewChild<ElementRef<HTMLButtonElement>>('menu');

  /**
   * Where a dismissed drawer hands focus back. A no-op while the Menu is not rendered, so the
   * shell calls it after the render that creates the button — never synchronously.
   */
  focusMenu(): void {
    this.menu()?.nativeElement.focus();
  }

  /** The Menu button, while rendered: a lift opened from the drawer returns focus here. */
  menuElement(): HTMLElement | null {
    return this.menu()?.nativeElement ?? null;
  }
}
