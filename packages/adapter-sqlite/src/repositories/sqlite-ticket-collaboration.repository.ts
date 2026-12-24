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
import type { SqliteExecutor } from '../executor/sqlite-executor.js';
import {
  buildPlaceholders,
  mapJoinedUserEntity,
  parseDate,
  toIso,
  USER_JOIN_COLUMNS,
  type JoinedUserRow,
} from './row-mappers.js';

interface AssigneeJoinedRow extends JoinedUserRow {
  ta_id: string;
  ta_ticketId: string;
  ta_userId: string;
}

interface TicketCommentRow {
  id: string;
  content: string;
  ticketId: string;
  authorId: string;
  createdAt: string;
  updatedAt: string;
}

function mapCommentRow(row: TicketCommentRow): TicketCommentEntity {
  return {
    id: row.id,
    content: row.content,
    ticketId: row.ticketId,
    authorId: row.authorId,
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
  };
}

export function createSqliteTicketCollaborationRepository(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): TicketCollaborationRepository {
  return {
    async replaceAssignees(
      ticketId: string,
      userIds: string[],
    ): Promise<TicketAssigneeEntity[]> {
      const uniqueIds = Array.from(new Set(userIds));
      return executor.transaction(async (tx) => {
        await tx.execute('DELETE FROM "TicketAssignee" WHERE "ticketId" = ?', [
          ticketId,
        ]);
        const created: TicketAssigneeEntity[] = [];
        for (const userId of uniqueIds) {
          const entity: TicketAssigneeEntity = {
            id: ids.cuid(),
            ticketId,
            userId,
          };
          await tx.execute(
            'INSERT INTO "TicketAssignee" ("id", "ticketId", "userId") VALUES (?, ?, ?)',
            [entity.id, entity.ticketId, entity.userId],
          );
          created.push(entity);
        }
        return created;
      });
    },

    async findAssigneesByTicketIds(
      ticketIds: string[],
    ): Promise<TicketAssigneeWithUser[]> {
      if (ticketIds.length === 0) {
        return [];
      }
      const rows = await executor.query<AssigneeJoinedRow>(
        `SELECT ta."id" AS "ta_id", ta."ticketId" AS "ta_ticketId", ta."userId" AS "ta_userId",
                ${USER_JOIN_COLUMNS}
         FROM "TicketAssignee" ta
         INNER JOIN "User" u ON u."id" = ta."userId"
         WHERE ta."ticketId" IN (${buildPlaceholders(ticketIds.length)})`,
        ticketIds,
      );
      const result: TicketAssigneeWithUser[] = [];
      for (const row of rows) {
        const user = mapJoinedUserEntity(row);
        if (!user) {
          continue;
        }
        result.push({
          id: row.ta_id,
          ticketId: row.ta_ticketId,
          userId: row.ta_userId,
          user,
        });
      }
      return result;
    },

    async findWatcherUserIds(ticketId: string): Promise<string[]> {
      const rows = await executor.query<{ userId: string }>(
        'SELECT "userId" FROM "TicketWatcher" WHERE "ticketId" = ?',
        [ticketId],
      );
      return rows.map((row) => row.userId);
    },

    async toggleWatcher(
      ticketId: string,
      userId: string,
    ): Promise<{ added: boolean }> {
      return executor.transaction(async (tx) => {
        const existing = await tx.query<{ id: string }>(
          'SELECT "id" FROM "TicketWatcher" WHERE "ticketId" = ? AND "userId" = ? LIMIT 1',
          [ticketId, userId],
        );
        if (existing.length > 0) {
          await tx.execute(
            'DELETE FROM "TicketWatcher" WHERE "ticketId" = ? AND "userId" = ?',
            [ticketId, userId],
          );
          return { added: false };
        }
        await tx.execute(
          'INSERT INTO "TicketWatcher" ("id", "ticketId", "userId") VALUES (?, ?, ?)',
          [ids.cuid(), ticketId, userId],
        );
        return { added: true };
      });
    },

    async addComment(
      input: CreateTicketCommentRecordInput,
    ): Promise<TicketCommentWithAuthor> {
      const id = input.id ?? ids.cuid();
      const now = clock.now();
      const nowIso = toIso(now);

      return executor.transaction(async (tx) => {
        await tx.execute(
          `INSERT INTO "TicketComment" ("id", "content", "ticketId", "authorId", "createdAt", "updatedAt")
           VALUES (?, ?, ?, ?, ?, ?)`,
          [id, input.content, input.ticketId, input.authorId, nowIso, nowIso],
        );
        const userRows = await tx.query<JoinedUserRow>(
          `SELECT ${USER_JOIN_COLUMNS} FROM "User" u WHERE u."id" = ? LIMIT 1`,
          [input.authorId],
        );
        const author = userRows[0] ? mapJoinedUserEntity(userRows[0]) : null;
        if (!author) {
          throw new Error(`User ${input.authorId} not found`);
        }
        return {
          id,
          content: input.content,
          ticketId: input.ticketId,
          authorId: input.authorId,
          createdAt: now,
          updatedAt: now,
          author,
        };
      });
    },

    async findCommentById(id: string): Promise<TicketCommentEntity | null> {
      const rows = await executor.query<TicketCommentRow>(
        'SELECT "id", "content", "ticketId", "authorId", "createdAt", "updatedAt" FROM "TicketComment" WHERE "id" = ? LIMIT 1',
        [id],
      );
      return rows[0] ? mapCommentRow(rows[0]) : null;
    },

    async deleteComment(id: string): Promise<boolean> {
      const result = await executor.execute(
        'DELETE FROM "TicketComment" WHERE "id" = ?',
        [id],
      );
      return result.changes > 0;
    },
  };
}
