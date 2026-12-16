import { WriteDailyDigestInputSchema, type DailyDigest } from '@cwm/contracts';
import type { DailyDigestRepository, UnitOfWork } from '@cwm/repositories';
import type { ActivityService } from './activity-service';
import { assertPermitted, type ActorContext } from './actor';
import type { Clock } from './clock';
import { DomainRuleError } from './errors';

export interface DailyDigestServiceDependencies {
  digests: DailyDigestRepository;
  activity: ActivityService;
  clock: Clock;
  unitOfWork: UnitOfWork;
}

/**
 * Slice 88: the daily digest the person's own agent writes, so the app needs no AI provider key.
 *
 * Only an agent writes it, and only with `digest.write`: the digest says who wrote it, and a
 * person or the system writing one would put words in an agent's mouth. One per workspace;
 * writing again replaces it. Home shows it for 24 hours (`DashboardService`).
 *
 * The write runs inside the unit of work with its `digest.written` activity, so the live frame
 * that refreshes Home goes out after the commit (§62).
 */
export class DailyDigestService {
  constructor(private readonly dependencies: DailyDigestServiceDependencies) {}

  async write(actor: ActorContext, input: unknown): Promise<DailyDigest> {
    if (actor.actor !== 'agent') throw new DomainRuleError('only a connected agent writes the daily digest');
    assertPermitted(actor, 'digest.write');
    const { lines } = WriteDailyDigestInputSchema.parse(input);

    return this.dependencies.unitOfWork.run(async () => {
      const digest: DailyDigest = {
        workspaceId: actor.workspaceId,
        lines,
        writtenAt: this.dependencies.clock.now().toISOString(),
        agentConnectionId: actor.agentConnectionId,
      };
      await this.dependencies.digests.save(digest);
      await this.dependencies.activity.record(actor, {
        action: 'digest.written',
        entityType: 'agent_connection',
        entityId: actor.agentConnectionId,
        summary: 'Wrote the daily digest',
      });
      return digest;
    });
  }
}
