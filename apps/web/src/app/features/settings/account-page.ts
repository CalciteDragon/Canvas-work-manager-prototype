import { DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, resource } from '@angular/core';
import { RouterLink } from '@angular/router';
import { IDENTITY_PROVIDER } from '../../core/identity/identity-provider';

/** Read-only profile for the current identity, shared by the local and hosted builds. */
@Component({
  selector: 'app-account-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DatePipe, RouterLink],
  template: `
    <a class="link" routerLink="/settings">Settings</a>
    <h1 tabindex="-1" data-route-focus>Account</h1>
    @if (identity.error()) {
      <p role="alert">Couldn’t load your account.</p>
      <button type="button" class="button" (click)="identity.reload()">Try again</button>
    } @else if (identity.value(); as current) {
      <dl>
        <div><dt>Name</dt><dd>{{ current.user.name }}</dd></div>
        <div><dt>Workspace</dt><dd>{{ current.workspace.name }}</dd></div>
        <div><dt>Role</dt><dd>{{ current.workspace.ownerUserId === current.user.id ? 'Owner' : 'Member' }}</dd></div>
        <div><dt>Account created</dt><dd>{{ current.user.createdAt | date:'longDate' }}</dd></div>
      </dl>
    } @else {
      <p role="status">Loading account…</p>
    }
  `,
  styles: `
    dl {
      max-width: var(--layout-reading-width);
      margin: var(--space-4) 0 0;
    }

    div {
      padding-block: var(--space-3);
      border-block-start: var(--border-hairline) solid var(--color-border);
    }

    dt {
      font-size: var(--font-size-sm);
      color: var(--color-text-muted);
    }

    dd {
      margin: var(--space-1) 0 0;
      overflow-wrap: anywhere;
    }
  `,
})
export class AccountPage {
  private readonly provider = inject(IDENTITY_PROVIDER);
  protected readonly identity = resource({ loader: () => this.provider.getCurrentIdentity() });
}
