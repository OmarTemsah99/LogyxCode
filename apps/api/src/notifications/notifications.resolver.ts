import { CustomAuthGuard } from '../auth/guards/custom-auth.guard.js';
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
import { Session } from '@thallesp/nestjs-better-auth';
import type { UserSession } from '@thallesp/nestjs-better-auth';
import { GraphQLError } from 'graphql';

@Resolver(() => Notification)
export class NotificationsResolver {
  constructor(private readonly notificationService: NotificationService) {}

  @UseGuards(CustomAuthGuard)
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

  @UseGuards(CustomAuthGuard)
  @Mutation(() => Notification, { nullable: true })
  async markNotificationAsRead(
    @Args('id', { type: () => ID }) id: string,
    @Session() session: UserSession,
  ) {
    return this.notificationService.markAsRead(id, session.user.id);
  }

  @UseGuards(CustomAuthGuard)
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

  @UseGuards(CustomAuthGuard)
  @Subscription(() => Notification, {
    name: 'onNotification',
    filter: (payload, variables) => {
      // payload corresponds to { onNotification: { userId: '...', ... } }
      return payload.onNotification?.userId === variables.userId;
    },
    resolve: (payload) => payload.onNotification,
  })
  onNotification(
    @Args('userId', { type: () => ID }) userId: string,
    @Session() session: UserSession,
  ) {
    if (userId !== session?.user?.id) {
      throw new GraphQLError('Unauthorized');
    }
    return pubSub.asyncIterableIterator('onNotification');
  }
}
