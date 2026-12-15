import { ChangeDetectionStrategy, Component, effect, input } from '@angular/core';
import { CdkDragHandle } from '@angular/cdk/drag-drop';
import { By } from '@angular/platform-browser';
import { TestBed } from '@angular/core/testing';
import { ProjectSectionSchema, type ProjectSection, type SectionConfig } from '@cwm/contracts';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { SectionDefinition } from '../registry';
import { ProjectSectionFrame } from './project-section-frame';
import { PinnedFailureDirective } from '../../../../shared/feedback/pinned-failure.directive';
import { stubCheckVisibility } from '../../canvas-chrome/testing/check-visibility';

const AT = '2026-08-27T16:00:00.000Z';

const section = (overrides: Record<string, unknown> = {}): ProjectSection =>
  ProjectSectionSchema.parse({
    id: 'section-a',
    projectId: 'project-a',
    pageId: 'page-project-a',
    type: 'test-content',
    position: 0,
    columnSpan: 12,
    collapsed: false,
    config: { text: 'seeded' },
    createdAt: AT,
    updatedAt: AT,
    ...overrides,
  });

/**
 * Counts how often the content component's inputs actually *change*. Counting constructor
 * calls would prove nothing: `setInput` never reconstructs a component, so a rebuilt inputs
 * record shows up as repeated input changes, not repeated construction.
 */
let inputChanges = 0;

@Component({
  selector: 'app-test-content',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<button data-test-save type="button" (click)="onConfigChange()({ text: 'edited' })">
    save
  </button>`,
})
class TestContent {
  readonly section = input.required<ProjectSection>();
  readonly onConfigChange = input.required<(config: SectionConfig) => void>();
  readonly onProjectDataChange = input.required<() => void>();
  readonly projectDataRevision = input.required<number>();
  readonly projectHierarchyRevision = input.required<number>();
  readonly readOnly = input(false);
  readonly sourceLink = input(null);

  constructor() {
    effect(() => {
      // Reading both inputs subscribes to their identity. A record or a callback rebuilt on
      // each change-detection pass is a new identity every pass, and re-runs this.
      this.section();
      this.onConfigChange();
      inputChanges += 1;
    });
  }
}

@Component({
  selector: 'app-test-inspector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p data-test-inspector>inspector</p>`,
})
class TestInspector {
  readonly section = input.required<ProjectSection>();
  readonly onConfigChange = input.required<(config: SectionConfig) => void>();
  readonly onProjectDataChange = input.required<() => void>();
  readonly projectDataRevision = input.required<number>();
  readonly projectHierarchyRevision = input.required<number>();
  readonly readOnly = input(false);
  readonly sourceLink = input(null);
}

