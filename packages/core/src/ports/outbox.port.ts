import type { SyncOutboxEntry } from '../domain/entities.js';

export interface OutboxAppendInput {
  workspaceId: string;
  entityType: string;
  entityId: string;
  operation: 'upsert' | 'delete';
  payload: Record<string, unknown>;
}

export interface OutboxPort {
  append(entry: OutboxAppendInput): Promise<SyncOutboxEntry>;
  listPending(workspaceId: string, limit?: number): Promise<SyncOutboxEntry[]>;
  markSynced(ids: string[], syncedAt?: Date): Promise<void>;
}

export class NoopOutboxAdapter implements OutboxPort {
  public async append(entry: OutboxAppendInput): Promise<SyncOutboxEntry> {
    return {
      id: 'noop',
      ...entry,
      status: 'synced',
      createdAt: new Date(),
      syncedAt: new Date(),
      error: null,
    };
  }

  public async listPending(): Promise<SyncOutboxEntry[]> {
    return [];
  }

  public async markSynced(): Promise<void> {
    // No-op in cloud mode when outbox sync is disabled.
  }
}
