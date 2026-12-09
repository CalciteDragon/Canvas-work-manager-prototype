import { TestBed, type ComponentFixture } from '@angular/core/testing';
import { TaskSchema, type Task } from '@cwm/contracts';
import { describe, expect, it, vi } from 'vitest';
import { TaskDetailDrawer } from './task-detail-drawer';

const AT = '2026-08-27T16:00:00.000Z';
const value: Task = TaskSchema.parse({
  id: 'task-a',
  projectId: 'project-a',
  sectionId: 'section-tasks',
  title: 'Write the first draft',
  description: 'Use the research notes.',
  status: 'todo',
  priority: 'medium',
  dueAt: '2026-09-03T23:59:59.999Z',
  createdAt: AT,
  updatedAt: AT,
});

const render = async () => {
  TestBed.configureTestingModule({ imports: [TaskDetailDrawer] });
  const fixture: ComponentFixture<TaskDetailDrawer> = TestBed.createComponent(TaskDetailDrawer);
  fixture.componentRef.setInput('task', value);
  await fixture.whenStable();
  return { fixture, component: fixture.componentInstance, element: fixture.nativeElement as HTMLElement };
};

describe('TaskDetailDrawer', () => {
  it('names its dialog with a focusable heading', async () => {
    const { element } = await render();
    const drawer = element.querySelector('[data-task-drawer]')!;
    expect(drawer.getAttribute('role')).toBe('dialog');
    expect(drawer.getAttribute('aria-modal')).toBe('false');
    expect(element.querySelector('h2')?.getAttribute('tabindex')).toBe('-1');
  });
  const titleInput = (element: HTMLElement) => element.querySelector<HTMLInputElement>('[data-task-drawer-title]')!;
  const typeTitle = (element: HTMLElement, title: string) => {
    const control = titleInput(element);
    control.value = title;
    control.dispatchEvent(new Event('input', { bubbles: true }));
    return control;
  };
  const enter = (control: HTMLElement) => control.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
  const blur = (control: HTMLElement) => control.dispatchEvent(new FocusEvent('blur', { bubbles: true }));
  const escape = (control: HTMLElement) => control.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));

  it('commits trimmed title on Enter or blur and ignores unchanged text', async () => {
    const { component, element } = await render();
    const emitted = vi.fn();
    component.titleChanged.subscribe(emitted);
    enter(titleInput(element));
    expect(emitted).not.toHaveBeenCalled();
    enter(typeTitle(element, '  Revised title  '));
    blur(typeTitle(element, '  Another title  '));
    expect(emitted.mock.calls).toEqual([[{ id: value.id, title: 'Revised title' }], [{ id: value.id, title: 'Another title' }]]);
  });

  it('refuses blank titles and Escape clears the alert and prevents blur or close', async () => {
    const { fixture, component, element } = await render();
    const emitted = vi.fn();
    const closed = vi.fn();
    component.titleChanged.subscribe(emitted);
    component.closed.subscribe(closed);
    const control = typeTitle(element, '   ');
    enter(control);
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')?.textContent).toContain('Enter a task title.');
    expect(emitted).not.toHaveBeenCalled();
    escape(control);
    blur(control);
    await fixture.whenStable();
    expect(control.value).toBe(value.title);
    expect(element.querySelector('[role="alert"]')).toBeNull();
    expect(emitted).not.toHaveBeenCalled();
    expect(closed).not.toHaveBeenCalled();
  });

  it('suppresses blur after Enter but a second Enter explicitly retries', async () => {
    const { component, element } = await render();
    const emitted = vi.fn();
    component.titleChanged.subscribe(emitted);
    const control = typeTitle(element, 'Revised title');
    enter(control);
    blur(control);
    expect(emitted).toHaveBeenCalledOnce();
    enter(control);
    expect(emitted).toHaveBeenCalledTimes(2);
  });

  it('follows an agent rename on a clean field without a stale blur write', async () => {
    const { fixture, component, element } = await render();
    const emitted = vi.fn();
    component.titleChanged.subscribe(emitted);
    fixture.componentRef.setInput('task', { ...value, title: 'Agent title' });
    await fixture.whenStable();
    expect(titleInput(element).value).toBe('Agent title');
    blur(titleInput(element));
    expect(emitted).not.toHaveBeenCalled();
  });

  it('shows the pending response after Escape and the following blur emits nothing', async () => {
    const { fixture, component, element } = await render();
    const emitted = vi.fn();
    component.titleChanged.subscribe(emitted);
    const control = typeTitle(element, 'Committed title');
    enter(control);
    escape(control);
    fixture.componentRef.setInput('task', { ...value, title: 'Committed title' });
    await fixture.whenStable();
    expect(control.value).toBe('Committed title');
    blur(control);
    expect(emitted).toHaveBeenCalledOnce();
  });

  it('cleans an acknowledged commit then follows a subsequent agent rename', async () => {
    const { fixture, component, element } = await render();
    const emitted = vi.fn();
    component.titleChanged.subscribe(emitted);
    const control = typeTitle(element, 'Committed title');
    control.focus();
    enter(control);
    fixture.componentRef.setInput('task', { ...value, title: 'Committed title' });
    await fixture.whenStable();
    fixture.componentRef.setInput('task', { ...value, title: 'Agent title' });
    await fixture.whenStable();
    expect(control.value).toBe('Agent title');
    enter(control);
    expect(emitted).toHaveBeenCalledOnce();
  });

  it('preserves a dirty same-id draft and resets draft, error and last emission for a new id', async () => {
    const { fixture, component, element } = await render();
    const emitted = vi.fn();
    component.titleChanged.subscribe(emitted);
    const control = typeTitle(element, 'Draft');
    enter(control);
    fixture.componentRef.setInput('task', { ...value, title: 'Agent title' });
    await fixture.whenStable();
    expect(control.value).toBe('Draft');
    enter(typeTitle(element, ' '));
    await fixture.whenStable();
    expect(element.querySelector('[role="alert"]')).not.toBeNull();
    fixture.componentRef.setInput('task', TaskSchema.parse({ ...value, id: 'task-b' }));
    await fixture.whenStable();
    expect(control.value).toBe(value.title);
    expect(element.querySelector('[role="alert"]')).toBeNull();
    blur(typeTitle(element, 'Draft'));
    expect(emitted.mock.calls).toEqual([[{ id: value.id, title: 'Draft' }], [{ id: 'task-b', title: 'Draft' }]]);
  });

  it('prevents native Escape from closing a dirty sheet, then closes on the next Escape', async () => {
    const { component, element } = await render();
    const closed = vi.fn();
    component.closed.subscribe(closed);
    const control = typeTitle(element, 'Unsaved draft');
    const first = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    control.dispatchEvent(first);
    expect(first.defaultPrevented).toBe(true);
    expect(component.draft()).toBe(value.title);
    expect(closed).not.toHaveBeenCalled();
    const second = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    control.dispatchEvent(second);
    expect(second.defaultPrevented).toBe(true);
    expect(closed).toHaveBeenCalledOnce();
  });

  it('closes on Escape outside the title or in a clean title', async () => {
    const { component, element } = await render();
    const closed = vi.fn();
    component.closed.subscribe(closed);
    escape(element.querySelector<HTMLElement>('[data-task-priority]')!);
    escape(titleInput(element));
    expect(closed).toHaveBeenCalledTimes(2);
  });

  it('renders as a labelled side drawer with the selected task context', async () => {
    const { element } = await render();
    const drawer = element.querySelector('[data-task-drawer]');

    expect(drawer?.getAttribute('role')).toBe('dialog');
    expect(drawer?.getAttribute('aria-labelledby')).toBe('task-drawer-title');
    expect(element.querySelector('#task-drawer-title')?.textContent).toContain(value.title);
    expect(element.querySelector('[data-task-description]')?.textContent).toContain('research notes');
    expect(element.querySelector<HTMLSelectElement>('[data-task-priority]')?.value).toBe('medium');
    expect(element.querySelector<HTMLInputElement>('[data-task-due-date]')?.value).toBe('2026-09-03');
    expect(element.querySelector<HTMLInputElement>('[data-task-estimate]')?.value).toBe('');
  });

  it('emits priority, due-date set/clear, and close intent', async () => {
    const { component, element } = await render();
    const priority = vi.fn();
    const dueDate = vi.fn();
    const closed = vi.fn();
    const estimate = vi.fn();
    component.priorityChanged.subscribe(priority);
    component.dueDateChanged.subscribe(dueDate);
    component.closed.subscribe(closed);
    component.estimateChanged.subscribe(estimate);

    const priorityControl = element.querySelector<HTMLSelectElement>('[data-task-priority]')!;
    priorityControl.value = 'high';
    priorityControl.dispatchEvent(new Event('change', { bubbles: true }));

    const dueControl = element.querySelector<HTMLInputElement>('[data-task-due-date]')!;
    dueControl.value = '2026-09-10';
    dueControl.dispatchEvent(new Event('change', { bubbles: true }));
    dueControl.value = '';
    dueControl.dispatchEvent(new Event('change', { bubbles: true }));
    element.querySelector<HTMLButtonElement>('[data-close-drawer]')?.click();
    const estimateControl = element.querySelector<HTMLInputElement>('[data-task-estimate]')!;
    estimateControl.value = '5'; estimateControl.dispatchEvent(new Event('change', { bubbles: true }));
    estimateControl.value = ''; estimateControl.dispatchEvent(new Event('change', { bubbles: true }));

    expect(priority).toHaveBeenCalledWith({ id: value.id, priority: 'high' });
    expect(dueDate.mock.calls).toEqual([
      [{ id: value.id, dueDate: '2026-09-10' }],
      [{ id: value.id, dueDate: '' }],
    ]);
    expect(closed).toHaveBeenCalledOnce();
    expect(estimate.mock.calls).toEqual([[{ id: value.id, estimate: 5 }], [{ id: value.id, estimate: null }]]);
  });
