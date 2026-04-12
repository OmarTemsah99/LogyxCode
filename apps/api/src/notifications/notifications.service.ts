import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';
import { pubSub } from '../pubsub.js';
import { createId } from '@paralleldrive/cuid2';

@Injectable()
export class NotificationService {
  constructor(private prisma: PrismaService) {}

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
    const actor = await this.prisma.user.findUnique({
      where: { id: data.actorId },
      select: { name: true, email: true },
    });

    const notificationData = {
      ...data,
      metadata: data.metadata || {},
    };

    const notification = await this.prisma.notification.create({
      data: notificationData,
    });

    // Publish real-time event
    await pubSub.publish('onNotification', {
      onNotification: {
        ...notification,
        actorName: actor?.name || actor?.email || 'Unknown',
      },
    });

    return notification;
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

    const actor = await this.prisma.user.findUnique({
      where: { id: commonData.actorId },
      select: { name: true, email: true },
    });

    const actorName = actor?.name || actor?.email || 'Unknown';

    // Generate notifications with IDs manually
    const notifications = userIds.map((userId) => ({
      id: createId(),
      ...commonData,
      userId,
      metadata: commonData.metadata || {},
      createdAt: new Date(),
      read: false,
    }));

    // Use createMany to insert all
    await this.prisma.notification.createMany({
      data: notifications,
    });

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
    const notifications = await this.prisma.notification.findMany({
      where: { userId },
      orderBy: { createdAt: 'desc' },
      take: 50,
      include: {
        actor: {
          select: { name: true, email: true },
        },
      },
    });

    return notifications.map((n) => ({
      ...n,
      actorName: n.actor?.name || n.actor?.email || 'Unknown',
    }));
  }

  async markAsRead(id: string, userId: string) {
    const notification = await this.prisma.notification.findUnique({
      where: { id },
    });

    if (!notification || notification.userId !== userId) {
      return null;
    }

    try {
      return await this.prisma.notification.delete({
        where: { id },
      });
    } catch (error) {
      // Prisma error for "Record to delete not found"
      if ((error as any).code === 'P2025') {
        return null;
      }
      throw error;
    }
  }

  async markAllAsRead(userId: string) {
    await this.prisma.notification.deleteMany({
      where: { userId },
    });
    return true;
  }
}
