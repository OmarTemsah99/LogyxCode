import { Resolver, Subscription, Args, ID } from '@nestjs/graphql';
import { PubSub } from 'graphql-subscriptions';
import { TicketUpdatedEvent } from './entities/ticket-updated.entity.js';
import { KanbanNotification } from './entities/kanban-notification.entity.js';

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

  @Subscription(() => KanbanNotification, {
    name: 'kanbanNotification',
    filter: (payload, variables) => {
      // payload corresponds to { kanbanNotification: { userId: '...', ... } }
      return payload.kanbanNotification.userId === variables.userId;
    },
  })
  kanbanNotification(@Args('userId', { type: () => ID }) userId: string) {
    console.log(`Subscribing to notifications for user: ${userId}`);
    return kanbanPubSub.asyncIterableIterator('kanbanNotification');
  }
}
