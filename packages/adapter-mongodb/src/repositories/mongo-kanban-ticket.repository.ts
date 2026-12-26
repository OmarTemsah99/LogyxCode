import {
  TicketPriority,
  type DocumentEntity,
  type FokeraEntity,
  type KanbanTicketCounts,
  type KanbanTicketDetails,
  type KanbanTicketEntity,
  type KanbanTicketListItem,
  type TicketAssigneeWithUser,
  type TicketAttachmentWithUpload,
  type TicketCommentWithAuthor,
  type TicketDocumentLinkWithDocument,
  type TicketFokeraLinkWithFokera,
  type UploadEntity,
  type UserEntity,
} from '@logyx/core/domain';
import type {
  ClockPort,
  CreateKanbanTicketRecordInput,
  IdGeneratorPort,
  KanbanTicketRepository,
  ListProjectTicketsOptions,
  UpdateKanbanTicketRecordInput,
} from '@logyx/core/ports';
import type { ClientSession, Db, Filter } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import {
  escapeRegex,
  loadUsersById,
  mapDocumentDoc,
  mapFokeraEntity,
  mapKanbanTicketEntity,
  mapTicketAssigneeEntity,
  mapTicketAttachmentEntity,
  mapTicketCommentEntity,
  mapTicketDocumentLinkEntity,
  mapTicketFokeraLinkEntity,
  mapTicketWatcherEntity,
  mapUploadDoc,
  sessionOptions,
  type DocumentDoc,
  type FokeraDoc,
  type KanbanTicketDoc,
  type TicketAssigneeDoc,
  type TicketAttachmentDoc,
  type TicketCommentDoc,
  type TicketDocumentLinkDoc,
  type TicketFokeraLinkDoc,
  type TicketWatcherDoc,
  type UploadDoc,
} from './types.js';

