import type { FokeraEntity, ThoughtBubbleEntity } from '@logyx/core/domain';
import type { EntityBatchReadPort } from '@logyx/core/ports';
import {
  mapFokeraEntity,
  mapThoughtBubbleEntity,
  toString,
} from '../types/mappers.js';
import type { Prisma8ClientLike } from '../types/prisma8-client.js';

function uniqueNonEmptyIds(values: readonly string[]): string[] {
  return Array.from(new Set(values.filter((value) => value.length > 0)));
}

export function createPrismaEntityBatchAdapter(
  client: Prisma8ClientLike,
): EntityBatchReadPort {
  const fokeras = (): Prisma8ClientLike['orm']['public']['Fokera'] =>
    client.orm.public.Fokera;
  const bubbles = (): Prisma8ClientLike['orm']['public']['ThoughtBubble'] =>
    client.orm.public.ThoughtBubble;
  const documents = (): Prisma8ClientLike['orm']['public']['Document'] =>
    client.orm.public.Document;

  return {
    async findFokerasByBubbleIds(bubbleIds: string[]): Promise<FokeraEntity[]> {
      const ids = uniqueNonEmptyIds(bubbleIds);
      if (ids.length === 0) {
        return [];
      }
      const rows =
        (await fokeras().where((f) => f.thoughtBubbleId.in(ids)).all()) ?? [];
      return rows.map(mapFokeraEntity);
    },

    async findSubBubblesByBubbleIds(
      bubbleIds: string[],
    ): Promise<ThoughtBubbleEntity[]> {
      const ids = uniqueNonEmptyIds(bubbleIds);
      if (ids.length === 0) {
        return [];
      }
      const rows =
        (await bubbles().where((b) => b.thoughtBubbleId.in(ids)).all()) ?? [];
      return rows.map(mapThoughtBubbleEntity);
    },

    async findFokerasByBoardIds(boardIds: string[]): Promise<FokeraEntity[]> {
      const ids = uniqueNonEmptyIds(boardIds);
      if (ids.length === 0) {
        return [];
      }
      const rows =
        (await fokeras().where((f) => f.thoughtsBoardId.in(ids)).all()) ?? [];
      return rows.map(mapFokeraEntity);
    },

    async findBubblesByBoardIds(
      boardIds: string[],
    ): Promise<ThoughtBubbleEntity[]> {
      const ids = uniqueNonEmptyIds(boardIds);
      if (ids.length === 0) {
        return [];
      }
      const rows =
        (await bubbles().where((b) => b.thoughtsBoardId.in(ids)).all()) ?? [];
      return rows.map(mapThoughtBubbleEntity);
    },

    async countActiveDocumentsByProjectIds(
      projectIds: string[],
    ): Promise<Record<string, number>> {
      const ids = uniqueNonEmptyIds(projectIds);
      if (ids.length === 0) {
        return {};
      }
      const counts: Record<string, number> = {};
      for (const projectId of ids) {
        counts[projectId] = 0;
      }
      const rows =
        (await documents()
          .where((d) => d.projectId.in(ids))
          .where((d) => d.deletedAt.isNull())
          .select('projectId')
          .all()) ?? [];
      for (const row of rows) {
        const projectId = toString(row.projectId);
        counts[projectId] = (counts[projectId] ?? 0) + 1;
      }
      return counts;
    },
  };
}
