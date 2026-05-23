import { Resolver, Query, Args, Int } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { SearchService } from './search.service.js';
import { SearchResult } from './entities/search-result.entity.js';
import { WorkspaceContextType } from './entities/workspace-context.entity.js';
import { ResolvedResource } from './entities/resolved-resource.entity.js';

@Resolver()
export class SearchResolver {
  constructor(private readonly searchService: SearchService) {}

  @UseGuards(CustomAuthGuard)
  @Query(() => [SearchResult], { name: 'searchWorkspace' })
  async searchWorkspace(
    @Args('query', { type: () => String }) query: string,
    @Args('workspaceId', { type: () => String, nullable: true })
    workspaceId: string | undefined,
    @Args('type', { type: () => String, nullable: true })
    type: string | undefined,
    @Args('limit', { type: () => Int, nullable: true })
    limit: number | undefined,
    @Session() session: UserSession,
  ): Promise<SearchResult[]> {
    return this.searchService.searchWorkspace(
      session.user.id,
      query,
      workspaceId,
      type,
      limit,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => ResolvedResource, { name: 'resolveResource', nullable: true })
  async resolveResource(
    @Args('hint', { type: () => String }) hint: string,
    @Args('type', { type: () => String }) type: string,
    @Args('projectId', { type: () => String, nullable: true })
    projectId: string | undefined,
    @Args('workspaceId', { type: () => String, nullable: true })
    workspaceId: string | undefined,
    @Session() session: UserSession,
  ): Promise<ResolvedResource | null> {
    return this.searchService.resolveResource(
      session.user.id,
      hint,
      type,
      projectId,
      workspaceId,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => WorkspaceContextType, { name: 'workspaceContext' })
  async workspaceContext(
    @Session() session: UserSession,
  ): Promise<WorkspaceContextType> {
    return this.searchService.buildWorkspaceContext(session.user.id);
  }
}
