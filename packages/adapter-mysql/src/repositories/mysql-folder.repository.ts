import type { FolderEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  CreateFolderRecordInput,
  FolderRepository,
  IdGeneratorPort,
  ListFoldersParams,
  UpdateFolderRecordInput,
} from '@logyx/core/ports';
import type { MysqlExecutor, MysqlParam } from '../executor/mysql-executor.js';
import {
  appendPatchField,
  buildPaginationClause,
  mapAuthorSummary,
  mapProjectSummary,
  parseDate,
  parseNullableDate,
  toIso,
  type MysqlDateValue,
} from './row-mappers.js';

interface FolderRow {
  id: string;
  name: string;
  authorId: string;
  projectId: string;
  parentId: string | null;
  createdAt: MysqlDateValue;
  updatedAt: MysqlDateValue;
  deletedAt: MysqlDateValue | null;
  author_id: string | null;
  author_name: string | null;
  author_email: string | null;
  author_image: string | null;
  p_id?: string | null;
  p_orgId?: string | null;
  p_name?: string | null;
  p_authorId?: string | null;
  p_deletedAt?: MysqlDateValue | null;
}

const FOLDER_WITH_AUTHOR_COLUMNS = `
  f.\`id\`, f.\`name\`, f.\`authorId\`, f.\`projectId\`, f.\`parentId\`,
  f.\`createdAt\`, f.\`updatedAt\`, f.\`deletedAt\`,
  u.\`id\` AS \`author_id\`, u.\`name\` AS \`author_name\`,
  u.\`email\` AS \`author_email\`, u.\`image\` AS \`author_image\`
`;

const FOLDER_WITH_PROJECT_COLUMNS = `
  ${FOLDER_WITH_AUTHOR_COLUMNS},
  p.\`id\` AS \`p_id\`, p.\`organizationId\` AS \`p_orgId\`, p.\`name\` AS \`p_name\`,
  p.\`authorId\` AS \`p_authorId\`, p.\`deletedAt\` AS \`p_deletedAt\`
`;

function mapFolderRow(row: FolderRow, includeProject: boolean): FolderEntity {
  const base: FolderEntity = {
    id: row.id,
    name: row.name,
    authorId: row.authorId,
    projectId: row.projectId,
    parentId: row.parentId ?? null,
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
    deletedAt: parseNullableDate(row.deletedAt),
    author: mapAuthorSummary(row),
  };
  if (!includeProject) {
    return base;
  }
  return {
    ...base,
    project: mapProjectSummary(
      row.p_id,
      row.p_orgId,
      row.p_name,
      row.p_authorId,
      row.p_deletedAt,
    ),
  };
}

async function findFolderById(
  executor: MysqlExecutor,
  folderId: string,
  includeDeleted: boolean,
  includeProject: boolean,
): Promise<FolderEntity | null> {
  const deletedClause = includeDeleted ? '' : ' AND f.`deletedAt` IS NULL';
  const columns = includeProject ? FOLDER_WITH_PROJECT_COLUMNS : FOLDER_WITH_AUTHOR_COLUMNS;
  const projectJoin = includeProject
    ? ' LEFT JOIN `Project` p ON p.`id` = f.`projectId`'
    : '';
  const rows = await executor.query<FolderRow>(
    `SELECT ${columns}
     FROM \`Folder\` f
     LEFT JOIN \`User\` u ON u.\`id\` = f.\`authorId\`${projectJoin}
     WHERE f.\`id\` = ?${deletedClause}
     LIMIT 1`,
    [folderId],
  );
  return rows[0] ? mapFolderRow(rows[0], includeProject) : null;
}

async function reloadRequiredFolder(
  executor: MysqlExecutor,
  folderId: string,
): Promise<FolderEntity> {
  const folder = await findFolderById(executor, folderId, true, false);
  if (!folder) {
    throw new Error(`Folder ${folderId} not found`);
  }
  return folder;
}

function buildUpdateFolderQuery(
  folderId: string,
  patch: UpdateFolderRecordInput,
  updatedAt: string,
): { sql: string; params: MysqlParam[] } {
  const assignments: string[] = [];
  const params: MysqlParam[] = [];

  appendPatchField(assignments, params, 'name', patch.name);
  appendPatchField(assignments, params, 'parentId', patch.parentId);
  assignments.push('`updatedAt` = ?');
  params.push(updatedAt, folderId);

  return {
    sql: `UPDATE \`Folder\` SET ${assignments.join(', ')} WHERE \`id\` = ?`,
    params,
  };
}

