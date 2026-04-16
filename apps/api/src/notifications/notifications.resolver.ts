import {
  Resolver,
  Query,
  Mutation,
  Args,
  ID,
  Subscription,
} from '@nestjs/graphql';
import { Notification } from './entities/notification.entity.js';
import { NotificationService } from './notifications.service.js';
import { pubSub } from '../pubsub.js';
import { UseGuards } from '@nestjs/common';
import { AuthGuard, Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { GraphQLError } from 'graphql';

@Resolver(() => Notification)
export class NotificationsResolver {
  constructor(private readonly notificationService: NotificationService) {}

  @UseGuards(AuthGuard)
  @Query(() => [Notification], { name: 'getNotifications' })
  async getNotifications(
    @Args('userId', { type: () => ID }) userId: string,
    @Session() session: UserSession,
  ) {
    if (userId !== session.user.id) {
      throw new GraphQLError('Unauthorized');
    }
    const raw = await this.notificationService.getNotifications(userId);
    return raw.map((n) => ({
      ...n,
      actorId: n.actorId,
      actorName: (n as any).actorName,
      createdAt: n.createdAt,
    }));
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Notification, { nullable: true })
  async markNotificationAsRead(
    @Args('id', { type: () => ID }) id: string,
    @Session() session: UserSession,
  ) {
    return this.notificationService.markAsRead(id, session.user.id);
  }

  @UseGuards(AuthGuard)
  @Mutation(() => Boolean)
  async markAllNotificationsAsRead(
    @Args('userId', { type: () => ID }) userId: string,
    @Session() session: UserSession,
  ) {
    if (userId !== session.user.id) {
      throw new GraphQLError('Unauthorized');
    }
    return this.notificationService.markAllAsRead(userId);
  }

  @UseGuards(AuthGuard)
  @Subscription(() => Notification, {
    name: 'onNotification',
    filter: (payload, variables) => {
      // payload corresponds to { onNotification: { userId: '...', ... } }
      return payload.onNotification?.userId === variables.userId;
    },
    resolve: (payload) => payload.onNotification,
  })
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  onNotification(
    @Args('userId', { type: () => ID }) _userId: string,
    @Session() session: UserSession,
  ) {
    if (_userId !== session.user.id) {
      throw new GraphQLError('Unauthorized');
    }
    return pubSub.asyncIterableIterator('onNotification');
  }
}
