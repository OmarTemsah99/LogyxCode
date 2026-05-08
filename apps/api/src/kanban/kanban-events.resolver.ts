import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { Resolver, Subscription, Args, ID } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { pubSub } from '../pubsub.js';
import { TicketUpdatedEvent } from './entities/ticket-updated.entity.js';
import { PrismaService } from '../prisma.service.js';
import { GraphQLError } from 'graphql';

@Resolver()
export class KanbanEventsResolver {
  constructor(private readonly prisma: PrismaService) {}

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
    const ticket = await this.prisma.kanbanTicket.findUnique({
      where: { id: ticketId },
      // PERF: Replace `include: { project: true }` with nested `select` to avoid fetching all project fields for authorization
      include: { project: { select: { organizationId: true } } },
    });

    if (!ticket) {
      throw new GraphQLError('Unauthorized');
    }

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: ticket.project.organizationId,
        userId: session.user.id,
      },
    });

    if (!member) {
      throw new GraphQLError('Unauthorized');
    }

    console.log(`Subscribing to updates for ticket: ${ticketId}`);
    return pubSub.asyncIterableIterator('ticketUpdated');
  }
}
