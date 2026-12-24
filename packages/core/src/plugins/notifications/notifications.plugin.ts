import { z } from 'zod';
import type {
  NotificationEntity,
  NotificationWithActor,
} from '../../domain/entities.js';
import { UnauthorizedError } from '../../errors/domain-errors.js';
import type { LogyxPlugin } from '../../kernel/types.js';
import type { CreateNotificationRecordInput } from '../../ports/notification.repository.js';

const notificationFieldsSchema = z.object({
  actorId: z.string().min(1),
  type: z.string().min(1),
  message: z.string(),
  action: z.string(),
  priority: z.string().nullable().optional(),
  projectId: z.string().nullable().optional(),
  ticketId: z.string().nullable().optional(),
  ticketTitle: z.string().nullable().optional(),
  docId: z.string().nullable().optional(),
  docName: z.string().nullable().optional(),
  boardId: z.string().nullable().optional(),
  metadata: z.record(z.string(), z.unknown()).nullable().optional(),
});

const listNotificationsInputSchema = z.object({
  userId: z.string().min(1),
  limit: z.number().int().min(1).max(200).optional(),
});

const createNotificationInputSchema = notificationFieldsSchema.extend({
  userId: z.string().min(1),
  id: z.string().min(1).optional(),
  read: z.boolean().optional(),
});

const createManyNotificationsInputSchema = z.object({
  commonData: notificationFieldsSchema,
  userIds: z.array(z.string().min(1)),
});

const markAsReadInputSchema = z.object({
  id: z.string().min(1),
});

const markAllAsReadInputSchema = z.object({
  userId: z.string().min(1),
});

export function createNotificationsPlugin(): LogyxPlugin {
  return {
    id: 'core.notifications',
    name: 'Logyx Notifications',
    version: '0.1.0',
    permissions: ['persistence:notifications', 'persistence:users', 'events'],
    setup(ctx): void {
      const { repos, events, ids, clock } = ctx.adapters;

      ctx.registerQuery<
        z.infer<typeof listNotificationsInputSchema>,
        NotificationWithActor[]
      >({
        name: 'notifications.list',
        inputSchema: listNotificationsInputSchema,
        handler: async (input, actor) => {
          if (!actor || input.userId !== actor.userId) {
            throw new UnauthorizedError('Unauthorized');
          }
          return repos.notifications.listByUser(input.userId, input.limit);
        },
      });

      ctx.registerCommand<
        z.infer<typeof createNotificationInputSchema>,
        NotificationWithActor
      >({
        name: 'notifications.create',
        inputSchema: createNotificationInputSchema,
        handler: async (input) => {
          const created = await repos.notifications.create({
            ...input,
            metadata: input.metadata ?? {},
          });
          await events.publish('onNotification', { onNotification: created });
          return created;
        },
      });

      ctx.registerCommand<
        z.infer<typeof createManyNotificationsInputSchema>,
        NotificationWithActor[]
      >({
        name: 'notifications.createMany',
        inputSchema: createManyNotificationsInputSchema,
        handler: async (input) => {
          if (input.userIds.length === 0) {
            return [];
          }
          const now = clock.now();
          const rows: CreateNotificationRecordInput[] = input.userIds.map(
            (userId) => ({
              id: ids.cuid(),
              ...input.commonData,
              userId,
              metadata: input.commonData.metadata ?? {},
              read: false,
              createdAt: now,
            }),
          );
          const created = await repos.notifications.createMany(rows);
          await Promise.all(
            created.map((notification) =>
              events.publish('onNotification', { onNotification: notification }),
            ),
          );
          return created;
        },
      });

      ctx.registerCommand<
        z.infer<typeof markAsReadInputSchema>,
        NotificationEntity | null
      >({
        name: 'notifications.markAsRead',
        inputSchema: markAsReadInputSchema,
        handler: async (input, actor) => {
          return repos.notifications.deleteByIdForUser(input.id, actor.userId);
        },
      });

      ctx.registerCommand<z.infer<typeof markAllAsReadInputSchema>, boolean>({
        name: 'notifications.markAllAsRead',
        inputSchema: markAllAsReadInputSchema,
        handler: async (input, actor) => {
          if (input.userId !== actor.userId) {
            throw new UnauthorizedError('Unauthorized');
          }
          await repos.notifications.deleteAllByUser(input.userId);
          return true;
        },
      });
    },
  };
}
