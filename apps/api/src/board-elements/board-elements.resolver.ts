import { UseGuards } from '@nestjs/common';
import {
  Args,
  ID,
  Int,
  Mutation,
  Query,
  Resolver,
  Subscription,
} from '@nestjs/graphql';
import { Throttle } from '@nestjs/throttler';
import { AllowAnonymous, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { pubSub } from '../pubsub.js';
import { BoardElementsService } from './board-elements.service.js';
import {
  BoardElementOpInput,
  UpdateBoardPresenceInput,
} from './dto/board-element-op.input.js';
import {
  ApplyBoardOpsResult,
  BoardCollaboratorPresence,
  BoardElement,
  BoardOpsEvent,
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
  @Throttle({ default: { limit: 1200, ttl: 60000 } })
  async applyBoardOps(
    @Session() session: UserSession,
    @Args('boardId', { type: () => ID }) boardId: string,
    @Args('ops', { type: () => [BoardElementOpInput] })
    ops: BoardElementOpInput[],
  ): Promise<ApplyBoardOpsResult> {
    return this.boardElementsService.applyBoardOps(
      boardId,
      ops,
      session.user.id,
      async (seq, accepted) => {
        await Promise.all([
          pubSub.publish('boardOps', {
            boardOps: {
              boardId,
              seq,
              actorId: session.user.id,
              elements: accepted,
            },
          }),
          pubSub.publish('documentUpdated', {
            documentUpdated: {
              documentId: boardId,
              updatedBy: session.user.id,
              documentName: 'Thoughts Board',
              updatedByName: session.user.name || session.user.email,
            },
          }),
        ]);
      },
    );
  }

  @Mutation(() => BoardCollaboratorPresence)
  @UseGuards(CustomAuthGuard)
  @Throttle({ default: { limit: 2400, ttl: 60000 } })
  async updateBoardPresence(
    @Session() session: UserSession,
    @Args('input') input: UpdateBoardPresenceInput,
  ): Promise<BoardCollaboratorPresence> {
    const presence = await this.boardElementsService.buildPresenceEvent(
      input,
      session.user,
    );
    await pubSub.publish('boardPresence', { boardPresence: presence });
    return presence;
  }

  @Subscription(() => BoardOpsEvent, {
    filter: (
      payload: { boardOps: BoardOpsEvent },
      variables: { boardId: string },
    ) => payload.boardOps.boardId === variables.boardId,
    resolve: (payload: { boardOps: BoardOpsEvent }) => payload.boardOps,
  })
  @UseGuards(CustomAuthGuard)
  async boardOps(
    @Args('boardId', { type: () => ID }) boardId: string,
    @Session() session: UserSession,
  ): Promise<AsyncIterableIterator<unknown>> {
    await this.boardElementsService.verifyReadAccess(boardId, session.user.id);
    return pubSub.asyncIterableIterator('boardOps');
  }

  @Subscription(() => BoardCollaboratorPresence, {
    filter: (
      payload: { boardPresence: BoardCollaboratorPresence },
      variables: { boardId: string },
    ) => payload.boardPresence.boardId === variables.boardId,
    resolve: (payload: { boardPresence: BoardCollaboratorPresence }) =>
      payload.boardPresence,
  })
  @UseGuards(CustomAuthGuard)
  async boardPresence(
    @Args('boardId', { type: () => ID }) boardId: string,
    @Session() session: UserSession,
  ): Promise<AsyncIterableIterator<unknown>> {
    await this.boardElementsService.verifyReadAccess(boardId, session.user.id);
    return pubSub.asyncIterableIterator('boardPresence');
  }
}
