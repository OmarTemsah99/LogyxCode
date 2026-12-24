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
 * WorkspaceOwnerGuard prevents non-owner access to workspace-scoped operations.
 * It extracts `workspaceId` from GraphQL arguments or inputs and verifies
 * that the authenticated user is a member of that organization with the 'owner' role.
 */
@Injectable()
export class WorkspaceOwnerGuard implements CanActivate {
  constructor(
    @Inject(CORE_REPOSITORIES) private readonly repos: CoreRepositories,
  ) {}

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
        'workspaceId is required for owner-authorized operations',
      );
    }

    const member = await this.repos.memberships.findMember(workspaceId, userId);

    if (!member || member.role !== 'owner') {
      throw new ForbiddenException(
        'Only workspace owners are authorized for this action',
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
        if (typeof nested === 'string') {
          return nested;
        }
      }
    }

    return null;
  }
}
