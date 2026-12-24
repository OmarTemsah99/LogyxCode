import type { BoardElementEntity } from '@logyx/core/domain';
import type {
  BoardElementRepository,
  ClockPort,
  CreateBoardElementRecordInput,
  IdGeneratorPort,
  UpdateBoardElementRecordInput,
} from '@logyx/core/ports';
import type { ClientSession, Db } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import {
  mapBoardElementEntity,
  sessionOptions,
  type BoardElementDoc,
} from './types.js';

const PATCHABLE_ELEMENT_KEYS = [
  'type',
  'parentId',
  'index',
  'version',
  'versionNonce',
  'seq',
  'isDeleted',
] as const;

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

function buildBoardElementDoc(
  input: CreateBoardElementRecordInput,
  ids: IdGeneratorPort,
  now: Date,
): BoardElementDoc {
  return {
    _id: input.id ?? ids.cuid(),
    thoughtsBoardId: input.thoughtsBoardId,
    type: input.type,
    parentId: input.parentId ?? null,
    index: input.index,
    data: { ...input.data },
    version: input.version,
    versionNonce: input.versionNonce,
    seq: input.seq,
    isDeleted: input.isDeleted,
    createdById: input.createdById ?? null,
    createdAt: now,
    updatedAt: now,
  };
}

function buildBoardElementUpdateSet(
  patch: UpdateBoardElementRecordInput,
  updatedAt: Date,
): Partial<BoardElementDoc> {
  const fields: Partial<BoardElementDoc> = { updatedAt };
  for (const key of PATCHABLE_ELEMENT_KEYS) {
    copyDefined(fields, patch, key);
  }
  if (patch.data !== undefined) {
    fields.data = { ...patch.data };
  }
  return fields;
}

export function createMongoBoardElementRepository(
  db: Db,
  clock: ClockPort,
  ids: IdGeneratorPort,
  session?: ClientSession,
): BoardElementRepository {
  const collection = db.collection<BoardElementDoc>(MONGO_COLLECTIONS.boardElements);
  const opts = sessionOptions(session);

  return {
    async listByBoard(thoughtsBoardId): Promise<BoardElementEntity[]> {
      const docs = await collection
        .find({ thoughtsBoardId }, opts)
        .sort({ seq: 1, _id: 1 })
        .toArray();
      return docs.map(mapBoardElementEntity);
    },

    async create(input: CreateBoardElementRecordInput): Promise<BoardElementEntity> {
      const doc = buildBoardElementDoc(input, ids, clock.now());
      await collection.insertOne(doc, opts);
      return mapBoardElementEntity(doc);
    },

    async createMany(inputs: CreateBoardElementRecordInput[]): Promise<BoardElementEntity[]> {
      if (inputs.length === 0) {
        return [];
      }
      const now = clock.now();
      const docs = inputs.map((input) => buildBoardElementDoc(input, ids, now));
      await collection.insertMany(docs, opts);
      return docs.map(mapBoardElementEntity);
    },

    async update(id, patch: UpdateBoardElementRecordInput): Promise<BoardElementEntity> {
      const updated = await collection.findOneAndUpdate(
        { _id: id },
        { $set: buildBoardElementUpdateSet(patch, clock.now()) },
        { returnDocument: 'after', ...opts },
      );
      if (!updated) {
        throw new Error(`BoardElement ${id} not found`);
      }
      return mapBoardElementEntity(updated);
    },

    async deleteById(id): Promise<void> {
      await collection.deleteOne({ _id: id }, opts);
    },

    async deleteByBoard(thoughtsBoardId): Promise<number> {
      const result = await collection.deleteMany({ thoughtsBoardId }, opts);
      return result.deletedCount;
    },
  };
}
