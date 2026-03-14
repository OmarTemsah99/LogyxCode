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
import { AuthGuard } from '@thallesp/nestjs-better-auth';
import { ThoughtBubbleService } from './thought-bubble.service.js';
import { ThoughtBubble } from './entities/thought-bubble.entity.js';
import { ThoughtsBoard } from '../thoughts-board/entities/thoughts-board.entity.js';
import { Fokera } from '../fokera/entities/fokera.entity.js';
import { PrismaService } from '../prisma.service.js';

@Resolver(() => ThoughtBubble)
export class ThoughtBubbleResolver {
  constructor(
    private readonly thoughtBubbleService: ThoughtBubbleService,
    private readonly prisma: PrismaService,
  ) {}

  @UseGuards(AuthGuard)
  @Mutation(() => ThoughtBubble)
  async createThoughtBubble(
    @Args('thoughtsBoardId', { type: () => ID }) thoughtsBoardId: string,
    @Args('positionX', { type: () => Float }) positionX: number,
    @Args('positionY', { type: () => Float }) positionY: number,
    @Args('label', { type: () => String, nullable: true }) label?: string,
    @Args('thoughtBubbleId', { type: () => ID, nullable: true })
    thoughtBubbleId?: string,
  ) {
    return this.thoughtBubbleService.createThoughtBubble(
      thoughtsBoardId,
      positionX,
      positionY,
      label,
      thoughtBubbleId,
    );
  }

  @UseGuards(AuthGuard)
  @Mutation(() => ThoughtBubble)
  async updateThoughtBubble(
    @Args('id', { type: () => ID }) id: string,
    @Args('label', { type: () => String, nullable: true }) label?: string,
    @Args('color', { type: () => String, nullable: true }) color?: string,
    @Args('thoughtBubbleId', { type: () => ID, nullable: true })
    thoughtBubbleId?: string,
  ) {
    return this.thoughtBubbleService.updateThoughtBubble(
      id,
      label,
      color,
      thoughtBubbleId,
    );
  }

  @UseGuards(AuthGuard)
  @Mutation(() => ThoughtBubble)
  async updateThoughtBubblePosition(
    @Args('id', { type: () => ID }) id: string,
    @Args('positionX', { type: () => Float }) positionX: number,
    @Args('positionY', { type: () => Float }) positionY: number,
    @Args('thoughtBubbleId', { type: () => ID, nullable: true })
    thoughtBubbleId?: string,
  ) {
    return this.thoughtBubbleService.updateThoughtBubblePosition(
      id,
      positionX,
      positionY,
      thoughtBubbleId,
    );
  }

  @UseGuards(AuthGuard)
  @Mutation(() => ThoughtBubble)
  async updateThoughtBubbleSize(
    @Args('id', { type: () => ID }) id: string,
    @Args('width', { type: () => Float }) width: number,
    @Args('height', { type: () => Float }) height: number,
  ) {
    return this.thoughtBubbleService.updateThoughtBubbleSize(id, width, height);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  async deleteThoughtBubble(
    @Args('id', { type: () => ID }) id: string,
    @Args('deleteFokeras', { type: () => Boolean }) deleteFokeras: boolean,
  ) {
    return this.thoughtBubbleService.deleteThoughtBubble(id, deleteFokeras);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  async deleteThoughtBubbles(
    @Args('ids', { type: () => [ID] }) ids: string[],
    @Args('deleteFokeras', { type: () => Boolean }) deleteFokeras: boolean,
  ) {
    return this.thoughtBubbleService.deleteThoughtBubbles(ids, deleteFokeras);
  }

  @ResolveField(() => ThoughtsBoard)
  async thoughtsBoard(@Parent() bubble: ThoughtBubble) {
    return this.prisma.thoughtsBoard.findUnique({
      where: { id: bubble.thoughtsBoardId },
    });
  }

  @ResolveField(() => [Fokera])
  async fokeras(@Parent() bubble: ThoughtBubble) {
    return this.prisma.fokera.findMany({
      where: { thoughtBubbleId: bubble.id },
    });
  }

  @ResolveField(() => [ThoughtBubble])
  async subBubbles(@Parent() bubble: ThoughtBubble) {
    return this.prisma.thoughtBubble.findMany({
      where: { thoughtBubbleId: bubble.id },
    });
  }
}
