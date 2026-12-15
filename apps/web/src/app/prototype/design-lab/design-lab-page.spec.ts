import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { RouterTestingHarness } from '@angular/router/testing';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PinnedFailures } from '../../shared/feedback/pinned-failures';
import { DesignLabPage } from './design-lab-page';
import { DESIGN_LAB_TOKENS } from './design-lab-tokens';

/**
 * The boundary test. `WORK_MANAGER_GATEWAY` is deliberately **not provided**: if anything
 * in the catalogue reaches for it, DI throws and this fails — a stronger claim than a
 * gateway that rejects every call. `provideRouter([])` is not a gateway; the sidebar panel
 * renders `RouterLink`, which injects `Router` and `ActivatedRoute`.
 */
const render = async () => {
  TestBed.configureTestingModule({ imports: [DesignLabPage], providers: [provideRouter([])] });
  const fixture = TestBed.createComponent(DesignLabPage);
  fixture.detectChanges();
  await fixture.whenStable();
  fixture.detectChanges();
  return { fixture, element: fixture.nativeElement as HTMLElement };
};

afterEach(() => {
  for (const token of DESIGN_LAB_TOKENS) document.documentElement.style.removeProperty(token.property);
  for (const plane of ['ground', 'pane', 'sheet', 'lift']) {
    document.documentElement.style.removeProperty(`--plane-${plane}-background`);
    document.documentElement.style.removeProperty(`--plane-${plane}-filter`);
  }
  document.documentElement.style.removeProperty('--motion-duration-cap');
  document.documentElement.style.removeProperty('--lab-sheet-filter');
});

