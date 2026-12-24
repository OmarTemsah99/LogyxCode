import type {
  NotificationEntity,
  NotificationWithActor,
  ProjectEntity,
  ResolvedWorkspaceResource,
  WorkspaceRecentItem,
  WorkspaceSearchEntityType,
  WorkspaceSearchResult,
} from '../domain/entities.js';
import type { EntityBatchReadPort } from '../ports/entity-batch.port.js';
import type {
  CreateNotificationRecordInput,
  NotificationRepository,
} from '../ports/notification.repository.js';
import type { ClockPort, IdGeneratorPort } from '../ports/runtime.port.js';
import type {
  ListRecentActivityParams,
  ResolveResourceParams,
  SearchEntitiesParams,
  WorkspaceSearchPort,
} from '../ports/workspace-search.port.js';
import { buildSearchExcerpt } from '../plugins/search/search.helpers.js';
import type { InMemoryDbState } from './in-memory-adapters.js';

export interface InMemorySessionRecord {
  id: string;
  userId: string;
  activeOrganizationId: string | null;
  updatedAt: Date;
}

function resolveActorName(state: InMemoryDbState, actorId: string): string {
  const actor = state.users.get(actorId);
  return actor?.name || actor?.email || 'Unknown';
}

function toNotificationWithActor(
  state: InMemoryDbState,
  row: NotificationEntity,
): NotificationWithActor {
  return {
    ...row,
    metadata: { ...row.metadata },
    actorName: resolveActorName(state, row.actorId),
  };
}

function buildNotificationEntity(
  input: CreateNotificationRecordInput,
  clock: ClockPort,
  ids: IdGeneratorPort,
): NotificationEntity {
  return {
    id: input.id ?? ids.cuid(),
    userId: input.userId,
    actorId: input.actorId,
    type: input.type,
    message: input.message,
    action: input.action,
    priority: input.priority ?? null,
    projectId: input.projectId ?? null,
    ticketId: input.ticketId ?? null,
    ticketTitle: input.ticketTitle ?? null,
    docId: input.docId ?? null,
    docName: input.docName ?? null,
    boardId: input.boardId ?? null,
    metadata: input.metadata ? { ...input.metadata } : {},
    read: input.read ?? false,
    createdAt: input.createdAt ?? clock.now(),
  };
}

export function createInMemoryNotificationRepository(
  state: InMemoryDbState,
  clock: ClockPort,
  ids: IdGeneratorPort,
): NotificationRepository {
  return {
    async create(input) {
      const entity = buildNotificationEntity(input, clock, ids);
      state.notificationRecords.set(entity.id, entity);
      return toNotificationWithActor(state, entity);
    },
    async createMany(inputs) {
      if (inputs.length === 0) return [];
      const created: NotificationWithActor[] = [];
      for (const input of inputs) {
        const entity = buildNotificationEntity(input, clock, ids);
        state.notificationRecords.set(entity.id, entity);
        created.push(toNotificationWithActor(state, entity));
      }
      return created;
    },
    async listByUser(userId, limit = 50) {
      return Array.from(state.notificationRecords.values())
        .filter((row) => row.userId === userId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .slice(0, limit)
        .map((row) => toNotificationWithActor(state, row));
    },
    async exists(query) {
      for (const row of state.notificationRecords.values()) {
        const matchesDoc = !query.docId || row.docId === query.docId;
        if (row.actorId === query.actorId && row.type === query.type && matchesDoc) {
          return true;
        }
      }
      return false;
    },
    async deleteByIdForUser(id, userId) {
      const existing = state.notificationRecords.get(id);
      if (!existing || existing.userId !== userId) return null;
      state.notificationRecords.delete(id);
      return { ...existing, metadata: { ...existing.metadata } };
    },
    async deleteAllByUser(userId) {
      let count = 0;
      for (const [id, row] of state.notificationRecords.entries()) {
        if (row.userId === userId) {
          state.notificationRecords.delete(id);
          count++;
        }
      }
      return count;
    },
  };
}

function getProjectInOrgs(
  state: InMemoryDbState,
  projectId: string | null,
  orgSet: ReadonlySet<string>,
): ProjectEntity | null {
  if (!projectId) return null;
  const project = state.projects.get(projectId);
  if (!project || !orgSet.has(project.organizationId)) return null;
  return project;
}

function shouldIncludeType(
  filter: WorkspaceSearchEntityType | undefined,
  target: WorkspaceSearchEntityType,
): boolean {
  return !filter || filter === target;
}

function searchProjects(
  state: InMemoryDbState,
  orgSet: ReadonlySet<string>,
  queryLower: string,
  limit: number,
): WorkspaceSearchResult[] {
  return Array.from(state.projects.values())
    .filter(
      (p) =>
        p.deletedAt === null &&
        orgSet.has(p.organizationId) &&
        p.name.toLowerCase().includes(queryLower),
    )
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, limit)
    .map((p) => ({
      id: p.id,
      type: 'project',
      title: p.name,
      excerpt: p.name,
      updatedAt: p.updatedAt.toISOString(),
    }));
}

