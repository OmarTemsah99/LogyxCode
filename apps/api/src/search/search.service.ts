import { Inject, Injectable } from '@nestjs/common';
import type {
  ActorContext,
  CoreRepositories,
  LogyxKernel,
  ResolvedWorkspaceResource,
  WorkspaceContextSnapshot,
  WorkspaceSearchResult,
} from '@logyx/core';
import { CORE_REPOSITORIES, LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';
import type { ResolvedResource } from './entities/resolved-resource.entity.js';
import type { SearchResult } from './entities/search-result.entity.js';
import type { WorkspaceContextType } from './entities/workspace-context.entity.js';

function resolveUserActor(
  userId: string,
  actor?: ActorContext | null,
): ActorContext {
  if (actor) {
    return actor;
  }
  return {
    userId,
    name: null,
    email: null,
    emailVerified: false,
    activeOrganizationId: null,
    mode: 'cloud',
    readOnly: false,
  };
}

@Injectable()
export class SearchService {
  constructor(
    @Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel,
    @Inject(CORE_REPOSITORIES) private readonly repos: CoreRepositories,
  ) {}

  public async getUserOrgIds(userId: string): Promise<string[]> {
    const orgs = await this.repos.organizations.listByUserId(userId);
    return orgs.map((org) => org.id);
  }

  public async searchWorkspace(
    userId: string,
    query: string,
    workspaceId?: string,
    type?: string,
    limit?: number,
    actor?: ActorContext | null,
  ): Promise<SearchResult[]> {
    try {
      return await this.kernel.executeQuery<WorkspaceSearchResult[]>(
        'search.workspace',
        {
          query,
          ...(workspaceId !== undefined ? { workspaceId } : {}),
          ...(type !== undefined ? { type } : {}),
          ...(limit !== undefined ? { limit } : {}),
        },
        resolveUserActor(userId, actor),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async resolveResource(
    userId: string,
    hint: string,
    type: string,
    projectId?: string,
    workspaceId?: string,
    actor?: ActorContext | null,
  ): Promise<ResolvedResource | null> {
    try {
      return await this.kernel.executeQuery<ResolvedWorkspaceResource | null>(
        'search.resolveResource',
        {
          hint,
          type,
          ...(projectId !== undefined ? { projectId } : {}),
          ...(workspaceId !== undefined ? { workspaceId } : {}),
        },
        resolveUserActor(userId, actor),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async buildWorkspaceContext(
    userId: string,
    actor?: ActorContext | null,
  ): Promise<WorkspaceContextType> {
    try {
      return await this.kernel.executeQuery<WorkspaceContextSnapshot>(
        'search.workspaceContext',
        {},
        resolveUserActor(userId, actor),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }
}
