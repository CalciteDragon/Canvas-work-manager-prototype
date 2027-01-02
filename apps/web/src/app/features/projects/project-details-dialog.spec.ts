import { TestBed } from '@angular/core/testing';
import { ProjectSchema } from '@cwm/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { ProjectDetailsDialog } from './project-details-dialog';

const originals = ['showModal', 'close'].map((key) => ({ key, descriptor: Object.getOwnPropertyDescriptor(HTMLDialogElement.prototype, key) }));
afterEach(() => {
  TestBed.resetTestingModule();
  for (const { key, descriptor } of originals) {
    if (descriptor) Object.defineProperty(HTMLDialogElement.prototype, key, descriptor);
    else Reflect.deleteProperty(HTMLDialogElement.prototype, key);
  }
});
beforeEach(() => {
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value() { this.setAttribute('open', ''); } });
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value() { this.removeAttribute('open'); } });
});

const render = async (overrides: Record<string, unknown> = {}) => {
  const fixture = TestBed.createComponent(ProjectDetailsDialog);
  fixture.componentRef.setInput('project', ProjectSchema.parse({
    id: 'project-a', workspaceId: 'workspace-demo', kind: 'root', name: 'Kitchen', status: 'active',
    projectLayoutMode: 'flow', createdAt: '2026-10-16T10:00:00.000Z', updatedAt: '2026-10-16T10:00:00.000Z', ...overrides,
  }));
  fixture.componentRef.setInput('opener', document.createElement('button'));
  const save = vi.fn().mockResolvedValue(true);
  fixture.componentRef.setInput('save', save);
  fixture.detectChanges();
  await fixture.whenStable();
  return { fixture, save };
};

