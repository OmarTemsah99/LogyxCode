import { UseGuards } from '@nestjs/common';
import {
  Args,
  Context,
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
import {
  toActorContext,
  type RequestActorFlags,
} from '../core/actor-context.helper.js';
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

interface GraphQLRequestContext {
  readonly req?: RequestActorFlags;
}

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
    @Context() context?: GraphQLRequestContext,
  ): Promise<BoardElement[]> {
    const actor = toActorContext(session, context?.req);
    return this.boardElementsService.getBoardElements(
      boardId,
      session?.user?.id,
      sinceSeq,
      shareToken,
      actor,
    );
  }

  @Mutation(() => ApplyBoardOpsResult)
  @UseGuards(CustomAuthGuard)
  @Throttle({ default: { limit: 2400, ttl: 60000 } })
  async applyBoardOps(
    @Session() session: UserSession,
    @Args('boardId', { type: () => ID }) boardId: string,
    @Args('ops', { type: () => [BoardElementOpInput] })
    ops: BoardElementOpInput[],
    @Args('clientId', { type: () => String, nullable: true })
    clientId?: string,
    @Context() context?: GraphQLRequestContext,
  ): Promise<ApplyBoardOpsResult> {
    const actor = toActorContext(session, context?.req);
    return this.boardElementsService.applyBoardOps(
      boardId,
      ops,
      session.user.id,
      actor,
      clientId,
    );
  }

  @Mutation(() => BoardCollaboratorPresence)
  @UseGuards(CustomAuthGuard)
  @Throttle({ default: { limit: 6000, ttl: 60000 } })
  async updateBoardPresence(
    @Session() session: UserSession,
    @Args('input') input: UpdateBoardPresenceInput,
    @Context() context?: GraphQLRequestContext,
  ): Promise<BoardCollaboratorPresence> {
    const actor = toActorContext(session, context?.req);
    return this.boardElementsService.buildPresenceEvent(
      input,
      session.user,
      actor,
    );
  }

  @Subscription(() => BoardOpsEvent, {
    filter: (
      payload: { boardOps: BoardOpsEvent },
      variables: { boardId: string; clientId?: string | null },
    ) =>
      payload.boardOps.boardId === variables.boardId &&
      !(
        variables.clientId &&
        payload.boardOps.clientId === variables.clientId
      ),
    resolve: (payload: { boardOps: BoardOpsEvent }) => payload.boardOps,
  })
  @UseGuards(CustomAuthGuard)
  async boardOps(
    @Args('boardId', { type: () => ID }) boardId: string,
    @Session() session: UserSession,
    @Args('clientId', { type: () => String, nullable: true })
    clientId?: string | null,
  ): Promise<AsyncIterableIterator<unknown>> {
    void clientId;
    await this.boardElementsService.verifyReadAccess(boardId, session.user.id);
    return pubSub.asyncIterableIterator(`boardOps:${boardId}`);
  }

  @Subscription(() => BoardCollaboratorPresence, {
    filter: (
      payload: { boardPresence: BoardCollaboratorPresence },
      variables: { boardId: string; clientId?: string | null },
    ) =>
      payload.boardPresence.boardId === variables.boardId &&
      !(
        variables.clientId &&
        payload.boardPresence.clientId === variables.clientId
      ),
    resolve: (payload: { boardPresence: BoardCollaboratorPresence }) =>
      payload.boardPresence,
  })
  @UseGuards(CustomAuthGuard)
  async boardPresence(
    @Args('boardId', { type: () => ID }) boardId: string,
    @Session() session: UserSession,
    @Args('clientId', { type: () => String, nullable: true })
    clientId?: string | null,
  ): Promise<AsyncIterableIterator<unknown>> {
    void clientId;
    await this.boardElementsService.verifyReadAccess(boardId, session.user.id);
    return pubSub.asyncIterableIterator(`boardPresence:${boardId}`);
  }
}
