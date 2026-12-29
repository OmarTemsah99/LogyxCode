import type {
  ClockPort,
  IdGeneratorPort,
  LoggerPort,
  OutboxAppendInput,
  OutboxPort,
  SyncOutboxEntry,
  SyncRepository,
} from '@logyx/core';

export interface CloudSyncChangeNotification {
  readonly workspaceId: string;
  readonly latestSeq: number;
  readonly entityType: string;
  readonly deviceId: string;
}

export interface CloudSyncChangeOutboxAdapterDeps {
  readonly syncRepo: SyncRepository;
  readonly ids: IdGeneratorPort;
  readonly clock: ClockPort;
  readonly logger: LoggerPort;
  readonly onChangeAppended?: (
    change: CloudSyncChangeNotification,
  ) => Promise<void> | void;
}

/**
 * Records cloud/web domain mutations directly into `SyncChange` so connected
 * Desktop devices receive incremental delta updates on pull.
 *
 * Failures are logged and swallowed so sync bookkeeping never fails primary
 * GraphQL mutations.
 */
export class CloudSyncChangeOutboxAdapter implements OutboxPort {
  constructor(private readonly deps: CloudSyncChangeOutboxAdapterDeps) {}

  public async append(entry: OutboxAppendInput): Promise<SyncOutboxEntry> {
    const now = this.deps.clock.now();
    const id = this.deps.ids.cuid();
    const syncedEntry: SyncOutboxEntry = {
      id,
      workspaceId: entry.workspaceId,
      entityType: entry.entityType,
      entityId: entry.entityId,
      operation: entry.operation,
      payload: entry.payload,
      status: 'synced',
      createdAt: now,
      syncedAt: now,
      error: null,
    };

    if (
      !entry.actorId ||
      !entry.workspaceId ||
      entry.workspaceId === 'local'
    ) {
      return syncedEntry;
    }

    try {
      const saved = await this.deps.syncRepo.appendChange({
        workspaceId: entry.workspaceId,
        entityType: entry.entityType,
        entityId: entry.entityId,
        operation: entry.operation,
        payload: entry.payload,
        mutationId: `cloud:${id}`,
        deviceId: 'cloud-web',
        actorId: entry.actorId,
        serverVersion: 1,
        createdAt: now,
        skipDuplicateCheck: true,
      });
      await this.deps.onChangeAppended?.({
        workspaceId: saved.workspaceId,
        latestSeq: saved.seq,
        entityType: saved.entityType,
        deviceId: saved.deviceId ?? 'cloud-web',
      });
    } catch (error) {
      this.deps.logger.warn('Failed to record cloud sync change', {
        workspaceId: entry.workspaceId,
        entityType: entry.entityType,
        entityId: entry.entityId,
        error: error instanceof Error ? error.message : String(error),
      });
    }

    return syncedEntry;
  }

  public async listPending(): Promise<SyncOutboxEntry[]> {
    return [];
  }

  public async markSynced(): Promise<void> {
    // Cloud changes are appended directly to SyncChange.
  }

  public async markFailed(): Promise<void> {
    // Cloud changes are appended directly to SyncChange.
  }

  public async countPending(): Promise<number> {
    return 0;
  }
}
