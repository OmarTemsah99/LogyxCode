import type { ApiKeyEntity, ApiKeyWithUser } from '@logyx/core/domain';
import type {
  ApiKeyRepository,
  ClockPort,
  CreateApiKeyRecordInput,
  IdGeneratorPort,
} from '@logyx/core/ports';
import type { ClientSession, Db } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import {
  mapApiKeyEntity,
  mapApiKeyUserSummary,
  mapApiKeyWithUser,
  sessionOptions,
  type ApiKeyDoc,
  type UserDoc,
} from './types.js';

export function createMongoApiKeyRepository(
  db: Db,
  clock: ClockPort,
  ids: IdGeneratorPort,
  session?: ClientSession,
): ApiKeyRepository {
  const collection = db.collection<ApiKeyDoc>(MONGO_COLLECTIONS.apiKeys);
  const users = db.collection<UserDoc>(MONGO_COLLECTIONS.users);
  const opts = sessionOptions(session);

  return {
    async create(input: CreateApiKeyRecordInput): Promise<ApiKeyEntity> {
      const doc: ApiKeyDoc = {
        _id: ids.cuid(),
        name: input.name,
        keyHash: input.keyHash,
        prefix: input.prefix,
        userId: input.userId,
        lastUsedAt: null,
        createdAt: clock.now(),
        expiresAt: input.expiresAt ?? null,
      };
      await collection.insertOne(doc, opts);
      return mapApiKeyEntity(doc);
    },

    async listByUser(userId): Promise<ApiKeyEntity[]> {
      const docs = await collection
        .find({ userId }, opts)
        .sort({ createdAt: -1, _id: -1 })
        .toArray();
      return docs.map(mapApiKeyEntity);
    },

    async findByIdAndUser(id, userId): Promise<ApiKeyEntity | null> {
      const doc = await collection.findOne({ _id: id, userId }, opts);
      return doc ? mapApiKeyEntity(doc) : null;
    },

    async findByKeyHashWithUser(keyHash): Promise<ApiKeyWithUser | null> {
      const doc = await collection.findOne({ keyHash }, opts);
      if (!doc) {
        return null;
      }
      const userDoc = await users.findOne({ _id: doc.userId }, opts);
      return mapApiKeyWithUser(doc, userDoc ? mapApiKeyUserSummary(userDoc) : null);
    },

    async deleteById(id): Promise<void> {
      await collection.deleteOne({ _id: id }, opts);
    },
  };
}
