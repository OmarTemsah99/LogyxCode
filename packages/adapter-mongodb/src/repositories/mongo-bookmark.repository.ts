import type { BookmarkEntity, DocumentEntity } from '@logyx/core/domain';
import type {
  BookmarkRepository,
  ClockPort,
  CreateBookmarkRecordInput,
  IdGeneratorPort,
} from '@logyx/core/ports';
import type { ClientSession, Db, Filter } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import {
  loadAuthorsById,
  mapBookmarkDoc,
  mapDocumentDoc,
  sessionOptions,
  type BookmarkDoc,
  type DocumentDoc,
} from './types.js';

async function hydrateBookmarkDocuments(
  db: Db,
  bookmarks: BookmarkDoc[],
  session?: ClientSession,
): Promise<Map<string, DocumentEntity>> {
  const docIds = [...new Set(bookmarks.map((bookmark) => bookmark.documentId))];
  const map = new Map<string, DocumentEntity>();
  if (docIds.length === 0) {
    return map;
  }
  const docs = await db
    .collection<DocumentDoc>(MONGO_COLLECTIONS.documents)
    .find(
      { _id: { $in: docIds } },
      { projection: { content: 0, rawContent: 0 }, ...sessionOptions(session) },
    )
    .toArray();
  const authors = await loadAuthorsById(
    db,
    docs.map((doc) => doc.authorId),
    session,
  );
  for (const doc of docs) {
    map.set(doc._id, mapDocumentDoc(doc, false, authors.get(doc.authorId) ?? null));
  }
  return map;
}

export function createMongoBookmarkRepository(
  db: Db,
  clock: ClockPort,
  ids: IdGeneratorPort,
  session?: ClientSession,
): BookmarkRepository {
  const collection = db.collection<BookmarkDoc>(MONGO_COLLECTIONS.bookmarks);
  const opts = sessionOptions(session);

  return {
    async findByUserAndDocument(userId, documentId): Promise<BookmarkEntity | null> {
      const doc = await collection.findOne({ userId, documentId }, opts);
      return doc ? mapBookmarkDoc(doc) : null;
    },

    async create(input: CreateBookmarkRecordInput): Promise<BookmarkEntity> {
      const doc: BookmarkDoc = {
        _id: input.id ?? ids.cuid(),
        userId: input.userId,
        documentId: input.documentId,
        projectId: input.projectId,
        createdAt: clock.now(),
      };
      await collection.insertOne(doc, opts);
      return mapBookmarkDoc(doc);
    },

    async deleteById(id): Promise<void> {
      await collection.deleteOne({ _id: id }, opts);
    },

    async listByUser(userId, projectId): Promise<BookmarkEntity[]> {
      const filter: Filter<BookmarkDoc> = projectId ? { userId, projectId } : { userId };
      const docs = await collection
        .find(filter, opts)
        .sort({ createdAt: -1 })
        .toArray();
      if (docs.length === 0) {
        return [];
      }
      const docMap = await hydrateBookmarkDocuments(db, docs, session);
      return docs.map((bookmark) =>
        mapBookmarkDoc(bookmark, docMap.get(bookmark.documentId) ?? null),
      );
    },
  };
}
