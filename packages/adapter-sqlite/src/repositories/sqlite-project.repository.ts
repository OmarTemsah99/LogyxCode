import type { ProjectEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  CreateProjectRecordInput,
  IdGeneratorPort,
  ListProjectsParams,
  ProjectRepository,
  UpdateProjectRecordInput,
} from '@logyx/core/ports';
import type { SqliteExecutor, SqliteParam } from '../executor/sqlite-executor.js';
import {
  appendPatchField,
  buildLimitOffsetClause,
  mapAuthorSummary,
  parseDate,
  parseNullableDate,
  toIso,
} from './row-mappers.js';

interface ProjectJoinedRow {
  id: string;
  name: string;
  authorId: string;
  organizationId: string;
  position: number;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  author_id: string | null;
  author_name: string | null;
  author_email: string | null;
  author_image: string | null;
}

const PROJECT_JOIN_SELECT = `
  SELECT
    p."id", p."name", p."authorId", p."organizationId", p."position",
    p."createdAt", p."updatedAt", p."deletedAt",
    u."id" AS "author_id", u."name" AS "author_name",
    u."email" AS "author_email", u."image" AS "author_image"
  FROM "Project" p
  LEFT JOIN "User" u ON u."id" = p."authorId"
`;

function mapProjectRow(row: ProjectJoinedRow): ProjectEntity {
  return {
    id: row.id,
    name: row.name,
    authorId: row.authorId,
    organizationId: row.organizationId,
    position: Number(row.position),
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
    deletedAt: parseNullableDate(row.deletedAt),
    author: mapAuthorSummary(row),
  };
}

function buildListProjectsQuery(params: ListProjectsParams): {
  sql: string;
  values: SqliteParam[];
} {
  const conditions: string[] = [];
  const values: SqliteParam[] = [];
  const includeDeleted = params.includeDeleted ?? false;

  if (params.organizationId !== undefined) {
    conditions.push('p."organizationId" = ?');
    values.push(params.organizationId);
  }
  if (!includeDeleted) {
    conditions.push('p."deletedAt" IS NULL');
  }

  const whereClause =
    conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';
  const limitClause = buildLimitOffsetClause(values, params.skip, params.take);

  return {
    sql: `${PROJECT_JOIN_SELECT}${whereClause} ORDER BY p."createdAt" DESC${limitClause}`,
    values,
  };
}

function buildProjectUpdateSql(
  projectId: string,
  patch: UpdateProjectRecordInput,
  updatedAt: string,
): { sql: string; values: SqliteParam[] } {
  const assignments: string[] = [];
  const values: SqliteParam[] = [];

  appendPatchField(assignments, values, 'name', patch.name);
  appendPatchField(assignments, values, 'position', patch.position);
  assignments.push('"updatedAt" = ?');
  values.push(updatedAt);
  values.push(projectId);

  return {
    sql: `UPDATE "Project" SET ${assignments.join(', ')} WHERE "id" = ?`,
    values,
  };
}

export function createSqliteProjectRepository(
  executor: SqliteExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): ProjectRepository {
  const findById = async (
    projectId: string,
    options?: { includeDeleted?: boolean },
  ): Promise<ProjectEntity | null> => {
    const includeDeleted = options?.includeDeleted ?? true;
    const deletedFilter = includeDeleted ? '' : ' AND p."deletedAt" IS NULL';
    const rows = await executor.query<ProjectJoinedRow>(
      `${PROJECT_JOIN_SELECT} WHERE p."id" = ?${deletedFilter} LIMIT 1`,
      [projectId],
    );
    return rows[0] ? mapProjectRow(rows[0]) : null;
  };

  const requireById = async (projectId: string): Promise<ProjectEntity> => {
    const found = await findById(projectId, { includeDeleted: true });
    if (!found) {
      throw new Error(`Project ${projectId} not found`);
    }
    return found;
  };

  return {
    findById,

    async list(params: ListProjectsParams): Promise<ProjectEntity[]> {
      const { sql, values } = buildListProjectsQuery(params);
      const rows = await executor.query<ProjectJoinedRow>(sql, values);
      return rows.map(mapProjectRow);
    },

    async countActiveByWorkspace(organizationId: string): Promise<number> {
      const rows = await executor.query<{ count: number }>(
        'SELECT COUNT(*) AS "count" FROM "Project" WHERE "organizationId" = ? AND "deletedAt" IS NULL',
        [organizationId],
      );
      return Number(rows[0]?.count ?? 0);
    },

    async create(input: CreateProjectRecordInput): Promise<ProjectEntity> {
      const id = input.id ?? ids.cuid();
      const now = toIso(clock.now());
      await executor.execute(
        `INSERT INTO "Project" ("id", "name", "authorId", "organizationId", "position", "createdAt", "updatedAt", "deletedAt")
         VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`,
        [
          id,
          input.name,
          input.authorId,
          input.organizationId,
          input.position ?? 0,
          now,
          now,
        ],
      );
      return requireById(id);
    },

    async update(
      projectId: string,
      patch: UpdateProjectRecordInput,
    ): Promise<ProjectEntity> {
      const { sql, values } = buildProjectUpdateSql(
        projectId,
        patch,
        toIso(clock.now()),
      );
      await executor.execute(sql, values);
      return requireById(projectId);
    },

    async softDelete(
      projectId: string,
      deletedAt: Date,
    ): Promise<ProjectEntity> {
      await executor.execute(
        'UPDATE "Project" SET "deletedAt" = ?, "updatedAt" = ? WHERE "id" = ?',
        [toIso(deletedAt), toIso(clock.now()), projectId],
      );
      return requireById(projectId);
    },

    async restore(projectId: string): Promise<ProjectEntity> {
      await executor.execute(
        'UPDATE "Project" SET "deletedAt" = NULL, "updatedAt" = ? WHERE "id" = ?',
        [toIso(clock.now()), projectId],
      );
      return requireById(projectId);
    },

    async listDeletedByWorkspace(
      organizationId: string,
      since: Date,
    ): Promise<ProjectEntity[]> {
      const rows = await executor.query<ProjectJoinedRow>(
        `${PROJECT_JOIN_SELECT}
         WHERE p."organizationId" = ?
           AND p."deletedAt" IS NOT NULL
           AND p."deletedAt" >= ?
         ORDER BY p."deletedAt" DESC`,
        [organizationId, toIso(since)],
      );
      return rows.map(mapProjectRow);
    },

    async purgeExpired(cutoff: Date): Promise<number> {
      const result = await executor.execute(
        'DELETE FROM "Project" WHERE "deletedAt" IS NOT NULL AND "deletedAt" <= ?',
        [toIso(cutoff)],
      );
      return result.changes;
    },

    async countActiveDocuments(projectId: string): Promise<number> {
      const rows = await executor.query<{ count: number }>(
        'SELECT COUNT(*) AS "count" FROM "Document" WHERE "projectId" = ? AND "deletedAt" IS NULL',
        [projectId],
      );
      return Number(rows[0]?.count ?? 0);
    },

    async hardDelete(projectId: string): Promise<void> {
      await executor.execute('DELETE FROM "Project" WHERE "id" = ?', [projectId]);
    },

    async deleteDeletedByAuthor(authorId: string): Promise<number> {
      const result = await executor.execute(
        'DELETE FROM "Project" WHERE "authorId" = ? AND "deletedAt" IS NOT NULL',
        [authorId],
      );
      return result.changes;
    },
  };
}
