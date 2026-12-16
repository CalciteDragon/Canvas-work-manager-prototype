import { CdkDragHandle } from '@angular/cdk/drag-drop';
import { NgComponentOutlet } from '@angular/common';
import {
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  Injector,
  afterNextRender,
  computed,
  effect,
  inject,
  input,
  linkedSignal,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { nameOf, type ProjectLayoutMode, type ProjectSection, type SectionColumnSpan, type SectionConfig, type SectionId } from '@cwm/contracts';
import { SECTION_FRAME_NAME } from '../section-frame-name';
import { READ_ONLY_CONFIG, type ArrivalOutcome, type SectionContentInputs, type TaskArrival } from '../section-contract';
import type { SectionDefinition } from '../registry';
import { Icon } from '../../../../shared/components/icon/icon';
import { FailureMessage } from '../../../../shared/feedback/failure-message';
import type { Failure } from '../../../../shared/feedback/failure';
import { PinnedFailureDirective } from '../../../../shared/feedback/pinned-failure.directive';
import { toolbarKeydown, toolbarFocusin } from '../../canvas-chrome/toolbar-keys';
import { moveDirectionFor } from '../../canvas-chrome/move-keys';
import { coarsePointer } from '../../canvas-chrome/coarse-pointer';
import { FLOW_MOVE_HINT, MoveHint } from '../../canvas-chrome/move-hint';
import { SectionToolsMenu, type SectionToolItem, type SectionWidthChoice } from '../../canvas-chrome/section-tools-menu';
import { WidthMenu, type WidthMenuClose } from '../../canvas-chrome/width-menu';
import { RENAME_ANCHOR, focusFirstShown } from '../../canvas-chrome/shown-focus';

let nextWidthId = 0;

/**
 * §31's always-available section chrome. It emits intent and never touches a gateway, so one
 * frame can carry the affordances for every registered section type.
 */
@Component({
  selector: 'app-project-section-frame',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkDragHandle, NgComponentOutlet, Icon, FailureMessage, PinnedFailureDirective, SectionToolsMenu, WidthMenu, MoveHint],
  templateUrl: './project-section-frame.html',
  styleUrl: './project-section-frame.scss',
  // Content names itself from what this frame displays (slice 72, L5-004).
  providers: [{ provide: SECTION_FRAME_NAME, useFactory: () => inject(ProjectSectionFrame).name }],
})
export class ProjectSectionFrame {
  readonly section = input.required<ProjectSection>();
  readonly definition = input.required<SectionDefinition>();
  readonly collapsePending = input(false);
  readonly collapseError = input<Failure | null>(null);
  readonly toolbarKeydown = toolbarKeydown;
  readonly toolbarFocusin = toolbarFocusin;
  private titlePointerType = '';
  readonly movePending = input(false);
  readonly moveAllowed = input(true);
  readonly removalPending = input(false);
  /** First or last on its canvas: Move up or Move down says why it cannot act (Slice 85.1 R8). */
  readonly first = input(false);
  readonly last = input(false);
  /** Slice 85.1 R8: on touch the tool row is one "Section" button and its menu. */
  protected readonly touch = coarsePointer();
  readonly projectDataRevision = input.required<number>();
  readonly projectHierarchyRevision = input.required<number>();
  /**
   * Open for this visit only, because something navigated to this container (§34's Todos
   * links land on a section that may be collapsed).
   */
  readonly transientlyExpanded = input<boolean>(false);
  /**
   * The project or an ancestor is archived (Slice 79): no rename, settings, remove or drag,
   * and collapse toggles a local view that is never saved (Open question 4 (a)).
   */
  readonly readOnly = input(false);

  /**
   * The canvas's layout where this placement's width can change here (Slice 85.5: not read-only, 48rem or wider), or
   * `null`: a fine pointer's toolbar then has a Width tool, touch's Section menu a Width submenu (WCAG 2.5.7).
   */
  readonly widthMode = input<ProjectLayoutMode | null>(null);
  /** A new width from the Width menu, which the canvas commits as a resize. */
  readonly widthChosen = output<SectionColumnSpan>();
  protected readonly widthChoice = computed<SectionWidthChoice | null>(() => {
    const mode = this.widthMode();
    return mode === null ? null : { mode, span: this.section().columnSpan };
  });
  protected readonly widthAnchor = `--width-${nextWidthId++}`;
  /** The grid grip's hint (Slice 85.5 step 6a): its id, and whether Escape hid it until the grip loses focus. */
  protected readonly moveHintId = `move-hint-${nextWidthId++}`;
  /** Flow's grip description (a visually hidden text; grid shows `MoveHint`). */
  protected readonly flowMoveHint = FLOW_MOVE_HINT;
  protected readonly moveHintDismissed = signal(false);
  /** Choosing or going back returns focus to the Width tool; a light dismiss leaves it where the pointer put it. */
  protected widthClosed(reason: WidthMenuClose): void {
    if (reason !== 'dismiss') this.widthTool()?.nativeElement.focus();
  }
  protected readonly widthMenu = viewChild(WidthMenu);
  private readonly widthTool = viewChild<ElementRef<HTMLElement>>('widthTool');
  /** A task link's arrival, passed only to an `arrival: true` type (Slice 82.1, R2.2). */
  readonly arrival = input<TaskArrival | null>(null);
  readonly reportArrival = input<((key: string, outcome: ArrivalOutcome, fromDestroy?: true) => void) | null>(null);
  readonly arrivalMayMove = input<(() => boolean) | null>(null);
  /** "The task this link points at isn’t in this list any more.", under the header (Slice 82.1). */
  readonly arrivalNote = input<string | null>(null);
  /** The promise result lets the frame retain its draft when a rename is refused. */
  readonly rename = input.required<(id: SectionId, title: string | null) => Promise<boolean>>();

