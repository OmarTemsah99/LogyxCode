import { buildSearchExcerpt } from '@logyx/core';
import type {
  ResolvedWorkspaceResource,
  WorkspaceRecentItem,
  WorkspaceSearchEntityType,
  WorkspaceSearchResult,
} from '@logyx/core/domain';
import type {
  ListRecentActivityParams,
  ResolveResourceParams,
  SearchEntitiesParams,
  WorkspaceSearchPort,
} from '@logyx/core/ports';
import type { MysqlExecutor, MysqlParam } from '../executor/mysql-executor.js';
import {
  buildPaginationClause,
  buildPlaceholders,
  escapeLikeSubstring,
  mysqlDateTimeSelect,
  parseDate,
  type MysqlDateValue,
} from './row-mappers.js';

const RECENT_ACTIVITY_MERGED_LIMIT = 15;
const DEFAULT_RECENT_LIMIT_PER_TYPE = 10;

interface SearchProjectRow {
  id: string;
  name: string;
  updatedAt: MysqlDateValue;
}

interface SearchFolderRow {
  id: string;
  name: string;
  projectId: string;
  updatedAt: MysqlDateValue;
}

interface SearchDocumentRow {
  id: string;
  name: string;
  rawContent: string | null;
  projectId: string;
  updatedAt: MysqlDateValue;
}

interface SearchTicketRow {
  id: string;
  title: string;
  projectId: string;
  status: string;
  priority: string;
  updatedAt: MysqlDateValue;
}

interface SearchFokeraRow {
  id: string;
  name: string | null;
  projectId: string;
  updatedAt: MysqlDateValue;
}

interface ResolvedRow {
  id: string;
  name: string;
}

interface RecentRow {
  id: string;
  title: string;
  updatedAt: MysqlDateValue;
}

interface QueryTerms {
  readonly raw: string;
  readonly lower: string;
  readonly likePattern: string;
  readonly fulltextQuery: string | null;
}

function buildQueryTerms(query: string): QueryTerms {
  const lower = query.toLowerCase();
  const tokens = query.match(/[A-Za-z0-9]{3,}/g) ?? [];
  const uniqueTokens = Array.from(new Set(tokens));
  const fulltextQuery =
    uniqueTokens.length > 0
      ? uniqueTokens.map((token) => `+${token}*`).join(' ')
      : null;
  return {
    raw: query,
    lower,
    likePattern: `%${escapeLikeSubstring(lower)}%`,
    fulltextQuery,
  };
}

function shouldIncludeType(
  filter: WorkspaceSearchEntityType | undefined,
  target: WorkspaceSearchEntityType,
): boolean {
  return !filter || filter === target;
}

function buildSingleColMatch(
  columnSql: string,
  terms: QueryTerms,
): { sql: string; params: MysqlParam[] } {
  if (terms.fulltextQuery) {
    return {
      sql: `(MATCH(${columnSql}) AGAINST (? IN BOOLEAN MODE) OR LOWER(${columnSql}) LIKE ? ESCAPE '|')`,
      params: [terms.fulltextQuery, terms.likePattern],
    };
  }
  return {
    sql: `LOWER(${columnSql}) LIKE ? ESCAPE '|'`,
    params: [terms.likePattern],
  };
}

function buildDocumentMatch(terms: QueryTerms): {
  sql: string;
  params: MysqlParam[];
} {
  const likeClause =
    "LOWER(d.`name`) LIKE ? ESCAPE '|' OR LOWER(COALESCE(d.`rawContent`, '')) LIKE ? ESCAPE '|'";
  if (terms.fulltextQuery) {
    return {
      sql: `(MATCH(d.\`name\`, d.\`rawContent\`) AGAINST (? IN BOOLEAN MODE) OR ${likeClause})`,
      params: [terms.fulltextQuery, terms.likePattern, terms.likePattern],
    };
  }
  return {
    sql: `(${likeClause})`,
    params: [terms.likePattern, terms.likePattern],
  };
}

