import type {
  SyncChangeEntity,
  SyncCursorEntity,
  SyncMutationOperation,
} from '@logyx/core/domain';
import type {
  AppendSyncChangeInput,
  ClockPort,
  IdGeneratorPort,
  SyncEntityLookupKey,
  SyncRepository,
  UpsertSyncCursorInput,
} from '@logyx/core/ports';
import type { SqliteExecutor } from '../executor/sqlite-executor.js';
import {
  buildPlaceholders,
  parseDate,
  parseNullableDate,
  toIso,
} from './row-mappers.js';

interface SyncChangeRow {
  id: string;
  workspaceId: string;
  seq: number;
  entityType: string;
  entityId: string;
  operation: SyncMutationOperation;
  payload: string;
  mutationId: string;
  deviceId: string | null;
  actorId: string;
  baseVersion: number | null;
  serverVersion: number;
  createdAt: string;
}

interface SyncCursorRow {
  id: string;
  workspaceId: string;
  deviceId: string;
  userId: string;
  lastSeq: number;
  lastPulledAt: string;
  lastPushedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

function parsePayloadRecord(value: string): Record<string, unknown> {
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

function mapSyncChangeRow(row: SyncChangeRow): SyncChangeEntity {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    seq: Number(row.seq),
    entityType: row.entityType,
    entityId: row.entityId,
    operation: row.operation,
    payload: parsePayloadRecord(row.payload),
    mutationId: row.mutationId,
    deviceId: row.deviceId,
    actorId: row.actorId,
    baseVersion: row.baseVersion === null ? null : Number(row.baseVersion),
    serverVersion: Number(row.serverVersion),
    createdAt: parseDate(row.createdAt),
  };
}

function mapSyncCursorRow(row: SyncCursorRow): SyncCursorEntity {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    deviceId: row.deviceId,
    userId: row.userId,
    lastSeq: Number(row.lastSeq),
    lastPulledAt: parseDate(row.lastPulledAt),
    lastPushedAt: parseNullableDate(row.lastPushedAt),
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
  };
}

async function queryLatestSeq(
  executor: SqliteExecutor,
  workspaceId: string,
): Promise<number> {
  const rows = await executor.query<{ seq: number }>(
    'SELECT COALESCE(MAX("seq"), 0) AS "seq" FROM "SyncChange" WHERE "workspaceId" = ?',
    [workspaceId],
  );
  return Number(rows[0]?.seq ?? 0);
}

async function queryChangeByMutationId(
  executor: SqliteExecutor,
  workspaceId: string,
  mutationId: string,
): Promise<SyncChangeEntity | null> {
  const rows = await executor.query<SyncChangeRow>(
    `SELECT * FROM "SyncChange"
     WHERE "workspaceId" = ? AND "mutationId" = ?
     LIMIT 1`,
    [workspaceId, mutationId],
  );
  return rows[0] ? mapSyncChangeRow(rows[0]) : null;
}

async function queryCursor(
  executor: SqliteExecutor,
  workspaceId: string,
  deviceId: string,
): Promise<SyncCursorEntity | null> {
  const rows = await executor.query<SyncCursorRow>(
    `SELECT * FROM "SyncCursor"
     WHERE "workspaceId" = ? AND "deviceId" = ?
     LIMIT 1`,
    [workspaceId, deviceId],
  );
  return rows[0] ? mapSyncCursorRow(rows[0]) : null;
}

async function insertSyncChange(
  tx: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
  input: AppendSyncChangeInput,
): Promise<SyncChangeEntity> {
  if (!input.skipDuplicateCheck) {
    const existing = await queryChangeByMutationId(
      tx,
      input.workspaceId,
      input.mutationId,
    );
    if (existing) {
      return existing;
    }
  }

  const id = ids.cuid();
  const seq =
    input.seq !== undefined
      ? input.seq
      : (await queryLatestSeq(tx, input.workspaceId)) + 1;
  const deviceId = input.deviceId ?? null;
  const baseVersion = input.baseVersion ?? null;
  const serverVersion = input.serverVersion ?? 1;
  const createdAt = input.createdAt ?? clock.now();

  await tx.execute(
    `INSERT INTO "SyncChange" (
       "id", "workspaceId", "seq", "entityType", "entityId", "operation",
       "payload", "mutationId", "deviceId", "actorId", "baseVersion",
       "serverVersion", "createdAt"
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
      toIso(createdAt),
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
}

async function writeSyncCursor(
  tx: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
  input: UpsertSyncCursorInput,
): Promise<SyncCursorEntity> {
  const existing = await queryCursor(tx, input.workspaceId, input.deviceId);
  const now = clock.now();
  const nowIso = toIso(now);

  if (existing) {
    const lastPulledAt = input.lastPulledAt ?? existing.lastPulledAt;
    const lastPushedAt =
      input.lastPushedAt !== undefined
        ? input.lastPushedAt
        : existing.lastPushedAt;
    await tx.execute(
      `UPDATE "SyncCursor"
       SET "userId" = ?, "lastSeq" = ?, "lastPulledAt" = ?, "lastPushedAt" = ?, "updatedAt" = ?
       WHERE "workspaceId" = ? AND "deviceId" = ?`,
      [
        input.userId,
        input.lastSeq,
        toIso(lastPulledAt),
        lastPushedAt ? toIso(lastPushedAt) : null,
        nowIso,
        input.workspaceId,
        input.deviceId,
      ],
    );
    return {
      ...existing,
      userId: input.userId,
      lastSeq: input.lastSeq,
      lastPulledAt,
      lastPushedAt,
      updatedAt: now,
    };
  }

  const id = ids.cuid();
  const lastPulledAt = input.lastPulledAt ?? now;
  const lastPushedAt = input.lastPushedAt ?? null;
  await tx.execute(
    `INSERT INTO "SyncCursor" (
       "id", "workspaceId", "deviceId", "userId", "lastSeq",
       "lastPulledAt", "lastPushedAt", "createdAt", "updatedAt"
     ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.workspaceId,
      input.deviceId,
      input.userId,
      input.lastSeq,
      toIso(lastPulledAt),
      lastPushedAt ? toIso(lastPushedAt) : null,
      nowIso,
      nowIso,
    ],
  );
  return {
    id,
    workspaceId: input.workspaceId,
    deviceId: input.deviceId,
    userId: input.userId,
    lastSeq: input.lastSeq,
    lastPulledAt,
    lastPushedAt,
    createdAt: now,
    updatedAt: now,
  };
}

