import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { ThemeService } from './core/theme/theme-service';
import { RouteFocus } from './core/a11y/route-focus';
import { PreloadAllModules, TitleStrategy, provideRouter, withComponentInputBinding, withPreloading } from '@angular/router';
import { DocumentTitle } from './core/shell/document-title';
import { WORK_MANAGER_GATEWAY } from './core/gateway/work-manager-gateway';
import { PrototypeWorkManagerGateway } from './core/gateway/prototype-work-manager-gateway';
import { IDENTITY_PROVIDER } from './core/identity/identity-provider';
import { LIVE_UPDATES } from './core/live/live-updates';
import { PrototypeLiveUpdates } from './core/live/prototype-live-updates';
import { PrototypeIdentityProvider } from './core/identity/prototype-identity-provider';
import { PROTOTYPE_CONTROL } from './prototype/control/prototype-control';
import { PrototypeHttpControl } from './prototype/control/prototype-http-control';
import { routes } from './app.routes';

/**
 * **The local composition root**: with `app.config.hosted.ts` (Slice 87), one of the only two
 * files in the application that name a concrete adapter. §8's boundary is exactly this: every
 * component injects `WORK_MANAGER_GATEWAY` and `IDENTITY_PROVIDER`, and swapping the
 * implementations is a change in a composition root and nowhere else (§10, §18).
 *
 * There is no `if (prototypeMode)` anywhere — the choice is made once, at bootstrap.
 */
export const appConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideAppInitializer(() => { inject(ThemeService); }),
    provideAppInitializer(() => { inject(RouteFocus); }),
    // Lazy routes are fetched once the first navigation settles, so a first click on a lazy route
    // such as Settings does not wait for its chunk (`docs/decisions/2026-11-on-demand-loading-and-prefetch.md`).
    provideRouter(routes, withComponentInputBinding(), withPreloading(PreloadAllModules)),
    // Slice 81 (Q6 (a)): "Todos · Home renovation · Canvas Work Manager". Not an adapter.
    { provide: TitleStrategy, useExisting: DocumentTitle },
    PrototypeIdentityProvider,
    { provide: IDENTITY_PROVIDER, useExisting: PrototypeIdentityProvider },
    PrototypeWorkManagerGateway,
    { provide: WORK_MANAGER_GATEWAY, useExisting: PrototypeWorkManagerGateway },
    // §46's development panel talks to the host's `/prototype/*` routes. A separate port
    // from the work-manager gateway on purpose: it must keep working when that gateway is
    // at 100 % injected failure, or the panel could not turn the failures back off.
    PrototypeHttpControl,
    { provide: PROTOTYPE_CONTROL, useExisting: PrototypeHttpControl },
    // §62's stream. The token's default is inert, so forgetting this line would leave a
    // silently dead app rather than a broken one — `app.spec.ts` asserts it is here.
    PrototypeLiveUpdates,
    { provide: LIVE_UPDATES, useExisting: PrototypeLiveUpdates },
  ],
};