function searchFolders(
  state: InMemoryDbState,
  orgSet: ReadonlySet<string>,
  queryLower: string,
  limit: number,
): WorkspaceSearchResult[] {
  return Array.from(state.folders.values())
    .filter(
      (f) =>
        f.deletedAt === null &&
        getProjectInOrgs(state, f.projectId, orgSet) !== null &&
        f.name.toLowerCase().includes(queryLower),
    )
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, limit)
    .map((f) => ({
      id: f.id,
      type: 'folder',
      title: f.name,
      excerpt: f.name,
      projectId: f.projectId,
      updatedAt: f.updatedAt.toISOString(),
    }));
}

function searchDocuments(
  state: InMemoryDbState,
  orgSet: ReadonlySet<string>,
  query: string,
  queryLower: string,
  limit: number,
): WorkspaceSearchResult[] {
  return Array.from(state.documents.values())
    .filter((d) => {
      if (d.deletedAt !== null) return false;
      if (!getProjectInOrgs(state, d.projectId, orgSet)) return false;
      const inName = d.name.toLowerCase().includes(queryLower);
      const inRaw = (d.rawContent ?? '').toLowerCase().includes(queryLower);
      return inName || inRaw;
    })
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, limit)
    .map((d) => ({
      id: d.id,
      type: 'document',
      title: d.name,
      excerpt: d.name.toLowerCase().includes(queryLower)
        ? d.name
        : buildSearchExcerpt(d.rawContent, query),
      projectId: d.projectId,
      updatedAt: d.updatedAt.toISOString(),
    }));
}

function searchTickets(
  state: InMemoryDbState,
  orgSet: ReadonlySet<string>,
  queryLower: string,
  limit: number,
): WorkspaceSearchResult[] {
  return Array.from(state.kanbanTickets.values())
    .filter(
      (t) =>
        getProjectInOrgs(state, t.projectId, orgSet) !== null &&
        t.title.toLowerCase().includes(queryLower),
    )
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
    .slice(0, limit)
    .map((t) => ({
      id: t.id,
      type: 'ticket',
      title: t.title,
      excerpt: `[${t.status}] [${t.priority}] ${t.title}`,
      projectId: t.projectId,
      status: t.status,
      priority: t.priority,
      updatedAt: t.updatedAt.toISOString(),
    }));
}

function searchFokeras(
  state: InMemoryDbState,
  orgSet: ReadonlySet<string>,
  queryLower: string,
  limit: number,
): WorkspaceSearchResult[] {
  const results: Array<{ updatedAtMs: number; result: WorkspaceSearchResult }> = [];
  for (const f of state.fokeras.values()) {
    if (!f.name || !f.name.toLowerCase().includes(queryLower)) continue;
    const board = state.thoughtsBoards.get(f.thoughtsBoardId);
    if (!board?.projectId || !getProjectInOrgs(state, board.projectId, orgSet)) {
      continue;
    }
    results.push({
      updatedAtMs: f.updatedAt.getTime(),
      result: {
        id: f.id,
        type: 'fokera',
        title: f.name ?? '(untitled fokera)',
        excerpt: f.name ?? '',
        projectId: board.projectId,
        updatedAt: f.updatedAt.toISOString(),
      },
    });
  }
  return results
    .sort((a, b) => b.updatedAtMs - a.updatedAtMs)
    .slice(0, limit)
    .map((entry) => entry.result);
}

