import type { SyncOutboxEntry } from '@logyx/core/domain';
import type {
  ClockPort,
  IdGeneratorPort,
  OutboxAppendInput,
  OutboxPort,
} from '@logyx/core/ports';
import { createId } from '@paralleldrive/cuid2';
import type { SqliteExecutor } from '../executor/sqlite-executor.js';
import {
  buildPlaceholders,
  parseDate,
  parseNullableDate,
  toIso,
} from './row-mappers.js';

interface OutboxRow {
  id: string;
  workspaceId: string;
  entityType: string;
  entityId: string;
  operation: 'upsert' | 'delete';
  payload: string;
  status: 'pending' | 'synced' | 'failed';
  createdAt: string;
  syncedAt: string | null;
  error: string | null;
}

function mapOutboxRow(row: OutboxRow): SyncOutboxEntry {
  return {
    id: row.id,
    workspaceId: row.workspaceId,
    entityType: row.entityType,
    entityId: row.entityId,
    operation: row.operation,
    payload: JSON.parse(row.payload) as Record<string, unknown>,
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

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isPartialDocumentDiff(
  entityType: string,
  operation: 'upsert' | 'delete',
  payload: Record<string, unknown>,
): boolean {
  return (
    entityType === 'document' &&
    operation !== 'delete' &&
    Array.isArray(payload.changes) &&
    payload.content === undefined
  );
}

function mergeBoardElementPayloads(
  existingPayload: Record<string, unknown>,
  incomingPayload: Record<string, unknown>,
): Record<string, unknown> {
  const existingElements = existingPayload.elements as unknown[];
  const incomingElements = incomingPayload.elements as unknown[];
  const byId = new Map<string, Record<string, unknown>>();
  const anonymous: unknown[] = [];

  for (const raw of existingElements) {
    if (isRecord(raw) && typeof raw.id === 'string' && raw.id.length > 0) {
      byId.set(raw.id, raw);
    } else {
      anonymous.push(raw);
    }
  }
  for (const raw of incomingElements) {
    if (isRecord(raw) && typeof raw.id === 'string' && raw.id.length > 0) {
      byId.set(raw.id, raw);
    } else {
      anonymous.push(raw);
    }
  }

  return {
    ...existingPayload,
    ...incomingPayload,
    elements: [...byId.values(), ...anonymous],
  };
}

export class SqliteOutboxAdapter implements OutboxPort {
  constructor(
    private readonly executor: SqliteExecutor,
    private readonly clock: ClockPort = { now: () => new Date() },
    private readonly ids: IdGeneratorPort = defaultIds,
  ) {}

  public async append(entry: OutboxAppendInput): Promise<SyncOutboxEntry> {
    const createdAt = this.clock.now();
    const existingRows = await this.executor.query<OutboxRow>(
      `SELECT * FROM "sync_outbox"
       WHERE "workspaceId" = ? AND "entityType" = ? AND "entityId" = ? AND "status" = 'pending'
       ORDER BY "rowid" DESC
       LIMIT 1`,
      [entry.workspaceId, entry.entityType, entry.entityId],
    );
    const existingRow = existingRows[0];

    if (existingRow) {
      const existingPayload = JSON.parse(existingRow.payload) as Record<string, unknown>;
      const isBoardMerge =
        entry.entityType === 'boardElement' &&
        Array.isArray(existingPayload.elements) &&
        Array.isArray(entry.payload.elements);
      const skipCoalesce =
        isPartialDocumentDiff(entry.entityType, existingRow.operation, existingPayload) ||
        isPartialDocumentDiff(entry.entityType, entry.operation, entry.payload);

      if (isBoardMerge) {
        const mergedPayload = mergeBoardElementPayloads(existingPayload, entry.payload);
        await this.executor.execute(
          `UPDATE "sync_outbox"
           SET "operation" = ?, "payload" = ?, "createdAt" = ?, "error" = NULL
           WHERE "id" = ?`,
          [entry.operation, JSON.stringify(mergedPayload), toIso(createdAt), existingRow.id],
        );
        return {
          id: existingRow.id,
          workspaceId: existingRow.workspaceId,
          entityType: existingRow.entityType,
          entityId: existingRow.entityId,
          operation: entry.operation,
          payload: mergedPayload,
          status: 'pending',
          createdAt,
          syncedAt: null,
          error: null,
        };
      }

      if (!skipCoalesce) {
        await this.executor.execute(
          `UPDATE "sync_outbox"
           SET "operation" = ?, "payload" = ?, "createdAt" = ?, "error" = NULL
           WHERE "id" = ?`,
          [entry.operation, JSON.stringify(entry.payload), toIso(createdAt), existingRow.id],
        );
        return {
          id: existingRow.id,
          workspaceId: existingRow.workspaceId,
          entityType: existingRow.entityType,
          entityId: existingRow.entityId,
          operation: entry.operation,
          payload: entry.payload,
          status: 'pending',
          createdAt,
          syncedAt: null,
          error: null,
        };
      }
    }

    const id = this.ids.cuid();
    await this.executor.execute(
      `INSERT INTO "sync_outbox" (
         "id", "workspaceId", "entityType", "entityId", "operation",
         "payload", "status", "createdAt", "syncedAt", "error"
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
    const rows = await this.executor.query<OutboxRow>(
      `SELECT * FROM "sync_outbox"
       WHERE "workspaceId" = ? AND "status" = 'pending'
       ORDER BY "createdAt" ASC, "rowid" ASC
       LIMIT ?`,
      [workspaceId, limit],
    );
    return rows.map(mapOutboxRow);
  }

  public async markSynced(ids: string[], syncedAt?: Date): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    const timestamp = toIso(syncedAt ?? this.clock.now());
    await this.executor.execute(
      `UPDATE "sync_outbox"
       SET "status" = 'synced', "syncedAt" = ?
       WHERE "id" IN (${buildPlaceholders(ids.length)})`,
      [timestamp, ...ids],
    );
  }

  public async markFailed(ids: string[], error: string): Promise<void> {
    if (ids.length === 0) {
      return;
    }
    await this.executor.execute(
      `UPDATE "sync_outbox"
       SET "status" = 'failed', "error" = ?
       WHERE "id" IN (${buildPlaceholders(ids.length)})`,
      [error, ...ids],
    );
  }

  public async countPending(workspaceId: string): Promise<number> {
    const rows = await this.executor.query<{ count: number }>(
      `SELECT COUNT(*) AS "count" FROM "sync_outbox"
       WHERE "workspaceId" = ? AND "status" = 'pending'`,
      [workspaceId],
    );
    return Number(rows[0]?.count ?? 0);
  }

  public async countFailed(workspaceId: string): Promise<number> {
    const rows = await this.executor.query<{ count: number }>(
      `SELECT COUNT(*) AS "count" FROM "sync_outbox"
       WHERE "workspaceId" = ? AND "status" = 'failed'`,
      [workspaceId],
    );
    return Number(rows[0]?.count ?? 0);
  }

  public async requeueFailed(workspaceId: string): Promise<number> {
    const count = await this.countFailed(workspaceId);
    if (count === 0) {
      return 0;
    }
    await this.executor.execute(
      `UPDATE "sync_outbox"
       SET "status" = 'pending', "error" = NULL
       WHERE "workspaceId" = ? AND "status" = 'failed'`,
      [workspaceId],
    );
    return count;
  }
}
