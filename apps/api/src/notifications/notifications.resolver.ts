import { UseGuards } from '@nestjs/common';
import {
  Args,
  Context,
  ID,
  Mutation,
  Query,
  Resolver,
  Subscription,
} from '@nestjs/graphql';
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import type { NotificationEntity, NotificationWithActor } from '@logyx/core';
import { GraphQLError } from 'graphql';
import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
import {
  toActorContext,
  type RequestActorFlags,
} from '../core/actor-context.helper.js';
import { pubSub } from '../pubsub.js';
import { Notification } from './entities/notification.entity.js';
import { NotificationService } from './notifications.service.js';

interface GraphQLRequestContext {
  readonly req?: RequestActorFlags;
}

interface NotificationEventPayload {
  readonly onNotification?: NotificationWithActor;
}

@Resolver(() => Notification)
export class NotificationsResolver {
  constructor(private readonly notificationService: NotificationService) {}

  @UseGuards(CustomAuthGuard)
  @Query(() => [Notification], { name: 'getNotifications' })
  public async getNotifications(
    @Args('userId', { type: () => ID }) userId: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<NotificationWithActor[]> {
    if (userId !== session.user.id) {
      throw new GraphQLError('Unauthorized');
    }
    const raw = await this.notificationService.getNotifications(
      userId,
      toActorContext(session, context?.req),
    );
    return raw.map((n) => ({
      ...n,
      actorId: n.actorId,
      actorName: n.actorName,
      createdAt: n.createdAt,
    }));
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Notification, { nullable: true })
  public async markNotificationAsRead(
    @Args('id', { type: () => ID }) id: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<NotificationEntity | null> {
    return this.notificationService.markAsRead(
      id,
      session.user.id,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Boolean)
  public async markAllNotificationsAsRead(
    @Args('userId', { type: () => ID }) userId: string,
    @Session() session: UserSession,
    @Context() context?: GraphQLRequestContext,
  ): Promise<boolean> {
    if (userId !== session.user.id) {
      throw new GraphQLError('Unauthorized');
    }
    return this.notificationService.markAllAsRead(
      userId,
      toActorContext(session, context?.req),
    );
  }

  @UseGuards(CustomAuthGuard)
  @Subscription(() => Notification, {
    name: 'onNotification',
    filter: (
      payload: NotificationEventPayload,
      variables: { userId: string },
    ): boolean => payload.onNotification?.userId === variables.userId,
    resolve: (
      payload: NotificationEventPayload,
    ): NotificationWithActor | undefined => payload.onNotification,
  })
  public onNotification(
    @Args('userId', { type: () => ID }) userId: string,
    @Session() session: UserSession,
  ): AsyncIterableIterator<unknown> {
    if (userId !== session?.user?.id) {
      throw new GraphQLError('Unauthorized');
    }
    return pubSub.asyncIterableIterator('onNotification');
  }
}
