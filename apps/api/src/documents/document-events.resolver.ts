import { Resolver, Subscription, Args } from '@nestjs/graphql';
import { PubSub } from 'graphql-subscriptions';
import { UseGuards } from '@nestjs/common';
import { AuthGuard, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { DocumentUpdatedEvent } from './entities/document-updated.entity.js';
import { PrismaService } from '../prisma.service.js';
import { GraphQLError } from 'graphql';

export const pubSub = new PubSub();

@Resolver()
export class DocumentEventsResolver {
  constructor(private readonly prisma: PrismaService) {}

  @UseGuards(AuthGuard)
  @Subscription(() => DocumentUpdatedEvent, {
    filter: (payload, variables) => {
      // payload corresponds to { documentUpdated: { documentId: '...', updatedBy: '...' } }
      return payload.documentUpdated.documentId === variables.documentId;
    },
  })
  async documentUpdated(
    @Args('documentId') documentId: string,
    @Session() session: UserSession,
  ) {
    // Basic authorization check - verify the user has access to the document project
    const document = await this.prisma.document.findUnique({
      where: { id: documentId },
      // PERF: Replace `include: { project: true }` with `select` to avoid fetching multi-megabyte `content` and `rawContent` fields on every event check
      select: { project: { select: { organizationId: true } } },
    });

    if (!document) {
      throw new GraphQLError('Unauthorized');
    }

    const member = await this.prisma.member.findFirst({
      where: {
        organizationId: document.project.organizationId,
        userId: session.user.id,
      },
    });

    if (!member) {
      throw new GraphQLError('Unauthorized');
    }

    return pubSub.asyncIterableIterator('documentUpdated');
  }
}
