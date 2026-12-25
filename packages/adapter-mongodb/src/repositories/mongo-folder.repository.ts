import type { FolderEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  CreateFolderRecordInput,
  FolderRepository,
  IdGeneratorPort,
  ListFoldersParams,
  UpdateFolderRecordInput,
} from '@logyx/core/ports';
import type { ClientSession, Db, Filter } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import {
  listWorkspaceProjectIds,
  loadAuthorsById,
  mapFolderEntity,
  mapProjectSummary,
  sessionOptions,
  type FolderDoc,
  type ProjectDoc,
} from './types.js';

function buildFolderListFilter(params: ListFoldersParams): Filter<FolderDoc> {
  const includeDeleted = params.includeDeleted ?? false;
  const filter: Filter<FolderDoc> = {};
  if (params.projectId !== undefined) {
    filter.projectId = params.projectId;
  }
  if (!includeDeleted) {
    filter.deletedAt = null;
  }
  return filter;
}

function buildFolderUpdateSet(
  patch: UpdateFolderRecordInput,
  updatedAt: Date,
): Partial<FolderDoc> {
  const fields: Partial<FolderDoc> = { updatedAt };
  if (patch.name !== undefined) {
    fields.name = patch.name;
  }
  if (patch.parentId !== undefined) {
    fields.parentId = patch.parentId;
  }
  return fields;
}

async function hydrateFolders(
  db: Db,
  docs: FolderDoc[],
  session?: ClientSession,
): Promise<FolderEntity[]> {
  if (docs.length === 0) {
    return [];
  }
  const authors = await loadAuthorsById(
    db,
    docs.map((doc) => doc.authorId),
    session,
  );
  return docs.map((doc) => mapFolderEntity(doc, authors.get(doc.authorId) ?? null));
}

async function hydrateSingleFolder(
  db: Db,
  doc: FolderDoc | null,
  includeProject: boolean,
  session?: ClientSession,
): Promise<FolderEntity | null> {
  if (!doc) {
    return null;
  }
  const authors = await loadAuthorsById(db, [doc.authorId], session);
  if (!includeProject) {
    return mapFolderEntity(doc, authors.get(doc.authorId) ?? null);
  }
  const projectDoc = await db
    .collection<ProjectDoc>(MONGO_COLLECTIONS.projects)
    .findOne({ _id: doc.projectId }, sessionOptions(session));
  return mapFolderEntity(
    doc,
    authors.get(doc.authorId) ?? null,
    projectDoc ? mapProjectSummary(projectDoc) : null,
  );
}

export function createMongoFolderRepository(
  db: Db,
  clock: ClockPort,
  ids: IdGeneratorPort,
  session?: ClientSession,
): FolderRepository {
  const collection = db.collection<FolderDoc>(MONGO_COLLECTIONS.folders);
  const opts = sessionOptions(session);

  const requireUpdated = async (
    folderId: string,
    setFields: Partial<FolderDoc>,
  ): Promise<FolderEntity> => {
    const updated = await collection.findOneAndUpdate(
      { _id: folderId },
      { $set: setFields },
      { returnDocument: 'after', ...opts },
    );
    const hydrated = await hydrateSingleFolder(db, updated, false, session);
    if (!hydrated) {
      throw new Error(`Folder ${folderId} not found`);
    }
    return hydrated;
  };

  return {
    async findById(folderId, options): Promise<FolderEntity | null> {
      const includeDeleted = options?.includeDeleted ?? true;
      const includeProject = options?.includeProject ?? true;
      const filter: Filter<FolderDoc> = includeDeleted
        ? { _id: folderId }
        : { _id: folderId, deletedAt: null };
      const doc = await collection.findOne(filter, opts);
      return hydrateSingleFolder(db, doc, includeProject, session);
    },

    async list(params: ListFoldersParams): Promise<FolderEntity[]> {
      if (params.take === 0) {
        return [];
      }
      let cursor = collection
        .find(buildFolderListFilter(params), opts)
        .sort({ createdAt: -1, _id: -1 });
      if (params.skip !== undefined) {
        cursor = cursor.skip(params.skip);
      }
      if (params.take !== undefined) {
        cursor = cursor.limit(params.take);
      }
      const docs = await cursor.toArray();
      return hydrateFolders(db, docs, session);
    },

    async create(input: CreateFolderRecordInput): Promise<FolderEntity> {
      const now = clock.now();
      const doc: FolderDoc = {
        _id: input.id ?? ids.cuid(),
        name: input.name,
        authorId: input.authorId,
        projectId: input.projectId,
        parentId: input.parentId ?? null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      await collection.insertOne(doc, opts);
      const hydrated = await hydrateSingleFolder(db, doc, false, session);
      if (!hydrated) {
        throw new Error(`Failed to reload created folder ${doc._id}`);
      }
      return hydrated;
    },

    update: (folderId, patch) =>
      requireUpdated(folderId, buildFolderUpdateSet(patch, clock.now())),

    softDelete: (folderId, deletedAt) =>
      requireUpdated(folderId, { deletedAt, updatedAt: clock.now() }),

    restore: (folderId) =>
      requireUpdated(folderId, { deletedAt: null, updatedAt: clock.now() }),

    async listDeletedByWorkspace(organizationId, since): Promise<FolderEntity[]> {
      const projectIds = await listWorkspaceProjectIds(db, organizationId, session);
      if (projectIds.length === 0) {
        return [];
      }
      const docs = await collection
        .find(
          { projectId: { $in: projectIds }, deletedAt: { $ne: null, $gte: since } },
          opts,
        )
        .sort({ deletedAt: -1, _id: -1 })
        .toArray();
      return hydrateFolders(db, docs, session);
    },

    async purgeExpired(cutoff): Promise<number> {
      const result = await collection.deleteMany(
        { deletedAt: { $ne: null, $lte: cutoff } },
        opts,
      );
      return result.deletedCount;
    },

    async findParentId(folderId): Promise<string | null> {
      const doc = await collection.findOne(
        { _id: folderId },
        { projection: { parentId: 1 }, ...opts },
      );
      return doc?.parentId ?? null;
    },

    async hardDelete(folderId): Promise<void> {
      await collection.deleteOne({ _id: folderId }, opts);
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