describe('ProjectDetailsDialog — one commit (§26)', () => {
  it('closes an unchanged draft without a request', async () => {
    const { fixture, save } = await render();
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    await fixture.componentInstance.submit(new Event('submit'));
    expect(save).not.toHaveBeenCalled();
    expect(closed).toHaveBeenCalledOnce();
  });

  it('chooses an icon draft without writing until Save, and writes only the icon', async () => {
    const { fixture, save } = await render({ icon: '🌱' });
    const query = (selector: string) => fixture.nativeElement.querySelector(selector) as HTMLElement;
    expect(query('[data-emoji-picker-open]').textContent).toContain('🌱');
    query('[data-emoji-picker-open]').click(); fixture.detectChanges(); await fixture.whenStable();
    expect(document.activeElement).toBe(query('[data-emoji-search]'));
    query('[data-emoji-choice][aria-label="Rocket"]').click(); fixture.detectChanges(); await fixture.whenStable();
    expect(query('[data-emoji-picker-open]').textContent).toContain('🚀');
    expect(query('[data-emoji-search]')).toBeNull();
    expect(document.activeElement).toBe(query('[data-emoji-picker-open]'));
    expect(save).not.toHaveBeenCalled();
    await fixture.componentInstance.submit(new Event('submit'));
    expect(save).toHaveBeenCalledExactlyOnceWith({ icon: '🚀' });
  });

  it('clears an explicit icon to null, while choosing a default already in use writes nothing', async () => {
    const explicit = await render({ icon: '🌱' });
    const clear = (fixture: typeof explicit.fixture) => {
      fixture.nativeElement.querySelector('[data-emoji-picker-open]').click(); fixture.detectChanges();
      fixture.nativeElement.querySelector('[data-emoji-default]').click(); fixture.detectChanges();
    };
    clear(explicit.fixture);
    await explicit.fixture.componentInstance.submit(new Event('submit'));
    expect(explicit.save).toHaveBeenCalledExactlyOnceWith({ icon: null });
    TestBed.resetTestingModule();
    const implicit = await render();
    clear(implicit.fixture);
    await implicit.fixture.componentInstance.submit(new Event('submit'));
    expect(implicit.save).not.toHaveBeenCalled();
  });

  it('an icon-only change is a real dirty draft, Cancel asks before discarding and failure keeps it', async () => {
    const { fixture, save } = await render({ icon: '🌱' });
    const el = fixture.nativeElement as HTMLElement;
    (el.querySelector('[data-emoji-picker-open]') as HTMLElement).click(); fixture.detectChanges();
    (el.querySelector('[data-emoji-choice][aria-label="Rocket"]') as HTMLElement).click(); fixture.detectChanges();
    fixture.componentInstance.requestClose(); fixture.detectChanges();
    expect(el.querySelector('[data-project-discard-confirm]')).not.toBeNull();
    expect(save).not.toHaveBeenCalled();
    fixture.componentInstance.keepEditing(); fixture.detectChanges();
    save.mockResolvedValue(false);
    await fixture.componentInstance.submit(new Event('submit')); fixture.detectChanges();
    expect(el.querySelector('[data-emoji-picker-open]')?.textContent).toContain('🚀');
    expect(el.querySelector('[data-project-details-error]')).not.toBeNull();
  });

  it('updates untouched icon from live data, retains a dirty choice, and preserves legacy values on other edits', async () => {
    const { fixture, save } = await render({ icon: 'legacy custom icon' });
    const query = (selector: string) => fixture.nativeElement.querySelector(selector) as HTMLElement;
    expect(query('[data-emoji-picker-open]').textContent).toContain('legacy custom icon');
    fixture.componentRef.setInput('project', { ...fixture.componentInstance.project(), icon: '💻' });
    fixture.detectChanges(); await fixture.whenStable();
    expect(query('[data-emoji-picker-open]').textContent).toContain('💻');
    query('[data-emoji-picker-open]').click(); fixture.detectChanges();
    query('[data-emoji-choice][aria-label="Rocket"]').click(); fixture.detectChanges();
    fixture.componentRef.setInput('project', { ...fixture.componentInstance.project(), icon: '🌱' });
    fixture.detectChanges(); await fixture.whenStable();
    expect(query('[data-emoji-picker-open]').textContent).toContain('🚀');
    fixture.componentInstance.name.set('Renamed');
    await fixture.componentInstance.submit(new Event('submit'));
    expect(save).toHaveBeenCalledExactlyOnceWith({ name: 'Renamed', icon: '🚀' });
    TestBed.resetTestingModule();
    const untouched = await render({ icon: 'legacy custom icon' });
    untouched.fixture.componentInstance.name.set('Renamed');
    await untouched.fixture.componentInstance.submit(new Event('submit'));
    expect(untouched.save).toHaveBeenCalledExactlyOnceWith({ name: 'Renamed' });
  });

  it('composing Escape in Name does not dismiss Details or the picker', async () => {
    const { fixture } = await render();
    const el = fixture.nativeElement as HTMLElement;
    const name = el.querySelector<HTMLInputElement>('[data-project-rename-input]')!;
    const closed = vi.fn(); fixture.componentInstance.closed.subscribe(closed);
    const composingEscape = () => name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', isComposing: true, bubbles: true, cancelable: true }));
    composingEscape(); fixture.detectChanges();
    expect(closed).not.toHaveBeenCalled();
    el.querySelector<HTMLButtonElement>('[data-emoji-picker-open]')!.click(); fixture.detectChanges();
    composingEscape(); fixture.detectChanges();
    expect(el.querySelector('[data-emoji-panel]')).not.toBeNull(); expect(closed).not.toHaveBeenCalled();
  });

  it('Escape closes only the picker even when focus moved back to the Name field', async () => {
    const { fixture } = await render();
    const el = fixture.nativeElement as HTMLElement;
    const opener = el.querySelector<HTMLButtonElement>('[data-emoji-picker-open]')!;
    const name = el.querySelector<HTMLInputElement>('[data-project-rename-input]')!;
    const closed = vi.fn(); fixture.componentInstance.closed.subscribe(closed);
    opener.click(); fixture.detectChanges(); await fixture.whenStable();
    const search = el.querySelector<HTMLInputElement>('[data-emoji-search]')!;
    search.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    fixture.detectChanges(); await fixture.whenStable();
    expect(el.querySelector('[data-emoji-panel]')).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(closed).not.toHaveBeenCalled();
    opener.click(); fixture.detectChanges(); name.focus();
    name.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    fixture.detectChanges(); await fixture.whenStable();
    expect(el.querySelector('[data-emoji-panel]')).toBeNull();
    expect(document.activeElement).toBe(opener);
    expect(closed).not.toHaveBeenCalled();
    opener.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(closed).toHaveBeenCalledOnce();
  });

  it('uses the existing kind-specific default for a user-created page and a work item', async () => {
    const page = await render({ kind: 'subproject', parentProjectId: 'project-root', basePage: true });
    expect(page.fixture.nativeElement.querySelector('[data-emoji-picker-open]').textContent).toContain('📄');
    TestBed.resetTestingModule();
    const work = await render({ kind: 'subproject', parentProjectId: 'project-root' });
    expect(work.fixture.nativeElement.querySelector('[data-emoji-picker-open]').textContent).toContain('🧩');
  });

  it('sends only changed fields and preserves the draft after a refusal', async () => {
    const { fixture, save } = await render();
    save.mockResolvedValue(false);
    fixture.componentInstance.name.set('Refit');
    const closed = vi.fn();
    fixture.componentInstance.closed.subscribe(closed);
    await fixture.componentInstance.submit(new Event('submit'));
    expect(save).toHaveBeenCalledExactlyOnceWith({ name: 'Refit' });
    expect(closed).not.toHaveBeenCalled();
    expect(fixture.componentInstance.name()).toBe('Refit');
    expect(fixture.componentInstance.failed()).toBe(true);
  });
});

