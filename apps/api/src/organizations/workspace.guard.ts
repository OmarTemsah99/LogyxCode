import {
  CanActivate,
  ExecutionContext,
  ForbiddenException,
  Inject,
  Injectable,
} from '@nestjs/common';
import { GqlExecutionContext } from '@nestjs/graphql';
import type { CoreRepositories } from '@logyx/core';
import { CORE_REPOSITORIES } from '../core/core.tokens.js';

/**
 * WorkspaceGuard prevents cross-workspace data access.
 * It extracts `workspaceId` from GraphQL arguments or inputs and verifies
 * that the authenticated user is a member of that organization.
 *
 * Usage: Apply to resolvers that are scoped to a workspace/organization.
 */
@Injectable()
export class WorkspaceGuard implements CanActivate {
  constructor(
    @Inject(CORE_REPOSITORIES) private readonly repos: CoreRepositories,
  ) {}

  /**
   * Determines if the current user can activate the route based on workspace membership.
   * Extracts `workspaceId` from GraphQL arguments and verifies the user's membership.
   * @param context The execution context.
   * @returns A promise that resolves to true if the user is a member of the workspace, otherwise throws a ForbiddenException.
   */
  public async canActivate(context: ExecutionContext): Promise<boolean> {
    const gqlCtx = GqlExecutionContext.create(context);
    const args = gqlCtx.getArgs() as Record<string, unknown>;
    const req = gqlCtx.getContext().req as {
      session?: { user?: { id?: string } };
      workspaceMember?: unknown;
    };

    const userId = req?.session?.user?.id;
    if (!userId) {
      throw new ForbiddenException('Unauthenticated');
    }

    const workspaceId = this.extractWorkspaceId(args);
    if (!workspaceId) {
      throw new ForbiddenException(
        'workspaceId is required for workspace-scoped operations',
      );
    }

    const member = await this.repos.memberships.findMember(workspaceId, userId);

    if (!member) {
      throw new ForbiddenException('You are not a member of this workspace');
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
        if (typeof nested === 'string') {
          return nested;
        }
      }
    }

    return null;
  }
}
