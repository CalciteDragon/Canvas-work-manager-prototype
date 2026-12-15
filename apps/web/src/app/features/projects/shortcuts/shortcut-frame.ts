import { CdkDragHandle } from '@angular/cdk/drag-drop';
import { NgComponentOutlet } from '@angular/common';
import { RouterLink } from '@angular/router';
import { ChangeDetectionStrategy, Component, ElementRef, computed, effect, inject, input, linkedSignal, output, signal, viewChild } from '@angular/core';
import { SECTION_FRAME_NAME } from '../sections/section-frame-name';
import {
  shortcutNameOf,
  type ProjectLayoutMode,
  type ResolvedSectionShortcut,
  type SectionColumnSpan,
  type SectionConfig,
  type SectionShortcutId,
} from '@cwm/contracts';
import { READ_ONLY_CONFIG, type SectionContentInputs } from '../sections/section-contract';
import { definitionFor } from '../sections/registry';
import { Icon } from '../../../shared/components/icon/icon';
import { FailureMessage } from '../../../shared/feedback/failure-message';
import type { Failure } from '../../../shared/feedback/failure';
import { PinnedFailureDirective } from '../../../shared/feedback/pinned-failure.directive';
import { toolbarKeydown, toolbarFocusin } from '../canvas-chrome/toolbar-keys';
import { moveDirectionFor } from '../canvas-chrome/move-keys';
import { coarsePointer } from '../canvas-chrome/coarse-pointer';
import { FLOW_MOVE_HINT, MoveHint } from '../canvas-chrome/move-hint';
import { SectionToolsMenu, type SectionToolItem, type SectionWidthChoice } from '../canvas-chrome/section-tools-menu';
import { WidthMenu, type WidthMenuClose } from '../canvas-chrome/width-menu';
import type { OwnerLink } from '../../../shared/projects/task-link';
import { shortcutSourceLocation } from './shortcut-source-location';

let nextWidthId = 0;

/** §27's read-only reference frame. It owns placement chrome and never the source's content. */
@Component({
  selector: 'app-shortcut-frame',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CdkDragHandle, NgComponentOutlet, RouterLink, Icon, FailureMessage, PinnedFailureDirective, SectionToolsMenu, WidthMenu, MoveHint],
  templateUrl: './shortcut-frame.html',
  styleUrl: './shortcut-frame.scss',
  // Content names itself from what this frame displays (slice 72, L5-004).
  providers: [{ provide: SECTION_FRAME_NAME, useFactory: () => inject(ShortcutFrame).name }],
})
export class ShortcutFrame {
  readonly shortcut = input.required<ResolvedSectionShortcut>();
  readonly collapsePending = input(false);
  readonly collapseError = input<Failure | null>(null);
  readonly toolbarKeydown = toolbarKeydown;
  readonly toolbarFocusin = toolbarFocusin;
  readonly movePending = input(false);
  readonly moveAllowed = input(true);
  /** First or last on its canvas (Slice 85.1 R8). */
  readonly first = input(false);
  readonly last = input(false);
  /** Slice 85.1 R8: on touch the tool row is one "Section" button and its menu. */
  protected readonly touch = coarsePointer();
  /** A shortcut's menu: Collapse, Move up, Move down, Remove (Slice 85.1 R8). */
  readonly toolItems = computed<readonly SectionToolItem[]>(() => {
    // Slice 85.2 K2: Collapse is described by its error while it shows, as the desktop button is.
    const collapse: SectionToolItem = { key: 'collapse', label: this.effectiveCollapsed() ? 'Expand' : 'Collapse',
      describedBy: this.collapseError() ? `shortcut-collapse-error-${this.shortcut().id}` : null };
    if (this.readOnly()) return [collapse];
    const moveReason = this.movePending() ? 'Moving…' : this.moveAllowed() ? null : 'Order still loading';
    return [
      collapse,
      { key: 'move-up', label: 'Move up', reason: this.first() ? 'Already first' : moveReason },
      { key: 'move-down', label: 'Move down', reason: this.last() ? 'Already last' : moveReason },
      { key: 'remove', label: 'Remove', danger: true },
    ];
  });
  readonly projectDataRevision = input.required<number>();
  readonly projectHierarchyRevision = input.required<number>();
  /**
   * The page's project or an ancestor is archived (Slice 79): no drag or remove, and collapse
   * toggles a local view that is never saved (Open question 4 (a)).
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
    return mode === null ? null : { mode, span: this.shortcut().columnSpan };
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
  /**
   * The label of the source's page when that optional root page is switched off (82.3 R1.2), else
   * `null`. The canvas works it out from the workspace store; while it is set the frame says why the
   * source can't be opened and draws no Open source. The content still renders read-only.
   */
  readonly sourcePageOff = input<string | null>(null);
  /** The root that owns the source page's switch: shortcut sources share the root, so the path's first step. */
  readonly rootName = computed(() => this.shortcut().breadcrumb[0] ?? this.shortcut().sourceProjectName);

