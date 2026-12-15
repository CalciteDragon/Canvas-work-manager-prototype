import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { ContainerLayoutLab } from './container-layout-lab';

/** Slice 85.5 step 2: the Lab's container layout specimen in its one reviewed design (before design review round 2). */
const render = async () => {
  TestBed.configureTestingModule({ imports: [ContainerLayoutLab] });
  const fixture = TestBed.createComponent(ContainerLayoutLab);
  fixture.detectChanges();
  await fixture.whenStable();
  return { fixture, element: fixture.nativeElement as HTMLElement };
};
const canvasOf = (element: HTMLElement) => element.querySelector('[data-lab-canvas]')!;
const tasksSlider = (element: HTMLElement) =>
  canvasOf(element).querySelector<HTMLElement>('[data-key="lab-tasks"] app-lab-resize-handle[data-edge="end"] [role="slider"]')!;

describe('ContainerLayoutLab (Slice 85.5 step 2)', () => {
  // Step 9 (the Gate 2 sheet's axe gate): the live frames' titles are h2, so a board's title after them is an h3, never
  // an h4 that skips a level (axe heading-order).
  it('titles every board one level under the frames’ headings, skipping none', async () => {
    const { element } = await render();
    const levels = [...element.querySelectorAll('h1, h2, h3, h4, h5, h6')].map((heading) => Number(heading.tagName[1]));
    const skips = levels.filter((level, index) => index > 0 && level > levels[index - 1]! + 1);
    expect(skips).toEqual([]);
    expect([...element.querySelectorAll('.board__title')].every((title) => title.tagName === 'H3')).toBe(true);
  });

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
    element.querySelector<HTMLButtonElement>('[data-lab-canvas-bar] [data-layout-option="flow"]')!.click();
    fixture.detectChanges();
    expect(canvasOf(element).getAttribute('data-lab-mode')).toBe('flow');
    element.querySelector<HTMLButtonElement>('[data-lab-canvas-bar] [data-layout-option="grid"]')!.click();
    fixture.detectChanges();
    expect(canvasOf(element).getAttribute('data-lab-mode')).toBe('grid');
    expect(element.querySelector('[data-lab-canvas-bar] .picker')!.getAttribute('data-pressed')).toBe('grid');
    // Rows 12 | 8 4 | 4 4 (+4) | 6 (+6): two grid gaps.
    expect(canvasOf(element).querySelectorAll('app-lab-insertion[data-kind="gap"]').length).toBe(2);
  });

  it('holds spans 12, 8, 4 (collapsed), 4, 4 and 6 on the canvas', async () => {
    const { element } = await render();
    const items = [...canvasOf(element).querySelectorAll<HTMLElement>('[data-lab-item]')];
    expect(items.map((item) => item.dataset['span'])).toEqual(['12', '8', '4', '4', '4', '6']);
    expect(items[2]!.querySelector('.section-frame--collapsed')).not.toBeNull();
  });

  it('describes the end handle with its keys, previews a keyboard step with the guide and badge, and announces Escape', async () => {
    const { fixture, element } = await render();
    const slider = tasksSlider(element);
    expect(slider.getAttribute('aria-label')).toBe('Resize Tasks');
    expect(slider.getAttribute('aria-valuetext')).toBe('Two thirds');
    expect(document.getElementById(slider.getAttribute('aria-describedby')!)?.textContent)
      .toBe('Arrow keys change the width. Enter or leaving saves, Escape cancels.');
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
    fixture.detectChanges();
    expect(element.querySelector('[data-lab-span-badge]')?.textContent?.trim()).toBe('Full width');
    expect(element.querySelector('app-resize-guide')).not.toBeNull();
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(element.querySelector('[data-lab-span-badge]')).toBeNull();
    expect(element.querySelector('[data-lab-announcer]')!.textContent).toBe('Resize cancelled.');
  });

  it('announces a committed width', async () => {
    const { fixture, element } = await render();
    const slider = tasksSlider(element);
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
    slider.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    fixture.detectChanges();
    expect(element.querySelector('[data-lab-announcer]')!.textContent).toBe('Tasks set to half width.');
    expect(tasksSlider(element).getAttribute('aria-valuetext')).toBe('Half');
  });

  it('offers the Width submenu as menuitemradios with the current width checked, writing like a resize', async () => {
    const { fixture, element } = await render();
    const menus = element.querySelectorAll('[data-lab-board="menu"] app-lab-width-menu');
    const grid = menus[0]!;
    const width = grid.querySelector('[data-lab-menu-item="width"]')!;
    expect(width.getAttribute('aria-haspopup')).toBe('menu');
    const radios = [...grid.querySelectorAll<HTMLElement>('[role="menuitemradio"]')];
    expect(radios.map((radio) => radio.textContent?.trim())).toEqual(['4 of 12', '6 of 12', '8 of 12', 'Full width']);
    expect(radios.map((radio) => radio.getAttribute('aria-checked'))).toEqual(['false', 'false', 'true', 'false']);
    expect([...menus[1]!.querySelectorAll('[role="menuitemradio"]')].map((radio) => radio.textContent?.trim()))
      .toEqual(['One third', 'Half', 'Two thirds', 'Full width']);
    radios[3]!.click();
    fixture.detectChanges();
    expect(tasksSlider(element).getAttribute('aria-valuetext')).toBe('Full width');
    expect(element.querySelector('[data-lab-announcer]')!.textContent).toBe('Tasks set to full width.');
  });

  it('moves a section one place from the menu', async () => {
    const { fixture, element } = await render();
    element.querySelector<HTMLElement>('[data-lab-board="menu"] [data-lab-menu-item="move-down"]')!.click();
    fixture.detectChanges();
    const keys = [...canvasOf(element).querySelectorAll<HTMLElement>('[data-lab-item]')].map((item) => item.dataset['key']);
    expect(keys.slice(0, 3)).toEqual(['lab-overview', 'lab-notes', 'lab-tasks']);
  });

  it('shows the picker disabled with its reason and no add, resize or move controls on a read-only specimen', async () => {
    const { fixture, element } = await render();
    element.querySelector<HTMLInputElement>('[data-lab-read-only]')!.click();
    fixture.detectChanges();
    const canvas = canvasOf(element);
    const flow = canvas.querySelector('[data-layout-option="flow"]')!;
    expect(flow.getAttribute('aria-disabled')).toBe('true');
    expect(document.getElementById(flow.getAttribute('aria-describedby')!)?.textContent).toContain('archived');
    expect(canvas.querySelectorAll('app-lab-insertion, app-lab-resize-handle, [data-section-drag-handle]').length).toBe(0);
  });

  it('settles the lifted card into its slot on Drop', async () => {
    const { fixture, element } = await render();
    const board = element.querySelector('app-lab-move-board')!;
    expect(board.querySelector('[data-lab-slot]')).not.toBeNull();
    board.querySelector<HTMLElement>('[data-lab-move-drop]')!.click();
    fixture.detectChanges();
    expect(board.querySelector('[data-lab-slot]')).toBeNull();
    expect(board.querySelector('[data-lab-lifted]')).toBeNull();
  });
});
