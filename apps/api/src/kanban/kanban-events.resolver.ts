import { Resolver, Subscription, Args, ID } from '@nestjs/graphql';
import { PubSub } from 'graphql-subscriptions';
import { TicketUpdatedEvent } from './entities/ticket-updated.entity.js';

export const kanbanPubSub = new PubSub();

@Resolver()
export class KanbanEventsResolver {
  @Subscription(() => TicketUpdatedEvent, {
    name: 'ticketUpdated',
    filter: (payload, variables) => {
      // payload corresponds to { ticketUpdated: { ticketId: '...', ... } }
      return payload.ticketUpdated.ticketId === variables.ticketId;
    },
  })
  ticketUpdated(@Args('ticketId', { type: () => ID }) ticketId: string) {
    console.log(`Subscribing to updates for ticket: ${ticketId}`);
    return kanbanPubSub.asyncIterableIterator('ticketUpdated');
  }
}
