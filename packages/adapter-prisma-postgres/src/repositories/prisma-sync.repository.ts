import type { SyncChangeEntity, SyncCursorEntity } from '@logyx/core/domain';
import type {
  AppendSyncChangeInput,
  SyncRepository,
  UpsertSyncCursorInput,
} from '@logyx/core/ports';
import {
  mapSyncChangeEntity,
  mapSyncCursorEntity,
  toNumber,
} from '../types/mappers.js';
import { updateOne, type Prisma8ClientLike } from '../types/prisma8-client.js';

const DEFAULT_SYNC_CHANGES_LIMIT = 200;

function resolveUpdatedLastPushedAt(
  input: UpsertSyncCursorInput,
  existing: SyncCursorEntity,
): string | null {
  if (input.lastPushedAt !== undefined) {
    return input.lastPushedAt ? input.lastPushedAt.toISOString() : null;
  }
  return existing.lastPushedAt ? existing.lastPushedAt.toISOString() : null;
}

export function createPrismaSyncRepository(
  client: Prisma8ClientLike,
): SyncRepository {
  const changes = (): Prisma8ClientLike['orm']['public']['SyncChange'] =>
    client.orm.public.SyncChange;
  const cursors = (): Prisma8ClientLike['orm']['public']['SyncCursor'] =>
    client.orm.public.SyncCursor;

  const getLatestSeq = async (workspaceId: string): Promise<number> => {
    const row = await changes()
      .where((c) => c.workspaceId.eq(workspaceId))
      .orderBy((c) => c.seq.desc())
      .select('seq')
      .first();
    return row ? toNumber(row.seq, 0) : 0;
  };

  const findChangeByMutationId = async (
    workspaceId: string,
    mutationId: string,
  ): Promise<SyncChangeEntity | null> => {
    const row = await changes()
      .where((c) => c.workspaceId.eq(workspaceId))
      .where((c) => c.mutationId.eq(mutationId))
      .first();
    return row ? mapSyncChangeEntity(row) : null;
  };

  const getCursor = async (
    workspaceId: string,
    deviceId: string,
  ): Promise<SyncCursorEntity | null> => {
    const row = await cursors()
      .where((c) => c.workspaceId.eq(workspaceId))
      .where((c) => c.deviceId.eq(deviceId))
      .first();
    return row ? mapSyncCursorEntity(row) : null;
  };

  return {
    getLatestSeq,

    findChangeByMutationId,

    async findLatestChangeForEntity(
      workspaceId: string,
      entityType: string,
      entityId: string,
    ): Promise<SyncChangeEntity | null> {
      const row = await changes()
        .where((c) => c.workspaceId.eq(workspaceId))
        .where((c) => c.entityType.eq(entityType))
        .where((c) => c.entityId.eq(entityId))
        .orderBy((c) => c.seq.desc())
        .first();
      return row ? mapSyncChangeEntity(row) : null;
    },

    async appendChange(input: AppendSyncChangeInput): Promise<SyncChangeEntity> {
      const existing = await findChangeByMutationId(
        input.workspaceId,
        input.mutationId,
      );
      if (existing) {
        return existing;
      }

      const nextSeq = (await getLatestSeq(input.workspaceId)) + 1;
      const createdAtIso = (input.createdAt ?? new Date()).toISOString();
      const row = await changes().create({
        workspaceId: input.workspaceId,
        seq: nextSeq,
        entityType: input.entityType,
        entityId: input.entityId,
        operation: input.operation,
        payload: input.payload,
        mutationId: input.mutationId,
        deviceId: input.deviceId ?? null,
        actorId: input.actorId,
        baseVersion: input.baseVersion ?? null,
        serverVersion: input.serverVersion ?? 1,
        createdAt: createdAtIso,
      });
      return mapSyncChangeEntity(row);
    },

    async listChangesSince(
      workspaceId: string,
      sinceSeq: number,
      limit = DEFAULT_SYNC_CHANGES_LIMIT,
    ): Promise<SyncChangeEntity[]> {
      if (limit <= 0) {
        return [];
      }
      const rows =
        (await changes()
          .where((c) => c.workspaceId.eq(workspaceId))
          .where((c) => c.seq.gt(sinceSeq))
          .orderBy((c) => c.seq.asc())
          .limit(limit)
          .all()) ?? [];
      return rows.map(mapSyncChangeEntity);
    },

    getCursor,

    async upsertCursor(input: UpsertSyncCursorInput): Promise<SyncCursorEntity> {
      const existing = await getCursor(input.workspaceId, input.deviceId);
      const now = new Date();
      const nowIso = now.toISOString();

      if (existing) {
        const row = await updateOne(
          cursors()
            .where((c) => c.workspaceId.eq(input.workspaceId))
            .where((c) => c.deviceId.eq(input.deviceId)),
          {
            userId: input.userId,
            lastSeq: input.lastSeq,
            lastPulledAt: (input.lastPulledAt ?? existing.lastPulledAt).toISOString(),
            lastPushedAt: resolveUpdatedLastPushedAt(input, existing),
            updatedAt: nowIso,
          },
        );
        return mapSyncCursorEntity(row);
      }

      const row = await cursors().create({
        workspaceId: input.workspaceId,
        deviceId: input.deviceId,
        userId: input.userId,
        lastSeq: input.lastSeq,
        lastPulledAt: (input.lastPulledAt ?? now).toISOString(),
        lastPushedAt: input.lastPushedAt ? input.lastPushedAt.toISOString() : null,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
      return mapSyncCursorEntity(row);
    },

    async listCursorsByUser(userId: string): Promise<SyncCursorEntity[]> {
      const rows =
        (await cursors()
          .where((c) => c.userId.eq(userId))
          .orderBy((c) => c.updatedAt.desc())
          .all()) ?? [];
      return rows.map(mapSyncCursorEntity);
    },
  };
}
