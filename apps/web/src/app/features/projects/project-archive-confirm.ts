import { NgTemplateOutlet } from '@angular/common';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, afterRenderEffect, computed, inject, input, output, signal, viewChild } from '@angular/core';
import type { Project, ProjectId } from '@cwm/contracts';
import { liveDescendantIds, liveDescendantsOf, type LiveDescendant } from './live-descendants';
import { WORKSPACE_TREE } from './workspace-tree';
import { LiftFocus } from '../../shared/lifts/lift-focus';
import { LiftStack } from '../../shared/lifts/lift-stack';
import { projectStatusLabel } from '../../shared/projects/project-status-label';

/**
 * Modal confirmation for the archive write, including a refused write's return. Over live
 * workstreams it lists them, nested, with their statuses (Slice 80, R10), and a press names **the
 * ids on screen**, so what the person sees is what the domain is told; a live frame while it is open
 * updates both together. An empty list means none, or that the tree cannot say, and the domain
 * decides. The workstreams are `workstreams` when given (stories, tests), else `liveDescendantsOf` the
 * shell's `WORKSPACE_TREE`, read here rather than passed through the header so that none of it
 * reaches the initial bundle.
 */
@Component({
  selector: 'app-project-archive-confirm',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [NgTemplateOutlet],
  templateUrl: './project-archive-confirm.html',
  styleUrl: './project-archive-confirm.scss',
})
export class ProjectArchiveConfirm {
  readonly project = input.required<Project>();
  readonly workstreams = input<readonly LiveDescendant[] | null>(null);
  private readonly store = inject(WORKSPACE_TREE, { optional: true });
  protected readonly workstreamNodes = computed(() => this.workstreams() ?? (this.store ? liveDescendantsOf(this.store) : []));
  private readonly workstreamIds = computed(() => liveDescendantIds(this.workstreamNodes()));
  protected readonly count = computed(() => this.workstreamIds().length);
  protected readonly pageCount = computed(() => {
    const pagesIn = (nodes: readonly LiveDescendant[]): number =>
      nodes.reduce((sum, node) => sum + Number(!!node.project.basePage) + pagesIn(node.children), 0);
    return pagesIn(this.workstreamNodes());
  });
  protected readonly summary = computed(() => {
    const pages = this.pageCount();
    const streams = this.count() - pages;
    const pageText = pages === 1 ? '1 page' : `${pages} pages`;
    const streamText = streams === 1 ? '1 workstream' : `${streams} workstreams`;
    if (pages === 0) return streamText;
    return streams === 0 ? pageText : `${pageText} and ${streamText}`;
  });
  /** The ids it opened with (Slice 82.2 R6.4): a live frame that changes the set is said aloud. */
  private openedWith: string | null = null;
  protected readonly changed = computed(() => {
    const key = this.summary() + ':' + [...this.workstreamIds()].sort().join(' ');
    this.openedWith ??= key;
    return key !== this.openedWith;
  });
  /** A live status in the shared casing ("On hold", Slice 82.3 R3.3); the map is a few bytes in this chunk. */
  protected readonly statusLabel = ({ status, basePage }: Project): string => basePage ? 'Page' : projectStatusLabel(status);
  readonly opener = input.required<HTMLElement>();
  readonly archive = input.required<(workstreamIds: ProjectId[]) => Promise<boolean>>();
  readonly closed = output<void>();
  readonly pending = signal(false);
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');
  private readonly stack = inject(LiftStack);
  private focus: LiftFocus | null = null;
  private release: (() => void) | null = null;
  private destroyed = false;
  private finished = false;

  constructor() {
    afterNextRender(() => {
      this.focus = new LiftFocus(this.opener(), () => document.querySelector<HTMLElement>('main'));
      this.release = this.stack.open(() => this.finish());
      this.dialog().nativeElement.showModal();
      this.focus.enter(this.dialog().nativeElement.querySelector<HTMLElement>('[data-project-archive-cancel]'));
    });
    // The tree can change while the dialog is open (a live frame), which can take the list's region
    // away with focus in it; focus then goes to Cancel rather than falling out of the dialog.
    let listed: boolean | null = null;
    afterRenderEffect(() => {
      const now = this.count() > 0;
      if (listed !== null && listed !== now) this.dialog().nativeElement.querySelector<HTMLElement>('[data-project-archive-cancel]')?.focus();
      listed = now;
    });
    inject(DestroyRef).onDestroy(() => {
      this.destroyed = true;
      this.release?.();
      this.dialog().nativeElement.close();
      this.focus?.restore(this.dialog().nativeElement);
    });
  }

  async confirm(): Promise<void> {
    if (this.pending() || this.finished) return;
    this.pending.set(true);
    try { await this.archive()(this.workstreamIds()); }
    finally { if (!this.destroyed) this.finish(); }
  }

  close(): void {
    if (!this.pending()) this.finish();
  }

  keydown(event: KeyboardEvent): void {
    if (event.key === 'Escape') { event.preventDefault(); event.stopPropagation(); this.close(); }
  }

  private finish(): void {
    if (this.finished || this.destroyed) return;
    this.finished = true;
    this.dialog().nativeElement.close();
    this.focus?.restore(this.dialog().nativeElement);
    this.closed.emit();
  }
}
