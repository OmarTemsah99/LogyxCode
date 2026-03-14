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
import {
  AllowAnonymous,
  AuthGuard,
  Session,
} from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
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

  @Query(() => ThoughtsBoard)
  @AllowAnonymous()
  @UseGuards(AuthGuard)
  async thoughtsBoard(
    @Args('projectId', { type: () => ID, nullable: true }) projectId?: string,
    @Args('shareToken', { type: () => String, nullable: true }) shareToken?: string,
  ) {
    if (shareToken) {
      const board = await this.thoughtsBoardService.findByShareToken(shareToken);
      if (board) return board;
    }
    
    if (projectId) {
      return this.thoughtsBoardService.getOrCreateBoard(projectId);
    }

    throw new Error('Either projectId or shareToken must be provided');
  }

  @Query(() => ThoughtsBoard)
  @UseGuards(AuthGuard)
  async personalThoughtsBoard(@Session() session: UserSession) {
    return this.thoughtsBoardService.getOrCreatePersonalBoard(session.user.id);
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

  @Mutation(() => ThoughtsBoard)
  @UseGuards(AuthGuard)
  async toggleBoardPublic(
    @Args('boardId', { type: () => ID }) boardId: string,
    @Args('isPublic', { type: () => Boolean }) isPublic: boolean,
    @Session() session: UserSession,
  ) {
    return this.thoughtsBoardService.toggleBoardPublic(boardId, session.user.id, isPublic);
  }

  @Mutation(() => ThoughtsBoard)
  @UseGuards(AuthGuard)
  async importFromPersonalBoard(
    @Session() session: UserSession,
    @Args('projectId', { type: () => String }) projectId: string,
    @Args('fokeraIds', { type: () => [String], nullable: true }) fokeraIds?: string[],
    @Args('bubbleIds', { type: () => [String], nullable: true }) bubbleIds?: string[],
  ) {
    return this.thoughtsBoardService.importFromPersonalBoard(
      session.user.id,
      projectId,
      fokeraIds,
      bubbleIds,
    );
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
