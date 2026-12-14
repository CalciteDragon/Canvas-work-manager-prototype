import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ContainerLayoutLab } from './container-layout-lab';

/** Slice 85.5 step 1: the Lab's container layout specimen (alternatives for design review round 1). Nothing writes. */
const render = async () => {
  TestBed.configureTestingModule({ imports: [ContainerLayoutLab] });
  const fixture = TestBed.createComponent(ContainerLayoutLab);
  fixture.detectChanges();
  await fixture.whenStable();
  return { fixture, element: fixture.nativeElement as HTMLElement };
};

describe('ContainerLayoutLab (Slice 85.5 step 1)', () => {
  it('draws the picker as a "Layout" group of two aria-pressed buttons, one pressed, one Tab stop', async () => {
    const { element } = await render();
    const group = element.querySelector('[data-lab-canvas-bar] [role="group"]')!;
    expect(group.getAttribute('aria-label')).toBe('Layout');
    const buttons = [...group.querySelectorAll('button')];
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(['Flow layout', 'Grid layout']);
    expect(buttons.map((button) => button.getAttribute('aria-pressed'))).toEqual(['true', 'false']);
    expect(buttons.map((button) => button.tabIndex)).toEqual([0, -1]);
  });

  it('switches the specimen to grid from the picker, and choosing the pressed segment does nothing', async () => {
    const { fixture, element } = await render();
    const flow = element.querySelector<HTMLButtonElement>('[data-lab-canvas-bar] [data-layout-option="flow"]')!;
    flow.click();
    fixture.detectChanges();
    expect(element.querySelector('[data-lab-canvas]')!.getAttribute('data-lab-mode')).toBe('flow');
    element.querySelector<HTMLButtonElement>('[data-lab-canvas-bar] [data-layout-option="grid"]')!.click();
    fixture.detectChanges();
    expect(element.querySelector('[data-lab-canvas]')!.getAttribute('data-lab-mode')).toBe('grid');
    expect(element.querySelectorAll('[data-lab-canvas] app-lab-insertion[data-kind="gap"]').length).toBe(1);
  });

  it('draws every control in the chosen alternative', async () => {
    const { fixture, element } = await render();
    element.querySelector<HTMLInputElement>('[data-lab-choice="resize"] input[value="c"]')!.click();
    element.querySelector<HTMLInputElement>('[data-lab-choice="add"] input[value="b"]')!.click();
    fixture.detectChanges();
    const canvas = element.querySelector('[data-lab-canvas]')!;
    expect(new Set([...canvas.querySelectorAll('app-lab-resize-handle')].map((handle) => handle.getAttribute('data-variant')))).toEqual(new Set(['c']));
    expect(new Set([...canvas.querySelectorAll('app-lab-insertion')].map((point) => point.getAttribute('data-variant')))).toEqual(new Set(['b']));
  });

  it('keeps the end handle a slider over the real span and previews a keyboard step with the guide and badge', async () => {
    const { fixture, element } = await render();
    const slider = element.querySelectorAll<HTMLElement>('[data-lab-item]')[1]!.querySelector<HTMLElement>('app-lab-resize-handle[data-edge="end"] [role="slider"]')!;
    expect(slider.getAttribute('aria-label')).toBe('Resize Tasks');
    expect(slider.getAttribute('aria-valuetext')).toBe('6 of 12 columns');
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(element.querySelector('[data-lab-span-badge]')?.textContent?.trim()).toBe('8 of 12');
    expect(element.querySelector('app-lab-resize-guide')).not.toBeNull();
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(element.querySelector('[data-lab-span-badge]')).toBeNull();
  });

  it('shows the picker disabled with its reason and no add or resize controls on a read-only specimen', async () => {
    const { fixture, element } = await render();
    element.querySelector<HTMLInputElement>('[data-lab-read-only]')!.click();
    fixture.detectChanges();
    const canvas = element.querySelector('[data-lab-canvas]')!;
    const flow = canvas.querySelector('[data-layout-option="flow"]')!;
    expect(flow.getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(flow.getAttribute('aria-describedby')!)?.textContent).toContain('archived');
    expect(canvas.querySelectorAll('app-lab-insertion, app-lab-resize-handle').length).toBe(0);
  });
});
