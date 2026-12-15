import { ChangeDetectionStrategy, Component } from '@angular/core';
import { UnavailablePage } from '../../shared/components/unavailable-page/unavailable-page';

/**
 * `/calendar` (§68), a place not built yet: the shared unavailable page says so in plain words and
 * leads Home, and the navigation neither lists it nor marks anything current here (Slice 85.4 RP).
 * Slice 18 builds the workspace calendar (§37) and puts its sidebar entry back.
 */
@Component({
  selector: 'app-calendar-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [UnavailablePage],
  template: `
    <app-unavailable-page heading="Calendar" sentence="There is no workspace calendar yet. Each task shows its due date on its project’s page." />
  `,
})
export class CalendarPage {}