async function searchProjects(
  executor: MysqlExecutor,
  organizationIds: readonly string[],
  terms: QueryTerms,
  limit: number,
): Promise<WorkspaceSearchResult[]> {
  const match = buildSingleColMatch('p.`name`', terms);
  const rows = await executor.query<SearchProjectRow>(
    `SELECT p.\`id\`, p.\`name\`, p.\`updatedAt\`
     FROM \`Project\` p
     WHERE p.\`deletedAt\` IS NULL
       AND p.\`organizationId\` IN (${buildPlaceholders(organizationIds.length)})
       AND ${match.sql}
     ORDER BY p.\`updatedAt\` DESC, p.\`id\` DESC${buildPaginationClause(undefined, limit)}`,
    [...organizationIds, ...match.params],
  );
  return rows.map((row) => ({
    id: row.id,
    type: 'project',
    title: row.name,
    excerpt: row.name,
    updatedAt: parseDate(row.updatedAt).toISOString(),
  }));
}

async function searchFolders(
  executor: MysqlExecutor,
  organizationIds: readonly string[],
  terms: QueryTerms,
  limit: number,
): Promise<WorkspaceSearchResult[]> {
  const match = buildSingleColMatch('f.`name`', terms);
  const rows = await executor.query<SearchFolderRow>(
    `SELECT f.\`id\`, f.\`name\`, f.\`projectId\`, f.\`updatedAt\`
     FROM \`Folder\` f
     INNER JOIN \`Project\` p ON p.\`id\` = f.\`projectId\`
     WHERE f.\`deletedAt\` IS NULL
       AND p.\`organizationId\` IN (${buildPlaceholders(organizationIds.length)})
       AND ${match.sql}
     ORDER BY f.\`updatedAt\` DESC, f.\`id\` DESC${buildPaginationClause(undefined, limit)}`,
    [...organizationIds, ...match.params],
  );
  return rows.map((row) => ({
    id: row.id,
    type: 'folder',
    title: row.name,
    excerpt: row.name,
    projectId: row.projectId,
    updatedAt: parseDate(row.updatedAt).toISOString(),
  }));
}

async function searchDocuments(
  executor: MysqlExecutor,
  organizationIds: readonly string[],
  terms: QueryTerms,
  limit: number,
): Promise<WorkspaceSearchResult[]> {
  const match = buildDocumentMatch(terms);
  const rows = await executor.query<SearchDocumentRow>(
    `SELECT d.\`id\`, d.\`name\`, d.\`rawContent\`, d.\`projectId\`, d.\`updatedAt\`
     FROM \`Document\` d
     INNER JOIN \`Project\` p ON p.\`id\` = d.\`projectId\`
     WHERE d.\`deletedAt\` IS NULL
       AND p.\`organizationId\` IN (${buildPlaceholders(organizationIds.length)})
       AND ${match.sql}
     ORDER BY d.\`updatedAt\` DESC, d.\`id\` DESC${buildPaginationClause(undefined, limit)}`,
    [...organizationIds, ...match.params],
  );
  return rows.map((row) => ({
    id: row.id,
    type: 'document',
    title: row.name,
    excerpt: row.name.toLowerCase().includes(terms.lower)
      ? row.name
      : buildSearchExcerpt(row.rawContent, terms.raw),
    projectId: row.projectId,
    updatedAt: parseDate(row.updatedAt).toISOString(),
  }));
}

