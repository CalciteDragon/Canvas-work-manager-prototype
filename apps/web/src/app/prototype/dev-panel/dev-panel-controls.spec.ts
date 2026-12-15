import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { afterEach, describe, expect, it } from 'vitest';
import { PrototypeSettings } from '../../core/config/prototype-settings';
import { ThemeService } from '../../core/theme/theme-service';
import { FakeWorkManagerGateway } from '../../core/gateway/testing/fake-gateway';
import { WORK_MANAGER_GATEWAY } from '../../core/gateway/work-manager-gateway';
import { PROTOTYPE_CONTROL } from '../control/prototype-control';
import { FakePrototypeControl, testAgentConnection, testPrototypeState } from '../control/testing/fake-prototype-control';
import { DevPanelControls } from './dev-panel-controls';

/**
 * §71 makes the development panel deliberately disposable, so this is a smoke test: that
 * §46's controls are present with the values the spec names, not an exhaustive pass over
 * every interaction.
 */
const renderFixture = async (control: FakePrototypeControl = new FakePrototypeControl()) => {
  TestBed.configureTestingModule({
    imports: [DevPanelControls],
    providers: [
      provideRouter([]),
      { provide: PROTOTYPE_CONTROL, useValue: control },
      { provide: WORK_MANAGER_GATEWAY, useValue: new FakeWorkManagerGateway() },
    ],
  });
  const fixture: ComponentFixture<DevPanelControls> = TestBed.createComponent(DevPanelControls);
  await fixture.whenStable();
  return fixture;
};

const render = async (control?: FakePrototypeControl) => (await renderFixture(control)).nativeElement as HTMLElement;

const texts = (element: HTMLElement, selector: string) =>
  [...element.querySelectorAll(selector)].map((node) => node.textContent?.trim());

afterEach(() => {
  sessionStorage.clear();
  localStorage.clear();
  TestBed.resetTestingModule();
});

