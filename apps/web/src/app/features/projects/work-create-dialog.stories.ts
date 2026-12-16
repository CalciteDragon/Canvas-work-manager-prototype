import type { Meta, StoryObj } from '@storybook/angular-vite';
import type { ProjectId } from '@cwm/contracts';
import { expect, fn, userEvent, within } from 'storybook/test';
import { WorkCreateDialog } from './work-create-dialog';
import type { Failure } from '../../shared/feedback/failure';

const parent = { id: 'project-root' as ProjectId, name: 'Renovation' };

const meta: Meta<WorkCreateDialog> = {
  title: 'Projects/WorkCreateDialog',
  component: WorkCreateDialog,
  args: { parent, create: fn(async () => null), closed: fn() },
};
export default meta;
type Story = StoryObj<WorkCreateDialog>;

/** Work creation starts under the root even while viewing a descendant. */
export const Default: Story = {};

export const Pending: Story = {
  args: { create: () => new Promise<Failure | null>(() => undefined) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByRole('textbox', { name: 'Name' }), 'Paint samples');
    await userEvent.click(canvas.getByRole('button', { name: /^Create$/ }));
    await expect(canvas.getByRole('dialog')).toHaveAttribute('aria-busy', 'true');
  },
};

export const Refused: Story = {
  args: { create: async (): Promise<Failure> => ({ sentence: 'Couldn’t add “Paint samples”. Try again.', reason: 'The parent is archived.' }) },
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    await userEvent.type(canvas.getByRole('textbox', { name: 'Name' }), 'Paint samples');
    await userEvent.click(canvas.getByRole('button', { name: /^Create$/ }));
    await expect(canvas.getByRole('alert')).toHaveTextContent('Couldn’t add “Paint samples”. Try again.');
  },
};
