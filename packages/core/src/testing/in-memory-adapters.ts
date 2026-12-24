import { createId } from '@paralleldrive/cuid2';
import type {
  BookmarkEntity,
  DocumentEntity,
  DocumentLinkEntity,
  DocumentOperationEntity,
  FolderSummary,
  MemberSummary,
  ProjectGraphSnapshot,
  ProjectSummary,
  SyncOutboxEntry,
  UploadContext,
  UploadEntity,
  UploadWithRelations,
  UserProfileSummary,
} from '../domain/entities.js';
import type {
  BlobStoragePort,
  BookmarkRepository,
  ClockPort,
  CoreRepositories,
  CreateBookmarkRecordInput,
  CreateDocumentOperationInput,
  CreateDocumentRecordInput,
  CreateUploadRecordInput,
  CryptoPort,
  DocumentFormatPort,
  DocumentRepository,
  EventBusPort,
  EventHandler,
  FolderReadPort,
  IdGeneratorPort,
  ListDocumentsParams,
  LoggerPort,
  MailMessage,
  MailPort,
  MembershipReadPort,
  NotificationDispatchPort,
  NotificationPayload,
  OutboxAppendInput,
  OutboxPort,
  PluginStoragePort,
  PluginStorageScope,
  ProjectGraphReadPort,
  ProjectReadPort,
  UnitOfWork,
  UpdateDocumentRecordInput,
  UpdateUploadRecordInput,
  UploadRepository,
  UserProfilePort,
} from '../ports/index.js';
import type { LogyxKernelAdapters } from '../kernel/types.js';

export interface InMemoryDbState {
  users: Map<string, UserProfileSummary>;
  members: Map<string, MemberSummary>;
  projects: Map<string, ProjectSummary>;
  folders: Map<string, FolderSummary>;
  documents: Map<string, DocumentEntity>;
  documentOperations: DocumentOperationEntity[];
  documentLinks: DocumentLinkEntity[];
  bookmarks: Map<string, BookmarkEntity>;
  uploads: Map<string, UploadEntity>;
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
    members: new Map(),
    projects: new Map(),
    folders: new Map(),
    documents: new Map(),
    documentOperations: [],
    documentLinks: [],
    bookmarks: new Map(),
    uploads: new Map(),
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

function cloneState(state: InMemoryDbState): InMemoryDbState {
  return {
    users: new Map(state.users),
    members: new Map(state.members),
    projects: new Map(state.projects),
    folders: new Map(state.folders),
    documents: new Map(Array.from(state.documents.entries()).map(([k, v]) => [k, { ...v }])),
    documentOperations: [...state.documentOperations],
    documentLinks: [...state.documentLinks],
    bookmarks: new Map(Array.from(state.bookmarks.entries()).map(([k, v]) => [k, { ...v }])),
    uploads: new Map(Array.from(state.uploads.entries()).map(([k, v]) => [k, { ...v }])),
    notifications: [...state.notifications],
    outbox: [...state.outbox],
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
  target.members = snapshot.members;
  target.projects = snapshot.projects;
  target.folders = snapshot.folders;
  target.documents = snapshot.documents;
  target.documentOperations = snapshot.documentOperations;
  target.documentLinks = snapshot.documentLinks;
  target.bookmarks = snapshot.bookmarks;
  target.uploads = snapshot.uploads;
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
    async findByIdWithRelations(id) {
      const row = state.uploads.get(id);
      return row ? toUploadWithRelations(row) : null;
    },
    async create(input: CreateUploadRecordInput) {
      const now = clock.now();
      const entity: UploadEntity = {
        id: ids.cuid(),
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
        id: ids.cuid(),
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
        id: ids.cuid(),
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

  const memberships: MembershipReadPort = {
    async findMember(organizationId, userId) {
      return state.members.get(`${organizationId}:${userId}`) ?? null;
    },
    async listMembers(organizationId) {
      return Array.from(state.members.values()).filter(
        (m) => m.organizationId === organizationId,
      );
    },
  };

  const projects: ProjectReadPort = {
    async findById(projectId) {
      return state.projects.get(projectId) ?? null;
    },
    async hardDelete(projectId) {
      state.projects.delete(projectId);
    },
    async deleteDeletedByAuthor(authorId) {
      let count = 0;
      for (const [id, proj] of state.projects.entries()) {
        if (proj.authorId === authorId && proj.deletedAt) {
          state.projects.delete(id);
          count++;
        }
      }
      return count;
    },
  };

  const folders: FolderReadPort = {
    async findById(folderId) {
      return state.folders.get(folderId) ?? null;
    },
    async hardDelete(folderId) {
      state.folders.delete(folderId);
    },
    async deleteDeletedByAuthor(authorId) {
      let count = 0;
      for (const [id, folder] of state.folders.entries()) {
        if (folder.authorId === authorId && folder.deletedAt) {
          state.folders.delete(id);
          count++;
        }
      }
      return count;
    },
  };

  const users: UserProfilePort = {
    async findById(userId) {
      return state.users.get(userId) ?? null;
    },
    async updateImage(userId, imageUrl) {
      const existing = state.users.get(userId);
      if (existing) state.users.set(userId, { ...existing, image: imageUrl });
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

  return { uploads, bookmarks, documents, projects, folders, memberships, users, projectGraph };
}

export function createInMemoryAdapters(
  initialTime: Date = new Date('2026-01-01T00:00:00.000Z'),
): { state: InMemoryDbState; adapters: LogyxKernelAdapters; advanceTime(ms: number): void } {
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
        idSet.has(e.id) ? { ...e, status: 'synced', syncedAt } : e,
      );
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
  };
}