function resolveWorkspaceByHint(
  state: InMemoryDbState,
  orgSet: ReadonlySet<string>,
  hint: string,
  treatAsId: boolean,
): ResolvedWorkspaceResource | null {
  if (treatAsId) {
    if (!orgSet.has(hint)) return null;
    const org = state.organizations.get(hint);
    return org ? { id: org.id, name: org.name } : null;
  }
  const hintLower = hint.toLowerCase();
  const orgs = Array.from(state.organizations.values()).filter((o) =>
    orgSet.has(o.id),
  );
  const bySlug = orgs.find((o) => o.slug.toLowerCase() === hintLower);
  if (bySlug) return { id: bySlug.id, name: bySlug.name };
  const byName = orgs.find((o) => o.name.toLowerCase().includes(hintLower));
  return byName ? { id: byName.id, name: byName.name } : null;
}

function resolveProjectByHint(
  state: InMemoryDbState,
  orgSet: ReadonlySet<string>,
  hint: string,
  treatAsId: boolean,
): ResolvedWorkspaceResource | null {
  if (treatAsId) {
    const project = state.projects.get(hint);
    if (!project || project.deletedAt !== null || !orgSet.has(project.organizationId)) {
      return null;
    }
    return { id: project.id, name: project.name };
  }
  const hintLower = hint.toLowerCase();
  const project = Array.from(state.projects.values())
    .filter(
      (p) =>
        p.deletedAt === null &&
        orgSet.has(p.organizationId) &&
        p.name.toLowerCase().includes(hintLower),
    )
    .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0];
  return project ? { id: project.id, name: project.name } : null;
}

function resolveScopedItem<
  T extends { id: string; projectId: string; updatedAt: Date; deletedAt?: Date | null },
>(
  items: Iterable<T>,
  state: InMemoryDbState,
  orgSet: ReadonlySet<string>,
  params: ResolveResourceParams,
  getLabel: (item: T) => string,
  excludeDeleted: boolean,
): ResolvedWorkspaceResource | null {
  const hintLower = params.hint.toLowerCase();
  const matches = Array.from(items).filter((item) => {
    if (excludeDeleted && item.deletedAt !== null) return false;
    if (!getProjectInOrgs(state, item.projectId, orgSet)) return false;
    if (params.projectId && item.projectId !== params.projectId) return false;
    return params.treatAsId
      ? item.id === params.hint
      : getLabel(item).toLowerCase().includes(hintLower);
  });
  const first = matches.sort(
    (a, b) => b.updatedAt.getTime() - a.updatedAt.getTime(),
  )[0];
  return first ? { id: first.id, name: getLabel(first) } : null;
}

