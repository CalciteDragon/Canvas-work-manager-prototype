import { ChangeDetectionStrategy, ChangeDetectorRef, Component, DestroyRef, ElementRef, PendingTasks, effect, inject, signal, untracked, viewChild } from '@angular/core';
import { Breadcrumb, type BreadcrumbItem } from '../../../shared/components/breadcrumb/breadcrumb';
import { RouterLink } from '@angular/router';
import type { ProjectId } from '@cwm/contracts';
import { ArchivedProjectsStore } from './archived-projects-store';
import { Toast } from '../../../shared/feedback/toast';
import { FailureMessage } from '../../../shared/feedback/failure-message';
import { RestoreStatusChoice } from '../../../shared/projects/restore-status-choice';
import { ReceiptToast } from '../../../core/history/receipt-toast';
import { RECEIPT_UNDO } from '../../../core/history/receipt-undo';
import { restoredProjectFeedback } from '../../projects/history/history-feedback';
import { ProjectHistoryStore } from '../../projects/history/project-history-store';

/**
 * Settings recovery works independently of a project route or enabled Archive page. Slice 82.3
 * R3.4 (C82-CL-04): its restore toast is Archive's, "Go to it" and Undo; the page provides its own
 * `ProjectHistoryStore` as `RECEIPT_UNDO`, which reads the restored project's history.
 */
@Component({
  selector: 'app-archived-projects-page',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Breadcrumb, RouterLink, Toast, FailureMessage, RestoreStatusChoice],
  providers: [ArchivedProjectsStore, ProjectHistoryStore, { provide: RECEIPT_UNDO, useExisting: ProjectHistoryStore }],
  templateUrl: './archived-projects-page.html',
  styleUrl: './archived-projects-page.scss',
})
export class ArchivedProjectsPage {
  /** Slice 81 (L7-010): where this Settings child is, with the way back. */
  protected readonly path: readonly BreadcrumbItem[] = [{ label: 'Settings', link: '/settings' }, { label: 'Archived projects', link: null }];

  protected readonly store = inject(ArchivedProjectsStore);
  private readonly history = inject(ProjectHistoryStore);
  private readonly heading = viewChild<ElementRef<HTMLElement>>('heading');
  private readonly host = inject<ElementRef<HTMLElement>>(ElementRef);
  private readonly changeDetector = inject(ChangeDetectorRef);
  private readonly pendingTasks = inject(PendingTasks);
  readonly toast = new ReceiptToast();
  readonly restoredProjectId = signal<ProjectId | null>(null);
  private cancelFocusHandoff: (() => void) | null = null;

  constructor() {
    void this.store.load();
    // A persona reload clears the report; the toast it described goes with it.
    effect(() => {
      if (this.store.restoreReport() === null) untracked(() => this.toast.close('write'));
      if (this.toast.state() === null) untracked(() => this.cancelFocusHandoff?.());
    });
    inject(DestroyRef).onDestroy(() => this.cancelFocusHandoff?.());
  }

  /** Stability waits for the focus move too, not only for the store's write and re-read. */
  protected restore(id: ProjectId): Promise<void> {
    this.cancelFocusHandoff?.();
    const index = this.store.items().findIndex(({ project }) => project.id === id);
    const project = this.store.items()[index]?.project;
    const status = this.store.statusFor(id);
    const owner = document.activeElement;
    const owned = owner === document.body || owner instanceof HTMLElement && this.host.nativeElement.contains(owner) && owner.hasAttribute('data-restore-action');
    return (async () => {
      const restored = await this.store.restore(id);
      if (restored && project) {
        const report = this.store.restoreReport();
        const restoredId = report?.projectId ?? id;
        this.restoredProjectId.set(restoredId);
        // `load` starts a new history generation, which closes a shown toast, so it comes first;
        // the toast's Undo reads "saving" until the read answers.
        this.history.load(restoredId);
        this.toast.show(restoredProjectFeedback(project.name, project.basePage ? null : status, this.store.restoredCascadeCount()), report ?? undefined, () => {
          const rows = this.host.nativeElement.querySelectorAll<HTMLElement>('[data-archived-project]');
          return rows[index]?.querySelector<HTMLElement>(':is([data-restore-status], [data-restore-action]:only-child):not(:disabled)') ?? this.heading()?.nativeElement ?? null;
        });
        this.changeDetector.detectChanges();
        if (owned) await this.focusRenderedToast(owner);
      } else if (owned) {
        this.changeDetector.detectChanges();
        if (document.activeElement === document.body || document.activeElement === owner) this.focusNext(index);
      }
    })().finally(this.pendingTasks.add());
  }

  /** The toast's Undo: a committed one puts the project back in the list without waiting for the frame. */
  protected async undoRestore(): Promise<void> {
    const result = await this.toast.undo();
    if (result?.committed) await this.store.load({ quiet: true });
  }

  /** Native popovers can be open while their actions still have no layout boxes on reopening. */
  private focusRenderedToast(owner: Element | null): Promise<void> {
    const action = this.host.nativeElement.querySelector<HTMLElement>('[data-restore-open]');
    if (action === null) return Promise.resolve();
    return new Promise<void>((resolve) => {
      const finish = (): void => {
        observer.disconnect();
        if (this.cancelFocusHandoff === finish) this.cancelFocusHandoff = null;
        resolve();
      };
      const observer = new ResizeObserver((entries) => {
        if (this.cancelFocusHandoff !== finish || !entries.some(({ target, contentRect }) =>
          target === action && contentRect.width > 0 && contentRect.height > 0)) return;
        finish();
        if (this.toast.state() !== null && (document.activeElement === document.body || document.activeElement === owner)) this.toast.focusFirst();
      });
      this.cancelFocusHandoff = finish;
      observer.observe(action);
    });
  }

  /** A successful Try again or Retry refresh removes itself with the error, so it hands focus on the same way. */
  protected retry(): Promise<void> {
    return this.keepFocus('data-recovery', () => this.store.retry(), 0);
  }

  /**
   * Runs a Retry and, if its control owned focus and focus is lost when the error disappears,
   * moves focus on. A person who moved focus elsewhere during the request keeps it there.
   */
  private keepFocus(control: string, request: () => Promise<boolean>, index: number): Promise<void> {
    const owner = document.activeElement;
    const owned = owner instanceof HTMLElement && this.host.nativeElement.contains(owner) && owner.hasAttribute(control);
    return (async () => {
      await request();
      if (!owned) return;
      this.changeDetector.detectChanges();
      const active = document.activeElement;
      if (active !== null && active !== document.body && active !== owner && active.isConnected) return;
      this.focusNext(index);
    })().finally(this.pendingTasks.add());
  }

  /**
   * The next usable control: Try again (or Retry refresh) while the retained list is blocked by an error; otherwise the
   * enabled restore choice now at `index`, its status first — the row that took a restored row's
   * place, a child it revealed, or the previous row when it was last; otherwise the heading. Every
   * row starts on Active (Slice 79), so its status is where the next restore begins.
   */
  private focusNext(index: number): void {
    const host = this.host.nativeElement;
    const retry = host.querySelector<HTMLElement>('[data-archived-error] [data-recovery]');
    if (this.store.error() !== null && retry !== null) {
      retry.focus();
      return;
    }
    const statuses = [...host.querySelectorAll<HTMLElement>(':is([data-restore-status], [data-restore-action]:only-child):not(:disabled)')];
    (statuses[Math.min(Math.max(index, 0), statuses.length - 1)] ?? this.heading()?.nativeElement)?.focus();
  }
}
