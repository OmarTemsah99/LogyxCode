import { Inject, Injectable } from '@nestjs/common';
import type {
  ActorContext,
  LogyxKernel,
  MemberWithUser,
  OrganizationEntity,
  PlanIdentity,
  WorkspacePlanStatus,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';
import type { WorkspacePlanStatusEntity } from './entities/workspace-plan.entity.js';

export type OrganizationRecord = OrganizationEntity;
export type MemberRecord = MemberWithUser;

function createOrgActor(
  userId: string = 'system',
  actor?: ActorContext | null,
  identity?: PlanIdentity,
): ActorContext {
  if (actor) {
    return actor;
  }
  return {
    userId,
    name: null,
    email: identity?.email ?? null,
    emailVerified: Boolean(identity?.emailVerified),
    activeOrganizationId: null,
    mode: 'cloud',
    readOnly: false,
  };
}

/**
 * OrganizationsService delegates workspace management and membership lookup
 * to the core.organizations plugin via LogyxKernel.
 */
@Injectable()
export class OrganizationsService {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  public async clearPlanStatusCache(workspaceId?: string): Promise<void> {
    try {
      await this.kernel.executeCommand<boolean>(
        'organizations.clearPlanStatusCache',
        { workspaceId },
        createOrgActor('system'),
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
      return await this.kernel.executeQuery<WorkspacePlanStatus>(
        'organizations.getPlanStatus',
        { workspaceId, sessionUser },
        createOrgActor(sessionUser?.id ?? 'anonymous', actor, sessionUser),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async findOne(
    id: string,
    actor?: ActorContext | null,
  ): Promise<OrganizationRecord | null> {
    try {
      return await this.kernel.executeQuery<OrganizationRecord | null>(
        'organizations.getById',
        { id },
        actor ?? null,
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async findUserOrganizations(
    userId: string,
    actor?: ActorContext | null,
  ): Promise<OrganizationRecord[]> {
    try {
      return await this.kernel.executeQuery<OrganizationRecord[]>(
        'organizations.listMine',
        {},
        createOrgActor(userId, actor),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async findMembers(
    organizationId: string,
    actor?: ActorContext | null,
  ): Promise<MemberRecord[]> {
    try {
      return await this.kernel.executeQuery<MemberRecord[]>(
        'organizations.listMembers',
        { organizationId },
        createOrgActor('system', actor),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async findMembership(
    organizationId: string,
    userId: string,
    actor?: ActorContext | null,
  ): Promise<MemberRecord | null> {
    try {
      return await this.kernel.executeQuery<MemberRecord | null>(
        'organizations.getMembership',
        { organizationId, userId },
        createOrgActor(userId, actor),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async deleteOrganization(
    id: string,
    actor?: ActorContext | null,
  ): Promise<OrganizationRecord> {
    try {
      return await this.kernel.executeCommand<OrganizationRecord>(
        'organizations.delete',
        { id },
        actor ?? null,
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }
}
