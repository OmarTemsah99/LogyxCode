import type { PluginRecordEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  IdGeneratorPort,
  ListPluginRecordKeysInput,
  ListPluginRecordsByWorkspaceOptions,
  PluginRecordKeyInput,
  PluginRecordRepository,
  UpsertPluginRecordInput,
} from '@logyx/core/ports';
import type { SqliteExecutor } from '../executor/sqlite-executor.js';
import { parseDate, parseNullableDate, toIso } from './row-mappers.js';

interface PluginRecordRow {
  id: string;
  workspaceId: string;
  pluginId: string;
  namespace: string;
  key: string;
  value: string;
  version: number;
  updatedAt: string;
  deletedAt: string | null;
}

function escapeLikePattern(prefix: string): string {
  return prefix
    .replaceAll('\\', '\\\\')
    .replaceAll('%', '\\%')
    .replaceAll('_', '\\_');
}

function safeParseJsonValue(value: string): unknown {
  try {
    return JSON.parse(value) as unknown;
  } catch {
    return null;
  }
}

function mapPluginRecordRow(row: PluginRecordRow): PluginRecordEntity {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    pluginId: row.pluginId,
    namespace: row.namespace,
    key: row.key,
    value: safeParseJsonValue(row.value),
    version: Number(row.version),
    updatedAt: parseDate(row.updatedAt),
    deletedAt: parseNullableDate(row.deletedAt),
  };
}

export function createSqlitePluginRecordRepository(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): PluginRecordRepository {
  return {
    async get(
      input: PluginRecordKeyInput,
    ): Promise<PluginRecordEntity | null> {
      const rows = await executor.query<PluginRecordRow>(
        `SELECT * FROM "PluginRecord"
         WHERE "workspaceId" = ? AND "pluginId" = ? AND "namespace" = ? AND "key" = ?
           AND "deletedAt" IS NULL
         LIMIT 1`,
        [input.workspaceId, input.pluginId, input.namespace, input.key],
      );
      return rows[0] ? mapPluginRecordRow(rows[0]) : null;
    },

    async upsert(input: UpsertPluginRecordInput): Promise<PluginRecordEntity> {
      const id = ids.cuid();
      const updatedAt = toIso(input.updatedAt ?? clock.now());
      const serialized = JSON.stringify(input.value ?? null);

      await executor.execute(
        `INSERT INTO "PluginRecord" (
           "id", "workspaceId", "pluginId", "namespace", "key",
           "value", "version", "updatedAt", "deletedAt"
         ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, NULL)
         ON CONFLICT ("workspaceId", "pluginId", "namespace", "key")
         DO UPDATE SET
           "value" = excluded."value",
           "version" = "PluginRecord"."version" + 1,
           "updatedAt" = excluded."updatedAt",
           "deletedAt" = NULL`,
        [
          id,
          input.workspaceId,
          input.pluginId,
          input.namespace,
          input.key,
          serialized,
          updatedAt,
        ],
      );

      const rows = await executor.query<PluginRecordRow>(
        `SELECT * FROM "PluginRecord"
         WHERE "workspaceId" = ? AND "pluginId" = ? AND "namespace" = ? AND "key" = ?
         LIMIT 1`,
        [input.workspaceId, input.pluginId, input.namespace, input.key],
      );
      if (!rows[0]) {
        throw new Error(
          `Failed to reload PluginRecord ${input.pluginId}/${input.namespace}/${input.key}`,
        );
      }
      return mapPluginRecordRow(rows[0]);
    },

    async softDelete(
      input: PluginRecordKeyInput,
      deletedAt?: Date,
    ): Promise<boolean> {
      const timestamp = toIso(deletedAt ?? clock.now());
      const result = await executor.execute(
        `UPDATE "PluginRecord"
         SET "version" = "version" + 1, "updatedAt" = ?, "deletedAt" = ?
         WHERE "workspaceId" = ? AND "pluginId" = ? AND "namespace" = ? AND "key" = ?
           AND "deletedAt" IS NULL`,
        [
          timestamp,
          timestamp,
          input.workspaceId,
          input.pluginId,
          input.namespace,
          input.key,
        ],
      );
      return result.changes > 0;
    },

    async listKeys(input: ListPluginRecordKeysInput): Promise<string[]> {
      if (!input.prefix) {
        const rows = await executor.query<{ key: string }>(
          `SELECT "key" FROM "PluginRecord"
           WHERE "workspaceId" = ? AND "pluginId" = ? AND "namespace" = ?
             AND "deletedAt" IS NULL
           ORDER BY "key" ASC`,
          [input.workspaceId, input.pluginId, input.namespace],
        );
        return rows.map((row) => row.key);
      }

      const pattern = `${escapeLikePattern(input.prefix)}%`;
      const rows = await executor.query<{ key: string }>(
        `SELECT "key" FROM "PluginRecord"
         WHERE "workspaceId" = ? AND "pluginId" = ? AND "namespace" = ?
           AND "deletedAt" IS NULL AND "key" LIKE ? ESCAPE '\\'
         ORDER BY "key" ASC`,
        [input.workspaceId, input.pluginId, input.namespace, pattern],
      );
      return rows.map((row) => row.key);
    },

    async listByWorkspace(
      workspaceId: string,
      options?: ListPluginRecordsByWorkspaceOptions,
    ): Promise<PluginRecordEntity[]> {
      const deletedFilter = options?.includeDeleted
        ? ''
        : ' AND "deletedAt" IS NULL';
      const rows = await executor.query<PluginRecordRow>(
        `SELECT * FROM "PluginRecord"
         WHERE "workspaceId" = ?${deletedFilter}
         ORDER BY "pluginId" ASC, "namespace" ASC, "key" ASC`,
        [workspaceId],
      );
      return rows.map(mapPluginRecordRow);
    },

    async hardDeleteByWorkspace(workspaceId: string): Promise<number> {
      const result = await executor.execute(
        'DELETE FROM "PluginRecord" WHERE "workspaceId" = ?',
        [workspaceId],
      );
      return result.changes;
    },
  };
}
