import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { Resolver, Query, Args, Mutation } from '@nestjs/graphql';
import { Optional, UseGuards } from '@nestjs/common';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { GraphQLError } from 'graphql';
import { toActorContext } from '../core/actor-context.helper.js';
import {
  OrganizationsService,
  type MemberRecord,
  type OrganizationRecord,
} from './organizations.service.js';
import { OrganizationEntity } from './entities/organization.entity.js';
import { MemberEntity } from './entities/member.entity.js';
import { WorkspacePlanStatusEntity } from './entities/workspace-plan.entity.js';
import { WorkspaceGuard } from './workspace.guard.js';
import { WorkspaceOwnerGuard } from './workspace-owner.guard.js';
import { WorkspacePlanService } from './workspace-plan.service.js';

/**
 * OrganizationsResolver provides GraphQL endpoints for fetching
 * user organizations and workspace members.
 */
@Resolver()
export class OrganizationsResolver {
  constructor(
    private readonly organizationsService: OrganizationsService,
    @Optional() private readonly workspacePlanService?: WorkspacePlanService,
  ) {}

  @UseGuards(CustomAuthGuard)
  @Query(() => [OrganizationEntity], { name: 'myOrganizations' })
  public findMyOrganizations(
    @Session() session: UserSession,
  ): Promise<OrganizationRecord[]> {
    return this.organizationsService.findUserOrganizations(
      session.user.id,
      toActorContext(session),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => OrganizationEntity, { name: 'organization', nullable: true })
  public findOne(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ): Promise<OrganizationRecord | null> {
    return this.organizationsService.findOne(id, toActorContext(session));
  }

  @UseGuards(CustomAuthGuard, WorkspaceGuard)
  @Query(() => [MemberEntity], { name: 'workspaceMembers' })
  public findMembers(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Session() session?: UserSession,
  ): Promise<MemberRecord[]> {
    return this.organizationsService.findMembers(
      workspaceId,
      toActorContext(session),
    );
  }

  @UseGuards(CustomAuthGuard, WorkspaceOwnerGuard)
  @Mutation(() => OrganizationEntity, { name: 'deleteOrganization' })
  public deleteOrganization(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Session() session?: UserSession,
  ): Promise<OrganizationRecord> {
    return this.organizationsService.deleteOrganization(
      workspaceId,
      toActorContext(session),
    );
  }

  @UseGuards(CustomAuthGuard, WorkspaceGuard)
  @Query(() => WorkspacePlanStatusEntity, { name: 'workspacePlanStatus' })
  public getWorkspacePlanStatus(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Session() session: UserSession,
  ): Promise<WorkspacePlanStatusEntity> {
    if (!this.workspacePlanService) {
      throw new GraphQLError('Workspace plan service unavailable');
    }
    const sessionUser = session?.user as
      | {
          id?: string | null;
          email?: string | null;
          emailVerified?: boolean | null;
        }
      | undefined;
    return this.workspacePlanService.getWorkspacePlanStatus(
      workspaceId,
      sessionUser,
      toActorContext(session),
    );
  }
}
