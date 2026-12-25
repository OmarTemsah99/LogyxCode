import type {
  DocumentEntity,
  DocumentLinkEntity,
  DocumentOperationEntity,
  OperationType,
  ProjectGraphSnapshot,
} from '@logyx/core/domain';
import type {
  ClockPort,
  CreateDocumentOperationInput,
  CreateDocumentRecordInput,
  DocumentRepository,
  IdGeneratorPort,
  ListDocumentsParams,
  ProjectGraphReadPort,
  UpdateDocumentRecordInput,
} from '@logyx/core/ports';
import type { SqliteExecutor, SqliteParam } from '../executor/sqlite-executor.js';
import {
  appendPatchField,
  buildPlaceholders,
  fromBool,
  mapDocumentRow,
  parseDate,
  parseJson,
  stringifyJson,
  toIso,
  type DocumentRow,
} from './row-mappers.js';

interface DocumentOperationRow {
  id: string;
  docId: string;
  blockId: string;
  userId: string;
  opType: OperationType;
  beforeData: string | null;
  afterData: string | null;
  createdAt: string;
}

interface DocumentLinkRow {
  id: string;
  sourceId: string;
  targetId: string;
  projectId: string;
  createdAt: string;
}

const DOC_META_COLUMNS = `
  d."id", d."sid", d."name", d."authorId", d."projectId", d."folderId",
  d."isPublic", d."shareToken", d."version", d."updatedBy",
  d."createdAt", d."updatedAt", d."deletedAt",
  u."id" AS "author_id", u."name" AS "author_name",
  u."email" AS "author_email", u."image" AS "author_image"
`;

const DOC_FULL_COLUMNS = `
  d."id", d."sid", d."name", d."content", d."rawContent",
  d."authorId", d."projectId", d."folderId",
  d."isPublic", d."shareToken", d."version", d."updatedBy",
  d."createdAt", d."updatedAt", d."deletedAt",
  u."id" AS "author_id", u."name" AS "author_name",
  u."email" AS "author_email", u."image" AS "author_image"
`;

function buildDocumentUpdateSql(
  id: string,
  patch: UpdateDocumentRecordInput,
  updatedAt: string,
): { sql: string; params: SqliteParam[] } {
  const assignments: string[] = [];
  const params: SqliteParam[] = [];

  appendPatchField(assignments, params, 'name', patch.name);
  if (patch.content !== undefined) {
    assignments.push('"content" = ?');
    params.push(stringifyJson(patch.content));
  }
  appendPatchField(assignments, params, 'rawContent', patch.rawContent);
  appendPatchField(assignments, params, 'projectId', patch.projectId);
  appendPatchField(assignments, params, 'folderId', patch.folderId);
  if (patch.isPublic !== undefined) {
    assignments.push('"isPublic" = ?');
    params.push(fromBool(patch.isPublic));
  }
  appendPatchField(assignments, params, 'shareToken', patch.shareToken);
  appendPatchField(assignments, params, 'version', patch.version);
  appendPatchField(assignments, params, 'updatedBy', patch.updatedBy);

  assignments.push('"updatedAt" = ?');
  params.push(updatedAt);
  params.push(id);

  return {
    sql: `UPDATE "Document" SET ${assignments.join(', ')} WHERE "id" = ?`,
    params,
  };
}

function mapOperationRow(row: DocumentOperationRow): DocumentOperationEntity {
  return {
    id: row.id,
    docId: row.docId,
    blockId: row.blockId,
    userId: row.userId,
    opType: row.opType,
    beforeData: parseJson(row.beforeData),
    afterData: parseJson(row.afterData),
    createdAt: parseDate(row.createdAt),
  };
}

function mapLinkRow(row: DocumentLinkRow): DocumentLinkEntity {
  return {
    id: row.id,
    sourceId: row.sourceId,
    targetId: row.targetId,
    projectId: row.projectId,
    createdAt: parseDate(row.createdAt),
  };
}

async function findDocumentById(
  executor: SqliteExecutor,
  id: string,
  includeDeleted: boolean,
): Promise<DocumentEntity | null> {
  const deletedClause = includeDeleted ? '' : 'AND d."deletedAt" IS NULL';
  const rows = await executor.query<DocumentRow>(
    `SELECT ${DOC_FULL_COLUMNS}
     FROM "Document" d
     LEFT JOIN "User" u ON u."id" = d."authorId"
     WHERE d."id" = ? ${deletedClause}
     LIMIT 1`,
    [id],
  );
  return rows[0] ? mapDocumentRow(rows[0], true) : null;
}

