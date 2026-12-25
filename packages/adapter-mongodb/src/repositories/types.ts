import type {
  ApiKeyEntity,
  ApiKeyUserSummary,
  ApiKeyWithUser,
  BoardElementEntity,
  BoardType,
  BookmarkEntity,
  DocumentAuthorSummary,
  DocumentEntity,
  DocumentLinkEntity,
  DocumentOperationEntity,
  FokeraEntity,
  FolderEntity,
  FolderSummary,
  KanbanColumnEntity,
  KanbanTicketEntity,
  MemberSummary,
  MemberWithUser,
  NotificationEntity,
  NotificationWithActor,
  OperationType,
  OrganizationEntity,
  PluginRecordEntity,
  ProjectEntity,
  ProjectSummary,
  SyncChangeEntity,
  SyncCursorEntity,
  SyncMutationOperation,
  SyncOutboxEntry,
  ThoughtBubbleEntity,
  ThoughtsBoardEntity,
  TicketAssigneeEntity,
  TicketAttachmentEntity,
  TicketCommentEntity,
  TicketDocumentLinkEntity,
  TicketFokeraLinkEntity,
  TicketPriority,
  TicketWatcherEntity,
  UploadContext,
  UploadEntity,
  UploadType,
  UserEntity,
  UserProfileSummary,
} from '@logyx/core/domain';
import type { ClientSession, Db } from 'mongodb';
import { MONGO_COLLECTIONS } from '../migrations/indexes.js';

