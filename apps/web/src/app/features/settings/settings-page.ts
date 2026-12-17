import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { SIGN_OUT } from '../../core/identity/sign-out';
import { ThemeService } from '../../core/theme/theme-service';

/**
 * §68's `/settings`: entry to Account, agent permissions and workspace-wide archived projects. Where the
 * build has sign-in (Slice 87's hosted build), an Account group offers Sign out.
 */
@Component({
  selector: 'app-settings-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <h1 tabindex="-1" data-route-focus>Settings</h1>
    <ul class="settings__sections">
      <li>
        <a class="link" data-settings-profile routerLink="/settings/account">Account</a>
        <p>View your profile and workspace details.</p>
      </li>
      <li>
        <a class="link" data-settings-agents routerLink="/settings/agents">AI &amp; Agents</a>
        <p>Connect agents and choose what each may do.</p>
      </li>
      <li>
        <a class="link" data-settings-archived-projects routerLink="/settings/archived-projects">Archived projects</a>
        <p>Find and restore archived projects across this workspace.</p>
      </li>
    </ul>
    <fieldset class="settings__appearance">
      <legend class="control-label">Appearance</legend>
      <label class="settings__choice"><input class="radio" type="radio" name="appearance" data-settings-match-device [checked]="theme.followsDevice()" (change)="theme.matchDevice()" /> Match device</label>
      <label class="settings__choice"><input class="radio" type="radio" name="appearance" data-settings-theme="dark" [checked]="!theme.followsDevice() && theme.theme() === 'dark'" (change)="theme.set('dark')" /> Dark</label>
      <label class="settings__choice"><input class="radio" type="radio" name="appearance" data-settings-theme="light" [checked]="!theme.followsDevice() && theme.theme() === 'light'" (change)="theme.set('light')" /> Light</label>
    </fieldset>
    @if (signOut) {
      <fieldset class="settings__account" data-settings-account>
        <legend class="control-label">Account</legend>
        <p>Sign out of this workspace in this browser. Your connected agents keep working.</p>
        <button type="button" class="button" data-settings-sign-out [disabled]="signingOut()" (click)="leave()">
          {{ signingOut() ? 'Signing out…' : 'Sign out' }}
        </button>
        <p class="field-status" role="status" data-settings-sign-out-error>{{ signOutFailed() ? 'Couldn’t sign out. Try again.' : '' }}</p>
      </fieldset>
    }
  `,
  styles: `
    .settings__sections {
      margin: var(--space-4) 0 0;
      padding: 0;
      list-style: none;
      max-width: var(--layout-reading-width);
    }

    .settings__sections p {
      margin: var(--space-1) 0 0;
      color: var(--color-text-muted);
      font-size: var(--font-size-sm);
    }

    .settings__sections li + li { margin-top: var(--space-4); }

    .settings__appearance {
      display: grid;
      justify-items: start;
      gap: var(--space-1);
      margin: var(--space-5) 0 0;
      padding: 0;
      border: 0;
    }

    .settings__account {
      display: grid;
      justify-items: start;
      gap: var(--space-2);
      margin: var(--space-5) 0 0;
      padding: 0;
      border: 0;
      max-width: var(--layout-reading-width);
    }

    .settings__account p {
      margin: 0;
      color: var(--color-text-muted);
      font-size: var(--font-size-sm);
    }

    .settings__choice {
      display: inline-flex;
      align-items: center;
      gap: var(--space-2);
    }
  `,
})
export class SettingsPage {
  protected readonly theme = inject(ThemeService);
  protected readonly signOut = inject(SIGN_OUT);
  protected readonly signingOut = signal(false);
  protected readonly signOutFailed = signal(false);

  protected async leave(): Promise<void> {
    if (this.signOut === null || this.signingOut()) return;
    this.signingOut.set(true);
    this.signOutFailed.set(false);
    try {
      await this.signOut();
    } catch {
      this.signingOut.set(false);
      this.signOutFailed.set(true);
    }
  }
}
