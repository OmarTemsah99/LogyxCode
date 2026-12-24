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
import type { MysqlExecutor, MysqlParam } from '../executor/mysql-executor.js';
import {
  buildPaginationClause,
  buildPlaceholders,
  fromBool,
  mapNotificationRow,
  mapNotificationWithActorRow,
  mysqlDateTimeSelect,
  orderEntitiesByIds,
  stringifyJson,
  toMysqlDateTime,
  type NotificationRow,
  type NotificationWithActorRow,
} from './row-mappers.js';

const DEFAULT_LIST_LIMIT = 50;

const NOTIFICATION_COLUMNS = `
  n.\`id\`, n.\`userId\`, n.\`actorId\`, n.\`type\`,
  n.\`projectId\`, n.\`ticketId\`, n.\`docId\`, n.\`boardId\`,
  n.\`message\`, n.\`action\`, n.\`priority\`, n.\`metadata\`,
  n.\`read\`, ${mysqlDateTimeSelect('n.`createdAt`', 'createdAt')},
  n.\`docName\`, n.\`ticketTitle\`
`;

const NOTIFICATION_WITH_ACTOR_COLUMNS = `
  ${NOTIFICATION_COLUMNS},
  actor.\`name\` AS \`actor_name\`,
  actor.\`email\` AS \`actor_email\`
`;

async function insertNotificationRow(
  executor: MysqlExecutor,
  id: string,
  input: CreateNotificationRecordInput,
  createdAt: Date,
): Promise<void> {
  await executor.execute(
    `INSERT INTO \`Notification\` (
       \`id\`, \`userId\`, \`actorId\`, \`type\`,
       \`projectId\`, \`ticketId\`, \`docId\`, \`boardId\`,
       \`message\`, \`action\`, \`priority\`, \`metadata\`,
       \`read\`, \`createdAt\`, \`docName\`, \`ticketTitle\`
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.userId,
      input.actorId,
      input.type,
      input.projectId ?? null,
      input.ticketId ?? null,
      input.docId ?? null,
      input.boardId ?? null,
      input.message,
      input.action,
      input.priority ?? null,
      stringifyJson(input.metadata ?? null),
      fromBool(input.read ?? false),
      toMysqlDateTime(createdAt),
      input.docName ?? null,
      input.ticketTitle ?? null,
    ],
  );
}

async function loadNotificationsByIds(
  executor: MysqlExecutor,
  targetIds: readonly string[],
): Promise<NotificationWithActor[]> {
  if (targetIds.length === 0) {
    return [];
  }
  const rows = await executor.query<NotificationWithActorRow>(
    `SELECT ${NOTIFICATION_WITH_ACTOR_COLUMNS}
     FROM \`Notification\` n
     LEFT JOIN \`User\` actor ON actor.\`id\` = n.\`actorId\`
     WHERE n.\`id\` IN (${buildPlaceholders(targetIds.length)})`,
    targetIds,
  );
  return orderEntitiesByIds(rows.map(mapNotificationWithActorRow), targetIds);
}

export function createMysqlNotificationRepository(
  executor: MysqlExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): NotificationRepository {
  return {
    async create(input: CreateNotificationRecordInput): Promise<NotificationWithActor> {
      const id = input.id ?? ids.cuid();
      await insertNotificationRow(executor, id, input, input.createdAt ?? clock.now());
      const [created] = await loadNotificationsByIds(executor, [id]);
      if (!created) {
        throw new Error(`Notification ${id} not found after insert`);
      }
      return created;
    },

    async createMany(
      inputs: CreateNotificationRecordInput[],
    ): Promise<NotificationWithActor[]> {
      if (inputs.length === 0) {
        return [];
      }
      const defaultNow = clock.now();
      const createdIds = inputs.map((input) => input.id ?? ids.cuid());
      await executor.transaction(async (tx) => {
        for (let i = 0; i < inputs.length; i += 1) {
          const input = inputs[i];
          const id = createdIds[i];
          if (input && id) {
            await insertNotificationRow(tx, id, input, input.createdAt ?? defaultNow);
          }
        }
      });
      return loadNotificationsByIds(executor, createdIds);
    },

    async listByUser(
      userId: string,
      limit = DEFAULT_LIST_LIMIT,
    ): Promise<NotificationWithActor[]> {
      const safeLimit = Number.isFinite(limit)
        ? Math.max(0, Math.floor(limit))
        : DEFAULT_LIST_LIMIT;
      if (safeLimit === 0) {
        return [];
      }
      const rows = await executor.query<NotificationWithActorRow>(
        `SELECT ${NOTIFICATION_WITH_ACTOR_COLUMNS}
         FROM \`Notification\` n
         LEFT JOIN \`User\` actor ON actor.\`id\` = n.\`actorId\`
         WHERE n.\`userId\` = ?
         ORDER BY n.\`createdAt\` DESC, n.\`id\` DESC${buildPaginationClause(undefined, safeLimit)}`,
        [userId],
      );
      return rows.map(mapNotificationWithActorRow);
    },

    async exists(query: NotificationExistsQuery): Promise<boolean> {
      const params: MysqlParam[] = [query.actorId, query.type];
      let where = 'n.`actorId` = ? AND n.`type` = ?';
      if (query.docId) {
        where += ' AND n.`docId` = ?';
        params.push(query.docId);
      }
      const rows = await executor.query<{ ok: number }>(
        `SELECT 1 AS \`ok\` FROM \`Notification\` n WHERE ${where} LIMIT 1`,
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
           FROM \`Notification\` n
           WHERE n.\`id\` = ? AND n.\`userId\` = ?
           LIMIT 1
           FOR UPDATE`,
          [id, userId],
        );
        const existing = rows[0];
        if (!existing) {
          return null;
        }
        await tx.execute(
          'DELETE FROM `Notification` WHERE `id` = ? AND `userId` = ?',
          [id, userId],
        );
        return mapNotificationRow(existing);
      });
    },

    async deleteAllByUser(userId: string): Promise<number> {
      const result = await executor.execute(
        'DELETE FROM `Notification` WHERE `userId` = ?',
        [userId],
      );
      return result.changes;
    },
  };
}
