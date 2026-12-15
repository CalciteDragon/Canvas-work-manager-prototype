import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  ElementRef,
  inject,
  computed,
  effect,
  input,
  output,
  signal,
  untracked,
  viewChild,
} from '@angular/core';
import { Icon } from '../../shared/components/icon/icon';
import { DateField, PARTIAL_DATE_SENTENCE } from '../../shared/controls/date-field';
import { TaskPrioritySchema, type Task, type TaskId, type TaskPriority, type TaskStatus } from '@cwm/contracts';
import { isOverdue } from './task-overdue';
import { taskPriorityLabel, taskStatusLabel } from './task-meta';
import type { TaskDrawerField, TaskFieldSave, TaskFieldSaves } from './task-write-state';

const FIELD_NAMES: Record<TaskDrawerField, string> = { title: 'Title', status: 'Status', description: 'Description', priority: 'Priority', dueAt: 'Due date', estimate: 'Estimate' };

/**
 * The statuses a person sets in the drawer (Slice 85.2 R19). Cancelled is not offered, as the checkbox
 * never sets it; a cancelled task shows it as a disabled selected option.
 */
const SETTABLE_STATUSES: readonly TaskStatus[] = ['todo', 'in_progress', 'blocked', 'done'];

/** What a field's own write says beside its label (Slice 75). */
const statusText = (save: TaskFieldSave): string =>
  save.state === 'saving' ? 'Saving…' : save.state === 'saved' ? 'Saved' : save.failure.sentence;

/**
 * Where the task lives, as the drawer names it (Slice 84 R1.3): the kind and the name, never the
 * id. The Task List supplies it from the project workspace; without one (the Design Lab) it is null.
 */
export interface TaskOwner {
  kind: 'Project' | 'Workstream';
  name: string;
}

@Component({
  imports: [Icon, DateField],
  selector: 'app-task-detail-drawer',
  changeDetection: ChangeDetectionStrategy.OnPush,
  templateUrl: './task-detail-drawer.html',
  styleUrl: './task-detail-drawer.scss',
})
export class TaskDetailDrawer {
  readonly task = input.required<Task>();
  readonly modal = input(false);
  readonly contained = input(false);
  /** The selected task's fields with a write in flight, saved, or refused (Slice 75). */
  readonly saveStates = input<TaskFieldSaves>({});
  readonly now = input(Date.now());
  /** The task's project or workstream by name; no Owner fact is drawn when null (Slice 84 R1.3). */
  readonly owner = input<TaskOwner | null>(null);
  /** The row's checkbox has a write in flight, so Status waits (Slice 85.2 R19). */
  readonly statusBusy = input(false);
  readonly titleChanged = output<{ id: TaskId; title: string }>();
  readonly statusChanged = output<{ id: TaskId; status: TaskStatus }>();
  readonly descriptionChanged = output<{ id: TaskId; description: string }>();
  readonly priorityChanged = output<{ id: TaskId; priority: TaskPriority }>();
  readonly dueDateChanged = output<{ id: TaskId; dueDate: string }>();
  readonly estimateChanged = output<{ id: TaskId; estimate: number | null }>();
  readonly closed = output<void>();

  readonly statuses = SETTABLE_STATUSES;
  readonly priorities = TaskPrioritySchema.options;
  readonly priorityLabel = taskPriorityLabel;
  readonly statusLabel = taskStatusLabel;
  /** The estimate's hint, which says what the points are for (Slice 84 R1.4). */
  readonly estimateHintId = computed(() => `task-estimate-hint-${this.task().id}`);
  readonly overdueId = computed(() => `task-overdue-${this.task().id}`);
  readonly dueInputId = computed(() => `task-due-date-${this.task().id}`);
  readonly dueDate = computed(() => this.task().dueAt?.slice(0, 10) ?? '');
  readonly overdue = computed(() => isOverdue(this.task(), this.now()));
  /**
   * The field status to show, if any. The drawer's own blank-title refusal outranks a title
   * save failure, so one field never carries two alerts. A failure's `reason` is for its Details
   * (Slice 78), never the status text.
   */
  readonly fieldStatus = computed(() => {
    const saves = this.saveStates();
    const blankTitle = this.titleError() !== null;
    return (field: TaskDrawerField): { text: string; state: TaskFieldSave['state']; id: string; reason: string | null; invalid: boolean } | null => {
      const save = saves[field];
      if (save === undefined || (field === 'title' && blankTitle)) return null;
      const reason = save.state === 'failed' ? save.failure.reason : null;
      // Only a refusal of the person's input is invalid; a failed connection is not (Slice 82.2 R4.3).
      const invalid = save.state === 'failed' && save.failure.invalid === true;
      return { text: statusText(save), state: save.state, id: `task-field-status-${this.task().id}-${field}`, reason, invalid };
    };
  });
  /** One polite sentence for the field that changed last; failures and saves alike. */
  readonly announcement = computed(() => {
    const saves = this.saveStates();
    // The store orders saves by recency. While the latest field is saving the region says so
    // (Slice 82.2 R4.1), so the same field saved twice is said twice.
    const field = (Object.keys(saves) as TaskDrawerField[]).at(-1);
    if (field === undefined) return '';
    const save = saves[field]!;
    if (save.state === 'saving') return `Saving ${FIELD_NAMES[field].toLowerCase()}…`;
    return save.state === 'saved' ? `${FIELD_NAMES[field]} saved.` : `${FIELD_NAMES[field]}: ${statusText(save)}`;
  });
  readonly draft = signal('');
  readonly titleError = signal<string | null>(null);
  private baseTitle = '';
  private titleTaskId: TaskId | null = null;
  private lastEmitted: string | null = null;
  private readonly surface = viewChild.required<ElementRef<HTMLDialogElement>>('surface');
  private nativeOpen = false;

