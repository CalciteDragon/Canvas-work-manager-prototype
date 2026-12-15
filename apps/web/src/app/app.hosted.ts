import { ChangeDetectionStrategy, Component } from '@angular/core';
import { AppShell } from './core/shell/app-shell';

/**
 * The hosted bootstrap component (Slice 87): §23's shell alone. The local `App` also mounts
 * §46's development panel; the hosted app has none, because its seed, reset and clock controls
 * would act on someone's real workspace and the host serves no `/prototype/*` rig routes.
 */
@Component({
  imports: [AppShell],
  changeDetection: ChangeDetectionStrategy.OnPush,
  selector: 'app-root',
  template: `<app-shell />`,
})
export class HostedApp {}
