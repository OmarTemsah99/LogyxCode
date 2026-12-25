import type {
  SyncChangeEntity,
  SyncCursorEntity,
  SyncMutationOperation,
} from '../domain/entities.js';

export interface AppendSyncChangeInput {
  workspaceId: string;
  entityType: string;
  entityId: string;
  operation: SyncMutationOperation;
  payload: Record<string, unknown>;
  mutationId: string;
  deviceId?: string | null;
  actorId: string;
  baseVersion?: number | null;
  serverVersion?: number;
  createdAt?: Date;
  seq?: number;
  skipDuplicateCheck?: boolean;
}

export interface UpsertSyncCursorInput {
  workspaceId: string;
  deviceId: string;
  userId: string;
  lastSeq: number;
  lastPulledAt?: Date;
  lastPushedAt?: Date | null;
}

export interface SyncEntityLookupKey {
  readonly entityType: string;
  readonly entityId: string;
}

export interface SyncRepository {
  getLatestSeq(workspaceId: string): Promise<number>;
  findChangeByMutationId(
    workspaceId: string,
    mutationId: string,
  ): Promise<SyncChangeEntity | null>;
  findChangesByMutationIds?(
    workspaceId: string,
    mutationIds: readonly string[],
  ): Promise<Map<string, SyncChangeEntity>>;
  findLatestChangeForEntity(
    workspaceId: string,
    entityType: string,
    entityId: string,
  ): Promise<SyncChangeEntity | null>;
  findLatestChangesForEntities?(
    workspaceId: string,
    entities: readonly SyncEntityLookupKey[],
  ): Promise<Map<string, SyncChangeEntity>>;
  appendChange(input: AppendSyncChangeInput): Promise<SyncChangeEntity>;
  listChangesSince(
    workspaceId: string,
    sinceSeq: number,
    limit?: number,
  ): Promise<SyncChangeEntity[]>;
  getCursor(
    workspaceId: string,
    deviceId: string,
  ): Promise<SyncCursorEntity | null>;
  upsertCursor(input: UpsertSyncCursorInput): Promise<SyncCursorEntity>;
  listCursorsByUser(userId: string): Promise<SyncCursorEntity[]>;
}
