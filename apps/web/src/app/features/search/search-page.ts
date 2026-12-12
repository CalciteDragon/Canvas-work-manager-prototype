import { ChangeDetectionStrategy, Component } from '@angular/core';
import { UnavailablePage } from '../../shared/components/unavailable-page/unavailable-page';

/**
 * `/search` (§68), a place not built yet: the shared unavailable page says so in plain words and
 * leads Home, and the navigation neither lists it nor marks anything current here (Slice 85.4 RP).
 * §40 has no slice of its own: Slice 21 builds search with the command palette (§41) and puts its
 * sidebar entry back.
 */
@Component({
  selector: 'app-search-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UnavailablePage],
  template: `
    <app-unavailable-page heading="Search" sentence="There is no workspace search yet. Your projects are listed in the sidebar." />
  `,
})
export class SearchPage {}
