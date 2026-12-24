import type {
  NotificationEntity,
  NotificationWithActor,
} from '@logyx/core/domain';
import type {
  ClockPort,
  CreateNotificationRecordInput,
  IdGeneratorPort,
  NotificationExistsQuery,
  NotificationRepository,
} from '@logyx/core/ports';
import type { SqliteExecutor, SqliteParam } from '../executor/sqlite-executor.js';
import {
  buildPlaceholders,
  fromBool,
  parseDate,
  toBool,
  toIso,
} from './row-mappers.js';

interface NotificationRow {
  id: string;
  userId: string;
  actorId: string;
  type: string;
  projectId: string | null;
  ticketId: string | null;
  docId: string | null;
  boardId: string | null;
  message: string;
  action: string;
  priority: string | null;
  metadata: string | null;
  read: number;
  createdAt: string;
  docName: string | null;
  ticketTitle: string | null;
}

interface NotificationWithActorRow extends NotificationRow {
  actor_name: string | null;
  actor_email: string | null;
}

const NOTIFICATION_COLUMNS = `
  n."id", n."userId", n."actorId", n."type", n."projectId", n."ticketId",
  n."docId", n."boardId", n."message", n."action", n."priority",
  n."metadata", n."read", n."createdAt", n."docName", n."ticketTitle"
`;

function parseMetadata(value: string | null | undefined): Record<string, unknown> {
  if (!value) {
    return {};
  }
  try {
    const parsed = JSON.parse(value) as unknown;
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
    return {};
  } catch {
    return {};
  }
}

function resolveActorName(
  name: string | null | undefined,
  email: string | null | undefined,
): string {
  return name || email || 'Unknown';
}

function mapNotificationRow(row: NotificationRow): NotificationEntity {
  return {
    id: row.id,
    userId: row.userId,
    actorId: row.actorId,
    type: row.type,
    message: row.message,
    action: row.action,
    priority: row.priority,
    projectId: row.projectId,
    ticketId: row.ticketId,
    ticketTitle: row.ticketTitle,
    docId: row.docId,
    docName: row.docName,
    boardId: row.boardId,
    metadata: parseMetadata(row.metadata),
    read: toBool(Number(row.read)),
    createdAt: parseDate(row.createdAt),
  };
}

function mapNotificationWithActorRow(
  row: NotificationWithActorRow,
): NotificationWithActor {
  return {
    ...mapNotificationRow(row),
    actorName: resolveActorName(row.actor_name, row.actor_email),
  };
}

async function loadActorNames(
  executor: SqliteExecutor,
  actorIds: string[],
): Promise<Map<string, string>> {
  const uniqueIds = Array.from(new Set(actorIds));
  const actorMap = new Map<string, string>();
  if (uniqueIds.length === 0) {
    return actorMap;
  }
  const rows = await executor.query<{
    id: string;
    name: string | null;
    email: string | null;
  }>(
    `SELECT "id", "name", "email"
     FROM "User"
     WHERE "id" IN (${buildPlaceholders(uniqueIds.length)})`,
    uniqueIds,
  );
  for (const row of rows) {
    actorMap.set(row.id, resolveActorName(row.name, row.email));
  }
  return actorMap;
}

