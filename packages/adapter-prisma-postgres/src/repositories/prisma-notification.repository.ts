import type {
  NotificationEntity,
  NotificationWithActor,
} from '@logyx/core/domain';
import type {
  CreateNotificationRecordInput,
  NotificationExistsQuery,
  NotificationRepository,
} from '@logyx/core/ports';
import {
  mapNotificationEntity,
  toCount,
  toNullableString,
  toString,
} from '../types/mappers.js';
import {
  createManyRows,
  deleteAndReturn,
  type Prisma8ClientLike,
  type Prisma8Row,
} from '../types/prisma8-client.js';

function resolveActorName(row: Prisma8Row | null | undefined): string {
  if (!row) {
    return 'Unknown';
  }
  const name = toNullableString(row.name);
  if (name) {
    return name;
  }
  const email = toNullableString(row.email);
  return email || 'Unknown';
}

function buildCreateNotificationPayload(
  input: CreateNotificationRecordInput,
  defaultCreatedAt: Date,
): Record<string, unknown> {
  return {
    id: input.id ?? globalThis.crypto.randomUUID(),
    userId: input.userId,
    actorId: input.actorId,
    _type: input.type,
    message: input.message,
    action: input.action,
    priority: input.priority ?? null,
    projectId: input.projectId ?? null,
    ticketId: input.ticketId ?? null,
    ticketTitle: input.ticketTitle ?? null,
    docId: input.docId ?? null,
    docName: input.docName ?? null,
    boardId: input.boardId ?? null,
    metadata: input.metadata ?? null,
    read: input.read ?? false,
    createdAt: (input.createdAt ?? defaultCreatedAt).toISOString(),
  };
}

async function loadActorNameMap(
  client: Prisma8ClientLike,
  actorIds: readonly string[],
): Promise<Map<string, string>> {
  const uniqueIds = Array.from(new Set(actorIds.filter((id) => id.length > 0)));
  const map = new Map<string, string>();
  if (uniqueIds.length === 0) {
    return map;
  }
  const rows =
    (await client.orm.public.User.where((u) => u.id.in(uniqueIds))
      .select('id', 'name', 'email')
      .all()) ?? [];
  for (const row of rows) {
    map.set(toString(row.id), resolveActorName(row));
  }
  return map;
}

async function attachActorNames(
  client: Prisma8ClientLike,
  entities: readonly NotificationEntity[],
): Promise<NotificationWithActor[]> {
  if (entities.length === 0) {
    return [];
  }
  const actorNames = await loadActorNameMap(
    client,
    entities.map((entity) => entity.actorId),
  );
  return entities.map((entity) => ({
    ...entity,
    actorName: actorNames.get(entity.actorId) ?? 'Unknown',
  }));
}

export function createPrismaNotificationRepository(
  client: Prisma8ClientLike,
): NotificationRepository {
  const notifications = (): Prisma8ClientLike['orm']['public']['Notification'] =>
    client.orm.public.Notification;

  return {
    async create(
      input: CreateNotificationRecordInput,
    ): Promise<NotificationWithActor> {
      const payload = buildCreateNotificationPayload(input, new Date());
      const row = await notifications().create(payload);
      const entity = mapNotificationEntity(row);
      const [withActor] = await attachActorNames(client, [entity]);
      return withActor!;
    },

    async createMany(
      inputs: CreateNotificationRecordInput[],
    ): Promise<NotificationWithActor[]> {
      if (inputs.length === 0) {
        return [];
      }
      const now = new Date();
      const payloads = inputs.map((input) =>
        buildCreateNotificationPayload(input, now),
      );
      const entities = await createManyRows(
        notifications(),
        payloads,
        mapNotificationEntity,
      );
      return attachActorNames(client, entities);
    },

    async listByUser(
      userId: string,
      limit = 50,
    ): Promise<NotificationWithActor[]> {
      if (limit <= 0) {
        return [];
      }
      const rows =
        (await notifications()
          .where((n) => n.userId.eq(userId))
          .orderBy((n) => n.createdAt.desc())
          .limit(limit)
          .all()) ?? [];
      return attachActorNames(client, rows.map(mapNotificationEntity));
    },

    async exists(query: NotificationExistsQuery): Promise<boolean> {
      let chain = notifications()
        .where((n) => n.actorId.eq(query.actorId))
        .where((n) => n._type.eq(query.type));
      if (query.docId) {
        chain = chain.where((n) => n.docId.eq(query.docId));
      }
      const row = await chain.select('id').first();
      return row !== null;
    },

    async deleteByIdForUser(
      id: string,
      userId: string,
    ): Promise<NotificationEntity | null> {
      const row = await deleteAndReturn(
        notifications()
          .where((n) => n.id.eq(id))
          .where((n) => n.userId.eq(userId)),
        notifications()
          .where((n) => n.id.eq(id))
          .where((n) => n.userId.eq(userId)),
      );
      return row ? mapNotificationEntity(row) : null;
    },

    async deleteAllByUser(userId: string): Promise<number> {
      const result = await notifications()
        .where((n) => n.userId.eq(userId))
        .deleteAll();
      return toCount(result);
    },
  };
}