export function createSqliteSyncRepository(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
  inTransaction = false,
): SyncRepository {
  const runWrite = <T>(fn: (tx: SqliteExecutor) => Promise<T>): Promise<T> =>
    inTransaction ? fn(executor) : executor.transaction(fn);

  return {
    getLatestSeq: (workspaceId: string): Promise<number> =>
      queryLatestSeq(executor, workspaceId),

    findChangeByMutationId: (
      workspaceId: string,
      mutationId: string,
    ): Promise<SyncChangeEntity | null> =>
      queryChangeByMutationId(executor, workspaceId, mutationId),

    async findChangesByMutationIds(
      workspaceId: string,
      mutationIds: readonly string[],
    ): Promise<Map<string, SyncChangeEntity>> {
      const uniqueIds = Array.from(new Set(mutationIds.filter((id) => id.length > 0)));
      const result = new Map<string, SyncChangeEntity>();
      if (uniqueIds.length === 0) {
        return result;
      }
      const rows = await executor.query<SyncChangeRow>(
        `SELECT * FROM "SyncChange"
         WHERE "workspaceId" = ? AND "mutationId" IN (${buildPlaceholders(uniqueIds.length)})`,
        [workspaceId, ...uniqueIds],
      );
      for (const row of rows) {
        const mapped = mapSyncChangeRow(row);
        result.set(mapped.mutationId, mapped);
      }
      return result;
    },

    async findLatestChangeForEntity(
      workspaceId: string,
      entityType: string,
      entityId: string,
    ): Promise<SyncChangeEntity | null> {
      const rows = await executor.query<SyncChangeRow>(
        `SELECT * FROM "SyncChange"
         WHERE "workspaceId" = ? AND "entityType" = ? AND "entityId" = ?
         ORDER BY "seq" DESC
         LIMIT 1`,
        [workspaceId, entityType, entityId],
      );
      return rows[0] ? mapSyncChangeRow(rows[0]) : null;
    },

    async findLatestChangesForEntities(
      workspaceId: string,
      entities: readonly SyncEntityLookupKey[],
    ): Promise<Map<string, SyncChangeEntity>> {
      const result = new Map<string, SyncChangeEntity>();
      const requestedKeys = new Set<string>();
      const uniqueEntityIds = new Set<string>();
      for (const entity of entities) {
        if (!entity.entityType || !entity.entityId) continue;
        requestedKeys.add(`${entity.entityType}:${entity.entityId}`);
        uniqueEntityIds.add(entity.entityId);
      }
      if (uniqueEntityIds.size === 0) {
        return result;
      }
      const idsList = Array.from(uniqueEntityIds);
      const rows = await executor.query<SyncChangeRow>(
        `SELECT * FROM "SyncChange"
         WHERE "workspaceId" = ? AND "entityId" IN (${buildPlaceholders(idsList.length)})
         ORDER BY "seq" DESC`,
        [workspaceId, ...idsList],
      );
      for (const row of rows) {
        const mapped = mapSyncChangeRow(row);
        const key = `${mapped.entityType}:${mapped.entityId}`;
        if (requestedKeys.has(key) && !result.has(key)) {
          result.set(key, mapped);
        }
      }
      return result;
    },

    appendChange: (input: AppendSyncChangeInput): Promise<SyncChangeEntity> =>
      runWrite((tx) => insertSyncChange(tx, clock, ids, input)),

    async listChangesSince(
      workspaceId: string,
      sinceSeq: number,
      limit = 200,
    ): Promise<SyncChangeEntity[]> {
      if (limit <= 0) {
        return [];
      }
      const rows = await executor.query<SyncChangeRow>(
        `SELECT * FROM "SyncChange"
         WHERE "workspaceId" = ? AND "seq" > ?
         ORDER BY "seq" ASC
         LIMIT ?`,
        [workspaceId, sinceSeq, limit],
      );
      return rows.map(mapSyncChangeRow);
    },

    getCursor: (
      workspaceId: string,
      deviceId: string,
    ): Promise<SyncCursorEntity | null> =>
      queryCursor(executor, workspaceId, deviceId),

    upsertCursor: (input: UpsertSyncCursorInput): Promise<SyncCursorEntity> =>
      runWrite((tx) => writeSyncCursor(tx, clock, ids, input)),

    async listCursorsByUser(userId: string): Promise<SyncCursorEntity[]> {
      const rows = await executor.query<SyncCursorRow>(
        `SELECT * FROM "SyncCursor"
         WHERE "userId" = ?
         ORDER BY "updatedAt" DESC, "rowid" DESC`,
        [userId],
      );
      return rows.map(mapSyncCursorRow);
    },
  };
}
