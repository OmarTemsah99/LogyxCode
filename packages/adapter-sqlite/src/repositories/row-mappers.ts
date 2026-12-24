import type {
  DocumentAuthorSummary,
  DocumentEntity,
  ProjectSummary,
  UserEntity,
} from '@logyx/core/domain';
import type { SqliteParam } from '../executor/sqlite-executor.js';

export interface DocumentRow {
  id: string;
  sid: number;
  name: string;
  content?: string | null;
  rawContent?: string | null;
  authorId: string;
  projectId: string;
  folderId: string | null;
  isPublic: number;
  shareToken: string | null;
  version: number;
  updatedBy: string | null;
  createdAt: string;
  updatedAt: string;
  deletedAt: string | null;
  author_id?: string | null;
  author_name?: string | null;
  author_email?: string | null;
  author_image?: string | null;
}

export function toIso(date: Date): string {
  return date.toISOString();
}

export function parseDate(value: string): Date {
  return new Date(value);
}

export function parseNullableDate(value: string | null): Date | null {
  return value === null ? null : new Date(value);
}

export function parseJson(value: string | null | undefined): unknown {
  if (value === null || value === undefined) {
    return null;
  }
  return JSON.parse(value) as unknown;
}

export function stringifyJson(value: unknown): string | null {
  if (value === undefined || value === null) {
    return null;
  }
  return JSON.stringify(value);
}

export function toBool(value: number): boolean {
  return value !== 0;
}

export function fromBool(value: boolean): number {
  return value ? 1 : 0;
}

export function buildPlaceholders(count: number): string {
  return Array.from({ length: count }, () => '?').join(', ');
}

export interface JoinedUserRow {
  user_id: string | null;
  user_name: string | null;
  user_email: string | null;
  user_emailVerified: number | null;
  user_image: string | null;
  user_settings: string | null;
  user_createdAt: string | null;
  user_updatedAt: string | null;
}

export const USER_JOIN_COLUMNS = `
  u."id" AS "user_id", u."name" AS "user_name", u."email" AS "user_email",
  u."emailVerified" AS "user_emailVerified", u."image" AS "user_image",
  u."settings" AS "user_settings", u."createdAt" AS "user_createdAt",
  u."updatedAt" AS "user_updatedAt"
`;

export function mapJoinedUserEntity(row: JoinedUserRow): UserEntity | null {
  if (!row.user_id || !row.user_email || !row.user_createdAt || !row.user_updatedAt) {
    return null;
  }
  return {
    id: row.user_id,
    name: row.user_name ?? null,
    email: row.user_email,
    emailVerified: toBool(Number(row.user_emailVerified ?? 0)),
    image: row.user_image ?? null,
    settings: row.user_settings ?? null,
    createdAt: parseDate(row.user_createdAt),
    updatedAt: parseDate(row.user_updatedAt),
  };
}

export function mapAuthorSummary(row: {
  author_id?: string | null;
  author_name?: string | null;
  author_email?: string | null;
  author_image?: string | null;
}): DocumentAuthorSummary | null {
  if (!row.author_id) {
    return null;
  }
  return {
    id: row.author_id,
    name: row.author_name ?? null,
    email: row.author_email ?? null,
    image: row.author_image ?? null,
  };
}

export function mapProjectSummary(
  id: string | null | undefined,
  organizationId: string | null | undefined,
  name: string | null | undefined,
  authorId: string | null | undefined,
  deletedAt: string | null | undefined,
): ProjectSummary | null {
  if (!id || !organizationId) {
    return null;
  }
  return {
    id,
    organizationId,
    name: name ?? null,
    authorId: authorId ?? null,
    deletedAt: deletedAt ? new Date(deletedAt) : null,
  };
}

export function mapDocumentRow(
  row: DocumentRow,
  includeContent: boolean,
): DocumentEntity {
  const base: DocumentEntity = {
    id: row.id,
    sid: Number(row.sid),
    name: row.name,
    authorId: row.authorId,
    projectId: row.projectId,
    folderId: row.folderId,
    isPublic: toBool(row.isPublic),
    shareToken: row.shareToken,
    version: Number(row.version),
    updatedBy: row.updatedBy,
    createdAt: parseDate(row.createdAt),
    updatedAt: parseDate(row.updatedAt),
    deletedAt: parseNullableDate(row.deletedAt),
    author: mapAuthorSummary(row),
  };

  if (!includeContent) {
    return base;
  }

  return {
    ...base,
    content: parseJson(row.content),
    rawContent: row.rawContent ?? null,
  };
}

export function appendPatchField(
  assignments: string[],
  params: SqliteParam[],
  column: string,
  value: SqliteParam | undefined,
): void {
  if (value === undefined) {
    return;
  }
  assignments.push(`"${column}" = ?`);
  params.push(value);
}

export function buildLimitOffsetClause(
  params: SqliteParam[],
  skip?: number,
  take?: number,
): string {
  if (take === undefined && skip === undefined) {
    return '';
  }
  params.push(take ?? -1);
  if (skip === undefined) {
    return ' LIMIT ?';
  }
  params.push(skip);
  return ' LIMIT ? OFFSET ?';
}
