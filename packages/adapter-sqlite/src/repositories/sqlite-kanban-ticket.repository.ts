import {
  TicketPriority,
  type FokeraEntity,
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
  type UploadContext,
  type UploadEntity,
  type UploadType,
} from '@logyx/core/domain';
import type {
  ClockPort,
  CreateKanbanTicketRecordInput,
  IdGeneratorPort,
  KanbanTicketRepository,
  ListProjectTicketsOptions,
  UpdateKanbanTicketRecordInput,
} from '@logyx/core/ports';
import type { SqliteExecutor, SqliteParam } from '../executor/sqlite-executor.js';
import {
  appendPatchField,
  buildPlaceholders,
  mapDocumentRow,
  mapJoinedUserEntity,
  parseDate,
  parseJson,
  parseNullableDate,
  stringifyJson,
  toIso,
  USER_JOIN_COLUMNS,
  type DocumentRow,
  type JoinedUserRow,
} from './row-mappers.js';

interface KanbanTicketRow {
  id: string;
  title: string;
  description?: string | null;
  priority: TicketPriority;
  position: number;
  projectId: string;
  authorId: string;
  status: string;
  dueDate: string | null;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

interface TicketWithAuthorRow extends KanbanTicketRow, JoinedUserRow {}

interface AssigneeJoinedRow extends JoinedUserRow {
  ta_id: string;
  ta_ticketId: string;
  ta_userId: string;
}

interface CommentJoinedRow extends JoinedUserRow {
  tc_id: string;
  tc_content: string;
  tc_ticketId: string;
  tc_authorId: string;
  tc_createdAt: string;
  tc_updatedAt: string;
}

interface AttachmentJoinedRow {
  att_id: string;
  att_ticketId: string;
  att_uploadId: string;
  up_id: string;
  up_key: string;
  up_url: string;
  up_filename: string;
  up_mimeType: string;
  up_size: number;
  up_type: UploadType;
  up_context: UploadContext;
  up_uploadedBy: string;
  up_documentId: string | null;
  up_projectId: string | null;
  up_folderId: string | null;
  up_createdAt: string;
  up_updatedAt: string;
  up_deletedAt: string | null;
}

interface DocLinkJoinedRow extends DocumentRow {
  tdl_id: string;
  tdl_ticketId: string;
  tdl_documentId: string;
}

interface FokeraLinkJoinedRow {
  tfl_id: string;
  tfl_ticketId: string;
  tfl_fokeraId: string;
  f_id: string;
  f_thoughtsBoardId: string;
  f_elementId: string | null;
  f_name: string | null;
  f_content: string | null;
  f_positionX: number;
  f_positionY: number;
  f_width: number;
  f_height: number;
  f_color: string | null;
  f_thoughtBubbleId: string | null;
  f_createdAt: string;
  f_updatedAt: string;
}

interface WatcherJoinedRow extends JoinedUserRow {
  tw_id: string;
  tw_ticketId: string;
  tw_userId: string;
}

const TICKET_META_COLUMNS = `
  t."id", t."title", t."priority", t."position", t."projectId",
  t."authorId", t."status", t."dueDate", t."completedAt",
  t."createdAt", t."updatedAt"
`;

const TICKET_FULL_COLUMNS = `${TICKET_META_COLUMNS}, t."description"`;

function mapTicketRow(
  row: KanbanTicketRow,
  includeDescription: boolean,
): KanbanTicketEntity {
  return {
    id: row.id,
    title: row.title,
    description: includeDescription ? parseJson(row.description) : null,
    priority: row.priority,
    position: Number(row.position),
    projectId: row.projectId,
    authorId: row.authorId,
    status: row.status,
    dueDate: parseNullableDate(row.dueDate),
    completedAt: parseNullableDate(row.completedAt),
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
  };
}

function mapUploadFromJoined(row: AttachmentJoinedRow): UploadEntity {
  return {
    id: row.up_id,
    key: row.up_key,
    url: row.up_url,
    filename: row.up_filename,
    mimeType: row.up_mimeType,
    size: Number(row.up_size),
    type: row.up_type,
    context: row.up_context,
    uploadedBy: row.up_uploadedBy,
    documentId: row.up_documentId,
    projectId: row.up_projectId,
    folderId: row.up_folderId,
    createdAt: parseDate(row.up_createdAt),
    updatedAt: parseDate(row.up_updatedAt),
    deletedAt: parseNullableDate(row.up_deletedAt),
  };
}

function mapFokeraFromJoined(row: FokeraLinkJoinedRow): FokeraEntity {
  return {
    id: row.f_id,
    thoughtsBoardId: row.f_thoughtsBoardId,
    elementId: row.f_elementId,
    name: row.f_name,
    content: parseJson(row.f_content),
    positionX: Number(row.f_positionX),
    positionY: Number(row.f_positionY),
    width: Number(row.f_width),
    height: Number(row.f_height),
    color: row.f_color,
    thoughtBubbleId: row.f_thoughtBubbleId,
    createdAt: parseDate(row.f_createdAt),
    updatedAt: parseDate(row.f_updatedAt),
  };
}

function buildTicketUpdateSql(
  id: string,
  data: UpdateKanbanTicketRecordInput,
  updatedAt: string,
): { sql: string; params: SqliteParam[] } {
  const assignments: string[] = [];
  const params: SqliteParam[] = [];

  appendPatchField(assignments, params, 'title', data.title);
  if (data.description !== undefined) {
    assignments.push('"description" = ?');
    params.push(stringifyJson(data.description));
  }
  appendPatchField(assignments, params, 'priority', data.priority);
  appendPatchField(assignments, params, 'position', data.position);
  appendPatchField(assignments, params, 'status', data.status);
  if (data.dueDate !== undefined) {
    assignments.push('"dueDate" = ?');
    params.push(data.dueDate ? toIso(data.dueDate) : null);
  }
  if (data.completedAt !== undefined) {
    assignments.push('"completedAt" = ?');
    params.push(data.completedAt ? toIso(data.completedAt) : null);
  }
  assignments.push('"updatedAt" = ?');
  params.push(updatedAt, id);

  return {
    sql: `UPDATE "KanbanTicket" SET ${assignments.join(', ')} WHERE "id" = ?`,
    params,
  };
}

async function loadAssigneesByTicketIds(
  executor: SqliteExecutor,
  ticketIds: string[],
): Promise<Map<string, TicketAssigneeWithUser[]>> {
  const byTicket = new Map<string, TicketAssigneeWithUser[]>();
  if (ticketIds.length === 0) {
    return byTicket;
  }
  const rows = await executor.query<AssigneeJoinedRow>(
    `SELECT ta."id" AS "ta_id", ta."ticketId" AS "ta_ticketId", ta."userId" AS "ta_userId",
            ${USER_JOIN_COLUMNS}
     FROM "TicketAssignee" ta
     INNER JOIN "User" u ON u."id" = ta."userId"
     WHERE ta."ticketId" IN (${buildPlaceholders(ticketIds.length)})`,
    ticketIds,
  );
  for (const row of rows) {
    const user = mapJoinedUserEntity(row);
    if (!user) {
      continue;
    }
    const list = byTicket.get(row.ta_ticketId) ?? [];
    list.push({
      id: row.ta_id,
      ticketId: row.ta_ticketId,
      userId: row.ta_userId,
      user,
    });
    byTicket.set(row.ta_ticketId, list);
  }
  return byTicket;
}

async function loadCountsByTicketIds(
  executor: SqliteExecutor,
  ticketIds: string[],
): Promise<Map<string, KanbanTicketCounts>> {
  const counts = new Map<string, KanbanTicketCounts>();
  if (ticketIds.length === 0) {
    return counts;
  }
  const placeholders = buildPlaceholders(ticketIds.length);
  const [commentRows, attachmentRows] = await Promise.all([
    executor.query<{ ticketId: string; total: number }>(
      `SELECT "ticketId", COUNT(*) AS "total"
       FROM "TicketComment"
       WHERE "ticketId" IN (${placeholders})
       GROUP BY "ticketId"`,
      ticketIds,
    ),
    executor.query<{ ticketId: string; total: number }>(
      `SELECT ta."ticketId", COUNT(*) AS "total"
       FROM "TicketAttachment" ta
       INNER JOIN "Upload" up ON up."id" = ta."uploadId"
       WHERE ta."ticketId" IN (${placeholders})
         AND up."deletedAt" IS NULL
       GROUP BY ta."ticketId"`,
      ticketIds,
    ),
  ]);
  for (const id of ticketIds) {
    counts.set(id, { comments: 0, attachments: 0 });
  }
  for (const row of commentRows) {
    const entry = counts.get(row.ticketId);
    if (entry) {
      entry.comments = Number(row.total);
    }
  }
  for (const row of attachmentRows) {
    const entry = counts.get(row.ticketId);
    if (entry) {
      entry.attachments = Number(row.total);
    }
  }
  return counts;
}

async function loadTicketComments(
  executor: SqliteExecutor,
  ticketId: string,
): Promise<TicketCommentWithAuthor[]> {
  const rows = await executor.query<CommentJoinedRow>(
    `SELECT tc."id" AS "tc_id", tc."content" AS "tc_content", tc."ticketId" AS "tc_ticketId",
            tc."authorId" AS "tc_authorId", tc."createdAt" AS "tc_createdAt",
            tc."updatedAt" AS "tc_updatedAt", ${USER_JOIN_COLUMNS}
     FROM "TicketComment" tc
     INNER JOIN "User" u ON u."id" = tc."authorId"
     WHERE tc."ticketId" = ?
     ORDER BY tc."createdAt" ASC, tc."rowid" ASC`,
    [ticketId],
  );
  const result: TicketCommentWithAuthor[] = [];
  for (const row of rows) {
    const author = mapJoinedUserEntity(row);
    if (!author) {
      continue;
    }
    result.push({
      id: row.tc_id,
      content: row.tc_content,
      ticketId: row.tc_ticketId,
      authorId: row.tc_authorId,
      createdAt: parseDate(row.tc_createdAt),
      updatedAt: parseDate(row.tc_updatedAt),
      author,
    });
  }
  return result;
}

async function loadTicketAttachments(
  executor: SqliteExecutor,
  ticketId: string,
): Promise<TicketAttachmentWithUpload[]> {
  const rows = await executor.query<AttachmentJoinedRow>(
    `SELECT att."id" AS "att_id", att."ticketId" AS "att_ticketId", att."uploadId" AS "att_uploadId",
            up."id" AS "up_id", up."key" AS "up_key", up."url" AS "up_url",
            up."filename" AS "up_filename", up."mimeType" AS "up_mimeType", up."size" AS "up_size",
            up."type" AS "up_type", up."context" AS "up_context", up."uploadedBy" AS "up_uploadedBy",
            up."documentId" AS "up_documentId", up."projectId" AS "up_projectId",
            up."folderId" AS "up_folderId", up."createdAt" AS "up_createdAt",
            up."updatedAt" AS "up_updatedAt", up."deletedAt" AS "up_deletedAt"
     FROM "TicketAttachment" att
     INNER JOIN "Upload" up ON up."id" = att."uploadId"
     WHERE att."ticketId" = ?
       AND up."deletedAt" IS NULL`,
    [ticketId],
  );
  return rows.map((row) => ({
    id: row.att_id,
    ticketId: row.att_ticketId,
    uploadId: row.att_uploadId,
    upload: mapUploadFromJoined(row),
  }));
}

async function loadTicketDocumentLinks(
  executor: SqliteExecutor,
  ticketId: string,
): Promise<TicketDocumentLinkWithDocument[]> {
  const rows = await executor.query<DocLinkJoinedRow>(
    `SELECT tdl."id" AS "tdl_id", tdl."ticketId" AS "tdl_ticketId", tdl."documentId" AS "tdl_documentId",
            d."id", d."sid", d."name", d."content", d."rawContent",
            d."authorId", d."projectId", d."folderId",
            d."isPublic", d."shareToken", d."version", d."updatedBy",
            d."createdAt", d."updatedAt", d."deletedAt",
            u."id" AS "author_id", u."name" AS "author_name",
            u."email" AS "author_email", u."image" AS "author_image"
     FROM "TicketDocumentLink" tdl
     INNER JOIN "Document" d ON d."id" = tdl."documentId"
     LEFT JOIN "User" u ON u."id" = d."authorId"
     WHERE tdl."ticketId" = ?`,
    [ticketId],
  );
  return rows.map((row) => ({
    id: row.tdl_id,
    ticketId: row.tdl_ticketId,
    documentId: row.tdl_documentId,
    document: mapDocumentRow(row, true),
  }));
}

async function loadTicketFokeraLinks(
  executor: SqliteExecutor,
  ticketId: string,
): Promise<TicketFokeraLinkWithFokera[]> {
  const rows = await executor.query<FokeraLinkJoinedRow>(
    `SELECT tfl."id" AS "tfl_id", tfl."ticketId" AS "tfl_ticketId", tfl."fokeraId" AS "tfl_fokeraId",
            f."id" AS "f_id", f."thoughtsBoardId" AS "f_thoughtsBoardId", f."elementId" AS "f_elementId",
            f."name" AS "f_name", f."content" AS "f_content",
            f."positionX" AS "f_positionX", f."positionY" AS "f_positionY",
            f."width" AS "f_width", f."height" AS "f_height", f."color" AS "f_color",
            f."thoughtBubbleId" AS "f_thoughtBubbleId",
            f."createdAt" AS "f_createdAt", f."updatedAt" AS "f_updatedAt"
     FROM "TicketFokeraLink" tfl
     INNER JOIN "Fokera" f ON f."id" = tfl."fokeraId"
     WHERE tfl."ticketId" = ?`,
    [ticketId],
  );
  return rows.map((row) => ({
    id: row.tfl_id,
    ticketId: row.tfl_ticketId,
    fokeraId: row.tfl_fokeraId,
    fokera: mapFokeraFromJoined(row),
  }));
}

async function loadTicketWatchers(
  executor: SqliteExecutor,
  ticketId: string,
): Promise<TicketWatcherWithUser[]> {
  const rows = await executor.query<WatcherJoinedRow>(
    `SELECT tw."id" AS "tw_id", tw."ticketId" AS "tw_ticketId", tw."userId" AS "tw_userId",
            ${USER_JOIN_COLUMNS}
     FROM "TicketWatcher" tw
     INNER JOIN "User" u ON u."id" = tw."userId"
     WHERE tw."ticketId" = ?`,
    [ticketId],
  );
  const result: TicketWatcherWithUser[] = [];
  for (const row of rows) {
    const user = mapJoinedUserEntity(row);
    if (!user) {
      continue;
    }
    result.push({
      id: row.tw_id,
      ticketId: row.tw_ticketId,
      userId: row.tw_userId,
      user,
    });
  }
  return result;
}

async function listProjectTickets(
  executor: SqliteExecutor,
  projectId: string,
  options?: ListProjectTicketsOptions,
): Promise<KanbanTicketListItem[]> {
  const includeDescription = options?.includeDescription !== false;
  const includeAuthor = Boolean(options?.includeAuthor);
  const columns = includeDescription ? TICKET_FULL_COLUMNS : TICKET_META_COLUMNS;
  const authorSelect = includeAuthor ? `, ${USER_JOIN_COLUMNS}` : '';
  const authorJoin = includeAuthor ? 'LEFT JOIN "User" u ON u."id" = t."authorId"' : '';

  const rows = await executor.query<TicketWithAuthorRow>(
    `SELECT ${columns}${authorSelect}
     FROM "KanbanTicket" t
     ${authorJoin}
     WHERE t."projectId" = ?
     ORDER BY t."position" ASC, t."rowid" ASC`,
    [projectId],
  );
  if (rows.length === 0) {
    return [];
  }

  const ticketIds = rows.map((row) => row.id);
  const assigneesMap = options?.includeAssignees
    ? await loadAssigneesByTicketIds(executor, ticketIds)
    : undefined;
  const countsMap = options?.includeCounts
    ? await loadCountsByTicketIds(executor, ticketIds)
    : undefined;

  return rows.map((row): KanbanTicketListItem => {
    const item: KanbanTicketListItem = mapTicketRow(row, includeDescription);
    if (includeAuthor) {
      const author = mapJoinedUserEntity(row);
      if (author) {
        item.author = author;
      }
    }
    if (assigneesMap) {
      item.assignees = assigneesMap.get(row.id) ?? [];
    }
    if (countsMap) {
      item._count = countsMap.get(row.id) ?? { comments: 0, attachments: 0 };
    }
    return item;
  });
}

async function findTicketByIdHydrated(
  executor: SqliteExecutor,
  id: string,
): Promise<KanbanTicketDetails | null> {
  const rows = await executor.query<TicketWithAuthorRow>(
    `SELECT ${TICKET_FULL_COLUMNS}, ${USER_JOIN_COLUMNS}
     FROM "KanbanTicket" t
     LEFT JOIN "User" u ON u."id" = t."authorId"
     WHERE t."id" = ?
     LIMIT 1`,
    [id],
  );
  const row = rows[0];
  if (!row) {
    return null;
  }

  const [
    assigneesByTicket,
    comments,
    attachments,
    documentLinks,
    fokeraLinks,
    watchers,
  ] = await Promise.all([
    loadAssigneesByTicketIds(executor, [id]),
    loadTicketComments(executor, id),
    loadTicketAttachments(executor, id),
    loadTicketDocumentLinks(executor, id),
    loadTicketFokeraLinks(executor, id),
    loadTicketWatchers(executor, id),
  ]);
  const author = mapJoinedUserEntity(row);

  return {
    ...mapTicketRow(row, true),
    ...(author ? { author } : {}),
    assignees: assigneesByTicket.get(id) ?? [],
    comments,
    attachments,
    documentLinks,
    fokeraLinks,
    watchers,
  };
}

export function createSqliteKanbanTicketRepository(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): KanbanTicketRepository {
  const findById = async (id: string): Promise<KanbanTicketEntity | null> => {
    const rows = await executor.query<KanbanTicketRow>(
      `SELECT ${TICKET_FULL_COLUMNS} FROM "KanbanTicket" t WHERE t."id" = ? LIMIT 1`,
      [id],
    );
    return rows[0] ? mapTicketRow(rows[0], true) : null;
  };

  return {
    findById,

    findByIdHydrated: (id: string): Promise<KanbanTicketDetails | null> =>
      findTicketByIdHydrated(executor, id),

    listByProject: (
      projectId: string,
      options?: ListProjectTicketsOptions,
    ): Promise<KanbanTicketListItem[]> =>
      listProjectTickets(executor, projectId, options),

    async listCompletedCandidates(
      completedColumnIds: string[],
      statusPrefix = 'col_cmp_',
    ): Promise<KanbanTicketEntity[]> {
      const prefixClause = 'substr(t."status", 1, length(?)) = ?';
      const params: SqliteParam[] = [];
      let whereClause = prefixClause;

      if (completedColumnIds.length > 0) {
        whereClause = `(t."status" IN (${buildPlaceholders(completedColumnIds.length)}) OR ${prefixClause})`;
        params.push(...completedColumnIds);
      }
      params.push(statusPrefix, statusPrefix);

      const rows = await executor.query<KanbanTicketRow>(
        `SELECT ${TICKET_FULL_COLUMNS} FROM "KanbanTicket" t WHERE ${whereClause}`,
        params,
      );
      return rows.map((row) => mapTicketRow(row, true));
    },

    async getMaxPosition(
      projectId: string,
      status: string,
    ): Promise<number | null> {
      const rows = await executor.query<{ maxPos: number | null }>(
        'SELECT MAX("position") AS "maxPos" FROM "KanbanTicket" WHERE "projectId" = ? AND "status" = ?',
        [projectId, status],
      );
      const maxPos = rows[0]?.maxPos;
      return maxPos === null || maxPos === undefined ? null : Number(maxPos);
    },

    async create(
      input: CreateKanbanTicketRecordInput,
    ): Promise<KanbanTicketEntity> {
      const id = input.id ?? ids.cuid();
      const now = clock.now();
      const nowIso = toIso(now);
      const description = input.description ?? null;
      const priority = input.priority ?? TicketPriority.MEDIUM;
      const dueDate = input.dueDate ?? null;
      const completedAt = input.completedAt ?? null;

      await executor.execute(
        `INSERT INTO "KanbanTicket" (
           "id", "title", "description", "priority", "position",
           "projectId", "authorId", "dueDate", "completedAt", "status",
           "createdAt", "updatedAt"
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          id,
          input.title,
          stringifyJson(description),
          priority,
          input.position,
          input.projectId,
          input.authorId,
          dueDate ? toIso(dueDate) : null,
          completedAt ? toIso(completedAt) : null,
          input.status,
          nowIso,
          nowIso,
        ],
      );

      return {
        id,
        title: input.title,
        description,
        priority,
        position: input.position,
        projectId: input.projectId,
        authorId: input.authorId,
        status: input.status,
        dueDate,
        completedAt,
        createdAt: now,
        updatedAt: now,
      };
    },

    async update(
      id: string,
      data: UpdateKanbanTicketRecordInput,
    ): Promise<KanbanTicketEntity> {
      const { sql, params } = buildTicketUpdateSql(id, data, toIso(clock.now()));
      const result = await executor.execute(sql, params);
      if (result.changes === 0) {
        throw new Error(`KanbanTicket ${id} not found`);
      }
      const updated = await findById(id);
      if (!updated) {
        throw new Error(`KanbanTicket ${id} not found`);
      }
      return updated;
    },

    async delete(id: string): Promise<boolean> {
      const result = await executor.execute(
        'DELETE FROM "KanbanTicket" WHERE "id" = ?',
        [id],
      );
      return result.changes > 0;
    },

    async deleteMany(targetIds: string[]): Promise<number> {
      if (targetIds.length === 0) {
        return 0;
      }
      const result = await executor.execute(
        `DELETE FROM "KanbanTicket" WHERE "id" IN (${buildPlaceholders(targetIds.length)})`,
        targetIds,
      );
      return result.changes;
    },

    async deleteByProjectAndStatuses(
      projectId: string,
      statuses: string[],
    ): Promise<number> {
      if (statuses.length === 0) {
        return 0;
      }
      const result = await executor.execute(
        `DELETE FROM "KanbanTicket"
         WHERE "projectId" = ? AND "status" IN (${buildPlaceholders(statuses.length)})`,
        [projectId, ...statuses],
      );
      return result.changes;
    },
  };
}
