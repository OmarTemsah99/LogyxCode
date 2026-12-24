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
import type { ClientSession, Db, Filter } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';
import {
  escapeRegex,
  sessionOptions,
  type DocumentDoc,
  type FokeraDoc,
  type FolderDoc,
  type KanbanTicketDoc,
  type OrganizationDoc,
  type ProjectDoc,
  type SessionDoc,
  type ThoughtsBoardDoc,
} from './types.js';

const DEFAULT_RECENT_LIMIT_PER_TYPE = 10;
const MAX_RECENT_ITEMS = 15;
const TEXT_QUERY_TOKEN_RE = /[\p{L}\p{N}]/u;

interface SearchContext {
  readonly db: Db;
  readonly session?: ClientSession;
  readonly query: string;
  readonly queryLower: string;
  readonly regex: string;
  readonly limit: number;
  readonly useText: boolean;
}

function isEligibleTextQuery(query: string): boolean {
  const trimmed = query.trim();
  return trimmed.length > 0 && TEXT_QUERY_TOKEN_RE.test(trimmed);
}

function shouldIncludeType(
  filter: WorkspaceSearchEntityType | undefined,
  target: WorkspaceSearchEntityType,
): boolean {
  return !filter || filter === target;
}

function excludeIdFilter(excludeIds: string[]): { _id?: { $nin: string[] } } {
  return excludeIds.length > 0 ? { _id: { $nin: excludeIds } } : {};
}

async function mergeTextAndRegex<T extends { _id: string; updatedAt: Date }>(
  limit: number,
  useText: boolean,
  findText: () => Promise<T[]>,
  findRegex: (excludeIds: string[], remaining: number) => Promise<T[]>,
): Promise<T[]> {
  if (limit <= 0) {
    return [];
  }
  const byId = new Map<string, T>();
  if (useText) {
    for (const doc of await findText()) {
      byId.set(doc._id, doc);
    }
  }
  if (byId.size < limit) {
    const regexDocs = await findRegex([...byId.keys()], limit - byId.size);
    for (const doc of regexDocs) {
      byId.set(doc._id, doc);
    }
  }
  return [...byId.values()]
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, limit);
}

async function listActiveProjectIds(
  db: Db,
  organizationIds: string[],
  session?: ClientSession,
): Promise<string[]> {
  if (organizationIds.length === 0) {
    return [];
  }
  const projects = await db
    .collection<ProjectDoc>(MONGO_COLLECTIONS.projects)
    .find(
      { organizationId: { $in: organizationIds }, deletedAt: null },
      { projection: { _id: 1 }, ...sessionOptions(session) },
    )
    .toArray();
  return projects.map((project) => project._id);
}

async function searchProjects(
  ctx: SearchContext,
  organizationIds: string[],
): Promise<WorkspaceSearchResult[]> {
  const collection = ctx.db.collection<ProjectDoc>(MONGO_COLLECTIONS.projects);
  const opts = sessionOptions(ctx.session);
  const baseFilter: Filter<ProjectDoc> = {
    organizationId: { $in: organizationIds },
    deletedAt: null,
  };
  const docs = await mergeTextAndRegex(
    ctx.limit,
    ctx.useText,
    () =>
      collection
        .find({ ...baseFilter, $text: { $search: ctx.query } }, opts)
        .sort({ updatedAt: -1 })
        .limit(ctx.limit)
        .toArray(),
    (excludeIds, remaining) =>
      collection
        .find(
          {
            ...baseFilter,
            ...excludeIdFilter(excludeIds),
            name: { $regex: ctx.regex, $options: 'i' },
          },
          opts,
        )
        .sort({ updatedAt: -1 })
        .limit(remaining)
        .toArray(),
  );
  return docs.map((project) => ({
    id: project._id,
    type: 'project',
    title: project.name,
    excerpt: project.name,
    updatedAt: project.updatedAt.toISOString(),
  }));
}

