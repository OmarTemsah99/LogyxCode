import type {
  ClockPort,
  PluginStoragePort,
  PluginStorageScope,
} from '@logyx/core/ports';
import type { MysqlExecutor } from '../executor/mysql-executor.js';
import { parseJson, toIso } from './row-mappers.js';

function escapeLikePattern(prefix: string): string {
  return prefix
    .replaceAll('|', '||')
    .replaceAll('%', '|%')
    .replaceAll('_', '|_');
}

export class MysqlPluginStorageAdapter implements PluginStoragePort {
  constructor(
    private readonly executor: MysqlExecutor,
    private readonly clock: ClockPort = { now: () => new Date() },
  ) {}

  public async get<T = unknown>(
    scope: PluginStorageScope,
    key: string,
  ): Promise<T | null> {
    const rows = await this.executor.query<{ value: unknown }>(
      `SELECT \`value\` FROM \`plugin_records\`
       WHERE \`workspaceId\` = ? AND \`pluginId\` = ? AND \`namespace\` = ? AND \`key\` = ?
       LIMIT 1`,
      [scope.workspaceId, scope.pluginId, scope.namespace, key],
    );
    const first = rows[0];
    if (!first) {
      return null;
    }
    return parseJson(first.value) as T;
  }

  public async set<T = unknown>(
    scope: PluginStorageScope,
    key: string,
    value: T,
  ): Promise<void> {
    const serialized = JSON.stringify(value);
    await this.executor.execute(
      `INSERT INTO \`plugin_records\` (
         \`workspaceId\`, \`pluginId\`, \`namespace\`, \`key\`, \`value\`, \`updatedAt\`
       ) VALUES (?, ?, ?, ?, ?, ?) AS new_row
       ON DUPLICATE KEY UPDATE
         \`value\` = new_row.\`value\`,
         \`updatedAt\` = new_row.\`updatedAt\``,
      [
        scope.workspaceId,
        scope.pluginId,
        scope.namespace,
        key,
        serialized,
        toIso(this.clock.now()),
      ],
    );
  }

  public async delete(scope: PluginStorageScope, key: string): Promise<void> {
    await this.executor.execute(
      `DELETE FROM \`plugin_records\`
       WHERE \`workspaceId\` = ? AND \`pluginId\` = ? AND \`namespace\` = ? AND \`key\` = ?`,
      [scope.workspaceId, scope.pluginId, scope.namespace, key],
    );
  }

  public async list(
    scope: PluginStorageScope,
    prefix?: string,
  ): Promise<string[]> {
    if (!prefix) {
      const rows = await this.executor.query<{ key: string }>(
        `SELECT \`key\` FROM \`plugin_records\`
         WHERE \`workspaceId\` = ? AND \`pluginId\` = ? AND \`namespace\` = ?
         ORDER BY \`key\` ASC`,
        [scope.workspaceId, scope.pluginId, scope.namespace],
      );
      return rows.map((row) => row.key);
    }

    const pattern = `${escapeLikePattern(prefix)}%`;
    const rows = await this.executor.query<{ key: string }>(
      `SELECT \`key\` FROM \`plugin_records\`
       WHERE \`workspaceId\` = ? AND \`pluginId\` = ? AND \`namespace\` = ?
         AND \`key\` LIKE ? ESCAPE '|'
       ORDER BY \`key\` ASC`,
      [scope.workspaceId, scope.pluginId, scope.namespace, pattern],
    );
    return rows.map((row) => row.key);
  }
}
