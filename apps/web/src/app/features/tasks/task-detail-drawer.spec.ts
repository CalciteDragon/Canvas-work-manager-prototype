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
    expect(element.querySelector<HTMLTextAreaElement>('[data-task-description]')?.value).toContain('research notes');
    expect(element.querySelector<HTMLSelectElement>('[data-task-priority]')?.value).toBe('medium');
    expect(element.querySelector<HTMLInputElement>('[data-task-due-date]')?.value).toBe('3 Sep 2026');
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
    dueControl.value = '10 Sep 2026';
    dueControl.dispatchEvent(new Event('input', { bubbles: true }));
    blur(dueControl);
    dueControl.value = '';
    dueControl.dispatchEvent(new Event('input', { bubbles: true }));
    blur(dueControl);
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
    it('says the status as a word, with Overdue beside it', async () => {
      const { fixture, element } = await render();
      fixture.componentRef.setInput('now', Date.parse('2026-09-10T00:00:00.000Z'));
      await fixture.whenStable();
      const status = element.querySelector<HTMLSelectElement>('[data-task-status]')!;
      expect(status.selectedOptions[0]?.textContent?.trim()).toBe('To do');
      expect(element.querySelector('[data-task-overdue]')?.textContent?.trim()).toBe('Overdue');
      fixture.componentRef.setInput('task', { ...value, status: 'in_progress' });
      await fixture.whenStable();
      expect(status.selectedOptions[0]?.textContent?.trim()).toBe('In progress');
      expect(element.querySelector('[data-task-overdue]')).not.toBeNull();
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

  it('reads Overdue beside Status with the row’s own rule', async () => {
    const { fixture, element } = await render();
    fixture.componentRef.setInput('now', Date.parse('2026-09-10T00:00:00.000Z'));
    await fixture.whenStable();
    expect(element.querySelector('[data-task-overdue]')).not.toBeNull();

    fixture.componentRef.setInput('task', { ...value, dueAt: '2026-09-30T23:59:59.999Z' });
    await fixture.whenStable();
    expect(element.querySelector('[data-task-overdue]')).toBeNull();
  });

  describe('a typed due date saves once (Slice 82.1, R1; the day-first field since Slice 85.2 R22)', () => {
    const due = (element: HTMLElement) => element.querySelector<HTMLInputElement>('[data-task-due-date]')!;
    const key = (control: HTMLElement, k: string) => { const event = new KeyboardEvent('keydown', { key: k, bubbles: true, cancelable: true }); control.dispatchEvent(event); return event; };
    const typed = (control: HTMLInputElement, next: string) => { control.value = next; control.dispatchEvent(new Event('input', { bubbles: true })); };
    const picked = (element: HTMLElement, next: string) => {
      const picker = element.querySelector<HTMLInputElement>('app-date-field input[type="date"]')!;
      picker.value = next;
      picker.dispatchEvent(new Event('change', { bubbles: true }));
    };
    const setup = async () => {
      const r = await render();
      const emitted = vi.fn();
      r.component.dueDateChanged.subscribe(emitted);
      return { ...r, emitted, control: due(r.element) };
    };

    it('is a text field named Due date that reads the date day first', async () => {
      const { control, element } = await setup();
      expect(control.type).toBe('text');
      expect(control.value).toBe('3 Sep 2026');
      const label = element.querySelector<HTMLLabelElement>(`label[for="${control.id}"]`);
      expect(label?.textContent).toContain('Due date');
    });

    it('typing emits nothing; blur then emits once; blur after Enter emits nothing more', async () => {
      const { control, emitted } = await setup();
      typed(control, '20/9');
      typed(control, '20/9/2026');
      expect(emitted).not.toHaveBeenCalled();
      blur(control);
      expect(emitted.mock.calls).toEqual([[{ id: value.id, dueDate: '2026-09-20' }]]);
      typed(control, '5 Sep 2026');
      enter(control);
      blur(control);
      expect(emitted.mock.calls).toEqual([[{ id: value.id, dueDate: '2026-09-20' }], [{ id: value.id, dueDate: '2026-09-05' }]]);
    });

    it('says "Not saved yet" while dirty, and a commit clears it (Slice 82.2 R4.4)', async () => {
      const { fixture, control, element, emitted } = await setup();
      const status = () => element.querySelector('[data-field-status="dueAt"]')?.textContent?.trim() ?? null;
      expect(status()).toBeNull();
      typed(control, '20 Sep 2026');
      await fixture.whenStable();
      expect(status()).toBe('Not saved yet');
      blur(control);
      await fixture.whenStable();
      expect(emitted).toHaveBeenCalledTimes(1);
      expect(status()).not.toBe('Not saved yet');
    });

    it('the picker emits at once, and a later blur emits nothing', async () => {
      const { control, emitted, element } = await setup();
      picked(element, '2026-10-01');
      blur(control);
      expect(emitted.mock.calls).toEqual([[{ id: value.id, dueDate: '2026-10-01' }]]);
    });

    it('a committed value equal to the saved date emits nothing, so a live update then writes the field', async () => {
      const { fixture, control, emitted } = await setup();
      typed(control, '3/9/2026');
      blur(control);
      expect(emitted).not.toHaveBeenCalled();
      fixture.componentRef.setInput('task', { ...value, dueAt: '2026-09-09T23:59:59.999Z' });
      await fixture.whenStable();
      expect(control.value).toBe('9 Sep 2026');
    });

    it('flushDueDate emits once when dirty and is a no-op when clean', async () => {
      const { component, control, emitted } = await setup();
      component.flushDueDate();
      expect(emitted).not.toHaveBeenCalled();
      typed(control, '12 Sep 2026');
      component.flushDueDate();
      component.flushDueDate();
      expect(emitted.mock.calls).toEqual([[{ id: value.id, dueDate: '2026-09-12' }]]);
    });

    it('flushDueDate after destroy does nothing', async () => {
      const { fixture, component, control, emitted } = await setup();
      typed(control, '12 Sep 2026');
      fixture.destroy();
      component.flushDueDate();
      expect(emitted).not.toHaveBeenCalled();
    });

    it('Escape on a dirty field restores the saved date and keeps the drawer open; a second Escape emits closed', async () => {
      const { fixture, component, control, emitted, element } = await setup();
      const closed = vi.fn();
      component.closed.subscribe(closed);
      typed(control, '20 Sep');
      blur(control);
      await fixture.whenStable();
      expect(element.querySelector('[data-due-date-error]')).not.toBeNull();
      key(control, 'Escape');
      await fixture.whenStable();
      expect(control.value).toBe('3 Sep 2026');
      expect(element.querySelector('[data-due-date-error]')).toBeNull();
      expect(closed).not.toHaveBeenCalled();
      key(control, 'Escape');
      expect(closed).toHaveBeenCalledOnce();
      blur(control);
      expect(emitted).not.toHaveBeenCalled();
    });

    it('a partial or out-of-range commit shows the alert and aria-invalid and emits nothing; the next keystroke clears it', async () => {
      const { fixture, control, emitted, element } = await setup();
      typed(control, '4 9');
      blur(control);
      await fixture.whenStable();
      const alert = element.querySelector<HTMLElement>('[data-due-date-error]')!;
      expect(alert.getAttribute('role')).toBe('alert');
      expect(alert.textContent?.trim()).toBe('Enter a full date, such as 4 Sep 2026.');
      expect(control.getAttribute('aria-invalid')).toBe('true');
      expect(control.getAttribute('aria-describedby')).toBe(alert.id);
      typed(control, '4 9 2');
      await fixture.whenStable();
      expect(element.querySelector('[data-due-date-error]')).toBeNull();
      expect(control.getAttribute('aria-invalid')).toBeNull();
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
      typed(control, '4 9');
      blur(control);
      await fixture.whenStable();
      expect(element.querySelector('[data-field-status="dueAt"]')).toBeNull();
      key(control, 'Escape');
      await fixture.whenStable();
      expect(element.querySelector('[data-field-status="dueAt"]')?.textContent?.trim()).toBe('Saved');
    });

    it('emptying the field then blur emits an empty date once', async () => {
      const { control, emitted } = await setup();
      typed(control, '');
      blur(control);
      expect(emitted.mock.calls).toEqual([[{ id: value.id, dueDate: '' }]]);
    });

    it('switching task with a dirty date emits for the old id only; neither the refusal nor the entry survives', async () => {
      const { fixture, control, emitted, element } = await setup();
      typed(control, '22 Sep 2026');
      fixture.componentRef.setInput('task', { ...value, id: 'task-b', dueAt: '2026-10-10T23:59:59.999Z' });
      await fixture.whenStable();
      expect(emitted.mock.calls).toEqual([[{ id: value.id, dueDate: '2026-09-22' }]]);
      expect(control.value).toBe('10 Oct 2026');
      typed(control, '4 9');
      blur(control);
      await fixture.whenStable();
      expect(element.querySelector('[data-due-date-error]')).not.toBeNull();
      fixture.componentRef.setInput('task', value);
      await fixture.whenStable();
      expect(element.querySelector('[data-due-date-error]')).toBeNull();
      expect(control.value).toBe('3 Sep 2026');
      expect(emitted).toHaveBeenCalledOnce();
    });

    it('a live task update while the field is dirty does not rewrite it; on a clean field it does', async () => {
      const { fixture, control } = await setup();
      typed(control, '25/9');
      fixture.componentRef.setInput('task', { ...value, title: 'Renamed', dueAt: '2026-09-26T23:59:59.999Z' });
      await fixture.whenStable();
      expect(control.value).toBe('25/9');
      typed(control, '25/9/2026');
      blur(control);
      fixture.componentRef.setInput('task', { ...value, dueAt: '2026-09-27T23:59:59.999Z' });
      await fixture.whenStable();
      expect(control.value).toBe('27 Sep 2026');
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

  describe('Status and Description are fields (Slice 85.2 R19)', () => {
    const statusField = (element: HTMLElement) => element.querySelector<HTMLSelectElement>('[data-task-status]')!;
    const descriptionField = (element: HTMLElement) => element.querySelector<HTMLTextAreaElement>('[data-task-description]')!;
    const choose = (control: HTMLSelectElement, next: string) => { control.value = next; control.dispatchEvent(new Event('change', { bubbles: true })); };

    it('Status and Description sit under the title, in that order', async () => {
      const { element } = await render();
      const fields = [...element.querySelectorAll('[data-task-drawer-title], [data-task-status], [data-task-description], [data-task-priority]')];
      expect(fields.map((field) => field.tagName)).toEqual(['INPUT', 'SELECT', 'TEXTAREA', 'SELECT']);
    });

    it('offers To do, In progress, Blocked and Done, and emits a change once', async () => {
      const { fixture, component, element } = await render();
      const emitted = vi.fn();
      component.statusChanged.subscribe(emitted);
      const control = statusField(element);
      expect([...control.options].map((option) => [option.value, option.textContent?.trim()])).toEqual([
        ['todo', 'To do'], ['in_progress', 'In progress'], ['blocked', 'Blocked'], ['done', 'Done'],
      ]);
      expect(control.value).toBe('todo');
      choose(control, 'in_progress');
      choose(control, 'todo');
      expect(emitted.mock.calls).toEqual([[{ id: value.id, status: 'in_progress' }]]);
      fixture.componentRef.setInput('task', { ...value, status: 'in_progress' });
      fixture.componentRef.setInput('now', Date.parse('2026-09-01T00:00:00.000Z'));
      await fixture.whenStable();
      expect(control.value).toBe('in_progress');
      expect(control.closest('label')?.querySelector('.control-label__row > span')?.textContent?.trim()).toBe('Status');
    });

    it('shows a cancelled task as Cancelled, a disabled option', async () => {
      const { fixture, element } = await render();
      fixture.componentRef.setInput('task', { ...value, status: 'cancelled' });
      await fixture.whenStable();
      const control = statusField(element);
      expect(control.value).toBe('cancelled');
      const cancelled = [...control.options].find((option) => option.value === 'cancelled')!;
      expect(cancelled.textContent?.trim()).toBe('Cancelled');
      expect(cancelled.disabled).toBe(true);
      fixture.componentRef.setInput('task', value);
      await fixture.whenStable();
      expect([...control.options].some((option) => option.value === 'cancelled')).toBe(false);
    });

    it('is busy while the checkbox’s write runs, and sends nothing then', async () => {
      const { fixture, component, element } = await render();
      const emitted = vi.fn();
      component.statusChanged.subscribe(emitted);
      fixture.componentRef.setInput('statusBusy', true);
      await fixture.whenStable();
      const control = statusField(element);
      expect(control.getAttribute('aria-busy')).toBe('true');
      choose(control, 'blocked');
      await fixture.whenStable();
      expect(emitted).not.toHaveBeenCalled();
      expect(control.value).toBe('todo');
      fixture.componentRef.setInput('statusBusy', false);
      await fixture.whenStable();
      expect(control.getAttribute('aria-busy')).toBeNull();
    });

    it('puts Overdue beside Status, describing the select', async () => {
      const { fixture, element } = await render();
      fixture.componentRef.setInput('now', Date.parse('2026-09-01T00:00:00.000Z'));
      await fixture.whenStable();
      expect(element.querySelector('[data-task-overdue]')).toBeNull();
      fixture.componentRef.setInput('now', Date.parse('2026-09-10T00:00:00.000Z'));
      await fixture.whenStable();
      const flag = element.querySelector<HTMLElement>('[data-task-overdue]')!;
      expect(flag.textContent?.trim()).toBe('Overdue');
      expect(statusField(element).getAttribute('aria-describedby')).toBe(flag.id);
      expect(statusField(element).closest('label')).toBe(flag.closest('label'));
    });

    it('the description commits on blur once, not on input; an empty one shows the placeholder', async () => {
      const { fixture, component, element } = await render();
      const emitted = vi.fn();
      component.descriptionChanged.subscribe(emitted);
      const control = descriptionField(element);
      expect(control.value).toBe('Use the research notes.');
      expect(control.placeholder).toBe('Add a description');
      control.value = 'Use the research notes and the interviews.';
      control.dispatchEvent(new Event('input', { bubbles: true }));
      expect(emitted).not.toHaveBeenCalled();
      blur(control);
      blur(control);
      expect(emitted.mock.calls).toEqual([[{ id: value.id, description: 'Use the research notes and the interviews.' }]]);
      fixture.componentRef.setInput('task', { ...value, description: undefined });
      await fixture.whenStable();
      expect(control.value).toBe('');
    });

    // Step 11's review: as Title's refused draft, a failed description save keeps what was typed, dirty,
    // for a retry; and a close or task switch that does not blur the field still sends it.
    it('a failed description save keeps the typed draft, dirty, and blur retries it', async () => {
      const { fixture, component, element } = await render();
      const emitted = vi.fn();
      component.descriptionChanged.subscribe(emitted);
      const control = descriptionField(element);
      control.value = 'Typed and lost';
      control.dispatchEvent(new Event('input', { bubbles: true }));
      blur(control);
      fixture.componentRef.setInput('saveStates', { description: { state: 'failed', failure: { sentence: 'Couldn’t save the description. Try again.', reason: 'offline' } } });
      fixture.componentRef.setInput('task', { ...value });
      await fixture.whenStable();
      expect(component.descriptionDraft()).toBe('Typed and lost');
      expect(control.value).toBe('Typed and lost');
      blur(control);
      expect(emitted.mock.calls).toEqual([
        [{ id: value.id, description: 'Typed and lost' }],
        [{ id: value.id, description: 'Typed and lost' }],
      ]);
    });

    it('flushDescription emits a dirty description once and is a no-op when clean or destroyed', async () => {
      const { fixture, component, element } = await render();
      const emitted = vi.fn();
      component.descriptionChanged.subscribe(emitted);
      component.flushDescription();
      expect(emitted).not.toHaveBeenCalled();
      const control = descriptionField(element);
      control.value = 'Not blurred';
      control.dispatchEvent(new Event('input', { bubbles: true }));
      component.flushDescription();
      component.flushDescription();
      expect(emitted.mock.calls).toEqual([[{ id: value.id, description: 'Not blurred' }]]);
      control.value = 'After destroy';
      control.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.destroy();
      component.flushDescription();
      expect(emitted).toHaveBeenCalledOnce();
    });

    it('switching task with a dirty description emits it for the old id, then shows the new task’s', async () => {
      const { fixture, component, element } = await render();
      const emitted = vi.fn();
      component.descriptionChanged.subscribe(emitted);
      const control = descriptionField(element);
      control.value = 'Typed for task A';
      control.dispatchEvent(new Event('input', { bubbles: true }));
      fixture.componentRef.setInput('task', { ...value, id: 'task-b', description: 'Task B’s notes.' });
      await fixture.whenStable();
      expect(emitted.mock.calls).toEqual([[{ id: value.id, description: 'Typed for task A' }]]);
      expect(control.value).toBe('Task B’s notes.');
      fixture.componentRef.setInput('task', value);
      await fixture.whenStable();
      expect(emitted).toHaveBeenCalledOnce();
    });

    it('Escape on a dirty description restores it and keeps the drawer open', async () => {
      const { fixture, component, element } = await render();
      const emitted = vi.fn();
      const closed = vi.fn();
      component.descriptionChanged.subscribe(emitted);
      component.closed.subscribe(closed);
      const control = descriptionField(element);
      control.value = 'Draft';
      control.dispatchEvent(new Event('input', { bubbles: true }));
      escape(control);
      await fixture.whenStable();
      expect(control.value).toBe('Use the research notes.');
      expect(closed).not.toHaveBeenCalled();
      blur(control);
      expect(emitted).not.toHaveBeenCalled();
      escape(control);
      expect(closed).toHaveBeenCalledOnce();
    });
  });
});
