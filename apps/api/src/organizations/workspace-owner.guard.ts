import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { PrismaService } from '../prisma.service.js';

/**
 * WorkspaceOwnerGuard prevents non-owner access to workspace-scoped operations.
 * It extracts `workspaceId` from GraphQL arguments or inputs and verifies
 * that the authenticated user is a member of that organization with the 'owner' role.
 */
@Injectable()
export class WorkspaceOwnerGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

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
        'workspaceId is required for owner-authorized operations',
      );
    }

    const member = await this.prisma.member.findFirst({
      where: { organizationId: workspaceId, userId },
    });

    if (!member || member.role !== 'owner') {
      throw new ForbiddenException(
        'Only workspace owners are authorized for this action',
      );
    }

    // Attach member info to the request for downstream use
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