  readonly collapseToggled = output<{ id: SectionId; collapsed: boolean }>();
  readonly moveRequested = output<'previous' | 'next'>();
  readonly removeRequested = output<SectionId>();
  /** Awaited content writes retain a draft on refusal. */
  readonly saveConfig = input.required<(id: SectionId, config: SectionConfig) => Promise<Failure | null>>();
  readonly onOpenArchive = input<(returnTo: HTMLElement) => void>(() => {});
  readonly projectDataChanged = output<void>();

  readonly configOpen = signal(false);
  readonly editingName = signal(false);
  readonly nameDraft = signal('');
  readonly renamePending = signal(false);
  readonly name = computed(() => nameOf(this.section()));
  /** What a `summary: true` content reported for the header, such as "12 tasks" (Slice 79). */
  readonly summary = signal<string | null>(null);
  /** A collapsed section's content is not mounted, so nothing keeps its count current. */
  readonly shownSummary = computed(() => (this.effectiveCollapsed() ? null : this.summary()));
  /**
   * The read-only toggle's view. Another section, a changed stored state or `readOnly` changing
   * either way resets it to the stored state; a quiet re-read of the same state keeps it.
   */
  private readonly localCollapsed = linkedSignal<string, boolean | null>({
    // A computed, so an equal key stops here: `linkedSignal` reruns on any change to its source's reads.
    source: computed(() => `${this.section().id}|${this.section().collapsed}|${this.readOnly()}`),
    computation: () => null,
  });
  readonly effectiveCollapsed = computed(
    () => {
      // Read even when live, so the key sees the live phase and a later read-only view starts fresh.
      const local = this.localCollapsed();
      return (this.readOnly() ? local : null) ?? (this.section().collapsed && !this.transientlyExpanded());
    },
  );
  readonly override = computed(() => this.section().title?.trim() ?? '');
  /** The Section menu's items, in the tool row's order, each named in words (Slice 85.1 R8). */
  readonly toolItems = computed<readonly SectionToolItem[]>(() => {
    // Slice 85.2 K2: Collapse is described by its error while it shows, as the desktop button is.
    const collapse: SectionToolItem = { key: 'collapse', label: this.effectiveCollapsed() ? 'Expand' : 'Collapse',
      describedBy: this.collapseError() ? `section-collapse-error-${this.section().id}` : null };
    if (this.readOnly()) return [collapse];
    const moveReason = this.movePending() ? 'Moving…' : this.moveAllowed() ? null : 'Order still loading';
    const open = this.configOpen();
    return [
      collapse,
      { key: 'move-up', label: 'Move up', reason: this.first() ? 'Already first' : moveReason },
      { key: 'move-down', label: 'Move down', reason: this.last() ? 'Already last' : moveReason },
      { key: 'rename', label: 'Rename', reason: this.renamePending() ? 'Saving…' : null },
      // K2: Settings says its state, and opening takes focus into the panel (closing returns it to the opener).
      ...(this.definition().inspectorComponent ? [{ key: 'settings', label: open ? 'Hide settings' : 'Settings', takesFocus: !open } as const] : []),
      { key: 'remove', label: 'Remove', reason: this.removalPending() ? 'Removing…' : null, danger: true },
    ];
  });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly injector = inject(Injector);

  private readonly emitConfig = (config: SectionConfig): Promise<Failure | null> =>
    this.readOnly() ? Promise.resolve(READ_ONLY_CONFIG) : this.saveConfig()(this.section().id, config);
  private readonly emitProjectDataChange = (): void => this.projectDataChanged.emit();
  private readonly reportSummary = (text: string | null): void => this.summary.set(text);

  readonly contentInputs = computed<SectionContentInputs>(() => ({
    section: this.section(),
    onConfigChange: this.emitConfig,
    onProjectDataChange: this.emitProjectDataChange,
    projectDataRevision: this.projectDataRevision(),
    projectHierarchyRevision: this.projectHierarchyRevision(),
    readOnly: this.readOnly(),
    sourceLink: null,
    ...((this.section().type === 'task-list' || this.section().type === 'todos') ? { onOpenArchive: this.onOpenArchive() } : {}),
    ...(this.definition().summary ? { reportSummary: this.reportSummary } : {}),
    ...(this.definition().arrival
      ? { arrival: this.arrival(), reportArrival: this.reportArrival() ?? noReport, arrivalMayMove: this.arrivalMayMove() ?? neverMove }
      : {}),
  }));

