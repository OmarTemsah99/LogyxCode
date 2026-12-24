import type { NotificationDispatchPort, NotificationPayload } from '@logyx/core';
import type { NotificationService } from '../notifications/notifications.service.js';
import type { Prisma8Service } from '../prisma8.service.js';

interface NotificationWhereModel {
  where(filter: Record<string, unknown>): {
    first(): Promise<unknown>;
  };
}

export class NotificationDispatchBridge implements NotificationDispatchPort {
  constructor(
    private readonly notificationService: NotificationService,
    private readonly prisma8: Prisma8Service,
    private readonly enabled: boolean = true,
  ) {}

  public async dispatchToMembers(
    payload: NotificationPayload,
    recipientIds: string[],
  ): Promise<void> {
    if (!this.enabled || recipientIds.length === 0) {
      return;
    }
    await this.notificationService.createNotifications(payload, recipientIds);
  }

  public async hasNotification(query: {
    actorId: string;
    docId?: string;
    type: string;
  }): Promise<boolean> {
    if (!this.enabled) {
      return false;
    }
    try {
      const filter: Record<string, unknown> = {
        actorId: query.actorId,
        _type: query.type,
      };
      if (query.docId !== undefined) {
        filter.docId = query.docId;
      }
      const model = this.prisma8.orm.public
        .Notification as unknown as NotificationWhereModel;
      const existing = await model.where(filter).first();
      return existing !== null && existing !== undefined;
    } catch {
      return false;
    }
  }
}
