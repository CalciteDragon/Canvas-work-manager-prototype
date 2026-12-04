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
import { committableDate, PARTIAL_DATE_SENTENCE } from '../../shared/controls/date-entry';
import { TaskPrioritySchema, type Task, type TaskId, type TaskPriority } from '@cwm/contracts';
import { isOverdue } from './task-overdue';
import { taskPriorityLabel, taskStatusLabel } from './task-meta';
import type { TaskDrawerField, TaskFieldSave, TaskFieldSaves } from './task-write-state';

const FIELD_NAMES: Record<TaskDrawerField, string> = { title: 'Title', priority: 'Priority', dueAt: 'Due date', estimate: 'Estimate' };

/** Keys that never mark the date field as being typed in (Slice 82.1, R1.1). */
const NOT_TYPING = new Set(['Tab', 'Enter', 'Escape', 'Shift', 'Control', 'Alt', 'Meta']);

/** Said once per dirty spell on the first Tab out of a typed date (Slice 82.2 R4.4). */
const DUE_NOT_SAVED_NOTICE = 'Due date not saved yet. Leave the field or press Enter to save.';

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
  imports: [Icon],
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
  readonly titleChanged = output<{ id: TaskId; title: string }>();
  readonly priorityChanged = output<{ id: TaskId; priority: TaskPriority }>();
  readonly dueDateChanged = output<{ id: TaskId; dueDate: string }>();
  readonly estimateChanged = output<{ id: TaskId; estimate: number | null }>();
  readonly closed = output<void>();

  readonly priorities = TaskPrioritySchema.options;
  readonly priorityLabel = taskPriorityLabel;
  readonly statusLabel = taskStatusLabel;
  /** The estimate's hint, which says what the points are for (Slice 84 R1.4). */
  readonly estimateHintId = computed(() => `task-estimate-hint-${this.task().id}`);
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
  private readonly dueInput = viewChild<ElementRef<HTMLInputElement>>('dueInput');
  /** A `keydown` marked the field as being typed in, so its `change` waits for a commit point. */
  private dueTyping = false;
  /**
   * The task whose typed date is not yet committed. Only this is stored; the value is read at
   * commit. A signal since Slice 82.2 (R4.4): the field says "Not saved yet" while it is set.
   */
  readonly dueDirtyFor = signal<TaskId | null>(null);
  /** The one spoken reminder per dirty spell that Tab does not save (Slice 82.2 R4.4). */
  readonly dueNotice = signal('');
  /** The task, and its saved date, that the date input currently holds. */
  private dueTaskId: TaskId | null = null;
  private dueSaved = '';
  private destroyed = false;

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
    // The drawer owns the date input's value (Slice 82.1, R1.1): a live frame must not rewrite what
    // the person is typing, and switching task flushes the old task's entry before showing the new one.
    effect(() => {
      const task = this.task();
      const element = this.dueInput()?.nativeElement;
      const saved = task.dueAt?.slice(0, 10) ?? '';
      untracked(() => {
        if (task.id !== this.dueTaskId) {
          const old = this.dueTaskId;
          if (old !== null && element && this.dueDirtyFor() === old) {
            const verdict = committableDate(element);
            if (verdict !== null && verdict !== this.dueSaved) this.dueDateChanged.emit({ id: old, dueDate: verdict });
          }
          this.dueTaskId = task.id;
          this.dueDirtyFor.set(null);
          this.dueNotice.set('');
          this.dueTyping = false;
          this.dueDateError.set(null);
          if (element) element.value = saved;
        } else if (element && this.dueDirtyFor() !== task.id && this.dueDateError() === null) {
          element.value = saved;
        }
        this.dueSaved = saved;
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

  /** A key in the date field marks it as typed in; the refusal goes on the next keystroke. */
  dueKeydown(event: KeyboardEvent): void {
    // Tab moves between the date's parts (and onto its calendar button) without saving; the first
    // Tab of a dirty spell says so once (Slice 82.2 R4.4).
    if (event.key === 'Tab' && this.dueDirtyFor() === this.task().id && this.dueNotice() === '') {
      this.dueNotice.set(DUE_NOT_SAVED_NOTICE);
    }
    if (NOT_TYPING.has(event.key)) return;
    this.dueTyping = true;
    this.dueDirtyFor.set(this.task().id);
    this.dueDateError.set(null);
  }

  /** A pointer in the field (the picker's button) ends typing; it never drops a typed entry. */
  duePointerdown(): void {
    this.dueTyping = false;
  }

  /**
   * A `change` that follows typing waits for blur, Enter or a flush (Chromium fires one per settled
   * part, through years like 0202). One that does not — the native picker, or `fill()` — commits now.
   */
  dueChange(): void {
    this.dueDirtyFor.set(this.task().id);
    if (this.dueTyping) return;
    this.commitDueDate(true);
  }

  /** Blur and Enter commit, showing a refusal. */
  commitDueDate(showRefusal = true): void {
    const element = this.dueInput()?.nativeElement;
    if (!element || this.dueDirtyFor() !== this.task().id) return;
    const verdict = committableDate(element);
    if (verdict === null) {
      if (showRefusal) {
        this.dueDateError.set(PARTIAL_DATE_SENTENCE);
        // The refusal replaces "Leave the field or press Enter", which is no longer true.
        this.dueNotice.set('');
      }
      return;
    }
    this.dueDirtyFor.set(null);
    this.dueNotice.set('');
    this.dueTyping = false;
    this.dueDateError.set(null);
    if (verdict !== this.dueDate()) this.dueDateChanged.emit({ id: this.task().id, dueDate: verdict });
  }

  /**
   * Commits a dirty typed date for a close that does not blur the field (a breakpoint crossing, a
   * coordinator hand-off, a vanished task). A partial entry is dropped, never sent as a clear.
   */
  flushDueDate(): void {
    if (this.destroyed) return;
    this.commitDueDate(false);
  }

  /** Escape discards a dirty or refused date and keeps the drawer open; a second Escape closes it. */
  escapeDueDate(event: Event): void {
    const element = this.dueInput()?.nativeElement;
    if (!element) return;
    const dirty = this.dueDirtyFor() === this.task().id && (element.value !== this.dueDate() || element.validity?.badInput === true);
    if (!dirty && this.dueDateError() === null) return;
    event.preventDefault();
    event.stopPropagation();
    element.value = this.dueDate();
    this.dueDirtyFor.set(null);
    this.dueNotice.set('');
    this.dueTyping = false;
    this.dueDateError.set(null);
  }

  changeEstimate(value: string): void {
    this.estimateChanged.emit({ id: this.task().id, estimate: value === '' ? null : Number(value) });
  }
}
