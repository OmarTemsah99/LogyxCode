import type {
  ResolvedWorkspaceResource,
  WorkspaceRecentItem,
  WorkspaceSearchEntityType,
  WorkspaceSearchResult,
} from '@logyx/core/domain';
import { buildSearchExcerpt } from '@logyx/core/plugins';
import type {
  ListRecentActivityParams,
  ResolveResourceParams,
  SearchEntitiesParams,
  WorkspaceSearchPort,
} from '@logyx/core/ports';
import type { SqliteExecutor, SqliteParam } from '../executor/sqlite-executor.js';
import { buildPlaceholders } from './row-mappers.js';

interface NamedEntityRow {
  id: string;
  name: string;
  updatedAt: string;
}

interface ScopedNamedRow extends NamedEntityRow {
  projectId: string;
}

interface DocumentSearchRow extends ScopedNamedRow {
  rawContent: string | null;
}

interface TicketSearchRow {
  id: string;
  title: string;
  projectId: string;
  status: string;
  priority: string;
  updatedAt: string;
}

interface FokeraSearchRow {
  id: string;
  name: string | null;
  projectId: string;
  updatedAt: string;
}

interface OrgRow {
  id: string;
  name: string;
}

const RECENT_ACTIVITY_LIMIT = 15;
const FTS_TOKEN_RE = /[\p{L}\p{N}]+/gu;

function escapeLikePattern(value: string): string {
  return value
    .replaceAll('\\', '\\\\')
    .replaceAll('%', '\\%')
    .replaceAll('_', '\\_');
}

function toLikeContainsPattern(query: string): string {
  return `%${escapeLikePattern(query)}%`;
}

function buildFts5MatchQuery(rawQuery: string): string | null {
  const tokens = rawQuery.trim().match(FTS_TOKEN_RE);
  if (!tokens || tokens.length === 0) {
    return null;
  }
  return tokens.map((token) => `"${token}"*`).join(' ');
}

function shouldIncludeType(
  filter: WorkspaceSearchEntityType | undefined,
  target: WorkspaceSearchEntityType,
): boolean {
  return !filter || filter === target;
}

function matchesDocumentSubstring(
  row: DocumentSearchRow,
  queryLower: string,
): boolean {
  return (
    row.name.toLowerCase().includes(queryLower) ||
    (row.rawContent ?? '').toLowerCase().includes(queryLower)
  );
}

function mapDocumentSearchRow(
  row: DocumentSearchRow,
  query: string,
  queryLower: string,
): WorkspaceSearchResult {
  const nameMatches = row.name.toLowerCase().includes(queryLower);
  return {
    id: row.id,
    type: 'document',
    title: row.name,
    excerpt: nameMatches ? row.name : buildSearchExcerpt(row.rawContent, query),
    projectId: row.projectId,
    updatedAt: row.updatedAt,
  };
}

async function searchProjects(
  executor: SqliteExecutor,
  orgIds: string[],
  likePattern: string,
  limit: number,
): Promise<WorkspaceSearchResult[]> {
  const rows = await executor.query<NamedEntityRow>(
    `SELECT p."id", p."name", p."updatedAt"
     FROM "Project" p
     WHERE p."deletedAt" IS NULL
       AND p."organizationId" IN (${buildPlaceholders(orgIds.length)})
       AND p."name" LIKE ? ESCAPE '\\'
     ORDER BY p."updatedAt" DESC, p."rowid" DESC
     LIMIT ?`,
    [...orgIds, likePattern, limit],
  );
  return rows.map((row) => ({
    id: row.id,
    type: 'project',
    title: row.name,
    excerpt: row.name,
    updatedAt: row.updatedAt,
  }));
}

async function searchFolders(
  executor: SqliteExecutor,
  orgIds: string[],
  likePattern: string,
  limit: number,
): Promise<WorkspaceSearchResult[]> {
  const rows = await executor.query<ScopedNamedRow>(
    `SELECT f."id", f."name", f."projectId", f."updatedAt"
     FROM "Folder" f
     INNER JOIN "Project" p ON p."id" = f."projectId"
     WHERE f."deletedAt" IS NULL
       AND p."deletedAt" IS NULL
       AND p."organizationId" IN (${buildPlaceholders(orgIds.length)})
       AND f."name" LIKE ? ESCAPE '\\'
     ORDER BY f."updatedAt" DESC, f."rowid" DESC
     LIMIT ?`,
    [...orgIds, likePattern, limit],
  );
  return rows.map((row) => ({
    id: row.id,
    type: 'folder',
    title: row.name,
    excerpt: row.name,
    projectId: row.projectId,
    updatedAt: row.updatedAt,
  }));
}

