import {
  BoardType,
  TicketPriority,
  UploadContext,
  UploadType,
  type ApiKeyEntity,
  type ApiKeyUserSummary,
  type ApiKeyWithUser,
  type BoardElementEntity,
  type BookmarkEntity,
  type DocumentAuthorSummary,
  type DocumentEntity,
  type DocumentLinkEntity,
  type DocumentOperationEntity,
  type FokeraEntity,
  type FolderEntity,
  type FolderSummary,
  type KanbanColumnEntity,
  type KanbanTicketEntity,
  type MemberSummary,
  type MemberWithUser,
  type NotificationEntity,
  type OperationType,
  type OrganizationEntity,
  type PluginRecordEntity,
  type ProjectEntity,
  type ProjectSummary,
  type SyncChangeEntity,
  type SyncCursorEntity,
  type SyncMutationOperation,
  type ThoughtBubbleEntity,
  type ThoughtsBoardEntity,
  type TicketAssigneeEntity,
  type TicketAttachmentEntity,
  type TicketCommentEntity,
  type TicketDocumentLinkEntity,
  type TicketFokeraLinkEntity,
  type TicketWatcherEntity,
  type UploadEntity,
  type UploadWithRelations,
  type UserEntity,
  type UserProfileSummary,
} from '@logyx/core/domain';
import type { Prisma8Row } from './prisma8-client.js';

export function asRow(value: unknown): Prisma8Row {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Prisma8Row;
  }
  return {};
}

const NAIVE_TIMESTAMP_RE =
  /^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}:\d{2}(?:\.\d+)?$/;

function parseTimestamp(value: string | number): Date {
  if (typeof value === 'string' && NAIVE_TIMESTAMP_RE.test(value)) {
    return new Date(`${value.replace(' ', 'T')}Z`);
  }
  return new Date(value);
}

export function toDate(value: unknown, fallback?: Date): Date {
  if (value instanceof Date) {
    return value;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = parseTimestamp(value);
    if (!Number.isNaN(parsed.getTime())) {
      return parsed;
    }
  }
  return fallback ?? new Date(0);
}

export function toNullableDate(value: unknown): Date | null {
  if (value === null || value === undefined) {
    return null;
  }
  if (value instanceof Date) {
    return value;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = parseTimestamp(value);
    return Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return null;
}

export function toString(value: unknown, fallback = ''): string {
  if (typeof value === 'string') {
    return value;
  }
  if (value === null || value === undefined) {
    return fallback;
  }
  return String(value);
}

export function toNullableString(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null;
  }
  return typeof value === 'string' ? value : String(value);
}

export function toNumber(value: unknown, fallback = 0): number {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (typeof value === 'bigint') {
    return Number(value);
  }
  if (typeof value === 'string' && value.length > 0) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : fallback;
  }
  return fallback;
}

export function toBoolean(value: unknown, fallback = false): boolean {
  return typeof value === 'boolean' ? value : fallback;
}

export function toCount(result: unknown, fallback = 0): number {
  if (typeof result === 'number' && Number.isFinite(result)) {
    return result;
  }
  if (typeof result === 'bigint') {
    return Number(result);
  }
  if (typeof result === 'string' && result.length > 0) {
    return toNumber(result, fallback);
  }
  if (Array.isArray(result)) {
    return result.length;
  }
  if (result && typeof result === 'object') {
    const count = (result as Prisma8Row).count;
    if (count !== undefined && count !== null) {
      return toNumber(count, fallback);
    }
  }
  return fallback;
}

export function toSumNumber(result: unknown): number {
  if (!result || typeof result !== 'object') {
    return 0;
  }
  const record = result as Prisma8Row;
  if (record.size !== undefined && record.size !== null) {
    return toNumber(record.size, 0);
  }
  const nestedSum = record._sum;
  if (nestedSum && typeof nestedSum === 'object') {
    return toNumber((nestedSum as Prisma8Row).size, 0);
  }
  return 0;
}

export function toMaxNumber(result: unknown, field = 'position'): number | null {
  if (!result || typeof result !== 'object') {
    return null;
  }
  const record = result as Prisma8Row;
  const direct = record.max;
  if (direct !== undefined) {
    return direct === null ? null : toNumber(direct, 0);
  }
  const nestedMax = record._max;
  if (nestedMax && typeof nestedMax === 'object') {
    const val = (nestedMax as Prisma8Row)[field];
    return val === undefined || val === null ? null : toNumber(val, 0);
  }
  return null;
}

