import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import { PrismaService } from '../prisma.service.js';

/**
 * WorkspaceGuard prevents cross-workspace data access.
 * It extracts `workspaceId` from GraphQL arguments or inputs and verifies
 * that the authenticated user is a member of that organization.
 *
 * Usage: Apply to resolvers that are scoped to a workspace/organization.
 */
@Injectable()
export class WorkspaceGuard implements CanActivate {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Determines if the current user can activate the route based on workspace membership.
   * Extracts `workspaceId` from GraphQL arguments and verifies the user's membership.
   * @param context The execution context.
   * @returns A promise that resolves to true if the user is a member of the workspace, otherwise throws a ForbiddenException.
   */
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const gqlCtx = GqlExecutionContext.create(context);
    const args = gqlCtx.getArgs();
    const req = gqlCtx.getContext().req;

    const userId: string | undefined = req?.session?.user?.id;
    console.log(
      'WorkspaceGuard: userId =',
      userId,
      'req.session =',
      !!req?.session,
    );
    if (!userId) {
      throw new ForbiddenException('Unauthenticated');
    }

    // Extract workspaceId from args (top-level or inside any *Input object)
    const workspaceId = this.extractWorkspaceId(
      args as Record<string, unknown>,
    );
    if (!workspaceId) {
      throw new ForbiddenException(
        'workspaceId is required for workspace-scoped operations',
      );
    }

    const member = await this.prisma.member.findFirst({
      where: { organizationId: workspaceId, userId },
    });

    if (!member) {
      throw new ForbiddenException('You are not a member of this workspace');
    }

    // Attach member info to the request for downstream use
    req.workspaceMember = member;

    return true;
  }

  private extractWorkspaceId(args: Record<string, unknown>): string | null {
    // 1. Check top-level arg
    if (typeof args.workspaceId === 'string') {
      return args.workspaceId;
    }

    // 2. Check inside input objects (e.g., createProjectInput.workspaceId)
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