async function queryDocumentsByFts(
  executor: SqliteExecutor,
  orgIds: string[],
  ftsQuery: string,
  limit: number,
): Promise<DocumentSearchRow[]> {
  return executor.query<DocumentSearchRow>(
    `SELECT d."id", d."name", d."rawContent", d."projectId", d."updatedAt"
     FROM "documents_fts" f
     INNER JOIN "Document" d ON d."rowid" = f."rowid"
     INNER JOIN "Project" p ON p."id" = d."projectId"
     WHERE "documents_fts" MATCH ?
       AND d."deletedAt" IS NULL
       AND p."deletedAt" IS NULL
       AND p."organizationId" IN (${buildPlaceholders(orgIds.length)})
     ORDER BY d."updatedAt" DESC, d."rowid" DESC
     LIMIT ?`,
    [ftsQuery, ...orgIds, limit],
  );
}

async function queryDocumentsByLike(
  executor: SqliteExecutor,
  orgIds: string[],
  likePattern: string,
  limit: number,
): Promise<DocumentSearchRow[]> {
  return executor.query<DocumentSearchRow>(
    `SELECT d."id", d."name", d."rawContent", d."projectId", d."updatedAt"
     FROM "Document" d
     INNER JOIN "Project" p ON p."id" = d."projectId"
     WHERE d."deletedAt" IS NULL
       AND p."deletedAt" IS NULL
       AND p."organizationId" IN (${buildPlaceholders(orgIds.length)})
       AND (d."name" LIKE ? ESCAPE '\\' OR COALESCE(d."rawContent", '') LIKE ? ESCAPE '\\')
     ORDER BY d."updatedAt" DESC, d."rowid" DESC
     LIMIT ?`,
    [...orgIds, likePattern, likePattern, limit],
  );
}

async function searchDocuments(
  executor: SqliteExecutor,
  orgIds: string[],
  query: string,
  likePattern: string,
  limit: number,
): Promise<WorkspaceSearchResult[]> {
  const queryLower = query.toLowerCase();
  const byId = new Map<string, DocumentSearchRow>();
  const ftsQuery = buildFts5MatchQuery(query);

  if (ftsQuery !== null) {
    const ftsRows = await queryDocumentsByFts(executor, orgIds, ftsQuery, limit);
    for (const row of ftsRows) {
      if (matchesDocumentSubstring(row, queryLower)) {
        byId.set(row.id, row);
      }
    }
  }

  if (byId.size < limit) {
    const likeRows = await queryDocumentsByLike(
      executor,
      orgIds,
      likePattern,
      limit,
    );
    for (const row of likeRows) {
      if (!byId.has(row.id)) {
        byId.set(row.id, row);
      }
    }
  }

  return Array.from(byId.values())
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, limit)
    .map((row) => mapDocumentSearchRow(row, query, queryLower));
}

async function searchTickets(
  executor: SqliteExecutor,
  orgIds: string[],
  likePattern: string,
  limit: number,
): Promise<WorkspaceSearchResult[]> {
  const rows = await executor.query<TicketSearchRow>(
    `SELECT t."id", t."title", t."projectId", t."status", t."priority", t."updatedAt"
     FROM "KanbanTicket" t
     INNER JOIN "Project" p ON p."id" = t."projectId"
     WHERE p."deletedAt" IS NULL
       AND p."organizationId" IN (${buildPlaceholders(orgIds.length)})
       AND t."title" LIKE ? ESCAPE '\\'
     ORDER BY t."updatedAt" DESC, t."rowid" DESC
     LIMIT ?`,
    [...orgIds, likePattern, limit],
  );
  return rows.map((row) => ({
    id: row.id,
    type: 'ticket',
    title: row.title,
    excerpt: `[${row.status}] [${row.priority}] ${row.title}`,
    projectId: row.projectId,
    status: row.status,
    priority: row.priority,
    updatedAt: row.updatedAt,
  }));
}

async function searchFokeras(
  executor: SqliteExecutor,
  orgIds: string[],
  likePattern: string,
  limit: number,
): Promise<WorkspaceSearchResult[]> {
  const rows = await executor.query<FokeraSearchRow>(
    `SELECT f."id", f."name", b."projectId", f."updatedAt"
     FROM "Fokera" f
     INNER JOIN "ThoughtsBoard" b ON b."id" = f."thoughtsBoardId"
     INNER JOIN "Project" p ON p."id" = b."projectId"
     WHERE p."deletedAt" IS NULL
       AND p."organizationId" IN (${buildPlaceholders(orgIds.length)})
       AND f."name" LIKE ? ESCAPE '\\'
     ORDER BY f."updatedAt" DESC, f."rowid" DESC
     LIMIT ?`,
    [...orgIds, likePattern, limit],
  );
  return rows.map((row) => ({
    id: row.id,
    type: 'fokera',
    title: row.name ?? '(untitled fokera)',
    excerpt: row.name ?? '',
    projectId: row.projectId,
    updatedAt: row.updatedAt,
  }));
}

