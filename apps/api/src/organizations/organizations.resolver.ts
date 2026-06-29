import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { Resolver, Query, Args, Mutation } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { GraphQLError } from 'graphql';
import { OrganizationsService } from './organizations.service.js';
import { OrganizationEntity } from './entities/organization.entity.js';
import { MemberEntity } from './entities/member.entity.js';
import { WorkspaceGuard } from './workspace.guard.js';
import { WorkspaceOwnerGuard } from './workspace-owner.guard.js';

/**
 * OrganizationsResolver provides GraphQL endpoints for fetching
 * user organizations and workspace members.
 */
@Resolver()
export class OrganizationsResolver {
  constructor(private readonly organizationsService: OrganizationsService) {}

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
}
