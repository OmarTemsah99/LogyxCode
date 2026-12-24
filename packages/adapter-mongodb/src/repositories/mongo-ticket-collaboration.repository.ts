import type {
  TicketAssigneeEntity,
  TicketAssigneeWithUser,
  TicketCommentEntity,
  TicketCommentWithAuthor,
} from '@logyx/core/domain';
import type {
  ClockPort,
  CreateTicketCommentRecordInput,
  IdGeneratorPort,
  TicketCollaborationRepository,
} from '@logyx/core/ports';
import type { ClientSession, Db } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import {
  loadUsersById,
  mapTicketAssigneeEntity,
  mapTicketCommentEntity,
  sessionOptions,
  type TicketAssigneeDoc,
  type TicketCommentDoc,
  type TicketWatcherDoc,
} from './types.js';

export function createMongoTicketCollaborationRepository(
  db: Db,
  clock: ClockPort,
  ids: IdGeneratorPort,
  session?: ClientSession,
): TicketCollaborationRepository {
  const assignees = db.collection<TicketAssigneeDoc>(MONGO_COLLECTIONS.ticketAssignees);
  const watchers = db.collection<TicketWatcherDoc>(MONGO_COLLECTIONS.ticketWatchers);
  const comments = db.collection<TicketCommentDoc>(MONGO_COLLECTIONS.ticketComments);
  const opts = sessionOptions(session);

  return {
    async replaceAssignees(ticketId, userIds): Promise<TicketAssigneeEntity[]> {
      await assignees.deleteMany({ ticketId }, opts);
      const uniqueIds = [...new Set(userIds)];
      if (uniqueIds.length === 0) {
        return [];
      }
      const docs: TicketAssigneeDoc[] = uniqueIds.map((userId) => ({
        _id: ids.cuid(),
        ticketId,
        userId,
      }));
      await assignees.insertMany(docs, opts);
      return docs.map(mapTicketAssigneeEntity);
    },

    async findAssigneesByTicketIds(ticketIds): Promise<TicketAssigneeWithUser[]> {
      if (ticketIds.length === 0) {
        return [];
      }
      const docs = await assignees
        .find({ ticketId: { $in: ticketIds } }, opts)
        .toArray();
      if (docs.length === 0) {
        return [];
      }
      const users = await loadUsersById(
        db,
        docs.map((doc) => doc.userId),
        session,
      );
      const result: TicketAssigneeWithUser[] = [];
      for (const doc of docs) {
        const user = users.get(doc.userId);
        if (user) {
          result.push({ ...mapTicketAssigneeEntity(doc), user });
        }
      }
      return result;
    },

    async findWatcherUserIds(ticketId): Promise<string[]> {
      const docs = await watchers
        .find({ ticketId }, { projection: { userId: 1 }, ...opts })
        .toArray();
      return docs.map((doc) => doc.userId);
    },

    async toggleWatcher(ticketId, userId): Promise<{ added: boolean }> {
      const existing = await watchers.findOne(
        { ticketId, userId },
        { projection: { _id: 1 }, ...opts },
      );
      if (existing) {
        await watchers.deleteMany({ ticketId, userId }, opts);
        return { added: false };
      }
      await watchers.insertOne({ _id: ids.cuid(), ticketId, userId }, opts);
      return { added: true };
    },

    async addComment(
      input: CreateTicketCommentRecordInput,
    ): Promise<TicketCommentWithAuthor> {
      const users = await loadUsersById(db, [input.authorId], session);
      const author = users.get(input.authorId);
      if (!author) {
        throw new Error(`User ${input.authorId} not found`);
      }
      const now = clock.now();
      const doc: TicketCommentDoc = {
        _id: input.id ?? ids.cuid(),
        ticketId: input.ticketId,
        authorId: input.authorId,
        content: input.content,
        createdAt: now,
        updatedAt: now,
      };
      await comments.insertOne(doc, opts);
      return { ...mapTicketCommentEntity(doc), author };
    },

    async findCommentById(id): Promise<TicketCommentEntity | null> {
      const doc = await comments.findOne({ _id: id }, opts);
      return doc ? mapTicketCommentEntity(doc) : null;
    },

    async deleteComment(id): Promise<boolean> {
      const result = await comments.deleteOne({ _id: id }, opts);
      return result.deletedCount > 0;
    },
  };
}