async function searchFolders(
  ctx: SearchContext,
  projectIds: string[],
): Promise<WorkspaceSearchResult[]> {
  if (projectIds.length === 0) {
    return [];
  }
  const collection = ctx.db.collection<FolderDoc>(MONGO_COLLECTIONS.folders);
  const opts = sessionOptions(ctx.session);
  const baseFilter: Filter<FolderDoc> = {
    projectId: { $in: projectIds },
    deletedAt: null,
  };
  const docs = await mergeTextAndRegex(
    ctx.limit,
    ctx.useText,
    () =>
      collection
        .find({ ...baseFilter, $text: { $search: ctx.query } }, opts)
        .sort({ updatedAt: -1 })
        .limit(ctx.limit)
        .toArray(),
    (excludeIds, remaining) =>
      collection
        .find(
          {
            ...baseFilter,
            ...excludeIdFilter(excludeIds),
            name: { $regex: ctx.regex, $options: 'i' },
          },
          opts,
        )
        .sort({ updatedAt: -1 })
        .limit(remaining)
        .toArray(),
  );
  return docs.map((folder) => ({
    id: folder._id,
    type: 'folder',
    title: folder.name,
    excerpt: folder.name,
    projectId: folder.projectId,
    updatedAt: folder.updatedAt.toISOString(),
  }));
}

async function searchDocuments(
  ctx: SearchContext,
  projectIds: string[],
): Promise<WorkspaceSearchResult[]> {
  if (projectIds.length === 0) {
    return [];
  }
  const collection = ctx.db.collection<DocumentDoc>(MONGO_COLLECTIONS.documents);
  const opts = sessionOptions(ctx.session);
  const baseFilter: Filter<DocumentDoc> = {
    projectId: { $in: projectIds },
    deletedAt: null,
  };
  const docs = await mergeTextAndRegex(
    ctx.limit,
    ctx.useText,
    () =>
      collection
        .find({ ...baseFilter, $text: { $search: ctx.query } }, opts)
        .sort({ updatedAt: -1 })
        .limit(ctx.limit)
        .toArray(),
    (excludeIds, remaining) =>
      collection
        .find(
          {
            ...baseFilter,
            ...excludeIdFilter(excludeIds),
            $or: [
              { name: { $regex: ctx.regex, $options: 'i' } },
              { rawContent: { $regex: ctx.regex, $options: 'i' } },
            ],
          },
          opts,
        )
        .sort({ updatedAt: -1 })
        .limit(remaining)
        .toArray(),
  );
  return docs.map((doc) => ({
    id: doc._id,
    type: 'document',
    title: doc.name,
    excerpt: doc.name.toLowerCase().includes(ctx.queryLower)
      ? doc.name
      : buildSearchExcerpt(doc.rawContent, ctx.query),
    projectId: doc.projectId,
    updatedAt: doc.updatedAt.toISOString(),
  }));
}

async function searchTickets(
  ctx: SearchContext,
  projectIds: string[],
): Promise<WorkspaceSearchResult[]> {
  if (projectIds.length === 0) {
    return [];
  }
  const collection = ctx.db.collection<KanbanTicketDoc>(MONGO_COLLECTIONS.kanbanTickets);
  const opts = sessionOptions(ctx.session);
  const baseFilter: Filter<KanbanTicketDoc> = {
    projectId: { $in: projectIds },
  };
  const docs = await mergeTextAndRegex(
    ctx.limit,
    ctx.useText,
    () =>
      collection
        .find({ ...baseFilter, $text: { $search: ctx.query } }, opts)
        .sort({ updatedAt: -1 })
        .limit(ctx.limit)
        .toArray(),
    (excludeIds, remaining) =>
      collection
        .find(
          {
            ...baseFilter,
            ...excludeIdFilter(excludeIds),
            title: { $regex: ctx.regex, $options: 'i' },
          },
          opts,
        )
        .sort({ updatedAt: -1 })
        .limit(remaining)
        .toArray(),
  );
  return docs.map((ticket) => ({
    id: ticket._id,
    type: 'ticket',
    title: ticket.title,
    excerpt: `[${ticket.status}] [${ticket.priority}] ${ticket.title}`,
    projectId: ticket.projectId,
    status: ticket.status,
    priority: ticket.priority,
    updatedAt: ticket.updatedAt.toISOString(),
  }));
}

