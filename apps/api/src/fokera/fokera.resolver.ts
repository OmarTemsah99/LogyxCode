import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import {
  Resolver,
  Query,
  Mutation,
  Args,
  ID,
  Float,
  ResolveField,
  Parent,
  Context,
} from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { pubSub } from '../documents/document-events.resolver.js';
import { FokeraService } from './fokera.service.js';
import { Fokera } from './entities/fokera.entity.js';
import { RedStringInput } from '../thoughts-board/dto/red-string.input.js';
import { ThoughtsBoard } from '../thoughts-board/entities/thoughts-board.entity.js';
import { ThoughtBubble } from '../thought-bubble/entities/thought-bubble.entity.js';
import { Prisma8Service } from '../prisma8.service.js';
import { and } from '@prisma/orm-postgres/orm-client';
import { GraphQLJSON } from 'graphql-type-json';
import { WorkspaceGuard } from '../organizations/workspace.guard.js';
import {
  getEntityDataLoaders,
  type GraphQLRequestContext,
} from '../common/dataloaders/entity-dataloaders.js';

@Resolver(() => Fokera)
export class FokeraResolver {
  constructor(
    private readonly fokeraService: FokeraService,
    private readonly prisma8: Prisma8Service,
  ) {}

  @UseGuards(CustomAuthGuard, WorkspaceGuard)
  @Query(() => [Fokera], { name: 'myFokeras' })
  findMyFokeras(
    @Args('workspaceId', { type: () => String }) workspaceId: string,
    @Args('projectId', { type: () => String, nullable: true })
    projectId: string,
  ) {
    // PERF: Exclude 'content' (Json) when fetching multiple fokeras in a list.
    // Reduces database payload size and transmission time.
    return this.fokeraService.fokeras({
      where: (f: any) => {
        const orgCondition = f.thoughtsBoard.some((tb: any) =>
          tb.project.some((p: any) => p.organizationId.eq(workspaceId)),
        );
        if (projectId) {
          return and(
            orgCondition as unknown as Parameters<typeof and>[0],
            f.thoughtsBoard.some((tb: any) => tb.projectId.eq(projectId)) as unknown as Parameters<typeof and>[0],
          );
        }
        return orgCondition;
      },
      orderBy: { createdAt: 'desc' },
      select: [
        'id',
        'thoughtsBoardId',
        'name',
        'positionX',
        'positionY',
        'width',
        'height',
        'color',
        'thoughtBubbleId',
        'authorId',
        'createdAt',
        'updatedAt',
      ],
    });
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Fokera)
  async createFokera(
    @Args('thoughtsBoardId', { type: () => ID }) thoughtsBoardId: string,
    @Args('positionX', { type: () => Float }) positionX: number,
    @Args('positionY', { type: () => Float }) positionY: number,
    @Session() session: UserSession,
    @Args('name', { type: () => String, nullable: true }) name?: string,
  ) {
    const fokera = await this.fokeraService.createFokera(
      thoughtsBoardId,
      positionX,
      positionY,
      session.user.id,
      name,
    );

    await pubSub.publish('documentUpdated', {
      documentUpdated: {
        documentId: thoughtsBoardId,
        updatedBy: session.user.id,
        documentName: 'Thoughts Board',
        updatedByName: session.user.name || session.user.email,
      },
    });

    return fokera;
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Fokera)
  async updateFokeraName(
    @Args('id', { type: () => ID }) id: string,
    @Args('name', { type: () => String }) name: string,
    @Session() session: UserSession,
  ) {
    const fokera = await this.fokeraService.updateFokeraName(
      id,
      name,
      session.user.id,
    );

    await pubSub.publish('documentUpdated', {
      documentUpdated: {
        documentId: fokera.thoughtsBoardId,
        updatedBy: session.user.id,
        documentName: 'Thoughts Board',
        updatedByName: session.user.name || session.user.email,
      },
    });

    return fokera;
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Fokera)
  async updateFokeraContent(
    @Args('id', { type: () => ID }) id: string,
    @Args('content', { type: () => GraphQLJSON }) content: any,
    @Session() session: UserSession,
  ) {
    const fokera = await this.fokeraService.updateFokeraContent(
      id,
      content,
      session.user.id,
    );

    await pubSub.publish('documentUpdated', {
      documentUpdated: {
        documentId: fokera.thoughtsBoardId,
        updatedBy: session.user.id,
        documentName: 'Thoughts Board',
        updatedByName: session.user.name || session.user.email,
      },
    });

    return fokera;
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
  ) {
    const fokera = await this.fokeraService.updateFokeraPosition(
      id,
      positionX,
      positionY,
      session.user.id,
      thoughtBubbleId,
    );

    await pubSub.publish('documentUpdated', {
      documentUpdated: {
        documentId: fokera.thoughtsBoardId,
        updatedBy: session.user.id,
        documentName: 'Thoughts Board',
        updatedByName: session.user.name || session.user.email,
      },
    });

    return fokera;
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Fokera)
  async updateFokeraSize(
    @Args('id', { type: () => ID }) id: string,
    @Args('width', { type: () => Float }) width: number,
    @Args('height', { type: () => Float }) height: number,
    @Session() session: UserSession,
  ) {
    const fokera = await this.fokeraService.updateFokeraSize(
      id,
      width,
      height,
      session.user.id,
    );

    await pubSub.publish('documentUpdated', {
      documentUpdated: {
        documentId: fokera.thoughtsBoardId,
        updatedBy: session.user.id,
        documentName: 'Thoughts Board',
        updatedByName: session.user.name || session.user.email,
      },
    });

    return fokera;
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Fokera)
  async updateFokeraColor(
    @Args('id', { type: () => ID }) id: string,
    @Session() session: UserSession,
    @Args('color', { type: () => String, nullable: true }) color?: string,
  ) {
    const fokera = await this.fokeraService.updateFokeraColor(
      id,
      color,
      session.user.id,
    );

    await pubSub.publish('documentUpdated', {
      documentUpdated: {
        documentId: fokera.thoughtsBoardId,
        updatedBy: session.user.id,
        documentName: 'Thoughts Board',
        updatedByName: session.user.name || session.user.email,
      },
    });

    return fokera;
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Fokera)
  async assignFokeraToBubble(
    @Args('fokeraId', { type: () => ID }) fokeraId: string,
    @Session() session: UserSession,
    @Args('bubbleId', { type: () => ID, nullable: true }) bubbleId?: string,
  ) {
    const fokera = await this.fokeraService.assignFokeraToBubble(
      fokeraId,
      session.user.id,
      bubbleId,
    );

    await pubSub.publish('documentUpdated', {
      documentUpdated: {
        documentId: fokera.thoughtsBoardId,
        updatedBy: session.user.id,
        documentName: 'Thoughts Board',
        updatedByName: session.user.name || session.user.email,
      },
    });

    return fokera;
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async deleteFokera(
    @Args('id', { type: () => ID }) id: string,
    @Args('boardId', { type: () => ID }) boardId: string,
    @Args('strings', { type: () => [RedStringInput] })
    strings: RedStringInput[],
    @Session() session: UserSession,
  ) {
    const result = await this.fokeraService.deleteFokera(
      id,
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

    return result;
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  async deleteFokeras(
    @Args('ids', { type: () => [ID] }) ids: string[],
    @Args('boardId', { type: () => ID }) boardId: string,
    @Args('strings', { type: () => [RedStringInput] })
    strings: RedStringInput[],
    @Session() session: UserSession,
  ) {
    const result = await this.fokeraService.deleteFokeras(
      ids,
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

    return result;
  }

  @ResolveField(() => ThoughtsBoard)
  async thoughtsBoard(
    @Parent() fokera: Fokera,
    @Context() context?: GraphQLRequestContext,
  ) {
    const loaders = getEntityDataLoaders(this.prisma8, context);
    return loaders.boardByIdLoader.load(fokera.thoughtsBoardId);
  }

  @ResolveField(() => ThoughtBubble, { nullable: true })
  async thoughtBubble(
    @Parent() fokera: Fokera,
    @Context() context?: GraphQLRequestContext,
  ) {
    if (!fokera.thoughtBubbleId) return null;
    const loaders = getEntityDataLoaders(this.prisma8, context);
    return loaders.bubbleByIdLoader.load(fokera.thoughtBubbleId);
  }
}
