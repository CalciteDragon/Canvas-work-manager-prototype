import { ChangeDetectionStrategy, Component, input } from '@angular/core';
import type { Meta, StoryObj } from '@storybook/angular-vite';

/** §21's primitive without a task store: controls and title are independent siblings. */
@Component({
  selector: 'app-object-row-specimen',
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <article class="object-row" id="object-row-story"
      [class.object-row--static]="variant() === 'static' || variant() === 'read-only'"
      [class.object-row--overdue]="variant() === 'overdue' || variant() === 'arrived'"
      [attr.data-task-arrived]="variant() === 'arrived' ? '' : null"
      [class.object-row--finished]="variant() === 'finished'">
      <span class="object-row__control">
        @if (variant() !== 'static' && variant() !== 'read-only') {
          <input class="checkbox" type="checkbox" [checked]="variant() === 'finished'" aria-label="Complete launch announcement" />
        }
      </span>
      @if (variant() === 'static' || variant() === 'read-only') {
        <span class="object-row__title">Draft the launch announcement</span>
      } @else {
        <a class="object-row__title" href="#object-row-story">Draft the launch announcement</a>
      }
      <span class="object-row__meta">@if (variant() === 'arrived') {<span class="pill pill--accent">Opened from link</span> }{{ meta() }}</span>
      @if (variant() !== 'static' && variant() !== 'read-only') {
        <span class="object-row__tools"><button class="button button--ghost button--sm" type="button">Delete</button></span>
      }
      <span class="object-row__context">Website launch / Work / Tasks</span>
    </article>`,
})
class ObjectRowSpecimen {
  readonly variant = input('link');
  readonly meta = input('In progress · Due 24 Oct 2026');
}

const meta: Meta<ObjectRowSpecimen> = { title: 'Shared/ObjectRow', component: ObjectRowSpecimen };
export default meta;
type Story = StoryObj<ObjectRowSpecimen>;

export const LinkTitle: Story = {};
export const Static: Story = { args: { variant: 'static', meta: '24 Oct 2026' } };
// 85.1 R7: high priority is its word; only overdue colours the edge.
export const HighPriority: Story = { args: { variant: 'high-priority', meta: 'High priority · Due 24 Oct 2026' } };
export const Overdue: Story = { args: { variant: 'overdue', meta: 'Due 20 Oct 2026 · Overdue' } };
export const Finished: Story = { args: { variant: 'finished', meta: 'Done · Completed 21 Oct 2026' } };
export const ReadOnly: Story = { args: { variant: 'read-only', meta: 'Blocked · Due 24 Oct 2026' } };
/** A task link landed here (Slice 82.1): an "Opened from link" pill first in the meta, text rather than a tint or an edge. */
export const Arrived: Story = { args: { variant: 'arrived', meta: 'Due 21 Aug 2026 · Overdue' } };
