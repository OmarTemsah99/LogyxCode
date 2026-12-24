import { Injectable } from '@nestjs/common';
import { Prisma8Service } from '../prisma8.service.js';
import { pubSub } from '../pubsub.js';
import { createId } from '@paralleldrive/cuid2';
import type { Models } from '../../generated/prisma8/contract.js';
import type { Scalars } from '@prisma/orm-postgres/components/runtime';

export type NotificationRecord = Scalars<Models.public_Notification>;

@Injectable()
export class NotificationService {
  constructor(private prisma8: Prisma8Service) {}

  async createNotification(data: {
    userId: string;
    actorId: string;
    type: string;
    message: string;
    action: string;
    priority?: string;
    projectId?: string;
    ticketId?: string;
    ticketTitle?: string;
    docId?: string;
    docName?: string;
    boardId?: string;
    metadata?: any;
  }) {
    const actor = await this.prisma8.orm.public.User.first({ id: data.actorId });

    const { type, ...restData } = data;
    const notificationData = {
      ...restData,
      _type: type,
      metadata: data.metadata || {},
    };

    const notification = await (this.prisma8.orm.public.Notification as any).create(
      notificationData,
    );

    const formattedNotification = {
      ...notification,
      type: (notification as any).type ?? (notification as any)._type ?? type,
      actorName: actor?.name || actor?.email || 'Unknown',
    };

    // Publish real-time event
    await pubSub.publish('onNotification', {
      onNotification: formattedNotification,
    });

    return formattedNotification;
  }

  async createNotifications(
    commonData: {
      actorId: string;
      type: string;
      message: string;
      action: string;
      priority?: string;
      projectId?: string;
      ticketId?: string;
      ticketTitle?: string;
      docId?: string;
      docName?: string;
      boardId?: string;
      metadata?: any;
    },
    userIds: string[],
  ) {
    if (userIds.length === 0) return [];

    const actor = await this.prisma8.orm.public.User.first({ id: commonData.actorId });
    const actorName = actor?.name || actor?.email || 'Unknown';

    const { type, ...restCommonData } = commonData;
    // Generate notifications with IDs manually
    const dbRows = userIds.map((userId) => ({
      id: createId(),
      ...restCommonData,
      _type: type,
      userId,
      metadata: commonData.metadata || {},
      createdAt: new Date().toISOString() as any,
      read: false,
    }));

    // Use createAll to insert all
    await (this.prisma8.orm.public.Notification as any).createAll(dbRows);

    const notifications = dbRows.map((row) => ({
      ...row,
      type,
    }));

    // Publish real-time events in parallel without re-fetching from DB
    await Promise.all(
      notifications.map((notification) =>
        pubSub.publish('onNotification', {
          onNotification: {
            ...notification,
            actorName,
          },
        }),
      ),
    );

    return notifications;
  }

  async getNotifications(userId: string) {
    const notifications: any[] = await (this.prisma8.orm.public.Notification.where({ userId }) as any)
      .orderBy((n: any) => n.createdAt.desc())
      .limit(50)
      .include('actor')
      .all();

    return notifications.map((n: any) => ({
      ...n,
      type: n.type ?? n._type,
      actorName: n.actor?.name || n.actor?.email || 'Unknown',
    }));
  }

  async markAsRead(id: string, userId: string) {
    try {
      return await this.prisma8.orm.public.Notification.where({ id, userId }).deleteFirst();
    } catch (error) {
      // Prisma error for "Record to delete not found"
      if ((error as any).code === 'P2025') {
        return null;
      }
      throw error;
    }
  }

  async markAllAsRead(userId: string) {
    await this.prisma8.orm.public.Notification.where({ userId }).deleteAll();
    return true;
  }
}

