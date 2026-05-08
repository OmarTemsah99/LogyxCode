import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import {
  Resolver,
  Mutation,
  Args,
  ID,
  Float,
  ResolveField,
  Parent,
} from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { pubSub } from '../documents/document-events.resolver.js';
import { ThoughtBubbleService } from './thought-bubble.service.js';
import { ThoughtBubble } from './entities/thought-bubble.entity.js';
import { ThoughtsBoard } from '../thoughts-board/entities/thoughts-board.entity.js';
import { Fokera } from '../fokera/entities/fokera.entity.js';
import { PrismaService } from '../prisma.service.js';
import { DataloaderService } from '../dataloader/dataloader.service.js';

@Resolver(() => ThoughtBubble)
export class ThoughtBubbleResolver {
  private fokerasLoader;
  private subBubblesLoader;
  constructor(
    private readonly thoughtBubbleService: ThoughtBubbleService,
    private readonly prisma: PrismaService,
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
  ) {
    const bubble = await this.thoughtBubbleService.createThoughtBubble(
      thoughtsBoardId,
      positionX,
      positionY,
      session.user.id,
      label,
      thoughtBubbleId,
    );

    await pubSub.publish('documentUpdated', {
      documentUpdated: {
        documentId: thoughtsBoardId,
        updatedBy: session.user.id,
        documentName: 'Thoughts Board',
        updatedByName: session.user.name || session.user.email,
      },
    });

    return bubble;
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
  ) {
    const bubble = await this.thoughtBubbleService.updateThoughtBubble(
      id,
      session.user.id,
      label,
      color,
      thoughtBubbleId,
    );

    await pubSub.publish('documentUpdated', {
      documentUpdated: {
        documentId: bubble.thoughtsBoardId,
        updatedBy: session.user.id,
        documentName: 'Thoughts Board',
        updatedByName: session.user.name || session.user.email,
      },
    });

    return bubble;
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
  ) {
    const bubble = await this.thoughtBubbleService.updateThoughtBubblePosition(
      id,
      positionX,
      positionY,
      session.user.id,
      thoughtBubbleId,
    );

    await pubSub.publish('documentUpdated', {
      documentUpdated: {
        documentId: bubble.thoughtsBoardId,
        updatedBy: session.user.id,
        documentName: 'Thoughts Board',
        updatedByName: session.user.name || session.user.email,
      },
    });

    return bubble;
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => ThoughtBubble)
  async updateThoughtBubbleSize(
    @Args('id', { type: () => ID }) id: string,
    @Args('width', { type: () => Float }) width: number,
    @Args('height', { type: () => Float }) height: number,
    @Session() session: UserSession,
  ) {
    const bubble = await this.thoughtBubbleService.updateThoughtBubbleSize(
      id,
      width,
      height,
      session.user.id,
    );

    await pubSub.publish('documentUpdated', {
      documentUpdated: {
        documentId: bubble.thoughtsBoardId,
        updatedBy: session.user.id,
        documentName: 'Thoughts Board',
        updatedByName: session.user.name || session.user.email,
      },
    });

    return bubble;
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async deleteThoughtBubble(
    @Args('id', { type: () => ID }) id: string,
    @Args('deleteFokeras', { type: () => Boolean }) deleteFokeras: boolean,
    @Session() session: UserSession,
  ) {
    const bubble = await this.prisma.thoughtBubble.findUnique({
      where: { id },
    });
    const boardId = bubble?.thoughtsBoardId;

    const result = await this.thoughtBubbleService.deleteThoughtBubble(
      id,
      deleteFokeras,
      session.user.id,
    );

    if (boardId) {
      await pubSub.publish('documentUpdated', {
        documentUpdated: {
          documentId: boardId,
          updatedBy: session.user.id,
          documentName: 'Thoughts Board',
          updatedByName: session.user.name || session.user.email,
        },
      });
    }

    return result;
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async deleteThoughtBubbles(
    @Args('ids', { type: () => [ID] }) ids: string[],
    @Args('deleteFokeras', { type: () => Boolean }) deleteFokeras: boolean,
    @Session() session: UserSession,
  ) {
    return this.thoughtBubbleService.deleteThoughtBubbles(
      ids,
      deleteFokeras,
      session.user.id,
    );
  }

  @ResolveField(() => ThoughtsBoard)
  async thoughtsBoard(@Parent() bubble: ThoughtBubble) {
    return this.prisma.thoughtsBoard.findUnique({
      where: { id: bubble.thoughtsBoardId },
    });
  }

  @ResolveField(() => [Fokera])
  async fokeras(@Parent() bubble: ThoughtBubble) {
    // PERF: Replaced Prisma `findMany` with DataLoader to avoid N+1 query problem.
    // Reduces database round trips from O(N) to O(1) when fetching multiple bubbles.
    return this.fokerasLoader.load(bubble.id);
  }

  @ResolveField(() => [ThoughtBubble])
  async subBubbles(@Parent() bubble: ThoughtBubble) {
    // PERF: Replaced Prisma `findMany` with DataLoader to avoid N+1 query problem.
    // Reduces database round trips from O(N) to O(1) when fetching multiple sub-bubbles.
    return this.subBubblesLoader.load(bubble.id);
  }
}
