import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { Resolver, Subscription, Args, ID } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { pubSub } from '../pubsub.js';
import { TicketUpdatedEvent } from './entities/ticket-updated.entity.js';
import { Prisma8Service } from '../prisma8.service.js';
import { GraphQLError } from 'graphql';

@Resolver()
export class KanbanEventsResolver {
  constructor(private readonly prisma8: Prisma8Service) {}

  @UseGuards(CustomAuthGuard)
  @Subscription(() => TicketUpdatedEvent, {
    name: 'ticketUpdated',
    filter: (payload, variables) => {
      // payload corresponds to { ticketUpdated: { ticketId: '...', ... } }
      return payload.ticketUpdated.ticketId === variables.ticketId;
    },
  })
  async ticketUpdated(
    @Args('ticketId', { type: () => ID }) ticketId: string,
    @Session() session: UserSession,
  ) {
    const ticket = await (this.prisma8.orm.public.KanbanTicket as any).where({
      id: ticketId,
    })
      .include('project')
      .first();

    if (!ticket) {
      throw new GraphQLError('Unauthorized');
    }

    const orgId = ticket.project?.organizationId;
    const member = orgId
      ? await this.prisma8.orm.public.Member.where({
          organizationId: orgId,
          userId: session.user.id,
        }).first()
      : null;

    if (!member) {
      throw new GraphQLError('Unauthorized');
    }

    return pubSub.asyncIterableIterator('ticketUpdated');
  }
}
