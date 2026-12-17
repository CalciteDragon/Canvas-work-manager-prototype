import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { TopBar } from './top-bar';

const render = async () => {
  TestBed.configureTestingModule({ imports: [TopBar], providers: [provideRouter([])] });
  const fixture: ComponentFixture<TopBar> = TestBed.createComponent(TopBar);
  await fixture.whenStable();
  return fixture;
};

afterEach(() => {
  document.documentElement.removeAttribute('data-theme');
  localStorage.clear();
});

describe('TopBar', () => {
  it('renders linked ancestors plus the current place, without account shortcuts', async () => {
    const fixture = await render();
    fixture.componentRef.setInput('path', [{ label: 'Settings', link: '/settings' }, { label: 'Account', link: null }]);
    await fixture.whenStable();
    const element: HTMLElement = fixture.nativeElement;
    expect(element.querySelector('[data-top-path] a')?.getAttribute('href')).toBe('/settings');
    expect(element.querySelector('[data-top-path] [aria-current]')?.textContent?.trim()).toBe('Account');
    expect(element.querySelector('[data-account-link], [data-top-settings]')).toBeNull();
  });

  it('reports history button presses only when a destination exists', async () => {
    const fixture = await render();
    const calls: string[] = [];
    fixture.componentInstance.backRequested.subscribe(() => calls.push('back'));
    fixture.componentInstance.forwardRequested.subscribe(() => calls.push('forward'));
    const element: HTMLElement = fixture.nativeElement;
    const back = element.querySelector<HTMLButtonElement>('[data-page-back]')!;
    const forward = element.querySelector<HTMLButtonElement>('[data-page-forward]')!;
    back.click(); forward.click();
    expect(calls).toEqual([]);
    fixture.componentRef.setInput('canGoBack', true);
    fixture.componentRef.setInput('canGoForward', true);
    await fixture.whenStable();
    back.click(); forward.click();
    expect(calls).toEqual(['back', 'forward']);
  });
});

// Slice 58: at phone width the shell hands its navigation to a drawer, and the Menu that opens
// it lives here. The top bar only renders it and reports activation; `AppShell` owns the state.
describe('TopBar — the phone Menu (Slice 58)', () => {
  const renderMenu = async (inputs: { menuAvailable?: boolean; menuOpen?: boolean } = {}) => {
    TestBed.configureTestingModule({ imports: [TopBar], providers: [provideRouter([])] });
    const fixture: ComponentFixture<TopBar> = TestBed.createComponent(TopBar);
    if (inputs.menuAvailable !== undefined) fixture.componentRef.setInput('menuAvailable', inputs.menuAvailable);
    if (inputs.menuOpen !== undefined) fixture.componentRef.setInput('menuOpen', inputs.menuOpen);
    const requested: void[] = [];
    fixture.componentInstance.menuRequested.subscribe(() => requested.push(undefined));
    await fixture.whenStable();
    return { fixture, element: fixture.nativeElement as HTMLElement, requested };
  };

  it('offers no Menu unless the shell makes one available', async () => {
    const { element } = await renderMenu();

    expect(element.querySelector('[data-shell-menu]')).toBeNull();
  });

  it('names the drawer it controls, reflects its state, and reports activation', async () => {
    const { fixture, element, requested } = await renderMenu({ menuAvailable: true, menuOpen: false });
    const menu = element.querySelector<HTMLButtonElement>('[data-shell-menu]');

    expect(menu?.tagName).toBe('BUTTON');
    expect(menu?.textContent?.trim()).toBe('Menu');
    expect(menu?.getAttribute('aria-controls')).toBe('shell-navigation');
    expect(menu?.getAttribute('aria-expanded')).toBe('false');

    menu?.click();
    expect(requested).toHaveLength(1);

    fixture.componentRef.setInput('menuOpen', true);
    await fixture.whenStable();
    expect(element.querySelector('[data-shell-menu]')?.getAttribute('aria-expanded')).toBe('true');
  });

  // Slice 85.1 R9 (C85-L6-030): below 22rem the bar shows the short "Canvas" rather than cutting the
  // name; the full name stays the one the accessibility tree reads.
  it('offers the short product name for narrow screens and keeps the full name accessible', async () => {
    const { nativeElement: element } = await render();
    const product = element.querySelector('[data-product-name]')!;
    const full = product.querySelector('.product__full');
    const short = product.querySelector('.product__short');
    expect(full?.textContent?.trim()).toBe('Calva Manager');
    expect(full?.getAttribute('aria-hidden')).toBe('true');
    expect(short?.textContent?.trim()).toBe('Calva');
    expect(short?.getAttribute('aria-hidden')).toBe('true');
    expect(product.querySelector('.visually-hidden')?.textContent?.trim()).toBe('Calva Manager');
  });
});