export interface UserDoc {
  _id: string;
  name: string | null;
  email: string;
  emailVerified: boolean;
  image: string | null;
  settings?: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ApiKeyDoc {
  _id: string;
  name: string;
  keyHash: string;
  prefix: string;
  userId: string;
  lastUsedAt: Date | null;
  createdAt: Date;
  expiresAt: Date | null;
}

export interface OrganizationDoc {
  _id: string;
  name: string;
  slug: string;
  logo?: string | null;
  metadata?: string | null;
  createdAt: Date;
}

export interface MemberDoc {
  _id: string;
  organizationId: string;
  userId: string;
  email: string | null;
  role: string | null;
  createdAt: Date;
}

export interface NotificationDoc {
  _id: string;
  userId: string;
  actorId: string;
  type: string;
  projectId: string | null;
  ticketId: string | null;
  docId: string | null;
  boardId: string | null;
  message: string;
  action: string;
  priority: string | null;
  metadata?: Record<string, unknown> | null;
  read: boolean;
  createdAt: Date;
  docName: string | null;
  ticketTitle: string | null;
}

export interface SessionDoc {
  _id: string;
  expiresAt: Date;
  token: string;
  createdAt: Date;
  updatedAt: Date;
  ipAddress?: string | null;
  userAgent?: string | null;
  userId: string;
  activeOrganizationId: string | null;
}

export interface ProjectDoc {
  _id: string;
  name: string;
  authorId: string;
  organizationId: string;
  position: number;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface FolderDoc {
  _id: string;
  name: string;
  authorId: string;
  projectId: string;
  parentId?: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface DocumentDoc {
  _id: string;
  sid: number;
  name: string;
  content?: unknown;
  rawContent?: string | null;
  authorId: string;
  projectId: string;
  folderId: string | null;
  isPublic: boolean;
  shareToken?: string | null;
  version: number;
  updatedBy: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface DocumentOperationDoc {
  _id: string;
  docId: string;
  blockId: string;
  userId: string;
  opType: OperationType;
  beforeData: unknown;
  afterData: unknown;
  createdAt: Date;
}

export interface DocumentLinkDoc {
  _id: string;
  sourceId: string;
  targetId: string;
  projectId: string;
  createdAt: Date;
}

export interface BookmarkDoc {
  _id: string;
  userId: string;
  documentId: string;
  projectId: string;
  createdAt: Date;
}

export interface UploadDoc {
  _id: string;
  key: string;
  url: string;
  filename: string;
  mimeType: string;
  size: number;
  type: UploadType;
  context: UploadContext;
  uploadedBy: string;
  documentId: string | null;
  projectId: string | null;
  folderId: string | null;
  createdAt: Date;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface ThoughtsBoardDoc {
  _id: string;
  type: BoardType;
  projectId?: string | null;
  userId?: string | null;
  isPublic: boolean;
  shareToken?: string | null;
  strings: unknown;
  seq: number;
  engineVersion: number;
  updatedAt: Date;
}

export interface BoardElementDoc {
  _id: string;
  thoughtsBoardId: string;
  type: string;
  parentId: string | null;
  index: string;
  data: Record<string, unknown>;
  version: number;
  versionNonce: number;
  seq: number;
  isDeleted: boolean;
  createdById: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface ThoughtBubbleDoc {
  _id: string;
  thoughtsBoardId: string;
  label: string | null;
  color: string | null;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  thoughtBubbleId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface FokeraDoc {
  _id: string;
  thoughtsBoardId: string;
  elementId?: string | null;
  name: string | null;
  content?: unknown;
  positionX: number;
  positionY: number;
  width: number;
  height: number;
  color: string | null;
  thoughtBubbleId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface KanbanColumnDoc {
  _id: string;
  name: string;
  projectId: string;
  position: number;
  color: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface KanbanTicketDoc {
  _id: string;
  title: string;
  description?: unknown | null;
  priority: TicketPriority;
  position: number;
  projectId: string;
  authorId: string;
  status: string;
  dueDate: Date | null;
  completedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface TicketAssigneeDoc {
  _id: string;
  ticketId: string;
  userId: string;
}

export interface TicketAttachmentDoc {
  _id: string;
  ticketId: string;
  uploadId: string;
}

export interface TicketCommentDoc {
  _id: string;
  content: string;
  ticketId: string;
  authorId: string;
  createdAt: Date;
  updatedAt: Date;
}

export interface TicketDocumentLinkDoc {
  _id: string;
  ticketId: string;
  documentId: string;
}

export interface TicketFokeraLinkDoc {
  _id: string;
  ticketId: string;
  fokeraId: string;
}

export interface TicketWatcherDoc {
  _id: string;
  ticketId: string;
  userId: string;
}

export interface PluginRecordDoc {
  workspaceId: string;
  pluginId: string;
  namespace: string;
  key: string;
  value: unknown;
  updatedAt: Date;
}

export interface PluginRecordEntityDoc {
  _id: string;
  workspaceId: string;
  pluginId: string;
  namespace: string;
  key: string;
  value: unknown;
  version: number;
  updatedAt: Date;
  deletedAt: Date | null;
}

export interface SyncCursorDoc {
  _id: string;
  workspaceId: string;
  deviceId: string;
  userId: string;
  lastSeq: number;
  lastPulledAt: Date;
  lastPushedAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface SyncChangeDoc {
  _id: string;
  workspaceId: string;
  seq: number;
  entityType: string;
  entityId: string;
  operation: SyncMutationOperation;
  payload: Record<string, unknown>;
  mutationId: string;
  deviceId: string | null;
  actorId: string;
  baseVersion: number | null;
  serverVersion: number;
  createdAt: Date;
}

export interface SyncOutboxDoc {
  _id: string;
  workspaceId: string;
  entityType: string;
  entityId: string;
  operation: 'upsert' | 'delete';
  payload: Record<string, unknown>;
  status: 'pending' | 'synced' | 'failed';
  createdAt: Date;
  syncedAt: Date | null;
  error: string | null;
}

export interface CounterDoc {
  _id: string;
  seq: number;
}

export interface SessionOption {
  session?: ClientSession;
}

export function sessionOptions(session?: ClientSession): SessionOption {
  return session ? { session } : {};
}

export function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function mapUserProfileSummary(doc: UserDoc): UserProfileSummary {
  return {
    id: doc._id,
    name: doc.name,
    email: doc.email,
    image: doc.image,
  };
}

export function mapUserEntity(doc: UserDoc): UserEntity {
  return {
    id: doc._id,
    name: doc.name ?? null,
    email: doc.email,
    emailVerified: doc.emailVerified,
    image: doc.image ?? null,
    settings: doc.settings ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function mapApiKeyEntity(doc: ApiKeyDoc): ApiKeyEntity {
  return {
    id: doc._id,
    name: doc.name,
    keyHash: doc.keyHash,
    prefix: doc.prefix,
    userId: doc.userId,
    lastUsedAt: doc.lastUsedAt ?? null,
    createdAt: doc.createdAt,
    expiresAt: doc.expiresAt ?? null,
  };
}

export function mapApiKeyUserSummary(doc: UserDoc): ApiKeyUserSummary {
  return {
    id: doc._id,
    email: doc.email,
    name: doc.name ?? null,
    image: doc.image ?? null,
    emailVerified: doc.emailVerified,
  };
}

export function mapApiKeyWithUser(
  doc: ApiKeyDoc,
  user: ApiKeyUserSummary | null = null,
): ApiKeyWithUser {
  return {
    ...mapApiKeyEntity(doc),
    user,
  };
}

export function mapOrganizationEntity(doc: OrganizationDoc): OrganizationEntity {
  return {
    id: doc._id,
    name: doc.name,
    slug: doc.slug,
    logo: doc.logo ?? null,
    metadata: doc.metadata ?? null,
    createdAt: doc.createdAt,
  };
}

export function mapAuthorSummary(doc: UserDoc): DocumentAuthorSummary {
  return mapUserProfileSummary(doc);
}

export function mapMemberSummary(doc: MemberDoc): MemberSummary {
  return {
    id: doc._id,
    organizationId: doc.organizationId,
    userId: doc.userId,
    role: doc.role,
  };
}

export function mapMemberWithUser(
  doc: MemberDoc,
  user: UserProfileSummary | null = null,
): MemberWithUser {
  return {
    id: doc._id,
    organizationId: doc.organizationId,
    userId: doc.userId,
    email: doc.email ?? null,
    role: doc.role ?? null,
    createdAt: doc.createdAt,
    user,
  };
}

export function mapNotificationEntity(doc: NotificationDoc): NotificationEntity {
  return {
    id: doc._id,
    userId: doc.userId,
    actorId: doc.actorId,
    type: doc.type,
    message: doc.message,
    action: doc.action,
    priority: doc.priority ?? null,
    projectId: doc.projectId ?? null,
    ticketId: doc.ticketId ?? null,
    ticketTitle: doc.ticketTitle ?? null,
    docId: doc.docId ?? null,
    docName: doc.docName ?? null,
    boardId: doc.boardId ?? null,
    metadata: doc.metadata ? { ...doc.metadata } : {},
    read: doc.read,
    createdAt: doc.createdAt,
  };
}

export function mapNotificationWithActor(
  doc: NotificationDoc,
  actorName: string,
): NotificationWithActor {
  return {
    ...mapNotificationEntity(doc),
    actorName,
  };
}

export function mapProjectSummary(doc: ProjectDoc): ProjectSummary {
  return {
    id: doc._id,
    organizationId: doc.organizationId,
    name: doc.name,
    authorId: doc.authorId,
    deletedAt: doc.deletedAt ?? null,
  };
}

export function mapProjectEntity(
  doc: ProjectDoc,
  author: UserProfileSummary | null = null,
): ProjectEntity {
  return {
    id: doc._id,
    name: doc.name,
    authorId: doc.authorId,
    organizationId: doc.organizationId,
    position: doc.position,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    deletedAt: doc.deletedAt ?? null,
    author,
  };
}

export function mapFolderSummary(
  doc: FolderDoc,
  project: ProjectSummary | null = null,
): FolderSummary {
  return {
    id: doc._id,
    projectId: doc.projectId,
    name: doc.name,
    authorId: doc.authorId,
    deletedAt: doc.deletedAt ?? null,
    project,
  };
}

export function mapFolderEntity(
  doc: FolderDoc,
  author: UserProfileSummary | null = null,
  project?: ProjectSummary | null,
): FolderEntity {
  return {
    id: doc._id,
    name: doc.name,
    authorId: doc.authorId,
    projectId: doc.projectId,
    parentId: doc.parentId ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    deletedAt: doc.deletedAt ?? null,
    author,
    ...(project !== undefined ? { project } : {}),
  };
}

export function mapDocumentDoc(
  doc: DocumentDoc,
  includeContent: boolean,
  author: DocumentAuthorSummary | null = null,
): DocumentEntity {
  const base: DocumentEntity = {
    id: doc._id,
    sid: doc.sid,
    name: doc.name,
    authorId: doc.authorId,
    projectId: doc.projectId,
    folderId: doc.folderId ?? null,
    isPublic: doc.isPublic,
    shareToken: doc.shareToken ?? null,
    version: doc.version,
    updatedBy: doc.updatedBy ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    deletedAt: doc.deletedAt ?? null,
    author,
  };
  if (includeContent) {
    base.content = doc.content ?? null;
    base.rawContent = doc.rawContent ?? null;
  }
  return base;
}

export function mapOperationDoc(doc: DocumentOperationDoc): DocumentOperationEntity {
  return {
    id: doc._id,
    docId: doc.docId,
    blockId: doc.blockId,
    userId: doc.userId,
    opType: doc.opType,
    beforeData: doc.beforeData ?? null,
    afterData: doc.afterData ?? null,
    createdAt: doc.createdAt,
  };
}

export function mapLinkDoc(doc: DocumentLinkDoc): DocumentLinkEntity {
  return {
    id: doc._id,
    sourceId: doc.sourceId,
    targetId: doc.targetId,
    projectId: doc.projectId,
    createdAt: doc.createdAt,
  };
}

export function mapBookmarkDoc(
  doc: BookmarkDoc,
  document: DocumentEntity | null = null,
): BookmarkEntity {
  return {
    id: doc._id,
    userId: doc.userId,
    documentId: doc.documentId,
    projectId: doc.projectId,
    createdAt: doc.createdAt,
    ...(document !== null ? { document } : {}),
  };
}

export function mapUploadDoc(doc: UploadDoc): UploadEntity {
  return {
    id: doc._id,
    key: doc.key,
    url: doc.url,
    filename: doc.filename,
    mimeType: doc.mimeType,
    size: doc.size,
    type: doc.type,
    context: doc.context,
    uploadedBy: doc.uploadedBy,
    documentId: doc.documentId ?? null,
    projectId: doc.projectId ?? null,
    folderId: doc.folderId ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
    deletedAt: doc.deletedAt ?? null,
  };
}

export function mapThoughtsBoardEntity(doc: ThoughtsBoardDoc): ThoughtsBoardEntity {
  return {
    id: doc._id,
    type: doc.type,
    projectId: doc.projectId ?? null,
    userId: doc.userId ?? null,
    isPublic: doc.isPublic,
    shareToken: doc.shareToken ?? null,
    strings: doc.strings,
    seq: doc.seq,
    engineVersion: doc.engineVersion,
    updatedAt: doc.updatedAt,
  };
}

export function mapBoardElementEntity(doc: BoardElementDoc): BoardElementEntity {
  return {
    id: doc._id,
    thoughtsBoardId: doc.thoughtsBoardId,
    type: doc.type,
    parentId: doc.parentId ?? null,
    index: doc.index,
    data: { ...doc.data },
    version: doc.version,
    versionNonce: doc.versionNonce,
    seq: doc.seq,
    isDeleted: doc.isDeleted,
    createdById: doc.createdById ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function mapThoughtBubbleEntity(doc: ThoughtBubbleDoc): ThoughtBubbleEntity {
  return {
    id: doc._id,
    thoughtsBoardId: doc.thoughtsBoardId,
    label: doc.label ?? null,
    color: doc.color ?? null,
    positionX: doc.positionX,
    positionY: doc.positionY,
    width: doc.width,
    height: doc.height,
    thoughtBubbleId: doc.thoughtBubbleId ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function mapFokeraEntity(
  doc: FokeraDoc,
  includeContent = true,
): FokeraEntity {
  const base: FokeraEntity = {
    id: doc._id,
    thoughtsBoardId: doc.thoughtsBoardId,
    elementId: doc.elementId ?? null,
    name: doc.name ?? null,
    positionX: doc.positionX,
    positionY: doc.positionY,
    width: doc.width,
    height: doc.height,
    color: doc.color ?? null,
    thoughtBubbleId: doc.thoughtBubbleId ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
  if (includeContent && doc.content !== undefined) {
    base.content = doc.content;
  }
  return base;
}

export function mapKanbanColumnEntity(doc: KanbanColumnDoc): KanbanColumnEntity {
  return {
    id: doc._id,
    name: doc.name,
    projectId: doc.projectId,
    position: doc.position,
    color: doc.color ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function mapKanbanTicketEntity(
  doc: KanbanTicketDoc,
  includeDescription = true,
): KanbanTicketEntity {
  return {
    id: doc._id,
    title: doc.title,
    description: includeDescription ? (doc.description ?? null) : null,
    priority: doc.priority,
    position: doc.position,
    projectId: doc.projectId,
    authorId: doc.authorId,
    status: doc.status,
    dueDate: doc.dueDate ?? null,
    completedAt: doc.completedAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function mapTicketAssigneeEntity(doc: TicketAssigneeDoc): TicketAssigneeEntity {
  return {
    id: doc._id,
    ticketId: doc.ticketId,
    userId: doc.userId,
  };
}

export function mapTicketAttachmentEntity(doc: TicketAttachmentDoc): TicketAttachmentEntity {
  return {
    id: doc._id,
    ticketId: doc.ticketId,
    uploadId: doc.uploadId,
  };
}

export function mapTicketCommentEntity(doc: TicketCommentDoc): TicketCommentEntity {
  return {
    id: doc._id,
    content: doc.content,
    ticketId: doc.ticketId,
    authorId: doc.authorId,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function mapTicketDocumentLinkEntity(doc: TicketDocumentLinkDoc): TicketDocumentLinkEntity {
  return {
    id: doc._id,
    ticketId: doc.ticketId,
    documentId: doc.documentId,
  };
}

export function mapTicketFokeraLinkEntity(doc: TicketFokeraLinkDoc): TicketFokeraLinkEntity {
  return {
    id: doc._id,
    ticketId: doc.ticketId,
    fokeraId: doc.fokeraId,
  };
}

export function mapTicketWatcherEntity(doc: TicketWatcherDoc): TicketWatcherEntity {
  return {
    id: doc._id,
    ticketId: doc.ticketId,
    userId: doc.userId,
  };
}

export function mapOutboxDoc(doc: SyncOutboxDoc): SyncOutboxEntry {
  return {
    id: doc._id,
    workspaceId: doc.workspaceId,
    entityType: doc.entityType,
    entityId: doc.entityId,
    operation: doc.operation,
    payload: doc.payload,
    status: doc.status,
    createdAt: doc.createdAt,
    syncedAt: doc.syncedAt ?? null,
    error: doc.error ?? null,
  };
}

export function mapPluginRecordEntity(doc: PluginRecordEntityDoc): PluginRecordEntity {
  return {
    id: doc._id,
    workspaceId: doc.workspaceId,
    pluginId: doc.pluginId,
    namespace: doc.namespace,
    key: doc.key,
    value: doc.value,
    version: doc.version,
    updatedAt: doc.updatedAt,
    deletedAt: doc.deletedAt ?? null,
  };
}

export function mapSyncCursorEntity(doc: SyncCursorDoc): SyncCursorEntity {
  return {
    id: doc._id,
    workspaceId: doc.workspaceId,
    deviceId: doc.deviceId,
    userId: doc.userId,
    lastSeq: doc.lastSeq,
    lastPulledAt: doc.lastPulledAt,
    lastPushedAt: doc.lastPushedAt ?? null,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

export function mapSyncChangeEntity(doc: SyncChangeDoc): SyncChangeEntity {
  return {
    id: doc._id,
    workspaceId: doc.workspaceId,
    seq: doc.seq,
    entityType: doc.entityType,
    entityId: doc.entityId,
    operation: doc.operation,
    payload: { ...doc.payload },
    mutationId: doc.mutationId,
    deviceId: doc.deviceId ?? null,
    actorId: doc.actorId,
    baseVersion: doc.baseVersion ?? null,
    serverVersion: doc.serverVersion,
    createdAt: doc.createdAt,
  };
}

export async function loadUsersById(
  db: Db,
  userIds: string[],
  session?: ClientSession,
): Promise<Map<string, UserEntity>> {
  const uniqueIds = [...new Set(userIds)];
  const map = new Map<string, UserEntity>();
  if (uniqueIds.length === 0) {
    return map;
  }
  const users = await db
    .collection<UserDoc>(MONGO_COLLECTIONS.users)
    .find({ _id: { $in: uniqueIds } }, sessionOptions(session))
    .toArray();
  for (const user of users) {
    map.set(user._id, mapUserEntity(user));
  }
  return map;
}

export async function loadAuthorsById(
  db: Db,
  authorIds: string[],
  session?: ClientSession,
): Promise<Map<string, DocumentAuthorSummary>> {
  const uniqueIds = [...new Set(authorIds)];
  const map = new Map<string, DocumentAuthorSummary>();
  if (uniqueIds.length === 0) {
    return map;
  }
  const users = await db
    .collection<UserDoc>(MONGO_COLLECTIONS.users)
    .find({ _id: { $in: uniqueIds } }, sessionOptions(session))
    .toArray();
  for (const user of users) {
    map.set(user._id, mapAuthorSummary(user));
  }
  return map;
}

export async function listWorkspaceProjectIds(
  db: Db,
  workspaceId: string,
  session?: ClientSession,
): Promise<string[]> {
  const projects = await db
    .collection<ProjectDoc>(MONGO_COLLECTIONS.projects)
    .find(
      { organizationId: workspaceId },
      { projection: { _id: 1 }, ...sessionOptions(session) },
    )
    .toArray();
  return projects.map((project) => project._id);
}
