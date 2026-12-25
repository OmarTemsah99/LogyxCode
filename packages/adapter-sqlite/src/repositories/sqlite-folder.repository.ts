import type { FolderEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  CreateFolderRecordInput,
  FolderRepository,
  IdGeneratorPort,
  ListFoldersParams,
  UpdateFolderRecordInput,
} from '@logyx/core/ports';
import type { SqliteExecutor, SqliteParam } from '../executor/sqlite-executor.js';
import {
  appendPatchField,
  buildLimitOffsetClause,
  mapAuthorSummary,
  mapProjectSummary,
  parseDate,
  parseNullableDate,
  toIso,
} from './row-mappers.js';

interface FolderJoinedRow {
  id: string;
  name: string;
  authorId: string;
  projectId: string;
  parentId: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  author_id: string | null;
  author_name: string | null;
  author_email: string | null;
  author_image: string | null;
  p_id?: string | null;
  p_orgId?: string | null;
  p_name?: string | null;
  p_authorId?: string | null;
  p_deletedAt?: string | null;
}

const FOLDER_BASE_SELECT = `
  SELECT
    f."id", f."name", f."authorId", f."projectId", f."parentId",
    f."createdAt", f."updatedAt", f."deletedAt",
    u."id" AS "author_id", u."name" AS "author_name",
    u."email" AS "author_email", u."image" AS "author_image"
  FROM "Folder" f
  LEFT JOIN "User" u ON u."id" = f."authorId"
`;

const FOLDER_WITH_PROJECT_SELECT = `
  SELECT
    f."id", f."name", f."authorId", f."projectId", f."parentId",
    f."createdAt", f."updatedAt", f."deletedAt",
    u."id" AS "author_id", u."name" AS "author_name",
    u."email" AS "author_email", u."image" AS "author_image",
    p."id" AS "p_id", p."organizationId" AS "p_orgId", p."name" AS "p_name",
    p."authorId" AS "p_authorId", p."deletedAt" AS "p_deletedAt"
  FROM "Folder" f
  LEFT JOIN "User" u ON u."id" = f."authorId"
  LEFT JOIN "Project" p ON p."id" = f."projectId"
`;

