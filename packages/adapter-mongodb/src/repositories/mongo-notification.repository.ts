import type {
  NotificationEntity,
  NotificationWithActor,
  UserEntity,
} from '@logyx/core/domain';
import type {
  ClockPort,
  CreateNotificationRecordInput,
  IdGeneratorPort,
  NotificationExistsQuery,
  NotificationRepository,
} from '@logyx/core/ports';
import type { ClientSession, Db, Filter } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import {
  loadUsersById,
  mapNotificationEntity,
  mapNotificationWithActor,
  sessionOptions,
  type NotificationDoc,
} from './types.js';

const DEFAULT_NOTIFICATION_LIMIT = 50;

function resolveActorName(actor: UserEntity | undefined): string {
  return actor?.name || actor?.email || 'Unknown';
}

function buildNotificationDoc(
  input: CreateNotificationRecordInput,
  clock: ClockPort,
  ids: IdGeneratorPort,
): NotificationDoc {
  return {
    _id: input.id ?? ids.cuid(),
    userId: input.userId,
    actorId: input.actorId,
    type: input.type,
    message: input.message,
    action: input.action,
    priority: input.priority ?? null,
    projectId: input.projectId ?? null,
    ticketId: input.ticketId ?? null,
    ticketTitle: input.ticketTitle ?? null,
    docId: input.docId ?? null,
    docName: input.docName ?? null,
    boardId: input.boardId ?? null,
    metadata: input.metadata ? { ...input.metadata } : {},
    read: input.read ?? false,
    createdAt: input.createdAt ?? clock.now(),
  };
}

async function hydrateNotifications(
  db: Db,
  docs: NotificationDoc[],
  session?: ClientSession,
): Promise<NotificationWithActor[]> {
  if (docs.length === 0) {
    return [];
  }
  const actors = await loadUsersById(
    db,
    docs.map((doc) => doc.actorId),
    session,
  );
  return docs.map((doc) =>
    mapNotificationWithActor(doc, resolveActorName(actors.get(doc.actorId))),
  );
}

export function createMongoNotificationRepository(
  db: Db,
  clock: ClockPort,
  ids: IdGeneratorPort,
  session?: ClientSession,
): NotificationRepository {
  const collection = db.collection<NotificationDoc>(MONGO_COLLECTIONS.notifications);
  const opts = sessionOptions(session);

  return {
    async create(input: CreateNotificationRecordInput): Promise<NotificationWithActor> {
      const doc = buildNotificationDoc(input, clock, ids);
      await collection.insertOne(doc, opts);
      const [hydrated] = await hydrateNotifications(db, [doc], session);
      return hydrated!;
    },

    async createMany(
      inputs: CreateNotificationRecordInput[],
    ): Promise<NotificationWithActor[]> {
      if (inputs.length === 0) {
        return [];
      }
      const docs = inputs.map((input) => buildNotificationDoc(input, clock, ids));
      await collection.insertMany(docs, opts);
      return hydrateNotifications(db, docs, session);
    },

    async listByUser(
      userId: string,
      limit = DEFAULT_NOTIFICATION_LIMIT,
    ): Promise<NotificationWithActor[]> {
      if (limit <= 0) {
        return [];
      }
      const docs = await collection
        .find({ userId }, opts)
        .sort({ createdAt: -1, _id: -1 })
        .limit(limit)
        .toArray();
      return hydrateNotifications(db, docs, session);
    },

    async exists(query: NotificationExistsQuery): Promise<boolean> {
      const filter: Filter<NotificationDoc> = {
        actorId: query.actorId,
        type: query.type,
        ...(query.docId ? { docId: query.docId } : {}),
      };
      const existing = await collection.findOne(filter, {
        projection: { _id: 1 },
        ...opts,
      });
      return existing !== null;
    },

    async deleteByIdForUser(
      id: string,
      userId: string,
    ): Promise<NotificationEntity | null> {
      const deleted = await collection.findOneAndDelete({ _id: id, userId }, opts);
      return deleted ? mapNotificationEntity(deleted) : null;
    },

    async deleteAllByUser(userId: string): Promise<number> {
      const result = await collection.deleteMany({ userId }, opts);
      return result.deletedCount;
    },
  };
}
