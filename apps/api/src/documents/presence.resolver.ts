import { Inject, UseGuards } from '@nestjs/common';
import { Resolver, Mutation, Subscription, Args } from '@nestjs/graphql';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { Throttle } from '@nestjs/throttler';
import type { LogyxKernel } from '@logyx/core';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { GqlThrottlerGuard } from '../common/guards/gql-throttler.guard.js';
import { toActorContext } from '../core/actor-context.helper.js';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { ThoughtsBoardService } from '../thoughts-board/thoughts-board.service.js';
import { assertCanAccessDocumentOrBoard } from './document-access.helper.js';
import { PresenceService, presencePubSub } from './presence.service.js';
import {
  DocumentPresenceResult,
  UpdatePresenceInput,
} from './entities/presence.entity.js';

@Resolver()
export class PresenceResolver {
  constructor(
    private readonly presenceService: PresenceService,
    @Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel,
    private readonly thoughtsBoardService: ThoughtsBoardService,
  ) {}

  @Mutation(() => DocumentPresenceResult)
  @UseGuards(CustomAuthGuard, GqlThrottlerGuard)
  @Throttle({ default: { limit: 240, ttl: 60 } })
  async updatePresence(
    @Args('input') input: UpdatePresenceInput,
    @Session() session: UserSession,
  ): Promise<DocumentPresenceResult> {
    await assertCanAccessDocumentOrBoard(
      this.kernel,
      this.thoughtsBoardService,
      input.docId,
      toActorContext(session),
    );

    return this.presenceService.updatePresence(
      input.docId,
      session.user.id,
      input.blockId,
      input.name,
    );
  }

  @Mutation(() => DocumentPresenceResult)
  @UseGuards(CustomAuthGuard)
  async removePresence(
    @Args('docId') docId: string,
    @Session() session: UserSession,
  ): Promise<DocumentPresenceResult> {
    await assertCanAccessDocumentOrBoard(
      this.kernel,
      this.thoughtsBoardService,
      docId,
      toActorContext(session),
    );

    return this.presenceService.removePresence(docId, session.user.id);
  }

  @UseGuards(CustomAuthGuard)
  @Subscription(() => DocumentPresenceResult, {
    filter: (
      payload: { presenceChanged: { docId: string } },
      variables: { docId: string },
    ) => {
      return payload.presenceChanged.docId === variables.docId;
    },
    resolve: (payload: { presenceChanged: DocumentPresenceResult }) => {
      return payload.presenceChanged;
    },
  })
  async presenceChanged(
    @Args({ name: 'docId', type: () => String }) docId: string,
    @Session() session: UserSession,
  ): Promise<AsyncIterableIterator<unknown>> {
    await assertCanAccessDocumentOrBoard(
      this.kernel,
      this.thoughtsBoardService,
      docId,
      toActorContext(session),
    );

    return presencePubSub.asyncIterableIterator('presenceChanged');
  }
}
