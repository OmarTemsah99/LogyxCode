import type { ThoughtBubbleEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  CreateThoughtBubbleRecordInput,
  IdGeneratorPort,
  ThoughtBubbleRepository,
  UpdateThoughtBubbleRecordInput,
} from '@logyx/core/ports';
import type { ClientSession, Db } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import {
  mapThoughtBubbleEntity,
  sessionOptions,
  type ThoughtBubbleDoc,
} from './types.js';

const DEFAULT_BUBBLE_WIDTH = 600;
const DEFAULT_BUBBLE_HEIGHT = 500;

const PATCHABLE_BUBBLE_KEYS = [
  'label',
  'color',
  'positionX',
  'positionY',
  'width',
  'height',
  'thoughtBubbleId',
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

function buildThoughtBubbleDoc(
  input: CreateThoughtBubbleRecordInput,
  ids: IdGeneratorPort,
  now: Date,
): ThoughtBubbleDoc {
  return {
    _id: input.id ?? ids.cuid(),
    thoughtsBoardId: input.thoughtsBoardId,
    label: input.label ?? null,
    color: input.color ?? null,
    positionX: input.positionX,
    positionY: input.positionY,
    width: input.width ?? DEFAULT_BUBBLE_WIDTH,
    height: input.height ?? DEFAULT_BUBBLE_HEIGHT,
    thoughtBubbleId: input.thoughtBubbleId ?? null,
    createdAt: now,
    updatedAt: now,
  };
}

function buildThoughtBubbleUpdateSet(
  patch: UpdateThoughtBubbleRecordInput,
  updatedAt: Date,
): Partial<ThoughtBubbleDoc> {
  const fields: Partial<ThoughtBubbleDoc> = { updatedAt };
  for (const key of PATCHABLE_BUBBLE_KEYS) {
    copyDefined(fields, patch, key);
  }
  return fields;
}

export function createMongoThoughtBubbleRepository(
  db: Db,
  clock: ClockPort,
  ids: IdGeneratorPort,
  session?: ClientSession,
): ThoughtBubbleRepository {
  const collection = db.collection<ThoughtBubbleDoc>(MONGO_COLLECTIONS.thoughtBubbles);
  const opts = sessionOptions(session);

  return {
    async findById(id): Promise<ThoughtBubbleEntity | null> {
      const doc = await collection.findOne({ _id: id }, opts);
      return doc ? mapThoughtBubbleEntity(doc) : null;
    },

    async findByIds(targetIds): Promise<ThoughtBubbleEntity[]> {
      if (targetIds.length === 0) {
        return [];
      }
      const docs = await collection.find({ _id: { $in: targetIds } }, opts).toArray();
      return docs.map(mapThoughtBubbleEntity);
    },

    async listByBoard(thoughtsBoardId): Promise<ThoughtBubbleEntity[]> {
      const docs = await collection.find({ thoughtsBoardId }, opts).toArray();
      return docs.map(mapThoughtBubbleEntity);
    },

    async create(input: CreateThoughtBubbleRecordInput): Promise<ThoughtBubbleEntity> {
      const doc = buildThoughtBubbleDoc(input, ids, clock.now());
      await collection.insertOne(doc, opts);
      return mapThoughtBubbleEntity(doc);
    },

    async createMany(inputs: CreateThoughtBubbleRecordInput[]): Promise<ThoughtBubbleEntity[]> {
      if (inputs.length === 0) {
        return [];
      }
      const now = clock.now();
      const docs = inputs.map((input) => buildThoughtBubbleDoc(input, ids, now));
      await collection.insertMany(docs, opts);
      return docs.map(mapThoughtBubbleEntity);
    },

    async update(id, patch: UpdateThoughtBubbleRecordInput): Promise<ThoughtBubbleEntity> {
      const updated = await collection.findOneAndUpdate(
        { _id: id },
        { $set: buildThoughtBubbleUpdateSet(patch, clock.now()) },
        { returnDocument: 'after', ...opts },
      );
      if (!updated) {
        throw new Error(`ThoughtBubble ${id} not found`);
      }
      return mapThoughtBubbleEntity(updated);
    },

    async clearParentReference(parentIds): Promise<number> {
      if (parentIds.length === 0) {
        return 0;
      }
      const result = await collection.updateMany(
        { thoughtBubbleId: { $in: parentIds } },
        { $set: { thoughtBubbleId: null, updatedAt: clock.now() } },
        opts,
      );
      return result.modifiedCount;
    },

    async deleteById(id): Promise<void> {
      await collection.deleteOne({ _id: id }, opts);
    },

    async deleteByIds(targetIds): Promise<number> {
      if (targetIds.length === 0) {
        return 0;
      }
      const result = await collection.deleteMany({ _id: { $in: targetIds } }, opts);
      return result.deletedCount;
    },

    async deleteByBoard(thoughtsBoardId): Promise<number> {
      const result = await collection.deleteMany({ thoughtsBoardId }, opts);
      return result.deletedCount;
    },
  };
}