async function searchTickets(
  executor: MysqlExecutor,
  organizationIds: readonly string[],
  terms: QueryTerms,
  limit: number,
): Promise<WorkspaceSearchResult[]> {
  const match = buildSingleColMatch('t.`title`', terms);
  const rows = await executor.query<SearchTicketRow>(
    `SELECT t.\`id\`, t.\`title\`, t.\`projectId\`, t.\`status\`, t.\`priority\`,
            ${mysqlDateTimeSelect('t.`updatedAt`', 'updatedAt')}
     FROM \`KanbanTicket\` t
     INNER JOIN \`Project\` p ON p.\`id\` = t.\`projectId\`
     WHERE p.\`organizationId\` IN (${buildPlaceholders(organizationIds.length)})
       AND ${match.sql}
     ORDER BY t.\`updatedAt\` DESC, t.\`id\` DESC${buildPaginationClause(undefined, limit)}`,
    [...organizationIds, ...match.params],
  );
  return rows.map((row) => ({
    id: row.id,
    type: 'ticket',
    title: row.title,
    excerpt: `[${row.status}] [${row.priority}] ${row.title}`,
    projectId: row.projectId,
    status: row.status,
    priority: row.priority,
    updatedAt: parseDate(row.updatedAt).toISOString(),
  }));
}

async function searchFokeras(
  executor: MysqlExecutor,
  organizationIds: readonly string[],
  terms: QueryTerms,
  limit: number,
): Promise<WorkspaceSearchResult[]> {
  const match = buildSingleColMatch('f.`name`', terms);
  const rows = await executor.query<SearchFokeraRow>(
    `SELECT f.\`id\`, f.\`name\`, tb.\`projectId\`, f.\`updatedAt\`
     FROM \`Fokera\` f
     INNER JOIN \`ThoughtsBoard\` tb ON tb.\`id\` = f.\`thoughtsBoardId\`
     INNER JOIN \`Project\` p ON p.\`id\` = tb.\`projectId\`
     WHERE f.\`name\` IS NOT NULL
       AND p.\`organizationId\` IN (${buildPlaceholders(organizationIds.length)})
       AND ${match.sql}
     ORDER BY f.\`updatedAt\` DESC, f.\`id\` DESC${buildPaginationClause(undefined, limit)}`,
    [...organizationIds, ...match.params],
  );
  return rows.map((row) => ({
    id: row.id,
    type: 'fokera',
    title: row.name ?? '(untitled fokera)',
    excerpt: row.name ?? '',
    projectId: row.projectId,
    updatedAt: parseDate(row.updatedAt).toISOString(),
  }));
}

async function resolveWorkspace(
  executor: MysqlExecutor,
  organizationIds: readonly string[],
  hint: string,
  treatAsId: boolean,
): Promise<ResolvedWorkspaceResource | null> {
  if (treatAsId) {
    if (!organizationIds.includes(hint)) {
      return null;
    }
    const rows = await executor.query<ResolvedRow>(
      'SELECT `id`, `name` FROM `Organization` WHERE `id` = ? LIMIT 1',
      [hint],
    );
    return rows[0] ?? null;
  }

  const placeholders = buildPlaceholders(organizationIds.length);
  const hintLower = hint.toLowerCase();
  const bySlug = await executor.query<ResolvedRow>(
    `SELECT \`id\`, \`name\` FROM \`Organization\`
     WHERE \`id\` IN (${placeholders}) AND LOWER(\`slug\`) = ?
     LIMIT 1`,
    [...organizationIds, hintLower],
  );
  if (bySlug[0]) {
    return bySlug[0];
  }

  const byName = await executor.query<ResolvedRow>(
    `SELECT \`id\`, \`name\` FROM \`Organization\`
     WHERE \`id\` IN (${placeholders}) AND LOWER(\`name\`) LIKE ? ESCAPE '|'
     LIMIT 1`,
    [...organizationIds, `%${escapeLikeSubstring(hintLower)}%`],
  );
  return byName[0] ?? null;
}

