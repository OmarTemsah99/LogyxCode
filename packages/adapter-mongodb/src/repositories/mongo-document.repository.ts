import type {
  DocumentEntity,
  DocumentLinkEntity,
  DocumentOperationEntity,
  ProjectGraphSnapshot,
} from '@logyx/core/domain';
import type {
  ClockPort,
  CreateDocumentOperationInput,
  CreateDocumentRecordInput,
  DocumentRepository,
  IdGeneratorPort,
  ListDocumentsParams,
  ProjectGraphReadPort,
  UpdateDocumentRecordInput,
} from '@logyx/core/ports';
import type { ClientSession, Db, Filter } from 'mongodb';
import { MONGO_COLLECTIONS, nextSequence } from '../migrations/indexes.js';
import {
  listWorkspaceProjectIds,
  loadAuthorsById,
  mapDocumentDoc,
  mapLinkDoc,
  mapOperationDoc,
  sessionOptions,
  type BookmarkDoc,
  type DocumentDoc,
  type DocumentLinkDoc,
  type DocumentOperationDoc,
  type KanbanTicketDoc,
  type ProjectDoc,
  type TicketDocumentLinkDoc,
  type TicketFokeraLinkDoc,
  type UploadDoc,
} from './types.js';

interface DocumentUpdateOps {
  $set: Partial<DocumentDoc>;
  $unset?: { shareToken: '' };
}

