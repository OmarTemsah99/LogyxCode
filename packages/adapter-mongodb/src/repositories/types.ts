import type {
  BookmarkEntity,
  DocumentAuthorSummary,
  DocumentEntity,
  DocumentLinkEntity,
  DocumentOperationEntity,
  FolderSummary,
  MemberSummary,
  OperationType,
  ProjectSummary,
  SyncOutboxEntry,
  UploadContext,
  UploadEntity,
  UploadType,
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
  createdAt: Date;
  updatedAt: Date;
}

export interface OrganizationDoc {
  _id: string;
  name: string;
  slug: string;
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

export interface PluginRecordDoc {
  workspaceId: string;
  pluginId: string;
  namespace: string;
  key: string;
  value: unknown;
  updatedAt: Date;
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

export function mapProjectSummary(doc: ProjectDoc): ProjectSummary {
  return {
    id: doc._id,
    organizationId: doc.organizationId,
    name: doc.name,
    authorId: doc.authorId,
    deletedAt: doc.deletedAt ?? null,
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
