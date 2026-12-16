import { describe, expect, it } from 'vitest';
import { DailyDigestSchema, WriteDailyDigestInputSchema } from './digest';

describe('WriteDailyDigestInputSchema (Slice 88)', () => {
  it('takes 1 to 6 lines, trimmed', () => {
    expect(WriteDailyDigestInputSchema.parse({ lines: ['  Three tasks are due today.  '] })).toEqual({ lines: ['Three tasks are due today.'] });
    expect(WriteDailyDigestInputSchema.safeParse({ lines: Array.from({ length: 6 }, (_, i) => `Line ${i}`) }).success).toBe(true);
  });

  it('refuses no lines, seven lines, a blank line and a line over 300 characters', () => {
    expect(WriteDailyDigestInputSchema.safeParse({ lines: [] }).success).toBe(false);
    expect(WriteDailyDigestInputSchema.safeParse({ lines: Array.from({ length: 7 }, (_, i) => `Line ${i}`) }).success).toBe(false);
    expect(WriteDailyDigestInputSchema.safeParse({ lines: ['   '] }).success).toBe(false);
    expect(WriteDailyDigestInputSchema.safeParse({ lines: ['x'.repeat(301)] }).success).toBe(false);
    expect(WriteDailyDigestInputSchema.safeParse({ lines: ['x'.repeat(300)] }).success).toBe(true);
  });
});

describe('DailyDigestSchema (Slice 88)', () => {
  it('is one workspace’s digest: its lines, when and which connection wrote it', () => {
    const digest = { workspaceId: 'workspace-demo', lines: ['Two tasks are overdue.'], writtenAt: '2026-12-16T07:00:00.000Z', agentConnectionId: 'agent-1' };
    expect(DailyDigestSchema.parse(digest)).toEqual(digest);
    expect(DailyDigestSchema.safeParse({ ...digest, agentConnectionId: undefined }).success).toBe(false);
  });
});
