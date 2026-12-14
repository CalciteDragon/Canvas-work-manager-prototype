import { ChangeDetectionStrategy, Component, effect, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { ThemeService } from '../../core/theme/theme-service';
import { PinnedFailures } from '../../shared/feedback/pinned-failures';
import { buildDesignLabExport, type DesignLabExport } from './design-lab-export';
import { DesignLabStore } from './design-lab-store';
import { DESIGN_LAB_TOKENS, type DesignLabToken } from './design-lab-tokens';
import { LivePanels } from './panels/live-panels';
import { PrimitivePanels } from './panels/primitive-panels';
import { PlanePanels } from './panels/plane-panels';
import { ControlPanels } from './panels/control-panels';
import { ContainerLayoutLab } from './container-layout/container-layout-lab';

/**
 * §22 and §67's Design Lab, at `/prototype/design`: a control rail that writes live tokens,
 * beside a catalogue of what they change. Below 48rem (Slice 85.4 RL) the two stack, the rail first and not sticky,
 * and the rail's header offers Go to specimens.
 *
 * **One deviation from §22's wording, stated plainly:** §22 frames the Design Lab as a third
 * *theme* alongside Dark and Light. It is built as a route with live knobs instead, because
 * §67 defines it as a route and because a knob that only applied inside its own theme could
 * not answer "what does this accent look like on the dashboard".
 *
 * The page injects **no gateway**. Every panel is presentational and every fixture is a
 * plain contract object, which `design-lab-page.spec.ts` proves by providing no gateway
 * token at all.
 *
 * The page provides its own `PinnedFailures`, which no slot draws: a failing specimen scrolled
 * out of view is a specimen, not a failure to pin over the Lab (Slice 78).
 */
@Component({
  selector: 'app-design-lab-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, LivePanels, ContainerLayoutLab, PrimitivePanels, ControlPanels, PlanePanels],
  providers: [PinnedFailures],
  templateUrl: './design-lab-page.html',
  styleUrl: './design-lab-page.scss',
})
export class DesignLabPage {
  protected readonly store = inject(DesignLabStore);
  protected readonly tokens = DESIGN_LAB_TOKENS;
  private readonly theme = inject(ThemeService);

  /** The last export, or `null` before the button has been pressed. */
  private readonly exportState = signal<DesignLabExport | null>(null);
  private readonly copiedState = signal(false);
  protected readonly exported = this.exportState.asReadonly();
  protected readonly copied = this.copiedState.asReadonly();

  constructor() {
    // The two themes declare different accents and sidebar widths, so an untouched control
    // must re-read the stylesheet when the theme moves — otherwise the rail sits there
    // showing the other theme's accent.
    effect(() => {
      this.theme.theme();
      this.store.rereadStylesheet();
      // An export names the theme it was captured in, so it stops being true here too.
      this.exportState.set(null);
    });
  }

  /**
   * Go to specimens (Slice 85.4 RL): below 48rem the rail comes first, so this moves the reader to the catalogue and
   * focus with them. The link is `routerLink="." fragment=…`, so its `href` is this route with the fragment for a new
   * tab or a copied link (a bare `#fragment` resolves against the app's `<base href="/">`, the root). A plain click
   * moves within the page, so the default is prevented here; `RouterLink` then records the fragment in the URL.
   * jsdom has no `scrollIntoView`, hence the optional call.
   */
  protected goToSpecimens(event: Event, catalogue: HTMLElement): void {
    event.preventDefault();
    catalogue.scrollIntoView?.({ block: 'start' });
    catalogue.focus({ preventScroll: true });
  }

  protected onReset(): void {
    this.store.reset();
    this.exportState.set(null);
  }

  protected onInput(token: DesignLabToken, event: Event): void {
    this.store.write(token, (event.target as HTMLInputElement).value);
    // A block that no longer describes the knobs beside it is worse than no block: it is
    // the one thing a reader would paste without re-checking.
    this.exportState.set(null);
  }

  protected onSolidPlanes(event: Event): void {
    this.store.setSolidPlanes((event.target as HTMLInputElement).checked);
    this.exportState.set(null);
  }

  protected onReducedMotion(event: Event): void {
    this.store.setReducedMotion((event.target as HTMLInputElement).checked);
    this.exportState.set(null);
  }

  /**
   * Copies the knobs out as SCSS, and **also renders them into a textarea**. The clipboard
   * is not guaranteed: it needs a secure context and a permission the browser can refuse,
   * and `navigator.clipboard` is simply absent under jsdom. Showing the text is what makes
   * the button work everywhere; the copy is the convenience on top.
   */
  protected async onExport(): Promise<void> {
    this.exportState.set(buildDesignLabExport(this.theme.theme()));
    try {
      await navigator.clipboard.writeText(this.exportState()!.css);
      this.copiedState.set(true);
    } catch {
      this.copiedState.set(false);
    }
  }
}
