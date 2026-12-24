import type {
  TicketAssigneeEntity,
  TicketAssigneeWithUser,
  TicketCommentEntity,
  TicketCommentWithAuthor,
  UserEntity,
} from '@logyx/core/domain';
import type {
  CreateTicketCommentRecordInput,
  TicketCollaborationRepository,
} from '@logyx/core/ports';
import {
  mapTicketAssigneeEntity,
  mapTicketCommentEntity,
  mapUserEntity,
  toString,
} from '../types/mappers.js';
import {
  createManyRows,
  deleteAndReturn,
  type Prisma8ClientLike,
} from '../types/prisma8-client.js';

export function createPrismaTicketCollaborationRepository(
  client: Prisma8ClientLike,
): TicketCollaborationRepository {
  const assignees = (): Prisma8ClientLike['orm']['public']['TicketAssignee'] =>
    client.orm.public.TicketAssignee;
  const watchers = (): Prisma8ClientLike['orm']['public']['TicketWatcher'] =>
    client.orm.public.TicketWatcher;
  const comments = (): Prisma8ClientLike['orm']['public']['TicketComment'] =>
    client.orm.public.TicketComment;
  const users = (): Prisma8ClientLike['orm']['public']['User'] =>
    client.orm.public.User;

  return {
    async replaceAssignees(
      ticketId: string,
      userIds: string[],
    ): Promise<TicketAssigneeEntity[]> {
      await assignees().where((a) => a.ticketId.eq(ticketId)).deleteAll();
      const uniqueUserIds = Array.from(new Set(userIds));
      if (uniqueUserIds.length === 0) {
        return [];
      }
      const payloads = uniqueUserIds.map((userId) => ({ ticketId, userId }));
      return createManyRows(assignees(), payloads, mapTicketAssigneeEntity);
    },

    async findAssigneesByTicketIds(
      ticketIds: string[],
    ): Promise<TicketAssigneeWithUser[]> {
      if (ticketIds.length === 0) {
        return [];
      }
      const rows =
        (await assignees().where((a) => a.ticketId.in(ticketIds)).all()) ?? [];
      if (rows.length === 0) {
        return [];
      }
      const entities = rows.map(mapTicketAssigneeEntity);
      const userIds = Array.from(new Set(entities.map((e) => e.userId)));
      if (userIds.length === 0) {
        return [];
      }
      const userRows =
        (await users().where((u) => u.id.in(userIds)).all()) ?? [];
      const userMap = new Map<string, UserEntity>();
      for (const userRow of userRows) {
        const user = mapUserEntity(userRow);
        userMap.set(user.id, user);
      }
      const hydrated: TicketAssigneeWithUser[] = [];
      for (const entity of entities) {
        const user = userMap.get(entity.userId);
        if (user) {
          hydrated.push({ ...entity, user });
        }
      }
      return hydrated;
    },

    async findWatcherUserIds(ticketId: string): Promise<string[]> {
      const rows =
        (await watchers().where((w) => w.ticketId.eq(ticketId)).all()) ?? [];
      return rows.map((row) => toString(row.userId));
    },

    async toggleWatcher(
      ticketId: string,
      userId: string,
    ): Promise<{ added: boolean }> {
      const existing = await watchers()
        .where((w) => w.ticketId.eq(ticketId))
        .where((w) => w.userId.eq(userId))
        .first();
      if (existing) {
        await watchers()
          .where((w) => w.ticketId.eq(ticketId))
          .where((w) => w.userId.eq(userId))
          .deleteAll();
        return { added: false };
      }
      await watchers().create({ ticketId, userId });
      return { added: true };
    },

    async addComment(
      input: CreateTicketCommentRecordInput,
    ): Promise<TicketCommentWithAuthor> {
      const nowIso = new Date().toISOString();
      const payload: Record<string, unknown> = {
        ticketId: input.ticketId,
        authorId: input.authorId,
        content: input.content,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      if (input.id !== undefined) {
        payload.id = input.id;
      }
      const created = await comments().create(payload);
      const authorRow = await users()
        .where((u) => u.id.eq(input.authorId))
        .first();
      if (!authorRow) {
        throw new Error(`User ${input.authorId} not found`);
      }
      return {
        ...mapTicketCommentEntity(created),
        author: mapUserEntity(authorRow),
      };
    },

    async findCommentById(id: string): Promise<TicketCommentEntity | null> {
      const row = await comments().where((c) => c.id.eq(id)).first();
      return row ? mapTicketCommentEntity(row) : null;
    },

    async deleteComment(id: string): Promise<boolean> {
      const deleted = await deleteAndReturn(
        comments().where((c) => c.id.eq(id)),
        comments().where((c) => c.id.eq(id)),
      );
      return deleted !== null;
    },
  };
}
