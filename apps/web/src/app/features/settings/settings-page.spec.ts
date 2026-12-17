import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { ThemeService } from '../../core/theme/theme-service';
import { SettingsPage } from './settings-page';
import { SIGN_OUT } from '../../core/identity/sign-out';

afterEach(() => localStorage.clear());

describe('Settings appearance (§22)', () => {
  it('offers explicit light/dark choices and Match device through the shared service', async () => {
    TestBed.configureTestingModule({ imports: [SettingsPage], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(SettingsPage);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLInputElement>('[data-settings-theme="light"]')?.click();
    expect(TestBed.inject(ThemeService).theme()).toBe('light');
    expect(localStorage.getItem('cwm.theme')).toBe('light');
    element.querySelector<HTMLInputElement>('[data-settings-theme="dark"]')?.click();
    expect(TestBed.inject(ThemeService).theme()).toBe('dark');
    expect(localStorage.getItem('cwm.theme')).toBe('dark');
    element.querySelector<HTMLInputElement>('[data-settings-match-device]')?.click();
    expect(localStorage.getItem('cwm.theme')).toBeNull();
    await fixture.whenStable();
    expect(element.querySelector<HTMLInputElement>('[data-settings-match-device]')?.checked).toBe(true);
  });
});

describe('Settings index (Slice 83 R6.2)', () => {
  it('says AI & Agents is where agents are connected', async () => {
    TestBed.configureTestingModule({ imports: [SettingsPage], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(SettingsPage);
    await fixture.whenStable();
    const item = (fixture.nativeElement as HTMLElement).querySelector('[data-settings-agents]')!.closest('li')!;
    expect(fixture.nativeElement.querySelector("[data-settings-profile]")?.getAttribute("href")).toBe("/settings/account");
    expect(item.querySelector('p')?.textContent?.trim()).toBe('Connect agents and choose what each may do.');
  });
});

describe('Settings account (Slice 87)', () => {
  it('has no Sign out where the build has no sign-in (local)', async () => {
    TestBed.configureTestingModule({ imports: [SettingsPage], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(SettingsPage);
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-settings-sign-out]')).toBeNull();
  });

  it('signs out through the build’s sign-out, and says so while it runs', async () => {
    let release!: () => void;
    const calls: string[] = [];
    const signOut = () => {
      calls.push('sign-out');
      return new Promise<void>((resolve) => (release = resolve));
    };
    TestBed.configureTestingModule({ imports: [SettingsPage], providers: [provideRouter([]), { provide: SIGN_OUT, useValue: signOut }] });
    const fixture = TestBed.createComponent(SettingsPage);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    const button = element.querySelector<HTMLButtonElement>('[data-settings-sign-out]')!;
    expect(button.textContent?.trim()).toBe('Sign out');
    expect(element.querySelector('[data-settings-account] legend')?.textContent?.trim()).toBe('Account');
    button.click();
    await fixture.whenStable();
    expect(calls).toEqual(['sign-out']);
    expect(button.disabled).toBe(true);
    expect(button.textContent?.trim()).toBe('Signing out…');
    release();
  });

  it('keeps the person here with a message when signing out fails', async () => {
    const signOut = () => Promise.reject(new Error('offline'));
    TestBed.configureTestingModule({ imports: [SettingsPage], providers: [provideRouter([]), { provide: SIGN_OUT, useValue: signOut }] });
    const fixture = TestBed.createComponent(SettingsPage);
    await fixture.whenStable();
    const element = fixture.nativeElement as HTMLElement;
    element.querySelector<HTMLButtonElement>('[data-settings-sign-out]')!.click();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve));
    await fixture.whenStable();
    expect(element.querySelector('[data-settings-sign-out-error]')?.textContent?.trim()).toBe('Couldn’t sign out. Try again.');
    expect(element.querySelector<HTMLButtonElement>('[data-settings-sign-out]')!.disabled).toBe(false);
  });
});
