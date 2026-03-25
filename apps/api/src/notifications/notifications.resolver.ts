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
import { kanbanPubSub } from '../kanban/kanban-events.resolver.js';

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
      return payload.kanbanNotification.userId === variables.userId;
    },
    resolve: (payload) => payload.kanbanNotification,
  })
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  onNotification(@Args('userId', { type: () => ID }) _userId: string) {
    return kanbanPubSub.asyncIterableIterator('kanbanNotification');
  }
}