export function createInMemoryWorkspaceSearchPort(
  state: InMemoryDbState,
): WorkspaceSearchPort {
  return {
    async searchEntities(params: SearchEntitiesParams) {
      if (params.organizationIds.length === 0 || params.limit <= 0) return [];
      const orgSet = new Set(params.organizationIds);
      const queryLower = params.query.toLowerCase();
      const results: WorkspaceSearchResult[] = [];

      if (shouldIncludeType(params.entityType, 'project')) {
        results.push(...searchProjects(state, orgSet, queryLower, params.limit));
      }
      if (shouldIncludeType(params.entityType, 'folder')) {
        results.push(...searchFolders(state, orgSet, queryLower, params.limit));
      }
      if (shouldIncludeType(params.entityType, 'document')) {
        results.push(
          ...searchDocuments(state, orgSet, params.query, queryLower, params.limit),
        );
      }
      if (shouldIncludeType(params.entityType, 'ticket')) {
        results.push(...searchTickets(state, orgSet, queryLower, params.limit));
      }
      if (shouldIncludeType(params.entityType, 'fokera')) {
        results.push(...searchFokeras(state, orgSet, queryLower, params.limit));
      }

      return results
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, params.limit);
    },

    async resolveResource(params: ResolveResourceParams) {
      if (params.organizationIds.length === 0) return null;
      const orgSet = new Set(params.organizationIds);

      if (params.type === 'workspace') {
        return resolveWorkspaceByHint(state, orgSet, params.hint, params.treatAsId);
      }
      if (params.type === 'project') {
        return resolveProjectByHint(state, orgSet, params.hint, params.treatAsId);
      }
      if (params.type === 'document') {
        return resolveScopedItem(
          state.documents.values(),
          state,
          orgSet,
          params,
          (doc) => doc.name,
          true,
        );
      }
      if (params.type === 'ticket') {
        return resolveScopedItem(
          state.kanbanTickets.values(),
          state,
          orgSet,
          params,
          (ticket) => ticket.title,
          false,
        );
      }
      return resolveScopedItem(
        state.folders.values(),
        state,
        orgSet,
        params,
        (folder) => folder.name,
        true,
      );
    },

    async findLatestActiveOrganizationId(userId) {
      const latest = Array.from(state.sessions.values())
        .filter((s) => s.userId === userId)
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())[0];
      return latest?.activeOrganizationId ?? null;
    },

    async listRecentActivity(params: ListRecentActivityParams) {
      if (params.organizationIds.length === 0) return [];
      const orgSet = new Set(params.organizationIds);
      const limitPerType = params.limitPerType ?? 10;

      const recentDocs: WorkspaceRecentItem[] = Array.from(state.documents.values())
        .filter(
          (d) =>
            d.deletedAt === null &&
            (d.authorId === params.userId || d.updatedBy === params.userId) &&
            getProjectInOrgs(state, d.projectId, orgSet) !== null,
        )
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
        .slice(0, limitPerType)
        .map((d) => ({
          id: d.id,
          type: 'document',
          title: d.name,
          updatedAt: d.updatedAt.toISOString(),
        }));

      const recentTickets: WorkspaceRecentItem[] = Array.from(
        state.kanbanTickets.values(),
      )
        .filter(
          (t) =>
            t.authorId === params.userId &&
            getProjectInOrgs(state, t.projectId, orgSet) !== null,
        )
        .sort((a, b) => b.updatedAt.getTime() - a.updatedAt.getTime())
        .slice(0, limitPerType)
        .map((t) => ({
          id: t.id,
          type: 'ticket',
          title: t.title,
          updatedAt: t.updatedAt.toISOString(),
        }));

      return [...recentDocs, ...recentTickets]
        .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))
        .slice(0, 15);
    },
  };
}

export function createInMemoryEntityBatchPort(
  state: InMemoryDbState,
): EntityBatchReadPort {
  return {
    async findFokerasByBubbleIds(bubbleIds) {
      if (bubbleIds.length === 0) return [];
      const idSet = new Set(bubbleIds);
      return Array.from(state.fokeras.values())
        .filter((f) => f.thoughtBubbleId !== null && idSet.has(f.thoughtBubbleId))
        .map((f) => ({ ...f }));
    },
    async findSubBubblesByBubbleIds(bubbleIds) {
      if (bubbleIds.length === 0) return [];
      const idSet = new Set(bubbleIds);
      return Array.from(state.thoughtBubbles.values())
        .filter((b) => b.thoughtBubbleId !== null && idSet.has(b.thoughtBubbleId))
        .map((b) => ({ ...b }));
    },
    async findFokerasByBoardIds(boardIds) {
      if (boardIds.length === 0) return [];
      const idSet = new Set(boardIds);
      return Array.from(state.fokeras.values())
        .filter((f) => idSet.has(f.thoughtsBoardId))
        .map((f) => ({ ...f }));
    },
    async findBubblesByBoardIds(boardIds) {
      if (boardIds.length === 0) return [];
      const idSet = new Set(boardIds);
      return Array.from(state.thoughtBubbles.values())
        .filter((b) => idSet.has(b.thoughtsBoardId))
        .map((b) => ({ ...b }));
    },
    async countActiveDocumentsByProjectIds(projectIds) {
      if (projectIds.length === 0) return {};
      const idSet = new Set(projectIds);
      const counts: Record<string, number> = {};
      for (const projectId of idSet) {
        counts[projectId] = 0;
      }
      for (const doc of state.documents.values()) {
        if (doc.deletedAt === null && idSet.has(doc.projectId)) {
          counts[doc.projectId] = (counts[doc.projectId] ?? 0) + 1;
        }
      }
      return counts;
    },
  };
}