  /** The drawer's own refusal of a partial or out-of-range typed date (Slice 82.1, R1.2). */
  readonly dueDateError = signal<string | null>(null);
  /** Slice 85.2 R22: the day-first field, which holds the typed entry until a commit point. */
  readonly dueField = viewChild(DateField);
  /** The task whose date the field currently holds, so a task switch flushes the old one's entry. */
  private dueTaskId: TaskId | null = null;
  private destroyed = false;

  /** The description being edited, its saved value, and the task it belongs to (Slice 85.2 R19). */
  readonly descriptionDraft = signal('');
  private baseDescription = '';
  private descriptionTaskId: TaskId | null = null;
  /** The description last sent, so a failed save keeps it rather than following the reverted task. */
  private lastEmittedDescription: string | null = null;

  /** The native lift, shared by desktop's manual popover and the phone's modal sheet. */
  get element(): HTMLDialogElement {
    return this.surface().nativeElement;
  }

  /** Open in the browser top layer; the Design Lab keeps its contained specimen in flow. */
  open(): void {
    if (this.contained() || this.nativeOpen) return;
    if (this.modal()) this.element.showModal();
    else this.element.showPopover();
    this.nativeOpen = true;
  }

  /** Close before clearing selection so native focus restoration precedes our shared rule. */
  hide(): void {
    if (!this.nativeOpen) return;
    this.nativeOpen = false;
    if (this.modal()) this.element.close();
    else if (this.element.isConnected) this.element.hidePopover();
  }

  escape(event: Event): void {
    event.preventDefault();
    this.closed.emit();
  }

  constructor() {
    inject(DestroyRef).onDestroy(() => (this.destroyed = true));
    // Switching task flushes the old task's typed date before the field shows the new one (Slice 82.1,
    // R1.1); the field itself keeps a dirty entry through a live frame.
    effect(() => {
      const task = this.task();
      const field = this.dueField();
      untracked(() => {
        if (task.id === this.dueTaskId) return;
        const old = this.dueTaskId;
        this.dueTaskId = task.id;
        this.dueDateError.set(null);
        if (field === undefined) return;
        if (old !== null && field.dirty()) {
          const verdict = field.read();
          if (verdict !== null && verdict !== field.value()) this.dueDateChanged.emit({ id: old, dueDate: verdict });
        }
        field.reset(task.dueAt?.slice(0, 10) ?? '');
      });
    });
    // Switching task sends the old task's dirty description first, as the date does; a failed save
    // reverts the task, and the draft it failed on stays, dirty, for a retry (as Title's refused draft).
    effect(() => {
      const task = this.task();
      const descriptionFailed = this.saveStates().description?.state === 'failed';
      untracked(() => {
        const saved = task.description ?? '';
        if (task.id !== this.descriptionTaskId) {
          const old = this.descriptionTaskId;
          if (old !== null && !this.destroyed) this.sendDescription(old);
          this.descriptionTaskId = task.id;
          this.descriptionDraft.set(saved);
          this.lastEmittedDescription = null;
        } else if (descriptionFailed && this.descriptionDraft() === this.lastEmittedDescription) {
          // Kept: the base follows the reverted task, so the draft reads dirty.
        } else if (this.descriptionDraft() === this.baseDescription) {
          this.descriptionDraft.set(saved);
        }
        this.baseDescription = saved;
      });
    });
    effect(() => {
      const task = this.task();
      // A refused title write reverts the task (Slice 75); the draft it refused stays, dirty, for
      // an explicit retry rather than following the reverted value.
      const titleRefused = this.saveStates().title?.state === 'failed';
      untracked(() => {
        if (task.id !== this.titleTaskId) {
          this.titleTaskId = task.id;
          this.draft.set(task.title);
          this.baseTitle = task.title;
          this.titleError.set(null);
          this.lastEmitted = null;
        } else if (task.title === this.draft()) {
          this.baseTitle = task.title;
        } else if (titleRefused && this.draft() === this.lastEmitted) {
          this.baseTitle = task.title;
        } else if (this.draft() === this.baseTitle) {
          this.draft.set(task.title);
          this.baseTitle = task.title;
        }
      });
    });
  }

