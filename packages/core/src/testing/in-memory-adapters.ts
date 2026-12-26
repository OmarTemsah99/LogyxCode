import { createId } from '@paralleldrive/cuid2';
import { TicketPriority } from '../domain/entities.js';
import type {
  ApiKeyEntity,
  ApiKeyUserSummary,
  BoardElementEntity,
  BookmarkEntity,
  DocumentEntity,
  DocumentLinkEntity,
  DocumentOperationEntity,
  FokeraEntity,
  FolderEntity,
  KanbanColumnEntity,
  KanbanTicketEntity,
  KanbanTicketListItem,
  MemberWithUser,
  NotificationEntity,
  OrganizationEntity,
  PluginRecordEntity,
  ProjectEntity,
  ProjectGraphSnapshot,
  SyncChangeEntity,
  SyncCursorEntity,
  SyncOutboxEntry,
  ThoughtBubbleEntity,
  ThoughtsBoardEntity,
  TicketAssigneeEntity,
  TicketAssigneeWithUser,
  TicketAttachmentEntity,
  TicketAttachmentWithUpload,
  TicketCommentEntity,
  TicketCommentWithAuthor,
  TicketDocumentLinkEntity,
  TicketDocumentLinkWithDocument,
  TicketFokeraLinkEntity,
  TicketFokeraLinkWithFokera,
  TicketWatcherEntity,
  TicketWatcherWithUser,
  UploadContext,
  UploadEntity,
  UploadWithRelations,
  UserEntity,
  UserProfileSummary,
} from '../domain/entities.js';
import type {
  ApiKeyRepository,
  BlobStoragePort,
  BoardElementRepository,
  BookmarkRepository,
  ClockPort,
  CoreRepositories,
  CreateApiKeyRecordInput,
  CreateBoardElementRecordInput,
  CreateBookmarkRecordInput,
  CreateDocumentOperationInput,
  CreateDocumentRecordInput,
  CreateFokeraRecordInput,
  CreateFolderRecordInput,
  CreateKanbanColumnInput,
  CreateKanbanTicketRecordInput,
  CreateProjectRecordInput,
  CreateThoughtBubbleRecordInput,
  CreateThoughtsBoardRecordInput,
  CreateTicketCommentRecordInput,
  CreateUploadRecordInput,
  CreateUserRecordInput,
  CryptoPort,
  DocumentFormatPort,
  DocumentRepository,
  EventBusPort,
  EventHandler,
  FokeraRepository,
  FolderRepository,
  IdGeneratorPort,
  KanbanColumnRepository,
  KanbanTicketRepository,
  ListDocumentsParams,
  ListFokerasByWorkspaceParams,
  ListFoldersParams,
  ListProjectTicketsOptions,
  ListProjectsParams,
  ListUsersParams,
  LoggerPort,
  MailMessage,
  MailPort,
  MembershipRepository,
  NotificationDispatchPort,
  NotificationPayload,
  OrganizationRepository,
  OutboxAppendInput,
  OutboxPort,
  PluginStoragePort,
  PluginStorageScope,
  ProjectGraphReadPort,
  ProjectRepository,
  ThoughtBubbleRepository,
  ThoughtsBoardRepository,
  TicketCollaborationRepository,
  TicketLinksRepository,
  UnitOfWork,
  UpdateBoardElementRecordInput,
  UpdateDocumentRecordInput,
  UpdateFokeraRecordInput,
  UpdateFolderRecordInput,
  UpdateKanbanColumnInput,
  UpdateKanbanTicketRecordInput,
  UpdateProjectRecordInput,
  UpdateThoughtBubbleRecordInput,
  UpdateThoughtsBoardRecordInput,
  UpdateUploadRecordInput,
  UpdateUserRecordInput,
  UploadRepository,
  UserRepository,
} from '../ports/index.js';
import type { LogyxKernelAdapters } from '../kernel/types.js';
import {
  createInMemoryEntityBatchPort,
  createInMemoryNotificationRepository,
  createInMemoryWorkspaceSearchPort,
  type InMemorySessionRecord,
} from './in-memory-wave2d.js';
import {
  createInMemoryPluginRecordRepository,
  createInMemorySyncRepository,
} from './in-memory-phase3.js';

export type { InMemorySessionRecord } from './in-memory-wave2d.js';

export interface InMemoryDbState {
  users: Map<string, UserEntity>;
  apiKeys: Map<string, ApiKeyEntity>;
  organizations: Map<string, OrganizationEntity>;
  members: Map<string, MemberWithUser>;
  projects: Map<string, ProjectEntity>;
  folders: Map<string, FolderEntity>;
  documents: Map<string, DocumentEntity>;
  documentOperations: DocumentOperationEntity[];
  documentLinks: DocumentLinkEntity[];
  bookmarks: Map<string, BookmarkEntity>;
  uploads: Map<string, UploadEntity>;
  thoughtsBoards: Map<string, ThoughtsBoardEntity>;
  boardElements: Map<string, BoardElementEntity>;
  fokeras: Map<string, FokeraEntity>;
  thoughtBubbles: Map<string, ThoughtBubbleEntity>;
  kanbanColumns: Map<string, KanbanColumnEntity>;
  kanbanTickets: Map<string, KanbanTicketEntity>;
  ticketAssignees: Map<string, TicketAssigneeEntity>;
  ticketAttachments: Map<string, TicketAttachmentEntity>;
  ticketComments: Map<string, TicketCommentEntity>;
  ticketDocumentLinks: Map<string, TicketDocumentLinkEntity>;
  ticketFokeraLinks: Map<string, TicketFokeraLinkEntity>;
  ticketWatchers: Map<string, TicketWatcherEntity>;
  notificationRecords: Map<string, NotificationEntity>;
  sessions: Map<string, InMemorySessionRecord>;
  syncChanges: SyncChangeEntity[];
  syncCursors: Map<string, SyncCursorEntity>;
  syncNextSeqByWorkspace: Map<string, number>;
  pluginRecords: Map<string, PluginRecordEntity>;
  notifications: Array<NotificationPayload & { recipientId: string }>;
  outbox: SyncOutboxEntry[];
  blobs: Map<string, { data: Uint8Array; contentType: string }>;
  pluginStorage: Map<string, unknown>;
  publishedEvents: Array<{ topic: string; payload: unknown }>;
  sentMails: MailMessage[];
  graphSnapshot: ProjectGraphSnapshot;
  nextSid: number;
}

export function createInMemoryDbState(): InMemoryDbState {
  return {
    users: new Map(),
    apiKeys: new Map(),
    organizations: new Map(),
    members: new Map(),
    projects: new Map(),
    folders: new Map(),
    documents: new Map(),
    documentOperations: [],
    documentLinks: [],
    bookmarks: new Map(),
    uploads: new Map(),
    thoughtsBoards: new Map(),
    boardElements: new Map(),
    fokeras: new Map(),
    thoughtBubbles: new Map(),
    kanbanColumns: new Map(),
    kanbanTickets: new Map(),
    ticketAssignees: new Map(),
    ticketAttachments: new Map(),
    ticketComments: new Map(),
    ticketDocumentLinks: new Map(),
    ticketFokeraLinks: new Map(),
    ticketWatchers: new Map(),
    notificationRecords: new Map(),
    sessions: new Map(),
    syncChanges: [],
    syncCursors: new Map(),
    syncNextSeqByWorkspace: new Map(),
    pluginRecords: new Map(),
    notifications: [],
    outbox: [],
    blobs: new Map(),
    pluginStorage: new Map(),
    publishedEvents: [],
    sentMails: [],
    graphSnapshot: {
      documents: [],
      documentLinks: [],
      tickets: [],
      ticketDocumentLinks: [],
      ticketFokeraLinks: [],
      fokeras: [],
      boardElements: [],
    },
    nextSid: 1,
  };
}

function cloneMap<T extends object>(source: Map<string, T>): Map<string, T> {
  return new Map(Array.from(source.entries()).map(([k, v]) => [k, { ...v }]));
}

function cloneState(state: InMemoryDbState): InMemoryDbState {
  return {
    users: cloneMap(state.users),
    apiKeys: cloneMap(state.apiKeys),
    organizations: cloneMap(state.organizations),
    members: cloneMap(state.members),
    projects: cloneMap(state.projects),
    folders: cloneMap(state.folders),
    documents: cloneMap(state.documents),
    documentOperations: [...state.documentOperations],
    documentLinks: [...state.documentLinks],
    bookmarks: cloneMap(state.bookmarks),
    uploads: cloneMap(state.uploads),
    thoughtsBoards: cloneMap(state.thoughtsBoards),
    boardElements: cloneMap(state.boardElements),
    fokeras: cloneMap(state.fokeras),
    thoughtBubbles: cloneMap(state.thoughtBubbles),
    kanbanColumns: cloneMap(state.kanbanColumns),
    kanbanTickets: cloneMap(state.kanbanTickets),
    ticketAssignees: cloneMap(state.ticketAssignees),
    ticketAttachments: cloneMap(state.ticketAttachments),
    ticketComments: cloneMap(state.ticketComments),
    ticketDocumentLinks: cloneMap(state.ticketDocumentLinks),
    ticketFokeraLinks: cloneMap(state.ticketFokeraLinks),
    ticketWatchers: cloneMap(state.ticketWatchers),
    notificationRecords: cloneMap(state.notificationRecords),
    sessions: cloneMap(state.sessions),
    syncChanges: state.syncChanges.map((c) => ({ ...c, payload: { ...c.payload } })),
    syncCursors: cloneMap(state.syncCursors),
    syncNextSeqByWorkspace: new Map(state.syncNextSeqByWorkspace),
    pluginRecords: cloneMap(state.pluginRecords),
    notifications: [...state.notifications],
    outbox: state.outbox.map((e) => ({ ...e })),
    blobs: new Map(state.blobs),
    pluginStorage: new Map(state.pluginStorage),
    publishedEvents: [...state.publishedEvents],
    sentMails: [...state.sentMails],
    graphSnapshot: state.graphSnapshot,
    nextSid: state.nextSid,
  };
}

