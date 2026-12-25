import {
  UploadContext,
  type FolderSummary,
  type ProjectSummary,
  type UploadEntity,
  type UploadWithRelations,
  type UserProfileSummary,
} from '@logyx/core/domain';
import type {
  ClockPort,
  CreateUploadRecordInput,
  IdGeneratorPort,
  UpdateUploadRecordInput,
  UploadRepository,
} from '@logyx/core/ports';
import type { ClientSession, Db, Filter } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import {
  listWorkspaceProjectIds,
  mapFolderSummary,
  mapProjectSummary,
  mapUploadDoc,
  mapUserProfileSummary,
  sessionOptions,
  type DocumentDoc,
  type FolderDoc,
  type ProjectDoc,
  type UploadDoc,
  type UserDoc,
} from './types.js';

function nonNullIds(values: Array<string | null | undefined>): string[] {
  const result = new Set<string>();
  for (const value of values) {
    if (value) {
      result.add(value);
    }
  }
  return [...result];
}

async function buildWorkspaceUploadFilter(
  db: Db,
  workspaceId: string,
  session?: ClientSession,
): Promise<Filter<UploadDoc> | null> {
  const projectIds = await listWorkspaceProjectIds(db, workspaceId, session);
  if (projectIds.length === 0) {
    return null;
  }
  const opts = sessionOptions(session);
  const docs = await db
    .collection<DocumentDoc>(MONGO_COLLECTIONS.documents)
    .find({ projectId: { $in: projectIds } }, { projection: { _id: 1 }, ...opts })
    .toArray();
  const folders = await db
    .collection<FolderDoc>(MONGO_COLLECTIONS.folders)
    .find({ projectId: { $in: projectIds } }, { projection: { _id: 1 }, ...opts })
    .toArray();

  const clauses: Array<Filter<UploadDoc>> = [{ projectId: { $in: projectIds } }];
  if (docs.length > 0) {
    clauses.push({ documentId: { $in: docs.map((doc) => doc._id) } });
  }
  if (folders.length > 0) {
    clauses.push({ folderId: { $in: folders.map((folder) => folder._id) } });
  }
  return { $or: clauses };
}

async function loadProjectsById(
  db: Db,
  projectIds: string[],
  session?: ClientSession,
): Promise<Map<string, ProjectSummary>> {
  const map = new Map<string, ProjectSummary>();
  if (projectIds.length === 0) {
    return map;
  }
  const docs = await db
    .collection<ProjectDoc>(MONGO_COLLECTIONS.projects)
    .find({ _id: { $in: projectIds } }, sessionOptions(session))
    .toArray();
  for (const doc of docs) {
    map.set(doc._id, mapProjectSummary(doc));
  }
  return map;
}

async function loadUsersById(
  db: Db,
  userIds: string[],
  session?: ClientSession,
): Promise<Map<string, UserProfileSummary>> {
  const map = new Map<string, UserProfileSummary>();
  if (userIds.length === 0) {
    return map;
  }
  const docs = await db
    .collection<UserDoc>(MONGO_COLLECTIONS.users)
    .find({ _id: { $in: userIds } }, sessionOptions(session))
    .toArray();
  for (const doc of docs) {
    map.set(doc._id, mapUserProfileSummary(doc));
  }
  return map;
}

async function hydrateUploadRelations(
  db: Db,
  uploads: UploadDoc[],
  session?: ClientSession,
): Promise<UploadWithRelations[]> {
  if (uploads.length === 0) {
    return [];
  }
  const opts = sessionOptions(session);
  const docIds = nonNullIds(uploads.map((upload) => upload.documentId));
  const folderIds = nonNullIds(uploads.map((upload) => upload.folderId));

  const docs =
    docIds.length > 0
      ? await db
          .collection<DocumentDoc>(MONGO_COLLECTIONS.documents)
          .find(
            { _id: { $in: docIds } },
            { projection: { _id: 1, name: 1, projectId: 1 }, ...opts },
          )
          .toArray()
      : [];
  const folders =
    folderIds.length > 0
      ? await db
          .collection<FolderDoc>(MONGO_COLLECTIONS.folders)
          .find({ _id: { $in: folderIds } }, opts)
          .toArray()
      : [];

  const allProjectIds = nonNullIds([
    ...uploads.map((upload) => upload.projectId),
    ...docs.map((doc) => doc.projectId),
    ...folders.map((folder) => folder.projectId),
  ]);
  const users = await loadUsersById(
    db,
    nonNullIds(uploads.map((upload) => upload.uploadedBy)),
    session,
  );
  const projects = await loadProjectsById(db, allProjectIds, session);

  const docMap = new Map<string, DocumentDoc>(docs.map((doc) => [doc._id, doc]));
  const folderMap = new Map<string, FolderSummary>(
    folders.map((folder) => [
      folder._id,
      mapFolderSummary(folder, projects.get(folder.projectId) ?? null),
    ]),
  );

  return uploads.map((upload) => {
    const linkedDoc = upload.documentId ? docMap.get(upload.documentId) : undefined;
    return {
      ...mapUploadDoc(upload),
      user: users.get(upload.uploadedBy) ?? null,
      project: upload.projectId ? (projects.get(upload.projectId) ?? null) : null,
      document: linkedDoc
        ? {
            id: linkedDoc._id,
            name: linkedDoc.name,
            projectId: linkedDoc.projectId,
            project: projects.get(linkedDoc.projectId) ?? null,
          }
        : null,
      folder: upload.folderId ? (folderMap.get(upload.folderId) ?? null) : null,
    };
  });
}

