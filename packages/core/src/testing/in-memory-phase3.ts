import type {
  PluginRecordEntity,
  SyncChangeEntity,
  SyncCursorEntity,
} from '../domain/entities.js';
import type {
  PluginRecordKeyInput,
  PluginRecordRepository,
} from '../ports/plugin-record.repository.js';
import type { ClockPort, IdGeneratorPort } from '../ports/runtime.port.js';
import type {
  AppendSyncChangeInput,
  SyncRepository,
  UpsertSyncCursorInput,
} from '../ports/sync.repository.js';
import type { InMemoryDbState } from './in-memory-adapters.js';

function cursorMapKey(workspaceId: string, deviceId: string): string {
  return `${workspaceId}:${deviceId}`;
}

function pluginRecordMapKey(input: PluginRecordKeyInput): string {
  return `${input.workspaceId}:${input.pluginId}:${input.namespace}:${input.key}`;
}

export function createInMemorySyncRepository(
  state: InMemoryDbState,
  clock: ClockPort,
  ids: IdGeneratorPort,
): SyncRepository {
  return {
    async getLatestSeq(workspaceId: string): Promise<number> {
      let latest = 0;
      for (const change of state.syncChanges) {
        if (change.workspaceId === workspaceId && change.seq > latest) {
          latest = change.seq;
        }
      }
      return latest;
    },

    async findChangeByMutationId(
      workspaceId: string,
      mutationId: string,
    ): Promise<SyncChangeEntity | null> {
      const found = state.syncChanges.find(
        (c) => c.workspaceId === workspaceId && c.mutationId === mutationId,
      );
      return found ? { ...found, payload: { ...found.payload } } : null;
    },

    async findLatestChangeForEntity(
      workspaceId: string,
      entityType: string,
      entityId: string,
    ): Promise<SyncChangeEntity | null> {
      let latest: SyncChangeEntity | null = null;
      for (const change of state.syncChanges) {
        if (
          change.workspaceId === workspaceId &&
          change.entityType === entityType &&
          change.entityId === entityId &&
          (!latest || change.seq > latest.seq)
        ) {
          latest = change;
        }
      }
      return latest ? { ...latest, payload: { ...latest.payload } } : null;
    },

    async appendChange(input: AppendSyncChangeInput): Promise<SyncChangeEntity> {
      const duplicate = state.syncChanges.find(
        (c) =>
          c.workspaceId === input.workspaceId &&
          c.mutationId === input.mutationId,
      );
      if (duplicate) {
        return { ...duplicate, payload: { ...duplicate.payload } };
      }

      const prevSeq = state.syncNextSeqByWorkspace.get(input.workspaceId) ?? 0;
      const nextSeq = prevSeq + 1;
      state.syncNextSeqByWorkspace.set(input.workspaceId, nextSeq);

      const entity: SyncChangeEntity = {
        id: ids.cuid(),
        workspaceId: input.workspaceId,
        seq: nextSeq,
        entityType: input.entityType,
        entityId: input.entityId,
        operation: input.operation,
        payload: { ...input.payload },
        mutationId: input.mutationId,
        deviceId: input.deviceId ?? null,
        actorId: input.actorId,
        baseVersion: input.baseVersion ?? null,
        serverVersion: input.serverVersion ?? 1,
        createdAt: input.createdAt ?? clock.now(),
      };
      state.syncChanges.push(entity);
      return { ...entity, payload: { ...entity.payload } };
    },

    async listChangesSince(
      workspaceId: string,
      sinceSeq: number,
      limit = 200,
    ): Promise<SyncChangeEntity[]> {
      return state.syncChanges
        .filter((c) => c.workspaceId === workspaceId && c.seq > sinceSeq)
        .sort((a, b) => a.seq - b.seq)
        .slice(0, limit)
        .map((c) => ({ ...c, payload: { ...c.payload } }));
    },

    async getCursor(
      workspaceId: string,
      deviceId: string,
    ): Promise<SyncCursorEntity | null> {
      const found = state.syncCursors.get(cursorMapKey(workspaceId, deviceId));
      return found ? { ...found } : null;
    },

    async upsertCursor(input: UpsertSyncCursorInput): Promise<SyncCursorEntity> {
      const key = cursorMapKey(input.workspaceId, input.deviceId);
      const existing = state.syncCursors.get(key);
      const now = clock.now();
      const entity: SyncCursorEntity = {
        id: existing?.id ?? ids.cuid(),
        workspaceId: input.workspaceId,
        deviceId: input.deviceId,
        userId: input.userId,
        lastSeq: input.lastSeq,
        lastPulledAt: input.lastPulledAt ?? existing?.lastPulledAt ?? now,
        lastPushedAt:
          input.lastPushedAt !== undefined
            ? input.lastPushedAt
            : (existing?.lastPushedAt ?? null),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now,
      };
      state.syncCursors.set(key, entity);
      return { ...entity };
    },

    async listCursorsByUser(userId: string): Promise<SyncCursorEntity[]> {
      return Array.from(state.syncCursors.values())
        .filter((c) => c.userId === userId)
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
        .map((c) => ({ ...c }));
    },
  };
}

export function createInMemoryPluginRecordRepository(
  state: InMemoryDbState,
  clock: ClockPort,
  ids: IdGeneratorPort,
): PluginRecordRepository {
  return {
    async get(input) {
      const row = state.pluginRecords.get(pluginRecordMapKey(input));
      if (!row || row.deletedAt !== null) {
        return null;
      }
      return { ...row };
    },

    async upsert(input) {
      const mapKey = pluginRecordMapKey(input);
      const existing = state.pluginRecords.get(mapKey);
      const entity: PluginRecordEntity = {
        id: existing?.id ?? ids.cuid(),
        workspaceId: input.workspaceId,
        pluginId: input.pluginId,
        namespace: input.namespace,
        key: input.key,
        value: input.value,
        version: existing ? existing.version + 1 : 1,
        updatedAt: input.updatedAt ?? clock.now(),
        deletedAt: null,
      };
      state.pluginRecords.set(mapKey, entity);
      return { ...entity };
    },

    async softDelete(input, deletedAt = clock.now()) {
      const mapKey = pluginRecordMapKey(input);
      const existing = state.pluginRecords.get(mapKey);
      if (!existing || existing.deletedAt !== null) {
        return false;
      }
      state.pluginRecords.set(mapKey, {
        ...existing,
        version: existing.version + 1,
        updatedAt: deletedAt,
        deletedAt,
      });
      return true;
    },

    async listKeys(input) {
      const prefix = input.prefix ?? '';
      return Array.from(state.pluginRecords.values())
        .filter(
          (row) =>
            row.workspaceId === input.workspaceId &&
            row.pluginId === input.pluginId &&
            row.namespace === input.namespace &&
            row.deletedAt === null &&
            row.key.startsWith(prefix),
        )
        .map((row) => row.key)
        .sort((a, b) => a.localeCompare(b));
    },

    async listByWorkspace(workspaceId, options) {
      const includeDeleted = options?.includeDeleted ?? false;
      return Array.from(state.pluginRecords.values())
        .filter(
          (row) =>
            row.workspaceId === workspaceId &&
            (includeDeleted || row.deletedAt === null),
        )
        .map((row) => ({ ...row }));
    },

    async hardDeleteByWorkspace(workspaceId) {
      let deleted = 0;
      for (const [mapKey, row] of state.pluginRecords.entries()) {
        if (row.workspaceId === workspaceId) {
          state.pluginRecords.delete(mapKey);
          deleted += 1;
        }
      }
      return deleted;
    },
  };
}
