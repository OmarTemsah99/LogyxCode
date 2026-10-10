import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { Resolver, Subscription, Args } from '@nestjs/graphql';
import { PubSub } from 'graphql-subscriptions';
import { UseGuards } from '@nestjs/common';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { DocumentUpdatedEvent } from './entities/document-updated.entity.js';
import { Prisma8Service } from '../prisma8.service.js';
import { GraphQLError } from 'graphql';

export const pubSub = new PubSub();

@Resolver()
export class DocumentEventsResolver {
  constructor(private readonly prisma: Prisma8Service) {}

  @UseGuards(CustomAuthGuard)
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
    let organizationId: string | null = null;

    const document: any = await (this.prisma.orm.public.Document as any).where({
      id: documentId,
    })
      .include('project')
      .first();

    if (document?.project?.organizationId) {
      organizationId = document.project.organizationId;
    } else {
      // It might be a thoughts board
      const board: any = await (this.prisma.orm.public.ThoughtsBoard as any).where({
        id: documentId,
      })
        .include('project')
        .first();

      if (!board) {
        throw new GraphQLError('Unauthorized');
      }

      if (board.userId) {
        // Personal board: only the owner can subscribe
        if (board.userId !== session.user.id) {
          throw new GraphQLError('Unauthorized');
        }
        return pubSub.asyncIterableIterator('documentUpdated');
      }

      if (board.project?.organizationId) {
        organizationId = board.project.organizationId;
      } else {
        throw new GraphQLError('Unauthorized');
      }
    }

    if (!organizationId) {
      throw new GraphQLError('Unauthorized');
    }

    const member = await this.prisma.orm.public.Member.where({
      organizationId,
      userId: session.user.id,
    }).first();

    if (!member) {
      throw new GraphQLError('Unauthorized');
    }

    return pubSub.asyncIterableIterator('documentUpdated');
  }
}

