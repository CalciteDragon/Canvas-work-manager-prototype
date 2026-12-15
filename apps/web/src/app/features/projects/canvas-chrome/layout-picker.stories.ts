import type { Meta, StoryObj } from '@storybook/angular-vite';
import { componentWrapperDecorator } from '@storybook/angular-vite';
import { expect, userEvent, within } from 'storybook/test';
import { LayoutPicker } from './layout-picker';

/**
 * Slice 85.5's layout picker (§27, §28): two `aria-pressed` buttons in a "Layout" group at the canvas's top right,
 * the pressed one on a raised thumb. The canvas answers a choice with the new mode; here `mode` is the arg.
 */
const meta: Meta<LayoutPicker> = {
  title: 'Projects/Canvas chrome/LayoutPicker',
  component: LayoutPicker,
  args: { mode: 'flow', disabled: false },
  // Room on the start side for the tip, which sits in the canvas bar's empty band.
  decorators: [componentWrapperDecorator((story) => `<div style="display: flex; justify-content: flex-end; padding: var(--space-6); min-inline-size: var(--layout-drawer-width)">${story}</div>`)],
};
export default meta;
type Story = StoryObj<LayoutPicker>;

/** Flow pressed, at rest. */
export const Flow: Story = {
  play: async ({ canvasElement }) => {
    const group = within(canvasElement).getByRole('group', { name: 'Layout' });
    await expect(within(group).getByRole('button', { name: 'Flow layout' })).toHaveAttribute('aria-pressed', 'true');
    await expect(within(group).getByRole('button', { name: 'Grid layout' })).toHaveAttribute('aria-pressed', 'false');
  },
};

/** Grid pressed; the thumb has slid to the end segment. */
export const Grid: Story = { args: { mode: 'grid' } };

/** Keyboard focus on the unpressed segment shows its name on the picker's start side. */
export const FocusedName: Story = {
  play: async ({ canvasElement }) => {
    const group = within(canvasElement).getByRole('group', { name: 'Layout' });
    await userEvent.tab();
    await userEvent.keyboard('{ArrowRight}');
    await expect(within(group).getByRole('button', { name: 'Grid layout' })).toHaveFocus();
  },
};

/** A read-only (archived) project: still readable and focusable, `aria-disabled`, with the reason as its tip. */
export const ReadOnly: Story = {
  args: { mode: 'grid', disabled: true },
  play: async ({ canvasElement }) => {
    const group = within(canvasElement).getByRole('group', { name: 'Layout' });
    await expect(within(group).getByRole('button', { name: 'Flow layout' })).toHaveAttribute('aria-disabled', 'true');
  },
};
