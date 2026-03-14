import {
  Resolver,
  Query,
  Mutation,
  Args,
  ID,
  ResolveField,
  Parent,
} from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { AuthGuard } from '@thallesp/nestjs-better-auth';
import { ThoughtsBoardService } from './thoughts-board.service.js';
import { ThoughtsBoard } from './entities/thoughts-board.entity.js';
import { RedStringInput } from './dto/red-string.input.js';
import { Fokera } from '../fokera/entities/fokera.entity.js';
import { ThoughtBubble } from '../thought-bubble/entities/thought-bubble.entity.js';
import { PrismaService } from '../prisma.service.js';

@Resolver(() => ThoughtsBoard)
export class ThoughtsBoardResolver {
  constructor(
    private readonly thoughtsBoardService: ThoughtsBoardService,
    private readonly prisma: PrismaService,
  ) {}

  @UseGuards(AuthGuard)
  @Query(() => ThoughtsBoard, { name: 'thoughtsBoard' })
  async getThoughtsBoard(
    @Args('projectId', { type: () => ID }) projectId: string,
  ) {
    return this.thoughtsBoardService.getOrCreateBoard(projectId);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => ThoughtsBoard)
  async updateBoardStrings(
    @Args('boardId', { type: () => ID }) boardId: string,
    @Args('strings', { type: () => [RedStringInput] })
    strings: RedStringInput[],
  ) {
    return this.thoughtsBoardService.updateStrings(boardId, strings);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  async clearBoard(@Args('boardId', { type: () => ID }) boardId: string) {
    return this.thoughtsBoardService.clearBoard(boardId);
  }

  @ResolveField(() => [Fokera])
  async fokeras(@Parent() board: ThoughtsBoard) {
    return this.prisma.fokera.findMany({
      where: { thoughtsBoardId: board.id },
    });
  }

  @ResolveField(() => [ThoughtBubble])
  async bubbles(@Parent() board: ThoughtsBoard) {
    return this.prisma.thoughtBubble.findMany({
      where: { thoughtsBoardId: board.id },
    });
  }
}