async function searchFokeras(
  ctx: SearchContext,
  projectIds: string[],
): Promise<WorkspaceSearchResult[]> {
  if (projectIds.length === 0) {
    return [];
  }
  const opts = sessionOptions(ctx.session);
  const boards = await ctx.db
    .collection<ThoughtsBoardDoc>(MONGO_COLLECTIONS.thoughtsBoards)
    .find(
      { projectId: { $in: projectIds } },
      { projection: { _id: 1, projectId: 1 }, ...opts },
    )
    .toArray();
  const boardToProject = new Map<string, string>();
  for (const board of boards) {
    if (board.projectId) {
      boardToProject.set(board._id, board.projectId);
    }
  }
  const boardIds = [...boardToProject.keys()];
  if (boardIds.length === 0) {
    return [];
  }
  const collection = ctx.db.collection<FokeraDoc>(MONGO_COLLECTIONS.fokeras);
  const baseFilter: Filter<FokeraDoc> = {
    thoughtsBoardId: { $in: boardIds },
  };
  const docs = await mergeTextAndRegex(
    ctx.limit,
    ctx.useText,
    () =>
      collection
        .find({ ...baseFilter, $text: { $search: ctx.query } }, opts)
        .sort({ updatedAt: -1 })
        .limit(ctx.limit)
        .toArray(),
    (excludeIds, remaining) =>
      collection
        .find(
          {
            ...baseFilter,
            ...excludeIdFilter(excludeIds),
            name: { $regex: ctx.regex, $options: 'i' },
          },
          opts,
        )
        .sort({ updatedAt: -1 })
        .limit(remaining)
        .toArray(),
  );
  return docs.map((fokera) => ({
    id: fokera._id,
    type: 'fokera',
    title: fokera.name ?? '(untitled fokera)',
    excerpt: fokera.name ?? '',
    projectId: boardToProject.get(fokera.thoughtsBoardId),
    updatedAt: fokera.updatedAt.toISOString(),
  }));
}

async function resolveWorkspaceByHint(
  db: Db,
  organizationIds: string[],
  hint: string,
  treatAsId: boolean,
  session?: ClientSession,
): Promise<ResolvedWorkspaceResource | null> {
  const opts = sessionOptions(session);
  const orgs = db.collection<OrganizationDoc>(MONGO_COLLECTIONS.organizations);
  if (treatAsId) {
    if (!organizationIds.includes(hint)) {
      return null;
    }
    const org = await orgs.findOne({ _id: hint }, opts);
    return org ? { id: org._id, name: org.name } : null;
  }
  const escaped = escapeRegex(hint);
  const bySlug = await orgs.findOne(
    {
      _id: { $in: organizationIds },
      slug: { $regex: `^${escaped}$`, $options: 'i' },
    },
    opts,
  );
  if (bySlug) {
    return { id: bySlug._id, name: bySlug.name };
  }
  const byName = await orgs.findOne(
    {
      _id: { $in: organizationIds },
      name: { $regex: escaped, $options: 'i' },
    },
    opts,
  );
  return byName ? { id: byName._id, name: byName.name } : null;
}

