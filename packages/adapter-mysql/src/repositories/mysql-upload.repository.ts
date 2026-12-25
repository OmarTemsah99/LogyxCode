import type {
  UploadContext,
  UploadEntity,
  UploadType,
  UploadWithRelations,
} from '@logyx/core/domain';
import type {
  ClockPort,
  CreateUploadRecordInput,
  IdGeneratorPort,
  UpdateUploadRecordInput,
  UploadRepository,
} from '@logyx/core/ports';
import type { MysqlExecutor, MysqlParam } from '../executor/mysql-executor.js';
import {
  appendPatchField,
  buildPlaceholders,
  mapProjectSummary,
  parseDate,
  parseNullableDate,
  toIso,
  type MysqlDateValue,
} from './row-mappers.js';

interface UploadRow {
  id: string;
  key: string;
  url: string;
  filename: string;
  mimeType: string;
  size: number | string;
  type: UploadType;
  context: UploadContext;
  uploadedBy: string;
  documentId: string | null;
  projectId: string | null;
  folderId: string | null;
  createdAt: MysqlDateValue;
  updatedAt: MysqlDateValue;
  deletedAt: MysqlDateValue | null;
}

interface UploadJoinedRow extends UploadRow {
  u_id: string | null;
  u_name: string | null;
  u_email: string | null;
  u_image: string | null;
  p_id: string | null;
  p_orgId: string | null;
  p_name: string | null;
  p_authorId: string | null;
  p_deletedAt: MysqlDateValue | null;
  d_id: string | null;
  d_name: string | null;
  d_projectId: string | null;
  dp_id: string | null;
  dp_orgId: string | null;
  dp_name: string | null;
  dp_authorId: string | null;
  dp_deletedAt: MysqlDateValue | null;
  f_id: string | null;
  f_projectId: string | null;
  f_name: string | null;
  f_authorId: string | null;
  f_deletedAt: MysqlDateValue | null;
  fp_id: string | null;
  fp_orgId: string | null;
  fp_name: string | null;
  fp_authorId: string | null;
  fp_deletedAt: MysqlDateValue | null;
}

const UPLOAD_COLUMNS = `
  \`id\`, \`key\`, \`url\`, \`filename\`, \`mimeType\`, \`size\`, \`type\`, \`context\`,
  \`uploadedBy\`, \`documentId\`, \`projectId\`, \`folderId\`,
  \`createdAt\`, \`updatedAt\`, \`deletedAt\`
`;

const UPLOAD_RELATIONS_SELECT = `
  SELECT
    u.\`id\`, u.\`key\`, u.\`url\`, u.\`filename\`, u.\`mimeType\`, u.\`size\`, u.\`type\`, u.\`context\`,
    u.\`uploadedBy\`, u.\`documentId\`, u.\`projectId\`, u.\`folderId\`,
    u.\`createdAt\`, u.\`updatedAt\`, u.\`deletedAt\`,
    usr.\`id\` AS \`u_id\`, usr.\`name\` AS \`u_name\`, usr.\`email\` AS \`u_email\`, usr.\`image\` AS \`u_image\`,
    p.\`id\` AS \`p_id\`, p.\`organizationId\` AS \`p_orgId\`, p.\`name\` AS \`p_name\`, p.\`authorId\` AS \`p_authorId\`, p.\`deletedAt\` AS \`p_deletedAt\`,
    d.\`id\` AS \`d_id\`, d.\`name\` AS \`d_name\`, d.\`projectId\` AS \`d_projectId\`,
    dp.\`id\` AS \`dp_id\`, dp.\`organizationId\` AS \`dp_orgId\`, dp.\`name\` AS \`dp_name\`, dp.\`authorId\` AS \`dp_authorId\`, dp.\`deletedAt\` AS \`dp_deletedAt\`,
    f.\`id\` AS \`f_id\`, f.\`projectId\` AS \`f_projectId\`, f.\`name\` AS \`f_name\`, f.\`authorId\` AS \`f_authorId\`, f.\`deletedAt\` AS \`f_deletedAt\`,
    fp.\`id\` AS \`fp_id\`, fp.\`organizationId\` AS \`fp_orgId\`, fp.\`name\` AS \`fp_name\`, fp.\`authorId\` AS \`fp_authorId\`, fp.\`deletedAt\` AS \`fp_deletedAt\`
  FROM \`Upload\` u
  LEFT JOIN \`User\` usr ON usr.\`id\` = u.\`uploadedBy\`
  LEFT JOIN \`Project\` p ON p.\`id\` = u.\`projectId\`
  LEFT JOIN \`Document\` d ON d.\`id\` = u.\`documentId\`
  LEFT JOIN \`Project\` dp ON dp.\`id\` = d.\`projectId\`
  LEFT JOIN \`Folder\` f ON f.\`id\` = u.\`folderId\`
  LEFT JOIN \`Project\` fp ON fp.\`id\` = f.\`projectId\`
`;

