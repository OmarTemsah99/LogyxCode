import { BoardType, type ThoughtsBoardEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  CreateThoughtsBoardRecordInput,
  IdGeneratorPort,
  ThoughtsBoardRepository,
  UpdateThoughtsBoardRecordInput,
} from '@logyx/core/ports';
import type { ClientSession, Db } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import {
  mapThoughtsBoardEntity,
  sessionOptions,
  type ThoughtsBoardDoc,
} from './types.js';

interface ThoughtsBoardUpdateOps {
  $set: Partial<ThoughtsBoardDoc>;
  $unset?: { shareToken: '' };
}

function copyDefined<T extends object, K extends keyof T>(
  target: Partial<T>,
  source: Partial<T>,
  key: K,
): void {
  const value = source[key];
  if (value !== undefined) {
    target[key] = value;
  }
}

function buildThoughtsBoardDoc(
  input: CreateThoughtsBoardRecordInput,
  ids: IdGeneratorPort,
  updatedAt: Date,
): ThoughtsBoardDoc {
  // Omit null/undefined sparse-unique fields so multiple docs can lack them without E11000.
  const doc: ThoughtsBoardDoc = {
    _id: input.id ?? ids.cuid(),
    type: input.type,
    userId: input.userId ?? null,
    isPublic: input.isPublic ?? false,
    strings: input.strings ?? [],
    seq: input.seq ?? 0,
    engineVersion: input.engineVersion ?? 1,
    updatedAt,
  };
  if (input.projectId !== undefined && input.projectId !== null) {
    doc.projectId = input.projectId;
  }
  if (input.shareToken !== undefined && input.shareToken !== null) {
    doc.shareToken = input.shareToken;
  }
  return doc;
}

function buildThoughtsBoardUpdateOps(
  patch: UpdateThoughtsBoardRecordInput,
  updatedAt: Date,
): ThoughtsBoardUpdateOps {
  const fields: Partial<ThoughtsBoardDoc> = { updatedAt };
  copyDefined(fields, patch, 'isPublic');
  copyDefined(fields, patch, 'strings');
  copyDefined(fields, patch, 'seq');
  copyDefined(fields, patch, 'engineVersion');
  if (patch.shareToken === null) {
    return { $set: fields, $unset: { shareToken: '' } };
  }
  if (patch.shareToken !== undefined) {
    fields.shareToken = patch.shareToken;
  }
  return { $set: fields };
}

export function createMongoThoughtsBoardRepository(
  db: Db,
  clock: ClockPort,
  ids: IdGeneratorPort,
  session?: ClientSession,
): ThoughtsBoardRepository {
  const collection = db.collection<ThoughtsBoardDoc>(MONGO_COLLECTIONS.thoughtsBoards);
  const opts = sessionOptions(session);

  return {
    async findById(id): Promise<ThoughtsBoardEntity | null> {
      const doc = await collection.findOne({ _id: id }, opts);
      return doc ? mapThoughtsBoardEntity(doc) : null;
    },

    async findByIds(targetIds): Promise<ThoughtsBoardEntity[]> {
      if (targetIds.length === 0) {
        return [];
      }
      const docs = await collection.find({ _id: { $in: targetIds } }, opts).toArray();
      return docs.map(mapThoughtsBoardEntity);
    },

    async findByProjectId(projectId): Promise<ThoughtsBoardEntity | null> {
      const doc = await collection.findOne({ projectId }, opts);
      return doc ? mapThoughtsBoardEntity(doc) : null;
    },

    async findPersonalByUserId(userId): Promise<ThoughtsBoardEntity | null> {
      const doc = await collection.findOne({ userId, type: BoardType.PERSONAL }, opts);
      return doc ? mapThoughtsBoardEntity(doc) : null;
    },

    async findByShareToken(shareToken): Promise<ThoughtsBoardEntity | null> {
      const doc = await collection.findOne({ shareToken, isPublic: true }, opts);
      return doc ? mapThoughtsBoardEntity(doc) : null;
    },

    async create(input: CreateThoughtsBoardRecordInput): Promise<ThoughtsBoardEntity> {
      const doc = buildThoughtsBoardDoc(input, ids, clock.now());
      await collection.insertOne(doc, opts);
      return mapThoughtsBoardEntity(doc);
    },

    async update(id, patch: UpdateThoughtsBoardRecordInput): Promise<ThoughtsBoardEntity> {
      const updated = await collection.findOneAndUpdate(
        { _id: id },
        buildThoughtsBoardUpdateOps(patch, clock.now()),
        { returnDocument: 'after', ...opts },
      );
      if (!updated) {
        throw new Error(`ThoughtsBoard ${id} not found`);
      }
      return mapThoughtsBoardEntity(updated);
    },
  };
}
