import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma.service.js';
import { kanbanPubSub } from '../kanban/kanban-events.resolver.js';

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
    await kanbanPubSub.publish('kanbanNotification', {
      kanbanNotification: {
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

    const notificationsData = userIds.map((userId) => ({
      ...commonData,
      userId,
      metadata: commonData.metadata || {},
    }));

    // Use createMany to insert all
    await this.prisma.notification.createMany({
      data: notificationsData,
    });

    // Fetch the created notifications to publish events (since createMany doesn't return them in all Prisma versions)
    const notifications = await this.prisma.notification.findMany({
      where: {
        userId: { in: userIds },
        actorId: commonData.actorId,
        type: commonData.type,
        createdAt: { gte: new Date(Date.now() - 10000) }, // within last 10 seconds to be safe
      },
      orderBy: { createdAt: 'desc' },
      take: userIds.length,
    });

    // Publish real-time events in parallel
    await Promise.all(
      notifications.map((notification) =>
        kanbanPubSub.publish('kanbanNotification', {
          kanbanNotification: {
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

  async markAsRead(id: string) {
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
