import { provideRouter } from '@angular/router';
import { applicationConfig, type Meta, type StoryObj } from '@storybook/angular-vite';
import type { AgentConnectionSetup, CreateAgentConnectionInput } from '@cwm/contracts';
import { expect, fn, userEvent, within } from 'storybook/test';
import { AgentConnectDialog } from './agent-connect-dialog';

const setupFor = ({ name, permissions }: CreateAgentConnectionInput): AgentConnectionSetup => ({
  connection: { id: 'agent-1a2b3c4d', userId: 'user-demo', name, permissions, revoked: false, createdAt: '2026-08-27T16:00:00.000Z' } as AgentConnectionSetup['connection'],
  mcpUrl: 'http://127.0.0.1:4310/mcp',
  auth: { kind: 'bearer', token: 'prototype-agent-1a2b3c4d' },
});

/** Slice 83's Connect dialog (R1.5) and its setup step (R2.1). */
const meta: Meta<AgentConnectDialog> = {
  title: 'Settings/AgentConnectDialog',
  component: AgentConnectDialog,
  decorators: [applicationConfig({ providers: [provideRouter([])] })],
  args: { opener: document.body, connect: fn(async (input: CreateAgentConnectionInput) => setupFor(input)) },
};
export default meta;
type Story = StoryObj<AgentConnectDialog>;

/** The form: Name focused, the four reads preset, Cancel then Connect. */
export const Form: Story = {
  play: async ({ canvasElement }) => {
    const dialog = within(canvasElement.ownerDocument.body);
    await expect(dialog.getByRole('heading', { name: 'Connect an agent' })).toBeVisible();
    await expect(dialog.getByLabelText('Name')).toHaveFocus();
    await expect(dialog.getByRole('checkbox', { name: 'Read tasks' })).toBeChecked();
    await expect(dialog.getByRole('checkbox', { name: 'Modify tasks' })).not.toBeChecked();
  },
};

/** After Connect: the token, the HTTP settings and the stdio line, each with Copy, and Done. */
export const Setup: Story = {
  play: async ({ canvasElement }) => {
    const dialog = within(canvasElement.ownerDocument.body);
    await userEvent.type(dialog.getByLabelText('Name'), 'Zed');
    await userEvent.click(dialog.getByRole('button', { name: 'Connect' }));
    await expect(await dialog.findByRole('heading', { name: 'Set up Zed' })).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Done' })).toBeVisible();
  },
};

/** A name one of the person's live connections has: said beside the field, the name kept. */
export const DuplicateName: Story = {
  args: {
    connect: fn(async () => {
      throw Object.assign(new Error('a connection called "Claude" already exists'), { code: 'rule_violation', details: { field: 'name', existingName: 'Claude' } });
    }),
  },
  play: async ({ canvasElement }) => {
    const dialog = within(canvasElement.ownerDocument.body);
    await userEvent.type(dialog.getByLabelText('Name'), 'claude');
    await userEvent.click(dialog.getByRole('button', { name: 'Connect' }));
    await expect(await dialog.findByText('A connection called Claude already exists.')).toBeVisible();
  },
};
