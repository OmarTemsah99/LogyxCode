import { Inject, UseGuards } from '@nestjs/common';
import { Resolver, Subscription, Args } from '@nestjs/graphql';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { LogyxKernel } from '@logyx/core';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { toActorContext } from '../core/actor-context.helper.js';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { ThoughtsBoardService } from '../thoughts-board/thoughts-board.service.js';
import { pubSub } from '../pubsub.js';
import { assertCanAccessDocumentOrBoard } from './document-access.helper.js';
import { DocumentUpdatedEvent } from './entities/document-updated.entity.js';

export { pubSub };

@Resolver()
export class DocumentEventsResolver {
  constructor(
    @Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel,
    private readonly thoughtsBoardService: ThoughtsBoardService,
  ) {}

  @UseGuards(CustomAuthGuard)
  @Subscription(() => DocumentUpdatedEvent, {
    filter: (
      payload: { documentUpdated: { documentId: string } },
      variables: { documentId: string },
    ) => {
      return payload.documentUpdated.documentId === variables.documentId;
    },
  })
  async documentUpdated(
    @Args('documentId') documentId: string,
    @Session() session: UserSession,
  ): Promise<AsyncIterableIterator<unknown>> {
    await assertCanAccessDocumentOrBoard(
      this.kernel,
      this.thoughtsBoardService,
      documentId,
      toActorContext(session),
    );
    return pubSub.asyncIterableIterator('documentUpdated');
  }
}
