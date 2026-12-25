import type { SyncChangeEntity, SyncCursorEntity } from '@logyx/core/domain';
import type {
  AppendSyncChangeInput,
  ClockPort,
  IdGeneratorPort,
  SyncRepository,
  UpsertSyncCursorInput,
} from '@logyx/core/ports';
import type { ClientSession, Db } from 'mongodb';
import {
  hasMongoErrorCode,
  MONGO_COLLECTIONS,
  nextSequence,
} from '../migrations/indexes.js';
import {
  mapSyncChangeEntity,
  mapSyncCursorEntity,
  sessionOptions,
  type SyncChangeDoc,
  type SyncCursorDoc,
} from './types.js';

const DEFAULT_CHANGES_LIMIT = 200;
const ERR_DUPLICATE_KEY = 11000;

function buildSyncChangeDoc(
  input: AppendSyncChangeInput,
  seq: number,
  clock: ClockPort,
  ids: IdGeneratorPort,
): SyncChangeDoc {
  return {
    _id: ids.cuid(),
    workspaceId: input.workspaceId,
    seq,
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
}

function buildCursorUpdate(
  input: UpsertSyncCursorInput,
  now: Date,
  ids: IdGeneratorPort,
): { $set: Partial<SyncCursorDoc>; $setOnInsert: Partial<SyncCursorDoc> } {
  const $set: Partial<SyncCursorDoc> = {
    userId: input.userId,
    lastSeq: input.lastSeq,
    updatedAt: now,
  };
  const $setOnInsert: Partial<SyncCursorDoc> = {
    _id: ids.cuid(),
    workspaceId: input.workspaceId,
    deviceId: input.deviceId,
    createdAt: now,
  };
  if (input.lastPulledAt !== undefined) {
    $set.lastPulledAt = input.lastPulledAt;
  } else {
    $setOnInsert.lastPulledAt = now;
  }
  if (input.lastPushedAt !== undefined) {
    $set.lastPushedAt = input.lastPushedAt;
  } else {
    $setOnInsert.lastPushedAt = null;
  }
  return { $set, $setOnInsert };
}

export function createMongoSyncRepository(
  db: Db,
  clock: ClockPort,
  ids: IdGeneratorPort,
  session?: ClientSession,
): SyncRepository {
  const changes = db.collection<SyncChangeDoc>(MONGO_COLLECTIONS.syncChanges);
  const cursors = db.collection<SyncCursorDoc>(MONGO_COLLECTIONS.syncCursors);
  const opts = sessionOptions(session);

  const findByMutation = async (
    workspaceId: string,
    mutationId: string,
  ): Promise<SyncChangeEntity | null> => {
    const doc = await changes.findOne({ workspaceId, mutationId }, opts);
    return doc ? mapSyncChangeEntity(doc) : null;
  };

  return {
    async getLatestSeq(workspaceId: string): Promise<number> {
      const doc = await changes.findOne(
        { workspaceId },
        { sort: { seq: -1 }, projection: { seq: 1 }, ...opts },
      );
      return doc?.seq ?? 0;
    },

    findChangeByMutationId: findByMutation,

    async findLatestChangeForEntity(
      workspaceId: string,
      entityType: string,
      entityId: string,
    ): Promise<SyncChangeEntity | null> {
      const doc = await changes.findOne(
        { workspaceId, entityType, entityId },
        { sort: { seq: -1 }, ...opts },
      );
      return doc ? mapSyncChangeEntity(doc) : null;
    },

    async appendChange(input: AppendSyncChangeInput): Promise<SyncChangeEntity> {
      const existing = await findByMutation(input.workspaceId, input.mutationId);
      if (existing) {
        return existing;
      }
      const seq = await nextSequence(db, `sync_seq:${input.workspaceId}`, session);
      const doc = buildSyncChangeDoc(input, seq, clock, ids);
      try {
        await changes.insertOne(doc, opts);
      } catch (error) {
        // Outside transactions, recover cleanly if a concurrent writer inserted the same mutationId.
        if (!session && hasMongoErrorCode(error, ERR_DUPLICATE_KEY)) {
          const winner = await findByMutation(input.workspaceId, input.mutationId);
          if (winner) {
            return winner;
          }
        }
        throw error;
      }
      return mapSyncChangeEntity(doc);
    },

    async listChangesSince(
      workspaceId: string,
      sinceSeq: number,
      limit = DEFAULT_CHANGES_LIMIT,
    ): Promise<SyncChangeEntity[]> {
      if (limit <= 0) {
        return [];
      }
      const docs = await changes
        .find({ workspaceId, seq: { $gt: sinceSeq } }, opts)
        .sort({ seq: 1 })
        .limit(limit)
        .toArray();
      return docs.map(mapSyncChangeEntity);
    },

    async getCursor(
      workspaceId: string,
      deviceId: string,
    ): Promise<SyncCursorEntity | null> {
      const doc = await cursors.findOne({ workspaceId, deviceId }, opts);
      return doc ? mapSyncCursorEntity(doc) : null;
    },

    async upsertCursor(input: UpsertSyncCursorInput): Promise<SyncCursorEntity> {
      const update = buildCursorUpdate(input, clock.now(), ids);
      const updated = await cursors.findOneAndUpdate(
        { workspaceId: input.workspaceId, deviceId: input.deviceId },
        update,
        { upsert: true, returnDocument: 'after', ...opts },
      );
      if (!updated) {
        throw new Error(
          `Failed to upsert SyncCursor ${input.workspaceId}:${input.deviceId}`,
        );
      }
      return mapSyncCursorEntity(updated);
    },

    async listCursorsByUser(userId: string): Promise<SyncCursorEntity[]> {
      const docs = await cursors
        .find({ userId }, opts)
        .sort({ updatedAt: -1, _id: -1 })
        .toArray();
      return docs.map(mapSyncCursorEntity);
    },
  };
}
