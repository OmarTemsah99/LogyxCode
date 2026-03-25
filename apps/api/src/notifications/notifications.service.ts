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