async function listDocuments(
  executor: SqliteExecutor,
  params: ListDocumentsParams,
): Promise<DocumentEntity[]> {
  const includeContent = Boolean(params.includeContent);
  const columns = includeContent ? DOC_FULL_COLUMNS : DOC_META_COLUMNS;
  const sqlParams: SqliteParam[] = [params.workspaceId];
  let where = 'p."organizationId" = ? AND d."deletedAt" IS NULL';

  if (params.projectId) {
    where += ' AND d."projectId" = ?';
    sqlParams.push(params.projectId);
  }

  let limitClause = '';
  if (params.take !== undefined) {
    limitClause = ' LIMIT ?';
    sqlParams.push(params.take);
  } else if (params.skip !== undefined) {
    limitClause = ' LIMIT -1';
  }
  if (params.skip !== undefined) {
    limitClause += ' OFFSET ?';
    sqlParams.push(params.skip);
  }

  const rows = await executor.query<DocumentRow>(
    `SELECT ${columns}
     FROM "Document" d
     INNER JOIN "Project" p ON p."id" = d."projectId"
     LEFT JOIN "User" u ON u."id" = d."authorId"
     WHERE ${where}
     ORDER BY d."createdAt" DESC, d."rowid" DESC${limitClause}`,
    sqlParams,
  );
  return rows.map((row) => mapDocumentRow(row, includeContent));
}

async function replaceDocumentLinks(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
  sourceId: string,
  projectId: string,
  toAdd: string[],
  toRemove: string[],
): Promise<void> {
  await executor.transaction(async (tx) => {
    if (toRemove.length > 0) {
      const placeholders = buildPlaceholders(toRemove.length);
      await tx.execute(
        `DELETE FROM "DocumentLink" WHERE "sourceId" = ? AND "targetId" IN (${placeholders})`,
        [sourceId, ...toRemove],
      );
    }
    const createdAt = toIso(clock.now());
    for (const targetId of toAdd) {
      await tx.execute(
        `INSERT OR IGNORE INTO "DocumentLink" ("id", "sourceId", "targetId", "projectId", "createdAt")
         VALUES (?, ?, ?, ?, ?)`,
        [ids.cuid(), sourceId, targetId, projectId, createdAt],
      );
    }
  });
}