function restoreState(target: InMemoryDbState, snapshot: InMemoryDbState): void {
  target.users = snapshot.users;
  target.apiKeys = snapshot.apiKeys;
  target.organizations = snapshot.organizations;
  target.members = snapshot.members;
  target.projects = snapshot.projects;
  target.folders = snapshot.folders;
  target.documents = snapshot.documents;
  target.documentOperations = snapshot.documentOperations;
  target.documentLinks = snapshot.documentLinks;
  target.bookmarks = snapshot.bookmarks;
  target.uploads = snapshot.uploads;
  target.thoughtsBoards = snapshot.thoughtsBoards;
  target.boardElements = snapshot.boardElements;
  target.fokeras = snapshot.fokeras;
  target.thoughtBubbles = snapshot.thoughtBubbles;
  target.kanbanColumns = snapshot.kanbanColumns;
  target.kanbanTickets = snapshot.kanbanTickets;
  target.ticketAssignees = snapshot.ticketAssignees;
  target.ticketAttachments = snapshot.ticketAttachments;
  target.ticketComments = snapshot.ticketComments;
  target.ticketDocumentLinks = snapshot.ticketDocumentLinks;
  target.ticketFokeraLinks = snapshot.ticketFokeraLinks;
  target.ticketWatchers = snapshot.ticketWatchers;
  target.notificationRecords = snapshot.notificationRecords;
  target.sessions = snapshot.sessions;
  target.syncChanges = snapshot.syncChanges;
  target.syncCursors = snapshot.syncCursors;
  target.syncNextSeqByWorkspace = snapshot.syncNextSeqByWorkspace;
  target.pluginRecords = snapshot.pluginRecords;
  target.notifications = snapshot.notifications;
  target.outbox = snapshot.outbox;
  target.blobs = snapshot.blobs;
  target.pluginStorage = snapshot.pluginStorage;
  target.publishedEvents = snapshot.publishedEvents;
  target.sentMails = snapshot.sentMails;
  target.graphSnapshot = snapshot.graphSnapshot;
  target.nextSid = snapshot.nextSid;
}

