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
import {
  toDate,
  toNullableString,
  toString,
} from '../types/mappers.js';
import type {
  Prisma8ClientLike,
  Prisma8Row,
} from '../types/prisma8-client.js';

function escapeIlike(value: string): string {
  return value.replace(/[\\%_]/g, '\\$&');
}

function toIlikePattern(value: string): string {
  return `%${escapeIlike(value)}%`;
}

function shouldIncludeType(
  filter: WorkspaceSearchEntityType | undefined,
  target: WorkspaceSearchEntityType,
): boolean {
  return !filter || filter === target;
}

function mergeRowsByIdDesc(
  groups: readonly (readonly Prisma8Row[])[],
  limit: number,
): Prisma8Row[] {
  const byId = new Map<string, Prisma8Row>();
  for (const group of groups) {
    for (const row of group) {
      const id = toString(row.id);
      if (id && !byId.has(id)) {
        byId.set(id, row);
      }
    }
  }
  return Array.from(byId.values())
    .sort((a, b) => toDate(b.updatedAt).getTime() - toDate(a.updatedAt).getTime())
    .slice(0, limit);
}

function extractBoardProjectId(row: Prisma8Row): string | null {
  const board = row.thoughtsBoard;
  if (!board || typeof board !== 'object' || Array.isArray(board)) {
    return null;
  }
  return toNullableString((board as Prisma8Row).projectId);
}

async function searchProjects(
  client: Prisma8ClientLike,
  organizationIds: readonly string[],
  pattern: string,
  limit: number,
): Promise<WorkspaceSearchResult[]> {
  const rows =
    (await client.orm.public.Project.where((p) =>
      p.organizationId.in(organizationIds),
    )
      .where((p) => p.deletedAt.isNull())
      .where((p) => p.name.ilike(pattern))
      .select('id', 'name', 'updatedAt')
      .orderBy((p) => p.updatedAt.desc())
      .limit(limit)
      .all()) ?? [];
  return rows.map((row) => {
    const title = toString(row.name);
    return {
      id: toString(row.id),
      type: 'project',
      title,
      excerpt: title,
      updatedAt: toDate(row.updatedAt).toISOString(),
    };
  });
}

async function searchFolders(
  client: Prisma8ClientLike,
  organizationIds: readonly string[],
  pattern: string,
  limit: number,
): Promise<WorkspaceSearchResult[]> {
  const rows =
    (await client.orm.public.Folder.where((f) =>
      f.project.some((p) => p.organizationId.in(organizationIds)),
    )
      .where((f) => f.project.some((p) => p.deletedAt.isNull()))
      .where((f) => f.deletedAt.isNull())
      .where((f) => f.name.ilike(pattern))
      .select('id', 'name', 'projectId', 'updatedAt')
      .orderBy((f) => f.updatedAt.desc())
      .limit(limit)
      .all()) ?? [];
  return rows.map((row) => {
    const title = toString(row.name);
    return {
      id: toString(row.id),
      type: 'folder',
      title,
      excerpt: title,
      projectId: toString(row.projectId),
      updatedAt: toDate(row.updatedAt).toISOString(),
    };
  });
}

async function searchDocuments(
  client: Prisma8ClientLike,
  organizationIds: readonly string[],
  query: string,
  pattern: string,
  limit: number,
): Promise<WorkspaceSearchResult[]> {
  const docs = client.orm.public.Document;
  const [byName, byRaw] = await Promise.all([
    docs
      .where((d) =>
        d.project.some((p) => p.organizationId.in(organizationIds)),
      )
      .where((d) => d.project.some((p) => p.deletedAt.isNull()))
      .where((d) => d.deletedAt.isNull())
      .where((d) => d.name.ilike(pattern))
      .select('id', 'name', 'rawContent', 'projectId', 'updatedAt')
      .orderBy((d) => d.updatedAt.desc())
      .limit(limit)
      .all(),
    docs
      .where((d) =>
        d.project.some((p) => p.organizationId.in(organizationIds)),
      )
      .where((d) => d.project.some((p) => p.deletedAt.isNull()))
      .where((d) => d.deletedAt.isNull())
      .where((d) => d.rawContent.ilike(pattern))
      .select('id', 'name', 'rawContent', 'projectId', 'updatedAt')
      .orderBy((d) => d.updatedAt.desc())
      .limit(limit)
      .all(),
  ]);

  const queryLower = query.toLowerCase();
  return mergeRowsByIdDesc([byName ?? [], byRaw ?? []], limit).map((row) => {
    const title = toString(row.name);
    const rawContent = toNullableString(row.rawContent);
    const excerpt = title.toLowerCase().includes(queryLower)
      ? title
      : buildSearchExcerpt(rawContent, query);
    return {
      id: toString(row.id),
      type: 'document',
      title,
      excerpt,
      projectId: toString(row.projectId),
      updatedAt: toDate(row.updatedAt).toISOString(),
    };
  });
}

