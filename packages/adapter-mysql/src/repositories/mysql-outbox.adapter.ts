import type { SyncOutboxEntry } from '@logyx/core/domain';
import type {
  ClockPort,
  IdGeneratorPort,
  OutboxAppendInput,
  OutboxPort,
} from '@logyx/core/ports';
import { createId } from '@paralleldrive/cuid2';
import type { MysqlExecutor } from '../executor/mysql-executor.js';
import {
  buildPlaceholders,
  parseDate,
  parseJson,
  parseNullableDate,
  toIso,
  type MysqlDateValue,
} from './row-mappers.js';

interface OutboxRow {
  id: string;
  workspaceId: string;
  entityType: string;
  entityId: string;
  operation: 'upsert' | 'delete';
  payload: unknown;
  status: 'pending' | 'synced' | 'failed';
  createdAt: MysqlDateValue;
  syncedAt: MysqlDateValue | null;
  error: string | null;
}

function mapOutboxRow(row: OutboxRow): SyncOutboxEntry {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    entityType: row.entityType,
    entityId: row.entityId,
    operation: row.operation,
    payload: parseJson(row.payload) as Record<string, unknown>,
    status: row.status,
    createdAt: parseDate(row.createdAt),
    syncedAt: parseNullableDate(row.syncedAt),
    error: row.error,
  };
}

const defaultIds: IdGeneratorPort = {
  cuid: () => createId(),
  uuid: () => globalThis.crypto.randomUUID(),
};

export class MysqlOutboxAdapter implements OutboxPort {
  constructor(
    private readonly executor: MysqlExecutor,
    private readonly clock: ClockPort = { now: () => new Date() },
    private readonly ids: IdGeneratorPort = defaultIds,
  ) {}

  public async append(entry: OutboxAppendInput): Promise<SyncOutboxEntry> {
    const id = this.ids.cuid();
    const createdAt = this.clock.now();
    await this.executor.execute(
      `INSERT INTO \`sync_outbox\` (
         \`id\`, \`workspaceId\`, \`entityType\`, \`entityId\`, \`operation\`,
         \`payload\`, \`status\`, \`createdAt\`, \`syncedAt\`, \`error\`
       ) VALUES (?, ?, ?, ?, ?, ?, 'pending', ?, NULL, NULL)`,
      [
        id,
        entry.workspaceId,
        entry.entityType,
        entry.entityId,
        entry.operation,
        JSON.stringify(entry.payload),
        toIso(createdAt),
      ],
    );
    return {
      id,
      workspaceId: entry.workspaceId,
      entityType: entry.entityType,
      entityId: entry.entityId,
      operation: entry.operation,
      payload: entry.payload,
      status: 'pending',
      createdAt,
      syncedAt: null,
      error: null,
    };
  }

  public async listPending(
    workspaceId: string,
    limit = 100,
  ): Promise<SyncOutboxEntry[]> {
    const safeLimit = Math.max(0, Math.floor(limit));
    const rows = await this.executor.query<OutboxRow>(
      `SELECT \`id\`, \`workspaceId\`, \`entityType\`, \`entityId\`, \`operation\`,
              \`payload\`, \`status\`, \`createdAt\`, \`syncedAt\`, \`error\`
       FROM \`sync_outbox\`
       WHERE \`workspaceId\` = ? AND \`status\` = 'pending'
       ORDER BY \`createdAt\` ASC, \`seq\` ASC
       LIMIT ?`,
      [workspaceId, safeLimit],
    );
    return rows.map(mapOutboxRow);
  }

  public async markSynced(ids: string[], syncedAt?: Date): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    const timestamp = toIso(syncedAt ?? this.clock.now());
    await this.executor.execute(
      `UPDATE \`sync_outbox\`
       SET \`status\` = 'synced', \`syncedAt\` = ?
       WHERE \`id\` IN (${buildPlaceholders(ids.length)})`,
      [timestamp, ...ids],
    );
  }

  public async markFailed(ids: string[], error: string): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await this.executor.execute(
      `UPDATE \`sync_outbox\`
       SET \`status\` = 'failed', \`error\` = ?
       WHERE \`id\` IN (${buildPlaceholders(ids.length)})`,
      [error, ...ids],
    );
  }

  public async countPending(workspaceId: string): Promise<number> {
    const rows = await this.executor.query<{ cnt: number | string }>(
      `SELECT COUNT(*) AS \`cnt\`
       FROM \`sync_outbox\`
       WHERE \`workspaceId\` = ? AND \`status\` = 'pending'`,
      [workspaceId],
    );
    return Number(rows[0]?.cnt ?? 0);
  }
}
