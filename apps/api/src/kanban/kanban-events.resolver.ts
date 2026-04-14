import { Resolver, Subscription, Args, ID } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { AuthGuard } from '@thallesp/nestjs-better-auth';
import { pubSub } from '../pubsub.js';
import { TicketUpdatedEvent } from './entities/ticket-updated.entity.js';

@Resolver()
export class KanbanEventsResolver {
  @UseGuards(AuthGuard)
  @Subscription(() => TicketUpdatedEvent, {
    name: 'ticketUpdated',
    filter: (payload, variables) => {
      // payload corresponds to { ticketUpdated: { ticketId: '...', ... } }
      return payload.ticketUpdated.ticketId === variables.ticketId;
    },
  })
  ticketUpdated(@Args('ticketId', { type: () => ID }) ticketId: string) {
    console.log(`Subscribing to updates for ticket: ${ticketId}`);
    return pubSub.asyncIterableIterator('ticketUpdated');
  }
}
