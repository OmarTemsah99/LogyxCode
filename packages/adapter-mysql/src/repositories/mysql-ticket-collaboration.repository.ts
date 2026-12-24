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
import type { MysqlExecutor } from '../executor/mysql-executor.js';
import {
  buildPlaceholders,
  mapPrefixedUserRow,
  mapTicketCommentRow,
  mysqlDateTimeSelect,
  PREFIXED_USER_SELECT,
  toMysqlDateTime,
  type PrefixedUserRow,
  type TicketCommentRow,
} from './row-mappers.js';

interface AssigneeJoinedRow extends PrefixedUserRow {
  id: string;
  ticketId: string;
  userId: string;
}

interface CommentJoinedRow extends TicketCommentRow, PrefixedUserRow {}

const COMMENT_SELECT = `
  \`id\`, \`content\`, \`ticketId\`, \`authorId\`,
  ${mysqlDateTimeSelect('`createdAt`', 'createdAt')},
  ${mysqlDateTimeSelect('`updatedAt`', 'updatedAt')}
`;

export function createMysqlTicketCollaborationRepository(
  executor: MysqlExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): TicketCollaborationRepository {
  return {
    async replaceAssignees(ticketId, userIds): Promise<TicketAssigneeEntity[]> {
      const uniqueIds = Array.from(new Set(userIds));
      return executor.transaction(async (tx) => {
        await tx.execute(
          'DELETE FROM `TicketAssignee` WHERE `ticketId` = ?',
          [ticketId],
        );
        const created: TicketAssigneeEntity[] = [];
        for (const userId of uniqueIds) {
          const id = ids.cuid();
          await tx.execute(
            'INSERT INTO `TicketAssignee` (`id`, `ticketId`, `userId`) VALUES (?, ?, ?)',
            [id, ticketId, userId],
          );
          created.push({ id, ticketId, userId });
        }
        return created;
      });
    },

    async findAssigneesByTicketIds(
      ticketIds,
    ): Promise<TicketAssigneeWithUser[]> {
      if (ticketIds.length === 0) {
        return [];
      }
      const rows = await executor.query<AssigneeJoinedRow>(
        `SELECT a.\`id\`, a.\`ticketId\`, a.\`userId\`, ${PREFIXED_USER_SELECT}
         FROM \`TicketAssignee\` a
         INNER JOIN \`User\` u ON u.\`id\` = a.\`userId\`
         WHERE a.\`ticketId\` IN (${buildPlaceholders(ticketIds.length)})
         ORDER BY a.\`id\` ASC`,
        ticketIds,
      );
      return rows.map((row) => ({
        id: row.id,
        ticketId: row.ticketId,
        userId: row.userId,
        user: mapPrefixedUserRow(row),
      }));
    },

    async findWatcherUserIds(ticketId): Promise<string[]> {
      const rows = await executor.query<{ userId: string }>(
        'SELECT `userId` FROM `TicketWatcher` WHERE `ticketId` = ? ORDER BY `id` ASC',
        [ticketId],
      );
      return rows.map((row) => row.userId);
    },

    async toggleWatcher(ticketId, userId): Promise<{ added: boolean }> {
      return executor.transaction(async (tx) => {
        const existing = await tx.query<{ id: string }>(
          'SELECT `id` FROM `TicketWatcher` WHERE `ticketId` = ? AND `userId` = ? LIMIT 1',
          [ticketId, userId],
        );
        if (existing.length > 0) {
          await tx.execute(
            'DELETE FROM `TicketWatcher` WHERE `ticketId` = ? AND `userId` = ?',
            [ticketId, userId],
          );
          return { added: false };
        }
        await tx.execute(
          'INSERT INTO `TicketWatcher` (`id`, `ticketId`, `userId`) VALUES (?, ?, ?)',
          [ids.cuid(), ticketId, userId],
        );
        return { added: true };
      });
    },

    async addComment(
      input: CreateTicketCommentRecordInput,
    ): Promise<TicketCommentWithAuthor> {
      const id = input.id ?? ids.cuid();
      const now = toMysqlDateTime(clock.now());
      await executor.execute(
        `INSERT INTO \`TicketComment\` (
           \`id\`, \`content\`, \`ticketId\`, \`authorId\`, \`createdAt\`, \`updatedAt\`
         ) VALUES (?, ?, ?, ?, ?, ?)`,
        [id, input.content, input.ticketId, input.authorId, now, now],
      );
      const rows = await executor.query<CommentJoinedRow>(
        `SELECT c.\`id\`, c.\`content\`, c.\`ticketId\`, c.\`authorId\`,
                ${mysqlDateTimeSelect('c.`createdAt`', 'createdAt')},
                ${mysqlDateTimeSelect('c.`updatedAt`', 'updatedAt')},
                ${PREFIXED_USER_SELECT}
         FROM \`TicketComment\` c
         INNER JOIN \`User\` u ON u.\`id\` = c.\`authorId\`
         WHERE c.\`id\` = ?
         LIMIT 1`,
        [id],
      );
      if (!rows[0]) {
        throw new Error(`Failed to reload created TicketComment ${id}`);
      }
      return {
        ...mapTicketCommentRow(rows[0]),
        author: mapPrefixedUserRow(rows[0]),
      };
    },

    async findCommentById(id): Promise<TicketCommentEntity | null> {
      const rows = await executor.query<TicketCommentRow>(
        `SELECT ${COMMENT_SELECT} FROM \`TicketComment\` WHERE \`id\` = ? LIMIT 1`,
        [id],
      );
      return rows[0] ? mapTicketCommentRow(rows[0]) : null;
    },

    async deleteComment(id): Promise<boolean> {
      const result = await executor.execute(
        'DELETE FROM `TicketComment` WHERE `id` = ?',
        [id],
      );
      return result.changes > 0;
    },
  };
}
