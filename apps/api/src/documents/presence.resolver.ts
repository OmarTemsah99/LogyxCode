import { Resolver, Mutation, Subscription, Args } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { PresenceService, presencePubSub } from './presence.service.js';
import {
  DocumentPresenceResult,
  UpdatePresenceInput,
} from './entities/presence.entity.js';
import { AuthGuard, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { GqlThrottlerGuard } from '../common/guards/gql-throttler.guard.js';
import { Throttle } from '@nestjs/throttler';
import { PrismaService } from '../prisma.service.js';
import { GraphQLError } from 'graphql';

@Resolver()
export class PresenceResolver {
  constructor(
    private readonly presenceService: PresenceService,
    private readonly prisma: PrismaService,
  ) {}

  @Mutation(() => DocumentPresenceResult)
  @UseGuards(AuthGuard, GqlThrottlerGuard)
  @Throttle({ default: { limit: 240, ttl: 60 } })
  async updatePresence(
    @Args('input') input: UpdatePresenceInput,
    @Session() session: UserSession,
  ) {
    const result = await this.presenceService.updatePresence(
      input.docId,
      session.user.id,
      input.blockId,
      input.name,
    );
    return result;
  }

  @Mutation(() => DocumentPresenceResult)
  @UseGuards(AuthGuard)
  async removePresence(
    @Args('docId') docId: string,
    @Session() session: UserSession,
  ) {
    return this.presenceService.removePresence(docId, session.user.id);
  }

  @UseGuards(AuthGuard)
  @Subscription(() => DocumentPresenceResult, {
    filter: (payload, variables) => {
      return payload.presenceChanged.docId === variables.docId;
    },
    resolve: (payload) => {
      return payload.presenceChanged;
    },
  })
  async presenceChanged(
    @Args({ name: 'docId', type: () => String }) docId: string,
    @Session() session: UserSession,
  ) {
    // Basic authorization check - verify the user has access to the document project
    const document = await this.prisma.document.findUnique({
      where: { id: docId },
      // PERF: Replace `include: { project: true }` with `select` to avoid fetching multi-megabyte `content` and `rawContent` fields on every presence check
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

    return presencePubSub.asyncIterableIterator('presenceChanged');
  }
}