function buildUploadUpdateSet(
  patch: UpdateUploadRecordInput,
  updatedAt: Date,
): Partial<UploadDoc> {
  const fields: Partial<UploadDoc> = { updatedAt };
  if (patch.filename !== undefined) {
    fields.filename = patch.filename;
  }
  if (patch.folderId !== undefined) {
    fields.folderId = patch.folderId;
  }
  if (patch.url !== undefined) {
    fields.url = patch.url;
  }
  return fields;
}

export function createMongoUploadRepository(
  db: Db,
  clock: ClockPort,
  ids: IdGeneratorPort,
  session?: ClientSession,
): UploadRepository {
  const collection = db.collection<UploadDoc>(MONGO_COLLECTIONS.uploads);
  const opts = sessionOptions(session);

  return {
    async findById(id, options): Promise<UploadEntity | null> {
      const filter: Filter<UploadDoc> = options?.includeDeleted
        ? { _id: id }
        : { _id: id, deletedAt: null };
      const doc = await collection.findOne(filter, opts);
      return doc ? mapUploadDoc(doc) : null;
    },

    async findByKey(key, options): Promise<UploadEntity | null> {
      const filter: Filter<UploadDoc> = options?.includeDeleted
        ? { key }
        : { key, deletedAt: null };
      const doc = await collection.findOne(filter, opts);
      return doc ? mapUploadDoc(doc) : null;
    },

    async findByIdWithRelations(id): Promise<UploadWithRelations | null> {
      const doc = await collection.findOne({ _id: id }, opts);
      if (!doc) {
        return null;
      }
      const [hydrated] = await hydrateUploadRelations(db, [doc], session);
      return hydrated ?? null;
    },

    async create(input: CreateUploadRecordInput): Promise<UploadEntity> {
      const now = clock.now();
      const doc: UploadDoc = {
        _id: input.id ?? ids.cuid(),
        key: input.key,
        url: input.url,
        filename: input.filename,
        mimeType: input.mimeType,
        size: input.size,
        type: input.type,
        context: input.context,
        uploadedBy: input.uploadedBy,
        documentId: input.documentId ?? null,
        projectId: input.projectId ?? null,
        folderId: input.folderId ?? null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      await collection.insertOne(doc, opts);
      return mapUploadDoc(doc);
    },

    async update(id, patch): Promise<UploadEntity> {
      const updated = await collection.findOneAndUpdate(
        { _id: id },
        { $set: buildUploadUpdateSet(patch, clock.now()) },
        { returnDocument: 'after', ...opts },
      );
      if (!updated) {
        throw new Error(`Upload ${id} not found`);
      }
      return mapUploadDoc(updated);
    },

    async softDelete(id, deletedAt): Promise<void> {
      await collection.updateOne(
        { _id: id },
        { $set: { deletedAt, updatedAt: clock.now() } },
        opts,
      );
    },

    async restore(id): Promise<void> {
      await collection.updateOne(
        { _id: id },
        { $set: { deletedAt: null, updatedAt: clock.now() } },
        opts,
      );
    },

    async hardDelete(id): Promise<void> {
      await collection.deleteOne({ _id: id }, opts);
    },

    async hardDeleteManyByIds(targetIds): Promise<number> {
      if (targetIds.length === 0) {
        return 0;
      }
      const result = await collection.deleteMany({ _id: { $in: targetIds } }, opts);
      return result.deletedCount;
    },

    async listDeletedByWorkspace(workspaceId): Promise<UploadWithRelations[]> {
      const scopeFilter = await buildWorkspaceUploadFilter(db, workspaceId, session);
      if (!scopeFilter) {
        return [];
      }
      const docs = await collection
        .find({ deletedAt: { $ne: null }, ...scopeFilter }, opts)
        .sort({ deletedAt: -1 })
        .toArray();
      return hydrateUploadRelations(db, docs, session);
    },

    async listDeletedByUploader(userId): Promise<UploadEntity[]> {
      const docs = await collection
        .find({ uploadedBy: userId, deletedAt: { $ne: null } }, opts)
        .toArray();
      return docs.map(mapUploadDoc);
    },

    async listExpiredDeleted(cutoff): Promise<UploadEntity[]> {
      const docs = await collection
        .find({ deletedAt: { $ne: null, $lte: cutoff } }, opts)
        .toArray();
      return docs.map(mapUploadDoc);
    },

    async listByDocument(documentId): Promise<UploadEntity[]> {
      const docs = await collection
        .find({ documentId, deletedAt: null }, opts)
        .sort({ createdAt: -1 })
        .toArray();
      return docs.map(mapUploadDoc);
    },

    async listByProject(projectId): Promise<UploadEntity[]> {
      const docs = await collection
        .find({ projectId, deletedAt: null }, opts)
        .sort({ createdAt: -1 })
        .toArray();
      return docs.map(mapUploadDoc);
    },

    async listInlineByDocument(documentId): Promise<UploadEntity[]> {
      const docs = await collection
        .find({ documentId, context: UploadContext.EDITOR_INLINE }, opts)
        .toArray();
      return docs.map(mapUploadDoc);
    },

    async listByUploaderAndContext(userId, context): Promise<UploadEntity[]> {
      const docs = await collection
        .find({ uploadedBy: userId, context }, opts)
        .toArray();
      return docs.map(mapUploadDoc);
    },

    async sumActiveSizeByWorkspace(workspaceId): Promise<number> {
      const scopeFilter = await buildWorkspaceUploadFilter(db, workspaceId, session);
      if (!scopeFilter) {
        return 0;
      }
      const result = await collection
        .aggregate<{ total: number }>(
          [
            { $match: { deletedAt: null, ...scopeFilter } },
            { $group: { _id: null, total: { $sum: '$size' } } },
          ],
          opts,
        )
        .toArray();
      return result[0]?.total ?? 0;
    },
  };
}
