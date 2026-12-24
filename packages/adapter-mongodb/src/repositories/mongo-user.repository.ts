import type { UserEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  CreateUserRecordInput,
  IdGeneratorPort,
  ListUsersParams,
  UpdateUserRecordInput,
  UserRepository,
} from '@logyx/core/ports';
import type { ClientSession, Db, Filter, Sort } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import { mapUserEntity, sessionOptions, type UserDoc } from './types.js';

function buildUserFilter(params: ListUsersParams): Filter<UserDoc> {
  const filter: Filter<UserDoc> = {};
  if (params.id !== undefined) {
    filter._id = params.id;
  }
  if (params.email !== undefined) {
    filter.email = params.email;
  }
  if (params.name !== undefined) {
    filter.name = params.name;
  }
  return filter;
}

function buildUserUpdateSet(
  patch: UpdateUserRecordInput,
  updatedAt: Date,
): Partial<UserDoc> {
  const fields: Partial<UserDoc> = { updatedAt };
  if (patch.name !== undefined) {
    fields.name = patch.name;
  }
  if (patch.email !== undefined) {
    fields.email = patch.email;
  }
  if (patch.emailVerified !== undefined) {
    fields.emailVerified = patch.emailVerified;
  }
  if (patch.image !== undefined) {
    fields.image = patch.image;
  }
  if (patch.settings !== undefined) {
    fields.settings = patch.settings;
  }
  return fields;
}

export function createMongoUserRepository(
  db: Db,
  clock: ClockPort,
  ids: IdGeneratorPort,
  session?: ClientSession,
): UserRepository {
  const collection = db.collection<UserDoc>(MONGO_COLLECTIONS.users);
  const opts = sessionOptions(session);

  return {
    async findById(userId): Promise<UserEntity | null> {
      const doc = await collection.findOne({ _id: userId }, opts);
      return doc ? mapUserEntity(doc) : null;
    },

    async findByEmail(email): Promise<UserEntity | null> {
      const doc = await collection.findOne({ email }, opts);
      return doc ? mapUserEntity(doc) : null;
    },

    async list(params: ListUsersParams = {}): Promise<UserEntity[]> {
      if (params.take === 0) {
        return [];
      }
      let cursor = collection.find(buildUserFilter(params), opts);
      if (params.orderByCreatedAt === 'asc' || params.orderByCreatedAt === 'desc') {
        const direction = params.orderByCreatedAt === 'asc' ? 1 : -1;
        const sort: Sort = { createdAt: direction, _id: direction };
        cursor = cursor.sort(sort);
      }
      if (params.skip !== undefined) {
        cursor = cursor.skip(params.skip);
      }
      if (params.take !== undefined) {
        cursor = cursor.limit(params.take);
      }
      const docs = await cursor.toArray();
      return docs.map(mapUserEntity);
    },

    async create(input: CreateUserRecordInput): Promise<UserEntity> {
      const now = clock.now();
      const doc: UserDoc = {
        _id: input.id ?? ids.cuid(),
        name: input.name ?? null,
        email: input.email,
        emailVerified: input.emailVerified ?? false,
        image: input.image ?? null,
        settings: input.settings ?? null,
        createdAt: now,
        updatedAt: now,
      };
      await collection.insertOne(doc, opts);
      return mapUserEntity(doc);
    },

    async update(userId, patch): Promise<UserEntity> {
      const updated = await collection.findOneAndUpdate(
        { _id: userId },
        { $set: buildUserUpdateSet(patch, clock.now()) },
        { returnDocument: 'after', ...opts },
      );
      if (!updated) {
        throw new Error(`User ${userId} not found`);
      }
      return mapUserEntity(updated);
    },

    async updateImage(userId, imageUrl): Promise<void> {
      await collection.updateOne(
        { _id: userId },
        { $set: { image: imageUrl, updatedAt: clock.now() } },
        opts,
      );
    },

    async delete(userId): Promise<UserEntity | null> {
      const deleted = await collection.findOneAndDelete({ _id: userId }, opts);
      return deleted ? mapUserEntity(deleted) : null;
    },
  };
}
