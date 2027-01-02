import { guardLightDismiss } from '../../shared/lifts/dismiss-guard';
import { NgTemplateOutlet } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, NavigationSkipped, NavigationSkippedCode, Router } from '@angular/router';
import { ChangeDetectionStrategy, Component, DestroyRef, ElementRef, Injector, afterNextRender, computed, inject, input, output, signal, viewChild } from '@angular/core';
import { isSubproject, type Project, type ProjectId, type UpdateProjectInput } from '@cwm/contracts';
import { Breadcrumb, type BreadcrumbItem } from '../../shared/components/breadcrumb/breadcrumb';
import { Icon } from '../../shared/components/icon/icon';
import { FailureMessage } from '../../shared/feedback/failure-message';
import type { Failure } from '../../shared/feedback/failure';
import { LiftFocus } from '../../shared/lifts/lift-focus';
import { LiftStack } from '../../shared/lifts/lift-stack';
import type { ProjectPageRendererInputs } from './project-page-contract';
import { ProjectArchiveDialog } from './project-archive-dialog';
import { ProjectMoreMenu, type SettableProjectStatus } from './project-more-menu';
import { ProjectDetailsDialog } from './project-details-dialog';
import { ProjectArchiveConfirm } from './project-archive-confirm';
import { projectStatusLabel } from '../../shared/projects/project-status-label';
import { CalendarDatePipe } from '../../shared/dates/date-words.pipe';

/**
 * §39's header fact, by state rather than `number | null` (Slice 78, L4-017). `pending` while the
 * first read is out, `empty` when the domain has nothing to count, `failed` when no value could be
 * read for this project, otherwise the percentage — `0` included.
 */
export type ProgressFact = 'pending' | 'empty' | 'failed' | number;

/**
 * §26's Project Header, rendered once per project by `ProjectWorkspaceShell` — at the top of
 * the workspace track, above whichever page is showing. §23's diagram is the one describing the
 * shell, so it wins over reading §26's structure list as a strict vertical stack.
 *
 * Slice 81: the path to this place sits above the name (`breadcrumb`, L7-004), and below 48rem the
 * description and facts fold behind "Details" while the history controls and More stay on the
 * name row, so the header takes at most a quarter of a phone's first screen (Q10 (a), L1-014).
 *
 * It lives here rather than inside a page renderer because it belongs to the **project**: a
 * root has several canvases and one identity, and a header inside Home would disappear the
 * moment another page rendered.
 *
 * **Presentational**: it takes the project and emits what the user asked for; the shell owns
 * the store and the navigation (§19). One component varies on `kind` rather than two nearly
 * identical ones — §26's difference between a workspace and a unit of work is three labels
 * and a timestamp, not a different header.
 */
@Component({
  selector: 'app-project-header',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [Breadcrumb, ProjectMoreMenu, ProjectDetailsDialog, ProjectArchiveConfirm, ProjectArchiveDialog, Icon, FailureMessage, NgTemplateOutlet, CalendarDatePipe],
  templateUrl: './project-header.html',
  styleUrl: './project-header.scss',
})
export class ProjectHeader {
  /** One casing per status (Slice 82.3 R3.3). */
  protected readonly statusLabel = projectStatusLabel;
  readonly project = input.required<Project>();
  readonly progress = input<ProgressFact>('pending');
  /** The path to this place, the current item last; empty on a root's first page (a one-step path repeats the name). */
  readonly breadcrumb = input<readonly BreadcrumbItem[]>([]);
  readonly writeError = input<Failure | null>(null);
  /** The current page's name when it is not the project's own (a root's Todos, Archive or Reflections); `null` names the project (Q6 (i)). */
  readonly heading = input<string | null>(null);
  readonly saveDetails = input<(patch: Pick<UpdateProjectInput, 'name' | 'description' | 'targetDate' | 'icon'>) => Promise<boolean>>(async () => false);
  readonly confirmArchive = input<(workstreamIds: ProjectId[]) => Promise<boolean>>(async () => false);
  readonly clearWriteError = input<() => void>(() => {});

