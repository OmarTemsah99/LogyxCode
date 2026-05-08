import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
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
import { GraphQLError } from 'graphql';
import { ThoughtsBoard } from './entities/thoughts-board.entity.js';
import { RedStringInput } from './dto/red-string.input.js';
import { Fokera } from '../fokera/entities/fokera.entity.js';
import { ThoughtBubble } from '../thought-bubble/entities/thought-bubble.entity.js';
import { PrismaService } from '../prisma.service.js';
import { DataloaderService } from '../dataloader/dataloader.service.js';
import { pubSub } from '../documents/document-events.resolver.js';

@Resolver(() => ThoughtsBoard)
export class ThoughtsBoardResolver {
  private fokerasLoader;
  private bubblesLoader;
  constructor(
    private readonly thoughtsBoardService: ThoughtsBoardService,
    private readonly prisma: PrismaService,
    private readonly dataloaderService: DataloaderService,
  ) {
    this.fokerasLoader = this.dataloaderService.createFokerasByBoardIdLoader();
    this.bubblesLoader = this.dataloaderService.createBubblesByBoardIdLoader();
  }

  // ── Authorization Helpers ───────────────────────────────────────────────

  private async assertCanAccessProject(projectId: string, userId: string) {
    const project = await this.prisma.project.findUnique({
      where: { id: projectId },
      select: { organizationId: true },
    });

    if (!project) {
      throw new GraphQLError('Project not found', {
        extensions: { code: 'NOT_FOUND' },
      });
    }

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: project.organizationId,
        userId: userId,
      },
    });

    if (!member) {
      throw new GraphQLError(
        'Unauthorized: You are not a member of this workspace',
        {
          extensions: { code: 'UNAUTHORIZED' },
        },
      );
    }
  }

  @Query(() => ThoughtsBoard)
  @AllowAnonymous()
  @UseGuards(CustomAuthGuard)
  async thoughtsBoard(
    @Session() session: UserSession,
    @Args('projectId', { type: () => ID, nullable: true }) projectId?: string,
    @Args('shareToken', { type: () => String, nullable: true })
    shareToken?: string,
  ) {
    if (projectId) {
      if (!session?.user?.id) {
        throw new GraphQLError('Unauthorized');
      }
      await this.assertCanAccessProject(projectId, session.user.id);
    }

    if (shareToken) {
      const board =
        await this.thoughtsBoardService.findByShareToken(shareToken);
      if (board) return board;
    }

    if (projectId) {
      return this.thoughtsBoardService.getOrCreateBoard(projectId);
    }

    throw new GraphQLError('Either projectId or shareToken must be provided', {
      extensions: { code: 'BAD_REQUEST' },
    });
  }

  @Query(() => ThoughtsBoard)
  @UseGuards(CustomAuthGuard)
  async personalThoughtsBoard(@Session() session: UserSession) {
    return this.thoughtsBoardService.getOrCreatePersonalBoard(session.user.id);
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => ThoughtsBoard)
  async updateBoardStrings(
    @Args('boardId', { type: () => ID }) boardId: string,
    @Args('strings', { type: () => [RedStringInput] })
    strings: RedStringInput[],
    @Session() session: UserSession,
  ) {
    const board = await this.thoughtsBoardService.updateStrings(
      boardId,
      strings,
      session.user.id,
    );

    await pubSub.publish('documentUpdated', {
      documentUpdated: {
        documentId: boardId,
        updatedBy: session.user.id,
        documentName: 'Thoughts Board',
        updatedByName: session.user.name || session.user.email,
      },
    });

    return board;
  }

  @Mutation(() => ThoughtsBoard)
  @UseGuards(CustomAuthGuard)
  async toggleBoardPublic(
    @Args('boardId', { type: () => ID }) boardId: string,
    @Args('isPublic', { type: () => Boolean }) isPublic: boolean,
    @Session() session: UserSession,
  ) {
    const board = await this.thoughtsBoardService.toggleBoardPublic(
      boardId,
      session.user.id,
      isPublic,
    );

    await pubSub.publish('documentUpdated', {
      documentUpdated: {
        documentId: boardId,
        updatedBy: session.user.id,
        documentName: 'Thoughts Board',
        updatedByName: session.user.name || session.user.email,
      },
    });

    return board;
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
  ) {
    await this.assertCanAccessProject(projectId, session.user.id);

    const board = await this.thoughtsBoardService.importFromPersonalBoard(
      session.user.id,
      projectId,
      fokeraIds,
      bubbleIds,
    );

    await pubSub.publish('documentUpdated', {
      documentUpdated: {
        documentId: board.id,
        updatedBy: session.user.id,
        documentName: 'Thoughts Board',
        updatedByName: session.user.name || session.user.email,
      },
    });

    return board;
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async clearBoard(
    @Args('boardId', { type: () => ID }) boardId: string,
    @Session() session: UserSession,
  ) {
    const result = await this.thoughtsBoardService.clearBoard(
      boardId,
      session.user.id,
    );

    await pubSub.publish('documentUpdated', {
      documentUpdated: {
        documentId: boardId,
        updatedBy: session.user.id,
        documentName: 'Thoughts Board',
        updatedByName: session.user.name || session.user.email,
      },
    });

    return result;
  }

  @ResolveField(() => [Fokera])
  async fokeras(@Parent() board: ThoughtsBoard) {
    // PERF: Replaced Prisma `findMany` with DataLoader to avoid N+1 query problem.
    // Reduces database round trips from O(N) to O(1) when fetching multiple boards.
    return this.fokerasLoader.load(board.id);
  }

  @ResolveField(() => [ThoughtBubble])
  async bubbles(@Parent() board: ThoughtsBoard) {
    // PERF: Replaced Prisma `findMany` with DataLoader to avoid N+1 query problem.
    // Reduces database round trips from O(N) to O(1) when fetching multiple boards.
    return this.bubblesLoader.load(board.id);
  }
}