async function resolveProjectByHint(
  db: Db,
  organizationIds: string[],
  hint: string,
  treatAsId: boolean,
  session?: ClientSession,
): Promise<ResolvedWorkspaceResource | null> {
  const opts = sessionOptions(session);
  const projects = db.collection<ProjectDoc>(MONGO_COLLECTIONS.projects);
  const baseFilter: Filter<ProjectDoc> = {
    organizationId: { $in: organizationIds },
    deletedAt: null,
  };
  if (treatAsId) {
    const project = await projects.findOne({ ...baseFilter, _id: hint }, opts);
    return project ? { id: project._id, name: project.name } : null;
  }
  const matches = await projects
    .find({ ...baseFilter, name: { $regex: escapeRegex(hint), $options: 'i' } }, opts)
    .sort({ updatedAt: -1 })
    .limit(1)
    .toArray();
  const project = matches[0];
  return project ? { id: project._id, name: project.name } : null;
}

async function resolveScopedProjectIds(
  db: Db,
  organizationIds: string[],
  projectId: string | undefined,
  session?: ClientSession,
): Promise<string[]> {
  if (!projectId) {
    return listActiveProjectIds(db, organizationIds, session);
  }
  const project = await db
    .collection<ProjectDoc>(MONGO_COLLECTIONS.projects)
    .findOne(
      { _id: projectId, organizationId: { $in: organizationIds }, deletedAt: null },
      { projection: { _id: 1 }, ...sessionOptions(session) },
    );
  return project ? [project._id] : [];
}

async function resolveProjectScopedResource(
  db: Db,
  params: ResolveResourceParams,
  session?: ClientSession,
): Promise<ResolvedWorkspaceResource | null> {
  const projectIds = await resolveScopedProjectIds(
    db,
    params.organizationIds,
    params.projectId,
    session,
  );
  if (projectIds.length === 0) {
    return null;
  }
  const opts = sessionOptions(session);
  const regex = escapeRegex(params.hint);
  if (params.type === 'document') {
    const filter: Filter<DocumentDoc> = params.treatAsId
      ? { _id: params.hint, projectId: { $in: projectIds }, deletedAt: null }
      : {
          projectId: { $in: projectIds },
          deletedAt: null,
          name: { $regex: regex, $options: 'i' },
        };
    const [doc] = await db
      .collection<DocumentDoc>(MONGO_COLLECTIONS.documents)
      .find(filter, opts)
      .sort({ updatedAt: -1 })
      .limit(1)
      .toArray();
    return doc ? { id: doc._id, name: doc.name } : null;
  }
  if (params.type === 'ticket') {
    const filter: Filter<KanbanTicketDoc> = params.treatAsId
      ? { _id: params.hint, projectId: { $in: projectIds } }
      : {
          projectId: { $in: projectIds },
          title: { $regex: regex, $options: 'i' },
        };
    const [ticket] = await db
      .collection<KanbanTicketDoc>(MONGO_COLLECTIONS.kanbanTickets)
      .find(filter, opts)
      .sort({ updatedAt: -1 })
      .limit(1)
      .toArray();
    return ticket ? { id: ticket._id, name: ticket.title } : null;
  }
  const filter: Filter<FolderDoc> = params.treatAsId
    ? { _id: params.hint, projectId: { $in: projectIds }, deletedAt: null }
    : {
        projectId: { $in: projectIds },
        deletedAt: null,
        name: { $regex: regex, $options: 'i' },
      };
  const [folder] = await db
    .collection<FolderDoc>(MONGO_COLLECTIONS.folders)
    .find(filter, opts)
    .sort({ updatedAt: -1 })
    .limit(1)
    .toArray();
  return folder ? { id: folder._id, name: folder.name } : null;
}