async function resolveProject(
  executor: MysqlExecutor,
  organizationIds: readonly string[],
  hint: string,
  treatAsId: boolean,
): Promise<ResolvedWorkspaceResource | null> {
  const placeholders = buildPlaceholders(organizationIds.length);
  const params: MysqlParam[] = [...organizationIds];
  const matcher = treatAsId
    ? 'p.`id` = ?'
    : "LOWER(p.`name`) LIKE ? ESCAPE '|'";
  params.push(treatAsId ? hint : `%${escapeLikeSubstring(hint.toLowerCase())}%`);

  const rows = await executor.query<ResolvedRow>(
    `SELECT p.\`id\`, p.\`name\`
     FROM \`Project\` p
     WHERE p.\`deletedAt\` IS NULL
       AND p.\`organizationId\` IN (${placeholders})
       AND ${matcher}
     ORDER BY p.\`updatedAt\` DESC, p.\`id\` DESC
     LIMIT 1`,
    params,
  );
  return rows[0] ?? null;
}

async function resolveScopedEntity(
  executor: MysqlExecutor,
  config: {
    table: 'Document' | 'KanbanTicket' | 'Folder';
    nameColumn: 'name' | 'title';
    excludeDeleted: boolean;
  },
  params: ResolveResourceParams,
): Promise<ResolvedWorkspaceResource | null> {
  const sqlParams: MysqlParam[] = [...params.organizationIds];
  const clauses: string[] = [
    `p.\`organizationId\` IN (${buildPlaceholders(params.organizationIds.length)})`,
  ];
  if (config.excludeDeleted) {
    clauses.push('e.`deletedAt` IS NULL');
  }
  if (params.projectId) {
    clauses.push('e.`projectId` = ?');
    sqlParams.push(params.projectId);
  }
  if (params.treatAsId) {
    clauses.push('e.`id` = ?');
    sqlParams.push(params.hint);
  } else {
    clauses.push(`LOWER(e.\`${config.nameColumn}\`) LIKE ? ESCAPE '|'`);
    sqlParams.push(`%${escapeLikeSubstring(params.hint.toLowerCase())}%`);
  }

  const rows = await executor.query<ResolvedRow>(
    `SELECT e.\`id\`, e.\`${config.nameColumn}\` AS \`name\`
     FROM \`${config.table}\` e
     INNER JOIN \`Project\` p ON p.\`id\` = e.\`projectId\`
     WHERE ${clauses.join(' AND ')}
     ORDER BY e.\`updatedAt\` DESC, e.\`id\` DESC
     LIMIT 1`,
    sqlParams,
  );
  return rows[0] ?? null;
}