const PATCHABLE_DOC_KEYS = [
  'name',
  'content',
  'rawContent',
  'projectId',
  'folderId',
  'isPublic',
  'version',
  'updatedBy',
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

function buildDocumentUpdateOps(
  patch: UpdateDocumentRecordInput,
  updatedAt: Date,
): DocumentUpdateOps {
  const fields: Partial<DocumentDoc> = { updatedAt };
  for (const key of PATCHABLE_DOC_KEYS) {
    copyDefined(fields, patch, key);
  }
  if (patch.shareToken === null) {
    return { $set: fields, $unset: { shareToken: '' } };
  }
  if (patch.shareToken !== undefined) {
    fields.shareToken = patch.shareToken;
  }
  return { $set: fields };
}

async function hydrateDocuments(
  db: Db,
  docs: DocumentDoc[],
  includeContent: boolean,
  session?: ClientSession,
): Promise<DocumentEntity[]> {
  if (docs.length === 0) {
    return [];
  }
  const authors = await loadAuthorsById(
    db,
    docs.map((doc) => doc.authorId),
    session,
  );
  return docs.map((doc) =>
    mapDocumentDoc(doc, includeContent, authors.get(doc.authorId) ?? null),
  );
}

async function hydrateSingleDocument(
  db: Db,
  doc: DocumentDoc | null,
  includeContent: boolean,
  session?: ClientSession,
): Promise<DocumentEntity | null> {
  if (!doc) {
    return null;
  }
  const [hydrated] = await hydrateDocuments(db, [doc], includeContent, session);
  return hydrated ?? null;
}

async function resolveListProjectFilter(
  db: Db,
  workspaceId: string,
  projectId: string | undefined,
  session?: ClientSession,
): Promise<string[] | null> {
  if (projectId) {
    const project = await db
      .collection<ProjectDoc>(MONGO_COLLECTIONS.projects)
      .findOne(
        { _id: projectId, organizationId: workspaceId },
        { projection: { _id: 1 }, ...sessionOptions(session) },
      );
    return project ? [project._id] : null;
  }
  const projectIds = await listWorkspaceProjectIds(db, workspaceId, session);
  return projectIds.length > 0 ? projectIds : null;
}

async function cascadeDeleteDocuments(
  db: Db,
  documentIds: string[],
  session?: ClientSession,
): Promise<void> {
  if (documentIds.length === 0) {
    return;
  }
  const opts = sessionOptions(session);
  await db
    .collection<DocumentOperationDoc>(MONGO_COLLECTIONS.documentOperations)
    .deleteMany({ docId: { $in: documentIds } }, opts);
  await db
    .collection<DocumentLinkDoc>(MONGO_COLLECTIONS.documentLinks)
    .deleteMany(
      { $or: [{ sourceId: { $in: documentIds } }, { targetId: { $in: documentIds } }] },
      opts,
    );
  await db
    .collection<BookmarkDoc>(MONGO_COLLECTIONS.bookmarks)
    .deleteMany({ documentId: { $in: documentIds } }, opts);
  await db
    .collection<UploadDoc>(MONGO_COLLECTIONS.uploads)
    .updateMany({ documentId: { $in: documentIds } }, { $set: { documentId: null } }, opts);
}

async function listDocuments(
  db: Db,
  params: ListDocumentsParams,
  session?: ClientSession,
): Promise<DocumentEntity[]> {
  if (params.take === 0) {
    return [];
  }
  const projectIds = await resolveListProjectFilter(
    db,
    params.workspaceId,
    params.projectId,
    session,
  );
  if (!projectIds) {
    return [];
  }
  const includeContent = Boolean(params.includeContent);
  const projection = includeContent ? undefined : { content: 0, rawContent: 0 };
  let cursor = db
    .collection<DocumentDoc>(MONGO_COLLECTIONS.documents)
    .find(
      { projectId: { $in: projectIds }, deletedAt: null },
      { ...(projection ? { projection } : {}), ...sessionOptions(session) },
    )
    .sort({ createdAt: -1, sid: -1 });
  if (params.skip !== undefined) {
    cursor = cursor.skip(params.skip);
  }
  if (params.take !== undefined) {
    cursor = cursor.limit(params.take);
  }
  const docs = await cursor.toArray();
  return hydrateDocuments(db, docs, includeContent, session);
}

async function findLinkedDocuments(
  db: Db,
  filter: Filter<DocumentLinkDoc>,
  pickId: (link: DocumentLinkDoc) => string,
  session?: ClientSession,
): Promise<DocumentEntity[]> {
  const opts = sessionOptions(session);
  const links = await db
    .collection<DocumentLinkDoc>(MONGO_COLLECTIONS.documentLinks)
    .find(filter, opts)
    .toArray();
  const targetIds = [...new Set(links.map(pickId))];
  if (targetIds.length === 0) {
    return [];
  }
  const docs = await db
    .collection<DocumentDoc>(MONGO_COLLECTIONS.documents)
    .find({ _id: { $in: targetIds } }, opts)
    .toArray();
  return hydrateDocuments(db, docs, true, session);
}

export function createMongoDocumentRepository(
  db: Db,
  clock: ClockPort,
  ids: IdGeneratorPort,
  session?: ClientSession,
): DocumentRepository {
  const documents = db.collection<DocumentDoc>(MONGO_COLLECTIONS.documents);
  const operations = db.collection<DocumentOperationDoc>(MONGO_COLLECTIONS.documentOperations);
  const links = db.collection<DocumentLinkDoc>(MONGO_COLLECTIONS.documentLinks);
  const opts = sessionOptions(session);

  const requireUpdated = async (
    id: string,
    updateOps: DocumentUpdateOps,
  ): Promise<DocumentEntity> => {
    const updated = await documents.findOneAndUpdate(
      { _id: id },
      updateOps,
      { returnDocument: 'after', ...opts },
    );
    if (!updated) {
      throw new Error(`Document ${id} not found`);
    }
    const hydrated = await hydrateSingleDocument(db, updated, true, session);
    if (!hydrated) {
      throw new Error(`Document ${id} not found`);
    }
    return hydrated;
  };

  return {
    async findById(id, options): Promise<DocumentEntity | null> {
      const filter: Filter<DocumentDoc> = options?.includeDeleted
        ? { _id: id }
        : { _id: id, deletedAt: null };
      const doc = await documents.findOne(filter, opts);
      return hydrateSingleDocument(db, doc, true, session);
    },

    async findBySid(sid, options): Promise<DocumentEntity | null> {
      const filter: Filter<DocumentDoc> = options?.includeDeleted
        ? { sid }
        : { sid, deletedAt: null };
      const doc = await documents.findOne(filter, opts);
      return hydrateSingleDocument(db, doc, true, session);
    },

    async findByShareToken(shareToken): Promise<DocumentEntity | null> {
      const doc = await documents.findOne(
        { shareToken, isPublic: true, deletedAt: null },
        opts,
      );
      return hydrateSingleDocument(db, doc, true, session);
    },

    list: (params) => listDocuments(db, params, session),

    async listDeletedByWorkspace(workspaceId, since): Promise<DocumentEntity[]> {
      const projectIds = await listWorkspaceProjectIds(db, workspaceId, session);
      if (projectIds.length === 0) {
        return [];
      }
      const docs = await documents
        .find(
          { projectId: { $in: projectIds }, deletedAt: { $ne: null, $gte: since } },
          opts,
        )
        .sort({ deletedAt: -1 })
        .toArray();
      return hydrateDocuments(db, docs, true, session);
    },

    async create(input: CreateDocumentRecordInput): Promise<DocumentEntity> {
      const now = clock.now();
      const sid = await nextSequence(db, 'document_sid', session);
      const doc: DocumentDoc = {
        _id: input.id ?? ids.cuid(),
        sid,
        name: input.name,
        content: input.content ?? null,
        rawContent: input.rawContent ?? null,
        authorId: input.authorId,
        projectId: input.projectId,
        folderId: input.folderId ?? null,
        isPublic: false,
        version: 1,
        updatedBy: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      await documents.insertOne(doc, opts);
      const hydrated = await hydrateSingleDocument(db, doc, true, session);
      if (!hydrated) {
        throw new Error(`Failed to reload created document ${doc._id}`);
      }
      return hydrated;
    },

    update: (id, patch) => requireUpdated(id, buildDocumentUpdateOps(patch, clock.now())),

    softDelete: (id, deletedAt) =>
      requireUpdated(id, { $set: { deletedAt, updatedAt: clock.now() } }),

    restore: (id) =>
      requireUpdated(id, { $set: { deletedAt: null, updatedAt: clock.now() } }),

    async hardDelete(id): Promise<void> {
      await cascadeDeleteDocuments(db, [id], session);
      await documents.deleteOne({ _id: id }, opts);
    },

    async deleteDeletedByAuthor(authorId): Promise<number> {
      const filter: Filter<DocumentDoc> = { authorId, deletedAt: { $ne: null } };
      const matched = await documents
        .find(filter, { projection: { _id: 1 }, ...opts })
        .toArray();
      const matchedIds = matched.map((doc) => doc._id);
      if (matchedIds.length === 0) {
        return 0;
      }
      await cascadeDeleteDocuments(db, matchedIds, session);
      const result = await documents.deleteMany({ _id: { $in: matchedIds } }, opts);
      return result.deletedCount;
    },

    async purgeExpired(cutoff): Promise<number> {
      const filter: Filter<DocumentDoc> = { deletedAt: { $ne: null, $lte: cutoff } };
      const matched = await documents
        .find(filter, { projection: { _id: 1 }, ...opts })
        .toArray();
      const matchedIds = matched.map((doc) => doc._id);
      if (matchedIds.length === 0) {
        return 0;
      }
      await cascadeDeleteDocuments(db, matchedIds, session);
      const result = await documents.deleteMany({ _id: { $in: matchedIds } }, opts);
      return result.deletedCount;
    },

    async createOperations(ops: CreateDocumentOperationInput[]): Promise<void> {
      if (ops.length === 0) {
        return;
      }
      const createdAt = clock.now();
      const docs: DocumentOperationDoc[] = ops.map((op) => ({
        _id: ids.cuid(),
        docId: op.docId,
        blockId: op.blockId,
        userId: op.userId,
        opType: op.opType,
        beforeData: op.beforeData ?? null,
        afterData: op.afterData ?? null,
        createdAt,
      }));
      await operations.insertMany(docs, opts);
    },

    async listOperations(docId): Promise<DocumentOperationEntity[]> {
      const docs = await operations
        .find({ docId }, opts)
        .sort({ createdAt: 1 })
        .toArray();
      return docs.map(mapOperationDoc);
    },

    async purgeExpiredOperations(cutoff): Promise<number> {
      const result = await operations.deleteMany({ createdAt: { $lte: cutoff } }, opts);
      return result.deletedCount;
    },

    async listLinksBySource(sourceId): Promise<DocumentLinkEntity[]> {
      const docs = await links
        .find({ sourceId }, opts)
        .sort({ createdAt: 1 })
        .toArray();
      return docs.map(mapLinkDoc);
    },

    async replaceLinks(sourceId, projectId, toAdd, toRemove): Promise<void> {
      if (toRemove.length > 0) {
        await links.deleteMany({ sourceId, targetId: { $in: toRemove } }, opts);
      }
      const createdAt = clock.now();
      for (const targetId of new Set(toAdd)) {
        await links.updateOne(
          { sourceId, targetId },
          {
            $setOnInsert: {
              _id: ids.cuid(),
              sourceId,
              targetId,
              projectId,
              createdAt,
            },
          },
          { upsert: true, ...opts },
        );
      }
    },

    listBacklinkDocuments: (documentId) =>
      findLinkedDocuments(db, { targetId: documentId }, (link) => link.sourceId, session),

    listOutgoingLinkDocuments: (documentId) =>
      findLinkedDocuments(db, { sourceId: documentId }, (link) => link.targetId, session),
  };
}

export function createMongoProjectGraphReadPort(
  db: Db,
  session?: ClientSession,
): ProjectGraphReadPort {
  const opts = sessionOptions(session);
  return {
    async loadSnapshot(projectId, workspaceId): Promise<ProjectGraphSnapshot> {
      const project = await db
        .collection<ProjectDoc>(MONGO_COLLECTIONS.projects)
        .findOne({ _id: projectId, organizationId: workspaceId }, { projection: { _id: 1 }, ...opts });
      if (!project) {
        return {
          documents: [],
          documentLinks: [],
          tickets: [],
          ticketDocumentLinks: [],
          ticketFokeraLinks: [],
          fokeras: [],
          boardElements: [],
        };
      }
      const docs = await db
        .collection<DocumentDoc>(MONGO_COLLECTIONS.documents)
        .find(
          { projectId, deletedAt: null },
          { projection: { _id: 1, name: 1 }, ...opts },
        )
        .toArray();
      const linkDocs = await db
        .collection<DocumentLinkDoc>(MONGO_COLLECTIONS.documentLinks)
        .find({ projectId }, { projection: { sourceId: 1, targetId: 1 }, ...opts })
        .toArray();
      const ticketDocs = await db
        .collection<KanbanTicketDoc>(MONGO_COLLECTIONS.kanbanTickets)
        .find({ projectId }, { projection: { _id: 1, title: 1 }, ...opts })
        .toArray();
      const ticketIds = ticketDocs.map((ticket) => ticket._id);
      const ticketDocumentLinkDocs =
        ticketIds.length > 0
          ? await db
              .collection<TicketDocumentLinkDoc>(MONGO_COLLECTIONS.ticketDocumentLinks)
              .find(
                { ticketId: { $in: ticketIds } },
                { projection: { ticketId: 1, documentId: 1 }, ...opts },
              )
              .toArray()
          : [];
      const ticketFokeraLinkDocs =
        ticketIds.length > 0
          ? await db
              .collection<TicketFokeraLinkDoc>(MONGO_COLLECTIONS.ticketFokeraLinks)
              .find(
                { ticketId: { $in: ticketIds } },
                { projection: { ticketId: 1, fokeraId: 1 }, ...opts },
              )
              .toArray()
          : [];
      return {
        documents: docs.map((doc) => ({ id: doc._id, name: doc.name })),
        documentLinks: linkDocs.map((link) => ({
          sourceId: link.sourceId,
          targetId: link.targetId,
        })),
        tickets: ticketDocs.map((ticket) => ({ id: ticket._id, title: ticket.title })),
        ticketDocumentLinks: ticketDocumentLinkDocs.map((link) => ({
          ticketId: link.ticketId,
          documentId: link.documentId,
        })),
        ticketFokeraLinks: ticketFokeraLinkDocs.map((link) => ({
          ticketId: link.ticketId,
          fokeraId: link.fokeraId,
        })),
        fokeras: [],
        boardElements: [],
      };
    },
  };
}