async function resolveWorkspaceByHint(
  executor: SqliteExecutor,
  orgIds: string[],
  hint: string,
  treatAsId: boolean,
): Promise<ResolvedWorkspaceResource | null> {
  const placeholders = buildPlaceholders(orgIds.length);
  if (treatAsId) {
    const rows = await executor.query<OrgRow>(
      `SELECT "id", "name"
       FROM "Organization"
       WHERE "id" = ? AND "id" IN (${placeholders})
       LIMIT 1`,
      [hint, ...orgIds],
    );
    return rows[0] ? { id: rows[0].id, name: rows[0].name } : null;
  }

  const bySlug = await executor.query<OrgRow>(
    `SELECT "id", "name"
     FROM "Organization"
     WHERE "id" IN (${placeholders}) AND LOWER("slug") = LOWER(?)
     LIMIT 1`,
    [...orgIds, hint],
  );
  if (bySlug[0]) {
    return { id: bySlug[0].id, name: bySlug[0].name };
  }

  const byName = await executor.query<OrgRow>(
    `SELECT "id", "name"
     FROM "Organization"
     WHERE "id" IN (${placeholders}) AND "name" LIKE ? ESCAPE '\\'
     LIMIT 1`,
    [...orgIds, toLikeContainsPattern(hint)],
  );
  return byName[0] ? { id: byName[0].id, name: byName[0].name } : null;
}

async function resolveProjectByHint(
  executor: SqliteExecutor,
  orgIds: string[],
  hint: string,
  treatAsId: boolean,
): Promise<ResolvedWorkspaceResource | null> {
  const placeholders = buildPlaceholders(orgIds.length);
  const matcher = treatAsId ? 'p."id" = ?' : 'p."name" LIKE ? ESCAPE \'\\\'';
  const matchValue = treatAsId ? hint : toLikeContainsPattern(hint);
  const rows = await executor.query<OrgRow>(
    `SELECT p."id", p."name"
     FROM "Project" p
     WHERE p."deletedAt" IS NULL
       AND p."organizationId" IN (${placeholders})
       AND ${matcher}
     ORDER BY p."updatedAt" DESC, p."rowid" DESC
     LIMIT 1`,
    [...orgIds, matchValue],
  );
  return rows[0] ? { id: rows[0].id, name: rows[0].name } : null;
}

async function resolveScopedByHint(
  executor: SqliteExecutor,
  table: 'Folder' | 'Document' | 'KanbanTicket',
  labelColumn: 'name' | 'title',
  excludeDeleted: boolean,
  params: ResolveResourceParams,
): Promise<ResolvedWorkspaceResource | null> {
  const sqlParams: SqliteParam[] = [...params.organizationIds];
  const conditions: string[] = [
    'p."deletedAt" IS NULL',
    `p."organizationId" IN (${buildPlaceholders(params.organizationIds.length)})`,
  ];
  if (excludeDeleted) {
    conditions.push('item."deletedAt" IS NULL');
  }
  if (params.projectId) {
    conditions.push('item."projectId" = ?');
    sqlParams.push(params.projectId);
  }
  if (params.treatAsId) {
    conditions.push('item."id" = ?');
    sqlParams.push(params.hint);
  } else {
    conditions.push(`item."${labelColumn}" LIKE ? ESCAPE '\\'`);
    sqlParams.push(toLikeContainsPattern(params.hint));
  }

  const rows = await executor.query<{ id: string; label: string }>(
    `SELECT item."id", item."${labelColumn}" AS "label"
     FROM "${table}" item
     INNER JOIN "Project" p ON p."id" = item."projectId"
     WHERE ${conditions.join(' AND ')}
     ORDER BY item."updatedAt" DESC, item."rowid" DESC
     LIMIT 1`,
    sqlParams,
  );
  return rows[0] ? { id: rows[0].id, name: rows[0].label } : null;
}

async function loadRecentDocuments(
  executor: SqliteExecutor,
  orgIds: string[],
  userId: string,
  limit: number,
): Promise<WorkspaceRecentItem[]> {
  const rows = await executor.query<NamedEntityRow>(
    `SELECT d."id", d."name", d."updatedAt"
     FROM "Document" d
     INNER JOIN "Project" p ON p."id" = d."projectId"
     WHERE d."deletedAt" IS NULL
       AND p."deletedAt" IS NULL
       AND p."organizationId" IN (${buildPlaceholders(orgIds.length)})
       AND (d."authorId" = ? OR d."updatedBy" = ?)
     ORDER BY d."updatedAt" DESC, d."rowid" DESC
     LIMIT ?`,
    [...orgIds, userId, userId, limit],
  );
  return rows.map((row) => ({
    id: row.id,
    type: 'document',
    title: row.name,
    updatedAt: row.updatedAt,
  }));
}