describe('ProjectDetailsDialog — failures (Slice 78, §24, §63)', () => {
  const failureOf = (fixture: Awaited<ReturnType<typeof render>>['fixture']) => {
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const wrapper = element.querySelector<HTMLElement>('[data-project-details-error]')!;
    return { element, wrapper, sentence: wrapper.querySelector<HTMLElement>('[data-failure-sentence]')! };
  };

  it('calls itself and its refusal a work item’s on a work item; a root keeps Project (Slice 84 R4.4)', async () => {
    const workstream = await render({ kind: 'subproject', parentProjectId: 'project-root' });
    expect((workstream.fixture.nativeElement as HTMLElement).querySelector('h2')?.textContent?.trim()).toBe('Work item details');
    workstream.fixture.componentInstance.name.set('  ');
    await workstream.fixture.componentInstance.submit(new Event('submit'));
    expect(failureOf(workstream.fixture).sentence.textContent?.trim()).toBe('A work item name is required.');
    TestBed.resetTestingModule();
    const project = await render();
    expect((project.fixture.nativeElement as HTMLElement).querySelector('h2')?.textContent?.trim()).toBe('Project details');
  });

  it('refuses a blank name with a sentence, no Details, named by the name field', async () => {
    const { fixture, save } = await render();
    fixture.componentInstance.name.set('  ');
    await fixture.componentInstance.submit(new Event('submit'));
    const { element, wrapper, sentence } = failureOf(fixture);
    expect(save).not.toHaveBeenCalled();
    expect(sentence.textContent?.trim()).toBe('A project name is required.');
    expect(sentence.getAttribute('role')).toBe('alert');
    expect(wrapper.querySelector('details')).toBeNull();
    const name = element.querySelector<HTMLInputElement>('[data-project-rename-input]')!;
    expect(document.getElementById(name.getAttribute('aria-describedby')!)).toBe(sentence);
  });

  it('shows the header’s write failure as its sentence with the reason under Details, named by Save', async () => {
    const { fixture, save } = await render();
    save.mockResolvedValue(false);
    fixture.componentRef.setInput('writeError', { sentence: 'Couldn’t rename “Kitchen”. Try again.', reason: 'host stopped' });
    fixture.componentInstance.name.set('Refit');
    await fixture.componentInstance.submit(new Event('submit'));
    const { element, wrapper, sentence } = failureOf(fixture);
    expect(sentence.textContent?.trim()).toBe('Couldn’t rename “Kitchen”. Try again.');
    expect(wrapper.querySelector('details')?.open).toBe(false);
    expect(wrapper.querySelector('details')?.textContent).toContain('host stopped');
    const saveButton = element.querySelector<HTMLElement>('[data-project-details-save]')!;
    expect(document.getElementById(saveButton.getAttribute('aria-describedby')!)).toBe(sentence);
    expect(element.querySelector('[data-project-rename-input]')?.getAttribute('aria-describedby')).toBeNull();
  });

  it('turns a thrown save into the details sentence with the reason under Details', async () => {
    const { fixture, save } = await render();
    save.mockRejectedValue(new Error('socket closed'));
    fixture.componentInstance.description.set('New');
    await fixture.componentInstance.submit(new Event('submit'));
    const { wrapper, sentence } = failureOf(fixture);
    expect(sentence.textContent?.trim()).toBe('Couldn’t save the details of “Kitchen”. Try again.');
    expect(wrapper.querySelector('details')?.textContent).toContain('socket closed');
  });
});

