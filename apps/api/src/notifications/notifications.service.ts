import { Inject, Injectable } from '@nestjs/common';
import type {
  ActorContext,
  LogyxKernel,
  NotificationEntity,
  NotificationWithActor,
} from '@logyx/core';
import { LOGYX_KERNEL } from '../core/core.tokens.js';
import { mapDomainErrorToNest } from '../core/error-mapper.js';

export type NotificationRecord = NotificationEntity;

export interface CreateNotificationInput {
  userId: string;
  actorId: string;
  type: string;
  message: string;
  action: string;
  priority?: string | null;
  projectId?: string | null;
  ticketId?: string | null;
  ticketTitle?: string | null;
  docId?: string | null;
  docName?: string | null;
  boardId?: string | null;
  metadata?: Record<string, unknown> | null;
}

export type CreateNotificationsCommonInput = Omit<
  CreateNotificationInput,
  'userId'
>;

function createSystemActor(): ActorContext {
  return {
    userId: 'system',
    name: null,
    email: null,
    emailVerified: false,
    activeOrganizationId: null,
    mode: 'cloud',
    readOnly: false,
  };
}

function resolveUserActor(
  userId: string,
  actor?: ActorContext | null,
): ActorContext {
  if (actor) {
    return actor;
  }
  return {
    userId,
    name: null,
    email: null,
    emailVerified: false,
    activeOrganizationId: null,
    mode: 'local',
    readOnly: false,
  };
}

@Injectable()
export class NotificationService {
  constructor(@Inject(LOGYX_KERNEL) private readonly kernel: LogyxKernel) {}

  public async createNotification(
    data: CreateNotificationInput,
    actor?: ActorContext | null,
  ): Promise<NotificationWithActor> {
    try {
      return await this.kernel.executeCommand<NotificationWithActor>(
        'notifications.create',
        data,
        actor ?? createSystemActor(),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async createNotifications(
    commonData: CreateNotificationsCommonInput,
    userIds: string[],
    actor?: ActorContext | null,
  ): Promise<NotificationWithActor[]> {
    try {
      return await this.kernel.executeCommand<NotificationWithActor[]>(
        'notifications.createMany',
        { commonData, userIds },
        actor ?? createSystemActor(),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async getNotifications(
    userId: string,
    actor?: ActorContext | null,
  ): Promise<NotificationWithActor[]> {
    try {
      return await this.kernel.executeQuery<NotificationWithActor[]>(
        'notifications.list',
        { userId, limit: 50 },
        resolveUserActor(userId, actor),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async markAsRead(
    id: string,
    userId: string,
    actor?: ActorContext | null,
  ): Promise<NotificationEntity | null> {
    try {
      return await this.kernel.executeCommand<NotificationEntity | null>(
        'notifications.markAsRead',
        { id },
        resolveUserActor(userId, actor),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }

  public async markAllAsRead(
    userId: string,
    actor?: ActorContext | null,
  ): Promise<boolean> {
    try {
      return await this.kernel.executeCommand<boolean>(
        'notifications.markAllAsRead',
        { userId },
        resolveUserActor(userId, actor),
      );
    } catch (error) {
      return mapDomainErrorToNest(error);
    }
  }
}