export function createSqliteDocumentRepository(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): DocumentRepository {
  return {
    findById: (id, options) =>
      findDocumentById(executor, id, Boolean(options?.includeDeleted)),

    async findBySid(sid, options) {
      const deletedClause = options?.includeDeleted ? '' : 'AND d."deletedAt" IS NULL';
      const rows = await executor.query<DocumentRow>(
        `SELECT ${DOC_FULL_COLUMNS}
         FROM "Document" d
         LEFT JOIN "User" u ON u."id" = d."authorId"
         WHERE d."sid" = ? ${deletedClause}
         LIMIT 1`,
        [sid],
      );
      return rows[0] ? mapDocumentRow(rows[0], true) : null;
    },

    async findByShareToken(shareToken) {
      const rows = await executor.query<DocumentRow>(
        `SELECT ${DOC_FULL_COLUMNS}
         FROM "Document" d
         LEFT JOIN "User" u ON u."id" = d."authorId"
         WHERE d."shareToken" = ? AND d."isPublic" = 1 AND d."deletedAt" IS NULL
         LIMIT 1`,
        [shareToken],
      );
      return rows[0] ? mapDocumentRow(rows[0], true) : null;
    },

    list: (params) => listDocuments(executor, params),

    async listDeletedByWorkspace(workspaceId, since) {
      const rows = await executor.query<DocumentRow>(
        `SELECT ${DOC_FULL_COLUMNS}
         FROM "Document" d
         INNER JOIN "Project" p ON p."id" = d."projectId"
         LEFT JOIN "User" u ON u."id" = d."authorId"
         WHERE p."organizationId" = ? AND d."deletedAt" IS NOT NULL AND d."deletedAt" >= ?
         ORDER BY d."deletedAt" DESC`,
        [workspaceId, toIso(since)],
      );
      return rows.map((row) => mapDocumentRow(row, true));
    },

    async create(input: CreateDocumentRecordInput) {
      const id = input.id ?? ids.cuid();
      const now = toIso(clock.now());
      await executor.execute(
        `INSERT INTO "Document" (
           "id", "sid", "name", "content", "rawContent", "authorId",
           "projectId", "folderId", "isPublic", "shareToken", "version",
           "updatedBy", "createdAt", "updatedAt", "deletedAt"
         )
         VALUES (
           ?, (SELECT COALESCE(MAX("sid"), 0) + 1 FROM "Document"), ?, ?, ?, ?,
           ?, ?, 0, NULL, 1,
           NULL, ?, ?, NULL
         )`,
        [
          id,
          input.name,
          stringifyJson(input.content),
          input.rawContent ?? null,
          input.authorId,
          input.projectId,
          input.folderId ?? null,
          now,
          now,
        ],
      );
      const created = await findDocumentById(executor, id, true);
      if (!created) {
        throw new Error(`Failed to reload created document ${id}`);
      }
      return created;
    },

    async update(id, patch) {
      const { sql, params } = buildDocumentUpdateSql(id, patch, toIso(clock.now()));
      const result = await executor.execute(sql, params);
      if (result.changes === 0) {
        throw new Error(`Document ${id} not found`);
      }
      const updated = await findDocumentById(executor, id, true);
      if (!updated) {
        throw new Error(`Document ${id} not found`);
      }
      return updated;
    },

    async softDelete(id, deletedAt) {
      const result = await executor.execute(
        'UPDATE "Document" SET "deletedAt" = ?, "updatedAt" = ? WHERE "id" = ?',
        [toIso(deletedAt), toIso(clock.now()), id],
      );
      if (result.changes === 0) {
        throw new Error(`Document ${id} not found`);
      }
      const updated = await findDocumentById(executor, id, true);
      if (!updated) {
        throw new Error(`Document ${id} not found`);
      }
      return updated;
    },

    async restore(id) {
      const result = await executor.execute(
        'UPDATE "Document" SET "deletedAt" = NULL, "updatedAt" = ? WHERE "id" = ?',
        [toIso(clock.now()), id],
      );
      if (result.changes === 0) {
        throw new Error(`Document ${id} not found`);
      }
      const updated = await findDocumentById(executor, id, true);
      if (!updated) {
        throw new Error(`Document ${id} not found`);
      }
      return updated;
    },

    async hardDelete(id) {
      await executor.execute('DELETE FROM "Document" WHERE "id" = ?', [id]);
    },

    async deleteDeletedByAuthor(authorId) {
      const result = await executor.execute(
        'DELETE FROM "Document" WHERE "authorId" = ? AND "deletedAt" IS NOT NULL',
        [authorId],
      );
      return result.changes;
    },

    async purgeExpired(cutoff) {
      const result = await executor.execute(
        'DELETE FROM "Document" WHERE "deletedAt" IS NOT NULL AND "deletedAt" <= ?',
        [toIso(cutoff)],
      );
      return result.changes;
    },

    async createOperations(ops: CreateDocumentOperationInput[]) {
      if (ops.length === 0) {
        return;
      }
      const createdAt = toIso(clock.now());
      await executor.transaction(async (tx) => {
        for (const op of ops) {
          await tx.execute(
            `INSERT INTO "DocumentOperation" (
               "id", "docId", "blockId", "userId", "opType", "beforeData", "afterData", "createdAt"
             ) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
            [
              ids.cuid(),
              op.docId,
              op.blockId,
              op.userId,
              op.opType,
              stringifyJson(op.beforeData),
              stringifyJson(op.afterData),
              createdAt,
            ],
          );
        }
      });
    },

    async listOperations(docId) {
      const rows = await executor.query<DocumentOperationRow>(
        'SELECT * FROM "DocumentOperation" WHERE "docId" = ? ORDER BY "createdAt" ASC, "rowid" ASC',
        [docId],
      );
      return rows.map(mapOperationRow);
    },

    async purgeExpiredOperations(cutoff) {
      const result = await executor.execute(
        'DELETE FROM "DocumentOperation" WHERE "createdAt" <= ?',
        [toIso(cutoff)],
      );
      return result.changes;
    },

    async listLinksBySource(sourceId) {
      const rows = await executor.query<DocumentLinkRow>(
        'SELECT * FROM "DocumentLink" WHERE "sourceId" = ? ORDER BY "createdAt" ASC',
        [sourceId],
      );
      return rows.map(mapLinkRow);
    },

    replaceLinks: (sourceId, projectId, toAdd, toRemove) =>
      replaceDocumentLinks(executor, clock, ids, sourceId, projectId, toAdd, toRemove),

    async listBacklinkDocuments(documentId) {
      const rows = await executor.query<DocumentRow>(
        `SELECT ${DOC_FULL_COLUMNS}
         FROM "DocumentLink" l
         INNER JOIN "Document" d ON d."id" = l."sourceId"
         LEFT JOIN "User" u ON u."id" = d."authorId"
         WHERE l."targetId" = ?`,
        [documentId],
      );
      return rows.map((row) => mapDocumentRow(row, true));
    },

    async listOutgoingLinkDocuments(documentId) {
      const rows = await executor.query<DocumentRow>(
        `SELECT ${DOC_FULL_COLUMNS}
         FROM "DocumentLink" l
         INNER JOIN "Document" d ON d."id" = l."targetId"
         LEFT JOIN "User" u ON u."id" = d."authorId"
         WHERE l."sourceId" = ?`,
        [documentId],
      );
      return rows.map((row) => mapDocumentRow(row, true));
    },
  };
}

export function createSqliteProjectGraphReadPort(
  executor: SqliteExecutor,
): ProjectGraphReadPort {
  return {
    async loadSnapshot(projectId, workspaceId): Promise<ProjectGraphSnapshot> {
      const documents = await executor.query<{ id: string; name: string }>(
        `SELECT d."id", d."name"
         FROM "Document" d
         INNER JOIN "Project" p ON p."id" = d."projectId"
         WHERE d."projectId" = ? AND p."organizationId" = ? AND d."deletedAt" IS NULL`,
        [projectId, workspaceId],
      );
      const documentLinks = await executor.query<{ sourceId: string; targetId: string }>(
        `SELECT l."sourceId", l."targetId"
         FROM "DocumentLink" l
         INNER JOIN "Project" p ON p."id" = l."projectId"
         WHERE l."projectId" = ? AND p."organizationId" = ?`,
        [projectId, workspaceId],
      );
      const tickets = await executor.query<{ id: string; title: string }>(
        `SELECT t."id", t."title"
         FROM "KanbanTicket" t
         INNER JOIN "Project" p ON p."id" = t."projectId"
         WHERE t."projectId" = ? AND p."organizationId" = ?`,
        [projectId, workspaceId],
      );
      const ticketDocumentLinks = await executor.query<{
        ticketId: string;
        documentId: string;
      }>(
        `SELECT tdl."ticketId", tdl."documentId"
         FROM "TicketDocumentLink" tdl
         INNER JOIN "KanbanTicket" t ON t."id" = tdl."ticketId"
         INNER JOIN "Project" p ON p."id" = t."projectId"
         WHERE t."projectId" = ? AND p."organizationId" = ?`,
        [projectId, workspaceId],
      );
      const ticketFokeraLinks = await executor.query<{
        ticketId: string;
        fokeraId: string;
      }>(
        `SELECT tfl."ticketId", tfl."fokeraId"
         FROM "TicketFokeraLink" tfl
         INNER JOIN "KanbanTicket" t ON t."id" = tfl."ticketId"
         INNER JOIN "Project" p ON p."id" = t."projectId"
         WHERE t."projectId" = ? AND p."organizationId" = ?`,
        [projectId, workspaceId],
      );
      const boardRows = await executor.query<{ id: string }>(
        `SELECT tb."id"
         FROM "ThoughtsBoard" tb
         INNER JOIN "Project" p ON p."id" = tb."projectId"
         WHERE tb."projectId" = ? AND p."organizationId" = ?
         LIMIT 1`,
        [projectId, workspaceId],
      );
      const boardId = boardRows[0]?.id;
      let fokeras: ProjectGraphSnapshot['fokeras'] = [];
      let boardElements: ProjectGraphSnapshot['boardElements'] = [];
      if (boardId) {
        const fokeraRows = await executor.query<{
          id: string;
          elementId: string | null;
          name: string | null;
        }>(
          `SELECT "id", "elementId", "name"
           FROM "Fokera"
           WHERE "thoughtsBoardId" = ?`,
          [boardId],
        );
        fokeras = fokeraRows.map((row) => ({
          id: row.id,
          elementId:
            row.elementId && row.elementId.length > 0 ? row.elementId : row.id,
          name: row.name && row.name.length > 0 ? row.name : 'Fokera Card',
        }));

        const elementRows = await executor.query<{
          id: string;
          type: string;
          parentId: string | null;
          data: string;
        }>(
          `SELECT "id", "type", "parentId", "data"
           FROM "BoardElement"
           WHERE "thoughtsBoardId" = ? AND "isDeleted" = 0`,
          [boardId],
        );
        boardElements = elementRows.map((row) => ({
          id: row.id,
          type: row.type,
          parentId: row.parentId ?? null,
          isDeleted: false,
          data: parseJson(row.data) ?? {},
        }));
      }

      return {
        documents,
        documentLinks,
        tickets,
        ticketDocumentLinks,
        ticketFokeraLinks,
        fokeras,
        boardElements,
      };
    },
  };
}