async function searchTickets(
  client: Prisma8ClientLike,
  organizationIds: readonly string[],
  pattern: string,
  limit: number,
): Promise<WorkspaceSearchResult[]> {
  const rows =
    (await client.orm.public.KanbanTicket.where((t) =>
      t.project.some((p) => p.organizationId.in(organizationIds)),
    )
      .where((t) => t.project.some((p) => p.deletedAt.isNull()))
      .where((t) => t.title.ilike(pattern))
      .select('id', 'title', 'projectId', 'status', 'priority', 'updatedAt')
      .orderBy((t) => t.updatedAt.desc())
      .limit(limit)
      .all()) ?? [];
  return rows.map((row) => {
    const title = toString(row.title);
    const status = toString(row.status);
    const priority = toString(row.priority);
    return {
      id: toString(row.id),
      type: 'ticket',
      title,
      excerpt: `[${status}] [${priority}] ${title}`,
      projectId: toString(row.projectId),
      status,
      priority,
      updatedAt: toDate(row.updatedAt).toISOString(),
    };
  });
}

async function searchFokeras(
  client: Prisma8ClientLike,
  organizationIds: readonly string[],
  pattern: string,
  limit: number,
): Promise<WorkspaceSearchResult[]> {
  const rows =
    (await client.orm.public.Fokera.where((f) =>
      f.thoughtsBoard.some((tb) =>
        tb.project.some((p) => p.organizationId.in(organizationIds)),
      ),
    )
      .where((f) =>
        f.thoughtsBoard.some((tb) => tb.project.some((p) => p.deletedAt.isNull())),
      )
      .where((f) => f.name.ilike(pattern))
      .select('id', 'name', 'thoughtsBoardId', 'updatedAt')
      .include('thoughtsBoard', (tb) => tb.select('id', 'projectId'))
      .orderBy((f) => f.updatedAt.desc())
      .limit(limit)
      .all()) ?? [];

  const results: WorkspaceSearchResult[] = [];
  for (const row of rows) {
    const projectId = extractBoardProjectId(row);
    if (!projectId) {
      continue;
    }
    const name = toNullableString(row.name);
    results.push({
      id: toString(row.id),
      type: 'fokera',
      title: name ?? '(untitled fokera)',
      excerpt: name ?? '',
      projectId,
      updatedAt: toDate(row.updatedAt).toISOString(),
    });
  }
  return results;
}

function toResolvedResource(
  row: Prisma8Row | null,
  labelField: 'name' | 'title' = 'name',
): ResolvedWorkspaceResource | null {
  if (!row) {
    return null;
  }
  return {
    id: toString(row.id),
    name: toString(row[labelField]),
  };
}

async function resolveWorkspace(
  client: Prisma8ClientLike,
  organizationIds: readonly string[],
  hint: string,
  treatAsId: boolean,
): Promise<ResolvedWorkspaceResource | null> {
  const orgs = client.orm.public.Organization;
  if (treatAsId) {
    if (!organizationIds.includes(hint)) {
      return null;
    }
    const row = await orgs
      .where((o) => o.id.eq(hint))
      .select('id', 'name')
      .first();
    return toResolvedResource(row);
  }
  const bySlug = await orgs
    .where((o) => o.id.in(organizationIds))
    .where((o) => o.slug.ilike(escapeIlike(hint)))
    .select('id', 'name')
    .first();
  if (bySlug) {
    return toResolvedResource(bySlug);
  }
  const byName = await orgs
    .where((o) => o.id.in(organizationIds))
    .where((o) => o.name.ilike(toIlikePattern(hint)))
    .select('id', 'name')
    .first();
  return toResolvedResource(byName);
}