@Component({
  selector: 'app-test-field-inspector',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<label>Limit <input data-test-field /></label>`,
})
class TestFieldInspector {
  readonly section = input.required<ProjectSection>();
  readonly onConfigChange = input.required<(config: SectionConfig) => void>();
  readonly onProjectDataChange = input.required<() => void>();
  readonly projectDataRevision = input.required<number>();
  readonly projectHierarchyRevision = input.required<number>();
  readonly readOnly = input(false);
  readonly sourceLink = input(null);
}

/** A content type marked `summary: true`: the only kind that declares `reportSummary` (Slice 79). */
@Component({
  selector: 'app-test-summary-content',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `<p>counted</p>`,
})
class TestSummaryContent {
  readonly section = input.required<ProjectSection>();
  readonly onConfigChange = input.required<(config: SectionConfig) => void>();
  readonly onProjectDataChange = input.required<() => void>();
  readonly projectDataRevision = input.required<number>();
  readonly projectHierarchyRevision = input.required<number>();
  readonly readOnly = input(false);
  readonly sourceLink = input(null);
  readonly reportSummary = input.required<(text: string | null) => void>();
}

const definition = (overrides: Partial<SectionDefinition> = {}): SectionDefinition => ({
  type: 'test-content',
  kind: 'view',
  displayName: 'Test Content',
  icon: 'markdown',
  createDefaultConfig: () => ({}),
  component: TestContent,
  ...overrides,
});

const render = (
  overrides: Record<string, unknown> = {},
  definitionOverrides: Partial<SectionDefinition> = {},
  rename: (id: string, title: string | null) => Promise<boolean> = async () => true,
) => {
  inputChanges = 0;
  const fixture = TestBed.createComponent(ProjectSectionFrame);
  fixture.componentRef.setInput('section', section(overrides));
  fixture.componentRef.setInput('definition', definition(definitionOverrides));
  fixture.componentRef.setInput('rename', rename);
  fixture.componentRef.setInput('saveConfig', async () => null);
  fixture.componentRef.setInput('projectDataRevision', 0);
  fixture.componentRef.setInput('projectHierarchyRevision', 0);
  fixture.detectChanges();
  return fixture;
};

const query = (fixture: ReturnType<typeof render>, selector: string) =>
  fixture.nativeElement.querySelector(selector) as HTMLElement | null;

describe('ProjectSectionFrame (§31)', () => {
  it('renders always-available SVG chrome and the registered content component', () => {
    const fixture = render();

    expect(query(fixture, '[data-section-drag-handle]')).not.toBeNull();
    expect(query(fixture, '[data-section-collapse]')).not.toBeNull();
    expect(query(fixture, '[data-section-remove]')).not.toBeNull();
    expect(query(fixture, '[data-section-size]')).toBeNull();
    expect(query(fixture, '[data-section-duplicate]')).toBeNull();
    expect(query(fixture, '[data-section-frame]')?.textContent).not.toMatch(/[⠿▸▾â]/);
    expect(query(fixture, '[data-section-drag-handle] svg')).not.toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Test Content');
    expect(query(fixture, '[data-test-save]')).not.toBeNull();
  });

  it('prefers the section’s own title over the definition’s display name', () => {
    const fixture = render({ title: 'This week' });

    expect(fixture.nativeElement.textContent).toContain('This week');
  });

  it('emits collapse and remove intent and forwards content changes without a gateway', () => {
    const fixture = render();
    const frame = fixture.componentInstance;
    const seen: unknown[] = [];
    frame.collapseToggled.subscribe((event) => seen.push(['collapse', event]));
    frame.removeRequested.subscribe((event) => seen.push(['remove', event]));
    fixture.componentRef.setInput('saveConfig', async (id: string, config: SectionConfig) => {
      seen.push(['config', { id, config }]);
      return null;
    });

    query(fixture, '[data-section-collapse]')!.click();
    query(fixture, '[data-section-remove]')!.click();
    // Config-change is the one hop that carries a section's actual content upward.
    query(fixture, '[data-test-save]')!.click();

    expect(seen).toEqual([
      ['collapse', { id: 'section-a', collapsed: true }],
      ['remove', 'section-a'],
      ['config', { id: 'section-a', config: { text: 'edited' } }],
    ]);
  });

  it('keeps the remove control focusable and blocks duplicate removal while pending', () => {
    const fixture = render();
    const remove = query(fixture, '[data-section-remove]') as HTMLButtonElement;
    const requested = vi.fn();
    fixture.componentInstance.removeRequested.subscribe(requested);
    fixture.componentRef.setInput('removalPending', true);
    fixture.detectChanges();

    expect(remove.disabled).toBe(false);
    expect(remove.getAttribute('aria-disabled')).toBe('true');
    remove.click();
    expect(requested).not.toHaveBeenCalled();
  });

  it('hides the content when the section is collapsed', () => {
    const fixture = render({ collapsed: true });

    expect(query(fixture, '[data-section-content]')).toBeNull();
    expect(query(fixture, '[data-section-collapse]')!.getAttribute('aria-expanded')).toBe('false');
  });

  it('does not rebuild the content component on a change-detection pass that changed nothing', () => {
    const fixture = render();
    expect(inputChanges).toBe(1);

    // The invariant directly: the record and the callback keep their identity across reads.
    // `NgComponentOutlet` calls `setInput` for every key on every pass, and only
    // `Object.is` equality stops that from being a change.
    const first = fixture.componentInstance.contentInputs();
    expect(first['sourceLink']).toBeNull();
    expect(first).not.toHaveProperty('onProjectHierarchyChange');
    expect(first.projectHierarchyRevision).toBe(0);
    fixture.detectChanges();
    const second = fixture.componentInstance.contentInputs();
    expect(second).toBe(first);
    expect(second.onConfigChange).toBe(first.onConfigChange);

    fixture.detectChanges();

    // `NgComponentOutlet` re-applies its inputs from `ngDoCheck` on every pass, and only
    // `setInput`'s `Object.is` check stops that from being a change. If the callback or the
    // inputs record were built inline, each pass would be a new identity and this would
    // climb — a self-feeding dirty loop in a zoneless app.
    expect(inputChanges).toBe(1);
  });

  it('offers a settings icon only when the definition has an inspector', () => {
    const withoutInspector = render();
    expect(query(withoutInspector, '[data-section-config]')).toBeNull();

    const withInspector = render({}, { inspectorComponent: TestInspector });
    query(withInspector, '[data-section-config]')!.click();
    withInspector.detectChanges();
    expect(query(withInspector, '[data-test-inspector]')).not.toBeNull();
  });


  it('edits the title inline and commits Enter once, including clearing to the default', async () => {
    const fixture = render({ title: 'Backlog' });
    const seen: unknown[] = [];
    fixture.componentRef.setInput('rename', async (id: string, title: string | null) => {
      seen.push({ id, title });
      return true;
    });
    fixture.detectChanges();
    query(fixture, '[data-section-title-edit]')!.click();
    fixture.detectChanges();
    const input = query(fixture, '[data-section-name]') as HTMLInputElement;
    expect(input.value).toBe('Backlog');

    input.value = 'Shipped';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect(seen).toEqual([{ id: 'section-a', title: 'Shipped' }]);
    expect(query(fixture, '[data-section-name]')).toBeNull();
  });

  it('clears the override for a blank name and restores the persisted name on Escape', async () => {
    const fixture = render({ title: 'Backlog' });
    const rename = vi.fn(async () => true);
    fixture.componentRef.setInput('rename', rename);
    query(fixture, '[data-section-title-edit]')!.click();
    fixture.detectChanges();
    const input = query(fixture, '[data-section-name]') as HTMLInputElement;
    input.value = '   ';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();
    expect(rename).toHaveBeenCalledWith('section-a', null);

    fixture.detectChanges();
    query(fixture, '[data-section-title-edit]')!.click();
    fixture.detectChanges();
    const secondInput = query(fixture, '[data-section-name]') as HTMLInputElement;
    secondInput.value = 'Unsaved';
    secondInput.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    fixture.detectChanges();
    expect(query(fixture, '[data-section-name]')).toBeNull();
    expect(rename).toHaveBeenCalledTimes(1);
  });

  it('keeps failed rename text for correction and exposes keyboard move intent', async () => {
    const fixture = render();
    const rename = vi.fn(async () => false);
    fixture.componentRef.setInput('rename', rename);
    fixture.detectChanges();
    query(fixture, '[data-section-title-edit]')!.click();
    fixture.detectChanges();
    const input = query(fixture, '[data-section-name]') as HTMLInputElement;
    input.value = 'Retained draft';
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await fixture.whenStable();
    fixture.detectChanges();
    expect((query(fixture, '[data-section-name]') as HTMLInputElement).value).toBe('Retained draft');
    expect(query(fixture, '[data-section-name]')).not.toBeNull();

    const moves: unknown[] = [];
    fixture.componentInstance.moveRequested.subscribe((direction) => moves.push(direction));
    query(fixture, '[data-section-drag-handle]')!.dispatchEvent(
      new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }),
    );
    expect(moves).toEqual(['next']);

    expect(fixture.debugElement.query(By.directive(CdkDragHandle))).not.toBeNull();
  });

  it('an unavailable grip (the order still loading) swallows move keys but lets Tab leave it', () => {
    const fixture = render();
    fixture.componentRef.setInput('moveAllowed', false);
    fixture.detectChanges();
    const grip = query(fixture, '[data-section-drag-handle]')!;
    const moves: unknown[] = [];
    fixture.componentInstance.moveRequested.subscribe((direction) => moves.push(direction));

    const arrow = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true });
    const tab = new KeyboardEvent('keydown', { key: 'Tab', bubbles: true, cancelable: true });
    grip.dispatchEvent(arrow);
    grip.dispatchEvent(tab);

    expect(moves).toEqual([]);
    expect(grip.getAttribute('aria-disabled')).toBe('true');
    expect(arrow.defaultPrevented).toBe(true);
    expect(tab.defaultPrevented).toBe(false);
  });

  // Design review round 3 (accessibility, item 5): a move key pressed while a move is pending still reaches the
  // canvas, which queues it, and the grip is not announced as disabled mid-move.
  it('a pending move passes further move keys on to the canvas, and the grip stays enabled', () => {
    const fixture = render();
    fixture.componentRef.setInput('movePending', true);
    fixture.detectChanges();
    const grip = query(fixture, '[data-section-drag-handle]')!;
    const moves: unknown[] = [];
    fixture.componentInstance.moveRequested.subscribe((direction) => moves.push(direction));
    grip.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, cancelable: true }));
    expect(moves).toEqual(['next']);
    expect(grip.getAttribute('aria-disabled')).toBe('false');
  });

  it('returns focus to the title after Enter or Escape settles an inline rename', async () => {
    const fixture = render({ title: 'Backlog' });
    document.body.appendChild(fixture.nativeElement);
    try {
      query(fixture, '[data-section-title-edit]')!.click();
      fixture.detectChanges();
      const input = query(fixture, '[data-section-name]') as HTMLInputElement;
      expect(input.placeholder).toBe('Test Content');
      input.value = 'Shipped';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await fixture.whenStable();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(document.activeElement).toBe(query(fixture, '[data-section-title-edit]'));

      query(fixture, '[data-section-title-edit]')!.click();
      fixture.detectChanges();
      (query(fixture, '[data-section-name]') as HTMLInputElement).dispatchEvent(
        new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }),
      );
      fixture.detectChanges();
      await fixture.whenStable();
      expect(document.activeElement).toBe(query(fixture, '[data-section-title-edit]'));
    } finally {
      fixture.nativeElement.remove();
    }
  });

  /** Slice 33 (Refactor §26.8): a rename's outcome decides focus, never the rename having started. */
  it('keeps focus on a failed rename input, returns Enter to the title, and leaves a blur commit where the user went', async () => {
    let answer = false;
    const rename = vi.fn(async () => answer);
    const fixture = render({ title: 'Backlog' }, {}, rename);
    const elsewhere = document.createElement('button');
    document.body.append(fixture.nativeElement, elsewhere);
    const edit = async (value: string) => {
      query(fixture, '[data-section-title-edit]')!.click();
      fixture.detectChanges();
      const input = query(fixture, '[data-section-name]') as HTMLInputElement;
      input.focus();
      input.value = value;
      return input;
    };
    try {
      const failed = await edit('Rejected draft');
      failed.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await fixture.whenStable();
      fixture.detectChanges();
      await fixture.whenStable();
      expect((query(fixture, '[data-section-name]') as HTMLInputElement).value).toBe('Rejected draft');
      expect(document.activeElement).toBe(query(fixture, '[data-section-name]'));

      answer = true;
      (query(fixture, '[data-section-name]') as HTMLInputElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await fixture.whenStable();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(query(fixture, '[data-section-name]')).toBeNull();
      expect(document.activeElement).toBe(query(fixture, '[data-section-title-edit]'));

      await edit('Chosen by blur');
      elsewhere.focus();
      await fixture.whenStable();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(rename).toHaveBeenLastCalledWith('section-a', 'Chosen by blur');
      expect(document.activeElement).toBe(elsewhere);
    } finally {
      fixture.nativeElement.remove();
      elsewhere.remove();
    }
  });

  // Design review round 3d, must-fix 1: on a folded card the Rename tool is in the DOM but does not show, so focus after
  // Escape or Enter goes to the Section button that shows, not nowhere.
  it('returns focus to the shown Section button after Escape or Enter settles a rename on a folded card', async () => {
    const restore = stubCheckVisibility();
    const fixture = render({ title: 'Backlog' });
    document.body.appendChild(fixture.nativeElement);
    const fold = () => {
      for (const tool of fixture.nativeElement.querySelectorAll('[role="toolbar"] > .tool:not(.section-frame__handle)')) {
        (tool as HTMLElement).style.display = 'none';
      }
    };
    const opener = () => query(fixture, '.section-frame__folded-tools [data-section-menu-open]');
    try {
      fold();
      fixture.componentInstance.beginRename();
      fixture.detectChanges();
      await fixture.whenStable();
      (query(fixture, '[data-section-name]') as HTMLInputElement).dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
      fixture.detectChanges();
      await fixture.whenStable();
      fold();
      expect(document.activeElement).toBe(opener());

      fixture.componentInstance.beginRename();
      fixture.detectChanges();
      await fixture.whenStable();
      const input = query(fixture, '[data-section-name]') as HTMLInputElement;
      input.value = 'Shipped';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await fixture.whenStable();
      fixture.detectChanges();
      await fixture.whenStable();
      expect(document.activeElement).toBe(opener());
    } finally {
      restore();
      fixture.nativeElement.remove();
    }
  });

  /**
   * §34's Todos links land on a container that may be collapsed. Opening it is a property of the
   * visit, not a layout change, so the canonical record the content store is given must still say
   * `collapsed: true` while everything the reader sees says otherwise.
   */
  it('opens a collapsed section for one visit without changing the record it renders', () => {
    const fixture = render({ collapsed: true });
    expect(query(fixture, '[data-section-content]')).toBeNull();

    fixture.componentRef.setInput('transientlyExpanded', true);
    fixture.detectChanges();

    expect(query(fixture, '[data-section-content]')).not.toBeNull();
    expect(query(fixture, '[data-section-collapse]')!.getAttribute('aria-expanded')).toBe('true');
    expect(query(fixture, '[data-section-collapse]')!.getAttribute('aria-label')).toBe('Collapse Test Content');
    expect(query(fixture, '[data-section-frame]')!.classList.contains('section-frame--collapsed')).toBe(false);
    // The canonical section is untouched: this is chrome, not a write.
    expect(fixture.componentInstance.section().collapsed).toBe(true);
  });

  it('reads collapse intent off what the reader can see', () => {
    const fixture = render({ collapsed: true });
    fixture.componentRef.setInput('transientlyExpanded', true);
    fixture.detectChanges();
    const seen: unknown[] = [];
    fixture.componentInstance.collapseToggled.subscribe((event) => seen.push(event));

    query(fixture, '[data-section-collapse]')!.click();

    // Collapse, not "expand again": the section is open on screen.
    expect(seen).toEqual([{ id: 'section-a', collapsed: true }]);
  });

  it('leaves an ordinary frame exactly as it was, and offers a heading a canvas can focus', () => {
    const fixture = render({ collapsed: true });

    expect(query(fixture, '[data-section-content]')).toBeNull();
    expect(query(fixture, '[data-section-collapse]')!.getAttribute('aria-expanded')).toBe('false');
    // Focusable programmatically, and out of the tab order: only a canvas arrival focuses it.
    expect(query(fixture, '[data-section-title]')!.getAttribute('tabindex')).toBe('-1');
  });
});

it('content config writes return the saveConfig result', async () => {
  const fixture = render();
  const refused = { sentence: 'Couldn’t save “Notes”. Try again.', reason: 'refused' };
  const save = vi.fn(async () => refused);
  fixture.componentRef.setInput('saveConfig', save);
  expect(await fixture.componentInstance.contentInputs().onConfigChange({ text: 'draft' })).toBe(refused);
  expect(save).toHaveBeenCalledWith('section-a', { text: 'draft' });
});


describe('slice 76 named section chrome', () => {
  it('names a plain heading and a one-stop ordered toolbar, including optional settings', () => {
    const fixture = render({ title: 'Launch' });
    const heading = query(fixture, '[data-section-title]')!;
    expect(heading.textContent?.trim()).toBe('Launch');
    expect(heading.querySelector('button')).toBeNull();
    expect(heading.querySelector('[aria-hidden="true"]')).not.toBeNull();
    const toolbar = query(fixture, '[role="toolbar"]')!;
    expect(toolbar.getAttribute('aria-label')).toBe('Launch tools');
    expect([...toolbar.querySelectorAll('button')].map((button) => button.getAttribute('aria-label'))).toEqual(['Collapse Launch', 'Move Launch', 'Rename Launch', 'Remove section Launch']);
    expect([...toolbar.querySelectorAll('button')].map((button) => button.tabIndex)).toEqual([0, -1, -1, -1]);
    expect(query(fixture, '[data-section-frame]')!.getAttribute('aria-labelledby')).toBe(heading.id);
    const withSettings = render({}, { inspectorComponent: TestInspector });
    expect(query(withSettings, '[role="toolbar"]')!.querySelectorAll('button').length).toBe(5);
  });

  it('gives each tool an aria-hidden word that begins its unchanged name (Slice 82.2 R1.2)', () => {
    const fixture = render({ title: 'Launch' }, { inspectorComponent: TestInspector });
    const buttons = [...query(fixture, '[role="toolbar"]')!.querySelectorAll('button')];
    const words = buttons.map((button) => button.querySelector('.tool__word'));
    expect(words.map((word) => word?.textContent?.trim())).toEqual(['Collapse', 'Move', 'Rename', 'Settings', 'Remove']);
    expect(words.every((word) => word?.getAttribute('aria-hidden') === 'true')).toBe(true);
    expect(buttons.map((button) => button.getAttribute('aria-label'))).toEqual(['Collapse Launch', 'Move Launch', 'Rename Launch', 'Settings for Launch', 'Remove section Launch']);
  });

  it('fails closed for title clicks except mouse or pen pointerdown; Rename remains while editing', async () => {
    const fixture = render();
    document.body.append(fixture.nativeElement);
    try {
      const title = query(fixture, '[data-section-title]')!;
      const pointer = (type: string) => {
        const event = new Event('pointerdown', { bubbles: true });
        Object.defineProperty(event, 'pointerType', { value: type }); title.dispatchEvent(event);
      };
      title.click(); fixture.detectChanges(); expect(query(fixture, '[data-section-name]')).toBeNull();
      pointer('touch'); title.click(); fixture.detectChanges(); expect(query(fixture, '[data-section-name]')).toBeNull();
      pointer('mouse'); title.click(); fixture.detectChanges(); await fixture.whenStable();
      expect(query(fixture, '[data-section-name]')).not.toBeNull();
      const rename = query(fixture, '[data-section-title-edit]')!;
      const down = new Event('pointerdown', { bubbles: true, cancelable: true });
      rename.dispatchEvent(down); expect(down.defaultPrevented).toBe(true);
      rename.click();
      expect(document.activeElement).toBe(query(fixture, '[data-section-name]'));
    } finally { fixture.nativeElement.remove(); }
  });

  it('prefills and selects the default and treats unchanged Enter and blur as no write', async () => {
    const rename = vi.fn(async () => true);
    const fixture = render({}, {}, rename);
    document.body.append(fixture.nativeElement);
    try {
      query(fixture, '[data-section-title-edit]')!.click(); fixture.detectChanges(); await fixture.whenStable();
      const field = query(fixture, '[data-section-name]') as HTMLInputElement;
      expect(field.value).toBe('Test Content'); expect(field.selectionStart).toBe(0); expect(field.selectionEnd).toBe(field.value.length);
      field.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
      await fixture.whenStable(); fixture.detectChanges(); expect(rename).not.toHaveBeenCalled();
      query(fixture, '[data-section-title-edit]')!.click(); fixture.detectChanges();
      (query(fixture, '[data-section-name]') as HTMLInputElement).dispatchEvent(new Event('blur'));
      await fixture.whenStable(); expect(rename).not.toHaveBeenCalled();
    } finally { fixture.nativeElement.remove(); }
  });

  it('roves horizontally without moving the placement and follows programmatic focus', () => {
    const fixture = render(); document.body.append(fixture.nativeElement);
    try {
      const move = query(fixture, '[data-section-drag-handle]')!;
      const moves = vi.fn(); fixture.componentInstance.moveRequested.subscribe(moves);
      move.focus();
      expect(move.tabIndex).toBe(0);
      move.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      expect(moves).not.toHaveBeenCalled(); expect(document.activeElement).toBe(query(fixture, '[data-section-title-edit]'));
      move.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
      move.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
      expect(moves.mock.calls).toEqual([['previous'], ['next']]);
    } finally { fixture.nativeElement.remove(); }
  });

  it('pins a collapse failure by the frame, named by the section and watched by its sentence (Slice 78, §24)', () => {
    const fixture = render();
    const pinned = fixture.debugElement.query(By.directive(PinnedFailureDirective));
    const pin = pinned.injector.get(PinnedFailureDirective);
    expect(pinned.nativeElement).toBe(query(fixture, '[data-section-frame]'));
    expect(pin.appPinnedFailure()).toBeNull();
    const failure = { sentence: 'Couldn’t collapse “Launch notes”. Try again.', reason: null };
    fixture.componentRef.setInput('collapseError', failure); fixture.detectChanges();
    const sentence = query(fixture, '[role="alert"]')!;
    expect(pin.appPinnedFailure()).toBe(failure);
    expect(pin.pinnedFailureSubject()).toBe(fixture.componentInstance.name());
    expect(pin.pinnedFailureSentence()).toBe(sentence.id);
    expect(query(fixture, '[data-section-collapse]')!.getAttribute('aria-describedby')).toBe(sentence.id);
  });

  it('links a frame collapse alert and exposes its pending state', () => {
    const fixture = render(); fixture.componentRef.setInput('collapseError', { sentence: 'Couldn’t collapse “Launch notes”. Try again.', reason: 'The server did not answer.' }); fixture.componentRef.setInput('collapsePending', true); fixture.detectChanges();
    const alert = query(fixture, '[role="alert"]')!;
    expect(alert.textContent?.trim()).toBe('Couldn’t collapse “Launch notes”. Try again.');
    // The reason is a closed Details beside the described sentence (Slice 78).
    expect(alert.parentElement!.querySelector('details')?.textContent).toContain('The server did not answer.');
    expect(query(fixture, '[data-section-collapse]')!.getAttribute('aria-describedby')).toBe(alert.id);
    expect(query(fixture, '[data-section-collapse]')!.getAttribute('aria-busy')).toBe('true');
    expect(query(fixture, '[data-section-frame]')!.getAttribute('aria-busy')).toBe('true');
  });

  describe('read-only (Slice 79, §26, §31)', () => {
    const readOnly = (overrides: Record<string, unknown> = {}) => {
      const fixture = render(overrides, { inspectorComponent: TestInspector });
      fixture.componentRef.setInput('readOnly', true);
      fixture.detectChanges();
      return fixture;
    };

    it('has no rename, settings, remove or drag handle, and passes readOnly to its content', () => {
      const fixture = readOnly();
      for (const hook of ['[data-section-title-edit]', '[data-section-config]', '[data-section-remove]', '[data-section-drag-handle]']) {
        expect(query(fixture, hook), hook).toBeNull();
      }
      expect(fixture.debugElement.query(By.directive(CdkDragHandle))).toBeNull();
      expect(fixture.debugElement.query(By.directive(TestContent)).componentInstance.readOnly()).toBe(true);
      // A pointer click on the title starts no rename.
      const title = query(fixture, '[data-section-title]')!;
      title.dispatchEvent(new PointerEvent('pointerdown', { pointerType: 'mouse' }));
      title.click(); fixture.detectChanges();
      expect(query(fixture, '[data-section-name]')).toBeNull();
    });

    it('keeps collapse, toggling the view locally without a section write (Q4 (a))', () => {
      const fixture = readOnly();
      const toggled = vi.fn();
      fixture.componentInstance.collapseToggled.subscribe(toggled);
      const collapse = query(fixture, '[data-section-collapse]')!;
      expect(collapse.getAttribute('aria-expanded')).toBe('true');
      collapse.click(); fixture.detectChanges();
      expect(collapse.getAttribute('aria-expanded')).toBe('false');
      expect(query(fixture, '[data-section-content]')).toBeNull();
      collapse.click(); fixture.detectChanges();
      expect(query(fixture, '[data-section-content]')).not.toBeNull();
      expect(toggled).not.toHaveBeenCalled();
    });

    it('starts from the stored state, keeps the local view across a re-read, and resets when the stored state changes', () => {
      const fixture = readOnly({ collapsed: true });
      const collapse = () => query(fixture, '[data-section-collapse]')!;
      expect(collapse().getAttribute('aria-expanded')).toBe('false');
      collapse().click(); fixture.detectChanges();
      expect(query(fixture, '[data-section-content]')).not.toBeNull();
      // A quiet re-read hands a fresh record with the same stored state: the local view stays.
      fixture.componentRef.setInput('section', section({ collapsed: true })); fixture.detectChanges();
      expect(query(fixture, '[data-section-content]')).not.toBeNull();
      fixture.componentRef.setInput('section', section({ collapsed: false })); fixture.detectChanges();
      fixture.componentRef.setInput('section', section({ collapsed: true })); fixture.detectChanges();
      expect(collapse().getAttribute('aria-expanded')).toBe('false');
      expect(query(fixture, '[data-section-content]')).toBeNull();
    });

    it('lets a local collapse close a section the canvas opened for this visit', () => {
      const fixture = readOnly({ collapsed: true });
      fixture.componentRef.setInput('transientlyExpanded', true); fixture.detectChanges();
      expect(query(fixture, '[data-section-content]')).not.toBeNull();
      query(fixture, '[data-section-collapse]')!.click(); fixture.detectChanges();
      expect(query(fixture, '[data-section-content]')).toBeNull();
    });

    it('closes an open settings panel and rename when the page turns read-only', () => {
      const fixture = render({}, { inspectorComponent: TestInspector });
      query(fixture, '[data-section-config]')!.click(); fixture.detectChanges();
      query(fixture, '[data-section-title-edit]')!.click(); fixture.detectChanges();
      expect(query(fixture, '[data-section-inspector]')).not.toBeNull();
      expect(query(fixture, '[data-section-name]')).not.toBeNull();
      fixture.componentRef.setInput('readOnly', true); fixture.detectChanges();
      expect(query(fixture, '[data-section-inspector]')).toBeNull();
      expect(query(fixture, '[data-section-name]')).toBeNull();
    });

    it('makes collapse the toolbar\'s one tab stop', () => {
      const fixture = readOnly();
      expect(query(fixture, '[data-section-collapse]')!.getAttribute('tabindex')).toBe('0');
      expect(fixture.nativeElement.querySelectorAll('.section-frame__controls [tabindex="0"]')).toHaveLength(1);
    });

    it('closes a rename that was saving when the page turned read-only, once the save settles', async () => {
      let settle!: (saved: boolean) => void;
      const fixture = render({}, {}, () => new Promise<boolean>((resolve) => { settle = resolve; }));
      query(fixture, '[data-section-title-edit]')!.click(); fixture.detectChanges();
      const input = query(fixture, '[data-section-name]') as HTMLInputElement;
      input.value = 'Renamed';
      input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' })); fixture.detectChanges();
      fixture.componentRef.setInput('readOnly', true); fixture.detectChanges();
      expect(query(fixture, '[data-section-name]')).not.toBeNull();
      settle(false); await fixture.whenStable(); fixture.detectChanges();
      expect(query(fixture, '[data-section-name]')).toBeNull();
    });

    it('starts from the stored state again after a read-only, live, read-only round trip', () => {
      const fixture = readOnly();
      query(fixture, '[data-section-collapse]')!.click(); fixture.detectChanges();
      fixture.componentRef.setInput('readOnly', false); fixture.detectChanges();
      fixture.componentRef.setInput('readOnly', true); fixture.detectChanges();
      expect(query(fixture, '[data-section-content]')).not.toBeNull();
    });

    it('drops the local view when the page becomes editable again', () => {
      const fixture = readOnly();
      query(fixture, '[data-section-collapse]')!.click(); fixture.detectChanges();
      fixture.componentRef.setInput('readOnly', false); fixture.detectChanges();
      expect(query(fixture, '[data-section-content]')).not.toBeNull();
      expect(query(fixture, '[data-section-title-edit]')).not.toBeNull();
      expect(fixture.debugElement.query(By.directive(TestContent)).componentInstance.readOnly()).toBe(false);
    });
  });
});

describe('the header summary (Slice 79, L4-023)', () => {
  const summaryContent = (fixture: ReturnType<typeof render>) =>
    fixture.debugElement.query(By.directive(TestSummaryContent)).componentInstance as TestSummaryContent;

  it('sets reportSummary only on a summary type, so an ordinary section logs no NG0303', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const fixture = render();
      expect(fixture.componentInstance.contentInputs()).not.toHaveProperty('reportSummary');
      expect(query(fixture, '[data-section-summary]')).toBeNull();
      expect(error.mock.calls.flat().join(' ')).not.toContain('NG0303');
    } finally {
      error.mockRestore();
    }
  });

  it('renders the reported text after the name, outside the heading, and clears it on null', () => {
    const fixture = render({}, { summary: true, component: TestSummaryContent });
    const inputs = fixture.componentInstance.contentInputs();
    expect(query(fixture, '[data-section-summary]')).toBeNull();

    summaryContent(fixture).reportSummary()('3 tasks');
    fixture.detectChanges();
    const summary = query(fixture, '[data-section-summary]')!;
    expect(summary.textContent?.trim()).toBe('3 tasks');
    expect(query(fixture, '[data-section-title]')!.nextElementSibling).toBe(summary);
    // The heading, and so the section's accessible name, is still the name alone.
    expect(query(fixture, '[data-section-title]')!.textContent?.trim()).toBe('Test Content');
    // The callback is a stable class property: reporting does not rebuild the inputs record.
    expect(fixture.componentInstance.contentInputs()).toBe(inputs);

    summaryContent(fixture).reportSummary()(null);
    fixture.detectChanges();
    expect(query(fixture, '[data-section-summary]')).toBeNull();
  });

  it('forgets the count when the content goes away, so a collapsed section shows none', () => {
    const fixture = render({}, { summary: true, component: TestSummaryContent });
    summaryContent(fixture).reportSummary()('3 tasks');
    fixture.detectChanges();
    fixture.componentRef.setInput('section', section({ collapsed: true }));
    fixture.detectChanges();
    fixture.detectChanges();
    expect(query(fixture, '[data-section-summary]')).toBeNull();
  });

  it('keeps the name and its count on one row that wraps the tools below at 375 as before, the name truncating beside the count', () => {
    const fixture = render({ title: 'A very long section name that cannot fit beside its tools at 375' }, { summary: true, component: TestSummaryContent });
    summaryContent(fixture).reportSummary()('12 tasks');
    fixture.detectChanges();
    const row = query(fixture, '.section-frame__name-row')!;
    const header = getComputedStyle(query(fixture, '.section-frame__header')!);
    const title = getComputedStyle(query(fixture, '[data-section-title]')!);
    const summary = getComputedStyle(query(fixture, '[data-section-summary]')!);
    const controls = getComputedStyle(query(fixture, '.section-frame__controls')!);
    expect(header.flexWrap).toBe('wrap');
    expect(query(fixture, '[data-section-title]')!.parentElement).toBe(row);
    expect(query(fixture, '[data-section-title]')!.nextElementSibling).toBe(query(fixture, '[data-section-summary]'));
    expect([getComputedStyle(row).flexGrow, getComputedStyle(row).minWidth]).toEqual(['1', '0px']);
    expect([title.overflow, title.whiteSpace, title.minWidth]).toEqual(['hidden', 'nowrap', '0px']);
    expect([summary.flexShrink, summary.whiteSpace]).toEqual(['0', 'nowrap']);
    // The toolbar still wraps below as a whole first (its basis is its own width); on its own line it may shrink and
    // wrap its tools, at the line's end, in a card too narrow for it (design review round 3b, items 4 and 5).
    expect([controls.flexBasis, controls.flexShrink, controls.flexWrap, controls.marginInlineStart]).toEqual(['auto', '1', 'wrap', 'auto']);
  });
});

describe('task arrival (Slice 82.1, R2.2)', () => {
  it('gives the arrival inputs only to an arrival type, so a Markdown section gets none (no NG0303)', () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const fixture = render();
      fixture.componentRef.setInput('arrival', { key: 'k', taskId: 'task-1' });
      fixture.detectChanges();
      expect(fixture.componentInstance.contentInputs()).not.toHaveProperty('arrival');
      expect(fixture.componentInstance.contentInputs()).not.toHaveProperty('reportArrival');
      expect(error.mock.calls.flat().join(' ')).not.toContain('NG0303');
      fixture.destroy();
      // Collapsed, so the test content (which declares no arrival inputs) is not mounted.
      const marked = render({ collapsed: true }, { arrival: true });
      const report = vi.fn();
      marked.componentRef.setInput('arrival', { key: 'k', taskId: 'task-1' });
      marked.componentRef.setInput('reportArrival', report);
      marked.detectChanges();
      const inputs = marked.componentInstance.contentInputs();
      expect(inputs.arrival).toEqual({ key: 'k', taskId: 'task-1' });
      expect(inputs.reportArrival).toBe(report);
      expect(inputs.arrivalMayMove!()).toBe(false);
    } finally {
      error.mockRestore();
    }
  });

  it('renders arrivalNote after the header as a status the h2 is described by', () => {
    const fixture = render();
    expect(query(fixture, '[data-section-arrival-note]')).toBeNull();
    expect(query(fixture, '[data-section-title]')!.hasAttribute('aria-describedby')).toBe(false);
    fixture.componentRef.setInput('arrivalNote', 'The task this link points at isn’t in this list any more.');
    fixture.detectChanges();
    const note = query(fixture, '[data-section-arrival-note]')!;
    expect(note.getAttribute('role')).toBe('status');
    expect(query(fixture, 'header')!.nextElementSibling).toBe(note);
    expect(query(fixture, '[data-section-title]')!.getAttribute('aria-describedby')).toBe(note.id);
  });
});

// Slice 85.1 R8 (C85-L1-006, W2-011, W2-012; Open question 2 (a)): on touch the tool row is one
// labelled "Section" button whose menu names every tool in words before it acts.
describe('ProjectSectionFrame on touch (85.1 R8)', () => {
  let original: typeof globalThis.matchMedia;
  beforeEach(() => {
    original = globalThis.matchMedia;
    Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: (query: string) => ({
      matches: query.includes('pointer: coarse'), media: query, addEventListener: () => {}, removeEventListener: () => {},
    }) });
    Object.defineProperty(HTMLElement.prototype, 'showPopover', { configurable: true, writable: true, value(this: HTMLElement) { this.dispatchEvent(Object.assign(new Event('toggle'), { newState: 'open', oldState: 'closed' })); } });
    Object.defineProperty(HTMLElement.prototype, 'hidePopover', { configurable: true, writable: true, value(this: HTMLElement) { this.dispatchEvent(Object.assign(new Event('toggle'), { newState: 'closed', oldState: 'open' })); } });
  });
  afterEach(() => {
    Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: original });
    Reflect.deleteProperty(HTMLElement.prototype, 'showPopover');
    Reflect.deleteProperty(HTMLElement.prototype, 'hidePopover');
  });
  const items = (fixture: ReturnType<typeof render>) =>
    [...(fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>('[data-section-menu] [role="menuitem"]')];

  it('renders one Section button and no tool row', () => {
    const fixture = render({}, { inspectorComponent: TestInspector });
    const element = fixture.nativeElement as HTMLElement;
    const open = element.querySelector<HTMLButtonElement>('[data-section-menu-open]')!;
    expect(open).not.toBeNull();
    expect(open.textContent?.trim()).toBe('Section');
    expect(open.getAttribute('aria-label')).toBe('Section tools for Test Content');
    expect(open.getAttribute('aria-haspopup')).toBe('menu');
    expect(open.querySelector('app-icon')?.getAttribute('name')).toBe('more');
    expect(element.querySelector('.section-frame__controls .tool')).toBeNull();
    expect(element.querySelector('[data-section-remove]')).toBeNull();
  });

  it('names Collapse, Move up, Move down, Rename, Settings and Remove, in order; Move up is unavailable first, with its reason', () => {
    const fixture = render({}, { inspectorComponent: TestInspector });
    fixture.componentRef.setInput('first', true);
    fixture.detectChanges();
    const names = items(fixture).map((item) => item.querySelector('.menu__label')?.textContent?.trim());
    expect(names).toEqual(['Collapse', 'Move up', 'Move down', 'Rename', 'Settings', 'Remove']);
    const up = items(fixture)[1]!;
    expect(up.getAttribute('aria-disabled')).toBe('true');
    expect(up.textContent).toContain('Already first');
    expect(items(fixture)[2]!.hasAttribute('aria-disabled')).toBe(false);
  });

  it('acts through the frame’s own intents', () => {
    const fixture = render({}, { inspectorComponent: TestInspector });
    const moved = vi.fn();
    const removed = vi.fn();
    const collapsed = vi.fn();
    fixture.componentInstance.moveRequested.subscribe(moved);
    fixture.componentInstance.removeRequested.subscribe(removed);
    fixture.componentInstance.collapseToggled.subscribe(collapsed);
    const byName = (name: string) => items(fixture).find((item) => item.querySelector('.menu__label')?.textContent?.trim() === name)!;
    byName('Move down').click();
    expect(moved).toHaveBeenCalledWith('next');
    byName('Collapse').click();
    expect(collapsed).toHaveBeenCalledWith({ id: 'section-a', collapsed: true });
    byName('Remove').click();
    expect(removed).toHaveBeenCalledWith('section-a');
    byName('Rename').click();
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).querySelector('[data-section-name]')).not.toBeNull();
  });

  // Slice 85.2 K2: the Settings item says its state, takes focus into the panel, and Collapse names its error.
  it('reads Hide settings while the panel is open', () => {
    const fixture = render({}, { inspectorComponent: TestFieldInspector });
    const settings = () => items(fixture).find((item) => item.getAttribute('data-section-menu-item') === 'settings')!;
    expect(settings().querySelector('.menu__label')?.textContent?.trim()).toBe('Settings');
    settings().click();
    fixture.detectChanges();
    expect(settings().querySelector('.menu__label')?.textContent?.trim()).toBe('Hide settings');
  });

  it('moves focus into the panel’s first field when Settings opens it, and back to the opener when it closes', async () => {
    const fixture = render({}, { inspectorComponent: TestFieldInspector });
    document.body.append(fixture.nativeElement);
    const settings = () => items(fixture).find((item) => item.getAttribute('data-section-menu-item') === 'settings')!;
    settings().click();
    await fixture.whenStable();
    fixture.detectChanges();
    expect(document.activeElement).toBe((fixture.nativeElement as HTMLElement).querySelector('[data-test-field]'));

    settings().click();
    await fixture.whenStable();
    expect(document.activeElement).toBe((fixture.nativeElement as HTMLElement).querySelector('[data-section-menu-open]'));
    (fixture.nativeElement as HTMLElement).remove();
  });

  it('describes the Collapse item by the collapse error while it shows', () => {
    const fixture = render({}, { inspectorComponent: TestInspector });
    const collapse = () => items(fixture).find((item) => item.getAttribute('data-section-menu-item') === 'collapse')!;
    expect(collapse().hasAttribute('aria-describedby')).toBe(false);
    fixture.componentRef.setInput('collapseError', { sentence: 'Couldn’t collapse the section. Try again.', reason: 'offline' });
    fixture.detectChanges();
    expect(collapse().getAttribute('aria-describedby')).toBe('section-collapse-error-section-a');
    expect((fixture.nativeElement as HTMLElement).querySelector('#section-collapse-error-section-a')).not.toBeNull();
  });

  it('offers a read-only section only Collapse', () => {
    const fixture = render();
    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();
    expect(items(fixture).map((item) => item.querySelector('.menu__label')?.textContent?.trim())).toEqual(['Collapse']);
  });
});

// Slice 85.5 (design review round 1, R4; WCAG 2.5.7): the width as a menu of radios on every pointer, through the
// canvas's resize commit. A fine pointer's toolbar has a Width tool; touch's Section menu a Width submenu.
describe('ProjectSectionFrame — Width (Slice 85.5)', () => {
  beforeEach(() => {
    Object.defineProperty(HTMLElement.prototype, 'showPopover', { configurable: true, writable: true, value(this: HTMLElement) { this.dispatchEvent(Object.assign(new Event('toggle'), { newState: 'open', oldState: 'closed' })); } });
    Object.defineProperty(HTMLElement.prototype, 'hidePopover', { configurable: true, writable: true, value(this: HTMLElement) { this.dispatchEvent(Object.assign(new Event('toggle'), { newState: 'closed', oldState: 'open' })); } });
  });
  afterEach(() => {
    Reflect.deleteProperty(HTMLElement.prototype, 'showPopover');
    Reflect.deleteProperty(HTMLElement.prototype, 'hidePopover');
  });

  it('offers no Width without a width mode (read-only or below 48rem)', () => {
    const fixture = render();
    expect(query(fixture, '[data-section-width]')).toBeNull();
    expect(query(fixture, '[data-width-menu]')).toBeNull();
  });

  it('a fine pointer’s Width tool opens the radios on the saved width, and a choice is handed to the canvas', () => {
    const fixture = render({ columnSpan: 8 });
    fixture.componentRef.setInput('widthMode', 'grid');
    fixture.detectChanges();
    document.body.append(fixture.nativeElement);
    const chosen = vi.fn();
    fixture.componentInstance.widthChosen.subscribe(chosen);
    const tool = query(fixture, '[role="toolbar"] [data-section-width]')!;
    expect(tool.getAttribute('aria-label')).toBe('Width of Test Content');
    expect(tool.getAttribute('aria-haspopup')).toBe('menu');
    expect(tool.tabIndex).toBe(-1);
    expect(query(fixture, '[role="toolbar"] [data-width-menu]')).toBeNull();
    tool.click();
    fixture.detectChanges();
    expect(tool.getAttribute('aria-expanded')).toBe('true');
    // The toolbar's own submenu, not the folded Section menu's (round 3c).
    const radios = [...fixture.nativeElement.querySelectorAll('header > app-width-menu [role="menuitemradio"]')] as HTMLElement[];
    expect(document.activeElement).toBe(radios[2]);
    radios[0]!.click();
    fixture.detectChanges();
    expect(chosen).toHaveBeenCalledWith(4);
    expect(document.activeElement).toBe(tool);
    fixture.nativeElement.remove();
  });

  it('a fine pointer also has the folded Section menu, outside the toolbar, holding every tool; a read-only one has none (round 3c)', () => {
    // A container query shows it, and hides the separate tools but the grip, in a card about 218 px wide or less.
    const fixture = render({ columnSpan: 4 });
    fixture.componentRef.setInput('widthMode', 'grid');
    fixture.detectChanges();
    const folded = query(fixture, 'header > app-section-tools-menu.section-frame__folded-tools')!;
    expect(folded).not.toBeNull();
    expect(query(fixture, '[role="toolbar"] [data-section-menu-open]')).toBeNull();
    expect(query(fixture, '[role="toolbar"]')!.classList).toContain('section-frame__controls--foldable');
    expect(folded.querySelector('[data-section-menu-open]')!.getAttribute('aria-label')).toBe('Section tools for Test Content');
    const keys = [...folded.querySelectorAll('[data-section-menu-item]')].map((entry) => entry.getAttribute('data-section-menu-item'));
    expect(keys).toEqual(['collapse', 'move-up', 'move-down', 'width', 'rename', 'remove']);
    fixture.componentRef.setInput('readOnly', true);
    fixture.detectChanges();
    expect(query(fixture, 'app-section-tools-menu')).toBeNull();
    expect(query(fixture, '[role="toolbar"]')!.classList).not.toContain('section-frame__controls--foldable');
  });

  describe('on touch', () => {
    let original: typeof globalThis.matchMedia;
    beforeEach(() => {
      original = globalThis.matchMedia;
      Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: (query: string) => ({
        matches: query.includes('pointer: coarse'), media: query, addEventListener: () => {}, removeEventListener: () => {},
      }) });
    });
    afterEach(() => {
      Object.defineProperty(globalThis, 'matchMedia', { configurable: true, writable: true, value: original });
    });

    it('the Section menu names Width after Move down with its value, and its submenu chooses', () => {
      const fixture = render({ columnSpan: 6 });
      fixture.componentRef.setInput('widthMode', 'flow');
      fixture.detectChanges();
      document.body.append(fixture.nativeElement);
      const chosen = vi.fn();
      fixture.componentInstance.widthChosen.subscribe(chosen);
      const element = fixture.nativeElement as HTMLElement;
      const items = [...element.querySelectorAll<HTMLElement>('[data-section-menu] [role="menuitem"]')];
      expect(items.map((item) => item.querySelector('.menu__label')?.textContent?.trim()))
        .toEqual(['Collapse', 'Move up', 'Move down', 'Width', 'Rename', 'Remove']);
      const width = items[3]!;
      expect(width.getAttribute('aria-haspopup')).toBe('menu');
      expect(width.textContent).toContain('Half');
      // Design review round 3, item 10: a trailing chevron says it opens a submenu.
      expect(width.lastElementChild?.matches('app-icon.menu__submenu')).toBe(true);
      width.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true }));
      fixture.detectChanges();
      const radios = [...element.querySelectorAll<HTMLElement>('[data-section-menu] [data-width-menu] [role="menuitemradio"]')];
      expect(radios.map((radio) => radio.textContent?.trim())).toEqual(['One third', 'Half', 'Two thirds', 'Full width']);
      expect(document.activeElement).toBe(radios[1]);
      radios[1]!.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true }));
      expect(document.activeElement).toBe(width);
      width.click();
      radios[3]!.click();
      fixture.detectChanges();
      expect(chosen).toHaveBeenCalledWith(12);
      expect(document.activeElement).toBe(element.querySelector('[data-section-menu-open]'));
      fixture.nativeElement.remove();
    });
  });
});

// Slice 85.5 step 6a (design review round 2, item 19): in grid, Up and Down still move one place in the order, which
// is the grid's reading order; the grip says so in a hint shown with its keyboard focus and named as its description.
describe('ProjectSectionFrame — the grid grip’s hint (Slice 85.5, step 6a)', () => {
  it('in grid the grip is described by the reading-order hint', () => {
    const fixture = render();
    fixture.componentRef.setInput('widthMode', 'grid');
    fixture.detectChanges();
    const grip = query(fixture, '[data-section-drag-handle]')!;
    const id = grip.getAttribute('aria-describedby');
    expect(id).toBeTruthy();
    const hint = fixture.nativeElement.querySelector(`[id="${id}"]`) as HTMLElement;
    expect(hint.textContent?.trim()).toBe('Up and Down move in reading order.');
    expect(hint.getAttribute('role')).toBe('tooltip');
    // It follows the grip, so the grip's keyboard focus shows it.
    expect(grip.nextElementSibling).toBe(hint);
  });

  // Design review round 3 (accessibility, item 6): in flow the grip says what its keys do too, with no visible hint.
  it('in flow, and without a width mode, the grip is described by "Up and Down move it one place." with no visible hint', () => {
    const fixture = render();
    for (const mode of ['flow', null] as const) {
      fixture.componentRef.setInput('widthMode', mode);
      fixture.detectChanges();
      const grip = query(fixture, '[data-section-drag-handle]')!;
      const id = grip.getAttribute('aria-describedby');
      expect(id).toBeTruthy();
      const description = fixture.nativeElement.querySelector(`[id="${id}"]`) as HTMLElement;
      expect(description.textContent?.trim()).toBe('Up and Down move it one place.');
      expect(description.classList).toContain('visually-hidden');
      expect(query(fixture, 'app-move-hint')).toBeNull();
    }
  });

  it('Escape hides it with focus kept (WCAG 1.4.13); leaving the grip resets it', () => {
    const fixture = render();
    fixture.componentRef.setInput('widthMode', 'grid');
    fixture.detectChanges();
    const grip = query(fixture, '[data-section-drag-handle]')!;
    const escape = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true });
    grip.dispatchEvent(escape);
    fixture.detectChanges();
    expect(query(fixture, 'app-move-hint')!.classList).toContain('move-hint--dismissed');
    grip.dispatchEvent(new FocusEvent('focusout', { bubbles: true }));
    fixture.detectChanges();
    expect(query(fixture, 'app-move-hint')!.classList).not.toContain('move-hint--dismissed');
  });
});
