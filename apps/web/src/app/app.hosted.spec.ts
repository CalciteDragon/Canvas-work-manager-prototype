import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { describe, expect, it } from 'vitest';
import { hostedAppConfig } from './app.config.hosted';
import { HostedApp } from './app.hosted';
import { PROTOTYPE_API_BASE_URL } from './core/config/prototype-config';
import { IDENTITY_PROVIDER } from './core/identity/identity-provider';
import { LIVE_UPDATES } from './core/live/live-updates';
import { HostedIdentityProvider } from './hosted/hosted-identity-provider';
import { HostedLiveUpdates } from './hosted/hosted-live-updates';
import { PROTOTYPE_CONTROL } from './prototype/control/prototype-control';
import { shellTestProviders } from './core/gateway/testing/shell-test-providers';

describe('hostedAppConfig (Slice 87)', () => {
  it('wires the hosted identity and live updates on a relative, same-origin base', () => {
    TestBed.configureTestingModule({ providers: hostedAppConfig.providers });
    expect(TestBed.inject(IDENTITY_PROVIDER)).toBeInstanceOf(HostedIdentityProvider);
    expect(TestBed.inject(LIVE_UPDATES)).toBeInstanceOf(HostedLiveUpdates);
    expect(TestBed.inject(PROTOTYPE_API_BASE_URL)).toBe('');
  });

  it('provides no development-panel control and no /prototype routes', () => {
    TestBed.configureTestingModule({ providers: hostedAppConfig.providers });
    expect(TestBed.inject(PROTOTYPE_CONTROL, null)).toBeNull();
    const paths = TestBed.inject(Router).config.map(({ path }) => path);
    expect(paths.some((path) => path?.startsWith('prototype/'))).toBe(false);
    expect(paths).toContain('settings/agents');
    expect(paths).toContain('settings/account');
  });

  it('mounts the shell and no development panel', async () => {
    TestBed.configureTestingModule({ imports: [HostedApp], providers: shellTestProviders() });
    const fixture = TestBed.createComponent(HostedApp);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    expect(element.querySelector('app-shell')).not.toBeNull();
    expect(element.querySelector('app-dev-panel')).toBeNull();
  });
});
