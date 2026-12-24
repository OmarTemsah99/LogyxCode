import { Inject, UseGuards } from '@nestjs/common';
import { Args, Context, ID, Resolver, Subscription } from '@nestjs/graphql';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { LogyxKernel } from '@logyx/core';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import {
  toActorContext,
  type RequestActorFlags,
} from '../core/actor-context.helper.js';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';
import { pubSub } from '../pubsub.js';
import { TicketUpdatedEvent } from './entities/ticket-updated.entity.js';

interface KanbanEventsGraphQLContext {
  readonly req?: RequestActorFlags & object;
}

@Resolver()
export class KanbanEventsResolver {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  @UseGuards(CustomAuthGuard)
  @Subscription(() => TicketUpdatedEvent, {
    name: 'ticketUpdated',
    filter: (
      payload: { ticketUpdated: { ticketId: string } },
      variables: { ticketId: string },
    ) => {
      // payload corresponds to { ticketUpdated: { ticketId: '...', ... } }
      return payload.ticketUpdated.ticketId === variables.ticketId;
    },
  })
  async ticketUpdated(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Session() session: UserSession,
    @Context() context?: KanbanEventsGraphQLContext,
  ): Promise<AsyncIterableIterator<unknown>> {
    try {
      await this.kernel.executeQuery<boolean>(
        'kanban.assertTicketSubscriptionAccess',
        { ticketId },
        toActorContext(session, context?.req),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }

    return pubSub.asyncIterableIterator('ticketUpdated');
  }
}
