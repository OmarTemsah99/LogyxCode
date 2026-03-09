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

@Resolver()
export class PresenceResolver {
  constructor(private readonly presenceService: PresenceService) {}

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
      input.color,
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

  @Subscription(() => DocumentPresenceResult, {
    filter: (payload, variables) => {
      return payload.presenceChanged.docId === variables.docId;
    },
    resolve: (payload) => {
      return {
        activeUsers: payload.presenceChanged.activeUsers,
        lockedBy: payload.presenceChanged.lockedBy,
      };
    },
  })
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  presenceChanged(@Args({ name: 'docId', type: () => String }) docId: string) {
    return presencePubSub.asyncIterableIterator('presenceChanged');
  }
}
