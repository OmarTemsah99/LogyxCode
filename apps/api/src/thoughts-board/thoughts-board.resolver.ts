import { UseGuards } from '@nestjs/common';
import {
  Args,
  Context,
  ID,
  Mutation,
  Parent,
  Query,
  ResolveField,
  Resolver,
} from '@nestjs/graphql';
import { AllowAnonymous, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { ThoughtsBoardEntity } from '@logyx/core';
import { GraphQLError } from 'graphql';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import {
  toActorContext,
  type RequestActorFlags,
} from '../core/actor-context.helper.js';
import { DataloaderService } from '../dataloader/dataloader.service.js';
import { Fokera } from '../fokera/entities/fokera.entity.js';
import { ThoughtBubble } from '../thought-bubble/entities/thought-bubble.entity.js';
import { RedStringInput } from './dto/red-string.input.js';
import { ThoughtsBoard } from './entities/thoughts-board.entity.js';
import { ThoughtsBoardService } from './thoughts-board.service.js';

interface GraphQLRequestContext {
  readonly req?: RequestActorFlags;
}

type FokerasLoadResult = Awaited<
  ReturnType<
    ReturnType<DataloaderService['createFokerasByBoardIdLoader']>['load']
  >
>;
type BubblesLoadResult = Awaited<
  ReturnType<
    ReturnType<DataloaderService['createBubblesByBoardIdLoader']>['load']
  >
>;

@Resolver(() => ThoughtsBoard)
export class ThoughtsBoardResolver {
  private fokerasLoader: ReturnType<
    DataloaderService['createFokerasByBoardIdLoader']
  >;
  private bubblesLoader: ReturnType<
    DataloaderService['createBubblesByBoardIdLoader']
  >;

  constructor(
    private readonly thoughtsBoardService: ThoughtsBoardService,
    private readonly dataloaderService: DataloaderService,
  ) {
    this.fokerasLoader = this.dataloaderService.createFokerasByBoardIdLoader();
    this.bubblesLoader = this.dataloaderService.createBubblesByBoardIdLoader();
  }

  @Query(() => ThoughtsBoard)
  @AllowAnonymous()
  @UseGuards(CustomAuthGuard)
  async thoughtsBoard(
    @Session() session: UserSession | undefined,
    @Args('projectId', { type: () => ID, nullable: true }) projectId?: string,
    @Args('shareToken', { type: () => String, nullable: true })
    shareToken?: string,
    @Context() context?: GraphQLRequestContext,
  ): Promise<ThoughtsBoardEntity> {
    if (projectId) {
      const actor = toActorContext(session, context?.req);
      if (!actor) {
        throw new GraphQLError('Unauthorized');
      }
      if (shareToken) {
        const existing = await this.thoughtsBoardService.getBoardByProject(
          projectId,
          actor,
        );
        const shared =
          await this.thoughtsBoardService.findByShareToken(shareToken);
        if (shared) return shared;
        if (existing) return existing;
      }
      return this.thoughtsBoardService.getOrCreateBoard(projectId, actor);
    }

    if (shareToken) {
      const board =
        await this.thoughtsBoardService.findByShareToken(shareToken);
      if (board) return board;
    }

    throw new GraphQLError('Either projectId or shareToken must be provided', {
      extensions: { code: 'BAD_REQUEST' },
    });
  }

  @Query(() => ThoughtsBoard)
  @UseGuards(CustomAuthGuard)
  async personalThoughtsBoard(
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<ThoughtsBoardEntity> {
    const actor = toActorContext(session, context?.req);
    return this.thoughtsBoardService.getOrCreatePersonalBoard(
      session.user.id,
      actor,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => ThoughtsBoard)
  async updateBoardStrings(
    @Args('boardId', { type: () => ID }) boardId: string,
    @Args('strings', { type: () => [RedStringInput] })
    strings: RedStringInput[],
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<ThoughtsBoardEntity> {
    const actor = toActorContext(session, context?.req);
    return this.thoughtsBoardService.updateStrings(
      boardId,
      strings,
      session.user.id,
      actor,
    );
  }

  @Mutation(() => ThoughtsBoard)
  @UseGuards(CustomAuthGuard)
  async toggleBoardPublic(
    @Args('boardId', { type: () => ID }) boardId: string,
    @Args('isPublic', { type: () => Boolean }) isPublic: boolean,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<ThoughtsBoardEntity> {
    const actor = toActorContext(session, context?.req);
    return this.thoughtsBoardService.toggleBoardPublic(
      boardId,
      session.user.id,
      isPublic,
      actor,
    );
  }

  @Mutation(() => ThoughtsBoard)
  @UseGuards(CustomAuthGuard)
  async importFromPersonalBoard(
    @Session() session: UserSession,
    @Args('projectId', { type: () => String }) projectId: string,
    @Args('fokeraIds', { type: () => [String], nullable: true })
    fokeraIds?: string[],
    @Args('bubbleIds', { type: () => [String], nullable: true })
    bubbleIds?: string[],
    @Context() context?: GraphQLRequestContext,
  ): Promise<ThoughtsBoardEntity> {
    const actor = toActorContext(session, context?.req);
    return this.thoughtsBoardService.importFromPersonalBoard(
      session.user.id,
      projectId,
      fokeraIds,
      bubbleIds,
      actor,
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async clearBoard(
    @Args('boardId', { type: () => ID }) boardId: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<boolean> {
    const actor = toActorContext(session, context?.req);
    return this.thoughtsBoardService.clearBoard(
      boardId,
      session.user.id,
      actor,
    );
  }

  @ResolveField(() => [Fokera])
  async fokeras(@Parent() board: ThoughtsBoard): Promise<FokerasLoadResult> {
    // PERF: Replaced Prisma `findMany` with DataLoader to avoid N+1 query problem.
    // Reduces database round trips from O(N) to O(1) when fetching multiple boards.
    return this.fokerasLoader.load(board.id);
  }

  @ResolveField(() => [ThoughtBubble])
  async bubbles(@Parent() board: ThoughtsBoard): Promise<BubblesLoadResult> {
    // PERF: Replaced Prisma `findMany` with DataLoader to avoid N+1 query problem.
    // Reduces database round trips from O(N) to O(1) when fetching multiple boards.
    return this.bubblesLoader.load(board.id);
  }
}