export function mapAuthorSummary(value: unknown): DocumentAuthorSummary | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const row = value as Prisma8Row;
  return {
    id: toString(row.id),
    name: toNullableString(row.name),
    email: toNullableString(row.email),
    image: toNullableString(row.image),
  };
}

export function mapUserProfile(value: unknown): UserProfileSummary | null {
  return mapAuthorSummary(value);
}

export function mapProjectSummary(value: unknown): ProjectSummary | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const row = value as Prisma8Row;
  return {
    id: toString(row.id),
    organizationId: toString(row.organizationId),
    name: toNullableString(row.name),
    authorId: toNullableString(row.authorId),
    deletedAt: toNullableDate(row.deletedAt),
  };
}

export function mapFolderSummary(value: unknown): FolderSummary | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const row = value as Prisma8Row;
  return {
    id: toString(row.id),
    projectId: toString(row.projectId),
    name: toNullableString(row.name),
    authorId: toNullableString(row.authorId),
    deletedAt: toNullableDate(row.deletedAt),
    project: mapProjectSummary(row.project),
  };
}

export function mapMemberSummary(value: unknown): MemberSummary | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const row = value as Prisma8Row;
  return {
    id: row.id !== undefined ? toString(row.id) : undefined,
    organizationId: toString(row.organizationId),
    userId: toString(row.userId),
    role: toNullableString(row.role),
  };
}

export function mapUserEntity(value: unknown): UserEntity {
  const row = asRow(value);
  const createdAt = toDate(row.createdAt);
  return {
    id: toString(row.id),
    name: toNullableString(row.name),
    email: toString(row.email),
    emailVerified: toBoolean(row.emailVerified, false),
    image: toNullableString(row.image),
    settings: toNullableString(row.settings),
    createdAt,
    updatedAt: toDate(row.updatedAt, createdAt),
  };
}

function mapApiKeyUserSummary(value: unknown): ApiKeyUserSummary | null {
  if (!value || typeof value !== 'object') {
    return null;
  }
  const row = value as Prisma8Row;
  return {
    id: toString(row.id),
    email: toString(row.email),
    name: toNullableString(row.name),
    image: toNullableString(row.image),
    emailVerified: toBoolean(row.emailVerified, false),
  };
}

export function mapApiKeyEntity(value: unknown): ApiKeyEntity {
  const row = asRow(value);
  return {
    id: toString(row.id),
    name: toString(row.name),
    keyHash: toString(row.keyHash),
    prefix: toString(row.prefix),
    userId: toString(row.userId),
    lastUsedAt: toNullableDate(row.lastUsedAt),
    createdAt: toDate(row.createdAt),
    expiresAt: toNullableDate(row.expiresAt),
  };
}

export function mapApiKeyWithUser(value: unknown): ApiKeyWithUser {
  const row = asRow(value);
  return {
    ...mapApiKeyEntity(row),
    user: mapApiKeyUserSummary(row.user),
  };
}

export function mapOrganizationEntity(value: unknown): OrganizationEntity {
  const row = asRow(value);
  return {
    id: toString(row.id),
    name: toString(row.name),
    slug: toString(row.slug),
    logo: toNullableString(row.logo),
    metadata: toNullableString(row.metadata),
    createdAt: toDate(row.createdAt),
  };
}

export function mapMemberWithUser(value: unknown): MemberWithUser {
  const row = asRow(value);
  const member: MemberWithUser = {
    id: toString(row.id),
    organizationId: toString(row.organizationId),
    userId: toString(row.userId),
    email: toNullableString(row.email),
    role: toNullableString(row.role),
    createdAt: toDate(row.createdAt),
  };
  if (row.user !== undefined) {
    member.user = mapUserProfile(row.user);
  }
  return member;
}

export function mapProjectEntity(value: unknown): ProjectEntity {
  const row = asRow(value);
  const createdAt = toDate(row.createdAt);
  const project: ProjectEntity = {
    id: toString(row.id),
    name: toString(row.name),
    authorId: toString(row.authorId),
    organizationId: toString(row.organizationId),
    position: toNumber(row.position, 0),
    createdAt,
    updatedAt: toDate(row.updatedAt, createdAt),
    deletedAt: toNullableDate(row.deletedAt),
  };
  if (row.author !== undefined) {
    project.author = mapUserProfile(row.author);
  }
  return project;
}

