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

@Resolver(() => Notification)
export class NotificationsResolver {
  constructor(private readonly notificationService: NotificationService) {}

  @Query(() => [Notification], { name: 'getNotifications' })
  async getNotifications(@Args('userId', { type: () => ID }) userId: string) {
    const raw = await this.notificationService.getNotifications(userId);
    return raw.map((n) => ({
      ...n,
      actorId: n.actorId,
      actorName: (n as any).actorName,
      createdAt: n.createdAt,
    }));
  }

  @Mutation(() => Notification, { nullable: true })
  async markNotificationAsRead(@Args('id', { type: () => ID }) id: string) {
    return this.notificationService.markAsRead(id);
  }

  @Mutation(() => Boolean)
  async markAllNotificationsAsRead(
    @Args('userId', { type: () => ID }) userId: string,
  ) {
    return this.notificationService.markAllAsRead(userId);
  }

  @Subscription(() => Notification, {
    name: 'onNotification',
    filter: (payload, variables) => {
      console.log('--- pubSub ON_NOTIFICATION triggered! ---');
      console.log('Payload:', JSON.stringify(payload));
      console.log('Variables:', JSON.stringify(variables));
      // payload corresponds to { onNotification: { userId: '...', ... } }
      const isMatch = payload.onNotification?.userId === variables.userId;
      console.log('Match result:', isMatch);
      return isMatch;
    },
    resolve: (payload) => payload.onNotification,
  })
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  onNotification(@Args('userId', { type: () => ID }) _userId: string) {
    console.log(`Subscribing to notifications for user: ${_userId}`);
    return pubSub.asyncIterableIterator('onNotification');
  }
}