  readonly canAddSection = input(false);
  readonly addSectionRequested = output<HTMLElement>();
  readonly statusRequested = output<SettableProjectStatus>();
  readonly makeWorkstreamRequested = output<void>();
  readonly archiveContext = input<ProjectPageRendererInputs | null>(null);
  readonly archiveOpener = signal<HTMLElement | null>(null);

  readonly moreOpen = signal(false);
  readonly detailsOpen = signal(false);
  readonly archiveOpen = signal(false);
  /** The phone fold's state (Q10 (a)). Above 48rem the toggle is not drawn and the facts always show. */
  readonly factsShown = signal(false);
  readonly moreButton = viewChild.required<ElementRef<HTMLButtonElement>>('moreButton');
  private readonly menuElement = viewChild.required<ProjectMoreMenu>(ProjectMoreMenu);
  private readonly menuHost = viewChild.required('menuHost', { read: ElementRef<HTMLElement> });
  private readonly injector = inject(Injector);
  private readonly stack = inject(LiftStack);
  private release: (() => void) | null = null;
  private focus: LiftFocus | null = null;
  private restoreOnMenuClose = true;

  /** §26's unit of work. The three labels below are the whole difference. */
  readonly isWorkUnit = computed(() => isSubproject(this.project()));

  constructor() {
    // Cancel both mounted and not-yet-loaded recovery dialogs when navigation wins. A cold
    // deferred dialog cannot subscribe until it mounts, so the header owns this boundary.
    inject(Router).events.pipe(takeUntilDestroyed()).subscribe(event => {
      if (event instanceof NavigationEnd || event instanceof NavigationSkipped && event.code === NavigationSkippedCode.IgnoredSameUrlNavigation) {
        this.archiveOpener.set(null);
      }
    });
    // 85.1 F1: a tap that closes More never acts beneath it.
    let unguard: (() => void) | null = null;
    afterNextRender(() => { unguard = guardLightDismiss(this.menuHost().nativeElement); });
    inject(DestroyRef).onDestroy(() => { this.release?.(); unguard?.(); });
  }

  moreToggled(event: Event): void {
    const open = (event as ToggleEvent).newState === 'open';
    this.moreOpen.set(open);
    if (open) {
      this.restoreOnMenuClose = true;
      this.focus = new LiftFocus(this.moreButton().nativeElement, () => document.querySelector<HTMLElement>('main'));
      this.release = this.stack.open(() => this.closeMore());
      afterNextRender(() => {
        if (this.moreOpen()) this.menuElement().focusFirst();
      }, { injector: this.injector });
    } else {
      this.release?.();
      this.release = null;
      if (this.restoreOnMenuClose) this.focus?.restore(this.menuHost().nativeElement);
    }
  }

  closeMore(restore = true): void {
    this.restoreOnMenuClose = restore;
    this.moreOpen.set(false);
    this.release?.();
    this.release = null;
    const menu = this.menuHost().nativeElement;
    menu.hidePopover();
    if (restore) this.focus?.restore(menu);
  }

  setStatus(status: SettableProjectStatus): void {
    this.closeMore();
    if (status !== this.project().status) this.statusRequested.emit(status);
  }

  addSection(): void {
    this.closeMore(false);
    this.addSectionRequested.emit(this.moreButton().nativeElement);
  }

  editDetails(): void {
    this.closeMore(false);
    this.clearWriteError()();
    this.detailsOpen.set(true);
  }

  closeDetails(): void {
    this.clearWriteError()();
    this.detailsOpen.set(false);
  }

  requestArchive(): void {
    this.closeMore(false);
    this.archiveOpen.set(true);
  }

  readonly archiveFallback = (): HTMLElement => this.moreButton().nativeElement;

  /** The single recovery surface, for header actions and canvas removal toasts. */
  openArchive(returnTo?: HTMLElement): void {
    if (this.archiveOpener() !== null || this.archiveContext() === null) return;
    if (returnTo === undefined) this.closeMore(false);
    this.archiveOpener.set(returnTo ?? this.moreButton().nativeElement);
  }
}