export function createMongoWorkspaceSearchAdapter(
  db: Db,
  session?: ClientSession,
): WorkspaceSearchPort {
  const opts = sessionOptions(session);

  return {
    async searchEntities(params: SearchEntitiesParams): Promise<WorkspaceSearchResult[]> {
      if (params.organizationIds.length === 0 || params.limit <= 0) {
        return [];
      }
      const trimmed = params.query.trim();
      const ctx: SearchContext = {
        db,
        session,
        query: trimmed || params.query,
        queryLower: params.query.toLowerCase(),
        regex: escapeRegex(params.query),
        limit: params.limit,
        // MongoDB does not permit $text queries inside multi-document transactions.
        useText: !session && isEligibleTextQuery(trimmed),
      };
      const needsProjectScope =
        shouldIncludeType(params.entityType, 'folder') ||
        shouldIncludeType(params.entityType, 'document') ||
        shouldIncludeType(params.entityType, 'ticket') ||
        shouldIncludeType(params.entityType, 'fokera');
      const projectIds = needsProjectScope
        ? await listActiveProjectIds(db, params.organizationIds, session)
        : [];
      const results: WorkspaceSearchResult[] = [];
      if (shouldIncludeType(params.entityType, 'project')) {
        results.push(...(await searchProjects(ctx, params.organizationIds)));
      }
      if (shouldIncludeType(params.entityType, 'folder')) {
        results.push(...(await searchFolders(ctx, projectIds)));
      }
      if (shouldIncludeType(params.entityType, 'document')) {
        results.push(...(await searchDocuments(ctx, projectIds)));
      }
      if (shouldIncludeType(params.entityType, 'ticket')) {
        results.push(...(await searchTickets(ctx, projectIds)));
      }
      if (shouldIncludeType(params.entityType, 'fokera')) {
        results.push(...(await searchFokeras(ctx, projectIds)));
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
          db,
          params.organizationIds,
          params.hint,
          params.treatAsId,
          session,
        );
      }
      if (params.type === 'project') {
        return resolveProjectByHint(
          db,
          params.organizationIds,
          params.hint,
          params.treatAsId,
          session,
        );
      }
      return resolveProjectScopedResource(db, params, session);
    },

    async findLatestActiveOrganizationId(userId: string): Promise<string | null> {
      const [latest] = await db
        .collection<SessionDoc>(MONGO_COLLECTIONS.sessions)
        .find({ userId }, { projection: { activeOrganizationId: 1 }, ...opts })
        .sort({ updatedAt: -1 })
        .limit(1)
        .toArray();
      return latest?.activeOrganizationId ?? null;
    },

    async listRecentActivity(
      params: ListRecentActivityParams,
    ): Promise<WorkspaceRecentItem[]> {
      const limitPerType = params.limitPerType ?? DEFAULT_RECENT_LIMIT_PER_TYPE;
      if (params.organizationIds.length === 0 || limitPerType <= 0) {
        return [];
      }
      const projectIds = await listActiveProjectIds(db, params.organizationIds, session);
      if (projectIds.length === 0) {
        return [];
      }
      const [recentDocs, recentTickets] = await Promise.all([
        db
          .collection<DocumentDoc>(MONGO_COLLECTIONS.documents)
          .find(
            {
              projectId: { $in: projectIds },
              deletedAt: null,
              $or: [{ authorId: params.userId }, { updatedBy: params.userId }],
            },
            { projection: { _id: 1, name: 1, updatedAt: 1 }, ...opts },
          )
          .sort({ updatedAt: -1 })
          .limit(limitPerType)
          .toArray(),
        db
          .collection<KanbanTicketDoc>(MONGO_COLLECTIONS.kanbanTickets)
          .find(
            { projectId: { $in: projectIds }, authorId: params.userId },
            { projection: { _id: 1, title: 1, updatedAt: 1 }, ...opts },
          )
          .sort({ updatedAt: -1 })
          .limit(limitPerType)
          .toArray(),
      ]);
      const items: WorkspaceRecentItem[] = [
        ...recentDocs.map((doc) => ({
          id: doc._id,
          type: 'document' as const,
          title: doc.name,
          updatedAt: doc.updatedAt.toISOString(),
        })),
        ...recentTickets.map((ticket) => ({
          id: ticket._id,
          type: 'ticket' as const,
          title: ticket.title,
          updatedAt: ticket.updatedAt.toISOString(),
        })),
      ];
      return items
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, MAX_RECENT_ITEMS);
    },
  };
}
