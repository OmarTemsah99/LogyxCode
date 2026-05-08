import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import { Resolver, Mutation, Subscription, Args } from '@nestjs/graphql';
import { UseGuards } from '@nestjs/common';
import { PresenceService, presencePubSub } from './presence.service.js';
import {
  DocumentPresenceResult,
  UpdatePresenceInput,
} from './entities/presence.entity.js';
import { Session } from '@thallesp/nestjs-better-auth';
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

  // SECURITY: Authorization helper to prevent IDOR vulnerabilities.
  // Ensures the user is a member of the organization that owns the project containing this document.
  private async assertCanAccessDocument(docId: string, userId: string) {
    // 1. Check if it's a regular Document
    const document = await this.prisma.document.findUnique({
      where: { id: docId },
      // PERF: Replace `include: { project: true }` with `select` to avoid fetching multi-megabyte `content` and `rawContent` fields on every presence check
      select: { project: { select: { organizationId: true } } },
    });

    if (document) {
      const member = await this.prisma.member.findFirst({
        where: {
          organizationId: document.project.organizationId,
          userId,
        },
      });

      if (!member) {
        throw new GraphQLError('Unauthorized');
      }
      return;
    }

    // 2. Check if it's a ThoughtsBoard (Team or Personal)
    const board = await this.prisma.thoughtsBoard.findUnique({
      where: { id: docId },
      select: {
        type: true,
        userId: true,
        project: { select: { organizationId: true } },
      },
    });

    if (board) {
      // Personal Thoughts: Only the owner can have presence
      if (board.type === 'PERSONAL') {
        if (board.userId !== userId) {
          throw new GraphQLError('Unauthorized');
        }
        return;
      }

      // Team Thoughts: Any organization member (admin, owner, member) can have presence
      if (board.type === 'TEAM' && board.project) {
        const member = await this.prisma.member.findFirst({
          where: {
            organizationId: board.project.organizationId,
            userId,
          },
        });

        if (!member) {
          throw new GraphQLError('Unauthorized');
        }
        return;
      }
    }

    // 3. Not found in either, or unauthorized access attempt
    throw new GraphQLError('Unauthorized');
  }

  @Mutation(() => DocumentPresenceResult)
  @UseGuards(CustomAuthGuard, GqlThrottlerGuard)
  @Throttle({ default: { limit: 240, ttl: 60 } })
  async updatePresence(
    @Args('input') input: UpdatePresenceInput,
    @Session() session: UserSession,
  ) {
    // SECURITY: Ensure the user actually has access to this document's project
    // to prevent IDOR vulnerabilities (e.g. sending presence data to arbitrary documents).
    await this.assertCanAccessDocument(input.docId, session.user.id);

    const result = await this.presenceService.updatePresence(
      input.docId,
      session.user.id,
      input.blockId,
      input.name,
    );
    return result;
  }

  @Mutation(() => DocumentPresenceResult)
  @UseGuards(CustomAuthGuard)
  async removePresence(
    @Args('docId') docId: string,
    @Session() session: UserSession,
  ) {
    // SECURITY: Ensure the user actually has access to this document's project
    await this.assertCanAccessDocument(docId, session.user.id);

    return this.presenceService.removePresence(docId, session.user.id);
  }

  @UseGuards(CustomAuthGuard)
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
    // SECURITY: Ensure the user actually has access to this document's project
    await this.assertCanAccessDocument(docId, session.user.id);

    return presencePubSub.asyncIterableIterator('presenceChanged');
  }
}