describe('DesignLabPage (§22, §67)', () => {
  it('keeps its failing specimens out of the shell’s pinned-failure slot (Slice 78, §24)', async () => {
    const { fixture } = await render();
    const root = TestBed.inject(PinnedFailures);
    const lab = fixture.debugElement.injector.get(PinnedFailures);

    expect(lab).not.toBe(root);
    expect(fixture.nativeElement.querySelector('[data-panel="task-row"] [data-task-error]')).not.toBeNull();
  });

  it('renders every catalogue panel with no gateway provided', async () => {
    const { element } = await render();

    const panels = [...element.querySelectorAll('[data-panel]')].map((panel) =>
      panel.getAttribute('data-panel'),
    );
    expect(panels).toEqual([
      'task-row',
      'section-frame',
      'section-states',
      'widget-frame',
      'navigation',
      'breadcrumb',
      'drawer',
      'activity',
      'container-layout',
      'buttons',
      'inputs',
      'field-status',
      'object-rows',
      'cards',
      'project-cards',
      'menus',
      'state-messages',
      'controls',
      'planes',
    ]);
    // The real components, not a screenshot of them.
    expect(element.querySelector('app-task-row')).not.toBeNull();
    expect(element.querySelector('app-project-section-frame')).not.toBeNull();
    expect(element.querySelector('app-dashboard-widget-frame')).not.toBeNull();
    expect(element.querySelector('app-sidebar')).not.toBeNull();
    expect(element.querySelector('app-task-detail-drawer')).not.toBeNull();
    expect(element.querySelector('app-activity-feed')).not.toBeNull();
  });

  it('offers §22’s controls and the Depth plane and motion controls', async () => {
    const { element } = await render();

    expect([...element.querySelectorAll('[data-design-lab-control]')].map((control) =>
      control.getAttribute('data-design-lab-control'),
    )).toEqual(['radius', 'spacing', 'surfaceContrast', 'accent', 'fontScale', 'elevation', 'sidebarWidth', 'canvasChromeRestOpacity',
      'paneTint', 'paneAlpha', 'paneBlur', 'sheetTint', 'sheetAlpha', 'sheetBlur',
      'liftTint', 'liftAlpha', 'liftBlur', 'groundArtStrength', 'motionScale']);
  });

  // §77: the catalogue distinguishes adopted primitives from representative feature markup.
  it('labels controls and object rows as shared and the other primitives as not yet', async () => {
    const { element } = await render();

    const badge = (name: string) => element.querySelector(`[data-panel="${name}"] .panel__badge`)?.textContent ?? '';
    for (const name of ['buttons', 'inputs', 'controls', 'object-rows', 'state-messages']) {
      expect(badge(name), name).toContain('shared');
      expect(badge(name), name).not.toContain('not yet');
    }
    expect(element.querySelector('[data-panel="buttons"] button.button.button--primary')).not.toBeNull();
    expect(element.querySelector('[data-panel="inputs"] input.field')).not.toBeNull();
    expect(element.querySelector('[data-panel="inputs"] select.select')).not.toBeNull();
    expect(element.querySelector('.lab-button, .lab-input')).toBeNull();
    for (const name of ['cards', 'project-cards', 'menus']) {
      expect(badge(name), name).toContain('not yet a shared component');
    }
    for (const panel of element.querySelectorAll('[data-panel-kind="live"]')) {
      expect(panel.querySelector('.panel__badge')?.textContent).toContain('live component');
    }
  });

  // Slice 78: the state specimens are the shared FailureMessage and `.state-message` pattern.
  it('shows loading and failure specimens through the shared state message, reasons under Details', async () => {
    const { element } = await render();

    const panel = element.querySelector<HTMLElement>('[data-panel="state-messages"]')!;
    const loading = panel.querySelector<HTMLElement>('.state-message--loading')!;
    expect(loading.getAttribute('aria-busy')).toBe('true');
    expect(loading.textContent).toContain('Loading projects…');
    const failures = [...panel.querySelectorAll<HTMLElement>('app-failure-message:not([data-lab-digest-failure])')];
    expect(failures.map(failure => failure.classList.contains('state-message--inline') ? 'inline' : 'region')).toEqual(['region', 'region', 'inline']);
    // The digest's failure has no reason to show: none crosses the wire.
    const digest = panel.querySelector<HTMLElement>('[data-lab-digest-failure]')!;
    expect(digest.querySelector('[data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t write today’s digest.');
    expect(digest.querySelector('[data-recovery="try-again"]')).not.toBeNull();
    expect(digest.querySelector('details')).toBeNull();
    for (const failure of failures) {
      const sentence = failure.querySelector<HTMLElement>('[data-failure-sentence]')!;
      const details = failure.querySelector<HTMLDetailsElement>('details')!;
      expect(details.open).toBe(false);
      expect(sentence.textContent).not.toContain(details.querySelector('p')!.textContent!);
    }
    expect(failures[1]!.querySelector('[data-failure-sentence]')!.getAttribute('role')).toBe('status');
    expect(panel.querySelector('.lab-state--error')).toBeNull();
    expect(panel.querySelector('.lab-state')).toBeNull();

    const stub = element.querySelector<HTMLElement>('[data-panel="section-states"] [data-stub-state="error"]')!;
    expect(stub.querySelector('app-failure-message [data-failure-sentence]')?.textContent?.trim()).toBe('Couldn’t load this section.');
    expect(stub.querySelector('details')?.textContent).toContain('the prototype host is not running');
  });

  // Slice 79 (§21, §23, §31): the empty and archived variants, the shared restore choice inside the banner specimen.
  it('shows the empty and archived specimens, the archived one with the shared restore choice', async () => {
    const { element } = await render();

    const panel = element.querySelector<HTMLElement>('[data-panel="state-messages"]')!;
    const empties = [...panel.querySelectorAll<HTMLElement>('.state-message.state-message--empty')];
    expect(empties.map((empty) => empty.querySelector('.state-message__sentence')?.textContent?.trim())).toEqual([
      'No projects yet.',
      'No projects yet.',
    ]);
    // A sentence alone, and a sentence with its one action.
    expect(empties[0]!.querySelector('button, a')).toBeNull();
    expect(empties[1]!.querySelector('button')?.textContent?.trim()).toBe('New project');

    const archived = panel.querySelector<HTMLElement>('.state-message.state-message--archived')!;
    expect(archived.querySelector('.state-message__sentence')?.textContent?.trim()).toBe('“Legacy attic” is archived.');
    const choice = archived.querySelector<HTMLElement>('app-restore-status-choice')!;
    expect(choice.querySelector('select')?.value).toBe('active');
    expect(choice.querySelector('button')?.getAttribute('aria-label')).toBe('Restore Legacy attic');
  });

  // Slice 85.2 F2: the choice group's specimen, one joined control whose pressed segment carries the check.
  it('shows the F2 choice group with its pressed segment checked', async () => {
    const { element } = await render();

    const group = element.querySelector<HTMLElement>('[data-panel="controls"] .choice-group[role="group"]')!;
    expect(group).not.toBeNull();
    const buttons = [...group.querySelectorAll<HTMLButtonElement>('button')];
    expect(buttons.map((button) => button.textContent?.trim())).toEqual(['Tasks done', 'Estimate points', 'Percentage']);
    expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual(['true', 'false', 'false']);
    expect(buttons.map((button) => button.querySelector('app-icon') !== null)).toEqual([true, false, false]);
  });

  it('shows the header count beside a short and a truncating name (Slice 79, L4-023)', async () => {
    const { element } = await render();

    const panel = element.querySelector<HTMLElement>('[data-panel="section-frame"]')!;
    const counted = [...panel.querySelectorAll<HTMLElement>('app-project-section-frame')]
      .filter((frame) => frame.querySelector('[data-section-summary]') !== null);
    expect(counted.map((frame) => [
      frame.querySelector('[data-section-title]')?.textContent?.trim(),
      frame.querySelector('[data-section-summary]')?.textContent?.trim(),
    ])).toEqual([
      ['Launch checklist', '12 tasks'],
      ['Everything the venue, the caterer and the AV crew still need from us', '1 task'],
    ]);
  });

  it('writes a moved control through to the document element', async () => {
    const { fixture, element } = await render();

    const radius = element.querySelector<HTMLInputElement>('#design-lab-radius')!;
    radius.value = '1.6';
    radius.dispatchEvent(new Event('input'));
    await fixture.whenStable();

    expect(document.documentElement.style.getPropertyValue('--knob-radius-scale')).toBe('1.6');

    element.querySelector<HTMLElement>('[data-design-lab-reset]')!.click();
    await fixture.whenStable();
    expect(document.documentElement.style.getPropertyValue('--knob-radius-scale')).toBe('');
  });

  it('previews solid planes and reduced motion, and resets both checked states', async () => {
    const { fixture, element } = await render();
    for (const id of ['solid-planes', 'reduced-motion']) {
      const input = element.querySelector<HTMLInputElement>(`#design-lab-${id}`)!;
      input.checked = true;
      input.dispatchEvent(new Event('change'));
    }
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.documentElement.style.getPropertyValue('--plane-pane-filter')).toBe('none');
    expect(document.documentElement.style.getPropertyValue('--motion-duration-cap')).toBe('80ms');
    element.querySelector<HTMLElement>('[data-design-lab-reset]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector<HTMLInputElement>('#design-lab-solid-planes')!.checked).toBe(false);
    expect(element.querySelector<HTMLInputElement>('#design-lab-reduced-motion')!.checked).toBe(false);
    expect(document.documentElement.style.getPropertyValue('--motion-duration-cap')).toBe('');
  });

  /**
   * The export's *values* cannot be asserted here: jsdom loads no stylesheet, so every
   * measurement comes back unresolved and the block is mostly empty. What this proves is
   * the part jsdom can see — the button copies a block that names the theme and both
   * targets in `_tokens.scss`, says so when the measurements are partial, and shows the
   * text whether or not the clipboard exists.
   */
  it('exports a block naming the theme, and shows it when the clipboard is unavailable', async () => {
    const { fixture, element } = await render();

    element.querySelector<HTMLElement>('[data-design-lab-export]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();

    const output = element.querySelector<HTMLTextAreaElement>('[data-design-lab-export-output] textarea')!;
    expect(output.value).toContain('captured in the dark theme');
    expect(output.value).toContain(':root {');
    expect(output.value).toContain('_tokens.scss');
    // No stylesheet under jsdom, so the block says it is incomplete rather than pretending
    // — and it is genuinely empty, which is why no value is asserted above.
    expect(element.querySelector('[data-design-lab-export-partial]')).not.toBeNull();
    // The knob values themselves are never exported: 1 has to keep meaning "as written".
    expect(output.value).not.toContain('--knob-radius-scale:');
  });

  it('drops a stale export as soon as a control moves', async () => {
    const { fixture, element } = await render();

    element.querySelector<HTMLElement>('[data-design-lab-export]')!.click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(element.querySelector('[data-design-lab-export-output]')).not.toBeNull();

    const radius = element.querySelector<HTMLInputElement>('#design-lab-radius')!;
    radius.value = '1.6';
    radius.dispatchEvent(new Event('input'));
    await fixture.whenStable();
    fixture.detectChanges();

    expect(element.querySelector('[data-design-lab-export-output]')).toBeNull();
  });

  // Slice 85.4 RL: below 48rem the rail comes first, so an in-page link announces the specimens and moves to them.
  it('links Go to specimens to the catalogue, which takes focus without a navigation', async () => {
    const { element } = await render();

    const link = [...element.querySelectorAll<HTMLAnchorElement>('a')].find((a) => a.textContent?.trim() === 'Go to specimens')!;
    expect(link).toBeDefined();
    const catalogue = element.querySelector<HTMLElement>('.design-lab__catalogue')!;
    expect(link.getAttribute('href')).toMatch(new RegExp(`#${catalogue.id}$`));
    expect(catalogue.id).toBe('design-lab-specimens');
    expect(catalogue.getAttribute('tabindex')).toBe('-1');

    const scrollIntoView = vi.fn();
    catalogue.scrollIntoView = scrollIntoView;
    document.body.append(element);
    const click = new MouseEvent('click', { bubbles: true, cancelable: true });
    link.dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    expect(scrollIntoView).toHaveBeenCalledExactlyOnceWith({ block: 'start' });
    expect(document.activeElement).toBe(catalogue);
    element.remove();
  });

  // Slice 85.4 step 6: a bare `#fragment` resolves against `<base href="/">`, so a new tab or a copied link led to `/`.
  it('resolves Go to specimens to the lab route with the fragment, for a new tab or a copied link', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([{ path: 'prototype/design', component: DesignLabPage }])] });
    const harness = await RouterTestingHarness.create();
    await harness.navigateByUrl('/prototype/design');
    const element = harness.routeNativeElement!;

    const link = [...element.querySelectorAll<HTMLAnchorElement>('a')].find((a) => a.textContent?.trim() === 'Go to specimens')!;
    expect(link.getAttribute('href')).toBe('/prototype/design#design-lab-specimens');
  });
});
