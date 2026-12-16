import * as z from 'zod';
import { IsoDateTimeSchema } from './common';
import { AgentConnectionIdSchema, WorkspaceIdSchema } from './ids';

/** One line of an agent's digest: trimmed, 1 to 300 characters. */
const DigestLineSchema = z.string().trim().min(1).max(300);

/**
 * What `write_daily_digest` takes (Slice 88): the digest an agent wrote for the person, one to six
 * short lines. Home shows it for 24 hours after it is written.
 */
export const WriteDailyDigestInputSchema = z.object({
  lines: z.array(DigestLineSchema).min(1).max(6),
});
export type WriteDailyDigestInput = z.infer<typeof WriteDailyDigestInputSchema>;

/**
 * A workspace's stored digest (Slice 88). At most one per workspace: writing again replaces it.
 * `agentConnectionId` is the connection that wrote it; Home names it by the connection's
 * current name.
 */
export const DailyDigestSchema = z.object({
  workspaceId: WorkspaceIdSchema,
  lines: z.array(DigestLineSchema).min(1).max(6),
  writtenAt: IsoDateTimeSchema,
  agentConnectionId: AgentConnectionIdSchema,
});
export type DailyDigest = z.infer<typeof DailyDigestSchema>;
