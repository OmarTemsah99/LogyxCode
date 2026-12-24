import type { FokeraEntity, ThoughtBubbleEntity } from '@logyx/core/domain';
import type { EntityBatchReadPort } from '@logyx/core/ports';
import type { ClientSession, Db } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import {
  mapFokeraEntity,
  mapThoughtBubbleEntity,
  sessionOptions,
  type DocumentDoc,
  type FokeraDoc,
  type ThoughtBubbleDoc,
} from './types.js';

export function createMongoEntityBatchAdapter(
  db: Db,
  session?: ClientSession,
): EntityBatchReadPort {
  const fokeras = db.collection<FokeraDoc>(MONGO_COLLECTIONS.fokeras);
  const bubbles = db.collection<ThoughtBubbleDoc>(MONGO_COLLECTIONS.thoughtBubbles);
  const documents = db.collection<DocumentDoc>(MONGO_COLLECTIONS.documents);
  const opts = sessionOptions(session);

  return {
    async findFokerasByBubbleIds(bubbleIds: string[]): Promise<FokeraEntity[]> {
      if (bubbleIds.length === 0) {
        return [];
      }
      const docs = await fokeras
        .find({ thoughtBubbleId: { $in: bubbleIds } }, opts)
        .toArray();
      return docs.map((doc) => mapFokeraEntity(doc, true));
    },

    async findSubBubblesByBubbleIds(bubbleIds: string[]): Promise<ThoughtBubbleEntity[]> {
      if (bubbleIds.length === 0) {
        return [];
      }
      const docs = await bubbles
        .find({ thoughtBubbleId: { $in: bubbleIds } }, opts)
        .toArray();
      return docs.map(mapThoughtBubbleEntity);
    },

    async findFokerasByBoardIds(boardIds: string[]): Promise<FokeraEntity[]> {
      if (boardIds.length === 0) {
        return [];
      }
      const docs = await fokeras
        .find({ thoughtsBoardId: { $in: boardIds } }, opts)
        .toArray();
      return docs.map((doc) => mapFokeraEntity(doc, true));
    },

    async findBubblesByBoardIds(boardIds: string[]): Promise<ThoughtBubbleEntity[]> {
      if (boardIds.length === 0) {
        return [];
      }
      const docs = await bubbles
        .find({ thoughtsBoardId: { $in: boardIds } }, opts)
        .toArray();
      return docs.map(mapThoughtBubbleEntity);
    },

    async countActiveDocumentsByProjectIds(
      projectIds: string[],
    ): Promise<Record<string, number>> {
      if (projectIds.length === 0) {
        return {};
      }
      const uniqueIds = [...new Set(projectIds)];
      const counts: Record<string, number> = {};
      for (const projectId of uniqueIds) {
        counts[projectId] = 0;
      }
      const rows = await documents
        .aggregate<{ _id: string; count: number }>(
          [
            { $match: { projectId: { $in: uniqueIds }, deletedAt: null } },
            { $group: { _id: '$projectId', count: { $sum: 1 } } },
          ],
          opts,
        )
        .toArray();
      for (const row of rows) {
        counts[row._id] = row.count;
      }
      return counts;
    },
  };
}
