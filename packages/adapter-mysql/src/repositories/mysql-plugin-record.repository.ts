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
import type { MysqlExecutor, MysqlParam } from '../executor/mysql-executor.js';
import {
  escapeLikeSubstring,
  mapPluginRecordRow,
  mysqlDateTimeSelect,
  toMysqlDateTime,
  type PluginRecordRow,
} from './row-mappers.js';

const PLUGIN_RECORD_COLUMNS = `
  \`id\`, \`workspaceId\`, \`pluginId\`, \`namespace\`, \`key\`,
  \`value\`, \`version\`,
  ${mysqlDateTimeSelect('`updatedAt`', 'updatedAt')},
  ${mysqlDateTimeSelect('`deletedAt`', 'deletedAt')}
`;

async function queryPluginRecord(
  executor: MysqlExecutor,
  input: PluginRecordKeyInput,
  includeDeleted: boolean,
): Promise<PluginRecordEntity | null> {
  const deletedClause = includeDeleted ? '' : ' AND `deletedAt` IS NULL';
  const rows = await executor.query<PluginRecordRow>(
    `SELECT ${PLUGIN_RECORD_COLUMNS}
     FROM \`PluginRecord\`
     WHERE \`workspaceId\` = ? AND \`pluginId\` = ? AND \`namespace\` = ? AND \`key\` = ?${deletedClause}
     LIMIT 1`,
    [input.workspaceId, input.pluginId, input.namespace, input.key],
  );
  return rows[0] ? mapPluginRecordRow(rows[0]) : null;
}

function serializePluginValue(value: unknown): string {
  return JSON.stringify(value === undefined ? null : value);
}

export function createMysqlPluginRecordRepository(
  executor: MysqlExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): PluginRecordRepository {
  return {
    get: (input: PluginRecordKeyInput): Promise<PluginRecordEntity | null> =>
      queryPluginRecord(executor, input, false),

    async upsert(input: UpsertPluginRecordInput): Promise<PluginRecordEntity> {
      const updatedAt = toMysqlDateTime(input.updatedAt ?? clock.now());
      await executor.execute(
        `INSERT INTO \`PluginRecord\` (
           \`id\`, \`workspaceId\`, \`pluginId\`, \`namespace\`, \`key\`,
           \`value\`, \`version\`, \`updatedAt\`, \`deletedAt\`
         ) VALUES (?, ?, ?, ?, ?, ?, 1, ?, NULL) AS new_row
         ON DUPLICATE KEY UPDATE
           \`value\` = new_row.\`value\`,
           \`version\` = \`PluginRecord\`.\`version\` + 1,
           \`updatedAt\` = new_row.\`updatedAt\`,
           \`deletedAt\` = NULL`,
        [
          ids.cuid(),
          input.workspaceId,
          input.pluginId,
          input.namespace,
          input.key,
          serializePluginValue(input.value),
          updatedAt,
        ],
      );

      const saved = await queryPluginRecord(executor, input, true);
      if (!saved) {
        throw new Error(
          `PluginRecord (${input.workspaceId}, ${input.pluginId}, ${input.namespace}, ${input.key}) not found after upsert`,
        );
      }
      return saved;
    },

    async softDelete(
      input: PluginRecordKeyInput,
      deletedAt?: Date,
    ): Promise<boolean> {
      const ts = toMysqlDateTime(deletedAt ?? clock.now());
      const result = await executor.execute(
        `UPDATE \`PluginRecord\`
         SET \`deletedAt\` = ?, \`updatedAt\` = ?, \`version\` = \`version\` + 1
         WHERE \`workspaceId\` = ? AND \`pluginId\` = ? AND \`namespace\` = ? AND \`key\` = ?
           AND \`deletedAt\` IS NULL`,
        [ts, ts, input.workspaceId, input.pluginId, input.namespace, input.key],
      );
      return result.changes > 0;
    },

    async listKeys(input: ListPluginRecordKeysInput): Promise<string[]> {
      const params: MysqlParam[] = [
        input.workspaceId,
        input.pluginId,
        input.namespace,
      ];
      let prefixClause = '';
      if (input.prefix) {
        prefixClause = " AND `key` LIKE ? ESCAPE '|'";
        params.push(`${escapeLikeSubstring(input.prefix)}%`);
      }
      const rows = await executor.query<{ key: string }>(
        `SELECT \`key\`
         FROM \`PluginRecord\`
         WHERE \`workspaceId\` = ? AND \`pluginId\` = ? AND \`namespace\` = ?
           AND \`deletedAt\` IS NULL${prefixClause}
         ORDER BY \`key\` ASC`,
        params,
      );
      return rows.map((row) => row.key);
    },

    async listByWorkspace(
      workspaceId: string,
      options?: ListPluginRecordsByWorkspaceOptions,
    ): Promise<PluginRecordEntity[]> {
      const deletedClause = options?.includeDeleted ? '' : ' AND `deletedAt` IS NULL';
      const rows = await executor.query<PluginRecordRow>(
        `SELECT ${PLUGIN_RECORD_COLUMNS}
         FROM \`PluginRecord\`
         WHERE \`workspaceId\` = ?${deletedClause}
         ORDER BY \`pluginId\` ASC, \`namespace\` ASC, \`key\` ASC`,
        [workspaceId],
      );
      return rows.map(mapPluginRecordRow);
    },

    async hardDeleteByWorkspace(workspaceId: string): Promise<number> {
      const result = await executor.execute(
        'DELETE FROM `PluginRecord` WHERE `workspaceId` = ?',
        [workspaceId],
      );
      return result.changes;
    },
  };
}
