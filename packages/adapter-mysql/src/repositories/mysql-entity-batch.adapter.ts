import type {
  FokeraEntity,
  ThoughtBubbleEntity,
} from '@logyx/core/domain';
import type { EntityBatchReadPort } from '@logyx/core/ports';
import type { MysqlExecutor } from '../executor/mysql-executor.js';
import {
  buildPlaceholders,
  mapPrefixedFokeraRow,
  mapThoughtBubbleRow,
  PREFIXED_FOKERA_SELECT,
  type PrefixedFokeraRow,
  type ThoughtBubbleRow,
} from './row-mappers.js';

const THOUGHT_BUBBLE_COLUMNS = `
  \`id\`, \`thoughtsBoardId\`, \`label\`, \`color\`, \`positionX\`, \`positionY\`,
  \`width\`, \`height\`, \`thoughtBubbleId\`, \`createdAt\`, \`updatedAt\`
`;

export function createMysqlEntityBatchAdapter(
  executor: MysqlExecutor,
): EntityBatchReadPort {
  return {
    async findFokerasByBubbleIds(bubbleIds: string[]): Promise<FokeraEntity[]> {
      if (bubbleIds.length === 0) {
        return [];
      }
      const rows = await executor.query<PrefixedFokeraRow>(
        `SELECT ${PREFIXED_FOKERA_SELECT}
         FROM \`Fokera\` f
         WHERE f.\`thoughtBubbleId\` IN (${buildPlaceholders(bubbleIds.length)})
         ORDER BY f.\`createdAt\` ASC, f.\`id\` ASC`,
        bubbleIds,
      );
      return rows.map(mapPrefixedFokeraRow);
    },

    async findSubBubblesByBubbleIds(
      bubbleIds: string[],
    ): Promise<ThoughtBubbleEntity[]> {
      if (bubbleIds.length === 0) {
        return [];
      }
      const rows = await executor.query<ThoughtBubbleRow>(
        `SELECT ${THOUGHT_BUBBLE_COLUMNS}
         FROM \`ThoughtBubble\`
         WHERE \`thoughtBubbleId\` IN (${buildPlaceholders(bubbleIds.length)})
         ORDER BY \`createdAt\` ASC, \`id\` ASC`,
        bubbleIds,
      );
      return rows.map(mapThoughtBubbleRow);
    },

    async findFokerasByBoardIds(boardIds: string[]): Promise<FokeraEntity[]> {
      if (boardIds.length === 0) {
        return [];
      }
      const rows = await executor.query<PrefixedFokeraRow>(
        `SELECT ${PREFIXED_FOKERA_SELECT}
         FROM \`Fokera\` f
         WHERE f.\`thoughtsBoardId\` IN (${buildPlaceholders(boardIds.length)})
         ORDER BY f.\`createdAt\` ASC, f.\`id\` ASC`,
        boardIds,
      );
      return rows.map(mapPrefixedFokeraRow);
    },

    async findBubblesByBoardIds(
      boardIds: string[],
    ): Promise<ThoughtBubbleEntity[]> {
      if (boardIds.length === 0) {
        return [];
      }
      const rows = await executor.query<ThoughtBubbleRow>(
        `SELECT ${THOUGHT_BUBBLE_COLUMNS}
         FROM \`ThoughtBubble\`
         WHERE \`thoughtsBoardId\` IN (${buildPlaceholders(boardIds.length)})
         ORDER BY \`createdAt\` ASC, \`id\` ASC`,
        boardIds,
      );
      return rows.map(mapThoughtBubbleRow);
    },

    async countActiveDocumentsByProjectIds(
      projectIds: string[],
    ): Promise<Record<string, number>> {
      if (projectIds.length === 0) {
        return {};
      }
      const uniqueIds = Array.from(new Set(projectIds));
      const counts: Record<string, number> = {};
      for (const projectId of uniqueIds) {
        counts[projectId] = 0;
      }
      const rows = await executor.query<{
        projectId: string;
        cnt: number | string;
      }>(
        `SELECT \`projectId\`, COUNT(*) AS \`cnt\`
         FROM \`Document\`
         WHERE \`deletedAt\` IS NULL
           AND \`projectId\` IN (${buildPlaceholders(uniqueIds.length)})
         GROUP BY \`projectId\``,
        uniqueIds,
      );
      for (const row of rows) {
        counts[row.projectId] = Number(row.cnt);
      }
      return counts;
    },
  };
}
