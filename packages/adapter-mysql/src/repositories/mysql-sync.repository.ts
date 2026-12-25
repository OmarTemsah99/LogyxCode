import type { SyncChangeEntity, SyncCursorEntity } from '@logyx/core/domain';
import type {
  AppendSyncChangeInput,
  ClockPort,
  IdGeneratorPort,
  SyncRepository,
  UpsertSyncCursorInput,
} from '@logyx/core/ports';
import type { MysqlExecutor } from '../executor/mysql-executor.js';
import {
  mapSyncChangeRow,
  mapSyncCursorRow,
  mysqlDateTimeSelect,
  toMysqlDateTime,
  toNullableMysqlDateTime,
  type SyncChangeRow,
  type SyncCursorRow,
} from './row-mappers.js';

const DEFAULT_LIST_LIMIT = 200;

const SYNC_CHANGE_COLUMNS = `
  \`id\`, \`workspaceId\`, \`seq\`, \`entityType\`, \`entityId\`,
  \`operation\`, \`payload\`, \`mutationId\`, \`deviceId\`, \`actorId\`,
  \`baseVersion\`, \`serverVersion\`,
  ${mysqlDateTimeSelect('`createdAt`', 'createdAt')}
`;

const SYNC_CURSOR_COLUMNS = `
  \`id\`, \`workspaceId\`, \`deviceId\`, \`userId\`, \`lastSeq\`,
  ${mysqlDateTimeSelect('`lastPulledAt`', 'lastPulledAt')},
  ${mysqlDateTimeSelect('`lastPushedAt`', 'lastPushedAt')},
  ${mysqlDateTimeSelect('`createdAt`', 'createdAt')},
  ${mysqlDateTimeSelect('`updatedAt`', 'updatedAt')}
`;

async function queryLatestSeq(
  executor: MysqlExecutor,
  workspaceId: string,
): Promise<number> {
  const rows = await executor.query<{ latestSeq: number | string }>(
    'SELECT COALESCE(MAX(`seq`), 0) AS `latestSeq` FROM `SyncChange` WHERE `workspaceId` = ?',
    [workspaceId],
  );
  return Number(rows[0]?.latestSeq ?? 0);
}

async function queryChangeByMutationId(
  executor: MysqlExecutor,
  workspaceId: string,
  mutationId: string,
): Promise<SyncChangeEntity | null> {
  const rows = await executor.query<SyncChangeRow>(
    `SELECT ${SYNC_CHANGE_COLUMNS}
     FROM \`SyncChange\`
     WHERE \`workspaceId\` = ? AND \`mutationId\` = ?
     LIMIT 1`,
    [workspaceId, mutationId],
  );
  return rows[0] ? mapSyncChangeRow(rows[0]) : null;
}

async function queryCursor(
  executor: MysqlExecutor,
  workspaceId: string,
  deviceId: string,
): Promise<SyncCursorEntity | null> {
  const rows = await executor.query<SyncCursorRow>(
    `SELECT ${SYNC_CURSOR_COLUMNS}
     FROM \`SyncCursor\`
     WHERE \`workspaceId\` = ? AND \`deviceId\` = ?
     LIMIT 1`,
    [workspaceId, deviceId],
  );
  return rows[0] ? mapSyncCursorRow(rows[0]) : null;
}

function buildUpsertCursorUpdateClause(input: UpsertSyncCursorInput): string {
  const updates = [
    '`userId` = new_row.`userId`',
    '`lastSeq` = new_row.`lastSeq`',
    '`updatedAt` = new_row.`updatedAt`',
  ];
  if (input.lastPulledAt !== undefined) {
    updates.push('`lastPulledAt` = new_row.`lastPulledAt`');
  }
  if (input.lastPushedAt !== undefined) {
    updates.push('`lastPushedAt` = new_row.`lastPushedAt`');
  }
  return updates.join(', ');
}

function sanitizeLimit(limit: number): number {
  return Number.isFinite(limit) ? Math.max(0, Math.floor(limit)) : DEFAULT_LIST_LIMIT;
}