  updateDraft(title: string): void {
    this.draft.set(title);
    this.titleError.set(null);
  }

  /** Blur suppresses a duplicate commit; explicit Enter remains the retry after a refusal. */
  commitTitle(fromBlur = false): void {
    const title = this.draft().trim();
    if (title === '') {
      this.titleError.set('Enter a task title.');
      return;
    }
    this.titleError.set(null);
    this.draft.set(title);
    if (title === this.task().title) {
      this.baseTitle = title;
      return;
    }
    if (fromBlur && title === this.lastEmitted) return;
    this.lastEmitted = title;
    this.titleChanged.emit({ id: this.task().id, title });
  }

  /** Discard a local dirty draft before allowing Escape to close the drawer. */
  escapeTitle(event: Event): void {
    event.preventDefault();
    if (this.draft() === this.baseTitle) return;
    this.draft.set(this.task().title);
    this.baseTitle = this.task().title;
    this.titleError.set(null);
    event.stopPropagation();
  }

  changePriority(priority: TaskPriority): void {
    this.priorityChanged.emit({ id: this.task().id, priority });
  }

  /** A status chosen in the drawer; none while the checkbox's own write runs (Slice 85.2 R19). */
  changeStatus(status: TaskStatus, control: HTMLSelectElement): void {
    if (this.statusBusy()) {
      control.value = this.task().status;
      return;
    }
    if (status === this.task().status) return;
    this.statusChanged.emit({ id: this.task().id, status });
  }

  updateDescription(description: string): void {
    this.descriptionDraft.set(description);
  }

  /** The description commits on blur, once, when it differs from the saved one (Slice 85.2 R19). */
  commitDescription(): void {
    this.sendDescription(this.task().id);
  }

  /**
   * Commits a dirty description for a close that does not blur the field (a breakpoint crossing, a
   * coordinator hand-off, a lift opened by a shortcut), beside `flushDueDate` (step 11's review).
   */
  flushDescription(): void {
    if (this.destroyed) return;
    this.sendDescription(this.task().id);
  }

  private sendDescription(id: TaskId): void {
    const description = this.descriptionDraft().trim();
    if (description === this.baseDescription.trim()) return;
    this.baseDescription = description;
    this.lastEmittedDescription = description;
    this.descriptionDraft.set(description);
    this.descriptionChanged.emit({ id, description });
  }

  /** Escape on a dirty description restores it and keeps the drawer open; on a clean one it closes. */
  escapeDescription(event: Event): void {
    if (this.descriptionDraft() === this.baseDescription) return;
    event.preventDefault();
    event.stopPropagation();
    const saved = this.task().description ?? '';
    this.baseDescription = saved;
    this.descriptionDraft.set(saved);
    (event.target as HTMLTextAreaElement).value = saved;
  }

  /** The field committed a typed or picked date for this task. */
  commitDueDate(dueDate: string): void {
    this.dueDateError.set(null);
    this.dueDateChanged.emit({ id: this.task().id, dueDate });
  }

  refuseDueDate(): void {
    this.dueDateError.set(PARTIAL_DATE_SENTENCE);
  }

  clearDueRefusal(): void {
    this.dueDateError.set(null);
  }

  /**
   * Commits a dirty typed date for a close that does not blur the field (a breakpoint crossing, a
   * coordinator hand-off, a vanished task). A partial entry is dropped, never sent as a clear.
   */
  flushDueDate(): void {
    if (this.destroyed) return;
    this.dueField()?.flush();
  }

  changeEstimate(value: string): void {
    this.estimateChanged.emit({ id: this.task().id, estimate: value === '' ? null : Number(value) });
  }
}