async function insertNotification(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
  input: CreateNotificationRecordInput,
): Promise<NotificationEntity> {
  const id = input.id ?? ids.cuid();
  const createdAt = input.createdAt ?? clock.now();
  const metadata = input.metadata ? { ...input.metadata } : {};
  const read = input.read ?? false;
  const projectId = input.projectId ?? null;
  const ticketId = input.ticketId ?? null;
  const ticketTitle = input.ticketTitle ?? null;
  const docId = input.docId ?? null;
  const docName = input.docName ?? null;
  const boardId = input.boardId ?? null;
  const priority = input.priority ?? null;

  await executor.execute(
    `INSERT INTO "Notification" (
       "id", "userId", "actorId", "type", "projectId", "ticketId",
       "docId", "boardId", "message", "action", "priority",
       "metadata", "read", "createdAt", "docName", "ticketTitle"
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.userId,
      input.actorId,
      input.type,
      projectId,
      ticketId,
      docId,
      boardId,
      input.message,
      input.action,
      priority,
      JSON.stringify(metadata),
      fromBool(read),
      toIso(createdAt),
      docName,
      ticketTitle,
    ],
  );

  return {
    id,
    userId: input.userId,
    actorId: input.actorId,
    type: input.type,
    message: input.message,
    action: input.action,
    priority,
    projectId,
    ticketId,
    ticketTitle,
    docId,
    docName,
    boardId,
    metadata,
    read,
    createdAt,
  };
}

export function createSqliteNotificationRepository(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): NotificationRepository {
  return {
    async create(
      input: CreateNotificationRecordInput,
    ): Promise<NotificationWithActor> {
      const entity = await insertNotification(executor, clock, ids, input);
      const actorNames = await loadActorNames(executor, [entity.actorId]);
      return {
        ...entity,
        actorName: actorNames.get(entity.actorId) ?? 'Unknown',
      };
    },

    async createMany(
      inputs: CreateNotificationRecordInput[],
    ): Promise<NotificationWithActor[]> {
      if (inputs.length === 0) {
        return [];
      }
      return executor.transaction(async (tx) => {
        const entities: NotificationEntity[] = [];
        for (const input of inputs) {
          entities.push(await insertNotification(tx, clock, ids, input));
        }
        const actorNames = await loadActorNames(
          tx,
          entities.map((entity) => entity.actorId),
        );
        return entities.map((entity) => ({
          ...entity,
          actorName: actorNames.get(entity.actorId) ?? 'Unknown',
        }));
      });
    },

    async listByUser(
      userId: string,
      limit = 50,
    ): Promise<NotificationWithActor[]> {
      if (limit <= 0) {
        return [];
      }
      const rows = await executor.query<NotificationWithActorRow>(
        `SELECT ${NOTIFICATION_COLUMNS}, a."name" AS "actor_name", a."email" AS "actor_email"
         FROM "Notification" n
         LEFT JOIN "User" a ON a."id" = n."actorId"
         WHERE n."userId" = ?
         ORDER BY n."createdAt" DESC, n."rowid" DESC
         LIMIT ?`,
        [userId, limit],
      );
      return rows.map(mapNotificationWithActorRow);
    },

    async exists(query: NotificationExistsQuery): Promise<boolean> {
      const params: SqliteParam[] = [query.actorId, query.type];
      let whereClause = '"actorId" = ? AND "type" = ?';
      if (query.docId) {
        whereClause += ' AND "docId" = ?';
        params.push(query.docId);
      }
      const rows = await executor.query<{ found: number }>(
        `SELECT 1 AS "found" FROM "Notification" WHERE ${whereClause} LIMIT 1`,
        params,
      );
      return rows.length > 0;
    },

    async deleteByIdForUser(
      id: string,
      userId: string,
    ): Promise<NotificationEntity | null> {
      return executor.transaction(async (tx) => {
        const rows = await tx.query<NotificationRow>(
          `SELECT ${NOTIFICATION_COLUMNS}
           FROM "Notification" n
           WHERE n."id" = ? AND n."userId" = ?
           LIMIT 1`,
          [id, userId],
        );
        const existing = rows[0];
        if (!existing) {
          return null;
        }
        const result = await tx.execute(
          'DELETE FROM "Notification" WHERE "id" = ? AND "userId" = ?',
          [id, userId],
        );
        return result.changes > 0 ? mapNotificationRow(existing) : null;
      });
    },

    async deleteAllByUser(userId: string): Promise<number> {
      const result = await executor.execute(
        'DELETE FROM "Notification" WHERE "userId" = ?',
        [userId],
      );
      return result.changes;
    },
  };
}