export function createMysqlWorkspaceSearchAdapter(
  executor: MysqlExecutor,
): WorkspaceSearchPort {
  return {
    async searchEntities(
      params: SearchEntitiesParams,
    ): Promise<WorkspaceSearchResult[]> {
      if (params.organizationIds.length === 0 || params.limit <= 0) {
        return [];
      }
      const safeLimit = Number.isFinite(params.limit)
        ? Math.max(0, Math.floor(params.limit))
        : 0;
      if (safeLimit === 0) {
        return [];
      }
      const terms = buildQueryTerms(params.query);
      const results: WorkspaceSearchResult[] = [];

      if (shouldIncludeType(params.entityType, 'project')) {
        results.push(
          ...(await searchProjects(executor, params.organizationIds, terms, safeLimit)),
        );
      }
      if (shouldIncludeType(params.entityType, 'folder')) {
        results.push(
          ...(await searchFolders(executor, params.organizationIds, terms, safeLimit)),
        );
      }
      if (shouldIncludeType(params.entityType, 'document')) {
        results.push(
          ...(await searchDocuments(executor, params.organizationIds, terms, safeLimit)),
        );
      }
      if (shouldIncludeType(params.entityType, 'ticket')) {
        results.push(
          ...(await searchTickets(executor, params.organizationIds, terms, safeLimit)),
        );
      }
      if (shouldIncludeType(params.entityType, 'fokera')) {
        results.push(
          ...(await searchFokeras(executor, params.organizationIds, terms, safeLimit)),
        );
      }

      return results
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, safeLimit);
    },

    async resolveResource(
      params: ResolveResourceParams,
    ): Promise<ResolvedWorkspaceResource | null> {
      if (params.organizationIds.length === 0) {
        return null;
      }
      if (params.type === 'workspace') {
        return resolveWorkspace(executor, params.organizationIds, params.hint, params.treatAsId);
      }
      if (params.type === 'project') {
        return resolveProject(executor, params.organizationIds, params.hint, params.treatAsId);
      }
      if (params.type === 'document') {
        return resolveScopedEntity(
          executor,
          { table: 'Document', nameColumn: 'name', excludeDeleted: true },
          params,
        );
      }
      if (params.type === 'ticket') {
        return resolveScopedEntity(
          executor,
          { table: 'KanbanTicket', nameColumn: 'title', excludeDeleted: false },
          params,
        );
      }
      return resolveScopedEntity(
        executor,
        { table: 'Folder', nameColumn: 'name', excludeDeleted: true },
        params,
      );
    },

    async findLatestActiveOrganizationId(userId: string): Promise<string | null> {
      const rows = await executor.query<{ activeOrganizationId: string | null }>(
        `SELECT \`activeOrganizationId\`
         FROM \`Session\`
         WHERE \`userId\` = ?
         ORDER BY \`updatedAt\` DESC, \`id\` DESC
         LIMIT 1`,
        [userId],
      );
      return rows[0]?.activeOrganizationId ?? null;
    },

    async listRecentActivity(
      params: ListRecentActivityParams,
    ): Promise<WorkspaceRecentItem[]> {
      if (params.organizationIds.length === 0) {
        return [];
      }
      const rawLimit = params.limitPerType ?? DEFAULT_RECENT_LIMIT_PER_TYPE;
      const safeLimit = Number.isFinite(rawLimit)
        ? Math.max(0, Math.floor(rawLimit))
        : DEFAULT_RECENT_LIMIT_PER_TYPE;
      if (safeLimit === 0) {
        return [];
      }

      const placeholders = buildPlaceholders(params.organizationIds.length);
      const pagination = buildPaginationClause(undefined, safeLimit);

      const docRows = await executor.query<RecentRow>(
        `SELECT d.\`id\`, d.\`name\` AS \`title\`, d.\`updatedAt\`
         FROM \`Document\` d
         INNER JOIN \`Project\` p ON p.\`id\` = d.\`projectId\`
         WHERE d.\`deletedAt\` IS NULL
           AND (d.\`authorId\` = ? OR d.\`updatedBy\` = ?)
           AND p.\`organizationId\` IN (${placeholders})
         ORDER BY d.\`updatedAt\` DESC, d.\`id\` DESC${pagination}`,
        [params.userId, params.userId, ...params.organizationIds],
      );

      const ticketRows = await executor.query<RecentRow>(
        `SELECT t.\`id\`, t.\`title\`, ${mysqlDateTimeSelect('t.`updatedAt`', 'updatedAt')}
         FROM \`KanbanTicket\` t
         INNER JOIN \`Project\` p ON p.\`id\` = t.\`projectId\`
         WHERE t.\`authorId\` = ?
           AND p.\`organizationId\` IN (${placeholders})
         ORDER BY t.\`updatedAt\` DESC, t.\`id\` DESC${pagination}`,
        [params.userId, ...params.organizationIds],
      );

      const recentDocs: WorkspaceRecentItem[] = docRows.map((row) => ({
        id: row.id,
        type: 'document',
        title: row.title,
        updatedAt: parseDate(row.updatedAt).toISOString(),
      }));
      const recentTickets: WorkspaceRecentItem[] = ticketRows.map((row) => ({
        id: row.id,
        type: 'ticket',
        title: row.title,
        updatedAt: parseDate(row.updatedAt).toISOString(),
      }));

      return [...recentDocs, ...recentTickets]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, RECENT_ACTIVITY_MERGED_LIMIT);
    },
  };
}
