import { Inject, UseGuards } from '@nestjs/common';
import {
  Args,
  Context,
  Float,
  ID,
  Mutation,
  Parent,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { CoreRepositories } from '@logyx/core';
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
import { DataloaderService } from '../dataloader/dataloader.service.js';
import { Fokera } from '../fokera/entities/fokera.entity.js';
import { ThoughtsBoard } from '../thoughts-board/entities/thoughts-board.entity.js';
import { ThoughtBubble } from './entities/thought-bubble.entity.js';
import {
  ThoughtBubbleService,
  type ThoughtBubbleRecord,
} from './thought-bubble.service.js';

interface ThoughtBubbleGraphQLContext extends GraphQLRequestContext {
  readonly req?: RequestActorFlags & object;
}

type FokerasByBubbleLoader = ReturnType<
  DataloaderService['createFokerasByBubbleIdLoader']
>;
type SubBubblesByBubbleLoader = ReturnType<
  DataloaderService['createSubBubblesByBubbleIdLoader']
>;

@Resolver(() => ThoughtBubble)
export class ThoughtBubbleResolver {
  private readonly fokerasLoader: FokerasByBubbleLoader;
  private readonly subBubblesLoader: SubBubblesByBubbleLoader;

  constructor(
    private readonly thoughtBubbleService: ThoughtBubbleService,
    @Inject(CORE_REPOSITORIES) private readonly repos: CoreRepositories,
    private readonly dataloaderService: DataloaderService,
  ) {
    this.fokerasLoader = this.dataloaderService.createFokerasByBubbleIdLoader();
    this.subBubblesLoader =
      this.dataloaderService.createSubBubblesByBubbleIdLoader();
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => ThoughtBubble)
  async createThoughtBubble(
    @Args('thoughtsBoardId', { type: () => ID }) thoughtsBoardId: string,
    @Args('positionX', { type: () => Float }) positionX: number,
    @Args('positionY', { type: () => Float }) positionY: number,
    @Session() session: UserSession,
    @Args('label', { type: () => String, nullable: true }) label?: string,
    @Args('thoughtBubbleId', { type: () => ID, nullable: true })
    thoughtBubbleId?: string,
    @Context() context?: ThoughtBubbleGraphQLContext,
  ): Promise<ThoughtBubbleRecord> {
    return this.thoughtBubbleService.createThoughtBubble(
      thoughtsBoardId,
      positionX,
      positionY,
      toActorContext(session, context?.req),
      label,
      thoughtBubbleId,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => ThoughtBubble)
  async updateThoughtBubble(
    @Args('id', { type: () => ID }) id: string,
    @Session() session: UserSession,
    @Args('label', { type: () => String, nullable: true }) label?: string,
    @Args('color', { type: () => String, nullable: true }) color?: string,
    @Args('thoughtBubbleId', { type: () => ID, nullable: true })
    thoughtBubbleId?: string,
    @Context() context?: ThoughtBubbleGraphQLContext,
  ): Promise<ThoughtBubbleRecord> {
    return this.thoughtBubbleService.updateThoughtBubble(
      id,
      toActorContext(session, context?.req),
      label,
      color,
      thoughtBubbleId,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => ThoughtBubble)
  async updateThoughtBubblePosition(
    @Args('id', { type: () => ID }) id: string,
    @Args('positionX', { type: () => Float }) positionX: number,
    @Args('positionY', { type: () => Float }) positionY: number,
    @Session() session: UserSession,
    @Args('thoughtBubbleId', { type: () => ID, nullable: true })
    thoughtBubbleId?: string,
    @Context() context?: ThoughtBubbleGraphQLContext,
  ): Promise<ThoughtBubbleRecord> {
    return this.thoughtBubbleService.updateThoughtBubblePosition(
      id,
      positionX,
      positionY,
      toActorContext(session, context?.req),
      thoughtBubbleId,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => ThoughtBubble)
  async updateThoughtBubbleSize(
    @Args('id', { type: () => ID }) id: string,
    @Args('width', { type: () => Float }) width: number,
    @Args('height', { type: () => Float }) height: number,
    @Session() session: UserSession,
    @Context() context?: ThoughtBubbleGraphQLContext,
  ): Promise<ThoughtBubbleRecord> {
    return this.thoughtBubbleService.updateThoughtBubbleSize(
      id,
      width,
      height,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async deleteThoughtBubble(
    @Args('id', { type: () => ID }) id: string,
    @Args('deleteFokeras', { type: () => Boolean }) deleteFokeras: boolean,
    @Session() session: UserSession,
    @Context() context?: ThoughtBubbleGraphQLContext,
  ): Promise<boolean> {
    return this.thoughtBubbleService.deleteThoughtBubble(
      id,
      deleteFokeras,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async deleteThoughtBubbles(
    @Args('ids', { type: () => [ID] }) ids: string[],
    @Args('deleteFokeras', { type: () => Boolean }) deleteFokeras: boolean,
    @Session() session: UserSession,
    @Context() context?: ThoughtBubbleGraphQLContext,
  ): Promise<boolean> {
    return this.thoughtBubbleService.deleteThoughtBubbles(
      ids,
      deleteFokeras,
      toActorContext(session, context?.req),
    );
  }

  @ResolveField(() => ThoughtsBoard)
  async thoughtsBoard(
    @Parent() bubble: ThoughtBubble,
    @Context() context?: ThoughtBubbleGraphQLContext,
  ): Promise<ThoughtsBoard | null> {
    const loaders = getCoreEntityDataLoaders(this.repos, context);
    return loaders.boardByIdLoader.load(bubble.thoughtsBoardId);
  }

  @ResolveField(() => [Fokera])
  async fokeras(
    @Parent() bubble: ThoughtBubble,
  ): ReturnType<FokerasByBubbleLoader['load']> {
    // PERF: Uses DataLoader to avoid N+1 query problem.
    // Reduces database round trips from O(N) to O(1) when fetching multiple bubbles.
    return this.fokerasLoader.load(bubble.id);
  }

  @ResolveField(() => [ThoughtBubble])
  async subBubbles(
    @Parent() bubble: ThoughtBubble,
  ): ReturnType<SubBubblesByBubbleLoader['load']> {
    // PERF: Uses DataLoader to avoid N+1 query problem.
    // Reduces database round trips from O(N) to O(1) when fetching multiple sub-bubbles.
    return this.subBubblesLoader.load(bubble.id);
  }
}
