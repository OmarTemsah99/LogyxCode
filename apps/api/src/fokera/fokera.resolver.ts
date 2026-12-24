import { Inject, UseGuards } from '@nestjs/common';
import {
  Args,
  Context,
  Float,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { CoreRepositories } from '@logyx/core';
import { GraphQLJSON } from 'graphql-type-json';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import {
  getCoreEntityDataLoaders,
  type GraphQLRequestContext,
} from '../common/dataloaders/entity-dataloaders.js';
import {
  toActorContext,
  type RequestActorFlags,
} from '../core/actor-context.helper.js';
import { CORE_REPOSITORIES } from '../core/core.tokens.js';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';
import { ThoughtBubble } from '../thought-bubble/entities/thought-bubble.entity.js';
import { RedStringInput } from '../thoughts-board/dto/red-string.input.js';
import { ThoughtsBoard } from '../thoughts-board/entities/thoughts-board.entity.js';
import { Fokera } from './entities/fokera.entity.js';
import { FokeraService, type FokeraRecord } from './fokera.service.js';

interface FokeraGraphQLContext extends GraphQLRequestContext {
  readonly req?: RequestActorFlags & object;
}

@Resolver(() => Fokera)
export class FokeraResolver {
  constructor(
    private readonly fokeraService: FokeraService,
    @Inject(CORE_REPOSITORIES) private readonly repos: CoreRepositories,
  ) {}

  @UseGuards(CustomAuthGuard, WorkspaceGuard)
  @Query(() => [Fokera], { name: 'myFokeras' })
  findMyFokeras(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Args('projectId', { type: () => String, nullable: true })
    projectId: string | undefined,
    @Session() session: UserSession,
    @Context() context?: FokeraGraphQLContext,
  ): Promise<FokeraRecord[]> {
    // PERF: Exclude 'content' (Json) when fetching multiple fokeras in a list.
    // Reduces database payload size and transmission time.
    return this.fokeraService.listByWorkspace(
      workspaceId,
      projectId,
      false,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Fokera)
  async createFokera(
    @Args('thoughtsBoardId', { type: () => ID }) thoughtsBoardId: string,
    @Args('positionX', { type: () => Float }) positionX: number,
    @Args('positionY', { type: () => Float }) positionY: number,
    @Session() session: UserSession,
    @Args('name', { type: () => String, nullable: true }) name?: string,
    @Context() context?: FokeraGraphQLContext,
  ): Promise<FokeraRecord> {
    return this.fokeraService.createFokera(
      thoughtsBoardId,
      positionX,
      positionY,
      toActorContext(session, context?.req),
      name,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Fokera)
  async updateFokeraName(
    @Args('id', { type: () => ID }) id: string,
    @Args('name', { type: () => String }) name: string,
    @Session() session: UserSession,
    @Context() context?: FokeraGraphQLContext,
  ): Promise<FokeraRecord> {
    return this.fokeraService.updateFokeraName(
      id,
      name,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Fokera)
  async updateFokeraContent(
    @Args('id', { type: () => ID }) id: string,
    @Args('content', { type: () => GraphQLJSON }) content: unknown,
    @Session() session: UserSession,
    @Context() context?: FokeraGraphQLContext,
  ): Promise<FokeraRecord> {
    return this.fokeraService.updateFokeraContent(
      id,
      content,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Fokera)
  async updateFokeraPosition(
    @Args('id', { type: () => ID }) id: string,
    @Args('positionX', { type: () => Float }) positionX: number,
    @Args('positionY', { type: () => Float }) positionY: number,
    @Session() session: UserSession,
    @Args('thoughtBubbleId', { type: () => ID, nullable: true })
    thoughtBubbleId?: string,
    @Context() context?: FokeraGraphQLContext,
  ): Promise<FokeraRecord> {
    return this.fokeraService.updateFokeraPosition(
      id,
      positionX,
      positionY,
      toActorContext(session, context?.req),
      thoughtBubbleId,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Fokera)
  async updateFokeraSize(
    @Args('id', { type: () => ID }) id: string,
    @Args('width', { type: () => Float }) width: number,
    @Args('height', { type: () => Float }) height: number,
    @Session() session: UserSession,
    @Context() context?: FokeraGraphQLContext,
  ): Promise<FokeraRecord> {
    return this.fokeraService.updateFokeraSize(
      id,
      width,
      height,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Fokera)
  async updateFokeraColor(
    @Args('id', { type: () => ID }) id: string,
    @Session() session: UserSession,
    @Args('color', { type: () => String, nullable: true }) color?: string,
    @Context() context?: FokeraGraphQLContext,
  ): Promise<FokeraRecord> {
    return this.fokeraService.updateFokeraColor(
      id,
      color,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Fokera)
  async assignFokeraToBubble(
    @Args('fokeraId', { type: () => ID }) fokeraId: string,
    @Session() session: UserSession,
    @Args('bubbleId', { type: () => ID, nullable: true }) bubbleId?: string,
    @Context() context?: FokeraGraphQLContext,
  ): Promise<FokeraRecord> {
    return this.fokeraService.assignFokeraToBubble(
      fokeraId,
      toActorContext(session, context?.req),
      bubbleId,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async deleteFokera(
    @Args('id', { type: () => ID }) id: string,
    @Args('boardId', { type: () => ID }) boardId: string,
    @Args('strings', { type: () => [RedStringInput] })
    strings: RedStringInput[],
    @Session() session: UserSession,
    @Context() context?: FokeraGraphQLContext,
  ): Promise<boolean> {
    return this.fokeraService.deleteFokera(
      id,
      boardId,
      strings,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async deleteFokeras(
    @Args('ids', { type: () => [ID] }) ids: string[],
    @Args('boardId', { type: () => ID }) boardId: string,
    @Args('strings', { type: () => [RedStringInput] })
    strings: RedStringInput[],
    @Session() session: UserSession,
    @Context() context?: FokeraGraphQLContext,
  ): Promise<boolean> {
    return this.fokeraService.deleteFokeras(
      ids,
      boardId,
      strings,
      toActorContext(session, context?.req),
    );
  }

  @ResolveField(() => ThoughtsBoard)
  async thoughtsBoard(
    @Parent() fokera: Fokera,
    @Context() context?: FokeraGraphQLContext,
  ): Promise<ThoughtsBoard | null> {
    const loaders = getCoreEntityDataLoaders(this.repos, context);
    return loaders.boardByIdLoader.load(fokera.thoughtsBoardId);
  }

  @ResolveField(() => ThoughtBubble, { nullable: true })
  async thoughtBubble(
    @Parent() fokera: Fokera,
    @Context() context?: FokeraGraphQLContext,
  ): Promise<ThoughtBubble | null> {
    if (!fokera.thoughtBubbleId) return null;
    const loaders = getCoreEntityDataLoaders(this.repos, context);
    return loaders.bubbleByIdLoader.load(fokera.thoughtBubbleId);
  }
}
