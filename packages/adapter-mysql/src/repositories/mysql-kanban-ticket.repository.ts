import {
  TicketPriority,
  type KanbanTicketCounts,
  type KanbanTicketDetails,
  type KanbanTicketEntity,
  type KanbanTicketListItem,
  type TicketAssigneeWithUser,
  type TicketAttachmentWithUpload,
  type TicketCommentWithAuthor,
  type TicketDocumentLinkWithDocument,
  type TicketFokeraLinkWithFokera,
  type TicketWatcherWithUser,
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
import type { MysqlExecutor, MysqlParam } from '../executor/mysql-executor.js';
import {
  appendPatchField,
  buildPlaceholders,
  mapDocumentRow,
  mapKanbanTicketRow,
  mapPrefixedFokeraRow,
  mapPrefixedUploadRow,
  mapPrefixedUserRow,
  mapTicketCommentRow,
  mysqlDateTimeSelect,
  PREFIXED_FOKERA_SELECT,
  PREFIXED_UPLOAD_SELECT,
  PREFIXED_USER_SELECT,
  stringifyJson,
  toMysqlDateTime,
  toNullableMysqlDateTime,
  type DocumentRow,
  type KanbanTicketRow,
  type PrefixedFokeraRow,
  type PrefixedUploadRow,
  type PrefixedUserRow,
  type TicketCommentRow,
} from './row-mappers.js';

const DEFAULT_COMPLETED_PREFIX = 'col_cmp_';

const TICKET_META_SELECT = `
  t.\`id\`, t.\`title\`, t.\`priority\`, t.\`position\`,
  t.\`projectId\`, t.\`authorId\`, t.\`status\`,
  ${mysqlDateTimeSelect('t.`dueDate`', 'dueDate')},
  ${mysqlDateTimeSelect('t.`completedAt`', 'completedAt')},
  ${mysqlDateTimeSelect('t.`createdAt`', 'createdAt')},
  ${mysqlDateTimeSelect('t.`updatedAt`', 'updatedAt')}
`;

const TICKET_FULL_SELECT = `
  t.\`id\`, t.\`title\`, t.\`description\`, t.\`priority\`, t.\`position\`,
  t.\`projectId\`, t.\`authorId\`, t.\`status\`,
  ${mysqlDateTimeSelect('t.`dueDate`', 'dueDate')},
  ${mysqlDateTimeSelect('t.`completedAt`', 'completedAt')},
  ${mysqlDateTimeSelect('t.`createdAt`', 'createdAt')},
  ${mysqlDateTimeSelect('t.`updatedAt`', 'updatedAt')}
`;

const DOC_WITH_AUTHOR_SELECT = `
  d.\`id\`, d.\`sid\`, d.\`name\`, d.\`content\`, d.\`rawContent\`,
  d.\`authorId\`, d.\`projectId\`, d.\`folderId\`,
  d.\`isPublic\`, d.\`shareToken\`, d.\`version\`, d.\`updatedBy\`,
  d.\`createdAt\`, d.\`updatedAt\`, d.\`deletedAt\`,
  u.\`id\` AS \`author_id\`, u.\`name\` AS \`author_name\`,
  u.\`email\` AS \`author_email\`, u.\`image\` AS \`author_image\`
`;

interface AssigneeJoinedRow extends PrefixedUserRow {
  id: string;
  ticketId: string;
  userId: string;
}

interface WatcherJoinedRow extends PrefixedUserRow {
  id: string;
  ticketId: string;
  userId: string;
}

interface CommentJoinedRow extends TicketCommentRow, PrefixedUserRow {}

interface AttachmentJoinedRow extends PrefixedUploadRow {
  id: string;
  ticketId: string;
  uploadId: string;
}

interface DocumentLinkJoinedRow extends DocumentRow {
  link_id: string;
  link_ticketId: string;
  link_documentId: string;
}

interface FokeraLinkJoinedRow extends PrefixedFokeraRow {
  link_id: string;
  link_ticketId: string;
  link_fokeraId: string;
}

function escapeLikePrefix(prefix: string): string {
  return prefix
    .replaceAll('|', '||')
    .replaceAll('%', '|%')
    .replaceAll('_', '|_');
}

async function findTicketById(
  executor: MysqlExecutor,
  id: string,
): Promise<KanbanTicketEntity | null> {
  const rows = await executor.query<KanbanTicketRow>(
    `SELECT ${TICKET_FULL_SELECT}
     FROM \`KanbanTicket\` t
     WHERE t.\`id\` = ?
     LIMIT 1`,
    [id],
  );
  return rows[0] ? mapKanbanTicketRow(rows[0], true) : null;
}

async function reloadRequiredTicket(
  executor: MysqlExecutor,
  id: string,
): Promise<KanbanTicketEntity> {
  const ticket = await findTicketById(executor, id);
  if (!ticket) {
    throw new Error(`KanbanTicket ${id} not found`);
  }
  return ticket;
}

function buildUpdateTicketQuery(
  id: string,
  patch: UpdateKanbanTicketRecordInput,
  updatedAt: string,
): { sql: string; params: MysqlParam[] } {
  const assignments: string[] = [];
  const params: MysqlParam[] = [];

  appendPatchField(assignments, params, 'title', patch.title);
  if (patch.description !== undefined) {
    assignments.push('`description` = ?');
    params.push(stringifyJson(patch.description));
  }
  appendPatchField(assignments, params, 'priority', patch.priority);
  appendPatchField(assignments, params, 'position', patch.position);
  appendPatchField(assignments, params, 'status', patch.status);
  if (patch.dueDate !== undefined) {
    assignments.push('`dueDate` = ?');
    params.push(toNullableMysqlDateTime(patch.dueDate));
  }
  if (patch.completedAt !== undefined) {
    assignments.push('`completedAt` = ?');
    params.push(toNullableMysqlDateTime(patch.completedAt));
  }
  assignments.push('`updatedAt` = ?');
  params.push(updatedAt, id);

  return {
    sql: `UPDATE \`KanbanTicket\` SET ${assignments.join(', ')} WHERE \`id\` = ?`,
    params,
  };
}

async function loadUsersByIds(
  executor: MysqlExecutor,
  userIds: readonly string[],
): Promise<Map<string, UserEntity>> {
  const uniqueIds = Array.from(new Set(userIds));
  if (uniqueIds.length === 0) {
    return new Map();
  }
  const rows = await executor.query<PrefixedUserRow>(
    `SELECT ${PREFIXED_USER_SELECT}
     FROM \`User\` u
     WHERE u.\`id\` IN (${buildPlaceholders(uniqueIds.length)})`,
    uniqueIds,
  );
  const byId = new Map<string, UserEntity>();
  for (const row of rows) {
    const user = mapPrefixedUserRow(row);
    byId.set(user.id, user);
  }
  return byId;
}

async function loadAssigneesByTicketIds(
  executor: MysqlExecutor,
  ticketIds: readonly string[],
): Promise<Map<string, TicketAssigneeWithUser[]>> {
  const grouped = new Map<string, TicketAssigneeWithUser[]>();
  if (ticketIds.length === 0) {
    return grouped;
  }
  const rows = await executor.query<AssigneeJoinedRow>(
    `SELECT a.\`id\`, a.\`ticketId\`, a.\`userId\`, ${PREFIXED_USER_SELECT}
     FROM \`TicketAssignee\` a
     INNER JOIN \`User\` u ON u.\`id\` = a.\`userId\`
     WHERE a.\`ticketId\` IN (${buildPlaceholders(ticketIds.length)})
     ORDER BY a.\`id\` ASC`,
    ticketIds,
  );
  for (const row of rows) {
    const list = grouped.get(row.ticketId) ?? [];
    list.push({
      id: row.id,
      ticketId: row.ticketId,
      userId: row.userId,
      user: mapPrefixedUserRow(row),
    });
    grouped.set(row.ticketId, list);
  }
  return grouped;
}

async function loadCountsMap(
  executor: MysqlExecutor,
  table: 'TicketComment' | 'TicketAttachment',
  ticketIds: readonly string[],
): Promise<Map<string, number>> {
  const counts = new Map<string, number>();
  if (ticketIds.length === 0) {
    return counts;
  }
  const rows = await executor.query<{ ticketId: string; cnt: number | string }>(
    `SELECT \`ticketId\`, COUNT(*) AS \`cnt\`
     FROM \`${table}\`
     WHERE \`ticketId\` IN (${buildPlaceholders(ticketIds.length)})
     GROUP BY \`ticketId\``,
    ticketIds,
  );
  for (const row of rows) {
    counts.set(row.ticketId, Number(row.cnt));
  }
  return counts;
}

async function loadTicketCounts(
  executor: MysqlExecutor,
  ticketIds: readonly string[],
): Promise<Map<string, KanbanTicketCounts>> {
  const commentCounts = await loadCountsMap(executor, 'TicketComment', ticketIds);
  const attachmentCounts = new Map<string, number>();
  if (ticketIds.length > 0) {
    const attRows = await executor.query<{ ticketId: string; cnt: number | string }>(
      `SELECT a.\`ticketId\`, COUNT(*) AS \`cnt\`
       FROM \`TicketAttachment\` a
       INNER JOIN \`Upload\` up ON up.\`id\` = a.\`uploadId\`
       WHERE a.\`ticketId\` IN (${buildPlaceholders(ticketIds.length)})
         AND up.\`deletedAt\` IS NULL
       GROUP BY a.\`ticketId\``,
      ticketIds,
    );
    for (const row of attRows) {
      attachmentCounts.set(row.ticketId, Number(row.cnt));
    }
  }
  const result = new Map<string, KanbanTicketCounts>();
  for (const ticketId of ticketIds) {
    result.set(ticketId, {
      comments: commentCounts.get(ticketId) ?? 0,
      attachments: attachmentCounts.get(ticketId) ?? 0,
    });
  }
  return result;
}

async function loadTicketComments(
  executor: MysqlExecutor,
  ticketId: string,
): Promise<TicketCommentWithAuthor[]> {
  const rows = await executor.query<CommentJoinedRow>(
    `SELECT c.\`id\`, c.\`content\`, c.\`ticketId\`, c.\`authorId\`,
            ${mysqlDateTimeSelect('c.`createdAt`', 'createdAt')},
            ${mysqlDateTimeSelect('c.`updatedAt`', 'updatedAt')},
            ${PREFIXED_USER_SELECT}
     FROM \`TicketComment\` c
     INNER JOIN \`User\` u ON u.\`id\` = c.\`authorId\`
     WHERE c.\`ticketId\` = ?
     ORDER BY c.\`createdAt\` ASC, c.\`id\` ASC`,
    [ticketId],
  );
  return rows.map((row) => ({
    ...mapTicketCommentRow(row),
    author: mapPrefixedUserRow(row),
  }));
}

async function loadTicketAttachments(
  executor: MysqlExecutor,
  ticketId: string,
): Promise<TicketAttachmentWithUpload[]> {
  const rows = await executor.query<AttachmentJoinedRow>(
    `SELECT a.\`id\`, a.\`ticketId\`, a.\`uploadId\`, ${PREFIXED_UPLOAD_SELECT}
     FROM \`TicketAttachment\` a
     INNER JOIN \`Upload\` up ON up.\`id\` = a.\`uploadId\`
     WHERE a.\`ticketId\` = ?
       AND up.\`deletedAt\` IS NULL
     ORDER BY a.\`id\` ASC`,
    [ticketId],
  );
  return rows.map((row) => ({
    id: row.id,
    ticketId: row.ticketId,
    uploadId: row.uploadId,
    upload: mapPrefixedUploadRow(row),
  }));
}

async function loadTicketDocumentLinks(
  executor: MysqlExecutor,
  ticketId: string,
): Promise<TicketDocumentLinkWithDocument[]> {
  const rows = await executor.query<DocumentLinkJoinedRow>(
    `SELECT l.\`id\` AS \`link_id\`, l.\`ticketId\` AS \`link_ticketId\`,
            l.\`documentId\` AS \`link_documentId\`, ${DOC_WITH_AUTHOR_SELECT}
     FROM \`TicketDocumentLink\` l
     INNER JOIN \`Document\` d ON d.\`id\` = l.\`documentId\`
     LEFT JOIN \`User\` u ON u.\`id\` = d.\`authorId\`
     WHERE l.\`ticketId\` = ?
     ORDER BY l.\`id\` ASC`,
    [ticketId],
  );
  return rows.map((row) => ({
    id: row.link_id,
    ticketId: row.link_ticketId,
    documentId: row.link_documentId,
    document: mapDocumentRow(row, true),
  }));
}

async function loadTicketFokeraLinks(
  executor: MysqlExecutor,
  ticketId: string,
): Promise<TicketFokeraLinkWithFokera[]> {
  const rows = await executor.query<FokeraLinkJoinedRow>(
    `SELECT l.\`id\` AS \`link_id\`, l.\`ticketId\` AS \`link_ticketId\`,
            l.\`fokeraId\` AS \`link_fokeraId\`, ${PREFIXED_FOKERA_SELECT}
     FROM \`TicketFokeraLink\` l
     INNER JOIN \`Fokera\` f ON f.\`id\` = l.\`fokeraId\`
     WHERE l.\`ticketId\` = ?
     ORDER BY l.\`id\` ASC`,
    [ticketId],
  );
  return rows.map((row) => ({
    id: row.link_id,
    ticketId: row.link_ticketId,
    fokeraId: row.link_fokeraId,
    fokera: mapPrefixedFokeraRow(row),
  }));
}

async function loadTicketWatchers(
  executor: MysqlExecutor,
  ticketId: string,
): Promise<TicketWatcherWithUser[]> {
  const rows = await executor.query<WatcherJoinedRow>(
    `SELECT w.\`id\`, w.\`ticketId\`, w.\`userId\`, ${PREFIXED_USER_SELECT}
     FROM \`TicketWatcher\` w
     INNER JOIN \`User\` u ON u.\`id\` = w.\`userId\`
     WHERE w.\`ticketId\` = ?
     ORDER BY w.\`id\` ASC`,
    [ticketId],
  );
  return rows.map((row) => ({
    id: row.id,
    ticketId: row.ticketId,
    userId: row.userId,
    user: mapPrefixedUserRow(row),
  }));
}

async function listTicketsByProject(
  executor: MysqlExecutor,
  projectId: string,
  options?: ListProjectTicketsOptions,
): Promise<KanbanTicketListItem[]> {
  const includeDescription = options?.includeDescription !== false;
  const select = includeDescription ? TICKET_FULL_SELECT : TICKET_META_SELECT;
  const rows = await executor.query<KanbanTicketRow>(
    `SELECT ${select}
     FROM \`KanbanTicket\` t
     WHERE t.\`projectId\` = ?
     ORDER BY t.\`position\` ASC, t.\`id\` ASC`,
    [projectId],
  );
  if (rows.length === 0) {
    return [];
  }

  const tickets = rows.map((row) => mapKanbanTicketRow(row, includeDescription));
  const ticketIds = tickets.map((t) => t.id);
  const authorsById = options?.includeAuthor
    ? await loadUsersByIds(executor, tickets.map((t) => t.authorId))
    : null;
  const assigneesByTicket = options?.includeAssignees
    ? await loadAssigneesByTicketIds(executor, ticketIds)
    : null;
  const countsByTicket = options?.includeCounts
    ? await loadTicketCounts(executor, ticketIds)
    : null;

  return tickets.map((ticket): KanbanTicketListItem => {
    const item: KanbanTicketListItem = { ...ticket };
    const author = authorsById?.get(ticket.authorId);
    if (author) {
      item.author = author;
    }
    if (assigneesByTicket) {
      item.assignees = assigneesByTicket.get(ticket.id) ?? [];
    }
    if (countsByTicket) {
      item._count = countsByTicket.get(ticket.id) ?? {
        comments: 0,
        attachments: 0,
      };
    }
    return item;
  });
}

async function findTicketHydrated(
  executor: MysqlExecutor,
  id: string,
): Promise<KanbanTicketDetails | null> {
  const ticket = await findTicketById(executor, id);
  if (!ticket) {
    return null;
  }

  const authorsById = await loadUsersByIds(executor, [ticket.authorId]);
  const author = authorsById.get(ticket.authorId);
  const assigneesByTicket = await loadAssigneesByTicketIds(executor, [id]);
  const comments = await loadTicketComments(executor, id);
  const attachments = await loadTicketAttachments(executor, id);
  const documentLinks = await loadTicketDocumentLinks(executor, id);
  const fokeraLinks = await loadTicketFokeraLinks(executor, id);
  const watchers = await loadTicketWatchers(executor, id);

  return {
    ...ticket,
    ...(author ? { author } : {}),
    assignees: assigneesByTicket.get(id) ?? [],
    comments,
    attachments,
    documentLinks,
    fokeraLinks,
    watchers,
  };
}

export function createMysqlKanbanTicketRepository(
  executor: MysqlExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): KanbanTicketRepository {
  return {
    findById: (id) => findTicketById(executor, id),

    findByIdHydrated: (id) => findTicketHydrated(executor, id),

    listByProject: (projectId, options) =>
      listTicketsByProject(executor, projectId, options),

    async listCompletedCandidates(
      completedColumnIds,
      statusPrefix = DEFAULT_COMPLETED_PREFIX,
    ) {
      const conditions: string[] = [];
      const params: MysqlParam[] = [];
      if (completedColumnIds.length > 0) {
        conditions.push(
          `t.\`status\` IN (${buildPlaceholders(completedColumnIds.length)})`,
        );
        params.push(...completedColumnIds);
      }
      if (statusPrefix.length > 0) {
        conditions.push("t.`status` LIKE ? ESCAPE '|'");
        params.push(`${escapeLikePrefix(statusPrefix)}%`);
      }
      if (conditions.length === 0) {
        return [];
      }

      const rows = await executor.query<KanbanTicketRow>(
        `SELECT ${TICKET_FULL_SELECT}
         FROM \`KanbanTicket\` t
         WHERE ${conditions.join(' OR ')}
         ORDER BY t.\`createdAt\` ASC, t.\`id\` ASC`,
        params,
      );
      return rows.map((row) => mapKanbanTicketRow(row, true));
    },

    async getMaxPosition(projectId, status) {
      const rows = await executor.query<{ maxPos: number | string | null }>(
        'SELECT MAX(`position`) AS `maxPos` FROM `KanbanTicket` WHERE `projectId` = ? AND `status` = ?',
        [projectId, status],
      );
      const raw = rows[0]?.maxPos;
      if (raw === null || raw === undefined) {
        return null;
      }
      return Number(raw);
    },

    async create(input: CreateKanbanTicketRecordInput) {
      const id = input.id ?? ids.cuid();
      const now = toMysqlDateTime(clock.now());
      await executor.execute(
        `INSERT INTO \`KanbanTicket\` (
           \`id\`, \`title\`, \`description\`, \`priority\`, \`position\`,
           \`projectId\`, \`authorId\`, \`status\`, \`dueDate\`, \`completedAt\`,
           \`createdAt\`, \`updatedAt\`
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          input.title,
          stringifyJson(input.description),
          input.priority ?? TicketPriority.MEDIUM,
          input.position,
          input.projectId,
          input.authorId,
          input.status,
          toNullableMysqlDateTime(input.dueDate),
          toNullableMysqlDateTime(input.completedAt),
          now,
          now,
        ],
      );
      return reloadRequiredTicket(executor, id);
    },

    async update(id, data) {
      const { sql, params } = buildUpdateTicketQuery(
        id,
        data,
        toMysqlDateTime(clock.now()),
      );
      await executor.execute(sql, params);
      return reloadRequiredTicket(executor, id);
    },

    async delete(id) {
      const result = await executor.execute(
        'DELETE FROM `KanbanTicket` WHERE `id` = ?',
        [id],
      );
      return result.changes > 0;
    },

    async deleteMany(targetIds) {
      if (targetIds.length === 0) {
        return 0;
      }
      const result = await executor.execute(
        `DELETE FROM \`KanbanTicket\` WHERE \`id\` IN (${buildPlaceholders(targetIds.length)})`,
        targetIds,
      );
      return result.changes;
    },

    async deleteByProjectAndStatuses(projectId, statuses) {
      if (statuses.length === 0) {
        return 0;
      }
      const result = await executor.execute(
        `DELETE FROM \`KanbanTicket\`
         WHERE \`projectId\` = ? AND \`status\` IN (${buildPlaceholders(statuses.length)})`,
        [projectId, ...statuses],
      );
      return result.changes;
    },
  };
}
