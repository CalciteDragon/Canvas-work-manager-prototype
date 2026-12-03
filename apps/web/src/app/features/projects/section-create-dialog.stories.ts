import { ProjectSectionSchema } from '@cwm/contracts';
import type { Meta, StoryObj } from '@storybook/angular-vite';
import { moduleMetadata } from '@storybook/angular-vite';
import type { ProjectId, ProjectPageId, ShortcutSource } from '@cwm/contracts';
import { fn } from 'storybook/test';
import { FakeWorkManagerGateway } from '../../core/gateway/testing/fake-gateway';
import { WORK_MANAGER_GATEWAY } from '../../core/gateway/work-manager-gateway';
import { SECTION_REGISTRY } from './sections/registry';
import { SectionCreateDialog } from './section-create-dialog';
import type { Failure } from '../../shared/feedback/failure';
import { ShortcutStore } from './shortcuts/shortcut-store';

const PROJECT = 'project-story' as ProjectId;
const PAGE = 'page-story' as ProjectPageId;

const source: ShortcutSource = {
  section: ProjectSectionSchema.parse({ id: 'section-kitchen', projectId: PROJECT, pageId: 'page-work', type: 'task-list', position: 0, columnSpan: 12, collapsed: false, config: {}, createdAt: '2026-08-24T16:00:00.000Z', updatedAt: '2026-08-24T16:00:00.000Z' }),
  sourceSectionId: 'section-kitchen' as ShortcutSource['sourceSectionId'],
  type: 'task-list',
  name: 'Kitchen tasks',
  projectId: PROJECT,
  projectName: 'Home renovation',
  pageId: 'page-work' as ProjectPageId,
  pageKind: 'work',
  breadcrumb: ['Home renovation', 'Kitchen'],
  alreadyPlaced: false,
};

const meta: Meta<SectionCreateDialog> = {
  title: 'Projects/SectionCreateDialog',
  component: SectionCreateDialog,
  decorators: [
    moduleMetadata({
      providers: [
        ShortcutStore,
        {
          provide: WORK_MANAGER_GATEWAY,
          useValue: new FakeWorkManagerGateway({ shortcutSources: [source] }),
        },
      ],
    }),
  ],
  args: {
    types: SECTION_REGISTRY,
    projectId: PROJECT,
    pageId: PAGE,
    shortcutsAllowed: false,
    create: fn(async () => null),
    createShortcut: fn(async (_source: ShortcutSource) => null),
  },
};

export default meta;
type Story = StoryObj<SectionCreateDialog>;

export const Default: Story = {};

export const HomeWithShortcuts: Story = {
  args: { shortcutsAllowed: true, rootName: 'Home renovation' },
};

export const Pending: Story = {
  args: { create: () => new Promise<Failure | null>(() => undefined) },
};

export const Failed: Story = {
  args: { create: async (): Promise<Failure> => ({ sentence: 'Couldn’t add the Task List section. Try again.', reason: 'The prototype host is not answering.' }) },
};

export const AnchorGone: Story = {
  args: { create: async (): Promise<Failure> => ({ sentence: 'That insertion point is no longer available. Close this dialog and choose another point.', reason: null }) },
};
