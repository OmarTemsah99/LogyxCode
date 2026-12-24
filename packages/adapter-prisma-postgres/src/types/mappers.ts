import {
  UploadContext,
  UploadType,
  type BookmarkEntity,
  type DocumentAuthorSummary,
  type DocumentEntity,
  type DocumentLinkEntity,
  type DocumentOperationEntity,
  type FolderSummary,
  type MemberSummary,
  type OperationType,
  type ProjectSummary,
  type UploadEntity,
  type UploadWithRelations,
  type UserProfileSummary,
} from '@logyx/core/domain';
import type { Prisma8Row } from './prisma8-client.js';

export function asRow(value: unknown): Prisma8Row {
  if (value && typeof value === 'object' && !Array.isArray(value)) {
    return value as Prisma8Row;
  }
  return {};
}

export function toDate(value: unknown, fallback?: Date): Date {
  if (value instanceof Date) {
    return value;
  }
  if (typeof value === 'string' || typeof value === 'number') {
    const parsed = new Date(value);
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
    const parsed = new Date(value);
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
  if (Array.isArray(result)) {
    return result.length;
  }
  if (result && typeof result === 'object') {
    const count = (result as Prisma8Row).count;
    if (typeof count === 'number' && Number.isFinite(count)) {
      return count;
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
