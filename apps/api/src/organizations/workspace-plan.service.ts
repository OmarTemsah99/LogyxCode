import { Inject, Injectable } from '@nestjs/common';
import type {
  ActorContext,
  LogyxKernel,
  PlanIdentity,
  StoredPlanMetadata,
  WorkspacePlanStatus,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';
import type { WorkspacePlanStatusEntity } from './entities/workspace-plan.entity.js';

export {
  buildEntitlementPayload,
  isVerifiedFounderIdentity,
  type PlanTier,
  type StoredPlanMetadata,
} from '@logyx/core';

function createPlanActor(
  identity?: PlanIdentity,
  actor?: ActorContext | null,
): ActorContext {
  if (actor) {
    return actor;
  }
  return {
    userId: identity?.id ?? 'anonymous',
    name: null,
    email: identity?.email ?? null,
    emailVerified: Boolean(identity?.emailVerified),
    activeOrganizationId: null,
    mode: 'cloud',
    readOnly: false,
  };
}

@Injectable()
export class WorkspacePlanService {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  public async issueSignedPlanEntitlement(
    workspaceId: string,
    tier: 'PRO' | 'TEAM' | 'FOUNDER_UNLIMITED',
    expiresAt: string = 'never',
    externalSubscriptionId?: string,
  ): Promise<StoredPlanMetadata> {
    try {
      return await this.kernel.executeCommand<StoredPlanMetadata>(
        'organizations.issueSignedPlan',
        {
          workspaceId,
          tier,
          expiresAt,
          externalSubscriptionId,
        },
        createPlanActor({ id: 'system' }),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async getWorkspacePlanStatus(
    workspaceId: string,
    sessionUser?: PlanIdentity,
    actor?: ActorContext | null,
  ): Promise<WorkspacePlanStatusEntity> {
    try {
      const status = await this.kernel.executeQuery<WorkspacePlanStatus>(
        'organizations.getPlanStatus',
        {
          workspaceId,
          sessionUser,
        },
        createPlanActor(sessionUser, actor),
      );
      return status;
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async clearPlanStatusCache(workspaceId?: string): Promise<void> {
    try {
      await this.kernel.executeCommand<boolean>(
        'organizations.clearPlanStatusCache',
        { workspaceId },
        createPlanActor({ id: 'system' }),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }
}