describe('DevPanelControls (§46)', () => {
  // §46's four values. The labels are abbreviated ('1 s' for the spec's "1 second") —
  // the values are what must match, and `prototype-settings.spec.ts` pins those.
  it('offers §46’s four latency presets', async () => {
    expect(texts(await render(), '[data-panel-delay]')).toEqual(['none', '300 ms', '1 s', '3 s']);
  });

  it('offers a failure ladder from never to always', async () => {
    expect(texts(await render(), '[data-panel-failure]')).toEqual(['0%', '25%', '50%', '100%']);
  });

  it('lists every persona the host reported', async () => {
    const element = await render();

    expect(texts(element, '[data-panel-persona]')).toEqual(['🧭 Demo User', '🌱 Alex']);
  });

  it('lists every seed the host reported, plus §76’s reset', async () => {
    const element = await render();

    expect(texts(element, '[data-panel-seed]')).toContain('overdue-chaos');
    expect(element.querySelector('[data-panel-reset]')).not.toBeNull();
  });

  // §47 names six. Four gate features later slices build, and the panel must not imply
  // that turning them changes anything today.
  it('renders all six §47 flags and marks the four that are inert', async () => {
    const element = await render();

    expect([...element.querySelectorAll('[data-panel-flag]')].map((node) => node.getAttribute('data-flag'))).toEqual([
      'gridProjectLayout',
      'nestedProjects',
      'subtasks',
      'manualProgress',
      'aiSummarySections',
      'agentConfirmations',
    ]);
    expect(element.querySelectorAll('[data-panel-flag-inert]')).toHaveLength(4);
  });

  it('writes a flag change into the one central service', async () => {
    const element = await render();
    const settings = TestBed.inject(PrototypeSettings);

    element.querySelector<HTMLInputElement>('[data-flag="nestedProjects"]')?.click();

    expect(settings.flags().nestedProjects).toBe(false);
  });

  // Slice 85.5 (Open question 4 (a)): the layout switch is the canvas's own picker; the panel keeps only the flag.
  it('has no layout switch, keeps the grid flag, and says the switch is on the canvas', async () => {
    const element = await render();

    expect(element.querySelector('[data-panel-layout], [data-layout-no-project], app-project-layout-control')).toBeNull();
    expect(element.querySelector('#dev-panel-layout')).toBeNull();
    expect(element.querySelector('[data-flag="gridProjectLayout"]')).not.toBeNull();
    expect(element.querySelector('[aria-labelledby="dev-panel-failure"] .dev-panel__hint')?.textContent).not.toContain('Layout Mode');
  });

  it('offers the theme and AI provider choices', async () => {
    const element = await render();

    expect(texts(element, '[data-panel-theme]')).toEqual(['dark', 'light']);
    expect(element.querySelector('[data-panel-match-device]')?.textContent?.trim()).toBe('Match device');
    expect(texts(element, '[data-panel-ai]')).toEqual(['mock', 'real']);
  });

  // Slice 78: the real provider fails the digest alone, so the hint must not promise a whole-dashboard error.
  it('says the real provider fails only the Daily Digest, with the reason on the host console', async () => {
    const hint = (await render()).querySelector('[aria-labelledby="dev-panel-ai"] .dev-panel__hint')?.textContent?.replace(/\s+/g, ' ');

    expect(hint).toContain('only the Daily Digest fails');
    expect(hint).toContain('host’s console');
    expect(hint).not.toContain('as a whole');
  });

  it('returns to device theme through the shared service', async () => {
    const fixture = await renderFixture();
    const theme = TestBed.inject(ThemeService);
    theme.set('light');
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-panel-match-device]')?.click();
    expect(localStorage.getItem('cwm.theme')).toBeNull();
    await fixture.whenStable();
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-panel-match-device]')?.getAttribute('aria-pressed')).toBe('true');
  });

  it('captures a §79 note and confirms where it went', async () => {
    const fixture = await renderFixture();
    const element = fixture.nativeElement as HTMLElement;
    const control = TestBed.inject(PROTOTYPE_CONTROL) as FakePrototypeControl;
    const textarea = element.querySelector<HTMLTextAreaElement>('[data-panel-note]')!;

    textarea.value = 'The seed control needs a confirmation step.';
    textarea.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    element.querySelector<HTMLButtonElement>('[data-panel-note-save]')?.click();
    await fixture.whenStable();

    expect(control.notes.at(-1)?.note).toBe('The seed control needs a confirmation step.');
    expect(element.querySelector('[data-panel-note-saved]')).not.toBeNull();
  });
});

describe('DevPanelControls — Agent Connection (§46, §51)', () => {
  it('lists each connection with the bearer token that reaches it', async () => {
    const element = await render(
      new FakePrototypeControl(
        testPrototypeState({
          agentConnections: [
            testAgentConnection(),
            testAgentConnection({ id: 'agent-old' as never, name: 'Retired assistant', token: 'prototype-user-a-revoked', revoked: true }),
          ],
        }),
      ),
    );

    expect(texts(element, '[data-panel-agent] strong')).toEqual(['Claude', 'Retired assistant']);
    expect(texts(element, '[data-panel-agent-token]')).toEqual([
      'prototype-user-a-readwrite',
      'prototype-user-a-revoked',
    ]);
    expect(element.querySelectorAll('[data-panel-agent-copy]')).toHaveLength(2);
  });

  /**
   * The panel is a roster, not a second permission grid: Slice 12 established that no
   * control exists twice, and §53's Settings page owns editing.
   */
  it('offers no way to change a permission from the panel', async () => {
    const element = await render(
      new FakePrototypeControl(testPrototypeState({ agentConnections: [testAgentConnection()] })),
    );

    expect(element.querySelectorAll('[data-agent-permission]')).toHaveLength(0);
    expect(element.querySelectorAll('[data-agent-revoke]')).toHaveLength(0);
  });

  it('says the seed has none rather than showing a control over nothing', async () => {
    const element = await render();

    expect(element.querySelector('[data-panel-agents-empty]')).not.toBeNull();
  });
});
