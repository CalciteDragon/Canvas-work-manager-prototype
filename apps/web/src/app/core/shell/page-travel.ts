import { DOCUMENT } from '@angular/common';
import { DestroyRef, Injectable, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationStart, Router } from '@angular/router';

/** In-app history controls use native back/forward, never a second router stack. */
@Injectable()
export class PageTravel {
  private readonly view = inject(DOCUMENT).defaultView;
  private readonly router = inject(Router);
  private readonly state = signal({ back: false, forward: false });
  readonly directions = this.state.asReadonly();

  constructor() {
    const view = this.view;
    if (view === null) return;
    const native = view.navigation;
    if (native !== undefined) {
      const sync = () => this.state.set({ back: native.canGoBack, forward: native.canGoForward });
      native.addEventListener('currententrychange', sync);
      inject(DestroyRef).onDestroy(() => native.removeEventListener('currententrychange', sync));
      sync();
      return;
    }

    // Older browsers don't expose directions. Mark the entries this shell visits, preserving
    // Angular's state. A newly opened app intentionally does not step into an unrelated site.
    const history = view.history;
    const indexOf = (state: unknown): number | null => {
      if (!state || typeof state !== 'object') return null;
      const index = (state as { canvasRouteIndex?: unknown }).canvasRouteIndex;
      return typeof index === 'number' ? index : null;
    };
    let index = indexOf(history.state) ?? 0;
    let last = index;
    let first = !this.router.navigated;
    let restored: number | null = null;
    let fromHistory = false;
    const sync = () => {
      history.replaceState({ ...(history.state as object | null), canvasRouteIndex: index }, '');
      this.state.set({ back: index > 0, forward: index < last });
    };
    sync();
    this.router.events.pipe(takeUntilDestroyed()).subscribe((event) => {
      if (event instanceof NavigationStart) {
        restored = indexOf(event.restoredState);
        fromHistory = event.navigationTrigger === 'popstate';
      } else if (event instanceof NavigationEnd) {
        const extras = this.router.currentNavigation()?.extras;
        if (fromHistory) index = restored ?? 0;
        else if (!first && !extras?.replaceUrl && !extras?.skipLocationChange) last = ++index;
        first = false;
        sync();
      }
    });
  }

  back(): void { if (this.state().back) this.view?.history.back(); }
  forward(): void { if (this.state().forward) this.view?.history.forward(); }
}