export function mapFolderEntity(value: unknown): FolderEntity {
  const row = asRow(value);
  const createdAt = toDate(row.createdAt);
  const folder: FolderEntity = {
    id: toString(row.id),
    name: toString(row.name),
    authorId: toString(row.authorId),
    projectId: toString(row.projectId),
    parentId: toNullableString(row.parentId),
    createdAt,
    updatedAt: toDate(row.updatedAt, createdAt),
    deletedAt: toNullableDate(row.deletedAt),
  };
  if (row.author !== undefined) {
    folder.author = mapUserProfile(row.author);
  }
  if (row.project !== undefined) {
    folder.project = mapProjectSummary(row.project);
  }
  return folder;
}

export function mapDocumentEntity(value: unknown): DocumentEntity {
  const row = asRow(value);
  const createdAt = toDate(row.createdAt);
  const doc: DocumentEntity = {
    id: toString(row.id),
    sid: toNumber(row.sid, 0),
    name: toString(row.name),
    authorId: toString(row.authorId),
    projectId: toString(row.projectId),
    folderId: toNullableString(row.folderId),
    isPublic: toBoolean(row.isPublic, false),
    shareToken: toNullableString(row.shareToken),
    version: toNumber(row.version, 1),
    updatedBy: toNullableString(row.updatedBy),
    createdAt,
    updatedAt: toDate(row.updatedAt, createdAt),
    deletedAt: toNullableDate(row.deletedAt),
  };
  if ('content' in row) {
    doc.content = row.content;
  }
  if ('rawContent' in row) {
    doc.rawContent = toNullableString(row.rawContent);
  }
  if (row.author !== undefined) {
    doc.author = mapAuthorSummary(row.author);
  }
  if (row.project !== undefined) {
    doc.project = mapProjectSummary(row.project);
  }
  return doc;
}

export function mapDocumentOperationEntity(
  value: unknown,
): DocumentOperationEntity {
  const row = asRow(value);
  return {
    id: toString(row.id),
    docId: toString(row.docId),
    blockId: toString(row.blockId),
    userId: toString(row.userId),
    opType: toString(row.opType, 'update') as OperationType,
    beforeData: row.beforeData ?? null,
    afterData: row.afterData ?? null,
    createdAt: toDate(row.createdAt),
  };
}

export function mapDocumentLinkEntity(value: unknown): DocumentLinkEntity {
  const row = asRow(value);
  return {
    id: toString(row.id),
    sourceId: toString(row.sourceId),
    targetId: toString(row.targetId),
    projectId: toString(row.projectId),
    createdAt: toDate(row.createdAt),
  };
}

export function mapBookmarkEntity(value: unknown): BookmarkEntity {
  const row = asRow(value);
  const bookmark: BookmarkEntity = {
    id: toString(row.id),
    userId: toString(row.userId),
    documentId: toString(row.documentId),
    projectId: toString(row.projectId),
    createdAt: toDate(row.createdAt),
  };
  if (row.document !== undefined) {
    bookmark.document = row.document ? mapDocumentEntity(row.document) : null;
  }
  return bookmark;
}

function resolveUploadType(row: Prisma8Row, fallback?: UploadType): UploadType {
  const raw = row.type ?? row._type ?? fallback ?? UploadType.FILE;
  return toString(raw, UploadType.FILE) as UploadType;
}

function resolveUploadContext(row: Prisma8Row): UploadContext {
  return toString(row.context, UploadContext.DOCUMENT_ATTACHMENT) as UploadContext;
}

export function mapUploadEntity(
  value: unknown,
  fallbackType?: UploadType,
): UploadEntity {
  const row = asRow(value);
  const createdAt = toDate(row.createdAt);
  return {
    id: toString(row.id),
    key: toString(row.key),
    url: toString(row.url),
    filename: toString(row.filename),
    mimeType: toString(row.mimeType),
    size: toNumber(row.size, 0),
    type: resolveUploadType(row, fallbackType),
    context: resolveUploadContext(row),
    uploadedBy: toString(row.uploadedBy),
    documentId: toNullableString(row.documentId),
    projectId: toNullableString(row.projectId),
    folderId: toNullableString(row.folderId),
    createdAt,
    updatedAt: toNullableDate(row.updatedAt) ?? createdAt,
    deletedAt: toNullableDate(row.deletedAt),
  };
}

export function mapUploadWithRelations(value: unknown): UploadWithRelations {
  const row = asRow(value);
  const base = mapUploadEntity(row);
  const docRow =
    row.document && typeof row.document === 'object'
      ? (row.document as Prisma8Row)
      : null;

  return {
    ...base,
    user: mapUserProfile(row.user),
    project: mapProjectSummary(row.project),
    document: docRow
      ? {
          id: toString(docRow.id),
          name: toString(docRow.name),
          projectId: toString(docRow.projectId),
          project: mapProjectSummary(docRow.project),
        }
      : null,
    folder: mapFolderSummary(row.folder),
  };
}

function asDataRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }
  return {};
}

export function mapThoughtsBoardEntity(value: unknown): ThoughtsBoardEntity {
  const row = asRow(value);
  const rawType = row._type ?? row.type ?? BoardType.TEAM;
  return {
    id: toString(row.id),
    type: toString(rawType, BoardType.TEAM) as BoardType,
    projectId: toNullableString(row.projectId),
    userId: toNullableString(row.userId),
    isPublic: toBoolean(row.isPublic, false),
    shareToken: toNullableString(row.shareToken),
    strings: row.strings ?? [],
    seq: toNumber(row.seq, 0),
    engineVersion: toNumber(row.engineVersion, 1),
    updatedAt: toDate(row.updatedAt),
  };
}

export function mapBoardElementEntity(value: unknown): BoardElementEntity {
  const row = asRow(value);
  const createdAt = toDate(row.createdAt);
  return {
    id: toString(row.id),
    thoughtsBoardId: toString(row.thoughtsBoardId),
    type: toString(row.type),
    parentId: toNullableString(row.parentId),
    index: toString(row.index),
    data: asDataRecord(row.data),
    version: toNumber(row.version, 1),
    versionNonce: toNumber(row.versionNonce, 0),
    seq: toNumber(row.seq, 0),
    isDeleted: toBoolean(row.isDeleted, false),
    createdById: toNullableString(row.createdById),
    createdAt,
    updatedAt: toDate(row.updatedAt, createdAt),
  };
}

export function mapThoughtBubbleEntity(value: unknown): ThoughtBubbleEntity {
  const row = asRow(value);
  const createdAt = toDate(row.createdAt);
  return {
    id: toString(row.id),
    thoughtsBoardId: toString(row.thoughtsBoardId),
    label: toNullableString(row.label),
    color: toNullableString(row.color),
    positionX: toNumber(row.positionX, 0),
    positionY: toNumber(row.positionY, 0),
    width: toNumber(row.width, 600),
    height: toNumber(row.height, 500),
    thoughtBubbleId: toNullableString(row.thoughtBubbleId),
    createdAt,
    updatedAt: toDate(row.updatedAt, createdAt),
  };
}

export function mapFokeraEntity(value: unknown): FokeraEntity {
  const row = asRow(value);
  const createdAt = toDate(row.createdAt);
  const fokera: FokeraEntity = {
    id: toString(row.id),
    thoughtsBoardId: toString(row.thoughtsBoardId),
    elementId: toNullableString(row.elementId),
    name: toNullableString(row.name),
    positionX: toNumber(row.positionX, 0),
    positionY: toNumber(row.positionY, 0),
    width: toNumber(row.width, 400),
    height: toNumber(row.height, 300),
    color: toNullableString(row.color),
    thoughtBubbleId: toNullableString(row.thoughtBubbleId),
    createdAt,
    updatedAt: toDate(row.updatedAt, createdAt),
  };
  if ('content' in row) {
    fokera.content = row.content;
  }
  return fokera;
}

const TICKET_PRIORITIES = new Set<string>(Object.values(TicketPriority));

function resolveTicketPriority(value: unknown): TicketPriority {
  if (typeof value === 'string' && TICKET_PRIORITIES.has(value)) {
    return value as TicketPriority;
  }
  return TicketPriority.MEDIUM;
}

export function mapKanbanColumnEntity(value: unknown): KanbanColumnEntity {
  const row = asRow(value);
  const createdAt = toDate(row.createdAt);
  return {
    id: toString(row.id),
    name: toString(row.name),
    projectId: toString(row.projectId),
    position: toNumber(row.position, 0),
    color: toNullableString(row.color),
    createdAt,
    updatedAt: toDate(row.updatedAt, createdAt),
  };
}

export function mapKanbanTicketEntity(value: unknown): KanbanTicketEntity {
  const row = asRow(value);
  const createdAt = toDate(row.createdAt);
  return {
    id: toString(row.id),
    title: toString(row.title),
    description: row.description === undefined ? null : row.description,
    priority: resolveTicketPriority(row.priority),
    position: toNumber(row.position, 0),
    projectId: toString(row.projectId),
    authorId: toString(row.authorId),
    status: toString(row.status),
    dueDate: toNullableDate(row.dueDate),
    completedAt: toNullableDate(row.completedAt),
    createdAt,
    updatedAt: toDate(row.updatedAt, createdAt),
  };
}

