import type { ProjectEntity } from '@logyx/core/domain';
import type {
  ClockPort,
  CreateProjectRecordInput,
  IdGeneratorPort,
  ListProjectsParams,
  ProjectRepository,
  UpdateProjectRecordInput,
} from '@logyx/core/ports';
import type { MysqlExecutor, MysqlParam } from '../executor/mysql-executor.js';
import {
  appendPatchField,
  buildPaginationClause,
  mapAuthorSummary,
  parseDate,
  parseNullableDate,
  toIso,
  type MysqlDateValue,
} from './row-mappers.js';

interface ProjectRow {
  id: string;
  name: string;
  authorId: string;
  organizationId: string;
  position: number | string;
  createdAt: MysqlDateValue;
  updatedAt: MysqlDateValue;
  deletedAt: MysqlDateValue | null;
  author_id: string | null;
  author_name: string | null;
  author_email: string | null;
  author_image: string | null;
}

const PROJECT_WITH_AUTHOR_COLUMNS = `
  p.\`id\`, p.\`name\`, p.\`authorId\`, p.\`organizationId\`, p.\`position\`,
  p.\`createdAt\`, p.\`updatedAt\`, p.\`deletedAt\`,
  u.\`id\` AS \`author_id\`, u.\`name\` AS \`author_name\`,
  u.\`email\` AS \`author_email\`, u.\`image\` AS \`author_image\`
`;

function mapProjectRow(row: ProjectRow): ProjectEntity {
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

async function findProjectById(
  executor: MysqlExecutor,
  projectId: string,
  includeDeleted: boolean,
): Promise<ProjectEntity | null> {
  const deletedClause = includeDeleted ? '' : ' AND p.`deletedAt` IS NULL';
  const rows = await executor.query<ProjectRow>(
    `SELECT ${PROJECT_WITH_AUTHOR_COLUMNS}
     FROM \`Project\` p
     LEFT JOIN \`User\` u ON u.\`id\` = p.\`authorId\`
     WHERE p.\`id\` = ?${deletedClause}
     LIMIT 1`,
    [projectId],
  );
  return rows[0] ? mapProjectRow(rows[0]) : null;
}

async function reloadRequiredProject(
  executor: MysqlExecutor,
  projectId: string,
): Promise<ProjectEntity> {
  const project = await findProjectById(executor, projectId, true);
  if (!project) {
    throw new Error(`Project ${projectId} not found`);
  }
  return project;
}

function buildUpdateProjectQuery(
  projectId: string,
  patch: UpdateProjectRecordInput,
  updatedAt: string,
): { sql: string; params: MysqlParam[] } {
  const assignments: string[] = [];
  const params: MysqlParam[] = [];

  appendPatchField(assignments, params, 'name', patch.name);
  appendPatchField(assignments, params, 'position', patch.position);
  assignments.push('`updatedAt` = ?');
  params.push(updatedAt, projectId);

  return {
    sql: `UPDATE \`Project\` SET ${assignments.join(', ')} WHERE \`id\` = ?`,
    params,
  };
}

export function createMysqlProjectRepository(
  executor: MysqlExecutor,
  clock: ClockPort,
  ids: IdGeneratorPort,
): ProjectRepository {
  return {
    findById: (projectId, options) =>
      findProjectById(executor, projectId, options?.includeDeleted ?? true),

    async list(params: ListProjectsParams) {
      const conditions: string[] = [];
      const sqlParams: MysqlParam[] = [];

      if (params.organizationId) {
        conditions.push('p.`organizationId` = ?');
        sqlParams.push(params.organizationId);
      }
      if (!(params.includeDeleted ?? false)) {
        conditions.push('p.`deletedAt` IS NULL');
      }

      const where = conditions.length > 0 ? ` WHERE ${conditions.join(' AND ')}` : '';
      const pagination = buildPaginationClause(params.skip, params.take);
      const rows = await executor.query<ProjectRow>(
        `SELECT ${PROJECT_WITH_AUTHOR_COLUMNS}
         FROM \`Project\` p
         LEFT JOIN \`User\` u ON u.\`id\` = p.\`authorId\`${where}
         ORDER BY p.\`createdAt\` DESC, p.\`id\` DESC${pagination}`,
        sqlParams,
      );
      return rows.map(mapProjectRow);
    },

    async countActiveByWorkspace(organizationId) {
      const rows = await executor.query<{ cnt: number | string }>(
        'SELECT COUNT(*) AS `cnt` FROM `Project` WHERE `organizationId` = ? AND `deletedAt` IS NULL',
        [organizationId],
      );
      return Number(rows[0]?.cnt ?? 0);
    },

    async create(input: CreateProjectRecordInput) {
      const id = input.id ?? ids.cuid();
      const now = toIso(clock.now());
      await executor.execute(
        `INSERT INTO \`Project\` (
           \`id\`, \`name\`, \`authorId\`, \`organizationId\`, \`position\`,
           \`createdAt\`, \`updatedAt\`, \`deletedAt\`
         ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL)`,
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
      return reloadRequiredProject(executor, id);
    },

    async update(projectId, patch) {
      const { sql, params } = buildUpdateProjectQuery(
        projectId,
        patch,
        toIso(clock.now()),
      );
      await executor.execute(sql, params);
      return reloadRequiredProject(executor, projectId);
    },

    async softDelete(projectId, deletedAt) {
      await executor.execute(
        'UPDATE `Project` SET `deletedAt` = ?, `updatedAt` = ? WHERE `id` = ?',
        [toIso(deletedAt), toIso(clock.now()), projectId],
      );
      return reloadRequiredProject(executor, projectId);
    },

    async restore(projectId) {
      await executor.execute(
        'UPDATE `Project` SET `deletedAt` = NULL, `updatedAt` = ? WHERE `id` = ?',
        [toIso(clock.now()), projectId],
      );
      return reloadRequiredProject(executor, projectId);
    },

    async listDeletedByWorkspace(organizationId, since) {
      const rows = await executor.query<ProjectRow>(
        `SELECT ${PROJECT_WITH_AUTHOR_COLUMNS}
         FROM \`Project\` p
         LEFT JOIN \`User\` u ON u.\`id\` = p.\`authorId\`
         WHERE p.\`organizationId\` = ? AND p.\`deletedAt\` IS NOT NULL AND p.\`deletedAt\` >= ?
         ORDER BY p.\`deletedAt\` DESC, p.\`id\` DESC`,
        [organizationId, toIso(since)],
      );
      return rows.map(mapProjectRow);
    },

    async purgeExpired(cutoff) {
      const result = await executor.execute(
        'DELETE FROM `Project` WHERE `deletedAt` IS NOT NULL AND `deletedAt` <= ?',
        [toIso(cutoff)],
      );
      return result.changes;
    },

    async countActiveDocuments(projectId) {
      const rows = await executor.query<{ cnt: number | string }>(
        'SELECT COUNT(*) AS `cnt` FROM `Document` WHERE `projectId` = ? AND `deletedAt` IS NULL',
        [projectId],
      );
      return Number(rows[0]?.cnt ?? 0);
    },

    async hardDelete(projectId) {
      await executor.execute('DELETE FROM `Project` WHERE `id` = ?', [projectId]);
    },

    async deleteDeletedByAuthor(authorId) {
      const result = await executor.execute(
        'DELETE FROM `Project` WHERE `authorId` = ? AND `deletedAt` IS NOT NULL',
        [authorId],
      );
      return result.changes;
    },
  };
}