async function resolveProject(
  client: Prisma8ClientLike,
  organizationIds: readonly string[],
  hint: string,
  treatAsId: boolean,
): Promise<ResolvedWorkspaceResource | null> {
  let query = client.orm.public.Project.where((p) =>
    p.organizationId.in(organizationIds),
  ).where((p) => p.deletedAt.isNull());
  query = treatAsId
    ? query.where((p) => p.id.eq(hint))
    : query.where((p) => p.name.ilike(toIlikePattern(hint)));
  const row = await query
    .select('id', 'name')
    .orderBy((p) => p.updatedAt.desc())
    .first();
  return toResolvedResource(row);
}

async function resolveDocument(
  client: Prisma8ClientLike,
  organizationIds: readonly string[],
  params: ResolveResourceParams,
): Promise<ResolvedWorkspaceResource | null> {
  let query = client.orm.public.Document.where((d) =>
    d.project.some((p) => p.organizationId.in(organizationIds)),
  )
    .where((d) => d.project.some((p) => p.deletedAt.isNull()))
    .where((d) => d.deletedAt.isNull());
  if (params.projectId) {
    query = query.where((d) => d.projectId.eq(params.projectId));
  }
  query = params.treatAsId
    ? query.where((d) => d.id.eq(params.hint))
    : query.where((d) => d.name.ilike(toIlikePattern(params.hint)));
  const row = await query
    .select('id', 'name')
    .orderBy((d) => d.updatedAt.desc())
    .first();
  return toResolvedResource(row);
}

async function resolveTicket(
  client: Prisma8ClientLike,
  organizationIds: readonly string[],
  params: ResolveResourceParams,
): Promise<ResolvedWorkspaceResource | null> {
  let query = client.orm.public.KanbanTicket.where((t) =>
    t.project.some((p) => p.organizationId.in(organizationIds)),
  ).where((t) => t.project.some((p) => p.deletedAt.isNull()));
  if (params.projectId) {
    query = query.where((t) => t.projectId.eq(params.projectId));
  }
  query = params.treatAsId
    ? query.where((t) => t.id.eq(params.hint))
    : query.where((t) => t.title.ilike(toIlikePattern(params.hint)));
  const row = await query
    .select('id', 'title')
    .orderBy((t) => t.updatedAt.desc())
    .first();
  return toResolvedResource(row, 'title');
}

async function resolveFolder(
  client: Prisma8ClientLike,
  organizationIds: readonly string[],
  params: ResolveResourceParams,
): Promise<ResolvedWorkspaceResource | null> {
  let query = client.orm.public.Folder.where((f) =>
    f.project.some((p) => p.organizationId.in(organizationIds)),
  )
    .where((f) => f.project.some((p) => p.deletedAt.isNull()))
    .where((f) => f.deletedAt.isNull());
  if (params.projectId) {
    query = query.where((f) => f.projectId.eq(params.projectId));
  }
  query = params.treatAsId
    ? query.where((f) => f.id.eq(params.hint))
    : query.where((f) => f.name.ilike(toIlikePattern(params.hint)));
  const row = await query
    .select('id', 'name')
    .orderBy((f) => f.updatedAt.desc())
    .first();
  return toResolvedResource(row);
}

