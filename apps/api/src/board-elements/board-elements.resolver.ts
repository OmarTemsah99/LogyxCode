import { UseGuards } from '@nestjs/common';
import { Args, ID, Int, Mutation, Query, Resolver } from '@nestjs/graphql';
import { Throttle } from '@nestjs/throttler';
import { AllowAnonymous, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { pubSub } from '../documents/document-events.resolver.js';
import { BoardElementsService } from './board-elements.service.js';
import { BoardElementOpInput } from './dto/board-element-op.input.js';
import {
  ApplyBoardOpsResult,
  BoardElement,
} from './entities/board-element.entity.js';

@Resolver(() => BoardElement)
export class BoardElementsResolver {
  constructor(private readonly boardElementsService: BoardElementsService) {}

  @Query(() => [BoardElement])
  @AllowAnonymous()
  @UseGuards(CustomAuthGuard)
  async boardElements(
    @Session() session: UserSession | undefined,
    @Args('boardId', { type: () => ID }) boardId: string,
    @Args('sinceSeq', { type: () => Int, nullable: true }) sinceSeq?: number,
    @Args('shareToken', { type: () => String, nullable: true })
    shareToken?: string,
  ): Promise<BoardElement[]> {
    return this.boardElementsService.getBoardElements(
      boardId,
      session?.user?.id,
      sinceSeq,
      shareToken,
    );
  }

  @Mutation(() => ApplyBoardOpsResult)
  @UseGuards(CustomAuthGuard)
  @Throttle({ default: { limit: 120, ttl: 60000 } })
  async applyBoardOps(
    @Session() session: UserSession,
    @Args('boardId', { type: () => ID }) boardId: string,
    @Args('ops', { type: () => [BoardElementOpInput] })
    ops: BoardElementOpInput[],
  ): Promise<ApplyBoardOpsResult> {
    const result = await this.boardElementsService.applyBoardOps(
      boardId,
      ops,
      session.user.id,
    );

    if (result.accepted.length > 0) {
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
}