export function mapTicketAssigneeEntity(value: unknown): TicketAssigneeEntity {
  const row = asRow(value);
  return {
    id: toString(row.id),
    ticketId: toString(row.ticketId),
    userId: toString(row.userId),
  };
}

export function mapTicketAttachmentEntity(
  value: unknown,
): TicketAttachmentEntity {
  const row = asRow(value);
  return {
    id: toString(row.id),
    ticketId: toString(row.ticketId),
    uploadId: toString(row.uploadId),
  };
}

export function mapTicketCommentEntity(value: unknown): TicketCommentEntity {
  const row = asRow(value);
  const createdAt = toDate(row.createdAt);
  return {
    id: toString(row.id),
    content: toString(row.content),
    ticketId: toString(row.ticketId),
    authorId: toString(row.authorId),
    createdAt,
    updatedAt: toDate(row.updatedAt, createdAt),
  };
}

export function mapTicketDocumentLinkEntity(
  value: unknown,
): TicketDocumentLinkEntity {
  const row = asRow(value);
  return {
    id: toString(row.id),
    ticketId: toString(row.ticketId),
    documentId: toString(row.documentId),
  };
}

export function mapTicketFokeraLinkEntity(
  value: unknown,
): TicketFokeraLinkEntity {
  const row = asRow(value);
  return {
    id: toString(row.id),
    ticketId: toString(row.ticketId),
    fokeraId: toString(row.fokeraId),
  };
}

export function mapTicketWatcherEntity(value: unknown): TicketWatcherEntity {
  const row = asRow(value);
  return {
    id: toString(row.id),
    ticketId: toString(row.ticketId),
    userId: toString(row.userId),
  };
}

export function mapNotificationEntity(value: unknown): NotificationEntity {
  const row = asRow(value);
  return {
    id: toString(row.id),
    userId: toString(row.userId),
    actorId: toString(row.actorId),
    type: toString(row._type ?? row.type),
    message: toString(row.message),
    action: toString(row.action),
    priority: toNullableString(row.priority),
    projectId: toNullableString(row.projectId),
    ticketId: toNullableString(row.ticketId),
    ticketTitle: toNullableString(row.ticketTitle),
    docId: toNullableString(row.docId),
    docName: toNullableString(row.docName),
    boardId: toNullableString(row.boardId),
    metadata: asDataRecord(row.metadata),
    read: toBoolean(row.read, false),
    createdAt: toDate(row.createdAt),
  };
}

export function mapPluginRecordEntity(value: unknown): PluginRecordEntity {
  const row = asRow(value);
  return {
    id: toString(row.id),
    workspaceId: toString(row.workspaceId),
    pluginId: toString(row.pluginId),
    namespace: toString(row.namespace),
    key: toString(row.key),
    value: row.value ?? null,
    version: toNumber(row.version, 1),
    updatedAt: toDate(row.updatedAt),
    deletedAt: toNullableDate(row.deletedAt),
  };
}

export function mapSyncCursorEntity(value: unknown): SyncCursorEntity {
  const row = asRow(value);
  const createdAt = toDate(row.createdAt);
  return {
    id: toString(row.id),
    workspaceId: toString(row.workspaceId),
    deviceId: toString(row.deviceId),
    userId: toString(row.userId),
    lastSeq: toNumber(row.lastSeq, 0),
    lastPulledAt: toDate(row.lastPulledAt, createdAt),
    lastPushedAt: toNullableDate(row.lastPushedAt),
    createdAt,
    updatedAt: toDate(row.updatedAt, createdAt),
  };
}

export function mapSyncChangeEntity(value: unknown): SyncChangeEntity {
  const row = asRow(value);
  const rawOperation = toString(row.operation, 'upsert');
  const operation: SyncMutationOperation =
    rawOperation === 'delete' ? 'delete' : 'upsert';
  return {
    id: toString(row.id),
    workspaceId: toString(row.workspaceId),
    seq: toNumber(row.seq, 0),
    entityType: toString(row.entityType),
    entityId: toString(row.entityId),
    operation,
    payload: asDataRecord(row.payload),
    mutationId: toString(row.mutationId),
    deviceId: toNullableString(row.deviceId),
    actorId: toString(row.actorId),
    baseVersion:
      row.baseVersion === null || row.baseVersion === undefined
        ? null
        : toNumber(row.baseVersion, 0),
    serverVersion: toNumber(row.serverVersion, 1),
    createdAt: toDate(row.createdAt),
  };
}
