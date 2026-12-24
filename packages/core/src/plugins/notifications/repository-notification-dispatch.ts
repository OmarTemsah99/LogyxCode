import type { EventBusPort } from '../../ports/event-bus.port.js';
import type {
  NotificationDispatchPort,
  NotificationPayload,
} from '../../ports/notification.port.js';
import type { CreateNotificationRecordInput } from '../../ports/notification.repository.js';
import type { CoreRepositories } from '../../ports/persistence.port.js';
import type { ClockPort, IdGeneratorPort } from '../../ports/runtime.port.js';

export interface RepositoryNotificationDispatchDeps {
  readonly repos: Pick<CoreRepositories, 'notifications'>;
  readonly events: EventBusPort;
  readonly ids: IdGeneratorPort;
  readonly clock: ClockPort;
}

function toNotificationRecordInput(
  payload: NotificationPayload,
  recipientId: string,
  id: string,
  createdAt: Date,
): CreateNotificationRecordInput {
  return {
    id,
    userId: recipientId,
    actorId: payload.actorId,
    type: payload.type,
    message: payload.message,
    action: payload.action,
    priority: payload.priority ?? null,
    projectId: payload.projectId ?? null,
    ticketId: payload.ticketId ?? null,
    ticketTitle: payload.ticketTitle ?? null,
    docId: payload.docId ?? null,
    docName: payload.docName ?? null,
    boardId: payload.boardId ?? null,
    metadata: payload.metadata ?? {},
    read: false,
    createdAt,
  };
}

export function createRepositoryNotificationDispatch(
  deps: RepositoryNotificationDispatchDeps,
): NotificationDispatchPort {
  const { repos, events, ids, clock } = deps;

  return {
    async dispatchToMembers(
      payload: NotificationPayload,
      recipientIds: string[],
    ): Promise<void> {
      if (recipientIds.length === 0) {
        return;
      }

      const now = clock.now();
      const rows = recipientIds.map((recipientId) =>
        toNotificationRecordInput(payload, recipientId, ids.cuid(), now),
      );
      const created = await repos.notifications.createMany(rows);

      await Promise.all(
        created.map((notification) =>
          events.publish('onNotification', { onNotification: notification }),
        ),
      );
    },

    async hasNotification(query: {
      actorId: string;
      docId?: string;
      type: string;
    }): Promise<boolean> {
      return repos.notifications.exists(query);
    },
  };
}