export function createMysqlFolderRepository(
  executor: MysqlExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): FolderRepository {
  return {
    findById: (folderId, options) =>
      findFolderById(
        executor,
        folderId,
        options?.includeDeleted ?? true,
        options?.includeProject ?? true,
      ),

    async list(params: ListFoldersParams) {
      const conditions: string[] = [];
      const sqlParams: MysqlParam[] = [];

      if (params.projectId) {
        conditions.push('f.`projectId` = ?');
        sqlParams.push(params.projectId);
      }
      if (!(params.includeDeleted ?? false)) {
        conditions.push('f.`deletedAt` IS NULL');
      }

      const where = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';
      const pagination = buildPaginationClause(params.skip, params.take);
      const rows = await executor.query<FolderRow>(
        `SELECT ${FOLDER_WITH_AUTHOR_COLUMNS}
         FROM \`Folder\` f
         LEFT JOIN \`User\` u ON u.\`id\` = f.\`authorId\`${where}
         ORDER BY f.\`createdAt\` DESC, f.\`id\` DESC${pagination}`,
        sqlParams,
      );
      return rows.map((row) => mapFolderRow(row, false));
    },

    async create(input: CreateFolderRecordInput) {
      const id = input.id ?? ids.cuid();
      const now = toIso(clock.now());
      await executor.execute(
        `INSERT INTO \`Folder\` (
           \`id\`, \`name\`, \`authorId\`, \`projectId\`, \`parentId\`,
           \`createdAt\`, \`updatedAt\`, \`deletedAt\`
         ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`,
        [
          id,
          input.name,
          input.authorId,
          input.projectId,
          input.parentId ?? null,
          now,
          now,
        ],
      );
      return reloadRequiredFolder(executor, id);
    },

    async update(folderId, patch) {
      const { sql, params } = buildUpdateFolderQuery(
        folderId,
        patch,
        toIso(clock.now()),
      );
      await executor.execute(sql, params);
      return reloadRequiredFolder(executor, folderId);
    },

    async softDelete(folderId, deletedAt) {
      await executor.execute(
        'UPDATE `Folder` SET `deletedAt` = ?, `updatedAt` = ? WHERE `id` = ?',
        [toIso(deletedAt), toIso(clock.now()), folderId],
      );
      return reloadRequiredFolder(executor, folderId);
    },

    async restore(folderId) {
      await executor.execute(
        'UPDATE `Folder` SET `deletedAt` = NULL, `updatedAt` = ? WHERE `id` = ?',
        [toIso(clock.now()), folderId],
      );
      return reloadRequiredFolder(executor, folderId);
    },

    async listDeletedByWorkspace(organizationId, since) {
      const rows = await executor.query<FolderRow>(
        `SELECT ${FOLDER_WITH_AUTHOR_COLUMNS}
         FROM \`Folder\` f
         INNER JOIN \`Project\` p ON p.\`id\` = f.\`projectId\`
         LEFT JOIN \`User\` u ON u.\`id\` = f.\`authorId\`
         WHERE p.\`organizationId\` = ? AND f.\`deletedAt\` IS NOT NULL AND f.\`deletedAt\` >= ?
         ORDER BY f.\`deletedAt\` DESC, f.\`id\` DESC`,
        [organizationId, toIso(since)],
      );
      return rows.map((row) => mapFolderRow(row, false));
    },

    async purgeExpired(cutoff) {
      const result = await executor.execute(
        'DELETE FROM `Folder` WHERE `deletedAt` IS NOT NULL AND `deletedAt` <= ?',
        [toIso(cutoff)],
      );
      return result.changes;
    },

    async findParentId(folderId) {
      const rows = await executor.query<{ parentId: string | null }>(
        'SELECT `parentId` FROM `Folder` WHERE `id` = ? LIMIT 1',
        [folderId],
      );
      return rows[0]?.parentId ?? null;
    },

    async hardDelete(folderId) {
      await executor.execute('DELETE FROM `Folder` WHERE `id` = ?', [folderId]);
    },

    async deleteDeletedByAuthor(authorId) {
      const result = await executor.execute(
        'DELETE FROM `Folder` WHERE `authorId` = ? AND `deletedAt` IS NOT NULL',
        [authorId],
      );
      return result.changes;
    },
  };
}
