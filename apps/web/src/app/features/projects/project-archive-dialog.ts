import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, afterNextRender, inject, input, output, viewChild } from '@angular/core';
import { LiftFocus } from '../../shared/lifts/lift-focus';
import { ArchivePage } from './pages/archive-page';
import type { ProjectPageRendererInputs } from './project-page-contract';

/** Root recovery in a native modal. Keep an underlying details draft mounted while browsing. */
@Component({
  selector: 'app-project-archive-dialog',
  imports: [ArchivePage],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <dialog #dialog class="lift lift--dialog" data-project-archive-dialog aria-labelledby="archive-dialog-title"
      (cancel)="$event.preventDefault(); closed.emit()">
      <div class="lift__actions">
        <h2 id="archive-dialog-title" class="lift__actions-start">Project archive</h2>
        <button type="button" class="button" data-archive-close (click)="closed.emit()">Close</button>
      </div>
      <app-archive-page [projectId]="context().rootProjectId" [pageId]="null"
        [projectLayoutMode]="context().projectLayoutMode" [shortcutsAllowed]="false"
        [restoreBlocked]="context().restoreBlocked" [readOnly]="context().readOnly"
        [onProjectDataChange]="context().onProjectDataChange"
        [onProjectHierarchyChange]="context().onProjectHierarchyChange" />
    </dialog>
  `,
})
export class ProjectArchiveDialog {
  readonly context = input.required<ProjectPageRendererInputs>();
  readonly opener = input.required<HTMLElement>();
  readonly fallback = input.required<() => HTMLElement | null>();
  readonly closed = output<void>();
  private readonly dialog = viewChild.required<ElementRef<HTMLDialogElement>>('dialog');

  constructor() {
    const destroy = inject(DestroyRef);
    afterNextRender(() => {
      const dialog = this.dialog().nativeElement;
      const focus = new LiftFocus(this.opener(), this.fallback());
      dialog.showModal();
      focus.enter(dialog.querySelector('button'));
      destroy.onDestroy(() => {
        dialog.close();
        focus.restore(dialog);
      });
    });
  }
}
