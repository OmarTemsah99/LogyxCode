import type { PluginRecordEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  IdGeneratorPort,
  ListPluginRecordKeysInput,
  ListPluginRecordsByWorkspaceOptions,
  PluginRecordKeyInput,
  PluginRecordRepository,
  UpsertPluginRecordInput,
} from '@logyx/core/ports';
import type { ClientSession, Db, Filter } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import {
  escapeRegex,
  mapPluginRecordEntity,
  sessionOptions,
  type PluginRecordEntityDoc,
} from './types.js';

function buildScopeFilter(input: PluginRecordKeyInput): Filter<PluginRecordEntityDoc> {
  return {
    workspaceId: input.workspaceId,
    pluginId: input.pluginId,
    namespace: input.namespace,
    key: input.key,
  };
}

export function createMongoPluginRecordRepository(
  db: Db,
  clock: ClockPort,
  ids: IdGeneratorPort,
  session?: ClientSession,
): PluginRecordRepository {
  const collection = db.collection<PluginRecordEntityDoc>(
    MONGO_COLLECTIONS.pluginRecordEntities,
  );
  const opts = sessionOptions(session);

  return {
    async get(input: PluginRecordKeyInput): Promise<PluginRecordEntity | null> {
      const doc = await collection.findOne(
        { ...buildScopeFilter(input), deletedAt: null },
        opts,
      );
      return doc ? mapPluginRecordEntity(doc) : null;
    },

    async upsert(input: UpsertPluginRecordInput): Promise<PluginRecordEntity> {
      const updated = await collection.findOneAndUpdate(
        buildScopeFilter(input),
        {
          $set: {
            value: input.value,
            updatedAt: input.updatedAt ?? clock.now(),
            deletedAt: null,
          },
          $inc: { version: 1 },
          $setOnInsert: {
            _id: ids.cuid(),
            workspaceId: input.workspaceId,
            pluginId: input.pluginId,
            namespace: input.namespace,
            key: input.key,
          },
        },
        { upsert: true, returnDocument: 'after', ...opts },
      );
      if (!updated) {
        throw new Error(
          `Failed to upsert PluginRecord ${input.pluginId}/${input.namespace}/${input.key}`,
        );
      }
      return mapPluginRecordEntity(updated);
    },

    async softDelete(
      input: PluginRecordKeyInput,
      deletedAt?: Date,
    ): Promise<boolean> {
      const timestamp = deletedAt ?? clock.now();
      const result = await collection.updateOne(
        { ...buildScopeFilter(input), deletedAt: null },
        {
          $set: { updatedAt: timestamp, deletedAt: timestamp },
          $inc: { version: 1 },
        },
        opts,
      );
      return result.modifiedCount > 0;
    },

    async listKeys(input: ListPluginRecordKeysInput): Promise<string[]> {
      const filter: Filter<PluginRecordEntityDoc> = {
        workspaceId: input.workspaceId,
        pluginId: input.pluginId,
        namespace: input.namespace,
        deletedAt: null,
      };
      if (input.prefix) {
        filter.key = { $regex: `^${escapeRegex(input.prefix)}` };
      }
      const docs = await collection
        .find(filter, { projection: { key: 1, _id: 0 }, ...opts })
        .sort({ key: 1 })
        .toArray();
      return docs.map((doc) => doc.key);
    },

    async listByWorkspace(
      workspaceId: string,
      options?: ListPluginRecordsByWorkspaceOptions,
    ): Promise<PluginRecordEntity[]> {
      const includeDeleted = options?.includeDeleted ?? false;
      const filter: Filter<PluginRecordEntityDoc> = includeDeleted
        ? { workspaceId }
        : { workspaceId, deletedAt: null };
      const docs = await collection
        .find(filter, opts)
        .sort({ pluginId: 1, namespace: 1, key: 1 })
        .toArray();
      return docs.map(mapPluginRecordEntity);
    },

    async hardDeleteByWorkspace(workspaceId: string): Promise<number> {
      const result = await collection.deleteMany({ workspaceId }, opts);
      return result.deletedCount;
    },
  };
}