const PATCHABLE_TICKET_KEYS = [
  'title',
  'description',
  'priority',
  'position',
  'status',
  'dueDate',
  'completedAt',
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

function buildUpdateFields(
  patch: UpdateKanbanTicketRecordInput,
  updatedAt: Date,
): Partial<KanbanTicketDoc> {
  const fields: Partial<KanbanTicketDoc> = { updatedAt };
  for (const key of PATCHABLE_TICKET_KEYS) {
    copyDefined(fields, patch, key);
  }
  return fields;
}

export async function cascadeDeleteTicketChildren(
  db: Db,
  ticketIds: string[],
  session?: ClientSession,
): Promise<void> {
  if (ticketIds.length === 0) {
    return;
  }
  const opts = sessionOptions(session);
  const filter = { ticketId: { $in: ticketIds } };
  // Execute sequentially so every delete honors an active MongoDB ClientSession transaction.
  await db
    .collection<TicketAssigneeDoc>(MONGO_COLLECTIONS.ticketAssignees)
    .deleteMany(filter, opts);
  await db
    .collection<TicketAttachmentDoc>(MONGO_COLLECTIONS.ticketAttachments)
    .deleteMany(filter, opts);
  await db
    .collection<TicketCommentDoc>(MONGO_COLLECTIONS.ticketComments)
    .deleteMany(filter, opts);
  await db
    .collection<TicketDocumentLinkDoc>(MONGO_COLLECTIONS.ticketDocumentLinks)
    .deleteMany(filter, opts);
  await db
    .collection<TicketFokeraLinkDoc>(MONGO_COLLECTIONS.ticketFokeraLinks)
    .deleteMany(filter, opts);
  await db
    .collection<TicketWatcherDoc>(MONGO_COLLECTIONS.ticketWatchers)
    .deleteMany(filter, opts);
}

async function deleteTicketsByIds(
  db: Db,
  ticketIds: string[],
  session?: ClientSession,
): Promise<number> {
  if (ticketIds.length === 0) {
    return 0;
  }
  await cascadeDeleteTicketChildren(db, ticketIds, session);
  const result = await db
    .collection<KanbanTicketDoc>(MONGO_COLLECTIONS.kanbanTickets)
    .deleteMany({ _id: { $in: ticketIds } }, sessionOptions(session));
  return result.deletedCount;
}

async function loadUploadsById(
  db: Db,
  uploadIds: string[],
  session?: ClientSession,
): Promise<Map<string, UploadEntity>> {
  const uniqueIds = [...new Set(uploadIds)];
  const map = new Map<string, UploadEntity>();
  if (uniqueIds.length === 0) {
    return map;
  }
  const docs = await db
    .collection<UploadDoc>(MONGO_COLLECTIONS.uploads)
    .find({ _id: { $in: uniqueIds }, deletedAt: null }, sessionOptions(session))
    .toArray();
  for (const doc of docs) {
    map.set(doc._id, mapUploadDoc(doc));
  }
  return map;
}

async function loadDocumentsById(
  db: Db,
  documentIds: string[],
  session?: ClientSession,
): Promise<Map<string, DocumentEntity>> {
  const uniqueIds = [...new Set(documentIds)];
  const map = new Map<string, DocumentEntity>();
  if (uniqueIds.length === 0) {
    return map;
  }
  const docs = await db
    .collection<DocumentDoc>(MONGO_COLLECTIONS.documents)
    .find({ _id: { $in: uniqueIds } }, sessionOptions(session))
    .toArray();
  for (const doc of docs) {
    map.set(doc._id, mapDocumentDoc(doc, true, null));
  }
  return map;
}

async function loadFokerasById(
  db: Db,
  fokeraIds: string[],
  session?: ClientSession,
): Promise<Map<string, FokeraEntity>> {
  const uniqueIds = [...new Set(fokeraIds)];
  const map = new Map<string, FokeraEntity>();
  if (uniqueIds.length === 0) {
    return map;
  }
  const docs = await db
    .collection<FokeraDoc>(MONGO_COLLECTIONS.fokeras)
    .find({ _id: { $in: uniqueIds } }, sessionOptions(session))
    .toArray();
  for (const doc of docs) {
    map.set(doc._id, mapFokeraEntity(doc, true));
  }
  return map;
}

async function countGroupedByTicketId(
  db: Db,
  collectionName: string,
  ticketIds: string[],
  session?: ClientSession,
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (ticketIds.length === 0) {
    return counts;
  }
  const rows = await db
    .collection(collectionName)
    .aggregate<{ _id: string; count: number }>(
      [
        { $match: { ticketId: { $in: ticketIds } } },
        { $group: { _id: '$ticketId', count: { $sum: 1 } } },
      ],
      sessionOptions(session),
    )
    .toArray();
  for (const row of rows) {
    counts.set(row._id, row.count);
  }
  return counts;
}

function groupAssigneesByTicket(
  docs: TicketAssigneeDoc[],
  users: Map<string, UserEntity>,
): Map<string, TicketAssigneeWithUser[]> {
  const grouped = new Map<string, TicketAssigneeWithUser[]>();
  for (const doc of docs) {
    const user = users.get(doc.userId);
    if (!user) {
      continue;
    }
    const list = grouped.get(doc.ticketId) ?? [];
    list.push({ ...mapTicketAssigneeEntity(doc), user });
    grouped.set(doc.ticketId, list);
  }
  return grouped;
}

function hydrateWithUsers<TDoc extends { userId: string }, TEntity>(
  docs: TDoc[],
  users: Map<string, UserEntity>,
  mapDoc: (doc: TDoc) => TEntity,
): Array<TEntity & { user: UserEntity }> {
  const result: Array<TEntity & { user: UserEntity }> = [];
  for (const doc of docs) {
    const user = users.get(doc.userId);
    if (user) {
      result.push({ ...mapDoc(doc), user });
    }
  }
  return result;
}

function hydrateComments(
  docs: TicketCommentDoc[],
  users: Map<string, UserEntity>,
): TicketCommentWithAuthor[] {
  const result: TicketCommentWithAuthor[] = [];
  for (const doc of docs) {
    const author = users.get(doc.authorId);
    if (author) {
      result.push({ ...mapTicketCommentEntity(doc), author });
    }
  }
  return result;
}

function hydrateAttachments(
  docs: TicketAttachmentDoc[],
  uploads: Map<string, UploadEntity>,
): TicketAttachmentWithUpload[] {
  const result: TicketAttachmentWithUpload[] = [];
  for (const doc of docs) {
    const upload = uploads.get(doc.uploadId);
    if (upload) {
      result.push({ ...mapTicketAttachmentEntity(doc), upload });
    }
  }
  return result;
}

function hydrateDocumentLinks(
  docs: TicketDocumentLinkDoc[],
  documents: Map<string, DocumentEntity>,
): TicketDocumentLinkWithDocument[] {
  const result: TicketDocumentLinkWithDocument[] = [];
  for (const doc of docs) {
    const document = documents.get(doc.documentId);
    if (document) {
      result.push({ ...mapTicketDocumentLinkEntity(doc), document });
    }
  }
  return result;
}

function hydrateFokeraLinks(
  docs: TicketFokeraLinkDoc[],
  fokeras: Map<string, FokeraEntity>,
): TicketFokeraLinkWithFokera[] {
  const result: TicketFokeraLinkWithFokera[] = [];
  for (const doc of docs) {
    const fokera = fokeras.get(doc.fokeraId);
    if (fokera) {
      result.push({ ...mapTicketFokeraLinkEntity(doc), fokera });
    }
  }
  return result;
}

async function hydrateTicketDetails(
  db: Db,
  ticket: KanbanTicketDoc,
  session?: ClientSession,
): Promise<KanbanTicketDetails> {
  const opts = sessionOptions(session);
  const ticketId = ticket._id;

  const assigneeDocs = await db
    .collection<TicketAssigneeDoc>(MONGO_COLLECTIONS.ticketAssignees)
    .find({ ticketId }, opts)
    .toArray();
  const commentDocs = await db
    .collection<TicketCommentDoc>(MONGO_COLLECTIONS.ticketComments)
    .find({ ticketId }, opts)
    .sort({ createdAt: 1, _id: 1 })
    .toArray();
  const attachmentDocs = await db
    .collection<TicketAttachmentDoc>(MONGO_COLLECTIONS.ticketAttachments)
    .find({ ticketId }, opts)
    .toArray();
  const documentLinkDocs = await db
    .collection<TicketDocumentLinkDoc>(MONGO_COLLECTIONS.ticketDocumentLinks)
    .find({ ticketId }, opts)
    .toArray();
  const fokeraLinkDocs = await db
    .collection<TicketFokeraLinkDoc>(MONGO_COLLECTIONS.ticketFokeraLinks)
    .find({ ticketId }, opts)
    .toArray();
  const watcherDocs = await db
    .collection<TicketWatcherDoc>(MONGO_COLLECTIONS.ticketWatchers)
    .find({ ticketId }, opts)
    .toArray();

  const userIds = [
    ticket.authorId,
    ...assigneeDocs.map((doc) => doc.userId),
    ...commentDocs.map((doc) => doc.authorId),
    ...watcherDocs.map((doc) => doc.userId),
  ];
  const users = await loadUsersById(db, userIds, session);
  const uploads = await loadUploadsById(
    db,
    attachmentDocs.map((doc) => doc.uploadId),
    session,
  );
  const documents = await loadDocumentsById(
    db,
    documentLinkDocs.map((doc) => doc.documentId),
    session,
  );
  const fokeras = await loadFokerasById(
    db,
    fokeraLinkDocs.map((doc) => doc.fokeraId),
    session,
  );

  const author = users.get(ticket.authorId);
  return {
    ...mapKanbanTicketEntity(ticket, true),
    ...(author ? { author } : {}),
    assignees: hydrateWithUsers(assigneeDocs, users, mapTicketAssigneeEntity),
    comments: hydrateComments(commentDocs, users),
    attachments: hydrateAttachments(attachmentDocs, uploads),
    documentLinks: hydrateDocumentLinks(documentLinkDocs, documents),
    fokeraLinks: hydrateFokeraLinks(fokeraLinkDocs, fokeras),
    watchers: hydrateWithUsers(watcherDocs, users, mapTicketWatcherEntity),
  };
}

async function listProjectTickets(
  db: Db,
  projectId: string,
  options: ListProjectTicketsOptions | undefined,
  session?: ClientSession,
): Promise<KanbanTicketListItem[]> {
  const opts = sessionOptions(session);
  const includeDescription = options?.includeDescription !== false;
  const projection = includeDescription ? undefined : { description: 0 };
  const docs = await db
    .collection<KanbanTicketDoc>(MONGO_COLLECTIONS.kanbanTickets)
    .find(
      { projectId },
      { ...(projection ? { projection } : {}), ...opts },
    )
    .sort({ position: 1, _id: 1 })
    .toArray();
  if (docs.length === 0) {
    return [];
  }

  const ticketIds = docs.map((doc) => doc._id);
  const assigneeDocs = options?.includeAssignees
    ? await db
        .collection<TicketAssigneeDoc>(MONGO_COLLECTIONS.ticketAssignees)
        .find({ ticketId: { $in: ticketIds } }, opts)
        .toArray()
    : [];

  const userIds: string[] = [];
  if (options?.includeAuthor) {
    userIds.push(...docs.map((doc) => doc.authorId));
  }
  if (options?.includeAssignees) {
    userIds.push(...assigneeDocs.map((doc) => doc.userId));
  }
  const users = await loadUsersById(db, userIds, session);
  const assigneesByTicket = options?.includeAssignees
    ? groupAssigneesByTicket(assigneeDocs, users)
    : new Map<string, TicketAssigneeWithUser[]>();

  const commentCounts = options?.includeCounts
    ? await countGroupedByTicketId(db, MONGO_COLLECTIONS.ticketComments, ticketIds, session)
    : new Map<string, number>();
  const attachmentCounts = new Map<string, number>();
  if (options?.includeCounts && ticketIds.length > 0) {
    const attLinks = await db
      .collection<TicketAttachmentDoc>(MONGO_COLLECTIONS.ticketAttachments)
      .find({ ticketId: { $in: ticketIds } }, opts)
      .toArray();
    const activeUploads = await loadUploadsById(
      db,
      attLinks.map((link) => link.uploadId),
      session,
    );
    for (const link of attLinks) {
      if (activeUploads.has(link.uploadId)) {
        attachmentCounts.set(
          link.ticketId,
          (attachmentCounts.get(link.ticketId) ?? 0) + 1,
        );
      }
    }
  }

  return docs.map((doc): KanbanTicketListItem => {
    const item: KanbanTicketListItem = mapKanbanTicketEntity(doc, includeDescription);
    if (options?.includeAuthor) {
      const author = users.get(doc.authorId);
      if (author) {
        item.author = author;
      }
    }
    if (options?.includeAssignees) {
      item.assignees = assigneesByTicket.get(doc._id) ?? [];
    }
    if (options?.includeCounts) {
      const counts: KanbanTicketCounts = {
        comments: commentCounts.get(doc._id) ?? 0,
        attachments: attachmentCounts.get(doc._id) ?? 0,
      };
      item._count = counts;
    }
    return item;
  });
}

export function createMongoKanbanTicketRepository(
  db: Db,
  clock: ClockPort,
  ids: IdGeneratorPort,
  session?: ClientSession,
): KanbanTicketRepository {
  const collection = db.collection<KanbanTicketDoc>(MONGO_COLLECTIONS.kanbanTickets);
  const opts = sessionOptions(session);

  return {
    async findById(id): Promise<KanbanTicketEntity | null> {
      const doc = await collection.findOne({ _id: id }, opts);
      return doc ? mapKanbanTicketEntity(doc, true) : null;
    },

    async findByIdHydrated(id): Promise<KanbanTicketDetails | null> {
      const doc = await collection.findOne({ _id: id }, opts);
      if (!doc) {
        return null;
      }
      return hydrateTicketDetails(db, doc, session);
    },

    listByProject: (projectId, options) =>
      listProjectTickets(db, projectId, options, session),

    async listCompletedCandidates(
      completedColumnIds,
      statusPrefix = 'col_cmp_',
    ): Promise<KanbanTicketEntity[]> {
      const orClauses: Array<Filter<KanbanTicketDoc>> = [];
      if (completedColumnIds.length > 0) {
        orClauses.push({ status: { $in: completedColumnIds } });
      }
      orClauses.push({ status: { $regex: `^${escapeRegex(statusPrefix)}` } });
      const filter: Filter<KanbanTicketDoc> =
        orClauses.length === 1 ? orClauses[0]! : { $or: orClauses };
      const docs = await collection.find(filter, opts).toArray();
      return docs.map((doc) => mapKanbanTicketEntity(doc, true));
    },

    async getMaxPosition(projectId, status): Promise<number | null> {
      const docs = await collection
        .find({ projectId, status }, { projection: { position: 1 }, ...opts })
        .sort({ position: -1 })
        .limit(1)
        .toArray();
      return docs[0]?.position ?? null;
    },

    async create(input: CreateKanbanTicketRecordInput): Promise<KanbanTicketEntity> {
      const now = clock.now();
      const doc: KanbanTicketDoc = {
        _id: input.id ?? ids.cuid(),
        title: input.title,
        description: input.description ?? null,
        priority: input.priority ?? TicketPriority.MEDIUM,
        position: input.position,
        projectId: input.projectId,
        authorId: input.authorId,
        status: input.status,
        dueDate: input.dueDate ?? null,
        completedAt: input.completedAt ?? null,
        createdAt: now,
        updatedAt: now,
      };
      await collection.insertOne(doc, opts);
      return mapKanbanTicketEntity(doc, true);
    },

    async update(id, data: UpdateKanbanTicketRecordInput): Promise<KanbanTicketEntity> {
      const updated = await collection.findOneAndUpdate(
        { _id: id },
        { $set: buildUpdateFields(data, clock.now()) },
        { returnDocument: 'after', ...opts },
      );
      if (!updated) {
        throw new Error(`KanbanTicket ${id} not found`);
      }
      return mapKanbanTicketEntity(updated, true);
    },

    async delete(id): Promise<boolean> {
      const deleted = await collection.findOneAndDelete({ _id: id }, opts);
      if (!deleted) {
        return false;
      }
      await cascadeDeleteTicketChildren(db, [id], session);
      return true;
    },

    async deleteMany(targetIds): Promise<number> {
      if (targetIds.length === 0) {
        return 0;
      }
      const matched = await collection
        .find({ _id: { $in: targetIds } }, { projection: { _id: 1 }, ...opts })
        .toArray();
      return deleteTicketsByIds(
        db,
        matched.map((doc) => doc._id),
        session,
      );
    },

    async deleteByProjectAndStatuses(projectId, statuses): Promise<number> {
      if (statuses.length === 0) {
        return 0;
      }
      const matched = await collection
        .find(
          { projectId, status: { $in: statuses } },
          { projection: { _id: 1 }, ...opts },
        )
        .toArray();
      return deleteTicketsByIds(
        db,
        matched.map((doc) => doc._id),
        session,
      );
    },
  };
}