async function loadRecentTickets(
  executor: SqliteExecutor,
  orgIds: string[],
  userId: string,
  limit: number,
): Promise<WorkspaceRecentItem[]> {
  const rows = await executor.query<{ id: string; title: string; updatedAt: string }>(
    `SELECT t."id", t."title", t."updatedAt"
     FROM "KanbanTicket" t
     INNER JOIN "Project" p ON p."id" = t."projectId"
     WHERE p."deletedAt" IS NULL
       AND p."organizationId" IN (${buildPlaceholders(orgIds.length)})
       AND t."authorId" = ?
     ORDER BY t."updatedAt" DESC, t."rowid" DESC
     LIMIT ?`,
    [...orgIds, userId, limit],
  );
  return rows.map((row) => ({
    id: row.id,
    type: 'ticket',
    title: row.title,
    updatedAt: row.updatedAt,
  }));
}

export function createSqliteWorkspaceSearchAdapter(
  executor: SqliteExecutor,
): WorkspaceSearchPort {
  return {
    async searchEntities(
      params: SearchEntitiesParams,
    ): Promise<WorkspaceSearchResult[]> {
      if (params.organizationIds.length === 0 || params.limit <= 0) {
        return [];
      }
      const likePattern = toLikeContainsPattern(params.query);
      const results: WorkspaceSearchResult[] = [];

      if (shouldIncludeType(params.entityType, 'project')) {
        results.push(
          ...(await searchProjects(
            executor,
            params.organizationIds,
            likePattern,
            params.limit,
          )),
        );
      }
      if (shouldIncludeType(params.entityType, 'folder')) {
        results.push(
          ...(await searchFolders(
            executor,
            params.organizationIds,
            likePattern,
            params.limit,
          )),
        );
      }
      if (shouldIncludeType(params.entityType, 'document')) {
        results.push(
          ...(await searchDocuments(
            executor,
            params.organizationIds,
            params.query,
            likePattern,
            params.limit,
          )),
        );
      }
      if (shouldIncludeType(params.entityType, 'ticket')) {
        results.push(
          ...(await searchTickets(
            executor,
            params.organizationIds,
            likePattern,
            params.limit,
          )),
        );
      }
      if (shouldIncludeType(params.entityType, 'fokera')) {
        results.push(
          ...(await searchFokeras(
            executor,
            params.organizationIds,
            likePattern,
            params.limit,
          )),
        );
      }

      return results
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, params.limit);
    },

    async resolveResource(
      params: ResolveResourceParams,
    ): Promise<ResolvedWorkspaceResource | null> {
      if (params.organizationIds.length === 0) {
        return null;
      }
      if (params.type === 'workspace') {
        return resolveWorkspaceByHint(
          executor,
          params.organizationIds,
          params.hint,
          params.treatAsId,
        );
      }
      if (params.type === 'project') {
        return resolveProjectByHint(
          executor,
          params.organizationIds,
          params.hint,
          params.treatAsId,
        );
      }
      if (params.type === 'document') {
        return resolveScopedByHint(executor, 'Document', 'name', true, params);
      }
      if (params.type === 'ticket') {
        return resolveScopedByHint(
          executor,
          'KanbanTicket',
          'title',
          false,
          params,
        );
      }
      return resolveScopedByHint(executor, 'Folder', 'name', true, params);
    },

    async findLatestActiveOrganizationId(userId: string): Promise<string | null> {
      const rows = await executor.query<{ activeOrganizationId: string | null }>(
        `SELECT "activeOrganizationId"
         FROM "Session"
         WHERE "userId" = ?
         ORDER BY "updatedAt" DESC, "rowid" DESC
         LIMIT 1`,
        [userId],
      );
      return rows[0]?.activeOrganizationId ?? null;
    },

    async listRecentActivity(
      params: ListRecentActivityParams,
    ): Promise<WorkspaceRecentItem[]> {
      const limitPerType = params.limitPerType ?? 10;
      if (params.organizationIds.length === 0 || limitPerType <= 0) {
        return [];
      }
      const [docs, tickets] = await Promise.all([
        loadRecentDocuments(
          executor,
          params.organizationIds,
          params.userId,
          limitPerType,
        ),
        loadRecentTickets(
          executor,
          params.organizationIds,
          params.userId,
          limitPerType,
        ),
      ]);
      return [...docs, ...tickets]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, RECENT_ACTIVITY_LIMIT);
    },
  };
}