function mapFolderRow(
  row: FolderJoinedRow,
  includeProject: boolean,
): FolderEntity {
  const base: FolderEntity = {
    id: row.id,
    name: row.name,
    authorId: row.authorId,
    projectId: row.projectId,
    parentId: row.parentId,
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

function buildListFoldersQuery(params: ListFoldersParams): {
  sql: string;
  values: SqliteParam[];
} {
  const conditions: string[] = [];
  const values: SqliteParam[] = [];
  const includeDeleted = params.includeDeleted ?? false;

  if (params.projectId !== undefined) {
    conditions.push('f."projectId" = ?');
    values.push(params.projectId);
  }
  if (!includeDeleted) {
    conditions.push('f."deletedAt" IS NULL');
  }

  const whereClause =
    conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';
  const limitClause = buildLimitOffsetClause(values, params.skip, params.take);

  return {
    sql: `${FOLDER_BASE_SELECT}${whereClause} ORDER BY f."createdAt" DESC${limitClause}`,
    values,
  };
}

function buildFolderUpdateSql(
  folderId: string,
  patch: UpdateFolderRecordInput,
  updatedAt: string,
): { sql: string; values: SqliteParam[] } {
  const assignments: string[] = [];
  const values: SqliteParam[] = [];

  appendPatchField(assignments, values, 'name', patch.name);
  appendPatchField(assignments, values, 'parentId', patch.parentId);
  assignments.push('"updatedAt" = ?');
  values.push(updatedAt);
  values.push(folderId);

  return {
    sql: `UPDATE "Folder" SET ${assignments.join(', ')} WHERE "id" = ?`,
    values,
  };
}

export function createSqliteFolderRepository(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): FolderRepository {
  const findById = async (
    folderId: string,
    options?: { includeDeleted?: boolean; includeProject?: boolean },
  ): Promise<FolderEntity | null> => {
    const includeDeleted = options?.includeDeleted ?? true;
    const includeProject = options?.includeProject ?? true;
    const selectClause = includeProject
      ? FOLDER_WITH_PROJECT_SELECT
      : FOLDER_BASE_SELECT;
    const deletedFilter = includeDeleted ? '' : ' AND f."deletedAt" IS NULL';
    const rows = await executor.query<FolderJoinedRow>(
      `${selectClause} WHERE f."id" = ?${deletedFilter} LIMIT 1`,
      [folderId],
    );
    return rows[0] ? mapFolderRow(rows[0], includeProject) : null;
  };

  const requireById = async (folderId: string): Promise<FolderEntity> => {
    const found = await findById(folderId, {
      includeDeleted: true,
      includeProject: false,
    });
    if (!found) {
      throw new Error(`Folder ${folderId} not found`);
    }
    return found;
  };

  return {
    findById,

    async list(params: ListFoldersParams): Promise<FolderEntity[]> {
      const { sql, values } = buildListFoldersQuery(params);
      const rows = await executor.query<FolderJoinedRow>(sql, values);
      return rows.map((row) => mapFolderRow(row, false));
    },

    async create(input: CreateFolderRecordInput): Promise<FolderEntity> {
      const id = input.id ?? ids.cuid();
      const now = toIso(clock.now());
      await executor.execute(
        `INSERT INTO "Folder" ("id", "name", "authorId", "projectId", "parentId", "createdAt", "updatedAt", "deletedAt")
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`,
        [id, input.name, input.authorId, input.projectId, input.parentId ?? null, now, now],
      );
      return requireById(id);
    },

    async update(
      folderId: string,
      patch: UpdateFolderRecordInput,
    ): Promise<FolderEntity> {
      const { sql, values } = buildFolderUpdateSql(
        folderId,
        patch,
        toIso(clock.now()),
      );
      await executor.execute(sql, values);
      return requireById(folderId);
    },

    async softDelete(
      folderId: string,
      deletedAt: Date,
    ): Promise<FolderEntity> {
      await executor.execute(
        'UPDATE "Folder" SET "deletedAt" = ?, "updatedAt" = ? WHERE "id" = ?',
        [toIso(deletedAt), toIso(clock.now()), folderId],
      );
      return requireById(folderId);
    },

    async restore(folderId: string): Promise<FolderEntity> {
      await executor.execute(
        'UPDATE "Folder" SET "deletedAt" = NULL, "updatedAt" = ? WHERE "id" = ?',
        [toIso(clock.now()), folderId],
      );
      return requireById(folderId);
    },

    async listDeletedByWorkspace(
      organizationId: string,
      since: Date,
    ): Promise<FolderEntity[]> {
      const rows = await executor.query<FolderJoinedRow>(
        `SELECT
           f."id", f."name", f."authorId", f."projectId", f."parentId",
           f."createdAt", f."updatedAt", f."deletedAt",
           u."id" AS "author_id", u."name" AS "author_name",
           u."email" AS "author_email", u."image" AS "author_image"
         FROM "Folder" f
         INNER JOIN "Project" p ON p."id" = f."projectId"
         LEFT JOIN "User" u ON u."id" = f."authorId"
         WHERE p."organizationId" = ?
           AND f."deletedAt" IS NOT NULL
           AND f."deletedAt" >= ?
         ORDER BY f."deletedAt" DESC`,
        [organizationId, toIso(since)],
      );
      return rows.map((row) => mapFolderRow(row, false));
    },

    async purgeExpired(cutoff: Date): Promise<number> {
      const result = await executor.execute(
        'DELETE FROM "Folder" WHERE "deletedAt" IS NOT NULL AND "deletedAt" <= ?',
        [toIso(cutoff)],
      );
      return result.changes;
    },

    async findParentId(folderId: string): Promise<string | null> {
      const rows = await executor.query<{ parentId: string | null }>(
        'SELECT "parentId" FROM "Folder" WHERE "id" = ? LIMIT 1',
        [folderId],
      );
      return rows[0]?.parentId ?? null;
    },

    async hardDelete(folderId: string): Promise<void> {
      await executor.execute('DELETE FROM "Folder" WHERE "id" = ?', [folderId]);
    },

    async deleteDeletedByAuthor(authorId: string): Promise<number> {
      const result = await executor.execute(
        'DELETE FROM "Folder" WHERE "authorId" = ? AND "deletedAt" IS NOT NULL',
        [authorId],
      );
      return result.changes;
    },
  };
}
