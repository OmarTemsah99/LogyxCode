import { UseGuards } from '@nestjs/common';
import { Args, Context, Int, Query, Resolver } from '@nestjs/graphql';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import {
  toActorContext,
  type RequestActorFlags,
} from '../core/actor-context.helper.js';
import { ResolvedResource } from './entities/resolved-resource.entity.js';
import { SearchResult } from './entities/search-result.entity.js';
import { WorkspaceContextType } from './entities/workspace-context.entity.js';
import { SearchService } from './search.service.js';

interface GraphQLRequestContext {
  readonly req?: RequestActorFlags;
}

@Resolver()
export class SearchResolver {
  constructor(private readonly searchService: SearchService) {}

  @UseGuards(CustomAuthGuard)
  @Query(() => [SearchResult], { name: 'searchWorkspace' })
  public async searchWorkspace(
    @Args('query', { type: () => String }) query: string,
    @Args('workspaceId', { type: () => String, nullable: true })
    workspaceId: string | undefined,
    @Args('type', { type: () => String, nullable: true })
    type: string | undefined,
    @Args('limit', { type: () => Int, nullable: true })
    limit: number | undefined,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<SearchResult[]> {
    return this.searchService.searchWorkspace(
      session.user.id,
      query,
      workspaceId,
      type,
      limit,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => ResolvedResource, { name: 'resolveResource', nullable: true })
  public async resolveResource(
    @Args('hint', { type: () => String }) hint: string,
    @Args('type', { type: () => String }) type: string,
    @Args('projectId', { type: () => String, nullable: true })
    projectId: string | undefined,
    @Args('workspaceId', { type: () => String, nullable: true })
    workspaceId: string | undefined,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<ResolvedResource | null> {
    return this.searchService.resolveResource(
      session.user.id,
      hint,
      type,
      projectId,
      workspaceId,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Query(() => WorkspaceContextType, { name: 'workspaceContext' })
  public async workspaceContext(
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<WorkspaceContextType> {
    return this.searchService.buildWorkspaceContext(
      session.user.id,
      toActorContext(session, context?.req),
    );
  }
}