it('says its edits save automatically (Slice 75, L3-008)', async () => {
    const { element } = await render();
    expect(element.querySelector('[data-task-autosave]')?.textContent?.trim()).toBe('Changes save automatically.');
  });

  it('shows saving, saved and a failure beside the field that changed', async () => {
    const { fixture, element } = await render();
    expect(element.querySelector('[data-field-status]')).toBeNull();

    fixture.componentRef.setInput('saveStates', { priority: { state: 'saving' } });
    await fixture.whenStable();
    const priority = element.querySelector<HTMLElement>('[data-field-status="priority"]')!;
    expect(priority.textContent?.trim()).toBe('Saving…');
    // Out of the field's accessible name, which must stay "Priority"; the live region says it.
    expect(priority.getAttribute('aria-hidden')).toBe('true');
    expect(priority.closest('label')?.querySelector('[data-task-priority]')).not.toBeNull();

    fixture.componentRef.setInput('saveStates', { priority: { state: 'saved' }, dueAt: { state: 'failed', failure: { sentence: 'Not saved. Try again.', reason: 'offline' } } });
    await fixture.whenStable();
    expect(element.querySelector('[data-field-status="priority"]')?.textContent?.trim()).toBe('Saved');
    expect(element.querySelector('[data-field-status="priority"]')?.classList.contains('field-status--saved')).toBe(true);
    const due = element.querySelector<HTMLElement>('[data-field-status="dueAt"]')!;
    expect(due.textContent?.trim()).toBe('Not saved. Try again.');
    // A write failure describes the field and is not invalid input (Slice 82.2 R4.3).
    expect(element.querySelector('[data-task-due-date]')?.getAttribute('aria-invalid')).toBeNull();
    expect(element.querySelector('[data-task-due-date]')?.getAttribute('aria-describedby')).toBe(due.id);
    // The reason is a closed Details outside the label, so it is neither the field's name nor its description (Slice 78).
    const details = element.querySelector<HTMLDetailsElement>('[data-field-details="dueAt"]')!;
    expect(details.open).toBe(false);
    expect(details.textContent).toContain('offline');
    expect(details.closest('label')).toBeNull();
    expect(element.querySelector('[data-field-details="priority"]')).toBeNull();
  });

  it('announces the latest save in one polite region', async () => {
    const { fixture, element } = await render();
    fixture.componentRef.setInput('saveStates', { estimate: { state: 'saved' } });
    await fixture.whenStable();
    const regions = element.querySelectorAll('[data-task-save-announcement]');
    expect(regions).toHaveLength(1);
    expect(regions[0]!.getAttribute('aria-live')).toBe('polite');
    expect(regions[0]!.textContent?.trim()).toBe('Estimate saved.');
  });

  it('announces the field that changed last, and says a repeat save again', async () => {
    const { fixture, element } = await render();
    const region = () => element.querySelector('[data-task-save-announcement]')?.textContent?.trim();
    fixture.componentRef.setInput('saveStates', { title: { state: 'saved' }, priority: { state: 'saved' } });
    await fixture.whenStable();
    expect(region()).toBe('Priority saved.');

    // Saving is spoken too (Slice 82.2 R4.1).
    fixture.componentRef.setInput('saveStates', { priority: { state: 'saved' }, title: { state: 'saving' } });
    await fixture.whenStable();
    expect(region()).toBe('Saving title…');
    fixture.componentRef.setInput('saveStates', { priority: { state: 'saved' }, title: { state: 'failed', failure: { sentence: 'Not saved. Try again.', reason: 'offline' } } });
    await fixture.whenStable();
    expect(region()).toBe('Title: Not saved. Try again.');
  });

  it('never shows the blank-title alert and a title save failure together', async () => {
    const { fixture, element } = await render();
    fixture.componentRef.setInput('saveStates', { title: { state: 'failed', failure: { sentence: 'Not saved. Try again.', reason: 'offline' } } });
    await fixture.whenStable();
    const control = typeTitle(element, '   ');
    enter(control);
    await fixture.whenStable();
    expect(element.querySelectorAll('[role="alert"]')).toHaveLength(1);
    expect(element.querySelector('[data-field-status="title"]')).toBeNull();
  });

  describe('product words (Slice 84 R1)', () => {
    it('says the status as a word, with Overdue after it', async () => {
      const { fixture, element } = await render();
      fixture.componentRef.setInput('now', Date.parse('2026-09-10T00:00:00.000Z'));
      await fixture.whenStable();
      expect(element.querySelector('[data-task-status]')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('To do · Overdue');
      fixture.componentRef.setInput('task', { ...value, status: 'in_progress' });
      await fixture.whenStable();
      expect(element.querySelector('[data-task-status]')?.textContent?.replace(/\s+/g, ' ').trim()).toBe('In progress · Overdue');
    });

    it('names each priority option as a word and keeps the stored value', async () => {
      const { element } = await render();
      const options = [...element.querySelectorAll<HTMLOptionElement>('[data-task-priority] option')];
      expect(options.map(o => o.textContent?.trim())).toEqual(['Low', 'Medium', 'High']);
      expect(options.map(o => o.value)).toEqual(['low', 'medium', 'high']);
      expect(element.querySelector<HTMLSelectElement>('[data-task-priority]')?.value).toBe('medium');
    });

    it('names the owner by its kind and name, never its id, and draws no fact without one', async () => {
      const { fixture, element } = await render();
      expect(element.querySelector('[data-task-owner]')).toBeNull();
      expect(element.textContent).not.toContain('project-a');
      fixture.componentRef.setInput('owner', { kind: 'Workstream', name: 'Kitchen' });
      await fixture.whenStable();
      const owner = element.querySelector('[data-task-owner]')!;
      expect(owner.querySelector('dt')?.textContent?.trim()).toBe('Workstream');
      expect(owner.querySelector('dd')?.textContent?.trim()).toBe('Kitchen');
      fixture.componentRef.setInput('owner', { kind: 'Project', name: 'Client migration' });
      await fixture.whenStable();
      expect(element.querySelector('[data-task-owner] dt')?.textContent?.trim()).toBe('Project');
      expect(element.textContent).not.toContain('project-a');
    });

    it('labels the estimate in points with a hint in its description, beside a failure id', async () => {
      const { fixture, element } = await render();
      const estimate = element.querySelector<HTMLInputElement>('[data-task-estimate]')!;
      expect(estimate.closest('label')?.querySelector('.control-label__row > span')?.textContent?.trim()).toBe('Estimate (points)');
      const hintId = estimate.getAttribute('aria-describedby')!;
      expect(element.querySelector(`#${hintId}`)?.textContent?.trim())
        .toBe('How big this task is. When progress is measured by estimate points, a task without an estimate counts as 1.');
      fixture.componentRef.setInput('saveStates', { estimate: { state: 'failed', failure: { sentence: 'Not saved. Try again.', reason: 'offline' } } });
      await fixture.whenStable();
      expect(estimate.getAttribute('aria-describedby')?.split(' ')).toEqual([hintId, `task-field-status-${value.id}-estimate`]);
    });
  });

  it('reads Overdue in the Status fact with the row’s own rule', async () => {
    const { fixture, element } = await render();
    fixture.componentRef.setInput('now', Date.parse('2026-09-10T00:00:00.000Z'));
    await fixture.whenStable();
    expect(element.querySelector('[data-task-status]')?.textContent).toContain('Overdue');

    fixture.componentRef.setInput('task', { ...value, dueAt: '2026-09-30T23:59:59.999Z' });
    await fixture.whenStable();
    expect(element.querySelector('[data-task-status]')?.textContent).not.toContain('Overdue');
  });

  describe('a typed due date saves once (Slice 82.1, R1)', () => {
    const due = (element: HTMLElement) => element.querySelector<HTMLInputElement>('[data-task-due-date]')!;
    const key = (control: HTMLElement, k: string) => control.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }));
    /** A typed digit: the key, then the value Chromium settles on, then its `change`. */
    const typed = (control: HTMLInputElement, next: string) => { key(control, '1'); control.value = next; control.dispatchEvent(new Event('change', { bubbles: true })); };
    const picked = (control: HTMLInputElement, next: string) => { control.value = next; control.dispatchEvent(new Event('change', { bubbles: true })); };
    const partial = (control: HTMLInputElement) => { key(control, '1'); control.value = ''; Object.defineProperty(control, 'validity', { configurable: true, value: { badInput: true } }); };
    const whole = (control: HTMLInputElement) => Object.defineProperty(control, 'validity', { configurable: true, value: { badInput: false } });
    const setup = async () => {
      const r = await render();
      const emitted = vi.fn();
      r.component.dueDateChanged.subscribe(emitted);
      return { ...r, emitted, control: due(r.element) };
    };

    it('change after keydown emits nothing; blur then emits once; blur after Enter emits nothing more', async () => {
      const { control, emitted } = await setup();
      typed(control, '2026-09-20');
      typed(control, '0002-09-04');
      expect(emitted).not.toHaveBeenCalled();
      typed(control, '2026-09-04');
      blur(control);
      expect(emitted.mock.calls).toEqual([[{ id: value.id, dueDate: '2026-09-04' }]]);
      typed(control, '2026-09-05');
      enter(control);
      blur(control);
      expect(emitted.mock.calls).toEqual([[{ id: value.id, dueDate: '2026-09-04' }], [{ id: value.id, dueDate: '2026-09-05' }]]);
    });

    it('says "Not saved yet" while dirty, and the first Tab of a dirty spell announces once (Slice 82.2 R4.4)', async () => {
      const { fixture, control, element, emitted } = await setup();
      const status = () => element.querySelector('[data-field-status="dueAt"]')?.textContent?.trim() ?? null;
      const region = () => element.querySelector('[data-task-save-announcement]')?.textContent?.trim();
      expect(status()).toBeNull();
      typed(control, '2026-09-20');
      await fixture.whenStable();
      expect(status()).toBe('Not saved yet');
      key(control, 'Tab');
      await fixture.whenStable();
      expect(emitted).not.toHaveBeenCalled();
      expect(region()).toBe('Due date not saved yet. Leave the field or press Enter to save.');
      // Once per spell: a later Tab says nothing new and still saves nothing.
      key(control, 'Tab');
      await fixture.whenStable();
      expect(emitted).not.toHaveBeenCalled();
      blur(control);
      await fixture.whenStable();
      expect(emitted).toHaveBeenCalledTimes(1);
      expect(status()).not.toBe('Not saved yet');
      expect(region()).not.toContain('not saved yet');
    });

    it('change with no preceding key (the picker) emits at once, and a later blur emits nothing', async () => {
      const { control, emitted } = await setup();
      picked(control, '2026-10-01');
      blur(control);
      expect(emitted.mock.calls).toEqual([[{ id: value.id, dueDate: '2026-10-01' }]]);
    });

    it('a committed value equal to the saved date emits nothing and clears dirty, so a live update then writes the input', async () => {
      const { fixture, control, emitted } = await setup();
      typed(control, '2026-09-03');
      blur(control);
      expect(emitted).not.toHaveBeenCalled();
      fixture.componentRef.setInput('task', { ...value, dueAt: '2026-09-09T23:59:59.999Z' });
      await fixture.whenStable();
      expect(control.value).toBe('2026-09-09');
    });

    it('a bare Shift does not dirty the field', async () => {
      const { fixture, control } = await setup();
      key(control, 'Shift');
      fixture.componentRef.setInput('task', { ...value, dueAt: '2026-09-09T23:59:59.999Z' });
      await fixture.whenStable();
      expect(control.value).toBe('2026-09-09');
    });

    it('flushDueDate emits once when dirty and is a no-op when clean', async () => {
      const { component, control, emitted } = await setup();
      component.flushDueDate();
      expect(emitted).not.toHaveBeenCalled();
      typed(control, '2026-09-12');
      component.flushDueDate();
      component.flushDueDate();
      expect(emitted.mock.calls).toEqual([[{ id: value.id, dueDate: '2026-09-12' }]]);
    });

    it('flushDueDate after destroy does nothing', async () => {
      const { fixture, component, control, emitted } = await setup();
      typed(control, '2026-09-12');
      fixture.destroy();
      component.flushDueDate();
      expect(emitted).not.toHaveBeenCalled();
    });

    it('a full typed date, then pointerdown in the field, then blur, emits once', async () => {
      const { control, emitted } = await setup();
      typed(control, '2026-09-14');
      control.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      blur(control);
      expect(emitted.mock.calls).toEqual([[{ id: value.id, dueDate: '2026-09-14' }]]);
    });

    it('a keyboard picker choice (keydown, then change) waits for Enter; pointerdown clears the typing mark', async () => {
      const { control, emitted } = await setup();
      key(control, 'ArrowDown');
      picked(control, '2026-09-15');
      expect(emitted).not.toHaveBeenCalled();
      enter(control);
      expect(emitted.mock.calls).toEqual([[{ id: value.id, dueDate: '2026-09-15' }]]);
      key(control, '1');
      control.dispatchEvent(new Event('pointerdown', { bubbles: true }));
      picked(control, '2026-09-16');
      expect(emitted.mock.calls.at(-1)).toEqual([{ id: value.id, dueDate: '2026-09-16' }]);
    });

    it('Escape on a dirty field restores the saved date, stops the event and keeps the drawer open; a second Escape emits closed', async () => {
      const { fixture, component, control, emitted, element } = await setup();
      const closed = vi.fn();
      component.closed.subscribe(closed);
      typed(control, '2026-09-20');
      key(control, 'Escape');
      await fixture.whenStable();
      expect(control.value).toBe('2026-09-03');
      expect(closed).not.toHaveBeenCalled();
      key(control, 'Escape');
      expect(closed).toHaveBeenCalledOnce();
      blur(control);
      expect(emitted).not.toHaveBeenCalled();
      expect(element.querySelector('[data-due-date-error]')).toBeNull();
    });

    it('a partial or out-of-range commit shows the alert and aria-invalid and emits nothing; the next keystroke clears it', async () => {
      const { fixture, control, emitted, element } = await setup();
      partial(control);
      blur(control);
      await fixture.whenStable();
      const alert = element.querySelector<HTMLElement>('[data-due-date-error]')!;
      expect(alert.getAttribute('role')).toBe('alert');
      expect(alert.textContent?.trim()).toBe('Enter a full date, such as 4 Sep 2026.');
      expect(control.getAttribute('aria-invalid')).toBe('true');
      expect(control.getAttribute('aria-describedby')).toBe(alert.id);
      key(control, '2');
      await fixture.whenStable();
      expect(element.querySelector('[data-due-date-error]')).toBeNull();
      expect(control.getAttribute('aria-invalid')).toBeNull();
      whole(control);
      // jsdom drops a value it cannot parse, so the out-of-range year is a stub value on the element.
      Object.defineProperty(control, 'value', { configurable: true, get: () => '0202-09-04', set: () => undefined });
      enter(control);
      await fixture.whenStable();
      expect(element.querySelector('[data-due-date-error]')).not.toBeNull();
      expect(emitted).not.toHaveBeenCalled();
    });

    it('a refusal hides the field’s earlier Saved cue until the refusal clears (Slice 82.1 real use)', async () => {
      const { fixture, control, element } = await setup();
      fixture.componentRef.setInput('saveStates', { dueAt: { state: 'saved' } });
      await fixture.whenStable();
      expect(element.querySelector('[data-field-status="dueAt"]')).not.toBeNull();
      partial(control);
      blur(control);
      await fixture.whenStable();
      expect(element.querySelector('[data-field-status="dueAt"]')).toBeNull();
      key(control, '2');
      await fixture.whenStable();
      expect(element.querySelector('[data-field-status="dueAt"]')).not.toBeNull();
    });

    it('clearing every part then blur emits an empty date once; typing parts into an empty field then blur refuses', async () => {
      const { fixture, control, emitted, element } = await setup();
      typed(control, '');
      blur(control);
      expect(emitted.mock.calls).toEqual([[{ id: value.id, dueDate: '' }]]);
      fixture.componentRef.setInput('task', { ...value, dueAt: null });
      await fixture.whenStable();
      partial(control);
      blur(control);
      await fixture.whenStable();
      expect(element.querySelector('[data-due-date-error]')).not.toBeNull();
      expect(emitted).toHaveBeenCalledOnce();
    });

    it('switching task with a dirty date emits for the old id only; neither the refusal nor the mark survives; the new date is in the input', async () => {
      const { fixture, control, emitted, element } = await setup();
      typed(control, '2026-09-22');
      fixture.componentRef.setInput('task', { ...value, id: 'task-b', dueAt: '2026-10-10T23:59:59.999Z' });
      await fixture.whenStable();
      expect(emitted.mock.calls).toEqual([[{ id: value.id, dueDate: '2026-09-22' }]]);
      expect(control.value).toBe('2026-10-10');
      partial(control);
      blur(control);
      await fixture.whenStable();
      expect(element.querySelector('[data-due-date-error]')).not.toBeNull();
      whole(control);
      fixture.componentRef.setInput('task', value);
      await fixture.whenStable();
      expect(element.querySelector('[data-due-date-error]')).toBeNull();
      expect(control.value).toBe('2026-09-03');
      // The mark did not carry over: a picker change on the new task commits at once.
      picked(control, '2026-09-30');
      expect(emitted.mock.calls.at(-1)).toEqual([{ id: value.id, dueDate: '2026-09-30' }]);
    });

    it('a task switch while a partial entry is dirty emits nothing for the old id, never an empty date', async () => {
      const { fixture, control, emitted } = await setup();
      partial(control);
      fixture.componentRef.setInput('task', { ...value, id: 'task-b' });
      await fixture.whenStable();
      expect(emitted).not.toHaveBeenCalled();
    });

    it('a live task update while the field is dirty does not rewrite the input; on a clean field it does', async () => {
      const { fixture, control } = await setup();
      typed(control, '2026-09-25');
      fixture.componentRef.setInput('task', { ...value, title: 'Renamed', dueAt: '2026-09-26T23:59:59.999Z' });
      await fixture.whenStable();
      expect(control.value).toBe('2026-09-25');
      blur(control);
      fixture.componentRef.setInput('task', { ...value, dueAt: '2026-09-27T23:59:59.999Z' });
      await fixture.whenStable();
      expect(control.value).toBe('2026-09-27');
    });

    it('a save failure keeps its description and Details, and is not aria-invalid (Slice 82.2 R4.3)', async () => {
      const { fixture, control, element } = await setup();
      fixture.componentRef.setInput('saveStates', { dueAt: { state: 'failed', failure: { sentence: 'Not saved. Try again.', reason: 'offline' } } });
      await fixture.whenStable();
      expect(control.getAttribute('aria-invalid')).toBeNull();
      expect(control.getAttribute('aria-describedby')).toBe(`task-field-status-${value.id}-dueAt`);
      expect(element.querySelector('[data-field-details="dueAt"]')).not.toBeNull();
    });
  });
});
