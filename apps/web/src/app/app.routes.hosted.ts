import type { Routes } from '@angular/router';
import { routes } from './app.routes';

/** The local routes without the prototype tools (`/prototype/design`, `/prototype/state`): Slice 87. */
export const hostedRoutes: Routes = routes.filter(({ path }) => path === undefined || !path.startsWith('prototype/'));
