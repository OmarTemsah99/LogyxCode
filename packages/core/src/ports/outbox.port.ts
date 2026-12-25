import type { SyncMutationOperation, SyncOutboxEntry } from '../domain/entities.js';

export interface OutboxAppendInput {
  workspaceId: string;
  entityType: string;
  entityId: string;
  operation: SyncMutationOperation;
  payload: Record<string, unknown>;
  actorId?: string;
}

export interface OutboxPort {
  append(entry: OutboxAppendInput): Promise<SyncOutboxEntry>;
  listPending(workspaceId: string, limit?: number): Promise<SyncOutboxEntry[]>;
  markSynced(ids: string[], syncedAt?: Date): Promise<void>;
  markFailed(ids: string[], error: string): Promise<void>;
  countPending(workspaceId: string): Promise<number>;
  countFailed?(workspaceId: string): Promise<number>;
  requeueFailed?(workspaceId: string): Promise<number>;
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

  public async markFailed(): Promise<void> {
    // No-op in cloud mode when outbox sync is disabled.
  }

  public async countPending(): Promise<number> {
    return 0;
  }

  public async countFailed(): Promise<number> {
    return 0;
  }

  public async requeueFailed(): Promise<number> {
    return 0;
  }
}
