import type { FokeraEntity, ThoughtBubbleEntity } from '@logyx/core/domain';
import type { EntityBatchReadPort } from '@logyx/core/ports';
import type { SqliteExecutor } from '../executor/sqlite-executor.js';
import { buildPlaceholders, parseDate, parseJson } from './row-mappers.js';

interface FokeraBatchRow {
  id: string;
  thoughtsBoardId: string;
  elementId: string | null;
  name: string | null;
  content: string | null;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  color: string | null;
  thoughtBubbleId: string | null;
  createdAt: string;
  updatedAt: string;
}

interface ThoughtBubbleBatchRow {
  id: string;
  thoughtsBoardId: string;
  label: string | null;
  color: string | null;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  thoughtBubbleId: string | null;
  createdAt: string;
  updatedAt: string;
}

const FOKERA_BATCH_SELECT = `
  SELECT
    "id", "thoughtsBoardId", "elementId", "name", "content",
    "positionX", "positionY", "width", "height", "color",
    "thoughtBubbleId", "createdAt", "updatedAt"
  FROM "Fokera"
`;

const BUBBLE_BATCH_SELECT = `
  SELECT
    "id", "thoughtsBoardId", "label", "color", "positionX", "positionY",
    "width", "height", "thoughtBubbleId", "createdAt", "updatedAt"
  FROM "ThoughtBubble"
`;

function mapFokeraBatchRow(row: FokeraBatchRow): FokeraEntity {
  return {
    id: row.id,
    thoughtsBoardId: row.thoughtsBoardId,
    elementId: row.elementId,
    name: row.name,
    content: parseJson(row.content),
    positionX: Number(row.positionX),
    positionY: Number(row.positionY),
    width: Number(row.width),
    height: Number(row.height),
    color: row.color,
    thoughtBubbleId: row.thoughtBubbleId,
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
  };
}

function mapBubbleBatchRow(row: ThoughtBubbleBatchRow): ThoughtBubbleEntity {
  return {
    id: row.id,
    thoughtsBoardId: row.thoughtsBoardId,
    label: row.label,
    color: row.color,
    positionX: Number(row.positionX),
    positionY: Number(row.positionY),
    width: Number(row.width),
    height: Number(row.height),
    thoughtBubbleId: row.thoughtBubbleId,
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
  };
}

export function createSqliteEntityBatchAdapter(
  executor: SqliteExecutor,
): EntityBatchReadPort {
  return {
    async findFokerasByBubbleIds(bubbleIds: string[]): Promise<FokeraEntity[]> {
      if (bubbleIds.length === 0) {
        return [];
      }
      const rows = await executor.query<FokeraBatchRow>(
        `${FOKERA_BATCH_SELECT} WHERE "thoughtBubbleId" IN (${buildPlaceholders(bubbleIds.length)})`,
        bubbleIds,
      );
      return rows.map(mapFokeraBatchRow);
    },

    async findSubBubblesByBubbleIds(
      bubbleIds: string[],
    ): Promise<ThoughtBubbleEntity[]> {
      if (bubbleIds.length === 0) {
        return [];
      }
      const rows = await executor.query<ThoughtBubbleBatchRow>(
        `${BUBBLE_BATCH_SELECT} WHERE "thoughtBubbleId" IN (${buildPlaceholders(bubbleIds.length)})`,
        bubbleIds,
      );
      return rows.map(mapBubbleBatchRow);
    },

    async findFokerasByBoardIds(boardIds: string[]): Promise<FokeraEntity[]> {
      if (boardIds.length === 0) {
        return [];
      }
      const rows = await executor.query<FokeraBatchRow>(
        `${FOKERA_BATCH_SELECT} WHERE "thoughtsBoardId" IN (${buildPlaceholders(boardIds.length)})`,
        boardIds,
      );
      return rows.map(mapFokeraBatchRow);
    },

    async findBubblesByBoardIds(
      boardIds: string[],
    ): Promise<ThoughtBubbleEntity[]> {
      if (boardIds.length === 0) {
        return [];
      }
      const rows = await executor.query<ThoughtBubbleBatchRow>(
        `${BUBBLE_BATCH_SELECT} WHERE "thoughtsBoardId" IN (${buildPlaceholders(boardIds.length)})`,
        boardIds,
      );
      return rows.map(mapBubbleBatchRow);
    },

    async countActiveDocumentsByProjectIds(
      projectIds: string[],
    ): Promise<Record<string, number>> {
      if (projectIds.length === 0) {
        return {};
      }
      const counts: Record<string, number> = {};
      for (const projectId of new Set(projectIds)) {
        counts[projectId] = 0;
      }
      const rows = await executor.query<{ projectId: string; total: number }>(
        `SELECT "projectId", COUNT(*) AS "total"
         FROM "Document"
         WHERE "deletedAt" IS NULL
           AND "projectId" IN (${buildPlaceholders(projectIds.length)})
         GROUP BY "projectId"`,
        projectIds,
      );
      for (const row of rows) {
        counts[row.projectId] = Number(row.total);
      }
      return counts;
    },
  };
}
