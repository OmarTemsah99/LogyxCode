import type { BookmarkEntity } from '@logyx/core/domain';
import type {
  BookmarkRepository,
  ClockPort,
  CreateBookmarkRecordInput,
  IdGeneratorPort,
} from '@logyx/core/ports';
import type { MysqlExecutor, MysqlParam } from '../executor/mysql-executor.js';
import {
  mapDocumentRow,
  parseDate,
  toIso,
  type DocumentRow,
  type MysqlDateValue,
} from './row-mappers.js';

interface BookmarkRow {
  id: string;
  userId: string;
  documentId: string;
  projectId: string;
  createdAt: MysqlDateValue;
}

interface BookmarkWithDocRow extends BookmarkRow {
  doc_id: string | null;
  doc_sid: number | string | null;
  doc_name: string | null;
  doc_authorId: string | null;
  doc_projectId: string | null;
  doc_folderId: string | null;
  doc_isPublic: number | boolean | null;
  doc_shareToken: string | null;
  doc_version: number | string | null;
  doc_updatedBy: string | null;
  doc_createdAt: MysqlDateValue | null;
  doc_updatedAt: MysqlDateValue | null;
  doc_deletedAt: MysqlDateValue | null;
  author_id: string | null;
  author_name: string | null;
  author_email: string | null;
  author_image: string | null;
}

function mapBookmarkRow(row: BookmarkRow): BookmarkEntity {
  return {
    id: row.id,
    userId: row.userId,
    documentId: row.documentId,
    projectId: row.projectId,
    createdAt: parseDate(row.createdAt),
  };
}

function mapBookmarkWithDoc(row: BookmarkWithDocRow): BookmarkEntity {
  const base = mapBookmarkRow(row);
  if (
    !row.doc_id ||
    !row.doc_createdAt ||
    !row.doc_updatedAt ||
    !row.doc_authorId ||
    !row.doc_projectId
  ) {
    return { ...base, document: null };
  }
  const docRow: DocumentRow = {
    id: row.doc_id,
    sid: Number(row.doc_sid ?? 0),
    name: row.doc_name ?? '',
    authorId: row.doc_authorId,
    projectId: row.doc_projectId,
    folderId: row.doc_folderId,
    isPublic: row.doc_isPublic ?? 0,
    shareToken: row.doc_shareToken,
    version: Number(row.doc_version ?? 1),
    updatedBy: row.doc_updatedBy,
    createdAt: row.doc_createdAt,
    updatedAt: row.doc_updatedAt,
    deletedAt: row.doc_deletedAt,
    author_id: row.author_id,
    author_name: row.author_name,
    author_email: row.author_email,
    author_image: row.author_image,
  };
  return { ...base, document: mapDocumentRow(docRow, false) };
}

export function createMysqlBookmarkRepository(
  executor: MysqlExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): BookmarkRepository {
  return {
    async findByUserAndDocument(userId, documentId) {
      const rows = await executor.query<BookmarkRow>(
        `SELECT \`id\`, \`userId\`, \`documentId\`, \`projectId\`, \`createdAt\`
         FROM \`Bookmark\`
         WHERE \`userId\` = ? AND \`documentId\` = ?
         LIMIT 1`,
        [userId, documentId],
      );
      return rows[0] ? mapBookmarkRow(rows[0]) : null;
    },

    async create(input: CreateBookmarkRecordInput) {
      const id = input.id ?? ids.cuid();
      const createdAt = toIso(clock.now());
      await executor.execute(
        `INSERT INTO \`Bookmark\` (\`id\`, \`userId\`, \`documentId\`, \`projectId\`, \`createdAt\`)
         VALUES (?, ?, ?, ?, ?)`,
        [id, input.userId, input.documentId, input.projectId, createdAt],
      );
      return {
        id,
        userId: input.userId,
        documentId: input.documentId,
        projectId: input.projectId,
        createdAt: parseDate(createdAt),
      };
    },

    async deleteById(id) {
      await executor.execute('DELETE FROM `Bookmark` WHERE `id` = ?', [id]);
    },

    async listByUser(userId, projectId) {
      const params: MysqlParam[] = [userId];
      let where = 'b.`userId` = ?';
      if (projectId) {
        where += ' AND b.`projectId` = ?';
        params.push(projectId);
      }

      const rows = await executor.query<BookmarkWithDocRow>(
        `SELECT
           b.\`id\`, b.\`userId\`, b.\`documentId\`, b.\`projectId\`, b.\`createdAt\`,
           d.\`id\` AS \`doc_id\`, d.\`sid\` AS \`doc_sid\`, d.\`name\` AS \`doc_name\`,
           d.\`authorId\` AS \`doc_authorId\`, d.\`projectId\` AS \`doc_projectId\`,
           d.\`folderId\` AS \`doc_folderId\`, d.\`isPublic\` AS \`doc_isPublic\`,
           d.\`shareToken\` AS \`doc_shareToken\`, d.\`version\` AS \`doc_version\`,
           d.\`updatedBy\` AS \`doc_updatedBy\`, d.\`createdAt\` AS \`doc_createdAt\`,
           d.\`updatedAt\` AS \`doc_updatedAt\`, d.\`deletedAt\` AS \`doc_deletedAt\`,
           u.\`id\` AS \`author_id\`, u.\`name\` AS \`author_name\`,
           u.\`email\` AS \`author_email\`, u.\`image\` AS \`author_image\`
         FROM \`Bookmark\` b
         LEFT JOIN \`Document\` d ON d.\`id\` = b.\`documentId\`
         LEFT JOIN \`User\` u ON u.\`id\` = d.\`authorId\`
         WHERE ${where}
         ORDER BY b.\`createdAt\` DESC, b.\`seq\` DESC`,
        params,
      );
      return rows.map(mapBookmarkWithDoc);
    },
  };
}