function mapUploadRow(row: UploadRow): UploadEntity {
  return {
    id: row.id,
    key: row.key,
    url: row.url,
    filename: row.filename,
    mimeType: row.mimeType,
    size: Number(row.size),
    type: row.type,
    context: row.context,
    uploadedBy: row.uploadedBy,
    documentId: row.documentId,
    projectId: row.projectId,
    folderId: row.folderId,
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
    deletedAt: parseNullableDate(row.deletedAt),
  };
}

function mapUploadWithRelations(row: UploadJoinedRow): UploadWithRelations {
  const base = mapUploadRow(row);
  const user = row.u_id
    ? { id: row.u_id, name: row.u_name, email: row.u_email, image: row.u_image }
    : null;
  const project = mapProjectSummary(row.p_id, row.p_orgId, row.p_name, row.p_authorId, row.p_deletedAt);
  const document =
    row.d_id && row.d_projectId
      ? {
          id: row.d_id,
          name: row.d_name ?? '',
          projectId: row.d_projectId,
          project: mapProjectSummary(row.dp_id, row.dp_orgId, row.dp_name, row.dp_authorId, row.dp_deletedAt),
        }
      : null;
  const folder =
    row.f_id && row.f_projectId
      ? {
          id: row.f_id,
          projectId: row.f_projectId,
          name: row.f_name,
          authorId: row.f_authorId,
          deletedAt: parseNullableDate(row.f_deletedAt),
          project: mapProjectSummary(row.fp_id, row.fp_orgId, row.fp_name, row.fp_authorId, row.fp_deletedAt),
        }
      : null;

  return { ...base, user, project, document, folder };
}

async function findUploadById(
  executor: MysqlExecutor,
  id: string,
  includeDeleted: boolean,
): Promise<UploadEntity | null> {
  const clause = includeDeleted ? '' : 'AND `deletedAt` IS NULL';
  const rows = await executor.query<UploadRow>(
    `SELECT ${UPLOAD_COLUMNS} FROM \`Upload\` WHERE \`id\` = ? ${clause} LIMIT 1`,
    [id],
  );
  return rows[0] ? mapUploadRow(rows[0]) : null;
}

