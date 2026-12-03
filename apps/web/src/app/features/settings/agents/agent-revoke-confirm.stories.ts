import { provideRouter } from '@angular/router';
import { applicationConfig, type Meta, type StoryObj } from '@storybook/angular-vite';
import { expect, fn, userEvent, within } from 'storybook/test';
import { AgentRevokeConfirm } from './agent-revoke-confirm';

/** Slice 83's Revoke confirmation (R3): permanent, and said to be. */
const meta: Meta<AgentRevokeConfirm> = {
  title: 'Settings/AgentRevokeConfirm',
  component: AgentRevokeConfirm,
  decorators: [applicationConfig({ providers: [provideRouter([])] })],
  args: { name: 'Cursor', opener: document.body, revoke: fn(async () => undefined) },
};
export default meta;
type Story = StoryObj<AgentRevokeConfirm>;

/** The question, the permanence, and Cancel then Revoke, with Cancel focused. */
export const Confirm: Story = {
  play: async ({ canvasElement }) => {
    const dialog = within(canvasElement.ownerDocument.body);
    await expect(dialog.getByRole('heading', { name: 'Revoke “Cursor”?' })).toBeVisible();
    await expect(dialog.getByText(/This can’t be undone/)).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Cancel' })).toHaveFocus();
  },
};

/** A failed revoke stays in the dialog, and Revoke becomes Try again. */
export const Failed: Story = {
  args: { revoke: fn(async () => { throw new Error('the host answered 500'); }) },
  play: async ({ canvasElement }) => {
    const dialog = within(canvasElement.ownerDocument.body);
    await userEvent.click(dialog.getByRole('button', { name: 'Revoke' }));
    await expect(await dialog.findByText('Couldn’t revoke Cursor. Try again.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Try again' })).toBeVisible();
  },
};