export function createPrismaWorkspaceSearchAdapter(
  client: Prisma8ClientLike,
): WorkspaceSearchPort {
  return {
    async searchEntities(
      params: SearchEntitiesParams,
    ): Promise<WorkspaceSearchResult[]> {
      if (params.organizationIds.length === 0 || params.limit <= 0) {
        return [];
      }
      const orgIds = Array.from(new Set(params.organizationIds));
      const pattern = toIlikePattern(params.query);
      const tasks: Promise<WorkspaceSearchResult[]>[] = [];

      if (shouldIncludeType(params.entityType, 'project')) {
        tasks.push(searchProjects(client, orgIds, pattern, params.limit));
      }
      if (shouldIncludeType(params.entityType, 'folder')) {
        tasks.push(searchFolders(client, orgIds, pattern, params.limit));
      }
      if (shouldIncludeType(params.entityType, 'document')) {
        tasks.push(
          searchDocuments(client, orgIds, params.query, pattern, params.limit),
        );
      }
      if (shouldIncludeType(params.entityType, 'ticket')) {
        tasks.push(searchTickets(client, orgIds, pattern, params.limit));
      }
      if (shouldIncludeType(params.entityType, 'fokera')) {
        tasks.push(searchFokeras(client, orgIds, pattern, params.limit));
      }

      const groups = await Promise.all(tasks);
      return groups
        .flat()
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, params.limit);
    },

    async resolveResource(
      params: ResolveResourceParams,
    ): Promise<ResolvedWorkspaceResource | null> {
      if (params.organizationIds.length === 0) {
        return null;
      }
      const orgIds = Array.from(new Set(params.organizationIds));
      switch (params.type) {
        case 'workspace':
          return resolveWorkspace(client, orgIds, params.hint, params.treatAsId);
        case 'project':
          return resolveProject(client, orgIds, params.hint, params.treatAsId);
        case 'document':
          return resolveDocument(client, orgIds, params);
        case 'ticket':
          return resolveTicket(client, orgIds, params);
        case 'folder':
          return resolveFolder(client, orgIds, params);
      }
    },

    async findLatestActiveOrganizationId(
      userId: string,
    ): Promise<string | null> {
      const row = await client.orm.public.Session.where((s) =>
        s.userId.eq(userId),
      )
        .select('activeOrganizationId', 'updatedAt')
        .orderBy((s) => s.updatedAt.desc())
        .first();
      return row ? toNullableString(row.activeOrganizationId) : null;
    },

    async listRecentActivity(
      params: ListRecentActivityParams,
    ): Promise<WorkspaceRecentItem[]> {
      const limitPerType = params.limitPerType ?? 10;
      if (params.organizationIds.length === 0 || limitPerType <= 0) {
        return [];
      }
      const orgIds = Array.from(new Set(params.organizationIds));
      const docs = client.orm.public.Document;
      const tickets = client.orm.public.KanbanTicket;

      const [authoredDocs, updatedDocs, authoredTickets] = await Promise.all([
        docs
          .where((d) => d.project.some((p) => p.organizationId.in(orgIds)))
          .where((d) => d.project.some((p) => p.deletedAt.isNull()))
          .where((d) => d.deletedAt.isNull())
          .where((d) => d.authorId.eq(params.userId))
          .select('id', 'name', 'updatedAt')
          .orderBy((d) => d.updatedAt.desc())
          .limit(limitPerType)
          .all(),
        docs
          .where((d) => d.project.some((p) => p.organizationId.in(orgIds)))
          .where((d) => d.project.some((p) => p.deletedAt.isNull()))
          .where((d) => d.deletedAt.isNull())
          .where((d) => d.updatedBy.eq(params.userId))
          .select('id', 'name', 'updatedAt')
          .orderBy((d) => d.updatedAt.desc())
          .limit(limitPerType)
          .all(),
        tickets
          .where((t) => t.project.some((p) => p.organizationId.in(orgIds)))
          .where((t) => t.project.some((p) => p.deletedAt.isNull()))
          .where((t) => t.authorId.eq(params.userId))
          .select('id', 'title', 'updatedAt')
          .orderBy((t) => t.updatedAt.desc())
          .limit(limitPerType)
          .all(),
      ]);

      const recentDocs: WorkspaceRecentItem[] = mergeRowsByIdDesc(
        [authoredDocs ?? [], updatedDocs ?? []],
        limitPerType,
      ).map((row) => ({
        id: toString(row.id),
        type: 'document',
        title: toString(row.name),
        updatedAt: toDate(row.updatedAt).toISOString(),
      }));

      const recentTickets: WorkspaceRecentItem[] = (authoredTickets ?? []).map(
        (row) => ({
          id: toString(row.id),
          type: 'ticket',
          title: toString(row.title),
          updatedAt: toDate(row.updatedAt).toISOString(),
        }),
      );

      return [...recentDocs, ...recentTickets]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 15);
    },
  };
}
