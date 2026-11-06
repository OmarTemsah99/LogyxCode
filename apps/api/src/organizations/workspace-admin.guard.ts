import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { Prisma8Service } from '../prisma8.service.js';
import { hasMinimumRole } from './workspace-roles.js';

/**
 * WorkspaceAdminGuard restricts access to workspace owners and admins.
 * It extracts `workspaceId` from GraphQL arguments or inputs and verifies
 * that the authenticated user has at least the 'admin' role in that organization.
 */
@Injectable()
export class WorkspaceAdminGuard implements CanActivate {
  constructor(private readonly prisma8: Prisma8Service) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const gqlCtx = GqlExecutionContext.create(context);
    const args = gqlCtx.getArgs();
    const req = gqlCtx.getContext().req;

    const userId: string | undefined = req?.session?.user?.id;
    if (!userId) {
      throw new ForbiddenException('Unauthenticated');
    }

    const workspaceId = this.extractWorkspaceId(
      args as Record<string, unknown>,
    );
    if (!workspaceId) {
      throw new ForbiddenException(
        'workspaceId is required for admin-authorized operations',
      );
    }

    const member = await this.prisma8.orm.public.Member.where({
      organizationId: workspaceId,
      userId,
    }).first();

    if (!member || !hasMinimumRole(member.role, 'admin')) {
      throw new ForbiddenException(
        'Only workspace owners and admins are authorized for this action',
      );
    }

    req.workspaceMember = member;

    return true;
  }

  private extractWorkspaceId(args: Record<string, unknown>): string | null {
    if (typeof args.workspaceId === 'string') {
      return args.workspaceId;
    }

    for (const value of Object.values(args)) {
      if (
        value &&
        typeof value === 'object' &&
        'workspaceId' in (value as Record<string, unknown>)
      ) {
        const nested = (value as Record<string, unknown>).workspaceId;
        if (typeof nested === 'string') return nested;
      }
    }

    return null;
  }
}
