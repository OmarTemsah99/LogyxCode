import { ForbiddenException, Injectable } from '@nestjs/common';
import { GraphQLError } from 'graphql';
import { Prisma8Service } from '../prisma8.service.js';
import {
  canAuthorOrAdminAct,
  hasMinimumRole,
  normalizeWorkspaceRole,
  type WorkspaceRole,
} from './workspace-roles.js';

export interface WorkspaceMemberRecord {
  id: string;
  organizationId: string;
  userId: string;
  role: WorkspaceRole;
}

@Injectable()
export class WorkspacePermissionsService {
  constructor(private readonly prisma8: Prisma8Service) {}

  async findMember(
    organizationId: string,
    userId: string,
  ): Promise<WorkspaceMemberRecord | null> {
    const member = await this.prisma8.orm.public.Member.where({
      organizationId,
      userId,
    }).first();

    if (!member) {
      return null;
    }

    return {
      id: String(member.id),
      organizationId: String(member.organizationId),
      userId: String(member.userId),
      role: normalizeWorkspaceRole(member.role),
    };
  }

  async assertMinimumRole(
    organizationId: string,
    userId: string,
    requiredRole: WorkspaceRole,
    customMessage?: string,
  ): Promise<WorkspaceMemberRecord> {
    const member = await this.findMember(organizationId, userId);

    if (!member) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }

    if (!hasMinimumRole(member.role, requiredRole)) {
      throw new GraphQLError(
        customMessage ??
          `Forbidden: Requires at least '${requiredRole}' role in this workspace`,
        { extensions: { code: 'FORBIDDEN' } },
      );
    }

    return member;
  }

  async assertAuthorOrAdmin(
    organizationId: string,
    userId: string,
    authorId: string | null | undefined,
    customMessage?: string,
  ): Promise<WorkspaceMemberRecord> {
    const member = await this.findMember(organizationId, userId);

    if (!member) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        { extensions: { code: 'UNAUTHORIZED' } },
      );
    }

    if (!canAuthorOrAdminAct(member.role, userId, authorId)) {
      throw new GraphQLError(
        customMessage ??
          'Forbidden: Only the author or a workspace admin/owner can perform this action',
        { extensions: { code: 'FORBIDDEN' } },
      );
    }

    return member;
  }

  async assertServiceRole(
    organizationId: string,
    userId: string,
    requiredRole: WorkspaceRole,
    customMessage?: string,
  ): Promise<WorkspaceMemberRecord> {
    const member = await this.findMember(organizationId, userId);

    if (!member) {
      throw new ForbiddenException('You are not a member of this workspace');
    }

    if (!hasMinimumRole(member.role, requiredRole)) {
      throw new ForbiddenException(
        customMessage ??
          `Requires at least '${requiredRole}' role in this workspace`,
      );
    }

    return member;
  }
}
