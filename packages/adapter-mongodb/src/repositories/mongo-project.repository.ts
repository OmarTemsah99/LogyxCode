import type { ProjectEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  CreateProjectRecordInput,
  IdGeneratorPort,
  ListProjectsParams,
  ProjectRepository,
  UpdateProjectRecordInput,
} from '@logyx/core/ports';
import type { ClientSession, Db, Filter } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import {
  loadAuthorsById,
  mapProjectEntity,
  sessionOptions,
  type DocumentDoc,
  type ProjectDoc,
} from './types.js';

function buildProjectListFilter(params: ListProjectsParams): Filter<ProjectDoc> {
  const includeDeleted = params.includeDeleted ?? false;
  const filter: Filter<ProjectDoc> = {};
  if (params.organizationId !== undefined) {
    filter.organizationId = params.organizationId;
  }
  if (!includeDeleted) {
    filter.deletedAt = null;
  }
  return filter;
}

function buildProjectUpdateSet(
  patch: UpdateProjectRecordInput,
  updatedAt: Date,
): Partial<ProjectDoc> {
  const fields: Partial<ProjectDoc> = { updatedAt };
  if (patch.name !== undefined) {
    fields.name = patch.name;
  }
  if (patch.position !== undefined) {
    fields.position = patch.position;
  }
  return fields;
}

async function hydrateProjects(
  db: Db,
  docs: ProjectDoc[],
  session?: ClientSession,
): Promise<ProjectEntity[]> {
  if (docs.length === 0) {
    return [];
  }
  const authors = await loadAuthorsById(
    db,
    docs.map((doc) => doc.authorId),
    session,
  );
  return docs.map((doc) => mapProjectEntity(doc, authors.get(doc.authorId) ?? null));
}

async function hydrateSingleProject(
  db: Db,
  doc: ProjectDoc | null,
  session?: ClientSession,
): Promise<ProjectEntity | null> {
  if (!doc) {
    return null;
  }
  const [hydrated] = await hydrateProjects(db, [doc], session);
  return hydrated ?? null;
}

export function createMongoProjectRepository(
  db: Db,
  clock: ClockPort,
  ids: IdGeneratorPort,
  session?: ClientSession,
): ProjectRepository {
  const collection = db.collection<ProjectDoc>(MONGO_COLLECTIONS.projects);
  const documents = db.collection<DocumentDoc>(MONGO_COLLECTIONS.documents);
  const opts = sessionOptions(session);

  const requireUpdated = async (
    projectId: string,
    setFields: Partial<ProjectDoc>,
  ): Promise<ProjectEntity> => {
    const updated = await collection.findOneAndUpdate(
      { _id: projectId },
      { $set: setFields },
      { returnDocument: 'after', ...opts },
    );
    const hydrated = await hydrateSingleProject(db, updated, session);
    if (!hydrated) {
      throw new Error(`Project ${projectId} not found`);
    }
    return hydrated;
  };

  return {
    async findById(projectId, options): Promise<ProjectEntity | null> {
      const includeDeleted = options?.includeDeleted ?? true;
      const filter: Filter<ProjectDoc> = includeDeleted
        ? { _id: projectId }
        : { _id: projectId, deletedAt: null };
      const doc = await collection.findOne(filter, opts);
      return hydrateSingleProject(db, doc, session);
    },

    async list(params: ListProjectsParams): Promise<ProjectEntity[]> {
      if (params.take === 0) {
        return [];
      }
      let cursor = collection
        .find(buildProjectListFilter(params), opts)
        .sort({ createdAt: -1, _id: -1 });
      if (params.skip !== undefined) {
        cursor = cursor.skip(params.skip);
      }
      if (params.take !== undefined) {
        cursor = cursor.limit(params.take);
      }
      const docs = await cursor.toArray();
      return hydrateProjects(db, docs, session);
    },

    async countActiveByWorkspace(organizationId): Promise<number> {
      return collection.countDocuments({ organizationId, deletedAt: null }, opts);
    },

    async create(input: CreateProjectRecordInput): Promise<ProjectEntity> {
      const now = clock.now();
      const doc: ProjectDoc = {
        _id: input.id ?? ids.cuid(),
        name: input.name,
        authorId: input.authorId,
        organizationId: input.organizationId,
        position: input.position ?? 0,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      await collection.insertOne(doc, opts);
      const hydrated = await hydrateSingleProject(db, doc, session);
      if (!hydrated) {
        throw new Error(`Failed to reload created project ${doc._id}`);
      }
      return hydrated;
    },

    update: (projectId, patch) =>
      requireUpdated(projectId, buildProjectUpdateSet(patch, clock.now())),

    softDelete: (projectId, deletedAt) =>
      requireUpdated(projectId, { deletedAt, updatedAt: clock.now() }),

    restore: (projectId) =>
      requireUpdated(projectId, { deletedAt: null, updatedAt: clock.now() }),

    async listDeletedByWorkspace(organizationId, since): Promise<ProjectEntity[]> {
      const docs = await collection
        .find({ organizationId, deletedAt: { $ne: null, $gte: since } }, opts)
        .sort({ deletedAt: -1, _id: -1 })
        .toArray();
      return hydrateProjects(db, docs, session);
    },

    async purgeExpired(cutoff): Promise<number> {
      const result = await collection.deleteMany(
        { deletedAt: { $ne: null, $lte: cutoff } },
        opts,
      );
      return result.deletedCount;
    },

    async countActiveDocuments(projectId): Promise<number> {
      return documents.countDocuments({ projectId, deletedAt: null }, opts);
    },

    async hardDelete(projectId): Promise<void> {
      await collection.deleteOne({ _id: projectId }, opts);
    },

    async deleteDeletedByAuthor(authorId): Promise<number> {
      const result = await collection.deleteMany(
        { authorId, deletedAt: { $ne: null } },
        opts,
      );
      return result.deletedCount;
    },
  };
}