describe('ProjectDetailsDialog — a typed date (Slice 82.1, R1.3; the day-first field since Slice 85.2 R22)', () => {
  const dateInput = (fixture: Awaited<ReturnType<typeof render>>['fixture']) =>
    (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('[data-project-target-date-input]')!;
  const type = (input: HTMLInputElement, text: string) => {
    input.value = text;
    input.dispatchEvent(new Event('input', { bubbles: true }));
  };

  it('reads the date day first in a text field named by its label', async () => {
    const { fixture } = await render({ targetDate: '2026-09-18' });
    const input = dateInput(fixture);
    expect(input.type).toBe('text');
    expect(input.value).toBe('18 Sep 2026');
    expect((fixture.nativeElement as HTMLElement).querySelector<HTMLLabelElement>('label[for="project-target-date"]')?.textContent).toContain('Target date');
    expect(input.id).toBe('project-target-date');
  });

  it('Save with a partial date sends nothing, shows the sentence under the date and focuses it; a full date saves once', async () => {
    const { fixture, save } = await render();
    const input = dateInput(fixture);
    type(input, '18 Sep');
    await fixture.componentInstance.submit(new Event('submit'));
    fixture.detectChanges();
    const element = fixture.nativeElement as HTMLElement;
    const refusal = element.querySelector<HTMLElement>('[data-project-date-error]')!;
    expect(save).not.toHaveBeenCalled();
    expect(refusal.textContent).toContain('Enter a full date, such as 4 Sep 2026.');
    expect(document.activeElement).toBe(input);
    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(input.getAttribute('aria-describedby')).toBe(refusal.querySelector('[data-failure-sentence]')!.id);
    type(input, '18 Sep 2026');
    fixture.detectChanges();
    // Fixing the date clears the refusal before Save.
    expect(element.querySelector('[data-project-date-error]')).toBeNull();
    expect(input.getAttribute('aria-invalid')).toBeNull();
    await fixture.componentInstance.submit(new Event('submit'));
    expect(save).toHaveBeenCalledExactlyOnceWith({ targetDate: '2026-09-18' });
  });

  it('a stored ISO date typed over the field still saves (callers that fill it)', async () => {
    const { fixture, save } = await render();
    type(dateInput(fixture), '2026-10-02');
    await fixture.componentInstance.submit(new Event('submit'));
    expect(save).toHaveBeenCalledExactlyOnceWith({ targetDate: '2026-10-02' });
  });

  it('a picked date sets the field and Save sends it', async () => {
    const { fixture, save } = await render();
    const picker = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('app-date-field input[type="date"]')!;
    picker.value = '2026-11-20';
    picker.dispatchEvent(new Event('change', { bubbles: true }));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(dateInput(fixture).value).toBe('20 Nov 2026');
    await fixture.componentInstance.submit(new Event('submit'));
    expect(save).toHaveBeenCalledExactlyOnceWith({ targetDate: '2026-11-20' });
  });

  it('a stored date the rule would refuse, left untouched, does not block saving the name', async () => {
    const { fixture, save } = await render();
    fixture.componentRef.setInput('project', { ...fixture.componentInstance.project(), targetDate: '0202-09-04' });
    fixture.detectChanges();
    await fixture.whenStable();
    const name = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('[data-project-rename-input]')!;
    name.value = 'Kitchen renamed';
    name.dispatchEvent(new Event('input', { bubbles: true }));
    await fixture.componentInstance.submit(new Event('submit'));
    expect(save).toHaveBeenCalledExactlyOnceWith({ name: 'Kitchen renamed' });
  });

  it('Clear after a partial entry empties the field, and Save then clears the date once', async () => {
    const { fixture, save } = await render();
    fixture.componentRef.setInput('project', { ...fixture.componentInstance.project(), targetDate: '2026-09-04' });
    fixture.detectChanges();
    await fixture.whenStable();
    const input = dateInput(fixture);
    type(input, '4 Sep 20');
    (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-project-target-date-clear]')!.click();
    fixture.detectChanges();
    expect(input.value).toBe('');
    await fixture.componentInstance.submit(new Event('submit'));
    expect(save).toHaveBeenCalledExactlyOnceWith({ targetDate: null });
  });
});
