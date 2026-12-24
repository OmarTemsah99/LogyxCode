import type { FokeraEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  CreateFokeraRecordInput,
  FokeraRepository,
  IdGeneratorPort,
  ListFokerasByWorkspaceParams,
  UpdateFokeraRecordInput,
} from '@logyx/core/ports';
import type { ClientSession, Db } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import {
  listWorkspaceProjectIds,
  mapFokeraEntity,
  sessionOptions,
  type FokeraDoc,
  type ProjectDoc,
  type ThoughtsBoardDoc,
} from './types.js';

const DEFAULT_FOKERA_WIDTH = 400;
const DEFAULT_FOKERA_HEIGHT = 300;

interface FokeraUpdateOps {
  $set: Partial<FokeraDoc>;
  $unset?: { elementId: '' };
}

const PATCHABLE_FOKERA_KEYS = [
  'name',
  'content',
  'positionX',
  'positionY',
  'width',
  'height',
  'color',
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

function buildFokeraDoc(
  input: CreateFokeraRecordInput,
  ids: IdGeneratorPort,
  now: Date,
): FokeraDoc {
  // Omit null/undefined elementId so multiple legacy fokeras coexist under the sparse unique index.
  const doc: FokeraDoc = {
    _id: input.id ?? ids.cuid(),
    thoughtsBoardId: input.thoughtsBoardId,
    name: input.name ?? null,
    positionX: input.positionX,
    positionY: input.positionY,
    width: input.width ?? DEFAULT_FOKERA_WIDTH,
    height: input.height ?? DEFAULT_FOKERA_HEIGHT,
    color: input.color ?? null,
    thoughtBubbleId: input.thoughtBubbleId ?? null,
    createdAt: now,
    updatedAt: now,
  };
  if (input.elementId !== undefined && input.elementId !== null) {
    doc.elementId = input.elementId;
  }
  if (input.content !== undefined) {
    doc.content = input.content;
  }
  return doc;
}

function buildFokeraUpdateOps(
  patch: UpdateFokeraRecordInput,
  updatedAt: Date,
): FokeraUpdateOps {
  const fields: Partial<FokeraDoc> = { updatedAt };
  for (const key of PATCHABLE_FOKERA_KEYS) {
    copyDefined(fields, patch, key);
  }
  if (patch.elementId === null) {
    return { $set: fields, $unset: { elementId: '' } };
  }
  if (patch.elementId !== undefined) {
    fields.elementId = patch.elementId;
  }
  return { $set: fields };
}

async function resolveWorkspaceBoardIds(
  db: Db,
  organizationId: string,
  projectId: string | undefined,
  session?: ClientSession,
): Promise<string[]> {
  const opts = sessionOptions(session);
  let projectIds: string[];
  if (projectId !== undefined) {
    const project = await db
      .collection<ProjectDoc>(MONGO_COLLECTIONS.projects)
      .findOne({ _id: projectId, organizationId }, { projection: { _id: 1 }, ...opts });
    projectIds = project ? [project._id] : [];
  } else {
    projectIds = await listWorkspaceProjectIds(db, organizationId, session);
  }
  if (projectIds.length === 0) {
    return [];
  }
  const boards = await db
    .collection<ThoughtsBoardDoc>(MONGO_COLLECTIONS.thoughtsBoards)
    .find({ projectId: { $in: projectIds } }, { projection: { _id: 1 }, ...opts })
    .toArray();
  return boards.map((board) => board._id);
}

async function listFokerasByWorkspace(
  db: Db,
  params: ListFokerasByWorkspaceParams,
  session?: ClientSession,
): Promise<FokeraEntity[]> {
  const boardIds = await resolveWorkspaceBoardIds(
    db,
    params.organizationId,
    params.projectId,
    session,
  );
  if (boardIds.length === 0) {
    return [];
  }
  const includeContent = Boolean(params.includeContent);
  const projection = includeContent ? undefined : { content: 0 };
  const docs = await db
    .collection<FokeraDoc>(MONGO_COLLECTIONS.fokeras)
    .find(
      { thoughtsBoardId: { $in: boardIds } },
      { ...(projection ? { projection } : {}), ...sessionOptions(session) },
    )
    .sort({ createdAt: -1, _id: -1 })
    .toArray();
  return docs.map((doc) => mapFokeraEntity(doc, includeContent));
}

export function createMongoFokeraRepository(
  db: Db,
  clock: ClockPort,
  ids: IdGeneratorPort,
  session?: ClientSession,
): FokeraRepository {
  const collection = db.collection<FokeraDoc>(MONGO_COLLECTIONS.fokeras);
  const opts = sessionOptions(session);

  return {
    async findById(id): Promise<FokeraEntity | null> {
      const doc = await collection.findOne({ _id: id }, opts);
      return doc ? mapFokeraEntity(doc, true) : null;
    },

    async findByIds(targetIds): Promise<FokeraEntity[]> {
      if (targetIds.length === 0) {
        return [];
      }
      const docs = await collection.find({ _id: { $in: targetIds } }, opts).toArray();
      return docs.map((doc) => mapFokeraEntity(doc, true));
    },

    async findByElementId(elementId): Promise<FokeraEntity | null> {
      const doc = await collection.findOne({ elementId }, opts);
      return doc ? mapFokeraEntity(doc, true) : null;
    },

    async findByElementIds(elementIds): Promise<FokeraEntity[]> {
      if (elementIds.length === 0) {
        return [];
      }
      const docs = await collection.find({ elementId: { $in: elementIds } }, opts).toArray();
      return docs.map((doc) => mapFokeraEntity(doc, true));
    },

    async listByBoard(thoughtsBoardId): Promise<FokeraEntity[]> {
      const docs = await collection.find({ thoughtsBoardId }, opts).toArray();
      return docs.map((doc) => mapFokeraEntity(doc, true));
    },

    listByWorkspace: (params) => listFokerasByWorkspace(db, params, session),

    async create(input: CreateFokeraRecordInput): Promise<FokeraEntity> {
      const doc = buildFokeraDoc(input, ids, clock.now());
      await collection.insertOne(doc, opts);
      return mapFokeraEntity(doc, true);
    },

    async createMany(inputs: CreateFokeraRecordInput[]): Promise<FokeraEntity[]> {
      if (inputs.length === 0) {
        return [];
      }
      const now = clock.now();
      const docs = inputs.map((input) => buildFokeraDoc(input, ids, now));
      await collection.insertMany(docs, opts);
      return docs.map((doc) => mapFokeraEntity(doc, true));
    },

    async update(id, patch: UpdateFokeraRecordInput): Promise<FokeraEntity> {
      const updated = await collection.findOneAndUpdate(
        { _id: id },
        buildFokeraUpdateOps(patch, clock.now()),
        { returnDocument: 'after', ...opts },
      );
      if (!updated) {
        throw new Error(`Fokera ${id} not found`);
      }
      return mapFokeraEntity(updated, true);
    },

    async clearBubbleReference(bubbleIds): Promise<number> {
      if (bubbleIds.length === 0) {
        return 0;
      }
      const result = await collection.updateMany(
        { thoughtBubbleId: { $in: bubbleIds } },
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

    async deleteByElementId(elementId): Promise<void> {
      await collection.deleteOne({ elementId }, opts);
    },

    async deleteByBoard(thoughtsBoardId): Promise<number> {
      const result = await collection.deleteMany({ thoughtsBoardId }, opts);
      return result.deletedCount;
    },

    async deleteByBubbleIds(bubbleIds): Promise<number> {
      if (bubbleIds.length === 0) {
        return 0;
      }
      const result = await collection.deleteMany(
        { thoughtBubbleId: { $in: bubbleIds } },
        opts,
      );
      return result.deletedCount;
    },
  };
}