export function createInMemoryRepos(
  state: InMemoryDbState,
  clock: ClockPort,
  ids: IdGeneratorPort,
): CoreRepositories {
  const resolveUploadOrgId = (u: UploadEntity): string | null => {
    if (u.projectId) {
      return state.projects.get(u.projectId)?.organizationId ?? null;
    }
    if (u.documentId) {
      const doc = state.documents.get(u.documentId);
      if (doc) {
        return state.projects.get(doc.projectId)?.organizationId ?? null;
      }
    }
    if (u.folderId) {
      const folder = state.folders.get(u.folderId);
      if (folder) {
        return state.projects.get(folder.projectId)?.organizationId ?? null;
      }
    }
    return null;
  };

  const toUploadWithRelations = (u: UploadEntity): UploadWithRelations => {
    const project = u.projectId ? state.projects.get(u.projectId) ?? null : null;
    const doc = u.documentId ? state.documents.get(u.documentId) ?? null : null;
    const folder = u.folderId ? state.folders.get(u.folderId) ?? null : null;
    return {
      ...u,
      user: state.users.get(u.uploadedBy) ?? null,
      project,
      document: doc
        ? {
            id: doc.id,
            name: doc.name,
            projectId: doc.projectId,
            project: state.projects.get(doc.projectId) ?? null,
          }
        : null,
      folder: folder
        ? {
            ...folder,
            project: state.projects.get(folder.projectId) ?? null,
          }
        : null,
    };
  };

  const uploads: UploadRepository = {
    async findById(id, options) {
      const row = state.uploads.get(id);
      if (!row) return null;
      if (!options?.includeDeleted && row.deletedAt !== null) return null;
      return { ...row };
    },
    async findByKey(key, options) {
      for (const row of state.uploads.values()) {
        if (row.key !== key) continue;
        if (!options?.includeDeleted && row.deletedAt !== null) return null;
        return { ...row };
      }
      return null;
    },
    async findByIdWithRelations(id) {
      const row = state.uploads.get(id);
      return row ? toUploadWithRelations(row) : null;
    },
    async create(input: CreateUploadRecordInput) {
      const now = clock.now();
      const entity: UploadEntity = {
        id: input.id ?? ids.cuid(),
        key: input.key,
        url: input.url,
        filename: input.filename,
        mimeType: input.mimeType,
        size: input.size,
        type: input.type,
        context: input.context,
        uploadedBy: input.uploadedBy,
        documentId: input.documentId ?? null,
        projectId: input.projectId ?? null,
        folderId: input.folderId ?? null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      state.uploads.set(entity.id, entity);
      return { ...entity };
    },
    async update(id, patch: UpdateUploadRecordInput) {
      const row = state.uploads.get(id);
      if (!row) throw new Error(`Upload ${id} not found`);
      const next: UploadEntity = {
        ...row,
        filename: patch.filename ?? row.filename,
        folderId: patch.folderId !== undefined ? patch.folderId : row.folderId,
        url: patch.url ?? row.url,
        updatedAt: clock.now(),
      };
      state.uploads.set(id, next);
      return { ...next };
    },
    async softDelete(id, deletedAt) {
      const row = state.uploads.get(id);
      if (row) state.uploads.set(id, { ...row, deletedAt });
    },
    async restore(id) {
      const row = state.uploads.get(id);
      if (row) state.uploads.set(id, { ...row, deletedAt: null });
    },
    async hardDelete(id) {
      state.uploads.delete(id);
    },
    async hardDeleteManyByIds(targetIds) {
      let count = 0;
      for (const id of targetIds) {
        if (state.uploads.delete(id)) count++;
      }
      return count;
    },
    async listDeletedByWorkspace(workspaceId) {
      return Array.from(state.uploads.values())
        .filter((u) => u.deletedAt !== null && resolveUploadOrgId(u) === workspaceId)
        .sort((a, b) => (b.deletedAt?.getTime() ?? 0) - (a.deletedAt?.getTime() ?? 0))
        .map(toUploadWithRelations);
    },
    async listDeletedByUploader(userId) {
      return Array.from(state.uploads.values()).filter(
        (u) => u.uploadedBy === userId && u.deletedAt !== null,
      );
    },
    async listExpiredDeleted(cutoff) {
      return Array.from(state.uploads.values()).filter(
        (u) => u.deletedAt !== null && u.deletedAt.getTime() <= cutoff.getTime(),
      );
    },
    async listByDocument(documentId) {
      return Array.from(state.uploads.values())
        .filter((u) => u.documentId === documentId && u.deletedAt === null)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    },
    async listByProject(projectId) {
      return Array.from(state.uploads.values())
        .filter((u) => u.projectId === projectId && u.deletedAt === null)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
    },
    async listInlineByDocument(documentId) {
      return Array.from(state.uploads.values()).filter(
        (u) => u.documentId === documentId && u.context === 'EDITOR_INLINE',
      );
    },
    async listByUploaderAndContext(userId, context: UploadContext) {
      return Array.from(state.uploads.values()).filter(
        (u) => u.uploadedBy === userId && u.context === context,
      );
    },
    async sumActiveSizeByWorkspace(workspaceId) {
      let total = 0;
      for (const u of state.uploads.values()) {
        if (u.deletedAt === null && resolveUploadOrgId(u) === workspaceId) {
          total += u.size;
        }
      }
      return total;
    },
  };

  const toDocumentMetadata = (doc: DocumentEntity): DocumentEntity => ({
    id: doc.id,
    sid: doc.sid,
    name: doc.name,
    authorId: doc.authorId,
    projectId: doc.projectId,
    folderId: doc.folderId,
    isPublic: doc.isPublic,
    shareToken: doc.shareToken,
    version: doc.version,
    updatedBy: doc.updatedBy,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    deletedAt: doc.deletedAt,
    author: state.users.get(doc.authorId) ?? null,
  });

  const bookmarks: BookmarkRepository = {
    async findByUserAndDocument(userId, documentId) {
      for (const b of state.bookmarks.values()) {
        if (b.userId === userId && b.documentId === documentId) return { ...b };
      }
      return null;
    },
    async create(input: CreateBookmarkRecordInput) {
      const entity: BookmarkEntity = {
        id: input.id ?? ids.cuid(),
        userId: input.userId,
        documentId: input.documentId,
        projectId: input.projectId,
        createdAt: clock.now(),
      };
      state.bookmarks.set(entity.id, entity);
      return { ...entity };
    },
    async deleteById(id) {
      state.bookmarks.delete(id);
    },
    async listByUser(userId, projectId) {
      return Array.from(state.bookmarks.values())
        .filter((b) => b.userId === userId && (!projectId || b.projectId === projectId))
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map((b) => {
          const doc = state.documents.get(b.documentId);
          return { ...b, document: doc ? toDocumentMetadata(doc) : null };
        });
    },
  };

  const documents: DocumentRepository = {
    async findById(id, options) {
      const doc = state.documents.get(id);
      if (!doc) return null;
      if (!options?.includeDeleted && doc.deletedAt !== null) return null;
      return { ...doc, author: state.users.get(doc.authorId) ?? null };
    },
    async findBySid(sid, options) {
      for (const doc of state.documents.values()) {
        if (doc.sid !== sid) continue;
        if (!options?.includeDeleted && doc.deletedAt !== null) return null;
        return { ...doc, author: state.users.get(doc.authorId) ?? null };
      }
      return null;
    },
    async findByShareToken(shareToken) {
      for (const doc of state.documents.values()) {
        if (doc.shareToken === shareToken && doc.isPublic && doc.deletedAt === null) {
          return { ...doc, author: state.users.get(doc.authorId) ?? null };
        }
      }
      return null;
    },
    async list(params: ListDocumentsParams) {
      let rows = Array.from(state.documents.values()).filter((doc) => {
        if (doc.deletedAt !== null) return false;
        const proj = state.projects.get(doc.projectId);
        if (!proj || proj.organizationId !== params.workspaceId) return false;
        if (params.projectId && doc.projectId !== params.projectId) return false;
        return true;
      });
      rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      if (params.skip !== undefined) rows = rows.slice(params.skip);
      if (params.take !== undefined) rows = rows.slice(0, params.take);
      return rows.map((row) =>
        params.includeContent
          ? { ...row, author: state.users.get(row.authorId) ?? null }
          : toDocumentMetadata(row),
      );
    },
    async listDeletedByWorkspace(workspaceId, since) {
      return Array.from(state.documents.values())
        .filter((doc) => {
          if (!doc.deletedAt || doc.deletedAt.getTime() < since.getTime()) return false;
          const proj = state.projects.get(doc.projectId);
          return proj?.organizationId === workspaceId;
        })
        .map((doc) => ({ ...doc, author: state.users.get(doc.authorId) ?? null }));
    },
    async create(input: CreateDocumentRecordInput) {
      const now = clock.now();
      const entity: DocumentEntity = {
        id: input.id ?? ids.cuid(),
        sid: state.nextSid++,
        name: input.name,
        content: input.content,
        rawContent: input.rawContent ?? null,
        authorId: input.authorId,
        projectId: input.projectId,
        folderId: input.folderId ?? null,
        isPublic: false,
        shareToken: null,
        version: 1,
        updatedBy: null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      state.documents.set(entity.id, entity);
      return { ...entity, author: state.users.get(entity.authorId) ?? null };
    },
    async update(id, patch: UpdateDocumentRecordInput) {
      const existing = state.documents.get(id);
      if (!existing) throw new Error(`Document ${id} not found`);
      const next: DocumentEntity = {
        ...existing,
        ...patch,
        updatedAt: clock.now(),
      };
      state.documents.set(id, next);
      return { ...next, author: state.users.get(next.authorId) ?? null };
    },
    async softDelete(id, deletedAt) {
      const existing = state.documents.get(id);
      if (!existing) throw new Error(`Document ${id} not found`);
      const next = { ...existing, deletedAt, updatedAt: clock.now() };
      state.documents.set(id, next);
      return { ...next };
    },
    async restore(id) {
      const existing = state.documents.get(id);
      if (!existing) throw new Error(`Document ${id} not found`);
      const next = { ...existing, deletedAt: null, updatedAt: clock.now() };
      state.documents.set(id, next);
      return { ...next };
    },
    async hardDelete(id) {
      state.documents.delete(id);
    },
    async deleteDeletedByAuthor(authorId) {
      let count = 0;
      for (const [id, doc] of state.documents.entries()) {
        if (doc.authorId === authorId && doc.deletedAt !== null) {
          state.documents.delete(id);
          count++;
        }
      }
      return count;
    },
    async purgeExpired(cutoff) {
      let count = 0;
      for (const [id, doc] of state.documents.entries()) {
        if (doc.deletedAt !== null && doc.deletedAt.getTime() <= cutoff.getTime()) {
          state.documents.delete(id);
          count++;
        }
      }
      return count;
    },
    async createOperations(ops: CreateDocumentOperationInput[]) {
      const now = clock.now();
      for (const op of ops) {
        state.documentOperations.push({
          id: ids.cuid(),
          ...op,
          createdAt: now,
        });
      }
    },
    async listOperations(docId) {
      return state.documentOperations.filter((op) => op.docId === docId);
    },
    async purgeExpiredOperations(cutoff) {
      const before = state.documentOperations.length;
      state.documentOperations = state.documentOperations.filter(
        (op) => op.createdAt.getTime() > cutoff.getTime(),
      );
      return before - state.documentOperations.length;
    },
    async listLinksBySource(sourceId) {
      return state.documentLinks.filter((l) => l.sourceId === sourceId);
    },
    async replaceLinks(sourceId, projectId, toAdd, toRemove) {
      const removeSet = new Set(toRemove);
      state.documentLinks = state.documentLinks.filter(
        (l) => !(l.sourceId === sourceId && removeSet.has(l.targetId)),
      );
      const now = clock.now();
      for (const targetId of toAdd) {
        state.documentLinks.push({
          id: ids.cuid(),
          sourceId,
          targetId,
          projectId,
          createdAt: now,
        });
      }
    },
    async listBacklinkDocuments(documentId) {
      return state.documentLinks
        .filter((l) => l.targetId === documentId)
        .map((l) => state.documents.get(l.sourceId))
        .filter((d): d is DocumentEntity => d !== undefined);
    },
    async listOutgoingLinkDocuments(documentId) {
      return state.documentLinks
        .filter((l) => l.sourceId === documentId)
        .map((l) => state.documents.get(l.targetId))
        .filter((d): d is DocumentEntity => d !== undefined);
    },
  };

  const toUserProfile = (userId: string): UserProfileSummary | null => {
    const user = state.users.get(userId);
    if (!user) return null;
    return {
      id: user.id,
      name: user.name,
      email: user.email,
      image: user.image,
    };
  };

  const toApiKeyUser = (userId: string): ApiKeyUserSummary | null => {
    const user = state.users.get(userId);
    if (!user) return null;
    return {
      id: user.id,
      email: user.email,
      name: user.name,
      image: user.image,
      emailVerified: user.emailVerified,
    };
  };

  const organizations: OrganizationRepository = {
    async findById(id) {
      const org = state.organizations.get(id);
      return org ? { ...org } : null;
    },
    async listByUserId(userId) {
      const memberRows = Array.from(state.members.values())
        .filter((m) => m.userId === userId)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      const result: OrganizationEntity[] = [];
      for (const member of memberRows) {
        const org = state.organizations.get(member.organizationId);
        if (org) {
          result.push({ ...org });
        }
      }
      return result;
    },
    async updateMetadata(id, metadata) {
      const org = state.organizations.get(id);
      if (!org) throw new Error(`Organization ${id} not found`);
      const next: OrganizationEntity = { ...org, metadata };
      state.organizations.set(id, next);
      return { ...next };
    },
    async delete(id) {
      const org = state.organizations.get(id);
      if (!org) return null;
      state.organizations.delete(id);
      return { ...org };
    },
  };

  const memberships: MembershipRepository = {
    async findMember(organizationId, userId) {
      const direct = state.members.get(`${organizationId}:${userId}`);
      const member =
        direct ??
        Array.from(state.members.values()).find(
          (m) => m.organizationId === organizationId && m.userId === userId,
        );
      if (!member) return null;
      return { ...member, user: toUserProfile(member.userId) ?? member.user ?? null };
    },
    async listMembers(organizationId) {
      return Array.from(state.members.values())
        .filter((m) => m.organizationId === organizationId)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .map((m) => ({
          ...m,
          user: toUserProfile(m.userId) ?? m.user ?? null,
        }));
    },
  };

  const projects: ProjectRepository = {
    async findById(projectId, options) {
      const proj = state.projects.get(projectId);
      if (!proj) return null;
      const includeDeleted = options?.includeDeleted ?? true;
      if (!includeDeleted && proj.deletedAt !== null) return null;
      return { ...proj, author: toUserProfile(proj.authorId) };
    },
    async list(params: ListProjectsParams) {
      const includeDeleted = params.includeDeleted ?? false;
      let rows = Array.from(state.projects.values()).filter((proj) => {
        if (params.organizationId && proj.organizationId !== params.organizationId) {
          return false;
        }
        if (!includeDeleted && proj.deletedAt !== null) {
          return false;
        }
        return true;
      });
      rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      if (params.skip !== undefined) rows = rows.slice(params.skip);
      if (params.take !== undefined) rows = rows.slice(0, params.take);
      return rows.map((proj) => ({ ...proj, author: toUserProfile(proj.authorId) }));
    },
    async countActiveByWorkspace(organizationId) {
      let count = 0;
      for (const proj of state.projects.values()) {
        if (proj.organizationId === organizationId && proj.deletedAt === null) {
          count++;
        }
      }
      return count;
    },
    async create(input: CreateProjectRecordInput) {
      const now = clock.now();
      const entity: ProjectEntity = {
        id: input.id ?? ids.cuid(),
        name: input.name,
        authorId: input.authorId,
        organizationId: input.organizationId,
        position: input.position ?? 0,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      state.projects.set(entity.id, entity);
      return { ...entity, author: toUserProfile(entity.authorId) };
    },
    async update(projectId, patch: UpdateProjectRecordInput) {
      const existing = state.projects.get(projectId);
      if (!existing) throw new Error(`Project ${projectId} not found`);
      const next: ProjectEntity = {
        ...existing,
        name: patch.name !== undefined ? patch.name : existing.name,
        position: patch.position !== undefined ? patch.position : existing.position,
        updatedAt: clock.now(),
      };
      state.projects.set(projectId, next);
      return { ...next, author: toUserProfile(next.authorId) };
    },
    async softDelete(projectId, deletedAt) {
      const existing = state.projects.get(projectId);
      if (!existing) throw new Error(`Project ${projectId} not found`);
      const next: ProjectEntity = { ...existing, deletedAt, updatedAt: clock.now() };
      state.projects.set(projectId, next);
      return { ...next, author: toUserProfile(next.authorId) };
    },
    async restore(projectId) {
      const existing = state.projects.get(projectId);
      if (!existing) throw new Error(`Project ${projectId} not found`);
      const next: ProjectEntity = { ...existing, deletedAt: null, updatedAt: clock.now() };
      state.projects.set(projectId, next);
      return { ...next, author: toUserProfile(next.authorId) };
    },
    async listDeletedByWorkspace(organizationId, since) {
      return Array.from(state.projects.values())
        .filter(
          (proj) =>
            proj.organizationId === organizationId &&
            proj.deletedAt !== null &&
            proj.deletedAt.getTime() >= since.getTime(),
        )
        .sort((a, b) => (b.deletedAt?.getTime() ?? 0) - (a.deletedAt?.getTime() ?? 0))
        .map((proj) => ({ ...proj, author: toUserProfile(proj.authorId) }));
    },
    async purgeExpired(cutoff) {
      let count = 0;
      for (const [id, proj] of state.projects.entries()) {
        if (proj.deletedAt !== null && proj.deletedAt.getTime() <= cutoff.getTime()) {
          state.projects.delete(id);
          count++;
        }
      }
      return count;
    },
    async countActiveDocuments(projectId) {
      let count = 0;
      for (const doc of state.documents.values()) {
        if (doc.projectId === projectId && doc.deletedAt === null) {
          count++;
        }
      }
      return count;
    },
    async hardDelete(projectId) {
      state.projects.delete(projectId);
    },
    async deleteDeletedByAuthor(authorId) {
      let count = 0;
      for (const [id, proj] of state.projects.entries()) {
        if (proj.authorId === authorId && proj.deletedAt !== null) {
          state.projects.delete(id);
          count++;
        }
      }
      return count;
    },
  };

  const folders: FolderRepository = {
    async findById(folderId, options) {
      const folder = state.folders.get(folderId);
      if (!folder) return null;
      const includeDeleted = options?.includeDeleted ?? true;
      if (!includeDeleted && folder.deletedAt !== null) return null;
      const includeProject = options?.includeProject ?? true;
      const project = includeProject
        ? state.projects.get(folder.projectId) ?? null
        : undefined;
      return {
        ...folder,
        author: toUserProfile(folder.authorId),
        ...(includeProject ? { project } : {}),
      };
    },
    async list(params: ListFoldersParams) {
      const includeDeleted = params.includeDeleted ?? false;
      let rows = Array.from(state.folders.values()).filter((folder) => {
        if (params.projectId && folder.projectId !== params.projectId) {
          return false;
        }
        if (!includeDeleted && folder.deletedAt !== null) {
          return false;
        }
        return true;
      });
      rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      if (params.skip !== undefined) rows = rows.slice(params.skip);
      if (params.take !== undefined) rows = rows.slice(0, params.take);
      return rows.map((folder) => ({ ...folder, author: toUserProfile(folder.authorId) }));
    },
    async create(input: CreateFolderRecordInput) {
      const now = clock.now();
      const entity: FolderEntity = {
        id: input.id ?? ids.cuid(),
        name: input.name,
        authorId: input.authorId,
        projectId: input.projectId,
        parentId: input.parentId ?? null,
        createdAt: now,
        updatedAt: now,
        deletedAt: null,
      };
      state.folders.set(entity.id, entity);
      return { ...entity, author: toUserProfile(entity.authorId) };
    },
    async update(folderId, patch: UpdateFolderRecordInput) {
      const existing = state.folders.get(folderId);
      if (!existing) throw new Error(`Folder ${folderId} not found`);
      const next: FolderEntity = {
        ...existing,
        name: patch.name !== undefined ? patch.name : existing.name,
        parentId: patch.parentId !== undefined ? patch.parentId : existing.parentId,
        updatedAt: clock.now(),
      };
      state.folders.set(folderId, next);
      return { ...next, author: toUserProfile(next.authorId) };
    },
    async softDelete(folderId, deletedAt) {
      const existing = state.folders.get(folderId);
      if (!existing) throw new Error(`Folder ${folderId} not found`);
      const next: FolderEntity = { ...existing, deletedAt, updatedAt: clock.now() };
      state.folders.set(folderId, next);
      return { ...next, author: toUserProfile(next.authorId) };
    },
    async restore(folderId) {
      const existing = state.folders.get(folderId);
      if (!existing) throw new Error(`Folder ${folderId} not found`);
      const next: FolderEntity = { ...existing, deletedAt: null, updatedAt: clock.now() };
      state.folders.set(folderId, next);
      return { ...next, author: toUserProfile(next.authorId) };
    },
    async listDeletedByWorkspace(organizationId, since) {
      return Array.from(state.folders.values())
        .filter((folder) => {
          if (folder.deletedAt === null || folder.deletedAt.getTime() < since.getTime()) {
            return false;
          }
          return state.projects.get(folder.projectId)?.organizationId === organizationId;
        })
        .sort((a, b) => (b.deletedAt?.getTime() ?? 0) - (a.deletedAt?.getTime() ?? 0))
        .map((folder) => ({ ...folder, author: toUserProfile(folder.authorId) }));
    },
    async purgeExpired(cutoff) {
      let count = 0;
      for (const [id, folder] of state.folders.entries()) {
        if (folder.deletedAt !== null && folder.deletedAt.getTime() <= cutoff.getTime()) {
          state.folders.delete(id);
          count++;
        }
      }
      return count;
    },
    async findParentId(folderId) {
      return state.folders.get(folderId)?.parentId ?? null;
    },
    async hardDelete(folderId) {
      state.folders.delete(folderId);
    },
    async deleteDeletedByAuthor(authorId) {
      let count = 0;
      for (const [id, folder] of state.folders.entries()) {
        if (folder.authorId === authorId && folder.deletedAt !== null) {
          state.folders.delete(id);
          count++;
        }
      }
      return count;
    },
  };

  const users: UserRepository = {
    async findById(userId) {
      const user = state.users.get(userId);
      return user ? { ...user } : null;
    },
    async findByEmail(email) {
      for (const user of state.users.values()) {
        if (user.email === email) return { ...user };
      }
      return null;
    },
    async list(params: ListUsersParams = {}) {
      let rows = Array.from(state.users.values()).filter((u) => {
        if (params.id && u.id !== params.id) return false;
        if (params.email && u.email !== params.email) return false;
        if (params.name !== undefined && u.name !== params.name) return false;
        return true;
      });
      if (params.orderByCreatedAt === 'asc') {
        rows.sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime());
      } else if (params.orderByCreatedAt === 'desc') {
        rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      }
      if (params.skip !== undefined) rows = rows.slice(params.skip);
      if (params.take !== undefined) rows = rows.slice(0, params.take);
      return rows.map((u) => ({ ...u }));
    },
    async create(input: CreateUserRecordInput) {
      const now = clock.now();
      const entity: UserEntity = {
        id: input.id ?? ids.cuid(),
        name: input.name ?? null,
        email: input.email,
        emailVerified: input.emailVerified ?? false,
        image: input.image ?? null,
        settings: input.settings ?? null,
        createdAt: now,
        updatedAt: now,
      };
      state.users.set(entity.id, entity);
      return { ...entity };
    },
    async update(userId, patch: UpdateUserRecordInput) {
      const existing = state.users.get(userId);
      if (!existing) throw new Error(`User ${userId} not found`);
      const next: UserEntity = {
        ...existing,
        name: patch.name !== undefined ? patch.name : existing.name,
        email: patch.email !== undefined ? patch.email : existing.email,
        emailVerified:
          patch.emailVerified !== undefined
            ? patch.emailVerified
            : existing.emailVerified,
        image: patch.image !== undefined ? patch.image : existing.image,
        settings: patch.settings !== undefined ? patch.settings : existing.settings,
        updatedAt: clock.now(),
      };
      state.users.set(userId, next);
      return { ...next };
    },
    async updateImage(userId, imageUrl) {
      const existing = state.users.get(userId);
      if (existing) {
        state.users.set(userId, {
          ...existing,
          image: imageUrl,
          updatedAt: clock.now(),
        });
      }
    },
    async delete(userId) {
      const existing = state.users.get(userId);
      if (!existing) return null;
      state.users.delete(userId);
      return { ...existing };
    },
  };

  const apiKeys: ApiKeyRepository = {
    async create(input: CreateApiKeyRecordInput) {
      const entity: ApiKeyEntity = {
        id: ids.cuid(),
        name: input.name,
        keyHash: input.keyHash,
        prefix: input.prefix,
        userId: input.userId,
        lastUsedAt: null,
        createdAt: clock.now(),
        expiresAt: input.expiresAt ?? null,
      };
      state.apiKeys.set(entity.id, entity);
      return { ...entity };
    },
    async listByUser(userId) {
      return Array.from(state.apiKeys.values())
        .filter((k) => k.userId === userId)
        .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
        .map((k) => ({ ...k }));
    },
    async findByIdAndUser(id, userId) {
      const key = state.apiKeys.get(id);
      if (!key || key.userId !== userId) return null;
      return { ...key };
    },
    async findByKeyHashWithUser(keyHash) {
      for (const key of state.apiKeys.values()) {
        if (key.keyHash === keyHash) {
          return { ...key, user: toApiKeyUser(key.userId) };
        }
      }
      return null;
    },
    async deleteById(id) {
      state.apiKeys.delete(id);
    },
  };

  const projectGraph: ProjectGraphReadPort = {
    async loadSnapshot(projectId) {
      const docs = Array.from(state.documents.values())
        .filter((d) => d.projectId === projectId && d.deletedAt === null)
        .map((d) => ({ id: d.id, name: d.name }));
      const links = state.documentLinks
        .filter((l) => l.projectId === projectId)
        .map((l) => ({ sourceId: l.sourceId, targetId: l.targetId }));
      return {
        ...state.graphSnapshot,
        documents: docs.length > 0 ? docs : state.graphSnapshot.documents,
        documentLinks: links.length > 0 ? links : state.graphSnapshot.documentLinks,
      };
    },
  };

  const toFokeraWithoutContent = (f: FokeraEntity): FokeraEntity => {
    const copy: FokeraEntity = {
      id: f.id,
      thoughtsBoardId: f.thoughtsBoardId,
      elementId: f.elementId,
      name: f.name,
      positionX: f.positionX,
      positionY: f.positionY,
      width: f.width,
      height: f.height,
      color: f.color,
      thoughtBubbleId: f.thoughtBubbleId,
      createdAt: f.createdAt,
      updatedAt: f.updatedAt,
    };
    return copy;
  };

  const thoughtsBoards: ThoughtsBoardRepository = {
    async findById(id) {
      const board = state.thoughtsBoards.get(id);
      return board ? { ...board } : null;
    },
    async findByIds(targetIds) {
      return targetIds
        .map((id) => state.thoughtsBoards.get(id))
        .filter((b): b is ThoughtsBoardEntity => b !== undefined)
        .map((b) => ({ ...b }));
    },
    async findByProjectId(projectId) {
      for (const board of state.thoughtsBoards.values()) {
        if (board.projectId === projectId) return { ...board };
      }
      return null;
    },
    async findPersonalByUserId(userId) {
      for (const board of state.thoughtsBoards.values()) {
        if (board.userId === userId && board.type === 'PERSONAL') {
          return { ...board };
        }
      }
      return null;
    },
    async findByShareToken(shareToken) {
      for (const board of state.thoughtsBoards.values()) {
        if (board.shareToken === shareToken && board.isPublic) {
          return { ...board };
        }
      }
      return null;
    },
    async create(input: CreateThoughtsBoardRecordInput) {
      const entity: ThoughtsBoardEntity = {
        id: input.id ?? ids.cuid(),
        type: input.type,
        projectId: input.projectId ?? null,
        userId: input.userId ?? null,
        isPublic: input.isPublic ?? false,
        shareToken: input.shareToken ?? null,
        strings: input.strings ?? [],
        seq: input.seq ?? 0,
        engineVersion: input.engineVersion ?? 1,
        updatedAt: clock.now(),
      };
      state.thoughtsBoards.set(entity.id, entity);
      return { ...entity };
    },
    async update(id, patch: UpdateThoughtsBoardRecordInput) {
      const existing = state.thoughtsBoards.get(id);
      if (!existing) throw new Error(`ThoughtsBoard ${id} not found`);
      const next: ThoughtsBoardEntity = {
        ...existing,
        isPublic: patch.isPublic !== undefined ? patch.isPublic : existing.isPublic,
        shareToken: patch.shareToken !== undefined ? patch.shareToken : existing.shareToken,
        strings: patch.strings !== undefined ? patch.strings : existing.strings,
        seq: patch.seq !== undefined ? patch.seq : existing.seq,
        engineVersion:
          patch.engineVersion !== undefined ? patch.engineVersion : existing.engineVersion,
        updatedAt: clock.now(),
      };
      state.thoughtsBoards.set(id, next);
      return { ...next };
    },
  };

  const makeBoardElement = (input: CreateBoardElementRecordInput): BoardElementEntity => {
    const now = clock.now();
    return {
      id: input.id ?? ids.cuid(),
      thoughtsBoardId: input.thoughtsBoardId,
      type: input.type,
      parentId: input.parentId ?? null,
      index: input.index,
      data: { ...input.data },
      version: input.version,
      versionNonce: input.versionNonce,
      seq: input.seq,
      isDeleted: input.isDeleted,
      createdById: input.createdById ?? null,
      createdAt: now,
      updatedAt: now,
    };
  };

  const boardElements: BoardElementRepository = {
    async listByBoard(thoughtsBoardId) {
      return Array.from(state.boardElements.values())
        .filter((el) => el.thoughtsBoardId === thoughtsBoardId)
        .map((el) => ({ ...el }));
    },
    async create(input: CreateBoardElementRecordInput) {
      const entity = makeBoardElement(input);
      state.boardElements.set(entity.id, entity);
      return { ...entity };
    },
    async createMany(inputs: CreateBoardElementRecordInput[]) {
      return inputs.map((input) => {
        const entity = makeBoardElement(input);
        state.boardElements.set(entity.id, entity);
        return { ...entity };
      });
    },
    async update(id, patch: UpdateBoardElementRecordInput) {
      const existing = state.boardElements.get(id);
      if (!existing) throw new Error(`BoardElement ${id} not found`);
      const next: BoardElementEntity = {
        ...existing,
        type: patch.type !== undefined ? patch.type : existing.type,
        parentId: patch.parentId !== undefined ? patch.parentId : existing.parentId,
        index: patch.index !== undefined ? patch.index : existing.index,
        data: patch.data !== undefined ? { ...patch.data } : existing.data,
        version: patch.version !== undefined ? patch.version : existing.version,
        versionNonce:
          patch.versionNonce !== undefined ? patch.versionNonce : existing.versionNonce,
        seq: patch.seq !== undefined ? patch.seq : existing.seq,
        isDeleted: patch.isDeleted !== undefined ? patch.isDeleted : existing.isDeleted,
        updatedAt: clock.now(),
      };
      state.boardElements.set(id, next);
      return { ...next };
    },
    async deleteById(id) {
      state.boardElements.delete(id);
    },
    async deleteByBoard(thoughtsBoardId) {
      let count = 0;
      for (const [id, el] of state.boardElements.entries()) {
        if (el.thoughtsBoardId === thoughtsBoardId) {
          state.boardElements.delete(id);
          count++;
        }
      }
      return count;
    },
  };

  const makeFokera = (input: CreateFokeraRecordInput): FokeraEntity => {
    const now = clock.now();
    return {
      id: input.id ?? ids.cuid(),
      thoughtsBoardId: input.thoughtsBoardId,
      elementId: input.elementId ?? null,
      name: input.name ?? null,
      content: input.content,
      positionX: input.positionX,
      positionY: input.positionY,
      width: input.width ?? 400,
      height: input.height ?? 300,
      color: input.color ?? null,
      thoughtBubbleId: input.thoughtBubbleId ?? null,
      createdAt: now,
      updatedAt: now,
    };
  };

  const fokeras: FokeraRepository = {
    async findById(id) {
      const row = state.fokeras.get(id);
      return row ? { ...row } : null;
    },
    async findByIds(targetIds) {
      const idSet = new Set(targetIds);
      return Array.from(state.fokeras.values())
        .filter((f) => idSet.has(f.id))
        .map((f) => ({ ...f }));
    },
    async findByElementId(elementId) {
      for (const row of state.fokeras.values()) {
        if (row.elementId === elementId) return { ...row };
      }
      return null;
    },
    async findByElementIds(elementIds) {
      const idSet = new Set(elementIds);
      return Array.from(state.fokeras.values())
        .filter((f) => f.elementId !== null && idSet.has(f.elementId))
        .map((f) => ({ ...f }));
    },
    async listByBoard(thoughtsBoardId) {
      return Array.from(state.fokeras.values())
        .filter((f) => f.thoughtsBoardId === thoughtsBoardId)
        .map((f) => ({ ...f }));
    },
    async listByWorkspace(params: ListFokerasByWorkspaceParams) {
      const rows = Array.from(state.fokeras.values()).filter((f) => {
        const board = state.thoughtsBoards.get(f.thoughtsBoardId);
        if (!board?.projectId) return false;
        const proj = state.projects.get(board.projectId);
        if (!proj || proj.organizationId !== params.organizationId) return false;
        if (params.projectId && board.projectId !== params.projectId) return false;
        return true;
      });
      rows.sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime());
      return rows.map((f) => (params.includeContent ? { ...f } : toFokeraWithoutContent(f)));
    },
    async create(input: CreateFokeraRecordInput) {
      const entity = makeFokera(input);
      state.fokeras.set(entity.id, entity);
      return { ...entity };
    },
    async createMany(inputs: CreateFokeraRecordInput[]) {
      return inputs.map((input) => {
        const entity = makeFokera(input);
        state.fokeras.set(entity.id, entity);
        return { ...entity };
      });
    },
    async update(id, patch: UpdateFokeraRecordInput) {
      const existing = state.fokeras.get(id);
      if (!existing) throw new Error(`Fokera ${id} not found`);
      const next: FokeraEntity = {
        ...existing,
        elementId: patch.elementId !== undefined ? patch.elementId : existing.elementId,
        name: patch.name !== undefined ? patch.name : existing.name,
        content: patch.content !== undefined ? patch.content : existing.content,
        positionX: patch.positionX !== undefined ? patch.positionX : existing.positionX,
        positionY: patch.positionY !== undefined ? patch.positionY : existing.positionY,
        width: patch.width !== undefined ? patch.width : existing.width,
        height: patch.height !== undefined ? patch.height : existing.height,
        color: patch.color !== undefined ? patch.color : existing.color,
        thoughtBubbleId:
          patch.thoughtBubbleId !== undefined
            ? patch.thoughtBubbleId
            : existing.thoughtBubbleId,
        updatedAt: clock.now(),
      };
      state.fokeras.set(id, next);
      return { ...next };
    },
    async clearBubbleReference(bubbleIds) {
      const idSet = new Set(bubbleIds);
      let count = 0;
      for (const [id, row] of state.fokeras.entries()) {
        if (row.thoughtBubbleId !== null && idSet.has(row.thoughtBubbleId)) {
          state.fokeras.set(id, { ...row, thoughtBubbleId: null, updatedAt: clock.now() });
          count++;
        }
      }
      return count;
    },
    async deleteById(id) {
      state.fokeras.delete(id);
    },
    async deleteByIds(targetIds) {
      let count = 0;
      for (const id of targetIds) {
        if (state.fokeras.delete(id)) count++;
      }
      return count;
    },
    async deleteByElementId(elementId) {
      for (const [id, row] of state.fokeras.entries()) {
        if (row.elementId === elementId) {
          state.fokeras.delete(id);
          return;
        }
      }
    },
    async deleteByBoard(thoughtsBoardId) {
      let count = 0;
      for (const [id, row] of state.fokeras.entries()) {
        if (row.thoughtsBoardId === thoughtsBoardId) {
          state.fokeras.delete(id);
          count++;
        }
      }
      return count;
    },
    async deleteByBubbleIds(bubbleIds) {
      const idSet = new Set(bubbleIds);
      let count = 0;
      for (const [id, row] of state.fokeras.entries()) {
        if (row.thoughtBubbleId !== null && idSet.has(row.thoughtBubbleId)) {
          state.fokeras.delete(id);
          count++;
        }
      }
      return count;
    },
  };

  const makeThoughtBubble = (input: CreateThoughtBubbleRecordInput): ThoughtBubbleEntity => {
    const now = clock.now();
    return {
      id: input.id ?? ids.cuid(),
      thoughtsBoardId: input.thoughtsBoardId,
      label: input.label ?? null,
      color: input.color ?? null,
      positionX: input.positionX,
      positionY: input.positionY,
      width: input.width ?? 600,
      height: input.height ?? 500,
      thoughtBubbleId: input.thoughtBubbleId ?? null,
      createdAt: now,
      updatedAt: now,
    };
  };

  const thoughtBubbles: ThoughtBubbleRepository = {
    async findById(id) {
      const row = state.thoughtBubbles.get(id);
      return row ? { ...row } : null;
    },
    async findByIds(targetIds) {
      const idSet = new Set(targetIds);
      return Array.from(state.thoughtBubbles.values())
        .filter((b) => idSet.has(b.id))
        .map((b) => ({ ...b }));
    },
    async listByBoard(thoughtsBoardId) {
      return Array.from(state.thoughtBubbles.values())
        .filter((b) => b.thoughtsBoardId === thoughtsBoardId)
        .map((b) => ({ ...b }));
    },
    async create(input: CreateThoughtBubbleRecordInput) {
      const entity = makeThoughtBubble(input);
      state.thoughtBubbles.set(entity.id, entity);
      return { ...entity };
    },
    async createMany(inputs: CreateThoughtBubbleRecordInput[]) {
      return inputs.map((input) => {
        const entity = makeThoughtBubble(input);
        state.thoughtBubbles.set(entity.id, entity);
        return { ...entity };
      });
    },
    async update(id, patch: UpdateThoughtBubbleRecordInput) {
      const existing = state.thoughtBubbles.get(id);
      if (!existing) throw new Error(`ThoughtBubble ${id} not found`);
      const next: ThoughtBubbleEntity = {
        ...existing,
        label: patch.label !== undefined ? patch.label : existing.label,
        color: patch.color !== undefined ? patch.color : existing.color,
        positionX: patch.positionX !== undefined ? patch.positionX : existing.positionX,
        positionY: patch.positionY !== undefined ? patch.positionY : existing.positionY,
        width: patch.width !== undefined ? patch.width : existing.width,
        height: patch.height !== undefined ? patch.height : existing.height,
        thoughtBubbleId:
          patch.thoughtBubbleId !== undefined
            ? patch.thoughtBubbleId
            : existing.thoughtBubbleId,
        updatedAt: clock.now(),
      };
      state.thoughtBubbles.set(id, next);
      return { ...next };
    },
    async clearParentReference(parentIds) {
      const idSet = new Set(parentIds);
      let count = 0;
      for (const [id, row] of state.thoughtBubbles.entries()) {
        if (row.thoughtBubbleId !== null && idSet.has(row.thoughtBubbleId)) {
          state.thoughtBubbles.set(id, {
            ...row,
            thoughtBubbleId: null,
            updatedAt: clock.now(),
          });
          count++;
        }
      }
      return count;
    },
    async deleteById(id) {
      state.thoughtBubbles.delete(id);
    },
    async deleteByIds(targetIds) {
      let count = 0;
      for (const id of targetIds) {
        if (state.thoughtBubbles.delete(id)) count++;
      }
      return count;
    },
    async deleteByBoard(thoughtsBoardId) {
      let count = 0;
      for (const [id, row] of state.thoughtBubbles.entries()) {
        if (row.thoughtsBoardId === thoughtsBoardId) {
          state.thoughtBubbles.delete(id);
          count++;
        }
      }
      return count;
    },
  };

  const deleteByTicketId = <T extends { ticketId: string }>(
    table: Map<string, T>,
    ticketId: string,
  ): void => {
    for (const [id, row] of table.entries()) {
      if (row.ticketId === ticketId) {
        table.delete(id);
      }
    }
  };

  const cascadeDeleteTicket = (ticketId: string): boolean => {
    const deleted = state.kanbanTickets.delete(ticketId);
    if (!deleted) return false;
    deleteByTicketId(state.ticketAssignees, ticketId);
    deleteByTicketId(state.ticketAttachments, ticketId);
    deleteByTicketId(state.ticketComments, ticketId);
    deleteByTicketId(state.ticketDocumentLinks, ticketId);
    deleteByTicketId(state.ticketFokeraLinks, ticketId);
    deleteByTicketId(state.ticketWatchers, ticketId);
    return true;
  };

  const matchesRange = (
    pos: number,
    range: { gt?: number; gte?: number; lt?: number; lte?: number },
  ): boolean => {
    if (range.gt !== undefined && !(pos > range.gt)) return false;
    if (range.gte !== undefined && !(pos >= range.gte)) return false;
    if (range.lt !== undefined && !(pos < range.lt)) return false;
    if (range.lte !== undefined && !(pos <= range.lte)) return false;
    return true;
  };

  const kanbanColumns: KanbanColumnRepository = {
    async findById(id) {
      const col = state.kanbanColumns.get(id);
      return col ? { ...col } : null;
    },
    async listByProject(projectId) {
      return Array.from(state.kanbanColumns.values())
        .filter((col) => col.projectId === projectId)
        .sort((a, b) => a.position - b.position)
        .map((col) => ({ ...col }));
    },
    async listAll() {
      return Array.from(state.kanbanColumns.values()).map((col) => ({ ...col }));
    },
    async getMaxPosition(projectId) {
      let max: number | null = null;
      for (const col of state.kanbanColumns.values()) {
        if (col.projectId === projectId && (max === null || col.position > max)) {
          max = col.position;
        }
      }
      return max;
    },
    async create(input: CreateKanbanColumnInput) {
      const now = clock.now();
      const entity: KanbanColumnEntity = {
        id: input.id ?? ids.cuid(),
        name: input.name,
        projectId: input.projectId,
        position: input.position,
        color: input.color ?? null,
        createdAt: now,
        updatedAt: now,
      };
      state.kanbanColumns.set(entity.id, entity);
      return { ...entity };
    },
    async update(id, data: UpdateKanbanColumnInput) {
      const existing = state.kanbanColumns.get(id);
      if (!existing) throw new Error(`KanbanColumn ${id} not found`);
      const next: KanbanColumnEntity = {
        ...existing,
        name: data.name !== undefined ? data.name : existing.name,
        color: data.color !== undefined ? data.color : existing.color,
        position: data.position !== undefined ? data.position : existing.position,
        updatedAt: clock.now(),
      };
      state.kanbanColumns.set(id, next);
      return { ...next };
    },
    async shiftPositions(projectId, range, delta) {
      const now = clock.now();
      for (const [id, col] of state.kanbanColumns.entries()) {
        if (col.projectId === projectId && matchesRange(col.position, range)) {
          state.kanbanColumns.set(id, {
            ...col,
            position: col.position + delta,
            updatedAt: now,
          });
        }
      }
    },
    async delete(id) {
      const existing = state.kanbanColumns.get(id);
      if (!existing) return false;
      state.kanbanColumns.delete(id);
      const dependentIds = Array.from(state.kanbanTickets.values())
        .filter((t) => t.status === id && t.projectId === existing.projectId)
        .map((t) => t.id);
      for (const ticketId of dependentIds) {
        cascadeDeleteTicket(ticketId);
      }
      return true;
    },
  };

  const countByTicketId = <T extends { ticketId: string }>(
    table: Map<string, T>,
    ticketId: string,
  ): number => {
    let count = 0;
    for (const row of table.values()) {
      if (row.ticketId === ticketId) count++;
    }
    return count;
  };

  const hydrateAssigneesForTicket = (ticketId: string): TicketAssigneeWithUser[] => {
    const result: TicketAssigneeWithUser[] = [];
    for (const row of state.ticketAssignees.values()) {
      if (row.ticketId !== ticketId) continue;
      const user = state.users.get(row.userId);
      if (user) {
        result.push({ ...row, user: { ...user } });
      }
    }
    return result;
  };

  const kanbanTickets: KanbanTicketRepository = {
    async findById(id) {
      const ticket = state.kanbanTickets.get(id);
      return ticket ? { ...ticket } : null;
    },
    async findByIdHydrated(id) {
      const ticket = state.kanbanTickets.get(id);
      if (!ticket) return null;
      const author = state.users.get(ticket.authorId);
      const assignees = hydrateAssigneesForTicket(id);
      const comments: TicketCommentWithAuthor[] = Array.from(
        state.ticketComments.values(),
      )
        .filter((c) => c.ticketId === id)
        .sort((a, b) => a.createdAt.getTime() - b.createdAt.getTime())
        .map((c) => {
          const commentAuthor = state.users.get(c.authorId);
          return commentAuthor ? { ...c, author: { ...commentAuthor } } : null;
        })
        .filter((c): c is TicketCommentWithAuthor => c !== null);
      const attachments: TicketAttachmentWithUpload[] = Array.from(
        state.ticketAttachments.values(),
      )
        .filter((a) => a.ticketId === id)
        .map((a) => {
          const upload = state.uploads.get(a.uploadId);
          return upload && upload.deletedAt === null
            ? { ...a, upload: { ...upload } }
            : null;
        })
        .filter((a): a is TicketAttachmentWithUpload => a !== null);
      const documentLinks: TicketDocumentLinkWithDocument[] = Array.from(
        state.ticketDocumentLinks.values(),
      )
        .filter((l) => l.ticketId === id)
        .map((l) => {
          const doc = state.documents.get(l.documentId);
          return doc ? { ...l, document: { ...doc } } : null;
        })
        .filter((l): l is TicketDocumentLinkWithDocument => l !== null);
      const fokeraLinks: TicketFokeraLinkWithFokera[] = Array.from(
        state.ticketFokeraLinks.values(),
      )
        .filter((l) => l.ticketId === id)
        .map((l) => {
          const fokera = state.fokeras.get(l.fokeraId);
          return fokera ? { ...l, fokera: { ...fokera } } : null;
        })
        .filter((l): l is TicketFokeraLinkWithFokera => l !== null);
      const watchers: TicketWatcherWithUser[] = Array.from(
        state.ticketWatchers.values(),
      )
        .filter((w) => w.ticketId === id)
        .map((w) => {
          const user = state.users.get(w.userId);
          return user ? { ...w, user: { ...user } } : null;
        })
        .filter((w): w is TicketWatcherWithUser => w !== null);

      return {
        ...ticket,
        ...(author ? { author: { ...author } } : {}),
        assignees,
        comments,
        attachments,
        documentLinks,
        fokeraLinks,
        watchers,
      };
    },
    async listByProject(projectId, options?: ListProjectTicketsOptions) {
      const rows = Array.from(state.kanbanTickets.values())
        .filter((t) => t.projectId === projectId)
        .sort((a, b) => a.position - b.position);
      return rows.map((t): KanbanTicketListItem => {
        const item: KanbanTicketListItem = {
          ...t,
          description: options?.includeDescription === false ? null : t.description,
        };
        if (options?.includeAuthor) {
          const author = state.users.get(t.authorId);
          if (author) item.author = { ...author };
        }
        if (options?.includeAssignees) {
          item.assignees = hydrateAssigneesForTicket(t.id);
        }
        if (options?.includeCounts) {
          let activeAttachments = 0;
          for (const att of state.ticketAttachments.values()) {
            if (att.ticketId !== t.id) continue;
            const upload = state.uploads.get(att.uploadId);
            if (upload && upload.deletedAt === null) {
              activeAttachments += 1;
            }
          }
          item._count = {
            comments: countByTicketId(state.ticketComments, t.id),
            attachments: activeAttachments,
          };
        }
        return item;
      });
    },
    async listCompletedCandidates(completedColumnIds, statusPrefix = 'col_cmp_') {
      const idSet = new Set(completedColumnIds);
      return Array.from(state.kanbanTickets.values())
        .filter(
          (t) => idSet.has(t.status) || t.status.startsWith(statusPrefix),
        )
        .map((t) => ({ ...t }));
    },
    async getMaxPosition(projectId, status) {
      let max: number | null = null;
      for (const t of state.kanbanTickets.values()) {
        if (
          t.projectId === projectId &&
          t.status === status &&
          (max === null || t.position > max)
        ) {
          max = t.position;
        }
      }
      return max;
    },
    async create(input: CreateKanbanTicketRecordInput) {
      const now = clock.now();
      const entity: KanbanTicketEntity = {
        id: input.id ?? ids.cuid(),
        title: input.title,
        description: input.description ?? null,
        priority: input.priority ?? TicketPriority.MEDIUM,
        position: input.position,
        projectId: input.projectId,
        authorId: input.authorId,
        status: input.status,
        dueDate: input.dueDate ?? null,
        completedAt: input.completedAt ?? null,
        createdAt: now,
        updatedAt: now,
      };
      state.kanbanTickets.set(entity.id, entity);
      return { ...entity };
    },
    async update(id, data: UpdateKanbanTicketRecordInput) {
      const existing = state.kanbanTickets.get(id);
      if (!existing) throw new Error(`KanbanTicket ${id} not found`);
      const next: KanbanTicketEntity = {
        ...existing,
        title: data.title !== undefined ? data.title : existing.title,
        description:
          data.description !== undefined ? data.description : existing.description,
        priority: data.priority !== undefined ? data.priority : existing.priority,
        position: data.position !== undefined ? data.position : existing.position,
        status: data.status !== undefined ? data.status : existing.status,
        dueDate: data.dueDate !== undefined ? data.dueDate : existing.dueDate,
        completedAt:
          data.completedAt !== undefined ? data.completedAt : existing.completedAt,
        updatedAt: clock.now(),
      };
      state.kanbanTickets.set(id, next);
      return { ...next };
    },
    async delete(id) {
      return cascadeDeleteTicket(id);
    },
    async deleteMany(targetIds) {
      if (targetIds.length === 0) return 0;
      let count = 0;
      for (const id of targetIds) {
        if (cascadeDeleteTicket(id)) count++;
      }
      return count;
    },
    async deleteByProjectAndStatuses(projectId, statuses) {
      if (statuses.length === 0) return 0;
      const statusSet = new Set(statuses);
      const matchingIds = Array.from(state.kanbanTickets.values())
        .filter((t) => t.projectId === projectId && statusSet.has(t.status))
        .map((t) => t.id);
      let count = 0;
      for (const id of matchingIds) {
        if (cascadeDeleteTicket(id)) count++;
      }
      return count;
    },
  };

  const ticketCollaboration: TicketCollaborationRepository = {
    async replaceAssignees(ticketId, userIds) {
      deleteByTicketId(state.ticketAssignees, ticketId);
      const uniqueIds = Array.from(new Set(userIds));
      return uniqueIds.map((userId) => {
        const entity: TicketAssigneeEntity = {
          id: ids.cuid(),
          ticketId,
          userId,
        };
        state.ticketAssignees.set(entity.id, entity);
        return { ...entity };
      });
    },
    async findAssigneesByTicketIds(ticketIds) {
      if (ticketIds.length === 0) return [];
      const idSet = new Set(ticketIds);
      const result: TicketAssigneeWithUser[] = [];
      for (const row of state.ticketAssignees.values()) {
        if (!idSet.has(row.ticketId)) continue;
        const user = state.users.get(row.userId);
        if (user) {
          result.push({ ...row, user: { ...user } });
        }
      }
      return result;
    },
    async findWatcherUserIds(ticketId) {
      return Array.from(state.ticketWatchers.values())
        .filter((w) => w.ticketId === ticketId)
        .map((w) => w.userId);
    },
    async toggleWatcher(ticketId, userId) {
      for (const [id, row] of state.ticketWatchers.entries()) {
        if (row.ticketId === ticketId && row.userId === userId) {
          state.ticketWatchers.delete(id);
          return { added: false };
        }
      }
      const entity: TicketWatcherEntity = {
        id: ids.cuid(),
        ticketId,
        userId,
      };
      state.ticketWatchers.set(entity.id, entity);
      return { added: true };
    },
    async addComment(input: CreateTicketCommentRecordInput) {
      const now = clock.now();
      const entity: TicketCommentEntity = {
        id: input.id ?? ids.cuid(),
        ticketId: input.ticketId,
        authorId: input.authorId,
        content: input.content,
        createdAt: now,
        updatedAt: now,
      };
      state.ticketComments.set(entity.id, entity);
      const author = state.users.get(input.authorId);
      if (!author) throw new Error(`User ${input.authorId} not found`);
      return { ...entity, author: { ...author } };
    },
    async findCommentById(id) {
      const row = state.ticketComments.get(id);
      return row ? { ...row } : null;
    },
    async deleteComment(id) {
      return state.ticketComments.delete(id);
    },
  };

  const deleteByPair = <T extends { ticketId: string }>(
    table: Map<string, T>,
    ticketId: string,
    predicate: (row: T) => boolean,
  ): boolean => {
    for (const [id, row] of table.entries()) {
      if (row.ticketId === ticketId && predicate(row)) {
        table.delete(id);
        return true;
      }
    }
    return false;
  };

  const ticketLinks: TicketLinksRepository = {
    async addAttachment(ticketId, uploadId) {
      const entity: TicketAttachmentEntity = {
        id: ids.cuid(),
        ticketId,
        uploadId,
      };
      state.ticketAttachments.set(entity.id, entity);
      return { ...entity };
    },
    async removeAttachment(ticketId, uploadId) {
      return deleteByPair(
        state.ticketAttachments,
        ticketId,
        (row) => row.uploadId === uploadId,
      );
    },
    async linkDocument(ticketId, documentId) {
      const entity: TicketDocumentLinkEntity = {
        id: ids.cuid(),
        ticketId,
        documentId,
      };
      state.ticketDocumentLinks.set(entity.id, entity);
      return { ...entity };
    },
    async unlinkDocument(ticketId, documentId) {
      return deleteByPair(
        state.ticketDocumentLinks,
        ticketId,
        (row) => row.documentId === documentId,
      );
    },
    async linkFokera(ticketId, fokeraId) {
      const entity: TicketFokeraLinkEntity = {
        id: ids.cuid(),
        ticketId,
        fokeraId,
      };
      state.ticketFokeraLinks.set(entity.id, entity);
      return { ...entity };
    },
    async unlinkFokera(ticketId, fokeraId) {
      return deleteByPair(
        state.ticketFokeraLinks,
        ticketId,
        (row) => row.fokeraId === fokeraId,
      );
    },
  };

  return {
    uploads,
    bookmarks,
    documents,
    projects,
    folders,
    memberships,
    organizations,
    users,
    apiKeys,
    projectGraph,
    thoughtsBoards,
    boardElements,
    fokeras,
    thoughtBubbles,
    kanbanColumns,
    kanbanTickets,
    ticketCollaboration,
    ticketLinks,
    notifications: createInMemoryNotificationRepository(state, clock, ids),
    workspaceSearch: createInMemoryWorkspaceSearchPort(state),
    entityBatch: createInMemoryEntityBatchPort(state),
    sync: createInMemorySyncRepository(state, clock, ids),
    pluginRecords: createInMemoryPluginRecordRepository(state, clock, ids),
  };
}

export function createInMemoryAdapters(
  initialTime: Date = new Date('2026-01-01T00:00:00.000Z'),
): {
  state: InMemoryDbState;
  adapters: LogyxKernelAdapters;
  advanceTime(ms: number): void;
  seedSession(session: InMemorySessionRecord): void;
} {
  const state = createInMemoryDbState();
  let currentMs = initialTime.getTime();
  let uuidCounter = 0;

  const clock: ClockPort = { now: () => new Date(currentMs) };
  const ids: IdGeneratorPort = {
    cuid: () => createId(),
    uuid: () => `00000000-0000-4000-8000-${String(++uuidCounter).padStart(12, '0')}`,
  };
  const logger: LoggerPort = {
    debug: () => undefined,
    info: () => undefined,
    warn: () => undefined,
    error: () => undefined,
  };
  const repos = createInMemoryRepos(state, clock, ids);
  const unitOfWork: UnitOfWork = {
    async run(work) {
      const backup = cloneState(state);
      try {
        return await work(repos);
      } catch (error) {
        restoreState(state, backup);
        throw error;
      }
    },
  };
  const blobs: BlobStoragePort = {
    async createSignedUpload(bucket, key) {
      return { uploadUrl: `https://fake.storage/${bucket}/${key}?signed=1`, token: `tok-${key}` };
    },
    async putObject(bucket, key, data, contentType) {
      state.blobs.set(`${bucket}:${key}`, { data, contentType });
    },
    async downloadObject(bucket, key) {
      const entry = state.blobs.get(`${bucket}:${key}`);
      if (!entry) throw new Error('Object not found');
      return entry.data;
    },
    async deleteObjects(bucket, keys) {
      for (const key of keys) state.blobs.delete(`${bucket}:${key}`);
    },
    getPublicUrl(bucket, key) {
      return `https://cdn.fake.storage/${bucket}/${key}`;
    },
  };
  const mail: MailPort = {
    async sendVerificationEmail(to, url) {
      state.sentMails.push({ to, subject: 'Verify email', html: url });
    },
    async sendPasswordResetEmail(to, url) {
      state.sentMails.push({ to, subject: 'Reset password', html: url });
    },
    async sendMail(message) {
      state.sentMails.push(message);
    },
  };
  const listeners = new Map<string, Set<EventHandler<unknown>>>();
  const events: EventBusPort = {
    async publish(topic, payload) {
      state.publishedEvents.push({ topic, payload });
      const set = listeners.get(topic);
      if (set) {
        for (const handler of set) await handler(payload);
      }
    },
    subscribe(topic, handler) {
      const set = listeners.get(topic) ?? new Set();
      set.add(handler as EventHandler<unknown>);
      listeners.set(topic, set);
      return () => {
        set.delete(handler as EventHandler<unknown>);
      };
    },
    asyncIterator<T>(topic: string): AsyncIterableIterator<T> {
      void topic;
      return {
        async next() {
          return { value: undefined as unknown as T, done: true };
        },
        [Symbol.asyncIterator]() {
          return this;
        },
      };
    },
  };
  const docFormat: DocumentFormatPort = {
    async markdownToBlocks(markdown) {
      return [{ id: 'b1', type: 'paragraph', content: [{ type: 'text', text: markdown }] }];
    },
    async blocksToMarkdown(blocks) {
      return JSON.stringify(blocks);
    },
    extractDocumentMentions(blocks) {
      const idsFound = new Set<string>();
      for (const b of blocks) {
        const content = (b as { content?: unknown[] }).content;
        if (!Array.isArray(content)) continue;
        for (const item of content) {
          const mention = item as { type?: string; props?: { documentId?: string } };
          if (mention.type === 'documentMention' && mention.props?.documentId) {
            idsFound.add(mention.props.documentId);
          }
        }
      }
      return Array.from(idsFound);
    },
    extractImageUrls(blocks) {
      const urls = new Set<string>();
      if (!Array.isArray(blocks)) return [];
      for (const b of blocks) {
        const blk = b as { type?: string; props?: { url?: string } };
        if (blk.type === 'image' && typeof blk.props?.url === 'string') {
          urls.add(blk.props.url);
        }
      }
      return Array.from(urls);
    },
    sanitizeJson<T>(value: T): T {
      return JSON.parse(JSON.stringify(value)) as T;
    },
  };
  const crypto: CryptoPort = {
    async encryptJson(_scope, _scopeId, _field, value) {
      return value;
    },
    async decryptJson<T>(_scope: 'org' | 'user', _scopeId: string, _field: string, value: unknown) {
      return value as T;
    },
    async encryptText(_scope, _scopeId, _field, value) {
      return value;
    },
    async decryptText(_scope, _scopeId, _field, value) {
      return value;
    },
  };
  const storageKey = (scope: PluginStorageScope, key: string): string =>
    `${scope.workspaceId}:${scope.pluginId}:${scope.namespace}:${key}`;
  const storage: PluginStoragePort = {
    async get<T>(scope: PluginStorageScope, key: string) {
      return (state.pluginStorage.get(storageKey(scope, key)) as T | undefined) ?? null;
    },
    async set(scope, key, value) {
      state.pluginStorage.set(storageKey(scope, key), value);
    },
    async delete(scope, key) {
      state.pluginStorage.delete(storageKey(scope, key));
    },
    async list(scope, prefix = '') {
      const base = storageKey(scope, '');
      return Array.from(state.pluginStorage.keys())
        .filter((k) => k.startsWith(base + prefix))
        .map((k) => k.slice(base.length));
    },
  };
  const notifications: NotificationDispatchPort = {
    async dispatchToMembers(payload, recipientIds) {
      for (const recipientId of recipientIds) {
        state.notifications.push({ ...payload, recipientId });
      }
    },
    async hasNotification(query) {
      return state.notifications.some(
        (n) =>
          n.actorId === query.actorId &&
          n.type === query.type &&
          (!query.docId || n.docId === query.docId),
      );
    },
  };
  const outbox: OutboxPort = {
    async append(entry: OutboxAppendInput) {
      const rec: SyncOutboxEntry = {
        id: ids.cuid(),
        ...entry,
        status: 'pending',
        createdAt: clock.now(),
        syncedAt: null,
        error: null,
      };
      state.outbox.push(rec);
      return rec;
    },
    async listPending(workspaceId, limit = 100) {
      return state.outbox
        .filter((e) => e.workspaceId === workspaceId && e.status === 'pending')
        .slice(0, limit);
    },
    async markSynced(targetIds, syncedAt = clock.now()) {
      const idSet = new Set(targetIds);
      state.outbox = state.outbox.map((e) =>
        idSet.has(e.id) ? { ...e, status: 'synced', syncedAt, error: null } : e,
      );
    },
    async markFailed(targetIds, error) {
      const idSet = new Set(targetIds);
      state.outbox = state.outbox.map((e) =>
        idSet.has(e.id) ? { ...e, status: 'failed', error } : e,
      );
    },
    async countPending(workspaceId) {
      return state.outbox.filter(
        (e) => e.workspaceId === workspaceId && e.status === 'pending',
      ).length;
    },
  };

  return {
    state,
    adapters: {
      repos,
      unitOfWork,
      ids,
      clock,
      logger,
      blobs,
      mail,
      events,
      docFormat,
      crypto,
      storage,
      notifications,
      outbox,
      config: { appUrl: 'https://app.test.logyx' },
    },
    advanceTime(ms: number) {
      currentMs += ms;
    },
    seedSession(session: InMemorySessionRecord) {
      state.sessions.set(session.id, { ...session });
    },
  };
}