  readonly collapseToggled = output<{ id: SectionShortcutId; collapsed: boolean }>();
  readonly moveRequested = output<'previous' | 'next'>();
  readonly removeRequested = output<SectionShortcutId>();

  /**
   * The read-only toggle's view. Another shortcut, a changed stored state or `readOnly` changing
   * either way resets it to the stored state; a quiet re-read of the same state keeps it.
   */
  private readonly localCollapsed = linkedSignal<string, boolean | null>({
    // A computed, so an equal key stops here: `linkedSignal` reruns on any change to its source's reads.
    source: computed(() => `${this.shortcut().id}|${this.shortcut().collapsed}|${this.readOnly()}`),
    computation: () => null,
  });
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  readonly effectiveCollapsed = computed(
    () => {
      // Read even when live, so the key sees the live phase and a later read-only view starts fresh.
      const local = this.localCollapsed();
      return (this.readOnly() ? local : null) ?? this.shortcut().collapsed;
    },
  );
  readonly name = computed(() => shortcutNameOf(this.shortcut().source, this.shortcut().sourceProjectName));
  readonly sourceDefinition = computed(() => definitionFor(this.shortcut().source.type));
  readonly sourceRoute = computed(() => {
    const shortcut = this.shortcut();
    return shortcut.sourcePageKind === 'work'
      ? ['/projects', shortcut.sourceProjectId]
      : ['/projects', shortcut.sourceProjectId, 'pages', shortcut.sourcePageKind];
  });
  readonly sourceLocation = computed(() => shortcutSourceLocation(this.shortcut().breadcrumb, this.shortcut().sourcePageKind));
  readonly sourceLink = computed((): OwnerLink => ({ route: this.sourceRoute(), fragment: `section-${this.shortcut().source.id}` }));

  private readonly noopConfig = async (_config: SectionConfig): Promise<Failure | null> => READ_ONLY_CONFIG;
  private readonly noopProjectData = (): void => {};
  /** What a `summary: true` source type reported for the header, such as "12 tasks" (Slice 79). */
  readonly summary = signal<string | null>(null);
  private readonly reportSummary = (text: string | null): void => this.summary.set(text);
  /** Unmounted content (collapsed or unavailable) keeps no count current. */
  readonly shownSummary = computed(() =>
    this.effectiveCollapsed() || this.shortcut().availability !== 'available' ? null : this.summary(),
  );

  readonly contentInputs = computed<SectionContentInputs>(() => ({
    section: this.shortcut().source,
    onConfigChange: this.noopConfig,
    onProjectDataChange: this.noopProjectData,
    projectDataRevision: this.projectDataRevision(),
    projectHierarchyRevision: this.projectHierarchyRevision(),
    readOnly: true,
    sourceLink: this.sourceLink(),
    ...(this.sourceDefinition()?.summary ? { reportSummary: this.reportSummary } : {}),
  }));

  constructor() {
    // Roving focus may have left Collapse at -1 while Move or Remove held the stop; those go now.
    effect(() => {
      if (!this.readOnly()) return;
      this.host.nativeElement.querySelector<HTMLElement>('[data-shortcut-collapse]')?.setAttribute('tabindex', '0');
    });
  }

  toolChosen(key: SectionToolItem['key']): void {
    if (key === 'collapse') this.toggleCollapsed();
    else if (key === 'move-up') this.moveRequested.emit('previous');
    else if (key === 'move-down') this.moveRequested.emit('next');
    else if (key === 'remove') this.removeRequested.emit(this.shortcut().id);
  }

  toggleCollapsed(): void {
    if (this.readOnly()) {
      this.localCollapsed.set(!this.effectiveCollapsed());
      return;
    }
    const shortcut = this.shortcut();
    this.collapseToggled.emit({ id: shortcut.id, collapsed: !shortcut.collapsed });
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