  constructor() {
    effect(() => {
      const current = this.override();
      if (!this.editingName()) this.nameDraft.set(current);
    });
    // Archiving underneath an open panel or rename takes its write surface away (Slice 79).
    // A rename already saving closes once its answer arrives.
    effect(() => {
      if (!this.readOnly() || this.renamePending()) return;
      untracked(() => {
        this.configOpen.set(false);
        this.editingName.set(false);
      });
    });
  }

  toggleCollapsed(): void {
    if (this.readOnly()) {
      this.localCollapsed.set(!this.effectiveCollapsed());
      return;
    }
    this.collapseToggled.emit({ id: this.section().id, collapsed: !this.effectiveCollapsed() });
  }

  toolChosen(key: SectionToolItem['key']): void {
    switch (key) {
      case 'collapse': this.toggleCollapsed(); break;
      case 'move-up': this.moveRequested.emit('previous'); break;
      case 'move-down': this.moveRequested.emit('next'); break;
      case 'rename': this.beginRename(); break;
      case 'settings': this.toggleConfig(); if (this.configOpen()) this.focusConfigField(); break;
      case 'remove': this.requestRemoval(); break;
    }
  }

  requestRemoval(): void {
    if (!this.removalPending()) this.removeRequested.emit(this.section().id);
  }

  /** Slice 85.2 K2: the panel's first field takes focus once it has rendered. */
  private focusConfigField(): void {
    afterNextRender(() => {
      this.host.nativeElement.querySelector<HTMLElement>('[data-section-inspector] :is(input, select, textarea, button, [tabindex]:not([tabindex="-1"]))')?.focus();
    }, { injector: this.injector });
  }

  toggleConfig(): void {
    this.configOpen.update((open) => !open);
  }

  titlePointerdown(event: PointerEvent): void {
    this.titlePointerType = event.pointerType;
  }

  titleClick(event: MouseEvent): void {
    const pointer = this.titlePointerType;
    this.titlePointerType = '';
    if (event.button === 0 && (pointer === 'mouse' || pointer === 'pen') && !this.readOnly()) this.beginRename();
  }

  beginRename(): void {
    if (this.renamePending()) return;
    if (this.editingName()) {
      this.host.nativeElement.querySelector<HTMLInputElement>('[data-section-name]')?.focus();
      return;
    }
    this.nameDraft.set(this.name());
    this.editingName.set(true);
    afterNextRender(() => {
      const input = this.host.nativeElement.querySelector<HTMLInputElement>('[data-section-name]');
      input?.focus();
      input?.select();
    }, { injector: this.injector });
  }

  cancelRename(): void {
    if (this.renamePending()) return;
    this.nameDraft.set(this.override());
    this.finishRename(true);
  }

  async saveRename(event: Event): Promise<void> {
    const input = event.target as HTMLInputElement;
    if (this.renamePending() || !this.editingName()) return;
    const trimmed = input.value.trim();
    const next = trimmed === '' ? null : trimmed;
    // Enter keeps the keyboard user on Rename; a blur already moved focus where it belongs.
    const returnFocus = event.type === 'keydown';
    if ((next ?? '') === this.override() || next === this.name()) {
      this.nameDraft.set(this.override());
      this.finishRename(returnFocus);
      return;
    }

    this.nameDraft.set(input.value);
    this.renamePending.set(true);
    let saved = false;
    try {
      saved = await this.rename()(this.section().id, next);
    } catch {
      saved = false;
    } finally {
      this.renamePending.set(false);
    }
    if (saved) {
      this.finishRename(returnFocus);
    } else {
      this.nameDraft.set(input.value);
      afterNextRender(
        () => this.host.nativeElement.querySelector<HTMLInputElement>('[data-section-name]')?.focus(),
        { injector: this.injector },
      );
    }
  }

  private finishRename(returnFocus: boolean): void {
    this.editingName.set(false);
    if (!returnFocus) return;
    // Removing the focused input would otherwise drop focus to the document body. A folded card's Rename tool is in the
    // DOM but does not show, so the Section button that shows takes it (design review round 3d, must-fix 1).
    afterNextRender(() => focusFirstShown(this.host.nativeElement, RENAME_ANCHOR), { injector: this.injector });
  }

  moveKeydown(event: KeyboardEvent): void {
    // WCAG 1.4.13: Escape hides the grid hint, and focus stays on the grip.
    if (event.key === 'Escape' && this.widthMode() === 'grid' && !this.moveHintDismissed()) {
      this.moveHintDismissed.set(true);
      return;
    }
    const direction = moveDirectionFor(event.key);
    if (direction === null) return;
    // Only move keys are swallowed while a move is unavailable; Tab must still leave the grip. A key pressed while a
    // move is pending reaches the canvas, which queues it (design review round 3, accessibility item 5).
    event.preventDefault();
    if (!this.moveAllowed()) return;
    this.moveRequested.emit(direction);
  }
}

const noReport = (): void => undefined;
const neverMove = (): boolean => false;
