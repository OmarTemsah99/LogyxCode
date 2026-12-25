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
import type { MysqlExecutor, MysqlParam } from '../executor/mysql-executor.js';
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
  type MysqlDateValue,
} from './row-mappers.js';

interface DocumentOperationRow {
  id: string;
  docId: string;
  blockId: string;
  userId: string;
  opType: OperationType;
  beforeData: unknown;
  afterData: unknown;
  createdAt: MysqlDateValue;
}

interface DocumentLinkRow {
  id: string;
  sourceId: string;
  targetId: string;
  projectId: string;
  createdAt: MysqlDateValue;
}

const MYSQL_MAX_BIGINT_LIMIT = '18446744073709551615';

const DOC_META_COLUMNS = `
  d.\`id\`, d.\`sid\`, d.\`name\`, d.\`authorId\`, d.\`projectId\`, d.\`folderId\`,
  d.\`isPublic\`, d.\`shareToken\`, d.\`version\`, d.\`updatedBy\`,
  d.\`createdAt\`, d.\`updatedAt\`, d.\`deletedAt\`,
  u.\`id\` AS \`author_id\`, u.\`name\` AS \`author_name\`,
  u.\`email\` AS \`author_email\`, u.\`image\` AS \`author_image\`
`;

const DOC_FULL_COLUMNS = `
  d.\`id\`, d.\`sid\`, d.\`name\`, d.\`content\`, d.\`rawContent\`,
  d.\`authorId\`, d.\`projectId\`, d.\`folderId\`,
  d.\`isPublic\`, d.\`shareToken\`, d.\`version\`, d.\`updatedBy\`,
  d.\`createdAt\`, d.\`updatedAt\`, d.\`deletedAt\`,
  u.\`id\` AS \`author_id\`, u.\`name\` AS \`author_name\`,
  u.\`email\` AS \`author_email\`, u.\`image\` AS \`author_image\`
`;

function buildDocumentUpdateSql(
  id: string,
  patch: UpdateDocumentRecordInput,
  updatedAt: string,
): { sql: string; params: MysqlParam[] } {
  const assignments: string[] = [];
  const params: MysqlParam[] = [];

  appendPatchField(assignments, params, 'name', patch.name);
  if (patch.content !== undefined) {
    assignments.push('`content` = ?');
    params.push(stringifyJson(patch.content));
  }
  appendPatchField(assignments, params, 'rawContent', patch.rawContent);
  appendPatchField(assignments, params, 'projectId', patch.projectId);
  appendPatchField(assignments, params, 'folderId', patch.folderId);
  if (patch.isPublic !== undefined) {
    assignments.push('`isPublic` = ?');
    params.push(fromBool(patch.isPublic));
  }
  appendPatchField(assignments, params, 'shareToken', patch.shareToken);
  appendPatchField(assignments, params, 'version', patch.version);
  appendPatchField(assignments, params, 'updatedBy', patch.updatedBy);

  assignments.push('`updatedAt` = ?');
  params.push(updatedAt);
  params.push(id);

  return {
    sql: `UPDATE \`Document\` SET ${assignments.join(', ')} WHERE \`id\` = ?`,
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
  executor: MysqlExecutor,
  id: string,
  includeDeleted: boolean,
  forUpdate = false,
): Promise<DocumentEntity | null> {
  const deletedClause = includeDeleted ? '' : 'AND d.`deletedAt` IS NULL';
  const lockClause = forUpdate ? ' FOR UPDATE' : '';
  const rows = await executor.query<DocumentRow>(
    `SELECT ${DOC_FULL_COLUMNS}
     FROM \`Document\` d
     LEFT JOIN \`User\` u ON u.\`id\` = d.\`authorId\`
     WHERE d.\`id\` = ? ${deletedClause}
     LIMIT 1${lockClause}`,
    [id],
  );
  return rows[0] ? mapDocumentRow(rows[0], true) : null;
}

async function listDocuments(
  executor: MysqlExecutor,
  params: ListDocumentsParams,
): Promise<DocumentEntity[]> {
  const includeContent = Boolean(params.includeContent);
  const columns = includeContent ? DOC_FULL_COLUMNS : DOC_META_COLUMNS;
  const sqlParams: MysqlParam[] = [params.workspaceId];
  let where = 'p.`organizationId` = ? AND d.`deletedAt` IS NULL';

  if (params.projectId) {
    where += ' AND d.`projectId` = ?';
    sqlParams.push(params.projectId);
  }

  let limitClause = '';
  if (params.take !== undefined) {
    limitClause = ' LIMIT ?';
    sqlParams.push(Math.max(0, Math.floor(params.take)));
  } else if (params.skip !== undefined) {
    limitClause = ` LIMIT ${MYSQL_MAX_BIGINT_LIMIT}`;
  }
  if (params.skip !== undefined) {
    limitClause += ' OFFSET ?';
    sqlParams.push(Math.max(0, Math.floor(params.skip)));
  }

  const rows = await executor.query<DocumentRow>(
    `SELECT ${columns}
     FROM \`Document\` d
     INNER JOIN \`Project\` p ON p.\`id\` = d.\`projectId\`
     LEFT JOIN \`User\` u ON u.\`id\` = d.\`authorId\`
     WHERE ${where}
     ORDER BY d.\`createdAt\` DESC, d.\`sid\` DESC${limitClause}`,
    sqlParams,
  );
  return rows.map((row) => mapDocumentRow(row, includeContent));
}

async function replaceDocumentLinks(
  executor: MysqlExecutor,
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
        `DELETE FROM \`DocumentLink\` WHERE \`sourceId\` = ? AND \`targetId\` IN (${placeholders})`,
        [sourceId, ...toRemove],
      );
    }
    const createdAt = toIso(clock.now());
    for (const targetId of toAdd) {
      await tx.execute(
        `INSERT IGNORE INTO \`DocumentLink\` (\`id\`, \`sourceId\`, \`targetId\`, \`projectId\`, \`createdAt\`)
         VALUES (?, ?, ?, ?, ?)`,
        [ids.cuid(), sourceId, targetId, projectId, createdAt],
      );
    }
  });
}