export function createMysqlUploadRepository(
  executor: MysqlExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): UploadRepository {
  return {
    findById: (id, options) =>
      findUploadById(executor, id, Boolean(options?.includeDeleted)),

    async findByKey(key, options) {
      const clause = options?.includeDeleted ? '' : 'AND `deletedAt` IS NULL';
      const rows = await executor.query<UploadRow>(
        `SELECT ${UPLOAD_COLUMNS} FROM \`Upload\` WHERE \`key\` = ? ${clause} LIMIT 1`,
        [key],
      );
      return rows[0] ? mapUploadRow(rows[0]) : null;
    },

    async findByIdWithRelations(id) {
      const rows = await executor.query<UploadJoinedRow>(
        `${UPLOAD_RELATIONS_SELECT} WHERE u.\`id\` = ? LIMIT 1`,
        [id],
      );
      return rows[0] ? mapUploadWithRelations(rows[0]) : null;
    },

    async create(input: CreateUploadRecordInput) {
      const id = input.id ?? ids.cuid();
      const now = toIso(clock.now());
      await executor.execute(
        `INSERT INTO \`Upload\` (
           \`id\`, \`key\`, \`url\`, \`filename\`, \`mimeType\`, \`size\`, \`type\`, \`context\`,
           \`uploadedBy\`, \`documentId\`, \`projectId\`, \`folderId\`,
           \`createdAt\`, \`updatedAt\`, \`deletedAt\`
         ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NULL)`,
        [
          id,
          input.key,
          input.url,
          input.filename,
          input.mimeType,
          input.size,
          input.type,
          input.context,
          input.uploadedBy,
          input.documentId ?? null,
          input.projectId ?? null,
          input.folderId ?? null,
          now,
          now,
        ],
      );
      const created = await findUploadById(executor, id, true);
      if (!created) {
        throw new Error(`Failed to reload created upload ${id}`);
      }
      return created;
    },

    async update(id, patch: UpdateUploadRecordInput) {
      const assignments: string[] = [];
      const params: MysqlParam[] = [];
      appendPatchField(assignments, params, 'filename', patch.filename);
      appendPatchField(assignments, params, 'folderId', patch.folderId);
      appendPatchField(assignments, params, 'url', patch.url);
      assignments.push('`updatedAt` = ?');
      params.push(toIso(clock.now()), id);

      const result = await executor.execute(
        `UPDATE \`Upload\` SET ${assignments.join(', ')} WHERE \`id\` = ?`,
        params,
      );
      if (result.changes === 0) {
        throw new Error(`Upload ${id} not found`);
      }
      const updated = await findUploadById(executor, id, true);
      if (!updated) {
        throw new Error(`Upload ${id} not found`);
      }
      return updated;
    },

    async softDelete(id, deletedAt) {
      await executor.execute(
        'UPDATE `Upload` SET `deletedAt` = ?, `updatedAt` = ? WHERE `id` = ?',
        [toIso(deletedAt), toIso(clock.now()), id],
      );
    },

    async restore(id) {
      await executor.execute(
        'UPDATE `Upload` SET `deletedAt` = NULL, `updatedAt` = ? WHERE `id` = ?',
        [toIso(clock.now()), id],
      );
    },

    async hardDelete(id) {
      await executor.execute('DELETE FROM `Upload` WHERE `id` = ?', [id]);
    },

    async hardDeleteManyByIds(targetIds) {
      if (targetIds.length === 0) {
        return 0;
      }
      const result = await executor.execute(
        `DELETE FROM \`Upload\` WHERE \`id\` IN (${buildPlaceholders(targetIds.length)})`,
        targetIds,
      );
      return result.changes;
    },

    async listDeletedByWorkspace(workspaceId) {
      const rows = await executor.query<UploadJoinedRow>(
        `${UPLOAD_RELATIONS_SELECT}
         WHERE u.\`deletedAt\` IS NOT NULL
           AND COALESCE(p.\`organizationId\`, dp.\`organizationId\`, fp.\`organizationId\`) = ?
         ORDER BY u.\`deletedAt\` DESC`,
        [workspaceId],
      );
      return rows.map(mapUploadWithRelations);
    },

    async listDeletedByUploader(userId) {
      const rows = await executor.query<UploadRow>(
        `SELECT ${UPLOAD_COLUMNS} FROM \`Upload\` WHERE \`uploadedBy\` = ? AND \`deletedAt\` IS NOT NULL`,
        [userId],
      );
      return rows.map(mapUploadRow);
    },

    async listExpiredDeleted(cutoff) {
      const rows = await executor.query<UploadRow>(
        `SELECT ${UPLOAD_COLUMNS} FROM \`Upload\` WHERE \`deletedAt\` IS NOT NULL AND \`deletedAt\` <= ?`,
        [toIso(cutoff)],
      );
      return rows.map(mapUploadRow);
    },

    async listByDocument(documentId) {
      const rows = await executor.query<UploadRow>(
        `SELECT ${UPLOAD_COLUMNS} FROM \`Upload\` WHERE \`documentId\` = ? AND \`deletedAt\` IS NULL ORDER BY \`createdAt\` DESC, \`seq\` DESC`,
        [documentId],
      );
      return rows.map(mapUploadRow);
    },

    async listByProject(projectId) {
      const rows = await executor.query<UploadRow>(
        `SELECT ${UPLOAD_COLUMNS} FROM \`Upload\` WHERE \`projectId\` = ? AND \`deletedAt\` IS NULL ORDER BY \`createdAt\` DESC, \`seq\` DESC`,
        [projectId],
      );
      return rows.map(mapUploadRow);
    },

    async listInlineByDocument(documentId) {
      const rows = await executor.query<UploadRow>(
        `SELECT ${UPLOAD_COLUMNS} FROM \`Upload\` WHERE \`documentId\` = ? AND \`context\` = 'EDITOR_INLINE'`,
        [documentId],
      );
      return rows.map(mapUploadRow);
    },

    async listByUploaderAndContext(userId, context) {
      const rows = await executor.query<UploadRow>(
        `SELECT ${UPLOAD_COLUMNS} FROM \`Upload\` WHERE \`uploadedBy\` = ? AND \`context\` = ?`,
        [userId, context],
      );
      return rows.map(mapUploadRow);
    },

    async sumActiveSizeByWorkspace(workspaceId) {
      const rows = await executor.query<{ total: number | string | null }>(
        `SELECT COALESCE(SUM(u.\`size\`), 0) AS \`total\`
         FROM \`Upload\` u
         LEFT JOIN \`Project\` p ON p.\`id\` = u.\`projectId\`
         LEFT JOIN \`Document\` d ON d.\`id\` = u.\`documentId\`
         LEFT JOIN \`Project\` dp ON dp.\`id\` = d.\`projectId\`
         LEFT JOIN \`Folder\` f ON f.\`id\` = u.\`folderId\`
         LEFT JOIN \`Project\` fp ON fp.\`id\` = f.\`projectId\`
         WHERE u.\`deletedAt\` IS NULL
           AND COALESCE(p.\`organizationId\`, dp.\`organizationId\`, fp.\`organizationId\`) = ?`,
        [workspaceId],
      );
      return Number(rows[0]?.total ?? 0);
    },
  };
}
