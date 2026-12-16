import { ApplicationConfig, inject, provideAppInitializer, provideBrowserGlobalErrorListeners } from '@angular/core';
import { PreloadAllModules, TitleStrategy, provideRouter, withComponentInputBinding, withPreloading } from '@angular/router';
import { RouteFocus } from './core/a11y/route-focus';
import { PROTOTYPE_API_BASE_URL } from './core/config/prototype-config';
import { PrototypeWorkManagerGateway } from './core/gateway/prototype-work-manager-gateway';
import { WORK_MANAGER_GATEWAY } from './core/gateway/work-manager-gateway';
import { IDENTITY_PROVIDER } from './core/identity/identity-provider';
import { LIVE_UPDATES } from './core/live/live-updates';
import { DocumentTitle } from './core/shell/document-title';
import { ThemeService } from './core/theme/theme-service';
import { HostedIdentityProvider } from './hosted/hosted-identity-provider';
import { HostedLiveUpdates } from './hosted/hosted-live-updates';
import { SIGN_IN } from './hosted/sign-in';
import { SIGN_OUT } from './core/identity/sign-out';
import { hostedSignOut } from './hosted/sign-out';
import { withSignInOnUnauthorized } from './hosted/unauthorized-redirect-gateway';
import { hostedRoutes } from './app.routes.hosted';

/**
 * **The hosted composition root** (Slice 87), the second of the two files that name concrete
 * adapters; `app.config.ts` is the first. The hosted build (`ng build --configuration
 * production,hosted`) bootstraps from `main.hosted.ts`, which uses this and `HostedApp`.
 *
 * Same origin as the host, so the API base is relative and the session cookie travels on its
 * own. No `PROTOTYPE_CONTROL`, no development panel and no `/prototype/*` routes.
 */
export const hostedAppConfig: ApplicationConfig = {
  providers: [
    provideBrowserGlobalErrorListeners(),
    provideAppInitializer(() => { inject(ThemeService); }),
    provideAppInitializer(() => { inject(RouteFocus); }),
    provideRouter(hostedRoutes, withComponentInputBinding(), withPreloading(PreloadAllModules)),
    { provide: TitleStrategy, useExisting: DocumentTitle },
    { provide: PROTOTYPE_API_BASE_URL, useValue: '' },
    HostedIdentityProvider,
    { provide: IDENTITY_PROVIDER, useExisting: HostedIdentityProvider },
    PrototypeWorkManagerGateway,
    { provide: SIGN_OUT, useFactory: () => hostedSignOut() },
    { provide: WORK_MANAGER_GATEWAY, useFactory: () => withSignInOnUnauthorized(inject(PrototypeWorkManagerGateway), inject(SIGN_IN)) },
    HostedLiveUpdates,
    { provide: LIVE_UPDATES, useExisting: HostedLiveUpdates },
  ],
};
