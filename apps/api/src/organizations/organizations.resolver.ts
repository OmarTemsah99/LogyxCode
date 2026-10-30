import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { Resolver, Query, Args, Mutation } from '@nestjs/graphql';
import { Optional, UseGuards } from '@nestjs/common';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { GraphQLError } from 'graphql';
import { OrganizationsService } from './organizations.service.js';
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
  findMyOrganizations(@Session() session: UserSession) {
    return this.organizationsService.findUserOrganizations(session.user.id);
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => OrganizationEntity, { name: 'organization', nullable: true })
  async findOne(
    @Args('id', { type: () => String }) id: string,
    @Session() session: UserSession,
  ) {
    const member = await this.organizationsService.findMembership(
      id,
      session.user.id,
    );
    if (!member) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }
    return this.organizationsService.findOne(id);
  }

  @UseGuards(CustomAuthGuard, WorkspaceGuard)
  @Query(() => [MemberEntity], { name: 'workspaceMembers' })
  findMembers(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
  ) {
    return this.organizationsService.findMembers(workspaceId);
  }

  @UseGuards(CustomAuthGuard, WorkspaceOwnerGuard)
  @Mutation(() => OrganizationEntity, { name: 'deleteOrganization' })
  async deleteOrganization(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
  ) {
    return this.organizationsService.deleteOrganization(workspaceId);
  }

  @UseGuards(CustomAuthGuard, WorkspaceGuard)
  @Query(() => WorkspacePlanStatusEntity, { name: 'workspacePlanStatus' })
  async getWorkspacePlanStatus(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Session() session: UserSession,
  ): Promise<WorkspacePlanStatusEntity> {
    if (!this.workspacePlanService) {
      throw new GraphQLError('Workspace plan service unavailable');
    }
    return this.workspacePlanService.getWorkspacePlanStatus(
      workspaceId,
      session?.user as {
        id?: string | null;
        email?: string | null;
        emailVerified?: boolean | null;
      },
    );
  }
}