export function createMysqlSyncRepository(
  executor: MysqlExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): SyncRepository {
  return {
    getLatestSeq: (workspaceId: string): Promise<number> =>
      queryLatestSeq(executor, workspaceId),

    findChangeByMutationId: (
      workspaceId: string,
      mutationId: string,
    ): Promise<SyncChangeEntity | null> =>
      queryChangeByMutationId(executor, workspaceId, mutationId),

    async findLatestChangeForEntity(
      workspaceId: string,
      entityType: string,
      entityId: string,
    ): Promise<SyncChangeEntity | null> {
      const rows = await executor.query<SyncChangeRow>(
        `SELECT ${SYNC_CHANGE_COLUMNS}
         FROM \`SyncChange\`
         WHERE \`workspaceId\` = ? AND \`entityType\` = ? AND \`entityId\` = ?
         ORDER BY \`seq\` DESC
         LIMIT 1`,
        [workspaceId, entityType, entityId],
      );
      return rows[0] ? mapSyncChangeRow(rows[0]) : null;
    },

    async appendChange(input: AppendSyncChangeInput): Promise<SyncChangeEntity> {
      return executor.transaction(async (tx) => {
        // Lock workspace row first to serialize per-workspace seq assignment without gap-lock races.
        await tx.query<{ id: string }>(
          'SELECT `id` FROM `Organization` WHERE `id` = ? LIMIT 1 FOR UPDATE',
          [input.workspaceId],
        );
        const existing = await queryChangeByMutationId(
          tx,
          input.workspaceId,
          input.mutationId,
        );
        if (existing) {
          return existing;
        }

        const seq = (await queryLatestSeq(tx, input.workspaceId)) + 1;
        const id = ids.cuid();
        const createdAt = new Date((input.createdAt ?? clock.now()).getTime());
        const deviceId = input.deviceId ?? null;
        const baseVersion = input.baseVersion ?? null;
        const serverVersion = input.serverVersion ?? 1;

        await tx.execute(
          `INSERT INTO \`SyncChange\` (
             \`id\`, \`workspaceId\`, \`seq\`, \`entityType\`, \`entityId\`,
             \`operation\`, \`payload\`, \`mutationId\`, \`deviceId\`, \`actorId\`,
             \`baseVersion\`, \`serverVersion\`, \`createdAt\`
           ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          [
            id,
            input.workspaceId,
            seq,
            input.entityType,
            input.entityId,
            input.operation,
            JSON.stringify(input.payload),
            input.mutationId,
            deviceId,
            input.actorId,
            baseVersion,
            serverVersion,
            toMysqlDateTime(createdAt),
          ],
        );

        return {
          id,
          workspaceId: input.workspaceId,
          seq,
          entityType: input.entityType,
          entityId: input.entityId,
          operation: input.operation,
          payload: { ...input.payload },
          mutationId: input.mutationId,
          deviceId,
          actorId: input.actorId,
          baseVersion,
          serverVersion,
          createdAt,
        };
      });
    },

    async listChangesSince(
      workspaceId: string,
      sinceSeq: number,
      limit = DEFAULT_LIST_LIMIT,
    ): Promise<SyncChangeEntity[]> {
      const safeLimit = sanitizeLimit(limit);
      if (safeLimit === 0) {
        return [];
      }
      const rows = await executor.query<SyncChangeRow>(
        `SELECT ${SYNC_CHANGE_COLUMNS}
         FROM \`SyncChange\`
         WHERE \`workspaceId\` = ? AND \`seq\` > ?
         ORDER BY \`seq\` ASC
         LIMIT ?`,
        [workspaceId, sinceSeq, safeLimit],
      );
      return rows.map(mapSyncChangeRow);
    },

    getCursor: (
      workspaceId: string,
      deviceId: string,
    ): Promise<SyncCursorEntity | null> =>
      queryCursor(executor, workspaceId, deviceId),

    async upsertCursor(input: UpsertSyncCursorInput): Promise<SyncCursorEntity> {
      const now = clock.now();
      const nowStr = toMysqlDateTime(now);
      const pulledAtStr = toMysqlDateTime(input.lastPulledAt ?? now);
      const pushedAtStr = toNullableMysqlDateTime(input.lastPushedAt);
      const updateClause = buildUpsertCursorUpdateClause(input);

      await executor.execute(
        `INSERT INTO \`SyncCursor\` (
           \`id\`, \`workspaceId\`, \`deviceId\`, \`userId\`, \`lastSeq\`,
           \`lastPulledAt\`, \`lastPushedAt\`, \`createdAt\`, \`updatedAt\`
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?) AS new_row
         ON DUPLICATE KEY UPDATE ${updateClause}`,
        [
          ids.cuid(),
          input.workspaceId,
          input.deviceId,
          input.userId,
          input.lastSeq,
          pulledAtStr,
          pushedAtStr,
          nowStr,
          nowStr,
        ],
      );

      const saved = await queryCursor(executor, input.workspaceId, input.deviceId);
      if (!saved) {
        throw new Error(
          `SyncCursor (${input.workspaceId}, ${input.deviceId}) not found after upsert`,
        );
      }
      return saved;
    },

    async listCursorsByUser(userId: string): Promise<SyncCursorEntity[]> {
      const rows = await executor.query<SyncCursorRow>(
        `SELECT ${SYNC_CURSOR_COLUMNS}
         FROM \`SyncCursor\`
         WHERE \`userId\` = ?
         ORDER BY \`updatedAt\` DESC, \`id\` ASC`,
        [userId],
      );
      return rows.map(mapSyncCursorRow);
    },
  };
}