export function createMysqlDocumentRepository(
  executor: MysqlExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): DocumentRepository {
  return {
    findById: (id, options) =>
      findDocumentById(
        executor,
        id,
        Boolean(options?.includeDeleted),
        Boolean(options?.forUpdate),
      ),

    async findBySid(sid, options) {
      const deletedClause = options?.includeDeleted ? '' : 'AND d.`deletedAt` IS NULL';
      const rows = await executor.query<DocumentRow>(
        `SELECT ${DOC_FULL_COLUMNS}
         FROM \`Document\` d
         LEFT JOIN \`User\` u ON u.\`id\` = d.\`authorId\`
         WHERE d.\`sid\` = ? ${deletedClause}
         LIMIT 1`,
        [sid],
      );
      return rows[0] ? mapDocumentRow(rows[0], true) : null;
    },

    async findByShareToken(shareToken) {
      const rows = await executor.query<DocumentRow>(
        `SELECT ${DOC_FULL_COLUMNS}
         FROM \`Document\` d
         LEFT JOIN \`User\` u ON u.\`id\` = d.\`authorId\`
         WHERE d.\`shareToken\` = ? AND d.\`isPublic\` = 1 AND d.\`deletedAt\` IS NULL
         LIMIT 1`,
        [shareToken],
      );
      return rows[0] ? mapDocumentRow(rows[0], true) : null;
    },

    list: (params) => listDocuments(executor, params),

    async listDeletedByWorkspace(workspaceId, since) {
      const rows = await executor.query<DocumentRow>(
        `SELECT ${DOC_FULL_COLUMNS}
         FROM \`Document\` d
         INNER JOIN \`Project\` p ON p.\`id\` = d.\`projectId\`
         LEFT JOIN \`User\` u ON u.\`id\` = d.\`authorId\`
         WHERE p.\`organizationId\` = ? AND d.\`deletedAt\` IS NOT NULL AND d.\`deletedAt\` >= ?
         ORDER BY d.\`deletedAt\` DESC`,
        [workspaceId, toIso(since)],
      );
      return rows.map((row) => mapDocumentRow(row, true));
    },

    async create(input: CreateDocumentRecordInput) {
      const id = input.id ?? ids.cuid();
      const now = toIso(clock.now());
      await executor.execute(
        `INSERT INTO \`Document\` (
           \`id\`, \`name\`, \`content\`, \`rawContent\`, \`authorId\`,
           \`projectId\`, \`folderId\`, \`isPublic\`, \`shareToken\`, \`version\`,
           \`updatedBy\`, \`createdAt\`, \`updatedAt\`, \`deletedAt\`
         )
         VALUES (?, ?, ?, ?, ?, ?, ?, 0, NULL, 1, NULL, ?, ?, NULL)`,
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
        'UPDATE `Document` SET `deletedAt` = ?, `updatedAt` = ? WHERE `id` = ?',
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
        'UPDATE `Document` SET `deletedAt` = NULL, `updatedAt` = ? WHERE `id` = ?',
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
      await executor.execute('DELETE FROM `Document` WHERE `id` = ?', [id]);
    },

    async deleteDeletedByAuthor(authorId) {
      const result = await executor.execute(
        'DELETE FROM `Document` WHERE `authorId` = ? AND `deletedAt` IS NOT NULL',
        [authorId],
      );
      return result.changes;
    },

    async purgeExpired(cutoff) {
      const result = await executor.execute(
        'DELETE FROM `Document` WHERE `deletedAt` IS NOT NULL AND `deletedAt` <= ?',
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
            `INSERT INTO \`DocumentOperation\` (
               \`id\`, \`docId\`, \`blockId\`, \`userId\`, \`opType\`, \`beforeData\`, \`afterData\`, \`createdAt\`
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
        `SELECT \`id\`, \`docId\`, \`blockId\`, \`userId\`, \`opType\`, \`beforeData\`, \`afterData\`, \`createdAt\`
         FROM \`DocumentOperation\`
         WHERE \`docId\` = ?
         ORDER BY \`createdAt\` ASC, \`seq\` ASC`,
        [docId],
      );
      return rows.map(mapOperationRow);
    },

    async purgeExpiredOperations(cutoff) {
      const result = await executor.execute(
        'DELETE FROM `DocumentOperation` WHERE `createdAt` <= ?',
        [toIso(cutoff)],
      );
      return result.changes;
    },

    async listLinksBySource(sourceId) {
      const rows = await executor.query<DocumentLinkRow>(
        'SELECT `id`, `sourceId`, `targetId`, `projectId`, `createdAt` FROM `DocumentLink` WHERE `sourceId` = ? ORDER BY `createdAt` ASC',
        [sourceId],
      );
      return rows.map(mapLinkRow);
    },

    replaceLinks: (sourceId, projectId, toAdd, toRemove) =>
      replaceDocumentLinks(executor, clock, ids, sourceId, projectId, toAdd, toRemove),

    async listBacklinkDocuments(documentId) {
      const rows = await executor.query<DocumentRow>(
        `SELECT ${DOC_FULL_COLUMNS}
         FROM \`DocumentLink\` l
         INNER JOIN \`Document\` d ON d.\`id\` = l.\`sourceId\`
         LEFT JOIN \`User\` u ON u.\`id\` = d.\`authorId\`
         WHERE l.\`targetId\` = ?`,
        [documentId],
      );
      return rows.map((row) => mapDocumentRow(row, true));
    },

    async listOutgoingLinkDocuments(documentId) {
      const rows = await executor.query<DocumentRow>(
        `SELECT ${DOC_FULL_COLUMNS}
         FROM \`DocumentLink\` l
         INNER JOIN \`Document\` d ON d.\`id\` = l.\`targetId\`
         LEFT JOIN \`User\` u ON u.\`id\` = d.\`authorId\`
         WHERE l.\`sourceId\` = ?`,
        [documentId],
      );
      return rows.map((row) => mapDocumentRow(row, true));
    },
  };
}

export function createMysqlProjectGraphReadPort(
  executor: MysqlExecutor,
): ProjectGraphReadPort {
  return {
    async loadSnapshot(projectId, workspaceId): Promise<ProjectGraphSnapshot> {
      const documents = await executor.query<{ id: string; name: string }>(
        `SELECT d.\`id\`, d.\`name\`
         FROM \`Document\` d
         INNER JOIN \`Project\` p ON p.\`id\` = d.\`projectId\`
         WHERE d.\`projectId\` = ? AND p.\`organizationId\` = ? AND d.\`deletedAt\` IS NULL`,
        [projectId, workspaceId],
      );
      const documentLinks = await executor.query<{ sourceId: string; targetId: string }>(
        `SELECT l.\`sourceId\`, l.\`targetId\`
         FROM \`DocumentLink\` l
         INNER JOIN \`Project\` p ON p.\`id\` = l.\`projectId\`
         WHERE l.\`projectId\` = ? AND p.\`organizationId\` = ?`,
        [projectId, workspaceId],
      );
      const tickets = await executor.query<{ id: string; title: string }>(
        `SELECT t.\`id\`, t.\`title\`
         FROM \`KanbanTicket\` t
         INNER JOIN \`Project\` p ON p.\`id\` = t.\`projectId\`
         WHERE t.\`projectId\` = ? AND p.\`organizationId\` = ?`,
        [projectId, workspaceId],
      );
      const ticketDocumentLinks = await executor.query<{
        ticketId: string;
        documentId: string;
      }>(
        `SELECT l.\`ticketId\`, l.\`documentId\`
         FROM \`TicketDocumentLink\` l
         INNER JOIN \`KanbanTicket\` t ON t.\`id\` = l.\`ticketId\`
         INNER JOIN \`Project\` p ON p.\`id\` = t.\`projectId\`
         WHERE t.\`projectId\` = ? AND p.\`organizationId\` = ?`,
        [projectId, workspaceId],
      );
      const ticketFokeraLinks = await executor.query<{
        ticketId: string;
        fokeraId: string;
      }>(
        `SELECT l.\`ticketId\`, l.\`fokeraId\`
         FROM \`TicketFokeraLink\` l
         INNER JOIN \`KanbanTicket\` t ON t.\`id\` = l.\`ticketId\`
         INNER JOIN \`Project\` p ON p.\`id\` = t.\`projectId\`
         WHERE t.\`projectId\` = ? AND p.\`organizationId\` = ?`,
        [projectId, workspaceId],
      );
      return {
        documents,
        documentLinks,
        tickets,
        ticketDocumentLinks,
        ticketFokeraLinks,
        fokeras: [],
        boardElements: [],
      };
    },
  };
}
